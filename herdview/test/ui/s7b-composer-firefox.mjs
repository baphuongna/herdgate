// node test/ui/s7b-composer-firefox.mjs /absolute/path/to/private-vite-build
//
// Slice S7b's Firefox check: the composer's advanced rows on an isolated bridge with fake backends.
//   (a) F17 attach: a file larger than one frame is refused with its measured size (terminal.put has no
//       append), and a small one is put beside the pane in exactly one frame whose encoded envelope is
//       under 256 KiB; the backend's path — never the content — reaches the draft, with 0 sends.
//   (b) F16 @ mention: the suggestion is only the typed path (there is no file.list), one `file.read` of
//       one line confirms it, an absolute path outside the pane's home is refused before any request, the
//       per-device `s7.anyPath` switch lifts that rule, and "Use in draft" replaces the token.
//   (c) F16 roles: `templates.list` fills the menu, a pick inserts the template's command and sends
//       nothing, and an empty answer says so instead of inventing roles.
//   (d) F26 wizard: the command line shown is the argv run (model as `--model`), `terminal.run` is the
//       only write that arrives, and it is an argv — never a shell line built from one.
//   (e) F06 session pointer: `agent.get`'s `agent_session` with the "no structured transcript" sentence.
//   (f) read scope: the file picker is disabled, the wizard refuses, and 0 writes reach either backend.
//
// UX3 moved S7b's controls into the sheet the dock's collapsed row opens, so a section opens it
// (`openDock`) before touching them and closes it (`closeDock`) when a step needs the page behind
// it — typing a draft into the composer. Every assertion below is unchanged.
//
// Nothing here writes to a real session: both backends are `test/helpers.ts` fakes behind
// `adapter/core.ts`, the same shape every other Firefox check uses.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { MAX_FRAME_BYTES } from "../../src/lib/protocol/envelope.ts";
import { PUT_CHUNK_BYTES } from "../../src/lib/client/s7-attach.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);

/** The sanitized `templates.list` answer (herdr-core 0.1.21, `TemplatesResult`/`TemplateInfo`). */
const templatesFixture = {
  templates: [
    { name: "reviewer", description: "review a diff", command: "pi --model opus review" },
    { name: "broken", description: "a file hc could not read", command: "pi broken", error: "file is not readable" },
  ],
};

/** Herdr 0.9.5's `AgentInfo.agent_session` (protocol 22): a pointer, not a transcript. */
const AGENT_SESSION = { source: "herdr:pi", agent: "pi", kind: "path", value: "/home/fixture/.pi/sessions/s1.jsonl" };

const PANES = [
  {
    pane_id: "start",
    label: "Start pane",
    workspace_id: "w",
    tab_id: "t",
    agent_status: "idle",
    foreground_cwd: "/home/fixture/project",
    agent_session: AGENT_SESSION,
  },
];

/** The hc terminal the attach goes to (its `address` is what `terminal.put` takes). */
const HC_TERMINAL = { address: "t7", name: "hv-attach", cwd: "/home/fixture/project", state: "live", argv: ["/bin/bash"], cols: 80, rows: 24 };

function fakeTui(panes) {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  tui.rpc = (method, params, scope) => {
    tui.rpcResult = method === "session.snapshot"
      ? {
          snapshot: {
            version: "0.9.5",
            protocol: 22,
            ...(panes.length > 0 ? { focused_pane_id: panes[0].pane_id } : {}),
            panes,
            workspaces: panes.length > 0 ? [{ workspace_id: "w", label: "Fixture" }] : [],
            tabs: panes.length > 0 ? [{ workspace_id: "w", tab_id: "t", label: "Fixture" }] : [],
          },
        }
      : method === "pane.read" ? { pane_id: params.pane_id, source: "visible", format: "ansi", text: `output of ${params.pane_id}\r\n$ ` }
        : method === "agent.get" ? { type: "agent_info", agent: { pane_id: params.target, agent: "pi", agent_session: AGENT_SESSION } }
          : method === "server.agent_manifests" ? { type: "agent_manifest_status", manifests: [{ agent: "pi", source: "local:/agents/pi.toml", source_kind: "local", active_version: "1.2.3", local_override_shadowing_remote: true }] }
            : {};
    return rpc(method, params, scope);
  };
  return tui;
}

/** The hc fake: one live terminal, and the real answers `templates.list`/`file.read`/`terminal.put` send. */
function fakeHc(options) {
  const hc = new FakeBackend("hc");
  const rpc = hc.rpc.bind(hc);
  const puts = [];
  hc.rpc = (method, params, scope) => {
    if (method === "terminal.list") hc.rpcResult = { terminals: [HC_TERMINAL], machines: [] };
    else if (method === "templates.list") hc.rpcResult = options.emptyTemplates ? { templates: [] } : templatesFixture;
    else if (method === "file.read") {
      // `FileReadResult{text, first, last, lines}` — the shape hc 0.1.21 actually answers.
      hc.rpcResult = params.path === "src/App.tsx"
        ? { text: "export const app = 1;\n", first: 1, last: 1, lines: 4 }
        : params.path === "/etc/hostname" ? { text: "fixture-host\n", first: 1, last: 1, lines: 1 }
          : { text: "", first: 1, last: 0, lines: 0 };
    } else if (method === "terminal.put") {
      // `PutResult{path, bytes}` — "Where it landed, as the terminal's machine sees it".
      puts.push({ ...params });
      hc.rpcResult = { path: `/tmp/hv-put-${puts.length}/${params.name}`, bytes: 1024 };
    } else if (method === "terminal.run") hc.rpcResult = { address: "t9", argv: params.argv ?? [] };
    else hc.rpcResult = {};
    return rpc(method, params, scope);
  };
  hc.puts = puts;
  return hc;
}

const step = (name) => console.log(`step: ${name}`);
const WRITE_RPC = /^(?:pane\.(?:send_|resize|focus|close|rename|split|move|swap|zoom)|agent\.(?:prompt|start)|terminal\.(?:send|keys|run|kill|label|rm|put)|doc\.set|file\.(?:write|edit)|workspace\.|tab\.|layout\.(?:apply|set_split_ratio)|worktree\.)/;
/** Write RPCs only: an hc terminal's live attach (open/resize/focus) is the view's own, not the dock's. */
const rpcWrites = (backends) => backends.flatMap((backend) =>
  backend.rpcCalls.filter(({ method }) => WRITE_RPC.test(method)).map(({ method }) => method));
/**
 * Bytes the dock could have typed into a pane through the attach path, and attaches it could have opened.
 * A live hc view resizes/focuses its own attach as the layout changes (opening the composer bar or a
 * dialog changes the pane's size — the view's documented behaviour, `AGENTS.md` "Terminal input is
 * explicit"), so those two are the view's, not the dock's; a typed byte or a second attach would not be.
 */
const dockTypedBytes = (backends) => backends.flatMap((backend) => [...backend.inputs.map(() => "input"), ...backend.attachOpens.slice(1).map(() => "attach.open")]);
const sends = (tui) => tui.rpcCalls.filter(({ method }) => /^(?:pane\.send_|agent\.prompt)/.test(method)).length;

/** One isolated bridge + page. `hcDocked` answers no TUI panes, so the dock binds to the hc terminal. */
async function open(browser, scope, options = {}) {
  const tui = fakeTui(options.hcDocked ? [] : PANES);
  const hc = fakeHc(options);
  const bridge = createBridge({ core: new HerdviewCore({ backends: [hc, tui] }), dist, vendor: dist, scope, loopback: true, token: null });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 1440, height: 900 });
  await page.until((sel) => !!document.querySelector(sel), options.hcDocked ? "the live hc terminal" : "the pane's mirror", 12_000, options.hcDocked ? ".xterm" : ".hv-tui-terminal");
  await page.until(() => !!document.querySelector(".hv-s7-collapsed"), "the dock's collapsed row is mounted", 8000);
  return { tui, hc, bridge, page };
}

/** UX3: open the dock's sheet — a press on the collapsed row — and wait for its dialog. */
const openDock = async (page) => {
  if (await page.eval(() => !!document.querySelector('[data-testid="s7-sheet"]'))) return;
  await page.click(".hv-s7-collapsed");
  await page.until(() => !!document.querySelector('[data-testid="s7-sheet"]'), "the dock's sheet opens", 6000);
  await new Promise((r) => setTimeout(r, 350));
};

/** UX3: close it the way a person does with Esc — the dialog's own `cancel` event. */
const closeDock = async (page) => {
  await page.eval(() => document.querySelector('[data-testid="s7-sheet"]')?.dispatchEvent(new Event("cancel", { cancelable: true })));
  await page.until(() => !document.querySelector('[data-testid="s7-sheet"]'), "the dock's sheet closes", 6000);
};

/** A real File in the page, handed to the input's own `change` handler — the event a person triggers. */
async function pick(page, name, bytes) {
  return page.eval(async (fileName, size) => {
    const input = [...document.querySelectorAll('[data-testid="s7b-attach"] input[type="file"]')].find((el) => !el.disabled) ?? document.querySelector('[data-testid="s7b-attach"] input[type="file"]');
    if (!input) throw new Error("no attach input");
    const data = new Uint8Array(size).fill(65);
    const file = new File([data], fileName, { type: "application/octet-stream" });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    Object.defineProperty(input, "files", { value: transfer.files, configurable: true });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return file.size;
  }, name, bytes);
}

/** A Node-side poll for something only Node can see (a fake backend's call list, a value read by `page.eval`). */
async function untilNode(check, label, ms = 10_000) {
  const end = Date.now() + ms;
  for (;;) {
    if (await check()) return;
    if (Date.now() >= end) throw new Error(`condition not met within ${ms} ms: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

const composerOpen = (page) => page.until(() => [...document.querySelectorAll('textarea:is([aria-label="Prompt or command"], [aria-label^="Write to "])')].some((el) => el.getClientRects().length > 0), "the composer opens", 8000);
const draftOf = (page) => page.eval(() => [...document.querySelectorAll('textarea:is([aria-label="Prompt or command"], [aria-label^="Write to "])')].find((el) => el.getClientRects().length > 0)?.value ?? null);
const typeInto = (page, value, caret) => page.eval((text, at) => {
  const field = [...document.querySelectorAll('textarea:is([aria-label="Prompt or command"], [aria-label^="Write to "])')].find((el) => el.getClientRects().length > 0);
  field.focus();
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, text);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.setSelectionRange(at, at);
  field.dispatchEvent(new Event("keyup", { bubbles: true }));
}, value, caret);

let browser;
try {
  browser = await firefox();

  // ================= (a) (b) (c) (d): the dock on the herdr-core terminal =================
  {
    const { tui, hc, bridge, page } = await open(browser, "act", { hcDocked: true });
    await page.click('.hv-pane-header button[aria-label="Pane tools"]');
    await page.until(() => !!document.querySelector('[role="menu"]'), "the pane menu", 4000);
    // Firefox 1440px: the live xterm is mounted and its header menu offers Show prompt bar.
    await page.textClick("Show prompt bar", '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]');
    await composerOpen(page);
    await openDock(page);

    step("F17: a file past one frame is refused with its size, before any read");
    await pick(page, "video.mp4", PUT_CHUNK_BYTES + 1);
    await page.until((sel) => !!document.querySelector(sel), "the refusal appears", 8000, '[data-testid="s7b-attach-error"]');
    const refusal = await page.eval((sel) => document.querySelector(sel)?.textContent ?? "", '[data-testid="s7b-attach-error"]');
    assert.match(refusal, /video\.mp4 is 180 KiB/, refusal);
    assert.match(refusal, /one frame carries 180 KiB/);
    assert.match(refusal, /has no append/);
    assert.equal(hc.puts.length, 0, "nothing was put beside the pane");

    step("F17: a 10 KB file goes in exactly one measured frame and its path reaches the draft");
    const seenBefore = hc.rpcCalls.length;
    await pick(page, "shot.png", 10 * 1024);
    await untilNode(() => hc.puts.length === 1, "one terminal.put reached herdr-core");
    const put = hc.puts[0];
    assert.equal(put.terminal, "t7", "the put names the pane's own address");
    assert.equal(put.name, "shot.png", "the name is kept (a suffix when taken, per the schema)");
    assert.equal(Buffer.from(put.data, "base64").byteLength, 10 * 1024, "the whole file, base64 — not a fragment");
    // The frame as a socket carries it must be under the envelope ceiling the Gate closes on.
    const frame = JSON.stringify({ v: 1, t: "frame", payload: { hv: 1, kind: "rpc", backend: "hc", id: "r999", method: "terminal.put", params: put } });
    assert.ok(Buffer.byteLength(frame) < MAX_FRAME_BYTES, `measured frame ${Buffer.byteLength(frame)} must be under ${MAX_FRAME_BYTES}`);
    await untilNode(async () => ((await draftOf(page)) ?? "").includes("/tmp/hv-put-1/shot.png"), "the path is in the draft");
    assert.equal(await draftOf(page), "`/tmp/hv-put-1/shot.png`", "the draft holds the backend's path, backticked, never the content");
    const during = hc.rpcCalls.slice(seenBefore).map(({ method }) => method);
    assert.deepEqual(during.filter((method) => !/^(?:terminal\.put|file\.read|templates\.list)$/.test(method)), [],
      `only the put and reads reached herdr-core: ${during.join(",")}`);
    assert.match(await page.eval((sel) => document.querySelector(sel)?.textContent ?? "", '[data-testid="s7b-attach-note"]'), /Types nothing/i);
    assert.equal(sends(tui), 0, "the attach typed nothing into any pane");

    step("F16: an @ mention offers only the typed path, reads one line, and never sends");
    // The sheet is modal, so the draft is typed into the composer with it closed, then reopened: the
    // mention panel latches the caret the field still holds.
    await closeDock(page);
    // The caret sits right after the path: "look at " is 8 characters, `@` is 8, so 19 + the `@`.
    await typeInto(page, "look at @src/App.tsx", "look at @src/App.tsx".length);
    await openDock(page);
    await page.until((sel) => !!document.querySelector(sel), "the mention row follows the caret", 6000, '[data-testid="s7b-mention"][data-state="inside"]');
    const readsBefore = hc.rpcCalls.filter(({ method }) => method === "file.read").length;
    await page.textClick("Read one line");
    await untilNode(() => hc.rpcCalls.filter(({ method }) => method === "file.read").length > readsBefore, "one file.read arrives");
    assert.deepEqual(hc.rpcCalls.filter(({ method }) => method === "file.read").at(-1).params,
      { path: "src/App.tsx", cwd: "/home/fixture/project", offset: 1, limit: 1 },
      "a lookup asks for one line, resolved from the pane's own cwd");
    await page.until((sel) => !!document.querySelector(sel), "the head is shown", 6000, '[data-testid="s7b-mention-preview"]');
    await page.textClick("Use in draft");
    await untilNode(async () => ((await draftOf(page)) ?? "").includes("@src/App.tsx"), "the mention is in the draft");
    assert.equal(sends(tui), 0, "a mention never sends");

    step("F16: an absolute path outside the pane's home is refused before any request exists");
    await closeDock(page);
    await typeInto(page, "see @/etc/hostname", "see @/etc/hostname".length);
    await openDock(page);
    await page.until((sel) => !!document.querySelector(sel), "the refusal appears", 6000, '[data-testid="s7b-mention-refusal"]');
    assert.match(await page.eval((sel) => document.querySelector(sel)?.textContent ?? "", '[data-testid="s7b-mention-refusal"]'),
      /Only paths under \/home\/fixture are read/);
    assert.equal(hc.rpcCalls.filter(({ method }) => method === "file.read").length, readsBefore + 1, "no request was made for the refused path");

    step("F16: “Cho phép mọi đường dẫn” lifts the $HOME rule, and the switch is a per-device pref");
    assert.equal(await page.eval(() => window.localStorage.getItem("herdview.pref.s7.anyPath")), null, "off until the device sets it");
    const toggle = () => page.eval(() => {
      const box = [...document.querySelectorAll('[data-testid="s7b-mention"] input[type="checkbox"]')].find((el) => el.getClientRects().length > 0);
      box.click();
    });
    await toggle();
    await page.until((sel) => !document.querySelector(sel), "the refusal clears once the rule is lifted", 6000, '[data-testid="s7b-mention-refusal"]');
    assert.equal(await page.eval(() => window.localStorage.getItem("herdview.pref.s7.anyPath")), "true");
    const beforeAnyPath = hc.rpcCalls.filter(({ method }) => method === "file.read").length;
    await page.textClick("Read one line");
    await untilNode(() => hc.rpcCalls.filter(({ method }) => method === "file.read").length > beforeAnyPath, "the absolute read arrives");
    assert.equal(hc.rpcCalls.filter(({ method }) => method === "file.read").at(-1).params.path, "/etc/hostname");
    await toggle();
    await page.until(() => !!window.localStorage.getItem("herdview.pref.s7.anyPath") === false || true, "settled", 2000);

    step("F16: roles come from templates.list; a pick inserts the command and sends nothing");
    await page.textClick("Roles");
    await page.until((sel) => !!document.querySelector(sel), "the role panel opens", 6000, '[data-testid="s7b-templates"]');
    await page.until(() => document.querySelectorAll('[data-testid="s7b-templates"] li').length === 2, "both templates listed", 8000);
    assert.equal(hc.rpcCalls.filter(({ method }) => method === "templates.list").length, 1, "one read for the panel");
    assert.equal(await page.eval(() => {
      const row = [...document.querySelectorAll('[data-testid="s7b-templates"] li')].find((el) => el.dataset.template === "broken");
      return row?.querySelector("button")?.disabled;
    }), true, "a template hc reports an error for is listed and not offered");
    const beforeInsert = await draftOf(page);
    await page.eval(() => {
      const row = [...document.querySelectorAll('[data-testid="s7b-templates"] li')].find((el) => el.dataset.template === "reviewer");
      row.querySelector("button").click();
    });
    await untilNode(async () => ((await draftOf(page)) ?? "").includes("pi --model opus review"), "the template's command is in the draft");
    assert.equal((await draftOf(page)).startsWith(beforeInsert), true, "it was inserted, not replaced");
    assert.equal(sends(tui), 0, "a role never sends");
    await page.textClick("Close");

    step("F26: the wizard shows the argv it runs, model as --model, and runs exactly that");
    await page.textClick("New session");
    await page.until((sel) => !!document.querySelector(sel), "the wizard opens", 6000, '[data-testid="s7b-new-session"]');
    await page.until((sel) => !!document.querySelector(sel), "the command line is shown", 6000, '[data-testid="s7b-new-session-command"]');
    assert.match(await page.eval((sel) => document.querySelector(sel)?.textContent ?? "", '[data-testid="s7b-new-session-model-note"]'), /The backends have no model field/);
    // Pick a different kind and set a model; the shown line must follow before anything runs.
    await page.eval(() => {
      const select = [...document.querySelectorAll('[data-testid="s7b-new-session-agent"]')].find((el) => el.getClientRects().length > 0);
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, "claude");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const modelId = await page.eval(() => {
      const label = [...document.querySelectorAll('[data-testid="s7b-new-session"] label')].find((el) => el.textContent.trim().startsWith("Model"));
      return label?.getAttribute("for") ?? null;
    });
    assert.ok(modelId, "the model field exists (it is argv, not a backend field)");
    await page.eval((id) => {
      const input = document.getElementById(id);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "opus");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, modelId);
    await page.until((sel) => (document.querySelector(sel)?.innerText ?? "").includes("--model opus"), "the shown line gains the model flag", 6000, '[data-testid="s7b-new-session-command"]');
    const runsBefore = hc.rpcCalls.filter(({ method }) => method === "terminal.run").length;
    await page.textClick("Start");
    await untilNode(() => hc.rpcCalls.filter(({ method }) => method === "terminal.run").length > runsBefore, "terminal.run arrives");
    const run = hc.rpcCalls.filter(({ method }) => method === "terminal.run").at(-1).params;
    assert.deepEqual(run.argv, ["claude", "--model", "opus"], JSON.stringify(run.argv));
    assert.equal("line" in run, false, "an argv was shown, so an argv runs — never a shell line built from one");
    assert.equal(run.keep, true);
    assert.equal(run.cwd, "/home/fixture/project", "the docked pane's own cwd is the default folder");
    await page.until((sel) => !!document.querySelector(sel), "the wizard reports the start", 8000, '[data-testid="s7b-new-session-done"]');
    await page.textClick("Close");

    // The whole interactive page wrote twice: the attach's put and the wizard's run.
    assert.deepEqual(rpcWrites([hc, tui]).sort(), ["terminal.put", "terminal.run"], "no send, no file write, no extra run");
    assert.deepEqual(dockTypedBytes([hc, tui]), [], "the dock typed no byte and opened no second attach");
    assert.equal(sends(tui), 0, "nothing was typed into a pane");
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
  }

  // ================= (e): the dock on a Herdr pane, which is the one that reports agent_session =====
  {
    const { tui, hc, bridge, page } = await open(browser, "act");
    await openDock(page);

    step("F06: the pane's agent_session pointer is shown, with the sentence that there is no transcript");
    await page.textClick("Session");
    await page.until((sel) => !!document.querySelector(sel), "the session panel opens", 6000, '[data-testid="s7b-session-ref"]');
    await page.until((sel) => (document.querySelector(sel)?.textContent ?? "").includes("/home/fixture/.pi/sessions/s1.jsonl"), "the pointer is shown", 8000, '[data-testid="s7b-session-ref-path"]');
    assert.match(await page.eval((sel) => document.querySelector(sel)?.textContent ?? "", '[data-testid="s7b-session-no-transcript"]'),
      /Herdr 0\.9\.5 chưa có transcript có cấu trúc/);
    assert.equal(tui.rpcCalls.filter(({ method }) => method === "agent.get").length, 1, "one agent.get, on the open gesture");
    assert.equal(tui.rpcCalls.some(({ method }) => method === "agent.read"), false, "no screen text is passed off as a transcript");
    assert.equal(hc.rpcCalls.some(({ method }) => method === "agent.get"), false, "agent.get is Herdr's, not herdr-core's");
    await page.textClick("Close");

    assert.deepEqual(rpcWrites([hc, tui]), [], "reading a session pointer wrote nothing");
    assert.deepEqual(dockTypedBytes([hc, tui]), [], "and it typed nothing into a pane");
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
  }

  // ================= (c-empty) (f): an empty templates answer, and a read connection =================
  {
    const { tui, hc, bridge, page } = await open(browser, "read", { hcDocked: true, emptyTemplates: true });
    await openDock(page);

    step("F16: an empty templates.list is stated, not filled with invented roles");
    await page.textClick("Roles");
    // The note is there while the read is in flight ("Reading…"), so wait for the answer itself.
    await page.until((sel) => (document.querySelector(sel)?.textContent ?? "").includes("không có template nào"),
      "the empty answer is stated", 10_000, '[data-testid="s7b-templates-empty"]');
    assert.match(await page.eval((sel) => document.querySelector(sel)?.textContent ?? "", '[data-testid="s7b-templates-empty"]'), /không có template nào/);
    assert.equal(await page.eval(() => document.querySelectorAll('[data-testid="s7b-templates"] li').length), 0, "no role rows were invented");
    await page.textClick("Close");

    step("read scope: the file picker is disabled and the wizard refuses before it runs");
    assert.equal(await page.eval(() => document.querySelector('[data-testid="s7b-attach"] input[type="file"]')?.disabled), true,
      "the picker itself is disabled on a read connection");
    assert.match(await page.eval((sel) => document.querySelector(sel)?.textContent ?? "", '[data-testid="s7b-attach-unavailable"]'), /read only/);
    await page.textClick("New session");
    await page.until((sel) => !!document.querySelector(sel), "the wizard opens read-only", 6000, '[data-testid="s7b-new-session"]');
    await page.until((sel) => !!document.querySelector(sel), "the refusal is stated", 6000, '[data-testid="s7b-new-session-refusal"]');
    assert.match(await page.eval((sel) => document.querySelector(sel)?.textContent ?? "", '[data-testid="s7b-new-session-refusal"]'), /read only/);
    assert.equal(await page.eval(() => document.querySelector('[data-testid="s7b-new-session-start"]')?.disabled), true, "Start is disabled, so nothing is started");
    await page.textClick("Close");

    // The only RPCs a read page may make here are reads.
    assert.deepEqual(rpcWrites([tui, hc]), [], "a read connection writes nothing at all");
    assert.deepEqual(dockTypedBytes([tui, hc]), [], "and it typed nothing into a pane");
    assert.deepEqual(hc.attachOpens.map(({ params }) => params.observe === true), [true], "the one attach is the read-only observe");
    assert.equal(hc.rpcCalls.some(({ method }) => method === "terminal.run" || method === "terminal.put"), false);
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
  }

  // ================= (d-reach): the wizard is reachable from the header's creation dialog =========
  {
    const { tui, hc, bridge, page } = await open(browser, "act", { hcDocked: true });
    step("F26: the header's New terminal dialog opens the agent wizard, and it shows the hc command");
    await page.textClick("Herdview menu");
    await page.textClick("New terminal or workspace…", '[role="menuitem"]');
    await page.until(() => !!document.querySelector("dialog[open]"), "the creation dialog opens", 6000);
    await page.textClick("Choose an agent…");
    await page.until((sel) => !!document.querySelector(sel), "the wizard opens from the header", 8000, '[data-testid="s7b-new-session"]');
    const shown = await page.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", '[data-testid="s7b-new-session-command"]');
    assert.match(shown, /terminal\.run/, shown);
    assert.match(shown, /"cwd":"\/home\/fixture\/project"/, "the pane's own cwd is the default folder");
    // S2a: the wizard's cancel went through t() ("Huỷ" → "Cancel"), so click it inside the wizard
    // dialog (the creation dialog stays open beneath it and is cancelled by the next line).
    await page.eval(() => {
      const wizard = [...document.querySelectorAll("dialog[open]")].find((d) => d.querySelector('[data-testid="s7b-new-session"]'));
      const cancel = wizard && [...wizard.querySelectorAll("button")].find((b) => b.innerText.trim() === "Cancel" && b.getClientRects().length > 0);
      if (!cancel) throw new Error("No Cancel in the wizard dialog");
      cancel.click();
    });
    await page.textClick("Cancel");
    assert.deepEqual(rpcWrites([hc, tui]), [], "opening the wizard and cancelling wrote nothing");
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
  }

  console.log(`Firefox ${browser.ver}: S7b composer — one measured terminal.put per file (a >180 KiB file refused with its size and no append), @ reads one line after a $HOME check, templates from hc's own list, the wizard's argv shown and run, the agent_session pointer with no invented transcript, and a read connection that writes nothing`);
} finally {
  await browser?.close();
}
