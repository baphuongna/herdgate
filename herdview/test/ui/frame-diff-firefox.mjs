// node test/ui/frame-diff-firefox.mjs <signed-off dist> <dist> [width height pointer]
// Diffs the computed style of every terminal-frame element (pane toolbar, composer, key bars, the xterm
// view) between two builds on the same fixture content — the parity check behind src/styles/terminal-frame.css.
// Exit 1 when a frame property differs; positional properties, the shell's --aui-overlay / tw tokens and the
// fit-driven text metrics of the xterm rows (which follow the height the shell leaves to the pane) are not
// frame style. Run it at 390 740 coarse, 1440 900 fine and 1024 768 coarse after any shell CSS change.
import { once } from "node:events";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";
import { PRESETS } from "./presets.ts";

// node test/ui/frame-diff-firefox.mjs <stable-dist> <new-dist> [preset | <width> <height> [coarse|fine]]
//   default 390x740 coarse (the phone frame); a preset name takes its viewport, pointer and pixel ratio.
const [stableDist, newDist, arg3, arg4, arg5] = process.argv.slice(2);
const preset = arg3 && PRESETS[arg3] ? arg3 : undefined;
const W = preset ? String(PRESETS[preset].viewport.width) : (arg3 ?? "390");
const H = preset ? String(PRESETS[preset].viewport.height) : (arg4 ?? "740");
const pointer = preset ? PRESETS[preset].pointer : (arg5 ?? "coarse");
const dpr = preset ? PRESETS[preset].dpr : 1;
const WIDE = Array.from({ length: 40 }, (_, i) => `${String(i + 1).padStart(3, "0")} ${"frame fixture line ".repeat(8)}`.padEnd(120).slice(0, 120));
const panes = [
  { workspace_id: "w", tab_id: "t", pane_id: "p1", label: "Frame fixture one", cwd: "/work/alpha", agent: "pi", agent_status: "working", focused: true },
  { workspace_id: "w", tab_id: "t", pane_id: "p2", label: "Frame fixture two", cwd: "/work/beta" },
];
const ELEMENTS = [
  ".hv-pane-toolbar", ".hv-pane-toolbar button", ".hv-pane-toolbar [role=tablist]", ".hv-pane-toolbar [role=tab]",
  ".hv-terminal-composer", ".hv-terminal-composer > div:first-child", ".hv-terminal-composer > div:nth-child(2)", ".hv-terminal-composer > div:last-child",
  ".hv-terminal-composer button", ".hv-terminal-composer > div:first-child button", ".hv-terminal-composer > div:nth-child(2) button",
  ".hv-terminal-composer textarea", ".hv-terminal-composer [aria-label=Send]", ".hv-terminal-composer [aria-label=Keyboard]",
  ".hv-keybar", ".hv-keybar__row", ".hv-keybar__row > .hv-key", ".hv-keybar__pad", ".hv-keybar__pad .hv-key", ".hv-keybar__edit", ".hv-keybar__overflow summary",
  ".hv-term-body", ".hv-term-scroll", ".xterm", ".xterm-screen", ".xterm-rows", ".xterm-rows > div", ".xterm-viewport", ".hv-back-to-live",
  ".hv-split-divider", "[data-testid=s5-divider-root]", ".hv-tui-view", ".hv-find-bar", ".hv-terminal-find",
];
// Positional / animated properties are layout, not frame style; the fit-driven text metrics (.xterm-rows
// font-size, letter-spacing, line-height) follow the height the shell leaves to the pane.
const IGNORE = /^(top|left|right|bottom|y|x|width|height|inline-size|block-size|inset.*|transform|translate|transform-origin|opacity|z-index|cursor|animation.*|transition.*|perspective.*|content-visibility|--tw-.*|--aui-tw-.*|--aui-overlay|color-scheme)$/;
const FIT = /^(font-size|letter-spacing|line-height)$/;
// font-family: compare the token lists without quotes; "Inter" is dropped because the signed-off build loaded
// no Inter face (system sans) and the frame keeps that while the shell loads an Inter webfont.
const norm = (v) => v.replace(/["']/g, "").split(",").map((t) => t.trim()).filter((t) => t && t !== "Inter").join(", ");

async function dump(dist) {
  const tui = new FakeBackend("tui"); const hc = new FakeBackend("hc");
  hc.rpc = ((rpc) => (method, params, scope) => { hc.rpcResult = method === "terminal.list" ? { terminals: [] } : {}; return rpc(method, params, scope); })(hc.rpc.bind(hc));
  const rpcOf = tui.rpc.bind(tui);
  tui.rpc = (method, params, scope) => {
    tui.rpcResult = method === "session.snapshot" ? { snapshot: { focused_pane_id: "p1", panes, workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ workspace_id: "w", tab_id: "t", label: "Frame fixture" }], layouts: [{ workspace_id: "w", tab_id: "t", layout: { direction: "horizontal", panes: [{ paneId: "p1", x: 0, y: 0, width: 50, height: 100 }, { paneId: "p2", x: 50, y: 0, width: 50, height: 100 }] } }] } }
      : method === "pane.read" ? { text: WIDE.join("\r\n"), cols: 120, rows: 40 } : {};
    return rpcOf(method, params, scope);
  };
  const bridge = createBridge({ core: new HerdviewCore({ backends: [tui, hc] }), dist, vendor: resolve(import.meta.dirname, "../../vendor"), scope: "act", loopback: true, token: null });
  bridge.server.listen(0, "127.0.0.1"); await once(bridge.server, "listening");
  const browser = await firefox(preset ? { preset } : { pointer });
  try {
    const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: +W, height: +H }, { dpr });
    // Since 03/12 the pane toolbar is a phone element (wider frames draw the reading set elsewhere),
    // so the frame is up once its xterm rows are; the toolbar is compared where it exists.
    await page.until((phone) => !!document.querySelector(".xterm-rows") && (!phone || !!document.querySelector(".hv-pane-toolbar")), "frame", 15000, +W <= 560);
    await new Promise((r) => setTimeout(r, 1500));
    return JSON.parse(await page.eval((selectors) => {
      const out = {};
      for (const sel of selectors) {
        const el = document.querySelector(sel); if (!el) { out[sel] = null; continue; }
        const s = getComputedStyle(el); const o = {};
        for (let i = 0; i < s.length; i++) { const n = s[i]; o[n] = s.getPropertyValue(n); }
        if (/^(\.hv-pane-toolbar|\.hv-terminal-composer|\.hv-keybar|\.xterm-rows|\.hv-terminal-composer textarea|\.hv-term-body)$/.test(sel)) { const r = el.getBoundingClientRect(); o.__rect = [Math.round(r.x), Math.round(r.y), Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; }
        if (/^(\.hv-pane-toolbar|\.hv-terminal-composer|\.hv-keybar)$/.test(sel)) {
          // text metrics of every label: the frame's typography is part of its parity (a webfont the shell loads
          // would change every width while the font-family string still looks the same)
          const w = (node) => { const rg = document.createRange(); rg.selectNodeContents(node); return Math.round([...rg.getClientRects()].reduce((a, b) => a + b.width, 0) * 100) / 100; };
          o.__text = [...el.querySelectorAll("button, .hv-key, label, code")].map(w);
        }
        out[sel] = o;
      }
      return JSON.stringify(out);
    }, ELEMENTS));
  } finally { await browser.close(); bridge.close(); }
}
let diffs = 0; let sameSpace = true;
const a = await dump(resolve(stableDist));
const b = await dump(resolve(newDist));
for (const sel of ELEMENTS) {
  if (!a[sel] || !b[sel]) { if (!!a[sel] !== !!b[sel]) console.log(`-- ${sel}: only in ${a[sel] ? "stable" : "new"}`); continue; }
  if (a[sel].__rect || b[sel].__rect) console.log(`rect ${sel}: stable=${JSON.stringify(a[sel].__rect)} new=${JSON.stringify(b[sel].__rect)}${JSON.stringify(a[sel].__rect) === JSON.stringify(b[sel].__rect) ? "" : "   <-- differs"}`);
  sameSpace = JSON.stringify(a[".hv-term-body"]?.__rect) === JSON.stringify(b[".hv-term-body"]?.__rect);
  const differs = (k) => {
    if (IGNORE.test(k) || k === "__rect") return false;
    if (k === "__text") return JSON.stringify(a[sel][k]) !== JSON.stringify(b[sel][k]);
    // font stacks: same token list without the "Inter" face; other custom properties than the app's own tokens
    // (--aui-*, --hv-*) are Tailwind's theme internals, not frame style
    if (k === "font-family" || k === "--aui-font") return norm(a[sel][k]) !== norm(b[sel][k]);
    if (k.startsWith("--") && !/^--(aui|hv)-/.test(k)) return false;
    if (FIT.test(k) && /^\.xterm/.test(sel) && !sameSpace) return false;
    return a[sel][k] !== b[sel][k];
  };
  const d = Object.keys(a[sel]).filter(differs);
  if (d.length) { diffs += d.length; console.log(`-- ${sel}`); d.forEach((k) => console.log(`   ${k}: stable=${JSON.stringify(a[sel][k])} | new=${JSON.stringify(b[sel][k])}`)); }
}
console.log(`${W}×${H} ${pointer}: ${diffs ? diffs + " frame propert" + (diffs === 1 ? "y differs" : "ies differ") : "frame identical"}${sameSpace ? "" : " (different pane space)"}`);
process.exit(diffs ? 1 : 0);
