"use client";

/*
 * Agents (screen 4). T3 borrowed: the base `agent-inbox` idea (lanes: needs you / running / done) and `decision-card`;
 * T2 used: stat-card, segmented-control, text-field, badge, button, empty-state, skeleton. The jobs are split in
 * panels (Inbox, Decision, Subagents, Review, Release); this file owns the header, the filters and the four states.
 * Every host of the fleet feeds one board (`useBoardRows`); a pane of another host opens through the Workbench deep link.
 */
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { StatCard } from "@tavrix/components/stat-card";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { LANE_WORD_KEY, type PaneLane } from "@/lib/client/pane-lane";
import { useT } from "@/lib/i18n";
import { dismissalKey } from "./agents-model.ts";
import { DecisionPanel } from "./DecisionPanel.tsx";
import { InboxPanel, laneOfEntry } from "./InboxPanel.tsx";
import { Empty, ListSkeleton } from "./ListSkeleton.tsx";
import { ReleasePanel } from "./ReleasePanel.tsx";
import { ReviewPanel } from "./ReviewPanel.tsx";
import { SubagentsPanel } from "./SubagentsPanel.tsx";
import { DISMISSED_PREF, useBoardRows, type BoardEntry } from "./useBoardRows.ts";

export type AgentsMode = "inbox" | "subagents" | "review" | "release";
type LaneFilter = "all" | PaneLane;
const ALL = "all";

/** The base StatCard fills missing props with demo data: NaN says there is no change and the chart slot is hidden. */
function Stat({ label, value }: { label: string; value: number }) {
  return <StatCard label={label} value={value} change={Number.NaN} changeLabel="" chart={<span />} className="[&_.ui-statc__chart]:hidden" />;
}

const entryId = (entry: BoardEntry): string => `${entry.hostId}:${entry.terminal.key}`;

export function AgentsScreen({ initialMode = "inbox" }: { initialMode?: AgentsMode }) {
  const { t } = useT();
  const board = useBoardRows();
  const [mode, setMode] = useState<AgentsMode>(initialMode);
  // A palette action opens a section through the hash (`/agents#review`).
  useEffect(() => {
    const wanted = window.location.hash.slice(1);
    if (wanted === "inbox" || wanted === "subagents" || wanted === "review" || wanted === "release") setMode(wanted);
  }, []);
  const [lane, setLane] = useState<LaneFilter>(ALL);
  const [hostId, setHostId] = useState<string>(ALL);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [hidden, setHidden] = useState<readonly string[]>([]);

  const entries = useMemo(() => board.entries.filter((entry) => !hidden.includes(entryId(entry))), [board.entries, hidden]);
  const counts = useMemo(() => {
    const byLane: Record<string, number> = {};
    for (const entry of entries) byLane[laneOfEntry(entry)] = (byLane[laneOfEntry(entry)] ?? 0) + 1;
    return byLane;
  }, [entries]);
  const needle = query.trim().toLowerCase();
  const visible = entries.filter((entry) =>
    (lane === ALL || laneOfEntry(entry) === lane)
    && (hostId === ALL || entry.hostId === hostId)
    && (needle === "" || [entry.row.title, entry.row.machineLabel, entry.row.space, entry.row.msg ?? ""].some((text) => text.toLowerCase().includes(needle))));

  const markHandled = (entry: BoardEntry): void => {
    const current = entry.host.prefs.getPref<string[]>(DISMISSED_PREF, []);
    entry.host.prefs.setPref(DISMISSED_PREF, [...current, dismissalKey(entry.terminal)]);
    setHidden((list) => [...list, entryId(entry)]);
  };

  const laneOptions: { value: LaneFilter; label: string; count?: number }[] = [
    { value: ALL, label: t("agents6.laneAll"), count: entries.length },
    ...(["waiting", "running", "done"] as const).map((id) => ({ value: id, label: t(LANE_WORD_KEY[id]), count: counts[id] ?? 0 })),
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-3 sm:p-6" data-testid={TESTID.agents.screen}>
      <header className="flex flex-col gap-3">
        <h1 className="m-0 text-xl font-semibold text-(--aui-ink)">{t("agents.title")}</h1>
        <div className="grid grid-cols-3 gap-2" data-testid={TESTID.agents.stats}>
          <Stat label={t("agents6.statWaiting")} value={counts.waiting ?? 0} />
          <Stat label={t("agents6.statRunning")} value={counts.running ?? 0} />
          <Stat label={t("agents6.statTotal")} value={entries.length} />
        </div>
        <div data-testid={TESTID.agents.modes}>
          <SegmentedControl<AgentsMode>
            size="sm"
            aria-label={t("agents6.modes")}
            value={mode}
            onChange={setMode}
            options={[
              { value: "inbox", label: t("agents6.inbox") },
              { value: "subagents", label: t("agents6.subagents") },
              { value: "review", label: t("ux.review.queue") },
              { value: "release", label: t("ux.release.history") },
            ]}
          />
        </div>
      </header>

      {mode === "inbox" && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div data-testid={TESTID.agents.lanes}>
              <SegmentedControl<LaneFilter> size="sm" aria-label={t("agents6.lanes")} value={lane} onChange={setLane} options={laneOptions} />
            </div>
            {board.hosts.length > 1 && (
              <div data-testid={TESTID.agents.host}>
                <SegmentedControl<string>
                  size="sm"
                  aria-label={t("agents6.hosts")}
                  value={hostId}
                  onChange={setHostId}
                  options={[{ value: ALL, label: t("agents6.hostAll") }, ...board.hosts.map((host) => ({ value: host.id, label: host.label }))]}
                />
              </div>
            )}
            <TextField aria-label={t("agents6.search")} placeholder={t("agents6.search")} value={query} onChange={(event) => setQuery(event.target.value)} clearable className="min-w-40 flex-1" data-testid={TESTID.agents.search} />
          </div>

          {!board.confirmed ? <ListSkeleton />
            : board.offline ? <Empty title={t("agents6.offline")} testId={TESTID.agents.offline} />
            : entries.length === 0 ? <Empty title={t("agents.emptyAll")} hint={t("agents.empty")} testId={TESTID.agents.empty} />
            : visible.length === 0 ? <Empty title={t("agents6.nothing")} testId={TESTID.agents.nothing} />
            : (
              <>
                {(lane === ALL || lane === "waiting") && <DecisionPanel entries={visible} />}
                <InboxPanel entries={visible} selected={selected} onSelect={setSelected} onHandled={markHandled} />
              </>
            )}
        </>
      )}
      {mode === "subagents" && <SubagentsPanel />}
      {mode === "review" && <ReviewPanel />}
      {mode === "release" && <ReleasePanel />}
    </div>
  );
}
