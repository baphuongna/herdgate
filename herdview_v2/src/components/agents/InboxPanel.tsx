"use client";

/*
 * Inbox (jobs 1, 3, 4): every agent pane that needs a human first, then running, finished, idle, unknown.
 * Layout borrowed from the base `agent-inbox` (T3): lanes by who must act, a card that unfolds in place.
 * Built from T2: base badge, button; the decision card is its own file (DecisionPanel).
 * Hand-built list, and why: the base `agent-inbox` hard-codes English ("Needs you", "Approve", "Nothing here"), has
 * three fixed lanes where D05 has five, hoists a runtime `<style precedence>` that the Gateway CSP would block, and
 * offers no way to send a shell line, a paste or a key — so the card list and its detail are ours, the words are `t()`.
 * D14: a row of a re-checking source is shown, never opened. Secrets are never drawn: only the pane's own status line.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { useRouter } from "next/navigation";
import { TESTID } from "../../../scripts/testids.ts";
import { formatSince } from "@/lib/client/agent-clock";
import { laneOf, boardStateOf } from "@/lib/client/agents-board";
import { paneLink } from "@/lib/client/back-layers";
import { LANE_WORD_KEY, type PaneLane } from "@/lib/client/pane-lane";
import { useT } from "@/lib/i18n";
import { ReplyBar } from "./ReplyBar.tsx";
import type { BoardEntry } from "./useBoardRows.ts";

const TONE: Record<PaneLane, "warning" | "info" | "success" | "neutral"> = {
  waiting: "warning", running: "info", done: "success", idle: "neutral", unknown: "neutral",
};

export const laneOfEntry = (entry: BoardEntry): PaneLane => laneOf(boardStateOf(entry.row.state, entry.row.rechecking), entry.row.knownState);

interface InboxPanelProps {
  entries: readonly BoardEntry[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  onHandled: (entry: BoardEntry) => void;
}

interface RowHeadProps { entry: BoardEntry; lane: PaneLane; open: boolean; now: number; onToggle: () => void }

function RowHead({ entry, lane, open, now, onToggle }: RowHeadProps) {
  const { t } = useT();
  const router = useRouter();
  const { row } = entry;
  const openPane = (): void => router.push(`/w${paneLink({ host: entry.hostId, key: entry.terminal.key })}`);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-w-0 flex-1 items-center gap-2 bg-transparent text-left text-(--aui-text)"
      >
        <Badge tone={TONE[lane]} dot>{t(LANE_WORD_KEY[lane])}</Badge>
        <span className="truncate text-sm font-medium">{row.title}</span>
        <span className="truncate text-xs text-(--aui-muted)">{[row.machineLabel, row.space].filter((part) => part !== "").join(" · ")}</span>
      </button>
      {row.rechecking ? <span className="text-xs text-(--aui-muted)">{t("status.revalidating")}</span> : null}
      {row.since !== undefined && <span className="text-xs text-(--aui-muted)">{formatSince(now - row.since)}</span>}
      <Button size="sm" variant="secondary" disabled={!entry.openable} data-testid={TESTID.agents.rowOpen} onClick={openPane}>
        {t("agents5.action.open")}
      </Button>
    </div>
  );
}

function RowDetail({ entry, lane, onHandled }: { entry: BoardEntry; lane: PaneLane; onHandled: (entry: BoardEntry) => void }) {
  const { t } = useT();
  const { row } = entry;
  const state = entry.host.getState();
  const canAct = state.hello?.scope === "act" && state.status === "online";
  return (
    <div className="mt-3 flex flex-col gap-3 border-t border-(--aui-border) pt-3" data-testid={TESTID.agents.detail} data-key={row.key}>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-(--aui-muted)">
        <dt>{t("agents4.detail.state")}</dt>
        <dd className="m-0 text-(--aui-text)" data-testid={TESTID.agents.detailOutcome}>{t(LANE_WORD_KEY[lane])}</dd>
        <dt>{t("agents4.detail.machine")}</dt>
        <dd className="m-0 text-(--aui-text)">{row.machineLabel}</dd>
        <dt>{t("agents4.detail.space")}</dt>
        <dd className="m-0 text-(--aui-text)">{row.space || "—"}</dd>
      </dl>
      {row.rechecking ? <p className="m-0 text-xs text-(--aui-muted)">{t("agents4.detail.rechecking")}</p> : null}
      {entry.waiting && entry.openable && <ReplyBar entry={entry} canAct={canAct} />}
      {entry.waiting && (
        <div>
          <Button size="sm" variant="ghost" data-testid={TESTID.agents.rowHandled} onClick={() => onHandled(entry)}>{t("agents.handled")}</Button>
        </div>
      )}
    </div>
  );
}

interface RowProps { entry: BoardEntry; open: boolean; now: number; onSelect: (key: string | null) => void; onHandled: (entry: BoardEntry) => void }

function InboxRow({ entry, open, now, onSelect, onHandled }: RowProps) {
  const { row } = entry;
  const lane = laneOfEntry(entry);
  return (
    <li
      data-testid={TESTID.agents.row}
      data-key={row.key}
      data-kind={row.agent ?? "agent"}
      data-health={lane}
      data-host={entry.hostId}
      data-rechecking={row.rechecking ? "true" : undefined}
      className="rounded-lg border border-(--aui-border) bg-(--aui-surface) p-3"
    >
      <RowHead entry={entry} lane={lane} open={open} now={now} onToggle={() => onSelect(open ? null : row.key)} />
      {row.msg?.trim() ? <p className="mt-2 mb-0 text-sm text-(--aui-text)">{row.msg.trim()}</p> : null}
      {open && <RowDetail entry={entry} lane={lane} onHandled={onHandled} />}
    </li>
  );
}

export function InboxPanel({ entries, selected, onSelect, onHandled }: InboxPanelProps) {
  const { t } = useT();
  const now = Date.now();
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid={TESTID.agents.inbox} aria-label={t("agents4.title")}>
      {entries.map((entry) => (
        <InboxRow key={entry.row.key} entry={entry} open={selected === entry.row.key} now={now} onSelect={onSelect} onHandled={onHandled} />
      ))}
    </ul>
  );
}
