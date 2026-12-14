/*
 * learn-05: the chat outline's model (from Paseo's chat outline: a rail of ticks, one per prompt, capped, partitioned
 * proportionally; only a long chat shows it). Pure: the prompts, the ticks, which prompt is the one in view. Read and
 * re-worded, nothing copied. The rail itself is `ui/chat/ChatOutline.tsx`.
 */
import type { TranscriptEntry } from "../protocol/transcript.ts";

/** Ticks on the rail at most; more prompts share a tick. */
export const OUTLINE_MAX_TICKS = 24;
/** Fewer prompts than this: no rail (a short chat needs no outline). */
export const OUTLINE_MIN_PROMPTS = 3;
/** How much of a prompt the list shows. */
export const PROMPT_CHARS = 80;
/** A prompt's bubble may sit this far below the scroller's top edge and still count as passed; also the edge of "at the end". */
export const OUTLINE_EDGE_PX = 48;

export interface Prompt {
  readonly id: string;
  /** The user's line on one line, clipped to PROMPT_CHARS. */
  readonly text: string;
  /** The user line's timestamp as the adapter read it (ISO), for the list's age. */
  readonly at: string | null;
  readonly index: number;
}

/** A tick covers prompts [index, index + count). */
export interface Tick {
  readonly index: number;
  readonly count: number;
}

export function promptText(text: string): string {
  const one = text.replace(/\s+/g, " ").trim();
  return one.length > PROMPT_CHARS ? `${one.slice(0, PROMPT_CHARS - 1)}…` : one;
}

/** The prompts in file order: every user line. */
export function promptsOf(entries: readonly TranscriptEntry[]): Prompt[] {
  const prompts: Prompt[] = [];
  for (const entry of entries) {
    if (entry.kind !== "user") continue;
    prompts.push({ id: entry.id, text: promptText(entry.text), at: entry.at, index: prompts.length });
  }
  return prompts;
}

/** One tick per prompt up to `max`; beyond it, `max` ticks over proportional, contiguous ranges that cover every prompt. */
export function outlineTicks(promptCount: number, max: number = OUTLINE_MAX_TICKS): Tick[] {
  if (promptCount <= 0) return [];
  const n = Math.min(promptCount, max);
  const range = (i: number): Tick => ({ index: Math.floor((i * promptCount) / n), count: Math.floor(((i + 1) * promptCount) / n) - Math.floor((i * promptCount) / n) });
  return Array.from({ length: n }, (_, i) => range(i));
}

export function showOutline(promptCount: number): boolean {
  return promptCount >= OUTLINE_MIN_PROMPTS;
}

/** The tick holding a prompt, or -1 when the ticks do not cover it. */
export function tickIndexOf(ticks: readonly Tick[], promptIndex: number): number {
  return ticks.findIndex((tick) => promptIndex >= tick.index && promptIndex < tick.index + tick.count);
}

/**
 * The prompt being read, from scroll offsets (tops are offsets within the content). Nothing scrolled: the start, the
 * first. At the end of the transcript: the lowest prompt that has entered the viewport — the running turn, however
 * short it is. Elsewhere: the last prompt whose bubble sits at or above the top edge plus the bias (the heading the
 * reader has passed); above the first prompt, the first one is next (0).
 */
export function promptInView(tops: readonly number[], scrollTop: number, height: number, atEnd: boolean, edge: number = OUTLINE_EDGE_PX): number {
  if (scrollTop <= 0) return 0;
  const last = (limit: number): number => {
    let found = 0;
    for (let i = 0; i < tops.length; i++) if (tops[i]! <= limit) found = i;
    return found;
  };
  return atEnd ? last(scrollTop + height) : last(scrollTop + edge);
}
