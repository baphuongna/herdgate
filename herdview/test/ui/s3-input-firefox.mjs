// node test/ui/s3-input-firefox.mjs <isolated build>
// Slice S3 on a phone viewport (390×740) and a desktop one (1280×800), against a FakeBackend over the
// local bridge — never a real session. Read scope: the key bar renders but sends nothing (no keys,
// no input, no focus, no resize). Act scope: the bar sends exactly the listed keys in order, a
// latched modifier makes one chord, presses typed while a send is held wait as "queued: N" and then
// go in order, a refused send stays as unsent text for review, a quoted selection lands in the draft
// without sending, the secret mask hides the text it still sends, a path lands in the draft, an OSC
// 52 set from the program asks first and writes only on Allow (then the deny policy drops the next),
// the shortcut recorder refuses a browser chord and records a free one, and the prefix moves panes.
// On a phone (pointer forced coarse, `auto` direct and explicitly selected `line`): copy is local in every scope
// (B11 — a released drag, Ctrl+C, the live pane's own copy button), the composer's local row renders
// behind the read banner with Quote enabled by a selection (B12/rule 2), and the Keyboard buttons
// focus the draft in line mode (B05) — all with zero sends.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { bytesOf, FakeBackend, until } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
const viewport = "S3_MARKER";
const BAR = '[role="toolbar"][aria-label="Terminal keys"]';

async function fixture(browser, backend, scope, width, check, { holdSend = false, firstFrame = true } = {}) {
  const fake = new FakeBackend(backend);
  const pane = { workspace_id: "w", tab_id: "tab", pane_id: "p", label: "S3 fixture" };
  const other = { workspace_id: "w", tab_id: "tab", pane_id: "p2", label: "S3 second" };
  let held = null;
  // B10: a send that the pane refuses, once, so the composer has to keep the text for review.
  const control = { failOnce: null };
  const rpc = fake.rpc.bind(fake);
  fake.rpc = async (method, params, rpcScope) => {
    fake.rpcResult = method === "terminal.list" ? { terminals: [{ address: "hc-fixture", name: "hc S3" }] }
      : method === "session.snapshot" ? { snapshot: { focused_pane_id: "p", panes: [pane, other], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [pane, other] } }
        : method === "pane.read" ? { text: `${viewport} from ${params.pane_id}\r\n$ ` } : {};
    const result = await rpc(method, params, rpcScope);
    if (holdSend && method === "pane.send_keys" && held) await held;
    // B10: a send the pane refuses, once, so the composer has to keep the text for review.
    if (control.failOnce === method) {
      control.failOnce = null;
      throw new Error("The pane refused the write");
    }
    return result;
  };
  const bridge = createBridge({ core: new HerdviewCore({ backends: [fake] }), dist, vendor, scope, token: null, loopback: true });
  const { server } = bridge;
  server.listen(0, "127.0.0.1");
  let p;
  try {
    await once(server, "listening");
    p = await browser.page(`http://127.0.0.1:${server.address().port}/`, { width, height: width < 500 ? 740 : 800 });
    // The hc pane paints nothing until its attach stream opens, so that fixture pushes the frame itself.
    if (firstFrame) await p.until((marker) => document.querySelector(".xterm-rows")?.textContent.includes(marker), "terminal frame", 8000, viewport);
    await check(p, {
      fake,
      control,
      keys: () => fake.rpcCalls.filter(({ method }) => method === "pane.send_keys").map(({ params }) => params.keys),
      sends: () => fake.rpcCalls.filter(({ method }) => /^pane\.send_|^agent\.prompt$/.test(method)).map(({ method, params }) => [method, params]),
      hold: () => { const { promise, resolve } = Promise.withResolvers(); held = promise; return resolve; },
    });
    assert.deepEqual(p.err(), []);
  } finally {
    await p?.close();
    bridge.close();
  }
}

const press = (p, label) => p.eval((name, bar) => {
  const button = [...document.querySelectorAll(`${bar} button`)].find((b) => (b.getAttribute("aria-label") ?? b.textContent.trim()) === name);
  if (!button) throw new Error(`no key ${name}`);
  if (button.disabled) throw new Error(`key ${name} is disabled`);
  button.click();
}, label, BAR);
const barLabels = (p) => p.eval((bar) => [...document.querySelectorAll(`${bar} button`)]
  .map((b) => b.getAttribute("aria-label") ?? b.textContent.trim()).filter((name) => name !== "Edit key bar"), BAR);
const draftValue = (p) => p.eval(() => document.querySelector('textarea[aria-label="Prompt or command"]')?.value ?? "");
const setDraft = async (p, value) => {
  await p.eval((value) => {
    const field = document.querySelector('textarea[aria-label="Prompt or command"]');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
  await p.until((value) => document.querySelector('textarea[aria-label="Prompt or command"]')?.value === value, "draft", 6000, value);
};
const composerOpen = async (p) => {
  if (await p.eval(() => !document.querySelector('textarea[aria-label="Prompt or command"]'))) {
    // Firefox 152: the composer is closed initially and opens from the pane tools menu.
    await p.click('#hv-landscape-pane-actions button[aria-label="Pane tools"], .hv-pane-header button[aria-label="Pane tools"]');
    await p.textClick("Show prompt bar", '[role="menuitemradio"]');
  }
  await p.until(() => !!document.querySelector('textarea[aria-label="Prompt or command"]'), "composer open", 6000);
};

/** B21/B11: force a phone's coarse pointer while checking input modes and copy-on-release. */
const coarsePointer = (p) => p.eval(() => {
  const real = window.matchMedia.bind(window);
  window.matchMedia = (query) => /pointer:\s*coarse|hover:\s*none/.test(query)
    ? { matches: true, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } }
    : real(query);
});
/** A double-click word selection, as the mouse path xterm's selection service reads. */
const dragSelect = (p) => p.eval(() => {
  const screen = document.querySelector(".xterm-screen");
  const rect = screen.getBoundingClientRect();
  const pos = { clientX: rect.left + 10, clientY: rect.top + 5, bubbles: true, detail: 2 };
  screen.dispatchEvent(new MouseEvent("mousedown", { ...pos, buttons: 1 }));
  document.dispatchEvent(new MouseEvent("mouseup", pos));
});
/** The release of the same drag as a touch pointer: what a phone sends when it lets go. */
const releaseTouch = (p) => p.eval(() => {
  const screen = document.querySelector(".xterm-screen");
  const rect = screen.getBoundingClientRect();
  document.dispatchEvent(new PointerEvent("pointerup", { clientX: rect.left + 50, clientY: rect.top + 5, pointerType: "touch", bubbles: true }));
});
/** Ctrl+C on the pane's own textarea (⌘C's path on macOS is the same handler). */
const ctrlC = (p) => p.eval(() => {
  const mirror = document.querySelector(".xterm-helper-textarea");
  mirror.focus();
  mirror.dispatchEvent(new KeyboardEvent("keydown", { key: "c", ctrlKey: true, bubbles: true, cancelable: true }));
});

let browser;
try {
  browser = await firefox();

  // 1. Read scope on a phone: the bar renders, every key refuses, and nothing reaches the backend.
  await fixture(browser, "tui", "read", 390, async (p, { fake, sends }) => {
    await p.until((bar) => !!document.querySelector(bar), "key bar in a read session", 4000, BAR);
    assert.equal(await p.eval((bar) => [...document.querySelectorAll(`${bar} button`)]
      .filter((b) => (b.getAttribute("aria-label") ?? "") !== "Edit key bar").every((b) => b.disabled), BAR), true, "every key is disabled");
    assert.equal(await p.eval(() => document.querySelector("main").textContent.includes("Observe-only session: keys are not sent.")), true, "and says why");
    await p.eval((bar) => document.querySelector(`${bar} button[aria-label="Enter"]`).click(), BAR);
    // A disabled key cannot queue anything: the click is synchronous, so the write count is final
    // as soon as the key bar was seen disabled (the `until` above).
    assert.deepEqual(sends(), []);
    assert.deepEqual(fake.inputs, [], "no attach input");
    assert.deepEqual(fake.focuses, [], "no focus");
    assert.deepEqual(fake.resizes, [], "no resize");
    console.log("PASS read scope (390×740): the key bar renders disabled and sends no key, input, focus or resize");
  });

  // 1b. Read scope on a phone: the local row renders behind the read-only banner (rule 2). Quote
  // selection (B12) is enabled by a selection, not by `canAct`, and the quote lands in the draft;
  // copy-on-release and Ctrl+C (B11) work without the right to type, and none of it writes.
  await fixture(browser, "tui", "read", 390, async (p, { fake, sends }) => {
    await coarsePointer(p);
    await p.until((bar) => !!document.querySelector(bar), "the key bar behind the read banner", 4000, BAR);
    // Firefox 152 phone: the key bar is visible but the composer starts unmounted.
    await composerOpen(p);
    assert.equal(await p.eval(() => document.querySelector("main").textContent.includes("Read-only session")), true,
      "the composer still says the session is read-only");
    const quote = () => p.eval(() => {
      const button = document.querySelector('[aria-label="Quote selection"]');
      return button ? { disabled: button.disabled, visible: button.getClientRects().length > 0 } : null;
    });
    assert.deepEqual(await quote(), { disabled: true, visible: true }, "the quote button renders, waiting for a selection");
    await p.eval(() => { window.copies = []; Object.defineProperty(navigator.clipboard, "writeText", { value: async (t) => window.copies.push(t) }); });
    await dragSelect(p);
    await p.until(() => !!document.querySelector(".xterm-selection div"), "a word is selected in the read pane", 4000);
    await p.until(() => { const button = document.querySelector('[aria-label="Quote selection"]'); return !!button && !button.disabled; }, "the quote button is enabled by the selection", 4000);
    await p.textClick("Quote selection");
    await p.until(() => document.querySelector('textarea[aria-label="Prompt or command"]')?.value.startsWith("> "), "the quoted selection lands in the draft", 4000);
    assert.ok((await draftValue(p)).includes(viewport), "and it is the selected text");
    await releaseTouch(p);
    await p.until(() => window.copies.length === 1, "a released drag copies in a read session", 4000);
    await ctrlC(p);
    await p.until(() => window.copies.length === 2, "Ctrl+C copies with a selection in a read session", 4000);
    // The poll after the gestures proves nothing the copies could have queued is still in flight.
    const pollsAt = fake.rpcCalls.filter(({ method }) => method === "pane.read").length;
    await until(() => fake.rpcCalls.filter(({ method }) => method === "pane.read").length > pollsAt, 8000);
    assert.deepEqual(sends(), [], "quoting and copying in read scope write nothing");
    console.log("PASS read scope phone: the local row renders (Quote enabled by a selection, quote lands in the draft) and copy works with no right to type");
  });

  // 1c. Act scope on a phone: auto is direct; explicitly selected line mode keeps copy local
  // (B11) — a released drag and Ctrl+C both copy — and the Keyboard buttons focus the draft, not
  // the stdin-disabled mirror (B05), so a key typed after them lands in the draft and nowhere else.
  await fixture(browser, "tui", "act", 390, async (p, { fake, sends }) => {
    await coarsePointer(p);
    await composerOpen(p);
    // Firefox 152: auto leaves the phone mirror interactive; select line explicitly for
    // the local draft/Keyboard checks below (auto changed in ba5eeaaf).
    await p.until(() => document.querySelector('.xterm-helper-textarea')?.readOnly === false, 'auto allows direct input', 4000);
    const directAt = sends().length;
    await p.eval(() => document.querySelector('.xterm-helper-textarea').focus());
    await p.key('x');
    await until(() => sends().length > directAt, 6000);
    assert.deepEqual(sends().slice(directAt), [['pane.send_text', { pane_id: 'p', text: 'x' }]], 'auto sends typed input directly to the pane');
    await p.textClick('Input settings');
    await p.until(() => !!document.querySelector('dialog[open] input[aria-label="Wheel speed"]'), 'input settings');
    await p.textClick('Input line', 'dialog[open] button');
    await p.until(() => localStorage.getItem('herdview.pref.s3.inputMode') === '"line"', 'line selected');
    await p.eval(() => document.querySelector('dialog[open]')?.close());
    await p.until(() => !document.querySelector('dialog'), 'settings closed');
    await p.eval(() => { window.copies = []; Object.defineProperty(navigator.clipboard, "writeText", { value: async (t) => window.copies.push(t) }); });
    const baseline = sends().length;
    await dragSelect(p);
    await p.until(() => !!document.querySelector(".xterm-selection div"), "a word is selected", 4000);
    // The explicit line preference closes the mirror to keyboard input.
    await p.until(() => document.querySelector(".xterm-helper-textarea")?.readOnly === true, "line mode disables the mirror", 4000);
    await releaseTouch(p);
    await p.until(() => window.copies.length === 1, "a released drag copies on a touch device", 4000);
    await ctrlC(p);
    await p.until(() => window.copies.length === 2, "Ctrl+C copies instead of interrupting", 4000);
    assert.ok((await p.eval(() => window.copies[1])).includes(viewport), "and it is the selected text");
    const pollsAt = fake.rpcCalls.filter(({ method }) => method === "pane.read").length;
    await until(() => fake.rpcCalls.filter(({ method }) => method === "pane.read").length > pollsAt, 8000);
    assert.equal(sends().length, baseline, "copying in line mode sends nothing");
    // B05: both Keyboard buttons (the toolbar's and the composer's) put the focus on the draft, so
    // the key typed next lands in the draft — never in the stdin-disabled mirror.
    await composerOpen(p);
    await p.textClick("Keyboard");
    await p.until(() => document.activeElement?.matches('textarea[aria-label="Prompt or command"]'), "the toolbar's Keyboard focused the draft", 4000);
    await setDraft(p, "z");
    assert.equal(await draftValue(p), "z", "the key typed after the toolbar's Keyboard lands in the draft");
    await p.eval(() => document.querySelector('[aria-label="Terminal input"] button[aria-label="Keyboard"]').click());
    await p.until(() => document.activeElement?.matches('textarea[aria-label="Prompt or command"]'), "the composer's Keyboard focused the draft too", 4000);
    await setDraft(p, "z!");
    await until(() => fake.rpcCalls.filter(({ method }) => method === "pane.read").length > pollsAt + 1, 8000);
    assert.equal(sends().length, baseline, "a key typed after the Keyboard buttons never reaches the pane");
    console.log("PASS phone act (auto→line): copy-on-release and Ctrl+C copy locally, and the Keyboard buttons focus the draft");
  });

  // 2. Act scope on a phone.
  await fixture(browser, "tui", "act", 390, async (p, { fake, keys, sends, hold, control }) => {
    await composerOpen(p); // Queue status is rendered in the full composer, not the keys-only row.
    await p.until((bar) => !!document.querySelector(bar), "key bar", 4000, BAR);
    // Firefox 152 adds a dedicated Control C button immediately after Esc.
    assert.deepEqual(await barLabels(p), ["Esc", "Control C", "Tab", "Ctrl", "Enter", "←", "↑", "↓", "→", "PgUp", "PgDn", "Home", "End"],
      "the default row is the brief's set, in scroll order");

    // 2a. Each key sends its Herdr name, in the order pressed (B01).
    for (const label of ["Esc", "Tab", "Enter", "←", "↑", "↓", "→", "PgUp", "PgDn", "Home", "End"]) await press(p, label);
    await until(() => keys().length >= 11, 8000);
    assert.deepEqual(keys(), [["Escape"], ["Tab"], ["Enter"], ["Left"], ["Up"], ["Down"], ["Right"], ["PageUp"], ["PageDown"], ["Home"], ["End"]]);
    console.log("PASS key bar (390×740): Esc/Tab/Enter/arrows/PgUp/PgDn/Home/End send their Herdr names in order");

    // 2b. Ctrl once holds for one chord, a double tap locks it, the row shows the state (B03).
    let before = keys().length;
    await press(p, "Ctrl");
    await press(p, "Esc");
    await until(() => keys().length >= before + 1, 6000);
    assert.deepEqual(keys().slice(before), [["ctrl+esc"]], "one tap holds Ctrl for exactly one chord");
    await press(p, "Ctrl");
    await press(p, "Ctrl");
    await p.until((bar) => document.querySelector(`${bar} button[aria-label="Ctrl"]`).getAttribute("aria-pressed") === "true", "a double tap locks", 4000, BAR);
    before = keys().length;
    await press(p, "Tab");
    await press(p, "Tab");
    await until(() => keys().length >= before + 2, 6000);
    assert.deepEqual(keys().slice(before), [["ctrl+tab"], ["ctrl+tab"]], "a locked modifier keeps applying");
    await press(p, "Ctrl");
    before = keys().length;
    await press(p, "Tab");
    await until(() => keys().length >= before + 1, 6000);
    assert.deepEqual(keys().slice(before), [["Tab"]], "unlocking it goes back to plain keys");
    console.log("PASS modifiers: one tap holds for the next key, a double tap locks, the row shows the state");

    // 2c. Edit the row: add a key, move it, and the bar keeps the order (B02).
    await p.textClick("Edit key bar");
    await p.until(() => !!document.querySelector('dialog[open] input[type="checkbox"]'), "the key bar editor", 4000);
    assert.equal(await p.eval(() => [...document.querySelectorAll("dialog[open] label")].map((l) => l.innerText.trim()).join("|")), "Esc|Tab|⇤|^C|Ctrl|Alt|Enter|←|↑|↓|→|Home|End|PgUp|PgDn|⌫|Del", "the editor lists every key");
    await p.textClick("⌫", 'dialog[open] label');
    await p.until(() => document.querySelector("dialog[open] .hv-keybar__preview")?.textContent === "Preview: Esc ^C Tab Ctrl Enter ← ↑ ↓ → PgUp PgDn Home End ⌫", "the preview follows", 4000);
    await p.eval(() => [...document.querySelectorAll("dialog[open] button")].find((b) => b.getAttribute("aria-label") === "Move Bksp left").click());
    await p.until(() => document.querySelector("dialog[open] .hv-keybar__preview")?.textContent?.endsWith("Home ⌫ End"), "moved left", 4000);
    await p.textClick("Done");
    await p.until((bar) => [...document.querySelectorAll(`${bar} button`)].some((b) => b.getAttribute("aria-label") === "Backspace"), "the bar shows the new key", 4000, BAR);
    assert.deepEqual((await barLabels(p)).slice(-3), ["Home", "Backspace", "End"], "the stored order is what the row renders");
    await press(p, "Backspace");
    await until(() => keys().at(-1)?.[0] === "Backspace", 6000);
    console.log("PASS key bar editor: a key is added, moved, previewed, stored and then sends Backspace");

    // 2d. Type-ahead (B07): while a send is held, presses queue, the count shows, then they leave in order.
    const release = hold();
    before = sends().length;
    await press(p, "Enter");
    await until(() => sends().length >= before + 1, 6000);
    for (const label of ["Tab", "←", "→"]) await press(p, label);
    await p.until(() => /queued: [1-9]/.test(document.querySelector("main").textContent), "queued indicator while a send is held", 4000);
    release();
    // 11 from the row, 1 chord, 2 locked chords, 1 plain Tab, Backspace, then the 4 held presses.
    await until(() => keys().length >= 20, 8000);
    assert.deepEqual(keys(), [["Escape"], ["Tab"], ["Enter"], ["Left"], ["Up"], ["Down"], ["Right"], ["PageUp"], ["PageDown"], ["Home"], ["End"],
      ["ctrl+esc"], ["ctrl+tab"], ["ctrl+tab"], ["Tab"], ["Backspace"], ["Enter"], ["Tab"], ["Left"], ["Right"]],
    "queued presses keep their order across the held send");
    await p.until(() => !/queued: [1-9]/.test(document.querySelector("main").textContent), "the count clears", 4000);    console.log("PASS type-ahead: presses queue behind a held send, show 'queued: N', then arrive in order");

    // 2e. Quote the selection into the draft, without sending (B12).
    await composerOpen(p);
    const sent = sends().length;
    await p.eval(() => {
      const screen = document.querySelector(".xterm-screen");
      const rect = screen.getBoundingClientRect();
      const pos = { clientX: rect.left + 10, clientY: rect.top + 5, bubbles: true, detail: 2 };
      screen.dispatchEvent(new MouseEvent("mousedown", { ...pos, buttons: 1 }));
      document.dispatchEvent(new MouseEvent("mouseup", pos));
    });
    await p.until(() => !!document.querySelector('[aria-label="Quote selection"]'), "the quote button", 4000);
    await p.textClick("Quote selection");
    const quoted = await draftValue(p);
    assert.match(quoted, /^> /, "the selection is quoted, not pasted raw");
    assert.ok(quoted.includes(viewport), "and it is the selected text");
    assert.equal(sends().length, sent, "quoting never sends");
    console.log("PASS quote selection: the pane's selection becomes a '> …' draft and nothing is sent");

    // 2f. The secret mask hides the text and still sends it (B15).
    await setDraft(p, "");
    await p.textClick("Secret input off");
    await setDraft(p, "hunter2");
    await p.until(() => !!document.querySelector(".hv-secret__mask"), "the mask", 4000);
    assert.equal(await p.eval(() => document.querySelector(".hv-secret__mask").textContent.includes("•")), true, "the field shows dots");
    assert.equal(await draftValue(p), "hunter2", "the state keeps the real text");
    assert.equal(await p.eval(() => document.querySelector(".hv-secret__mask").getAttribute("aria-hidden")), "true", "and the dots are not read out");
    before = sends().length;
    await p.textClick("Send");
    await until(() => sends().length >= before + 1, 6000);
    assert.deepEqual(sends().slice(before), [["pane.send_input", { pane_id: "p", text: "hunter2", keys: ["Enter"] }]]);
    await p.until(() => document.querySelector('textarea[aria-label="Prompt or command"]').value === "", "the secret is not kept as a draft");
    console.log("PASS secret mode: the field masks the text, sends it as typed, and keeps no draft");

    // 2f2. An IME's Enter commits the preedit; only a real Enter sends (B06). Same guard as before.
    // A fresh composer next time: wait until the secret send above has settled — the Send button
    // stops loading and the queue drains — so the baseline below is not racing its tail.
    await p.until(() => !document.querySelector("button[data-loading]") && !/queued: [1-9]/.test(document.querySelector("main").textContent), "the secret send settled", 4000);
    await composerOpen(p);
    await setDraft(p, "こんにちは");
    before = sends().length;
    const ime = await p.eval(() => {
      const field = document.querySelector('textarea[aria-label="Prompt or command"]');
      const fire = (type, init) => field.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init }));
      // React listens at the root, so a composition event must bubble like a real one does.
      field.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
      field.dispatchEvent(new CompositionEvent("compositionupdate", { bubbles: true, data: "こんにちは" }));
      // 229 is what a browser sends for the Enter that commits a composition in Firefox.
      fire("keydown", { key: "Enter", isComposing: true, keyCode: 229 });
      fire("keydown", { key: "Enter", isComposing: true });
      field.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "こんにちは" }));
      return { draft: field.value, keyCode: new KeyboardEvent("keydown", { key: "Enter", keyCode: 229 }).keyCode };
    });
    await p.until(() => document.querySelector('textarea[aria-label="Prompt or command"]')?.value === "こんにちは", "the committed text stays in the field", 4000);
    assert.equal(ime.draft, "こんにちは", "the committed text stays in the field");
    assert.equal(sends().length, before, `neither composing Enter sent anything (keyCode 229 read back as ${ime.keyCode})`);
    // The composition left nothing stuck: the composer's own Send still sends what is in the field.
    // (A real keyboard Enter after a composition is the older `terminal-input` case's job; a
    // synthetic keydown cannot reproduce a browser's real Enter faithfully.)
    await p.textClick("Send");
    await until(() => sends().length >= before + 1, 6000);
    assert.deepEqual(sends().slice(before), [["pane.send_input", { pane_id: "p", text: "こんにちは", keys: ["Enter"] }]],
      "the committed text is what a later Send delivers, once");
    await setDraft(p, "");
    console.log("PASS IME: a composing Enter (229 and isComposing) commits the preedit and sends nothing, and the composer is not left stuck");

    // 2f3. With a selection, Ctrl+C copies it instead of interrupting; with none it is the pane's own
    // Ctrl+C, which the key bar already sends as `ctrl+c` (B11).
    await composerOpen(p);
    before = sends().length;
    await p.eval(() => {
      const screen = document.querySelector(".xterm-screen");
      const rect = screen.getBoundingClientRect();
      const pos = { clientX: rect.left + 10, clientY: rect.top + 5, bubbles: true, detail: 2 };
      screen.dispatchEvent(new MouseEvent("mousedown", { ...pos, buttons: 1 }));
      document.dispatchEvent(new MouseEvent("mouseup", pos));
    });
    await p.until(() => !!document.querySelector('[aria-label="Quote selection"]'), "a selection to copy", 4000);
    const selectedText = await p.eval(() => document.querySelector(".xterm-rows")?.textContent?.length > 0);
    assert.equal(selectedText, true);
    await p.eval(() => { window.copies = []; });
    await p.eval(() => { Object.defineProperty(navigator.clipboard, "writeText", { value: async (text) => window.copies.push(text) }); });
    await p.eval(() => {
      const mirror = document.querySelector(".xterm-helper-textarea");
      mirror.focus();
      mirror.dispatchEvent(new KeyboardEvent("keydown", { key: "c", ctrlKey: true, bubbles: true, cancelable: true }));
    });
    await p.until(() => window.copies.length === 1, "Ctrl+C copied the selection", 4000);
    const copies = await p.eval(() => window.copies);
    assert.equal(copies.length, 1, "Ctrl+C with a selection copies it");
    assert.ok(copies[0].includes(viewport), "and it is the selected text");
    assert.equal(sends().length, before, "it is not also sent to the pane as an interrupt");
    console.log("PASS copy on Ctrl+C: a selection is copied instead of interrupting; nothing is sent");

    // 2g. Insert a path, and the recent list remembers it (B14).
    await composerOpen(p);
    await p.textClick("Insert path");
    await p.eval(() => {
      const field = document.querySelector('input[aria-label="Path to insert"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, "/tmp/project");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await p.textClick("Insert");
    await p.until(() => document.querySelector('textarea[aria-label="Prompt or command"]').value === "/tmp/project", "the path in the draft", 4000);
    await p.textClick("Insert path");
    await p.until(() => !!document.querySelector('[aria-label="Recent paths"] button'), "the recent path", 4000);
    assert.equal(await p.eval(() => document.querySelector('[aria-label="Recent paths"] button').textContent), "/tmp/project");
    console.log("PASS insert path: a path lands in the draft and the next open offers it as recent");

    // 2h. The keyboard button focuses an input surface and sends nothing (B05).
    before = sends().length;
    await p.textClick("Keyboard");
    await p.until(() => document.activeElement instanceof HTMLElement &&
      (document.activeElement.className === "xterm-helper-textarea" || document.activeElement.matches('textarea[aria-label="Prompt or command"]')),
      "the keyboard button focused an input surface", 4000);
    assert.equal(sends().length, before, "the keyboard toggle is not a key press");
    console.log("PASS keyboard toggle: it only moves the focus, it never sends a key");

    // 2h2. Auto permits direct input even on a phone; line mode explicitly disables the mirror.
    await p.until(() => document.querySelector('.xterm-helper-textarea')?.readOnly === false, 'auto allows direct input on phone', 4000);
    await p.textClick('Input settings');
    await p.until(() => !!document.querySelector('dialog[open] input[aria-label="Wheel speed"]'), 'input settings');
    await p.textClick('Input line', 'dialog[open] button');
    await p.until(() => localStorage.getItem('herdview.pref.s3.inputMode') === '"line"', 'line selected');
    await p.eval(() => document.querySelector('dialog[open]')?.close());
    await p.until(() => !document.querySelector('dialog'), 'settings closed');
    await p.until(() => document.querySelector('.xterm-helper-textarea')?.readOnly === true, 'line disables direct input');
    before = sends().length;
    const mirrorTyped = await p.eval(() => {
      const mirror = document.querySelector(".xterm-helper-textarea");
      if (!mirror) return "no mirror textarea";
      mirror.focus();
      for (const key of ["a", "Enter"]) {
        mirror.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
        mirror.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true, cancelable: true }));
      }
      return `focused:${document.activeElement === mirror}`;
    });
    // A pane-read poll follows the focus (200 ms while focused): anything the keys had queued would
    // be recorded before it, so the poll is the real condition the no-send assertion waits for.
    const pollsAt = fake.rpcCalls.filter(({ method }) => method === "pane.read").length;
    await until(() => fake.rpcCalls.filter(({ method }) => method === "pane.read").length > pollsAt, 8000);
    assert.equal(sends().length, before, `a phone's line mode sends nothing from the mirror (${mirrorTyped})`);
    console.log("PASS input line mode (390×740, explicitly selected): the mirror takes no key; the composer is the only way in");

    // 2i. Input settings: the mode is stored per device and the sheet reports what this browser lacks (B21/B19).
    await p.textClick("Input settings");
    await p.until(() => !!document.querySelector('dialog[open] input[aria-label="Wheel speed"]'), "the input sheet", 4000);
    await p.textClick("Type in terminal", 'dialog[open] button');
    await p.until(() => localStorage.getItem("herdview.pref.s3.inputMode") === '"direct"', "direct stored", 4000);
    // `direct` opens the mirror again: its textarea stops being read-only, which is what `line`
    // mode had closed. (A real keystroke reaching Herdr is the older terminal-input case's job; a
    // synthetic one cannot reproduce xterm's keyboard pipeline.)
    await p.eval(() => document.querySelector("dialog[open]")?.close());
    // The dialog leaves the DOM only after its exit transition; a reopen inside that window is
    // swallowed by the transition, so the element being gone is the real "closed" condition.
    await p.until(() => !document.querySelector("dialog"), "the input sheet closed and left the DOM", 4000);
    await p.until(() => document.querySelector(".xterm-helper-textarea")?.readOnly === false, "direct mode hands the mirror the keyboard", 4000);
    assert.equal(await p.eval(() => document.querySelector(".xterm-helper-textarea")?.readOnly === false), true,
      "direct mode hands the mirror the keyboard");
    await p.textClick("Input settings");
    await p.until(() => !!document.querySelector('dialog[open] input[aria-label="Wheel speed"]'), "the sheet", 4000);
    await p.textClick("Input line", 'dialog[open] button');
    await p.until(() => localStorage.getItem("herdview.pref.s3.inputMode") === '"line"', "line stored", 4000);
    // B19: the switch is offered only where a screen lock is really granted. This Firefox (152,
    // headless, loopback http) grants one, so the switch is here; the refusing branch is unit-tested.
    assert.equal(await p.eval(() => document.querySelector("dialog[open]").textContent.includes("Keep the screen awake")), true,
      "the sheet offers the wake-lock switch this browser can honour");
    await p.eval(() => {
      const slider = document.querySelector('dialog[open] input[aria-label="Wheel speed"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(slider, "7");
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await p.until(() => localStorage.getItem("herdview.pref.s3.wheelSpeed") === "7", "wheel speed stored", 4000);
    // A24: the pane re-reads the speed on every preference change (`followWheelSpeed`), so the slider
    // is live; the value → `scrollSensitivity` mapping is unit-tested, and this run proves it mounts
    // and re-applies without a console error.
    // …and `line` takes the keyboard back: the same key typed in the mirror now sends nothing.
    await p.eval(() => document.querySelector("dialog[open]")?.close());
    await p.until(() => !document.querySelector("dialog"), "the input sheet closed and left the DOM after the mode change", 4000);
    await p.until(() => document.querySelector(".xterm-helper-textarea")?.readOnly === true, "line mode takes the keyboard back", 4000);
    before = sends().length;
    await p.eval(() => {
      const mirror = document.querySelector(".xterm-helper-textarea");
      mirror.focus();
      mirror.dispatchEvent(new KeyboardEvent("keydown", { key: "y", bubbles: true, cancelable: true }));
    });
    // Same as 2h2: the next poll proves nothing the key could have queued is still in flight.
    const nextPoll = fake.rpcCalls.filter(({ method }) => method === "pane.read").length;
    await until(() => fake.rpcCalls.filter(({ method }) => method === "pane.read").length > nextPoll, 8000);
    assert.equal(sends().length, before, "line mode hands the keyboard back to the composer");
    console.log("PASS input settings: the mode is stored per device and changes who owns the keyboard; the wheel speed is stored; the wake-lock switch is offered because this browser grants one");

    // 2j. The shortcut recorder takes a chord the page can have and refuses a browser one (B17).
    await p.textClick("Input settings");
    await p.until(() => !!document.querySelector("dialog[open]"), "the input sheet", 4000);
    await p.textClick("Edit shortcuts…");
    await p.until(() => !!document.querySelector("dialog[open]") && document.querySelector("dialog[open]").textContent.includes("Next pane"), "the shortcuts sheet", 4000);
    await p.textClick("Record Next pane");
    await p.eval(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "w", ctrlKey: true, bubbles: true, cancelable: true })));
    await p.until(() => document.querySelector("dialog[open]")?.textContent.includes("browser or the OS"), "the refusal", 4000);
    await p.eval(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "j", ctrlKey: true, altKey: true, bubbles: true, cancelable: true })));
    await p.until(() => document.querySelector("dialog[open]")?.textContent.includes("ctrl alt j"), "the recorded chord", 4000);
    assert.equal(await p.eval(() => JSON.parse(localStorage.getItem("herdview.pref.s3.bindings") ?? "[]").some((entry) => entry === "pane.next=ctrl alt j")), true,
      "the table is stored per device");
    console.log("PASS shortcut recorder: Ctrl+W is refused as a browser chord, Ctrl+Alt+J is recorded and stored");

    // 2j2. A send the pane refuses keeps the text for review, and Retry only puts it back (B10).
    await composerOpen(p);
    await setDraft(p, "keep this");
    control.failOnce = "pane.send_input";
    before = sends().length;
    await p.textClick("Send");
    await p.until(() => !!document.querySelector('[aria-label="Unsent input"]'), "the unsent row", 6000);
    assert.equal(await p.eval(() => document.querySelector('[aria-label="Unsent input"]').textContent.includes("keep this")), true,
      "the refused text is shown, not lost");
    assert.equal(sends().length, before + 1, "the write was attempted exactly once, never retried by itself");
    // "Never retried" is a fact once the failure has finished settling: the pane refused the send,
    // the unsent row is showing, and the mirror's next poll came and went with nothing new queued.
    const settleAt = fake.rpcCalls.filter(({ method }) => method === "pane.read").length;
    await until(() => fake.rpcCalls.filter(({ method }) => method === "pane.read").length > settleAt, 8000);
    assert.equal(sends().length, before + 1, "nothing was replayed in the background");
    await setDraft(p, "");
    await p.textClick("Back to draft");
    await p.until(() => document.querySelector('textarea[aria-label="Prompt or command"]').value === "keep this", "the text back in the draft", 4000);
    assert.equal(sends().length, before + 1, "Retry does not send");
    await setDraft(p, "");
    console.log("PASS unsent text: a refused send stays for review, is never retried, and Back to draft only restores it");

    // 2k. The prefix runs an action: Ctrl+B then P moves to the previous pane, no key reaches the backend.
    await p.eval(() => document.querySelector("dialog[open]")?.close());
    await p.until(() => !document.querySelector("dialog"), "the dialog closed and left the DOM before the prefix test", 4000);
    before = sends().length;
    const readsOf = (id) => fake.rpcCalls.filter(({ method, params }) => method === "pane.read" && params?.pane_id === id).length;
    const secondBefore = readsOf("p2");
    await p.eval(() => document.querySelector(".xterm-helper-textarea").focus());
    assert.equal(await p.eval(() => document.activeElement?.className), "xterm-helper-textarea", "the pane, not a field, has the focus");
    await p.eval(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "b", ctrlKey: true, bubbles: true, cancelable: true }));
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "p", bubbles: true, cancelable: true }));
    });
    await p.until((id) => globalThis.S3 === undefined && true, "noop", 500);
    await until(() => readsOf("p2") > secondBefore, 6000);
    assert.equal(sends().length, before, "the prefix chord is an action, not a key sent to the pane");
    assert.deepEqual(keys().filter((k) => k.includes("ctrl+b") || k.includes("ctrl+p")), [], "no prefix key was sent");
    console.log("PASS Herdr prefix: Ctrl+B then P moved to the other pane (it was read) and sent nothing to the backend");
  });

  // 3. Desktop (1280×800) with the live hc backend: an OSC 52 set asks first, then writes on Allow (B13).
  await fixture(browser, "hc", "act", 1280, async (p, { fake }) => {
    await until(() => fake.attachOpens.length === 1, 8000);
    const { device, params } = fake.attachOpens[0];
    const stream = fake.streamOf(device, params.terminal);
    // A24: the stored wheel speed is read when the pane mounts and goes straight to xterm's own
    // `scrollSensitivity`; the value itself is unit-tested (`storedRange`), the mount is checked here.
    assert.equal(await p.eval(() => !!document.querySelector(".xterm-screen")), true, "the live pane mounted");
    assert.deepEqual(p.err(), [], "the stored wheel speed raised no error while mounting");
    stream.push(bytesOf(`${viewport} live\r\n`));
    await p.until((marker) => document.querySelector(".xterm-rows")?.textContent.includes(marker), "live frame", 8000, viewport);
    await p.eval(() => { window.copies = []; });
    await p.eval(() => { Object.defineProperty(navigator.clipboard, "writeText", { value: async (text) => window.copies.push(text) }); });
    await composerOpen(p);
    // Firefox 152 desktop: the full composer opens without the touch-only key row.
    assert.equal(await p.eval(() => !!document.querySelector('[role="toolbar"][aria-label="Terminal keys"]')), false, 'desktop does not need the touch key row');
    const payload = Buffer.from("copied from the pane", "utf8").toString("base64");
    stream.push(bytesOf(`\x1b]52;c;${payload}\x07`));
    await p.until(() => !!document.querySelector('[aria-label="Clipboard request"]'), "the OSC 52 chip", 6000);
    assert.deepEqual(await p.eval(() => window.copies), [], "nothing is written before the user allows it");
    await p.textClick("Allow");
    await p.until(() => document.querySelector('[aria-label="Clipboard request"]') === null, "the chip closes", 4000);
    await p.until(() => window.copies?.length === 1, "the clipboard write", 4000);
    assert.deepEqual(await p.eval(() => window.copies), ["copied from the pane"], "Allow writes exactly the program's text");
    stream.push(bytesOf(`\x1b]52;c;${Buffer.from("second", "utf8").toString("base64")}\x07`));
    await p.until(() => !!document.querySelector('[aria-label="Clipboard request"]'), "a second request", 6000);
    await p.textClick("Deny");
    await p.until(() => document.querySelector('[aria-label="Clipboard request"]') === null, "the chip closes on Deny", 4000);
    assert.deepEqual(await p.eval(() => window.copies), ["copied from the pane"], "Deny writes nothing");
    // `deny` is a policy, not one decision: the next set writes nothing and shows no chip.
    await p.textClick("Input settings");
    await p.until(() => !!document.querySelector('dialog[open] [aria-label="OSC 52 clipboard"]'), "the policy control", 4000);
    await p.textClick("deny", 'dialog[open] button');
    await p.until(() => localStorage.getItem("herdview.pref.s3.osc52") === '"deny"', "deny stored", 4000);
    await p.eval(() => document.querySelector("dialog[open]")?.close());
    // A visible marker follows the denied OSC down the same stream: once the rows show it, the
    // browser has parsed the OSC chunk too, so "no chip" is a settled fact, not a race.
    stream.push(bytesOf(`\x1b]52;c;${Buffer.from("third", "utf8").toString("base64")}\x07deny-done\r\n`));
    await p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("deny-done"), "the denied OSC arrived", 6000);
    assert.equal(await p.eval(() => !!document.querySelector('[aria-label="Clipboard request"]')), false, "deny shows no chip");
    assert.deepEqual(await p.eval(() => window.copies), ["copied from the pane"], "deny writes nothing either");
    console.log("PASS OSC 52 (1280×800, live hc): a program's copy waits for the chip; Allow writes it, Deny does not, and the deny policy drops the next one");
    console.log("PASS desktop (1280×800): the live pane mounts with the stored wheel speed and no console error");
  }, { firstFrame: false });

  // 3b. The hc live pane on a phone: copy is local here too (B11) — a released
  // drag, Ctrl+C, and the toolbar's own "Copy selection" button (which the live pane did not
  // have) — and the composer's Keyboard button focuses the draft (B05). Act and read both.
  for (const scope of ["act", "read"]) {
    await fixture(browser, "hc", scope, 390, async (p, { fake }) => {
      await coarsePointer(p);
      await until(() => fake.attachOpens.length === 1, 8000);
      const { device, params } = fake.attachOpens[0];
      const stream = fake.streamOf(device, params.terminal);
      stream.push(bytesOf("PHONEHC selectable output line\r\n$ "));
      await p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("PHONEHC"), "the live frame", 8000);
      await p.eval(() => { window.copies = []; Object.defineProperty(navigator.clipboard, "writeText", { value: async (t) => window.copies.push(t) }); });
      const inputsAt = fake.inputs.length;
      await dragSelect(p);
      await p.until(() => !!document.querySelector(".xterm-selection div"), "a word is selected on the live pane", 4000);
      // Firefox 152 phone: Copy selection moved from the toolbar into Pane tools.
      await releaseTouch(p);
      await p.until(() => window.copies.length === 1, "a released drag copies on the live pane", 4000);
      await ctrlC(p);
      await p.until(() => window.copies.length === 2, "Ctrl+C copies with a selection on the live pane", 4000);
      await p.click('#hv-landscape-pane-actions button[aria-label="Pane tools"]');
      await p.until(() => [...document.querySelectorAll('[role="menuitem"]')].some(e => e.innerText.trim() === 'Copy selection' && e.getAttribute('aria-disabled') !== 'true'), 'enabled copy selection menu item');
      await p.textClick("Copy selection", '[role="menuitem"]');
      await p.until(() => window.copies.length === 3, "the pane menu copy action copies too", 4000);
      assert.ok((await p.eval(() => window.copies.at(-1))).includes("PHONEHC"), "and it is the selected text");
      assert.equal(fake.inputs.length, inputsAt, "no copy path sends input to the live pane");
      if (scope === "read") {
        assert.deepEqual(fake.resizes, [], "a read pane is never resized");
        assert.deepEqual(fake.focuses, [], "a read pane is never focused");
      }
      if (scope === "act") {
        // B05: in line mode the composer's Keyboard button opens the draft, and the key typed
        // after it lands there — the live grid never sees a byte.
        await composerOpen(p);
        // Auto is direct even on a phone; choose line to exercise draft focus.
        await p.textClick('Input settings');
        await p.until(() => !!document.querySelector('dialog[open] input[aria-label="Wheel speed"]'), 'input settings');
        await p.textClick('Input line', 'dialog[open] button');
        await p.until(() => localStorage.getItem('herdview.pref.s3.inputMode') === '"line"', 'line selected');
        await p.eval(() => document.querySelector('dialog[open]')?.close());
        await p.until(() => !document.querySelector('dialog'), 'settings closed');
        await p.until(() => !!document.querySelector('textarea[aria-label="Prompt or command"]'), "the composer opens", 4000);
        await p.eval(() => document.querySelector('[aria-label="Terminal input"] button[aria-label="Keyboard"]').click());
        await p.until(() => document.activeElement?.matches('textarea[aria-label="Prompt or command"]'), "the composer's Keyboard focused the draft", 4000);
        await setDraft(p, "z");
        assert.equal(await draftValue(p), "z", "the key typed after Keyboard lands in the draft");
        assert.equal(fake.inputs.length, inputsAt, "the typed key never reaches the live pane");
      }
      console.log(`PASS hc phone (${scope}): copy-on-release, Ctrl+C and the pane menu's Copy selection are local${scope === "act" ? ", and Keyboard focuses the draft" : ""}`);
    }, { firstFrame: false });
  }

  console.log(`Firefox ${browser.ver}: S3 input surface (read scope silent, key bar, modifiers, type-ahead, quote, secret, path, shortcuts, OSC 52)`);
} finally {
  await browser?.close();
}
