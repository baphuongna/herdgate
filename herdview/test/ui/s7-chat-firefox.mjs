// node test/ui/s7-chat-firefox.mjs /absolute/path/to/private-vite-build
//
// Slice S7a's Firefox check: the chat-ready shell on an isolated bridge with fake backends.
//   (a) a quick-reply chip fills the composer's draft and sends nothing (0 send RPCs)
//   (b) no microphone button where the browser has no SpeechRecognition (headless Firefox)
//   (c) the read-only peek opens and closes, with 0 resize/focus/send RPCs to the pane, and the
//       reading position it compared is reported
//   (d) the manifest table renders Herdr's sanitized fixture and the fixed "installed: not
//       checkable" sentence, one read per inventory plus the panel's own "Check again"
//   (e) the outcome badge claims no result: a pane with no reported status shows no badge, and a
//       pane that does report one shows only that state's word
//
// Nothing here writes to a real session: both backends are `test/helpers.ts` fakes behind
// `adapter/core.ts`, the same shape every other Firefox check uses.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);

/** The sanitized `server.agent_manifests` answer (herdr 0.9.5, protocol 22). */
const manifestFixture = {
  type: "agent_manifest_status",
  last_check_unix: 1_796_000_000,
  last_result: "checked",
  manifests: [
    {
      agent: "fixture-one",
      source: "remote:/fixture/agent-detection/remote/fixture-one.toml",
      source_kind: "remote",
      active_version: "2026.10.01.1",
      cached_remote_version: "2026.10.01.1",
      local_override_shadowing_remote: false,
      remote_update_result: "current",
      remote_last_checked_unix: 1_796_000_000,
    },
    {
      agent: "fixture-two",
      source: "local:/fixture/config/agents/fixture-two.toml",
      source_kind: "local",
      local_override_shadowing_remote: true,
      warning: "local definition shadows the remote one",
    },
  ],
};

const PANES = [
  { pane_id: "start", label: "Start pane", workspace_id: "w", tab_id: "t", agent_status: "idle" },
  // A pane whose program reports nothing at all: the outcome badge must stay silent about it.
  { pane_id: "quiet", label: "Quiet pane", workspace_id: "w", tab_id: "t" },
];

function fakeTui(focusedPaneId) {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  tui.rpc = (method, params, scope) => {
    tui.rpcResult = method === "session.snapshot"
      ? { snapshot: { focused_pane_id: focusedPaneId, panes: PANES, workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ workspace_id: "w", tab_id: "t", label: "Fixture" }] } }
      : method === "pane.read" ? { pane_id: params.pane_id, source: "visible", format: "ansi", text: `output of ${params.pane_id}\r\n$ ` }
        : method === "server.agent_manifests" ? manifestFixture
          : {};
    return rpc(method, params, scope);
  };
  return tui;
}

const step = (name) => console.log(`step: ${name}`);
const WRITE_RPC = /^(?:pane\.(?:send_|resize|focus|close|rename|split|move|swap|zoom)|agent\.prompt|agent\.start|terminal\.(?:send|keys|run|kill|label|rm)|doc\.set|workspace\.|tab\.|layout\.(?:apply|set_split_ratio)|worktree\.)/;

/** One isolated bridge + page, on the scope and snapshot the caller asks for. */
async function open(browser, scope, focusedPaneId) {
  const tui = fakeTui(focusedPaneId);
  const hc = new FakeBackend("hc");
  hc.rpcResult = { terminals: [] };
  const bridge = createBridge({ core: new HerdviewCore({ backends: [hc, tui] }), dist, vendor: dist, scope, loopback: true, token: null });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 1280, height: 900 });
  await page.until((sel) => document.querySelector(sel)?.textContent.includes("output of"), "the pane's mirror", 10_000, ".hv-tui-terminal");
  await page.until(() => !!document.querySelector('[data-testid="s7-quick-replies"]'), "the chat dock is mounted", 6000);
  return { tui, hc, bridge, page };
}

/** Every write that reached a backend, whatever the UI thought it was doing. */
const writesTo = (backends) => backends.flatMap((backend) => [
  ...backend.rpcCalls.filter(({ method }) => WRITE_RPC.test(method)).map(({ method }) => method),
  ...backend.resizes.map(() => "resize"),
  ...backend.focuses.map(() => "focus"),
  ...backend.inputs.map(() => "input"),
  ...backend.attachOpens.map(() => "attach.open"),
]);

const sends = (tui) => tui.rpcCalls.filter(({ method }) => /^(?:pane\.send_|agent\.prompt)/.test(method)).length;

let browser;
try {
  browser = await firefox();

  // ================= (a) (c) (d) (e-partial): an interactive connection on the "start" pane =================
  {
    const { tui, hc, bridge, page } = await open(browser, "act", "start");

    step("quick reply inserts into the draft, never sends");
    assert.equal(sends(tui), 0, "nothing was sent before the interaction");
    await page.textClick("Prompt bar");
    await page.until(() => [...document.querySelectorAll('textarea[aria-label="Prompt or command"]')].some((el) => el.getClientRects().length > 0), "the composer opens", 6000);
    const draft = () => page.eval(() => document.querySelector('textarea[aria-label="Prompt or command"]')?.value ?? null);
    assert.equal(await draft(), "");
    await page.textClick("continue", ".hv-s7-chip");
    assert.equal(await draft(), "continue", "the chip inserted its text into the composer's draft");
    await page.textClick("explain", ".hv-s7-chip");
    assert.equal(await draft(), "continue explain", "a second chip appends rather than replacing");
    assert.equal(sends(tui), 0, "no chip sent anything: the draft was edited only");
    assert.equal(await page.eval(() => window.localStorage.getItem("herdview.pref.s7.quickReplies")), null,
      "the default set is not written until the device edits it");
    await page.textClick("Edit replies");
    await page.until(() => [...document.querySelectorAll('textarea[aria-label="Quick replies, one per line"]')].some((el) => el.getClientRects().length > 0), "the reply editor opens", 4000);
    await page.eval(() => {
      const field = document.querySelector('textarea[aria-label="Quick replies, one per line"]');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, "yes\nno\nship it");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.textClick("Save replies");
    await page.until(() => document.querySelectorAll(".hv-s7-chip").length === 3, "the edited list is drawn", 4000);
    assert.equal(JSON.parse(await page.eval(() => window.localStorage.getItem("herdview.pref.s7.quickReplies"))).at(-1), "ship it",
      "the list is a per-device preference under s7.*");

    step("no microphone where the browser has no Web Speech");
    const speech = await page.eval(() => ({
      standard: typeof window.SpeechRecognition,
      prefixed: typeof window.webkitSpeechRecognition,
    }));
    assert.deepEqual(speech, { standard: "undefined", prefixed: "undefined" }, "headless Firefox implements neither name");
    assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, '[data-testid="s7-dictation"]'), 0,
      "the dictation control is not rendered at all");
    assert.equal(await page.eval(() => [...document.querySelectorAll("button")].some((el) => /dictat/i.test(el.getAttribute("aria-label") ?? ""))), false,
      "no button claims a microphone");

    step("peek opens, reads, closes; nothing written to the pane and the reading kept");
    // A03: scroll the mirror to a real position first, so "kept" means something.
    const scrolled = await page.eval(() => {
      const box = document.querySelector(".hv-tui-terminal")?.closest(".overflow-auto");
      if (!box) return null;
      box.scrollTop = Math.min(120, Math.max(0, box.scrollHeight - box.clientHeight));
      return { top: box.scrollTop, max: box.scrollHeight - box.clientHeight };
    });
    assert.ok(scrolled !== null, "the mirror has a scroll box");
    const skipPosition = (scrolled?.max ?? 0) === 0;
    const seenBefore = tui.rpcCalls.length;
    await page.textClick("Peek terminal");
    await page.until((sel) => !!document.querySelector(sel), "the peek opens", 6000, '[data-testid="s7-peek"]');
    await page.until((sel) => document.querySelector(sel)?.textContent.includes("output of start"), "the peek shows the pane's own text", 6000, ".hv-s7-peek__body");
    const peek = await page.eval((sel) => {
      const el = document.querySelector(sel);
      return { text: el.innerText.replace(/\s+/g, " "), position: el.querySelector('[data-testid="s7-peek-position"]')?.textContent ?? "" };
    }, '[data-testid="s7-peek"]');
    assert.match(peek.text, /read-only peek/, "the overlay says it is a reading");
    assert.match(peek.position, /Reading position (kept|moved): (?:Herdr scroll offset|this page's scroll position)/, peek.position);
    if (!skipPosition) assert.match(peek.position, /Reading position kept: this page's scroll position \(local, not Herdr's\)/, peek.position);
    const duringPeek = tui.rpcCalls.slice(seenBefore);
    assert.deepEqual(duringPeek.filter(({ method }) => !/^(?:pane\.read|session\.snapshot|server\.agent_manifests)$/.test(method)).map(({ method }) => method), [],
      "the peek asked only for reads");
    assert.equal(duringPeek.some(({ method, params }) => method === "pane.read" && params.pane_id === "start"), true,
      "the peek read the pane it belongs to");
    assert.deepEqual(writesTo([tui, hc]), [], "the peek resized, focused, typed and attached nothing");
    await page.textClick("Close peek");
    await page.until((sel) => !document.querySelector(sel), "the peek closes", 4000, '[data-testid="s7-peek"]');
    assert.equal(await page.eval((sel) => !!document.querySelector(sel), '[data-testid="s7-peek"]'), false);
    if (!skipPosition) {
      const after = await page.eval(() => document.querySelector(".hv-tui-terminal")?.closest(".overflow-auto")?.scrollTop ?? null);
      assert.equal(after, scrolled.top, "the mirror is still where the reader left it");
    }

    step("manifests from the sanitized fixture, plus the fixed sentence");
    const manifestReads = () => tui.rpcCalls.filter(({ method }) => method === "server.agent_manifests").length;
    await page.textClick("Agent manifests");
    await page.until((sel) => !!document.querySelector(sel), "the manifest panel opens", 6000, '[data-testid="s7-manifests"]');
    await page.until((sel) => document.querySelector(sel)?.querySelectorAll("tbody tr").length === 2, "both rows drawn", 6000, '[data-testid="s7-manifests"]');
    const table = await page.eval((sel) => [...document.querySelectorAll(`${sel} tbody tr`)].map((row) => row.innerText.replace(/\s+/g, " ")), '[data-testid="s7-manifests"]');
    assert.match(table[0], /fixture-one 2026\.10\.01\.1 remote current/, JSON.stringify(table));
    assert.match(table[1], /fixture-two — local local override local definition shadows the remote one/, JSON.stringify(table));
    assert.match(await page.eval((sel) => document.querySelector(sel)?.textContent ?? "", '[data-testid="s7-manifests-installed"]'),
      /Đã cài trên máy này: chưa kiểm được/, "the fixed sentence is there verbatim");
    assert.equal(manifestReads(), 1, "one manifest read for the confirmed inventory");
    await page.textClick("Check again");
    await until(() => manifestReads() === 2, 6000);
    await page.textClick("Close");

    step("the outcome badge reports the pane's own state and nothing else");
    const badge = await page.eval(() => {
      const claimed = document.querySelector('[data-testid="s7-outcome"]');
      return { state: claimed?.getAttribute("data-state") ?? null, text: claimed?.innerText.replace(/\s+/g, " ") ?? null };
    });
    assert.equal(badge.state, "idle", "the pane reported idle, so the badge says Ready");
    assert.match(badge.text ?? "", /Ready/);
    for (const verdict of ["Sent", "Success", "Failed", "Passed", "OK"]) {
      assert.equal((badge.text ?? "").includes(verdict), false, `no verdict about a command: ${verdict}`);
    }
    assert.deepEqual(writesTo([tui, hc]), [], "the whole interactive page wrote nothing to a backend");
    assert.equal(sends(tui), 0, "no prompt, key or text reached a pane");
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
  }

  // ================= (e) (a-readonly): a read connection on the pane with no reported status =================
  {
    const { tui, hc, bridge, page } = await open(browser, "read", "quiet");

    step("no status, no badge");
    assert.equal(await page.eval((sel) => !!document.querySelector(sel), '[data-testid="s7-outcome"]'), false,
      "a pane that reports no status gets no outcome badge");
    assert.match(await page.eval((sel) => document.querySelector(sel)?.innerText ?? "", '[data-testid="s7-outcome-empty"]'), /No status yet/,
      "the dock says so instead of guessing");

    step("a read connection still fills the draft, and Send stays blocked");
    await page.textClick("Prompt bar");
    await page.until(() => document.body.innerText.includes("Read-only session"), "the read-only notice", 6000);
    assert.equal(await page.eval(() => !![...document.querySelectorAll("button")].find((el) => el.innerText.trim() === "Send")), false,
      "a read connection has no Send button before there is a draft");
    await page.textClick("continue", ".hv-s7-chip");
    // The dock wrote the draft: the composer now shows it, read-only, and Send is still refused.
    await page.until(() => !!document.querySelector('textarea[aria-label="Prompt or command"]'), "the draft reaches the composer", 6000);
    assert.equal(await page.eval(() => document.querySelector('textarea[aria-label="Prompt or command"]')?.value ?? null), "continue",
      "the chip inserted into the same draft the composer shows, on a read connection");
    const sendState = await page.eval(() => {
      const send = [...document.querySelectorAll("button")].find((el) => el.innerText.trim() === "Send");
      return send ? { disabled: send.disabled } : null;
    });
    assert.deepEqual(sendState, { disabled: true }, "Send is drawn and stays blocked on scope=read");
    assert.equal(sends(tui), 0, "and nothing was sent");

    assert.deepEqual(writesTo([tui, hc]), [], "a read connection writes nothing");
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
  }

  console.log(`Firefox ${browser.ver}: S7a chat shell — chips insert (0 sends), no mic without Web Speech, peek is a read, manifests from the fixture, no outcome without a status`);
} finally {
  await browser?.close();
}
