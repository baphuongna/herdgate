"use client";

/*
 * learn-10: the one line under a settings row's label, in whichever of its four states (04-spec §5; Paseo reserves this
 * box, `paseo/docs/design.md:234`, so a state change never moves the layout — L9).
 *
 * It lives here, not in `components/settings/settings-ui.tsx`, for one measured reason: that directory is a gated view
 * (kit-usage `settings.maxLines`), and this file is drawing, not page shape. `SettingRow` renders it and passes the row's
 * own words through, so every row on the Settings page gets the same box, the same order and the same motion.
 *
 * The box is three slots in a fixed order — a lead mark, the words, one action — in **every** state, including the empty
 * one: that is what makes the four states one component instead of four, and the reader never sees the line jump sideways
 * when a spinner appears. What the box *is* (the reserving class, the slot order, how many actions) is
 * `row-hint-model.ts`, which `npm test` can read; this file only draws it.
 *
 * Kit: `spinner` for `busy` (its own arc, in the text colour), `skeleton` in `line` mode for `pending` (a bar in the box
 * the words will occupy), `button` for the error's one action.
 */
import { Button } from "@tavrix/components/button";
import { Skeleton } from "@tavrix/components/skeleton";
import { Spinner } from "@tavrix/components/spinner";
import { TESTID } from "../../../scripts/testids.ts";
import { useT } from "@/lib/i18n";
import type { HintStatus } from "./machine/hint-state.ts";
import { hintBox } from "./row-hint-model.ts";

export interface RowHintProps {
  /** The plain line, or the result once a write settled. */
  readonly hint?: string;
  readonly status?: HintStatus;
  /** The one action `error` offers (a retry); absent, the error stands alone. */
  readonly onRetry?: () => void;
}

export function RowHint({ hint, status, onRetry }: RowHintProps) {
  const { t } = useT();
  const words = hint ?? "";
  const box = hintBox({ status: status ?? null, text: words, retry: onRetry !== undefined });
  return (
    <div data-testid={TESTID.settings.rowHint} data-status={box.status} aria-live="polite" className={box.className}>
      <span data-slot="lead" aria-hidden className="flex size-3 shrink-0 items-center justify-center">
        {status === "busy" ? <Spinner size={12} /> : null}
        {status === "error" ? <span className="size-1.5 rounded-full bg-(--aui-danger)" /> : null}
      </span>
      <span data-slot="text" className="min-w-0 flex-1 truncate">
        {status === "pending" ? <Skeleton line width={words === "" ? 96 : `${Math.min(100, Math.max(24, words.length * 6))}px`} /> : words}
      </span>
      <span data-slot="action" className="shrink-0">
        {box.actions === 1 ? (
          <Button size="sm" variant="ghost" onClick={onRetry}>
            {t("common.retry")}
          </Button>
        ) : null}
      </span>
    </div>
  );
}
