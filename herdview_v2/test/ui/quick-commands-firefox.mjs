// learn-orca-paseo-4 ticket 05 — Quick commands (S5) through the real bridge and v2's own DOM over a FAKE Herdr
// TUI: the Quick row sits under the key bar (collapsed on the phone, open on the desktop) and sends nothing on
// mount or on expanding; a tap on a saved shell command sends one pane.send_input with Enter, or without it when
// the row says so; an agent prompt opens a tab, starts the agent in it and sends one agent.prompt only once the
// pane says it takes input; a row that may not run says why under the key bar, where it stays with the chips
// collapsed, until it is dismissed. The edit sheet adds (a blank row is refused and says why), renames, moves
// and deletes rows, and sends nothing; the same row and sheet are read in Vietnamese. On the phone the row has
// its own line under the scrolling key strip: inside it, the Quick chip sat past the keys, off a 390 screen.
// Shots go to learn4-05/.
//   FIREFOX_BIN=... node test/ui/quick-commands-firefox.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { startApp } from "../helpers.ts";
import { firefox } from "./firefox.mjs";
import { byTestId, TESTID } from "../../scripts/testids.ts";

const K = TESTID.keybar;
const SHOTS = process.env.HV_LEARN_SHOTS ?? `${process.env.HOME}/.cache/hv-learn/shots/learn4-05`;
mkdirSync(SHOTS, { recursive: true });
const hold = (ms) => new Promise((done) => setTimeout(done, ms));
/** A wait on something the fake Herdr recorded (page functions are serialized and cannot see it). */
const waitFor = async (predicate, label, ms = 8000) => {
  for (let waited = 0; !predicate(); waited += 50) {
    if (waited >= ms) throw new Error(`timeout: ${label}`);
    await hold(50);
  }
};

/** What the fake Herdr has: one workspace, one pane, and a new tab (with its agent) for every tab a Quick
 *  prompt opens. The last opened pane is the selected one; `ready` says every opened pane takes input. */
const herdr = { opened: [], ready: false };
const pane1 = { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "deploy", focused: true, cwd: "/home/bom/source/herdgate" };
const lastOpened = () => herdr.opened.at(-1);
const snapshot = () => ({
  focused_pane_id: lastOpened() ?? "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [
    { workspace_id: "w1", tab_id: "t1", label: "deploy", focused: herdr.opened.length === 0 },
    ...herdr.opened.map((paneId, index) => ({ workspace_id: "w1", tab_id: `t${index + 2}`, label: "review", focused: paneId === lastOpened() })),
  ],
  panes: [
    pane1,
    ...herdr.opened.map((paneId) => ({ ...pane1, tab_id: `t${herdr.opened.indexOf(paneId) + 2}`, pane_id: paneId, label: "review", focused: paneId === lastOpened() })),
  ],
  agents: [
    { pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "idle", msg: "" },
    ...herdr.opened.map((paneId) => ({ pane_id: paneId, agent: "pi", app: "pi", agent_status: "idle", msg: "", ...(herdr.ready ? { interactive_ready: true } : {}) })),
  ],
  layouts: [],
});
const q = (id) => `[data-testid="${id}"]`;

const sent = [];
const tabs = [];
const starts = [];
// step (e) holds the answer to one prompt: it has left, and is not yet answered
let promptGate = null;
let promptOnItsWay = () => {};
const app = await startApp({
  fixture: "fake",
  seed: (hc) => { hc.rpcHandler = (m) => (m === "terminal.list" ? { machines: [], terminals: [] } : null); },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method, params) => {
      if (method === "session.snapshot") return { snapshot: snapshot() };
      if (method === "agents.list") return { online: true, workers: [] };
      if (method === "agent.list") return { agents: [] };
      if (method === "pane.read") return { text: "ready$ ", complete: true };
      if (method === "terminal.list") return { terminals: [] };
      if (method === "tab.create") { tabs.push(params); herdr.opened.push(`w1:p${herdr.opened.length + 2}`); return { root_pane: { pane_id: lastOpened() } }; }
      if (method === "agent.start") { starts.push(params); return { ok: true }; }
      if (method === "agent.prompt" && promptGate) { promptOnItsWay(); return promptGate.then(() => { sent.push({ method, params }); return { ok: true }; }); }
      if (method === "pane.send_input" || method === "agent.prompt" || method === "pane.send_keys") { sent.push({ method, params }); return { ok: true }; }
      return null;
    };
    const origOpen = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => {
      await origOpen(device, params, stream);
      setTimeout(() => { try { stream.push(new TextEncoder().encode("ready$ ")); } catch { /* the stream may be gone */ } }, 30);
    };
  },
});

const COMMANDS = [
  { id: "quick-1", label: "tests", kind: "terminal-command", text: "npm test", appendEnter: true, hostId: "local" },
  { id: "quick-2", label: "status", kind: "terminal-command", text: "git status", appendEnter: false, hostId: "local" },
  { id: "quick-3", label: "review", kind: "agent-prompt", text: "summarize the change", appendEnter: true, agent: "pi", hostId: "local" },
  { id: "quick-4", label: "empty", kind: "terminal-command", text: "   ", appendEnter: true, hostId: "local" },
];

const results = [];
const browser = await firefox();
try {
  for (const [device, size, dpr] of [["phone", { width: 390, height: 740 }, 3], ["desktop", { width: 1440, height: 900 }, 1]]) {
    herdr.opened.length = 0;
    herdr.ready = false;
    sent.length = 0; tabs.length = 0; starts.length = 0;
    const url = `${app.url}/w`;
    const p = await browser.page(url, size, { firstRun: true, dpr });
    try {
    await p.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); localStorage.setItem("herdview.pref.s2.theme", "dark"); });
    // the saved rows for this machine, the way prefs stores them (a JSON string inside the JSON value)
    await p.eval((rows) => { localStorage.setItem("herdview.pref.s9.quick.local", JSON.stringify(JSON.stringify(rows))); localStorage.removeItem("herdview.pref.s9.quick.open"); }, COMMANDS);
    await p.navigate(url);
    await p.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await p.until((sel) => !!document.querySelector(sel), "the pane menu button", 15000, q(TESTID.workbench.paneMenu));
    await p.until((id) => !!document.querySelector(`[data-testid="${id}"]`), "the Quick chip", 15000, K.quick);
    // a quick failure only: the proof that nothing is sent on mount is `sent[0]` below, the first tapped row and nothing before it
    assert.equal(sent.length, 0, `${device}: nothing is sent on mount (the proof is the first entry of what was sent)`);
    const tap = async (name) => {
      await p.until((chipId, label) => {
        const chip = [...document.querySelectorAll(`[data-testid="${chipId}"]`)].find((el) => el.textContent.trim() === label);
        return !!chip && !chip.disabled;
      }, `the ${name} chip takes a tap`, 8000, K.quickChip, name);
      await p.eval((chipId, label) => { [...document.querySelectorAll(`[data-testid="${chipId}"]`)].find((el) => el.textContent.trim() === label).click(); }, K.quickChip, name);
    };
    const expanded = () => p.eval((id) => document.querySelector(`[data-testid="${id}"]`)?.getAttribute("aria-expanded") === "true", K.quick);
    assert.equal(await expanded(), device === "desktop", `${device}: the row starts ${device === "desktop" ? "open" : "collapsed"}`);
    // measured once: inside the phone's scrolling key strip the Quick chip sat past the keys, off a 390 screen
    const reach = await p.eval((chipId, stripId) => {
      const rect = document.querySelector(`[data-testid="${chipId}"]`).getBoundingClientRect();
      return { left: Math.round(rect.left), right: Math.round(rect.right), frame: innerWidth, inStrip: !!document.querySelector(`[data-testid="${stripId}"]`)?.contains(document.querySelector(`[data-testid="${chipId}"]`)) };
    }, K.quick, TESTID.workbench.phoneKeyScroll);
    assert.equal(reach.inStrip, false, `${device}: the Quick chip is not inside the scrolling key strip`);
    assert.ok(reach.left >= 0 && reach.right <= reach.frame, `${device}: the Quick chip is in view without scrolling (${JSON.stringify(reach)})`);
    if (device === "phone") {
      // the phone's law for its bottom chrome (WorkbenchComposer): one row at rest, no taller than v1's 47 px.
      // Measured once with the Quick chip on a line of its own: 70 px, and two rows fewer in the pane.
      const rest = await p.eval((stripId, chipId) => {
        const strip = document.querySelector(`[data-testid="${stripId}"]`);
        const row = strip.parentElement.getBoundingClientRect();
        const chrome = strip.parentElement.parentElement.getBoundingClientRect();
        const chip = document.querySelector(`[data-testid="${chipId}"]`).getBoundingClientRect();
        return { chromeHeight: Math.round(chrome.height * 100) / 100, chipInKeyRow: chip.top >= row.top && chip.bottom <= row.bottom, rowBottom: Math.round(row.bottom), chipBottom: Math.round(chip.bottom) };
      }, TESTID.workbench.phoneKeyScroll, K.quick);
      assert.equal(rest.chipInKeyRow, true, `phone: the Quick chip sits in the key row, not on a line of its own (row ends ${rest.rowBottom}px, chip ends ${rest.chipBottom}px)`);
      assert.ok(rest.chromeHeight <= 47, `phone: at rest the bottom chrome is one row, no taller than v1's 47 px (${rest.chromeHeight}px)`);
    }
    if (device === "phone") {
      await hold(600); // the chip's blur-in, for the shot
      writeFileSync(`${SHOTS}/quick-${device}-collapsed.png`, await p.screenshot());
    }
    if (!(await expanded())) await p.click(byTestId(K.quick));
    await p.until((names, sel) => JSON.stringify([...document.querySelectorAll(sel)].map((el) => el.textContent.trim())) === JSON.stringify(names), "the saved chips", 8000, ["tests", "status", "review", "empty"], q(K.quickChip));
    assert.equal(sent.length, 0, `${device}: nothing is sent on expanding (the proof is the first entry of what was sent)`);
    if (device === "phone") {
      // the chips take a line under the keys: the key row itself is whole, keyboard toggle included
      const keyRow = await p.eval((stripId, keyboardId) => {
        const keys = document.querySelector(`[data-testid="${stripId}"]`).getBoundingClientRect();
        const keyboard = document.querySelector(`[data-testid="${keyboardId}"]`).getBoundingClientRect();
        return { stays: keyboard.top >= keys.top && keyboard.bottom <= keys.bottom, keysBottom: Math.round(keys.bottom), keyboardBottom: Math.round(keyboard.bottom) };
      }, TESTID.workbench.phoneKeyScroll, TESTID.workbench.phoneKeyboard);
      assert.equal(keyRow.stays, true, `phone: with the chips open, the keyboard toggle stays in the key row (keys end ${keyRow.keysBottom}px, keyboard ends ${keyRow.keyboardBottom}px)`);
    }
    // the chips' blur-in, and the pane's fit to the row they take on the phone, for the shot
    await hold(700);
    writeFileSync(`${SHOTS}/quick-${device}-expanded.png`, await p.screenshot());

    // (b) a shell command with Enter
    await tap("tests");
    await waitFor(() => sent.length >= 1, "the first command sent");
    assert.deepEqual(sent[0], { method: "pane.send_input", params: { pane_id: "w1:p1", text: "npm test", keys: ["Enter"] } });
    await p.until((sel) => !document.querySelector(sel), "the run finished", 8000, q(K.quickStop));

    // (c) a shell command saved without Enter
    await tap("status");
    await waitFor(() => sent.length >= 2, "the second command sent");
    assert.deepEqual(sent[1], { method: "pane.send_input", params: { pane_id: "w1:p1", text: "git status", keys: [] } });
    await p.until((sel) => !document.querySelector(sel), "the run finished", 8000, q(K.quickStop));

    // (d) an agent prompt: one tab, one start per tap, and a prompt only once the new pane says it takes input.
    // A Stop while the agent starts is final: the pane is abandoned, and a later tap opens another pane.
    await tap("review");
    await waitFor(() => starts.length === 1, "the agent started");
    assert.deepEqual(tabs, [{ workspace_id: "w1", label: "review", cwd: "/home/bom/source/herdgate" }]);
    assert.deepEqual(starts[0], { name: "pi", kind: "pi", pane_id: "w1:p2" });
    await p.until((sel) => !!document.querySelector(sel), "the Stop chip while the agent starts", 8000, q(K.quickStop));
    assert.equal(sent.length, 2, `${device}: nothing is typed before the pane is ready`);
    await hold(600); // the chip blur-in, for the shot
    if (device === "phone") writeFileSync(`${SHOTS}/quick-${device}-waiting.png`, await p.screenshot());
    // Stop, pressed from the keyboard: the chip has focus and Enter presses it
    await p.eval((sel) => document.querySelector(sel).focus(), q(K.quickStop));
    await p.key("\uE006");
    await p.until((sel) => document.querySelector(sel)?.textContent.includes("Stopped, nothing was sent"), "the stopped reason", 8000, q(K.quickAlert));
    // the Stop chip that had focus is gone: focus goes to the reason that took its place, not to the document
    assert.equal(await p.eval((sel) => document.activeElement?.matches(sel) ?? false, q(K.quickAlert)), true, `${device}: focus moves to the reason after Stop (on ${JSON.stringify(await p.eval(() => document.activeElement?.tagName))})`);
    await p.until((sel) => !document.querySelector(sel), "the run ended", 8000, q(K.quickStop));
    assert.equal(sent.length, 2, `${device}: a stopped run sends nothing`);
    // the abandoned pane takes input from now on: the next tap still opens another pane, and sends there only
    herdr.ready = true;
    await tap("review");
    await waitFor(() => starts.length === 2, "the agent started again");
    assert.deepEqual(starts[1], { name: "pi", kind: "pi", pane_id: "w1:p3" });
    await waitFor(() => sent.length >= 3, "the prompt sent");
    assert.deepEqual(sent[2], { method: "agent.prompt", params: { target: "w1:p3", text: "summarize the change" } });
    assert.equal(sent.filter((entry) => [entry.params?.target, entry.params?.pane_id].includes("w1:p2")).length, 0, `${device}: nothing ever goes to the abandoned pane`);
    await p.until((sel) => !document.querySelector(sel), "the run finished", 8000, q(K.quickStop));
    // the prompt went, so nothing is left to say: the reason of the run this one replaced went with it
    await p.until((sel) => !document.querySelector(sel), "no reason after a run that went", 8000, q(K.quickAlert));

    // (e) a Stop that lands while the prompt is on its way out: it cannot call the prompt back, the run ends with
    // nothing to say, and the focus the Stop chip had is not kept for a reason that comes later from another row.
    // The fake holds its answer to this one prompt, so Stop lands after the prompt left.
    let answerPrompt = () => {};
    promptGate = new Promise((resolve) => { answerPrompt = resolve; });
    // told by the fake once the prompt has reached it
    let promptHasLeft = false;
    promptOnItsWay = () => { promptHasLeft = true; };
    await tap("review");
    await waitFor(() => promptHasLeft, "the prompt on its way out");
    await p.until((sel) => !!document.querySelector(sel), "the Stop chip while the prompt is on its way out", 8000, q(K.quickStop));
    await p.eval((sel) => document.querySelector(sel).focus(), q(K.quickStop));
    await p.key("\uE006");
    answerPrompt();
    promptGate = null;
    promptOnItsWay = () => {};
    await p.until((sel) => !document.querySelector(sel), "the run ended", 8000, q(K.quickStop));
    assert.equal(await p.eval((sel) => !!document.querySelector(sel), q(K.quickAlert)), false, `${device}: a Stop on a prompt that had left has nothing to say`);
    assert.deepEqual(sent[3], { method: "agent.prompt", params: { target: "w1:p4", text: "summarize the change" } }, `${device}: the prompt that had left went once`);
    // the focus is elsewhere when a reason comes from another row: it stays there
    await p.eval((sel) => document.querySelector(sel).focus(), q(K.quick));
    await tap("empty");
    await p.until((sel) => !!document.querySelector(sel), "the reason from another row", 8000, q(K.quickAlert));
    assert.equal(await p.eval((sel) => document.activeElement?.matches(sel) ?? false, q(K.quick)), true, `${device}: a later reason does not take the focus the Stop chip had (on ${JSON.stringify(await p.eval(() => document.activeElement?.textContent?.trim().slice(0, 40)))})`);
    await p.click(byTestId(K.quickDismiss));
    await p.until((sel) => !document.querySelector(sel), "the reason dismissed", 8000, q(K.quickAlert));

    // (f) a row that may not run says why, under the key bar, until dismissed
    await tap("empty");
    await p.until((sel) => document.querySelector(sel)?.textContent.includes("Nothing was sent: the command is empty"), "the reason", 8000, q(K.quickAlert));
    // this further tap was handled after the prompts: each went once, not twice
    assert.equal(sent.length, 4, `${device}: the prompts go once`);
    if (device === "phone") {
      await p.click(byTestId(K.quick)); // collapse the chips
      await p.until((sel) => !document.querySelector(sel), "the chips collapsed", 8000, q(K.quickChip));
      await hold(400);
      const box = await p.eval((alertId, stripId) => {
        const rect = document.querySelector(`[data-testid="${alertId}"]`).getBoundingClientRect();
        return { left: Math.round(rect.left), right: Math.round(rect.right), frame: innerWidth, inStrip: !!document.querySelector(`[data-testid="${stripId}"]`)?.contains(document.querySelector(`[data-testid="${alertId}"]`)) };
      }, K.quickAlert, TESTID.workbench.phoneKeyScroll);
      assert.equal(box.inStrip, false, "phone: the reason is outside the scrolling strip");
      assert.ok(box.left >= 0 && box.right <= box.frame, `phone: the reason fits the frame ${JSON.stringify(box)}`);
      writeFileSync(`${SHOTS}/quick-${device}-reason.png`, await p.screenshot());
    }
    await p.click(byTestId(K.quickDismiss));
    await p.until((sel) => !document.querySelector(sel), "the reason dismissed", 8000, q(K.quickAlert));

    // (g) the edit sheet: add, rename, move, delete. Editing sends nothing.
    const before = sent.length;
    const rowsAre = (want, label) => p.until((names, id) => JSON.stringify([...document.querySelectorAll(`[data-testid="${id}"]`)].map((el) => el.textContent.trim())) === JSON.stringify(names), label, 8000, want, K.quickOpen);
    const setValue = (id, value) => p.eval((testid, text) => {
      const el = document.querySelector(`[data-testid="${testid}"]`);
      // the element's own prototype holds the value setter React listens to (textarea or input alike)
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, id, value);
    // a reason is said once, by the field it describes: the field's aria-describedby points at it
    const reasonUnder = (selector, want, label) => p.until((sel, text) => {
      const ids = (document.querySelector(sel)?.getAttribute("aria-describedby") ?? "").split(/\s+/);
      return ids.some((part) => document.getElementById(part)?.textContent.includes(text));
    }, label, 8000, selector, want);
    const rowButton = (name, control) => p.eval((label, rowId, controlId) => {
      const row = [...document.querySelectorAll(`[data-testid="${rowId}"]`)].find((el) => el.textContent.trim() === label).closest("li");
      row.querySelector(`[data-testid="${controlId}"]`).click();
    }, name, K.quickOpen, control);
    if (!(await expanded())) await p.click(byTestId(K.quick));
    await p.click(byTestId(K.quickEdit));
    await p.until((sel) => !!document.querySelector(sel), "the sheet", 8000, q(K.quickSheet));
    await rowsAre(["tests", "status", "review", "empty"], "the saved rows listed");
    // a blank row is not saved, and the form says why
    await p.click(byTestId(K.quickAdd));
    await p.click(byTestId(K.quickSave));
    await reasonUnder(q(K.quickText), "Enter a command or a prompt", "the blank reason");
    // an agent prompt with no agent is held by the agent field, not the text
    await p.textClick("Agent prompt", `${q(K.quickKind)} [role="radio"]`);
    await setValue(K.quickText, "git push");
    await p.click(byTestId(K.quickSave));
    await reasonUnder(`${q(K.quickAgent)} [role="combobox"]`, "Pick an agent from the list", "the agent reason");
    // the kit's own reason is the only copy: nothing at the form level repeats it
    assert.equal(await p.eval((sel) => document.querySelectorAll(`${sel} [role="alert"]`).length, q(K.quickSheet)), 0, `${device}: no second copy of a reason`);
    // the agent named, the reason goes; a label finishes the row
    await setValue(K.quickLabel, "ship");
    await p.click(`${q(K.quickAgent)} [role="combobox"]`);
    await p.textClick("pi", '[role="option"]');
    await hold(300);
    if (device === "phone") writeFileSync(`${SHOTS}/quick-${device}-sheet.png`, await p.screenshot());
    await p.click(byTestId(K.quickSave));
    await rowsAre(["tests", "status", "review", "empty", "ship"], "the new row listed");
    // stored the way the runner reads a prompt: no Enter, the agent named
    const stored = await p.eval(() => JSON.parse(JSON.parse(localStorage.getItem("herdview.pref.s9.quick.local"))));
    assert.deepEqual(stored[4], { id: "quick-5", hostId: "local", label: "ship", kind: "agent-prompt", text: "git push", appendEnter: false, agent: "pi" });
    // rename, then move up past two rows
    await rowButton("ship", K.quickOpen);
    await p.until((sel) => document.querySelector(sel)?.value === "ship", "the form seeded from the row", 8000, q(K.quickLabel));
    await setValue(K.quickLabel, "deploy");
    await p.click(byTestId(K.quickSave));
    await rowsAre(["tests", "status", "review", "empty", "deploy"], "renamed");
    await rowButton("deploy", K.quickUp);
    await rowButton("deploy", K.quickUp);
    await rowsAre(["tests", "status", "deploy", "review", "empty"], "moved up");
    // the first row cannot move further up
    assert.equal(await p.eval((id) => [...document.querySelectorAll(`[data-testid="${id}"]`)][0].disabled, K.quickUp), true, `${device}: the first row's up is off`);
    await rowButton("empty", K.quickDelete);
    await rowsAre(["tests", "status", "deploy", "review"], "deleted");
    await p.textClick("Close", "button");
    await p.until((sel) => !document.querySelector(sel), "the sheet closed", 8000, q(K.quickSheet));
    assert.equal(sent.length, before, `${device}: editing sends nothing`);
    if (!(await expanded())) await p.click(byTestId(K.quick));
    await p.until((names, sel) => JSON.stringify([...document.querySelectorAll(sel)].map((el) => el.textContent.trim())) === JSON.stringify(names), "the chips follow the edit", 8000, ["tests", "status", "deploy", "review"], q(K.quickChip));

    // (i) stored rows with neither a label nor text (which the sheet cannot save: rows from elsewhere) are chips
    // like any other, named "..."; two of them, like two rows labelled alike, go by their positions in the list.
    // The chip says why it sends nothing, and the sheet lists both, so each is deleted by its own name; the one
    // left is the only one of its name again, and goes by that name alone.
    await p.eval(() => {
      const rows = JSON.parse(JSON.parse(localStorage.getItem("herdview.pref.s9.quick.local")));
      rows.push({ id: "quick-9", label: "   ", kind: "terminal-command", text: "  ", appendEnter: true, hostId: "local" });
      rows.push({ id: "quick-10", label: "", kind: "terminal-command", text: "", appendEnter: true, hostId: "local" });
      localStorage.setItem("herdview.pref.s9.quick.local", JSON.stringify(JSON.stringify(rows)));
    });
    await p.navigate(url);
    await p.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await p.until((sel) => !!document.querySelector(sel), "the Quick chip after the reload", 15000, q(K.quick));
    if (!(await expanded())) await p.click(byTestId(K.quick));
    await p.until((names, sel) => JSON.stringify([...document.querySelectorAll(sel)].map((el) => el.textContent.trim())) === JSON.stringify(names), "the nameless rows' chips", 8000, ["tests", "status", "deploy", "review", "… (5)", "… (6)"], q(K.quickChip));
    await tap("… (5)");
    await p.until((sel) => document.querySelector(sel)?.textContent.includes("Nothing was sent: the command is empty"), "the nameless row's reason", 8000, q(K.quickAlert));
    await p.click(byTestId(K.quickDismiss));
    await p.until((sel) => !document.querySelector(sel), "the reason dismissed", 8000, q(K.quickAlert));
    await p.click(byTestId(K.quickEdit));
    await rowsAre(["tests", "status", "deploy", "review", "… (5)", "… (6)"], "both nameless rows listed, by position");
    await rowButton("… (6)", K.quickDelete);
    await rowsAre(["tests", "status", "deploy", "review", "…"], "the second nameless row deleted by its own name; the one left goes by its name alone again");
    await rowButton("…", K.quickDelete);
    await rowsAre(["tests", "status", "deploy", "review"], "the nameless rows deleted");
    await p.textClick("Close", "button");
    await p.until((sel) => !document.querySelector(sel), "the sheet closed", 8000, q(K.quickSheet));
    assert.equal(sent.length, before, `${device}: a nameless row sends nothing`);

    // (h) the same row and sheet in Vietnamese, on screen
    await p.eval(() => { localStorage.setItem("herdview.pref.s8.lang", JSON.stringify("vi")); });
    await p.navigate(url);
    await p.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await p.until((chipId) => document.querySelector(`[data-testid="${chipId}"]`)?.textContent.includes("Nhanh"), "the Quick chip in Vietnamese", 15000, K.quick);
    if (!(await expanded())) await p.click(byTestId(K.quick));
    await p.textClick("Sửa…", "button"); // the chip; the sheet it opens keeps its own name
    await p.until((sel) => document.querySelector(sel)?.textContent.includes("Sửa lệnh nhanh"), "the sheet in Vietnamese", 8000, q(K.quickSheet));
    await p.textClick("Thêm lệnh", "button");
    await p.textClick("Lưu", "button");
    await reasonUnder(q(K.quickText), "Hãy nhập một lệnh hoặc lời nhắn", "the blank reason in Vietnamese");
    await hold(600); // the kit's reason and buttons blur in over a quarter second
    if (device === "phone") writeFileSync(`${SHOTS}/quick-${device}-vi.png`, await p.screenshot());
    await p.textClick("Huỷ", "button");
    await p.textClick("Đóng", "button");
    await p.until((sel) => !document.querySelector(sel), "the sheet closed in Vietnamese", 8000, q(K.quickSheet));
    } catch (error) {
      // what the page said when it failed, for the log
      writeFileSync(`${SHOTS}/FAIL-${device}.png`, await p.screenshot());
      const said = await p.eval((noticeSel, sheetSel) => [...document.querySelectorAll(`${noticeSel}, ${sheetSel} [role="alert"]`)].map((el) => el.textContent.trim()).join(" | "), q(K.quickNotice), q(K.quickSheet)).catch(() => "unreachable");
      console.log(`FAIL ${device}: notice "${said}"; page errors ${JSON.stringify(p.err()).slice(0, 600)}; starts ${JSON.stringify(starts)}; sent ${JSON.stringify(sent.map((entry) => entry.method))}`);
      throw error;
    }
    results.push(device);
    console.log(`PASS ${device}`);
    await p.close();
  }
} finally {
  await browser.close();
  await app.close();
}
console.log(`quick-commands: ${results.join(", ")} passed; shots in ${SHOTS}`);
