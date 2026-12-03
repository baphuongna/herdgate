/*
 * Kit recipe 20 — AgentBoard: every agent pane on one board — Needs you / Running / Done — with
 * the action available right now (blueprint C5, §13.4). Pro base: `agent-inbox` (committed back
 * in f2f19d92). The recipe maps herdview's agent rows to the vendor's task shape, so screens never
 * see the vendor types.
 *
 * The vendor always draws Approve/Reject on a waiting card and, with no handler, fakes the new
 * state locally. Without `onApprove`/`onReject` the board is marked `data-answers="none"` and
 * kit.css hides those buttons, so no fake approval ever reaches a person.
 */
import AgentInbox, { type AgentTask, type AgentTaskStatus, type AgentInboxView } from "@confluence/components/agent-inbox/index";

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

export function AgentBoard({ title, items, onOpen, onApprove, onReject, view, onViewChange, highlight, testId }: AgentBoardProps) {
  const byTask = (handler?: (id: string) => void) =>
    handler == null ? undefined : (task: AgentTask) => {
      if (task.id != null) handler(task.id);
    };
  return (
    <div className="hv-agent-board" data-testid={testId} data-answers={onApprove != null || onReject != null ? undefined : "none"}>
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
