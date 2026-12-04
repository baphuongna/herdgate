/*
 * Kit recipe 20 — AgentBoard: every agent pane on one board — Needs you / Running / Done — with
 * the action available right now (blueprint C5, §13.4). Base: `agent-inbox`, flagged `pro` upstream (committed back
 * in f2f19d92). The recipe maps herdview's agent rows to the vendor's task shape, so screens never
 * see the vendor types.
 *
 * The vendor always draws Approve/Reject on a waiting card and, with no handler, fakes the new
 * state locally. Without `onApprove`/`onReject` the board is marked `data-answers="none"` and
 * kit.css hides those buttons, so no fake approval ever reaches a person.
 *
 * The vendor takes no labels: its lane names, empty line, state words and view names are English
 * in its bundle (blueprint §14 A3). The board publishes the kit's own words as CSS variables
 * (`boardWords`) and kit.css shows those in place of the vendor's text — keyed on the vendor's
 * `aria-label="Needs you"` lane sections and `data-status` state lines, so nothing in vendor/
 * is edited. The screen-reader strings the vendor sets (the radiogroup's "Layout", the live
 * region) stay English until the vendor grows a labels prop.
 */
import type { CSSProperties } from "react";
import AgentInbox, { type AgentTask, type AgentTaskStatus, type AgentInboxView } from "@tavrix/components/agent-inbox/index";
import { useT, type Translator } from "@/lib/i18n";

export type AgentBoardState = "waiting" | "working" | "idle" | "error" | "rechecking";
export type AgentBoardView = AgentInboxView;

export type AgentBoardItem = {
  /** Stable id, e.g. the pane id */
  id: string;
  title: string;
  /** One line: the question, or what it is doing */
  detail?: string;
  /** Machine › Space, shown where the vendor shows the model */
  where?: string;
  state: AgentBoardState;
  /** For a `rechecking` item: the last state a current snapshot confirmed (null before any) */
  knownState?: string | null;
  /** ms epoch the current state began */
  since?: number;
  /** Oldest first */
  history?: { label: string; time?: string }[];
};

export type AgentBoardProps = {
  title: string;
  items: readonly AgentBoardItem[];
  onOpen: (id: string) => void;
  /** Waiting items show Approve/Reject only when these are given */
  onApprove?: (id: string) => void;
  onReject?: (id: string) => void;
  view?: AgentBoardView;
  onViewChange?: (view: AgentBoardView) => void;
  highlight?: string;
  testId?: string;
};

const STATUS: Record<Exclude<AgentBoardState, "rechecking">, AgentTaskStatus> = { waiting: "waiting", working: "running", idle: "done", error: "failed" };

/** The vendor status of a re-checking item (blueprint §14 A5): that of the last state a current
 *  snapshot confirmed — a confirmed wait stays in "Needs you"; nothing confirmed yet runs. */
export function recheckingStatus(knownState: string | null | undefined): AgentTaskStatus {
  if (knownState == null) return "running";
  return STATUS[knownState === "blocked" ? "waiting" : knownState === "working" ? "working" : "idle"];
}

/** herdview row → vendor task (pure; unit-tested). */
export function toAgentTask(item: AgentBoardItem): AgentTask {
  const live = item.state === "waiting" || item.state === "working" || item.state === "rechecking";
  const status = item.state === "rechecking" ? recheckingStatus(item.knownState) : STATUS[item.state];
  return {
    id: item.id,
    title: item.title,
    description: item.detail,
    agent: item.where,
    status,
    ...(live && item.since != null ? { startedAt: item.since } : {}),
    steps: item.history,
  };
}

/**
 * The words kit.css shows in the vendor's places (blueprint §14 A3), in the screen's language (pure;
 * unit-tested). Each value is a CSS string token (quoted) because `content: var(--…)` only accepts
 * a string: a bare word makes the declaration invalid at computed-value time, and the lane then
 * shows nothing at all — the vendor's text is set at font-size 0 for the swap.
 */
export function boardWords(t: Translator["t"]): Record<`--hv-aic-${string}`, string> {
  const word = (key: Parameters<Translator["t"]>[0]) => JSON.stringify(t(key)) as string;
  return {
    "--hv-aic-lane-waiting": word("agents4.lane.waiting"),
    "--hv-aic-lane-working": word("agents4.lane.working"),
    "--hv-aic-lane-idle": word("agents4.lane.idle"),
    "--hv-aic-lane-empty": word("agents4.lane.empty"),
    "--hv-aic-word-waiting": word("agents4.word.waiting"),
    "--hv-aic-word-working": word("agents4.word.working"),
    "--hv-aic-word-idle": word("agents4.word.idle"),
    "--hv-aic-word-idle-in": word("agents4.word.idleIn"),
    "--hv-aic-word-error": word("agents4.word.error"),
    "--hv-aic-view-board": word("agents4.view.board"),
    "--hv-aic-view-list": word("agents4.view.list"),
  };
}

export function AgentBoard({ title, items, onOpen, onApprove, onReject, view, onViewChange, highlight, testId }: AgentBoardProps) {
  const { t } = useT();
  const byTask = (handler?: (id: string) => void) =>
    handler == null ? undefined : (task: AgentTask) => {
      if (task.id != null) handler(task.id);
    };
  return (
    <div className="hv-agent-board" data-testid={testId} data-answers={onApprove != null || onReject != null ? undefined : "none"} style={boardWords(t) as CSSProperties}>
      <AgentInbox
        title={title}
        tasks={items.map(toAgentTask)}
        onOpen={byTask(onOpen)}
        onApprove={byTask(onApprove)}
        onReject={byTask(onReject)}
        onRetry={byTask(onOpen)}
        view={view}
        onViewChange={onViewChange}
        highlight={highlight}
      />
    </div>
  );
}
