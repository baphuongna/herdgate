// node test/ui/ime-chrome.mjs /absolute/path/to/web-build   (manifest: suite "ime", browser "chrome")
//
// V2 (09/12/2026): what a phone's soft keyboard sends to a pane, through Chrome's own input pipeline
// (test/ui/chrome.mjs): Firefox can only dispatch synthetic events, which never reach xterm's
// heuristics the way a keyboard does. Three things are proven here:
//  A. a composing keyboard's Vietnamese reaches the pane once, by xterm's own path;
//  B. a character xterm leaves behind (keydown key=Unidentified keyCode=0 and no keyup, then
//     insertText — measured: xterm 6 forwards such text only when it saw no keydown) is forwarded
//     once by the net (ime-watch.ts), and nothing xterm did forward is sent twice;
// The oracle is what the keyboard put into the textarea — every committed composition's text and
// every non-composing `insertText` that grew it — read from the page's own events: the pane must
// receive exactly those, each once. (Chrome's IME differs with the session bus: without one, a
// composition ends after its first update and the next `imeSetComposition` appends to the textarea;
// the oracle holds under both.)
//  C. Diagnostics › Keyboard shows the events and "Copy report" carries them — kinds, key codes
//     and lengths, never a typed character.
//  B2. A key that arrives as a key event and is inserted by the browser too (a phone keyboard's
//     space — the owner's typed "ismobile  still", 10/12): once. xterm sends it at keypress and
//     leaves the insertion; the echo is stopped before xterm sees it, and the keypress is not
//     silence for the net.
//  D. Telex (telex.ts): on by default where the pointer is coarse, off and on again from the pane's
//     ⋯ menu; `chaof` typed on a plain keyboard reaches the pane as `chao`, two backspaces, `ào`.
//  E. The attached native terminal (the other mount): the same space-once and the same Telex.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { chrome } from "./chrome.mjs";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);
const vendor = new URL("../../vendor", import.meta.url).pathname;
const viewport = "VIEWPORT_MARKER";
const input = ".xterm-helper-textarea";
const DIAG = '[data-testid="s3e-diagnostics"]';
const KEYBOARD = '[data-testid="s3e-diagnostics-keyboard"]';

/** `tui`: the viewport mirror (mountTuiTerminal); `hc`: the attached native terminal (mountXterm) — the net and Telex sit on both. */
async function fixture(browser, check, backend = "tui") {
  const fake = new FakeBackend(backend);
  const bytesOf = (text) => new TextEncoder().encode(text);
  const pane = { workspace_id: "w", tab_id: "t", pane_id: "p", label: "IME fixture" };
  const rpc = fake.rpc.bind(fake);
  fake.rpc = async (method, params, scope) => {
    fake.rpcResult = method === "terminal.list" ? { terminals: [{ address: "hc-fixture" }] }
      : method === "session.snapshot" ? { snapshot: { panes: [pane], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [pane] } }
      : method === "pane.read" ? { text: `\x1b[?2004h\x1b[33m${viewport}\x1b[0m\r\n$ ` } : {};
    return rpc(method, params, scope);
  };
  const bridge = createBridge({ core: new HerdviewCore({ backends: [fake] }), dist, vendor, scope: "act", token: null, loopback: true });
  bridge.server.listen(0, "127.0.0.1");
  try {
    await once(bridge.server, "listening");
    const p = browser.page;
    await p.goto(`http://127.0.0.1:${bridge.server.address().port}/`);
    if (backend === "hc") {
      for (const end = Date.now() + 8000; fake.attachOpens.length === 0;) { assert.ok(Date.now() < end, "the native terminal attached"); await p.sleep(50); }
      const { device, params } = fake.attachOpens[0];
      fake.streamOf(device, params.terminal)?.push(bytesOf(`\x1b[?2004h\x1b[33m${viewport}\x1b[0m\r\n$ `));
    }
    await p.until((marker) => document.querySelector(".xterm-rows")?.textContent.includes(marker), "initial terminal frame", 10000, viewport);
    await p.sleep(600);
    // The first-run guide is a modal sheet; a modal makes the rest inert, so the keyboard could never reach the pane.
    await p.eval(() => { [...document.querySelectorAll("dialog[open] button")].find((b) => b.getClientRects().length && (b.innerText ?? "").trim() === "Skip")?.click(); });
    await p.until(() => ![...document.querySelectorAll("dialog[open]")].some((d) => d.getClientRects().length), "the guide sheet closed", 8000);
    await p.sleep(400);
    // What the textarea saw, in order — printed only when an assertion fails, so a timing question has evidence.
    await p.eval(() => {
      window.__imeEvents = [];
      window.__insertions = [];
      const textarea = document.querySelector(".xterm-helper-textarea");
      // The textarea before the current change: read at beforeinput, and again after every input (an input
      // without a beforeinput adds nothing) — the same rule the net uses.
      const before = { value: textarea.value };
      textarea.addEventListener("beforeinput", () => { before.value = textarea.value; }, true);
      for (const type of ["keydown", "keyup", "beforeinput", "input", "compositionstart", "compositionupdate", "compositionend"]) {
        textarea.addEventListener(type, (event) => {
          const text = event.data ?? "";
          const grew = textarea.value.length > before.value.length;
          if (type === "input") before.value = textarea.value;
          window.__imeEvents.push(`${type}${event.inputType ? ":" + event.inputType : ""} key=${event.key ?? ""} kc=${event.keyCode} data=${text.length} comp=${event.isComposing ?? ""} value=${textarea.value.length}`);
          if (type === "compositionend") window.__insertions.push(text);
          else if (type === "input" && event.inputType === "insertText" && !event.isComposing && text && grew) window.__insertions.push(text);
        }, true);
      }
    });
    const insertions = () => p.eval(() => window.__insertions);
    // What reached the pane: the mirror's text and key RPCs, or the native terminal's input bytes.
    const sent = () => backend === "hc"
      ? fake.inputs.map(({ bytes }) => ["text", new TextDecoder().decode(bytes)])
      : fake.rpcCalls.filter(({ method }) => /^pane\.send_|^agent\.prompt/.test(method)).map(({ method, params }) => [method.replace(/^pane\.send_/, ""), params.text ?? params.keys ?? null]);
    try {
      await check(p, { sent, fake, insertions });
    } catch (error) {
      // The evidence of a timing question: what the textarea saw, and what reached the pane.
      const [evidence, insertedTexts] = await Promise.all([p.eval(() => window.__imeEvents ?? []), insertions()]).catch(() => [["(the journal is unreadable)"], []]);
      // A new error: an AssertionError's printed text is fixed when it is made.
      throw new Error(`${error instanceof Error ? error.message : String(error)}\n--- textarea events ---\n${evidence.join("\n")}\n--- the keyboard inserted ---\n${JSON.stringify(insertedTexts)}\n--- sent to the pane ---\n${JSON.stringify(sent())}`, { cause: error });
    }
    assert.deepEqual(p.errors(), [], "no page errors");
  } finally {
    bridge.close();
  }
}

const focused = (p) => p.eval((sel) => document.activeElement?.matches(sel) ?? false, input);
const K229 = (p) => p.keyDown("Process", "", 229);
const PANE_TOOLS = 'button[data-testid="pane-tools"]';
const MENU_ITEMS = '[role="menu"] [role="menuitem"]';

/** One finger tap on the terminal, as on the phone: the pane takes the keyboard by itself. */
async function tapTerminal(p) {
  const [x, y] = await p.eval(() => { const r = document.querySelector(".xterm-screen").getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + Math.min(300, r.height / 2))]; });
  await p.tap(x, y);
  await p.until((sel) => document.activeElement?.matches(sel) ?? false, "the tap focused the terminal", 6000, input);
  await p.sleep(300);
}
/** The pane's ⋯ menu, open: its items' labels. */
async function openPaneMenu(p) {
  await p.eval((sel) => { [...document.querySelectorAll(sel)].find((b) => b.getClientRects().length)?.click(); }, PANE_TOOLS);
  await p.until((sel) => [...document.querySelectorAll(sel)].some((n) => n.getClientRects().length), "the pane menu", 6000, MENU_ITEMS);
  await p.sleep(300);
  return p.eval((sel) => [...document.querySelectorAll(sel)].filter((n) => n.getClientRects().length).map((n) => (n.innerText ?? "").trim()).join("\n"), MENU_ITEMS);
}
async function pickPaneMenuItem(p, label) {
  const menu = await openPaneMenu(p);
  assert.ok(menu.includes(label), `the pane menu offers "${label}" (it offers: ${menu.split("\n").join(" | ")})`);
  await p.eval((sel, text) => { [...document.querySelectorAll(sel)].find((n) => n.getClientRects().length && (n.innerText ?? "").trim() === text)?.click(); }, MENU_ITEMS, label);
  await p.until(() => ![...document.querySelectorAll('[role="menu"]')].some((n) => n.getClientRects().length), "the pane menu closed", 6000);
  await p.sleep(300);
}

async function openKeyboardTab(p) {
  await p.eval(() => document.querySelector('button[aria-label="Herdview menu"]')?.click());
  await p.until(() => [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].some((n) => n.getClientRects().length), "the Herdview menu", 8000);
  await p.sleep(300);
  await p.eval(() => [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].find((n) => n.getClientRects().length && (n.innerText ?? "").trim() === "Diagnostics…")?.click());
  await p.until((sel) => !!document.querySelector(sel), "the diagnostics dialog", 6000, DIAG);
  await p.sleep(500);
  await p.eval((sel) => { [...document.querySelectorAll(`${sel} [role="tab"], ${sel} [role="radio"], ${sel} button`)].find((n) => n.getClientRects().length && /^Keyboard(\s|$)/.test((n.innerText ?? "").trim()))?.click(); }, DIAG);
  await p.until((sel) => !!document.querySelector(sel), "the Keyboard tab", 6000, KEYBOARD);
  await p.sleep(300);
  return p.eval((sel) => document.querySelector(sel).innerText, KEYBOARD);
}

const browser = await chrome({ mobile: true, width: 390, height: 844 });
try {
  await fixture(browser, async (p, { sent, insertions }) => {
    /** What the keyboard inserted since the last checkpoint, as the pane should receive it. */
    let insertedFrom = 0;
    const inserted = async () => { const all = await insertions(); const delta = all.slice(insertedFrom).map((text) => ["text", text]); insertedFrom = all.length; return delta; };
    await tapTerminal(p);

    // V1. Telex is on by default where the pointer is coarse, and the pane's ⋯ menu turns it off (the
    // cases below type plain letters). Its label names the state it is in.
    assert.match(await openPaneMenu(p), /Vietnamese Telex \(on\)/, "V1 Telex is on by default on a coarse pointer");
    await p.key("Escape", "Escape", 27);
    await p.sleep(300);
    await pickPaneMenuItem(p, "Vietnamese Telex (on)");
    assert.equal(await p.eval(() => localStorage.getItem("herdview.pref.s3.telex")), "false", "V1 the switch is a stored preference");
    await tapTerminal(p);

    // A. physical keys first: the baseline.
    for (const ch of "ls") await p.key(ch, `Key${ch.toUpperCase()}`, ch.toUpperCase().charCodeAt(0), ch);
    await p.sleep(500);
    assert.deepEqual(sent(), [["text", "ls"]], "A ascii: two physical keys reach the pane");

    // A. a composing keyboard (Gboard Vietnamese): keydown 229 before every step, the syllable grows, space commits.
    let from = sent().length;
    for (const text of ["c", "ch", "cha", "chao"]) { await K229(p); await p.ime(text); await p.sleep(120); }
    await K229(p); await p.ime("chào "); await p.sleep(120); await K229(p); await p.commit("chào ");
    await p.sleep(700);
    const committed = await inserted();
    assert.ok(committed.length >= 1, "A IME: the keyboard committed something");
    assert.deepEqual(sent().slice(from), committed, "A IME: the pane receives what the keyboard committed, each once, by xterm's own path");

    // B. the character xterm leaves behind: keydown Unidentified (0) with no keyup, then insertText.
    from = sent().length;
    await p.keyDown("Unidentified", "", 0);
    await p.commit("â");
    // The answer is read on this side (what the pane received), so the wait is Node's, not the page's.
    for (const end = Date.now() + 4000; sent().slice(from).length === 0;) { assert.ok(Date.now() < end, "the net forwarded the character xterm left behind"); await p.sleep(50); }
    await p.sleep(700);
    assert.deepEqual(sent().slice(from), [["text", "â"]], "B net: forwarded once, by the net");

    assert.deepEqual(await inserted(), [["text", "â"]], "B net: the keyboard inserted that one character");

    // B. an input event with no beforeinput before it (a browser may skip it) is no new text: nothing is sent.
    from = sent().length;
    await p.eval((sel) => document.querySelector(sel).dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: "â" })), input);
    await p.sleep(700);
    assert.deepEqual(await inserted(), [], "B an input without a beforeinput is no new insertion");
    assert.deepEqual(sent().slice(from), [], "B an input without a beforeinput sends nothing");

    // B. Safari ends a composition and then reports the committed text once more as `insertText`: it replaces
    //    the committed text with itself, the textarea does not grow, and nothing may be sent a second time.
    from = sent().length;
    await p.eval((sel) => document.querySelector(sel).select(), input);
    await p.keyDown("Unidentified", "", 0);
    await p.commit("â");
    await p.sleep(700);
    assert.deepEqual(await inserted(), [], "B a re-report of the committed text is no new insertion");
    assert.deepEqual(sent().slice(from), [], "B the re-reported text is not sent twice");

    // B. nothing xterm forwards itself is sent twice.
    from = sent().length;
    await p.key("a", "KeyA", 65, "a");
    await p.sleep(500);
    assert.deepEqual(sent().slice(from), [["text", "a"]], "B physical key after the net: once");
    assert.deepEqual(await inserted(), [], "B a physical key inserts nothing into the textarea");
    from = sent().length;
    await p.keyDown("Process", "", 229); await p.commit("b"); await p.sleep(700);
    assert.deepEqual(await inserted(), [["text", "b"]], "B insertText after keydown 229: one insertion");
    assert.deepEqual(sent().slice(from), [["text", "b"]], "B insertText xterm forwards (keydown 229): once, not twice");
    from = sent().length;
    await p.keyDown("Unidentified", "", 0); await p.keyUp("Unidentified", "", 0); await p.commit("x"); await p.sleep(700);
    assert.deepEqual(await inserted(), [["text", "x"]], "B insertText after a keyup: one insertion");
    assert.deepEqual(sent().slice(from), [["text", "x"]], "B insertText after a keyup: once, not twice");

    // B2. The echo: a space key event is xterm's (sent at keypress), and the browser inserts the same
    //     character after it. xterm leaves the insertion (it saw the keydown) and, after a keyup, would
    //     send it again; neither happens. The insertion is the keyboard's, so the oracle here is the pane's.
    const spaceOnce = async (what, run) => {
      from = sent().length;
      await run();
      await p.sleep(700);
      assert.deepEqual(sent().slice(from), [["text", " "]], `B2 ${what}: one space`);
      await inserted();
    };
    await spaceOnce("a space key event (keydown, keypress, insertion, keyup)", async () => { await p.key(" ", "Space", 32, " "); });
    await spaceOnce("a space key event, its commit, then keyup", async () => { await p.keyDown(" ", "Space", 32, " "); await p.sleep(30); await p.commit(" "); await p.keyUp(" ", "Space", 32); });
    await spaceOnce("a space key event, keyup, then its commit", async () => { await p.keyDown(" ", "Space", 32, " "); await p.keyUp(" ", "Space", 32); await p.sleep(30); await p.commit(" "); });
    from = sent().length;
    await p.key("z", "KeyZ", 90, "z");
    await p.sleep(500);
    assert.deepEqual(sent().slice(from), [["text", "z"]], "B2 a letter key event (sent at keypress): once");
    await inserted();

    // C. the Keyboard tab.
    const tab = await openKeyboardTab(p);
    assert.match(tab, /pointer=coarse/, "C the tab names the device: a coarse pointer");
    assert.match(tab, / telex=off/, "C the tab names the Telex switch");
    assert.match(tab, /echo=stopped/, "C the tab shows a stopped echo");
    for (const line of ["compositionstart", "via=xterm", "via=net", "key=Unidentified kc=0", "key=Process kc=229", "key=<chr> kc=-1"]) {
      assert.ok(tab.includes(line), `C the tab shows "${line}"`);
    }
    for (const typed of ["â", "chào"]) assert.equal(tab.includes(typed), false, `C the tab never shows the typed text "${typed}"`);
    // "Copy report": the same section, on the clipboard (faked, as guide-firefox does).
    await p.eval(() => {
      const writes = [];
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (text) => { writes.push(text); return Promise.resolve(); } } });
      window.__reportWrites = writes;
    });
    await p.eval((sel) => { [...document.querySelectorAll(`${sel} button`)].find((b) => b.getClientRects().length && (b.innerText ?? "").trim() === "Copy report")?.click(); }, DIAG);
    await p.until(() => (window.__reportWrites ?? []).length === 1, "one clipboard write", 4000);
    const report = await p.eval(() => window.__reportWrites[0]);
    assert.match(report, /^## Keyboard \(IME\)$/m, "C the report carries the Keyboard section");
    assert.match(report, /^- device: pointer=coarse/m, "C the report carries the device line");
    const times = [...report.matchAll(/^\+(\d+)ms /gm)].map((match) => Number(match[1]));
    assert.ok(times.length >= 10, `C the report lists the entries (${times.length} lines)`);
    assert.deepEqual(times, [...times].sort((a, b) => a - b), "C the report lists the entries oldest first");
    // The window keeps the newest 60: with more typed above, the first tap's focus has scrolled out — the first line is a key or a focus either way.
    assert.match(report, /^\+\d+ms (?:focus|blur|keydown|keyup|keypress) /m, "C the report's first keyboard entry is a key or a focus, not an emission out of nowhere");
    assert.match(report, / via=net /m, "C the report says which path forwarded");
    for (const typed of ["â", "chào"]) assert.equal(report.includes(typed), false, `C the report never carries "${typed}"`);
    // Clear feed empties it too.
    await p.eval((sel) => { [...document.querySelectorAll(`${sel} button`)].find((b) => b.getClientRects().length && (b.innerText ?? "").trim() === "Clear feed")?.click(); }, DIAG);
    await p.until((sel) => document.querySelector(sel)?.innerText.includes("No keyboard events recorded yet"), "the keyboard log cleared", 4000, DIAG);
    await p.key("Escape", "Escape", 27);
    await p.until((sel) => !document.querySelector(sel), "the diagnostics dialog closed", 6000, DIAG);

    // D. Telex, back on from the menu: a plain keyboard's `chaof` is `chào` on the pane — what was typed,
    //    then backspaces and the rewritten syllable (telex.ts; the owner's gotty engine).
    await pickPaneMenuItem(p, "Vietnamese Telex (off)");
    assert.equal(await p.eval(() => localStorage.getItem("herdview.pref.s3.telex")), "true", "D the switch is back on");
    await tapTerminal(p);
    from = sent().length;
    for (const ch of "chaof") { await p.key(ch, `Key${ch.toUpperCase()}`, ch.toUpperCase().charCodeAt(0), ch); await p.sleep(40); }
    await p.sleep(700);
    const typed = sent().slice(from).map(([kind, value]) => kind === "text" ? value : (Array.isArray(value) ? value : [value]).map((key) => `<${key}>`).join("")).join("");
    assert.equal(typed, "chao<backspace><backspace>ào", "D Telex: the pane receives `chao`, two backspaces, `ào` — it shows `chào`");
    await inserted();
    // A key event's space and a committed word are Telex's too; anything that is not a syllable passes.
    from = sent().length;
    await p.key(" ", "Space", 32, " ");
    await p.sleep(300);
    assert.deepEqual(sent().slice(from), [["text", " "]], "D Telex: a space passes, and ends the syllable");
    await inserted();
  });
  // E. The other mount: a pane attached to a native terminal (mountXterm) has the same door.
  await fixture(browser, async (p, { sent }) => {
    await tapTerminal(p);
    let from = sent().length;
    for (const ch of "chaof") { await p.key(ch, `Key${ch.toUpperCase()}`, ch.toUpperCase().charCodeAt(0), ch); await p.sleep(40); }
    await p.sleep(700);
    const typed = sent().slice(from).map(([, text]) => text).join("");
    assert.equal(typed, "chao\x7f\x7fào", "E native: Telex rewrites the letters on their way to the attached terminal");
    from = sent().length;
    await p.key(" ", "Space", 32, " ");
    await p.sleep(700);
    assert.deepEqual(sent().slice(from), [["text", " "]], "E native: a space key event reaches the attached terminal once");
  }, "hc");
  console.log("PASS ime-chrome: phone IME reaches the pane once (xterm, the net, no echo twice), Telex rewrites a plain keyboard (both mounts), the Keyboard tab and report carry kinds and codes only");
} finally {
  await browser.close();
}
process.exit(0);
