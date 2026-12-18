"use client";

/*
 * learn-orca-paseo-4 ticket 05 (S5): what a Quick run says while it goes and when it did not go through. It
 * sits under the whole key bar, outside the phone's scrolling strip, so it is seen with the chips collapsed.
 */
import { useRef, useEffect } from "react";
import { Button } from "@tavrix/components/button";
import { useT } from "@/lib/i18n";
import type { QuickRunView } from "../../ui/quick/quick-run-tracker.ts";
import { TESTID } from "../../../scripts/testids.ts";

export interface QuickNoticeProps {
  busy: boolean;
  error: QuickRunView["error"];
  onStop: () => void;
  onClear: () => void;
}

export function QuickNotice({ busy, error, onStop, onClear }: QuickNoticeProps) {
  const { t } = useT();
  // The Stop chip is gone from the next render on, and with it the focus it had (a key press or a tap gives it
  // focus). That focus goes to the reason that takes its place, once that reason is on screen.
  const reason = useRef<HTMLParagraphElement>(null);
  const focusReason = useRef(false);
  useEffect(() => {
    // Read and dropped on every change: a run that ends with nothing to say (a Stop on a prompt that had already
    // left) owes its focus to no later reason.
    const owed = focusReason.current;
    focusReason.current = false;
    if (!owed || !reason.current) return;
    reason.current.focus();
  }, [busy, error]);
  if (!busy && !error) return null;
  return (
    <div data-testid={TESTID.keybar.quickNotice} className="flex items-center px-1.5 text-(length:--aui-text-12) gap-1.5 min-w-0">
      {busy && (
        <Button
          size="sm"
          variant="secondary"
          data-testid={TESTID.keybar.quickStop}
          onClick={(event) => {
            focusReason.current = document.activeElement === event.currentTarget;
            onStop();
          }}
        >
          {t("quick.stop")}
        </Button>
      )}
      {error && (
        <>
          <p role="alert" tabIndex={-1} ref={reason} data-testid={TESTID.keybar.quickAlert} className="m-0 flex-1 min-w-0 text-(--aui-danger) focus-visible:outline-2 focus-visible:outline-(--aui-focus) outline-offset-2 rounded-2">
            {t(error.key)}{error.detail ? ` — ${error.detail}` : ""}
          </p>
          <Button size="sm" variant="ghost" aria-label={t("common.close")} data-testid={TESTID.keybar.quickDismiss} onClick={onClear}>
            ×
          </Button>
        </>
      )}
    </div>
  );
}
