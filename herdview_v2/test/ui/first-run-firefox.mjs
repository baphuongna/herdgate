// Kit-first ticket 07: First run (no machine yet), loaded from the Gateway static export so a pristine
// browser truly starts with zero machines (no local bridge, no saved devices, no cached inventory).
// Run: cd herdview_v2 && node scripts/build-export.ts && FIREFOX_BIN=... node test/ui/first-run-firefox.mjs
//      (or `FIREFOX_BIN=... npm run verify -- --out /tmp/hv-verify-07 --only first-run`)
// Proves:
//   1. Empty AppShell frame (empty sidebar "No machine yet.", no Needs-you list) + 3-step single card
//      ("Where is it?" -> "Pair this browser" -> "Open a pane") with the real local-bridge command.
//   2. Shots at 1440x900 and 390x844 in dark and light under tickets/07-shots/, zero sideways scroll at 390,
//      and WCAG AA contrast >= 4.5 across First Run & sidebar in both themes.
//   3. Live language switch on the page (English default -> Tiếng Việt -> English).
//   4. Validation of bad bridge URLs + Gate URL hint; failed Gate pair keeps typed token for Try again without leaking it.
//   5. Real Cloud Gate pairing walks Step 1 -> Step 2 -> lands directly on Workbench (/w) of the new cloud machine.
//   6. Real local bridge connect in Step 1 ("This machine") lands directly on Workbench (/w) of the local machine.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import { extname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { HerdviewCore } from "../../adapter/core.ts";
import { decode, encode } from "../../src/lib/protocol/envelope.ts";
import { TESTID } from "../../scripts/testids.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

const FR = TESTID.firstRun;
const W = TESTID.workbench;
const S = TESTID.shell;
const id = (value) => `[data-testid="${value}"]`;
const EXPORT = fileURLToPath(new URL("../../out-next/", import.meta.url));
const SHOTS = new URL("../../../docs/specs/2026-12-12-herdview-v2-kit-first/tickets/07-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const OWNER_TOKEN = "local-first-run-owner-token-not-for-prod";
const DEVICE_SECRET = "local-first-run-device-secret";
const bytesOf = (text) => new TextEncoder().encode(text);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

/** Self-contained loopback Gateway (static export + `/v1/device/ws` owner pairing & device relay to HerdviewCore). */
async function startLoopbackGate(webRoot, core) {
  const root = resolve(webRoot);
  const room = { roomId: "r-cloud-1", name: "Cloud box", online: true, scope: null };
  let paired = null;

  const serveFile = (pathname) => {
    const clean = decodeURIComponent(pathname.split("?")[0]).replace(/^\/+/, "");
    const candidates = [
      join(root, clean),
      join(root, clean, "index.html"),
      join(root, `${clean}.html`),
      join(root, "index.html"),
    ];
    for (const candidate of candidates) {
      const abs = resolve(candidate);
      if (!abs.startsWith(root)) continue;
      if (existsSync(abs) && statSync(abs).isFile()) return abs;
    }
    return null;
  };

  const server = http.createServer((req, res) => {
    const file = serveFile(req.url ?? "/");
    if (!file) { res.writeHead(404); res.end("Not found"); return; }
    const ext = extname(file);
    res.writeHead(200, {
      "content-type": MIME[ext] ?? "application/octet-stream",
      "content-security-policy": "default-src 'none'; script-src 'self' 'unsafe-inline'; worker-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self' ws: wss:; base-uri 'none'; form-action 'none'",
    });
    res.end(readFileSync(file));
  });

  const wss = new WebSocketServer({ server, path: "/v1/device/ws" });
  wss.on("connection", (ws) => {
    let channel = null;
    let seq = 0;
    const send = (obj) => { if (ws.readyState === ws.OPEN) ws.send(encode(obj)); };

    ws.on("message", (raw) => {
      const msg = decode(raw.toString());
      if (!msg) return;

      if (msg.t === "hello" && typeof msg.accountToken === "string") {
        if (msg.accountToken !== OWNER_TOKEN) { ws.close(4001, "unknown account token"); return; }
        send({ t: "hello", session: "s-owner", resumed: false, agents: [room], device: null, stream: null });
        return;
      }

      if (msg.t === "pair.begin") {
        paired = { id: "dev-first-run-1", roomId: msg.roomId, name: msg.name, scope: msg.scope };
        send({ t: "pair.granted", device: paired, deviceSecret: DEVICE_SECRET });
        return;
      }

      if (msg.t === "hello" && typeof msg.device === "string") {
        if (!paired || msg.device !== paired.id || msg.deviceSecret !== DEVICE_SECRET) {
          ws.close(4001, "unknown device credentials");
          return;
        }
        send({
          t: "hello",
          session: "s-device",
          resumed: false,
          agents: [{ ...room, scope: paired.scope }],
          device: paired,
          stream: { gen: "g1", seq: 0 },
        });
        channel = {
          device: paired.id,
          scope: paired.scope,
          send: (payload) => { seq += 1; send({ t: "frame", seq, payload }); },
        };
        return;
      }

      if (msg.t === "frame" && channel) {
        core.handle(channel, msg.payload);
      }
    });

    ws.on("close", () => {
      if (channel) core.dropDevice(channel.device);
    });
  });

  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const { port } = server.address();
  return {
    base: `http://127.0.0.1:${port}`,
    endpoint: `ws://127.0.0.1:${port}/v1/device/ws`,
    ownerToken: OWNER_TOKEN,
    ownerLeaked: (text) => text.includes(OWNER_TOKEN),
    close: async () => {
      for (const client of wss.clients) client.terminate();
      await new Promise((done) => wss.close(() => server.close(done)));
      core.close();
    },
  };
}

const until = async (check, label, ms = 10_000) => {
  for (let waited = 0; waited < ms; waited += 50) { if (await check()) return; await delay(50); }
  throw new Error(`timed out: ${label}`);
};

const setIn = (page, selector, value) => page.eval((s, v) => {
  const el = document.querySelector(`${s} input, input${s}`) ?? document.querySelector(s);
  if (!el) throw new Error(`no input matching ${s}`);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}, selector, value);

/** WCAG contrast of every visible text node inside `rootSel`, painted over its nearest opaque ancestor. */
const contrastOf = (page, rootSel) => page.eval((sel) => {
  const parse = (css) => {
    const m = /rgba?\(([^)]+)\)/.exec(css || "");
    if (!m) return null;
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
  };
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });
  const lum = ({ r, g, b }) => [r, g, b].map((c) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const bgOf = (el) => {
    const stack = [];
    for (let node = el; node; node = node.parentElement) {
      const c = parse(getComputedStyle(node).backgroundColor);
      if (c && c.a > 0) stack.push(c);
      if (c && c.a >= 1) break;
    }
    return stack.reverse().reduce((acc, c) => over(c, acc), { r: 17, g: 17, b: 19, a: 1 });
  };
  const root = document.querySelector(sel);
  if (!root) return { n: 0, min: 0, worst: "missing root" };
  let min = Infinity, worst = "", n = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    if (!node.nodeValue.trim()) continue;
    const el = node.parentElement;
    if (!el || el.closest('[aria-hidden="true"], .sr-only')) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || parseFloat(style.opacity) === 0) continue;
    const fg = parse(style.color);
    if (!fg) continue;
    const bg = bgOf(el);
    const painted = fg.a < 1 ? over(fg, bg) : fg;
    const l1 = lum(painted), l2 = lum(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    n += 1;
    if (ratio < min) { min = ratio; worst = `${el.tagName} "${node.nodeValue.trim().slice(0, 32)}" ${ratio.toFixed(2)}`; }
  }
  return { n, min, worst };
}, rootSel);

const setTheme = async (page, url, scheme) => {
  await page.eval((theme) => { localStorage.setItem("herdview.pref.s8.theme", JSON.stringify(theme)); }, scheme);
  await page.navigate(url);
  await page.until((s) => !!document.querySelector(s), "first run screen", 12_000, id(FR.screen));
  await page.until((s) => document.documentElement.dataset.theme === s, `theme ${scheme}`, 5000, scheme);
  await delay(300);
};

if (!existsSync(new URL("index.html", `file://${EXPORT}`))) {
  throw new Error(`no static export at ${EXPORT}: run node scripts/build-export.ts first (verify's export lane does)`);
}

// Cloud host fixture: one terminal on a paired cloud host.
const cloudHc = new FakeBackend("hc");
cloudHc.rpcHandler = (method) => (method === "terminal.list"
  ? { machines: [{ id: "local", name: "Cloud box", state: "connected", target: "local" }], terminals: [{ address: "c1", name: "Cloud shell", on: "local" }] }
  : null);

/** Self-contained loopback local bridge (`/ws`, exact envelope `transport.ts` speaks) over HerdviewCore. */
async function startLoopbackBridge(core) {
  const server = http.createServer((_req, res) => { res.writeHead(404); res.end(); });
  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws) => {
    const send = (obj) => { if (ws.readyState === ws.OPEN) ws.send(encode(obj)); };
    const channel = {
      device: "local-bridge-1",
      scope: "act",
      send: (payload) => send({ t: "frame", payload }),
    };
    ws.on("message", (raw) => {
      const msg = decode(raw.toString());
      if (!msg) return;
      if (msg.t === "hello") { send({ t: "hello" }); return; }
      if (msg.t === "frame") core.handle(channel, msg.payload);
    });
    ws.on("close", () => core.dropDevice(channel.device));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address();
  return {
    wsUrl: `ws://127.0.0.1:${port}/ws`,
    close: async () => {
      for (const client of wss.clients) client.terminate();
      await new Promise((done) => wss.close(() => server.close(done)));
      core.close();
    },
  };
}

// Local bridge fixture: one terminal on a loopback bridge.
const localHc = new FakeBackend("hc");
localHc.rpcHandler = (method) => (method === "terminal.list" ? { terminals: [{ address: "l1", name: "Local shell" }] } : null);
const localBridge = await startLoopbackBridge(new HerdviewCore({ backends: [localHc] }));
const localWsUrl = localBridge.wsUrl;

const gate = await startLoopbackGate(EXPORT, new HerdviewCore({ backends: [cloudHc] }));
let browser;
try {
  browser = await firefox();

  // 1. Pristine desktop load: First Run shows inside AppShell with empty sidebar & 3-step card.
  const page = await browser.page(`${gate.base}/`, DESKTOP);
  await page.until((s) => !!document.querySelector(s), "first run screen", 15_000, id(FR.screen));
  assert.equal(await page.eval((s) => document.querySelector(s)?.textContent?.trim(), id(FR.sidebarEmpty)), "No machine yet.", "empty sidebar says No machine yet.");
  assert.equal(await page.eval((s) => !!document.querySelector(s), id(S.needsYouBlock)), false, "no Needs-you block in empty sidebar (ticket 16: the footer button stays)");
  const steps = await page.eval((s) => [...document.querySelectorAll(s)].map((el) => ({ step: el.dataset.step, state: el.dataset.state })), id(FR.step));
  assert.deepEqual(steps, [
    { step: "1", state: "active" },
    { step: "2", state: "upcoming" },
    { step: "3", state: "upcoming" },
  ], "three steps in one card starting at step 1");
  assert.match(await page.eval((s) => document.querySelector(s).textContent, id(FR.screen)), /npm --prefix herdview_v2 start/, "real local-bridge command shown");

  // 2. Shots + AA contrast at 1440 (dark & light).
  for (const scheme of ["dark", "light"]) {
    await setTheme(page, `${gate.base}/`, scheme);
    writeFileSync(new URL(`first-run-1440-${scheme}.png`, SHOTS), await page.screenshot());
    const mainC = await contrastOf(page, id(FR.screen));
    const sideC = await contrastOf(page, id(S.sidebar));
    console.log(`contrast first-run 1440 ${scheme}: main ${mainC.min.toFixed(2)} (${mainC.worst}) | side ${sideC.min.toFixed(2)} (${sideC.worst})`);
    assert.ok(mainC.min >= 4.5, `first-run 1440 ${scheme} contrast: ${mainC.min.toFixed(2)} ${mainC.worst}`);
    assert.ok(sideC.min >= 4.5, `sidebar 1440 ${scheme} contrast: ${sideC.min.toFixed(2)} ${sideC.worst}`);
  }
  await setTheme(page, `${gate.base}/`, "dark");

  // 3. Phone (390x844): shots + zero sideways scroll + AA contrast in dark & light.
  const phone = await browser.page(`${gate.base}/`, PHONE);
  for (const scheme of ["dark", "light"]) {
    await setTheme(phone, `${gate.base}/`, scheme);
    assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, `no horizontal overflow at 390 ${scheme}`);
    writeFileSync(new URL(`first-run-390-${scheme}.png`, SHOTS), await phone.screenshot());
    const phoneC = await contrastOf(phone, id(FR.screen));
    console.log(`contrast first-run 390 ${scheme}: ${phoneC.min.toFixed(2)} (${phoneC.worst})`);
    assert.ok(phoneC.min >= 4.5, `first-run 390 ${scheme} contrast: ${phoneC.min.toFixed(2)} ${phoneC.worst}`);
  }
  await phone.close();

  // 4. Language switch on the page: English default -> Tiếng Việt -> English.
  assert.match(await page.eval((s) => document.querySelector(s).textContent, id(FR.screen)), /Connect your first machine/);
  await page.click(`${id(FR.langSwitch)} button[data-lang="vi"]`);
  await page.until((s) => /Kết nối máy đầu tiên/.test(document.querySelector(s)?.textContent ?? ""), "switched to Vietnamese", 8000, id(FR.screen));
  assert.equal(await page.eval((s) => document.querySelector(s)?.textContent?.trim(), id(FR.sidebarEmpty)), "Chưa có máy nào.", "sidebar updated to Vietnamese");
  await page.click(`${id(FR.langSwitch)} button[data-lang="en"]`);
  await page.until((s) => /Connect your first machine/.test(document.querySelector(s)?.textContent ?? ""), "switched back to English", 8000, id(FR.screen));

  // 5. Local bridge validation: bad URL and Gate URL refused cleanly.
  await setIn(page, id(FR.bridgeUrl), "http://not-a-ws");
  await page.click(id(FR.bridgeConnect));
  await page.until((s) => !!document.querySelector(s), "bad bridge error", 5000, id(FR.error));
  assert.match(await page.eval((s) => document.querySelector(s).textContent, id(FR.error)), /ws:\/\/ or wss:\/\//);
  await setIn(page, id(FR.bridgeUrl), "wss://gate.example.test/v1/device/ws");
  await page.click(id(FR.bridgeConnect));
  assert.match(await page.eval((s) => document.querySelector(s).textContent, id(FR.error)), /Cloud Gate/);

  // 6. Cloud Gate pairing on First Run: error keeps token for Try again; real pairing lands on Workbench (/w).
  await page.eval((s) => [...document.querySelectorAll(`${s} [role="radio"]`)].find((el) => /Cloud Gate/i.test(el.textContent))?.click(), id(FR.mode));
  await page.until((s) => !!document.querySelector(s), "Cloud Gate inputs", 5000, id(FR.gateUrl));

  await setIn(page, id(FR.gateUrl), "ws://127.0.0.1:9");
  await setIn(page, id(FR.ownerToken), "keep-this-token-on-failure");
  await page.click(id(FR.loadHosts));
  await page.until((s) => !!document.querySelector(s), "pair error shown", 20_000, id(FR.pairError));
  assert.equal(await page.eval((s) => document.querySelector(`${s} input, input${s}`)?.value ?? "", id(FR.ownerToken)), "keep-this-token-on-failure", "token kept for Try again");
  assert.equal(await page.eval(() => document.body.innerText.includes("keep-this-token-on-failure")), false, "token never drawn");

  await setIn(page, id(FR.gateUrl), gate.endpoint);
  await setIn(page, id(FR.ownerToken), gate.ownerToken);
  await page.click(id(FR.loadHosts));
  await page.until((s) => [...document.querySelectorAll(s)].some((el) => el.dataset.step === "2" && el.dataset.state === "active"), "Step 2 active", 10_000, id(FR.step));
  const secrets = await page.eval(() => JSON.stringify({
    text: document.body.innerText, html: document.documentElement.outerHTML, storage: { ...localStorage },
    inputs: [...document.querySelectorAll("input")].map((input) => input.value),
  }));
  assert.equal(gate.ownerLeaked(secrets), false, "owner token never leaked");
  await page.eval(() => {
    const radio = [...document.querySelectorAll('[role="radio"]')].find((el) => el.textContent.trim() === "Read and act");
    if (!radio) throw new Error("no Read and act option");
    radio.click();
  });
  await page.eval(() => {
    const box = document.querySelector('input[type="checkbox"]');
    if (box && !box.checked) box.click();
  });
  await page.until((s) => document.querySelector(s)?.disabled === false, "Pair device enabled", 5000, id(FR.pairSubmit));
  await page.click(id(FR.pairSubmit));

  // Lands directly on the Workbench of the newly paired cloud machine!
  await page.until((s) => !!document.querySelector(s) && window.location.pathname === "/w", "landed on Workbench after pairing", 15_000, id(W.screen));
  await until(() => cloudHc.attachOpens.length >= 1, "cloud terminal attached", 15_000);
  const { device, params } = cloudHc.attachOpens.at(-1);
  cloudHc.streamOf(device, params.terminal).push(bytesOf("paired-ok$ "));
  await page.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("paired-ok$"), "paired machine terminal live", 10_000);
  await page.close();

  // 7. Second pristine tab: connecting a real local bridge from Step 1 lands directly on Workbench (/w).
  const localTab = await browser.page(`${gate.base}/`, DESKTOP);
  await localTab.eval(() => { localStorage.clear(); sessionStorage.clear(); });
  await localTab.navigate(`${gate.base}/`);
  await localTab.until((s) => !!document.querySelector(s), "first run on fresh tab", 15_000, id(FR.screen));
  await setIn(localTab, id(FR.bridgeUrl), localWsUrl);
  await localTab.click(id(FR.bridgeConnect));
  await localTab.until((s) => !!document.querySelector(s) && window.location.pathname === "/w", "landed on Workbench after local bridge connect", 15_000, id(W.screen));
  await until(() => localHc.attachOpens.length >= 1, "local bridge terminal attached", 15_000);
  const localOpen = localHc.attachOpens.at(-1);
  localHc.streamOf(localOpen.device, localOpen.params.terminal).push(bytesOf("local-ok$ "));
  await localTab.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("local-ok$"), "local machine terminal live", 10_000);
  await localTab.close();

  console.log("first-run (ticket 07): ok (empty sidebar, 3-step card, dark/light 1440/390 AA, vi/en switch, Cloud Gate + Local bridge land on Workbench)");
} finally {
  await browser?.close();
  await gate.close();
  await localBridge.close();
}
