/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useEffect, useMemo, useState, type ComponentType, type ReactElement } from "react";
import { AgentPlan, type PlanStep } from "../../components/agent-plan";
import { Button } from "../../components/button";
import InlineDiffRaw from "../../components/inline-diff";
import { ThinkingLoader } from "../../components/thinking-loader";
import { ToolCallCard, ToolCallGroup, type ToolCallStatus } from "../../components/tool-call-card";
import {
  AnalyticsIcon,
  AppShell,
  ArtifactChips,
  ChatsIcon,
  CheckListIcon,
  CurrencyIcon,
  EmptyState,
  Icon,
  Loading,
  ShellMenu,
  Skeleton,
  fileGlyph,
  useShellWorkArea,
  useWorkArea,
  type AppShellProps,
  type HugeIcon,
  type ShellArtifact,
  type ShellNavGroup,
  type ShellNavItem,
} from "../app-shell";
import {
  Activity01Icon,
  Calendar03Icon,
  Clock01Icon,
  Copy01Icon,
  Folder01Icon,
  MoreHorizontalIcon,
  Search01Icon,
  Share08Icon,
  Tick02Icon,
} from "../app-shell/icons";
import {
  AiBrain01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  FileEditIcon,
  Home01Icon,
  Mail01Icon,
  Notification03Icon,
  PlayCircleIcon,
  PresentationBarChart01Icon,
  RepeatIcon,
  StopCircleIcon,
  WorkflowIcon,
} from "./icons";

/*
 * Agent Run – one agent run, live: the run header (who started it, title, progress, the apps it uses, steps, tool
 * calls, time and cost), the plan, and an activity feed of each step's tool calls. Steps that need approval stop the
 * run until you approve or deny them in the "Needs your input" panel of the work area, which also shows the draft
 * the agent is writing (Inline Diff) and the files it produced. The run plays itself on a timer (autoRun); Stop run,
 * Run again and Retry on a failed step drive it by hand. `loading` shows skeletons, `empty` the "No runs yet" state.
 */


/* inline-diff is an untyped conversion of upstream's chunk */
type InlineDiffProps = { original?: string; suggested?: string; label?: string; className?: string; onDone?: () => void };
const InlineDiff = InlineDiffRaw as unknown as ComponentType<InlineDiffProps>;

/** One tool call of a step */
export type RunToolCall = {
  name: string;
  summary?: string;
  args?: unknown;
  result?: unknown;
  /** How long the call takes, in ms */
  duration: number;
  icon?: HugeIcon;
};

/** What the run asks before a step goes ahead */
export type RunApproval = {
  title: string;
  description?: string;
  risk?: "low" | "medium" | "high";
  details?: { label: string; value: string }[];
};

/** A step of the run's plan */
export type RunStep = {
  id: string;
  title: string;
  detail?: string;
  tool?: string;
  /** The step waits for approval before its tool calls */
  approval?: RunApproval;
  calls: RunToolCall[];
};

/** The draft the run is writing, shown as an inline diff */
export type RunDraft = { label: string; original: string; suggested: string };

export type AgentRunScreenProps = Omit<AppShellProps, "children"> & {
  title?: string;
  steps?: RunStep[];
  /** The draft shown in the panel; null for none */
  draft?: RunDraft | null;
  /** The agent that runs it */
  agent?: string;
  /** Cost in dollars; leave out (NaN) to hide the figure */
  cost?: number;
  /** Files the run produced, by name (opened as artifacts) */
  files?: Record<string, ShellArtifact>;
  /** Play the run on its own timer (default true) */
  autoRun?: boolean;
  onApprove?: (stepId: string) => void;
  onDeny?: (stepId: string) => void;
  onStop?: () => void;
  onDone?: () => void;
  loading?: boolean;
  empty?: boolean;
};

const nav: ShellNavItem[] = [
  { label: "Home", icon: Home01Icon },
  { label: "Chat", icon: ChatsIcon },
  { label: "Runs", icon: PlayCircleIcon, count: 3 },
  { label: "Analytics", icon: AnalyticsIcon },
  { label: "Deliverables", icon: Folder01Icon },
];

const groups: ShellNavGroup[] = [
  {
    label: "Agents",
    items: [
      { label: "Board prep", icon: PresentationBarChart01Icon },
      { label: "Revenue ops", icon: CurrencyIcon },
      { label: "Inbox triage", icon: Mail01Icon },
      { label: "Workflows", icon: WorkflowIcon },
    ],
  },
];

const sampleSteps: RunStep[] = [
  {
    id: "revenue",
    title: "Pull Q3 revenue and churn",
    detail: "From Stripe, July to September",
    tool: "stripe.query",
    calls: [
      {
        name: "stripe.query",
        summary: "Revenue by month, Q3",
        args: { metric: "revenue", from: "2026-07-01", to: "2026-09-30", group_by: "month" },
        result: { total: 4310000, months: [1380000, 1420000, 1510000], growth: 0.21 },
        duration: 700,
      },
      {
        name: "stripe.query",
        summary: "Customer churn, Q3",
        args: { metric: "churn_rate", period: "quarter" },
        result: { churn_rate: 0.018, previous: 0.021 },
        duration: 500,
      },
    ],
  },
  {
    id: "memo",
    title: "Read last quarter's board memo",
    detail: "Keeps the structure the board knows",
    tool: "search",
    calls: [
      {
        name: "search",
        summary: "Drive: “board memo Q2”",
        args: { query: "board memo Q2", source: "drive", limit: 5 },
        result: [{ title: "Board memo – Q2 2026", owner: "Maya Chen", edited: "Jul 9" }],
        duration: 900,
      },
      {
        name: "docs.read",
        summary: "Board memo – Q2 2026",
        args: { doc: "Board memo – Q2 2026" },
        result: "6 sections · 1,240 words",
        duration: 700,
      },
    ],
  },
  {
    id: "draft",
    title: "Update the memo draft",
    detail: "Revenue, churn and the Q4 outlook",
    tool: "docs.write",
    calls: [
      {
        name: "docs.write",
        summary: "Rewrote the revenue paragraph",
        args: { doc: "Board memo – Q3 2026", section: "Revenue" },
        result: { changed_words: 21 },
        duration: 1100,
      },
      {
        name: "docs.write",
        summary: "Added the churn chart",
        args: { doc: "Board memo – Q3 2026", insert: "chart", data: "churn_rate" },
        result: { ok: true },
        duration: 600,
      },
    ],
  },
  {
    id: "send",
    title: "Send the draft to Maya",
    detail: "Needs your approval first",
    tool: "gmail.send",
    approval: {
      title: "Send the draft to Maya",
      description: "Emails the Q3 board memo draft for review before Friday.",
      risk: "medium",
      details: [
        { label: "To", value: "Maya Chen (CFO)" },
        { label: "Subject", value: "Q3 board update – draft" },
        { label: "Attachment", value: "Board memo – Q3 2026" },
      ],
    },
    calls: [
      {
        name: "gmail.send",
        summary: "Sent to maya@acme.com",
        args: { to: "maya@acme.com", subject: "Q3 board update – draft", attach: "Board memo – Q3 2026" },
        result: { id: "msg_8f2c", status: "sent" },
        duration: 600,
      },
    ],
  },
  {
    id: "review",
    title: "Book a review with Maya",
    detail: "30 minutes before the board meeting",
    tool: "calendar.create",
    calls: [
      {
        name: "calendar.create",
        summary: "Thu, Oct 15 · 10:00",
        args: { title: "Q3 board memo review", with: ["maya@acme.com"], duration: 30 },
        result: { event: "evt_31a", time: "2026-10-15T10:00" },
        duration: 700,
      },
    ],
  },
];

const sampleDraft: RunDraft = {
  label: "Board memo – Q3 · Revenue",
  original:
    "Revenue grew 18% in Q3 to $4.2M, mostly driven by new enterprise customers. Churn stayed flat at 2.1%, and we expect the pipeline to carry into Q4 without changes to the plan.",
  suggested:
    "Revenue grew 21% in Q3 to $4.3M, driven by six new enterprise customers. Churn fell to 1.8%, and the pipeline supports raising the Q4 target by 5%.",
};

/* Upstream passes the chart's blocks as the image itself (the shell draws `image` as Wireframe blocks) */
const sampleFiles: Record<string, ShellArtifact> = {
  "board-memo-q3.md": {
    updated: "Drafted by the agent",
    doc: {
      title: "Board memo – Q3 2026",
      paragraphs: [
        "Revenue grew 21% in Q3 to $4.3M, driven by six new enterprise customers. Churn fell to 1.8%, and the pipeline supports raising the Q4 target by 5%.",
        "The structure follows the Q2 memo: revenue, retention, pipeline, then the ask.",
      ],
      bullets: ["Revenue: $4.31M, up 21%", "Churn: 1.8%, down from 2.1%", "Ask: raise the Q4 target by 5%"],
    },
  },
  "q3-revenue.csv": {
    updated: "From stripe.query",
    table: [
      ["Month", "Revenue", "Churn", "New customers"],
      ["July", "1,380,000", "1.9%", "2"],
      ["August", "1,420,000", "1.8%", "1"],
      ["September", "1,510,000", "1.7%", "3"],
      ["Q3", "=SUM(B2:B4)", "=AVERAGE(C2:C4)", "=SUM(D2:D4)"],
    ],
    sheet: {
      styles: {
        "4:0": { bold: true },
        "1:1": { format: "currency" },
        "2:1": { format: "currency" },
        "3:1": { format: "currency" },
        "4:1": { format: "currency", bold: true },
        "4:2": { format: "percent" },
      },
    },
  },
  "churn-chart.png": {
    updated: "Inserted into the memo",
    image: [
      { x: 10, y: 12, w: 40, h: 4, tone: "mid" },
      { x: 14, y: 56, w: 12, h: 14, tone: "soft" },
      { x: 32, y: 48, w: 12, h: 22, tone: "soft" },
      { x: 50, y: 42, w: 12, h: 28, tone: "mid" },
      { x: 68, y: 34, w: 12, h: 36, tone: "mid" },
      { x: 86, y: 24, w: 12, h: 46, tone: "ink" },
    ],
  },
};

/* A glyph for a tool name – used when a call has no brand logo */
const toolIcon = (name: string): HugeIcon =>
  name.startsWith("stripe")
    ? CurrencyIcon
    : name.startsWith("search")
      ? Search01Icon
      : name.startsWith("docs")
        ? FileEditIcon
        : name.startsWith("gmail") || name.startsWith("mail")
          ? Mail01Icon
          : name.startsWith("calendar")
            ? Calendar03Icon
            : WorkflowIcon;

type Brand = "stripe" | "drive" | "docs" | "gmail" | "calendar";

const logos: Record<Brand, () => ReactElement> = {
  stripe: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#635BFF"
        d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
      />
    </svg>
  ),
  drive: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#0F9D58" d="M8 2.5 1 14.5l3.5 6L11.5 8.5z" />
      <path fill="#FFBA00" d="M16 2.5H8l7 12h8z" />
      <path fill="#4285F4" d="M4.5 20.5h15l3.5-6H8z" />
    </svg>
  ),
  docs: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M6 2h8.5L20 7.5V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" />
      <path fill="#A1C2FA" d="M14.5 2 20 7.5h-4a1.5 1.5 0 0 1-1.5-1.5Z" />
      <path fill="#fff" d="M8 11h8v1.4H8zm0 3h8v1.4H8zm0 3h5.5v1.4H8z" />
    </svg>
  ),
  gmail: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M2 6.5v11.8C2 19.2 2.8 20 3.7 20H7v-8.5z" />
      <path fill="#34A853" d="M17 20h3.3c.9 0 1.7-.8 1.7-1.7V6.5l-5 5z" />
      <path fill="#EA4335" d="M2 6.5 12 14l10-7.5V5.6C22 4 20.1 3 18.8 4L12 9 5.2 4C3.9 3 2 4 2 5.6z" />
      <path fill="#FBBC04" d="M17 11.5 22 7.7V5.6c0-1.6-1.9-2.6-3.2-1.6L17 5.3z" />
    </svg>
  ),
  calendar: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="3" fill="#fff" stroke="#4285F4" strokeWidth="1.6" />
      <path fill="#4285F4" d="M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2.5H3z" />
      <text
        x="12"
        y="17.6"
        textAnchor="middle"
        fontSize="8"
        fontWeight="700"
        fill="#4285F4"
        fontFamily="Inter, system-ui, sans-serif"
      >
        31
      </text>
    </svg>
  ),
};

/* The brand behind a tool name, if it has a logo */
const brandOf = (name: string): Brand | null =>
  name.startsWith("stripe")
    ? "stripe"
    : name.startsWith("search")
      ? "drive"
      : name.startsWith("docs")
        ? "docs"
        : name.startsWith("gmail") || name.startsWith("mail")
          ? "gmail"
          : name.startsWith("calendar")
            ? "calendar"
            : null;

function ToolLogo({ tool, icon }: { tool: string; icon?: HugeIcon }) {
  const brand = brandOf(tool);
  return brand ? <span className="ui-ar-logo">{logos[brand]()}</span> : <Icon icon={icon ?? toolIcon(tool)} size={14} />;
}

/* The run's timeline: each step, its approval, each call's start and end, then the step's finish – with delays */
type Beat =
  | { kind: "step" | "ask" | "finish"; s: number; delay: number }
  | { kind: "call" | "end"; s: number; c: number; delay: number };

function timeline(steps: RunStep[]): Beat[] {
  const beats: Beat[] = [];
  steps.forEach((step, s) => {
    beats.push({ kind: "step", s, delay: s === 0 ? 150 : 300 });
    if (step.approval) beats.push({ kind: "ask", s, delay: 450 });
    step.calls.forEach((call, c) => {
      beats.push({ kind: "call", s, c, delay: 200 });
      beats.push({ kind: "end", s, c, delay: call.duration });
    });
    beats.push({ kind: "finish", s, delay: 250 });
  });
  return beats;
}

/* 0:07 while running */
const clockTime = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
/* 7s / 1m 05s once done */
const tookTime = (ms: number) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
};
const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

/* The wall clock – the run's timer reads it on every render, like upstream */
const wallClock = () => Date.now();

const NO_STEPS: RunStep[] = [];
const NO_FILES: Record<string, ShellArtifact> = {};

type Decision = "approved" | "denied";
type Stop = "user" | "denied" | null;

const PHASE_LABEL = { running: "Running", waiting: "Needs input", done: "Done", stopped: "Stopped" } as const;

export function AgentRunScreen({
  title = "Prepare the Q3 board update",
  steps: stepsProp = sampleSteps,
  draft: draftProp = sampleDraft,
  agent = "Board prep",
  cost = 0.14,
  files: filesProp = sampleFiles,
  autoRun = true,
  onApprove,
  onDeny,
  onStop,
  onDone,
  loading = false,
  empty: emptyProp = false,
  ...shell
}: AgentRunScreenProps) {
  const empty = emptyProp && !loading;
  const steps = empty ? NO_STEPS : stepsProp;
  const draft = empty ? null : draftProp;
  const files = empty ? NO_FILES : filesProp;
  const idle = loading || empty;
  const name = title.trim() || "Untitled run";

  const beats = useMemo(() => timeline(steps), [steps]);
  const [played, setPlayed] = useState(0);
  const [round, setRound] = useState(0);
  const [startedAt, setStartedAt] = useState(wallClock);
  const [endedAt, setEndedAt] = useState<number | null>(null);
  const [stopped, setStopped] = useState<Stop>(null);
  const [decisions, setDecisions] = useState<Record<number, Decision>>({});
  const [groupOpen, setGroupOpen] = useState<Record<number, boolean>>({});
  const [, setTick] = useState(0);

  const past = beats.slice(0, played);
  const started = new Set(past.filter((b) => b.kind === "step").map((b) => b.s));
  const finished = new Set(past.filter((b) => b.kind === "finish").map((b) => b.s));
  const asked = new Set(past.filter((b) => b.kind === "ask").map((b) => b.s));
  const callState = (s: number, c: number) =>
    past.some((b) => b.kind === "end" && b.s === s && b.c === c)
      ? "success"
      : past.some((b) => b.kind === "call" && b.s === s && b.c === c)
        ? "running"
        : null;
  const current = steps.findIndex((_, i) => started.has(i) && !finished.has(i));
  const last = past[past.length - 1];
  const waitingOn = last?.kind === "ask" && decisions[last.s] !== "approved" && !stopped ? last.s : -1;
  const done = played >= beats.length;
  const phase = done ? "done" : stopped ? "stopped" : waitingOn >= 0 ? "waiting" : "running";

  /* Play the next beat after its delay – paused while an approval is open */
  useEffect(() => {
    if (idle || !autoRun || stopped || played >= beats.length) return;
    if (last?.kind === "ask" && decisions[last.s] !== "approved") return;
    const id = window.setTimeout(() => setPlayed((p) => p + 1), beats[played].delay);
    return () => window.clearTimeout(id);
  }, [autoRun, played, stopped, decisions, beats, round, idle, last]);

  /* The run starts when the real page shows (after loading); upstream resets the start time here */
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- upstream restarts the clock once loading ends
    if (!idle) setStartedAt(wallClock());
  }, [idle]);

  useEffect(() => {
    if (!idle && done && endedAt === null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- upstream stamps the end time once the last beat played
      setEndedAt(wallClock());
      onDone?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the run finishes, like upstream
  }, [done, idle]);

  /* Re-render every second while running so the timer moves */
  useEffect(() => {
    if (idle || phase === "done" || phase === "stopped") return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [phase, idle]);

  const planSteps: PlanStep[] = steps.map((step, i) => {
    const failed = !!stopped && i === current;
    return {
      id: step.id,
      title: step.title,
      detail: step.detail,
      tool: step.tool,
      status: finished.has(i) ? "done" : failed ? "failed" : started.has(i) ? "active" : "pending",
      error: failed ? (stopped === "denied" ? "You denied this step" : "Stopped by you") : undefined,
    };
  });

  const runAgain = () => {
    setPlayed(0);
    setStopped(null);
    setDecisions({});
    setGroupOpen({});
    setEndedAt(null);
    setStartedAt(wallClock());
    setRound((r) => r + 1);
  };
  const stop = () => {
    setStopped("user");
    setEndedAt(wallClock());
    onStop?.();
  };
  const retry = (stepId: string) => {
    const s = steps.findIndex((step) => step.id === stepId);
    const at = beats.findIndex((b) => b.kind === "step" && b.s === s);
    if (at < 0) return;
    setDecisions((d) => {
      const next = { ...d };
      delete next[s];
      return next;
    });
    setStopped(null);
    setEndedAt(null);
    setPlayed(at);
  };
  const decide = (s: number, decision: Decision) => {
    setDecisions((d) => ({ ...d, [s]: decision }));
    /* The buttons are gone after the decision: keep focus on its status line */
    window.setTimeout(() => {
      const active = document.activeElement;
      if (!active || active === document.body)
        document.querySelector<HTMLElement>(`[data-ask-done="${s}"]`)?.focus({ preventScroll: true });
    });
    if (decision === "approved") {
      setStopped(null);
      setEndedAt(null);
      onApprove?.(steps[s].id);
    }
    if (decision === "denied") {
      setStopped("denied");
      setEndedAt(wallClock());
      onDeny?.(steps[s].id);
    }
  };

  const elapsed = (endedAt ?? wallClock()) - startedAt;
  const startTime = new Date(startedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const asks = steps
    .map((_, i) => i)
    .filter((i) => asked.has(i))
    .reverse();
  const live = phase === "running" || phase === "waiting";
  const callCount = steps.reduce((n, step) => n + step.calls.length, 0);
  const lastStarted = steps.reduce((n, _, i) => (started.has(i) ? i : n), -1);
  const brands = [...new Set(steps.flatMap((step) => step.calls.map((call) => brandOf(call.name) ?? "")))].filter(
    Boolean,
  ) as Brand[];

  const panel = loading ? (
    <PanelSkeleton draft={!!draft} files={Object.keys(files).length > 0} />
  ) : (
    <div className="ui-ar__panel-body">
      <section className="ui-ar__section">
        {asks.length ? (
          asks.map((s) => {
            const step = steps[s];
            const ask = step.approval as RunApproval;
            const status = (decisions[s] as Decision | undefined) ?? "pending";
            const risk = ask.risk ?? "low";
            const brand = step.tool ? brandOf(step.tool) : null;
            return (
              <article key={`${round}-${s}`} className="ui-ar-ask ui-as-rise" data-status={status}>
                <span className="ui-ar-ask__meta">
                  Step {s + 1}
                  {step.tool && <code>{step.tool}</code>}
                  <span className="ui-ar-ask__risk" data-risk={risk}>
                    {risk.replace(/^./, (c) => c.toUpperCase())} risk
                  </span>
                </span>
                <span className="ui-ar-ask__head">
                  <span className="ui-ar-ask__icon" aria-hidden="true">
                    {brand ? logos[brand]() : <Icon icon={Mail01Icon} size={15} />}
                  </span>
                  <span className="ui-ar-ask__titles">
                    <b>{ask.title}</b>
                    {ask.description && <small title={ask.description}>{ask.description}</small>}
                  </span>
                </span>
                {ask.details && ask.details.length > 0 && (
                  <dl className="ui-ar-ask__details">
                    {ask.details.map((d) => (
                      <div key={d.label}>
                        <dt>{d.label}</dt>
                        <dd>{d.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {status === "pending" ? (
                  <span className="ui-ar-ask__actions">
                    <button type="button" className="ui-ar-btn" onClick={() => decide(s, "denied")}>
                      Deny
                    </button>
                    <button type="button" className="ui-ar-btn ui-ar-btn--primary" onClick={() => decide(s, "approved")}>
                      <Icon icon={Tick02Icon} size={14} />
                      Approve
                    </button>
                  </span>
                ) : (
                  <span className="ui-ar-ask__done" data-status={status} data-ask-done={s} tabIndex={-1} role="status">
                    <Icon icon={status === "approved" ? CheckmarkCircle02Icon : Cancel01Icon} size={14} />
                    {status === "approved" ? "You approved this step" : "You denied this step – the run stopped"}
                  </span>
                )}
              </article>
            );
          })
        ) : (
          <div className="ui-ar__none">
            <EmptyState
              bare
              icon={Notification03Icon}
              title="Nothing needs you yet"
              text="The agent asks here before it sends or books anything."
            />
          </div>
        )}
      </section>
      {draft && (
        <section className="ui-ar__section">
          <span className="ui-ar__label">Draft</span>
          <InlineDiff key={round} label={draft.label} original={draft.original} suggested={draft.suggested} />
        </section>
      )}
      {Object.keys(files).length > 0 && (
        <section className="ui-ar__section">
          <span className="ui-ar__label">Files</span>
          <RunFiles names={Object.keys(files)} from={name} />
        </section>
      )}
    </div>
  );

  const figures = [
    { label: "Steps", value: `${finished.size} / ${steps.length}` },
    { label: "Tool calls", value: new Intl.NumberFormat("en-US").format(callCount) },
    { label: "Time", value: phase === "done" ? tookTime(elapsed) : clockTime(elapsed) },
    ...(Number.isFinite(cost) ? [{ label: "Cost", value: money.format(cost) }] : []),
  ];

  const work = useWorkArea({
    tabs: [
      {
        id: "input",
        title: "Needs your input",
        icon: AiBrain01Icon,
        count: waitingOn >= 0 ? 1 : undefined,
        content: panel,
      },
    ],
    artifacts: files,
    newTab: {
      sources: Object.keys(files).map((file) => ({
        id: file,
        title: file,
        source: name,
        mark: fileGlyph(file),
        artifact: file,
      })),
    },
  });

  return (
    <AppShell
      active="Runs"
      nav={nav}
      groups={groups}
      workArea={work}
      panelTitle="Run details"
      panelWidth={{ default: 360, min: 300, max: 480 }}
      {...shell}
    >
      <div className="ui-ar">
        <section className="ui-ar__main">
          <header className="ui-ar__bar">
            <span className="ui-ar__crumbs">
              <Icon icon={PlayCircleIcon} size={15} />
              Runs
              {empty ? null : loading ? (
                <>
                  {" "}
                  <i>/</i>{" "}
                  <span className="ui-ar-skel-crumb" data-skel="">
                    <Skeleton width={180} height={10} />
                  </span>
                </>
              ) : (
                <>
                  {" "}
                  <i>/</i> <b title={name}>{name}</b>
                  <span className="ui-ar__pill" data-phase={phase}>
                    <span aria-hidden="true" />
                    {PHASE_LABEL[phase]}
                  </span>
                </>
              )}
            </span>
            {!empty && (
              <span className="ui-ar__tools">
                {!loading && (
                  <span className="ui-ar__time">
                    <Icon icon={Clock01Icon} size={14} />
                    {phase === "done" ? `Done in ${tookTime(elapsed)}` : `Started ${startTime} · ${clockTime(elapsed)}`}
                  </span>
                )}
                {live || loading ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Icon icon={StopCircleIcon} size={14} />}
                    onClick={stop}
                    disabled={loading}
                  >
                    Stop run
                  </Button>
                ) : (
                  <Button size="sm" icon={<Icon icon={RepeatIcon} size={14} />} onClick={runAgain}>
                    Run again
                  </Button>
                )}
                <ShellMenu
                  align="end"
                  items={[
                    { label: "Copy run link", icon: Copy01Icon },
                    { label: "Share", icon: Share08Icon },
                    { label: "View in Chat", icon: ChatsIcon, onSelect: () => shell.onNavigate?.("Chat") },
                  ]}
                  trigger={({ open, toggle }) => (
                    <button
                      type="button"
                      className="ui-as-icon-btn"
                      aria-label="Run options"
                      aria-haspopup="menu"
                      aria-expanded={open}
                      onClick={toggle}
                    >
                      <Icon icon={MoreHorizontalIcon} size={15} />
                    </button>
                  )}
                />
              </span>
            )}
          </header>
          <div className="ui-ar__scroll">
            <div className="ui-ar__column">
              {loading ? (
                <MainSkeleton figures={figures.map((f) => f.label)} />
              ) : empty ? (
                <EmptyState
                  icon={PlayCircleIcon}
                  title="No runs yet"
                  text="Ask an agent for something in Chat – its plan, tool calls and approvals show up here as it runs."
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Icon icon={ChatsIcon} size={15} />}
                      onClick={() => shell.onNavigate?.("Chat")}
                    >
                      New run
                    </Button>
                  }
                />
              ) : (
                <>
                  <section className="ui-ar__hero" aria-label="Run">
                    <span className="ui-ar__who">
                      <span className="ui-ar__avatar" aria-hidden="true">
                        <Icon icon={AiBrain01Icon} size={14} />
                      </span>
                      {agent}
                      <i>·</i>
                      started by {shell.user?.name ?? "Alex Morgan"} at {startTime}
                    </span>
                    <h1 className="ui-ar__title">{name}</h1>
                    <span className="ui-ar__progress" aria-hidden="true">
                      <i
                        style={{ width: `${steps.length ? (finished.size / steps.length) * 100 : 0}%` }}
                        data-phase={phase}
                      />
                    </span>
                    {brands.length > 0 && (
                      <span className="ui-ar__tools-used">
                        Uses
                        {brands.map((brand) => (
                          <span key={brand} className="ui-ar-logo" title={brand.replace(/^./, (c) => c.toUpperCase())}>
                            {logos[brand]()}
                          </span>
                        ))}
                      </span>
                    )}
                    <dl className="ui-ar__figures">
                      {figures.map((f) => (
                        <div key={f.label}>
                          <dt>{f.label}</dt>
                          <dd>{f.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                  <section className="ui-ar__block" aria-label="Plan">
                    <span className="ui-ar__head">
                      <Icon icon={CheckListIcon} size={15} />
                      Plan
                      <span>
                        {steps.length} {steps.length === 1 ? "step" : "steps"}
                      </span>
                    </span>
                    <AgentPlan key={round} title={name} steps={planSteps} status={done ? "done" : "running"} onRetry={retry} />
                  </section>
                  <section className="ui-ar__block ui-ar__feed" aria-label="Activity">
                    <span className="ui-ar__head">
                      <Icon icon={Activity01Icon} size={15} />
                      Activity
                      <span>
                        {started.size} of {steps.length}
                      </span>
                    </span>
                    {steps.length === 0 && (
                      <EmptyState
                        icon={CheckListIcon}
                        title="No steps yet"
                        text="The plan's steps and their tool calls show up here as the run works through them."
                      />
                    )}
                    {steps.map((step, s) => {
                      if (!started.has(s)) return null;
                      const calls = step.calls
                        .map((call, c) => ({ call, c, state: callState(s, c) }))
                        .filter((entry) => entry.state);
                      const isCurrent = s === current;
                      return (
                        <div
                          key={`${round}-${step.id}`}
                          className="ui-ar__entry ui-as-rise"
                          data-last={s === lastStarted || undefined}
                        >
                          <span className="ui-ar__entry-head">
                            <span className="ui-ar__num" data-done={finished.has(s) || undefined}>
                              {finished.has(s) ? <Icon icon={Tick02Icon} size={11} stroke={2.4} /> : s + 1}
                            </span>
                            {step.title}
                          </span>
                          {asked.has(s) && (
                            <span className="ui-ar__note" data-state={decisions[s] ?? "pending"}>
                              <Icon icon={CheckListIcon} size={14} />
                              {decisions[s] === "approved"
                                ? "You approved this step"
                                : decisions[s] === "denied"
                                  ? "You denied this step"
                                  : "Waiting for your approval"}
                            </span>
                          )}
                          {calls.length > 0 && (
                            <ToolCallGroup
                              open={groupOpen[s] ?? isCurrent}
                              onOpenChange={(open) => setGroupOpen((g) => ({ ...g, [s]: open }))}
                              runningLabel="Using tools…"
                            >
                              {calls.map(({ call, c, state }) => (
                                <ToolCallCard
                                  key={c}
                                  name={call.name}
                                  summary={call.summary}
                                  icon={<ToolLogo tool={call.name} icon={call.icon} />}
                                  status={(state === "running" && stopped ? "error" : state) as ToolCallStatus}
                                  error={stopped ? "Stopped before it finished" : undefined}
                                  openOnError={false}
                                  args={call.args}
                                  result={state === "success" ? call.result : undefined}
                                  duration={state === "success" ? call.duration : undefined}
                                />
                              ))}
                            </ToolCallGroup>
                          )}
                        </div>
                      );
                    })}
                    {phase !== "stopped" && steps.length > 0 && (
                      <ThinkingLoader
                        key={round}
                        className="ui-ar__loader"
                        size="sm"
                        phases={[...steps.map((step) => step.title), "Waiting for your approval"]}
                        phase={waitingOn >= 0 ? steps.length : Math.max(0, current)}
                        done={done}
                        doneLabel={`Done in ${tookTime(elapsed)}`}
                      />
                    )}
                  </section>
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

/* The run's files as chips; a chip opens its artifact in the work area (upstream calls the work area it created) */
function RunFiles({ names, from }: { names: string[]; from: string }) {
  const work = useShellWorkArea();
  return <ArtifactChips names={names} onOpen={(file) => work?.open(file, from)} />;
}

/* ---- Loading skeletons ---------------------------------------------------------------------------------------- */

/* A skeleton bar centred in a line of the given height */
function SkelLine({ h, w, small }: { h: number; w: number | string; small?: boolean }) {
  return (
    <span className="ui-ar-skel-line" style={{ height: h }}>
      <Skeleton width={w} height={small ? 8 : 10} />
    </span>
  );
}

/* Invisible text that keeps the line's real height, with a skeleton bar over it */
function SkelCopy({ text, w, h }: { text: string; w: number; h: number }) {
  return (
    <span className="ui-ar-skel-copy" aria-hidden="true">
      <i>{text}</i>
      <Skeleton width={w} height={h} />
    </span>
  );
}

const PLAN_SKEL: [number, number, number][] = [
  [176, 168, 84],
  [212, 196, 48],
  [156, 184, 72],
  [164, 132, 76],
  [172, 204, 100],
];
const FEED_SKEL: [number, number][] = [
  [176, 96],
  [212, 104],
  [156, 88],
];

function MainSkeleton({ figures }: { figures: string[] }) {
  return (
    <>
      <Loading label="Loading the run" className="ui-ar__hero">
        <span className="ui-ar__who ui-ar-skel-line" data-skel="">
          <Skeleton width={22} height={22} radius={7} />
          <Skeleton width={236} height={8} />
        </span>
        <div className="ui-ar__title ui-ar-skel-line" data-skel="">
          <Skeleton width={300} height={16} />
        </div>
        <span className="ui-ar__progress" aria-hidden="true" />
        <span className="ui-ar__tools-used" data-skel="">
          Uses
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} width={20} height={20} radius={6} />
          ))}
        </span>
        <dl className="ui-ar__figures" data-skel="">
          {figures.map((label, i) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className="ui-ar-skel-in">
                <SkelCopy text="0" w={[44, 20, 36, 44][i] ?? 40} h={12} />
              </dd>
            </div>
          ))}
        </dl>
      </Loading>
      <section className="ui-ar__block" aria-label="Plan">
        <span className="ui-ar__head">
          <Icon icon={CheckListIcon} size={15} />
          Plan
        </span>
        <Loading label="Loading the plan" className="ui-ar-skel-plan">
          {PLAN_SKEL.map(([title, detail, tool], i) => (
            <div key={i} className="ui-ar-skel-step" data-skel="">
              <Skeleton width={16} height={16} radius="50%" />
              <span className="ui-ar-skel-step__main">
                <SkelLine h={20} w={title} />
                <span className="ui-ar-skel-step__sub">
                  <Skeleton width={detail} height={8} />
                  <Skeleton width={tool} height={16} radius={5} />
                </span>
              </span>
              <SkelLine h={20} w={24} small />
            </div>
          ))}
          <div className="ui-ar-skel-plan__foot" data-skel="">
            <Skeleton width={16} height={16} radius="50%" />
            <Skeleton width={132} height={10} />
          </div>
        </Loading>
      </section>
      <section className="ui-ar__block ui-ar__feed" aria-label="Activity">
        <span className="ui-ar__head">
          <Icon icon={Activity01Icon} size={15} />
          Activity
        </span>
        <Loading label="Loading the activity" className="ui-ar-skel-feed">
          {FEED_SKEL.map(([head, group], i) => (
            <div key={i} className="ui-ar__entry" data-skel="" data-last={i === FEED_SKEL.length - 1 || undefined}>
              <span className="ui-ar__entry-head">
                <Skeleton className="ui-ar-skel-num" width={17} height={17} radius="50%" />
                <SkelCopy text="Step" w={head} h={10} />
              </span>
              <span className="ui-ar-skel-group">
                <Skeleton width={20} height={20} radius={6} />
                <Skeleton width={group} height={10} />
              </span>
            </div>
          ))}
        </Loading>
      </section>
    </>
  );
}

function PanelSkeleton({ draft, files }: { draft: boolean; files: boolean }) {
  return (
    <div className="ui-ar__panel-body">
      <Loading label="Loading what needs you" className="ui-ar__section">
        <div className="ui-ar-ask" data-skel="">
          <span className="ui-ar-ask__meta">
            <SkelLine h={20} w={40} small />
            <Skeleton width={76} height={18} radius={5} />
            <Skeleton className="ui-ar-skel-risk" width={80} height={20} radius={6} />
          </span>
          <span className="ui-ar-ask__head">
            <Skeleton width={28} height={28} radius={8} />
            <span className="ui-ar-ask__titles">
              <SkelLine h={18} w={152} />
              <SkelLine h={18} w={224} small />
            </span>
          </span>
          <dl className="ui-ar-ask__details">
            {[
              [24, 116],
              [52, 152],
              [68, 140],
            ].map(([label, value], i) => (
              <div key={i}>
                <SkelLine h={18} w={label} small />
                <SkelLine h={18} w={value} small />
              </div>
            ))}
          </dl>
          <span className="ui-ar-ask__actions">
            <Skeleton width={62} height={28} radius={8} />
            <Skeleton width={92} height={28} radius={8} />
          </span>
        </div>
      </Loading>
      {draft && (
        <section className="ui-ar__section">
          <span className="ui-ar__label">Draft</span>
          <Loading label="Loading the draft" className="ui-ar-skel-diff">
            <div className="ui-ar-skel-diff__body" data-skel="">
              <span className="ui-ar-skel-diff__label">
                <Skeleton width={16} height={16} radius={4} />
                <Skeleton width={150} height={8} />
              </span>
              {["96%", "90%", "94%", "88%", "92%", "54%"].map((w, i) => (
                <SkelLine key={i} h={21} w={w} small />
              ))}
            </div>
            <div className="ui-ar-skel-diff__foot" data-skel="">
              <Skeleton width={84} height={8} />
              <span className="ui-ar-skel-diff__actions">
                <Skeleton width={26} height={26} radius={6} />
                <Skeleton width={26} height={26} radius={6} />
                <Skeleton width={62} height={26} radius={6} />
                <Skeleton width={84} height={26} radius={6} />
              </span>
            </div>
          </Loading>
        </section>
      )}
      {files && (
        <section className="ui-ar__section">
          <span className="ui-ar__label">Files</span>
          <Loading label="Loading the files" className="ui-ar-skel-chips">
            {[132, 112, 120].map((w, i) => (
              <Skeleton key={i} width={w} height={26} radius={6} />
            ))}
          </Loading>
        </section>
      )}
    </div>
  );
}
