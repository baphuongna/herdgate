/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement,
} from "react";
import {
  AppShell,
  EmptyState,
  Icon,
  Loading,
  Skeleton,
  UserMultiple02Icon,
  useToast,
  useWorkArea,
  type AppShellProps,
  type ShellNavItem,
} from "../app-shell";
import { Copy01Icon } from "../app-shell/icons";
import { agentGroups, agentNav } from "../agent-activity/agent-layout";
import { AiMagicIcon, Task01Icon, Wrench01Icon } from "../agent-inbox-board/icons";
import { RepeatIcon } from "../agent-run/icons";
import { Database01Icon } from "../evals/icons";
import { BrainChipIcon, StopIcon } from "./icons";

/*
 * Agent Run Detail – one finished (or running) agent run as a trace: who ran it, Time · Cost · Tokens · Steps, and a
 * waterfall of its steps (Thinking, Tool call, Sub-agent, Failed) on a time axis. Clicking a step (or J/K, ↑/↓)
 * opens it in the "Step" work area: when it started, how long it took, tokens and cost, its error, input and output
 * with Copy. `elapsed` (seconds since the start) plays a run live: steps that haven't started yet are hidden, running
 * ones grow with a "now" line, and the header offers Stop instead of Rerun. `loading` shows skeletons, `empty` the
 * "No steps yet" state.
 */


export type RunStepKind = "llm" | "tool" | "agent";

/** An agent: `id` seeds its pixel mark, `color` tints it */
export type RunAgent = { id: string; name?: string; color?: string };

/** One step of the run, placed on the time axis in seconds from the start */
export type RunStep = {
  id: string;
  label: string;
  kind: RunStepKind;
  /** The app a tool call used – GitHub, Slack and Postgres draw their logo */
  app?: string;
  /** The sub-agent a step handed to */
  agent?: RunAgent;
  /** 1 nests the step under the one before it */
  depth?: number;
  start: number;
  /** Seconds; leave out while the step is still running */
  duration?: number;
  tokens?: { in: number; out: number };
  /** In euros */
  cost?: number;
  input?: string;
  output?: string;
  failed?: boolean;
  error?: string;
};

export type Run = {
  id: string;
  title: string;
  agent: RunAgent & { name: string };
  model: string;
  /** Epoch ms */
  startedAt: number;
  /** Seconds the whole run takes; leave out while it runs */
  total?: number;
  steps: RunStep[];
};

export type AgentRunDetailScreenProps = Omit<AppShellProps, "children"> & {
  /** Workspace name (default "Fieldwork") */
  workspace?: string;
  /** The run; default the sample migration run */
  run?: Run;
  /** Seconds since the run started – plays it live; leave out for a finished run */
  elapsed?: number;
  /** The step open in the panel at the start (default "write") */
  defaultOpen?: string;
  onRerun?: () => void;
  onStop?: () => void;
  loading?: boolean;
  empty?: boolean;
};

/** The sample run: migrating the users table, 20 steps over 59.6 s */
export const sampleRun = (startedAt: number = Date.now()): Run => ({
  id: "run_8f2c",
  title: "Migrate users table",
  agent: { id: "builder", name: "Builder", color: "#0190fe" },
  model: "Opus 5.5",
  startedAt,
  total: 59.6,
  steps: [
    {
      id: "plan",
      label: "Plan the migration",
      kind: "llm",
      start: 0,
      duration: 3.2,
      tokens: { in: 4210, out: 612 },
      cost: 0.09,
      input:
        "Split the users table into accounts and profiles on Postgres 17. Nothing may be lost, and the app has to keep working during the move.",
      output:
        "1. Read the schema and the last migrations\n2. Write migration 0042_split_users\n3. Open a pull request and let Reviewer check it\n4. Dry run on staging, post the result",
    },
    {
      id: "schema",
      label: "Read the schema",
      kind: "tool",
      app: "GitHub",
      start: 3.2,
      duration: 1.4,
      cost: 0,
      input: "GET db/schema.sql",
      output: "users: 31 columns · 48,210 rows · 6 indexes",
    },
    {
      id: "migrations",
      label: "Read 14 migrations",
      kind: "tool",
      app: "GitHub",
      start: 4.6,
      duration: 3.2,
      cost: 0,
      input: "GET db/migrations/0028…0041",
      output: "14 files · last one added users.timezone (0041)",
    },
    {
      id: "write",
      label: "Write migration 0042",
      kind: "llm",
      start: 7.8,
      duration: 6.3,
      tokens: { in: 18640, out: 2104 },
      cost: 0.41,
      input:
        "Write 0042_split_users with an up and a down step. Copy in batches of 5,000 and keep a view named users for old reads.",
      output:
        "CREATE TABLE accounts (…);\nCREATE TABLE profiles (…);\nINSERT INTO accounts SELECT … LIMIT 5000;\nCREATE VIEW users AS SELECT … ;",
    },
    {
      id: "pr",
      label: "Open pull request #491",
      kind: "tool",
      app: "GitHub",
      start: 14.1,
      duration: 0.9,
      cost: 0,
      input: "POST /pulls · base main · head builder/split-users",
      output: "#491 opened · 3 files changed",
    },
    {
      id: "review",
      label: "Reviewer checks the diff",
      kind: "agent",
      agent: { id: "reviewer", color: "#a651f0" },
      start: 15,
      duration: 7.4,
      tokens: { in: 9820, out: 940 },
      cost: 0.12,
      input: "Review #491 – bugs and data loss first.",
      output: "Approved with one note: add an index on profiles.account_id.",
    },
    {
      id: "tests",
      label: "Run the test suite",
      kind: "tool",
      app: "GitHub",
      depth: 1,
      start: 15.6,
      duration: 5.2,
      cost: 0,
      input: "Actions · ci.yml",
      output: "214 passed · 0 failed",
    },
    {
      id: "comment",
      label: "Write the review",
      kind: "llm",
      depth: 1,
      start: 20.8,
      duration: 1.6,
      tokens: { in: 3400, out: 380 },
      cost: 0.03,
      input: "Summarise the review for #491.",
      output: "Looks good. Add an index on profiles.account_id before this runs on production.",
    },
    {
      id: "dry1",
      label: "Dry run on staging",
      kind: "tool",
      app: "Postgres",
      start: 22.4,
      duration: 1.6,
      failed: true,
      error: "Lock timeout – another job held users for 30s",
      input: "BEGIN; RUN 0042 ON staging; ROLLBACK;",
      output: "",
    },
    {
      id: "dry2",
      label: "Dry run on staging · retry",
      kind: "tool",
      app: "Postgres",
      start: 24,
      duration: 9.6,
      cost: 0,
      input: "BEGIN; RUN 0042 ON staging; ROLLBACK;",
      output: "48,210 rows copied · 0 lost · 9.4s · rolled back",
    },
    {
      id: "index",
      label: "Add the missing index",
      kind: "llm",
      start: 33.6,
      duration: 2.5,
      tokens: { in: 6120, out: 410 },
      cost: 0.11,
      input: "Reviewer asked for an index on profiles.account_id – add it to 0042.",
      output: "CREATE INDEX profiles_account_id_idx ON profiles (account_id);",
    },
    {
      id: "update",
      label: "Update pull request #491",
      kind: "tool",
      app: "GitHub",
      start: 36.1,
      duration: 0.9,
      cost: 0,
      input: "PUSH builder/split-users · 1 file",
      output: "#491 updated · 4 files changed",
    },
    {
      id: "retest",
      label: "Run the test suite again",
      kind: "tool",
      app: "GitHub",
      start: 37,
      duration: 5.4,
      cost: 0,
      input: "Actions · ci.yml",
      output: "216 passed · 0 failed",
    },
    {
      id: "guard",
      label: "Guard checks the data rules",
      kind: "agent",
      agent: { id: "guard", color: "#13b3a0" },
      start: 37.4,
      duration: 7.4,
      tokens: { in: 7310, out: 520 },
      cost: 0.08,
      input: "Check 0042 for personal data leaving the database and for access rules that change.",
      output: "No personal data leaves the database · access rules unchanged",
    },
    {
      id: "pii",
      label: "Scan the logs for personal data",
      kind: "tool",
      app: "Postgres",
      depth: 1,
      start: 37.8,
      duration: 3.4,
      cost: 0,
      input: "SELECT … FROM pg_stat_statements WHERE query ILIKE '%email%'",
      output: "0 matches",
    },
    {
      id: "rules",
      label: "Check the access rules",
      kind: "llm",
      depth: 1,
      start: 41.2,
      duration: 3.2,
      tokens: { in: 2940, out: 260 },
      cost: 0.02,
      input: "Compare the grants before and after 0042.",
      output: "The view users keeps the same grants – nothing changes for the app.",
    },
    {
      id: "dry3",
      label: "Dry run on staging · final",
      kind: "tool",
      app: "Postgres",
      start: 44.8,
      duration: 8.4,
      cost: 0,
      input: "BEGIN; RUN 0042 ON staging; ROLLBACK;",
      output: "48,210 rows copied · 0 lost · 8.2s · index built · rolled back",
    },
    {
      id: "count",
      label: "Compare row counts",
      kind: "tool",
      app: "Postgres",
      start: 53.2,
      duration: 1.4,
      cost: 0,
      input: "SELECT count(*) FROM users_before, accounts, profiles",
      output: "48,210 = 48,210 = 48,210",
    },
    {
      id: "summary",
      label: "Write the summary",
      kind: "llm",
      start: 54.6,
      duration: 3.3,
      tokens: { in: 8450, out: 690 },
      cost: 0.14,
      input: "Summarise the run for Alex: what changed, what was checked, what's left.",
      output:
        "0042 is ready. Dry run on staging copied all 48,210 rows in 8.2s with nothing lost; tests pass; Guard found no issues. It needs your approval to run on production.",
    },
    {
      id: "post",
      label: "Post the result",
      kind: "tool",
      app: "Slack",
      start: 57.9,
      duration: 0.9,
      cost: 0,
      input: "#platform · the summary",
      output: "Posted to #platform",
    },
    {
      id: "ask",
      label: "Ask Alex to approve",
      kind: "tool",
      app: "Slack",
      start: 58.8,
      duration: 0.8,
      cost: 0,
      input: "DM @alex · approve the production run?",
      output: "Sent · waiting in Alex's Inbox",
    },
  ],
});

const KIND_LABEL: Record<RunStepKind, string> = { llm: "Thinking", tool: "Tool call", agent: "Sub-agent" };

const count = new Intl.NumberFormat("en");
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pad = (n: number) => String(n).padStart(2, "0");

/** A length: "<0.1s", "6.3s", "41s", "1m 05s", "2h 03m" */
const took = (s: number) => {
  if (s < 0.1 && s > 0) return "<0.1s";
  /* 9.95 and up would print "10.0s" (upstream checks < 10); from there on it's whole seconds */
  if (s < 9.95) return `${s.toFixed(1)}s`;
  const r = Math.round(s);
  return r < 60 ? `${r}s` : r < 3600 ? `${Math.floor(r / 60)}m ${pad(r % 60)}s` : `${Math.floor(r / 3600)}h ${pad(Math.floor((r % 3600) / 60))}m`;
};

/** An axis tick: "0s", "10s", "1m", "1m 30s", "2h" (ticks are whole steps, so the parts never round over) */
const tick = (s: number) =>
  s < 60
    ? `${+s.toFixed(1)}s`
    : s < 3600
      ? s % 60
        ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`
        : `${s / 60}m`
      : s % 3600
        ? `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m`
        : `${s / 3600}h`;

const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

const isTyping = (el: Element | null) =>
  !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);

const STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400];
/** Axis step for a length: about six ticks */
const axisStep = (length: number) => STEPS.find((s) => s >= length / 6) ?? Math.ceil(length / 6 / 86400) * 86400;

/* ── Agent mark: a 3 × 3 pixel pattern seeded by the agent id ──────────────────────────────────────────────────── */

const PIXEL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

/** Mirrored 3 × 3 pattern with at least five pixels on, stable per id */
const pixels = (id: string): number[] => {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let i = 0; i < 64; i++) {
    const bits = (h >> (i % 26)) & 63;
    const grid = [0, 1, 2].flatMap((row) => {
      const edge = (bits >> (row * 2)) & 1;
      return [edge, (bits >> (row * 2 + 1)) & 1, edge];
    });
    if (grid.filter(Boolean).length >= 5) return grid;
    h = (h * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
};

function AgentMark({ id, color, busy }: { id: string; color?: string; busy?: boolean }) {
  return (
    <span
      className="ui-ard-mark"
      data-busy={busy || undefined}
      style={color ? ({ "--ard-mark": color } as CSSProperties) : undefined}
      aria-hidden="true"
    >
      {pixels(id).map((on, i) => (
        <i key={i} data-on={on ? "" : undefined} style={{ animationDelay: `${PIXEL_DELAYS[i]}ms` }} />
      ))}
    </span>
  );
}

/* ── App logos ─────────────────────────────────────────────────────────────────────────────────────────────────── */

const appLogos: Record<string, () => ReactElement> = {
  GitHub: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  ),
  Slack: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#E01E5A"
        d="M5.04 15.17a2.53 2.53 0 0 1-2.52 2.52A2.53 2.53 0 0 1 0 15.17a2.53 2.53 0 0 1 2.52-2.53h2.52zm1.27 0a2.53 2.53 0 0 1 2.53-2.53 2.53 2.53 0 0 1 2.52 2.53v6.31A2.53 2.53 0 0 1 8.84 24a2.53 2.53 0 0 1-2.53-2.52z"
      />
      <path
        fill="#36C5F0"
        d="M8.84 5.04a2.53 2.53 0 0 1-2.53-2.52A2.53 2.53 0 0 1 8.84 0a2.53 2.53 0 0 1 2.52 2.52v2.52zm0 1.27a2.53 2.53 0 0 1 2.52 2.53 2.53 2.53 0 0 1-2.52 2.52H2.52A2.53 2.53 0 0 1 0 8.84a2.53 2.53 0 0 1 2.52-2.53z"
      />
      <path
        fill="#2EB67D"
        d="M18.96 8.84a2.53 2.53 0 0 1 2.52-2.53A2.53 2.53 0 0 1 24 8.84a2.53 2.53 0 0 1-2.52 2.52h-2.52zm-1.27 0a2.53 2.53 0 0 1-2.53 2.52 2.53 2.53 0 0 1-2.52-2.52V2.52A2.53 2.53 0 0 1 15.16 0a2.53 2.53 0 0 1 2.53 2.52z"
      />
      <path
        fill="#ECB22E"
        d="M15.16 18.96a2.53 2.53 0 0 1 2.53 2.52A2.53 2.53 0 0 1 15.16 24a2.53 2.53 0 0 1-2.52-2.52v-2.52zm0-1.27a2.53 2.53 0 0 1-2.52-2.53 2.53 2.53 0 0 1 2.52-2.52h6.32A2.53 2.53 0 0 1 24 15.16a2.53 2.53 0 0 1-2.52 2.53z"
      />
    </svg>
  ),
  Postgres: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#336791" />
      <path fill="#fff" d="M7.2 6.5h5.1c2.3 0 3.9 1.4 3.9 3.5s-1.6 3.6-3.9 3.6H9.6v3.9H7.2zm2.4 2.1v2.9h2.5c1 0 1.7-.6 1.7-1.5s-.7-1.4-1.7-1.4z" />
    </svg>
  ),
};

/** The tile in front of a step: the sub-agent's mark, the app's logo, or a glyph for the kind */
function StepTile({ step, running }: { step: RunStep; running: boolean }) {
  if (step.kind === "agent" && step.agent)
    return (
      <span className="ui-ard-tile">
        <AgentMark id={step.agent.id} color={step.agent.color} busy={running} />
      </span>
    );
  const Logo = step.app ? appLogos[step.app] : undefined;
  return (
    <span className="ui-ard-tile" data-kind={step.kind}>
      {Logo ? <Logo /> : <Icon icon={step.kind === "llm" ? BrainChipIcon : step.app ? Database01Icon : Wrench01Icon} size={12} />}
    </span>
  );
}

const ROW_SKELETON: [number, number][] = [
  [0, 18],
  [10, 8],
  [22, 14],
  [40, 30],
  [74, 6],
  [82, 12],
];
const ROW_SKELETON_LABELS = [120, 90, 110, 140, 80, 100];

export function AgentRunDetailScreen({
  workspace = "Fieldwork",
  run,
  elapsed,
  defaultOpen = "write",
  onRerun,
  onStop,
  loading,
  empty,
  onNavigate,
  ...props
}: AgentRunDetailScreenProps) {
  const [fallbackRun] = useState(() => sampleRun());
  const r = run ?? fallbackRun;
  const isEmpty = !!empty && !loading;
  const [openId, setOpenId] = useState<string>(defaultOpen);
  const [toast, showToast] = useToast();
  const rootRef = useRef<HTMLDivElement>(null);

  const live = elapsed !== undefined && (r.total === undefined || elapsed < r.total);
  const now = live ? elapsed : (r.total ?? Math.max(0, ...r.steps.map((s) => s.start + (s.duration ?? 0))));
  const shown = isEmpty ? [] : r.steps.filter((s) => s.start <= now);
  const isRunning = (s: RunStep) => live && (s.duration === undefined || s.start + s.duration > now);
  const lengthOf = (s: RunStep) => (isRunning(s) ? Math.max(0.05, now - s.start) : (s.duration ?? Math.max(0.05, now - s.start)));
  const finished = shown.filter((s) => !isRunning(s));
  const cost = finished.reduce((sum, s) => sum + (s.cost ?? 0), 0);
  const tokens = finished.reduce((sum, s) => sum + (s.tokens ? s.tokens.in + s.tokens.out : 0), 0);
  const failures = shown.filter((s) => s.failed).length;
  const span = Math.max(1, r.total ?? 0, now);
  const step = axisStep(span);
  const axisEnd = Math.ceil((span * 1.08) / step) * step;
  const ticks = Array.from({ length: Math.floor(axisEnd / step) + 1 }, (_, i) => +(i * step).toFixed(2));
  const status = loading ? undefined : live ? "running" : shown[shown.length - 1]?.failed ? "failed" : "done";
  const open = loading ? undefined : shown.find((s) => s.id === openId);
  const at = (s: number) => `${(s / axisEnd) * 100}%`;

  const copy = (text: string) => {
    /* "Copied" only once the clipboard took it (upstream toasts even when the write fails) */
    navigator.clipboard
      ?.writeText(text)
      .then(() => showToast("Copied"))
      .catch(() => {});
  };

  const workArea = useWorkArea({
    tabs: [
      {
        id: "step",
        title: loading ? "Loading" : open ? open.label : "Step",
        icon: Task01Icon,
        content: loading ? (
          <PanelSkeleton />
        ) : open ? (
          <StepPanel key={open.id} step={open} running={isRunning(open)} length={lengthOf(open)} onCopy={copy} />
        ) : (
          <div className="ui-ard-panel ui-ard-panel--empty">
            <EmptyState bare title="Nothing open" text="Pick a step to see what went in, what came out and what it cost." />
          </div>
        ),
      },
    ],
    defaultTabs: ["step"],
    newTab: false,
  });

  const openStep = (id: string) => {
    setOpenId(id);
    workArea.show("step");
  };

  const moveFocus = (by: number) => {
    const buttons = [...(rootRef.current?.querySelectorAll<HTMLElement>("[data-step]") ?? [])];
    if (!buttons.length) return;
    const i = buttons.indexOf(document.activeElement as HTMLElement);
    (i < 0 ? buttons[0] : buttons[Math.min(buttons.length - 1, Math.max(0, i + by))])?.focus();
  };

  /* J / K move between steps from anywhere on the page that isn't a field, a popover or another part of the app */
  const onWindowKey = useRef<(e: KeyboardEvent) => void>(() => {});
  useLayoutEffect(() => {
    onWindowKey.current = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const active = document.activeElement;
      if ((active && active !== document.body && !rootRef.current?.contains(active)) || isTyping(active) || document.querySelector(".ui-as-popover"))
        return;
      const key = e.key.toLowerCase();
      if (key === "j" || key === "k") {
        e.preventDefault();
        moveFocus(key === "j" ? 1 : -1);
      }
    };
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onWindowKey.current(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const onRowsKey = (e: ReactKeyboardEvent<HTMLUListElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      moveFocus(e.key === "ArrowDown" ? 1 : -1);
    }
  };

  const [thread, inbox, tasks, memory] = agentNav(2);
  const nav: ShellNavItem[] = [
    thread,
    inbox,
    { label: "Agents", icon: UserMultiple02Icon },
    tasks,
    memory,
    { label: "Skills", icon: AiMagicIcon },
  ];

  return (
    <AppShell
      active="Agents"
      nav={nav}
      groups={agentGroups()}
      workspace={workspace}
      workspaceMeta="Pro · Personal"
      sideCards={false}
      workArea={workArea}
      panelTitle="Step"
      panelWidth={{ default: 360, min: 300, max: 520 }}
      onNavigate={onNavigate}
      {...props}
    >
      <div ref={rootRef} className="ui-ard">
        <div className="ui-ard__scroll">
          <div className="ui-ard__in">
            <header className="ui-ard-head">
              {loading ? (
                <Loading label="Loading the run" className="ui-ard-head__who">
                  <Skeleton width={22} height={22} radius={6} />
                  <span className="ui-ard-head__titles">
                    <span className="ui-ard-skel">
                      <Skeleton width={180} height={11} />
                    </span>
                    <span className="ui-ard-skel ui-ard-skel--sm">
                      <Skeleton width={140} height={8} />
                    </span>
                  </span>
                </Loading>
              ) : (
                <span className="ui-ard-head__who">
                  <span className="ui-ard-tile ui-ard-tile--agent">
                    <AgentMark id={r.agent.id} color={r.agent.color} busy={live} />
                  </span>
                  <span className="ui-ard-head__titles">
                    <span className="ui-ard-head__title-row">
                      <h1 className="ui-ard-head__title" dir="auto" title={r.title}>
                        {r.title}
                      </h1>
                    </span>
                    <span className="ui-ard-head__sub" dir="auto">
                      {r.agent.name}
                      {" · "}
                      {r.model}
                      {" · started "}
                      {clock(r.startedAt)}
                    </span>
                  </span>
                </span>
              )}
              <span className="ui-ard-head__acts">
                {status && (
                  <span className="ui-ard-status" data-status={status}>
                    {status === "running" ? "Running" : status === "failed" ? "Failed" : "Done"}
                  </span>
                )}
                {live ? (
                  <button
                    type="button"
                    className="ui-ard-btn"
                    onClick={() => {
                      onStop?.();
                      showToast("Stopping the run");
                    }}
                  >
                    <Icon icon={StopIcon} size={14} />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ui-ard-btn"
                    disabled={loading}
                    onClick={() => {
                      onRerun?.();
                      showToast("Run started again");
                    }}
                  >
                    <Icon icon={RepeatIcon} size={14} />
                    Rerun
                  </button>
                )}
              </span>
            </header>

            <dl className="ui-ard-stats">
              {(
                [
                  ["Time", loading ? null : took(now)],
                  ["Cost", loading ? null : euro.format(cost)],
                  ["Tokens", loading ? null : compact.format(tokens)],
                  ["Steps", loading ? null : `${shown.length}${failures ? ` · ${failures} failed` : ""}`],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="ui-ard-stat" data-failed={label === "Steps" && failures ? "" : undefined}>
                  <dt>{label}</dt>
                  <dd className="ui-ard-num">{value ?? <Skeleton width={56} height={12} />}</dd>
                </div>
              ))}
            </dl>

            <section className="ui-ard-trace" aria-label="Steps">
              <div className="ui-ard-trace__top">
                <span className="ui-ard-legend" aria-hidden="true">
                  <span data-kind="llm">Thinking</span>
                  <span data-kind="tool">Tool call</span>
                  <span data-kind="agent">Sub-agent</span>
                  <span data-kind="error">Failed</span>
                </span>
              </div>
              <div className="ui-ard-grid">
                <div className="ui-ard-axis" aria-hidden="true">
                  <span />
                  <span className="ui-ard-axis__track">
                    {ticks.map((t, i) => (
                      <span
                        key={t}
                        className="ui-ard-axis__tick ui-ard-num"
                        data-odd={i % 2 === 1 || undefined}
                        style={{ left: at(t) }}
                        data-first={t === 0 || undefined}
                        data-last={t === ticks[ticks.length - 1] || undefined}
                      >
                        {tick(t)}
                      </span>
                    ))}
                  </span>
                </div>
                {loading ? (
                  <Loading label="Loading the steps" className="ui-ard-rows">
                    {ROW_SKELETON.map(([left, width], i) => (
                      <div key={i} className="ui-ard-row" data-skel="">
                        <span className="ui-ard-row__label">
                          <Skeleton width={18} height={18} radius={5} />
                          <Skeleton width={ROW_SKELETON_LABELS[i]} height={9} />
                        </span>
                        <span className="ui-ard-row__track">
                          <span className="ui-ard-skelbar" style={{ left: `${left}%`, width: `${width}%` }} />
                        </span>
                      </div>
                    ))}
                  </Loading>
                ) : shown.length === 0 ? (
                  <div className="ui-ard-none">
                    <EmptyState
                      bare
                      icon={Task01Icon}
                      title="No steps yet"
                      text="The agent hasn't started – its steps show up here as it works."
                    />
                  </div>
                ) : (
                  <ul className="ui-ard-rows" onKeyDown={onRowsKey}>
                    <li className="ui-ard-lines" aria-hidden="true">
                      <span />
                      <span className="ui-ard-lines__track">
                        {ticks.map((t) => (
                          <i key={t} style={{ left: at(t) }} />
                        ))}
                        {live && <b className="ui-ard-now" style={{ left: at(now) }} />}
                      </span>
                    </li>
                    {shown.map((s) => {
                      const running = isRunning(s);
                      const length = lengthOf(s);
                      const end = s.start + length;
                      const side = end / axisEnd > 0.84 ? "before" : "after";
                      const kind = s.failed ? "error" : s.kind;
                      return (
                        <li key={s.id} className="ui-ard-row ui-ard-row--step" data-open={openId === s.id || undefined} data-depth={s.depth || undefined}>
                          <button
                            type="button"
                            className="ui-ard-row__main"
                            data-step={s.id}
                            aria-current={openId === s.id || undefined}
                            aria-label={`${s.label} – ${KIND_LABEL[s.kind]}${s.app ? `, ${s.app}` : ""}, ${running ? "running" : s.failed ? "failed" : took(length)}`}
                            onClick={() => openStep(s.id)}
                          >
                            <span className="ui-ard-row__label">
                              <StepTile step={s} running={running} />
                              <span className="ui-ard-row__name" dir="auto" title={s.label}>
                                {s.label}
                              </span>
                            </span>
                            <span className="ui-ard-row__track">
                              <span
                                className="ui-ard-bar"
                                data-kind={kind}
                                data-running={running || undefined}
                                style={{ left: at(s.start), width: `max(3px, ${at(length)})` }}
                              />
                              <span
                                className="ui-ard-tag ui-ard-num"
                                data-side={side}
                                data-kind={kind}
                                style={
                                  side === "after"
                                    ? { left: `calc(${at(end)} + 4px)` }
                                    : { right: `calc(${100 - (s.start / axisEnd) * 100}% + 4px)` }
                                }
                              >
                                {s.failed ? "failed" : took(length)}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          </div>
        </div>
        <span className="ui-ard-sr" aria-live="polite">
          {loading ? "" : live ? `Running · ${shown.length} steps so far` : `Done in ${took(now)} · ${shown.length} steps`}
        </span>
      </div>
      {toast}
    </AppShell>
  );
}

/* ── The Step panel ────────────────────────────────────────────────────────────────────────────────────────────── */

function StepPanel({ step, running, length, onCopy }: { step: RunStep; running: boolean; length: number; onCopy: (text: string) => void }) {
  return (
    <div className="ui-ard-panel" aria-label={step.label}>
      <div className="ui-ard-panel__head">
        <StepTile step={step} running={running} />
        <span className="ui-ard-panel__titles">
          <h2 className="ui-ard-panel__name" dir="auto" title={step.label}>
            {step.label}
          </h2>
          <span className="ui-ard-panel__sub">
            {KIND_LABEL[step.kind]}
            {step.app ? ` · ${step.app}` : ""}
          </span>
        </span>
        <span className="ui-ard-status" data-status={running ? "running" : step.failed ? "failed" : "done"}>
          {running ? "Running" : step.failed ? "Failed" : "Done"}
        </span>
      </div>
      <dl className="ui-ard-props">
        <dt>Started</dt>
        <dd className="ui-ard-num">
          {"+"}
          {took(step.start)}
        </dd>
        <dt>Took</dt>
        <dd className="ui-ard-num">{running ? `${took(length)} so far` : took(length)}</dd>
        {step.tokens && (
          <>
            <dt>Tokens</dt>
            <dd className="ui-ard-num">
              {count.format(step.tokens.in)}
              {" in · "}
              {count.format(step.tokens.out)}
              {" out"}
            </dd>
          </>
        )}
        {step.cost !== undefined && (
          <>
            <dt>Cost</dt>
            <dd className="ui-ard-num">{euro.format(step.cost)}</dd>
          </>
        )}
      </dl>
      {step.failed && step.error && (
        <section className="ui-ard-panel__section" aria-label="Error">
          <h3 className="ui-ard-panel__label">Error</h3>
          <p className="ui-ard-error" dir="auto">
            {step.error}
          </p>
        </section>
      )}
      {step.input && <CodeSection label="Input" text={step.input} onCopy={onCopy} />}
      {running ? (
        <section className="ui-ard-panel__section" aria-label="Output">
          <h3 className="ui-ard-panel__label">Output</h3>
          <p className="ui-ard-waiting">
            <AgentMark id="writing" busy />
            Still working…
          </p>
        </section>
      ) : (
        step.output && <CodeSection label="Output" text={step.output} onCopy={onCopy} />
      )}
    </div>
  );
}

function CodeSection({ label, text, onCopy }: { label: string; text: string; onCopy: (text: string) => void }) {
  return (
    <section className="ui-ard-panel__section" aria-label={label}>
      <h3 className="ui-ard-panel__label ui-ard-panel__label--split">
        {label}
        <button type="button" className="ui-ard-link" aria-label={`Copy ${label.toLowerCase()}`} onClick={() => onCopy(text)}>
          <Icon icon={Copy01Icon} size={12} />
          Copy
        </button>
      </h3>
      <pre className="ui-ard-code" dir="auto">
        {text}
      </pre>
    </section>
  );
}

function PanelSkeleton() {
  return (
    <Loading label="Loading the step" className="ui-ard-panel ui-ard-panel--skel">
      <div className="ui-ard-panel__head">
        <Skeleton width={22} height={22} radius={6} />
        <span className="ui-ard-panel__titles">
          <span className="ui-ard-skel">
            <Skeleton width={120} height={10} />
          </span>
          <span className="ui-ard-skel ui-ard-skel--sm">
            <Skeleton width={80} height={8} />
          </span>
        </span>
      </div>
      <div className="ui-ard-props ui-ard-props--skel">
        {[60, 48, 120, 52].map((w, i) => (
          <span key={i} className="ui-ard-props__skel">
            <Skeleton width={48} height={9} />
            <Skeleton width={w} height={9} />
          </span>
        ))}
      </div>
      <div className="ui-ard-panel__section">
        <Skeleton width={40} height={8} />
        <Skeleton width="100%" height={72} radius={8} />
      </div>
      <div className="ui-ard-panel__section">
        <Skeleton width={48} height={8} />
        <Skeleton width="100%" height={96} radius={8} />
      </div>
    </Loading>
  );
}
