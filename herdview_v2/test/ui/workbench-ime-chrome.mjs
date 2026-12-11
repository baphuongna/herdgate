// Matrix rows `terminal-input` (IME half) and `ime` (input half, ticket 09 owns the rest). Run:
//   CHROME_BIN=... node test/ui/workbench-ime-chrome.mjs   (manifest: suite "workbench-ime", browser "chrome")
// A phone's soft keyboard through Chrome's own input pipeline (test/ui/chrome.mjs) into the Workbench's attached native
// terminal, over the real /ws and adapter with a FAKE backend (what the pane receives is read from the fake's inputs):
//  A. physical keys reach the pane once; B. a composing keyboard's text reaches it once, by xterm's own path;
//  C. a character xterm leaves behind (keydown Unidentified, no keyup, then insertText) is forwarded once by the net;
//     an input without a beforeinput and a re-report of committed text send nothing; B2. a space key event and the
//     browser's insertion of it is one space; D. Telex: on by default on a coarse pointer, `chaof` arrives as
//     `chao`, two backspaces (DEL), `ào`; the pane menu switches it off and on and stores the preference.
// The oracle is what the keyboard put into the textarea (committed compositions and non-composing insertions that grew it).
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";
import { chrome } from "./chrome.mjs";

const input = ".xterm-helper-textarea";
const bytesOf = (text) => new TextEncoder().encode(text);
const app = await startApp({ fixture: "fake", seed: (backend) => {
  backend.rpcHandler = (method) => (method === "terminal.list" ? { terminals: [{ address: "t1" }] } : null);
} });
const browser = await chrome({ mobile: true, width: 390, height: 844 });
const p = browser.page;
try {
  await p.goto(`${app.url}/`);
  for (const end = Date.now() + 12000; app.hc.attachOpens.length === 0;) { assert.ok(Date.now() < end, "the native terminal attached"); await delay(50); }
  const open = app.hc.attachOpens[0];
  app.hc.streamOf(open.device, open.params.terminal)?.push(bytesOf("\x1b[?2004h\x1b[33mREADY\x1b[0m\r\n$ "));
  await p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("READY"), "first frame", 10000);
  await delay(600);
  await p.eval(() => {
    window.__insertions = [];
    const textarea = document.querySelector(".xterm-helper-textarea");
    const before = { value: textarea.value };
    textarea.addEventListener("beforeinput", () => { before.value = textarea.value; }, true);
    for (const type of ["beforeinput", "input", "compositionend"]) {
      textarea.addEventListener(type, (event) => {
        const text = event.data ?? "";
        const grew = textarea.value.length > before.value.length;
        if (type === "input") before.value = textarea.value;
        if (type === "compositionend") window.__insertions.push(text);
        else if (type === "input" && event.inputType === "insertText" && !event.isComposing && text && grew) window.__insertions.push(text);
      }, true);
    }
  });
  const sent = () => app.hc.inputs.map(({ bytes }) => new TextDecoder().decode(bytes));
  let insertedFrom = 0;
  const inserted = async () => { const all = await p.eval(() => window.__insertions); const delta = all.slice(insertedFrom); insertedFrom = all.length; return delta; };
  const K229 = () => p.keyDown("Process", "", 229);
  const tapTerminal = async () => {
    const [x, y] = await p.eval(() => { const r = document.querySelector(".xterm-screen").getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + Math.min(200, r.height / 2))]; });
    await p.tap(x, y);
    await p.until((sel) => document.activeElement?.matches(sel) ?? false, "the tap focused the terminal", 6000, input);
    await delay(300);
  };
  const typeKeys = async (text) => { for (const ch of text) { await p.key(ch, `Key${ch.toUpperCase()}`, ch.toUpperCase().charCodeAt(0), ch); await delay(40); } };
  await tapTerminal();

  // D (first half). Telex is on by default on a coarse pointer; the preference is stored once it is switched.
  assert.equal(await p.eval(() => localStorage.getItem("herdview.pref.s3.telex")), null, "Telex has no stored choice yet (the default is the pointer's)");
  const toggle = async (label) => {
    await p.eval((id) => document.querySelector(`[data-testid="${id}"]`).click(), TESTID.workbench.paneMenu);
    await p.until((text) => [...document.querySelectorAll("[role=menuitem], button")].some((n) => n.getClientRects().length && n.textContent.trim() === text), `menu offers ${label}`, 6000, label);
    await p.eval((text) => [...document.querySelectorAll("[role=menuitem], button")].find((n) => n.getClientRects().length && n.textContent.trim() === text).click(), label);
    await delay(400);
  };
  await toggle("Vietnamese Telex (on)");
  assert.equal(await p.eval(() => localStorage.getItem("herdview.pref.s3.telex")), "false", "the Telex switch is a stored preference (off)");
  await tapTerminal();

  // A. physical keys: the baseline.
  await typeKeys("ls");
  await delay(500);
  assert.equal(sent().join(""), "ls", "A two physical keys reach the pane");

  // B. a composing keyboard (Gboard Vietnamese): keydown 229 before every step, space commits.
  let from = sent().length;
  for (const text of ["c", "ch", "cha", "chao"]) { await K229(); await p.ime(text); await delay(120); }
  await K229(); await p.ime("chào "); await delay(120); await K229(); await p.commit("chào ");
  await delay(700);
  const committed = await inserted();
  assert.ok(committed.length >= 1, "B the keyboard committed something");
  assert.equal(sent().slice(from).join(""), committed.join(""), "B the pane receives what the keyboard committed, each once");

  // C. the character xterm leaves behind: keydown Unidentified (0) with no keyup, then insertText.
  from = sent().length;
  await p.keyDown("Unidentified", "", 0);
  await p.commit("â");
  for (const end = Date.now() + 4000; sent().slice(from).length === 0;) { assert.ok(Date.now() < end, "the net forwarded the character xterm left behind"); await delay(50); }
  await delay(700);
  assert.equal(sent().slice(from).join(""), "â", "C forwarded once, by the net");
  assert.deepEqual(await inserted(), ["â"], "C the keyboard inserted that one character");
  from = sent().length;
  await p.eval((sel) => document.querySelector(sel).dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: "â" })), input);
  await delay(700);
  assert.equal(sent().slice(from).join(""), "", "C an input without a beforeinput sends nothing");
  from = sent().length;
  await p.eval((sel) => document.querySelector(sel).select(), input);
  await p.keyDown("Unidentified", "", 0);
  await p.commit("â");
  await delay(700);
  assert.equal(sent().slice(from).join(""), "", "C a re-report of the committed text is not sent twice");
  await inserted();
  from = sent().length;
  await p.keyDown("Process", "", 229); await p.commit("b"); await delay(700);
  assert.equal(sent().slice(from).join(""), "b", "C insertText after keydown 229: once, not twice");
  await inserted();

  // B2. the echo: a space key event and the browser's insertion of it is one space.
  const spaceOnce = async (what, run) => {
    from = sent().length;
    await run();
    await delay(700);
    assert.equal(sent().slice(from).join(""), " ", `B2 ${what}: one space`);
    await inserted();
  };
  await spaceOnce("keydown, keypress, insertion, keyup", () => p.key(" ", "Space", 32, " "));
  await spaceOnce("keydown, commit, keyup", async () => { await p.keyDown(" ", "Space", 32, " "); await delay(30); await p.commit(" "); await p.keyUp(" ", "Space", 32); });
  await spaceOnce("keydown, keyup, commit", async () => { await p.keyDown(" ", "Space", 32, " "); await p.keyUp(" ", "Space", 32); await delay(30); await p.commit(" "); });

  // D. Telex, back on from the pane menu: `chaof` is `chao`, two DEL, `ào`.
  await toggle("Vietnamese Telex (off)");
  assert.equal(await p.eval(() => localStorage.getItem("herdview.pref.s3.telex")), "true", "D the switch is back on");
  await tapTerminal();
  from = sent().length;
  await typeKeys("chaof");
  await delay(700);
  assert.equal(sent().slice(from).join(""), "chao\x7f\x7fào", "D Telex rewrites the letters on their way to the attached terminal");
  await inserted();
  from = sent().length;
  await p.key(" ", "Space", 32, " ");
  await delay(500);
  assert.equal(sent().slice(from).join(""), " ", "D a space passes and ends the syllable");
  // Known, not mine: the app-wide CSP (default-src none) blocks /manifest.webmanifest in Chrome; reported to the coordinator.
  assert.deepEqual(p.errors().filter((text) => !/manifest\.webmanifest/.test(text)), [], "no page errors");
  console.log("PASS workbench-ime: soft-keyboard IME reaches the Workbench pane once, no echo twice, Telex rewrites a plain keyboard and switches from the pane menu");
} finally {
  await browser.close();
  await app.close();
}
process.exit(0);
