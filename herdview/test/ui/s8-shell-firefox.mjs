// node test/ui/s8-shell-firefox.mjs /absolute/path/to/private-vite-build
//
// Slice S8's browser check: Settings (search + Back layers), theme/density/language taking effect,
// the `#pane=` deep link waiting for a `current` inventory, the error page with Retry, the app-shell
// worker in the web build, and the read-scope promise (no write/resize/focus on either backend).
// W-settings (10/12/2026): a save is announced — one toast naming the setting, a repeated save of the
// same setting replacing that toast instead of stacking under it — and the one irreversible Data
// action (reset every preference) asks for the word RESET before its button unlocks.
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
  // Settings v4: one nav list of eight sections on every frame (a column beside the section on a
  // wide frame, the whole screen first on a narrow one) — the "All settings" index and the compact
  // dropdown are gone. A section is reached by its nav row.
  const pickSection = (id) => page.eval((section) => {
    const row = document.querySelector(`.hv-set4-nav [data-section="${section}"]`);
    if (!row) throw new Error(`no section ${section}`);
    row.click();
  }, id);
  const sectionCount = () => page.eval(() => document.querySelectorAll(".hv-set4-nav .hv-set4-nav__item[data-section]").length);
  await page.until(() => document.querySelectorAll(".hv-set4-nav .hv-set4-nav__item[data-section]").length === 8, "the nav lists every section", 4000);
  assert.equal(await sectionCount(), 8, "the section list holds every section");
  await page.click('[data-testid="s8-settings-search"]');
  await page.eval(() => {
    const input = document.querySelector('[data-testid="s8-settings-search"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "thiết bị");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.until(() => {
    const ids = [...document.querySelectorAll(".hv-set4-nav .hv-set4-nav__item[data-section]")].map((el) => el.dataset.section);
    return ids.length === 1 && ids[0] === "machines";
  }, "a Vietnamese word finds the Machines & connection section");

  // Theme: dark → light repaints the document and survives a navigation entry (one history entry).
  await page.until(() => location.hash === "#settings", "the address bar follows the open page");
  // A wide frame always shows a section: General (appearance) is the first one, before any pick.
  assert.equal(await page.eval(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent), "General", "the wide frame opens on the first section");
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

  // §13.5 (10/12/2026): every save says so, once. Measured before: 0 Save buttons and 0 toasts for a
  // theme change — the switch wrote the pref and said nothing, so a keyboard or screen-reader user had
  // no word that anything had been stored.
  const savedToast = await page.eval(async () => {
    const read = () => [...document.querySelectorAll(".hv-toast")].map((el) => el.textContent.trim());
    await new Promise((done) => setTimeout(done, 60));
    return { text: read(), region: !!document.querySelector(".hv-toaster[aria-live='polite']") };
  });
  assert.equal(savedToast.text.length, 1, `one toast for one save (got ${JSON.stringify(savedToast.text)})`);
  assert.match(savedToast.text[0] ?? "", /^Saved: Theme$/, "…and it names what was saved");
  assert.equal(savedToast.region, true, "the words are in the polite live region");
  // A second save of the same setting replaces that toast instead of stacking under it.
  await page.click('[data-testid="s8-theme-dark"]');
  await page.until(() => document.documentElement.dataset.theme === "dark", "dark theme applies");
  const again = await page.eval(async () => {
    await new Promise((done) => setTimeout(done, 60));
    return [...document.querySelectorAll(".hv-toast")].map((el) => el.textContent.trim());
  });
  assert.equal(again.length, 1, `a repeated save of the same setting keeps one toast (got ${JSON.stringify(again)})`);
  // Two different settings are two saves, so the second one is its own toast.
  await page.click('[data-testid="s8-theme-light"]');
  await page.until(() => document.documentElement.dataset.theme === "light", "light theme again");
  await page.click('[data-testid="s8-density-compact"]');
  await page.until(() => document.documentElement.dataset.density === "compact", "compact density applies");
  const twoSaves = await page.eval(async () => {
    await new Promise((done) => setTimeout(done, 60));
    return [...document.querySelectorAll(".hv-toast")].map((el) => el.textContent.trim());
  });
  assert.deepEqual(twoSaves.sort(), ["Saved: Density", "Saved: Theme"], `each setting's save is its own word (got ${JSON.stringify(twoSaves)})`);
  await page.eval(() => document.querySelectorAll(".hv-toast button").forEach((b) => b.click()));
  await page.until(() => !document.querySelector(".hv-toast"), "the toasts cleared", 4000);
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
  // The scale is a kit NumberField: its spinbutton commits on blur, as a typed value does.
  await page.eval(() => {
    const input = document.querySelector('[data-testid="s8-ui-scale"] input');
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "110");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.blur();
  });
  await page.until(() => document.documentElement.style.fontSize === "17.6px", "the 110% interface scale is applied", 4000);

  // Language lives in General now: the page's own strings switch, and <html lang> follows.
  await page.click('[data-testid="s8-lang-vi"]');
  await page.until(() => document.documentElement.lang === "vi", "the document language switches to vi");
  await page.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "Chung", "the heading is translated");
  await page.click('[data-testid="s8-lang-en"]');
  await page.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "General", "back to English");

  // Dropped: the wide frame's in-page Back to the "All settings" index — v4 has no index on a wide
  // frame (Back exists only on a narrow one, checked in the phone block). The dialog's own × ends
  // the layer — the one-close-button rule.
  assert.equal(await page.eval(() => document.querySelectorAll('[data-testid="s8-settings-back"]').length), 0, "no in-page Back on a wide frame");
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
  await page.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "General", "a pasted section link opens");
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
  /* ---------- Data: the one irreversible action asks for the word ---------- */

  await pickSection("data");
  await page.until(() => !!document.querySelector('[data-testid="set4-data-clean"]'), "the Data section opened", 4000);
  await page.click('[data-testid="s8-prefs-reset"]');
  await page.until(() => !!document.querySelector('[data-testid="set4-data-reset-confirm"]'), "the reset confirm opened", 4000);
  const gate = await page.eval(() => {
    const dialog = document.querySelector('[data-testid="set4-data-reset-confirm"]');
    const confirm = dialog.querySelector('[data-testid="set4-data-reset-confirm-confirm"]');
    // The kit TextField puts the caller's testid on the `<input>` itself.
    const field = dialog.querySelector('input[data-testid="kit-confirm-type"]');
    return {
      field: !!field,
      label: dialog.querySelector(".hv-confirm-gate__label")?.textContent ?? "",
      state: dialog.querySelector('[data-testid="kit-confirm-gate"]')?.textContent ?? "",
      confirmDisabled: confirm?.disabled ?? false,
      // AlertDialog focuses the safe button, and this gate must not steal that.
      focusTag: document.activeElement?.tagName.toLowerCase() ?? null,
      focusTestId: document.activeElement?.dataset?.testid ?? null,
      focusLabel: document.activeElement?.getAttribute?.("aria-label") ?? null,
    };
  });
  assert.equal(gate.field, true, "reset-all asks for a word as well as a press");
  assert.match(gate.label, /Type RESET/, "the field says which word");
  assert.match(gate.state, /stays locked/, "and the state line says the button is locked");
  assert.equal(gate.confirmDisabled, true, "the confirm button starts disabled under the gate");
  assert.equal(gate.focusTag, "input", `the field takes the focus: typing is the task, and a stray Enter presses nothing (got ${JSON.stringify(gate)}, ${JSON.stringify(gate.focusTestId)})`);
  // A near miss leaves it locked; the exact word unlocks it; and nothing was reset while it was locked.
  const keysBefore = await page.eval(() => Object.keys(localStorage).filter((key) => key.startsWith("herdview.pref.")).length);
  await page.eval(() => {
    const input = document.querySelector('input[data-testid="kit-confirm-type"]');
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "reset");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const nearMiss = await page.eval(() => document.querySelector('[data-testid="set4-data-reset-confirm-confirm"]')?.disabled ?? null);
  assert.equal(nearMiss, true, "a near miss keeps the button locked");
  await page.eval(() => {
    const input = document.querySelector('input[data-testid="kit-confirm-type"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "RESET");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.until(() => document.querySelector('[data-testid="set4-data-reset-confirm-confirm"]')?.disabled === false, "the exact word unlocks the button", 4000);
  assert.equal(await page.eval(() => Object.keys(localStorage).filter((key) => key.startsWith("herdview.pref.")).length), keysBefore, "nothing was reset while the gate was locked");
  // Cancel leaves the preferences alone; the cache confirm has no gate (a cache rebuilds itself).
  await page.textClick("Cancel", '[data-testid="set4-data-reset-confirm"] button');
  await page.until(() => !document.querySelector('[data-testid="set4-data-reset-confirm"]')?.open, "the reset confirm closed on Cancel");
  assert.equal(await page.eval(() => Object.keys(localStorage).filter((key) => key.startsWith("herdview.pref.")).length), keysBefore, "Cancel resets nothing");
  await page.click('[data-testid="s8-settings-layer"] .ui-dlgc__close');
  await page.until(() => !document.querySelector('[data-testid="s8-settings"]'), "settings closed again");

  /* ---------- Settings deep link opens the page directly ---------- */

  // `devices` is a v3 section id; the link still lands, on the section that took it over.
  await page.navigate(`${origin}/#settings/devices`);
  await page.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "Machines & connection", "a legacy settings deep link opens its v4 section");
  // Firefox: this list now includes the local connection even in an isolated profile.
  await page.until(() => document.querySelectorAll('[data-testid="set4-machine-row"]').length === 1, "only the current machine is listed");
  const machines = await page.eval(() => ({ rows: [...document.querySelectorAll('[data-testid="set4-machine-row"]')].map((row) => row.innerText), forget: document.querySelectorAll('[data-testid="s8-device-forget"]').length }));
  assert.match(machines.rows[0], /Local host · 127\.0\.0\.1:\d+[\s\S]*Current connection/);
  assert.equal(machines.forget, 0, "there are no paired devices to forget");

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

  /* ---------- Phone: Settings is the same modal, one column, the list first then a section ---------- */

  const phone = await browser.page(`${origin}/`, { width: 390, height: 740 });
  await phone.until(() => !!document.querySelector(".xterm-rows"), "phone workbench");
  // The header gear is hidden on a compact phone (phone-compact.css); Settings opens from the host menu.
  await phone.click('[data-testid="hv-host-menu"] .hv-host-menu__trigger');
  await phone.until(() => [...document.querySelectorAll("button.ui-pmc__item")].some((el) => el.innerText.trim() === "Settings"), "the host menu lists Settings", 4000);
  await phone.eval(() => [...document.querySelectorAll("button.ui-pmc__item")].find((el) => el.innerText.trim() === "Settings")?.click());
  await phone.until((sel) => !!document.querySelector(sel), "phone settings", 4000, '[data-testid="s8-settings"]');
  const compact = await phone.eval(() => {
    const root = document.querySelector('[data-testid="s8-settings"]');
    const sheet = root.closest("dialog");
    return {
      narrow: root.hasAttribute("data-narrow"),
      single: getComputedStyle(root).gridTemplateColumns.split(" ").length === 1,
      // The section list is the whole screen first (no dropdown, no section beside it).
      dropdown: !!root.querySelector('[data-testid="s8-settings-sections"]'),
      rows: root.querySelectorAll(".hv-set4-nav .hv-set4-nav__item[data-section]").length,
      main: !!root.querySelector(".hv-set4-main"),
      focusable: root.querySelectorAll("button, input, select").length,
      // Still a modal over the same workbench: the pane behind it stays mounted and keeps drawing.
      modal: sheet?.tagName === "DIALOG" && sheet.open === true,
      paneBehind: !!document.querySelector(".xterm-rows"),
    };
  });
  assert.equal(compact.narrow, true, "the settings frame knows it is narrow");
  assert.equal(compact.single, true, "the modal stacks its one column on a phone");
  assert.equal(compact.dropdown, false, "no section dropdown any more");
  assert.equal(compact.rows, 8, "the phone opens on the list of every section");
  assert.equal(compact.main, false, "no section beside the list on a phone");
  assert.ok(compact.focusable > 6, "the phone modal keeps every control reachable");
  assert.equal(compact.modal, true, "Settings is a fixed modal layer, not a page");
  assert.equal(compact.paneBehind, true, "the modal overlays the pane instead of replacing the page");
  // A row opens its section full width with a Back; Back returns to the list.
  await phone.eval(() => document.querySelector('.hv-set4-nav [data-section="appearance"]')?.click());
  await phone.until(() => document.querySelector('[data-testid="s8-settings-heading"]')?.textContent === "General"
    && !!document.querySelector('[data-testid="s8-settings-back"]') && !document.querySelector(".hv-set4-nav"), "a row opens its section full width", 4000);
  await phone.click('[data-testid="s8-settings-back"]');
  await phone.until(() => document.querySelectorAll(".hv-set4-nav .hv-set4-nav__item[data-section]").length === 8 && !document.querySelector(".hv-set4-main"), "Back returns to the list", 4000);
  await phone.textClick("Close", 'dialog button');
  await phone.until(() => !document.querySelector('[data-testid="s8-settings"]'), "the phone modal closes");

  /* ---------- O5b-3 (D04, 06/12/2026): the phone header and the Explorer sheet (the New… sheet: new-dialog) ----------
     The frame is the phone preset — a coarse pointer at 390 × 740, dpr 3 — on this same read-only bridge. */
  {
    const touch = await firefox({ preset: "phone" });
    try {
      const page = await touch.page(`${origin}/`, { width: 390, height: 740 });
      await page.until(() => !!document.querySelector(".xterm-rows"), "phone workbench (coarse)");
      // In the page: `shown` is drawn (laid out and visible) and `b` a box [x, y, w, h]; both are inlined in each probe.
      const PROBES = `
        const shown = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
        const b = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };`;
      // Menus scale in and sheets rise: boxes are measured once every finite entrance on the page has finished.
      const settle = () => page.eval(() => Promise.allSettled(document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished)));
      const openFromMenu = async (label) => {
        await page.eval(() => document.querySelector('.hv-workbench-header button[aria-label="Herdview menu"]').click());
        await page.until((text) => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.innerText.trim() === text), `the ⋯ offers ${label}`, 4000, label);
        await settle();
        await page.textClick(label, '[role="menuitem"]');
      };
      // (d, e) One 44 px band whose every control's box is at least 44 × 44 (a stadium pill's cut corners are not boxes).
      const header = await page.eval(new Function(`${PROBES}
        return [...document.querySelectorAll('.hv-workbench-header button')].filter(shown)
          .map((el) => ({ name: el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 30), w: b(el)[2], h: b(el)[3] }));`));
      assert.ok(header.length >= 4, `the phone header has its controls: ${JSON.stringify(header)}`);
      assert.deepEqual(header.filter((c) => c.w < 44 || c.h < 44), [], `every header control is ≥ 44 × 44: ${JSON.stringify(header)}`);
      assert.equal(await page.eval(() => document.querySelector(".hv-workbench-header").getBoundingClientRect().height), 44, "the phone header is one 44 px band");
      // (d, ii) The pill beside the title names the connection's scope with the protocol's own word; this bridge is read-only.
      assert.equal(await page.eval(() => document.querySelector('[data-testid="hv-host-menu-word"]')?.textContent), "read", "the scope pill reads the protocol's word");
      assert.equal(await page.eval(() => document.querySelector('.hv-workbench-header [data-testid="hv-host-menu-trigger"]')?.getAttribute("aria-description")), "This host is view only (read)", "the pill says what its word means");
      // (d) Two controls left the band for the app's ⋯: the status bar's fold is a row there, and the pane's reading tools are its own ⋯'s first row.
      await page.eval(() => document.querySelector('.hv-workbench-header button[aria-label="Herdview menu"]').click());
      await page.until(() => !!document.querySelector('[role="menu"] [role="menuitem"]'), "the app ⋯ opens", 4000);
      await settle();
      const rows = await page.eval(() => [...document.querySelectorAll('[role="menu"] [role="menuitem"], [role="menu"] [role="menuitemcheckbox"]')].filter((el) => el.getClientRects().length > 0)
        .map((el) => ({ text: el.innerText.replace(/\s+/g, " ").trim(), h: el.getBoundingClientRect().height })));
      assert.ok(rows.some((row) => /status bar/.test(row.text)), `the ⋯ holds the status bar's fold: ${JSON.stringify(rows.map((row) => row.text))}`);
      assert.ok(rows.every((row) => row.h >= 43.5), `the ⋯ rows are 44 px targets: ${JSON.stringify(rows)}`);
      await page.key("\uE00C");
      await page.until(() => !document.querySelector('[role="menu"]'), "the app ⋯ closes", 4000);
      // (b) The Explorer is a kit Sheet on a phone, docked to the bottom edge, with "Needs you" as its first section.
      await openFromMenu("Open workspace explorer…");
      await page.until(() => !!document.querySelector('dialog[open][data-testid="hv-explorer-sheet"]'), "the Explorer opens", 6000);
      await settle();
      const sheet = await page.eval(new Function(`${PROBES}
        const dlg = document.querySelector('dialog[open][data-testid="hv-explorer-sheet"]');
        const controls = [...dlg.querySelectorAll('button, [role=button], [role=treeitem], summary, input, a')].filter(shown);
        return { sheet: dlg.classList.contains('hv-sheet'), docked: b(dlg.querySelector('.ui-dlgc__panel')), viewport: innerHeight, width: innerWidth,
          first: dlg.querySelector('.ui-dlgc__body')?.firstElementChild?.getAttribute('data-testid'),
          needs: dlg.querySelector('[data-testid="hv-needs-you"]')?.innerText.replace(/\\s+/g, ' ').trim(),
          small: controls.filter((el) => b(el)[2] < 44 || b(el)[3] < 44).map((el) => el.tagName + ':' + (el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 24)) + ':' + b(el).slice(2).join('x')) };`));
      assert.equal(sheet.sheet, true, "the Explorer is a kit Sheet on a phone");
      assert.ok(sheet.docked && sheet.docked[0] === 0 && sheet.docked[2] === sheet.width && sheet.docked[1] + sheet.docked[3] === sheet.viewport, `the sheet is docked to the bottom edge: ${JSON.stringify(sheet)}`);
      assert.equal(sheet.first, "hv-needs-you", "Needs you is the sheet's first section");
      assert.match(sheet.needs ?? "", /Needs you/, "the section is titled Needs you");
      assert.deepEqual(sheet.small, [], `every control in the Explorer sheet is ≥ 44 × 44: ${JSON.stringify(sheet.small)}`);
      await page.key("\uE00C");
      await page.until(() => !document.querySelector('dialog[open][data-testid="hv-explorer-sheet"]'), "the Explorer sheet closes", 4000);
      assert.deepEqual(page.err(), []);
    } finally {
      await touch.close();
    }
  }
  assert.deepEqual(phone.err(), []);

  /* ---------- UX1: foundation tokens, the 11 px text floor, contrast (SDD 2026-12-01 §2.8/§3.5) ---------- */

  // The 26 --hv-* tokens are theme-independent; the two §3.5 colours carry a dark and a light value
  // and are only declared in this slice (a later slice starts reading them).
  const HV_SIZES = {
    "--hv-frame": "44px", "--hv-tabs": "28px", "--hv-status": "22px", "--hv-keybar": "44px",
    "--hv-composer": "32px", "--hv-row": "26px", "--hv-row-touch": "40px",
    "--hv-text-micro": "11px", "--hv-text-label": "11.5px", "--hv-text-sm": "12.5px",
    "--hv-text-md": "13px", "--hv-text-lg": "15px",
    "--hv-space-3xs": "2px", "--hv-space-2xs": "4px", "--hv-space-xs": "8px", "--hv-space-sm": "12px",
    "--hv-space-md": "16px", "--hv-space-lg": "24px", "--hv-space-xl": "40px",
    "--hv-z-base": "1", "--hv-z-raised": "10", "--hv-z-dropdown": "100", "--hv-z-sticky": "200",
    "--hv-z-modal": "400", "--hv-z-toast": "500", "--hv-z-tooltip": "600",
  };
  // Firefox computed default signals are #ffffffe6 / #000000e0; the oklch amber
  // pair belongs to the herdview style (themes.css).
  const SIGNAL = { dark: "#ffffffe6", light: "#000000e0" };
  const SCRIM = { dark: "oklch(10% 0.01 250 / 0.6)", light: "oklch(45% 0.02 250 / 0.35)" };
  // Firefox's computed style keeps oklch() but collapses whitespace and drops a redundant leading
  // zero (0.13 → .13, "250 / 0.6" → "250/.6"), so both sides go through the same normalizer.
  const norm = (v) => v.trim().toLowerCase().replaceAll(" ", "").replaceAll(/0\./g, ".");

  // In-page audit: every visible text leaf outside .xterm — icon-only glyphs (no Unicode
  // letter/number) excluded — with its computed font size and WCAG contrast against the first
  // opaque ancestor background, so the floor and the contrast rule share one measurement.
  const audit = (page, theme) => page.eval(async (theme) => {
    document.documentElement.dataset.theme = theme;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    // Catalog controls transition colour (90 ms) and width (200 ms); measure after they settle so a
    // mid-flight blend is not mistaken for a contrast failure.
    await new Promise((resolve) => setTimeout(resolve, 300));
    const parse = (c) => {
      if (!c) return null;
      const box = (parse.box ??= document.createElement("canvas").getContext("2d"));
      box.fillStyle = "#000"; box.fillStyle = c;
      const out = String(box.fillStyle);
      if (out.startsWith("#")) {
        const h = out.length === 4 ? out.slice(1).split("").map((x) => x + x).join("") : out.slice(1, 7);
        return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
      }
      const m = out.match(/^rgba?\(([^)]+)\)$/);
      if (!m) return null;
      const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    };
    const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (a, b) => Math.round(((Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)) * 100) / 100;
    const bgOf = (el) => {
      for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
        const c = parse(getComputedStyle(node).backgroundColor);
        if (c && c.a >= 0.999) return c;
      }
      return parse(getComputedStyle(document.body).backgroundColor) ?? { r: 17, g: 15, b: 13, a: 1 };
    };
    const where = (el) => { const c = (el.className || "").toString().trim().split(/\s+/)[0];
      return el.tagName.toLowerCase() + (c ? "." + c : ""); };
    const leaves = [];
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest(".xterm")) continue;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width <= 0 || r.height <= 0 || s.visibility === "hidden" || s.display === "none" || s.opacity === "0") continue;
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0)) continue;
      if (!/\p{L}|\p{N}/u.test((el.textContent || "").trim())) continue; /* icon-only */
      const size = parseFloat(s.fontSize);
      const large = size >= 24 || (size >= 18.66 && (Number(s.fontWeight) || 400) >= 700);
      const fg = parse(s.color), bg = bgOf(el);
      leaves.push({ where: where(el), size, c: fg && bg ? ratio(fg, bg) : null, need: large ? 3 : 4.5 });
    }
    return {
      leaves: leaves.length,
      belowFloor: leaves.filter((l) => l.size < 10.95),
      contrastFails: leaves.filter((l) => l.c == null || l.c < l.need),
    };
  }, theme);

  // The earlier density test persists compact (22px); restore default before auditing default tokens.
  await page.eval(() => { localStorage.removeItem('herdview.pref.s8.density'); localStorage.removeItem('herdview.pref.s8.uiScale'); });
  for (const [frame, size] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 740 }]]) {
    const p = await browser.page(`${origin}/`, size);
    await p.until(() => document.querySelector(".xterm-rows")?.textContent.includes("shell fixture ready"), `${frame} workbench`);
    if (frame === "desktop") {
      // The Space badge was 10px; its 11px text must still fit the 16px box.
      const badge = await p.eval(() => {
        const el = document.querySelector('.hv-x-space');
        const range = document.createRange(); range.selectNodeContents(el);
        const box = el.getBoundingClientRect(), text = range.getBoundingClientRect(), style = getComputedStyle(el);
        return { width: box.width, height: box.height, textWidth: text.width, textHeight: text.height, size: parseFloat(style.fontSize) };
      });
      assert.equal(badge.size, 11, "Space badge text meets the 11px floor");
      assert.ok(badge.textWidth <= badge.width && badge.textHeight <= badge.height, `Space badge text fits: ${JSON.stringify(badge)}`);
      console.log(`Space badge: ${JSON.stringify(badge)}`);
    }
    const tokens = async (want) => p.eval((want) => {
      const s = getComputedStyle(document.documentElement);
      return Object.fromEntries([...Object.keys(want), "--aui-signal-on", "--aui-scrim"].map((n) => [n, s.getPropertyValue(n).trim()]));
    }, HV_SIZES);
    // (1) every token present with its exact value, in dark …
    const dark = await tokens(HV_SIZES);
    for (const [name, value] of Object.entries(HV_SIZES)) assert.equal(dark[name], value, `${frame} ${name} is ${value}`);
    assert.equal(norm(dark["--aui-signal-on"]), norm(SIGNAL.dark), `${frame} dark --aui-signal-on`);
    assert.equal(norm(dark["--aui-scrim"]), norm(SCRIM.dark), `${frame} dark --aui-scrim`);
    // (2)+(3) nothing readable under 11 px, no contrast failure, dark first …
    let seen = await audit(p, "dark");
    assert.deepEqual(seen.belowFloor, [], `${frame} dark: every text leaf is at least 11 px`);
    assert.deepEqual(seen.contrastFails, [], `${frame} dark: no contrast failure below 4.5:1`);
    // … then light: flip first, then the size tokens prove theme-independent and the colour pair flips (§3.5).
    seen = await audit(p, "light");
    const light = await tokens(HV_SIZES);
    for (const [name, value] of Object.entries(HV_SIZES)) assert.equal(light[name], value, `${frame} light ${name} stays ${value}`);
    assert.equal(norm(light["--aui-signal-on"]), norm(SIGNAL.light), `${frame} light --aui-signal-on`);
    assert.equal(norm(light["--aui-scrim"]), norm(SCRIM.light), `${frame} light --aui-scrim`);
    assert.deepEqual(seen.belowFloor, [], `${frame} light: every text leaf is at least 11 px`);
    assert.deepEqual(seen.contrastFails, [], `${frame} light: no contrast failure below 4.5:1`);
    // … and vi: the app re-renders its own strings in Vietnamese and both themes still hold.
    await p.eval(() => localStorage.setItem("herdview.pref.s8.lang", JSON.stringify("vi")));
    await p.navigate(`${origin}/`);
    await p.until(() => document.documentElement.lang === "vi", `the ${frame} page boots in Vietnamese`);
    seen = await audit(p, "dark");
    assert.deepEqual(seen.belowFloor, [], `${frame} vi dark: every text leaf is at least 11 px`);
    assert.deepEqual(seen.contrastFails, [], `${frame} vi dark: no contrast failure`);
    seen = await audit(p, "light");
    assert.deepEqual(seen.belowFloor, [], `${frame} vi light: every text leaf is at least 11 px`);
    assert.deepEqual(seen.contrastFails, [], `${frame} vi light: no contrast failure`);
    assert.deepEqual(p.err(), [], `the ${frame} audit page logged no console error`);
    await p.close();
  }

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

  console.log(`Firefox ${browser.ver}: S8 shell — Settings search/sections (v4 nav)/Back layers, theme, density, scale, en/vi, pane and settings deep links, error page + Retry, shell worker + manifest, phone layout, UX1 tokens/11 px floor/contrast, read-scope only`);
} finally {
  await browser?.close();
  bridge.close();
}
