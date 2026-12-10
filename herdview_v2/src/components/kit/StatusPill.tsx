/*
 * Kit StatusPill: adapts the base `badge` (`@tavrix/components/badge`). The base badge knows tones; it does not know
 * that herdview has five pane lanes plus "off", that one lane is live and which colour each one is. That table is
 * `PILL_LOOK` in model.ts; the word is the lane's own word from `lib/i18n` (`pane.lane.*`), so a lane has one word on
 * every surface. `dot` draws the glyph alone for a tab or a tree row: the word then becomes its accessible name.
 */
"use client";

import { Badge } from "@tavrix/components/badge";
import { TESTID } from "../../../scripts/testids.ts";
import { LANE_WORD_KEY } from "../../lib/client/pane-lane.ts";
import { useT } from "../../lib/i18n.ts";
import { PILL_LOOK, type RowState } from "./model.ts";

export interface StatusPillProps {
  state: RowState;
  /** The glyph only; the word is its accessible name. */
  dot?: boolean;
  size?: "sm" | "md";
  className?: string;
}

export function StatusPill({ state, dot = false, size = "sm", className }: StatusPillProps) {
  const { t } = useT();
  const look = PILL_LOOK[state];
  const word = state === "off" ? t("kit.off") : t(LANE_WORD_KEY[state]);
  if (dot) {
    return <Badge tone={look.tone} size={size} dot live={look.live} role="img" aria-label={word} data-state={state} data-testid={TESTID.kit.pill} className={className} />;
  }
  return (
    <Badge tone={look.tone} size={size} dot live={look.live} data-state={state} data-testid={TESTID.kit.pill} className={className}>
      {word}
    </Badge>
  );
}
