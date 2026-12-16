/*
 * The right bar's tab counts (learn-08). Pure: the two numbers a tab can show come from the Git tab's
 * `git.status` (changed files) and ticket 07's attention store (panes waiting for an answer); Files has no count.
 *
 * A count of 0 is not a count: the tab shows no badge at all, so the answer here is `undefined` rather than 0 and
 * the component never has to decide what a zero badge means. The three keys are always present, so the component
 * reads `counts.git` without a guard.
 */

export interface RightBarCountInput {
  /** Files `git.status` lists for the pane's repo, or null while it has not been read. */
  readonly gitChanged: number | null;
  /** Panes whose mark is `waiting`, or null while the attention store has no snapshot yet. */
  readonly waiting: number | null;
}

export interface RightBarCounts {
  readonly agent: number | undefined;
  /** Always undefined: the Files tab has nothing to count. */
  readonly files: number | undefined;
  readonly git: number | undefined;
}

/** A count a badge can draw: a positive whole number, or nothing at all. */
export function badgeCount(value: number | null | undefined): number | undefined {
  if (!value) return undefined;
  const whole = Math.trunc(value);
  return Number.isFinite(whole) && whole > 0 ? whole : undefined;
}

export function rightBarCounts(input: RightBarCountInput): RightBarCounts {
  return { agent: badgeCount(input.waiting), files: undefined, git: badgeCount(input.gitChanged) };
}
