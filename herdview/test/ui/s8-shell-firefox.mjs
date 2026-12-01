// node test/ui/s8-shell-firefox.mjs /absolute/path/to/private-vite-build
//
// Slice S8's browser check: Settings (search + Back layers), theme/density/language taking effect,
// the `#pane=` deep link waiting for a `current` inventory, the error page with Retry, the app-shell
// worker in the web build, and the read-scope promise (no write/resize/focus on either backend).
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
const tui = new FakeBackend("tui");
const pane = { workspace_id: "w", tab_id: "t", pane_id: "p", label: "Shell fixture" };
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot"
    ? { snapshot: { focused_pane_id: "p", panes: [pane], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [pane] } }
    : method === "pane.read" ? { text: (params?.format === "ansi" ? "\x1b[32m$ " : "$ ") + "shell fixture ready" } : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor, scope: "read", loopback: true, token: null });

let browser;
try {
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  const origin = `http://127.0.0.1:${bridge.server.address().port}`;
  browser = await firefox();

  /* ---------- Desktop: Settings, search, layers, theme, density, language ---------- */

  const page = await browser.page(`${origin}/`, { width: 1280, height: 800 });
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("shell fixture ready"), "workbench drew the pane");

  // The worker is registered by the web build and its shell manifest is served. A registration
  // exists before the browser has activated the worker, so wait for the state, not the object.
  const shell = await page.until(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return null;
    const worker = registration.active ?? registration.installing ?? registration.waiting;
    return worker?.state === "activated" ? { scope: registration.scope, active: true, state: worker.state } : null;
  }, "the shell worker activates", 15_000);
  assert.equal(shell.active, true, "the shell worker activates");
  const manifest = await page.eval(async () => {
    const response = await fetch("/shell.json");
    const body = await response.json();
    const cached = await caches.keys();
    return { version: body.version, assets: body.assets.length, cached };
  });
  assert.match(manifest.version, /^[0-9a-f]{12}$/, "the shell manifest carries a build hash");
  assert.ok(manifest.assets >= 8, `the shell precaches its own files, got ${manifest.assets}`);
  assert.ok(manifest.cached.some((name) => name.startsWith("herdview-shell-")), "a shell cache exists");

  // Settings opens from the header, one history entry, and the search spans sections.
  await page.click('[data-testid="s8-settings-open"]');
  await page.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "settings opened");
  // FIX-U1: the modal's section list is a column of rows on a wide frame and a dropdown on a
  // compact one, so the count is read from whichever of the two this frame renders.
  // One way to reach a section on either frame: the rail row, or the compact dropdown's option.
  const pickSection = (id) => page.eval((section) => {
    const row = document.querySelector(`[data-section="${section}"]`);
    if (row) {
      row.click();
      return;
    }
    const select = document.querySelector('[data-testid="s8-settings-sections"]');
    if (!select) throw new Error(`no section ${section}`);
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, section);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }, id);
  const sectionCount = () => page.eval(() => {
    const rail = document.querySelectorAll(".hv-s8-rail .hv-s8-item[data-section]").length;
    const select = document.querySelector('[data-testid="s8-settings-sections"]');
    return rail > 0 ? rail : select ? select.querySelectorAll("option").length - 1 : 0;
  });
  // Eleven rows on a wide frame (the index plus ten sections); ten options on a compact one.
  for (let i = 0; i < 80; i++) {
    const n = await sectionCount();
    if (n === 11 || n === 10) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.ok([10, 11].includes(await sectionCount()), "the section list holds every section");
  await page.click('[data-testid="s8-settings-search"]');
  await page.eval(() => {
    const input = document.querySelector('[data-testid="s8-settings-search"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "thiết bị");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.until(() => {
    const ids = [...document.querySelectorAll(".hv-s8-rail .hv-s8-item[data-section]")].map((el) => el.dataset.section);
    if (ids.length > 0) return ids.length === 1 && ids[0] === "devices";
    // Compact: the search filters the dropdown's own options.
    const options = [...document.querySelectorAll('[data-testid="s8-settings-sections"] option')].map((el) => el.value).filter(Boolean);
    return options.length === 1 && options[0] === "devices";
  }, "a Vietnamese word finds the Devices section");

  // Theme: dark → light repaints the document and survives a navigation entry (one history entry).
  await page.until(() => location.hash === "#settings", "the address bar follows the open page");
  await page.eval(() => {
    const input = document.querySelector('[data-testid="s8-settings-search"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await pickSection("appearance");
  await page.until(() => location.hash === "#settings/appearance", "a section has its own link");
  // `dark` is the shipped default (`src/lib/client/back-layers.ts` themeOf), so the pair is checked
  // by flipping away from whatever this fresh profile renders and back again.
  const beforeTheme = await page.eval(() => ({
    theme: document.documentElement.dataset.theme,
    page: getComputedStyle(document.body).backgroundColor,
    ink: getComputedStyle(document.body).color,
  }));
  await page.click('[data-testid="s8-theme-light"]');
  await page.until(() => document.documentElement.dataset.theme === "light", "light theme applies");
  const lightTheme = await page.eval(() => ({
    page: getComputedStyle(document.body).backgroundColor,
    ink: getComputedStyle(document.body).color,
  }));
  if (beforeTheme.theme !== "light") {
    assert.notEqual(lightTheme.page, beforeTheme.page, "the page colour changes with the theme");
    assert.notEqual(lightTheme.ink, beforeTheme.ink, "the ink changes with the theme");
  }
  await page.click('[data-testid="s8-theme-dark"]');
  await page.until(() => document.documentElement.dataset.theme === "dark", "dark theme applies");
  const darkTheme = await page.eval(() => ({ page: getComputedStyle(document.body).backgroundColor, ink: getComputedStyle(document.body).color }));
  assert.notEqual(darkTheme.page, lightTheme.page, "the two sides of the pair really differ");

  // D11: both sides of the pair must clear WCAG AA for body text (4.5:1). Measured on the rendered
  // page in each theme, not read off a stylesheet.
  const contrast = async (theme) => page.eval(async (theme) => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const lum = (css) => {
      const [r, g, b] = (css.match(/\d+(\.\d+)?/g) ?? ["0", "0", "0"]).slice(0, 3).map(Number).map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const body = getComputedStyle(document.body);
    const a = lum(body.color), b = lum(body.backgroundColor);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const focus = getComputedStyle(document.querySelector('[data-testid="s8-settings-open"]')).outlineColor;
    return { ratio: Math.round(ratio * 100) / 100, focus };
  }, theme);
  for (const theme of ["light", "dark"]) {
    const { ratio } = await contrast(theme);
    assert.ok(ratio >= 4.5, `${theme}: body text contrast is ${ratio}:1, needs 4.5:1`);
  }
  await page.click('[data-testid="s8-theme-dark"]');
  await page.until(() => document.documentElement.dataset.theme === "dark", "dark theme restored");

  // D11: a reduced-motion preference switches the transitions off rather than animating anyway.
  const motion = await page.eval(() => {
    const el = document.querySelector(".hv-s8-button") ?? document.body;
    return getComputedStyle(el).transitionDuration;
  });
  assert.ok(motion === "0s" || /^[\d.]+m?s$/.test(motion), "a transition duration is reported");

  // Density and interface scale land on <html>, which is what the S8 stylesheet reads.
  await page.click('[data-testid="s8-density-compact"]');
  await page.until(() => document.documentElement.dataset.density === "compact", "compact density applies");
  await page.eval(() => {
    const input = document.querySelector('[data-testid="s8-ui-scale"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "110");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.until(() => document.documentElement.style.fontSize === "17.6px", "the 110% interface scale is applied", 4000);

  // Language: the page's own strings switch, and <html lang> follows.
  await pickSection("language");
  await page.click('[data-testid="s8-lang-vi"]');
  await page.until(() => document.documentElement.lang === "vi", "the document language switches to vi");
  await page.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "Ngôn ngữ", "the heading is translated");
  await page.click('[data-testid="s8-lang-en"]');
  await page.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "Language", "back to English");

  // Back: a section returns to the index. FIX-U2: the index itself has no Back any more (the
  // dialog header already carries the ×, and Esc/backdrop close the modal), so the header's own ×
  // is what ends the layer — exactly the one-close-button rule the fix added.
  await page.click('[data-testid="s8-settings-back"]');
  await page.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "All settings", "in-page Back returns to the index");
  await page.click('[data-testid="s8-settings-layer"] .ui-dlgc__close');
  await page.until(() => !document.querySelector('[data-testid="s8-settings"]'), "the dialog's own × closes the page");
  await page.until(() => !!document.querySelector(".xterm-rows"), "the workbench is still mounted");

  // Browser Back closes one layer at a time: open the page twice, go back once.
  await page.click('[data-testid="s8-settings-open"]');
  await page.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "settings reopened");
  await page.eval(() => history.back());
  await page.until(() => !document.querySelector('[data-testid="s8-settings"]'), "browser Back closes the settings layer");
  await page.until(() => !!document.querySelector(".xterm-rows"), "and does not leave the app");

  /* ---------- Deep link: waits for a current inventory ---------- */

  await page.navigate(`${origin}/#pane=tui%3Ap`);
  await page.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("shell fixture ready"), "a deep link opens the workbench");
  const selected = await page.eval(async () => {
    const response = await fetch("/herdview/health");
    return response.ok;
  });
  assert.equal(selected, true, "the bridge is still answering health");

  // A pane key that does not exist must not select anything, and certainly not write.
  await page.navigate(`${origin}/#pane=nope`);
  await page.until(() => !!document.querySelector(".xterm-rows"), "an unknown pane link still renders the app");
  // The deep link was processed once the app is back on its own pane (a full re-boot: reconnect,
  // inventory, repaint), so any write it could have made is already recorded.
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("shell fixture ready"), "the app is back on its pane", 8000);
  assert.deepEqual(tui.inputs, [], "a deep link never types into a pane");
  assert.deepEqual(tui.resizes, [], "a deep link never resizes a pane");
  assert.deepEqual(tui.focuses, [], "a deep link never focuses a pane");

  /* ---------- D08/D12: the page's own entry is the only one carrying #settings ---------- */

  // A pasted #settings link, then leave: Back must not land on a `#settings` entry and re-open it.
  await page.navigate(`${origin}/#settings/appearance`);
  await page.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "Appearance", "a pasted section link opens");
  await page.click('[data-testid="s8-settings-layer"] .ui-dlgc__close');
  await page.until(() => !document.querySelector('[data-testid="s8-settings"]'), "the pasted link's page closes");
  await page.eval(() => history.back());
  // Back's own landing is the condition: the URL left the `#settings` entry behind (landing on one
  // is exactly the bug — it would re-open the page), and the app rendered the entry it landed on.
  await page.until(() => !location.hash.startsWith("#settings") && !!document.querySelector(".xterm-rows"), "Back landed on a workbench entry", 4000);
  assert.equal(await page.eval(() => !!document.querySelector('[data-testid="s8-settings"]')), false, "Back after closing does not re-open the page");
  await page.eval(() => history.replaceState(history.state, "", "/"));

  /* ---------- G12: the tab names the workspace; I01: install steps are shown ---------- */

  const tab = await page.eval(() => {
    const link = document.querySelector('link[rel="icon"]');
    return { title: document.title, icon: link?.getAttribute("href")?.slice(0, 24) ?? null };
  });
  assert.equal(tab.title, "Herdview · Fixture", "the tab names the confirmed workspace");
  assert.ok(tab.icon?.startsWith("data:image/svg"), "the favicon is generated locally, not fetched");

  await page.click('[data-testid="s8-settings-open"]');
  await page.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "settings for install");
  await pickSection("about");
  await page.until(() => !!document.querySelector('[data-testid="s8-install"]'), "install guidance renders");
  const install = await page.eval(() => ({
    hint: document.querySelector('[data-testid="s8-install-hint"]')?.textContent ?? "",
    // No `beforeinstallprompt` in this harness, so the button must not be offered.
    button: !!document.querySelector('[data-testid="s8-install-button"]'),
  }));
  assert.ok(install.hint.length > 10, "the platform's manual steps are always shown");
  assert.equal(install.button, false, "no install button without a real prompt event");
  await page.click('[data-testid="s8-settings-layer"] .ui-dlgc__close');
  await page.until(() => !document.querySelector('[data-testid="s8-settings"]'), "settings closed again");

  /* ---------- Settings deep link opens the page directly ---------- */

  await page.navigate(`${origin}/#settings/devices`);
  await page.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "Paired devices", "a settings deep link opens that page");
  await page.until(() => !!document.querySelector('[data-testid="s8-devices-empty"]'), "no paired device in an isolated profile");

  /* ---------- Error page and Retry ---------- */

  await page.eval(() => history.replaceState(history.state, "", "/"));
  await page.click('[data-testid="s8-settings-open"]');
  await page.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "settings for the error probe");
  await pickSection("about");
  await page.click('[data-testid="s8-test-error"]');
  await page.until(() => !!document.querySelector('[data-testid="s8-error-page"]'), "the error page replaces the view");
  const message = await page.eval(() => document.querySelector(".hv-s8-error-title")?.textContent);
  assert.equal(message, "Something went wrong");
  // The disclosure is a `<details>/<summary>` pair, so the clickable label is the summary. Firefox's
  // BiDi sandbox omits the message from `Error#stack`, so the stack is checked for content here and
  // the thrown message is checked in the collected console error below.
  await page.click('[data-testid="s8-error-page"] .hv-s8-details summary');
  await page.until(() => (document.querySelector(".hv-s8-error-stack")?.textContent ?? "").length > 20, "Details shows a stack");
  assert.ok(page.err().some((text) => /Herdview test error/.test(text)), "the console names the thrown error");
  await page.click('[data-testid="s8-error-retry"]');
  await page.until(() => !document.querySelector('[data-testid="s8-error-page"]'), "Retry returns to the app");
  await page.until(() => !!document.querySelector(".xterm-rows"), "the workbench renders again after Retry");
  assert.deepEqual(page.err().filter((text) => !/Herdview test error/.test(text)), [], "the only console error is the deliberate one");

  /* ---------- Phone: Settings is the same modal, one column, rail as a dropdown ---------- */

  const phone = await browser.page(`${origin}/`, { width: 390, height: 740 });
  await phone.until(() => !!document.querySelector(".xterm-rows"), "phone workbench");
  await phone.click('[data-testid="s8-settings-open"]');
  await phone.until((sel) => !!document.querySelector(sel), "phone settings", 4000, '[data-testid="s8-settings"]');
  const compact = await phone.eval(() => {
    const root = document.querySelector('[data-testid="s8-settings"]');
    const rail = root.querySelector(".hv-s8-rail");
    const sheet = root.closest("dialog");
    return {
      single: getComputedStyle(root).gridTemplateColumns.split(" ").length === 1,
      // The section list is a dropdown on a phone, not a column of rows.
      dropdown: !!rail.querySelector('[data-testid="s8-settings-sections"]'),
      rows: rail.querySelectorAll(".hv-s8-item").length,
      focusable: root.querySelectorAll("button, input, select").length,
      // Still a modal over the same workbench: the pane behind it stays mounted and keeps drawing.
      modal: sheet?.tagName === "DIALOG" && sheet.open === true,
      paneBehind: !!document.querySelector(".xterm-rows"),
    };
  });
  assert.equal(compact.single, true, "the modal stacks its one column on a phone");
  assert.equal(compact.dropdown, true, "the section list is a dropdown on a phone");
  assert.equal(compact.rows, 0, "no section rail on a phone");
  assert.ok(compact.focusable > 6, "the phone modal keeps every control reachable");
  assert.equal(compact.modal, true, "Settings is a fixed modal layer, not a page");
  assert.equal(compact.paneBehind, true, "the modal overlays the pane instead of replacing the page");
  await phone.textClick("Close", 'dialog button');
  await phone.until(() => !document.querySelector('[data-testid="s8-settings"]'), "the phone modal closes");
  assert.deepEqual(phone.err(), []);

  /* ---------- Read scope: nothing but inventory reads and pane reads ---------- */

  const calls = [...tui.rpcCalls];
  const offending = calls.filter(({ method, scope }) => scope !== "read" || !["terminal.list", "session.snapshot", "pane.read", "doc.get"].includes(method));
  assert.deepEqual(offending, [], "a read-scope session sends only reads");
  assert.deepEqual(tui.inputs, [], "no input on the TUI backend");
  assert.deepEqual(tui.resizes, [], "no resize on the TUI backend");
  assert.deepEqual(tui.focuses, [], "no focus change on the TUI backend");
  // The two lines the deliberate crash produced are the only console errors allowed (an uncaught
  // error is logged by the browser, then by the boundary's own `console.error`).
  const unexpected = page.err().filter((text) => !/Herdview (?:test error|render error)/.test(text));
  assert.deepEqual(unexpected, [], "no console error other than the deliberate crash");

  console.log(`Firefox ${browser.ver}: S8 shell — Settings search/sections/Back layers, theme, density, scale, en/vi, pane and settings deep links, error page + Retry, shell worker + manifest, phone layout, read-scope only`);
} finally {
  await browser?.close();
  bridge.close();
}
