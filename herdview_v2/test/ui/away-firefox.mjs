// Matrix row `feedback` (ticket 12), the away notice: the shell over a real /ws to the real adapter with a FAKE hc.
//   FIREFOX_BIN=... node test/ui/away-firefox.mjs
// The page is hidden for real (another tab is brought to the front); only the clock is moved, by six minutes, so the
// five-minute rule can be crossed without waiting it out. While hidden, the fake hc's pane starts waiting and the event
// stream is lost and resynced. Back on the page: one card, the waiting line first, the session's notice after it; a
// pointer on the card keeps it past 12 s; × closes it; a short absence draws nothing; Escape closes it unless a dialog is
// open; Open Agents goes to /agents. At 390 px it fits with no sideways scroll. Shots to tickets/12-shots/.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";

const RUNNING = { terminals: [{ address: "t1", name: "Build agent", status: { state: "working", app: "pi" } }] };
const WAITING = { terminals: [{ address: "t1", name: "Build agent", status: { state: "blocked", msg: "Allow npm test? (y/n)", app: "pi" } }] };
const app = await startApp({ fixture: "fake", seed: (hc) => { hc.rpcResult = RUNNING; } });
const CARD = `[data-testid="${TESTID.shell.away}"]`;
const WAITING_COUNT = `[data-testid="${TESTID.shell.frame}"]`;
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/12-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const shot = async (page, name) => writeFileSync(new URL(name, SHOTS), await page.screenshot());
const SIX_MINUTES = 6 * 60_000;

/** Moves the page's clock forward; every later Date.now() in the page reads the skew. */
const SKEW = (ms) => {
  if (!window.__hvRealNow) {
    window.__hvRealNow = Date.now.bind(Date);
    window.__hvSkew = 0;
    Date.now = () => window.__hvRealNow() + window.__hvSkew;
  }
  window.__hvSkew += ms;
};

/** The fake hc's device subscription, to push an event the way the backend would. */
function device() {
  const call = app.hc.subscribeCalls.at(-1);
  assert.ok(call, "the page subscribed to hc events");
  return call.device;
}

/** Hide the page for real; while hidden, run `during`; come back after the clock moved `ms`. */
async function absence(page, ms, during) {
  const other = await page.away();
  await page.until(() => document.hidden, "the page is hidden", 5000);
  await during?.();
  await page.eval(SKEW, ms);
  await page.back(other);
  await page.until(() => !document.hidden, "the page is visible again", 5000);
}

/** The pane starts waiting and the stream is lost (a notice with no pane), as an hc would say it. */
async function paneStartsWaiting(page) {
  app.hc.rpcResult = WAITING;
  app.hc.notify(device(), { type: "events_lost", data: { message: "the server fell behind" } });
  await page.until((sel) => document.querySelector(sel)?.dataset.waiting === "1", "the waiting pane reached the page while hidden", 8000, WAITING_COUNT);
}

const cardText = (page) => page.eval((sel) => document.querySelector(sel)?.innerText ?? null, CARD);

/** After the stack's 460 ms height transition: the whole card sits inside the viewport, above the phone bar when shown. */
async function settledInside(page, where) {
  await delay(700);
  const box = await page.eval((sel) => {
    const card = document.querySelector(`${sel} article`).getBoundingClientRect();
    const bar = document.querySelector('[data-testid="workbench-phone-bar"], [data-testid="shell-status"]')?.getBoundingClientRect();
    return { top: card.top, bottom: card.bottom, left: card.left, right: card.right, barTop: bar?.top ?? innerHeight, w: innerWidth, h: innerHeight };
  }, CARD);
  assert.ok(box.top >= 0 && box.bottom <= box.barTop + 0.5 && box.left >= 0 && box.right <= box.w, `${where}: card inside the viewport and above the bottom bar: ${JSON.stringify(box)}`);
}

const browser = await firefox();
let failures = 0;
const step = async (name, fn) => {
  try { await fn(); console.log(`ok   ${name}`); } catch (error) { failures += 1; console.log(`FAIL ${name}\n     ${error.message.split("\n")[0]}`); }
};
try {
  const page = await browser.page(`${app.url}/machines`, { width: 1440, height: 900 });
  await page.until(() => !!document.querySelector('[data-testid="shell-frame"]'), "the shell frame", 15000);
  await page.until((sel) => document.querySelector(sel)?.dataset.waiting !== undefined, "the frame's waiting count", 15000, WAITING_COUNT);
  await delay(800); // the first snapshot settles, so the running pane is "before", not news

  await step("a long absence with a pane that started waiting draws one card, waiting line first", async () => {
    await absence(page, SIX_MINUTES, () => paneStartsWaiting(page));
    await page.until((sel) => !!document.querySelector(sel), "the away card", 5000, CARD);
    const text = await cardText(page);
    assert.match(text, /While you were away/);
    const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
    const waiting = lines.findIndex((line) => /^Build agent has waited \d+ min$/.test(line));
    const notice = lines.findIndex((line) => line === "Event stream resyncing");
    assert.ok(waiting >= 0, `a waiting line: ${JSON.stringify(lines)}`);
    assert.ok(notice > waiting, `the notice follows the waiting line: ${JSON.stringify(lines)}`);
    assert.match(lines[waiting], /waited [56] min/, "the age is the time the pane waited, on the page's clock");
    assert.equal(await page.eval((sel) => document.querySelectorAll(`${sel} article`).length, CARD), 1, "one card");
    await settledInside(page, "1440");
    await shot(page, "away-1440-dark.png");
  });

  await step("a pointer on the card keeps it past 12 s; × closes it", async () => {
    const box = await page.eval((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 20 }; }, CARD);
    await page.hover(box);
    await delay(13_000);
    assert.ok(await page.eval((sel) => !!document.querySelector(sel), CARD), "held card is still there after 13 s");
    await page.hover({ x: 10, y: 10 });
    await page.eval((sel) => document.querySelector(`${sel} button.ui-nsc__close`).click(), CARD);
    await page.until((sel) => !document.querySelector(sel), "× closed the card", 3000, CARD);
  });

  await step("a short absence draws nothing", async () => {
    app.hc.rpcResult = RUNNING;
    app.hc.notify(device(), { type: "events_lost", data: { message: "resync" } });
    await page.until((sel) => document.querySelector(sel)?.dataset.waiting === "0", "back to running", 8000, WAITING_COUNT);
    await absence(page, 60_000, () => paneStartsWaiting(page));
    await delay(1000);
    assert.equal(await page.eval((sel) => !!document.querySelector(sel), CARD), false, "no card after one minute away");
  });

  await step("left alone, the card leaves on its own after 12 s", async () => {
    app.hc.rpcResult = RUNNING;
    app.hc.notify(device(), { type: "events_lost", data: { message: "resync" } });
    await page.until((sel) => document.querySelector(sel)?.dataset.waiting === "0", "back to running", 8000, WAITING_COUNT);
    await page.hover({ x: 10, y: 10 });
    await absence(page, SIX_MINUTES, () => paneStartsWaiting(page));
    await page.until((sel) => !!document.querySelector(sel), "the away card", 5000, CARD);
    await delay(11_000);
    assert.ok(await page.eval((sel) => !!document.querySelector(sel), CARD), "still there at 11 s");
    await page.until((sel) => !document.querySelector(sel), "gone by 14 s", 3000, CARD);
  });

  const again = async () => {
    app.hc.rpcResult = RUNNING;
    app.hc.notify(device(), { type: "events_lost", data: { message: "resync" } });
    await page.until((sel) => document.querySelector(sel)?.dataset.waiting === "0", "back to running", 8000, WAITING_COUNT);
    await absence(page, SIX_MINUTES, () => paneStartsWaiting(page));
    await page.until((sel) => !!document.querySelector(sel), "the away card", 5000, CARD);
  };

  await step("Escape waits for an open dialog, then closes the card", async () => {
    await again();
    await page.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })));
    await page.until(() => !!document.querySelector('[data-testid="shell-palette"]'), "palette open", 5000);
    await page.key("");
    await page.until(() => !document.querySelector('[data-testid="shell-palette"]'), "Escape closed the palette first", 5000);
    assert.ok(await page.eval((sel) => !!document.querySelector(sel), CARD), "the card stayed while the dialog took Escape");
    await page.eval(() => document.body.focus());
    await page.key("");
    await page.until((sel) => !document.querySelector(sel), "Escape closed the card", 3000, CARD);
  });

  await step("Open Agents goes to /needs-you and closes the card", async () => {
    await again();
    await page.eval((sel) => document.querySelector(`${sel} .ui-nsc__btn`).click(), CARD);
    await page.until(() => location.pathname.replace(/\/$/, "") === "/needs-you", "at /needs-you", 8000);
    assert.equal(await page.eval((sel) => !!document.querySelector(sel), CARD), false);
  });

  await step("at 390 px the card fits with no sideways scroll", async () => {
    await page.navigate(`${app.url}/machines`);
    await page.viewport({ width: 390, height: 844 });
    await page.until((sel) => !!document.querySelector(sel), "the status bar's waiting count", 15000, WAITING_COUNT);
    await delay(800);
    await again();
    const fit = await page.eval((sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return { left: r.left, right: r.right, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, width: innerWidth };
    }, CARD);
    assert.ok(fit.left >= 0 && fit.right <= fit.width, `inside the viewport: ${JSON.stringify(fit)}`);
    assert.ok(fit.sideways <= 0, `no sideways scroll: ${fit.sideways}`);
    await settledInside(page, "390");
    await shot(page, "away-390-dark.png");
  });

  await step("Vietnamese: the card speaks the stored language", async () => {
    await page.eval(() => document.querySelector('[data-testid="shell-away"] button.ui-nsc__close')?.click());
    await page.eval(() => { localStorage.setItem("herdview.pref.s8.lang", JSON.stringify("vi")); });
    await page.navigate(`${app.url}/machines`);
    await page.until((sel) => !!document.querySelector(sel), "the status bar's waiting count", 15000, WAITING_COUNT);
    await delay(800);
    await again();
    const text = await cardText(page);
    if (!/Trong lúc bạn vắng mặt/.test(text)) {
      const stored = await page.eval(() => Object.keys(localStorage).filter((k) => /lang/i.test(k)));
      assert.fail(`not Vietnamese (lang keys: ${JSON.stringify(stored)}): ${JSON.stringify(text)}`);
    }
    assert.match(text, /Build agent đã chờ bạn \d+ phút/);
    assert.match(text, /Mở Agents/);
  });

  assert.deepEqual(page.err(), [], "console clean");
  if (failures) throw new Error(`${failures} step(s) failed`);
  console.log(`Firefox ${browser.ver}: the away notice over real /ws: long absence → one card (waiting first, then the notice), hold, ×, short absence silent, 12 s auto-hide, Escape after a dialog, Open Agents, 390 px fit, Vietnamese`);
} finally {
  await browser.close();
  await app.close();
}
