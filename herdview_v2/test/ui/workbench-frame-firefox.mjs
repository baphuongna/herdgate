// Matrix row `workbench` (Q6, frozen frame) + Ticket 06 verification:
// v1 (the signed-off Vite build) and v2 side by side on the same fake hc backend at 390x844 (coarse pointer)
// and 1440x900 (fine pointer).
// Run via `npm run verify -- --out <dir> --only workbench-frame` (auto-builds v1 once `herdview/node_modules`
// exists via `npm ci` in `herdview/`), or directly:
//   FIREFOX_BIN=... node test/ui/workbench-frame-firefox.mjs <v1 dist dir>
// Compared, per viewport:
//   - against v1: xterm font family, size, weight, line-height (and letter-spacing when fitted grids match), cell height,
//     and at 390x844 coarse the phone key row's labels, order, 44x44 cell, 18px pill inset (13px top/bottom), 0.7rem text, and 4px gap;
//   - on v2 (owner-approved 2026-12-12 `--aui-term-*` palette tokens in attach.ts / find.ts): xterm foreground (`.xterm-rows`),
//     painted background (`.xterm-scrollable-element`), and ANSI yellow (`.xterm-fg-3`) match v2's `--aui-term-fg`,
//     `--aui-term-bg`, and `--aui-term-yellow` tokens in dark, light, and Theme=System (under OS light) without remounting xterm (`data-mount`).
// Shots go to docs/specs/2026-12-12-herdview-v2-kit-first/tickets/06-shots/.
import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { firefox } from "./firefox.mjs";
import { startApp } from "../helpers.ts";

const herdviewRoot = fileURLToPath(new URL("../../../herdview", import.meta.url));
const v1NodeModules = join(herdviewRoot, "node_modules");
if (!existsSync(join(v1NodeModules, "ws"))) {
  console.error(`workbench-frame needs v1 dependencies: run \`npm ci\` in herdview/ (missing ${v1NodeModules})`);
  process.exit(1);
}

const v1Dist = process.argv[2] ? resolve(process.argv[2]) : join(herdviewRoot, "dist");
if (!existsSync(join(v1Dist, "index.html"))) {
  console.error(
    `workbench-frame needs a v1 build at ${v1Dist}: run \`npm run build\` in herdview/, pass <v1 dist dir>, or run via \`npm run verify -- --out <dir> --only workbench-frame\``,
  );
  process.exit(1);
}

const [{ HerdviewCore: V1Core }, { createBridge: v1Bridge }, { FakeBackend: V1Fake }] = await Promise.all([
  import("../../../herdview/adapter/core.ts"),
  import("../../../herdview/server/bridge.ts"),
  import("../../../herdview/test/helpers.ts"),
]);

const vendor = join(herdviewRoot, "vendor");
const SHOTS = new URL("../../../docs/specs/2026-12-12-herdview-v2-kit-first/tickets/06-shots/", import.meta.url);
const SHOTS_10 = new URL("../../../docs/specs/2026-12-12-herdview-v2-kit-first/tickets/10-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
mkdirSync(SHOTS_10, { recursive: true });
const LINES = Array.from({ length: 30 }, (_, i) => `${String(i + 1).padStart(3, "0")} frame fixture line \x1b[33myellow\x1b[0m ${"abcdef ".repeat(8)}`);
const PAINT = new TextEncoder().encode(`\x1b[?2004h${LINES.join("\r\n")}\r\n$ `);
const listing = { terminals: [{ address: "t1" }] };

async function measure(page) {
  return page.eval(() => {
    const css = (el, names) => Object.fromEntries(names.map((name) => [name, getComputedStyle(el).getPropertyValue(name)]));
    const resolveColor = (value) => {
      if (!value) return null;
      const probe = document.createElement("span");
      probe.style.color = value;
      document.body.appendChild(probe);
      const out = getComputedStyle(probe).color;
      probe.remove();
      return out;
    };
    const rootStyle = getComputedStyle(document.documentElement);
    const rows = document.querySelector(".xterm-rows");
    const screen = document.querySelector(".xterm-screen");
    const scrollable = document.querySelector(".xterm-scrollable-element") ?? document.querySelector(".xterm-viewport");
    const yellowSpan = rows.querySelector(".xterm-fg-3");
    const keys = [...document.querySelectorAll('[data-testid="keybar"] .hv-key, [data-testid="workbench-key-row"] [data-testid="workbench-key"]')].filter((el) => el.getClientRects().length);
    const text = (el) => el.textContent.trim();
    const firstRow = rows.firstElementChild.getBoundingClientRect();
    const firstKeyStyle = keys.length ? getComputedStyle(keys[0], "::before") : null;
    const bottomBar = document.querySelector('.hv-keyrow, [data-testid="workbench-phone-bar"]');
    return {
      dataTheme: document.documentElement.dataset.theme ?? null,
      prefersDark: window.matchMedia("(prefers-color-scheme: dark)").matches,
      typography: css(rows, ["font-family", "font-size", "font-weight", "letter-spacing", "line-height"]),
      palette: {
        foreground: getComputedStyle(rows).color,
        background: getComputedStyle(scrollable).backgroundColor,
        yellow: yellowSpan ? getComputedStyle(yellowSpan).color : null,
      },
      tokens: {
        foreground: resolveColor(rootStyle.getPropertyValue("--aui-term-fg").trim()),
        background: resolveColor(rootStyle.getPropertyValue("--aui-term-bg").trim()),
        yellow: resolveColor(rootStyle.getPropertyValue("--aui-term-yellow").trim()),
      },
      mountCount: document.querySelector('[data-testid="workbench-pane-terminal"]')?.dataset.mount ?? null,
      cellHeight: Math.round(firstRow.height * 100) / 100,
      rows: rows.children.length,
      bottomRowHeight: bottomBar ? Math.round(bottomBar.getBoundingClientRect().height * 100) / 100 : null,
      grid: { width: Math.round(screen.getBoundingClientRect().width), height: Math.round(screen.getBoundingClientRect().height) },
      keyLabels: keys.map(text),
      rootFont: getComputedStyle(document.documentElement).fontSize,
      keyTypography: keys.length ? {
        ...css(keys[0], ["font-family", "font-size", "font-weight", "border-radius", "padding-left", "border-top-width", "background-color", "color", "border-top-color"]),
        box: [Math.round(keys[0].getBoundingClientRect().width * 100) / 100, Math.round(keys[0].getBoundingClientRect().height * 100) / 100],
        pillInsets: [firstKeyStyle.top, firstKeyStyle.bottom],
        face: [firstKeyStyle.top, firstKeyStyle.bottom, firstKeyStyle.borderTopWidth, firstKeyStyle.borderTopLeftRadius, firstKeyStyle.backgroundColor, firstKeyStyle.borderTopColor].join(" "),
        gap: keys.length > 1 ? Math.round((keys[1].getBoundingClientRect().left - keys[0].getBoundingClientRect().right) * 100) / 100 : null,
      } : null,
    };
  });
}

async function capture(label, url, viewport, pointer, fresh, paint, checkLight = false) {
  const browser = await firefox({ pointer });
  try {
    const page = await browser.page(url, viewport, { dpr: 1, ...(fresh ? { firstRun: true } : {}) });
    await page.until(() => !!document.querySelector(".xterm-rows"), `${label} terminal mounted`, 15000);
    await paint();
    await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("frame fixture line"), `${label} painted`, 10000);
    if (pointer === "coarse") {
      await page.until(
        () => document.querySelectorAll('[data-testid="keybar"] .hv-key, [data-testid="workbench-key-row"] [data-testid="workbench-key"]').length > 0,
        `${label} phone key row mounted`,
        6000,
      );
    }
    await delay(1200);
    const numbers = await measure(page);
    const darkPng = await page.screenshot();
    writeFileSync(new URL(`frame-${label}-${viewport.width}-dark.png`, SHOTS), darkPng);
    if (viewport.width === 390) writeFileSync(new URL(`frame-${label}-${viewport.width}-dark.png`, SHOTS_10), darkPng);
    if (checkLight) {
      await page.eval(() => { document.documentElement.dataset.theme = "light"; });
      await delay(250);
      numbers.light = await measure(page);
      const lightPng = await page.screenshot();
      if (label === "v2") writeFileSync(new URL(`frame-${label}-${viewport.width}-light.png`, SHOTS), lightPng);
      if (viewport.width === 390) writeFileSync(new URL(`frame-${label}-${viewport.width}-light.png`, SHOTS_10), lightPng);
    }
    return numbers;
  } finally { await browser.close(); }
}

async function checkSystemTheme(url, pushV2, openCount) {
  const browser = await firefox({ pointer: "fine", colorScheme: "light" });
  try {
    const page = await browser.page(url, { width: 1440, height: 900 }, { dpr: 1 });
    // Set Theme preference to System, then reload so lang-boot + watchChrome resolve OS light before paint.
    await page.eval(() => { localStorage.setItem("herdview.pref.s8.theme", JSON.stringify("system")); });
    const beforeReload = openCount();
    await page.navigate(url);
    await page.until(() => !!document.querySelector(".xterm-rows"), "v2 system-light terminal mounted", 15000);
    await pushV2(beforeReload);
    await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("frame fixture line"), "v2 system-light painted", 10000);
    await delay(500);
    const systemLight = await measure(page);
    assert.equal(systemLight.prefersDark, false, "Firefox colorScheme=light reports prefers-color-scheme: light");
    assert.equal(systemLight.dataTheme, "light", "Theme=System resolves to light under OS light");
    for (const slot of ["foreground", "background", "yellow"]) {
      assert.equal(systemLight.palette[slot], systemLight.tokens[slot], `Theme=System light ${slot} matches --aui-term-* token`);
    }
    writeFileSync(new URL("frame-v2-system-light-1440.png", SHOTS), await page.screenshot());

    // Switch via Preferences user menu to Dark and back to System without remounting xterm.
    await page.eval(() => { document.querySelector(".ui-as-user")?.click(); });
    await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => /Appearance|Giao diện/i.test(el.textContent ?? "")), "user menu open", 4000);
    await page.eval(() => {
      const item = [...document.querySelectorAll('[role="menuitem"]')].find((el) => /Appearance|Giao diện/i.test(el.textContent ?? ""));
      item?.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
      item?.click();
    });
    await page.until(() => [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].some((el) => /^Dark$|^Tối$/i.test(el.textContent?.trim() ?? "")), "theme submenu open", 4000);
    await page.eval(() => {
      const item = [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].find((el) => /^Dark$|^Tối$/i.test(el.textContent?.trim() ?? ""));
      item?.click();
    });
    await page.until(() => document.documentElement.dataset.theme === "dark", "switched to dark", 4000);
    await delay(250);
    const explicitDark = await measure(page);
    assert.equal(explicitDark.mountCount, systemLight.mountCount, "xterm not remounted switching System -> Dark");
    for (const slot of ["foreground", "background", "yellow"]) {
      assert.equal(explicitDark.palette[slot], explicitDark.tokens[slot], `explicit Dark ${slot} matches --aui-term-* token`);
    }

    // Switch back to System: watchChrome + followTerminalTheme restore OS light palette without remount.
    await page.eval(() => { document.querySelector(".ui-as-user")?.click(); });
    await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => /Appearance|Giao diện/i.test(el.textContent ?? "")), "user menu open again", 4000);
    await page.eval(() => {
      const item = [...document.querySelectorAll('[role="menuitem"]')].find((el) => /Appearance|Giao diện/i.test(el.textContent ?? ""));
      item?.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
      item?.click();
    });
    await page.until(() => [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].some((el) => /^System$|^Theo hệ thống$/i.test(el.textContent?.trim() ?? "")), "theme submenu open again", 4000);
    await page.eval(() => {
      const item = [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].find((el) => /^System$|^Theo hệ thống$/i.test(el.textContent?.trim() ?? ""));
      item?.click();
    });
    await page.until(() => document.documentElement.dataset.theme === "light", "switched back to System (light)", 4000);
    await delay(250);
    const backToSystem = await measure(page);
    assert.equal(backToSystem.mountCount, systemLight.mountCount, "xterm not remounted switching Dark -> System");
    for (const slot of ["foreground", "background", "yellow"]) {
      assert.equal(backToSystem.palette[slot], backToSystem.tokens[slot], `System restored light ${slot} matches --aui-term-* token`);
    }
    console.log("Theme=System (OS light) palette check ok (mountCount stayed " + systemLight.mountCount + ")");
  } finally { await browser.close(); }
}

const bridge = (() => {
  const hc = new V1Fake("hc");
  hc.rpcResult = listing;
  const created = v1Bridge({ core: new V1Core({ backends: [hc] }), dist: v1Dist, vendor, scope: "act", token: null, loopback: true });
  created.server.listen(0, "127.0.0.1");
  return { hc, server: created.server, close: () => created.close() };
})();
await once(bridge.server, "listening");
const v2 = await startApp({ fixture: "fake", seed: (backend) => { backend.rpcHandler = (method) => (method === "terminal.list" ? listing : null); } });
const pushV1 = async (after = 0) => { for (const end = Date.now() + 8000; bridge.hc.attachOpens.length <= after && Date.now() < end;) await delay(50); const open = bridge.hc.attachOpens.at(-1); bridge.hc.streamOf(open.device, open.params.terminal)?.push(PAINT); };
const pushV2 = async (after = 0) => { for (const end = Date.now() + 8000; v2.hc.attachOpens.length <= after && Date.now() < end;) await delay(50); const open = v2.hc.attachOpens.at(-1); v2.hc.streamOf(open.device, open.params.terminal)?.push(PAINT); };

let failures = 0;
try {
  for (const [viewport, pointer] of [[{ width: 390, height: 844 }, "coarse"], [{ width: 1440, height: 900 }, "fine"]]) {
    const v1Before = bridge.hc.attachOpens.length;
    const a = await capture("v1", `http://127.0.0.1:${bridge.server.address().port}/`, viewport, pointer, true, () => pushV1(v1Before), viewport.width === 390);
    const v2Before = v2.hc.attachOpens.length;
    const b = await capture("v2", `${v2.url}/`, viewport, pointer, false, () => pushV2(v2Before), true);
    console.log(`--- ${viewport.width}x${viewport.height} ${pointer}`);
    for (const key of Object.keys(a.typography)) {
      const same = a.typography[key] === b.typography[key];
      console.log(`xterm ${key}: v1=${a.typography[key]} v2=${b.typography[key]}${same ? "" : "   <-- differs"}`);
      // Fit-driven: xterm spreads the fractional width the shell leaves over the columns, so letter-spacing follows the pane width.
      if (!same && !(key === "letter-spacing" && JSON.stringify(a.grid) !== JSON.stringify(b.grid))) failures += 1;
    }
    for (const [mode, sample] of [["dark", b], ["light", b.light]]) {
      for (const slot of ["foreground", "background", "yellow"]) {
        const expected = sample.tokens[slot];
        const actual = sample.palette[slot];
        const ok = expected !== null && actual === expected;
        console.log(`xterm palette (${mode}) ${slot}: actual=${actual} token=${expected}${ok ? "" : "   <-- differs"}`);
        if (!ok) failures += 1;
      }
    }
    if (b.mountCount !== b.light.mountCount) {
      console.log(`xterm mount count changed on theme switch: dark=${b.mountCount} light=${b.light.mountCount}   <-- differs`);
      failures += 1;
    }
    console.log(`cell height: v1=${a.cellHeight} v2=${b.cellHeight}; rows: v1=${a.rows} v2=${b.rows}; bottom row height: v1=${a.bottomRowHeight} v2=${b.bottomRowHeight}; fitted grid px: v1=${JSON.stringify(a.grid)} v2=${JSON.stringify(b.grid)} (the shell's space differs, the cell does not)`);
    if (a.cellHeight !== b.cellHeight) failures += 1;
    console.log(`root font: v1=${a.rootFont} v2=${b.rootFont}`);
    console.log(`key labels: v1=${JSON.stringify(a.keyLabels)} v2=${JSON.stringify(b.keyLabels)}`);
    console.log(`key typography: v1=${JSON.stringify(a.keyTypography)} v2=${JSON.stringify(b.keyTypography)}`);
    if (pointer === "coarse") {
      assert.ok(a.keyLabels.length > 0, `v1 phone key row must return labels at ${viewport.width}`);
      assert.deepEqual(b.keyLabels, a.keyLabels, `phone key row carries the same keys in the same order at ${viewport.width}`);
      assert.deepEqual(b.keyTypography.box, a.keyTypography.box, `phone key cell box matches v1 (44x44) at ${viewport.width}`);
      assert.deepEqual(b.keyTypography.pillInsets, a.keyTypography.pillInsets, `phone key pill inset matches v1 (13px top/bottom -> 18px pill) at ${viewport.width}`);
      assert.equal(b.keyTypography["font-size"], a.keyTypography["font-size"], `phone key font-size matches v1 (0.7rem) at ${viewport.width}`);
      assert.equal(b.keyTypography.gap, a.keyTypography.gap, `phone key gap matches v1 (4px) at ${viewport.width}`);
      assert.ok(a.bottomRowHeight !== null && b.bottomRowHeight !== null && b.bottomRowHeight <= a.bottomRowHeight, `v2 phone bottom row (${b.bottomRowHeight}px) <= v1 (${a.bottomRowHeight}px)`);
      assert.ok(b.rows >= a.rows, `v2 terminal rows (${b.rows}) >= v1 (${a.rows}) at ${viewport.width}x${viewport.height}`);
    } else {
      assert.equal(a.keyLabels.length, 0, "v1 hides the key row on fine-pointer desktop");
      assert.ok(b.keyLabels.length > 0, "v2 Sketch A renders the key row on desktop");
    }
  }
  await checkSystemTheme(`${v2.url}/`, pushV2, () => v2.hc.attachOpens.length);
  assert.equal(failures, 0, `${failures} frame properties differ`);
  console.log("workbench-frame ok");
} finally {
  bridge.close();
  await v2.close();
}
process.exit(0);
