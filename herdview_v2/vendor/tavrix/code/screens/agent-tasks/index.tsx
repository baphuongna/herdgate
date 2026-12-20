/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import {
  CheckListIcon,
  EmptyState,
  Icon,
  Loading,
  ShellMenu,
  Skeleton,
  ArtifactChips,
  fileGlyph,
  rovingKey,
  useToast,
  useWorkArea,
  type AppShellProps,
  type ShellArtifact,
  type WorkArea,
  type WorkspaceSource,
} from "../app-shell";
import { ArrowDown01Icon, ArrowRight01Icon, File02Icon, Folder01Icon, Tick02Icon } from "../app-shell/icons";
import { AgentShell, agentGroups } from "../agent-activity/agent-layout";
import { Alert02Icon } from "../agent-chat-rail/icons";
import { Add01Icon } from "../evals/icons";
import type { InboxArtifact } from "../inbox/data";

/*
 * Agent / Tasks – everything the agent works on, as a tree of projects with their tasks (Active · Done). A row shows
 * the task's progress ring, title, status, "Needs you" when it waits on a decision, steps done, artifacts and when it
 * last moved. A row opens the task in the work area on the right: goal, the decision waiting (Decide opens it in
 * Inbox), status, project, steps, what happened so far, artifacts (each opens as a tab), what was decided and a link
 * to the agents working on it. New task (C or N) adds a composer above the tree with a project picker; Enter creates
 * a "Planning" task at the top of its project. The tree is a roving-tabindex tree: ↑/↓, Home/End, ←/→ fold, J/K.
 */

const ChecklistIcon = CheckListIcon;

export type TaskAsk = { id: string; kind: "decision" | "pick" | "approval" | "question"; question: string };
export type TaskStep = { label: string; done?: boolean };
export type TaskDecision = { question: string; answer: string; at: number };

export type AgentTask = {
  id: string;
  title: string;
  project: string;
  status?: "planning" | "running" | "paused";
  /** The status line under the title (wins over status) */
  statusText?: string;
  /** Decisions waiting on you – the first opens in Inbox */
  asks?: TaskAsk[];
  /** Count of things waiting on you when there are no asks */
  needs?: number;
  done?: boolean;
  /** Last change (ms) */
  updatedAt: number;
  goal?: string;
  started?: string;
  steps?: TaskStep[];
  /** File names in `artifacts` */
  artifacts?: string[];
  /** Newest first – the panel shows four */
  history?: string[];
  decided?: TaskDecision[];
};

/** A file the work area opens: the shell's artifact, images as wireframe blocks, folder files with bytes and times */
export type TaskArtifact = InboxArtifact;

export type AgentTasksLabels = typeof defaultLabels;
export type TasksTab = "active" | "done";

export type AgentTasksScreenProps = Omit<AppShellProps, "children" | "onNavigate" | "workspace" | "active"> & {
  /** Workspace name (default "Fieldwork") */
  workspace?: string;
  tasks?: AgentTask[];
  /** Projects in this order first (also when empty); the tasks' own projects follow */
  projects?: string[];
  /** Content of the artifacts by file name */
  artifacts?: Record<string, TaskArtifact>;
  defaultTab?: TasksTab;
  /** Task open at the start (default "ingest") */
  defaultSelected?: string | null;
  onSelect?: (id: string) => void;
  /** Called with a task created from New task */
  onCreate?: (task: AgentTask) => void;
  /** Decide / Needs you: open the task's first ask in Inbox – without it, navigates to "Inbox" */
  onOpenInbox?: (taskId: string, askId?: string) => void;
  onOpenArtifact?: (task: string, name: string) => void;
  onArtifactChange?: (name: string, artifact: ShellArtifact) => void;
  /** Suggestions on a New tab of the work area */
  suggested?: TaskSource[];
  labels?: Partial<AgentTasksLabels>;
  /** Skeleton tree and panel */
  loading?: boolean;
  /** No tasks yet */
  empty?: boolean;
  /** Called with a sidebar label or "Agent Orchestration" (Show agents) */
  onNavigate?: (label: string) => void;
};

/** A suggestion on a New tab: like the shell's source, with a file glyph as its mark */
export type TaskSource = WorkspaceSource;

const MIN = 6e4;
const ago = (minutes: number) => Date.now() - minutes * MIN;

/** Upstream's sample: nine running tasks in three projects and four done ones */
export const sampleTasks: AgentTask[] = [
  {
    id: "ingest",
    title: "Ingest pipeline",
    project: "Northwind",
    status: "running",
    statusText: "Picking a queue",
    asks: [{ id: "queue", kind: "decision", question: "Which queue should the ingest service use?" }],
    updatedAt: ago(4),
    goal: "Take in Northwind's order events and keep a day of them to replay after a bad deploy.",
    started: "Mon, Nov 3",
    steps: [
      { label: "Draft the event schema", done: true },
      { label: "Load test at 20k a minute", done: true },
      { label: "Pick a queue" },
      { label: "Deploy to staging" },
    ],
    artifacts: ["ingest-design.md", "load-test-results.csv", "event-schema.json", "staging"],
    history: ["Asked you which queue to use", "Load test passed at 20k events a minute", "Wrote the design doc and the event schema"],
    decided: [{ question: "Which format for the events?", answer: "JSON with a version field", at: ago(4200) }],
  },
  {
    id: "dashboard",
    title: "Client dashboard",
    project: "Northwind",
    status: "running",
    statusText: "Choosing an empty state",
    asks: [{ id: "empty-state", kind: "pick", question: "Which empty state for the dashboard?" }],
    updatedAt: ago(18),
    goal: "A usage dashboard Northwind's team opens every morning.",
    started: "Tue, Oct 28",
    steps: [{ label: "Usage page", done: true }, { label: "Empty state" }, { label: "Alerts page" }],
    artifacts: ["dashboard-spec.md", "usage-sample.csv", "usage-page.png"],
    history: ["Drew three empty states for you to pick from", "Usage page shipped with daily bars", "Northwind opened it 31 times this week"],
    decided: [{ question: "Which chart for the usage page?", answer: "Bars", at: ago(2940) }],
  },
  {
    id: "weekly",
    title: "Weekly update",
    project: "Northwind",
    status: "running",
    statusText: "Ready to send",
    asks: [{ id: "weekly", kind: "approval", question: "Send the weekly update to Northwind?" }],
    updatedAt: ago(42),
    goal: "Tell Northwind what shipped this week and what needs their answer.",
    started: "Today",
    steps: [{ label: "Collect merged work", done: true }, { label: "Draft the email", done: true }, { label: "Send it" }],
    artifacts: ["weekly-update-week-45.md"],
    history: ["Drafted the email for you to approve", "Collected 14 merged changes from this week"],
  },
  {
    id: "onboarding",
    title: "Onboarding emails",
    project: "Northwind",
    status: "running",
    statusText: "Writing the draft",
    updatedAt: ago(12),
    goal: "Three short emails that walk a new Northwind account to its first sync.",
    started: "Thu, Nov 5",
    steps: [{ label: "Outline the three emails", done: true }, { label: "Write the drafts" }, { label: "Test with two accounts" }],
    artifacts: ["onboarding-outline.md"],
    history: ["Writing the second email", "First email drafted", "Outline agreed in the thread"],
  },
  {
    id: "webhooks",
    title: "Billing webhooks",
    project: "Platform",
    status: "running",
    statusText: "Deploying to staging",
    updatedAt: ago(6),
    goal: "Retry failed billing webhooks and tell the client when one gives up.",
    started: "Wed, Nov 4",
    steps: [
      { label: "Retry with backoff", done: true },
      { label: "Dead letter and alert", done: true },
      { label: "Tests", done: true },
      { label: "Deploy to staging" },
    ],
    artifacts: ["webhooks-plan.md", "deploy.yaml"],
    history: ["Deploying to staging", "All 48 tests pass", "Added a dead letter queue and an alert"],
  },
  {
    id: "api",
    title: "API migration",
    project: "Platform",
    status: "running",
    statusText: "Deciding the v1 end date",
    asks: [{ id: "api-v1", kind: "decision", question: "Keep the old API until March or drop it now?" }],
    updatedAt: ago(190),
    goal: "Move every client from the v1 API to v2 without breaking a running integration.",
    started: "Mon, Oct 20",
    steps: [
      { label: "Ship v2", done: true },
      { label: "Move our own apps", done: true },
      { label: "Decide on the v1 end date" },
      { label: "Write to the clients" },
    ],
    artifacts: ["migration-plan.md", "v1-traffic.csv"],
    history: ["Asked you whether to keep v1 until March", "Two clients still call v1 – about 4% of traffic", "Our own apps run on v2"],
  },
  {
    id: "triage",
    title: "Support triage",
    project: "Platform",
    status: "running",
    statusText: "Rolling out to all queues",
    updatedAt: ago(25),
    goal: "Sort and summarise incoming support tickets before anyone reads them.",
    started: "Thu, Oct 30",
    steps: [{ label: "Pick a model", done: true }, { label: "Weekly eval", done: true }, { label: "Roll out to all queues" }],
    artifacts: ["triage-eval.csv", "prompts"],
    history: ["Runs on 2 of 5 support queues", "First weekly eval: 94% match a human summary"],
    decided: [{ question: "Which model should summarise support tickets?", answer: "The small model", at: ago(1500) }],
  },
  {
    id: "launch",
    title: "Launch post",
    project: "Evalkit",
    status: "running",
    statusText: "Picking the tone",
    asks: [{ id: "tone", kind: "question", question: "What tone should the launch post have?" }],
    updatedAt: ago(64),
    goal: "Announce the open-source release of the eval kit.",
    started: "Wed, Nov 5",
    steps: [{ label: "Outline", done: true }, { label: "Pick the tone" }, { label: "First draft" }, { label: "Schedule" }],
    artifacts: ["launch-outline.md", "benchmarks.csv"],
    history: ["Asked you which tone the post should have", "Outline ready, with the benchmark numbers"],
  },
  {
    id: "bench",
    title: "Benchmark suite",
    project: "Evalkit",
    status: "running",
    statusText: "Running the evals",
    updatedAt: ago(2),
    goal: "Run the kit against five open models so the launch post has real numbers.",
    started: "Tue, Nov 4",
    steps: [
      { label: "Pick the models", done: true },
      { label: "Prepare the datasets", done: true },
      { label: "Run the evals", done: true },
      { label: "Check the outliers" },
      { label: "Write up" },
    ],
    artifacts: ["benchmarks.csv"],
    history: ["Running the last two models", "Three of five models done", "Datasets prepared – 2,400 cases"],
  },
  {
    id: "auth",
    title: "Auth refactor",
    project: "Platform",
    done: true,
    updatedAt: ago(1740),
    goal: "One sign-in flow for web and mobile before the demo.",
    started: "Fri, Oct 24",
    steps: [{ label: "Refactor", done: true }, { label: "Merge", done: true }],
    artifacts: ["auth-refactor.md"],
    history: ["Deployed to staging before the demo", "Merged into main – 41 files, all checks green"],
    decided: [{ question: "Merge the auth refactor before the demo?", answer: "Approved", at: ago(1740) }],
  },
  {
    id: "usage",
    title: "Usage page",
    project: "Northwind",
    done: true,
    updatedAt: ago(2940),
    goal: "Show Northwind their daily usage, one bar per day.",
    started: "Tue, Oct 28",
    steps: [{ label: "Query", done: true }, { label: "Chart", done: true }, { label: "Ship", done: true }],
    artifacts: ["usage-page.png"],
    history: ["Shipped to Northwind", "Daily bars, as you picked"],
    decided: [{ question: "Which chart for the usage page?", answer: "Bars", at: ago(2940) }],
  },
  {
    id: "docs",
    title: "Docs site",
    project: "Evalkit",
    done: true,
    updatedAt: ago(4440),
    goal: "A docs site for the eval kit, ready before the launch.",
    started: "Mon, Nov 2",
    steps: [{ label: "Structure", done: true }, { label: "Guides", done: true }, { label: "Publish", done: true }],
    artifacts: ["docs-outline.md"],
    history: ["Published with four guides", "Structure agreed in the thread"],
  },
  {
    id: "limits",
    title: "Rate limits",
    project: "Platform",
    done: true,
    updatedAt: ago(5880),
    goal: "Per-client rate limits on the public API.",
    started: "Thu, Oct 29",
    steps: [{ label: "Limits per plan", done: true }, { label: "Headers and docs", done: true }],
    artifacts: ["rate-limits.md"],
    history: ["Live for every client", "Limits per plan agreed"],
  },
];

/** Upstream's sample artifacts of those tasks */
export const sampleTaskArtifacts: Record<string, TaskArtifact> = {
  "ingest-design.md": {
    updated: "Updated 2h ago",
    doc: {
      title: "Ingest service – design",
      paragraphs: [
        "Order events come in from three shops. The service takes them in, checks them against the schema and hands them to the pipeline.",
      ],
      bullets: ["Bursts up to 20k events a minute", "Retries with backoff, then a dead letter", "A day of events kept for replays"],
    },
  },
  "load-test-results.csv": {
    updated: "Updated yesterday",
    table: [
      ["Events / min", "p50", "p95", "p99", "Errors", "CPU"],
      ["5,000", "21 ms", "38 ms", "61 ms", "0", "18%"],
      ["10,000", "27 ms", "52 ms", "88 ms", "0", "31%"],
      ["20,000", "41 ms", "96 ms", "180 ms", "0.02%", "58%"],
      ["30,000", "160 ms", "410 ms", "1,240 ms", "1.8%", "94%"],
    ],
  },
  "event-schema.json": {
    updated: "Updated Mon",
    code: `{
  "id": "evt_…",
  "type": "order.created",
  "shop": "northwind-eu",
  "at": "2026-11-06T09:41:00Z",
  "total": { "amount": 129.0, "currency": "EUR" }
}`,
  },
  staging: {
    updated: "4 items",
    files: [
      { name: "deploy.yaml", size: 1284, modified: ago(64) },
      { name: "smoke-test.md", size: 2918, modified: ago(71) },
      { name: "canary-metrics.csv", size: 8960, modified: ago(120) },
      { name: "rollout-plan.md", size: 4120, modified: ago(3e3) },
    ],
  },
  "deploy.yaml": {
    updated: "Updated 1h ago",
    code: `service: ingest
image: northwind/ingest:1.8.2
replicas: 3
rollout:
  strategy: canary
  steps: [10, 50, 100]
  pause: 10m`,
  },
  "smoke-test.md": {
    updated: "Updated 1h ago",
    doc: {
      title: "Smoke test – staging",
      paragraphs: ["Run after every deploy to staging, before the canary takes real traffic."],
      bullets: ["[x] Health check answers 200", "[x] One order event goes through end to end", "[ ] A malformed event lands in the dead letter"],
    },
  },
  "canary-metrics.csv": {
    updated: "Updated 2h ago",
    table: [
      ["Step", "Traffic", "p95", "Errors"],
      ["1", "10%", "44 ms", "0.01%"],
      ["2", "50%", "61 ms", "0.03%"],
      ["3", "100%", "92 ms", "0.04%"],
    ],
  },
  "rollout-plan.md": {
    updated: "Updated 2 days ago",
    doc: {
      title: "Rollout plan",
      paragraphs: ["Staging first, then 10% of production for an hour, then half, then everything."],
      bullets: ["Roll back with one command", "Tell Northwind before the 50% step"],
    },
  },
  "dashboard-spec.md": {
    updated: "Updated Oct 30",
    doc: {
      title: "Client dashboard",
      paragraphs: ["One page Northwind's team opens every morning: yesterday's usage, what changed, and anything that needs a look."],
      bullets: ["Usage by day", "An empty state for new accounts", "Alerts in one list"],
    },
  },
  "usage-sample.csv": {
    updated: "Updated Oct 31",
    table: [
      ["Day", "Events", "Users"],
      ["Mon", "182,400", "41"],
      ["Tue", "201,950", "44"],
      ["Wed", "176,300", "39"],
      ["Total", "=SUM(B2:B4)", "=MAX(C2:C4)"],
    ],
  },
  "usage-page.png": {
    updated: "2 days ago",
    image: [
      { x: 14, y: 40, w: 12, h: 28, tone: "mid" },
      { x: 34, y: 28, w: 12, h: 40, tone: "mid" },
      { x: 54, y: 46, w: 12, h: 22, tone: "mid" },
      { x: 74, y: 20, w: 12, h: 48, tone: "ink" },
      { x: 94, y: 34, w: 12, h: 34, tone: "mid" },
    ],
  },
  "weekly-update-week-45.md": {
    updated: "Drafted 42m ago",
    doc: {
      title: "Week 45",
      paragraphs: ["Hi Dana – ingest is live on staging and took the load test at 20k events a minute."],
      bullets: ["Dashboard: usage page shipped", "Needs your answer: the v1 end date"],
    },
  },
  "onboarding-outline.md": {
    updated: "Updated 12m ago",
    doc: {
      title: "Onboarding emails",
      paragraphs: ["Three emails, each with one thing to do."],
      bullets: ["Day 0: connect your first shop", "Day 1: your first sync is in", "Day 3: invite your team"],
    },
  },
  "webhooks-plan.md": {
    updated: "Updated Wed",
    doc: {
      title: "Billing webhooks",
      paragraphs: ["A failed webhook is retried five times over an hour, then moves to a dead letter and the client gets one email."],
      bullets: ["[x] Retry with backoff", "[x] Dead letter and alert", "[ ] Staging for a day"],
    },
  },
  "migration-plan.md": {
    updated: "Updated Oct 22",
    doc: {
      title: "v1 → v2",
      paragraphs: ["Every client moves to v2; v1 answers until the end date, then returns 410."],
      bullets: ["Our own apps first", "A guide for the two clients left", "The end date – your call"],
    },
  },
  "v1-traffic.csv": {
    updated: "Updated 3h ago",
    table: [
      ["Client", "Calls / day", "Share"],
      ["Harbor & Co", "18,200", "2.9%"],
      ["Linden", "6,900", "1.1%"],
    ],
  },
  "triage-eval.csv": {
    updated: "Updated yesterday",
    table: [
      ["Queue", "Tickets", "Match"],
      ["Billing", "412", "96%"],
      ["Accounts", "288", "93%"],
      ["Bugs", "175", "91%"],
    ],
  },
  prompts: {
    updated: "2 items",
    files: [
      { name: "summarise.md", size: 1420, modified: ago(1800) },
      { name: "route.md", size: 980, modified: ago(1860) },
    ],
  },
  "launch-outline.md": {
    updated: "Updated Wed",
    doc: {
      title: "Launch post – outline",
      paragraphs: ["Why we built it, what it measures, the numbers, how to start."],
      bullets: ["The problem with vibe evals", "Five models, 2,400 cases", "pip install evalkit"],
    },
  },
  "benchmarks.csv": {
    updated: "Updated 2m ago",
    table: [
      ["Model", "Cases", "Pass"],
      ["Model A", "2,400", "81%"],
      ["Model B", "2,400", "77%"],
      ["Model C", "2,400", "72%"],
    ],
  },
  "auth-refactor.md": {
    updated: "Updated yesterday",
    doc: {
      title: "Auth refactor",
      paragraphs: ["Web and mobile now sign in through one flow, with the same session rules."],
      bullets: ["41 files changed", "All checks green", "Deployed before the demo"],
    },
  },
};

const source = (name: string, from: string): TaskSource => ({ id: name, title: name, source: from, mark: fileGlyph(name), artifact: name });
const sampleSuggested = [
  source("staging", "Ingest pipeline"),
  source("benchmarks.csv", "Benchmark suite"),
  source("migration-plan.md", "API migration"),
];

const defaultLabels = {
  tasks: "Tasks",
  active: "Active",
  done: "Done",
  newTask: "New task",
  create: "Create",
  placeholder: "Describe what you want done…",
  needsYou: "Needs you",
  showAgents: "Show agents",
  steps: "Steps",
  happened: "What happened so far",
  artifacts: "Artifacts",
  decided: "Decided",
  planning: "Planning",
  running: "Running",
  paused: "Paused",
  waiting: "Waiting on you",
  noTasks: "No tasks",
  emptyActive: "No active tasks",
  emptyActiveText: "Say what you want done – New task starts one.",
  emptyDone: "Nothing done yet",
  emptyDoneText: "Finished tasks land here, with what they produced.",
  noTask: "No task open",
  noTaskText: "Open a task to see where it is.",
  created: "Task created",
  writeFirst: "Say what you want done first",
  decide: "Decide",
  decisionOne: "1 decision waiting",
  decisionMany: "{n} decisions waiting",
};

const num = new Intl.NumberFormat("en");
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const weekday = new Intl.DateTimeFormat("en", { weekday: "short" });
const monthDay = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

/** "now", "4m", "3h", "2d" */
function shortAgo(at: number, now: number) {
  const minutes = Math.max(0, Math.round((now - at) / MIN));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.round(hours / 24)}d`;
}

/** "just now", "4 minutes ago", "3 hours ago", "yesterday" */
function longAgo(at: number, now: number) {
  const minutes = Math.max(0, Math.round((now - at) / MIN));
  if (minutes < 1) return "just now";
  if (minutes < 60) return relative.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  return hours < 24 ? relative.format(-hours, "hour") : relative.format(-Math.round(hours / 24), "day");
}

/** Today, Yesterday, a weekday within the week, then "Nov 3" */
function dayLabel(at: number, now: number) {
  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(now) - midnight(at)) / 864e5);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? weekday.format(at) : monthDay.format(at);
}

const needsCount = (task: AgentTask) => (task.done ? 0 : task.asks ? task.asks.length : (task.needs ?? 0));
const openAsks = (task: AgentTask) => (task.done ? [] : (task.asks ?? []));
const progress = (task: AgentTask) => {
  const steps = task.steps ?? [];
  return steps.length ? steps.filter((s) => s.done).length / steps.length : 0;
};

function statusLine(task: AgentTask, now: number, labels: AgentTasksLabels) {
  if (task.done) return `${labels.done} · ${dayLabel(task.updatedAt, now)}`;
  if (task.statusText) return task.statusText;
  if (needsCount(task) > 0) return labels.waiting;
  return task.status === "planning" ? labels.planning : task.status === "paused" ? labels.paused : labels.running;
}

const isTyping = (el: Element | null) =>
  !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);

/** Focus without the focus ring (data-quiet until blur) – e.g. New task after the composer closed */
function quietFocus(el: HTMLElement | null, quiet = true) {
  if (!el) return;
  if (quiet) {
    el.setAttribute("data-quiet", "");
    el.addEventListener("blur", () => el.removeAttribute("data-quiet"), { once: true });
  }
  el.focus({ preventScroll: true });
}

const groupKey = (project: string) => `g:${project}`;
const taskKey = (id: string) => `t:${id}`;
const NO_TASKS: AgentTask[] = [];
const TABS: TasksTab[] = ["active", "done"];

export function AgentTasksScreen({
  workspace = "Fieldwork",
  tasks = sampleTasks,
  projects,
  artifacts = sampleTaskArtifacts,
  defaultTab = "active",
  defaultSelected = "ingest",
  onSelect,
  onCreate,
  onOpenInbox,
  onOpenArtifact,
  onArtifactChange,
  suggested,
  labels: labelOverrides = {},
  loading,
  empty = false,
  onNavigate,
  ...shellProps
}: AgentTasksScreenProps) {
  const labels = { ...defaultLabels, ...labelOverrides };
  const given = empty && !loading ? NO_TASKS : tasks;
  const [list, setList] = useState(given);
  const [listFrom, setListFrom] = useState(given);
  if (listFrom !== given) {
    setListFrom(given);
    setList(given);
  }
  const [tab, setTab] = useState<TasksTab>(defaultTab);
  const [selected, setSelected] = useState<string | null>(defaultSelected);
  const [folded, setFolded] = useState<string[]>([]);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftProject, setDraftProject] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [announce, setAnnounce] = useState("");
  const [toast, showToast] = useToast();
  const rootRef = useRef<HTMLDivElement>(null);
  const treeRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const workAreaRef = useRef<WorkArea | null>(null);

  /* Focus rings on the tree only after keyboard use */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const navKey =
        ["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(key) ||
        ((key === "j" || key === "k") && !isTyping(document.activeElement));
      if (navKey && !e.metaKey && !e.ctrlKey && !e.altKey) rootRef.current?.setAttribute("data-kb", "");
    };
    const onPointer = () => rootRef.current?.removeAttribute("data-kb");
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 3e4);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!fresh) return;
    const id = window.setTimeout(() => setFresh(null), 500);
    return () => window.clearTimeout(id);
  }, [fresh]);

  const projectNames = useMemo(() => {
    const names = [...(projects ?? [])];
    for (const task of list) if (!names.includes(task.project)) names.push(task.project);
    return names;
  }, [projects, list]);

  const shown = useMemo(() => {
    const inTab = list.filter((t) => (tab === "done" ? t.done : !t.done));
    return tab === "done" ? [...inTab].sort((a, b) => b.updatedAt - a.updatedAt) : inTab;
  }, [list, tab]);

  const groups = projectNames.map((project) => ({ project, tasks: shown.filter((t) => t.project === project) }));
  const keys = groups.flatMap((g) => [groupKey(g.project), ...(folded.includes(g.project) ? [] : g.tasks.map((t) => taskKey(t.id)))]);
  const tabStop =
    focusKey && keys.includes(focusKey) ? focusKey : selected && keys.includes(taskKey(selected)) ? taskKey(selected) : (keys[0] ?? null);
  const current = list.find((t) => t.id === selected) ?? null;
  const waiting = list.reduce((sum, t) => sum + needsCount(t), 0);
  const activeCount = list.filter((t) => !t.done).length;
  const doneCount = list.length - activeCount;

  const openInbox = (id: string) => {
    const task = list.find((t) => t.id === id);
    const ask = task ? openAsks(task)[0]?.id : undefined;
    if (onOpenInbox) onOpenInbox(id, ask);
    else onNavigate?.("Inbox");
  };

  const workArea = useWorkArea({
    tabs: [
      {
        id: "task",
        title: (!loading && current?.title) || labels.tasks,
        icon: ChecklistIcon,
        content: loading ? (
          <Loading className="ui-at-task ui-at-skel-task">
            <Skeleton width="92%" height={10} />
            <Skeleton width="64%" height={10} />
            <span className="ui-at-skel-props">
              {[72, 96, 56, 84].map((w, i) => (
                <span key={i}>
                  <Skeleton width={48} height={8} />
                  <Skeleton width={w} height={10} />
                </span>
              ))}
            </span>
          </Loading>
        ) : current ? (
          <TaskPanel
            key={current.id}
            task={current}
            now={now}
            labels={labels}
            onOpenArtifact={(name) => workAreaRef.current?.open(name, current.title)}
            onInbox={() => openInbox(current.id)}
            onAgents={() => onNavigate?.("Agent Orchestration")}
          />
        ) : (
          <div className="ui-at-task ui-at-task--empty">
            <EmptyState bare title={labels.noTask} text={labels.noTaskText} />
          </div>
        ),
      },
    ],
    defaultTabs: ["task"],
    artifacts,
    onOpenArtifact: (name, from) => onOpenArtifact?.(from ?? current?.title ?? "", name),
    onArtifactChange,
    newTab: {
      sources: (suggested ??
        (artifacts === sampleTaskArtifacts
          ? sampleSuggested
          : Object.keys(artifacts)
              .slice(0, 3)
              .map((name) => source(name, "Artifact")))),
    },
  });

  useLayoutEffect(() => {
    workAreaRef.current = workArea;
  });

  /* Move focus to the row a key press made the tab stop */
  useEffect(() => {
    const key = pendingFocus.current;
    if (!key) return;
    pendingFocus.current = null;
    treeRef.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: false });
  });

  const say = (text: string) => {
    setAnnounce("");
    window.setTimeout(() => setAnnounce(text), 30);
  };
  const focusRow = (key: string) => {
    setFocusKey(key);
    pendingFocus.current = key;
  };
  const move = (by: number) => {
    if (!keys.length) return;
    const at = tabStop ? keys.indexOf(tabStop) : -1;
    const next = keys[Math.min(keys.length - 1, Math.max(0, at + by))];
    if (next) focusRow(next);
  };
  const openTask = (id: string) => {
    setSelected(id);
    setFocusKey(taskKey(id));
    workArea.show("task");
    onSelect?.(id);
  };
  const fold = (project: string, close: boolean) => {
    setFolded((f) => (close ? (f.includes(project) ? f : [...f, project]) : f.filter((p) => p !== project)));
    if (close && tabStop?.startsWith("t:") && list.find((t) => taskKey(t.id) === tabStop)?.project === project) focusRow(groupKey(project));
  };
  const showTab = (next: TasksTab) => {
    setTab(next);
    setFocusKey(null);
  };
  const startNew = () => {
    if (tab !== "active") showTab("active");
    if (!draftProject) setDraftProject(current?.project ?? projectNames[0] ?? null);
    setComposing(true);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };
  const closeNew = (refocus = true) => {
    setComposing(false);
    setDraft("");
    if (refocus) window.requestAnimationFrame(() => quietFocus(newRef.current));
  };
  const create = () => {
    const goal = draft.trim();
    if (!goal) {
      showToast(labels.writeFirst);
      say(labels.writeFirst);
      inputRef.current?.focus();
      return;
    }
    const project = draftProject ?? projectNames[0] ?? "Tasks";
    const task: AgentTask = {
      id: `task-${Date.now().toString(36)}`,
      title: titleFrom(goal),
      project,
      status: "planning",
      statusText: labels.planning,
      updatedAt: Date.now(),
      goal,
      started: "Today",
      history: ["You asked for it – the orchestrator is planning the steps"],
    };
    setList((l) => {
      const at = l.findIndex((t) => t.project === project);
      return at < 0 ? [...l, task] : [...l.slice(0, at), task, ...l.slice(at)];
    });
    setFolded((f) => f.filter((p) => p !== project));
    setFresh(task.id);
    setSelected(task.id);
    setFocusKey(taskKey(task.id));
    setDraft("");
    if (inputRef.current) {
      inputRef.current.style.height = "";
      inputRef.current.focus();
    }
    onCreate?.(task);
    onSelect?.(task.id);
    say(`${labels.created} in ${project}`);
  };

  /* Page keys: C / N new task, J / K (and ↑/↓ from the page) move through the tree, Escape closes New task */
  const onWindowKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const active = document.activeElement;
    if ((active && active !== document.body && !rootRef.current?.contains(active)) || isTyping(active) || active?.closest(".ui-as-popover"))
      return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const inTree = !!treeRef.current?.contains(active);
    if (key === "Escape" && composing) {
      e.preventDefault();
      return closeNew();
    }
    if (key === "c" || key === "n") {
      e.preventDefault();
      return startNew();
    }
    if (key === "j" || key === "k" || ((key === "ArrowDown" || key === "ArrowUp") && (!active || active === document.body))) {
      e.preventDefault();
      if (!inTree && tabStop) focusRow(tabStop);
      else move(key === "j" || key === "ArrowDown" ? 1 : -1);
    }
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onWindowKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  /* Tree keys on a focused row */
  const onTreeKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const key = (e.target as HTMLElement).closest<HTMLElement>("[data-key]")?.dataset.key;
    if (!key) return;
    const isGroup = key.startsWith("g:");
    const id = key.slice(2);
    const run = (fn: () => void) => {
      e.preventDefault();
      fn();
    };
    switch (e.key) {
      case "ArrowDown":
        return run(() => move(1));
      case "ArrowUp":
        return run(() => move(-1));
      case "Home":
        return run(() => keys[0] && focusRow(keys[0]));
      case "End":
        return run(() => keys.length && focusRow(keys[keys.length - 1]));
      case "ArrowRight":
        return isGroup ? run(() => (folded.includes(id) ? fold(id, false) : move(1))) : undefined;
      case "ArrowLeft":
        return run(
          isGroup
            ? () => fold(id, true)
            : () => {
                const project = list.find((t) => t.id === id)?.project;
                if (project) focusRow(groupKey(project));
              },
        );
      case "Enter":
      case " ":
        return run(() => (isGroup ? fold(id, !folded.includes(id)) : openTask(id)));
    }
  };

  const nothing = shown.length === 0;
  const count = num.format(tab === "active" ? activeCount : doneCount);

  return (
    <AgentShell
      active="Tasks"
      inbox={waiting}
      groups={agentGroups(["Settings"])}
      workspace={workspace}
      workArea={workArea}
      panelTitle="Task"
      panelWidth={{ default: 380, min: 300, max: 520 }}
      onNavigate={onNavigate}
      {...shellProps}
    >
      <div ref={rootRef} className="ui-at">
        <header className="ui-at-head">
          <h1 className="ui-at-title">
            {labels.tasks}
            {!loading && (
              <span
                className="ui-at-num ui-at-title__count"
                aria-label={`${count} ${tab === "active" ? labels.active : labels.done}`.toLowerCase()}
              >
                {count}
              </span>
            )}
          </h1>
          <div className="ui-at-seg" role="tablist" aria-label="Show" onKeyDown={(e) => rovingKey(e, TABS, tab, showTab)}>
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                id={`ui-at-tab-${t}`}
                aria-selected={tab === t}
                aria-controls="ui-at-list"
                tabIndex={tab === t ? 0 : -1}
                onClick={() => showTab(t)}
              >
                {t === "active" ? labels.active : labels.done}
              </button>
            ))}
          </div>
          <button
            ref={newRef}
            type="button"
            className="ui-at-btn ui-at-head__new"
            aria-label={labels.newTask}
            aria-keyshortcuts="C N"
            aria-expanded={composing}
            onClick={() => (composing ? inputRef.current?.focus() : startNew())}
          >
            <Icon icon={Add01Icon} size={14} />
            <span>{labels.newTask}</span>
          </button>
        </header>
        {composing && (
          <NewTask
            inputRef={inputRef}
            value={draft}
            project={draftProject ?? projectNames[0] ?? ""}
            projects={projectNames}
            labels={labels}
            onChange={setDraft}
            onProject={(p) => {
              setDraftProject(p);
              window.setTimeout(() => inputRef.current?.focus(), 0);
            }}
            onCreate={create}
            onClose={() => closeNew()}
          />
        )}
        <div className="ui-at-scroll">
          {loading ? (
            <Loading className="ui-at-tree">
              {[3, 2].map((rows, g) => (
                <div key={g} className="ui-at-group">
                  <div className="ui-at-ghead" data-skel="">
                    <span className="ui-at-ghead__chev" />
                    <Skeleton width={14} height={14} radius={4} />
                    <Skeleton width={g ? 72 : 96} height={10} />
                  </div>
                  {Array.from({ length: rows }, (_, i) => (
                    <div key={i} className="ui-at-row" data-skel="">
                      <Skeleton className="ui-at-mark" width={16} height={16} radius="50%" />
                      <span className="ui-at-row__main ui-at-skel-main">
                        <Skeleton width={[184, 148, 212][i]} height={10} />
                        <Skeleton width={[104, 128, 88][i]} height={10} />
                      </span>
                      <Skeleton width={28} height={8} />
                    </div>
                  ))}
                </div>
              ))}
            </Loading>
          ) : nothing ? (
            <div id="ui-at-list" className="ui-at-center" role="tabpanel" aria-labelledby={`ui-at-tab-${tab}`}>
              <EmptyState
                bare
                icon={tab === "active" ? ChecklistIcon : Tick02Icon}
                title={tab === "active" ? labels.emptyActive : labels.emptyDone}
                text={tab === "active" ? labels.emptyActiveText : labels.emptyDoneText}
                action={
                  tab === "active" ? (
                    <button type="button" className="ui-at-btn" onClick={startNew}>
                      <Icon icon={Add01Icon} size={14} />
                      <span>{labels.newTask}</span>
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div
              ref={treeRef}
              id="ui-at-list"
              className="ui-at-tree"
              role="tree"
              aria-labelledby={`ui-at-tab-${tab}`}
              onKeyDown={onTreeKey}
            >
              {groups.map((group, g) => {
                const open = !folded.includes(group.project);
                return (
                  <div key={group.project} className="ui-at-group" role="none">
                    <GroupHead
                      project={group.project}
                      count={group.tasks.length}
                      open={open}
                      tabStop={tabStop === groupKey(group.project)}
                      pos={g + 1}
                      size={groups.length}
                      onToggle={() => {
                        setFocusKey(groupKey(group.project));
                        fold(group.project, open);
                      }}
                      onFocus={() => setFocusKey(groupKey(group.project))}
                    />
                    {open &&
                      (group.tasks.length ? (
                        group.tasks.map((task, i) => (
                          <TaskRow
                            key={task.id}
                            task={task}
                            now={now}
                            labels={labels}
                            selected={task.id === selected}
                            tabStop={tabStop === taskKey(task.id)}
                            fresh={task.id === fresh}
                            pos={i + 1}
                            size={group.tasks.length}
                            onOpen={() => openTask(task.id)}
                            onNeeds={() => openInbox(task.id)}
                            onFocus={() => setFocusKey(taskKey(task.id))}
                          />
                        ))
                      ) : (
                        <p className="ui-at-group__empty" aria-hidden="true">
                          {labels.noTasks}
                        </p>
                      ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <p className="ui-at-sr" role="status" aria-live="polite">
          {announce}
        </p>
        {toast}
      </div>
    </AgentShell>
  );
}

function GroupHead({
  project,
  count,
  open,
  tabStop,
  pos,
  size,
  onToggle,
  onFocus,
}: {
  project: string;
  count: number;
  open: boolean;
  tabStop: boolean;
  pos: number;
  size: number;
  onToggle: () => void;
  onFocus: () => void;
}) {
  return (
    <div
      // Upstream's project rows are expandable tree items without aria-selected
      // eslint-disable-next-line jsx-a11y/role-has-required-aria-props
      role="treeitem"
      className="ui-at-ghead"
      data-key={groupKey(project)}
      aria-level={1}
      aria-expanded={open}
      aria-posinset={pos}
      aria-setsize={size}
      aria-label={`${project}, ${count === 1 ? "1 task" : `${num.format(count)} tasks`}`}
      tabIndex={tabStop ? 0 : -1}
      onClick={onToggle}
      onFocus={onFocus}
    >
      <span className="ui-at-ghead__chev" aria-hidden="true">
        <Icon icon={ArrowDown01Icon} size={14} />
      </span>
      <span className="ui-at-ghead__icon" aria-hidden="true">
        <Icon icon={Folder01Icon} size={14} />
      </span>
      <span className="ui-at-ghead__name" dir="auto" title={project}>
        {project}
      </span>
      <span className="ui-at-num ui-at-ghead__count" aria-hidden="true">
        {num.format(count)}
      </span>
    </div>
  );
}

function TaskRow({
  task,
  now,
  labels,
  selected,
  tabStop,
  fresh,
  pos,
  size,
  onOpen,
  onNeeds,
  onFocus,
}: {
  task: AgentTask;
  now: number;
  labels: AgentTasksLabels;
  selected: boolean;
  tabStop: boolean;
  fresh: boolean;
  pos: number;
  size: number;
  onOpen: () => void;
  onNeeds: () => void;
  onFocus: () => void;
}) {
  const status = statusLine(task, now, labels);
  const steps = task.steps ?? [];
  const stepsDone = steps.filter((s) => s.done).length;
  const files = task.artifacts?.length ?? 0;
  const needs = needsCount(task);
  const label = [
    task.title,
    status,
    needs ? `${labels.needsYou}${needs > 1 ? `, ${needs}` : ""}` : "",
    steps.length ? `${stepsDone} of ${steps.length} steps` : "",
    files ? `${files} ${files === 1 ? "artifact" : "artifacts"}` : "",
    task.done ? "" : `updated ${longAgo(task.updatedAt, now)}`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div
      role="treeitem"
      className="ui-at-row"
      data-key={taskKey(task.id)}
      data-done={task.done || undefined}
      data-fresh={fresh || undefined}
      aria-level={2}
      aria-posinset={pos}
      aria-setsize={size}
      aria-selected={selected}
      aria-label={label}
      tabIndex={tabStop ? 0 : -1}
      onClick={onOpen}
      onFocus={onFocus}
    >
      <ProgressMark task={task} />
      <span className="ui-at-row__main">
        <span className="ui-at-row__title" dir="auto" title={task.title}>
          {task.title}
        </span>
        <span className="ui-at-row__status" dir="auto">
          {status}
        </span>
      </span>
      {needs > 0 && (
        <span
          className="ui-at-badge ui-at-row__needs"
          aria-hidden="true"
          onClick={(e) => {
            e.stopPropagation();
            onNeeds();
          }}
        >
          {labels.needsYou}
          {needs > 1 && <span className="ui-at-num"> · {num.format(needs)}</span>}
        </span>
      )}
      <span className="ui-at-num ui-at-row__steps" aria-hidden="true">
        {steps.length ? `${stepsDone}/${steps.length}` : ""}
      </span>
      <span className="ui-at-num ui-at-row__files" aria-hidden="true">
        {files > 0 && (
          <>
            <Icon icon={File02Icon} size={13} />
            {num.format(files)}
          </>
        )}
      </span>
      <span className="ui-at-num ui-at-row__time" aria-hidden="true">
        {shortAgo(task.updatedAt, now)}
      </span>
    </div>
  );
}

/** Ring colour by progress: orange up to a quarter, amber to half, teal beyond, blue when complete or done */
const ringColor = (share: number, done: boolean) =>
  done || share >= 1 ? "var(--at-c-blue)" : share <= 0.25 ? "var(--at-c-orange)" : share <= 0.5 ? "var(--at-c-amber)" : "var(--at-c-teal)";

/** The task's progress ring – dashed while it is still being planned */
function ProgressMark({ task }: { task: AgentTask }) {
  const planning = !task.done && task.status === "planning" && !(task.steps?.length ?? 0);
  const share = task.done ? 1 : progress(task);
  const circumference = 2 * Math.PI * 2;
  return (
    <svg
      className="ui-at-mark"
      data-done={task.done ? "" : undefined}
      viewBox="0 0 14 14"
      width="14"
      height="14"
      aria-hidden="true"
      style={{ color: planning ? "var(--muted)" : ringColor(share, !!task.done) }}
    >
      <circle
        cx="7"
        cy="7"
        r="6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray={planning ? "2 1.77" : undefined}
        opacity={planning ? 0.7 : undefined}
      />
      {!planning && share > 0 && (
        <circle
          cx="7"
          cy="7"
          r={2}
          fill="none"
          stroke="currentColor"
          strokeWidth={4}
          strokeDasharray={`${circumference * share} ${circumference}`}
          transform="rotate(-90 7 7)"
        />
      )}
    </svg>
  );
}

/** Grow the composer with its text, up to 168px */
const autoSize = (el: HTMLTextAreaElement) => {
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
};

/** A task's title: the first non-empty line, cut at 72 characters */
const titleFrom = (text: string) => {
  const line = text.split("\n").find((l) => l.trim())?.trim() ?? text;
  return line.length > 72 ? `${line.slice(0, 71).trimEnd()}…` : line;
};

function NewTask({
  inputRef,
  value,
  project,
  projects,
  labels,
  onChange,
  onProject,
  onCreate,
  onClose,
}: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  project: string;
  projects: string[];
  labels: AgentTasksLabels;
  onChange: (value: string) => void;
  onProject: (project: string) => void;
  onCreate: () => void;
  onClose: () => void;
}) {
  return (
    <div className="ui-at-new" role="group" aria-label={labels.newTask}>
      <svg className="ui-at-mark" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
        <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 1.77" opacity="0.7" />
      </svg>
      <textarea
        ref={inputRef}
        className="ui-at-new__input"
        rows={1}
        value={value}
        placeholder={labels.placeholder}
        aria-label={labels.placeholder}
        aria-describedby="ui-at-new-hint"
        dir="auto"
        onChange={(e) => {
          onChange(e.target.value);
          autoSize(e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onCreate();
          } else if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          }
        }}
      />
      <span id="ui-at-new-hint" className="ui-at-sr">
        Enter creates the task, Shift+Enter starts a new line
      </span>
      <ShellMenu
        align="end"
        title="Project"
        className="ui-at-new__project"
        trigger={({ open, toggle }) => (
          <button
            type="button"
            className="ui-at-btn ui-at-btn--quiet"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={`Project: ${project}`}
            onClick={toggle}
          >
            <Icon icon={Folder01Icon} size={14} />
            <span className="ui-at-new__name">{project}</span>
            <Icon icon={ArrowDown01Icon} size={12} />
          </button>
        )}
        items={projects.map((p) => ({ label: p, icon: Folder01Icon, checked: p === project, onSelect: () => onProject(p) }))}
      />
      <button type="button" className="ui-at-btn ui-at-btn--dark" aria-disabled={!value.trim() || undefined} onClick={onCreate}>
        {labels.create}
      </button>
    </div>
  );
}

function TaskPanel({
  task,
  now,
  labels,
  onOpenArtifact,
  onInbox,
  onAgents,
}: {
  task: AgentTask;
  now: number;
  labels: AgentTasksLabels;
  onOpenArtifact: (name: string) => void;
  onInbox: () => void;
  onAgents: () => void;
}) {
  const steps = task.steps ?? [];
  const stepsDone = steps.filter((s) => s.done).length;
  const next = steps.findIndex((s) => !s.done);
  const needs = needsCount(task);
  const ask = openAsks(task)[0];
  const history = (task.history ?? []).slice(0, 4);
  const files = task.artifacts ?? [];
  const decided = [...(task.decided ?? [])].sort((a, b) => b.at - a.at).slice(0, 3);
  const waitingText = needs === 1 ? labels.decisionOne : labels.decisionMany.replace("{n}", num.format(needs));
  return (
    <div className="ui-at-task" aria-label={`Task: ${task.title}`}>
      {task.goal && (
        <p className="ui-at-task__goal" dir="auto">
          {task.goal}
        </p>
      )}
      {needs > 0 && (
        <div className="ui-at-needs">
          <span className="ui-at-needs__text">
            <span className="ui-at-needs__head">
              <span className="ui-at-badge">{labels.needsYou}</span>
              <span className="ui-at-needs__count">{waitingText}</span>
            </span>
            {ask && (
              <span className="ui-at-needs__q" dir="auto" title={ask.question}>
                {ask.question}
              </span>
            )}
          </span>
          <button
            type="button"
            className="ui-at-btn ui-at-btn--dark"
            aria-label={`${labels.decide} in Inbox${ask ? `: ${ask.question}` : ""}`}
            onClick={onInbox}
          >
            {labels.decide}
          </button>
        </div>
      )}
      <dl className="ui-at-task__props">
        <div>
          <dt>Status</dt>
          <dd>
            <ProgressMark task={task} />
            <span>{statusLine(task, now, labels)}</span>
            {steps.length > 0 && (
              <span className="ui-at-num ui-at-task__faint">
                {stepsDone}/{steps.length}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt>Project</dt>
          <dd>
            <span dir="auto" title={task.project}>
              {task.project}
            </span>
          </dd>
        </div>
        {task.started && (
          <div>
            <dt>Started</dt>
            <dd>
              <span>{task.started}</span>
            </dd>
          </div>
        )}
      </dl>
      {steps.length > 0 && (
        <section className="ui-at-task__section" aria-label={labels.steps}>
          <h3 className="ui-at-task__label">{labels.steps}</h3>
          <ol className="ui-at-steps">
            {steps.map((step, i) => {
              const state = step.done ? "done" : i === next ? (needs > 0 ? "you" : "now") : "later";
              return (
                <li key={step.label} className="ui-at-step" data-state={state}>
                  <span className="ui-at-step__mark" aria-hidden="true">
                    {step.done && <Icon icon={Tick02Icon} size={10} stroke={2.6} />}
                  </span>
                  <span className="ui-at-step__label" dir="auto" title={step.label}>
                    {step.label}
                  </span>
                  {state === "you" && (
                    <span className="ui-at-badge ui-at-step__note" role="img" aria-label={labels.needsYou} title={labels.needsYou}>
                      <Icon icon={Alert02Icon} size={12} stroke={2} />
                    </span>
                  )}
                  <span className="ui-at-sr">
                    {state === "done" ? ", done" : state === "you" ? ", waiting on you" : state === "now" ? ", in progress" : ""}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      {history.length > 0 && (
        <section className="ui-at-task__section" aria-label={labels.happened}>
          <h3 className="ui-at-task__label">{labels.happened}</h3>
          <ul className="ui-at-history">
            {history.map((line) => (
              <li key={line} dir="auto">
                {line}
              </li>
            ))}
          </ul>
        </section>
      )}
      {files.length > 0 && (
        <section className="ui-at-task__section" aria-label={labels.artifacts}>
          <h3 className="ui-at-task__label">
            {labels.artifacts} <span className="ui-at-num ui-at-task__faint">{files.length}</span>
          </h3>
          <ArtifactChips names={files} onOpen={onOpenArtifact} />
        </section>
      )}
      {decided.length > 0 && (
        <section className="ui-at-task__section" aria-label={labels.decided}>
          <h3 className="ui-at-task__label">{labels.decided}</h3>
          <ul className="ui-at-decided">
            {decided.map((d) => (
              <li key={d.question + d.at}>
                <Icon icon={Tick02Icon} size={14} />
                <span className="ui-at-decided__text">
                  <span className="ui-at-decided__q" dir="auto" title={d.question}>
                    {d.question}
                  </span>
                  <span className="ui-at-decided__a" dir="auto">
                    {d.answer} · {longAgo(d.at, now)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="ui-at-task__links">
        <button type="button" className="ui-at-link" onClick={onAgents}>
          <span>{labels.showAgents}</span>
          <Icon icon={ArrowRight01Icon} size={12} />
        </button>
      </div>
    </div>
  );
}
