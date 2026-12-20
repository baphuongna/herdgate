/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { EmptyState, Icon, Loading, Skeleton, useWorkArea, type AppShellProps } from "../app-shell";
import { Calendar03Icon } from "../app-shell/icons";
import { AgentShell } from "../agent-activity/agent-layout";
import { ArrowTurnBackwardIcon, Message01Icon } from "../agent-activity/icons";
import { PauseIcon } from "../agents/icons";
import { PlayIcon } from "../evals/icons";
import { RepeatIcon } from "../workflow-builder/icons";

/*
 * Schedules – what the agent does again and again. "Around now" draws the agent's activity from four hours ago to
 * eight hours ahead on one line: every run is a marker (a dashed ring when it's next, a square once it ran, red when
 * it failed) and a running one lifts the line, shows a chip with its progress and says "Running now". Below, every
 * schedule with its rhythm, next run, last outcome, cost per run and a pause switch (J/K and ↑/↓ move between them).
 * A schedule opens in the work area: Run now, Pause/Resume, what it does (Show all), its next runs (Skip/Restore)
 * and how the last runs went. The sidebar is the shared agent layout.
 */

export type ScheduleTone = "purple" | "orange" | "teal" | "blue" | "amber" | "pink" | "green" | "gray";
export type ScheduleOutcome = "done" | "needs" | "failed";

export type Schedule = {
  id: string;
  name: string;
  project?: string;
  /** A tone name or any CSS colour */
  tone?: ScheduleTone | (string & {});
  /** What the agent is asked to do each time */
  prompt?: string;
  /** The rhythm in words, e.g. "Every weekday at 7:45" */
  cadence: string;
  /** Run times (ms), past and future */
  runs: number[];
  /** How long a run takes (ms) */
  duration?: number;
  paused?: boolean;
  /** Cost per run in EUR */
  cost?: number;
  /** Last runs, newest first */
  history?: { at: number; outcome: ScheduleOutcome; summary: string; cost?: number }[];
};

export type SchedulesLabels = typeof defaultLabels;

export type AgentSchedulesScreenProps = Omit<AppShellProps, "children" | "onNavigate" | "workspace" | "active"> & {
  workspace?: string;
  schedules?: Schedule[];
  /** The schedule open in the work area at the start */
  defaultSelected?: string;
  onPause?: (id: string, paused: boolean) => void;
  onRunNow?: (id: string) => void;
  /** A run was skipped (skip = true) or restored */
  onSkip?: (id: string, at: number, skip: boolean) => void;
  onSelect?: (id: string) => void;
  labels?: Partial<SchedulesLabels>;
  loading?: boolean;
  empty?: boolean;
  onNavigate?: (label: string) => void;
};

const MINUTE = 6e4;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Today (plus `days`) at hh:mm */
const at = (hours: number, minutes: number, days = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hours, minutes, 0, 0);
  return d.getTime();
};
/** The last `past` runs and the next `ahead` runs at hh:mm on the days that pass `day` */
const daily = (hours: number, minutes: number, day: (weekday: number) => boolean = () => true, past = 1, ahead = 4) => {
  const runs: number[] = [];
  for (let d = -7; d <= 14 && runs.filter((t) => t > Date.now()).length < ahead; d++) {
    const t = at(hours, minutes, d);
    if (day(new Date(t).getDay())) runs.push(t);
  }
  return [...runs.filter((t) => t <= Date.now()).slice(-past), ...runs.filter((t) => t > Date.now())];
};
const weekday = (d: number) => d >= 1 && d <= 5;
const timeFormat = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", hour12: false });
const weekdayFormat = new Intl.DateTimeFormat("en", { weekday: "long" });

/** Upstream's sample schedules, relative to now: the Competitor scan starts six seconds after this is called */
export const sampleSchedules = (): Schedule[] => {
  const now = Date.now();
  const soon = now + 6e3;
  const everyTwoHours: number[] = [];
  for (let d = 0; d <= 1; d++) for (let h = 8; h <= 20; h += 2) everyTwoHours.push(at(h, 0, d));
  const firstOfMonth = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1, 1);
    d.setHours(9, 0, 0, 0);
    return d.getTime();
  })();
  const fridays = daily(16, 0, (d) => d === 5, 1, 2);
  const lastOf = (runs: number[]) => runs.filter((t) => t <= now).pop() ?? now - 7 * DAY;
  const morning = daily(7, 45, weekday);
  const afternoon = daily(16, 30, weekday);
  const nightly = daily(2, 0);
  return [
    {
      id: "scan",
      name: "Competitor scan",
      project: "Northwind",
      tone: "orange",
      prompt:
        "Check the nine makers' sites and shops for new prices, models and campaigns – and tell me what changed since last week.",
      cadence: `Every ${weekdayFormat.format(soon)} at ${timeFormat.format(soon)}`,
      runs: [soon - 7 * DAY, soon, soon + 7 * DAY],
      duration: 9e3,
      cost: 3.1,
      history: [
        { at: soon - 7 * DAY, outcome: "done", summary: "2 makers cut prices, 1 new model", cost: 3.42 },
        { at: soon - 14 * DAY, outcome: "done", summary: "Nothing changed", cost: 2.8 },
        { at: soon - 21 * DAY, outcome: "failed", summary: "Three shops blocked the browser", cost: 1.2 },
      ],
    },
    {
      id: "triage",
      name: "Inbox triage",
      project: "Platform",
      tone: "purple",
      prompt: "Sort new support emails: answer the easy ones, label the rest and put anything urgent in my Inbox.",
      cadence: "Every 2 hours, 8:00 – 20:00",
      runs: everyTwoHours,
      duration: 2 * MINUTE,
      cost: 0.18,
      history: [
        { at: lastOf(everyTwoHours), outcome: "done", summary: "Answered 6, labeled 11", cost: 0.21 },
        { at: lastOf(everyTwoHours) - 2 * HOUR, outcome: "needs", summary: "1 refund over 50 € waits for you", cost: 0.16 },
      ],
    },
    {
      id: "numbers",
      name: "Northwind numbers",
      project: "Northwind",
      tone: "orange",
      prompt: "Refresh the client dashboard so it's ready before their team opens it at 8:30.",
      cadence: "Every weekday at 7:45",
      runs: morning,
      duration: 4 * MINUTE,
      cost: 0.42,
      history: [{ at: lastOf(morning), outcome: "done", summary: "Dashboard ready 4 minutes later", cost: 0.4 }],
    },
    {
      id: "standup",
      name: "Standup notes",
      project: "Platform",
      tone: "purple",
      prompt: "Collect what moved since yesterday from GitHub and Slack and post a short note in #platform.",
      cadence: "Every weekday at 16:30",
      runs: afternoon,
      duration: 3 * MINUTE,
      cost: 0.26,
      history: [{ at: lastOf(afternoon), outcome: "done", summary: "Posted in #platform", cost: 0.24 }],
    },
    {
      id: "weekly",
      name: "Weekly update",
      project: "Northwind",
      tone: "orange",
      prompt: "Draft the weekly update for Priya – what shipped, what needs her answer – and ask me before sending it.",
      cadence: "Every Friday at 16:00",
      runs: fridays,
      cost: 0.55,
      history: [{ at: lastOf(fridays), outcome: "needs", summary: "Draft waits for your OK", cost: 0.51 }],
    },
    {
      id: "evals",
      name: "Nightly evals",
      project: "Evalkit",
      tone: "teal",
      prompt: "Run the benchmark suite on the latest build and post the scores.",
      cadence: "Every night at 2:00",
      runs: nightly,
      paused: true,
      cost: 4.8,
      history: [{ at: lastOf(nightly), outcome: "done", summary: "Scores up 1.2 on average", cost: 5.1 }],
    },
    {
      id: "invoices",
      name: "Invoice reminders",
      project: "Internal",
      tone: "gray",
      prompt: "Remind clients whose invoices are more than 14 days late – politely, once.",
      cadence: "On the 1st of every month",
      runs: [firstOfMonth],
      cost: 0.3,
      history: [{ at: firstOfMonth - 31 * DAY, outcome: "failed", summary: "Stripe didn't answer – try again", cost: 0.02 }],
    },
  ];
};

const defaultLabels = {
  schedules: "Schedules",
  aroundNow: "Around now",
  now: "Now",
  runningNow: "Running now",
  next: "Next",
  nothingNext: "Nothing else in the next 8 hours",
  more: "Show all",
  less: "Show less",
  activity: "Agent activity",
  perTen: "actions / 10 min",
  perTenOne: "action / 10 min",
  paused: "Paused",
  pause: "Pause",
  resume: "Resume",
  runNow: "Run now",
  skip: "Skip",
  skipped: "Skipped",
  restore: "Restore",
  nextRuns: "Next runs",
  lastRuns: "Last runs",
  perRun: "per run",
  what: "What it does",
  done: "Done",
  needs: "Needs you",
  failed: "Failed",
  noRuns: "No runs yet",
  noSchedule: "Nothing open",
  noScheduleText: "Pick a schedule to see its next runs and how the last ones went.",
  empty: "No schedules yet",
  emptyText: "Ask your agent in the Thread to do something every day, week or month – it shows up here.",
  emptyAction: "Ask in Thread",
};

const TONES: Record<ScheduleTone, string> = {
  purple: "var(--ags-c-purple)",
  orange: "var(--ags-c-orange)",
  teal: "var(--ags-c-teal)",
  blue: "var(--ags-c-blue)",
  amber: "var(--ags-c-amber)",
  pink: "var(--ags-c-pink)",
  green: "var(--ags-c-green)",
  gray: "var(--ags-c-gray)",
};
const toneColor = (tone?: string) => (tone ? (TONES[tone as ScheduleTone] ?? tone) : TONES.gray);
const toneStyle = (tone?: string) => ({ "--ags-tone": toneColor(tone) }) as CSSProperties;

const clock = new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit", hour12: false });
const shortWeekday = new Intl.DateTimeFormat("en", { weekday: "short" });
const shortDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
const euro = new Intl.NumberFormat("en", { style: "currency", currency: "EUR" });
const euroCompact = new Intl.NumberFormat("en", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 1,
});

const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);
/** "Today 16:30", "Tomorrow 07:45", "Fri 16:00", "Jan 1 09:00" */
const whenLabel = (t: number, now: number) => {
  const days = Math.round((startOfDay(t) - startOfDay(now)) / DAY);
  const day =
    days === 0
      ? "Today"
      : days === 1
        ? "Tomorrow"
        : days === -1
          ? "Yesterday"
          : Math.abs(days) < 7
            ? shortWeekday.format(t)
            : shortDate.format(t);
  return `${day} ${clock.format(t)}`;
};
/** "in 12 min", "3 h ago", "in 2 days", "in a moment", "just now" */
const relative = (t: number, now: number) => {
  const minutes = Math.round((t - now) / MINUTE);
  const abs = Math.abs(minutes);
  const span =
    abs < 1 ? "now" : abs < 60 ? `${abs} min` : abs < 2880 ? `${Math.round(abs / 60)} h` : `${Math.round(abs / 1440)} days`;
  return abs < 1 ? (t > now ? "in a moment" : "just now") : minutes > 0 ? `in ${span}` : `${span} ago`;
};

const isTyping = (el: Element | null) =>
  !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);

const NO_SCHEDULES: Schedule[] = [];
const skipKey = (id: string, t: number) => `${id}@${t}`;

export function AgentSchedulesScreen({
  workspace = "Fieldwork",
  schedules,
  defaultSelected = "scan",
  onPause,
  onRunNow,
  onSkip,
  onSelect,
  labels: labelsProp,
  loading,
  empty = false,
  onNavigate,
  ...props
}: AgentSchedulesScreenProps) {
  const labels = useMemo(() => ({ ...defaultLabels, ...labelsProp }), [labelsProp]);
  const [sample] = useState(sampleSchedules);
  const source = empty && !loading ? NO_SCHEDULES : (schedules ?? sample);
  const [list, setList] = useState(source);
  // A new schedules prop (or the empty switch) replaces the list
  const [synced, setSynced] = useState(source);
  if (synced !== source) {
    setSynced(source);
    setList(source);
  }
  const [selected, setSelected] = useState(defaultSelected);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [status, setStatus] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLUListElement>(null);

  /* While a run is (about to be) running the line moves every frame; otherwise it catches up every 20 s */
  const live =
    !loading && list.some((s) => !s.paused && s.runs.some((t) => t > now - (s.duration ?? 0) && t < now + 3e4));
  useEffect(() => {
    if (loading) return;
    if (!live) {
      const timer = window.setInterval(() => setNow(Date.now()), 2e4);
      return () => window.clearInterval(timer);
    }
    let frame = 0;
    let last = 0;
    const tick = (time: number) => {
      if (time - last > 50) {
        last = time;
        setNow(Date.now());
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [live, loading]);

  const announce = (text: string) => {
    setStatus("");
    window.setTimeout(() => setStatus(text), 30);
  };

  const nextRun = (s: Schedule) =>
    s.paused ? undefined : s.runs.filter((t) => t > now && !skipped.includes(skipKey(s.id, t))).sort((a, b) => a - b)[0];
  const sorted = [...list].sort((a, b) => (nextRun(a) ?? Infinity) - (nextRun(b) ?? Infinity));
  const open = list.find((s) => s.id === selected) ?? null;

  const pause = (id: string, paused: boolean) => {
    const schedule = list.find((s) => s.id === id);
    if (!schedule) return;
    setList((all) => all.map((s) => (s.id === id ? { ...s, paused } : s)));
    announce(`${schedule.name}: ${paused ? labels.paused : labels.resume}`);
    onPause?.(id, paused);
  };
  const runNow = (id: string) => {
    const schedule = list.find((s) => s.id === id);
    if (!schedule) return;
    const t = Date.now();
    setList((all) => all.map((s) => (s.id === id ? { ...s, runs: [...s.runs, t], duration: s.duration ?? 8e3 } : s)));
    setNow(t);
    announce(`${schedule.name}: ${labels.runningNow}`);
    onRunNow?.(id);
  };
  const skip = (id: string, t: number) => {
    const key = skipKey(id, t);
    const was = skipped.includes(key);
    setSkipped((keys) => (was ? keys.filter((k) => k !== key) : [...keys, key]));
    onSkip?.(id, t, !was);
  };

  const workArea = useWorkArea({
    tabs: [
      {
        id: "schedule",
        title: (!loading && open?.name) || labels.schedules,
        icon: RepeatIcon,
        content: loading ? (
          <PanelSkeleton labels={labels} />
        ) : open ? (
          <SchedulePanel
            key={open.id}
            schedule={open}
            now={now}
            skipped={skipped}
            labels={labels}
            onPause={(paused) => pause(open.id, paused)}
            onRunNow={() => runNow(open.id)}
            onSkip={(t) => skip(open.id, t)}
          />
        ) : (
          <div className="ui-ags-panel ui-ags-panel--empty">
            <EmptyState bare title={labels.noSchedule} text={labels.noScheduleText} />
          </div>
        ),
      },
    ],
    defaultTabs: ["schedule"],
    newTab: false,
  });

  const select = (id: string) => {
    setSelected(id);
    workArea.show("schedule");
    onSelect?.(id);
  };

  const rows = () => [...(rowsRef.current?.querySelectorAll<HTMLElement>(".ui-ags-row__main") ?? [])];
  const step = (by: number) => {
    const all = rows();
    if (!all.length) return;
    const i = all.indexOf(document.activeElement as HTMLElement);
    (i < 0 ? (all.find((el) => el.dataset.id === selected) ?? all[0]) : all[Math.min(all.length - 1, Math.max(0, i + by))])?.focus();
  };

  /* J / K move between schedules while focus is on the page (not in a field) */
  const onWindowKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const active = document.activeElement;
    if ((active && active !== document.body && !rootRef.current?.contains(active)) || isTyping(active)) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === "j" || key === "k") {
      e.preventDefault();
      step(key === "j" ? 1 : -1);
    }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onWindowKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const onRowsKey = (e: ReactKeyboardEvent<HTMLUListElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    step(e.key === "ArrowDown" ? 1 : -1);
  };

  const active = list.filter((s) => !s.paused).length;

  return (
    <AgentShell
      active="Schedules"
      workspace={workspace}
      workArea={workArea}
      panelTitle="Schedule"
      panelWidth={{ default: 380, min: 300, max: 520 }}
      onNavigate={onNavigate}
      {...props}
    >
      <div ref={rootRef} className="ui-ags">
        <header className="ui-ags-head">
          <h1 className="ui-ags-title">{labels.schedules}</h1>
          {!loading && (
            <span className="ui-ags-num ui-ags-faint">
              {active} / {list.length}
            </span>
          )}
        </header>
        <div className="ui-ags-scroll">
          <div className="ui-ags-page">
            {loading ? (
              <PageSkeleton labels={labels} />
            ) : list.length === 0 ? (
              <EmptyState
                icon={Calendar03Icon}
                title={labels.empty}
                text={labels.emptyText}
                action={
                  <button type="button" className="ui-ags-btn" onClick={() => onNavigate?.("Thread")}>
                    <Icon icon={Message01Icon} size={14} />
                    {labels.emptyAction}
                  </button>
                }
              />
            ) : (
              <>
                <AroundNow schedules={list} now={now} skipped={skipped} labels={labels} onOpen={select} />
                <section className="ui-ags-section" aria-labelledby="ui-ags-list-h">
                  <h2 id="ui-ags-list-h" className="ui-ags-label">
                    {labels.schedules}
                  </h2>
                  <ul ref={rowsRef} className="ui-ags-rows" onKeyDown={onRowsKey}>
                    {sorted.map((s) => (
                      <ScheduleRow
                        key={s.id}
                        schedule={s}
                        next={nextRun(s)}
                        now={now}
                        labels={labels}
                        selected={s.id === selected}
                        onOpen={() => select(s.id)}
                        onPause={(paused) => pause(s.id, paused)}
                      />
                    ))}
                  </ul>
                </section>
              </>
            )}
          </div>
        </div>
        <p className="ui-ags-sr" role="status" aria-live="polite">
          {status}
        </p>
      </div>
    </AgentShell>
  );
}

/* ── Loading ───────────────────────────────────────────────────────────────────────────────────────────────────── */

const NAME_WIDTHS = [124, 96, 140, 112, 104, 120, 132];
const CADENCE_WIDTHS = [132, 176, 148, 160, 120, 104, 188];
const NEXT_WIDTHS = [112, 128, 104, 120, 136, 116, 100];

/** A skeleton bar inside a line of the given height */
function SkelLine({ h, w, small, className }: { h?: number; w: number | string; small?: boolean; className?: string }) {
  return (
    <span className={className ? `ui-ags-skel-line ${className}` : "ui-ags-skel-line"} style={h ? { height: h } : undefined}>
      <Skeleton width={w} height={small ? 8 : 10} />
    </span>
  );
}

function PageSkeleton({ labels }: { labels: SchedulesLabels }) {
  return (
    <>
      <section className="ui-ags-section" aria-labelledby="ui-ags-now-h">
        <h2 id="ui-ags-now-h" className="ui-ags-label">
          {labels.aroundNow}
        </h2>
        <Loading label={labels.aroundNow} className="ui-ags-card ui-ags-line">
          <div className="ui-ags-line__top ui-ags-skel-top">
            <span>{labels.activity}</span>
            <SkelLine className="ui-ags-skel-lh" w={88} small />
          </div>
          <div className="ui-ags-chart ui-ags-skel-chart" data-skel="">
            <Skeleton width="100%" height="100%" />
          </div>
          <SkelLine h={20} w={220} />
        </Loading>
      </section>
      <section className="ui-ags-section" aria-labelledby="ui-ags-list-h">
        <h2 id="ui-ags-list-h" className="ui-ags-label">
          {labels.schedules}
        </h2>
        <Loading label={labels.schedules} className="ui-ags-rows">
          {NAME_WIDTHS.map((w, i) => (
            <div key={i} className="ui-ags-row" data-skel="">
              <div className="ui-ags-row__main">
                <Skeleton width={8} height={8} radius={2} />
                <span className="ui-ags-row__text ui-ags-skel-text">
                  <SkelLine h={20} w={w} />
                  <SkelLine className="ui-ags-skel-cadence" w={CADENCE_WIDTHS[i]} />
                  <span className="ui-ags-row__nextline">
                    <SkelLine h={16} w={NEXT_WIDTHS[i]} small />
                  </span>
                </span>
                <span className="ui-ags-row__next ui-ags-skel-end">
                  <SkelLine h={20} w={NEXT_WIDTHS[i]} />
                </span>
                <span className="ui-ags-row__last">
                  <Skeleton width={40} height={18} radius={4} />
                </span>
                <span className="ui-ags-row__cost">
                  <SkelLine className="ui-ags-skel-end" h={20} w={32} small />
                </span>
              </div>
              <Skeleton width={30} height={18} radius={9} />
            </div>
          ))}
        </Loading>
      </section>
    </>
  );
}

function PanelSkeleton({ labels }: { labels: SchedulesLabels }) {
  return (
    <Loading label={labels.schedules} className="ui-ags-panel">
      <div className="ui-ags-panel__head" data-skel="">
        <Skeleton className="ui-ags-skel-mark" width={8} height={8} radius={2} />
        <span className="ui-ags-panel__titles">
          <span className="ui-ags-skel-line" style={{ height: 22 }}>
            <Skeleton width={136} height={12} />
          </span>
          <SkelLine h={16} w={184} small />
        </span>
      </div>
      <div className="ui-ags-panel__acts" data-skel="">
        <Skeleton width={92} height={28} radius={6} />
        <Skeleton width={72} height={28} radius={6} />
      </div>
      <section className="ui-ags-section" data-skel="">
        <h3 className="ui-ags-label">{labels.what}</h3>
        <span className="ui-ags-skel-prompt">
          <SkelLine h={20} w="96%" />
          <SkelLine h={20} w="72%" />
        </span>
      </section>
      <section className="ui-ags-section" data-skel="">
        <h3 className="ui-ags-label">{labels.nextRuns}</h3>
        <div className="ui-ags-card ui-ags-list">
          {[120, 104].map((w, i) => (
            <div key={i} className="ui-ags-skel-run">
              <Skeleton width={w} height={10} />
              <Skeleton width={56} height={8} />
            </div>
          ))}
        </div>
      </section>
      <section className="ui-ags-section" data-skel="">
        <h3 className="ui-ags-label">{labels.lastRuns}</h3>
        <div className="ui-ags-card ui-ags-history">
          {[188, 120, 168].map((w, i) => (
            <div key={i} className="ui-ags-skel-run ui-ags-skel-run--last">
              <span className="ui-ags-history__text">
                <SkelLine h={20} w={w} />
                <SkelLine h={16} w={[112, 96, 104][i]} small />
              </span>
              <Skeleton width={40} height={18} radius={4} />
            </div>
          ))}
        </div>
      </section>
    </Loading>
  );
}

/* ── Around now ────────────────────────────────────────────────────────────────────────────────────────────────── */

const BEHIND = 4 * HOUR;
const AHEAD = 8 * HOUR;
const BUCKET = 10 * MINUTE;

/** Agent actions per 10 minutes at time t: a gentle wave plus a bump for every run around t */
const activityAt = (t: number, schedules: Schedule[]) => {
  const n = t / BUCKET;
  let value = 1.3 + 0.45 * Math.sin(n * 0.7) + 0.25 * Math.sin(n * 1.9 + 1) + 0.12 * Math.sin(n * 4.3 + 2);
  for (const s of schedules)
    for (const run of s.runs) {
      const span = Math.max(s.duration ?? 0, 25 * MINUTE);
      if (t >= run && t <= run + span) value += (3 + Math.min(6, (s.cost ?? 0.3) * 1.6)) * Math.sin((Math.PI * (t - run)) / span);
    }
  return Math.max(0.2, value);
};

/** A smooth path through the points (Catmull-Rom as cubic Béziers) */
const smoothPath = (points: [number, number][]) =>
  points
    .map(([x, y], i) => {
      if (i === 0) return `M${x.toFixed(1)},${y.toFixed(1)}`;
      const [x0, y0] = points[Math.max(0, i - 2)];
      const [x1, y1] = points[i - 1];
      const [x3, y3] = points[Math.min(points.length - 1, i + 1)];
      const c1x = x1 + (x - x0) / 6;
      const c1y = y1 + (y - y0) / 6;
      const c2x = x - (x3 - x1) / 6;
      const c2y = y - (y3 - y1) / 6;
      return `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join("");

type RunState = "next" | "running" | "ran";

function AroundNow({
  schedules,
  now,
  skipped,
  labels,
  onOpen,
}: {
  schedules: Schedule[];
  now: number;
  skipped: string[];
  labels: SchedulesLabels;
  onOpen: (id: string) => void;
}) {
  const chartRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useLayoutEffect(() => {
    const el = chartRef.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const from = now - BEHIND;
  const to = now + AHEAD;
  const x = (t: number) => ((t - from) / (to - from)) * width;
  const marks = schedules
    .flatMap((s) =>
      s.runs
        .filter((t) => t >= from && t <= to && !skipped.includes(skipKey(s.id, t)) && !(s.paused && t > now))
        .map((t) => {
          const duration = s.duration ?? 0;
          const state: RunState = t > now ? "next" : now - t < duration ? "running" : "ran";
          return {
            s,
            t,
            state,
            failed: s.history?.some((h) => Math.abs(h.at - t) < MINUTE && h.outcome === "failed"),
            progress: state === "running" ? (now - t) / duration : +(state === "ran"),
          };
        }),
    )
    .sort((a, b) => a.t - b.t);
  const running = marks.filter((m) => m.state === "running");
  const upcoming = marks.find((m) => m.state === "next");

  const step = width < 520 ? BUCKET * 2 : BUCKET;
  const times: number[] = [];
  for (let t = Math.ceil(from / step) * step; t < now; t += step) times.push(t);
  /* A run that just started lifts the line's head; it settles again near the end */
  const lift = running.reduce(
    (sum, m) => sum + 5 * Math.min(1, (now - m.t) / 1500) * (1 - Math.max(0, (m.progress - 0.85) / 0.15)),
    0,
  );
  const values = [...times.map((t) => activityAt(t, schedules)), activityAt(now, schedules) + lift];
  const top = Math.max(8, ...values) * 1.15;
  const y = (v: number) => 114 - (v / top) * 76;
  const grid = [0.25, 0.5, 0.75].map((f) => 114 - f * 104);
  const points = [...times, now].map((t, i) => [x(t), y(values[i])] as [number, number]);
  const line = smoothPath(points);
  const head = points[points.length - 1];
  const area = `${line}L${head[0].toFixed(1)},114L${points[0][0].toFixed(1)},114Z`;
  const perTen = Math.round(values[values.length - 1]);
  const ticks: number[] = [];
  const every = width < 420 ? 4 : 2;
  const hour = new Date(from);
  hour.setMinutes(0, 0, 0);
  for (let t = hour.getTime() + HOUR; t < to; t += HOUR) if (new Date(t).getHours() % every === 0) ticks.push(t);
  const flip = head[0] + 190 > width && head[0] > width / 2;
  const chipWidth = Math.max(80, Math.min(220, flip ? head[0] - 14 : width - head[0] - 14));

  return (
    <section className="ui-ags-section" aria-labelledby="ui-ags-now-h">
      <h2 id="ui-ags-now-h" className="ui-ags-label">
        {labels.aroundNow}
      </h2>
      <div className="ui-ags-card ui-ags-line">
        <div className="ui-ags-line__top">
          <span>{labels.activity}</span>
          <span className="ui-ags-num">
            <b>{perTen}</b> {perTen === 1 ? labels.perTenOne : labels.perTen}
          </span>
        </div>
        <div ref={chartRef} className="ui-ags-chart">
          <svg width={width} height={136} viewBox={`0 0 ${width} 136`} aria-hidden="true">
            <defs>
              <linearGradient id="ui-ags-fade" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--ags-blue)" stopOpacity="0.14" />
                <stop offset="1" stopColor="var(--ags-blue)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {grid.map((g) => (
              <line key={g} className="ui-ags-chart__grid" x1="0" x2={width} y1={g} y2={g} />
            ))}
            <line className="ui-ags-chart__base" x1="0" x2={width} y1={114} y2={114} />
            {marks.map((m) => (
              <g
                key={`${m.s.id}@${m.t}`}
                className="ui-ags-marker"
                data-state={m.state}
                data-failed={m.failed || undefined}
                style={toneStyle(m.s.tone)}
              >
                <line x1={x(m.t)} x2={x(m.t)} y1={32} y2={114} />
                {m.state === "next" ? (
                  <circle cx={x(m.t)} cy={32} r="3" />
                ) : (
                  <rect x={x(m.t) - 2.5} y={29.5} width="5" height="5" rx="1" />
                )}
              </g>
            ))}
            <path className="ui-ags-chart__area" d={area} />
            <path className="ui-ags-chart__line" d={line} />
            <circle className="ui-ags-chart__glow" cx={head[0]} cy={head[1]} r="9" />
            <circle className="ui-ags-chart__head" cx={head[0]} cy={head[1]} r="3.5" />
            {ticks.map((t) => (
              <text key={t} className="ui-ags-tick" x={x(t)} y={132} textAnchor="middle">
                {clock.format(t)}
              </text>
            ))}
          </svg>
          {marks.map((m) => (
            <button
              key={`b${m.s.id}@${m.t}`}
              type="button"
              className="ui-ags-mark"
              style={{ left: x(m.t), top: 32 }}
              aria-label={`${m.s.name}, ${clock.format(m.t)}, ${
                m.state === "running"
                  ? `${labels.runningNow}, ${Math.round(m.progress * 100)}%`
                  : m.state === "ran"
                    ? m.failed
                      ? labels.failed
                      : labels.done
                    : relative(m.t, now)
              }`}
              title={`${m.s.name} · ${clock.format(m.t)}`}
              onClick={() => onOpen(m.s.id)}
            />
          ))}
          {running.length > 0 && (
            <span
              className="ui-ags-chip"
              data-flip={flip || undefined}
              style={{ left: head[0], top: Math.max(4, head[1] - 46), maxWidth: chipWidth }}
              aria-hidden="true"
            >
              <span className="ui-ags-live" />
              <span className="ui-ags-chip__name">{running[0].s.name}</span>
              <span className="ui-ags-num ui-ags-faint">{Math.round(running[0].progress * 100)}%</span>
            </span>
          )}
        </div>
        <p className="ui-ags-line__say" role="status">
          {running.length ? (
            <>
              <span className="ui-ags-live" aria-hidden="true" />
              <b>{labels.runningNow}:</b>
              <span className="ui-ags-line__name">{running.map((m) => m.s.name).join(", ")}</span>
              <span className="ui-ags-num ui-ags-faint">· {Math.round(running[0].progress * 100)}%</span>
            </>
          ) : upcoming ? (
            <>
              <b>{labels.next}:</b>
              <span className="ui-ags-line__name">{upcoming.s.name}</span>
              <span className="ui-ags-num ui-ags-faint">
                · {clock.format(upcoming.t)}, {relative(upcoming.t, now)}
              </span>
            </>
          ) : (
            <span className="ui-ags-faint">{labels.nothingNext}</span>
          )}
        </p>
      </div>
    </section>
  );
}

/* ── Rows ──────────────────────────────────────────────────────────────────────────────────────────────────────── */

function ScheduleRow({
  schedule: s,
  next,
  now,
  labels,
  selected,
  onOpen,
  onPause,
}: {
  schedule: Schedule;
  next: number | undefined;
  now: number;
  labels: SchedulesLabels;
  selected: boolean;
  onOpen: () => void;
  onPause: (paused: boolean) => void;
}) {
  const last = s.history?.[0];
  const outcome = last ? (last.outcome === "done" ? labels.done : last.outcome === "needs" ? labels.needs : labels.failed) : null;
  return (
    <li className="ui-ags-row" data-selected={selected || undefined} data-paused={s.paused || undefined} style={toneStyle(s.tone)}>
      <button
        type="button"
        className="ui-ags-row__main"
        data-id={s.id}
        aria-current={selected || undefined}
        aria-label={`${s.name}, ${s.cadence}, ${s.paused ? labels.paused : next ? `next ${whenLabel(next, now)}` : ""}${outcome ? `, last run ${outcome}` : ""}`}
        onClick={onOpen}
      >
        <span className="ui-ags-row__mark" aria-hidden="true" />
        <span className="ui-ags-row__text">
          <span className="ui-ags-row__name" dir="auto" title={s.name}>
            {s.name}
          </span>
          <span className="ui-ags-row__cadence" dir="auto" title={s.cadence}>
            {s.cadence}
          </span>
          <span className="ui-ags-row__nextline ui-ags-num" aria-hidden="true">
            {s.paused ? labels.paused : next ? `${whenLabel(next, now)} · ${relative(next, now)}` : ""}
          </span>
        </span>
        <span className="ui-ags-row__next ui-ags-num">
          {s.paused ? (
            <span className="ui-ags-faint">{labels.paused}</span>
          ) : next ? (
            <>
              <span>{whenLabel(next, now)}</span>
              <span className="ui-ags-faint ui-ags-row__rel">{relative(next, now)}</span>
            </>
          ) : null}
        </span>
        <span className="ui-ags-row__last">
          {outcome && last && (
            <span className="ui-ags-badge" data-outcome={last.outcome}>
              {outcome}
            </span>
          )}
        </span>
        <span className="ui-ags-row__cost ui-ags-num" title={s.cost == null ? undefined : euro.format(s.cost)}>
          {s.cost == null ? "" : s.cost >= 1e3 ? euroCompact.format(s.cost) : euro.format(s.cost)}
        </span>
      </button>
      <Switch on={!s.paused} label={`${s.name}: ${s.paused ? labels.resume : labels.pause}`} onChange={(on) => onPause(!on)} />
    </li>
  );
}

function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className="ui-ags-switch" onClick={() => onChange(!on)}>
      <span className="ui-ags-switch__knob" aria-hidden="true" />
    </button>
  );
}

/* ── Work area panel ───────────────────────────────────────────────────────────────────────────────────────────── */

function SchedulePanel({
  schedule: s,
  now,
  skipped,
  labels,
  onPause,
  onRunNow,
  onSkip,
}: {
  schedule: Schedule;
  now: number;
  skipped: string[];
  labels: SchedulesLabels;
  onPause: (paused: boolean) => void;
  onRunNow: () => void;
  onSkip: (t: number) => void;
}) {
  const upcoming = s.runs
    .filter((t) => t > now)
    .sort((a, b) => a - b)
    .slice(0, 5);
  const history = (s.history ?? []).slice(0, 5);
  const running = s.runs.some((t) => t <= now && now - t < (s.duration ?? 0));
  return (
    <div className="ui-ags-panel" style={toneStyle(s.tone)} aria-label={s.name}>
      <div className="ui-ags-panel__head">
        <span className="ui-ags-row__mark" aria-hidden="true" />
        <span className="ui-ags-panel__titles">
          <h2 className="ui-ags-panel__title" dir="auto">
            {s.name}
          </h2>
          <span className="ui-ags-panel__sub" dir="auto">
            <Icon icon={RepeatIcon} size={12} />
            {s.cadence}
            {s.project ? ` · ${s.project}` : ""}
          </span>
        </span>
      </div>
      <div className="ui-ags-panel__acts">
        <button type="button" className="ui-ags-btn ui-ags-btn--dark" disabled={running} onClick={onRunNow}>
          <Icon icon={PlayIcon} size={14} />
          <span>{running ? labels.runningNow : labels.runNow}</span>
        </button>
        <button type="button" className="ui-ags-btn" onClick={() => onPause(!s.paused)}>
          <Icon icon={s.paused ? PlayIcon : PauseIcon} size={14} />
          <span>{s.paused ? labels.resume : labels.pause}</span>
        </button>
        {s.cost != null && (
          <span className="ui-ags-faint ui-ags-num ui-ags-panel__cost">
            {euro.format(s.cost)} {labels.perRun}
          </span>
        )}
      </div>
      {s.prompt && (
        <section className="ui-ags-section" aria-label={labels.what}>
          <h3 className="ui-ags-label">{labels.what}</h3>
          <Prompt text={s.prompt} labels={labels} />
        </section>
      )}
      <section className="ui-ags-section" aria-label={labels.nextRuns}>
        <h3 className="ui-ags-label">{labels.nextRuns}</h3>
        {s.paused ? (
          <p className="ui-ags-note">{labels.paused}</p>
        ) : upcoming.length ? (
          <ul className="ui-ags-card ui-ags-list">
            {upcoming.map((t) => {
              const off = skipped.includes(skipKey(s.id, t));
              return (
                <li key={t} data-skipped={off || undefined}>
                  <span className="ui-ags-list__when ui-ags-num">{whenLabel(t, now)}</span>
                  <span className="ui-ags-faint ui-ags-num">{off ? labels.skipped : relative(t, now)}</span>
                  <button
                    type="button"
                    className="ui-ags-link"
                    aria-label={`${off ? labels.restore : labels.skip}: ${whenLabel(t, now)}`}
                    onClick={() => onSkip(t)}
                  >
                    {off ? (
                      <>
                        <Icon icon={ArrowTurnBackwardIcon} size={12} />
                        {labels.restore}
                      </>
                    ) : (
                      labels.skip
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="ui-ags-note">{labels.noRuns}</p>
        )}
      </section>
      <section className="ui-ags-section" aria-label={labels.lastRuns}>
        <h3 className="ui-ags-label">{labels.lastRuns}</h3>
        {history.length ? (
          <ul className="ui-ags-card ui-ags-history">
            {history.map((h) => (
              <li key={h.at}>
                <span className="ui-ags-history__text">
                  <span className="ui-ags-history__summary" dir="auto" title={h.summary}>
                    {h.summary}
                  </span>
                  <span className="ui-ags-faint ui-ags-num">
                    {whenLabel(h.at, now)}
                    {h.cost == null ? "" : ` · ${euro.format(h.cost)}`}
                  </span>
                </span>
                <span className="ui-ags-badge" data-outcome={h.outcome}>
                  {h.outcome === "done" ? labels.done : h.outcome === "needs" ? labels.needs : labels.failed}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ui-ags-note">{labels.noRuns}</p>
        )}
      </section>
    </div>
  );
}

/** The prompt, clamped to six lines with Show all / Show less when it's longer */
function Prompt({ text, labels }: { text: string; labels: SchedulesLabels }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const ref = useRef<HTMLQuoteElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) setLong(el.scrollHeight > el.clientHeight + 1);
  }, [text]);
  return (
    <div className="ui-ags-prompt-wrap">
      <blockquote ref={ref} className="ui-ags-prompt" data-open={open || undefined} dir="auto">
        {text}
      </blockquote>
      {(long || open) && (
        <button type="button" className="ui-ags-link" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? labels.less : labels.more}
        </button>
      )}
    </div>
  );
}
