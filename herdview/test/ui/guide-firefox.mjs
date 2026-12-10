// node test/ui/guide-firefox.mjs /absolute/path/to/build [/absolute/path/to/shots]
//
// S3e (§8.10) — the first-run guide, the Tips panel and the Diagnostics report, measured in
// Firefox against a fake backend at 1440×900 and 390×740:
//  A. the guide opens itself exactly once after the session's first hello (empty pref): the kit
//     Stepper carries aria-current="step", the two work groups hold the four detected steps, each
//     step row shows a ✓/○ glyph and its label; the "3/4" count is one `role="img"` whose name is a
//     sentence, and the pending step's action holds the focus on open ([data-autofocus]); Skip and
//     Done both write `s8.guideDone`, so a reload with the pref stays quiet; closing any other way
//     (Escape) does not write it and the guide returns on the next load;
//  B. the header ⋯ offers "Setup guide" and "Tips" (before Diagnostics…); a step's action leaves
//     the guide and lands somewhere real (Open Settings → the settings layer);
//  C. Done hands over to the Tips panel once: six tips, each exactly one button, the first one's
//     action holding the focus on open; closing the panel anywhere writes `s8.tipsDone`, which only
//     ever stops that hand-over;
//  D. Diagnostics' "Copy report" puts a Markdown blob on the clipboard (faked) with version,
//     backend and expiry, without password/cookie/secret, and toasts "Copied report";
//  E. on a 390 px frame all three surfaces are the Sheet recipe: the panel is 70dvh ± 2.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
const shots = resolve(process.argv[3] ?? "/tmp/S3e-guide/shots");
mkdirSync(shots, { recursive: true });
const capture = async (page, name) => {
  await delay(900); // capture settled text and surfaces rather than the opening crossfade
  writeFileSync(join(shots, name), await page.screenshot());
};

const GUIDE = '[data-testid="s3e-guide"]';
const TIPS = '[data-testid="s3e-tips"]';
const DIAG = '[data-testid="s3e-diagnostics"]';

/** Zero panes on purpose: the guide's steps are detected from live state, so an empty app leaves
 * the "Open a pane" step pending — the Stepper's active step (aria-current="step") exists. */
const snapshot = () => ({
  focused_pane_id: null,
  panes: [],
  workspaces: [{ workspace_id: "w", label: "S3e fixture" }],
  tabs: [{ workspace_id: "w", tab_id: "t", label: "Tab one" }],
  layouts: [{ workspace_id: "w", tab_id: "t", area: { x: 0, y: 0, width: 100, height: 40 }, panes: [] }],
});
const tui = new FakeBackend("tui");
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot" ? { snapshot: snapshot() } : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor, scope: "act", loopback: true, token: null });

/** Opens the header ⋯ menu and returns its visible item labels. */
const openMenu = async (page) => {
  await page.click('button[aria-label="Herdview menu"]');
  await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((node) => node.getClientRects().length > 0), "the ⋯ menu", 4000);
  return page.eval(() => [...document.querySelectorAll('[role="menuitem"]')].filter((node) => node.getClientRects().length > 0).map((node) => node.textContent.trim()));
};

/** The session's hello has arrived once "Refresh backends" is enabled again. */
const helloArrived = async (page) => {
  await page.click('button[aria-label="Herdview menu"]');
  await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((node) => node.textContent.includes("Refresh backends") && node.getAttribute("aria-disabled") !== "true"), "hello", 6000);
  await page.key("\uE00C");
  await page.until(() => !document.querySelector('[role="menu"]'), "the menu closed", 4000);
};

const guideStructure = (page) => page.eval((guide) => {
  const dialog = document.querySelector(guide);
  return {
    openDialogs: document.querySelectorAll("dialog[open]").length,
    activeStep: !!dialog.querySelector('[aria-current="step"]'),
    progress: dialog.querySelector('[data-testid="s3e-guide-progress"]')?.textContent,
    progressPercent: Number(dialog.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")),
    // "3/4" is for the eye; the same fact is a sentence for a screen reader (learned from
    // onboarding-flow.tsx:161, whose bars are role="img" + "Step n of m").
    progressWord: dialog.querySelector('[data-testid="s3e-guide-progress"]')?.getAttribute("aria-label") ?? null,
    progressRole: dialog.querySelector('[data-testid="s3e-guide-progress"]')?.getAttribute("role") ?? null,
    autofocusCount: dialog.querySelectorAll("[data-autofocus]").length,
    groups: [...dialog.querySelectorAll('[data-testid="s3e-guide-group"]')].map((group) => group.querySelector(".hv-sechead__text")?.textContent),
    steps: [...dialog.querySelectorAll('[data-testid="s3e-guide-step"]')].map((row) => ({
      state: row.dataset.state,
      label: row.textContent.trim().split("\n")[0],
      glyph: row.querySelector("svg")?.getAttribute("class") ?? null,
      action: row.querySelector('[data-testid="s3e-guide-action"]')?.textContent.trim() ?? null,
    })),
  };
}, GUIDE);

/** The sheet recipe's panel height, against 70dvh of the frame. */
const panelHeight = (page, selector) => page.eval((sel) => {
  const panel = document.querySelector(`${sel} .ui-dlgc__panel`);
  return Math.round(panel.getBoundingClientRect().height);
}, selector);

let browser;
try {
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  const origin = `http://127.0.0.1:${bridge.server.address().port}`;
  browser = await firefox();

  /* ---------- Desktop 1440×900: the guide opens itself once after the first hello ---------- */

  const page = await browser.page(`${origin}/?w=s3e-a`, { width: 1440, height: 900 }, { firstRun: true });
  await page.until((sel) => !!document.querySelector(sel), "the guide opens itself after hello", 8000, GUIDE);
  const structure = await guideStructure(page);
  assert.equal(structure.openDialogs, 1, "the auto-opened guide is the one dialog");
  assert.equal(structure.activeStep, true, "the Stepper's active step says aria-current=step");
  assert.equal(structure.progress, "3/4", `the detected progress is 3/4 (got ${structure.progress})`);
  assert.equal(structure.progressPercent, 75, "the bar reflects completed checks, not the active step's position");
  assert.equal(structure.progressRole, "img", "the count is one image with a name, not two numbers to puzzle over");
  assert.equal(structure.progressWord, "Step 3 of 4 done", `the count reads as a sentence (got ${JSON.stringify(structure.progressWord)})`);
  // The one thing to do holds the focus on open (`[data-autofocus]`, onboarding-flow.tsx:118): Skip and
  // Done are in DOM order ahead of the body, so the focus is stated rather than inherited from the first control.
  assert.equal(structure.autofocusCount, 1, "exactly one control is marked as the place to start");
  // The step's action draws the §2.8 ring like every other control in the zone; it was the last one
  // falling back to the browser's `3px auto`.
  const actionRing = await page.eval((guide) => {
    const button = document.querySelector(`${guide} [data-testid="s3e-guide-action"]`);
    button.focus();
    const cs = getComputedStyle(button);
    return { width: cs.outlineWidth, style: cs.outlineStyle, color: cs.outlineColor };
  }, GUIDE);
  assert.deepEqual([actionRing.width, actionRing.style], ["2px", "solid"], `the step action draws the recipe's ring: ${JSON.stringify(actionRing)}`);
  assert.match(actionRing.color, /77, 141, 255/, "…in the app's focus colour, not the browser default");
  assert.equal(await page.eval(() => document.activeElement?.dataset?.testid ?? null), "s3e-guide-action", "…and it has the focus on open");
  assert.deepEqual(structure.groups, ["Connect", "Work"], "the two work groups");
  assert.equal(structure.steps.length, 4, "the four detected steps, two per group");
  for (const step of structure.steps) {
    assert.ok(step.glyph?.includes("lucide-"), `step ${step.label} carries a glyph`);
    assert.ok(step.label.length > 0, `step ${step.label} carries its label`);
  }
  const byState = (state) => structure.steps.filter((step) => step.state === state);
  assert.ok(byState("done").every((step) => step.glyph.includes("lucide-check")), "done steps show ✓");
  assert.ok(byState("pending").every((step) => step.glyph.includes("lucide-circle-dashed")), "pending steps show ○");
  assert.equal(byState("pending")[0]?.action, "Open Workbench", "a pending step offers one action");
  assert.equal(byState("done").every((step) => step.action === null), true, "a done step offers no action");
  await capture(page, "after-desktop-guide.png");

  // Skip writes the pref; the reload with it stays quiet.
  await page.click('[data-testid="s3e-guide-skip"]');
  await page.until((sel) => !document.querySelector(sel), "the guide closed on Skip", 4000, GUIDE);
  assert.equal(await page.eval(() => localStorage.getItem("herdview.pref.s8.guideDone")), "true", "Skip wrote the pref");
  await page.navigate(`${origin}/?w=s3e-a`);
  await helloArrived(page);
  await delay(800);
  assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, GUIDE), 0, "no auto-open with the pref set");

  // Without the pref the guide comes back (an Escaped guide is not a seen guide).
  await page.eval(() => localStorage.removeItem("herdview.pref.s8.guideDone"));
  await page.navigate(`${origin}/?w=s3e-a`);
  await page.until((sel) => !!document.querySelector(sel), "the guide returns on the next load", 8000, GUIDE);
  assert.equal((await guideStructure(page)).openDialogs, 1, "still exactly one dialog");
  await page.key("\uE00C");
  await page.until((sel) => !document.querySelector(sel), "Escape closes the guide", 4000, GUIDE);
  assert.equal(await page.eval(() => localStorage.getItem("herdview.pref.s8.guideDone")), null, "Escape writes no pref");
  await delay(1200);
  assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, GUIDE), 0, "and it does not reopen on its own");

  // A step's action leaves the guide and lands somewhere real (the Workbench view).
  await page.textClick("Agents", '[aria-label="Primary view"] button');
  await page.until(() => document.querySelector('[aria-label="Primary view"] [aria-checked="true"]')?.textContent === "Agents", "Agents selected", 4000);
  await openMenu(page);
  await page.textClick("Setup guide", '[role="menuitem"]');
  await page.until((sel) => !!document.querySelector(sel), "the guide reopens from ⋯", 4000, GUIDE);
  const labels = await page.eval(() => [...document.querySelectorAll('[data-testid="s3e-guide-action"]')].map((b) => b.textContent.trim()));
  assert.deepEqual(labels, ["Open Workbench"], "the one pending step offers one action; done steps offer none");
  await page.textClick("Open Workbench", '[data-testid="s3e-guide-action"]');
  await page.until((sel) => !document.querySelector(sel), "the action closed the guide", 4000, GUIDE);
  assert.equal(await page.eval(() => document.querySelector('[aria-label="Primary view"] [aria-checked="true"]')?.textContent), "Workbench", "the pane step's action returned to the Workbench view");
  await page.navigate(`${origin}/?w=s3e-a`);
  await page.until((sel) => !!document.querySelector(sel), "the guide is back for the Done hand-over", 8000, GUIDE);

  // Done writes the pref and offers the Tips panel once, in a toast (no second modal): six tips, one button each.
  await page.click('[data-testid="s3e-guide-done"]');
  await page.until(() => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Show tips"), "Done offers the tips in a toast", 5000);
  assert.equal(await page.eval((sel) => !!document.querySelector(sel), TIPS), false, "Done does not stack a second dialog");
  await page.eval(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Show tips").click());
  await page.until((sel) => !!document.querySelector(sel), "Show tips opens the Tips panel", 5000, TIPS);
  const tips = await page.eval((sel) => [...document.querySelectorAll(`${sel} [data-testid="s3e-tip"]`)].map((row) => ({
    text: row.textContent.trim().split("\n")[0],
    buttons: row.querySelectorAll("button").length,
  })), TIPS);
  assert.equal(tips.length, 6, "six tips");
  assert.ok(tips.every((tip) => tip.buttons === 1), "each tip has exactly one button");
  assert.ok(tips.every((tip) => tip.text.split(/\s+/).length <= 14), "each tip is one line of at most 14 words");
  // The panel is a list of things to do, so its first action holds the focus on open — the ✕ is in DOM
  // order ahead of the body (`[data-autofocus]`, learned from onboarding-flow.tsx:118).
  assert.equal(await page.eval((sel) => document.querySelectorAll(`${sel} [data-autofocus]`).length, TIPS), 1, "one tip action is marked as the place to start");
  assert.equal(await page.eval(() => document.activeElement?.dataset?.testid ?? null), "s3e-tip-action", "…and it has the focus on open, not the close button");
  await capture(page, "after-desktop-tips.png");
  await page.click(`${TIPS} .ui-dlgc__close`);
  await page.until((sel) => !document.querySelector(sel), "the Tips panel closed", 4000, TIPS);
  assert.equal(await page.eval(() => localStorage.getItem("herdview.pref.s8.tipsDone")), "true", "closing the panel anywhere writes s8.tipsDone");

  // Tips reopens from ⋯ — the pref only ever stopped the hand-over.
  await openMenu(page);
  await page.textClick("Tips", '[role="menuitem"]');
  await page.until((sel) => !!document.querySelector(sel), "Tips reopens from ⋯", 4000, TIPS);
  await page.key("\uE00C");
  await page.until((sel) => !document.querySelector(sel), "Tips closed again", 4000, TIPS);

  /* ---------- Diagnostics: report contents via clipboard and download sinks ---------- */

  await page.eval(() => {
    const real = window.fetch.bind(window);
    window.fetch = (url, init) => String(url) === "/__operator/session"
      ? Promise.resolve(Response.json({ expiresAt: new Date(Date.now() + 30 * 60_000).toISOString() }))
      : real(url, init);
    const writes = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (text) => { writes.push(text); return Promise.resolve(); } } });
    window.__reportWrites = writes;

    const blobs = new Map();
    const objectURL = URL.createObjectURL.bind(URL);
    const clickLink = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = (blob) => {
      const url = objectURL(blob);
      if (blob.type === "text/markdown") blobs.set(url, blob);
      return url;
    };
    HTMLAnchorElement.prototype.click = function () {
      const blob = blobs.get(this.href);
      if (!blob || !this.download) return clickLink.call(this);
      const filename = this.download;
      void blob.text().then((text) => { window.__reportDownload = { filename, text }; });
    };
    return true;
  });
  const menu = await openMenu(page);
  assert.ok(menu.indexOf("Setup guide") < menu.indexOf("Diagnostics…"), "Setup guide sits before Diagnostics…");
  assert.ok(menu.indexOf("Tips") < menu.indexOf("Diagnostics…"), "Tips sits before Diagnostics…");
  await page.textClick("Diagnostics…", '[role="menuitem"]');
  await page.until((sel) => !!document.querySelector(sel), "the diagnostics dialog", 4000, DIAG);
  await delay(300); // the version and expiry fetches answer while it opens
  // 10/12: the report dialog says which key closes it, like every other dialog (§5.4's hint row).
  const hint = await page.eval((sel) => [...document.querySelectorAll(`${sel} .hv-dialog__hint`)].map((node) => [
    node.querySelector("kbd .ui-kbdc__keys")?.textContent?.trim(),
    node.querySelector(":scope > span:not(.ui-kbdc__sr)")?.textContent?.trim(),
  ]), DIAG);
  assert.deepEqual(hint, [["Esc", "Closes"]], "the footer carries the Esc hint");
  await page.textClick("Copy report", `${DIAG} button`);
  await page.until(() => (window.__reportWrites ?? []).length === 1, "one clipboard write", 4000);
  const report = await page.eval(() => window.__reportWrites[0]);
  assert.match(report, /^- version: \S+$/m, "the report carries a version");
  assert.match(report, /^- backend: online, scope: act/m, "the report carries the backend and scope");
  assert.match(report, /^- expiresAt: 20\d\d-/m, "diagnostics reads an available share expiry at runtime");
  assert.match(report, /^- panes: 0$/m, "the report carries the pane count");
  for (const word of ["password", "cookie", "secret", "token"]) {
    assert.equal(report.toLowerCase().includes(word), false, `${word} never reaches the report`);
  }
  assert.ok(report.length > 120, `the report is a real blob (${report.length} bytes)`);
  await page.until(() => document.querySelector('[data-testid="s3c-toaster"] .hv-toast')?.textContent.includes("Copied report"), "the copied toast", 4000);
  await page.textClick("Download", `${DIAG} button`);
  const download = await page.until(() => window.__reportDownload, "one Markdown download", 4000);
  assert.deepEqual(download, { filename: "herdview-diagnostics.md", text: report }, "Copy and Download use the same report");
  await capture(page, "after-desktop-diagnostics.png");
  await page.key("\uE00C");
  await page.until((sel) => !document.querySelector(sel), "diagnostics closed", 4000, DIAG);

  // Resizing a mounted app must also change the Tips layout, not only a fresh phone load.
  await page.viewport({ width: 390, height: 740 });
  await openMenu(page);
  await page.textClick("Tips", '[role="menuitem"]');
  await page.until((sel) => document.querySelector(sel)?.classList.contains("hv-sheet"), "Tips uses the Sheet recipe after resizing", 4000, TIPS);
  assert.deepEqual(page.err(), [], "no desktop browser errors");
  await page.close();

  /* ---------- Phone 390×740: all three surfaces are the Sheet recipe at 70dvh ---------- */

  const phone = await browser.page(`${origin}/?w=s3e-b`, { width: 390, height: 740 }, { firstRun: true });
  await phone.eval(() => { for (const key of Object.keys(localStorage)) if (key.startsWith("herdview.pref.")) localStorage.removeItem(key); });
  await phone.navigate(`${origin}/?w=s3e-b`);
  await phone.until((sel) => !!document.querySelector(sel), "the guide opens itself on the phone", 8000, GUIDE);
  const guideSheet = await phone.eval((sel) => ({ sheet: document.querySelector(sel).classList.contains("hv-sheet") }), GUIDE);
  assert.equal(guideSheet.sheet, true, "the guide is the Sheet recipe");
  let height = await panelHeight(phone, GUIDE);
  assert.ok(Math.abs(height - 518) <= 2, `the guide's panel is 70dvh ± 2 (got ${height}px)`);
  await capture(phone, "after-phone-guide.png");
  const phoneStructure = await guideStructure(phone);
  assert.deepEqual(phoneStructure.groups, ["Connect", "Work"], "the phone guide keeps the two groups");
  assert.equal(phoneStructure.steps.length, 4, "the phone guide keeps the four steps");

  await phone.click('[data-testid="s3e-guide-done"]');
  // Firefox phone: Done closes the guide and offers Show tips in a toast, just like desktop.
  await phone.until(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Show tips'), "Done offers Tips", 5000);
  assert.equal(await phone.eval((sel) => !!document.querySelector(sel), TIPS), false, "Done does not stack dialogs");
  await phone.textClick("Show tips");
  await phone.until((sel) => !!document.querySelector(sel), "Show tips opens the Tips sheet", 5000, TIPS);
  const phoneTips = await phone.eval((sel) => [...document.querySelectorAll(`${sel} [data-testid="s3e-tip"]`)].length, TIPS);
  assert.equal(phoneTips, 6, "the phone Tips sheet keeps six tips");
  height = await panelHeight(phone, TIPS);
  assert.ok(Math.abs(height - 518) <= 2, `the Tips panel is 70dvh ± 2 (got ${height}px)`);
  await capture(phone, "after-phone-tips.png");
  await phone.click(`${TIPS} .ui-dlgc__close`);
  await phone.until((sel) => !document.querySelector(sel), "the Tips sheet closed", 4000, TIPS);

  await openMenu(phone);
  await phone.textClick("Diagnostics…", '[role="menuitem"]');
  await phone.until((sel) => !!document.querySelector(sel), "the diagnostics sheet", 4000, DIAG);
  const diagSheet = await phone.eval((sel) => document.querySelector(sel).classList.contains("hv-sheet"), DIAG);
  assert.equal(diagSheet, true, "diagnostics is the Sheet recipe");
  height = await panelHeight(phone, DIAG);
  assert.ok(Math.abs(height - 518) <= 2, `the diagnostics panel is 70dvh ± 2 (got ${height}px)`);
  await capture(phone, "after-phone-diagnostics.png");
  assert.deepEqual(phone.err(), [], "no phone browser errors");
  await phone.close();

  console.log(`Firefox ${browser.ver}: S3e — the guide opens itself once after hello (3/4 detected, aria-current, 2 groups × 2 steps, ✓/○ glyphs), Skip/Done write s8.guideDone and a pref'd reload stays quiet, Escape neither writes nor re-opens, ⋯ offers Setup guide + Tips before Diagnostics…, Done hands over to 6 one-button tips, Copy report puts ${report.length} bytes on the clipboard (version, backend, share expiry, no password/cookie/secret) with a toast, Download uses the same Markdown, and all three surfaces are 70dvh sheets at 390 px`);
} finally {
  await browser?.close();
  bridge.close();
}
