"use client";

/*
 * Agents, kit-first (2026-12-12-herdview-v2-kit-first, ticket 02 pilot). Reference screen: `screens/agent-inbox-board`
 * (herdview fork in src/screens/agent-inbox-board), inside `screens/app-shell` with herdview's own sidebar (useKitShell).
 * The board, lanes (Needs you · Running · Done), board/list switch, scopes, J/K, the work-area detail, loading and empty
 * states are the kit's. herdview supplies the data (every pane of every host, `useBoardRows`) and what an open task
 * needs: the reply to the agent (`ReplyBar`, the same send path as before), "Handled" and "Open in Workbench".
 * Subagents, Review and Release keep their panels for now (ticket 02 moves them onto `agent-run-detail`, `review-center`
 * and `approval-gates`); they open from the hash, as before, inside the same shell.
 */
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@tavrix/components/button";
import { TESTID } from "../../../scripts/testids.ts";
import { paneLink } from "@/lib/client/back-layers";
import { useT } from "@/lib/i18n";
import { AgentInboxBoardScreen, type AgentTask, type AgentTaskStatus, type InboxAgent } from "@/screens/agent-inbox-board/index.tsx";
import { AppShell } from "../../../../herdview/vendor/tavrix/code/screens/app-shell/index.tsx";
import { useKitShell } from "@/screens/kit-shell";
import { dismissalKey } from "./agents-model.ts";
import { laneOfEntry } from "./InboxPanel.tsx";
import { ReleasePanel } from "./ReleasePanel.tsx";
import { ReplyBar } from "./ReplyBar.tsx";
import { ReviewPanel } from "./ReviewPanel.tsx";
import { SubagentsPanel } from "./SubagentsPanel.tsx";
import { DISMISSED_PREF, useBoardRows, type BoardEntry } from "./useBoardRows.ts";

const entryId = (entry: BoardEntry): string => `${entry.hostId}:${entry.terminal.key}`;
const SHELL_AGENT = "shell";

/** herdview's lanes onto the kit's statuses: an idle agent finished its turn, an unknown pane is shown as stopped. */
const STATUS: Record<ReturnType<typeof laneOfEntry>, AgentTaskStatus> = {
  waiting: "waiting",
  running: "running",
  done: "done",
  idle: "done",
  unknown: "stopped",
};

type Translate = ReturnType<typeof useT>["t"];

function taskOf(entry: BoardEntry, t: Translate): AgentTask {
  const { row } = entry;
  const where = row.space ? t("kit.agents.on", { machine: row.machineLabel, space: row.space }) : row.machineLabel;
  const status = STATUS[laneOfEntry(entry)];
  return {
    id: entryId(entry),
    title: row.title,
    description: row.msg ? (status === "waiting" ? t("kit.agents.waitingFor", { msg: row.msg }) : row.msg) : where,
    agent: row.agent ?? SHELL_AGENT,
    status,
    ...(row.since !== undefined && (status === "running" || status === "waiting") ? { startedAt: row.since } : {}),
    steps: [{ label: where }, ...(row.msg ? [{ label: row.msg }] : [])],
  };
}

/** One kit "agent" per program the fleet runs (claude, codex, …); a plain shell pane is "shell". */
function agentsOf(entries: readonly BoardEntry[]): InboxAgent[] {
  const ids = [...new Set(entries.map((entry) => entry.row.agent ?? SHELL_AGENT))];
  return ids.map((id) => ({ id, name: id }));
}

function TaskActions({ entry, onHandled }: { entry: BoardEntry; onHandled: (entry: BoardEntry) => void }) {
  const { t } = useT();
  const router = useRouter();
  const state = entry.host.getState();
  const canAct = state.hello?.scope === "act" && state.status === "online";
  return (
    <div className="flex w-full flex-col gap-3" data-testid={TESTID.agents.detail} data-key={entry.row.key}>
      {entry.waiting && entry.openable && <ReplyBar entry={entry} canAct={canAct} />}
      <div className="flex flex-wrap gap-2">
        {entry.openable && (
          <Button size="sm" variant="secondary" onClick={() => router.push(`/w${paneLink({ host: entry.hostId, key: entry.terminal.key })}`)}>
            {t("kit.agents.openPane")}
          </Button>
        )}
        {entry.waiting && (
          <Button size="sm" variant="ghost" data-testid={TESTID.agents.rowHandled} onClick={() => onHandled(entry)}>{t("agents.handled")}</Button>
        )}
      </div>
    </div>
  );
}

type Mode = "inbox" | "subagents" | "review" | "release";
const MODES: readonly Mode[] = ["inbox", "subagents", "review", "release"];

function useHashMode(): Mode {
  const [mode, setMode] = useState<Mode>("inbox");
  useEffect(() => {
    const read = () => setMode(MODES.find((id) => id === window.location.hash.slice(1)) ?? "inbox");
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return mode;
}

export function KitAgentsScreen() {
  const { t } = useT();
  const board = useBoardRows();
  const mode = useHashMode();
  const [hidden, setHidden] = useState<readonly string[]>([]);
  const entries = useMemo(() => board.entries.filter((entry) => !hidden.includes(entryId(entry))), [board.entries, hidden]);
  const waiting = entries.filter((entry) => entry.waiting).length;
  const shell = useKitShell("/agents", { "/agents": waiting });

  // One array per change of what the board shows, not per render: a new `tasks` array replaces the screen's list.
  const signature = entries.map((entry) => `${entryId(entry)}|${laneOfEntry(entry)}|${entry.row.title}|${entry.row.msg ?? ""}`).join("\n");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tasks = useMemo(() => entries.map((entry) => taskOf(entry, t)), [signature, t]);
  const agents = useMemo(() => agentsOf(entries), [signature]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = new Map(entries.map((entry) => [entryId(entry), entry]));

  const markHandled = (entry: BoardEntry): void => {
    const current = entry.host.prefs.getPref<string[]>(DISMISSED_PREF, []);
    entry.host.prefs.setPref(DISMISSED_PREF, [...current, dismissalKey(entry.terminal)]);
    setHidden((list) => [...list, entryId(entry)]);
  };

  if (mode !== "inbox") {
    return (
      <div className="h-dvh overflow-x-clip" data-testid={TESTID.agents.screen} data-kit="app-shell">
        <AppShell {...shell} header={false}>
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 overflow-y-auto p-3 sm:p-6">
            {mode === "subagents" && <SubagentsPanel />}
            {mode === "review" && <ReviewPanel />}
            {mode === "release" && <ReleasePanel />}
          </div>
        </AppShell>
      </div>
    );
  }

  return (
    <div className="h-dvh overflow-x-clip" data-testid={TESTID.agents.screen} data-kit="agent-inbox-board">
      <AgentInboxBoardScreen
        // Remount once the first snapshot lands, so `defaultOpen` (the first task that needs you) is read with data.
        key={board.confirmed ? "live" : "loading"}
        {...shell}
        tasks={tasks}
        agents={agents}
        defaultOpen={tasks.find((task) => task.status === "waiting")?.id ?? tasks[0]?.id ?? ""}
        loading={!board.confirmed}
        empty={board.confirmed && entries.length === 0}
        renderActions={(task) => {
          const entry = byId.get(task.id);
          return entry === undefined ? null : <TaskActions entry={entry} onHandled={markHandled} />;
        }}
      />
    </div>
  );
}
