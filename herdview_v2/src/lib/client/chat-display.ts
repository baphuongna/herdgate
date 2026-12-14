/*
 * learn-04: how much of the agent's work the chat shows — Full / Collapse tool calls / Collapse turns (Paseo's Chat
 * display setting and its fold model: the live turn renders flat while it runs and folds when it ends; a turn the reader
 * opened stays open; read and re-worded, nothing copied). Pure: grouping, projection, the summary text and the pref reader.
 * The view (`components/workbench/ChatTranscript.tsx`) only draws what `projectTurns` hands it.
 */
import { getPref, setPref } from "./prefs.ts";
import type { TranscriptEntry } from "../protocol/transcript.ts";

export type ChatDisplay = "full" | "collapse-tools" | "collapse-turns";
export const CHAT_DISPLAY_LEVELS: readonly ChatDisplay[] = ["full", "collapse-tools", "collapse-turns"];
export const CHAT_DISPLAY_PREF = "chat.display";
/** The default is today's look (L4): consecutive tool calls in one card, a row each. */
export const CHAT_DISPLAY_DEFAULT: ChatDisplay = "collapse-tools";

type ToolEntry = Extract<TranscriptEntry, { kind: "tool" }>;
type ProseEntry = Exclude<TranscriptEntry, { kind: "tool" }>;

/** A stored value as a level, or the default for a value this build does not know. */
export function chatDisplayOf(value: string): ChatDisplay {
  return (CHAT_DISPLAY_LEVELS as readonly string[]).includes(value) ? (value as ChatDisplay) : CHAT_DISPLAY_DEFAULT;
}

/** The stored level, or the default. */
export function readChatDisplay(): ChatDisplay {
  return chatDisplayOf(getPref<string>(CHAT_DISPLAY_PREF, CHAT_DISPLAY_DEFAULT));
}

export function writeChatDisplay(level: ChatDisplay): void {
  setPref(CHAT_DISPLAY_PREF, level);
}

/** One turn: the user's line, then everything the agent did until the next user line. */
export interface Turn {
  /** The user entry's id, or `lead` for what precedes the first user line (an old session's tail). */
  readonly id: string;
  readonly user: TranscriptEntry | null;
  /** The turn's own entries in file order (the user line first when there is one): what a flat turn draws. */
  readonly entries: readonly TranscriptEntry[];
  readonly prose: readonly ProseEntry[];
  readonly tools: readonly ToolEntry[];
  /** The last turn while its last tool call is still running: it renders flat and folds when the call ends. */
  readonly live: boolean;
}

/** Turns in file order; a turn opens at every `user` entry. `running` marks the last turn live (its last call runs). */
export function groupTurns(entries: readonly TranscriptEntry[]): Turn[] {
  type OpenTurn = { id: string; user: TranscriptEntry | null; entries: TranscriptEntry[]; prose: ProseEntry[]; tools: ToolEntry[] };
  const turns: OpenTurn[] = [];
  let current: OpenTurn | null = null;
  for (const entry of entries) {
    if (entry.kind === "user" || current === null) {
      current = { id: entry.kind === "user" ? entry.id : "lead", user: entry.kind === "user" ? entry : null, entries: [], prose: [], tools: [] };
      turns.push(current);
    }
    current.entries.push(entry);
    if (entry.kind === "tool") current.tools.push(entry);
    else if (entry.kind !== "user") current.prose.push(entry);
  }
  return turns.map((turn, index) => ({
    ...turn,
    live: index === turns.length - 1 && turn.tools.at(-1)?.status === "running",
  }));
}

/** What the view draws: an entry row, or a turn's summary row. */
export type DisplayRow = { readonly kind: "entry"; readonly entry: TranscriptEntry } | { readonly kind: "summary"; readonly turn: Turn };

/**
 * The rows for a level. `full`: every entry, each tool call its own row (the view draws no card around a run).
 * `collapse-tools`: the same rows, consecutive calls in one card (today's look); `full`: a card per call. `collapse-turns`:
 * an ended turn with tools is its user line plus one summary row; a turn the reader opened (`openRows`) keeps that
 * summary as its disclosure and shows its rows under it; the live turn and a turn without tools stay flat.
 */
export function projectTurns(turns: readonly Turn[], level: ChatDisplay, openRows: ReadonlySet<string> = new Set()): DisplayRow[] {
  const rows: DisplayRow[] = [];
  for (const turn of turns) {
    if (level !== "collapse-turns" || turn.live || turn.tools.length === 0) {
      for (const entry of turn.entries) rows.push({ kind: "entry", entry });
      continue;
    }
    if (turn.user) rows.push({ kind: "entry", entry: turn.user });
    rows.push({ kind: "summary", turn });
    if (openRows.has(turn.id)) for (const entry of turn.entries) if (entry.kind !== "user") rows.push({ kind: "entry", entry });
  }
  return rows;
}

/** Whether consecutive tool rows share one card at this level (today's look); Full gives every call its own card. */
export function groupsTools(level: ChatDisplay): boolean {
  return level !== "full";
}

/** The summary's duration: the sum of the turn's real call durations (a call without one counts 0). */
export function turnDurationMs(turn: Turn): number {
  return turn.tools.reduce((sum, tool) => sum + (tool.durationMs ?? 0), 0);
}

/** "7 tools · 2m 10s" — the count and the duration in the tool row's own format. */
export function turnSummaryText(turn: Turn, count: (n: number) => string): string {
  const n = turn.tools.length;
  const ms = turnDurationMs(turn);
  return `${count(n)} · ${formatDuration(ms)}`;
}

/** A failed turn: its last call ended in error (the summary row carries the error badge). */
export function turnFailed(turn: Turn): boolean {
  return turn.tools.at(-1)?.status === "error";
}

/** The tool row's duration format (moved here so the summary and the row agree). */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
}
