/*
 * learn-10: the shape of the reserved hint line, as data — pure, so `npm test` can assert it.
 *
 * node's type stripping reads `.ts` but not `.tsx`, so a component cannot be rendered in this test run (the same reason
 * `hosts.ts` builds its provider with `createElement`). The box's three claims are therefore kept here, where a unit test
 * can hold them: the class that reserves one line, the slot order that keeps the line from moving, and how many actions a
 * state may offer. `row-hint.tsx` draws from these constants, and its own test reads that file to prove it still does.
 */
import type { HintStatus, RowHintView } from "./machine/hint-state.ts";

/** The box: one flex line of 12 px text in the app's quiet colour. */
export const HINT_BOX = "flex items-center gap-1.5 text-(length:--aui-text-12) text-(--aui-text)";
/** What reserves the line: 20 px, the height of 12 px text on a 1.5 line box. */
export const HINT_RESERVED = "min-h-5";

/** The slots, in the order they are drawn — a lead mark, the words, one action. Order, not content, is the contract. */
export const HINT_SLOTS = ["lead", "text", "action"] as const;
export type HintSlot = (typeof HINT_SLOTS)[number];

export interface HintBox {
  /** `plain` when the row is saying an ordinary hint (or nothing at all). */
  readonly status: HintStatus | "plain";
  readonly className: string;
  readonly slots: readonly HintSlot[];
  /** Whether the line is held even while empty: true whenever this row has something it can say. */
  readonly reserve: boolean;
  /** How many actions the box offers: exactly one for `error`, none in every other state. */
  readonly actions: 0 | 1;
}

/** The box one hint draws, from the view `hintOf` answers. */
export function hintBox(view: RowHintView): HintBox {
  const reserve = view.text !== "" || view.status !== null;
  return {
    status: view.status ?? "plain",
    className: reserve ? `${HINT_BOX} ${HINT_RESERVED}` : HINT_BOX,
    slots: HINT_SLOTS,
    reserve,
    actions: view.status === "error" && view.retry ? 1 : 0,
  };
}
