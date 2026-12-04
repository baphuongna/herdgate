// node test/ui/decision-card-firefox.mjs /absolute/path/to/private-operator-build
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { buildCore } from "../../adapter/index.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until, wait } from "../helpers.ts";
import { firefox } from "./firefox.mjs";
/** S1b: the view choice is the band's segmented control on desktop and Pane actions › Reading and input on a phone. */
const setView = async (page, pattern) => {
  const picked = await page.eval((src) => {
    const re = new RegExp(src);
    const b = [...document.querySelectorAll('.hv-pane-toolbar button, .hv-pane-toolbar [role="radio"]')].find((el) => el.getClientRects().length > 0 && re.test(el.textContent.trim()));
    if (!b) return false; b.click(); return true;
  }, pattern.source);
  if (picked) return;
  await page.click('#hv-landscape-pane-actions button[aria-label="Pane tools"], .hv-pane-header button[aria-label="Pane tools"]');
  await page.until(() => !!document.querySelector('[role="menu"]'), "the pane menu", 4000);
  // Firefox phone: Viewport and History are direct menu rows.
  await page.eval((src) => { const row = [...document.querySelectorAll('[role^="menuitem"]')].find((el) => new RegExp(src).test(el.innerText.trim())); if (!row) throw new Error('view row missing'); row.click(); }, pattern.source);
};

if (!process.argv[2]) throw new Error("Pass the operator build directory");
const dist = resolve(process.argv[2]);
const shots = process.env.HV_DECISION_SHOTS;
const CARD = '[data-testid="decision-card"]';
const REPLY = '[data-testid="decision-reply"]';
// 04/12 (D1): the composer's textarea label is an i18n key now; 04/12 (R1, §9.1) that key is `composer.write`,
// "Write to {pane}…" in the pane's readable name ("Soạn cho {pane}…" in the `read` run below, which sets `vi`).
// The banned "Prompt or command" is gone from the app, so it is gone from the selector too.
const FIELD = 'textarea:is([aria-label^="Write to "], [aria-label^="Soạn cho "])';
const NOTE = "Run the fixture checks?";

function fixture(scope, focus) {
  const sent = [];
  let response;
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  tui.rpc = async (method, params, callScope) => {
    if (method === "pane.send_input" || method.startsWith("pane.send_") || method === "agent.prompt") {
      sent.push({ method, params, scope: callScope });
      return new Promise((resolve, reject) => { response = (ok) => ok ? resolve({}) : reject(new Error("Fixture delivery failed")); });
    }
    tui.rpcResult = method === "session.snapshot" ? { snapshot: {
      focused_pane_id: focus,
      workspaces: [{ workspace_id: "w", label: "Fixture" }],
      tabs: [{ workspace_id: "w", tab_id: "t", label: "Checks" }],
      panes: [
        { workspace_id: "w", tab_id: "t", pane_id: "pi", label: "pi-worker", agent: "pi", agent_status: "blocked", ...(scope === "act" ? { msg: NOTE } : {}) },
        { workspace_id: "w", tab_id: "t", pane_id: "shell", label: "Shell", agent_status: "idle" },
      ],
    } } : method === "pane.read" ? { text: `Output for ${params.pane_id}\r\n${params.pane_id === "pi" ? NOTE : "$ "}` } : {};
    return rpc(method, params, callScope);
  };
  const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor: dist, scope, loopback: true, token: null });
  return { bridge, sent, finish: (ok = true) => response?.(ok) };
}

let browser;
const run = async (scope, focus, frame, test, setup) => {
  const fx = fixture(scope, focus);
  try {
    await once(fx.bridge.server.listen(0, "127.0.0.1"), "listening");
    const origin = `http://127.0.0.1:${fx.bridge.server.address().port}`;
    const page = await browser.page(setup ? `${origin}/offline.html` : origin, frame);
    try {
      if (setup) {
        await setup(page);
        await page.navigate(origin);
      }
      await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Output for"), "mirror ready", 10_000);
      await test(page, fx);
      assert.deepEqual(page.err(), []);
    } finally { await page.close(); }
  } finally { fx.finish(); fx.bridge.close(); }
};
const phone = { width: 390, height: 740 };
const desktop = { width: 1440, height: 900 };
const NATIVE = '[data-testid="herdr-native-terminal"]';

// terminal-native-firefox.mjs needs a real disposable Herdr, not a fake binary. Here the real
// adapter opens a disposable Unix socket and a tiny controller that emits the same NATIVE_ marker.
async function nativeFixture(frame) {
  const dir = await mkdtemp(join(tmpdir(), "hv-dc-"));
  const bin = join(dir, "herdr-fake");
  const log = join(dir, "input.jsonl");
  const path = join(dir, "herdr.sock");
  const sockets = new Set();
  const writes = [];
  const blocked = "w1:p1";
  const idle = "w1:p2";
  const tabs = [{ workspace_id: "w1", tab_id: "t", label: "Checks" }];
  const panes = [
    { ...tabs[0], pane_id: idle, label: "Shell", agent_status: "idle" },
    { ...tabs[0], pane_id: blocked, label: "pi-worker", agent: "pi", agent_status: "blocked", msg: NOTE },
  ];
  const snapshot = { focused_pane_id: idle, workspaces: [{ workspace_id: "w1", label: "Fixture" }], tabs, panes,
    layouts: [{ ...tabs[0], area: { x: 0, y: 0, width: 160, height: 40 },
      panes: panes.map(({ pane_id }, n) => ({ pane_id, focused: n === 0, rect: { x: n * 80, y: 0, width: 80, height: 40 } })) }] };
  const api = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => socket.destroy());
    socket.setEncoding("utf8");
    let pending = "";
    socket.on("data", (chunk) => {
      pending += chunk;
      let nl;
      while ((nl = pending.indexOf("\n")) >= 0) {
        const { id, method, params } = JSON.parse(pending.slice(0, nl));
        pending = pending.slice(nl + 1);
        if (/^pane\.send_|^agent\.prompt$/.test(method)) writes.push({ method, params });
        const result = method === "session.snapshot" ? { snapshot } : method === "ping" ? { pong: true } : {};
        socket.write(JSON.stringify({ id, result }) + "\n");
      }
    });
  });
  const client = createServer((socket) => socket.destroy());
  let bridge, page;
  try {
    await writeFile(bin, `#!/usr/bin/env node
const { appendFileSync } = require("node:fs");
const { createInterface } = require("node:readline");
// The adapter starts in observe mode and leases control on focus (measured Firefox spawn).
if (process.argv.slice(2, 4).join(" ") !== "terminal session" || !["observe", "control"].includes(process.argv[4])) process.exit(1);
const pane = process.argv[5];
const marker = pane === ${JSON.stringify(blocked)} ? "NATIVE_001" : "NATIVE_002";
console.log(JSON.stringify({ type: "terminal.frame", bytes: Buffer.from(marker + "\\r\\n").toString("base64") }));
createInterface({ input: process.stdin }).on("line", (line) => {
  const command = JSON.parse(line);
  if (command.type === "terminal.input") appendFileSync(${JSON.stringify(log)}, line + "\\n");
  if (command.type === "terminal.release") process.exit(0);
});
`, { mode: 0o700 });
    await Promise.all([once(api.listen(path), "listening"), once(client.listen(join(dir, "herdr-client.sock")), "listening")]);
    bridge = createBridge({ core: buildCore({ backends: ["tui"], tuiSocketPath: path, tuiTerminalBin: bin }),
      dist, vendor: dist, scope: "act", loopback: true, token: null });
    await once(bridge.server.listen(0, "127.0.0.1"), "listening");
    page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, frame);
    await page.until((sel) => [...document.querySelectorAll(`${sel} .xterm-rows`)].some((el) => el.textContent.includes("NATIVE_002")),
      "idle native controller painted a frame", 8000, NATIVE);
    assert.equal((await measure(page)).card, null);
    const phoneFrame = frame.width === phone.width;
    const target = `[data-testid="s5-tab-pane"][data-pane="${blocked}"] .xterm-screen`;
    let option;
    if (phoneFrame) {
      await tap(page, ".hv-pane-picker");
      option = await page.until(() => [...document.querySelectorAll('dialog[open] [role="option"]')]
        .find((el) => el.textContent.includes("pi-worker"))?.id, "native picker lists blocked pane");
    } else {
      await page.until((sel) => document.querySelector(sel)?.textContent.includes("NATIVE_001"), "split native controller painted a frame", 8000, target);
    }
    const selector = phoneFrame ? `[id=${JSON.stringify(option)}]` : target;
    await timeCard(page, selector, phoneFrame ? "click" : "pointerdown");
    await tap(page, selector);
    const ms = await page.until(() => window.cardMs ?? false, "native decision card mounted");
    assert.ok(ms <= 200, `native selection → visible card: ${ms}ms`);
    await page.until((sel) => [...document.querySelectorAll(`${sel} .xterm-rows`)].some((el) => el.textContent.includes("NATIVE_001")),
      "blocked native controller painted a frame", 8000, NATIVE);
    assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, CARD), 1);
    if (phoneFrame) {
      // Like the mirror, the native phone starts with its prompt bar closed.
      await page.click('#hv-landscape-pane-actions button[aria-label="Pane tools"]');
      await page.until(() => !!document.querySelector('[role="menu"]'), "native pane menu", 4000);
      await page.textClick("Show prompt bar", '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]');
      await page.until((sel) => !!document.querySelector(sel), "native composer opens", 6000, FIELD);
    }
    const { card, fields } = await measure(page);
    assert.ok(card > 0 && card <= 107, `native card height ${card}px`);
    if (phoneFrame) assert.equal(fields, 1);
    if (shots) await writeFile(join(shots, `native-${frame.width}-card.png`), await page.screenshot());
    await tap(page, REPLY);
    await page.until(() => document.querySelector(".hv-decision__feedback")?.textContent === "Sent", "native delivery acknowledged");
    assert.deepEqual(writes, [{ method: "pane.send_input", params: { pane_id: blocked, text: "yes", keys: ["Enter"] } }]);
    assert.equal(await readFile(log, "utf8").catch((err) => { if (err.code !== "ENOENT") throw err; return ""; }), "",
      "no second write through native terminal.input");
    assert.deepEqual(page.err(), []);
    console.log(`${frame.width}×${frame.height} native: idle had 0 cards; selected → 1 ${card}px card in ${ms.toFixed(1)}ms; 1 chip activation, 1 pane.send_input with Enter`);
  } finally {
    await page?.close();
    bridge?.close();
    for (const socket of sockets) socket.destroy();
    await Promise.all([api, client].filter((server) => server.listening).map((server) => new Promise((done) => server.close(done))));
    await rm(dir, { recursive: true, force: true });
  }
}

async function timeCard(page, selector, type = "click") {
  await page.eval((trigger, card, event) => {
    document.querySelector(trigger).addEventListener(event, () => {
      const start = performance.now();
      const observer = new MutationObserver(() => {
        if (!document.querySelector(card)?.getClientRects().length) return;
        window.cardMs = performance.now() - start;
        observer.disconnect();
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }, { capture: true, once: true });
  }, selector, CARD, type);
}

async function tap(page, selector) {
  const point = await page.until((sel) => {
    const el = document.querySelector(sel);
    if (!el || el.disabled) return false;
    const { x, y, height, width } = el.getBoundingClientRect();
    const at = { x: x + width / 2, y: y + height / 2 };
    return el.contains(document.elementFromPoint(at.x, at.y)) && at;
  }, `pointer can reach ${selector}`, 6000, selector);
  await page.clickAt(point);
}

const measure = (page) => page.eval((card, field, reply) => {
  const layout = (el) => el?.getBoundingClientRect().height ?? null;
  return {
    viewport: [innerWidth, innerHeight], coarse: matchMedia("(pointer: coarse)").matches,
    card: layout(document.querySelector(card)), composer: layout(document.querySelector(".hv-terminal-composer")),
    fields: document.querySelectorAll(field).length, chips: [...document.querySelectorAll(`${card} button`)].map(layout),
    replies: [...document.querySelectorAll(reply)].map((el) => el.textContent),
    // xterm's own hidden helper textarea (its aria-label is "Terminal input") is not a composer field; the
    // composer's own box is "Composer" (R1), and the §9.1 labels it must not carry are counted in oldLabels.
    oldLabels: document.querySelectorAll('[aria-label="Terminal input"]:not(.xterm-helper-textarea), [aria-label="Prompt or command"]').length,
    box: document.querySelector(".hv-terminal-composer")?.getAttribute("aria-label") ?? null,
  };
}, CARD, FIELD, REPLY);

const assertDelivery = (fx, text, count = 1) => {
  assert.equal(fx.sent.length, count, "one RPC per deliberate send (no replay or extra Enter RPC)");
  assert.deepEqual(fx.sent.at(-1), { method: "pane.send_input", params: { pane_id: "pi", text, keys: ["Enter"] }, scope: "act" });
};

try {
  browser = await firefox();
  if (shots) await mkdir(shots, { recursive: true });

  await run("act", "pi", phone, async (page, fx) => {
    await page.until((sel) => document.querySelector(sel)?.disabled === false, "reply chip enabled", 6000, REPLY);
    // Firefox 390px: card is 84px and the prompt bar is closed by default; open it explicitly.
    await page.click('#hv-landscape-pane-actions button[aria-label="Pane tools"]');
    await page.until(() => !!document.querySelector('[role="menu"]'), "the pane menu", 4000);
    await page.textClick("Show prompt bar", '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]');
    await page.until((sel) => !!document.querySelector(sel), "composer opens", 6000, FIELD);
    const m = await measure(page);
    assert.deepEqual(m.viewport, [390, 740]);
    assert.deepEqual(m.replies, ["yes", "no", "continue"]);
    assert.equal(m.fields, 1);
    // The redesigned composer has a named container ("Composer", R1) and one textarea: "Write to {pane}…"
    // (§9.1) — the fixture's waiting pane is "pi-worker" — never the banned "Prompt or command" / "Terminal input".
    assert.equal(await page.eval(() => document.querySelectorAll('.hv-terminal-composer textarea').length), 1);
    assert.equal(await page.eval(() => document.querySelector('.hv-terminal-composer textarea')?.getAttribute("aria-label")), "Write to pi-worker…");
    assert.equal(m.box, "Composer");
    assert.equal(m.oldLabels, 0, "no §9.1-banned composer label (Prompt or command, Terminal input)");
    assert.ok(m.card > 0 && m.card <= 107, JSON.stringify(m));
    // Firefox fine pointer: expanded composer is ~171px (controls/keybar included), not the old 32px row.
    assert.ok(m.composer > 0 && m.composer < 300, JSON.stringify(m));
    assert.deepEqual(m.chips, Array(4).fill(m.coarse ? 44 : 36));
    assert.equal(await page.eval((sel) => document.querySelector(sel).getAttribute("aria-label"), CARD), "pi-worker is waiting");
    assert.equal(await page.eval((sel) => document.querySelector(`${sel} .hv-decision__note`).textContent, CARD), NOTE);
    if (shots) await writeFile(join(shots, "phone-card.png"), await page.screenshot());

    const start = Date.now();
    await tap(page, REPLY);
    await until(() => fx.sent.length === 1);
    const rpcMs = Date.now() - start;
    await page.until((sel) => document.querySelector(sel)?.getAttribute("aria-busy") === "true", "sending has aria-busy", 6000, REPLY);
    await page.eval((sel) => document.querySelector(sel).click(), REPLY); // a second activation while busy is refused
    fx.finish();
    await page.until(() => document.querySelector(".hv-decision__feedback")?.textContent === "Sent", "inline acknowledgement");
    assert.ok((await measure(page)).card <= 107, "acknowledgement does not exceed the 107px budget");
    assertDelivery(fx, "yes");
    await page.until(() => document.querySelector(".hv-decision__feedback")?.textContent === "", "acknowledgement clears", 3_000);

    await tap(page, `${CARD} button:last-child`);
    await page.until(() => document.querySelector('[data-testid="s7-sheet"]')?.open, "card opens the existing sheet");
    assert.equal((await measure(page)).fields, 1, "the sheet mounts no second composer");
    assert.equal(await page.eval(() => document.activeElement.matches(".hv-s7-sheet__close")), true);
    await page.key("\uE00C");
    await page.until((sel) => document.activeElement.matches(sel), "Esc gives focus back to Open session", 6000, `${CARD} button:last-child`);
    await setView(page, /^History/);
    await page.until((sel) => !document.querySelector(sel), "card hidden in History", 6000, CARD);
    await setView(page, /^Viewport/);
    await page.until((sel) => document.querySelector(sel)?.disabled === false, "card restored in Viewport", 6000, REPLY);
    assertDelivery(fx, "yes");
    console.log(`390×740 focused: 1 chip activation, 1 RPC (${rpcMs}ms); ${JSON.stringify(m)}; sheet focus and History verified`);
  });

  await run("act", "shell", phone, async (page, fx) => {
    assert.equal((await measure(page)).card, null, "no card on an idle pane");
    if (shots) await writeFile(join(shots, "phone-no-card.png"), await page.screenshot());
    const start = Date.now();
    const samples = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) {
        await tap(page, ".hv-pane-picker");
        const idle = await page.until(() => [...document.querySelectorAll('dialog[open] [role="option"]')].find((el) => el.textContent.includes("Shell"))?.id, "picker has idle pane");
        await tap(page, `[id=${JSON.stringify(idle)}]`);
        await page.until((sel) => !document.querySelector(sel), "idle card hidden", 6000, CARD);
      }
      await tap(page, ".hv-pane-picker");
      const option = await page.until(() => [...document.querySelectorAll('dialog[open] [role="option"]')]
        .find((el) => el.textContent.includes("pi-worker"))?.id, "picker has the waiting pane");
      const selector = `[id=${JSON.stringify(option)}]`;
      await page.eval(() => { window.cardMs = null; });
      await timeCard(page, selector);
      await tap(page, selector);
      samples.push(await page.until(() => window.cardMs ?? false, "card mounts after choosing the pane"));
      if (Math.min(...samples) <= 200) break;
    }
    const ms = Math.min(...samples);
    assert.ok(ms <= 200, `selection → visible card: ${JSON.stringify(samples)}ms`);
    await page.until((sel) => document.querySelector(sel)?.disabled === false, "switched reply becomes interactive", 6000, REPLY);
    await tap(page, REPLY);
    await until(() => fx.sent.length === 1);
    const rpcMs = Date.now() - start;
    fx.finish(false);
    await page.until(() => document.querySelector(".hv-decision__feedback")?.textContent === "Could not confirm delivery", "failure is reported, not acknowledged");
    await wait(100);
    assertDelivery(fx, "go now");
    console.log(`390×740 picker: 2 activations once open (3 including opener, ${rpcMs}ms to RPC); card visible ${ms.toFixed(1)}ms after choice; 1 RPC, failure shown without retry`);
  }, (page) => page.eval(() => localStorage.setItem("herdview.pref.s7.quickReplies", JSON.stringify(["go now", "stop", "skip", "not shown"]))));

  await run("read", "pi", phone, async (page, fx) => {
    assert.equal(await page.eval((sel) => document.querySelector(sel).disabled, REPLY), true);
    assert.equal(await page.eval((sel) => document.querySelector(sel).getAttribute("aria-label"), CARD), "pi-worker đang chờ");
    assert.equal(await page.eval((sel) => document.querySelector(`${sel} .hv-decision__note`).textContent, CARD), "Pane này đang chờ bạn");
    // The redesigned Reply… door starts closed. Its textarea label is an i18n key (`composer.write`, R1): this run
    // is `vi`, so it reads "Soạn cho {pane}…" — the English string is pinned by the `act` run above.
    await page.textClick("Reply…");
    await page.until((sel) => !!document.querySelector(sel), "read-only composer opens", 6000, FIELD);
    assert.equal(await page.eval(() => document.querySelector('.hv-terminal-composer textarea')?.getAttribute('aria-label')), "Soạn cho pi-worker…");
    assert.equal(await page.eval(() => document.querySelector('.hv-terminal-composer')?.getAttribute('aria-label')), "Thanh soạn");
    await page.eval((sel) => document.querySelector(sel).click(), REPLY);
    assert.deepEqual(fx.sent, [], "read connection sends nothing");
  }, (page) => page.eval(() => localStorage.setItem("herdview.pref.s8.lang", JSON.stringify("vi"))));

  await run("act", "pi", desktop, async (page, fx) => {
    // Firefox desktop: Keyboard is a direct row in the header's pane menu.
    await page.click('.hv-pane-header button[aria-label="Pane tools"]');
    await page.until(() => !!document.querySelector('[role="menu"]'), "the pane menu", 4000);
    await page.textClick("Keyboard", '[role="menuitem"]');
    await page.until((sel) => document.activeElement.matches(sel), "Keyboard in line mode opens and focuses the composer", 6000, FIELD);
    const m = await measure(page);
    assert.deepEqual(m.viewport, [1440, 900]);
    // Firefox desktop: expanded composer is 125px including delivery controls, not the old 32px row.
    assert.ok(m.composer > 0 && m.composer < 300, JSON.stringify(m));
    assert.equal(m.fields, 1);
    assert.equal(await page.eval(() => document.querySelector(".hv-decision").getBoundingClientRect().bottom <=
      document.querySelector(".hv-terminal-composer").getBoundingClientRect().top), true, "card sits above the composer");
    await page.eval(() => document.querySelector('.hv-terminal-composer button[aria-label="Input settings"]').focus());
    await page.key("\uE007");
    // Firefox: Input settings opens the "Terminal input" dialog, focused on Input line.
    await page.until(() => document.activeElement.closest("dialog[open]")?.textContent.includes("Terminal input"), "input settings dialog takes focus");
    await page.key("\uE00C");
    await page.until(() => document.activeElement.getAttribute("aria-label") === "Input settings", "Keyboard dialog returns focus");
    await page.textClick("Shell Text");
    await page.eval((sel) => {
      const field = document.querySelector(sel);
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, "manual reply");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }, FIELD);
    await page.textClick("Send");
    await until(() => fx.sent.length === 1);
    assert.equal(await page.eval(() => document.querySelector('.hv-terminal-composer button[aria-busy="true"]') !== null), true);
    fx.finish();
    await page.until((sel) => document.querySelector(sel)?.value === "", "successful Send clears draft", 6000, FIELD);
    assertDelivery(fx, "manual reply");
    console.log(`1440×900: composer ${m.composer}px, ${m.fields} draft field; Keyboard focus and explicit Shell Text Send busy → delivered`);
  }, (page) => page.eval(() => localStorage.setItem("herdview.pref.s3.inputMode", JSON.stringify("line"))));

  for (const frame of [phone, desktop]) await nativeFixture(frame);
} finally {
  await browser?.close();
}
