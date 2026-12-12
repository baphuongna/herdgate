/*
 * Parses numbered choice prompts shown on an agent pane's screen (`pane.read` / `terminal.read` /
 * `status.msg`) so the Agent panel and Chat waiting card offer the pane's real choices (with their
 * own labels) and send the matching number key instead of typing a Quick Reply word like "yes".
 *
 * Pure module (no React, no DOM): unit-tested in Node against real prompt shapes from repo fixtures.
 */

export interface PromptChoice {
  /** Single-digit 1-based choice key as drawn on screen ("1".."9"). */
  readonly key: string;
  /** Choice label as drawn on screen, with cursor marker and number prefix removed. */
  readonly label: string;
  /** True when the line carried a selection cursor indicator (❯, ›, >, →). */
  readonly selected: boolean;
}

export interface ParsedPromptChoices {
  /** Prompt line immediately preceding choice 1, when it reads as a question/prompt. */
  readonly question: string | null;
  readonly choices: readonly PromptChoice[];
}

export type AnswerOption =
  | { readonly kind: "number"; readonly key: string; readonly label: string; readonly recommended: boolean }
  | { readonly kind: "quick"; readonly text: string; readonly label: string; readonly recommended: boolean };

export interface ResolvedAnswerChoices {
  readonly source: "screen" | "quick";
  readonly question: string | null;
  readonly options: readonly AnswerOption[];
}

const ANSI_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[P^_][\s\S]*?(?:\x07|\x1b\\)|\x1b[@-Z\\-_]/g;
const CHOICE_RE = /^(\s*)(?:([❯›>→])\s+)?([1-9])\.\s+(\S.*)$/;
const BORDER_RE = /^[\s─━═\-╭╮╰╯┌┐└┘│┃]+$/;
const HINT_RE = /^(?:esc|enter|tab|↑↓|arrow|press)\b/i;
const PROMPT_VERB_RE = /\b(?:proceed|allow|approve|confirm|choose|select|continue)\b/i;

const MAX_TRAILING_LINES = 4;
const MAX_CONTINUATION_LINES = 2;
const MAX_SCREEN_SCAN_LINES = 48;

/** Strips terminal escape sequences while preserving line breaks and visible characters. */
export function stripAnsi(text: string): string {
  return text.replace(ANSI_RE, "");
}

function isContinuation(line: string, minIndent: number): boolean {
  const trimmed = line.trim();
  if (!trimmed || BORDER_RE.test(trimmed) || CHOICE_RE.test(line) || HINT_RE.test(trimmed)) return false;
  const indent = line.length - line.trimStart().length;
  return indent > minIndent;
}

function looksLikeQuestion(line: string | null): boolean {
  if (!line) return false;
  const trimmed = line.trim();
  return trimmed.endsWith("?") || PROMPT_VERB_RE.test(trimmed);
}

/**
 * Extracts a sequential `1. ... / 2. ... / ... / n.` choice prompt near the bottom of `screenText`.
 * Returns `null` when no active numbered prompt is detected so callers fall back cleanly to Quick Replies.
 */
export function parsePromptChoices(screenText: string | null | undefined): ParsedPromptChoices | null {
  if (!screenText) return null;
  const rawLines = stripAnsi(screenText).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").map((line) => line.trimEnd());
  while (rawLines.length > 0 && rawLines[rawLines.length - 1]!.trim() === "") rawLines.pop();
  if (rawLines.length < 2) return null;

  const lines = rawLines.length > MAX_SCREEN_SCAN_LINES ? rawLines.slice(-MAX_SCREEN_SCAN_LINES) : rawLines;

  // Locate the last numbered choice line near the bottom of the screen.
  let lastChoiceIdx = -1;
  let nonEmptyAfter = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    if (CHOICE_RE.test(line)) {
      lastChoiceIdx = i;
      break;
    }
    if (line.trim() !== "") {
      nonEmptyAfter += 1;
      if (nonEmptyAfter > MAX_TRAILING_LINES) return null;
    }
  }
  if (lastChoiceIdx < 0) return null;

  const lastMatch = CHOICE_RE.exec(lines[lastChoiceIdx]!)!;
  const totalCount = Number(lastMatch[3]);
  if (totalCount < 2 || totalCount > 9) return null;

  // Collect sequential items walking upward from `totalCount` down to 1.
  const collected: Array<{ num: number; label: string; selected: boolean; numCol: number; lineIdx: number }> = [];
  let expected = totalCount;
  let cursor = lastChoiceIdx;
  let pendingContinuations: string[] = [];

  while (cursor >= 0 && expected >= 1) {
    const line = lines[cursor]!;
    const match = CHOICE_RE.exec(line);
    if (match) {
      const num = Number(match[3]);
      if (num !== expected) return null;
      const leadIndent = match[1]!.length + (match[2] ? 2 : 0);
      const continuations = pendingContinuations.slice().reverse();
      // Reject pending lines that weren't actually indented deeper than this item's number column.
      if (continuations.some((cont) => !isContinuation(cont, leadIndent))) return null;
      const fullLabel = [match[4]!.trim(), ...continuations.map((c) => c.trim())].join(" ");
      collected.push({ num, label: fullLabel, selected: Boolean(match[2]), numCol: leadIndent, lineIdx: cursor });
      pendingContinuations = [];
      expected -= 1;
      cursor -= 1;
      continue;
    }
    // Allow up to MAX_CONTINUATION_LINES wrapped lines between consecutive items (not before item 1).
    if (line.trim() === "" || pendingContinuations.length >= MAX_CONTINUATION_LINES) return null;
    pendingContinuations.push(line);
    cursor -= 1;
  }

  if (expected !== 0 || collected.length !== totalCount) return null;
  collected.reverse();

  // Attach any wrapped continuation lines immediately below the last choice.
  const lastItem = collected[collected.length - 1]!;
  let afterIdx = lastChoiceIdx + 1;
  const tailExtras: string[] = [];
  while (afterIdx < lines.length && tailExtras.length < MAX_CONTINUATION_LINES && isContinuation(lines[afterIdx]!, lastItem.numCol)) {
    tailExtras.push(lines[afterIdx]!.trim());
    afterIdx += 1;
  }
  if (tailExtras.length > 0) {
    lastItem.label = [lastItem.label, ...tailExtras].join(" ");
  }

  // Remaining non-empty trailing lines after the prompt block must stay small (footer/hints only).
  let trailingLines = 0;
  for (let i = afterIdx; i < lines.length; i++) {
    if (lines[i]!.trim() !== "") trailingLines += 1;
  }
  if (trailingLines > MAX_TRAILING_LINES - 1) return null;

  // Find the prompt/question line just above choice 1 (skipping blank/border lines).
  let questionLine: string | null = null;
  for (let i = collected[0]!.lineIdx - 1; i >= Math.max(0, collected[0]!.lineIdx - 3); i--) {
    const trimmed = lines[i]!.trim();
    if (!trimmed || BORDER_RE.test(trimmed)) continue;
    questionLine = trimmed;
    break;
  }

  const hasCursor = collected.some((item) => item.selected);
  if (!hasCursor && !looksLikeQuestion(questionLine)) return null;

  return {
    question: looksLikeQuestion(questionLine) ? questionLine : null,
    choices: collected.map((item) => ({
      key: String(item.num),
      label: item.label,
      selected: item.selected,
    })),
  };
}

/**
 * Resolves the buttons to show for a waiting pane:
 *   1. Numbered prompt choices parsed from `screenText` (pane.read / terminal.read), or `statusMsg`.
 *   2. Configured Quick Replies only when no numbered choice list is detected.
 */
export function resolveAnswerChoices(input: {
  readonly screenText?: string | null;
  readonly statusMsg?: string | null;
  readonly quickReplies: readonly string[];
  readonly maxQuick?: number;
}): ResolvedAnswerChoices {
  const parsed = parsePromptChoices(input.screenText) ?? parsePromptChoices(input.statusMsg);
  if (parsed && parsed.choices.length >= 2) {
    const anySelected = parsed.choices.some((c) => c.selected);
    return {
      source: "screen",
      question: parsed.question,
      options: parsed.choices.map((choice, index) => ({
        kind: "number",
        key: choice.key,
        label: choice.label,
        recommended: anySelected ? choice.selected : index === 0,
      })),
    };
  }
  const limit = input.maxQuick ?? 5;
  return {
    source: "quick",
    question: null,
    options: input.quickReplies.slice(0, limit).map((reply, index) => ({
      kind: "quick",
      text: reply,
      label: reply,
      recommended: index === 0,
    })),
  };
}
