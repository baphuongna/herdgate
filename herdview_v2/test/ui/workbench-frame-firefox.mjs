// Matrix row `workbench` (Q6, frozen frame): v1 (the signed-off Vite build) and v2 side by side on the same fixture.
// Run: FIREFOX_BIN=... node test/ui/workbench-frame-firefox.mjs <v1 dist dir>   (build it with `npm run build` in herdview/)
// Both builds attach one native terminal to the same fake hc backend and paint the same bytes at 390x844 (coarse pointer)
// and 1440x900. Compared, per viewport:
//   - against v1: xterm font family, size, weight, line-height (and letter-spacing when fitted grids match), cell height,
//     and the phone key row's labels and order;
//   - on v2 (owner-approved 2026-12-12 `--aui-term-*` palette tokens in attach.ts / find.ts): xterm foreground (`.xterm-rows`),
//     painted background (`.xterm-scrollable-element`), and ANSI yellow (`.xterm-fg-3`) match v2's `--aui-term-fg`,
//     `--aui-term-bg`, and `--aui-term-yellow` tokens in both dark and light themes without remounting xterm (`data-mount`).
// Shots of both builds go to tickets/07-shots/.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { HerdviewCore as V1Core } from "../../../herdview/adapter/core.ts";
import { createBridge as v1Bridge } from "../../../herdview/server/bridge.ts";
import { FakeBackend as V1Fake } from "../../../herdview/test/helpers.ts";
import { firefox } from "./firefox.mjs";
import { startApp } from "../helpers.ts";

const v1Dist = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL("../../../herdview/dist", import.meta.url));
const vendor = fileURLToPath(new URL("../../../herdview/vendor", import.meta.url));
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/07-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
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
    return {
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
      grid: { width: Math.round(screen.getBoundingClientRect().width), height: Math.round(screen.getBoundingClientRect().height) },
      keyLabels: keys.map(text),
      rootFont: getComputedStyle(document.documentElement).fontSize,
      keyTypography: keys.length ? { ...css(keys[0], ["font-family", "font-size", "font-weight", "border-radius", "padding-left", "border-top-width", "background-color", "color", "border-top-color"]), box: [Math.round(keys[0].getBoundingClientRect().width * 100) / 100, Math.round(keys[0].getBoundingClientRect().height * 100) / 100], face: (() => { const s = getComputedStyle(keys[0], "::before"); return [s.top, s.bottom, s.borderTopWidth, s.borderTopLeftRadius, s.backgroundColor, s.borderTopColor].join(" "); })(), gap: keys.length > 1 ? Math.round((keys[1].getBoundingClientRect().left - keys[0].getBoundingClientRect().right) * 100) / 100 : null } : null,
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
    await delay(1200);
    const numbers = await measure(page);
    writeFileSync(new URL(`frame-${label}-${viewport.width}.png`, SHOTS), await page.screenshot());
    if (checkLight) {
      await page.eval(() => { document.documentElement.dataset.theme = "light"; });
      await delay(250);
      numbers.light = await measure(page);
    }
    return numbers;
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
const pushV1 = async () => { for (const end = Date.now() + 8000; bridge.hc.attachOpens.length === 0 && Date.now() < end;) await delay(50); const open = bridge.hc.attachOpens.at(-1); bridge.hc.streamOf(open.device, open.params.terminal)?.push(PAINT); };
const pushV2 = async () => { for (const end = Date.now() + 8000; v2.hc.attachOpens.length === 0 && Date.now() < end;) await delay(50); const open = v2.hc.attachOpens.at(-1); v2.hc.streamOf(open.device, open.params.terminal)?.push(PAINT); };

let failures = 0;
try {
  for (const [viewport, pointer] of [[{ width: 390, height: 844 }, "coarse"], [{ width: 1440, height: 900 }, "fine"]]) {
    const a = await capture("v1", `http://127.0.0.1:${bridge.server.address().port}/`, viewport, pointer, true, pushV1);
    const b = await capture("v2", `${v2.url}/`, viewport, pointer, false, pushV2, true);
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
    console.log(`cell height: v1=${a.cellHeight} v2=${b.cellHeight}; fitted grid px: v1=${JSON.stringify(a.grid)} v2=${JSON.stringify(b.grid)} (the shell's space differs, the cell does not)`);
    if (a.cellHeight !== b.cellHeight) failures += 1;
    console.log(`root font: v1=${a.rootFont} v2=${b.rootFont}`);
    console.log(`key labels: v1=${JSON.stringify(a.keyLabels)} v2=${JSON.stringify(b.keyLabels)}`);
    console.log(`key typography: v1=${JSON.stringify(a.keyTypography)} v2=${JSON.stringify(b.keyTypography)}`);
    if (a.keyLabels.length) assert.deepEqual(b.keyLabels, a.keyLabels, `the key row carries the same keys in the same order at ${viewport.width}`);
  }
  assert.equal(failures, 0, `${failures} frame properties differ`);
  console.log("workbench-frame ok");
} finally {
  bridge.close();
  await v2.close();
}
process.exit(0);
