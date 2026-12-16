"use client";

/*
 * learn-10: "has this been going on long enough to say so?" — the hook behind the row hint's `busy` state (decision L9:
 * disable the control at once, show the loading word only after ~200 ms).
 *
 * It exists rather than a `setTimeout` in the page because two rows can be busy at once and because the answer has to be
 * the same one the tests drive: the gate itself is `armHint` in `ui/settings/machine/hint-state.ts`, a pure function of
 * a start clock, so `node:test` checks the 200 ms boundary with fake timers and this file only keeps React's copy of it.
 * A write that settles first clears the timer and the row never says a word.
 */
import { useEffect, useState } from "react";
import { armHint, HINT_DELAY_MS, startRun } from "./machine/hint-state.ts";

export function useDelayedFlag(active: boolean, delay: number = HINT_DELAY_MS): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) {
      setShown(false);
      return;
    }
    const now = Date.now();
    return armHint(startRun(now), () => setShown(true), { now, delay });
  }, [active, delay]);
  // `active` is guarded again: a render between the clear and the effect must not leave a stale `true` on screen.
  return active && shown;
}
