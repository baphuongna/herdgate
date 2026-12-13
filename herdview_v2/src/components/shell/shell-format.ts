/*
 * Pure helpers for the Sketch-A shell and right Agent panel (ticket 01): no DOM, no React,
 * directly tested by `test/shell-model.test.ts`.
 */
import type { MessageKey } from "../../lib/i18n.ts";
import { shortPath } from "../../lib/client/pane-label.ts";

export type MarkTone = "waiting" | "running" | "done" | "idle";

export function paneToneOf(state: string | null | undefined, waiting = false): MarkTone {
  if (waiting || state === "blocked" || state === "waiting") return "waiting";
  if (state === "working" || state === "running") return "running";
  if (state === "done" || state === "finished") return "done";
  return "idle";
}

/** Expected-answer hint for a waiting agent row in the sidebar ("Needs you"), from the agent's own message. */
export function answerHintKeyOf(msg: string | undefined): MessageKey {
  if (!msg) return "shell.hintReply";
  const text = msg.toLowerCase();
  if (/\b(y\/n|yes\/no|proceed\??|allow\b|confirm\b|approve\b|continue\??)\b/.test(text)) return "shell.hintYesNo";
  if (/\b(choose|select|pick|option|1\.|\[1\])\b/.test(text)) return "shell.hintChoose";
  return "shell.hintReply";
}

/** Compact age like "38s", "2m", "14m", "2h", "3d"; null when the timestamp is missing or in the future. */
export function compactAge(sinceMs: number | null | undefined, now = Date.now()): string | null {
  if (sinceMs == null || !Number.isFinite(sinceMs)) return null;
  const deltaSec = Math.floor((now - sinceMs) / 1000);
  if (deltaSec < 0) return null;
  if (deltaSec < 60) return `${Math.max(1, deltaSec)}s`;
  const min = Math.floor(deltaSec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  return `${Math.floor(hr / 24)}d`;
}

export interface PaneLinesInput {
  /** The pane's readable name (pane-label.ts). */
  readonly label: string;
  /** The detected agent ("pi", "claude"); null for a plain shell. */
  readonly program: string | null;
  /** The space (workspace) the pane sits in. */
  readonly space: string | null;
  readonly cwd: string | null;
  readonly branch: string | null;
  /** The only pane of its space: the row stands for the space and takes its name. */
  readonly lone: boolean;
  /** pane-label.ts found no name at all (a bare number or id). */
  readonly untitled?: boolean;
  /** 1-based place among its siblings, for a pane that has no name of its own. */
  readonly index?: number;
}

const same = (a: string | null | undefined, b: string | null | undefined): boolean =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** The label only repeats what the row already says: the program, the space or the folder. */
function redundant(label: string, input: PaneLinesInput): boolean {
  const lower = label.trim().toLowerCase();
  if (same(label, input.program) || same(label, input.space)) return true;
  const folder = input.cwd?.split(/[\\/]+/).filter(Boolean).at(-1) ?? null;
  if (folder && same(label, folder)) return true;
  // An agent's own title around the folder or space ("π - herdgate").
  return !!input.program && [input.space, folder].some((name) => !!name && name.length > 1 && lower.includes(name.toLowerCase()));
}

/**
 * Ticket 16 (sketch B): a pane row's main line and its faint second line (program · title · folder · branch),
 * without saying a thing twice. A lone pane stands for its space: the space names the row.
 */
export function paneLinesOf(input: PaneLinesInput): { title: string; sub: string | null; numbered: number | null } {
  const dull = input.untitled === true || redundant(input.label, input);
  // A shell named only after its folder or space says nothing its siblings do not: the UI numbers it ("Shell 2").
  const numbered = !input.lone && dull && !input.program && input.index !== undefined ? input.index : null;
  const title = input.lone && input.space ? input.space : dull && input.program ? input.program : input.label;
  const extra = input.lone && !dull && !same(input.label, title) ? input.label : null;
  const parts = [input.program, extra, input.cwd ? shortPath(input.cwd) : null, input.branch].filter((part): part is string => !!part && part.trim() !== "");
  return { title, sub: parts.length > 0 ? parts.join(" · ") : null, numbered };
}

const STATE_KEY: Readonly<Record<MarkTone, MessageKey>> = {
  waiting: "shell.state.waiting",
  running: "shell.state.running",
  done: "shell.state.done",
  idle: "shell.state.idle",
};

/** The state word for a pane row and how long it has held, when the board's clock knows. */
export function paneStateOf(tone: MarkTone, sinceMs: number | null | undefined, now = Date.now()): { key: MessageKey; age: string | null } {
  return { key: STATE_KEY[tone], age: compactAge(sinceMs, now) };
}
