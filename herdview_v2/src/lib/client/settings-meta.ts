/*
 * learn-09: the one list of Settings rows, so a search can name a row instead of a section (L6). Pure: no React, no
 * DOM, no store. One entry per row the page writes a preference from — the id is the row's stable name in a deep link
 * (`#settings/<section>?setting=<id>`), the keywords are the words a search may find it by in either language, and
 * `prefKey` is the preference the row writes, so a result can show the value without asking the section.
 *
 * A row that acts instead of setting (Data's export, import and reset, About's version and diagnostics) has no pref and
 * is not here: the search finds rows, and a link to a row that only runs something would land on a button the reader
 * did not ask for. Those sections are still reached by the section words (`matchSections`) and by the palette.
 */
import { foldWithMap } from "./chat-find.ts";
import { SECTION_META, type SettingsSection } from "./back-layers.ts";
import type { PrefValue } from "./prefs.ts";
import type { MessageKey } from "../i18n.ts";

/** What a result can say about a row's current value without reading the section: only the cheap shapes. */
export type SettingSummary =
  /** A switch: "On" / "Off", and the value shown before anything is stored. */
  | { readonly kind: "switch"; readonly fallback: boolean }
  /** A number with a unit ("13 px", "110%"). */
  | { readonly kind: "unit"; readonly unit: "px" | "%" }
  /** One of a fixed set of stored strings, each with the label key the row itself shows. */
  | { readonly kind: "choice"; readonly labels: Readonly<Record<string, MessageKey>> };

export interface SettingMeta {
  /** Stable, dotted, and the row's name in a deep link: `terminal.fontSize`. */
  readonly id: string;
  readonly section: SettingsSection;
  readonly labelKey: MessageKey;
  /** Words a search finds the row by, in both languages (`SECTION_META`'s style, per row). */
  readonly keywords: { readonly en: readonly string[]; readonly vi: readonly string[] };
  /** The preference the row writes. */
  readonly prefKey: string;
  readonly summary?: SettingSummary;
}

const px = { kind: "unit", unit: "px" } as const;
const percent = { kind: "unit", unit: "%" } as const;
const on = (fallback: boolean): SettingSummary => ({ kind: "switch", fallback });

export const SETTING_META: readonly SettingMeta[] = [
  /* ---------- General ---------- */
  {
    id: "appearance.language",
    section: "appearance",
    labelKey: "lang.label",
    keywords: { en: ["language", "english", "vietnamese", "locale"], vi: ["ngôn ngữ", "tiếng anh", "tiếng việt"] },
    prefKey: "s8.lang",
    summary: { kind: "choice", labels: { en: "set4.lang.en", vi: "set4.lang.vi", system: "lang.system" } },
  },
  {
    id: "appearance.theme",
    section: "appearance",
    labelKey: "theme.label",
    keywords: { en: ["theme", "dark", "light", "system", "appearance"], vi: ["giao diện", "tối", "sáng", "hệ thống"] },
    prefKey: "s8.theme",
    summary: { kind: "choice", labels: { system: "theme.system", light: "theme.light", dark: "theme.dark" } },
  },
  {
    id: "appearance.density",
    section: "appearance",
    labelKey: "density.label",
    keywords: { en: ["density", "compact", "cozy", "spacing", "rows"], vi: ["mật độ", "gọn", "thoáng", "khoảng cách"] },
    prefKey: "s8.density",
    summary: { kind: "choice", labels: { compact: "density.compact", cozy: "density.cozy" } },
  },
  {
    id: "appearance.chatDisplay",
    section: "appearance",
    labelKey: "chatDisplay.label",
    keywords: { en: ["chat display", "collapse", "tool calls", "turns", "transcript"], vi: ["hiển thị chat", "gập", "tool", "lượt"] },
    prefKey: "chat.display",
    summary: { kind: "choice", labels: { full: "chatDisplay.full", "collapse-tools": "chatDisplay.collapseTools", "collapse-turns": "chatDisplay.collapseTurns" } },
  },
  {
    id: "appearance.style",
    section: "appearance",
    labelKey: "set4.style.label",
    keywords: { en: ["colour style", "color", "palette", "amber", "tavrix"], vi: ["phong cách", "màu", "bảng màu", "hổ phách"] },
    prefKey: "s9.style",
    summary: { kind: "choice", labels: { tavrix: "set4.style.tavrix", herdview: "set4.style.herdview" } },
  },
  {
    id: "appearance.uiScale",
    section: "appearance",
    labelKey: "set4.general.size",
    keywords: { en: ["size", "scale", "zoom", "interface size"], vi: ["kích thước", "cỡ", "thu phóng", "giao diện"] },
    prefKey: "s8.uiScale",
    summary: percent,
  },

  /* ---------- Terminal ---------- */
  {
    id: "terminal.fontSize",
    section: "terminal",
    labelKey: "terminal.fontSize",
    keywords: { en: ["font", "font size", "text size", "bigger", "smaller", "zoom", "px"], vi: ["chữ", "cỡ chữ", "phông chữ", "to hơn", "nhỏ hơn"] },
    prefKey: "s2.fontSize",
    summary: px,
  },
  {
    id: "terminal.fontFamily",
    section: "terminal",
    labelKey: "settings.term.fontFamily",
    keywords: { en: ["font family", "monospace", "typeface", "jetbrains", "menlo", "consolas"], vi: ["phông chữ", "kiểu chữ", "chữ đơn cách"] },
    prefKey: "s2.fontFamily",
  },
  {
    id: "terminal.lineHeight",
    section: "terminal",
    labelKey: "terminal.lineHeight",
    keywords: { en: ["line height", "leading", "spacing", "rows"], vi: ["chiều cao dòng", "giãn dòng", "khoảng dòng"] },
    prefKey: "s2.lineHeight",
  },
  {
    id: "terminal.chatDefault",
    section: "terminal",
    labelKey: "settings.term.chatDefault",
    keywords: { en: ["chat view", "default view", "agent panes", "open chat"], vi: ["chat mặc định", "chế độ xem", "pane agent"] },
    prefKey: "s9.terminal.chatDefaultForAgents",
    summary: on(false),
  },
  {
    id: "terminal.sendShortcut",
    section: "terminal",
    labelKey: "composer.sendShortcut",
    keywords: { en: ["send", "enter", "ctrl enter", "mod enter", "line break", "shortcut"], vi: ["gửi", "phím gửi", "xuống dòng", "tổ hợp"] },
    prefKey: "s7.composer.sendShortcut",
    summary: { kind: "choice", labels: { enter: "composer.sendShortcut.enter", "mod-enter": "composer.sendShortcut.modEnter" } },
  },
  {
    id: "terminal.desktopKeyBar",
    section: "terminal",
    labelKey: "settings.term.desktopKeyBar",
    keywords: { en: ["key bar", "keys", "esc", "tab", "arrows", "desktop"], vi: ["thanh phím", "phím", "máy tính"] },
    prefKey: "s9.terminal.desktopKeyBar",
    summary: on(true),
  },
  {
    id: "terminal.touchKeys",
    section: "terminal",
    labelKey: "set4.term.touchKeys",
    keywords: { en: ["touch keys", "key row", "phone keyboard", "on screen"], vi: ["phím cảm ứng", "bàn phím điện thoại", "trên màn hình"] },
    prefKey: "s9.terminal.touchKeys",
    summary: on(true),
  },
  {
    id: "terminal.wakeLock",
    section: "terminal",
    labelKey: "set4.term.wakeLock",
    keywords: { en: ["wake lock", "screen", "sleep", "awake"], vi: ["giữ màn hình", "màn hình", "ngủ"] },
    prefKey: "s3.wakeLock",
    summary: on(true),
  },
  {
    id: "terminal.scrollback",
    section: "terminal",
    labelKey: "set4.term.scrollback",
    keywords: { en: ["scrollback", "history", "lines", "buffer"], vi: ["cuộn lại", "lịch sử", "số dòng", "bộ đệm"] },
    prefKey: "s2.historyLines",
  },
  {
    id: "terminal.cursor",
    section: "terminal",
    labelKey: "set4.term.cursor",
    keywords: { en: ["cursor", "caret", "block", "bar", "underline"], vi: ["con trỏ", "dấu nháy", "gạch chân"] },
    prefKey: "s2.cursor",
    summary: { kind: "choice", labels: { block: "set4.term.cursorBlock", bar: "set4.term.cursorBar", underline: "set4.term.cursorUnderline" } },
  },
  {
    id: "terminal.cursorBlink",
    section: "terminal",
    labelKey: "set4.term.blink",
    keywords: { en: ["blink", "cursor blink", "flashing"], vi: ["nhấp nháy", "con trỏ nhấp nháy"] },
    prefKey: "s2.cursorBlink",
    summary: on(true),
  },

  /* ---------- Notifications ---------- */
  {
    id: "alerts.waiting",
    section: "alerts",
    labelKey: "set4.notify.waiting",
    keywords: { en: ["notify waiting", "agent waits", "blocked", "needs you"], vi: ["báo khi chờ", "agent chờ", "cần bạn"] },
    prefKey: "s9.notify.waiting",
    summary: on(true),
  },
  {
    id: "alerts.error",
    section: "alerts",
    labelKey: "set4.notify.error",
    keywords: { en: ["notify error", "failures", "failed"], vi: ["báo lỗi", "lỗi", "thất bại"] },
    prefKey: "s9.notify.error",
    summary: on(true),
  },
  {
    id: "alerts.disconnected",
    section: "alerts",
    labelKey: "set4.notify.disconnected",
    keywords: { en: ["notify disconnected", "offline", "connection", "drop"], vi: ["báo mất kết nối", "ngoại tuyến", "kết nối"] },
    prefKey: "s9.notify.disconnected",
    summary: on(false),
  },
  {
    id: "alerts.os",
    section: "alerts",
    labelKey: "set4.notify.os",
    keywords: { en: ["os notifications", "system notifications", "browser permission", "desktop"], vi: ["thông báo hệ thống", "quyền trình duyệt", "máy tính"] },
    prefKey: "s9.notify.os",
    summary: on(false),
  },
  {
    id: "alerts.push",
    section: "alerts",
    labelKey: "set4.push.on",
    keywords: { en: ["push", "web push", "phone", "closed tab", "wake"], vi: ["đẩy", "thông báo đẩy", "điện thoại", "đóng thẻ", "đánh thức"] },
    prefKey: "s12.push.enabled",
    summary: on(false),
  },
  {
    id: "alerts.pushFinished",
    section: "alerts",
    labelKey: "set4.push.finished",
    keywords: { en: ["push finished", "done", "agent finished"], vi: ["đẩy khi xong", "xong việc", "agent xong"] },
    prefKey: "s12.push.finished",
    summary: on(false),
  },
  {
    id: "alerts.quiet",
    section: "alerts",
    labelKey: "set4.notify.quietOn",
    keywords: { en: ["quiet hours", "do not disturb", "silence", "night"], vi: ["giờ yên lặng", "im lặng", "ban đêm"] },
    prefKey: "s9.notify.quiet",
    summary: on(false),
  },
  {
    id: "alerts.quietStart",
    section: "alerts",
    labelKey: "set4.notify.quietFrom",
    keywords: { en: ["quiet from", "start", "quiet hours"], vi: ["yên lặng từ", "bắt đầu", "giờ yên lặng"] },
    prefKey: "s9.notify.quietStart",
  },
  {
    id: "alerts.quietEnd",
    section: "alerts",
    labelKey: "set4.notify.quietTo",
    keywords: { en: ["quiet to", "end", "quiet hours"], vi: ["yên lặng đến", "kết thúc", "giờ yên lặng"] },
    prefKey: "s9.notify.quietEnd",
  },

  /* ---------- Machines ---------- */
  {
    id: "machines.default",
    section: "machines",
    labelKey: "set4.machines.default",
    keywords: { en: ["default machine", "startup host", "last used", "open on start"], vi: ["máy mặc định", "máy khởi động", "mở khi bắt đầu"] },
    prefKey: "s9.machines.default",
  },
  {
    id: "machines.autoReconnect",
    section: "machines",
    labelKey: "set4.machines.reconnect",
    keywords: { en: ["auto reconnect", "reconnect", "retry", "drop"], vi: ["tự kết nối lại", "kết nối lại", "thử lại"] },
    prefKey: "s9.machines.autoReconnect",
    summary: on(true),
  },

  /* ---------- Keyboard ---------- */
  {
    id: "shortcuts.keyBar",
    section: "shortcuts",
    labelKey: "set4.keys.row",
    keywords: { en: ["key row", "touch keys", "reorder keys", "on screen keyboard"], vi: ["hàng phím", "phím cảm ứng", "đổi thứ tự phím"] },
    prefKey: "s3.keybar",
  },
  ...(["global", "terminal", "tabs", "dialogs"] as const).map((group) => ({
    id: `shortcuts.${group}`,
    section: "shortcuts" as const,
    labelKey: `kb.group.${group}` as MessageKey,
    keywords: { en: ["shortcut", "key binding", group], vi: ["phím tắt", "gán phím", group] },
    prefKey: "s3.bindings",
  })),

  /* ---------- Quick replies ---------- */
  {
    id: "replies.list",
    section: "replies",
    labelKey: "set4.replies.label",
    keywords: { en: ["quick replies", "templates", "canned replies", "prompt library"], vi: ["trả lời nhanh", "mẫu", "thư viện"] },
    prefKey: "s7.quickReplies",
  },
];

/** The entry for `id`, or null when no row carries that name (an old link, a typo). */
export function settingById(id: string): SettingMeta | null {
  return SETTING_META.find((meta) => meta.id === id) ?? null;
}

const fold = (text: string): string => foldWithMap(text).folded;

/** The query as folded words; "font size" is two words that both have to land. */
const wordsOf = (query: string): string[] => fold(query).split(/[^\p{L}\p{N}]+/u).filter((word) => word !== "");

const wordSet = (text: string): string[] => fold(text).split(/[^\p{L}\p{N}]+/u).filter((word) => word !== "");

const ownWordsOf = (meta: SettingMeta): string[] => wordSet([meta.id, meta.prefKey, ...meta.keywords.en, ...meta.keywords.vi].join(" "));

const sectionWordsOf = (section: SettingsSection): string[] =>
  wordSet([section, ...(SECTION_META.find((info) => info.id === section)?.keywords ?? [])].join(" "));

/** 3: every word is one of the row's own words; 2: a word of the row's own starts with it; 1: only the section's words carry it. */
const rankOf = (tokens: readonly string[], own: readonly string[], section: readonly string[]): number => {
  if (tokens.every((token) => own.includes(token))) return 3;
  if (tokens.every((token) => own.some((word) => word.startsWith(token)))) return 2;
  if (tokens.every((token) => section.some((word) => word === token || word.startsWith(token)))) return 1;
  return 0;
};

/**
 * The rows `query` names, best first: case- and diacritic-insensitive, and every word of the query has to land on a whole
 * word of the row (or a word starting with it — "font" finds "fontsize" but "chu" does not find "chung"). A row whose own
 * id or keywords carry the words ranks above one found only through its section's words, which is how "font" puts
 * Terminal's font size above the rest of Terminal, and "chữ" above General's "chung". Rows of equal rank keep the page's order.
 */
export function matchSettings(query: string): SettingMeta[] {
  const tokens = wordsOf(query);
  if (tokens.length === 0) return [];
  const hits: { meta: SettingMeta; rank: number; at: number }[] = [];
  for (const [at, meta] of SETTING_META.entries()) {
    const rank = rankOf(tokens, ownWordsOf(meta), sectionWordsOf(meta.section));
    if (rank > 0) hits.push({ meta, rank, at });
  }
  return hits.sort((a, b) => b.rank - a.rank || a.at - b.at).map((hit) => hit.meta);
}

/** What a result may say about a row's value; `null` when the value is not cheap to state (a list, a time, a free text). */
export type SettingValue =
  | { readonly kind: "switch"; readonly on: boolean }
  | { readonly kind: "unit"; readonly value: number; readonly unit: "px" | "%" }
  | { readonly kind: "label"; readonly labelKey: MessageKey };

/** The row's value from what is stored (null: nothing stored yet), or null when the row says nothing cheap. */
export function settingValue(meta: SettingMeta, stored: PrefValue | null): SettingValue | null {
  const summary = meta.summary;
  if (!summary) return null;
  if (summary.kind === "switch") return { kind: "switch", on: typeof stored === "boolean" ? stored : summary.fallback };
  if (summary.kind === "unit") return typeof stored === "number" ? { kind: "unit", value: stored, unit: summary.unit } : null;
  const labelKey = typeof stored === "string" ? summary.labels[stored] : undefined;
  return labelKey ? { kind: "label", labelKey } : null;
}
