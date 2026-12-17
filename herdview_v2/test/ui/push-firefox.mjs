// Matrix row `push` (learn-orca-paseo-3 ticket 02): Settings → Alerts → "Push when closed" in a real Firefox against the
// real build. The group renders only where the browser can push (127.0.0.1 is a secure context, Firefox has PushManager);
// its state word walks Off → "Allow notifications first" when the switch is turned on (the headless browser has not been
// asked, and the page never asks on its own); the test button is disabled until the device is registered; the rows fit
// the phone's layer; the words are Vietnamese after a reload with the language pref; and the worker the page installed is
// the one with the push handlers (`/sw.js` as served). Shots go to ~/.cache/hv-learn/shots/learn3-02/.
//   FIREFOX_BIN=... node test/ui/push-firefox.mjs
import { TESTID } from "../../scripts/testids.ts";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { homedir } from "node:os";
import { setTimeout as hold } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { join } from "node:path";
import { agentsApp, count, DESKTOP, id, PHONE, text, theme, waitFor } from "./agents-harness.mjs";

const S = TESTID.settings;
const SHOTS = `${homedir()}/.cache/hv-learn/shots/learn3-02/`;
mkdirSync(SHOTS, { recursive: true });
/** A raw P-256 point as base64url (87 characters): the fake server's VAPID public key. */
const PUBLIC_KEY = Buffer.from(Uint8Array.from([0x04, ...Buffer.alloc(64, 0x33)])).toString("base64url");
const say = (what) => console.log(JSON.stringify(what));

const stack = await agentsApp({ workers: [] });
/** The fake server's push memory: what the page registered, in order. */
const registered = [];
stack.tui.answer = (method, params) => {
  if (method === "push.keys") return { publicKey: PUBLIC_KEY };
  if (method === "push.subscribe") { registered.push(params); return { ok: true, id: `d${registered.length}` }; }
  if (method === "push.unsubscribe") return { ok: true, removed: true };
  if (method === "push.test") return { ok: true, sent: 1, failed: [] };
  return undefined;
};
const pushCalls = () => stack.calls.filter((call) => call.backend === "tui" && call.method.startsWith("push."));
const browser = await firefox({ preset: "desktop" });

const openAlerts = async (page) => {
  await page.eval(() => { location.hash = "#settings/alerts"; });
  await waitFor(page, id(S.notify), 15000);
  await waitFor(page, id(S.push), 15000);
};
const stateWord = (page) => text(page, id(S.pushStatus)).then((value) => (value ?? "").trim());
/** The Switch is a real `<input role="switch">` and carries the row's test id itself: a real click on it. */
const clickSwitch = (page, row) => page.click(id(row));

try {
  const page = await browser.page(`${stack.url}/w`, DESKTOP, { firstRun: true });
  try {
    // ---- A. the rows, in English, Off
    await waitFor(page, id(TESTID.workbench.tabs), 20000);
    await theme(page, "dark");
    await openAlerts(page);
    await hold(500);
    const supported = await page.eval(() => typeof PushManager !== "undefined" && isSecureContext);
    assert.equal(supported, true, "127.0.0.1 in Firefox can push (the group would be hidden otherwise)");
    assert.equal(await count(page, id(S.push)), 1, "the push switch row");
    assert.equal(await count(page, id(S.pushFinished)), 1, "the finished opt-in row");
    assert.equal(await stateWord(page), "Off", "off until the user turns it on");
    assert.equal(await page.eval((selector) => document.querySelector(selector)?.disabled ?? null, id(S.pushTest)), true, "no test push before the device is registered");
    assert.equal(pushCalls().length, 0, "an off push makes no RPC at all");
    writeFileSync(join(SHOTS, "push-off-1440-dark.png"), await page.screenshot());

    // ---- B. Turn on while an earlier Off sync is still reading the browser subscription.
    await page.eval(async () => {
      const container = navigator.serviceWorker;
      const manager = (await container.ready).pushManager;
      manager.getSubscription = () => new Promise((resolve) => {
        window.releaseOffRead = () => {
          delete manager.getSubscription;
          resolve(null);
        };
      });
      const message = { data: { type: "hv-push-resubscribe" } };
      container.dispatchEvent(new MessageEvent("message", message));
    });
    await page.until(() => !!window.releaseOffRead, "the Off read started", 8000);
    await clickSwitch(page, S.push);
    assert.equal(await page.eval(() => localStorage.getItem("herdview.pref.s12.push.enabled")), "true", "the tap persisted while the read was pending");
    await page.eval(() => { window.releaseOffRead(); });
    await page.until((selector) => document.querySelector(selector)?.textContent?.trim() === "Allow notifications first", "the needs-permission word", 8000, id(S.pushStatus));
    assert.equal(await page.eval(() => Notification.permission), "default", "the page never asked the browser by itself");
    assert.equal(pushCalls().length, 0, "nothing is subscribed before the permission");
    // The status badge sits beside the buttons in one row: the badge's parent is that row.
    const askVisible = await page.eval((s) => [...(document.querySelector(s)?.parentElement?.querySelectorAll("button") ?? [])].some((button) => /Allow notifications/.test(button.textContent ?? "") && button.getClientRects().length > 0), id(S.pushStatus));
    assert.equal(askVisible, true, "the permission button is offered");
    writeFileSync(join(SHOTS, "push-needs-permission-1440-dark.png"), await page.screenshot());
    await clickSwitch(page, S.push);
    await page.until((selector) => document.querySelector(selector)?.textContent?.trim() === "Off", "off again", 8000, id(S.pushStatus));

    // ---- C. the worker the page installed is the one with the push handlers
    const served = await page.eval(async () => (await (await fetch("/sw.js", { cache: "no-store" })).text()));
    for (const needle of ['addEventListener("push"', 'addEventListener("notificationclick"', 'addEventListener("pushsubscriptionchange"', "hv-push-open"]) {
      assert.ok(served.includes(needle), `/sw.js as served carries ${needle}`);
    }
    const controlled = await page.eval(async () => {
      const registration = await navigator.serviceWorker.ready;
      return { scope: registration.scope, active: registration.active !== null };
    });
    assert.match(controlled.scope, /\/$/, "a worker is registered for the origin");
    say({ registered, pushCalls: pushCalls().map((call) => call.method) });

    // ---- D. VI: the group's words after a reload with the language pref
    await page.eval(() => localStorage.setItem("herdview.pref.s8.lang", JSON.stringify("vi")));
    await page.navigate(`${stack.url}/w`);
    await waitFor(page, id(TESTID.workbench.tabs), 20000);
    await openAlerts(page);
    await hold(500);
    const viTitle = await text(page, `${id(S.pushStatus)}`);
    assert.equal(await page.eval(() => document.documentElement.lang), "vi");
    const groupText = await page.eval((sel) => document.querySelector(sel)?.closest("section")?.parentElement?.textContent ?? "", id(S.push));
    assert.ok(groupText.includes("Đẩy khi đang đóng"), `the group title in Vietnamese (${groupText.slice(0, 120)})`);
    assert.ok(groupText.includes("Đẩy tới thiết bị này"), `the switch in Vietnamese`);
    assert.ok(groupText.includes("Đẩy cả khi agent xong việc"), `the opt-in in Vietnamese`);
    assert.ok(groupText.includes("Gửi thông báo đẩy thử"), `the test button in Vietnamese`);
    assert.equal(viTitle?.trim(), "Tắt", "the state word in Vietnamese");
    assert.equal(typeof viTitle, "string");
    writeFileSync(join(SHOTS, "push-vi-1440-dark.png"), await page.screenshot());
    await page.eval(() => localStorage.removeItem("herdview.pref.s8.lang"));
  } finally {
    await page.close();
  }

  // ---- E. the phone layer: the rows exist and fit the viewport
  const phone = await browser.page(`${stack.url}/w`, PHONE, { firstRun: true });
  try {
    await waitFor(phone, id(TESTID.shell.sidebarToggle), 20000);
    await theme(phone, "dark");
    await openAlerts(phone);
    await hold(500);
    const fit = await phone.eval((row, status) => {
      const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect();
      const inside = (box) => box !== undefined && box.left >= 0 && box.right <= window.innerWidth;
      return { row: rect(row), status: rect(status), rowInside: inside(rect(row)), statusInside: inside(rect(status)), width: window.innerWidth };
    }, id(S.push), id(S.pushStatus));
    assert.equal(fit.rowInside, true, `the switch row fits ${fit.width} (${JSON.stringify(fit.row)})`);
    assert.equal(fit.statusInside, true, `the status row fits ${fit.width} (${JSON.stringify(fit.status)})`);
    assert.equal((await stateWord(phone)), "Off");
    writeFileSync(join(SHOTS, "push-off-390-dark.png"), await phone.screenshot());
  } finally {
    await phone.close();
  }
  console.log("push: ok");
} finally {
  await browser.close();
  await stack.close();
}
