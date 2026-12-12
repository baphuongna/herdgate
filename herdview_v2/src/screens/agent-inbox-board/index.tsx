/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
/*
 * herdview fork of screens/agent-inbox-board (kit-first K2b). Changes from the vendor file, and nothing else:
 *  - imports point at the vendor tree (this file lives in herdview_v2/src/screens/);
 *  - `renderActions(task)`: what the open task needs is herdview's own reply (a shell line, text or a key), which
 *    Approve / Reject cannot carry, so the panel draws what the host gives it in their place;
 *  - "New task" shows only when `onCreate` is given (herdview starts agents from the Workbench).
 */
"use client";

import "./index.css";

import {
  Component,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  AnalyticsIcon,
  AppShell,
  CheckListIcon,
  EmptyState,
  FilterIcon,
  Icon,
  Loading,
  SettingsIcon,
  ShellMenu,
  Skeleton,
  useToast,
  useWorkArea,
  type AppShellProps,
  type ShellNavGroup,
  type ShellNavItem,
} from "../../../../herdview/vendor/tavrix/code/screens/app-shell/index.tsx";
import { Calendar03Icon, LeftToRightListBulletIcon, PlusSignIcon, Search01Icon, SidebarLeftIcon_r } from "../../../../herdview/vendor/tavrix/code/screens/app-shell/icons.ts";
import { Brain02Icon, InboxIcon, Message01Icon } from "../../../../herdview/vendor/tavrix/code/screens/agent-chat-rail/icons.ts";
import { Shield01Icon } from "../../../../herdview/vendor/tavrix/code/screens/settings-general/settings-icons.ts";
import { AiMagicIcon, BoardIcon, Task01Icon, Wrench01Icon } from "./icons.ts";

/*
 * Agent Inbox Board – background agent tasks in three lanes (Needs you · Running · Done) inside the App Shell, as
 * a board or a list. Scopes filter the lanes, "Agents" hides agents' tasks, "New task" starts one in a dialog.
 * A task opens in the work area on the right: what it needs (Approve / Reject, Retry, Open), status with a live
 * timer, agent, sources and tool calls, and the steps it took. When a task changes lane, the board waits 900ms,
 * then the cards glide to their new places. J / K step through the tasks. `loading` shows skeletons, `empty` the
 * "No tasks yet" state.
 */

export type AgentTaskStatus = "waiting" | "failed" | "running" | "done" | "stopped";
export type AgentTaskStep = { label: string; time?: string };
export type AgentTask = {
  id: string;
  title: string;
  description?: string;
  /** Id of the agent working on it */
  agent: string;
  status: AgentTaskStatus;
  /** Running or waiting: when it started (ms) – the timer counts from here */
  startedAt?: number;
  /** Finished, failed or stopped: how long it took (ms) */
  elapsed?: number;
  sources?: number;
  tools?: number;
  steps?: AgentTaskStep[];
};
/** An agent; its id draws its pixel mark, color tints it */
export type InboxAgent = { id: string; name: string; color?: string };
type Lane = "needs" | "running" | "done";
type Scope = "all" | Lane;
type View = "board" | "list";

export type AgentInboxBoardScreenProps = Omit<AppShellProps, "children" | "workspace"> & {
  workspace?: string;
  /** The tasks (default: sample tasks); a new array replaces the screen's own list */
  tasks?: AgentTask[];
  agents?: InboxAgent[];
  defaultView?: View;
  /** Id of the task open in the work area at the start */
  defaultOpen?: string;
  onApprove?: (task: AgentTask) => void;
  onReject?: (task: AgentTask) => void;
  onRetry?: (task: AgentTask) => void;
  /** Shows an "Open" button on running and done tasks */
  onOpen?: (task: AgentTask) => void;
  onCreate?: (task: AgentTask) => void;
  /** Skeletons in the lanes and the panel */
  loading?: boolean;
  /** No tasks: the "No tasks yet" state */
  empty?: boolean;
  /** herdview: replaces the panel's Approve / Reject / Retry / Open with the host's own actions */
  renderActions?: (task: AgentTask) => ReactNode;
};

const NAV: ShellNavItem[] = [
  { label: "Thread", icon: Message01Icon },
  { label: "Inbox", icon: InboxIcon, count: 2 },
  { label: "Tasks", icon: CheckListIcon },
  { label: "Memory", icon: Brain02Icon },
  { label: "Skills", icon: AiMagicIcon },
];
const GROUPS: ShellNavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Schedules", icon: Calendar03Icon },
      { label: "Activity", icon: Task01Icon },
      { label: "Usage", icon: AnalyticsIcon },
      { label: "Permissions", icon: Shield01Icon },
      { label: "Settings", icon: SettingsIcon },
    ],
  },
];

export const sampleAgents: InboxAgent[] = [
  { id: "builder", name: "Builder", color: "#0190fe" },
  { id: "reviewer", name: "Reviewer", color: "#a651f0" },
  { id: "ops", name: "Ops", color: "#13b3a0" },
  { id: "writer", name: "Writer", color: "#ee3e9e" },
];

/** Outside components, so the React lint's purity rule doesn't flag the clock in handlers */
export const now = () => Date.now();

const MINUTE = 60_000;
/** Upstream's sample tasks, with running timers started relative to `at` */
export const sampleTasks = (at = now()): AgentTask[] => [
  {
    id: "migrate",
    title: "Migrate users table",
    description: "Split users into accounts and profiles on Postgres 17. The dry run on staging passed.",
    agent: "builder",
    status: "waiting",
    startedAt: at - 6 * MINUTE - 12_000,
    sources: 9,
    tools: 14,
    steps: [
      { label: "Read the schema and 14 migrations", time: "6m ago" },
      { label: "Wrote migration 0042_split_users", time: "4m ago" },
      { label: "Dry run on staging – no errors", time: "2m ago" },
      { label: "Wants to run it on production", time: "1m ago" },
    ],
  },
  {
    id: "crm",
    title: "Clean up CRM contacts",
    description: "Matched 1,312 likely duplicates, then the merge hit the API rate limit.",
    agent: "ops",
    status: "failed",
    elapsed: 161_000,
    sources: 2,
    tools: 6,
    steps: [
      { label: "Loaded 18,240 contacts", time: "9m ago" },
      { label: "Matched 1,312 likely duplicates", time: "8m ago" },
      { label: "Merge stopped – API rate limit (429)", time: "7m ago" },
    ],
  },
  {
    id: "review",
    title: "Review PR #482",
    description: "Billing webhooks: reading the diff and the test run, writing comments.",
    agent: "reviewer",
    status: "running",
    startedAt: at - 3 * MINUTE - 40_000,
    sources: 12,
    tools: 21,
    steps: [
      { label: "Read 12 changed files", time: "2m ago" },
      { label: "Ran the test suite – 214 passed", time: "1m ago" },
      { label: "Writing review comments", time: "now" },
    ],
  },
  {
    id: "notes",
    title: "Release notes v2.4",
    description: "Grouping 23 merged pull requests into features and fixes.",
    agent: "writer",
    status: "running",
    startedAt: at - 1 * MINUTE - 18_000,
    sources: 23,
    tools: 5,
    steps: [
      { label: "Collected 23 merged pull requests", time: "1m ago" },
      { label: "Drafting the highlights", time: "now" },
    ],
  },
  {
    id: "scan",
    title: "Dependency audit",
    description: "Checking 214 packages for known vulnerabilities and outdated majors.",
    agent: "ops",
    status: "running",
    startedAt: at - 42_000,
    sources: 3,
    tools: 4,
    steps: [{ label: "Reading the lockfile", time: "now" }],
  },
  {
    id: "digest",
    title: "Weekly metrics digest",
    description: "Pulled numbers from three dashboards and posted the summary to #metrics.",
    agent: "writer",
    status: "done",
    elapsed: 252_000,
    sources: 3,
    tools: 8,
    steps: [
      { label: "Pulled numbers from 3 dashboards", time: "22m ago" },
      { label: "Posted to #metrics", time: "18m ago" },
    ],
  },
  {
    id: "onboarding",
    title: "Onboarding emails",
    description: "Rewrote the three welcome emails in the brand voice and scheduled them.",
    agent: "writer",
    status: "done",
    elapsed: 423_000,
    sources: 5,
    tools: 11,
    steps: [
      { label: "Rewrote 3 emails in the brand voice", time: "1h ago" },
      { label: "Scheduled them in the CRM", time: "58m ago" },
    ],
  },
];

const LANES: { id: Lane; label: string }[] = [
  { id: "needs", label: "Needs you" },
  { id: "running", label: "Running" },
  { id: "done", label: "Done" },
];
const laneOf = (status: AgentTaskStatus): Lane => (status === "waiting" || status === "failed" ? "needs" : status === "running" ? "running" : "done");
const STATUS_LABEL: Record<AgentTaskStatus, string> = {
  waiting: "Waiting for you",
  failed: "Failed",
  running: "Running",
  done: "Done in",
  stopped: "Stopped",
};
/** Running and waiting tasks show a live timer */
const isLive = (status: AgentTaskStatus) => status === "running" || status === "waiting";

const pad = (n: number) => String(n).padStart(2, "0");
/** 42s · 6m 12s · 1h 05m · 2d 3h */
const formatDuration = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${pad(s % 60)}s`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ${pad(m % 60)}m` : `${Math.floor(h / 24)}d ${h % 24}h`;
};
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en");
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";
const isTyping = (el: Element | null) =>
  !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);

/** One shared 1s interval for every live timer on the page */
const ticker = { subs: new Set<() => void>(), id: 0 };
function useNow(live: boolean) {
  const [time, setTime] = useState(now);
  useEffect(() => {
    if (!live) return;
    const tick = () => setTime(now());
    tick();
    ticker.subs.add(tick);
    ticker.id ||= window.setInterval(() => ticker.subs.forEach((fn) => fn()), 1000);
    return () => {
      ticker.subs.delete(tick);
      if (!ticker.subs.size) {
        window.clearInterval(ticker.id);
        ticker.id = 0;
      }
    };
  }, [live]);
  return time;
}
/** Counts up from `since`, or shows `fixed` */
function Duration({ since, fixed }: { since?: number; fixed: number }) {
  const time = useNow(since !== undefined);
  return <>{formatDuration(since === undefined ? fixed : time - since)}</>;
}

/** Blink delays of the agent mark's nine pixels */
const PIXEL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
/** A mirrored 3 × 3 pixel pattern from the agent id, at least five pixels lit */
const pixelPattern = (id: string) => {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  for (let i = 0; i < 64; i++) {
    const bits = (hash >> (i % 26)) & 63;
    const cells = [0, 1, 2].flatMap((row) => {
      const side = (bits >> (row * 2)) & 1;
      return [side, (bits >> (row * 2 + 1)) & 1, side];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
};

function AgentMark({ id, color, busy }: { id: string; color?: string; busy?: boolean }) {
  return (
    <span className="ui-aib-agent" data-busy={busy || undefined} style={color ? ({ "--aib-mark": color } as CSSProperties) : undefined} aria-hidden="true">
      {pixelPattern(id).map((on, i) => (
        <i key={i} data-on={on ? "" : undefined} style={{ animationDelay: `${PIXEL_DELAYS[i]}ms` }} />
      ))}
    </span>
  );
}

function StateMark({ status }: { status: AgentTaskStatus }) {
  return (
    <svg className="ui-aib-state" data-status={status} viewBox="0 0 14 14" aria-hidden="true">
      {status === "running" && (
        <>
          <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.6" />
          <path d="M7 2a5 5 0 0 1 5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {status === "waiting" && <path d="M7 2.2 12.4 11.4H1.6Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />}
      {status === "done" && (
        <>
          <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="7" cy="7" r="2.6" fill="currentColor" />
        </>
      )}
      {status === "failed" && (
        <>
          <circle cx="7" cy="7" r="5.4" fill="currentColor" />
          <path d="M7 4.3v3.1M7 9.6v.1" stroke="var(--card)" strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
      {status === "stopped" && (
        <>
          <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M4.8 7h4.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
const LaneMark = ({ lane }: { lane: Lane }) => <StateMark status={lane === "needs" ? "waiting" : lane === "running" ? "running" : "done"} />;

/** Where a task card/row sits, by task id */
type Boxes = Map<string, DOMRect>;
/**
 * Moves cards to their new places (FLIP): reads every card's box right before React changes the DOM, then animates
 * from there. Upstream reads the boxes during render; a class's getSnapshotBeforeUpdate does the same without
 * touching refs while rendering.
 */
class FlipLayout extends Component<{ flipKey: string; items: RefObject<Map<string, HTMLElement>>; children: ReactNode }> {
  boxes: Boxes = new Map();
  getSnapshotBeforeUpdate(prev: { flipKey: string }) {
    if (prev.flipKey !== this.props.flipKey) this.boxes = new Map([...this.props.items.current].map(([id, el]) => [id, el.getBoundingClientRect()]));
    return null;
  }
  componentDidUpdate(prev: { flipKey: string }) {
    if (prev.flipKey === this.props.flipKey || reducedMotion()) return;
    for (const [id, el] of this.props.items.current) {
      const from = this.boxes.get(id);
      if (!from) {
        el.animate(
          [
            { opacity: 0, transform: "translateY(6px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 380, easing: EASE },
        );
        continue;
      }
      const to = el.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)`, zIndex: 2 },
          { transform: "none", zIndex: 2 },
        ],
        { duration: 560, easing: EASE },
      );
    }
  }
  render() {
    return this.props.children;
  }
}

const lanesOf = (tasks: AgentTask[]) => Object.fromEntries(tasks.map((task) => [task.id, laneOf(task.status)])) as Record<string, Lane>;

export function AgentInboxBoardScreen({
  workspace = "Fieldwork",
  tasks,
  agents = sampleAgents,
  defaultView = "board",
  defaultOpen = "migrate",
  onApprove,
  onReject,
  onRetry,
  onOpen,
  onCreate,
  loading,
  empty,
  onNavigate,
  renderActions,
  ...shell
}: AgentInboxBoardScreenProps) {
  const isEmpty = !!empty && !loading;
  const [sample] = useState(() => sampleTasks());
  const source = tasks ?? sample;
  const [list, setList] = useState<AgentTask[]>(() => (isEmpty ? [] : source));
  // A new tasks prop (or the empty switch) replaces the list
  const [synced, setSynced] = useState({ source, isEmpty });
  if (synced.source !== source || synced.isEmpty !== isEmpty) {
    setSynced({ source, isEmpty });
    setList(isEmpty ? [] : source);
  }
  const [view, setView] = useState<View>(defaultView);
  const [openId, setOpenId] = useState(defaultOpen);
  const [scope, setScope] = useState<Scope>("all");
  const [hidden, setHidden] = useState<string[]>([]);
  /** The New task dialog is open; it portals into the app root */
  const [creating, setCreating] = useState<Element | null>(null);
  const [toast, showToast] = useToast();
  const rootRef = useRef<HTMLDivElement>(null);
  const openCreate = () => setCreating(rootRef.current?.closest(".ui-as-app") ?? null);
  const agentOf = (id: string): InboxAgent => agents.find((agent) => agent.id === id) ?? { id, name: id };
  const visible = list.filter((task) => !hidden.includes(task.agent));

  /* A task that changes lane stays where it is for 900ms (you see its new status first), then moves */
  const [lanes, setLanes] = useState(() => lanesOf(list));
  const laneKey = list.map((task) => `${task.id}:${laneOf(task.status)}`).join("|");
  useEffect(() => {
    const pairs = laneKey ? laneKey.split("|").map((pair) => [pair.slice(0, pair.lastIndexOf(":")), pair.slice(pair.lastIndexOf(":") + 1)]) : [];
    const target = Object.fromEntries(pairs) as Record<string, Lane>;
    if (!Object.keys(target).some((id) => lanes[id] !== target[id])) return;
    const timer = window.setTimeout(() => setLanes(target), reducedMotion() || !Object.keys(lanes).length ? 0 : 900);
    return () => window.clearTimeout(timer);
  }, [laneKey, lanes]);
  const shownLane = (task: AgentTask) => lanes[task.id] ?? laneOf(task.status);
  const items = useRef(new Map<string, HTMLElement>());
  const flipKey = JSON.stringify(lanes) + view + scope + hidden.join();

  const update = (task: AgentTask, change: Partial<AgentTask>, step: string) =>
    setList((all) => all.map((t) => (t.id === task.id ? { ...t, ...change, steps: [...(t.steps ?? []), { label: step, time: "now" }] } : t)));
  const approve = (task: AgentTask) => {
    update(task, { status: "running", startedAt: now() }, "You approved – continuing");
    showToast(`Approved “${task.title}”`);
    onApprove?.(task);
  };
  const reject = (task: AgentTask) => {
    update(task, { status: "stopped", elapsed: task.startedAt ? now() - task.startedAt : task.elapsed }, "You rejected it – stopped");
    showToast(`Stopped “${task.title}”`);
    onReject?.(task);
  };
  const retry = (task: AgentTask) => {
    update(task, { status: "running", startedAt: now(), elapsed: undefined }, "Retrying");
    onRetry?.(task);
  };
  const create = (title: string, agent: string) => {
    const task: AgentTask = {
      id: `t${now()}`,
      title,
      agent,
      status: "running",
      startedAt: now(),
      sources: 0,
      tools: 0,
      steps: [{ label: "Planning the work", time: "now" }],
      description: "Just started – reading what it needs.",
    };
    setList((all) => [task, ...all]);
    setCreating(null);
    setScope("all");
    showToast(`${agentOf(agent).name} started “${title}”`);
    onCreate?.(task);
  };

  /* J / K move focus through the tasks while focus is on the page (not in a field, menu or dialog) */
  const step = (by: number) => {
    const buttons = [...(rootRef.current?.querySelectorAll<HTMLElement>("[data-task]") ?? [])];
    if (!buttons.length) return;
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    (at < 0 ? buttons[0] : buttons[Math.min(buttons.length - 1, Math.max(0, at + by))])?.focus();
  };
  const onWindowKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
    const active = document.activeElement;
    if ((active && active !== document.body && !rootRef.current?.contains(active)) || isTyping(active) || document.querySelector(".ui-aib-modal, .ui-as-popover"))
      return;
    const key = event.key.toLowerCase();
    if (key === "j" || key === "k") {
      event.preventDefault();
      step(key === "j" ? 1 : -1);
    }
  });
  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => onWindowKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  /** ← → move between a tab or radio group's buttons and pick the one they land on */
  const arrows = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const buttons = [...event.currentTarget.querySelectorAll("button")];
    const next = buttons[(buttons.indexOf(document.activeElement as HTMLButtonElement) + (event.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length];
    event.preventDefault();
    next?.focus();
    next?.click();
  };
  const track = (id: string) => (el: HTMLLIElement | null) => {
    if (el) items.current.set(id, el);
    else items.current.delete(id);
  };

  const foot = (task: AgentTask) => {
    const since = isLive(task.status) ? (task.startedAt ?? now()) : undefined;
    const timed = task.status !== "failed" && (task.status !== "done" || task.elapsed !== undefined);
    return (
      <span className="ui-aib-foot">
        <span className="ui-aib-foot__state">
          <StateMark status={task.status} />
          <span className="ui-aib-foot__word">{task.status === "done" && !timed ? "Done" : task.status === "waiting" ? "Waiting" : STATUS_LABEL[task.status]}</span>
          {timed && (
            <span className="ui-aib-num ui-aib-foot__time">
              {isLive(task.status) && <span className="ui-aib-foot__dot">· </span>}
              <Duration since={since} fixed={task.elapsed ?? 0} />
            </span>
          )}
        </span>
        <span className="ui-aib-counts">
          {task.sources !== undefined && (
            <span title={`Sources read: ${full.format(task.sources)}`}>
              <Icon icon={Search01Icon} size={12} />
              {compact.format(task.sources)}
            </span>
          )}
          {task.tools !== undefined && (
            <span title={`Tool calls: ${full.format(task.tools)}`}>
              <Icon icon={Wrench01Icon} size={12} />
              {compact.format(task.tools)}
            </span>
          )}
        </span>
      </span>
    );
  };

  const open = (id: string) => {
    setOpenId(id);
    workArea.show("task");
  };
  const label = (task: AgentTask) => `${task.title} – ${task.status === "done" ? "Done" : STATUS_LABEL[task.status]}, ${agentOf(task.agent).name}`;

  const card = (task: AgentTask, i: number) => {
    const agent = agentOf(task.agent);
    return (
      <li key={task.id} ref={track(task.id)} className="ui-aib-card ui-as-rise" style={{ "--i": i } as CSSProperties} data-status={task.status}>
        <button type="button" className="ui-aib-card__main" data-task={task.id} aria-current={openId === task.id || undefined} aria-label={label(task)} onClick={() => open(task.id)}>
          <b className="ui-aib-card__title">
            <AgentMark id={agent.id} color={agent.color} busy={task.status === "running"} />
            <span dir="auto" title={task.title}>
              {task.title}
            </span>
          </b>
          <span className="ui-aib-card__text" dir="auto" data-empty={!task.description || undefined}>
            {task.description || "No description"}
          </span>
          {foot(task)}
        </button>
      </li>
    );
  };
  const row = (task: AgentTask, i: number) => {
    const agent = agentOf(task.agent);
    return (
      <li key={task.id} ref={track(task.id)} className="ui-aib-row ui-as-rise" style={{ "--i": i } as CSSProperties} data-status={task.status}>
        <button type="button" className="ui-aib-row__main" data-task={task.id} aria-current={openId === task.id || undefined} aria-label={label(task)} onClick={() => open(task.id)}>
          <AgentMark id={agent.id} color={agent.color} busy={task.status === "running"} />
          <b className="ui-aib-row__title" dir="auto" title={task.title}>
            {task.title}
          </b>
          <span className="ui-aib-row__text" dir="auto">
            {task.description}
          </span>
          <span className="ui-aib-row__end">{foot(task)}</span>
        </button>
      </li>
    );
  };

  const openTask = loading ? undefined : list.find((task) => task.id === openId);
  const workArea = useWorkArea({
    tabs: [
      {
        id: "task",
        title: loading ? "Loading" : openTask ? openTask.title : "Task",
        icon: InboxIcon,
        content: loading ? (
          <TaskSkeleton />
        ) : openTask ? (
          <TaskPanel
            key={openTask.id}
            task={openTask}
            agent={agentOf(openTask.agent)}
            onApprove={() => approve(openTask)}
            onReject={() => reject(openTask)}
            onRetry={() => retry(openTask)}
            onOpen={onOpen && (() => onOpen(openTask))}
            custom={renderActions?.(openTask)}
          />
        ) : (
          <div className="ui-aib-panel ui-aib-panel--empty">
            <EmptyState bare title="Nothing open" text="Pick a task to see what the agent did and what it needs from you." />
          </div>
        ),
      },
    ],
    defaultTabs: ["task"],
    newTab: false,
  });

  const lanesShown = LANES.filter((lane) => scope === "all" || scope === lane.id);
  const inLane = (lane: Lane) => visible.filter((task) => shownLane(task) === lane);
  const count = (lane: Lane) => visible.filter((task) => laneOf(task.status) === lane).length;
  const needs = count("needs");

  const body = () => {
    if (!loading && list.length === 0)
      return (
        <div className="ui-aib__none">
          <EmptyState
            icon={InboxIcon}
            title="No tasks yet"
            text="When your agents work in the background, their tasks show up here – and what needs you comes first."
            action={
              onCreate && (
                <button type="button" className="ui-aib-btn" onClick={openCreate}>
                  <Icon icon={PlusSignIcon} size={14} />
                  New task
                </button>
              )
            }
          />
        </div>
      );
    if (view === "board")
      return (
        <div key="board" className="ui-aib__board">
          {lanesShown.map((lane, li) => {
            const tasksIn = inLane(lane.id);
            return (
              <section key={lane.id} className="ui-aib-col ui-as-rise" style={{ "--i": li } as CSSProperties} aria-label={lane.label}>
                <header className="ui-aib-col__head">
                  <LaneMark lane={lane.id} />
                  <span className="ui-aib-col__label">{lane.label}</span>
                  {!loading && <span className="ui-aib-col__count ui-aib-num">{tasksIn.length > 999 ? "999+" : tasksIn.length}</span>}
                </header>
                {loading ? (
                  <Loading label={`Loading ${lane.label}`} className="ui-aib-col__cards">
                    {[0, 1, 2].slice(0, 3 - li).map((i) => (
                      <div key={i} className="ui-aib-card ui-aib-card--skel" data-skel="">
                        <div className="ui-aib-card__main">
                          <span className="ui-aib-card__title">
                            <Skeleton width={16} height={16} radius={4} />
                            <Skeleton width={[140, 110, 160][i]} height={10} />
                          </span>
                          <span className="ui-aib-card__text">
                            <Skeleton width="92%" height={9} />
                            <Skeleton width="64%" height={9} />
                          </span>
                          <span className="ui-aib-foot">
                            <Skeleton width={96} height={8} />
                            <Skeleton width={48} height={8} />
                          </span>
                        </div>
                      </div>
                    ))}
                  </Loading>
                ) : (
                  <ul className="ui-aib-col__cards">
                    {tasksIn.length === 0 && <li className="ui-aib-col__empty">{lane.id === "needs" ? "Nothing needs you" : "Nothing here"}</li>}
                    {tasksIn.map(card)}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      );
    return (
      <div key="list" className="ui-aib__list">
        {lanesShown.map((lane) => {
          const tasksIn = inLane(lane.id);
          return (
            <section key={lane.id} className="ui-aib-group" aria-label={lane.label}>
              <header className="ui-aib-group__head">
                <LaneMark lane={lane.id} />
                <span>{lane.label}</span>
                {!loading && <span className="ui-aib-col__count ui-aib-num">{tasksIn.length}</span>}
              </header>
              {loading ? (
                <Loading label={`Loading ${lane.label}`} className="ui-aib-rows">
                  {[0, 1].map((i) => (
                    <div key={i} className="ui-aib-row" data-skel="">
                      <div className="ui-aib-row__main">
                        <Skeleton width={16} height={16} radius={4} />
                        <Skeleton width={[160, 120][i]} height={10} />
                        <span className="ui-aib-row__text">
                          <Skeleton width="70%" height={9} />
                        </span>
                      </div>
                    </div>
                  ))}
                </Loading>
              ) : (
                <ul className="ui-aib-rows">
                  {tasksIn.length === 0 && <li className="ui-aib-col__empty">{lane.id === "needs" ? "Nothing needs you" : "Nothing here"}</li>}
                  {tasksIn.map(row)}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    );
  };

  return (
    <AppShell
      active="Inbox"
      nav={NAV.map((item) => (item.label === "Inbox" ? { ...item, count: loading ? undefined : needs || undefined } : item))}
      groups={GROUPS}
      workspace={workspace}
      workspaceMeta="Pro · Personal"
      sideCards={false}
      workArea={workArea}
      panelTitle="Task"
      panelWidth={{ default: 360, min: 300, max: 520 }}
      onNavigate={onNavigate}
      {...shell}
    >
      <div ref={rootRef} className="ui-aib" data-view={view}>
        <div className="ui-aib__toolbar">
          <span className="ui-aib__scopes" role="tablist" aria-label="Tasks" onKeyDown={arrows}>
            {(["all", "needs", "running", "done"] as const).map((id) => (
              <button key={id} type="button" role="tab" aria-selected={scope === id} tabIndex={scope === id ? 0 : -1} onClick={() => setScope(id)}>
                {id === "all" ? "All tasks" : LANES.find((lane) => lane.id === id)?.label}
                {!loading && <span className="ui-aib-num">{id === "all" ? visible.length : count(id)}</span>}
              </button>
            ))}
          </span>
          <span className="ui-aib__tools">
            <ShellMenu
              align="end"
              title="Show agents"
              className="ui-aib__menu"
              items={agents.map((agent) => ({
                label: agent.name,
                logo: <AgentMark id={agent.id} color={agent.color} />,
                checked: !hidden.includes(agent.id),
                onSelect: () => setHidden((ids) => (ids.includes(agent.id) ? ids.filter((id) => id !== agent.id) : [...ids, agent.id])),
              }))}
              trigger={({ open: isOpen, toggle }) => (
                <button type="button" className="ui-aib__tool" aria-expanded={isOpen} data-active={hidden.length > 0 || undefined} onClick={toggle}>
                  <Icon icon={FilterIcon} size={15} />
                  <span className="ui-aib__tool-label">Agents</span>
                  {hidden.length > 0 && <span className="ui-aib__badge">{agents.length - hidden.length}</span>}
                </button>
              )}
            />
            <span className="ui-aib__views" role="radiogroup" aria-label="View" onKeyDown={arrows}>
              {(["board", "list"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={view === v}
                  aria-label={v === "board" ? "Board" : "List"}
                  data-tip={v === "board" ? "Board" : "List"}
                  tabIndex={view === v ? 0 : -1}
                  onClick={() => setView(v)}
                >
                  <Icon icon={v === "board" ? BoardIcon : LeftToRightListBulletIcon} size={15} />
                </button>
              ))}
            </span>
            {onCreate && (
              <button type="button" className="ui-aib__new" onClick={openCreate}>
                <Icon icon={PlusSignIcon} size={14} />
                <span>New task</span>
              </button>
            )}
          </span>
        </div>
        <FlipLayout flipKey={flipKey} items={items}>
          {body()}
        </FlipLayout>
        <span className="ui-aib-sr" aria-live="polite">
          {loading ? "" : `${needs} ${needs === 1 ? "needs" : "need"} you, ${count("running")} running`}
        </span>
      </div>
      {creating && createPortal(<NewTask agents={agents} onCreate={create} onClose={() => setCreating(null)} />, creating)}
      {toast}
    </AppShell>
  );
}

/** The open task in the work area: what it needs, status, agent, counts and its steps */
function TaskPanel({
  task,
  agent,
  onApprove,
  onReject,
  onRetry,
  onOpen,
  custom,
}: {
  task: AgentTask;
  agent: InboxAgent;
  onApprove: () => void;
  onReject: () => void;
  onRetry: () => void;
  onOpen?: () => void;
  custom?: ReactNode;
}) {
  const steps = task.steps ?? [];
  const since = isLive(task.status) ? (task.startedAt ?? now()) : undefined;
  const timed = task.status !== "failed" && (task.status !== "done" || task.elapsed !== undefined);
  const actions = custom !== undefined ? custom :
    task.status === "waiting" ? (
      <>
        <button type="button" className="ui-aib-btn ui-aib-btn--primary" onClick={onApprove}>
          Approve
        </button>
        <button type="button" className="ui-aib-btn" onClick={onReject}>
          Reject
        </button>
      </>
    ) : task.status === "failed" ? (
      <button type="button" className="ui-aib-btn ui-aib-btn--primary" onClick={onRetry}>
        Retry
      </button>
    ) : (task.status === "running" || task.status === "done") && onOpen ? (
      <button type="button" className="ui-aib-btn" onClick={onOpen}>
        Open
      </button>
    ) : null;
  return (
    <div className="ui-aib-panel" aria-label={task.title}>
      <div className="ui-aib-panel__head">
        <h2 className="ui-aib-panel__title" dir="auto">
          {task.title}
        </h2>
        {task.description && (
          <p className="ui-aib-panel__desc" dir="auto">
            {task.description}
          </p>
        )}
        {actions && <div className="ui-aib-panel__acts">{actions}</div>}
      </div>
      <dl className="ui-aib-props">
        <dt>Status</dt>
        <dd>
          <StateMark status={task.status} />
          <span>{task.status === "done" && !timed ? "Done" : STATUS_LABEL[task.status]}</span>
          {timed && (
            <span className="ui-aib-num ui-aib-faint">
              <Duration since={since} fixed={task.elapsed ?? 0} />
            </span>
          )}
        </dd>
        <dt>Agent</dt>
        <dd>
          <AgentMark id={agent.id} color={agent.color} busy={task.status === "running"} />
          <span dir="auto">{agent.name}</span>
        </dd>
        {task.sources !== undefined && (
          <>
            <dt>Sources</dt>
            <dd className="ui-aib-num">
              <Icon icon={Search01Icon} size={13} />
              {full.format(task.sources)} read
            </dd>
          </>
        )}
        {task.tools !== undefined && (
          <>
            <dt>Tools</dt>
            <dd className="ui-aib-num">
              <Icon icon={Wrench01Icon} size={13} />
              {full.format(task.tools)} {task.tools === 1 ? "call" : "calls"}
            </dd>
          </>
        )}
      </dl>
      <section className="ui-aib-panel__section" aria-label="What it did">
        <h3 className="ui-aib-panel__label">
          What it did <span className="ui-aib-num">{steps.length}</span>
        </h3>
        {steps.length ? (
          <ol className="ui-aib-steps">
            {steps.map((s, i) => (
              <li key={i} data-last={i === steps.length - 1 || undefined}>
                <span dir="auto">{s.label}</span>
                {s.time && <time>{s.time}</time>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="ui-aib-faint">No steps yet</p>
        )}
      </section>
    </div>
  );
}

function TaskSkeleton() {
  return (
    <Loading label="Loading the task" className="ui-aib-panel ui-aib-panel--skel">
      <div className="ui-aib-panel__head">
        <span className="ui-aib-skel" style={{ height: 22 }}>
          <Skeleton width="62%" height={12} />
        </span>
        <span className="ui-aib-skel">
          <Skeleton width="94%" height={9} />
        </span>
        <span className="ui-aib-skel">
          <Skeleton width="58%" height={9} />
        </span>
        <div className="ui-aib-panel__acts">
          <Skeleton width={84} height={28} radius={8} />
          <Skeleton width={70} height={28} radius={8} />
        </div>
      </div>
      <dl className="ui-aib-props">
        {[96, 80, 56, 64].map((w, i) => (
          <div key={i} className="ui-aib-props__skel">
            <Skeleton width={44} height={9} />
            <Skeleton width={w} height={9} />
          </div>
        ))}
      </dl>
      <section className="ui-aib-panel__section">
        <span className="ui-aib-skel" style={{ height: 16 }}>
          <Skeleton width={72} height={8} />
        </span>
        <div className="ui-aib-steps ui-aib-steps--skel">
          {[78, 64, 70, 52].map((w, i) => (
            <span key={i} className="ui-aib-skel">
              <Skeleton width={`${w}%`} height={9} />
            </span>
          ))}
        </div>
      </section>
    </Loading>
  );
}

/** The New task dialog: what to do and which agent does it */
function NewTask({ agents, onCreate, onClose }: { agents: InboxAgent[]; onCreate: (title: string, agent: string) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [agent, setAgent] = useState(agents[0]?.id ?? "");
  /** Focus goes back here when the dialog closes */
  const [returnTo] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
  const close = () => {
    onClose();
    returnTo?.focus();
  };
  const submit = () => text.trim() && agent && onCreate(text.trim(), agent);
  return (
    <div className="ui-aib-modal" onPointerDown={(event) => event.target === event.currentTarget && close()}>
      <div
        className="ui-aib-modal__box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ui-aib-new-title"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            return close();
          }
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            return submit();
          }
          if (event.key !== "Tab") return;
          const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), textarea")];
          if (event.shiftKey && document.activeElement === focusable[0]) {
            event.preventDefault();
            focusable[focusable.length - 1]?.focus();
          } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
            event.preventDefault();
            focusable[0]?.focus();
          }
        }}
      >
        <header className="ui-aib-modal__head">
          <span className="ui-aib-modal__heading">
            <b id="ui-aib-new-title">New task</b>
            <small>It runs in the background and shows up in Running</small>
          </span>
          <button type="button" className="ui-as-icon-btn" aria-label="Close" onClick={close}>
            <Icon icon={SidebarLeftIcon_r} size={15} />
          </button>
        </header>
        <div className="ui-aib-modal__body">
          <label className="ui-aib-field">
            <span>What should it do?</span>
            <textarea
              autoFocus
              rows={3}
              value={text}
              placeholder="e.g. Find every customer who hasn't logged in for 30 days"
              dir="auto"
              onChange={(event) => setText(event.target.value)}
            />
          </label>
          <div className="ui-aib-field">
            <span id="ui-aib-new-agent">Agent</span>
            <div className="ui-aib-pick" role="radiogroup" aria-labelledby="ui-aib-new-agent">
              {agents.map((a) => (
                <button key={a.id} type="button" role="radio" aria-checked={agent === a.id} onClick={() => setAgent(a.id)}>
                  <AgentMark id={a.id} color={a.color} />
                  {a.name}
                </button>
              ))}
            </div>
          </div>
        </div>
        <footer className="ui-aib-modal__foot">
          <button type="button" className="ui-aib-modal__cancel" onClick={close}>
            Cancel
          </button>
          <button type="button" className="ui-aib__new" disabled={!text.trim()} onClick={submit}>
            Start task
          </button>
        </footer>
      </div>
    </div>
  );
}
