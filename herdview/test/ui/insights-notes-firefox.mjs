// node test/ui/insights-notes-firefox.mjs /absolute/path/to/private-vite-build
// Insights › Notes and where they live (D13, O5b-2b): the switch "Save notes on this device" is ON by
// default, so notes, ratings and reactions already in prefs show at once; turning it off asks before the
// device's three stores are deleted and keeps what is on screen as memory drafts; turning it back on
// carries the drafts into prefs and they survive a reload; in a share window the switch is disabled and
// nothing is written. A fake Herdr session, never the user's.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);

// "main" is the focused pane (notes follow the Workbench's pane); "done" is a finished pane, so the
// "How did it go?" list has one row to rate.
const panes = [
  { pane_id: "main", label: "Main pane", workspace_id: "w", tab_id: "t" },
  { pane_id: "done", label: "Done pane", agent_status: "done", workspace_id: "w", tab_id: "t" },
];
// Insights reads every host's terminals under merged keys (`<seat>:<key>`, seat 0 = the one host here), and
// a note or rating is stored under the key the Pane select shows — so that is the form a saved pref has.
const MAIN = "0:tui:main";
const DONE = "0:tui:done";
const NOTE = { id: "preset-1", pane: MAIN, text: "Preset note kept in prefs", at: 1_700_000_000_000 };
const THUMBS = { [DONE]: "up" };

function fakeHc() {
  const hc = new FakeBackend("hc");
  const rpc = hc.rpc.bind(hc);
  hc.rpc = (method, params, scope) => {
    hc.rpcResult = method === "terminal.list" ? { machines: [], terminals: [] } : method === "doc.get" ? { version: 0, value: null } : {};
    return rpc(method, params, scope);
  };
  return hc;
}

function fakeTui() {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  tui.rpc = (method, params, scope) => {
    tui.rpcResult = method === "session.snapshot" ? { snapshot: {
      focused_pane_id: "main", panes,
      workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ workspace_id: "w", tab_id: "t", label: "Fixture" }],
    } } : method === "pane.read" ? { text: "Output from main\r\n$ " } : {};
    return rpc(method, params, scope);
  };
  return tui;
}

const NOTES = 'section[aria-label="Notes"]';
const SWITCH = '[data-testid="ins-notes-save"]';
const HOME = '[data-testid="ins-notes-home"]';
const OFF = '[data-testid="ins-notes-off-confirm"]';
const readStores = () => {
  // A pref value is stored as JSON; the three content prefs hold a JSON string of their own.
  const read = (key, twice) => { const raw = localStorage.getItem("herdview.pref." + key); return raw === null ? null : JSON.parse(twice ? JSON.parse(raw) : raw); };
  return { save: read("insights.notes.save", false), notes: read("insights.notes", true), thumbs: read("insights.thumbs", true), reactions: read("insights.reactions", true) };
};

async function openNotes(p, url) {
  await p.navigate(url);
  await p.until(() => !!document.querySelector("button"), "app ready", 12_000);
  await p.textClick("Insights", '[role="radio"]');
  await p.until(() => [...document.querySelectorAll('[role="tab"], [role="radio"]')].some((el) => el.innerText?.trim() === "Notes"), "the Insights tabs drew", 8000);
  await p.textClick("Notes", '[role="tab"], [role="radio"]');
  await p.until((sel) => !!document.querySelector(sel), "the Notes tab drew its consent switch", 8000, SWITCH);
}

const homeState = (p) => p.eval((sel) => ({ home: document.querySelector(sel)?.getAttribute("data-home") ?? "", text: document.querySelector(sel)?.textContent?.trim() ?? "" }), HOME);
const switchState = (p) => p.eval((sel) => { const el = document.querySelector(sel); return el ? { checked: el.checked, disabled: el.disabled } : null; }, SWITCH);
const noteShown = (p) => p.eval((sel) => (document.querySelector(sel)?.innerText ?? "").includes("Preset note kept in prefs"), NOTES);
const thumbsUpChecked = (p) => p.eval(() => document.querySelector('[aria-label="Finished panes"] [role="radio"][aria-label="Went well"]')?.getAttribute("aria-checked") ?? null);

const step = (name) => console.log(`step: ${name}`);
let browser;
let bridge;
try {
  const hc = fakeHc();
  const tui = fakeTui();
  bridge = createBridge({ core: new HerdviewCore({ backends: [hc, tui] }), dist, vendor: dist, scope: "read", loopback: true, token: null });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const url = `http://127.0.0.1:${bridge.server.address().port}/`;
  browser = await firefox();
  const p = await browser.page(url);
  await p.until(() => !!document.querySelector("button"), "app ready", 12_000);
  // Notes and a rating already saved on this device by an earlier visit.
  await p.eval(({ note, thumbs }) => {
    localStorage.setItem("herdview.pref.insights.notes", JSON.stringify(JSON.stringify([note])));
    localStorage.setItem("herdview.pref.insights.thumbs", JSON.stringify(JSON.stringify(thumbs)));
  }, { note: NOTE, thumbs: THUMBS });

  // ---- (i) default on: what was saved shows without touching the switch ----
  step("default on");
  await openNotes(p, url);
  assert.deepEqual(await switchState(p), { checked: true, disabled: false }, "the switch is on and enabled in the personal app");
  assert.equal(await noteShown(p), true, "the saved note shows in the thread of the focused pane");
  assert.equal(await thumbsUpChecked(p), "true", "the saved rating shows on the finished pane");
  let home = await homeState(p);
  assert.equal(home.home, "prefs", "notes live in prefs");
  assert.match(home.text, /kept in this browser/, home.text);
  assert.deepEqual(await p.eval(readStores), { save: null, notes: [NOTE], thumbs: THUMBS, reactions: null }, "nothing was written just by showing them");

  // ---- (ii) turning it off asks first; cancel changes nothing ----
  step("off: ask, cancel");
  await p.click(SWITCH);
  await p.until((sel) => !!document.querySelector(sel), "the confirm dialog opened", 4000, OFF);
  const ask = await p.eval((sel) => ({ text: document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", buttons: [...document.querySelectorAll(`${sel} button`)].map((b) => b.innerText.trim()) }), OFF);
  assert.match(ask.text, /Delete the notes saved on this device\?/, ask.text);
  for (const word of ["Notes", "ratings", "reactions"]) assert.ok(ask.text.includes(word), `the dialog names ${word}: ${ask.text}`);
  assert.match(ask.text, /memory drafts until you reload/, ask.text);
  assert.deepEqual(ask.buttons, ["Cancel", "Delete saved notes"], `two buttons, the safe one first: ${JSON.stringify(ask.buttons)}`);
  await p.textClick("Cancel", `${OFF} button`);
  await p.until((sel) => !document.querySelector(sel), "the dialog closed on cancel", 4000, OFF);
  assert.deepEqual(await switchState(p), { checked: true, disabled: false }, "cancel leaves the switch on");
  assert.equal(await noteShown(p), true, "cancel leaves the note on screen");
  assert.deepEqual(await p.eval(readStores), { save: null, notes: [NOTE], thumbs: THUMBS, reactions: null }, "cancel writes nothing");

  // ---- (ii) confirm: the three stores are deleted, the content stays as drafts ----
  step("off: confirm");
  await p.click(SWITCH);
  await p.until((sel) => !!document.querySelector(sel), "the confirm dialog opened again", 4000, OFF);
  await p.textClick("Delete saved notes", `${OFF} button`);
  await p.until((sel) => !document.querySelector(sel), "the dialog closed on confirm", 4000, OFF);
  assert.deepEqual(await switchState(p), { checked: false, disabled: false }, "the switch is off");
  assert.deepEqual(await p.eval(readStores), { save: "0", notes: null, thumbs: null, reactions: null }, "the three stores are gone from the device; the switch's own pref says 0");
  assert.equal(await noteShown(p), true, "the note stays on screen as a draft");
  assert.equal(await thumbsUpChecked(p), "true", "the rating stays on screen as a draft");
  home = await homeState(p);
  assert.equal(home.home, "ram", "notes now live in memory");
  assert.match(home.text, /memory only — reloading the page loses them/, home.text);

  // ---- (iii) back on: the drafts are carried into prefs and survive a reload ----
  step("on again: carry-over");
  await p.click(SWITCH);
  await p.until((sel) => document.querySelector(sel)?.getAttribute("data-home") === "prefs", "notes live in prefs again", 4000, HOME);
  assert.equal(await noteShown(p), true, "the note did not blink out");
  assert.deepEqual(await p.eval(readStores), { save: "1", notes: [NOTE], thumbs: THUMBS, reactions: {} }, "the drafts were carried into the three prefs");
  await openNotes(p, url);
  assert.deepEqual(await switchState(p), { checked: true, disabled: false }, "still on after the reload");
  assert.equal(await noteShown(p), true, "the note is still there after the reload");
  assert.equal(await thumbsUpChecked(p), "true", "the rating is still there after the reload");
  assert.equal((await homeState(p)).home, "prefs", "and it is read from prefs, not from a draft");

  // ---- (iv) a share window: always memory, the switch disabled, nothing written ----
  step("share window");
  const before = await p.eval(readStores);
  await p.eval(() => {
    const real = window.fetch.bind(window);
    window.fetch = (target, init) => String(target) === "/__operator/session"
      ? Promise.resolve(Response.json({ expiresAt: new Date(Date.now() + 5 * 60_000).toISOString() }))
      : real(target, init);
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await p.until((sel) => document.querySelector(sel)?.disabled === true, "the switch is disabled in a share window", 8000, SWITCH);
  home = await homeState(p);
  assert.equal(home.home, "ram", "memory only in a share window");
  assert.match(home.text, /share window: notes stay in memory only, whatever the switch says/, home.text);
  assert.equal(await noteShown(p), true, "the saved note is still on screen, now as a draft");
  // A rating given here is a draft too: the device's stores are not touched.
  await p.click('[aria-label="Finished panes"] [role="radio"][aria-label="Went badly"]');
  await p.until(() => document.querySelector('[aria-label="Finished panes"] [role="radio"][aria-label="Went badly"]')?.getAttribute("aria-checked") === "true", "the rating changed on screen", 4000);
  await new Promise((done) => setTimeout(done, 300));
  assert.deepEqual(await p.eval(readStores), before, "nothing was written to the device in a share window");

  // Leaving the window (the endpoint says no session again) carries the drafts back into prefs.
  await p.eval(() => {
    const real = window.fetch.bind(window);
    window.fetch = (target, init) => String(target) === "/__operator/session"
      ? Promise.resolve(new Response(null, { status: 204 }))
      : real(target, init);
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await p.until((sel) => document.querySelector(sel)?.disabled === false, "the switch is enabled again outside the share window", 8000, SWITCH);
  assert.equal((await homeState(p)).home, "prefs", "back to prefs");
  assert.deepEqual(await p.eval(readStores), { save: "1", notes: [NOTE], thumbs: { [DONE]: "down" }, reactions: {} }, "the draft rating was carried into prefs; the rest stayed");

  assert.equal(tui.inputs.length, 0, "nothing was typed anywhere");
  assert.equal(hc.rpcCalls.some(({ method }) => /label|keys|send|write/.test(method)), false, "no write RPC on either backend");
  console.log("insights-notes: ok (default on, off asks then deletes and keeps drafts, on carries over and survives reload, share window is memory-only)");
} finally {
  await browser?.close();
  bridge.server.close();
}
