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
const MODES: readonly AgentsMode[] = ["inbox", "subagents", "review", "release"];
const LANE_IDS = ["waiting", "running", "done"] as const;

type Board = ReturnType<typeof useBoardRows>;

const matchesQuery = (entry: BoardEntry, needle: string): boolean =>
  needle === "" || [entry.row.title, entry.row.machineLabel, entry.row.space, entry.row.msg ?? ""].some((text) => text.toLowerCase().includes(needle));

interface Filters { lane: LaneFilter; hostId: string; query: string }

/** Entries not handled yet, their per-lane counts, and the ones the filters leave visible. */
function useBoardView(board: Board, hidden: readonly string[], { lane, hostId, query }: Filters) {
  const entries = useMemo(() => board.entries.filter((entry) => !hidden.includes(entryId(entry))), [board.entries, hidden]);
  const counts = useMemo(() => {
    const byLane: Record<string, number> = {};
    for (const entry of entries) byLane[laneOfEntry(entry)] = (byLane[laneOfEntry(entry)] ?? 0) + 1;
    return byLane;
  }, [entries]);
  const needle = query.trim().toLowerCase();
  const visible = entries.filter((entry) =>
    (lane === ALL || laneOfEntry(entry) === lane) && (hostId === ALL || entry.hostId === hostId) && matchesQuery(entry, needle));
  return { entries, counts, visible };
}

/** A palette action opens a section through the hash (`/agents#review`). */
function useHashMode(setMode: (mode: AgentsMode) => void): void {
  useEffect(() => {
    const wanted = window.location.hash.slice(1);
    const mode = MODES.find((id) => id === wanted);
    if (mode !== undefined) setMode(mode);
  }, []);
}

interface HeaderProps { counts: Record<string, number>; total: number; mode: AgentsMode; onMode: (mode: AgentsMode) => void }

function AgentsHeader({ counts, total, mode, onMode }: HeaderProps) {
  const { t } = useT();
  return (
    <header className="flex flex-col gap-3">
      <h1 className="m-0 text-xl font-semibold text-(--aui-ink)">{t("agents.title")}</h1>
      <div className="grid grid-cols-3 gap-2" data-testid={TESTID.agents.stats}>
        <Stat label={t("agents6.statWaiting")} value={counts.waiting ?? 0} />
        <Stat label={t("agents6.statRunning")} value={counts.running ?? 0} />
        <Stat label={t("agents6.statTotal")} value={total} />
      </div>
      <div data-testid={TESTID.agents.modes}>
        <SegmentedControl<AgentsMode>
          size="sm"
          aria-label={t("agents6.modes")}
          value={mode}
          onChange={onMode}
          options={[
            { value: "inbox", label: t("agents6.inbox") },
            { value: "subagents", label: t("agents6.subagents") },
            { value: "review", label: t("ux.review.queue") },
            { value: "release", label: t("ux.release.history") },
          ]}
        />
      </div>
    </header>
  );
}

interface ToolbarProps {
  board: Board; total: number; counts: Record<string, number>;
  lane: LaneFilter; onLane: (lane: LaneFilter) => void;
  hostId: string; onHost: (id: string) => void;
  query: string; onQuery: (text: string) => void;
}

function InboxToolbar({ board, total, counts, lane, onLane, hostId, onHost, query, onQuery }: ToolbarProps) {
  const { t } = useT();
  const laneOptions: { value: LaneFilter; label: string; count?: number }[] = [
    { value: ALL, label: t("agents6.laneAll"), count: total },
    ...LANE_IDS.map((id) => ({ value: id, label: t(LANE_WORD_KEY[id]), count: counts[id] ?? 0 })),
  ];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div data-testid={TESTID.agents.lanes}>
        <SegmentedControl<LaneFilter> size="sm" aria-label={t("agents6.lanes")} value={lane} onChange={onLane} options={laneOptions} />
      </div>
      {board.hosts.length > 1 && (
        <div data-testid={TESTID.agents.host}>
          <SegmentedControl<string>
            size="sm"
            aria-label={t("agents6.hosts")}
            value={hostId}
            onChange={onHost}
            options={[{ value: ALL, label: t("agents6.hostAll") }, ...board.hosts.map((host) => ({ value: host.id, label: host.label }))]}
          />
        </div>
      )}
      {/* The 10rem floor is the flex basis, not `min-w-40`: the kit's own `.ui-tfc { min-width: 0 }` wins over the utility
          (measured: 0px), so a narrow row (390 with a classic scrollbar, two hosts) squeezed the field to 3px beside the host
          switch and its box poked 4px past the view. With the basis it wraps to a line of its own. */}
      <TextField aria-label={t("agents6.search")} placeholder={t("agents6.search")} value={query} onChange={(event) => onQuery(event.target.value)} clearable className="flex-[1_1_10rem]" data-testid={TESTID.agents.search} />
    </div>
  );
}

interface BodyProps {
  board: Board; total: number; visible: readonly BoardEntry[]; lane: LaneFilter;
  selected: string | null; onSelect: (key: string | null) => void; onHandled: (entry: BoardEntry) => void;
  own: string; setOwn: (text: string) => void;
}

/** The four states of the list: not confirmed, offline, empty, nothing matches, else the rows. */
function InboxBody({ board, total, visible, lane, selected, onSelect, onHandled, own, setOwn }: BodyProps) {
  const { t } = useT();
  if (!board.confirmed) return <ListSkeleton />;
  if (board.offline) return <Empty title={t("agents6.offline")} testId={TESTID.agents.offline} />;
  if (total === 0) return <Empty title={t("agents.emptyAll")} hint={t("agents.empty")} testId={TESTID.agents.empty} />;
  if (visible.length === 0) return <Empty title={t("agents6.nothing")} testId={TESTID.agents.nothing} />;
  return (
    <>
      {(lane === ALL || lane === "waiting") && <DecisionPanel entries={visible} own={own} setOwn={setOwn} />}
      <InboxPanel entries={visible} selected={selected} onSelect={onSelect} onHandled={onHandled} />
    </>
  );
}

export function AgentsScreen({ initialMode = "inbox" }: { initialMode?: AgentsMode }) {
  const board = useBoardRows();
  const [mode, setMode] = useState<AgentsMode>(initialMode);
  useHashMode(setMode);
  const [lane, setLane] = useState<LaneFilter>(ALL);
  const [hostId, setHostId] = useState<string>(ALL);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [hidden, setHidden] = useState<readonly string[]>([]);
  // The decision card's own answer, held here: the card and its panel both unmount in an ordinary resync (DecisionPanel).
  const [own, setOwn] = useState("");
  const { entries, counts, visible } = useBoardView(board, hidden, { lane, hostId, query });

  const markHandled = (entry: BoardEntry): void => {
    const current = entry.host.prefs.getPref<string[]>(DISMISSED_PREF, []);
    entry.host.prefs.setPref(DISMISSED_PREF, [...current, dismissalKey(entry.terminal)]);
    setHidden((list) => [...list, entryId(entry)]);
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-3 sm:p-6" data-testid={TESTID.agents.screen}>
      <AgentsHeader counts={counts} total={entries.length} mode={mode} onMode={setMode} />
      {mode === "inbox" && (
        <>
          <InboxToolbar board={board} total={entries.length} counts={counts} lane={lane} onLane={setLane} hostId={hostId} onHost={setHostId} query={query} onQuery={setQuery} />
          <InboxBody board={board} total={entries.length} visible={visible} lane={lane} selected={selected} onSelect={setSelected} onHandled={markHandled} own={own} setOwn={setOwn} />
        </>
      )}
      {mode === "subagents" && <SubagentsPanel />}
      {mode === "review" && <ReviewPanel />}
      {mode === "release" && <ReleasePanel />}
    </div>
  );
}
