"use client";

/*
 * learn-orca-paseo-4 ticket 05 (S5): what a Quick run says while it goes and when it did not go through. It
 * sits under the whole key bar, outside the phone's scrolling strip, so it is seen with the chips collapsed.
 */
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
  if (!busy && !error) return null;
  return (
    <div data-testid={TESTID.keybar.quickNotice} className="flex items-center px-1.5 text-(length:--aui-text-12) gap-1.5 min-w-0">
      {busy && (
        <Button size="sm" variant="secondary" data-testid={TESTID.keybar.quickStop} onClick={onStop}>
          {t("quick.stop")}
        </Button>
      )}
      {error && (
        <>
          <p role="alert" data-testid={TESTID.keybar.quickAlert} className="m-0 flex-1 min-w-0 text-(--aui-danger)">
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
