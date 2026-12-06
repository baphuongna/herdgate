// node test/ui/feedback-firefox.mjs /absolute/path/to/herdview-build
//
// S3c (§8.8) — feedback, measured in Firefox against a fake backend at
// 1440×900 and 390×740:
//  A. a failing pane action raises exactly one danger toast (Retry offered, the inline line kept)
//     that leaves on its own after ~8 s; two identical failures inside 10 s stay one toast;
//  B. a success (Copy pane ID) is a 3 s ok toast, and the stack sits above the status line on a
//     wide frame and above the composer + key bar on a phone — measured, not eyeballed;
//  C. the away summary: hidden > 5 min with a waiting edge while gone → one card, ≤ 3 lines,
//     Escape and the 12 s timer both close it, "Open Agents" goes to the Agents view;
//  D. the operator session banner (D06, 05/12: no renew API, so no "Extend"): a faked
//     `/__operator/session` answer five minutes out draws the thin line with Log out and the
//     sentence to ask the host for a new window; an answer in the past locks the whole window
//     behind one full-screen notice with nothing to press.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
mkdirSync("/tmp/S3c-feedback/shots", { recursive: true });
const shot = (name) => join("/tmp/S3c-feedback/shots", name);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Three panes; `p2` (pi-worker) and `p3` (build) start working so edges exist to raise. */
const panes = [
  { workspace_id: "w", tab_id: "t", pane_id: "p1", label: "First pane", focused: true },
  { workspace_id: "w", tab_id: "t", pane_id: "p2", label: "pi-worker", agent_status: "working" },
  { workspace_id: "w", tab_id: "t", pane_id: "p3", label: "build", agent_status: "working" },
];
const snapshot = () => ({
  focused_pane_id: "p1",
  panes,
  workspaces: [{ workspace_id: "w", label: "Feedback fixture" }],
  tabs: [{ workspace_id: "w", tab_id: "t", label: "Tab one" }],
  layouts: [{
    workspace_id: "w", tab_id: "t", area: { x: 0, y: 0, width: 100, height: 40 },
    panes: [{ pane_id: "p1", focused: true, rect: { x: 0, y: 0, width: 100, height: 40 } }],
  }],
});

const fail = new Set(["pane.rename", "pane.split"]);
const tui = new FakeBackend("tui");
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcError = fail.has(method) ? new Error(`the ${method} call failed`) : null;
  tui.rpcResult = method === "session.snapshot" ? { snapshot: snapshot() }
    : method === "pane.read" ? { text: `Output of ${params.pane_id}\r\n$ ` } : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor, scope: "act", loopback: true, token: null });

/** A visible menu row whose first line is `label` (submenus open by clicking their parent). */
const item = (page, label) => page.eval((text) => {
  const el = [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]')]
    .find((node) => node.getClientRects().length > 0 && (node.innerText ?? "").split("\n")[0].trim() === text);
  if (!el) throw new Error(`No visible menu item ${text}`);
  el.click();
  return true;
}, label);

const openPaneMenu = async (page) => {
  await page.click('.hv-pane-header button[data-testid="pane-tools"], #hv-landscape-pane-actions button[data-testid="pane-tools"]');
  // Firefox 1440px: tools live in the pane header; at 390px they live in the landscape slot.
  await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((node) => node.getClientRects().length > 0), "the pane actions menu", 4000);
};

const toastCount = (page) => page.eval(() => document.querySelectorAll(".hv-toast").length);
const snapshots = () => tui.rpcCalls.filter(({ method }) => method === "session.snapshot").length;

/** Hide or show the page the way a tab really does, without touching the clock. */
const setHidden = (page, hidden) => page.eval((value) => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (value ? "hidden" : "visible") });
  document.dispatchEvent(new Event("visibilitychange"));
  return document.hidden;
}, hidden);

/** Push the page's clock forward (a growing offset: each round hides under the last one). */
const travel = (page, forward) => page.eval((ms) => {
  const real = window.__realNow ?? Date.now;
  window.__realNow = real;
  Date.now = () => real.call(Date) + ms;
  return true;
}, forward);

const AWAY = 5 * 60_000 + 2_000;

let browser;
try {
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  const origin = `http://127.0.0.1:${bridge.server.address().port}`;
  browser = await firefox();

  /* ---------- Desktop 1440×900: one toast per failure, deduped, timed, positioned ---------- */

  const page = await browser.page(`${origin}/?w=s3c-a`, { width: 1440, height: 900 });
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Output of p1"), "the workbench drew the pane");

  // A failing rename keeps its error inline in the dialog.
  await openPaneMenu(page);
  await item(page, "Rename terminal…");
  await page.until(() => !!document.querySelector("dialog[open] input"), "the rename dialog", 4000);
  await page.eval(() => {
    const input = document.querySelector("dialog[open] input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "Renamed pane");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // Firefox rename dialog offers "Save label".
  await page.textClick("Save label", "dialog button");
  // Firefox: rename now keeps the backend failure inline in the open dialog (S2e).
  await page.until(() => !!document.querySelector('dialog[open] [role="alert"]'), "the rename error", 4000);
  const renameError = await page.eval(() => document.querySelector('dialog[open] [role="alert"]').textContent);
  assert.match(renameError, /backend failed/i);
  assert.equal(await page.eval(() => !!document.querySelector('dialog[open]')), true, "the failed rename keeps its dialog open");
  await page.key("\uE00C");
  await page.until(() => !document.querySelector('dialog[open]'), "rename dialog closes", 4000);
  // S3c: split is the non-dialog failure with Retry; repeat it to test dedupe.
  await openPaneMenu(page);
  const dangerStart = await page.eval(() => performance.now());
  await item(page, "Split Herdr pane right");
  await until(() => tui.rpcCalls.filter(({ method }) => method === "pane.split").length === 1, 4000);
  await page.until(() => !!document.querySelector('.hv-toast[data-tone="danger"]'), "the failure toast", 4000);
  await page.until(() => !document.querySelector(".hv-toast").getAnimations().some((a) => a.playState === "running"), "the toast settled", 4000);
  const first = await page.eval(() => {
    const region = document.querySelector('[data-testid="s3c-toaster"]');
    const toast = document.querySelector(".hv-toast");
    return {
      region: region?.getAttribute("aria-live"),
      role: region?.getAttribute("role"),
      message: toast.querySelector(".hv-toast__msg").textContent,
      retry: [...toast.querySelectorAll("button")].map((b) => b.textContent.trim()),
      inline: document.querySelector('.hv-pane > [role="alert"]')?.textContent ?? null,
    };
  });
  assert.equal(first.region, "polite", "the stack is a polite live region");
  assert.equal(first.role, "region", "…and one named region");
  assert.equal(first.message, "Could not do that", "the sentence, not the backend's raw text");
  assert.ok(first.retry.includes("Retry"), `the toast offers Retry (${JSON.stringify(first.retry)})`);
  assert.match(first.inline, /backend failed/i, "the split error also remains inline");
  await writeFileSync(shot("after-desktop-error-toast.png"), await page.screenshot());

  // The same failing split inside 10 s is one toast, not two.
  await openPaneMenu(page);
  await item(page, "Split Herdr pane right");
  await until(() => tui.rpcCalls.filter(({ method }) => method === "pane.split").length === 2, 4000);
  await sleep(600);
  assert.equal(await toastCount(page), 1, "a second identical failure inside 10 s adds no toast");

  // The danger toast leaves on its own after ~8 s (it carries an action, so it persists).
  const gone = await page.until(() => !document.querySelector(".hv-toast") && performance.now(), "the failure toast expired", 12_000);
  const dangerMs = gone - dangerStart;
  assert.ok(dangerMs >= 7_400 && dangerMs <= 8_700, `the failure toast lasted ~8 s (got ${Math.round(dangerMs)} ms)`);
  assert.equal(await toastCount(page), 0);

  // Past the 10s dedupe window, a fresh failure offers a Retry that really repeats the split.
  await sleep(2_200);
  await openPaneMenu(page);
  await item(page, "Split Herdr pane right");
  await until(() => tui.rpcCalls.filter(({ method }) => method === "pane.split").length === 3, 4000);
  await page.until(() => !!document.querySelector('.hv-toast[data-tone="danger"]'), "fresh failure toast", 4000);
  await page.textClick("Retry", ".hv-toast button");
  await until(() => tui.rpcCalls.filter(({ method }) => method === "pane.split").length === 4, 4000);
  await page.until(() => !document.querySelector('.hv-toast'), "Retry dismisses toast", 4000);

  // A success is short: Copy pane ID (the clipboard is stubbed) is a 3 s ok toast.
  await page.eval(() => { window.copies = []; Object.defineProperty(navigator.clipboard, "writeText", { value: async (t) => window.copies.push(t) }); });
  await openPaneMenu(page);
  await item(page, "Copy terminal ID");
  const okStart = await page.eval(() => performance.now());
  await page.until(() => !!document.querySelector('.hv-toast[data-tone="ok"]'), "the copied toast", 4000);
  assert.equal(JSON.stringify(await page.eval(() => window.copies)), JSON.stringify(["p1"]), "the pane ID was written to the clipboard");

  // While it is up: the stack clears the status line on a wide frame — measured against its box.
  const desktopPlace = await page.eval(() => {
    const stack = document.querySelector('[data-testid="s3c-toaster"]');
    const r = stack.getBoundingClientRect();
    const bar = document.querySelector('[data-testid="s5-statusbar"]');
    const box = bar?.getBoundingClientRect();
    return {
      bottom: Math.round(window.innerHeight - r.bottom),
      right: Math.round(window.innerWidth - r.right),
      barHeight: box ? Math.round(box.height) : null,
      overlapsBar: !!box && box.top < r.bottom && box.bottom > r.top,
    };
  });
  assert.ok(desktopPlace.bottom >= 22, `the stack clears the 22 px status line (bottom ${desktopPlace.bottom})`);
  assert.ok(desktopPlace.right <= 40 && desktopPlace.right >= 4, `bottom-right at the gutter (right ${desktopPlace.right})`);
  if (desktopPlace.barHeight !== null) {
    assert.equal(desktopPlace.overlapsBar, false, "the toast does not cover the status line");
  }
  await writeFileSync(shot("after-desktop-ok-toast.png"), await page.screenshot());
  const okGone = await page.until(() => !document.querySelector(".hv-toast") && performance.now(), "the ok toast settled", 6000);
  assert.ok(okGone - okStart >= 2_600 && okGone - okStart <= 3_600, `the ok toast lasted ~3 s (got ${Math.round(okGone - okStart)} ms)`);

  /* ---------- C: the away summary — hidden > 5 min, one waiting edge, one card ---------- */

  await setHidden(page, true);
  const before = snapshots();
  panes[1].agent_status = "blocked";
  tui.notify(tui.subscribeCalls.at(-1).device, { type: "pane.agent_status_changed", pane: "p2" });
  await until(() => snapshots() > before, 8000);
  await sleep(400);
  await travel(page, AWAY);
  await setHidden(page, false);
  await page.until(() => !!document.querySelector('[data-testid="s3c-away"]'), "the away card", 6000);
  const away = await page.eval(() => {
    const card = document.querySelector('[data-testid="s3c-away"]');
    return {
      label: card.getAttribute("aria-label"),
      role: card.getAttribute("role"),
      title: card.querySelector(".hv-away__title").textContent,
      lines: [...card.querySelectorAll(".hv-away__lines > li:not(.hv-away__more)")].map((li) => li.textContent),
      more: card.querySelector(".hv-away__more")?.textContent ?? null,
      actions: [...card.querySelectorAll("button")].map((b) => (b.getAttribute("aria-label") ?? b.textContent.trim())),
    };
  });
  assert.equal(away.role, "region");
  assert.equal(away.label, "While you were away");
  assert.equal(away.title, "While you were away");
  assert.ok(away.lines.length <= 3, `at most three lines (${JSON.stringify(away.lines)})`);
  assert.deepEqual(away.lines, ["pi-worker has waited 5 min"], "the waiting edge, with its age");
  assert.equal(away.more, null, "nothing more to count");
  assert.ok(away.actions.includes("Open Agents"), `the card offers Open Agents (${JSON.stringify(away.actions)})`);
  await writeFileSync(shot("after-desktop-away.png"), await page.screenshot());
  await page.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  await page.until(() => !document.querySelector('[data-testid="s3c-away"]'), "Escape closes the card", 4000);

  // A second return with a finished agent: the card again, and "Open Agents" acts.
  await setHidden(page, true);
  panes[2].agent_status = "done";
  tui.notify(tui.subscribeCalls.at(-1).device, { type: "pane.agent_status_changed", pane: "p3" });
  await sleep(400);
  await travel(page, AWAY * 2);
  await setHidden(page, false);
  await page.until(() => !!document.querySelector('[data-testid="s3c-away"]'), "the second card", 6000);
  assert.match((await page.eval(() => document.querySelector('[data-testid="s3c-away"]').innerText)).replace(/\s+/g, " "), /build finished/);
  await page.textClick("Open Agents", '[data-testid="s3c-away"] button');
  await page.until(() => !!document.querySelector('section[aria-label="Agents"]'), "Open Agents goes to the Agents view", 8000);
  await page.until(() => !document.querySelector('[data-testid="s3c-away"]'), "acting on the card dismisses it", 4000);

  // With no pointer, the card leaves on its own after 12 s.
  await setHidden(page, true);
  panes.splice(1, 1); // pi-worker leaves the inventory: an ended pane, not a finished turn
  tui.notify(tui.subscribeCalls.at(-1).device, { type: "pane.closed" });
  await sleep(400);
  await travel(page, AWAY * 3);
  await setHidden(page, false);
  await page.until(() => !!document.querySelector('[data-testid="s3c-away"]'), "the third card", 6000);
  const autoStart = await page.eval(() => performance.now());
  const autoGone = await page.until(() => !document.querySelector('[data-testid="s3c-away"]') && performance.now(), "the card auto-hid", 20_000);
  assert.ok(autoGone - autoStart >= 11_500, `the card stayed past a glance (auto-hid after ${Math.round(autoGone - autoStart)} ms)`);

  // No share session is detected on loopback until the fixture supplies an expiry.
  assert.equal(await page.eval(() => !!document.querySelector('form[action="/__operator/logout"]')), false);
  {
    /* ---------- D: the operator session banner, five minutes out ---------- */

    // The endpoint answer is faked five minutes ahead; a visibilitychange re-asks the endpoint.
    await page.eval(() => {
      const real = window.fetch.bind(window);
      window.fetch = (url, init) => String(url) === "/__operator/session"
        ? Promise.resolve(Response.json({ expiresAt: new Date(Date.now() + 5 * 60_000).toISOString() }))
        : real(url, init);
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.until(() => !!document.querySelector('[data-testid="s3c-expiry"]'), "the expiry banner", 6000);
    const banner = await page.eval(() => {
      const el = document.querySelector('[data-testid="s3c-expiry"]');
      const r = el.getBoundingClientRect();
      return {
        text: el.innerText.replace(/\s+/g, " "),
        phase: el.dataset.phase,
        height: Math.round(r.height),
        buttons: [...el.querySelectorAll("button")].map((b) => b.textContent.trim()),
      };
    });
    assert.match(banner.text, /Session ends in 5 min/, banner.text);
    assert.equal(banner.phase, "warn");
    assert.ok(Math.abs(banner.height - 28) <= 1, `the banner is one thin 28 px line (got ${banner.height})`);
    // D06: the line offers the way out and the sentence — there is no renew API and no "Extend".
    assert.deepEqual(banner.buttons, ["Log out"]);
    assert.match(banner.text, /ask the host to open a new window/, banner.text);
    await writeFileSync(shot("after-desktop-expiry.png"), await page.screenshot());

    /* ---------- D2: an expiry in the past locks the window ---------- */

    // The deadline passing between two polls is the same answer: one full-screen notice, none of
    // the app behind it, no button — the host has to open a new window.
    await page.eval(() => {
      const real = window.fetch.bind(window);
      window.fetch = (url, init) => String(url) === "/__operator/session"
        ? Promise.resolve(Response.json({ expiresAt: new Date(Date.now() - 60_000).toISOString() }))
        : real(url, init);
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.until(() => !!document.querySelector('[data-testid="session-expired"]'), "the expired lock", 6000);
    const lock = await page.eval(() => {
      const el = document.querySelector('[data-testid="session-expired"]');
      const r = el.getBoundingClientRect();
      return {
        text: el.innerText, role: el.getAttribute("role"), top: r.top, left: r.left,
        width: Math.round(r.width), height: Math.round(r.height), vw: innerWidth, vh: innerHeight,
        buttons: el.querySelectorAll("button").length,
        app: !!document.querySelector(".hv-workbench-shell"), banner: !!document.querySelector('[data-testid="s3c-expiry"]'),
      };
    });
    assert.match(lock.text, /Session expired — ask the host to open a new window/, lock.text);
    assert.equal(lock.role, "alert");
    assert.equal(lock.top, 0); assert.equal(lock.left, 0);
    assert.equal(lock.width, lock.vw, "the lock covers the width"); assert.equal(lock.height, lock.vh, "the lock covers the height");
    assert.equal(lock.buttons, 0, "nothing to press");
    assert.equal(lock.app, false, "the app is not drawn behind the lock"); assert.equal(lock.banner, false);
    await writeFileSync(shot("after-desktop-expired-lock.png"), await page.screenshot());
    assert.deepEqual(page.err(), [], "no desktop browser errors");
  }
  await page.close();

  /* ---------- Phone 390×740: the stack clears the composer and the key bar ---------- */

  const phone = await browser.page(`${origin}/?w=s3c-b`, { width: 390, height: 740 });
  await phone.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Output of p1"), "the phone workbench");
  // Firefox phone starts with the prompt bar closed. Measure the same toast before and after
  // opening it, so the resize-driven offset must work without waiting for another toast.
  await openPaneMenu(phone);
  await item(phone, "Split Herdr pane right");
  await phone.until(() => !!document.querySelector(".hv-toast"), "a phone toast", 4000);
  await phone.until(() => !document.querySelector(".hv-toast").getAnimations().some((a) => a.playState === "running"), "the phone toast settled", 4000);
  const phoneClosed = await phone.eval(() => ({
    bottom: Math.round(innerHeight - document.querySelector('.hv-toast').getBoundingClientRect().bottom),
    composer: !!document.querySelector('.hv-terminal-composer'),
  }));
  assert.equal(phoneClosed.composer, false, "the phone composer starts closed");
  assert.ok(phoneClosed.bottom >= 44, `closed stack clears the phone controls (${phoneClosed.bottom}px)`);
  await openPaneMenu(phone);
  await item(phone, "Show prompt bar");
  await phone.until(() => !!document.querySelector('.hv-terminal-composer'), "the phone composer opens", 4000);
  await phone.until(() => document.querySelector('.hv-toast').getBoundingClientRect().bottom <= document.querySelector('.hv-terminal-composer').getBoundingClientRect().top, "toast clears the expanded composer", 4000);
  const phoneToaster = await phone.eval(() => {
    const stack = document.querySelector('[data-testid="s3c-toaster"]');
    const r = stack.getBoundingClientRect();
    const overlaps = (el) => {
      const box = el?.getBoundingClientRect();
      if (!box) return false;
      return box.top < r.bottom && box.bottom > r.top && box.left < r.right && box.right > r.left;
    };
    return {
      z: getComputedStyle(stack).zIndex,
      token: getComputedStyle(document.documentElement).getPropertyValue("--hv-z-toast").trim(),
      bottom: Math.round(740 - r.bottom),
      hitsComposer: overlaps(document.querySelector(".hv-terminal-composer")),
      hitsKeybar: overlaps(document.querySelector(".hv-keybar")),
      inside: r.left >= 0 && r.right <= 390,
      composerShown: !!document.querySelector(".hv-terminal-composer"),
      keybarShown: !!document.querySelector(".hv-keybar"),
    };
  });
  assert.equal(phoneToaster.z, phoneToaster.token, "the stack sits on --hv-z-toast");
  assert.equal(phoneToaster.composerShown, true, "the fixture shows the composer on a phone");
  assert.equal(phoneToaster.keybarShown, true, "…and the key bar");
  assert.equal(phoneToaster.hitsComposer, false, "the toast does not cover the composer");
  assert.equal(phoneToaster.hitsKeybar, false, "the toast does not cover the key bar");
  assert.ok(phoneToaster.bottom >= 44 + 32, `the stack clears the 44 px key bar and 32 px composer (bottom ${phoneToaster.bottom})`);
  assert.equal(phoneToaster.inside, true, "the stack stays inside the frame");
  await writeFileSync(shot("after-phone-toast.png"), await phone.screenshot());
  assert.deepEqual(phone.err(), [], "no phone browser errors");
  await phone.close();

  console.log(`Phone toast offset: closed ${phoneClosed.bottom}px; open ${phoneToaster.bottom}px; desktop ${desktopPlace.bottom}px`);
  console.log(`Firefox ${browser.ver}: S3c — one danger toast per failure (Retry, inline kept, ${Math.round(dangerMs)} ms), a repeat inside 10 s stays one toast, a copied ID is a ${Math.round(okGone - okStart)} ms ok toast above the status line (bottom ${desktopPlace.bottom}px), the phone stack clears composer + key bar (bottom ${phoneToaster.bottom}px, z ${phoneToaster.z}), the away card draws ≤ 3 lines with Escape/12 s/"Open Agents" all working, and the operator banner reads "Session ends in 5 min" at 28 px with Log out only (no renew API), and an expiry in the past locks the whole window`);
} finally {
  await browser?.close();
  bridge.close();
}
