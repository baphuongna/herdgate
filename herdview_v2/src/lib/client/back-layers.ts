/*
 * Shell plumbing shared by `main.tsx` and Settings — no component, so `main.tsx` can apply the
 * stored chrome before the first paint and `node:test` can cover it without a DOM.
 *
 * Three concerns live here because the slice may only add files named in its brief:
 *  1. History layers (D08): a layer (sheet, dialog, settings page) pushes one history entry and
 *     closes when the browser goes Back, so Back unwinds one layer at a time instead of leaving.
 *  2. Deep links (D12, D01): `#pane=<key|id>`, `#host=<fingerprint>&pane=<key|id>` and
 *     `#settings/<section>`, and the resolver that says which host a pane link opens on.
 *  3. Chrome (I05/I06): theme pref → concrete `data-theme`, density, interface scale, and the
 *     `--aui-*` palette import whose values are only ever plain CSS custom properties.
 *
 * No `import.meta.env` and no Node import here: this module is loaded by `node:test` as well as by
 * the app. The build flag lives in the component that registers the worker (`BackLayers.tsx`).
 */

import { useEffect, useRef, useSyncExternalStore } from "react";
import { createLayerStack, type LayerTarget } from "./layer-stack.ts";
import { getPref, setPref, subscribePrefs } from "./prefs.ts";
import { hosts, type HostId, type PaneRef } from "./hosts.ts";
import { settingById } from "./settings-meta.ts";
import { hostFingerprint, isFingerprint } from "./host-fingerprint.ts";
import { fileLinkOf, type FileLink } from "./file-links.ts";
import type { Backend } from "../protocol/hv.ts";
import type { InventoryStatus } from "./session.ts";
import type { TransportStatus } from "./transport.ts";
import type { MessageKey } from "../i18n.ts";

/* ---------- Chrome: theme, density, interface scale (I05, I06) ---------- */

export type ThemePref = "system" | "light" | "dark";
export type ThemeName = "light" | "dark";
export type Density = "compact" | "cozy";

export const THEME_KEY = "s8.theme";
export const DENSITY_KEY = "s8.density";
export const UI_SCALE_KEY = "s8.uiScale";
export const PALETTE_KEY = "s8.palette";
/** Round 4: which colour family paints the chrome (Settings → General → Colour style). */
export const STYLE_KEY = "s9.style";
export const EXPLORER_WIDTH_KEY = "s8.explorerWidth";
/** Written by the Settings page; other pages read it to keep their "first run" hints quiet. */
export const GUIDE_KEY = "s8.guideDone";
/** S3e: only stops the Tips panel from opening itself again; closing it anywhere marks it seen. */
export const TIPS_KEY = "s8.tipsDone";

export const THEME_PREFS: readonly ThemePref[] = ["system", "light", "dark"];
export const DENSITIES: readonly Density[] = ["compact", "cozy"];

/**
 * `tavrix` = the vendor's own neutral tokens (what the Catalog shows); `herdview` = the warm
 * amber palette the app shipped with until round 4. Both work in light and dark.
 */
export type ColourStyle = "tavrix" | "herdview";
export const COLOUR_STYLES: readonly ColourStyle[] = ["tavrix", "herdview"];

/** Anything unknown falls back to the vendor look, so a stale or hand-edited pref cannot break paint. */
export function styleOf(value: unknown): ColourStyle {
  return value === "herdview" ? "herdview" : "tavrix";
}
/** Percent. Wider than this overflows the desktop rail at 1280 px. */
export const UI_SCALE_MIN = 90;
export const UI_SCALE_MAX = 120;
/** Explorer sidebar width in percent of the workbench, matching App's panel bounds. */
/** Desktop row height under the compact density (the cozy default lives in styles.css, 26 px). */
export const COMPACT_ROW_PX = 22;

export const EXPLORER_DEFAULT = 24;
export const EXPLORER_MIN = 19;
export const EXPLORER_MAX = 42;

/**
 * The stored pref, defaulting to `dark`: `src/styles.css` ships the dark palette as *the* app
 * appearance, so an untouched device keeps the look every other view and test already assumes
 * (`test/ui/catalog-firefox.mjs` pins `.bg-surface`). `system` is an explicit choice, never a
 * surprise re-theming of a workbench on a laptop that happens to be in light mode.
 */
export function themeOf(value: unknown): ThemePref {
  return value === "light" || value === "dark" || value === "system" ? value : "dark";
}

export function densityOf(value: unknown): Density {
  return value === "compact" ? "compact" : "cozy";
}

export function uiScaleOf(value: unknown): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 100;
  return Math.min(UI_SCALE_MAX, Math.max(UI_SCALE_MIN, n));
}

export function explorerWidthOf(value: unknown): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : EXPLORER_DEFAULT;
  return Math.min(EXPLORER_MAX, Math.max(EXPLORER_MIN, n));
}

/** `system` follows prefers-color-scheme; anything else is the explicit choice. */
export function resolveTheme(pref: ThemePref, systemPrefersDark: boolean): ThemeName {
  if (pref === "light" || pref === "dark") return pref;
  return systemPrefersDark ? "dark" : "light";
}

/* ---------- Colour palette import (I05) ---------- */

/** Only the token families Herdview itself reads, so nothing can leak into vendor components. */
const TOKEN_NAME = /^--(?:aui|hv)-[a-z0-9-]{1,32}$/;
/**
 * Accepted colour shapes: hex, rgb/rgba, hsl/hsla, hwb, lab/lch/oklab/oklch, color(), color-mix(),
 * a var() reference, and plain keywords. None of these patterns admits `;`, `{`, `}` or `\`, so a
 * value cannot break out of the declaration it lands in, and nothing is ever evaluated.
 */
const TOKEN_VALUE = /^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|var)\([0-9a-z%.,\s/+*#-]*\)|[a-z]{3,24})$/i;
const MAX_TOKENS = 96;
const MAX_BYTES = 8 * 1024;

export interface Palette {
  name: string;
  tokens: Record<string, string>;
}

export type PaletteResult = { ok: true; palette: Palette } | { ok: false; reason: string };

/** The declaration a token produces, or null when the pair must not be written. */
export function tokenDeclaration(name: string, value: string): string | null {
  if (!TOKEN_NAME.test(name) || !TOKEN_VALUE.test(value)) return null;
  return `${name}: ${value}`;
}

/**
 * Parses a palette document: `{ name?, tokens: {...} }` or a bare `{ "--aui-primary": … }` map.
 * Rejects the whole file rather than a subset — a half-applied palette is harder to undo.
 */
export function parsePalette(text: string): PaletteResult {
  if (text.length > MAX_BYTES) return { ok: false, reason: "file is larger than 8 KB" };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, reason: "not valid JSON" };
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return { ok: false, reason: "expected a JSON object" };
  const record = value as Record<string, unknown>;
  const candidate = record["tokens"];
  const rawTokens: Record<string, unknown> = typeof candidate === "object" && candidate !== null && !Array.isArray(candidate)
    ? (candidate as Record<string, unknown>)
    : record;
  const rawName = record["name"];
  const name = typeof rawName === "string" && rawName.trim() ? rawName.trim().slice(0, 48) : "Imported palette";
  const entries = Object.entries(rawTokens).filter(([key]) => key.startsWith("--"));
  if (entries.length === 0) return { ok: false, reason: "no --aui-* or --hv-* token" };
  if (entries.length > MAX_TOKENS) return { ok: false, reason: `more than ${MAX_TOKENS} tokens` };
  const tokens: Record<string, string> = {};
  for (const [key, raw] of entries) {
    if (typeof raw !== "string") return { ok: false, reason: `${key} is not a string` };
    const clean = raw.trim();
    if (tokenDeclaration(key, clean) === null) return { ok: false, reason: `${key} is not a --aui-*/--hv-* colour` };
    tokens[key] = clean;
  }
  return { ok: true, palette: { name, tokens } };
}

/** Applies (or, with null, removes) the palette's custom properties on `root`. */
export function applyPalette(root: { style: { setProperty(k: string, v: string): void; removeProperty(k: string): void; readonly length: number; item(i: number): string } } | null, palette: Palette | null): void {
  if (!root) return;
  for (let i = root.style.length - 1; i >= 0; i--) {
    const name = root.style.item(i);
    if (name && TOKEN_NAME.test(name)) root.style.removeProperty(name);
  }
  if (!palette) return;
  for (const [name, value] of Object.entries(palette.tokens)) {
    if (tokenDeclaration(name, value)) root.style.setProperty(name, value);
  }
}

/** The stored palette, or null when absent or no longer valid (a hand-edited pref is ignored). */
export function storedPalette(): Palette | null {
  const raw = getPref<string>(PALETTE_KEY, "");
  if (!raw) return null;
  const parsed = parsePalette(raw);
  return parsed.ok ? parsed.palette : null;
}

export function savePalette(palette: Palette | null): void {
  setPref(PALETTE_KEY, palette === null ? "" : JSON.stringify(palette));
}

export interface Chrome {
  theme: ThemePref;
  density: Density;
  uiScale: number;
  palette: Palette | null;
  style: ColourStyle;
}

/** The chrome as stored right now; `prefs.ts` stays the one source of truth. */
export function readChrome(): Chrome {
  return {
    theme: themeOf(getPref<string>(THEME_KEY, "dark")),
    density: densityOf(getPref<string>(DENSITY_KEY, "cozy")),
    uiScale: uiScaleOf(getPref<number>(UI_SCALE_KEY, 100)),
    palette: storedPalette(),
    style: styleOf(getPref<string>(STYLE_KEY, "tavrix")),
  };
}

type ChromeRoot = {
  dataset: Record<string, string | undefined>;
  style: { fontSize: string; setProperty(k: string, v: string): void; removeProperty(k: string): void; readonly length: number; item(i: number): string };
};

/** Writes theme/style/density/scale/palette on <html>. The terminal's own font size is an s2.* pref. */
export function applyChrome(chrome: Chrome, systemPrefersDark: boolean, root?: ChromeRoot | null): ThemeName {
  const el = root ?? (typeof document === "undefined" ? null : (document.documentElement as unknown as ChromeRoot));
  const resolved = resolveTheme(chrome.theme, systemPrefersDark);
  if (el) {
    el.dataset["theme"] = resolved;
    el.dataset["density"] = chrome.density;
    // The stylesheets key the colour family on this (styles/themes.css); the theme picks light/dark within it.
    el.dataset["style"] = chrome.style;
    el.style.setProperty("--hv-ui-scale", String(chrome.uiScale / 100));
    el.style.fontSize = `${(16 * chrome.uiScale) / 100}px`;
    applyPalette(el, chrome.palette);
    // Round 4 (§13.5): density is app-wide — every row that reads `--hv-row` (explorer, kit rows,
    // settings) tightens with it. Set after the palette, whose token reset clears `--hv-*` names.
    // Touch rows (`--hv-row-touch`) never shrink: the 36 px target floor stays.
    if (chrome.density === "compact") el.style.setProperty("--hv-row", `${COMPACT_ROW_PX}px`);
    else el.style.removeProperty("--hv-row");
  }
  return resolved;
}

/**
 * Applies the chrome now and on every pref write or OS appearance change. Returns the cleanup.
 * Outside a browser it does nothing, so a unit test can call it for the resolved theme only.
 */
export function watchChrome(): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const run = () => { applyChrome(readChrome(), media.matches); };
  run();
  media.addEventListener("change", run);
  const stopPrefs = subscribePrefs(run);
  return () => {
    media.removeEventListener("change", run);
    stopPrefs();
  };
}

/* ---------- History layers (D08) ---------- */

export interface BackLayer {
  /** Drops this layer's history entry (the browser's Back already did it when `close` ran). */
  release(): void;
}

type Entry = { id: number; close: () => void };
const stack: Entry[] = [];
let seq = 0;
let listening = false;

const HISTORY_STATE = "hvLayer";

type LayerHistory = History & { state: Record<string, unknown> | null };

function browserHistory(): LayerHistory | null {
  const g = globalThis as { history?: History; addEventListener?: (t: string, f: (event: { state?: unknown }) => void) => void };
  return g.history && typeof g.addEventListener === "function" ? (g.history as LayerHistory) : null;
}

/** The layer depth an entry carries; an entry from before this module opened anything is 0. */
function depthOf(state: unknown): number {
  const raw = (state as Record<string, unknown> | null)?.[HISTORY_STATE];
  return typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? raw : 0;
}

/**
 * The `popstate` handler. Each entry records the depth it belongs to, so this closes the layers the
 * browser actually walked past — normally exactly one, and two when a fast Back swallows a second
 * entry — and closes nothing when the popstate is the one this module caused itself while closing
 * a layer (its state already matches the depth left behind). Exported so a unit test can drive it.
 */
export function handlePopState(state?: unknown): void {
  const target = state === undefined ? Math.max(0, stack.length - 1) : Math.min(depthOf(state), stack.length);
  while (stack.length > target) stack.pop()?.close();
}

function onPopState(event: { state?: unknown }): void {
  handlePopState(event.state);
}

/**
 * Registers one history entry for an open layer. `close` runs when the browser goes Back.
 *
 * Depth is tracked here rather than read from `history.state` so a page reload (which keeps the
 * URL) starts with an empty stack instead of offering phantom Back targets.
 */
export function pushLayer(close: () => void): BackLayer {
  const history = browserHistory();
  const id = ++seq;
  stack.push({ id, close });
  if (history) {
    if (!listening) {
      (globalThis as unknown as { addEventListener(t: string, f: (event: { state?: unknown }) => void): void }).addEventListener("popstate", onPopState);
      listening = true;
    }
    history.pushState({ ...(history.state ?? {}), [HISTORY_STATE]: stack.length }, "");
  }
  return {
    release() {
      const at = stack.findIndex((entry) => entry.id === id);
      if (at === -1) return; // Back already closed it
      if (at === stack.length - 1) {
        stack.pop();
        // The popstate this causes carries the depth left behind, so `handlePopState` ignores it.
        history?.back();
      } else {
        // Closed out of order: drop the layer but leave history alone. The browser keeps an entry
        // that now belongs to a lower layer, which is harmless; Back still unwinds one layer at a time.
        stack.splice(at, 1);
      }
    },
  };
}

/** How many layers are open (diagnostics and tests). */
export function layerDepth(): number {
  return stack.length;
}

/** Test seam: forget every layer without touching history. */
export function resetLayers(): void {
  stack.length = 0;
}

/** The shell's one layer stack (learn-orca-paseo-4 ticket 03): every `useBackLayer` is a member of it. */
export const layerStack = createLayerStack();

/**
 * A layer of the shell: while `open` the owner is the stack's one target (a different layer opening closes
 * this one through `onClose`, whose state change releases the member). The callback is read through a ref: a
 * re-render must not re-register. The history entry is `useLayerHistory`'s, one for whichever layer is open.
 */
export function useBackLayer(open: boolean, onClose: () => void, target: LayerTarget): void {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    return layerStack.open(target, () => close.current()).release;
  }, [open, target]);
}

const anyLayerOpen = (): boolean => layerStack.state.target !== null;

/**
 * Holds one history entry while any layer is open, so Back closes exactly one layer — whichever is open —
 * before it leaves the page. Mounted once, by the shell.
 */
export function useLayerHistory(): void {
  const anyOpen = useSyncExternalStore(layerStack.subscribe, anyLayerOpen, anyLayerOpen);
  useEffect(() => {
    if (!anyOpen) return;
    const layer = pushLayer(() => layerStack.back());
    return () => layer.release();
  }, [anyOpen]);
}

/* ---------- Deep links (D12) ---------- */

/*
 * Settings round 4 (blueprint §13.5): eight sections. The ids keep the S8 spellings where a section
 * survived ("appearance" is now *General*, "alerts" is *Notifications*, "shortcuts" is *Keyboard*),
 * so old deep links and tests keep working; the sections that were folded into another one are
 * accepted as aliases by `parseDeepLink`.
 */
export const SETTINGS_SECTIONS = ["appearance", "terminal", "alerts", "machines", "shortcuts", "agents", "replies", "data", "about"] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

/** Pre-round-4 section ids, and where their contents live now. */
export const LEGACY_SECTIONS = { language: "appearance", keybar: "shortcuts", devices: "machines", setup: "about" } as const satisfies Record<string, SettingsSection>;
export type LegacySettingsSection = keyof typeof LEGACY_SECTIONS;

/**
 * One Settings page: its id, the i18n keys for its label and one-line description, and the words a
 * search can find it by. The keywords carry both languages, so "giao diện" finds General and
 * "font" finds Terminal no matter which language the page is rendering in.
 */
export interface SectionMeta {
  id: SettingsSection;
  label: MessageKey;
  desc: MessageKey;
  keywords: readonly string[];
}

export const SECTION_META: readonly SectionMeta[] = [
  { id: "appearance", label: "set4.section.general", desc: "set4.section.general.desc", keywords: ["theme", "light", "dark", "density", "compact", "scale", "palette", "accent", "style", "colour", "color", "tavrix", "amber", "language", "english", "vietnamese", "chung", "giao diện", "sáng", "tối", "mật độ", "bảng màu", "phong cách", "màu", "ngôn ngữ", "tiếng việt"] },
  { id: "terminal", label: "section.terminal", desc: "set4.section.terminal.desc", keywords: ["font", "size", "line height", "scrollback", "cursor", "chữ", "phông", "dòng", "con trỏ", "cuộn"] },
  { id: "alerts", label: "set4.section.notify", desc: "set4.section.notify.desc", keywords: ["alert", "notify", "notification", "sound", "chime", "quiet", "thông báo", "âm báo", "giờ yên lặng", "cảnh báo"] },
  { id: "machines", label: "set4.section.machines", desc: "set4.section.machines.desc", keywords: ["host", "pc", "connect", "gate", "device", "paired", "reconnect", "máy", "kết nối", "thiết bị", "ghép"] },
  { id: "shortcuts", label: "set4.section.keyboard", desc: "set4.section.keyboard.desc", keywords: ["shortcuts", "keys", "bindings", "hotkey", "key bar", "touch", "phím tắt", "bàn phím", "thanh phím", "tổ hợp"] },
  { id: "agents", label: "set4.section.agents", desc: "set4.section.agents.desc", keywords: ["agents", "herdgate agents", "pi", "claude", "codex", "opencode", "agy", "kinds", "models", "loại agent", "cho phép", "bật tắt"] },
  { id: "replies", label: "set4.section.replies", desc: "set4.section.replies.desc", keywords: ["quick reply", "replies", "template", "trả lời nhanh", "mẫu", "câu trả lời"] },
  { id: "data", label: "section.data", desc: "set4.section.data.desc", keywords: ["export", "import", "reset", "cache", "backup", "xuất", "nhập", "đặt lại", "bộ nhớ đệm"] },
  { id: "about", label: "section.about", desc: "set4.section.about.desc", keywords: ["about", "version", "build", "diagnostics", "setup", "giới thiệu", "phiên bản", "chẩn đoán", "hướng dẫn"] },
];

/** Sections whose id, label key, description key or keywords contain `query` (case-insensitive). */
export function matchSections(query: string): SettingsSection[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return SECTION_META.map((section) => section.id);
  return SECTION_META
    .filter((section) => [section.id, section.label, section.desc, ...section.keywords].some((text) => text.toLowerCase().includes(needle)))
    .map((section) => section.id);
}

/* ---------- Setup guide steps (I08) ---------- */

export interface GuideStep {
  id: "connect" | "scope" | "backend" | "pane";
  state: "done" | "pending" | "failed";
  /** The live fact the step is based on, when there is one to show. */
  detail?: string;
}

/**
 * Pure: the four setup steps, detected from the session rather than from a wizard's memory. Nothing
 * is inferred from terminal output; a step is `done` only on a fact the transport reported.
 */
export function guideSteps(state: {
  status: string;
  scope?: "read" | "act" | null;
  backends?: readonly { backend: string; online: boolean }[];
  paneCount: number;
}): GuideStep[] {
  const online = state.status === "online";
  const live = (state.backends ?? []).filter((backend) => backend.online);
  return [
    { id: "connect", state: online ? "done" : "pending" },
    { id: "scope", state: online && state.scope ? "done" : "pending", ...(state.scope ? { detail: state.scope } : {}) },
    {
      id: "backend",
      state: !online ? "pending" : live.length > 0 ? "done" : "failed",
      ...(online ? { detail: live.map((backend) => backend.backend).join(", ") } : {}),
    },
    { id: "pane", state: state.paneCount > 0 ? "done" : "pending", ...(state.paneCount > 0 ? { detail: String(state.paneCount) } : {}) },
  ];
}

export type DeepLink =
  /** `#pane=<key|id>` — the old link: names a pane, not its host. `entry` (learn-3 ticket 03): a transcript entry to reveal once the chat is open; `file` (learn-3 ticket 05): a file of that pane's root to open in the Files tool. */
  | { kind: "pane"; target: string; entry?: string; file?: FileLink }
  /** `#host=<12 hex>&pane=<key|id>` — D01: names the host by its fingerprint. `entry` and `file` as above. */
  | { kind: "host-pane"; host: string; target: string; entry?: string; file?: FileLink }
  /** `#settings`, `#settings/<section>`, (learn-09) `…?setting=<row id>`: `setting` is present only for a row that exists, and (learn-10) `#settings/machines/<machine id>`: `machine` is the tree's node id, present only under the section that lists machines. */
  | { kind: "settings"; section: SettingsSection | null; setting?: string; machine?: string }
  | null;

export function isSettingsSection(value: string): value is SettingsSection {
  return (SETTINGS_SECTIONS as readonly string[]).includes(value);
}

/** A current section id, or the section a pre-round-4 id was folded into, or null. */
export function canonicalSection(value: string): SettingsSection | null {
  if (isSettingsSection(value)) return value;
  return Object.hasOwn(LEGACY_SECTIONS, value) ? LEGACY_SECTIONS[value as LegacySettingsSection] : null;
}

const MAX_TARGET = 256;
const FIELD = /^([a-z]+)=(.*)$/;

const decode = (raw: string): string | null => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
};

/**
 * `#pane=<key|id>`, `#host=<fingerprint>&pane=<key|id>`, `#settings`, `#settings/<section>`,
 * `#settings/<section>?setting=<row id>`, `#settings?setting=<row id>` (learn-09) and `#settings/machines/<machine id>`
 * (learn-10). Anything else is not a deep link.
 *
 * The D01 link carries its fields one after the other (`name=value`, each value encoded on its
 * own), and is parsed once, strictly: both fields, each exactly once, no other field, a 12-hex
 * fingerprint. A missing, repeated or unknown field, or a broken escape, is not a link (nothing
 * is thrown and nothing opens) — the app only ever writes well-formed ones. The old `#pane=`
 * form keeps its lenient reading (an undecodable key simply matches no pane).
 *
 * A Settings link names a row in its query (`?setting=`); the row decides the section, so a link that names a row of
 * another section opens where the row lives. An id no row carries falls back to the section as written, with no error —
 * an old link to a row that was renamed still opens Settings where the reader was going.
 */
export function parseDeepLink(hash: string): DeepLink {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return null;
  const queryAt = raw.indexOf("?");
  const path = queryAt === -1 ? raw : raw.slice(0, queryAt);
  const [head, ...rest] = path.split("/");
  if (head === "settings") {
    // `#settings` and `#settings/<section>` are pages, and so is one machine's page under the section that lists
    // machines (learn-10: `#settings/machines/<id>`). Any other deeper path is not a page at all (it would silently
    // render something the URL does not say).
    if (rest.length > 2) return null;
    const deep = rest.length === 2;
    if (deep && canonicalSection(rest[0] ?? "") !== "machines") return null;
    const named = queryAt === -1 ? null : settingParam(raw.slice(queryAt + 1));
    const row = named === null ? null : settingById(named);
    if (row) return { kind: "settings", section: row.section, setting: row.id };
    if (deep) {
      // An id no machine carries is not an error: the page falls back to the Machines list (the renderer holds the
      // fleet, this parse does not).
      const machine = (decode(rest[1] ?? "") ?? "").trim().slice(0, MAX_TARGET);
      return machine ? { kind: "settings", section: "machines", machine } : { kind: "settings", section: "machines" };
    }
    const section = (rest[0] ?? "").trim();
    return { kind: "settings", section: section ? canonicalSection(section) : null };
  }
  if (raw.includes("&")) {
    const fields = new Map<string, string>();
    for (const part of raw.split("&")) {
      const match = FIELD.exec(part);
      if (!match || fields.has(match[1])) return null;
      const value = decode(match[2]);
      if (value === null) return null;
      fields.set(match[1], value);
    }
    const entry = fields.get("entry");
    fields.delete("entry");
    const fileValue = fields.get("file");
    fields.delete("file");
    const host = fields.get("host");
    const target = fields.get("pane");
    if (!target || target.length > MAX_TARGET) return null;
    if (entry !== undefined && (!entry || entry.length > MAX_TARGET)) return null;
    // `file=<rel>[:line[:column]]` — a file OF THE PANE'S ROOT, read by the prose's own rule; a malformed,
    // over-long or absolute value is not a link at all (the grammar's law for a bad field: read against `/`,
    // an absolute path would come back relative and open another file).
    let file: FileLink | undefined;
    if (fileValue !== undefined) {
      if (!fileValue || fileValue.length > MAX_TARGET || fileValue.startsWith("/")) return null;
      const parsed = fileLinkOf(fileValue, "/");
      if (parsed === null) return null;
      file = parsed;
    }
    const reveal = { ...(entry ? { entry } : {}), ...(file ? { file } : {}) };
    if (fields.size === 1) return { kind: "pane", target, ...reveal };
    if (fields.size !== 2 || !isFingerprint(host)) return null;
    return { kind: "host-pane", host, target, ...reveal };
  }
  const pane = /^pane=(.*)$/.exec(raw);
  if (pane) {
    // A malformed escape is kept literally rather than throwing (it simply matches no pane).
    const target = decode(pane[1]) ?? pane[1] ?? "";
    return target ? { kind: "pane", target: target.slice(0, MAX_TARGET) } : null;
  }
  return null;
}

/** `?setting=<row id>` out of a query string: null when absent, empty or not decodable (the link then names no row). */
const settingParam = (query: string): string | null => {
  for (const part of query.split("&")) {
    const field = /^setting=(.*)$/.exec(part);
    if (!field) continue;
    const id = decode(field[1] ?? "");
    return id ? id.slice(0, MAX_TARGET) : null;
  }
  return null;
};

/** The link of one pane of one host: `#host=<fingerprint>&pane=<key>`, the only form the app writes. */
export function paneLink(ref: PaneRef): string {
  return `#host=${hostFingerprint(ref.host)}&pane=${encodeURIComponent(ref.key)}`;
}

/** `#settings/<section>` — or, with a row id, the link that lands on that row (`#settings/<section>?setting=<id>`). */
export function settingsLink(section?: SettingsSection | LegacySettingsSection | null, setting?: string | null): string {
  const page = section ? `#settings/${section}` : "#settings";
  return setting ? `${page}?setting=${encodeURIComponent(setting)}` : page;
}

/**
 * One machine's page (learn-10): `#settings/machines/<id>`, the id the tree names the machine by. A machine the fleet no
 * longer has still parses — the page falls back to the Machines list, so an old link is never an error page.
 */
export const machineSettingsLink = (machine: string): string => `#settings/machines/${encodeURIComponent(machine)}`;

/** Absolute form, for copying out of Settings. */
export function absoluteLink(hash: string): string {
  const origin = typeof location === "undefined" ? "" : location.origin + location.pathname + location.search;
  return origin + hash;
}

/* ---------- Resolving a link against the fleet (D01) ---------- */

/** What the resolver reads of a host — a `HostSession` fits, and so does a plain object in a test. */
export interface LinkHost {
  readonly id: HostId;
  readonly state: {
    readonly status: TransportStatus;
    /** Non-null once the host said hello; until then its inventory says nothing. */
    readonly hello: unknown;
    readonly inventory: Readonly<Record<Backend, InventoryStatus>>;
    readonly terminals: readonly { readonly key: string; readonly id: string; readonly backend: Backend }[];
  };
}

const BACKENDS: readonly Backend[] = ["hc", "tui"];

/**
 * A host has *settled* when it is online and every inventory it has is `current` (a backend the
 * host does not have reads `unavailable` after its hello, and lists nothing). Only then does a
 * missing pane mean the pane is not there; a host that has not settled cannot be ruled out.
 */
export function hostSettled(host: LinkHost): boolean {
  if (host.state.status !== "online" || host.state.hello == null) return false;
  return BACKENDS.every((backend) => {
    const status = host.state.inventory[backend];
    return status === "current" || status === "unavailable";
  });
}

export type AskReason =
  /** The old link names no host, and another host could not be ruled out. */
  | "legacy"
  /** The fingerprint matches more than one host of this fleet. */
  | "ambiguous"
  /** The host is trying to connect (or was not opened yet: a saved host waits its turn). */
  | "connecting"
  /** The host is closed, or has been silent past `HOST_QUIET_MS`. */
  | "offline"
  /** The host is online but its inventory is not `current` (still listing, or a list that failed). */
  | "inventory"
  /** The fingerprint names no host of this fleet (never paired here, or the `local` of another install). */
  | "unknown-host";

export type DeepLinkResult =
  | { kind: "open"; host: HostId; key: string }
  /** `matched`: the hosts the fingerprint named (empty for the old link); `candidates`: the hosts that hold the pane and can open it now. */
  | { kind: "ask"; reason: AskReason; matched: readonly HostId[]; candidates: readonly PaneRef[] }
  | { kind: "reject"; reason: "not-a-link" | "not-found" };
/** The question the chooser shows. */
export type DeepLinkAsk = Extract<DeepLinkResult, { kind: "ask" }>;

/** The key of the pane `target` (a key or an id) names on this host, when the host has confirmed it. */
function confirmedKey(host: LinkHost, target: string): string | null {
  const terminal = host.state.terminals.find((item) => item.key === target || item.id === target);
  if (!terminal || host.state.status !== "online") return null;
  return host.state.inventory[terminal.backend] === "current" ? terminal.key : null;
}

/** Why a host that is not settled cannot be relied on yet. */
function unsettledReason(host: LinkHost): AskReason {
  if (host.state.status === "online") return "inventory";
  return host.state.status === "idle" || host.state.status === "offline" ? "offline" : "connecting";
}

/** The most alive reason leads when several hosts are still unknown. */
const ALIVENESS: Record<AskReason, number> = { connecting: 0, inventory: 1, offline: 2, legacy: 3, ambiguous: 4, "unknown-host": 5 };

/**
 * Pure: what a pane link means for this fleet, right now. No DOM, no clock, no connection — it
 * never pairs, never opens a host, and never guesses: a host is chosen only when the link names
 * it, or when the fleet leaves exactly one possibility. Otherwise the user is asked.
 *
 *   - `#host=<fp>&pane=<k>`: one host matches the fingerprint → `open` when it is online, has the
 *     pane and its inventory confirms it; `ask` while it is connecting, offline or still listing
 *     (the caller decides how long to wait before showing the question); `reject` when it has
 *     settled and the pane is not there. No match → `ask` (unknown host); two or more → `ask`.
 *   - `#pane=<k>`: `open` only when exactly one host holds the pane *and* every other host has
 *     settled without it. Otherwise `ask` with the hosts that hold it — never "the first host".
 *     Nothing holds it → `reject` once every host has settled; until then `ask`.
 */
export function resolveDeepLink(link: DeepLink, fleet: readonly LinkHost[]): DeepLinkResult {
  if (link === null || link.kind === "settings") return { kind: "reject", reason: "not-a-link" };
  const ask = (reason: AskReason, matched: readonly LinkHost[], candidates: readonly LinkHost[]): DeepLinkResult => ({
    kind: "ask", reason, matched: matched.map((host) => host.id),
    candidates: candidates.map((host) => ({ host: host.id, key: confirmedKey(host, link.target) ?? link.target })),
  });
  if (link.kind === "host-pane") {
    const matched = fleet.filter((host) => hostFingerprint(host.id) === link.host);
    if (matched.length === 0) return ask("unknown-host", [], []);
    const holding = matched.filter((host) => confirmedKey(host, link.target) !== null);
    if (matched.length > 1) return ask("ambiguous", matched, holding);
    const [host] = matched;
    const key = confirmedKey(host, link.target);
    if (key !== null) return { kind: "open", host: host.id, key };
    return hostSettled(host) ? { kind: "reject", reason: "not-found" } : ask(unsettledReason(host), [host], []);
  }
  const holding = fleet.filter((host) => confirmedKey(host, link.target) !== null);
  if (holding.length === 1 && fleet.every((host) => host.id === holding[0].id || hostSettled(host))) {
    return { kind: "open", host: holding[0].id, key: confirmedKey(holding[0], link.target) ?? link.target };
  }
  if (holding.length > 0) return ask("legacy", [], holding);
  const pending = fleet.filter((host) => !hostSettled(host));
  if (pending.length === 0) return { kind: "reject", reason: "not-found" };
  // Nothing holds the pane yet, and some host cannot be ruled out: the most alive reason leads.
  const reason = pending.map(unsettledReason).reduce((best, next) => (ALIVENESS[next] < ALIVENESS[best] ? next : best));
  return ask(reason, pending, []);
}

/**
 * True while some host may still change the answer: one that has not settled and is still trying
 * (connecting, or a saved host waiting its turn, or one that is listing). A host that reads
 * `offline` is not waited for.
 */
export function fleetProgressing(fleet: readonly LinkHost[]): boolean {
  return fleet.some((host) => !hostSettled(host) && host.state.status !== "offline");
}

/**
 * Follows a pane link: opens it the moment the resolver is sure, and otherwise keeps reading the
 * fleet until it stops moving — or `timeoutMs` (10 s, as before) passes — and then hands the
 * question to `onResult`. A deep link must never open a pane the current snapshot has not
 * confirmed (trust rule), never before the first inventory, and never on a guessed host.
 * Returns the stop function; `onResult` runs at most once.
 *
 * Subscriptions are rebuilt only from the fleet's own notification, in a microtask — never from
 * inside a host's notification. A listener that is removed and added again while its own Set is
 * being iterated is visited again by that iteration, forever (the old `applyPaneDeepLink` did
 * exactly that and never returned when a host came online under a link to a missing pane).
 */
export function followDeepLink(link: DeepLink, handlers: { onResult?: (result: DeepLinkResult) => void; timeoutMs?: number } = {}): () => void {
  let done = false;
  let timedOut = false;
  let stops: Array<() => void> = [];
  let stopFleet = (): void => {};
  const timer = setTimeout(() => { timedOut = true; attempt(); }, handlers.timeoutMs ?? 10_000);
  /** Removing listeners is safe inside a notification (a removed entry is skipped); adding is not. */
  const stopAll = (): void => {
    for (const stop of stops) stop();
    stops = [];
    stopFleet();
  };
  const attempt = (): void => {
    if (done) return;
    const result = resolveDeepLink(link, hosts.list);
    // A question is only worth asking once the fleet has stopped moving, or the time is up.
    if (result.kind === "ask" && !timedOut && fleetProgressing(hosts.list)) return;
    // Closed before `show()`: the selection's own notifications must not re-enter here.
    done = true;
    stopAll();
    clearTimeout(timer);
    if (result.kind === "open") hosts.get(result.host)?.show(result.key);
    handlers.onResult?.(result);
  };
  const resubscribe = (): void => {
    if (done) return;
    for (const stop of stops) stop();
    // A host may have joined the fleet since the last time.
    stops = hosts.list.map((host) => host.listen(attempt));
  };
  stopFleet = hosts.listen(() => { queueMicrotask(resubscribe); attempt(); });
  resubscribe();
  attempt();
  return () => { done = true; stopAll(); clearTimeout(timer); };
}

/* ---------- Workspace identity in the tab (G12) ---------- */

/** First letter (or digit) of a workspace name, for a one-glyph favicon. */
export function faviconGlyph(label: string): string {
  const clean = label.trim();
  if (!clean) return "H";
  const first = [...clean][0] ?? "H";
  return /[\p{L}\p{N}]/u.test(first) ? first.toUpperCase() : "H";
}

/**
 * A data-URL favicon drawn from one glyph: no network, no canvas (headless browsers and the
 * operator CSP both make `<canvas>` awkward), and nothing injected into the document — the caller
 * writes it to an `<link rel="icon">` element's `href`.
 */
export function faviconHref(label: string): string {
  const glyph = faviconGlyph(label).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" role="img" aria-label="${glyph}">` +
    `<rect width="32" height="32" rx="7" fill="#12100e"/><text x="16" y="22" font-family="system-ui,sans-serif" font-size="18" font-weight="600" text-anchor="middle" fill="#f0a830">${glyph}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/**
 * The tab title for a workspace list: "Herdview · <name>" for the first workspace, plain "Herdview"
 * when there is none. Pure, so the unit test pins the format without a document.
 */
/**
 * The workspace the window is about: the one holding the open pane, else the one Herdr has focused,
 * else the first. Naming the first one regardless titled the tab "sandbox" while you read sample-app.
 */
export function currentWorkspace<T extends { id?: string; label?: string; focused?: boolean }>(
  workspaces: readonly T[], openWorkspaceId?: string | null,
): T | undefined {
  return (openWorkspaceId ? workspaces.find((workspace) => workspace.id === openWorkspaceId) : undefined)
    ?? workspaces.find((workspace) => workspace.focused)
    ?? workspaces[0];
}

export function documentTitleFor(workspaces: readonly { id?: string; label?: string; focused?: boolean }[], openWorkspaceId?: string | null): string {
  const name = currentWorkspace(workspaces, openWorkspaceId)?.label?.trim();
  return name ? `Herdview · ${name.slice(0, 60)}` : "Herdview";
}

/* ---------- Install prompt (I01) ---------- */

export interface BeforeInstallPrompt {
  prompt(): Promise<void>;
  userChoice?: Promise<unknown>;
}

export type InstallState =
  /** No `beforeinstallprompt` event: Safari/Firefox, or already installed. */
  | { state: "unavailable" }
  /** The browser offered an install prompt; `install()` shows it. */
  | { state: "ready" };

export function installStateOf(event: unknown): InstallState {
  return event && typeof (event as BeforeInstallPrompt).prompt === "function" ? { state: "ready" } : { state: "unavailable" };
}

/** Where the user adds the app by hand, when the platform has no prompt event. */
export function installHintKey(platform: "ios" | "android" | "desktop"): MessageKey {
  if (platform === "ios") return "install.ios";
  if (platform === "android") return "install.android";
  return "install.desktop";
}
