/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  AnalyticsIcon,
  EmptyState,
  Icon,
  Loading,
  Skeleton,
  rovingKey,
  useWorkArea,
  type AppShellProps,
  type HugeIcon,
} from "../app-shell";
import { ArrowRight01Icon, Folder01Icon } from "../app-shell/icons";
import { AgentShell } from "../agent-activity/agent-layout";
import { Add01Icon, Alert02Icon, ChartIncreaseIcon, CpuIcon } from "./icons";

/*
 * Agent / Usage – what the agent spent this month. A card with the month's total (digits roll when it changes), the
 * budget and where this pace ends up, a cumulative chart with a dashed forecast (hover, or focus and ←/→/Home/End,
 * shows a day; Escape hides it) and four stats. "Where it went" splits the month by project or by model (a tablist);
 * a row opens it in the work area: its total, share and change on last month, a bar per day and what cost the most.
 * "Worth a look" lists spikes, jumps and budgets running out. A new run (`latest`) flashes "+€0.42 · task" for 2.6 s.
 */

export type UsageTone = "purple" | "orange" | "teal" | "blue" | "amber" | "pink" | "green" | "gray";

export type UsageGroup = {
  id: string;
  name: string;
  /** Spent this month */
  amount: number;
  /** Spent last month – for the change */
  last?: number;
  /** A tone name or any CSS colour (default gray) */
  tone?: UsageTone | (string & {});
  /** Spend per day so far */
  days?: number[];
  /** What cost the most */
  tasks?: { title: string; runs: number; cost: number }[];
};

export type UsageNote = {
  id: string;
  kind: "spike" | "jump" | "budget";
  text: string;
  detail?: string;
  badge?: string;
};

/** A run that just finished – flashes next to the total */
export type UsageRun = { id: string; task: string; cost: number };

export type UsageStats = { tasks?: number; runs?: number; tokens?: number };

export type AgentUsageLabels = typeof defaultLabels;

export type AgentUsageView = "projects" | "models";

export type AgentUsageScreenProps = Omit<AppShellProps, "children" | "onNavigate" | "workspace" | "active" | "projects"> & {
  /** Workspace name (default "Fieldwork") */
  workspace?: string;
  /** Spend per day so far this month */
  days?: number[];
  daysInMonth?: number;
  /** Monthly budget (0 or undefined: none) */
  budget?: number;
  /** ISO currency (default "EUR") */
  currency?: string;
  projects?: UsageGroup[];
  models?: UsageGroup[];
  notes?: UsageNote[];
  stats?: UsageStats;
  /** The newest run – a new id flashes it */
  latest?: UsageRun | null;
  defaultView?: AgentUsageView;
  /** Project or model open in the work area at the start (default "northwind") */
  defaultSelected?: string | null;
  /** Open on a note – without it the button navigates to "Runs" */
  onOpenNote?: (note: UsageNote) => void;
  onSelect?: (view: AgentUsageView, id: string) => void;
  labels?: Partial<AgentUsageLabels>;
  /** Skeleton cards and panel */
  loading?: boolean;
  /** Nothing spent yet */
  empty?: boolean;
  /** Called with a sidebar label, "Tasks" or "Runs" */
  onNavigate?: (label: string) => void;
};

/** A month of made-up daily spend that adds up to `total`, with weekends lower and an optional spike */
function spread(total: number, length: number, seed: number, spike?: number) {
  const raw = Array.from(
    { length },
    (_, t) =>
      1 +
      0.45 * Math.sin(t * 1.7 + seed) +
      0.25 * Math.cos(t * 0.6 + seed * 2) +
      (t === spike ? 2.4 : 0) -
      (t % 7 === 5 || t % 7 === 6 ? 0.55 : 0),
  );
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((v) => Math.round(((v * total) / sum) * 100) / 100);
}

const SO_FAR = 19;

/** Upstream's sample projects */
export const sampleProjects: UsageGroup[] = [
  {
    id: "northwind",
    name: "Northwind",
    amount: 118.4,
    last: 96.2,
    tone: "orange",
    days: spread(118.4, SO_FAR, 1, 17),
    tasks: [
      { title: "Competitor scan", runs: 6, cost: 31.2 },
      { title: "Ingest pipeline", runs: 41, cost: 27.8 },
      { title: "Client dashboard", runs: 18, cost: 22.6 },
      { title: "Weekly update", runs: 3, cost: 4.1 },
    ],
  },
  {
    id: "platform",
    name: "Platform",
    amount: 82.1,
    last: 88,
    tone: "purple",
    days: spread(82.1, SO_FAR, 2),
    tasks: [
      { title: "Billing webhooks", runs: 52, cost: 29.4 },
      { title: "API migration", runs: 23, cost: 24.9 },
      { title: "Support triage", runs: 118, cost: 15.3 },
    ],
  },
  {
    id: "evalkit",
    name: "Evalkit",
    amount: 46.3,
    last: 22.9,
    tone: "teal",
    days: spread(46.3, SO_FAR, 3),
    tasks: [
      { title: "Benchmark suite", runs: 9, cost: 30.7 },
      { title: "Launch post", runs: 4, cost: 6.2 },
    ],
  },
  {
    id: "internal",
    name: "Internal",
    amount: 23.6,
    last: 30.1,
    tone: "gray",
    days: spread(23.6, SO_FAR, 4),
    tasks: [{ title: "Expense reports", runs: 12, cost: 9.8 }],
  },
];

/** Upstream's sample models */
export const sampleModels: UsageGroup[] = [
  {
    id: "opus",
    name: "Claude Opus 5.5",
    amount: 141.2,
    last: 112.4,
    tone: "purple",
    days: spread(141.2, SO_FAR, 5, 17),
    tasks: [
      { title: "Competitor scan", runs: 6, cost: 29.9 },
      { title: "Benchmark suite", runs: 9, cost: 27.1 },
    ],
  },
  {
    id: "sonnet",
    name: "Claude Sonnet 5.5",
    amount: 96.8,
    last: 98.7,
    tone: "blue",
    days: spread(96.8, SO_FAR, 6),
    tasks: [
      { title: "Ingest pipeline", runs: 41, cost: 24.3 },
      { title: "Billing webhooks", runs: 52, cost: 22.8 },
    ],
  },
  {
    id: "haiku",
    name: "Claude Haiku 5.5",
    amount: 18.9,
    last: 17.2,
    tone: "teal",
    days: spread(18.9, SO_FAR, 7),
    tasks: [{ title: "Support triage", runs: 118, cost: 11.6 }],
  },
  {
    id: "embed",
    name: "Embeddings",
    amount: 13.5,
    last: 8.9,
    tone: "amber",
    days: spread(13.5, SO_FAR, 8),
    tasks: [{ title: "Ingest pipeline", runs: 41, cost: 8.2 }],
  },
];

/** The month's spend per day: the projects added up */
export const sampleDays = Array.from(
  { length: SO_FAR },
  (_, t) => Math.round(sampleProjects.reduce((sum, p) => sum + (p.days?.[t] ?? 0), 0) * 100) / 100,
);

export const sampleNotes: UsageNote[] = [
  {
    id: "scan",
    kind: "spike",
    text: "Competitor scan cost €18.40 yesterday",
    detail: "4× what it usually costs – it read 212 pages instead of 40",
    badge: "4×",
  },
  {
    id: "evalkit",
    kind: "jump",
    text: "Evalkit is up 102% on October",
    detail: "Its evals moved to Claude Opus 5.5 on Nov 12",
    badge: "+102%",
  },
  {
    id: "northwind",
    kind: "budget",
    text: "Northwind has used 85% of its €140",
    detail: "At this pace it reaches it around Nov 23",
    badge: "85%",
  },
];

export const sampleStats: UsageStats = { tasks: 186, runs: 1284, tokens: 482e5 };

const defaultLabels = {
  usage: "Usage",
  month: "November",
  monthShort: "Nov",
  spent: "Spent in",
  of: "of",
  budget: "budget",
  onTrack: "On track for {amount} by {date}",
  over: "Passes the {budget} budget around {date}",
  overNow: "{amount} over the budget",
  tasks: "Tasks",
  runs: "Runs",
  perTask: "Per task",
  tokens: "Tokens",
  whereItWent: "Where it went",
  projects: "Projects",
  models: "Models",
  worthALook: "Worth a look",
  open: "Open",
  share: "of {month}",
  vsLast: "vs last month",
  dayByDay: "Day by day",
  biggest: "What cost the most",
  runsN: "{n} runs",
  runOne: "1 run",
  noGroup: "Nothing open",
  noGroupText: "Pick a project or a model to see its month day by day.",
  nothing: "Nothing spent yet",
  nothingText: "What your agent spends shows up here as soon as it runs.",
  nothingAction: "Start a task",
  chart: "Spend this month, day by day",
};

const noLabels: Partial<AgentUsageLabels> = {};
const tones: Record<string, string> = {
  purple: "var(--agu-c-purple)",
  orange: "var(--agu-c-orange)",
  teal: "var(--agu-c-teal)",
  blue: "var(--agu-c-blue)",
  amber: "var(--agu-c-amber)",
  pink: "var(--agu-c-pink)",
  green: "var(--agu-c-green)",
  gray: "var(--agu-c-gray)",
};
const toneOf = (tone?: string) => (tone ? (tones[tone] ?? tone) : tones.gray);
const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
const numFmt = new Intl.NumberFormat("en");
const compactFmt = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const compactWhole = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 0 });
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** "↑23%", "↓7%", or "↑12×" once the change reaches 1000% */
function change(now: number, before: number) {
  const pct = Math.round(((now - before) / before) * 100);
  if (Math.abs(pct) >= 1e3) return `↑${compactWhole.format(Math.round(now / before))}×`;
  return `${pct > 0 ? "↑" : pct < 0 ? "↓" : ""}${Math.abs(pct)}%`;
}

const noDays: number[] = [];
const noGroups: UsageGroup[] = [];
const noNotes: UsageNote[] = [];

export function AgentUsageScreen({
  workspace = "Fieldwork",
  days = sampleDays,
  daysInMonth = 30,
  budget = 500,
  currency = "EUR",
  projects = sampleProjects,
  models = sampleModels,
  notes = sampleNotes,
  stats = sampleStats,
  latest = null,
  defaultView = "projects",
  defaultSelected = "northwind",
  onOpenNote,
  onSelect,
  labels = noLabels,
  loading,
  empty = false,
  onNavigate,
  ...props
}: AgentUsageScreenProps) {
  const L = useMemo(() => ({ ...defaultLabels, ...labels }), [labels]);
  const isEmpty = empty && !loading;
  const dayList = isEmpty ? noDays : days;
  const projectList = isEmpty ? noGroups : projects;
  const modelList = isEmpty ? noGroups : models;
  const noteList = isEmpty ? noNotes : notes;
  const run = isEmpty ? null : latest;
  const money = useMemo(() => new Intl.NumberFormat("en", { style: "currency", currency }), [currency]);
  const moneyRound = useMemo(
    () => new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }),
    [currency],
  );
  const [view, setView] = useState<AgentUsageView>(defaultView);
  const [selected, setSelected] = useState(defaultSelected);
  const list = view === "projects" ? projectList : modelList;
  const group = [...projectList, ...modelList].find((g) => g.id === selected) ?? null;
  const total = sum(dayList);

  const work = useWorkArea({
    tabs: [
      {
        id: "group",
        title: group && !loading ? group.name : L.whereItWent,
        icon: modelList.some((m) => m.id === group?.id) ? CpuIcon : Folder01Icon,
        content:
          loading && selected ? (
            <PanelSkeleton labels={L} />
          ) : group ? (
            <GroupPanel key={group.id} group={group} total={total} daysInMonth={daysInMonth} money={money} labels={L} />
          ) : (
            <div className="ui-agu-panel ui-agu-panel--empty">
              <EmptyState bare title={L.noGroup} text={L.noGroupText} />
            </div>
          ),
      },
    ],
    defaultTabs: ["group"],
    newTab: false,
  });

  const open = (id: string) => {
    setSelected(id);
    work.show("group");
    onSelect?.(view, id);
  };

  return (
    <AgentShell
      active="Usage"
      workspace={workspace}
      workArea={work}
      panelTitle="Details"
      panelWidth={{ default: 380, min: 300, max: 520 }}
      onNavigate={onNavigate}
      {...props}
    >
      <div className="ui-agu">
        <header className="ui-agu-head">
          <h1 className="ui-agu-title">{L.usage}</h1>
          <span className="ui-agu-head__month">{L.month}</span>
        </header>
        <div className="ui-agu-scroll">
          <div className="ui-agu-page">
            {loading ? (
              <SpendSkeleton labels={L} />
            ) : dayList.length === 0 ? (
              <EmptyState
                icon={AnalyticsIcon}
                title={L.nothing}
                text={L.nothingText}
                action={
                  <button type="button" className="ui-agu-btn ui-agu-btn--icon" onClick={() => onNavigate?.("Tasks")}>
                    <Icon icon={Add01Icon} size={14} />
                    {L.nothingAction}
                  </button>
                }
              />
            ) : (
              <SpendCard
                days={dayList}
                daysInMonth={daysInMonth}
                budget={budget}
                stats={stats}
                latest={run}
                money={money}
                moneyRound={moneyRound}
                labels={L}
              />
            )}
            {(loading || list.length > 0) && (
              <WhereItWent
                view={view}
                list={list}
                selected={selected}
                money={money}
                labels={L}
                loading={loading}
                onView={setView}
                onOpen={open}
              />
            )}
            {(loading || noteList.length > 0) && (
              <WorthALook
                notes={noteList}
                labels={L}
                loading={loading}
                onOpen={(note) => (onOpenNote ? onOpenNote(note) : onNavigate?.("Runs"))}
              />
            )}
          </div>
        </div>
      </div>
    </AgentShell>
  );
}

/* ── Rolling numbers ───────────────────────────────────────────────────────────────────────────────────────────── */

type Direction = "up" | "down";

/** One character: a digit rolls in (and the old one out) when it changes */
function RollChar({ c, dir }: { c: string; dir: Direction }) {
  const [roll, setRoll] = useState<{ now: string; was: string | null; turn: number; dir: Direction }>({
    now: c,
    was: null,
    turn: 0,
    dir,
  });
  if (roll.now !== c) setRoll({ now: c, was: roll.now, turn: roll.turn + 1, dir });
  if (!/\d/.test(c) && !/\d/.test(roll.was ?? "")) return <span className="ui-agu-roll__sep">{c}</span>;
  return (
    <span className="ui-agu-roll__c" data-dir={roll.dir}>
      <span key={`in${roll.turn}`} className="ui-agu-roll__n" data-in={roll.turn > 0 || undefined}>
        {roll.now}
      </span>
      {roll.was !== null && (
        <span key={`out${roll.turn}`} className="ui-agu-roll__n ui-agu-roll__n--out">
          {roll.was}
        </span>
      )}
    </span>
  );
}

/** A number whose digits roll up (it grew) or down (it shrank); the text is read once by screen readers */
function Roll({ text, n }: { text: string; n: number }) {
  /* Upstream compares with the previous value in a ref read during render; state keeps the same direction */
  const [last, setLast] = useState(n);
  const [dir, setDir] = useState<Direction>("up");
  if (last !== n) {
    setLast(n);
    setDir(n >= last ? "up" : "down");
  }
  const chars = Array.from(text);
  return (
    <span className="ui-agu-roll">
      <span className="ui-agu-roll__sr">{text}</span>
      <span className="ui-agu-roll__track" aria-hidden="true">
        {chars.map((c, i) => (
          <RollChar key={chars.length - i} c={c} dir={dir} />
        ))}
      </span>
    </span>
  );
}

/** "{amount} over the budget" with nodes in place of the {keys} */
function fillNodes(text: string, values: Record<string, ReactNode>) {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1];
    return <Fragment key={i}>{key && key in values ? values[key] : part}</Fragment>;
  });
}

/* ── Spent this month ──────────────────────────────────────────────────────────────────────────────────────────── */

function SpendCard({
  days,
  daysInMonth,
  budget,
  stats,
  latest,
  money,
  moneyRound,
  labels,
}: {
  days: number[];
  daysInMonth: number;
  budget?: number;
  stats: UsageStats;
  latest: UsageRun | null;
  money: Intl.NumberFormat;
  moneyRound: Intl.NumberFormat;
  labels: AgentUsageLabels;
}) {
  const spent = sum(days);
  const perDay = spent / (days.length || 1);
  const projected = spent + perDay * (daysInMonth - (days.length || 1));
  const passDay = budget && projected > budget ? Math.min(daysInMonth, Math.ceil(budget / perDay)) : null;
  const pct = budget ? Math.round((spent / budget) * 100) : null;

  /* A new run flashes for 2.6 s; the run there at the start doesn't */
  const [flash, setFlash] = useState<UsageRun | null>(null);
  const [seen, setSeen] = useState(latest?.id);
  if (latest && latest.id !== seen) {
    setSeen(latest.id);
    setFlash(latest);
  }
  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 2600);
    return () => window.clearTimeout(id);
  }, [flash]);

  const line =
    budget && spent > budget
      ? fillNodes(labels.overNow, { amount: <Roll text={moneyRound.format(spent - budget)} n={spent - budget} /> })
      : passDay
        ? fillNodes(labels.over, { budget: moneyRound.format(budget ?? 0), date: `${labels.monthShort} ${passDay}` })
        : fillNodes(labels.onTrack, {
            amount: <Roll text={moneyRound.format(projected)} n={projected} />,
            date: `${labels.monthShort} ${daysInMonth}`,
          });
  const warn = !!passDay || (!!budget && spent > budget);

  return (
    <section className="ui-agu-card ui-agu-spend" aria-labelledby="ui-agu-spent">
      <div className="ui-agu-spend__top">
        <div className="ui-agu-spend__sum">
          <h2 id="ui-agu-spent" className="ui-agu-label">
            {labels.spent} {labels.month}
          </h2>
          <p className="ui-agu-spend__amount">
            <span className="ui-agu-num ui-agu-spend__value">
              <Roll text={money.format(spent)} n={spent} />
            </span>
            {budget ? (
              <span className="ui-agu-spend__budget">
                {labels.of} {moneyRound.format(budget)}{" "}
                <span className="ui-agu-faint ui-agu-num">
                  {"· "}
                  <Roll text={`${pct}%`} n={pct ?? 0} />
                </span>
              </span>
            ) : null}
            {flash && (
              <span key={flash.id} className="ui-agu-flash" role="status">
                <span className="ui-agu-num">
                  {"+"}
                  {money.format(flash.cost)}
                </span>
                <span className="ui-agu-flash__task">
                  {"· "}
                  {flash.task}
                </span>
              </span>
            )}
          </p>
          <p className="ui-agu-spend__line" data-warn={warn || undefined}>
            {warn && <Icon icon={Alert02Icon} size={13} />}
            <span>{line}</span>
          </p>
        </div>
      </div>
      <SpendChart
        days={days}
        daysInMonth={daysInMonth}
        budget={budget}
        projected={projected}
        money={money}
        moneyRound={moneyRound}
        labels={labels}
      />
      <dl className="ui-agu-stats">
        {stats.tasks != null && (
          <div>
            <dt>{labels.tasks}</dt>
            <dd className="ui-agu-num">
              <Roll text={numFmt.format(stats.tasks)} n={stats.tasks} />
            </dd>
          </div>
        )}
        {stats.runs != null && (
          <div>
            <dt>{labels.runs}</dt>
            <dd className="ui-agu-num">
              <Roll text={numFmt.format(stats.runs)} n={stats.runs} />
            </dd>
          </div>
        )}
        {stats.tasks ? (
          <div>
            <dt>{labels.perTask}</dt>
            <dd className="ui-agu-num">
              <Roll text={money.format(spent / stats.tasks)} n={spent / stats.tasks} />
            </dd>
          </div>
        ) : null}
        {stats.tokens != null && (
          <div>
            <dt>{labels.tokens}</dt>
            <dd className="ui-agu-num">
              <Roll text={compactFmt.format(stats.tokens)} n={stats.tokens} />
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

/** Spend so far (cumulative), the budget line, a dashed forecast to the month's end, and a day on hover or keys */
function SpendChart({
  days,
  daysInMonth,
  budget,
  projected,
  money,
  moneyRound,
  labels,
}: {
  days: number[];
  daysInMonth: number;
  budget?: number;
  projected: number;
  money: Intl.NumberFormat;
  moneyRound: Intl.NumberFormat;
  labels: AgentUsageLabels;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (w: number) => setWidth(w);
    measure(el.clientWidth);
    const observer = new ResizeObserver(([entry]) => measure(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const [at, setAt] = useState<number | null>(null);

  const cumulative = days.reduce<number[]>((acc, d) => [...acc, (acc[acc.length - 1] ?? 0) + d], []);
  const top = Math.max(budget ?? 0, projected, cumulative[cumulative.length - 1] ?? 0) * 1.08 || 1;
  const x = (i: number) => (daysInMonth <= 1 ? 0 : (i / (daysInMonth - 1)) * (width - 2) + 1);
  const y = (v: number) => 18 + (1 - v / top) * 128;
  const last = cumulative.length - 1;
  const line = cumulative.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const area = `${line}L${x(last).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`;
  const forecast = `M${x(last).toFixed(1)},${y(cumulative[last]).toFixed(1)}L${x(daysInMonth - 1).toFixed(1)},${y(projected).toFixed(1)}`;
  const ticks =
    width < 420
      ? [1, Math.round(daysInMonth / 2), daysInMonth]
      : [1, Math.round(daysInMonth / 4), Math.round(daysInMonth / 2), Math.round((daysInMonth * 3) / 4), daysInMonth];

  const pick = (e: ReactPointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * (daysInMonth - 1));
    setAt(Math.max(0, Math.min(last, i)));
  };
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = ({ ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[e.key];
    if (step) {
      e.preventDefault();
      setAt((a) => Math.max(0, Math.min(last, (a ?? last) + step)));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setAt(e.key === "Home" ? 0 : last);
    } else if (e.key === "Escape") setAt(null);
  };
  const flip = at != null && x(at) > width - 170;
  const tipLeft = at == null ? 0 : x(at) + (flip ? -12 : 12);
  const tipTop = at == null ? 0 : Math.min(Math.max(y(cumulative[at]), 34), 112);

  return (
    <div
      ref={ref}
      className="ui-agu-chart"
      role="img"
      tabIndex={0}
      aria-label={`${labels.chart}: ${money.format(cumulative[last] ?? 0)} by ${labels.monthShort} ${days.length}${budget ? `, budget ${moneyRound.format(budget)}` : ""}, ${moneyRound.format(projected)} by ${labels.monthShort} ${daysInMonth} at this pace`}
      onKeyDown={onKeyDown}
      onBlur={() => setAt(null)}
    >
      <svg width={width} height={168} viewBox={`0 0 ${width} 168`} aria-hidden="true">
        <defs>
          <linearGradient id="ui-agu-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--agu-line)" stopOpacity="0.16" />
            <stop offset="1" stopColor="var(--agu-line)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line className="ui-agu-chart__base" x1="0" x2={width} y1={y(0)} y2={y(0)} />
        {budget ? (
          <g className="ui-agu-chart__budget">
            <line x1="0" x2={width} y1={y(budget)} y2={y(budget)} />
            <text x={width - 2} y={y(budget) - 6} textAnchor="end">
              {labels.budget[0].toUpperCase() + labels.budget.slice(1)} {moneyRound.format(budget)}
            </text>
          </g>
        ) : null}
        <path className="ui-agu-chart__area" d={area} />
        <path className="ui-agu-chart__forecast" d={forecast} />
        <path className="ui-agu-chart__line" d={line} pathLength={1} />
        <circle className="ui-agu-chart__pulse" cx={x(last)} cy={y(cumulative[last])} r="4" />
        <circle className="ui-agu-chart__today" cx={x(last)} cy={y(cumulative[last])} r="3.5" />
        {ticks.map((day) => (
          <text
            key={day}
            className="ui-agu-chart__tick"
            x={x(day - 1)}
            y={164}
            textAnchor={day === 1 ? "start" : day === daysInMonth ? "end" : "middle"}
          >
            {labels.monthShort} {day}
          </text>
        ))}
        {at != null && (
          <g className="ui-agu-chart__cursor">
            <line x1={x(at)} x2={x(at)} y1={12} y2={y(0)} />
            <circle cx={x(at)} cy={y(cumulative[at])} r="3.5" />
          </g>
        )}
        <rect
          x="0"
          y="0"
          width={width}
          height={146}
          fill="transparent"
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={() => setAt(null)}
        />
      </svg>
      {at != null && (
        <div className="ui-agu-tip" data-flip={flip || undefined} style={{ left: tipLeft, top: tipTop }} role="status">
          <b>
            {labels.monthShort} {at + 1}
          </b>
          <span className="ui-agu-num">{money.format(days[at])} that day</span>
          <span className="ui-agu-num ui-agu-faint">{money.format(cumulative[at])} so far</span>
        </div>
      )}
    </div>
  );
}

/* ── Where it went ─────────────────────────────────────────────────────────────────────────────────────────────── */

const VIEWS: AgentUsageView[] = ["projects", "models"];

function WhereItWent({
  view,
  list,
  selected,
  money,
  labels,
  loading,
  onView,
  onOpen,
}: {
  view: AgentUsageView;
  list: UsageGroup[];
  selected: string | null;
  money: Intl.NumberFormat;
  labels: AgentUsageLabels;
  loading?: boolean;
  onView: (view: AgentUsageView) => void;
  onOpen: (id: string) => void;
}) {
  const total = sum(list.map((g) => g.amount)) || 1;
  const most = Math.max(...list.map((g) => g.amount)) || 1;
  const compactMoney = new Intl.NumberFormat("en", {
    style: "currency",
    currency: money.resolvedOptions().currency,
    notation: "compact",
    maximumFractionDigits: 2,
  });
  const amount = (v: number) => (v >= 1e5 ? compactMoney.format(v) : money.format(v));
  const sorted = [...list].sort((a, b) => b.amount - a.amount);
  return (
    <section className="ui-agu-section" aria-labelledby="ui-agu-where">
      <div className="ui-agu-section__head">
        <h2 id="ui-agu-where" className="ui-agu-label">
          {labels.whereItWent}
        </h2>
        <div
          className="ui-agu-seg"
          role="tablist"
          aria-label={labels.whereItWent}
          onKeyDown={(e) => rovingKey(e, VIEWS, view, onView)}
        >
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              tabIndex={view === v ? 0 : -1}
              onClick={() => onView(v)}
            >
              {v === "projects" ? labels.projects : labels.models}
            </button>
          ))}
        </div>
      </div>
      {loading ? (
        <Loading label={labels.whereItWent}>
          <ul className="ui-agu-card ui-agu-groups">
            {[96, 72, 84, 64].map((w, i) => (
              <li key={i}>
                <div className="ui-agu-group" data-skel="">
                  <Skeleton width={8} height={8} radius={2} />
                  <span className="ui-agu-group__name">
                    <Skeleton width={w} height={10} />
                  </span>
                  <span className="ui-agu-group__bar" />
                  <span className="ui-agu-group__amount ui-agu-skel-end">
                    <Skeleton width={[60, 52, 56, 48][i]} height={10} />
                  </span>
                  <span className="ui-agu-group__share ui-agu-skel-end">
                    <Skeleton width={24} height={8} />
                  </span>
                  <span className="ui-agu-group__change ui-agu-skel-end">
                    <Skeleton width={32} height={8} />
                  </span>
                  <span className="ui-agu-group__chev">
                    <Icon icon={ArrowRight01Icon} size={12} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Loading>
      ) : (
        <ul className="ui-agu-card ui-agu-groups" role="tabpanel">
          {sorted.map((g) => {
            const pct = g.last ? Math.round(((g.amount - g.last) / g.last) * 100) : null;
            const share = Math.round((g.amount / total) * 100);
            return (
              <li key={g.id}>
                <button
                  type="button"
                  className="ui-agu-group"
                  aria-current={g.id === selected || undefined}
                  aria-label={`${g.name}: ${money.format(g.amount)}, ${share}%${pct == null ? "" : `, ${pct >= 0 ? "up" : "down"} ${Math.abs(pct)}% ${labels.vsLast}`}`}
                  style={{ "--agu-tone": toneOf(g.tone) } as CSSProperties}
                  onClick={() => onOpen(g.id)}
                >
                  <span className="ui-agu-group__mark" aria-hidden="true" />
                  <span className="ui-agu-group__name" dir="auto" title={g.name}>
                    {g.name}
                  </span>
                  <span className="ui-agu-group__bar" aria-hidden="true">
                    <span style={{ width: `${(g.amount / most) * 100}%` }} />
                  </span>
                  <span className="ui-agu-num ui-agu-group__amount" title={money.format(g.amount)}>
                    <Roll text={amount(g.amount)} n={g.amount} />
                  </span>
                  <span className="ui-agu-num ui-agu-group__share" aria-hidden="true">
                    {share}%
                  </span>
                  <span
                    className="ui-agu-num ui-agu-group__change"
                    data-up={pct != null && pct > 0 ? "" : undefined}
                    aria-hidden="true"
                  >
                    {pct == null || !g.last ? "" : change(g.amount, g.last)}
                  </span>
                  <span className="ui-agu-group__chev" aria-hidden="true">
                    <Icon icon={ArrowRight01Icon} size={12} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ── Worth a look ──────────────────────────────────────────────────────────────────────────────────────────────── */

const noteIcons: Record<UsageNote["kind"], HugeIcon> = {
  spike: Alert02Icon,
  jump: ChartIncreaseIcon,
  budget: AnalyticsIcon,
};

function WorthALook({
  notes,
  labels,
  loading,
  onOpen,
}: {
  notes: UsageNote[];
  labels: AgentUsageLabels;
  loading?: boolean;
  onOpen: (note: UsageNote) => void;
}) {
  return (
    <section className="ui-agu-section" aria-labelledby="ui-agu-look">
      <h2 id="ui-agu-look" className="ui-agu-label">
        {labels.worthALook}
      </h2>
      {loading ? (
        <Loading label={labels.worthALook}>
          <ul className="ui-agu-card ui-agu-notes">
            {[
              [216, 280],
              [188, 236],
              [232, 220],
            ].map(([line, meta], i) => (
              <li key={i} className="ui-agu-note" data-skel="">
                <Skeleton width={28} height={28} radius={7} />
                <span className="ui-agu-note__text">
                  <span className="ui-agu-skel-line">
                    <Skeleton width={line} height={10} />
                  </span>
                  <span className="ui-agu-skel-meta">
                    <Skeleton width={meta} height={8} />
                  </span>
                </span>
                <Skeleton className="ui-agu-skel-badge" width={32} height={18} radius={4} />
                <Skeleton className="ui-agu-skel-btn" width={52} height={28} radius={6} />
              </li>
            ))}
          </ul>
        </Loading>
      ) : (
        <ul className="ui-agu-card ui-agu-notes">
          {notes.map((note) => (
            <li key={note.id} className="ui-agu-note">
              <span className="ui-agu-note__icon" data-kind={note.kind} aria-hidden="true">
                <Icon icon={noteIcons[note.kind]} size={14} />
              </span>
              <span className="ui-agu-note__text">
                <span className="ui-agu-note__line" dir="auto" title={note.text}>
                  {note.text}
                </span>
                {note.detail && (
                  <span className="ui-agu-note__detail" dir="auto" title={note.detail}>
                    {note.detail}
                  </span>
                )}
              </span>
              {note.badge && (
                <span className="ui-agu-badge ui-agu-num" data-kind={note.kind}>
                  {note.badge}
                </span>
              )}
              <button
                type="button"
                className="ui-agu-btn"
                aria-label={`${labels.open}: ${note.text}`}
                onClick={() => onOpen(note)}
              >
                {labels.open}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ── Skeletons ─────────────────────────────────────────────────────────────────────────────────────────────────── */

function SpendSkeleton({ labels }: { labels: AgentUsageLabels }) {
  return (
    <Loading label={`${labels.spent} ${labels.month}`} className="ui-agu-card ui-agu-spend">
      <div className="ui-agu-spend__top">
        <div className="ui-agu-spend__sum">
          <h2 className="ui-agu-label">
            {labels.spent} {labels.month}
          </h2>
          <p className="ui-agu-spend__amount ui-agu-skel-amount" data-skel="">
            <Skeleton width={136} height={18} />
            <Skeleton width={88} height={10} />
          </p>
          <p className="ui-agu-spend__line" data-skel="">
            <Skeleton width={196} height={10} />
          </p>
        </div>
      </div>
      <div className="ui-agu-chart ui-agu-skel-chart" data-skel="">
        <Skeleton height={128} />
        <span className="ui-agu-skel-ticks">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} width={34} height={6} />
          ))}
        </span>
      </div>
      <dl className="ui-agu-stats" data-skel="">
        {(
          [
            [labels.tasks, 32],
            [labels.runs, 44],
            [labels.perTask, 40],
            [labels.tokens, 48],
          ] as const
        ).map(([label, w]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="ui-agu-skel-stat">
              <Skeleton width={w} height={12} />
            </dd>
          </div>
        ))}
      </dl>
    </Loading>
  );
}

const skelBars = [42, 58, 36, 64, 50, 28, 24, 46, 70, 54, 38, 60, 30, 26, 48, 66, 40, 92, 56];

function PanelSkeleton({ labels }: { labels: AgentUsageLabels }) {
  return (
    <Loading label={labels.whereItWent} className="ui-agu-panel">
      <div className="ui-agu-panel__head" data-skel="">
        <Skeleton width={8} height={8} radius={2} />
        <span className="ui-agu-skel-title">
          <Skeleton width={112} height={12} />
        </span>
      </div>
      <div className="ui-agu-panel__sum ui-agu-skel-sum" data-skel="">
        <Skeleton width={88} height={16} />
        <Skeleton width={96} height={8} />
      </div>
      <section className="ui-agu-section" aria-label={labels.dayByDay}>
        <h3 className="ui-agu-label">{labels.dayByDay}</h3>
        <div className="ui-agu-bars" data-skel="">
          {Array.from({ length: 30 }, (_, i) => (
            <span key={i} className="ui-agu-bars__day">
              <Skeleton width="100%" height={i < 19 ? `${skelBars[i]}%` : 3} radius={2} />
            </span>
          ))}
        </div>
        <p className="ui-agu-bars__read ui-agu-skel-read" data-skel="">
          <Skeleton width={144} height={8} />
        </p>
      </section>
      <section className="ui-agu-section" aria-label={labels.biggest}>
        <h3 className="ui-agu-label">{labels.biggest}</h3>
        <ul className="ui-agu-card ui-agu-tasks">
          {[
            [112, 44],
            [96, 40],
            [124, 48],
            [84, 36],
          ].map(([title, runs], i) => (
            <li key={i} data-skel="">
              <span className="ui-agu-tasks__text">
                <span className="ui-agu-skel-line">
                  <Skeleton width={title} height={10} />
                </span>
                <span className="ui-agu-skel-meta">
                  <Skeleton width={runs} height={8} />
                </span>
              </span>
              <Skeleton width={48} height={10} />
            </li>
          ))}
        </ul>
      </section>
    </Loading>
  );
}

/* ── The project or model in the work area ─────────────────────────────────────────────────────────────────────── */

function GroupPanel({
  group,
  total,
  daysInMonth,
  money,
  labels,
}: {
  group: UsageGroup;
  total: number;
  daysInMonth: number;
  money: Intl.NumberFormat;
  labels: AgentUsageLabels;
}) {
  const pct = group.last ? Math.round(((group.amount - group.last) / group.last) * 100) : null;
  const days = group.days ?? [];
  const most = Math.max(...days, 0) || 1;
  const biggest = [...(group.tasks ?? [])].sort((a, b) => b.cost - a.cost).slice(0, 5);
  const [at, setAt] = useState<number | null>(null);
  return (
    <div className="ui-agu-panel" style={{ "--agu-tone": toneOf(group.tone) } as CSSProperties} aria-label={group.name}>
      <div className="ui-agu-panel__head">
        <span className="ui-agu-group__mark" aria-hidden="true" />
        <h2 className="ui-agu-panel__title" dir="auto" title={group.name}>
          {group.name}
        </h2>
      </div>
      <div className="ui-agu-panel__sum">
        <span className="ui-agu-num ui-agu-panel__amount">
          <Roll text={money.format(group.amount)} n={group.amount} />
        </span>
        <span className="ui-agu-faint">
          {Math.round((group.amount / (total || 1)) * 100)}% {fill(labels.share, { month: labels.month })}
        </span>
        {pct != null && (
          <span className="ui-agu-change ui-agu-num" data-up={pct > 0 ? "" : undefined}>
            {change(group.amount, group.last ?? 1)} {labels.vsLast}
          </span>
        )}
      </div>
      {days.length > 0 && (
        <section className="ui-agu-section" aria-label={labels.dayByDay}>
          <h3 className="ui-agu-label">{labels.dayByDay}</h3>
          <div className="ui-agu-bars" aria-hidden="true" onPointerLeave={() => setAt(null)}>
            {Array.from({ length: daysInMonth }, (_, i) => (
              <span
                key={i}
                className="ui-agu-bars__day"
                data-future={i >= days.length || undefined}
                data-at={at === i || undefined}
                onPointerEnter={() => i < days.length && setAt(i)}
              >
                <span style={{ height: i < days.length ? `${Math.max(3, (days[i] / most) * 100)}%` : "3px" }} />
              </span>
            ))}
          </div>
          <p className="ui-agu-bars__read ui-agu-num">
            {at == null
              ? `${labels.monthShort} 1 – ${labels.monthShort} ${days.length} · ${money.format(sum(days))}`
              : `${labels.monthShort} ${at + 1} · ${money.format(days[at])}`}
          </p>
        </section>
      )}
      {biggest.length > 0 && (
        <section className="ui-agu-section" aria-label={labels.biggest}>
          <h3 className="ui-agu-label">{labels.biggest}</h3>
          <ul className="ui-agu-card ui-agu-tasks">
            {biggest.map((task) => (
              <li key={task.title}>
                <span className="ui-agu-tasks__text">
                  <span className="ui-agu-tasks__title" dir="auto" title={task.title}>
                    {task.title}
                  </span>
                  <span className="ui-agu-tasks__runs">
                    {task.runs === 1 ? labels.runOne : fill(labels.runsN, { n: numFmt.format(task.runs) })}
                  </span>
                </span>
                <span className="ui-agu-num ui-agu-tasks__cost">{money.format(task.cost)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
