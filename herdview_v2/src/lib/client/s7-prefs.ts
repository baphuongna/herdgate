/*
 * Slice S7a's per-device preferences (F19 quick replies, F34 dictation language), plus the pure helpers
 * the chat shell's panels use. Nothing here talks to a backend: these are readings and insertions of
 * text into a draft, never sends.
 *
 * Keys live under the `s7.` namespace through `prefs.ts` (which owns the store and the subscription),
 * so this slice adds no key to the shared union and no other slice reads its values. The module is
 * dependency-free in the Node sense except for `prefs.ts`, so its readers are unit-tested directly.
 */

import { formatSince, stateWordKey } from "./agent-clock.ts";
import { LANE_WORD_KEY } from "./pane-lane.ts";
import { getPref, setPref, subscribePrefs, type PrefValue } from "./prefs.ts";
import type { MessageKey } from "../i18n.ts";

/** F19: the device's quick-reply strings, in the order they are offered. */
export const QUICK_REPLIES_PREF = "s7.quickReplies";
/** F34: the language a dictation result is asked for (`""` asks the browser to decide). */
export const DICTATION_LANG_PREF = "s7.dictationLang";
/**
 * The Agents view's own mode, per device: `"board"`, `"list"` or `"subagents"` (the tree replaces the
 * board). D04 (05/12/2026): below 768 px the toolbar's view switch is hidden, so the app's ⋯ menu opens
 * the view straight in one mode or the other by writing this preference before the view mounts.
 */
export const AGENTS_VIEW_PREF = "s9.agents.view";
export type AgentsViewPref = "board" | "list" | "subagents";
/** The stored mode, or `"board"` for a value this build does not know. */
export function readAgentsView(): AgentsViewPref {
  const stored = getPref<string>(AGENTS_VIEW_PREF, "board");
  return stored === "list" || stored === "subagents" ? stored : "board";
}
/** learn-01: which key sends from a multiline chat field; the other one, and Shift+Enter, make a line break. */
export const SEND_SHORTCUT_PREF = "s7.composer.sendShortcut";
export type SendShortcutPref = "enter" | "mod-enter";
/** The stored shortcut, or `"enter"` for a value this build does not know. */
export function readSendShortcut(): SendShortcutPref {
  return getPref<string>(SEND_SHORTCUT_PREF, "enter") === "mod-enter" ? "mod-enter" : "enter";
}
export function writeSendShortcut(shortcut: SendShortcutPref): void {
  setPref(SEND_SHORTCUT_PREF, shortcut === "mod-enter" ? "mod-enter" : "enter");
}

/**
 * F19's default set: short replies a person watching an agent sends most, not a guess about the
 * agent's own vocabulary. A device that edits the list replaces it; an empty list is a real choice
 * (the dock then shows only the editor).
 */
export const DEFAULT_QUICK_REPLIES: readonly string[] = [
  "yes",
  "no",
  "continue",
  "stop",
  "explain",
  "show me the diff",
];

/** The most one quick reply may carry: a chip is an insertion, not a document transport. */
export const QUICK_REPLY_MAX = 200;
/** How many replies one device may keep. */
export const QUICK_REPLY_LIMIT = 12;

/**
 * Clean a stored or edited list: trim each entry, drop empty and over-long ones, remove duplicates
 * (case-insensitively, keeping the first spelling) and cap the count. Written as a pure function so
 * the dock's editor and the reader agree on what a valid list is.
 */
export function cleanQuickReplies(input: readonly unknown[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of input) {
    if (typeof item !== "string") continue;
    const value = item.replace(/\s+/g, " ").trim().slice(0, QUICK_REPLY_MAX);
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= QUICK_REPLY_LIMIT) break;
  }
  return out;
}

/** The device's list, or the default one when nothing valid is stored. */
export function readQuickReplies(): string[] {
  return cleanQuickReplies(getPref<string[]>(QUICK_REPLIES_PREF, [...DEFAULT_QUICK_REPLIES]));
}

export function writeQuickReplies(replies: readonly string[]): void {
  setPref(QUICK_REPLIES_PREF, cleanQuickReplies(replies));
}

/**
 * F19: insert `text` into a draft at the caret. A chip inserts, it never sends: the returned string is
 * what the composer's field shows. `selectionStart/End` are the field's own selection when the dock
 * knows them; without them the insertion lands at the end. One separating space is added where the
 * neighbouring characters would otherwise run together.
 */
export function insertIntoDraft(draft: string, text: string, selection?: { start: number; end: number }): string {
  const insert = text.trim();
  if (!insert) return draft;
  const length = draft.length;
  const start = Math.min(Math.max(0, selection?.start ?? length), length);
  const end = Math.min(Math.max(start, selection?.end ?? length), length);
  const before = draft.slice(0, start);
  const after = draft.slice(end);
  const lead = before && !/[\s\n]$/.test(before) ? " " : "";
  const trail = after && !/^[\s\n]/.test(after) ? " " : "";
  return `${before}${lead}${insert}${trail}${after}`;
}

/** Where the caret goes after `insertIntoDraft` with the same arguments: right after the inserted text. */
export function caretAfterInsert(draft: string, text: string, selection?: { start: number; end: number }): number {
  const insert = text.trim();
  const length = draft.length;
  const start = Math.min(Math.max(0, selection?.start ?? length), length);
  if (!insert) return start;
  const end = Math.min(Math.max(start, selection?.end ?? length), length);
  const before = draft.slice(0, start);
  const lead = before && !/[\s\n]$/.test(before) ? 1 : 0;
  return start + lead + insert.length;
}

// ---- F19/F34: whose composer field a dock's insertion may touch ----

/**
 * The composer field of the pane a dock belongs to, or null when that pane's bar is closed. The dock
 * is mounted beside its pane inside the terminal panel, and that pane is the panel's *first* pane
 * (`TerminalPane` draws the docked pane before any split), so the search stops there instead of
 * taking the document's first `.hv-terminal-composer`: with two panes drawn, the other pane's
 * composer — the one a document-wide query finds when the docked pane's bar is closed — must never
 * be the field a chip reads a caret from or sets one on. `dock` is any node inside that panel (the
 * dock's own element), the same anchor `TerminalPeek.localScroller` uses for the pane's scroller.
 */
export function dockedComposerField(dock: { parentElement: ParentNode | null } | null): HTMLTextAreaElement | null {
  const panel = dock?.parentElement ?? null;
  const pane = panel?.querySelector<HTMLElement>("[data-rszc-panel]") ?? null;
  return pane?.querySelector<HTMLTextAreaElement>(".hv-terminal-composer textarea") ?? null;
}

/** A stored language tag, or `""` (the browser's own default) when it is not shaped like one. */
export function readDictationLang(): string {
  const value = getPref<string>(DICTATION_LANG_PREF, "");
  return /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(value) ? value : "";
}

export function writeDictationLang(lang: string): void {
  setPref<string>(DICTATION_LANG_PREF, /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(lang) ? lang : "");
}

/** Re-read `key` whenever any preference changes (the dock's editor and the list share one store). */
export function subscribeS7Prefs(listener: () => void): () => void {
  return subscribePrefs(listener);
}

/** For callers that only need the stored value in the shared shape. */
export const s7Pref = <T extends PrefValue>(key: string, fallback: T): T => getPref(key, fallback);

// ---- A03: the read-only peek's scroll bookkeeping ----

/**
 * Where the pane's reading position came from. `herdr` is the pane's own reported
 * `scroll.offset_from_bottom` (Herdr TUI `PaneInfo.scroll`); `local` is this page's own scroll position
 * for the visible mirror, used when the pane reports none (herdr-core has no such field); `none` is a
 * pane this page has no reading position for. The peek never moves either one: it records the value
 * before it opens and compares it after it closes, and says which of the two it compared.
 */
export type ScrollOrigin = "herdr" | "local" | "none";

export interface ScrollMark {
  origin: ScrollOrigin;
  offset: number | null;
}

export interface ScrollSource {
  /** `TerminalMeta.scrollOffset`: the pane's own `offset_from_bottom`. */
  herdrOffset?: number;
  /** This page's scroll position for the visible mirror, in pixels, when it can be read. */
  localOffset?: number | null;
}

/** The reading position to compare around a peek, preferring the pane's own number. */
export function scrollMark(source: ScrollSource | undefined | null): ScrollMark {
  if (source && typeof source.herdrOffset === "number" && Number.isFinite(source.herdrOffset)) {
    return { origin: "herdr", offset: Math.max(0, Math.round(source.herdrOffset)) };
  }
  if (source && typeof source.localOffset === "number" && Number.isFinite(source.localOffset)) {
    return { origin: "local", offset: Math.max(0, Math.round(source.localOffset)) };
  }
  return { origin: "none", offset: null };
}

/** Whether the position survived the peek, and what the overlay reports for it. */
export function compareScroll(before: ScrollMark, after: ScrollMark): { preserved: boolean | null; text: string } {
  if (before.offset === null || after.offset === null || before.origin !== after.origin) {
    return { preserved: null, text: "Reading position: not reported for this pane, so it could not be compared." };
  }
  const preserved = before.offset === after.offset;
  const name = before.origin === "herdr" ? "Herdr scroll offset" : "this page's scroll position (local, not Herdr's)";
  return {
    preserved,
    text: preserved
      ? `Reading position kept: ${name} ${before.offset}.`
      : `Reading position moved: ${name} ${before.offset} → ${after.offset}.`,
  };
}

/** A03: one peek session's reading-position baseline, keyed by the pane it was taken for. */
export interface PeekBaseline {
  key: string;
  mark: ScrollMark;
}

/**
 * Record the baseline once per peek session (per pane): the first record wins, so an offset the pane
 * reports *while the peek is open* never rewrites it — "kept/moved" at close is always measured
 * against where the reader was when the peek opened. A peek that closed and opened again starts a
 * new session (`null`) and records fresh; a pane switch mid-session re-records for the new pane,
 * because the old mark would compare two different panes' positions.
 */
export function peekBaseline(state: PeekBaseline | null, key: string, source: ScrollSource | null | undefined): PeekBaseline {
  return state?.key === key ? state : { key, mark: scrollMark(source) };
}

/**
 * A03: the read the peek asks for. The Herdr TUI answers `pane.read` with ANSI for the visible screen;
 * herdr-core has no `pane.read`, so it answers `terminal.read` with text and a completeness note. Both
 * are reads: no attach, so no size and no focus leaves this page.
 */
export function peekReadParams(backend: "hc" | "tui", id: string, lines = 200): { method: "pane.read" | "terminal.read"; params: Record<string, unknown> } {
  return backend === "tui"
    ? { method: "pane.read", params: { pane_id: id, source: "visible", format: "ansi" } }
    : { method: "terminal.read", params: { terminal: id, lines } };
}

// ---- F39: what an outcome badge may claim from a pane's reported state ----

export type OutcomeState = "working" | "blocked" | "done" | "idle";

export interface OutcomeBadge {
  /** The badge's word, as the pane lane's i18n key (D05: the same table every state surface reads). */
  wordKey: MessageKey;
  state: OutcomeState;
  /** The agent's own `msg`, the turn count, or how long the state has held. */
  detail?: string;
  tone: "info" | "success" | "warning" | "neutral";
}

/** The states a `Status`/`agent_status` can report; anything else is no state at all. */
export function knownState(state: string | null | undefined): OutcomeState | null {
  return state === "working" || state === "idle" || state === "blocked" || state === "done" ? state : null;
}

/**
 * What the badge says, or null when the pane reports no state. `confirmed` is the inventory's own
 * freshness: a row the host stopped confirming must not present its remembered state as a result.
 * `restedAt` is the page's own observation of a working → at-rest edge (a finished turn); it only
 * affects the detail line, never the word.
 */
export function outcomeOf(input: {
  status: { state: string; msg?: string; progress?: number; kind?: string } | null | undefined;
  confirmed: boolean;
  now: number;
  since: number | null;
  restedAt?: number | null;
}): OutcomeBadge | null {
  const state = knownState(input.status?.state ?? null);
  if (!input.confirmed || state === null) return null;
  const held = input.since !== null ? formatSince(input.since) : null;
  const msg = input.status?.msg?.trim();
  if (state === "blocked") {
    return { wordKey: LANE_WORD_KEY.waiting, state, ...(msg ? { detail: msg } : held ? { detail: `waiting ${held}` } : {}), tone: "warning" };
  }
  if (state === "working") {
    return { wordKey: LANE_WORD_KEY.running, state, ...(msg ? { detail: msg } : held ? { detail: `working ${held}` } : {}), tone: "info" };
  }
  if (state === "done") return { wordKey: LANE_WORD_KEY.done, state, ...(held ? { detail: `finished ${held}` } : {}), tone: "success" };
  // `idle` is at rest: a pane that came back to rest after this page watched it work finished a turn
  // (an edge this page saw, so the finished word is sourced); otherwise it is simply "rảnh".
  return input.restedAt != null
    ? { wordKey: LANE_WORD_KEY.done, state, detail: `at rest after ${formatSince(input.now - input.restedAt)}`, tone: "success" }
    : { wordKey: LANE_WORD_KEY.idle, state, ...(held ? { detail: `ready ${held}` } : {}), tone: "neutral" };
}

/** The i18n key of the word a row's own state maps to, for a plain-text fallback (no badge, no claim):
 *  a reported state is its lane's word, no state is "chưa biết". */
export function outcomeWordKeyOf(state: string | null | undefined): MessageKey {
  const known = knownState(state);
  return known ? stateWordKey(known) : LANE_WORD_KEY.unknown;
}
