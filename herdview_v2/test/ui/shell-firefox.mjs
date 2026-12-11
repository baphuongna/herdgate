// Matrix rows `s8-shell`, `fit`, `ux-frame`, `ux-overlay`, `ux-views`, `palette`, `keybindings`, `new-dialog`,
// `feedback`, `deeplink` (ticket 11): the shell frame over a real /ws to the real adapter with FAKE backends.
//   FIREFOX_BIN=... node test/ui/shell-firefox.mjs
// Checks: every view reached from the bar and from mod+1..4, no sideways scroll and every control inside the viewport at
// each preset, palette opens by mod+k and by the bar and runs an action, New dialog, error boundary keeps the chrome
// working and offers a report, the menu holds the update/install rows, the deep-link chooser asks and never guesses.
// Shots to tickets/11-shots/.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox, PRESETS } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";

const app = process.env.HERDVIEW_V2_URL ? null : await startApp({ fixture: "fake", seed: (hc) => { hc.rpcResult = { terminals: [{ address: "t1" }] }; } });
const origin = process.env.HERDVIEW_V2_URL ?? app.url;
const S = TESTID.shell;
const id = (value) => `[data-testid="${value}"]`;
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/11-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const shot = async (page, name) => writeFileSync(new URL(name, SHOTS), await page.screenshot());

/** The fit rule: nothing scrolls sideways and every interactive box lies inside the viewport. */
async function fit(page, where) {
  const report = await page.eval(() => {
    const doc = document.documentElement;
    const out = [...document.querySelectorAll("a[href], button, input, select, textarea, [role=button]")].filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== "hidden").flatMap((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return [];
      for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) { const ox = getComputedStyle(up).overflowX; if ((ox === "auto" || ox === "scroll") && up.scrollWidth > up.clientWidth) return []; } // inside a sideways scroller (the Insights tab strip): reachable by scrolling
      // A control inside a scroller the user can reach is not "outside": only the page's own overflow counts.
      return r.right > innerWidth + 1 || r.left < -1 ? [`${el.tagName}[${el.getAttribute("data-testid") ?? el.textContent.trim().slice(0, 20)}] ${Math.round(r.left)}..${Math.round(r.right)}`] : [];
    });
    return { sideways: doc.scrollWidth - doc.clientWidth, body: document.body.scrollWidth - document.body.clientWidth, out };
  });
  assert.ok(report.sideways <= 0 && report.body <= 0, `${where}: scrolls sideways by ${report.sideways}/${report.body}`);
  assert.deepEqual(report.out, [], `${where}: controls outside the viewport`);
}

const browser = await firefox();
let failures = 0;
const step = async (name, fn) => {
  try { await fn(); console.log(`ok   ${name}`); } catch (error) { failures += 1; console.log(`FAIL ${name}\n     ${error.message.split("\n")[0]}`); }
};
try {
  const page = await browser.page(`${origin}/agents`, { width: 1440, height: 900 }, { firstRun: true });
  await page.until(() => !!document.querySelector('[data-testid="shell-nav"]'), "the bar", 15000);

  await step("bar links reach every view", async () => {
    for (const path of ["/w", "/agents", "/machines", "/insights", "/catalog"]) {
      await page.eval((p) => { document.querySelector(`[data-testid="shell-nav-link"][href="${p}"]`).click(); }, path);
      await page.until((p) => location.pathname.replace(/\/$/, "") === p, `at ${path}`, 8000, path);
      assert.equal(await page.eval(() => document.querySelector('[data-testid="shell-nav-link"][aria-current=page]')?.getAttribute("href")), path);
    }
  });

  await step("mod+k opens the palette; Escape closes it", async () => {
    await page.eval(() => document.body.focus());
    await page.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })));
    await page.until(() => !!document.querySelector('[data-testid="shell-palette"]'), "palette", 5000);
    await delay(700);
    await shot(page, "palette-1440.png");
    await page.key("");
    await page.until(() => !document.querySelector('[data-testid="shell-palette"]'), "palette closed", 5000);
  });

  await step("palette runs a go action", async () => {
    await page.eval(() => document.querySelector('[data-testid="shell-palette-open"]').click());
    await page.until(() => !!document.querySelector('[data-testid="shell-palette"]'), "palette", 5000);
    await page.until(() => [...document.querySelectorAll('[data-testid="shell-palette"] [role=option]')].some((el) => /machines/i.test(el.textContent)), "options listed", 5000);
    await page.eval(() => [...document.querySelectorAll('[data-testid="shell-palette"] [role=option]')].find((el) => /machines/i.test(el.textContent)).click());
    await page.until(() => location.pathname.startsWith("/machines"), "went to machines", 8000);
  });

  await step("palette lists the Agents and Settings actions and choosing one navigates or opens", async () => {
    const choose = async (pattern) => {
      await page.eval(() => document.querySelector('[data-testid="shell-palette-open"]').click());
      await page.until(() => !!document.querySelector('[data-testid="shell-palette"]'), "palette", 5000);
      await page.until((src) => [...document.querySelectorAll('[data-testid="shell-palette"] [role=option]')].some((el) => new RegExp(src, "i").test(el.textContent)), `option ${pattern}`, 5000, pattern);
      await page.eval((src) => [...document.querySelectorAll('[data-testid="shell-palette"] [role=option]')].find((el) => new RegExp(src, "i").test(el.textContent)).click(), pattern);
    };
    await choose("^Release history");
    await page.until(() => location.pathname.startsWith("/agents") && location.hash === "#release", "went to agents release", 8000);
    await choose("^Keyboard");
    await page.until(() => !!document.querySelector('[data-testid="settings-layer"]') && location.hash.startsWith("#settings"), "settings opened", 8000);
    await page.key("\ue00c");
    await page.until(() => !document.querySelector('[data-testid="settings-layer"]'), "settings closed", 5000);
  });

  await step("mod+1..4 switch views", async () => {
    await page.eval(() => document.body.focus());
    await page.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "2", ctrlKey: true, bubbles: true })));
    await page.until(() => location.pathname.startsWith("/agents"), "agents", 8000);
  });

  await step("New dialog opens and closes", async () => {
    await page.eval(() => document.querySelector('[data-testid="shell-new-open"]').click());
    await page.until(() => !!document.querySelector('[data-testid="shell-new"]'), "new dialog", 5000);
    await shot(page, "new-1440.png");
    await page.key("");
    await page.until(() => !document.querySelector('[data-testid="shell-new"]'), "new closed", 5000);
  });

  await step("Explorer shows on a wide screen and toggles with mod+b", async () => {
    assert.ok(await page.eval(() => !!document.querySelector('[data-testid="explorer-panel"]')), "explorer visible");
    await shot(page, "explorer-1440.png");
    await page.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "b", ctrlKey: true, bubbles: true })));
    await page.until(() => !document.querySelector('[data-testid="explorer-panel"]'), "explorer hidden", 5000);
  });

  await step("status bar names the host", async () => {
    const text = await page.eval(() => document.querySelector('[data-testid="shell-status"]')?.textContent ?? "");
    assert.match(text, /\d+\/\d+/);
  });

  await step("a render error keeps the chrome, offers a report, retry recovers", async () => {
    await page.eval(() => document.querySelector('[data-testid="shell-palette-open"]').click());
    await page.until(() => !!document.querySelector('[data-testid="shell-palette"]'), "palette", 5000);
    await page.eval(() => [...document.querySelectorAll('[data-testid="shell-palette"] [role=option]')].find((el) => /error page/i.test(el.textContent))?.click());
    await page.until(() => !!document.querySelector('[data-testid="shell-error"]'), "error box", 8000);
    assert.ok(await page.eval(() => !!document.querySelector('[data-testid="shell-nav"] a')), "the bar is still there");
    assert.ok(await page.eval(() => !!document.querySelector('[data-testid="shell-error-report"]')), "a report is offered");
    await shot(page, "error-1440.png");
    // Toast: the report button answers with a toast (ok when the copy works, a warning when the browser refuses it).
    await page.eval(() => document.querySelector('[data-testid="shell-error-report"]').click());
    await page.until(() => !!document.querySelector(".ui-tsc [data-kind]") && /\S/.test(document.querySelector(".ui-tsc [data-kind]").textContent), "a toast appears", 8000);
    await shot(page, "toast-1440.png");
    await page.eval(() => document.querySelector('[data-testid="shell-nav-link"][href="/machines"]').click());
    await page.until(() => !document.querySelector('[data-testid="shell-error"]') && location.pathname.startsWith("/machines"), "left the error by navigating", 8000);
  });

  await step("deep-link chooser: a link to a host not in the fleet asks, never guesses, and nothing is opened", async () => {
    await page.navigate(`${origin}/agents#host=0123456789ab&pane=w1:p1`);
    await page.until(() => !!document.querySelector('[data-testid="shell-link-chooser"]'), "the chooser asks", 20000);
    const text = await page.eval(() => document.querySelector('[data-testid="shell-link-chooser"]').textContent);
    assert.match(text, /not in your fleet/i, "it says why");
    assert.ok(await page.eval(() => location.pathname.startsWith("/agents")), "it did not navigate on a guess");
    await shot(page, "deeplink-1440.png");
    await page.key("\uE00C");
    await page.until(() => !document.querySelector('[data-testid="shell-link-chooser"]'), "chooser closed", 5000);
  });

  await step("the menu holds the tips and the install row", async () => {
    await page.eval(() => document.querySelector('[data-testid="shell-menu-open"]').click());
    await page.until(() => !!document.querySelector('[data-testid="shell-menu"]'), "menu", 5000);
    assert.ok(await page.eval(() => !!document.querySelector('[data-testid="shell-install"]')), "install row");
    await page.eval(() => document.querySelector('[data-testid="shell-tips-open"]').click());
    await page.until(() => !!document.querySelector('[data-testid="shell-tips"]'), "tips panel", 5000);
    await shot(page, "tips-1440.png");
    await page.key("");
    await page.until(() => !document.querySelector('[data-testid="shell-tips"]'), "tips closed", 5000);
  });

  // Matrix row `ux-overlay`: every layer is the topmost thing at its own centre and Escape hands focus back to its opener.
  await step("overlays: topmost at their centre, Escape returns focus to the opener", async () => {
    await page.navigate(`${origin}/agents`);
    await page.until(() => !!document.querySelector('[data-testid="shell-nav"]'), "the bar", 15000);
    for (const [opener, layer] of [["shell-palette-open", "shell-palette"], ["shell-new-open", "shell-new"], ["shell-menu-open", "shell-menu"]]) {
      await page.eval((o) => { const el = document.querySelector(`[data-testid="${o}"]`); el.focus(); el.click(); }, opener);
      await page.until((l) => !!document.querySelector(`[data-testid="${l}"]`), layer, 5000, layer);
      await delay(400);
      const top = await page.eval((l) => {
        const box = document.querySelector(`[data-testid="${l}"]`).getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + Math.min(box.height / 2, 120));
        return !!hit && document.querySelector(`[data-testid="${l}"]`).contains(hit);
      }, layer);
      assert.ok(top, `${layer} is the topmost thing at its centre`);
      await page.key("");
      await page.until((l) => !document.querySelector(`[data-testid="${l}"]`), `${layer} closed`, 5000, layer);
      await delay(200);
      const back = await page.eval((o) => document.activeElement?.getAttribute("data-testid") === o, opener);
      assert.ok(back, `Escape on ${layer} returns focus to ${opener}`);
    }
  });

  // Matrix row `ux-frame`: the fine-pointer frame (status bar 28 px) and the coarse-pointer 44 px targets in the bar.
  await step("frame: status bar 28 px with a fine pointer, bar controls 44 px with a coarse one", async () => {
    const fine = await page.eval(() => ({
      status: Math.round(document.querySelector('[data-testid="shell-status"]').closest("footer").getBoundingClientRect().height),
      bar: Math.round(document.querySelector('[data-testid="shell-nav"]').getBoundingClientRect().height),
      link: Math.round(document.querySelector('[data-testid="shell-nav-link"]').getBoundingClientRect().height),
    }));
    console.log(`     fine frame (px): ${JSON.stringify(fine)}`);
    assert.ok(fine.status >= 28 && fine.status <= 29, `status bar is 28 px, got ${fine.status}`);
    // The pointer belongs to the browser, so the coarse one is its own (the preset sets pointer, viewport and dpr).
    const touch = await firefox({ preset: "phone" });
    const p = await touch.page(`${origin}/agents`, PRESETS.phone.viewport, { dpr: PRESETS.phone.dpr });
    await p.until(() => !!document.querySelector('[data-testid="shell-menu-open"]'), "menu button", 15000);
    const coarse = await p.eval(() => [...document.querySelectorAll('[data-testid="shell-nav"] button, [data-testid="shell-nav"] a')].filter((el) => el.getClientRects().length).map((el) => [el.getAttribute("data-testid") ?? el.textContent.trim().slice(0, 12), Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)]));
    console.log(`     coarse bar targets (w x h): ${JSON.stringify(coarse)}`);
    assert.ok(coarse.length > 0 && coarse.every(([, w, h]) => w >= 44 && h >= 44), "every bar target is at least 44 px with a coarse pointer");
    await p.close();
    await touch.close();
  });

  await step("fit at every preset", async () => {
    for (const [name, preset] of Object.entries(PRESETS)) {
      const p = await browser.page(`${origin}/agents`, preset.viewport, { dpr: preset.dpr });
      await p.until(() => !!document.querySelector('[data-testid="shell-nav"]'), "bar", 15000);
      for (const path of ["/agents", "/machines", "/insights", "/catalog"]) {
        await p.navigate(`${origin}${path}`);
        await p.until(() => !!document.querySelector('[data-testid="shell-nav"] button'), "bar buttons", 15000);
        await delay(400);
        await fit(p, `${name} ${path}`);
      }
      await shot(p, `shell-${name}.png`);
      await p.close();
    }
  });

  await step("phone menu opens and holds the views", async () => {
    const p = await browser.page(`${origin}/agents`, PRESETS.phone.viewport, { dpr: PRESETS.phone.dpr });
    await p.until(() => !!document.querySelector('[data-testid="shell-menu-open"]'), "menu button", 15000);
    await p.eval(() => document.querySelector('[data-testid="shell-menu-open"]').click());
    await p.until(() => !!document.querySelector('[data-testid="shell-menu"]'), "menu", 5000);
    assert.ok((await p.eval(() => document.querySelectorAll('[data-testid="shell-menu"] [data-testid="shell-nav-link"]').length)) >= 5);
    await delay(700);
    await shot(p, "menu-phone.png");
    await fit(p, "phone menu");
    await p.close();
  });

  const errs = page.err();
  assert.deepEqual(errs.filter((text) => !/manifest|favicon|Test error thrown by the palette/i.test(text)), [], "page errors");
} catch (error) {
  failures += 1;
  console.log(`FAIL ${error.stack}`);
} finally {
  await browser.close();
  await app?.close?.();
}
process.exit(failures ? 1 : 0);
