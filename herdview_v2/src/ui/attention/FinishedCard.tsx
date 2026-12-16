"use client";

/*
 * A finished pane's card on Needs you (learn-07), under "Running": the agent mark, the pane title, host › space,
 * "Finished 3m ago" (a fact, L10) and the last line the assistant wrote when the transcript has one — otherwise
 * what the status itself says (its message, or "Idle" for an idle pane; a finished one says nothing more). Opening
 * it opens the pane, which is what clears the finish. Base: none but tokens; the waiting card's shape, in the
 * border's own colour.
 */
import { TESTID } from "../../../scripts/testids.ts";
import type { BoardEntry } from "@/components/agents/useBoardRows";
import { AgentMark, compactAge } from "@/components/shell/AgentMark";
import { stateWordKey } from "@/lib/client/agent-clock";
import { useT } from "@/lib/i18n";
import { useLastLine } from "./useLastLine";

export function FinishedCard({ entry, since, now, multiHost, localLabel, onOpen }: {
  readonly entry: BoardEntry;
  /** When the turn ended, as the store saw it. */
  readonly since: number;
  readonly now: number;
  readonly multiHost: boolean;
  readonly localLabel: string;
  readonly onOpen: (entry: BoardEntry) => void;
}) {
  const { t } = useT();
  const line = useLastLine(entry.host, entry.terminal, entry.row.state ?? null);
  const hostName = entry.host.name || localLabel;
  const space = entry.row.space.trim();
  const loc = space ? `${hostName} › ${space}` : hostName;
  const age = compactAge(since, now);
  // No transcript (a read-only scope, no session file): the status's own message, else the word of a state other than done.
  const fallback = entry.terminal.status?.msg?.trim() || (entry.row.state === "idle" ? t(stateWordKey(entry.row.state)) : null);
  return (
    <article
      data-testid={TESTID.agents.finishedCard}
      data-key={entry.row.key}
      data-host={entry.hostId}
      className="flex flex-col rounded-(--aui-radius-lg) border border-(--aui-border) bg-(--aui-surface) p-3 transition-colors hover:border-(--aui-border-strong)"
    >
      <button
        type="button"
        onClick={() => onOpen(entry)}
        className="flex w-full flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--aui-focus)"
      >
        <div className="flex w-full items-center gap-2">
          <AgentMark tone="done" seed={entry.row.agent ?? entry.terminal.label} />
          <span className="min-w-0 flex-1 truncate text-(length:--aui-text-13) font-semibold text-(--aui-ink)">{entry.row.title}</span>
          <span className="shrink-0 text-(length:--aui-text-11) font-medium tabular-nums text-(--aui-success)">
            {age ? t("needs.finishedAgo", { age }) : t("needs.finishedJustNow")}
          </span>
        </div>
        {multiHost ? <div className="truncate pl-[22px] text-(length:--aui-text-11) text-(--aui-muted)">{loc}</div> : null}
        {line ?? fallback ? (
          <p data-testid={TESTID.agents.finishedLine} className="mt-2 mb-0 line-clamp-2 break-words text-(length:--aui-text-13) leading-[1.45] text-(--aui-text)">
            {line ?? fallback}
          </p>
        ) : null}
      </button>
    </article>
  );
}
