/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { sampleCompanies, samplePrevious } from "./sample";

/*
 * Model Usage – one stacked bar per AI company, a segment per model, and a switch between tokens, cost and requests.
 * Bars are buttons with a card that points at the one you're on; the task list below names what the usage went into,
 * for all models or for the company pointed at. Bars rise in on mount; numbers roll when the measure changes; values
 * above the bars hide (except the one pointed at) when any of them is wider than its column.
 */

export type UsageMetric = "tokens" | "cost" | "requests";
export type UsageValues = { tokens?: number; cost?: number; requests?: number };
export type UsageModel = {
  id: string;
  name: string;
  /** What it used in the period, per measure – cost in dollars */
  usage: UsageValues;
  /** What its usage went into, per task kind */
  tasks?: Record<string, UsageValues>;
};
export type UsageCompany = {
  id: string;
  name: string;
  /** One segment per model; sorted by the first metric, most used at the bottom */
  models: UsageModel[];
  /** Company color; the palette is used when left out */
  color?: string;
  /** Logo under the bar, in the card and in the task title */
  logo?: ReactNode;
};
export type UsageKind = { label: string; color: string; icon?: ReactNode };

export type ModelUsageProps = {
  /** One bar each. Left out, the component shows a sample (with `previous` defaulting to the sample's too). */
  companies?: UsageCompany[];
  /** Measures to switch between; the switch hides when there's only one */
  metrics?: UsageMetric[];
  /** Measure shown first; defaults to the first of `metrics` */
  defaultMetric?: UsageMetric;
  /** Name of the period above the total */
  title?: string;
  /** Last period's totals; the change badge shows only when given */
  previous?: UsageValues;
  /**
   * The period `previous` is from, e.g. "Q2" → "+18% since Q2". A leading "since " is dropped, so the older
   * `since="since Q2"` reads the same.
   */
  since?: string;
  /** Names, colors and icons for the task kinds; known kinds have built-in ones */
  kinds?: Record<string, UsageKind>;
  /** Override how numbers are shown (local extension); `short` is set for bar values and the axis */
  format?: (value: number, metric: UsageMetric, short?: boolean) => string;
  /** Override the top of the value axis (local extension) */
  axisMax?: number;
  className?: string;
};

const PALETTE = [
  "var(--aui-red, #f04438)",
  "var(--aui-amber, #e8b000)",
  "var(--aui-green, #5fc88a)",
  "var(--aui-blue, #0190fe)",
  "var(--aui-purple, #a651f0)",
  "var(--aui-teal, #13b3a0)",
  "var(--aui-pink, #ee3e9e)",
  "var(--aui-cyan, #14b3f0)",
];
/** Strength of each model's segment, strongest first */
const SHADES = [1, 0.5, 0.26, 0.14, 0.08];
const METRIC_LABEL: Record<UsageMetric, string> = { tokens: "Tokens", cost: "Cost", requests: "Requests" };

const KindIcon = ({ d }: { d: string }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const KINDS: Record<string, UsageKind> = {
  search: { label: "Search", color: "var(--aui-red, #f04438)", icon: <KindIcon d="M17 17l4 4M19 11a8 8 0 1 0-16 0 8 8 0 0 0 16 0Z" /> },
  analyze: { label: "Analyze", color: "var(--aui-amber, #e8b000)", icon: <KindIcon d="M3 3v15a3 3 0 0 0 3 3h15M8 16v-4M12.5 16V8M17 16v-6" /> },
  code: { label: "Code", color: "var(--aui-green, #5fc88a)", icon: <KindIcon d="M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5M14 4l-4 16" /> },
  test: { label: "Test", color: "var(--aui-blue, #0190fe)", icon: <KindIcon d="M9 3h6M10 3v6.5L4.6 18.4A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.4-2.6L14 9.5V3M7 15h10" /> },
  plan: { label: "Plan", color: "var(--aui-purple, #a651f0)", icon: <KindIcon d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /> },
  read: { label: "Read", color: "var(--aui-teal, #13b3a0)", icon: <KindIcon d="M12 6.5C10.5 5 8 4.5 3 4.5v14c5 0 7.5.5 9 2 1.5-1.5 4-2 9-2v-14c-5 0-7.5.5-9 2Zm0 0v14" /> },
  write: { label: "Write", color: "var(--aui-cyan, #14b3f0)", icon: <KindIcon d="M15.2 5.3 18.7 8.8M4 20l1-4.5L16.1 4.4a2.5 2.5 0 0 1 3.5 3.5L8.5 19 4 20ZM13 20h7" /> },
  check: { label: "Check", color: "var(--aui-pink, #ee3e9e)", icon: <KindIcon d="M8 12.5 10.5 15 16 9M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /> },
};

const positive = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

/** 1240000 → "1.24M", 86000 → "86k" */
const compact = (n: number) =>
  n >= 1e12
    ? `${+(n / 1e12).toFixed(n >= 1e13 ? 0 : 1)}T`
    : n >= 1e9
      ? `${+(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B`
      : n >= 1e6
        ? `${+(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M`
        : n >= 1e3
          ? `${+(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k`
          : String(n < 10 ? +n.toFixed(1) : Math.round(n));

const formatValue = (n: number, metric: UsageMetric, short = false) =>
  metric === "cost"
    ? short || n >= 1e5
      ? `$${compact(n)}`
      : n >= 1e3
        ? `$${Math.round(n).toLocaleString("en-US")}`
        : `$${n.toFixed(2)}`
    : metric === "tokens" || short || n >= 1e6
      ? compact(n)
      : Math.round(n).toLocaleString("en-US");

const share = (part: number, whole: number) => {
  if (!whole || part <= 0) return "0%";
  const pct = Math.round((part / whole) * 100);
  return pct < 1 ? "<1%" : `${pct}%`;
};

/** The axis top: the next step of 1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10 × a power of ten */
const niceMax = (n: number) => {
  if (n <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(n));
  for (const step of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) if (step * power >= n) return step * power;
  return 10 * power;
};

export function ModelUsage({
  companies: companiesProp,
  metrics = ["tokens", "cost", "requests"],
  defaultMetric,
  title = "This week",
  previous: previousProp,
  since = "last week",
  kinds,
  format = formatValue,
  axisMax,
  className,
}: ModelUsageProps) {
  const companies = companiesProp ?? sampleCompanies;
  const previous = companiesProp ? previousProp : (previousProp ?? samplePrevious);
  const period = since.replace(/^since\s+/i, "");
  const [metric, setMetric] = useState<UsageMetric>(defaultMetric && metrics.includes(defaultMetric) ? defaultMetric : (metrics[0] ?? "tokens"));
  const [on, setOn] = useState<number | null>(null);
  const [tabAt, setTabAt] = useState(0);
  const tipId = useId();
  const kindOf = (id: string): UsageKind => kinds?.[id] ?? KINDS[id] ?? { label: id.charAt(0).toUpperCase() + id.slice(1), color: "#8a8a8a" };
  const colorOf = (i: number) => companies[i]?.color ?? PALETTE[i % PALETTE.length];
  const valueOf = (m: { usage?: UsageValues }) => positive(m.usage?.[metric]);
  /* Models sort by the first metric, so segments keep their order when the metric changes */
  const first = metrics[0] ?? "tokens";
  const sorted = useMemo(
    () => companies.map((c) => [...(c.models ?? [])].sort((a, b) => positive(b.usage?.[first]) - positive(a.usage?.[first]))),
    [companies, first],
  );
  const totals = sorted.map((models) => models.reduce((sum, m) => sum + valueOf(m), 0));
  const total = totals.reduce((a, b) => a + b, 0);
  const top = axisMax !== undefined && axisMax > 0 ? axisMax : niceMax(Math.max(metric === "cost" ? 0 : total ? 2 : 0, ...totals));
  const empty = total <= 0;
  const before = positive(previous?.[metric]);
  const change = before ? Math.round(((total - before) / before) * 100) : null;
  const tasks = useMemo(() => {
    const byTask = new Map<string, number>();
    for (const c of companies)
      for (const m of c.models ?? [])
        for (const [task, values] of Object.entries(m.tasks ?? {})) byTask.set(task, (byTask.get(task) ?? 0) + positive(values?.[first]));
    return [...byTask].sort((a, b) => b[1] - a[1]).map(([task]) => task);
  }, [companies, first]);
  const taskValue = (task: string, only: number | null) =>
    companies.reduce(
      (sum, c, i) => (only !== null && i !== only ? sum : sum + (c.models ?? []).reduce((s, m) => s + positive(m.tasks?.[task]?.[metric]), 0)),
      0,
    );
  const tasksTotal = tasks.reduce((sum, task) => sum + taskValue(task, on), 0);

  /* Values above the bars hide (except the one pointed at) when any of them is wider than its column */
  const colsRef = useRef<HTMLDivElement>(null);
  const [tight, setTight] = useState(false);
  useLayoutEffect(() => {
    const el = colsRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const cols = [...el.querySelectorAll<HTMLElement>(":scope > button")];
      setTight(cols.some((col) => (col.querySelector(".ui-muc__value")?.scrollWidth ?? 0) > col.clientWidth + gap - 2));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.querySelectorAll(".ui-muc__value").forEach((v) => ro.observe(v));
    return () => ro.disconnect();
  }, [companies, metric]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const cols = [...(colsRef.current?.querySelectorAll<HTMLButtonElement>(":scope > button") ?? [])];
    const at = cols.indexOf(e.target as HTMLButtonElement);
    if (at < 0) return;
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    let next: number;
    if (e.key === "ArrowRight") next = at + (rtl ? -1 : 1);
    else if (e.key === "ArrowLeft") next = at + (rtl ? 1 : -1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = cols.length - 1;
    else if (e.key === "Escape") return setOn(null);
    else return;
    e.preventDefault();
    cols[Math.max(0, Math.min(cols.length - 1, next))].focus();
  };

  const columns: CSSProperties = { gridTemplateColumns: `repeat(${Math.max(1, companies.length)}, minmax(0, 1fr))` };
  const current = on === null ? null : (companies[on] ?? null);
  const side = on !== null && on >= companies.length / 2 ? "left" : "right";

  return (
    <section className={["ui-muc", className].filter(Boolean).join(" ")} aria-label={`Model usage, ${title}`}>
      <div className="ui-muc__head">
        <div className="ui-muc__sum">
          <p className="ui-muc__title">{title}</p>
          <p className="ui-muc__total">
            <b>
              <Roll text={format(total, metric)} />
            </b>
            {change === null ? null : (
              <span className="ui-muc__change" data-down={change < 0 ? "" : undefined}>
                {change > 0 ? "+" : ""}
                <Roll text={`${change}%`} />
                {" since "}
                {period}
              </span>
            )}
          </p>
        </div>
        {metrics.length > 1 ? (
          <div className="ui-muc__tabs" role="group" aria-label="Measure">
            {metrics.map((m) => (
              <button key={m} type="button" className="ui-muc__tab" aria-pressed={metric === m} onClick={() => setMetric(m)}>
                {METRIC_LABEL[m]}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="ui-muc__chart">
        <div className="ui-muc__grid" aria-hidden="true">
          {[1, 0.5, 0].map((f) => (
            <span key={f} style={{ bottom: `${f * 100}%` }}>
              <i>{empty ? "" : <Roll text={format(top * f, metric, true)} />}</i>
            </span>
          ))}
        </div>
        {empty ? <p className="ui-muc__empty">No usage {title.toLowerCase().startsWith("this") ? title.toLowerCase() : "yet"}</p> : null}
        <div
          ref={colsRef}
          className="ui-muc__cols"
          data-tight={tight ? "" : undefined}
          role="group"
          aria-label={`${METRIC_LABEL[metric]} per company`}
          style={columns}
          onKeyDown={onKeyDown}
          onPointerLeave={() => setOn(null)}
        >
          {companies.map((c, i) => (
            <button
              key={c.id}
              type="button"
              className="ui-muc__col"
              tabIndex={i === Math.min(tabAt, companies.length - 1) ? 0 : -1}
              aria-describedby={on === i ? tipId : undefined}
              aria-label={`${c.name}: ${format(totals[i], metric)}`}
              data-on={on === i ? "" : undefined}
              data-dim={on !== null && on !== i ? "" : undefined}
              style={{ "--ui-muc-c": colorOf(i), "--ui-muc-h": `${(totals[i] / top) * 100}%`, animationDelay: `${i * 60}ms` } as CSSProperties}
              onPointerEnter={() => setOn(i)}
              onFocus={() => {
                setOn(i);
                setTabAt(i);
              }}
              onBlur={() => setOn((o) => (o === i ? null : o))}
            >
              <span className="ui-muc__value">
                <Roll text={format(totals[i], metric, true)} />
              </span>
              <span className="ui-muc__stack">
                {sorted[i].map((m, k) =>
                  valueOf(m) > 0 ? (
                    <i
                      key={m.id}
                      style={
                        {
                          "--ui-muc-s": SHADES[Math.min(k, SHADES.length - 1)],
                          flexBasis: `${totals[i] ? (valueOf(m) / totals[i]) * 100 : 0}%`,
                        } as CSSProperties
                      }
                    />
                  ) : null,
                )}
              </span>
            </button>
          ))}
        </div>
        <div
          id={tipId}
          role="tooltip"
          className="ui-muc__tip"
          data-open={current ? "" : undefined}
          data-side={side}
          style={
            on === null
              ? undefined
              : ({ "--ui-muc-x": `${((on + 0.5) / Math.max(1, companies.length)) * 100}%`, "--ui-muc-c": colorOf(on) } as CSSProperties)
          }
        >
          {current && on !== null ? (
            <>
              <p className="ui-muc__tip-head">
                {current.logo ? <span className="ui-muc__tip-logo">{current.logo}</span> : null}
                <span dir="auto">{current.name}</span>
              </p>
              <ul>
                {sorted[on].map((m, k) => {
                  const value = valueOf(m);
                  return (
                    <li key={m.id} style={{ "--ui-muc-s": SHADES[Math.min(k, SHADES.length - 1)] } as CSSProperties}>
                      <i aria-hidden="true" />
                      <span dir="auto">{m.name}</span>
                      <em>{share(value, totals[on])}</em>
                      <b>{format(value, metric)}</b>
                    </li>
                  );
                })}
              </ul>
              <p className="ui-muc__tip-total">
                <span>Total</span>
                <b>{format(totals[on], metric)}</b>
              </p>
            </>
          ) : null}
        </div>
      </div>
      <div className="ui-muc__axis" aria-hidden="true" style={columns}>
        {companies.map((c, i) => (
          <span key={c.id} data-on={on === i ? "" : undefined} data-dim={on !== null && on !== i ? "" : undefined}>
            {c.logo ? <span className="ui-muc__axis-logo">{c.logo}</span> : null}
            <span className="ui-muc__axis-name" title={c.name}>
              {c.name}
            </span>
          </span>
        ))}
      </div>
      {tasks.length ? (
        <div className="ui-muc__tasks-wrap">
          <p className="ui-muc__tasks-title">
            {current ? (
              <>
                Tasks
                {current.logo ? <span className="ui-muc__tasks-logo">{current.logo}</span> : null}
                <b>{current.name}</b>
              </>
            ) : (
              "Tasks across all models"
            )}
          </p>
          <ul className="ui-muc__tasks" aria-label={current ? `Tasks, ${current.name}` : "Tasks across all models"}>
            {tasks.map((task) => {
              const value = taskValue(task, on);
              const kind = kindOf(task);
              return (
                <li
                  key={task}
                  className="ui-muc__task"
                  data-none={value <= 0 ? "" : undefined}
                  title={`${kind.label}: ${format(value, metric)}`}
                  style={{ "--ui-muc-k": kind.color } as CSSProperties}
                >
                  <span className="ui-muc__icon" aria-hidden="true">
                    {kind.icon ?? <i />}
                  </span>
                  <span className="ui-muc__task-name">{kind.label}</span>
                  <span className="ui-muc__task-bar" aria-hidden="true">
                    <i style={{ width: `${tasksTotal ? (value / tasksTotal) * 100 : 0}%` }} />
                  </span>
                  <span className="ui-muc__task-pct">
                    <Roll text={share(value, tasksTotal)} />
                  </span>
                  <span className="ui-muc__sr">{format(value, metric)}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A number that rolls: the old text slides out while the new one slides in */
function Roll({ text }: { text: string }) {
  const [items, setItems] = useState([{ t: text, k: 0, out: false }]);
  const [shown, setShown] = useState(text);
  if (text !== shown) {
    setShown(text);
    setItems((list) => {
      const k = list[list.length - 1].k + 1;
      return reduceMotion() ? [{ t: text, k, out: false }] : [...list.filter((i) => !i.out).map((i) => ({ ...i, out: true })), { t: text, k, out: false }];
    });
  }
  useEffect(() => {
    if (!items.some((i) => i.out)) return;
    const timer = window.setTimeout(() => setItems((list) => list.filter((i) => !i.out)), 520);
    return () => window.clearTimeout(timer);
  }, [items]);
  return (
    <span className="ui-muc__roll">
      {items.map((i) => (
        <span key={i.k} data-out={i.out ? "" : undefined} data-in={i.k > 0 && !i.out ? "" : undefined} aria-hidden={i.out || undefined}>
          {i.t}
        </span>
      ))}
    </span>
  );
}

export default ModelUsage;
