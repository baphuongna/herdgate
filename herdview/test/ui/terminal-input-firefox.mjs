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
const FIELD = 'textarea:is([aria-label^="Write to "], [aria-label^="Soạn cho "])';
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

/** S1b: the segmented is on the band at desktop widths; a narrow frame keeps the view choice in the
 * pane's ⋯ menu (Pane actions › Reading and input), where a submenu opens on click. */
const MENU_ROWS = '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]';
const paneAction = async (p, ...path) => {
  await p.click('.hv-pane-toolbar button[aria-label="Pane actions"]');
  await p.until(() => !!document.querySelector('.hv-pane-toolbar .hv-shell-menu [role="menu"]'), "the pane menu", 4000);
  for (const label of path) await p.textClick(label, MENU_ROWS);
};
const SEGMENTED = '[role="radiogroup"][aria-label="Pane view"]';
const view = async (p, name) => (await p.eval((sel) => !!document.querySelector(sel), SEGMENTED))
  ? p.textClick(name, `${SEGMENTED} [role="radio"]`)
  : paneAction(p, "Reading and input", name);
const text = (value) => ["pane.send_text", { pane_id: "p", text: value }];
const keys = (...keys) => ["pane.send_keys", { pane_id: "p", keys }];
const paste = (value, keys = []) => ["pane.send_input", { pane_id: "p", text: value, keys }];

async function typeAndClick(p, value, label) {
  await p.eval((sel, value, label) => {
    const textarea = document.querySelector(sel);
    for (const data of value) textarea.dispatchEvent(new InputEvent("input", { data, inputType: "insertText", bubbles: true }));
    const button = [...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === label || b.getAttribute("aria-label") === label);
    if (!button || button.disabled) throw new Error(`Missing enabled ${label} control`);
    button.click();
  }, input, value, label);
}

async function draft(p, value) {
  await p.eval((selector, value) => {
    const field = document.querySelector(selector);
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }, FIELD, value);
  await p.until((field, value) => document.querySelector(field)?.value === value, "composer draft", 6000, FIELD, value);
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

let browser;
try {
  browser = await firefox();
  await fixture(browser, "hc", "act", async (p, { fake }) => {
    await compose(p, 13);
    await compose(p, 229);
    await until(() => fake.inputs.length >= 4);
    assert.deepEqual(fake.inputs.map(({ bytes }) => decoder.decode(bytes)), ["x", "\r", "x", "\r"]);
    // The hc live pane keeps its own toolbar: Keyboard is still a button on it (XtermView).
    await p.textClick("Keyboard");
    assert.equal(await p.eval(terminalFocused), true);
    console.log("PASS hc IME: candidate Enter suppressed, then one text and one real Enter (13 and 229)");
  });
  await fixture(browser, "tui", "act", async (p, { actions, polls, holdText, setVisible }) => {
    for (const code of [13, 229]) await compose(p, code);
    await until(() => actions().length >= 4);
    assert.deepEqual(actions(), [text("x"), keys("enter"), text("x"), keys("enter")]);
    console.log("PASS TUI IME: candidate Enter suppressed, then one text and one real Enter (13 and 229)");

    await paneAction(p, "Reading and input", "Prompt bar");
    await p.click(".hv-composer-controls summary");
    let start = actions().length;
    await typeAndClick(p, "abc", "Enter");
    await until(() => actions().length >= start + 2);
    assert.deepEqual(actions().slice(start), [text("abc"), keys("Enter")]);
    await draft(p, "composer send");
    start = actions().length;
    await typeAndClick(p, "def", "Send");
    await until(() => actions().length >= start + 2);
    assert.deepEqual(actions().slice(start), [text("def"), paste("composer send", ["Enter"])]);
    await p.until((field) => document.querySelector(field).value === "", "sent draft cleared", 6000, FIELD);
    await draft(p, "composer paste");
    start = actions().length;
    await typeAndClick(p, "ghi", "Paste without Enter");
    await until(() => actions().length >= start + 2);
    assert.deepEqual(actions().slice(start), [text("ghi"), paste("composer paste")]);
    await p.until((field) => document.querySelector(field).value === "", "pasted draft cleared", 6000, FIELD);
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
    await p.until(() => [...document.querySelectorAll('.hv-composer-stack [role="alert"]')].some((el) => el.textContent.includes("dropped 1 queued item")), "composer drop reported");
    assert.equal(await p.eval((field) => document.querySelector(field).value, FIELD), "preserve this draft");
    assert.deepEqual(actions().slice(start), [text("bad")]);
    console.log("PASS TUI queue: quick key, Send and Paste without Enter follow typed text; failure drops Enter and preserves unsent draft");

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

    // S1b: Re-read pane lives in the pane menu; the band control that must keep focus across polls is
    // the menu's trigger (Pane actions).
    await p.eval(() => document.querySelector('[aria-label="Pane actions"]').focus());
    const before = polls();
    await until(() => polls() >= before + 3, 5000);
    assert.equal(await p.eval(() => document.activeElement.getAttribute("aria-label")), "Pane actions");
    await view(p, "History (600)");
    await p.until(terminalFocused, "desktop History auto-focus");
    await view(p, "Viewport");
    await p.until(terminalFocused, "desktop Viewport auto-focus");
    await p.viewport({ width: 390, height: 740 });
    await p.until(() => document.querySelector(".hv-workbench-shell").hasAttribute("data-compact"), "compact layout");
    await p.eval(() => document.querySelector('[aria-label="Pane actions"]').focus());
    await view(p, "History (600)");
    await view(p, "Viewport");
    assert.equal(await p.eval(terminalFocused), false);
    await paneAction(p, "Reading and input", "Keyboard");
    assert.equal(await p.eval(terminalFocused), true);
    console.log("PASS TUI focus: 3+ polls keep toolbar focus, desktop view changes focus, compact requires Keyboard");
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
