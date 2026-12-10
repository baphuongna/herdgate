/*
 * D24: the `data-testid` vocabulary is invented ONCE, here, and both sides read it — the screen that sets it and the
 * suite that finds it. No testid string is typed twice. Each screen ticket adds its own keys, grouped by screen.
 *
 *   TSX screen:   import { TESTID } from "../../../scripts/testids.ts";   <div data-testid={TESTID.agents.board} />
 *   .mjs suite:   import { TESTID, byTestId } from "../../scripts/testids.ts";   await page.waitFor(byTestId(TESTID.agents.board))
 *
 * Plain values and no Node import, so a client component and a Node suite (type stripping) load it alike.
 */

/** Empty on purpose: the screens do not exist yet. Add `screen: { name: "screen-name" }` groups, `as const`. */
export const TESTID = {} as const;

/** Every testid string, flattened (for a test that proves no two screens share one). */
export type TestId = string;

/** The CSS selector for a testid, so a suite never hand-writes `[data-testid="…"]`. */
export const byTestId = (id: TestId): string => `[data-testid="${id}"]`;

/** All the ids declared above, flat. */
export function allTestIds(table: Readonly<Record<string, Readonly<Record<string, TestId>>>> = TESTID): TestId[] {
  return Object.values(table).flatMap((group) => Object.values(group));
}
