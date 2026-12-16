"use client";

/*
 * The sidebar's second header (learn-07): "Finished · N" in the finished tone, quieter than the waiting block —
 * it lists nothing itself, it opens Needs you. Drawn only while something finished unseen.
 */
import { TESTID } from "../../../scripts/testids.ts";
import { useT } from "@/lib/i18n";

export function FinishedHeader({ count, onOpenAgents }: { readonly count: number; readonly onOpenAgents: () => void }) {
  const { t } = useT();
  if (count === 0) return null;
  return (
    <button
      type="button"
      data-testid={TESTID.shell.needsFinished}
      onClick={onOpenAgents}
      className="flex min-h-9 items-center gap-1.5 rounded-(--aui-radius-sm) px-2 py-1 text-left text-(length:--aui-text-11) font-semibold text-(--aui-success) transition-colors hover:bg-(--aui-subtle)"
    >
      <span aria-hidden="true" className="inline-block size-1.5 shrink-0 rounded-full bg-(--aui-success)" />
      <span>{t("needs.finished", { n: count })}</span>
    </button>
  );
}
