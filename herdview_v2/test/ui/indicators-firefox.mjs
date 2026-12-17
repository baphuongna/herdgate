// Ticket 02 running indicators (learn-04): one motion hook (`data-motion`), the waiting mark in the running
// mark's box, and the counts from the store, over real /ws with a FAKE hc.
//   data-motion: moving on a visible page, held while the document is hidden, resting under reduced motion;
//   the waiting row carries the static 8-dash ring (tree.waitingMark) in the same 14 px box as a running mark
//   and an idle mark (row height unchanged at 1440 and 390); on the phone the drawer's marks hold while the
//   drawer is closed (isOpen: not inert, inside the viewport) and move once it opens.
// Shots go to ~/.cache/hv-learn/shots/learn4-02/ (never docs/).
//   FIREFOX_BIN=... node test/ui/indicators-firefox.mjs
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";
import { count, DESKTOP, id, PHONE, waitFor } from "./agents-harness.mjs";

const S = TESTID.shell;
const TREE = TESTID.tree;
const SHOTS = new URL("file://" + (process.env.HOME ?? "/home/bom") + "/.cache/hv-learn/shots/learn4-02/");
mkdirSync(SHOTS, { recursive: true });
const say = (what) => console.log(JSON.stringify(what));

// hc panes: one waiting (blocked), one running (working), one idle (unknown); the TUI snapshot adds no panes.
const PANES = [
  { address: "t1", name: "Wait agent", status: { state: "blocked", msg: "Allow npm test? (y/n)", app: "pi" } },
  { address: "t2", name: "Run agent", status: { state: "working", app: "pi" } },
  { address: "t3", name: "Idle agent", status: { state: "idle", app: "pi" } },
];
const stack = await startApp({
  fixture: "fake",
  seed: (hc) => {
    hc.rpcHandler = (method) => {
      if (method === "terminal.list") return { machines: [{ id: "local", name: "This PC", state: "connected", target: "local" }], terminals: PANES.map((pane) => ({ ...pane, on: "local" })) };
      if (method === "terminal.read") return { text: "Waiting for an answer\r\n", complete: true };
      return null;
    };
  },
  seedTui: (tui) => {
    tui.rpcHandler = (method) => {
      if (method === "session.snapshot") return { snapshot: { focused_pane_id: "start", workspaces: [], tabs: [], panes: [], agents: [] } };
      if (method === "pane.read") return { text: "$ " };
      return null;
    };
  },
});
const ROW = (key) => `${id(S.paneRow)}[data-key="${key}"]`;
const WAIT_ROW = ROW("hc:t1"), RUN_ROW = ROW("hc:t2"), IDLE_ROW = ROW("hc:t3");
const marks = (page) => page.eval((row) => [...document.querySelectorAll(row)].map((el) => ({ key: el.getAttribute("data-key"), motion: el.querySelector("[data-motion]")?.getAttribute("data-motion") ?? null })), id(S.paneRow));
const boxHeights = (page) => page.eval((waitSel, paneSel, keys) => {
  const h = (el) => { const r = el?.getBoundingClientRect(); return r ? Math.round(r.height * 100) / 100 : null; };
  const row = (k) => document.querySelector(`${paneSel}[data-key="${k}"]`);
  const waitMark = document.querySelector(waitSel);
  const waitRow = row(keys.wait), runRow = row(keys.run), idleRow = row(keys.idle);
  return {
    waitMarkBox: h(waitMark), waitRow: h(waitRow), runRow: h(runRow), idleRow: h(idleRow),
    waitingMarkInWaitRow: !!waitRow?.querySelector(waitSel),
    runMark: h(runRow?.querySelector(".hv-agent-mark")),
    idleMark: h(idleRow?.querySelector(".hv-agent-mark")),
    twinkles: row(keys.run)?.querySelectorAll(".hv-agent-mark i[data-on]").length ?? 0,
  };
}, id(TREE.waitingMark), id(S.paneRow), { wait: "hc:t1", run: "hc:t2", idle: "hc:t3" });
/** Each tree mark's motion and whether any of its twinkling cells is animating (`animation-name` on the pixel cells). */
const animating = (page) => page.eval((row) => [...document.querySelectorAll(row)].map((el) => {
  const mark = el.querySelector("[data-motion]");
  const cells = [...(mark?.querySelectorAll("i[data-on]") ?? [])];
  return { key: el.getAttribute("data-key"), motion: mark?.getAttribute("data-motion") ?? null, animation: cells.map((c) => getComputedStyle(c).animationName).find((n) => n && n !== "none") ?? "none" };
}), id(S.paneRow));

const browser = await firefox({ preset: "desktop" });
let reduced;
const measured = {};
try {
  // ---- A. desktop 1440: marks and states
  const page = await browser.page(`${stack.url}/`, DESKTOP, { firstRun: true });
  await waitFor(page, WAIT_ROW, 20000);
  await waitFor(page, RUN_ROW, 20000);
  await page.until((s) => document.querySelector(s)?.getAttribute("data-motion") === "moving", "the running mark moves", 15000, `${RUN_ROW} [data-motion]`);
  const inRows = (p) => p.eval((row, mark) => document.querySelectorAll(`${row} ${mark}`).length, id(S.paneRow), id(TREE.waitingMark));
  assert.equal(await inRows(page), 1, "one waiting mark in the tree rows");
  const desk = await boxHeights(page);
  assert.ok(desk.waitingMarkInWaitRow, "the waiting mark sits in the waiting pane's row");
  assert.equal(desk.waitMarkBox, 14, `waiting mark box is 14 px (${desk.waitMarkBox})`);
  assert.equal(desk.runMark, 14, `running mark box is 14 px (${desk.runMark})`);
  assert.equal(desk.idleMark, 14, `idle mark box is 14 px (${desk.idleMark})`);
  assert.equal(desk.waitRow, desk.runRow, `waiting and running rows are the same height at 1440 (${desk.waitRow} vs ${desk.runRow})`);
  assert.equal(desk.waitRow, desk.idleRow, `waiting and idle rows are the same height at 1440 (${desk.waitRow} vs ${desk.idleRow})`);
  measured.desktop = desk;
  const motions = await marks(page);
  assert.ok(motions.length >= 3 && motions.every((m) => m.motion === "moving"), `every tree mark is moving: ${JSON.stringify(motions)}`);
  const deskAnim = await animating(page);
  assert.equal(deskAnim.find((m) => m.key === "hc:t2")?.animation, "hv-agent-twinkle", `the running mark twinkles: ${JSON.stringify(deskAnim)}`);
  assert.equal(deskAnim.find((m) => m.key === "hc:t3")?.animation, "none", "the idle mark never twinkles");
  assert.equal(deskAnim.find((m) => m.key === "hc:t1")?.animation, "none", "the waiting ring never twinkles");
  await page.eval(() => { document.documentElement.dataset.theme = "dark"; });
  writeFileSync(new URL("indicators-waiting-1440-dark.png", SHOTS), await page.screenshot());

  // ---- B. hidden document holds every mark; restoring the document moves them again
  await page.eval(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.until((row) => [...document.querySelectorAll(row)].every((el) => el.querySelector("[data-motion]")?.getAttribute("data-motion") === "held"), "all marks held while hidden", 5000, id(S.paneRow));
  const held = await animating(page);
  assert.ok(held.every((m) => m.motion === "held" && m.animation === "none"), `held marks do not animate: ${JSON.stringify(held)}`);
  await page.eval(() => {
    delete document.visibilityState;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.until((row) => [...document.querySelectorAll(row)].every((el) => el.querySelector("[data-motion]")?.getAttribute("data-motion") === "moving"), "marks move again on a visible page", 5000, id(S.paneRow));
  measured.hidden = { held };
  assert.deepEqual(await page.err(), [], "no console errors on the desktop page");
  await page.close();

  // ---- C. reduced motion rests the marks (the harness's default-off reducedMotion option)
  reduced = await firefox({ preset: "desktop", reducedMotion: true });
  const quiet = await reduced.page(`${stack.url}/`, DESKTOP, { firstRun: true });
  await waitFor(quiet, RUN_ROW, 20000);
  await quiet.until((row) => [...document.querySelectorAll(row)].every((el) => el.querySelector("[data-motion]")?.getAttribute("data-motion") === "resting"), "every mark rests under reduced motion", 15000, id(S.paneRow));
  const resting = await animating(quiet);
  assert.ok(resting.every((m) => m.motion === "resting" && m.animation === "none"), `resting marks do not animate: ${JSON.stringify(resting)}`);
  measured.reduced = resting;
  await quiet.close();
  await reduced.close();

  // ---- D. phone 390: the closed drawer's marks hold; open, they move; heights unchanged
  const phone = await browser.page(`${stack.url}/`, PHONE, { firstRun: true, dpr: 3 });
  await waitFor(phone, id(S.sidebarToggle), 20000);
  await phone.until((row) => document.querySelectorAll(row).length >= 3 && [...document.querySelectorAll(row)].every((el) => el.querySelector("[data-motion]")), "the phone tree rows", 15000, id(S.paneRow));
  const closed = await animating(phone);
  assert.ok(closed.length >= 3 && closed.every((m) => m.motion === "held" && m.animation === "none"), `closed phone drawer marks hold: ${JSON.stringify(closed)}`);
  const asideClosed = await phone.eval((sel) => {
    const aside = document.querySelector(sel);
    const rect = aside?.getBoundingClientRect();
    return { inert: aside?.hasAttribute("inert") ?? null, left: rect?.left ?? null, right: rect?.right ?? null, inner: window.innerWidth };
  }, "aside.ui-as-side");
  const isOpen = (frame) => frame.inert === false && frame.left !== null && frame.left >= 0 && frame.right !== null && frame.right <= frame.inner;
  assert.equal(isOpen(asideClosed), false, `closed drawer is not open by the isOpen law: ${JSON.stringify(asideClosed)}`);
  await phone.eval((sel) => document.querySelector(sel).click(), id(S.sidebarToggle));
  await phone.until((row) => [...document.querySelectorAll(row)].every((el) => el.querySelector("[data-motion]")?.getAttribute("data-motion") === "moving"), "open phone drawer marks move", 5000, id(S.paneRow));
  // The drawer slides in (420 ms); the isOpen law is measured once it has settled on screen.
  await phone.until((sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return !!r && r.left >= 0 && r.right <= window.innerWidth && !document.querySelector(sel)?.hasAttribute("inert"); }, "the phone drawer settled open", 5000, "aside.ui-as-side");
  const asideOpen = await phone.eval((sel) => {
    const aside = document.querySelector(sel);
    const rect = aside?.getBoundingClientRect();
    return { inert: aside?.hasAttribute("inert") ?? null, left: rect?.left ?? null, right: rect?.right ?? null, inner: window.innerWidth };
  }, "aside.ui-as-side");
  assert.equal(isOpen(asideOpen), true, `open drawer is open by the isOpen law: ${JSON.stringify(asideOpen)}`);
  assert.equal(await inRows(phone), 1, "one waiting mark in the phone tree rows");
  const phoneBox = await boxHeights(phone);
  assert.equal(phoneBox.waitMarkBox, 14, `waiting mark box is 14 px at 390 (${phoneBox.waitMarkBox})`);
  assert.equal(phoneBox.runMark, 14, `running mark box is 14 px at 390 (${phoneBox.runMark})`);
  assert.equal(phoneBox.idleMark, 14, `idle mark box is 14 px at 390 (${phoneBox.idleMark})`);
  assert.equal(phoneBox.waitRow, phoneBox.runRow, `phone waiting and running rows are the same height (${phoneBox.waitRow} vs ${phoneBox.runRow})`);
  assert.equal(phoneBox.waitRow, phoneBox.idleRow, `phone waiting and idle rows are the same height (${phoneBox.waitRow} vs ${phoneBox.idleRow})`);
  measured.phone = { closed, asideClosed, asideOpen, phoneBox };
  assert.deepEqual(await phone.err(), [], "no console errors on the phone page");
  await phone.close();
  say({ verified: "indicators", ...measured });
} finally {
  await reduced?.close();
  await browser.close();
  await stack.close();
}
console.log("indicators ok");
