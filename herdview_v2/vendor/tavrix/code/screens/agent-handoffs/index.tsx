/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from "react";
import UntypedSwimlanes from "../../components/handoff-swimlanes";
import {
  AppShell,
  EmptyState,
  Icon,
  Loading,
  ShellMenu,
  Skeleton,
  UserMultiple02Icon,
  useToast,
  type AppShellProps,
  type ShellNavItem,
} from "../app-shell";
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  Copy01Icon,
  Download04Icon,
  MoreHorizontalIcon,
} from "../app-shell/icons";
import { Cancel01Icon } from "../agent-permissions/icons";
import {
  CheckmarkCircle02Icon,
  PlayCircleIcon,
  RepeatIcon,
  StopCircleIcon,
} from "../agent-run/icons";
import { ToolsIcon } from "../agent-analytics/icons";
import { DashboardSquare01Icon } from "../prompt-explorer/icons";
import { WorkflowIcon } from "./icons";

/* The Handoff Swimlanes component is an untyped reconstruction; these are the props the screen passes */
const HandoffSwimlanes = UntypedSwimlanes as unknown as ComponentType<{
  title?: string;
  lanes: HandoffLane[];
  tasks: HandoffTask[];
  onApprove?: () => void;
  onReject?: () => void;
  laneHeight?: number;
  fitHeight?: number;
}>;

/*
 * Agent Run / Handoffs – one agent run as swimlanes: a lane per person, agent and tool, every task in the lane of whoever
 * does it and an arrow each time work changes hands (the shared Handoff Swimlanes component). Below it, every handoff
 * as a row (newest first) that unfolds into both sides' steps with "Show in diagram"; a gate that waits for you asks
 * right in its row and in the diagram (Approve / Reject). The run plays itself step by step until it waits for you.
 * Stop run / Rerun and a More menu (copy link or id, export the trace, rerun) on the top right; the log's top edge
 * resizes it (drag, ↑/↓, Home/End, double-click resets).
 */

export type HandoffLane = {
  id: string;
  name: string;
  /** default "agent" */
  kind?: "person" | "agent" | "tool";
  role?: string;
  description?: string;
  /** A brand mark in place of the generated one */
  logo?: ReactNode;
  /** Its colour (default: from the lane's kind and place) */
  color?: string;
};

export type HandoffStatus =
  "queued" | "active" | "waiting" | "done" | "failed" | "skipped";

export type HandoffTask = {
  id: string;
  lane: string;
  title: string;
  /** start, an approval gate, or the end; a plain task by default */
  kind?: "start" | "gate" | "end";
  /** The tasks it waits for (default: the one before it) */
  after?: string[];
  /** What it hands on */
  output?: string;
  /** When it handed over, e.g. "14:02:26" */
  at?: string;
  detail?: string;
  duration?: string;
  status?: HandoffStatus;
};

/** One moment of the run: which tasks are done, running, failed and waiting for you */
export type HandoffStep = {
  done: string[];
  active: string[];
  failed?: string[];
  waiting?: string[];
};

export type AgentHandoffsScreenProps = Omit<
  AppShellProps,
  "children" | "workspace"
> & {
  /** Workspace in the sidebar (default "Northwind") */
  workspace?: string;
  /** The run's title (default "Ship the billing fix") */
  title?: string;
  /** The run's id (default "1284") */
  runId?: string;
  lanes?: HandoffLane[];
  tasks?: HandoffTask[];
  /** The run, moment by moment – it plays through them until a gate waits */
  steps?: HandoffStep[];
  /** Pins the run to one step (controlled, nothing plays) */
  step?: number;
  onApprove?: (task: HandoffTask) => void;
  onReject?: (task: HandoffTask) => void;
  onStop?: () => void;
  loading?: boolean;
  empty?: boolean;
};

const nav: ShellNavItem[] = [
  { label: "Overview", icon: DashboardSquare01Icon },
  { label: "Agents", icon: UserMultiple02Icon },
  { label: "Runs", icon: PlayCircleIcon },
  { label: "Workflows", icon: WorkflowIcon },
  { label: "Tools", icon: ToolsIcon },
];

function VercelLogo() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      style={{ color: "var(--strong)" }}
    >
      <path d="M12 3.5 22 20.5H2z" />
    </svg>
  );
}

export const sampleLanes: HandoffLane[] = [
  { id: "you", name: "You", kind: "person", role: "Owner" },
  {
    id: "planner",
    name: "Planner",
    role: "Splits the work",
    description:
      "Turns a request into tasks and hands each to the agent that fits it best.",
  },
  {
    id: "researcher",
    name: "Researcher",
    role: "Finds causes",
    description:
      "Reads logs, traces and old tickets until it knows why something broke.",
  },
  {
    id: "coder",
    name: "Coder",
    role: "Writes code",
    description:
      "Claude Code on the billing repo – opens a pull request per task.",
  },
  {
    id: "tester",
    name: "Tester",
    role: "Runs the tests",
    description:
      "Runs the suite on every change and hands failures straight back to whoever made them.",
  },
  {
    id: "writer",
    name: "Writer",
    role: "Docs & changelog",
    description:
      "Keeps the changelog and the help center in step with what ships.",
  },
  {
    id: "vercel",
    name: "Vercel",
    kind: "tool",
    role: "Deploys",
    logo: <VercelLogo />,
  },
];

export const sampleTasks: HandoffTask[] = [
  {
    id: "start",
    lane: "you",
    title: "Ship the billing fix",
    kind: "start",
    after: [],
    output: "The request",
    at: "14:02:11",
  },
  {
    id: "plan",
    lane: "planner",
    title: "Split into tasks",
    output: "2 tasks",
    at: "14:02:12",
    detail:
      "Find why invoice totals are off by a cent and fix it, and tell customers in the changelog.",
  },
  {
    id: "trace",
    lane: "researcher",
    title: "Trace the rounding bug",
    after: ["plan"],
    output: "Root cause",
    at: "14:02:26",
    detail:
      "Totals round every line, then add them up – 0.5 cents per line drift into the total.",
  },
  {
    id: "notes",
    lane: "writer",
    title: "Draft the changelog",
    after: ["plan"],
    output: "Changelog draft",
    at: "14:02:26",
    detail: "“Invoice totals now match your line items to the cent.”",
  },
  {
    id: "fix",
    lane: "coder",
    title: "Fix invoice rounding",
    after: ["trace"],
    output: "Patch",
    at: "14:03:40",
    detail:
      "Rounds once per invoice instead of per line – 3 files changed, PR #482.",
  },
  {
    id: "tests",
    lane: "tester",
    title: "Run the test suite",
    after: ["fix"],
    output: "2 failing tests",
    at: "14:05:02",
    detail:
      "2 of 312 failed – tax_rounding_spec still expects the old, drifting totals.",
  },
  {
    id: "fix2",
    lane: "coder",
    title: "Update the old tests",
    after: ["tests"],
    output: "Patch v2",
    at: "14:05:31",
    detail: "The two specs now expect the exact totals – PR #482 updated.",
  },
  {
    id: "tests2",
    lane: "tester",
    title: "Rerun the tests",
    after: ["fix2"],
    output: "312 passed · PR #482",
    at: "14:06:14",
    detail: "312 of 312 passed in 1m 02s.",
  },
  {
    id: "approve",
    lane: "you",
    title: "Approve deploy",
    kind: "gate",
    after: ["notes", "tests2"],
    output: "Go-ahead",
    at: "14:07:16",
    detail: "PR #482 and the changelog are ready to go out together.",
  },
  {
    id: "deploy",
    lane: "vercel",
    title: "Deploy to production",
    after: ["approve"],
    output: "Live on billing-web",
    at: "14:07:20",
    detail: "billing-web · production · build 1m 12s",
  },
  {
    id: "publish",
    lane: "writer",
    title: "Publish the changelog",
    after: ["approve"],
    output: "Changelog live",
    at: "14:07:20",
    detail: "Live on the help center and in the in-app What's new.",
  },
  {
    id: "end",
    lane: "you",
    title: "Shipped",
    kind: "end",
    after: ["deploy", "publish"],
    at: "14:08:32",
  },
];

const planned = ["start", "plan"];
const researched = [...planned, "notes", "trace"];
const tested = [...researched, "fix", "fix2", "tests2"];

export const sampleSteps: HandoffStep[] = [
  { done: ["start"], active: ["plan"] },
  { done: planned, active: ["trace", "notes"] },
  { done: [...planned, "notes"], active: ["trace"] },
  { done: researched, active: ["fix"] },
  { done: [...researched, "fix"], active: ["tests"] },
  { done: [...researched, "fix"], failed: ["tests"], active: [] },
  { done: [...researched, "fix"], failed: ["tests"], active: ["fix2"] },
  {
    done: [...researched, "fix", "fix2"],
    failed: ["tests"],
    active: ["tests2"],
  },
  { done: tested, failed: ["tests"], active: [], waiting: ["approve"] },
  {
    done: [...tested, "approve"],
    failed: ["tests"],
    active: ["deploy", "publish"],
  },
  {
    done: [...tested, "approve", "publish"],
    failed: ["tests"],
    active: ["deploy"],
  },
  {
    done: [...tested, "approve", "publish", "deploy", "end"],
    failed: ["tests"],
    active: [],
  },
];

/** How long each sample task took */
const sampleDurations: Record<string, string> = {
  plan: "14s",
  trace: "1m 14s",
  notes: "38s",
  fix: "1m 22s",
  tests: "29s",
  fix2: "43s",
  tests2: "1m 02s",
  approve: "4s",
  deploy: "1m 12s",
  publish: "6s",
};

/** How long the demo stays on each step before the next (ms) */
const STEP_MS = [2e3, 1600, 1800, 2400, 2200, 1800, 2200, 2400, 0, 1800, 2400];

/* The generated lane mark: a 3 × 3 pixel pattern from the lane's id, symmetric left to right */
const DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const markOf = (id: string) => {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let i = 0; i < 64; i++) {
    const bits = (h >> (i % 26)) & 63;
    const cells = [0, 1, 2].flatMap((row) => {
      const edge = (bits >> (row * 2)) & 1;
      return [edge, (bits >> (row * 2 + 1)) & 1, edge];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    h = (h * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
};

const PALETTE = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.85)",
  "rgba(95, 200, 138, 0.9)",
  "rgba(238, 62, 158, 0.8)",
  "rgba(94, 106, 210, 0.85)",
  "rgba(20, 160, 150, 0.85)",
];

/** Each lane's colour: people ink, tools muted, the first agent blue, the others from the palette */
const laneColors = (lanes: HandoffLane[]) => {
  let agents = 0;
  return new Map(
    lanes.map((lane) => {
      const kind = lane.kind ?? "agent";
      return [
        lane.id,
        lane.color ??
          (kind === "person"
            ? "var(--ink)"
            : kind === "tool"
              ? "var(--muted)"
              : agents++ === 0
                ? "var(--arh-blue)"
                : PALETTE[(agents - 2) % PALETTE.length]),
      ];
    }),
  );
};

function Who({
  lane,
  color,
  busy,
}: {
  lane?: HandoffLane;
  color?: string;
  busy?: boolean;
}) {
  if (!lane) return <span className="ui-arh-who">–</span>;
  const cells =
    lane.kind === "person" ? Array<number>(9).fill(1) : markOf(lane.id);
  return (
    <span className="ui-arh-who">
      {lane.logo ? (
        <span className="ui-arh-logo">{lane.logo}</span>
      ) : (
        <span
          className="ui-arh-mark"
          data-busy={busy && lane.kind !== "person" ? "" : undefined}
          style={{ "--c": color } as CSSProperties}
          aria-hidden="true"
        >
          {cells.map((on, i) => (
            <i
              key={i}
              data-on={on ? "" : undefined}
              style={{ animationDelay: `${DELAYS[i]}ms` }}
            />
          ))}
        </span>
      )}
      <span dir="auto">{lane.name}</span>
    </span>
  );
}

const STATUS: Record<HandoffStatus, string> = {
  queued: "Queued",
  active: "Running",
  waiting: "Waiting",
  done: "Done",
  failed: "Failed",
  skipped: "Skipped",
};

function Step({
  task,
  lane,
  color,
}: {
  task: HandoffTask;
  lane?: HandoffLane;
  color?: string;
}) {
  const status = task.status ?? "queued";
  const badge =
    status === "done" ? "done" : status === "active" ? "live" : status;
  return (
    <div className="ui-arh-step">
      <span className="ui-arh-step__who">
        <Who lane={lane} color={color} busy={status === "active"} />
      </span>
      <p className="ui-arh-step__text">
        <b dir="auto">{task.title}</b>
        {task.detail ? (
          <span dir="auto" title={task.detail}>
            {task.detail}
          </span>
        ) : null}
      </p>
      <span className="ui-arh-step__state">
        <span className="ui-arh-badge" data-state={badge}>
          {STATUS[status]}
        </span>
      </span>
      <span className="ui-arh-step__time ui-arh-num">
        {task.duration ?? ""}
      </span>
    </div>
  );
}

type RunState = "running" | "waiting" | "done" | "stopped";

const RUN_STATE: Record<RunState, string> = {
  running: "Running",
  waiting: "Waiting for you",
  done: "Shipped",
  stopped: "Stopped",
};

type Handoff = {
  id: string;
  from: HandoffTask;
  to: HandoffTask;
  what?: string;
  at?: string;
};

export function AgentHandoffsScreen({
  workspace = "Northwind",
  title = "Ship the billing fix",
  runId = "1284",
  lanes = sampleLanes,
  tasks = sampleTasks,
  steps = sampleSteps,
  step: stepProp,
  onApprove,
  onReject,
  onStop,
  loading = false,
  empty = false,
  ...props
}: AgentHandoffsScreenProps) {
  const [step, setStep] = useState(stepProp ?? 0);
  /* live, stopped (Stop run) or rejected (a gate's Reject) */
  const [mode, setMode] = useState<"live" | "stopped" | "rejected">("live");
  const [toast, showToast] = useToast();
  const diagramRef = useRef<HTMLDivElement>(null);
  const [logHeight, setLogHeight] = useState<number | null>(null);
  const [resizing, setResizing] = useState(false);
  const [fitHeight, setFitHeight] = useState<number>();

  /* Keep the newest running or waiting task in view */
  useEffect(() => {
    const scroller = diagramRef.current?.querySelector(
      ".ui-hsc__scroll[data-pan]",
    );
    if (!scroller) return;
    const live = [
      ...scroller.querySelectorAll(
        '.ui-hsc__node[data-status="active"], .ui-hsc__node[data-status="waiting"]',
      ),
    ];
    if (!live.length) return;
    const box = scroller.getBoundingClientRect();
    const node = live[live.length - 1].getBoundingClientRect();
    const start = box.left + 140;
    const by =
      node.right > box.right - 24
        ? node.right - box.right + 48
        : node.left < start
          ? node.left - start - 24
          : 0;
    if (by)
      scroller.scrollBy({
        left: by,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
  }, [step, fitHeight, mode]);

  /* Once the log has its own height, the diagram fits what is left */
  useEffect(() => {
    const diagram = diagramRef.current;
    if (logHeight === null || !diagram) {
      setFitHeight(undefined);
      return;
    }
    const ro = new ResizeObserver(() =>
      setFitHeight(Math.max(0, diagram.clientHeight - 10)),
    );
    ro.observe(diagram);
    return () => ro.disconnect();
  }, [logHeight]);

  const logRef = useRef<HTMLElement>(null);
  /* The log's rendered height, for the grip's aria-valuenow while it has no height of its own */
  const [logBox, setLogBox] = useState(0);
  useEffect(() => {
    const log = logRef.current;
    if (!log) return;
    const ro = new ResizeObserver(() => setLogBox(log.offsetHeight));
    ro.observe(log);
    return () => ro.disconnect();
  }, [empty]);
  const drag = useRef<{ y: number; h: number; s: number } | null>(null);
  /* The log's height range in canvas px. Upstream divides by the stage's scale only while dragging, so on a scaled
     stage the keys clamp to a smaller max (↑ could shrink the log); the scale is measured here for the keys too. */
  const bounds = () => {
    const panel = logRef.current?.parentElement;
    const scale = drag.current?.s ?? (panel ? panel.getBoundingClientRect().height / panel.offsetHeight || 1 : 1);
    const max = panel ? panel.getBoundingClientRect().height / scale - 140 : 600;
    return { min: 120, max: Math.max(120, max) };
  };
  const resize = (h: number) => {
    const { min, max } = bounds();
    setLogHeight(Math.round(Math.min(max, Math.max(min, h))));
  };

  const last = steps.length - 1;
  const now = steps[Math.min(step, last)] ?? { done: [], active: [] };

  /* The run plays itself until it waits for you or ends */
  useEffect(() => {
    if (
      stepProp !== undefined ||
      loading ||
      empty ||
      mode !== "live" ||
      step >= last ||
      now.waiting?.length
    )
      return;
    const id = window.setTimeout(
      () => setStep((s) => s + 1),
      STEP_MS[step] || 2400,
    );
    return () => window.clearTimeout(id);
  }, [step, last, stepProp, loading, empty, mode, now.waiting]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a controlled step pins the run, as upstream does
    if (stepProp !== undefined) setStep(stepProp);
  }, [stepProp]);

  const runState: RunState =
    mode === "live"
      ? now.waiting?.length
        ? "waiting"
        : step >= last && !now.active.length
          ? "done"
          : "running"
      : "stopped";

  const shown: HandoffTask[] = empty
    ? []
    : tasks.map((task) => {
        const status: HandoffStatus =
          (mode === "rejected" && now.waiting?.includes(task.id)) ||
          now.failed?.includes(task.id)
            ? "failed"
            : now.done.includes(task.id)
              ? "done"
              : now.active.includes(task.id)
                ? mode === "stopped"
                  ? "skipped"
                  : "active"
                : now.waiting?.includes(task.id)
                  ? "waiting"
                  : "queued";
        return {
          ...task,
          status,
          duration:
            status === "done"
              ? (task.duration ?? sampleDurations[task.id])
              : task.duration,
        };
      });
  const byId = new Map(shown.map((t) => [t.id, t]));
  const colors = laneColors(lanes);
  const laneOf = (id: string) => lanes.find((l) => l.id === id);
  const gate = shown.find((t) => t.status === "waiting" && t.kind === "gate");

  /* Every handoff that has happened: from each task it waited for to the task – newest first */
  const handoffs: Handoff[] = shown.flatMap((task, i) =>
    task.kind === "start" || task.status === "queued"
      ? []
      : (task.after ?? (i > 0 ? [shown[i - 1].id] : [])).flatMap((fromId) => {
          const from = byId.get(fromId);
          return from
            ? [
                {
                  id: `${fromId}-${task.id}`,
                  from,
                  to: task,
                  what: tasks.find((t) => t.id === fromId)?.output,
                  at: tasks.find((t) => t.id === task.id)?.at,
                },
              ]
            : [];
        }),
  );
  const order = new Map(handoffs.map((h, i) => [h.id, i]));
  handoffs.sort(
    (a, b) =>
      (b.at ?? "").localeCompare(a.at ?? "") ||
      order.get(b.id)! - order.get(a.id)!,
  );

  const [open, setOpen] = useState<string | null>(null);
  const asking = loading
    ? undefined
    : handoffs.find((h) => h.to.kind === "gate" && h.to.status === "waiting")
        ?.id;
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));
  const uid = useId();

  const approve = () => {
    if (!gate) return;
    onApprove?.(gate);
    setStep((s) => Math.min(last, s + 1));
    showToast(`${gate.title} – approved`);
  };
  const reject = () => {
    if (!gate) return;
    onReject?.(gate);
    setMode("rejected");
    showToast(`${gate.title} – rejected, the run stopped`);
  };
  const stop = () => {
    onStop?.();
    setMode("stopped");
    showToast("Run stopped");
  };
  const rerun = () => {
    setMode("live");
    setStep(0);
    showToast("Run started again");
  };
  /* Scrolls the diagram to a task and opens it */
  const showInDiagram = (task: HandoffTask) => {
    const node = [
      ...(diagramRef.current?.querySelectorAll(".ui-hsc__node") ?? []),
    ].find((n) =>
      n.getAttribute("aria-label")?.startsWith(`${task.title} – `),
    ) as HTMLElement | undefined;
    if (!node) return;
    node.scrollIntoView({
      block: "nearest",
      inline: "center",
      behavior: "smooth",
    });
    if (node.getAttribute("aria-expanded") !== "true") node.click();
  };

  return (
    <AppShell
      active="Runs"
      nav={nav}
      groups={[]}
      workspace={workspace}
      workspaceMeta="Pro plan"
      {...props}
    >
      <div className="ui-arh" data-resizing={resizing ? "" : undefined}>
        <header className="ui-arh-head">
          <div className="ui-arh-titlerow">
            <h1 dir="auto" title={title}>
              {title}
            </h1>
            {!loading && !empty && (
              <span className="ui-arh-sr" role="status">
                {RUN_STATE[runState]}
              </span>
            )}
            <span className="ui-arh-gap" />
            {!loading && !empty && (
              <div className="ui-arh-actions">
                {runState === "running" || runState === "waiting" ? (
                  <button type="button" className="ui-arh-btn" onClick={stop}>
                    <Icon icon={StopCircleIcon} size={15} />
                    Stop run
                  </button>
                ) : (
                  <button type="button" className="ui-arh-btn" onClick={rerun}>
                    <Icon icon={RepeatIcon} size={15} />
                    Rerun
                  </button>
                )}
                <ShellMenu
                  align="end"
                  items={[
                    {
                      label: "Copy run link",
                      icon: Copy01Icon,
                      onSelect: () => showToast("Link copied"),
                    },
                    {
                      label: "Copy run id",
                      icon: Copy01Icon,
                      onSelect: () => showToast(`run_${runId} copied`),
                    },
                    {
                      label: "Export trace",
                      icon: Download04Icon,
                      onSelect: () => showToast(`run-${runId}.json downloaded`),
                    },
                    {
                      label: "Rerun from the start",
                      icon: RepeatIcon,
                      divider: true,
                      onSelect: rerun,
                    },
                  ]}
                  trigger={({ open: menuOpen, toggle: toggleMenu }) => (
                    <button
                      type="button"
                      className="ui-arh-btn ui-arh-btn--icon"
                      aria-label="More"
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      onClick={toggleMenu}
                    >
                      <Icon icon={MoreHorizontalIcon} size={16} />
                    </button>
                  )}
                />
              </div>
            )}
          </div>
        </header>

        <div className="ui-arh-panel">
          <div className="ui-arh-diagram" ref={diagramRef}>
            {loading ? (
              <Loading label="Loading the handoffs" className="ui-arh-skel">
                {lanes.map((lane, i) => (
                  <span key={lane.id} className="ui-arh-skel__lane">
                    <Skeleton width={84} height={12} />
                    <Skeleton
                      width={104}
                      height={30}
                      radius={7}
                      className={`ui-arh-skel__box ui-arh-skel__box--${i % 3}`}
                    />
                  </span>
                ))}
              </Loading>
            ) : empty ? (
              <div className="ui-arh-emptycard">
                <EmptyState
                  bare
                  icon={WorkflowIcon}
                  title="Nothing handed over yet"
                  text="Once the run starts, every task shows up in the lane of whoever does it, with an arrow each time the work changes hands."
                />
              </div>
            ) : (
              <HandoffSwimlanes
                title="Who does what"
                lanes={lanes}
                tasks={shown}
                onApprove={approve}
                onReject={reject}
                laneHeight={50}
                fitHeight={fitHeight}
              />
            )}
          </div>

          {!empty && (
            <section
              ref={logRef}
              className="ui-arh-card"
              aria-label="Handoffs"
              data-sized={logHeight === null ? undefined : ""}
              style={
                logHeight === null
                  ? undefined
                  : ({ "--log-h": `${logHeight}px` } as CSSProperties)
              }
            >
              <div
                className="ui-arh-grip"
                role="separator"
                aria-orientation="horizontal"
                aria-label="Resize the handoffs"
                aria-valuenow={Math.round(logHeight ?? logBox)}
                aria-valuemin={120}
                tabIndex={0}
                onPointerDown={(e) => {
                  const grip = e.currentTarget;
                  if (!logRef.current) return;
                  grip.setPointerCapture(e.pointerId);
                  const scale =
                    grip.getBoundingClientRect().width / grip.offsetWidth || 1;
                  drag.current = {
                    y: e.clientY,
                    h: logRef.current.getBoundingClientRect().height / scale,
                    s: scale,
                  };
                  setResizing(true);
                }}
                onPointerMove={(e) => {
                  const d = drag.current;
                  if (d) resize(d.h - (e.clientY - d.y) / d.s);
                }}
                onPointerUp={() => {
                  drag.current = null;
                  setResizing(false);
                }}
                onPointerCancel={() => {
                  drag.current = null;
                  setResizing(false);
                }}
                onDoubleClick={() => setLogHeight(null)}
                onKeyDown={(e) => {
                  const h = logHeight ?? logRef.current?.offsetHeight ?? 200;
                  const by = e.shiftKey ? 64 : 16;
                  if (e.key === "ArrowUp") resize(h + by);
                  else if (e.key === "ArrowDown") resize(h - by);
                  else if (e.key === "Home") resize(bounds().max);
                  else if (e.key === "End") resize(bounds().min);
                  else return;
                  e.preventDefault();
                }}
              />
              <div className="ui-arh-table" role="table" aria-label="Handoffs">
                <div className="ui-arh-row ui-arh-row--head" role="row">
                  <span role="columnheader">From</span>
                  <span role="columnheader">To</span>
                  <span role="columnheader">What changed hands</span>
                  <span role="columnheader">State</span>
                  <span role="columnheader" data-num="true">
                    At
                  </span>
                </div>
                <div className="ui-arh-body" role="rowgroup">
                  {loading ? (
                    <Loading label="Loading the handoffs">
                      {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="ui-arh-row" data-skel="">
                          <Skeleton width={84} height={12} />
                          <Skeleton width={84} height={12} />
                          <Skeleton width={120} height={12} />
                          <Skeleton width={64} height={12} />
                          <Skeleton width={52} height={12} />
                        </div>
                      ))}
                    </Loading>
                  ) : (
                    handoffs.map((h) => {
                      const fromLane = laneOf(h.from.lane);
                      const toLane = laneOf(h.to.lane);
                      const state =
                        h.to.status === "done" || h.to.status === "skipped"
                          ? "done"
                          : h.to.status === "waiting"
                            ? "waiting"
                            : h.to.status === "failed"
                              ? "failed"
                              : "live";
                      const ask = h.id === asking;
                      const label = ask
                        ? "Needs you"
                        : {
                            done: "Handed over",
                            waiting: "Waiting for you",
                            failed:
                              h.to.kind === "gate" ? "Rejected" : "Failed",
                            live: "In progress",
                          }[state];
                      const isOpen = open === h.id;
                      return (
                        <div
                          key={h.id}
                          className="ui-arh-item"
                          data-open={isOpen ? "" : undefined}
                          data-ask={ask ? "" : undefined}
                        >
                          <div className="ui-arh-item__in">
                            <div
                              role="row"
                              tabIndex={0}
                              className="ui-arh-row"
                              aria-expanded={isOpen}
                              aria-controls={`${uid}-${h.id}`}
                              aria-label={`${fromLane?.name ?? "?"} to ${toLane?.name ?? "?"}: ${h.what ?? h.to.title}, ${label}${h.at ? `, ${h.at}` : ""}`}
                              onClick={() => toggle(h.id)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  toggle(h.id);
                                } else if (
                                  e.key === "ArrowDown" ||
                                  e.key === "ArrowUp"
                                ) {
                                  e.preventDefault();
                                  const rows = [
                                    ...(e.currentTarget
                                      .closest(".ui-arh-table")
                                      ?.querySelectorAll<HTMLElement>(
                                        ".ui-arh-row[tabindex]",
                                      ) ?? []),
                                  ];
                                  const at =
                                    rows.indexOf(e.currentTarget) +
                                    (e.key === "ArrowDown" ? 1 : -1);
                                  rows[
                                    Math.max(0, Math.min(rows.length - 1, at))
                                  ]?.focus();
                                }
                              }}
                            >
                              <span role="cell">
                                <Who
                                  lane={fromLane}
                                  color={colors.get(h.from.lane)}
                                />
                              </span>
                              <span role="cell" className="ui-arh-to">
                                <Icon icon={ArrowRight01Icon} size={12} />
                                <Who
                                  lane={toLane}
                                  color={colors.get(h.to.lane)}
                                  busy={h.to.status === "active"}
                                />
                              </span>
                              <span
                                role="cell"
                                className="ui-arh-what"
                                dir="auto"
                                title={
                                  ask ? h.to.title : (h.what ?? h.to.title)
                                }
                              >
                                {ask ? (
                                  <>
                                    <span
                                      className="ui-arh-badge"
                                      data-state="waiting"
                                    >
                                      Needs you
                                    </span>
                                    {h.to.title}
                                  </>
                                ) : (
                                  (h.what ?? h.to.title)
                                )}
                              </span>
                              {ask ? (
                                <span
                                  role="cell"
                                  className="ui-arh-askcell"
                                  onClick={(e) => e.stopPropagation()}
                                  onKeyDown={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    className="ui-arh-btn ui-arh-btn--sm"
                                    onClick={reject}
                                    aria-label={`Reject: ${h.to.title}`}
                                  >
                                    <Icon icon={Cancel01Icon} size={14} />
                                    <span className="ui-arh-btn__label">
                                      Reject
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    className="ui-arh-btn ui-arh-btn--sm ui-arh-btn--primary"
                                    onClick={approve}
                                    aria-label={`Approve: ${h.to.title}`}
                                  >
                                    <Icon
                                      icon={CheckmarkCircle02Icon}
                                      size={14}
                                    />
                                    Approve
                                  </button>
                                </span>
                              ) : (
                                <>
                                  <span role="cell">
                                    <span
                                      className="ui-arh-badge"
                                      data-state={state}
                                    >
                                      {label}
                                    </span>
                                  </span>
                                  <span
                                    role="cell"
                                    data-num="true"
                                    className="ui-arh-num ui-arh-at"
                                  >
                                    {h.at ?? "–"}
                                    <Icon icon={ArrowDown01Icon} size={14} />
                                  </span>
                                </>
                              )}
                            </div>
                            <div
                              className="ui-arh-more"
                              id={`${uid}-${h.id}`}
                              role="row"
                              inert={!isOpen}
                            >
                              <div className="ui-arh-more__clip" role="cell">
                                <div className="ui-arh-more__body">
                                  <Step
                                    task={h.from}
                                    lane={fromLane}
                                    color={colors.get(h.from.lane)}
                                  />
                                  <Step
                                    task={h.to}
                                    lane={toLane}
                                    color={colors.get(h.to.lane)}
                                  />
                                  <div className="ui-arh-step ui-arh-step--foot">
                                    <button
                                      type="button"
                                      className="ui-arh-link"
                                      onClick={() => showInDiagram(h.to)}
                                    >
                                      Show in diagram
                                      <Icon
                                        icon={ArrowUpRight01Icon}
                                        size={13}
                                      />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
        {toast}
      </div>
    </AppShell>
  );
}
