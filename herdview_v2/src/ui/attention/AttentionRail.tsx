"use client";

/*
 * The attention rail of a tree row (learn-07), beside the agent mark: a dot in the `finished` tone while the pane's
 * finished turn has not been seen, a bell with a slash while its machine or space is muted. Both can show at once.
 * Base: none but tokens (`--aui-success`, `--aui-muted`); the dot is the shell's own `StatusDot` size.
 */
import { TESTID } from "../../../scripts/testids.ts";
import { useT } from "@/lib/i18n";
import { Icon } from "@/screens/app-shell";
import { BellOffIcon } from "./icons";

export function AttentionRail({ finished, muted }: { readonly finished: boolean; readonly muted: boolean }) {
  const { t } = useT();
  if (!finished && !muted) return null;
  return (
    <span className="flex shrink-0 items-center gap-0.5" data-testid={finished ? TESTID.attention.finishedDot : undefined} data-muted={muted || undefined}>
      {finished ? <span aria-hidden="true" className="inline-block size-1.5 shrink-0 rounded-full bg-(--aui-success)" /> : null}
      {muted ? (
        <span title={t("attention.muted")} aria-label={t("attention.muted")} className="inline-flex text-(--aui-muted)">
          <Icon icon={BellOffIcon} size={12} />
        </span>
      ) : null}
    </span>
  );
}
