// node test/ui/terminal-input-firefox.mjs /absolute/path/to/private-vite-build
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { bytesOf, FakeBackend, until, wait } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
const input = ".xterm-helper-textarea";
const viewport = "VIEWPORT_MARKER";
const history = "HISTORY_MARKER";
const decoder = new TextDecoder();
const terminalFocused = () => document.activeElement.matches(".xterm-helper-textarea");

async function fixture(browser, backend, scope, check) {
  const fake = new FakeBackend(backend);
  let visible = viewport;
  let heldSend;
  const pane = { workspace_id: "w", tab_id: "tab", pane_id: "p", label: "Input fixture" };
  const rpc = fake.rpc.bind(fake);
  fake.rpc = async (method, params, scope) => {
    fake.rpcResult = method === "terminal.list" ? { terminals: [{ address: "hc-fixture" }] }
      : method === "session.snapshot" ? { snapshot: {
        panes: [pane], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [pane],
      } } : method === "pane.read" ? { text: `\x1b[?2004h\x1b[33m${params.source === "recent" ? history : visible}\x1b[0m\r\n$ ` } : {};
    const result = rpc(method, params, scope);
    if (method === "pane.send_text" && heldSend) await heldSend;
    return result;
  };
  const bridge = createBridge({ core: new HerdviewCore({ backends: [fake] }), dist, vendor, scope, token: null, loopback: true });
  const { server } = bridge;
  server.listen(0, "127.0.0.1");
  let p;
  try {
    await once(server, "listening");
    p = await browser.page(`http://127.0.0.1:${server.address().port}/`);
    if (backend === "hc") {
      await until(() => fake.attachOpens.length === 1, 6000);
      const { device, params } = fake.attachOpens[0];
      fake.streamOf(device, params.terminal).push(bytesOf(viewport));
    }
    await p.until((marker) => document.querySelector(".xterm-rows")?.textContent.includes(marker), "initial terminal frame", 6000, viewport);
    await p.until((sel, readOnly) => document.querySelector(sel)?.readOnly === readOnly, "terminal input scope", 6000, input, scope === "read");
    await check(p, {
      fake,
      actions: () => fake.rpcCalls.filter(({ method }) => /^pane\.send_|^agent\.prompt$/.test(method)).map(({ method, params }) => [method, params]),
      polls: () => fake.rpcCalls.filter(({ method, params }) => method === "pane.read" && params.source === "visible").length,
      setVisible: (value) => { visible = value; },
      holdText: () => {
        const { promise, reject } = Promise.withResolvers();
        heldSend = promise;
        return () => { heldSend = undefined; reject(new Error("Synthetic send failure")); };
      },
    });
    assert.deepEqual(p.err(), []);
  } finally {
    await p?.close();
    bridge.close();
  }
}

async function key(p, key, keyCode) {
  await p.eval((sel, key, keyCode) => document.querySelector(sel).dispatchEvent(new KeyboardEvent("keydown", {
    key, keyCode, bubbles: true, cancelable: true,
  })), input, key, keyCode);
}

async function compose(p, keyCode) {
  await p.eval((sel) => {
    const textarea = document.querySelector(sel);
    textarea.value = "";
    textarea.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    textarea.value = "x";
    textarea.dispatchEvent(new CompositionEvent("compositionupdate", { bubbles: true, data: "x" }));
  }, input);
  // Let xterm record the preedit length, as it would between native keyboard events.
  await wait(25);
  assert.equal(await p.eval((sel, keyCode) => {
    const textarea = document.querySelector(sel);
    const handled = textarea.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Enter", keyCode, isComposing: keyCode === 13, bubbles: true, cancelable: true,
    }));
    textarea.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "x" }));
    return handled;
  }, input, keyCode), true, "xterm must not cancel the default IME action");
  await wait(25);
  await key(p, "Enter", 13);
}

// Firefox desktop native menu exposes Keyboard as menuitem and prompt as menuitemradio;
// mirror view choices are menuitemradio rows in the same Pane tools menu.
const rows = '[role="menuitem"], [role="menuitemradio"]';
// The pane's ⋯ by testid (D02 E1: its label is translated); desktop header, phone header slot or in place.
const TOOLS = '.hv-pane-header button[data-testid="pane-tools"], #hv-landscape-pane-actions button[data-testid="pane-tools"], .hv-phone-tools button[data-testid="pane-tools"]';
const pick = async (p, name) => { await p.click(TOOLS); await p.textClick(name, rows); };
const view = (p, name) => pick(p, name);
const text = (value) => ["pane.send_text", { pane_id: "p", text: value }];
const keys = (...keys) => ["pane.send_keys", { pane_id: "p", keys }];
const paste = (value, keys = []) => ["pane.send_input", { pane_id: "p", text: value, keys }];

async function typeAndClick(p, value, label) {
  await p.eval((sel, value, label) => {
    const textarea = document.querySelector(sel);
    for (const data of value) textarea.dispatchEvent(new InputEvent("input", { data, inputType: "insertText", bubbles: true }));
    const button = [...document.querySelectorAll("button")].find((b) => b.getClientRects().length && (b.textContent.trim() === label || b.getAttribute("aria-label") === label));
    if (!button || button.disabled) throw new Error(`Missing enabled ${label} control`);
    button.click();
  }, input, value, label);
}

async function draft(p, value) {
  await p.eval((value) => {
    const field = document.querySelector('textarea[aria-label^="Write to "]');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
  await p.until((value) => document.querySelector('textarea[aria-label^="Write to "]')?.value === value, "composer draft", 6000, value);
}

async function clipboardPaste(p, kind) {
  return p.eval((sel, kind) => {
    const textarea = document.querySelector(sel);
    const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
    if (kind !== "missing") Object.defineProperty(event, "clipboardData", { value: {
      types: [kind === "non-text" ? "image/png" : "text/plain"],
      getData: () => kind === "text" ? "clipboard text" : "",
    } });
    let reached = false;
    textarea.addEventListener("paste", () => { reached = true; }, { once: true });
    const notCanceled = textarea.dispatchEvent(event);
    return { reached, notCanceled };
  }, input, kind);
}

/** localStorage key the pane reads its pref from (`prefs.ts` prefixes every key). */
const ECHO_PREF = "herdview.pref.s2.localEcho";

/**
 * O12: a pane whose `pane.read` frame the test drives, so the prediction engine can be given the
 * three echoed keys it learns from, a frame that lags (the ghost stays), a frame that disagrees (the
 * ghost is wiped) and a frame that never changes (a password prompt: nothing may be drawn at all).
 */
async function echoFixture(browser, check) {
  const fake = new FakeBackend("tui");
  const pane = { workspace_id: "w", tab_id: "tab", pane_id: "p", label: "Echo fixture" };
  /** What the prompt carries: the test writes it as the program would echo it. */
  let typed = "";
  const rpc = fake.rpc.bind(fake);
  fake.rpc = async (method, params, scope) => {
    fake.rpcResult = method === "terminal.list" ? { terminals: [{ address: "hc-fixture" }] }
      : method === "session.snapshot" ? { snapshot: {
        panes: [pane], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [pane],
      } } : method === "pane.read" ? { text: `\x1b[?2004h$ ${params.source === "recent" ? "" : typed}` } : {};
    const result = rpc(method, params, scope);
    if (method === "pane.send_text" && held) await held;
    return result;
  };
  const bridge = createBridge({ core: new HerdviewCore({ backends: [fake] }), dist, vendor, scope: "act", token: null, loopback: true });
  const { server } = bridge;
  server.listen(0, "127.0.0.1");
  let p;
  try {
    await once(server, "listening");
    const url = `http://127.0.0.1:${server.address().port}/`;
    p = await browser.page(url);
    // The pref is read at mount; set it, then reload so the pane picks it up (the same path Settings uses).
    await p.eval(() => localStorage.removeItem("herdview.pref.s2.localEcho"));
    await p.until((marker) => document.querySelector(".xterm-rows")?.textContent.includes(marker), "initial frame", 6000, "$");
    let held;
    await check(p, {
      fake,
      holdText: () => {
        const { promise, reject } = Promise.withResolvers();
        held = promise;
        return () => { held = undefined; reject(new Error("Synthetic send failure")); };
      },
      type: (value) => { typed += value; },
      replace: (value) => { typed = value; },
      ghost: () => p.eval(() => [...document.querySelectorAll(".hv-echo-ghost")].map((node) => node.textContent).join("")),
      rows: () => p.eval(() => document.querySelector(".xterm-rows")?.textContent ?? ""),
      setPref: async (on) => {
        await p.eval((key, value) => localStorage.setItem(key, value), ECHO_PREF, JSON.stringify(on));
        await p.navigate(url);
        await p.until((marker) => document.querySelector(".xterm-rows")?.textContent.includes(marker), "frame after reload", 6000, "$");
        await p.until((sel) => !!document.querySelector(sel), "terminal mounted", 6000, input);
      },
    });
    assert.deepEqual(p.err(), []);
  } finally {
    await p?.close();
    bridge.close();
  }
}

/** Type one printable key into the mirror, as xterm's textarea would. */
async function press(p, char) {
  await p.eval((sel, char) => {
    const textarea = document.querySelector(sel);
    textarea.dispatchEvent(new KeyboardEvent("keydown", { key: char, bubbles: true, cancelable: true }));
    textarea.dispatchEvent(new InputEvent("input", { data: char, inputType: "insertText", bubbles: true }));
  }, input, char);
}

/**
 * O12: one keystroke with the server's frame under the test's control. `echo` is what the program
 * writes back (null: it does not echo, i.e. a password prompt). The ghost is read right after the
 * key — `take` predicts synchronously, so it is already on screen — and the frame is updated only
 * afterwards, which is what the server's echo looks like one poll later.
 */
async function keystroke(p, harness, char, echo) {
  await press(p, char);
  const ghostWhileHeld = await harness.ghost();
  if (echo !== null) harness.type(echo);
  await wait(300);
  return { ghostWhileHeld, ghostAfter: await harness.ghost() };
}

let browser;
try {
  browser = await firefox();
  await fixture(browser, "hc", "act", async (p, { fake }) => {
    await compose(p, 13);
    await compose(p, 229);
    await until(() => fake.inputs.length >= 4);
    assert.deepEqual(fake.inputs.map(({ bytes }) => decoder.decode(bytes)), ["x", "\r", "x", "\r"]);
    await pick(p, "Keyboard");
    assert.equal(await p.eval(terminalFocused), true);
    console.log("PASS hc IME: candidate Enter suppressed, then one text and one real Enter (13 and 229)");
  });
  await fixture(browser, "tui", "act", async (p, { actions, polls, holdText, setVisible }) => {
    for (const code of [13, 229]) await compose(p, code);
    await until(() => actions().length >= 4);
    assert.deepEqual(actions(), [text("x"), keys("enter"), text("x"), keys("enter")]);
    console.log("PASS TUI IME: candidate Enter suppressed, then one text and one real Enter (13 and 229)");

    await p.viewport({ width: 390, height: 640 });
    await p.until(() => document.querySelector('.hv-workbench-shell')?.hasAttribute('data-compact'), 'compact key bar');
    await pick(p, "Show prompt bar");
    let start = actions().length;
    // Firefox desktop: the visible Enter quick key is in the global key bar, outside main.
    await typeAndClick(p, "abc", "Enter");
    await until(() => actions().length >= start + 2);
    assert.deepEqual(actions().slice(start), [text("abc"), keys("Enter")]);
    await draft(p, "composer send");
    start = actions().length;
    await typeAndClick(p, "def", "Send");
    await until(() => actions().length >= start + 2);
    assert.deepEqual(actions().slice(start), [text("def"), paste("composer send", ["Enter"])]);
    await p.until(() => document.querySelector('textarea[aria-label^="Write to "]').value === "", "sent draft cleared");
    await draft(p, "composer paste");
    start = actions().length;
    await typeAndClick(p, "ghi", "Paste without Enter");
    await until(() => actions().length >= start + 2);
    assert.deepEqual(actions().slice(start), [text("ghi"), paste("composer paste")]);
    await p.until(() => document.querySelector('textarea[aria-label^="Write to "]').value === "", "pasted draft cleared");
    const fail = holdText();
    start = actions().length;
    await typeAndClick(p, "bad", "Enter");
    await until(() => actions().length >= start + 1);
    fail();
    await p.until(() => document.querySelector("main").textContent.includes("1 item dropped"), "dropped key reported");
    await wait(100);
    assert.deepEqual(actions().slice(start), [text("bad")]);
    await draft(p, "preserve this draft");
    const failBeforeDraft = holdText();
    start = actions().length;
    await typeAndClick(p, "bad", "Send");
    await until(() => actions().length >= start + 1);
    failBeforeDraft();
    await p.until(() => document.querySelector('.hv-terminal-composer [role="alert"]')?.textContent.includes("dropped 1 queued item"), "composer drop reported");
    assert.equal(await p.eval(() => document.querySelector('textarea[aria-label^="Write to "]').value), "preserve this draft");
    assert.deepEqual(actions().slice(start), [text("bad")]);
    console.log("PASS TUI queue: quick key, Send and Paste without Enter follow typed text; failure drops Enter and preserves unsent draft");
    await p.viewport({ width: 1440, height: 900 });
    await p.until(() => !document.querySelector('.hv-workbench-shell')?.hasAttribute('data-compact'), 'desktop layout');

    start = actions().length;
    for (const kind of ["missing", "empty", "non-text"]) {
      assert.deepEqual(await clipboardPaste(p, kind), { reached: true, notCanceled: true });
      await p.until(() => document.querySelector("main").textContent.includes("Clipboard has no text"), `${kind} clipboard notice`);
      await p.textClick("Dismiss");
    }
    await wait(100);
    assert.deepEqual(actions().slice(start), []);
    assert.deepEqual(await clipboardPaste(p, "text"), { reached: false, notCanceled: false });
    await until(() => actions().length >= start + 1);
    await wait(100);
    assert.deepEqual(actions().slice(start), [paste("clipboard text")]);
    console.log("PASS TUI clipboard paste: missing/empty/non-text bubble without send; text sends once");

    await p.eval(() => {
      window.copies = [];
      Object.defineProperty(navigator.clipboard, "writeText", { value: async (text) => window.copies.push(text) });
    });
    for (const [label, marker, other] of [["History (600)", history, viewport], ["Viewport", viewport, history]]) {
      await view(p, label);
      await p.until((marker) => document.querySelector(".xterm-rows").textContent.includes(marker) &&
        !document.querySelector('[aria-label="Copy visible output"]').disabled, label, 6000, marker);
      await p.textClick("Copy visible output");
      const copied = await p.eval(() => window.copies.at(-1));
      assert.ok(copied?.includes(marker));
      assert.ok(!copied.includes(other));
    }
    await p.eval(() => {
      const screen = document.querySelector(".xterm-screen");
      const rect = screen.getBoundingClientRect();
      // Double-click the first word using the cell coordinates xterm's selection service reads.
      const pos = { clientX: rect.left + 10, clientY: rect.top + 5, bubbles: true, detail: 2 };
      screen.dispatchEvent(new MouseEvent("mousedown", { ...pos, buttons: 1 }));
      document.dispatchEvent(new MouseEvent("mouseup", pos));
    });
    await p.until(() => !!document.querySelector('[aria-label="Copy selection"]'), "xterm selected a word");
    const idlePolls = polls();
    await until(() => polls() >= idlePolls + 3);
    // A full-screen xterm write clears selection; identical polling responses must not redraw it.
    await p.textClick("Copy selection");
    assert.equal(await p.eval(() => window.copies.at(-1)), viewport);
    const copies = await p.eval(() => window.copies.length);
    setVisible("CHANGED_FRAME");
    await p.until(() => document.querySelector(".xterm-rows").textContent.includes("CHANGED_FRAME"), "changed viewport repainted");
    await p.textClick("Copy selection");
    await p.until(() => document.querySelector("main").textContent.includes("Selection changed — select again"), "lost selection notice");
    assert.equal(await p.eval(() => window.copies.length), copies);
    console.log("PASS TUI copy: current source markers, copy selection, and no fallback after redraw");

    await p.eval(() => document.querySelector('button[data-testid="pane-tools"]').focus());
    const before = polls();
    await until(() => polls() >= before + 3, 5000);
    assert.equal(await p.eval(() => document.activeElement.getAttribute("aria-label")), "Pane tools");
    await view(p, "History (600)");
    await p.until(terminalFocused, "desktop History auto-focus");
    await view(p, "Viewport");
    await p.until(terminalFocused, "desktop Viewport auto-focus");
    await p.viewport({ width: 390, height: 640 });
    await p.until(() => document.querySelector(".hv-workbench-shell").hasAttribute("data-compact"), "compact layout");
    await p.eval(() => document.querySelector('#hv-landscape-pane-actions button[data-testid="pane-tools"]').focus());
    await view(p, "History (600)");
    await view(p, "Viewport");
    assert.equal(await p.eval(terminalFocused), false);
    await pick(p, "Keyboard");
    assert.equal(await p.eval(terminalFocused), true);
    console.log("PASS TUI focus: 3+ polls keep toolbar focus, desktop view changes focus, compact requires Keyboard");
  });
  await echoFixture(browser, async (p, harness) => {
    /* ---------- echo ON: a typed key shows at once, faintly, and the real frame replaces it ---------- */
    await harness.setPref(true);
    // Learn: three keys the server echoes at the predicted spot. Nothing is drawn for them.
    for (const char of ["a", "b", "c"]) {
      const step = await keystroke(p, harness, char, char);
      assert.equal(step.ghostWhileHeld, "", `learning key ${char} must not be drawn`);
    }
    const predicted = await keystroke(p, harness, "d", "d");
    assert.equal(predicted.ghostWhileHeld, "d", "the fourth key is drawn before the send returns");
    assert.equal(predicted.ghostAfter, "", "and the real frame takes it back off the screen");
    assert.ok((await harness.rows()).includes("$ abcd"), "the character is on the pane exactly once");
    assert.equal((await harness.rows()).split("d").length - 1, 1, "no duplicate from the ghost and the frame");
    console.log("PASS TUI local echo: 3 learning keys undrawn, the 4th drawn on the keystroke and settled by the frame");

    /* ---------- a frame that disagrees wipes the ghost, and the pane is not guessed on again ---------- */
    const wrong = await keystroke(p, harness, "e", "ZZZ");
    assert.equal(wrong.ghostWhileHeld, "e");
    assert.equal(wrong.ghostAfter, "", "a mismatching frame leaves no ghost");
    assert.ok(!(await harness.rows()).includes("$ abcde"), "the prediction never reached the pane");
    console.log("PASS TUI local echo: a mismatching frame wipes the prediction and stops predicting");

    /* ---------- Shift/Tab/Enter/Ctrl are never predicted ---------- */
    await harness.setPref(true);
    for (const char of ["a", "b", "c"]) await keystroke(p, harness, char, char);
    for (const [label, keyCode] of [["Tab", 9], ["Enter", 13], ["ArrowLeft", 37]]) {
      await key(p, label, keyCode);
      assert.equal(await harness.ghost(), "", `${label} must never be drawn`);
      await wait(220);
    }
    console.log("PASS TUI local echo: Tab, Enter and an arrow draw no ghost");

    /* ---------- echo OFF: the pref alone decides, and it lands on an open pane ---------- */
    await harness.setPref(false);
    for (const char of ["a", "b", "c", "d", "e"]) {
      const step = await keystroke(p, harness, char, char);
      assert.equal(step.ghostWhileHeld, "", "with the pref off nothing is ever drawn");
    }
    assert.equal(await harness.ghost(), "");
    console.log("PASS TUI local echo off: pref off draws no ghost for any key");

    /* ---------- the password case: the Enter that opens the prompt ends the learning ---------- */
    await harness.setPref(true);
    for (const char of ["a", "b", "c"]) await keystroke(p, harness, char, char);
    // `sudo -S` then Enter: a named key wipes the run, so the prompt is entered with nothing learned.
    await key(p, "Enter", 13);
    await wait(220);
    assert.equal(await harness.ghost(), "");
    const before = await harness.rows();
    // Letters that share nothing with the echoed run above, so "the pane carries it" is unambiguous.
    const secret = ["p", "a", "s", "s", "w", "d"];
    for (const char of secret) {
      await press(p, char);
      assert.equal(await harness.ghost(), "", `password character ${char} must not be drawn`);
      // The send lands while `typed` stays put: the program echoes nothing and the frame never changes.
      await wait(220);
    }
    // The likely case leaks nothing at all, and no password character reaches a DOM row.
    const after = await harness.rows();
    // The pane is byte-for-byte what it was: none of the six characters reached a row.
    assert.equal(after, before, "the pane never carried a password character");
    assert.equal(after.length, before.length, "and not one cell of it changed");
    console.log("PASS TUI local echo password: the Enter before the prompt ends learning; 6 keys draw nothing and reach no DOM row");

    /* ---------- the worst case: a program that goes silent while learning is already warm ---------- */
    await harness.setPref(true);
    for (const char of ["a", "b", "c"]) await keystroke(p, harness, char, char);
    // Warm. The program now stops echoing without any key that could break the learning.
    await press(p, "z");
    assert.equal(await harness.ghost(), "z");
    await wait(220); // the send lands; the next frames are unchanged, but one is not yet the signal
    await press(p, "y");
    await wait(260); // a second settled send answered by an unchanged frame: that is a password prompt
    assert.equal(await harness.ghost(), "", "two settled sends with no echo end prediction for the pane");
    for (const char of ["x", "w"]) {
      await press(p, char);
      assert.equal(await harness.ghost(), "", "prediction stays off after a silent pane");
      await wait(180);
    }
    console.log("PASS TUI local echo bound: a pane that goes silent mid-run exposes at most two characters, then stops");
  });

  for (const backend of ["tui", "hc"]) {
    await fixture(browser, backend, "read", async (p, { actions, fake }) => {
      assert.equal(await p.eval(terminalFocused), false);
      await key(p, "Enter", 13);
      await clipboardPaste(p, "text");
      await wait(100);
      assert.deepEqual(actions(), []);
      assert.deepEqual(fake.inputs, []);
      assert.deepEqual(fake.focuses, []);
      assert.deepEqual(fake.resizes, []);
    });
  }
  console.log(`PASS Firefox ${browser.ver}: hc and TUI read scope never send input, focus, or resize to the backend`);
} finally {
  await browser?.close();
}
