/*
 * Kit recipe 20 — AgentBoard: every agent pane on one board with the action available right now
 * (blueprint C5, §13.4). Base: `agent-inbox`, flagged `pro` upstream (committed back in f2f19d92).
 * The recipe maps herdview's agent rows to the vendor's task shape, so screens never see the
 * vendor types.
 *
 * D05 — five lanes on a three-lane vendor board. The vendor draws exactly Needs you / Running /
 * Done and takes no labels, so the recipe renders the vendor twice more: one instance holds the
 * three lanes that ask for a person (cần bạn · đang chạy · xong việc), and "rảnh" and "chưa biết"
 * are one instance each, laid out beside each other under it. A lane is still one word: each
 * instance publishes its own words as CSS variables (`boardWords`) and kit.css shows those in
 * place of the vendor's text — keyed on the vendor's `aria-label` lane sections and `data-status`
 * state lines, so nothing in vendor/ is edited. A finished agent and an idle one never share a
 * lane again, and a pane that reported no state is not filed among either.
 *
 * The vendor always draws Approve/Reject on a waiting card and, with no handler, fakes the new
 * state locally. Without `onApprove`/`onReject` the board is marked `data-answers="none"` and
 * kit.css hides those buttons, so no fake approval ever reaches a person.
 *
 * The screen-reader strings the vendor sets (the radiogroup's "Layout", the live region) stay
 * English until the vendor grows a labels prop.
 */
import type { CSSProperties } from "react";
import AgentInbox, { type AgentTask, type AgentTaskStatus, type AgentInboxView } from "@tavrix/components/agent-inbox/index";
import { laneOf, type LaneId } from "@/lib/client/agents-board";
import { LANE_WORD_KEY } from "@/lib/client/pane-lane";
import { useT, type Translator } from "@/lib/i18n";

export type AgentBoardState = "waiting" | "working" | "done" | "idle" | "unknown" | "error" | "rechecking";
/** A card's lane: the five pane lanes of D05 (`pane-lane.ts`); the id is also the state filter's option id. */
export type AgentBoardLane = LaneId;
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

const STATUS: Record<Exclude<AgentBoardState, "rechecking">, AgentTaskStatus> = {
  waiting: "waiting", working: "running", done: "done", idle: "done", unknown: "done", error: "failed",
};

/** The vendor status of a re-checking item (blueprint §14 A5): that of the last state a current
 *  snapshot confirmed — a confirmed wait stays in "Needs you". Nothing confirmed yet is "chưa biết":
 *  its card sits in the unknown instance, whose cards are all settled there (D05: never guessed running). */
export function recheckingStatus(knownState: string | null | undefined): AgentTaskStatus {
  if (knownState == null) return "done";
  return STATUS[knownState === "blocked" ? "waiting" : knownState === "working" ? "working" : knownState === "done" ? "done" : "idle"];
}

/** The lane a card sits in: that of its state, or of what a current snapshot last confirmed for a re-checking row. */
export function boardLane(item: Pick<AgentBoardItem, "state" | "knownState">): AgentBoardLane {
  return laneOf(item.state, item.state === "rechecking" ? item.knownState : undefined);
}

/** herdview row → vendor task (pure; unit-tested). The vendor has one settled status, so every card
 *  of the "rảnh" and "chưa biết" instances is `done` there; the instance's own words say which lane it is.
 *  The clock runs only for a card known to wait or run — a re-checking card nothing confirmed (D05) has
 *  no "since" to show, because no state is known to have begun. */
export function toAgentTask(item: AgentBoardItem): AgentTask {
  const lane = boardLane(item);
  const status = lane === "idle" || lane === "unknown" ? "done" : item.state === "rechecking" ? recheckingStatus(item.knownState) : STATUS[item.state];
  const live = item.state === "waiting" || item.state === "working" || (item.state === "rechecking" && (lane === "waiting" || lane === "running"));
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

/** How the recipe lays the lanes out: the three that ask for a person in one instance, then "rảnh" and "chưa biết". */
export type BoardGroup = "main" | "idle" | "unknown";

/** The group a lane's cards go to. */
export function groupOf(lane: AgentBoardLane): BoardGroup {
  return lane === "idle" || lane === "unknown" ? lane : "main";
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
    "--hv-aic-lane-waiting": word(LANE_WORD_KEY.waiting),
    "--hv-aic-lane-working": word(LANE_WORD_KEY.running),
    // The vendor's third lane and its settled state line read the lane word of the instance they sit in.
    "--hv-aic-lane-done": word(LANE_WORD_KEY.done),
    "--hv-aic-lane-empty": word("agents4.lane.empty"),
    "--hv-aic-word-waiting": word(LANE_WORD_KEY.waiting),
    "--hv-aic-word-working": word(LANE_WORD_KEY.running),
    "--hv-aic-word-done": word(LANE_WORD_KEY.done),
    "--hv-aic-word-error": word("agents4.word.error"),
    "--hv-aic-view-board": word("agents4.view.board"),
    "--hv-aic-view-list": word("agents4.view.list"),
  };
}

/** The two words a "rảnh" / "chưa biết" instance overrides on its own wrapper. */
function tailWords(t: Translator["t"], lane: "idle" | "unknown"): CSSProperties {
  const word = JSON.stringify(t(LANE_WORD_KEY[lane]));
  return { "--hv-aic-lane-done": word, "--hv-aic-word-done": word } as CSSProperties;
}

export function AgentBoard({ title, items, onOpen, onApprove, onReject, view, onViewChange, highlight, testId }: AgentBoardProps) {
  const { t } = useT();
  const tasks = items.map(toAgentTask);
  const byTask = (handler?: (id: string) => void) =>
    handler == null ? undefined : (task: AgentTask) => {
      if (task.id != null) handler(task.id);
    };
  const main = tasks.filter((_, index) => groupOf(boardLane(items[index]!)) === "main");
  const tail = (lane: "idle" | "unknown"): AgentTask[] => tasks.filter((_, index) => boardLane(items[index]!) === lane);
  const faded = (group: BoardGroup): string | undefined =>
    highlight !== undefined && items.some((item, index) => item.id === highlight && groupOf(boardLane(items[index]!)) === group) ? highlight : undefined;
  const open = byTask(onOpen);
  return (
    <div className="hv-agent-lanes" data-testid={testId} data-answers={onApprove != null || onReject != null ? undefined : "none"} data-view={view ?? "board"}
      style={boardWords(t) as CSSProperties}>
      <div className="hv-agent-board" data-group="main">
        <AgentInbox title={title} tasks={main} onOpen={open} onApprove={byTask(onApprove)} onReject={byTask(onReject)}
          onRetry={open} view={view} onViewChange={onViewChange} highlight={faded("main")} />
      </div>
      <div className="hv-agent-board" data-group="tail" data-lane="idle" style={tailWords(t, "idle")}>
        <AgentInbox tasks={tail("idle")} onOpen={open} onRetry={open} view={view} highlight={faded("idle")} lanes={["done"]} />
      </div>
      <div className="hv-agent-board" data-group="tail" data-lane="unknown" style={tailWords(t, "unknown")}>
        <AgentInbox tasks={tail("unknown")} onOpen={open} onRetry={open} view={view} highlight={faded("unknown")} lanes={["done"]} />
      </div>
    </div>
  );
}
