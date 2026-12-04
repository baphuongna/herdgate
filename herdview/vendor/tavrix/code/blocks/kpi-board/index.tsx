/* Adapted from Affect UI (blocks/kpi-board-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";
import "./demo.css";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { StatCard } from "./stat-card";
import { TrendChart } from "./trend-chart";

/*
 * KPI Board – three small stat cards, a wide sales overview and a product focus card.
 * The range and segment pickers swap the numbers with a short eased transition;
 * cards rise in sequence, charts draw themselves and the demo cycles its range.
 */

export type KpiStat = {
  id: string;
  label: string;
  kind: "money" | "count";
  labels: string[];
  values: number[];
  previous: number;
  lowerIsBetter?: boolean;
};

export type KpiOverview = {
  title: string;
  labels: string[];
  current: number[];
  previous: number[];
  segments?: Record<string, { current: number[]; previous: number[] }>;
};

export type KpiFocus = {
  title: string;
  note?: string;
  metric: string;
  unit?: string;
  unitOne?: string;
  labels: string[];
  values: number[];
  previous: number;
};

export type KpiPeriod = { stats: KpiStat[]; overview: KpiOverview; focus: KpiFocus };
export type KpiOption = { id: string; label: string };
export type KpiAction = { label: string; onClick: () => void };

export type KpiBoardProps = {
  data: Record<string, KpiPeriod>;
  ranges?: KpiOption[];
  range?: string;
  defaultRange?: string;
  onRangeChange?: (range: string) => void;
  segments?: KpiOption[];
  segment?: string;
  defaultSegment?: string;
  onSegmentChange?: (segment: string) => void;
  compareLabel?: string;
  currentLabel?: string;
  previousLabel?: string;
  formatMoney?: (n: number) => string;
  icon?: ReactNode;
  title?: string;
  setup?: KpiAction;
  action?: KpiAction;
  className?: string;
};

const EMPTY: KpiPeriod = {
  stats: [],
  overview: { title: "", labels: [], current: [], previous: [] },
  focus: { title: "", metric: "", labels: [], values: [], previous: 0 },
};

const sum = (values: number[]) => values.reduce((total, value) => total + (Number.isFinite(value) ? value : 0), 0);
const countFormat = (n: number) => (Number.isFinite(n) ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(n)) : "—");
const moneyFormat = (n: number) => `${n < 0 ? "−" : ""}$${new Intl.NumberFormat("en-US", {
  minimumFractionDigits: Math.abs(n) < 1e4 ? 2 : 0,
  maximumFractionDigits: Math.abs(n) < 1e4 ? 2 : 0,
}).format(Math.abs(n))}`;
const fixed = (n: number, digits: number) => new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(n));
const percentChange = (current: number, previous?: number) => (previous && Number.isFinite(previous) ? ((current - previous) / previous) * 100 : undefined);
const easeOut = (t: number) => 1 - (1 - t) ** 4;
const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function useTransition<T>(target: T, key: string, duration = 760) {
  const from = useRef<T | null>(null);
  const latest = useRef<T>(target);
  const lastKey = useRef<string | null>(null);
  const [anim, setAnim] = useState<{ key: string; t: number }>({ key: "", t: 0 });

  if (lastKey.current !== key) {
    if (lastKey.current !== null) from.current = latest.current;
    lastKey.current = key;
  }
  latest.current = target;

  useEffect(() => {
    if (reduced()) {
      setAnim({ key, t: 1 });
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setAnim({ key, t: easeOut(t) });
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [key, duration]);

  return { from: from.current, t: anim.key === key ? anim.t : 0 };
}

function Chevron() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
      <path d="m2.5 3.8 2.5 2.5 2.5-2.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Check() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="m2.6 6.3 2.2 2.2 4.6-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Sliders() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M2 4.2h5.2M10.2 4.2H12M2 9.8h1.8M6.8 9.8H12" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="8.7" cy="4.2" r="1.5" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="5.3" cy="9.8" r="1.5" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

function Cube() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 1.9 13.3 4.8v6.4L8 14.1 2.7 11.2V4.8L8 1.9Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M2.9 4.9 8 7.7l5.1-2.8M8 7.7V14" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

function Calendar() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="2" y="2.8" width="10" height="9.2" rx="2" stroke="currentColor" strokeWidth="1.2" />
      <path d="M2 5.8h10M4.8 1.6v2.2M9.2 1.6v2.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function FilterIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M2.2 3.5h9.6M3.9 7h6.2M5.6 10.5h2.8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function Change({ up, good, children }: { up: boolean; good?: boolean; children: ReactNode }) {
  return (
    <span className="ui-kbc__change" data-good={good ? "" : undefined}>
      <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true" style={up ? undefined : { transform: "scaleY(-1)" }}>
        <path d="M4 1.2 7.2 6.4H.8L4 1.2Z" fill="currentColor" />
      </svg>
      {children}
    </span>
  );
}

function Picker({ label, value, options, icon, onChange }: { label: string; value: string; options: KpiOption[]; icon: ReactNode; onChange: (id: string) => void }) {
  const uid = useId();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = Math.max(0, options.findIndex((option) => option.id === value));

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const show = () => {
    setActive(selected);
    setOpen(true);
  };
  const pick = (index: number) => {
    setOpen(false);
    if (options[index] && options[index].id !== value) onChange(options[index].id);
    root.current?.querySelector("button")?.focus({ preventScroll: true });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        show();
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive((n) => (n + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActive(event.key === "Home" ? 0 : options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pick(active);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={root} className="ui-kbc__pick" data-open={open ? "" : undefined} onKeyDown={onKeyDown}>
      <button
        type="button"
        className="ui-kbc__pick-button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${uid}-list`}
        aria-activedescendant={open ? `${uid}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyUp={(event) => { if (event.key === " ") event.preventDefault(); }}
      >
        <span className="ui-kbc__pick-icon">{icon}</span>
        <span title={options[selected]?.label}>{options[selected]?.label}</span>
        <Chevron />
      </button>
      {open && (
        <ul id={`${uid}-list`} className="ui-kbc__menu" role="listbox" aria-label={label}>
          {options.map((option, index) => (
            <li
              key={option.id}
              id={`${uid}-${index}`}
              role="option"
              aria-selected={index === selected}
              className="ui-kbc__option"
              data-active={index === active ? "" : undefined}
              onPointerEnter={() => setActive(index)}
              onClick={() => pick(index)}
            >
              <span className="ui-kbc__pick-icon">{icon}</span>
              <span title={option.label}>{option.label}</span>
              {index === selected && <Check />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const singular = (unit?: string) =>
  unit && /[^s]s$/i.test(unit) && !/(us|is)$/i.test(unit) ? unit.slice(0, -1) : unit;

export function KpiBoard({
  data,
  ranges = [],
  range,
  defaultRange,
  onRangeChange,
  segments,
  segment,
  defaultSegment,
  onSegmentChange,
  compareLabel = "vs. last period",
  currentLabel = "This period",
  previousLabel = "Last period",
  formatMoney = moneyFormat,
  icon,
  title,
  setup,
  action,
  className,
}: KpiBoardProps) {
  const [ownRange, setOwnRange] = useState(defaultRange ?? ranges[0]?.id);
  const chosenRange = range ?? ownRange ?? ranges[0]?.id;
  const [ownSegment, setOwnSegment] = useState(defaultSegment ?? segments?.[0]?.id);
  const chosenSegment = segment ?? ownSegment;
  const period = data[chosenRange] ?? Object.values(data)[0] ?? EMPTY;
  const { from, t } = useTransition(period, chosenRange);
  const view = chosenSegment && period.overview.segments?.[chosenSegment]
    ? period.overview.segments[chosenSegment]
    : period.overview;
  const at = (read: (source: KpiPeriod) => number) => lerp(from ? read(from) : 0, read(period), t);

  const format = (kind: "money" | "count", n: number) =>
    n === undefined || !Number.isFinite(n) ? "—" : kind === "count" ? countFormat(n) : formatMoney(n);
  const money = (n: number) => format("money", n);

  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const changeRange = (id: string) => {
    setOwnRange(id);
    setFocusIndex(null);
    onRangeChange?.(id);
  };
  const changeSegment = (id: string) => {
    setOwnSegment(id);
    onSegmentChange?.(id);
  };

  const focusTotal = at((source) => sum(source.focus.values));
  const focusChange = percentChange(sum(period.focus.values), period.focus.previous) ?? null;
  const selected = focusIndex !== null && focusIndex < period.focus.values.length ? focusIndex : null;
  const focusValue = selected === null ? focusTotal : period.focus.values[selected];
  const unitFor = (n: number) => (Math.round(n) === 1 ? period.focus.unitOne ?? singular(period.focus.unit) : period.focus.unit);
  const unit = unitFor(focusValue);

  return (
    <div className={["ui-kbc", className].filter(Boolean).join(" ")}>
      <div className="ui-kbc__bar">
        {title && <h2 className="ui-kbc__heading" title={title}>{title}</h2>}
        {ranges.length > 0 && <Picker label="Date range" value={chosenRange} options={ranges} icon={<Calendar />} onChange={changeRange} />}
      </div>

      {period.stats.map((stat, index) => (
        <div className="ui-kbc__slot" style={{ "--n": index } as CSSProperties} key={stat.id}>
          <StatCard
            label={stat.label}
            value={sum(stat.values)}
            format={(n) => format(stat.kind, n)}
            change={percentChange(sum(stat.values), stat.previous)}
            changeLabel={compareLabel}
            lowerIsBetter={stat.lowerIsBetter}
            chart={
              <TrendChart
                variant="sparkline"
                axis="x"
                height={56}
                labels={stat.labels}
                series={[{ label: stat.label, values: stat.values, color: "var(--ui-kbc-accent)" }]}
                format={(n) => format(stat.kind, n)}
                label={`${stat.label}, by day`}
              />
            }
          />
        </div>
      ))}

      <div className="ui-kbc__slot ui-kbc__overview" style={{ "--n": 3 } as CSSProperties}>
        <StatCard
          label={period.overview.title}
          value={sum(view.current)}
          format={money}
          change={percentChange(sum(view.current), sum(view.previous))}
          changeLabel={compareLabel}
          action={segments && segments.length > 0 && chosenSegment
            ? <Picker label="Segment" value={chosenSegment} options={segments} icon={<FilterIcon />} onChange={changeSegment} />
            : undefined}
          chart={
            <TrendChart
              variant="area"
              axis="x"
              height={190}
              labels={period.overview.labels}
              series={[
                { label: currentLabel, values: view.current, color: "var(--ui-kbc-accent)" },
                { label: previousLabel, values: view.previous, color: "var(--ui-kbc-soft)", previous: true },
              ]}
              format={money}
              label={`${period.overview.title || "Overview"}, ${currentLabel} against ${previousLabel}`}
            />
          }
        />
      </div>

      <section className="ui-kbc__card ui-kbc__focus" aria-label={period.focus.title} style={{ "--n": 4 } as CSSProperties}>
        <header className="ui-kbc__row ui-kbc__row--top">
          <div className="ui-kbc__product">
            <span className="ui-kbc__icon">{icon ?? <Cube />}</span>
            <span className="ui-kbc__pair">
              <b title={period.focus.title}>{period.focus.title}</b>
              {period.focus.note && <span title={period.focus.note}>{period.focus.note}</span>}
            </span>
          </div>
          {setup && (
            <button type="button" className="ui-kbc__setup" onClick={setup.onClick}>
              <Sliders />
              <span title={setup.label}>{setup.label}</span>
            </button>
          )}
        </header>
        <div className="ui-kbc__label" title={period.focus.metric}>{period.focus.metric}</div>
        <div className="ui-kbc__figure ui-kbc__figure--small">
          <b>{countFormat(focusValue)}{unit ? ` ${unit}` : ""}</b>
          {selected === null ? (
            focusChange !== null && (
              <>
                <span className="ui-kbc__vs">
                  <Change up={focusChange >= 0} good={focusChange >= 0}>{fixed(focusChange, 0)}%</Change>{" "}
                  <span className="ui-kbc__vs-text" title={compareLabel}>{compareLabel}</span>
                </span>
              </>
            )
          ) : (
            <span className="ui-kbc__vs">{period.focus.labels[selected]}</span>
          )}
        </div>
        <span className="ui-kbc__sr" role="status">
          {selected === null
            ? ""
            : `${period.focus.labels[selected] ?? ""}: ${countFormat(period.focus.values[selected])}${period.focus.unit ? ` ${unitFor(period.focus.values[selected])}` : ""}`}
        </span>
        <div className="ui-kbc__trend">
          <TrendChart
            variant="sparkline"
            axis={false}
            tooltip={false}
            labels={period.focus.labels}
            series={[{ label: period.focus.metric || period.focus.title, values: period.focus.values, color: "var(--ui-kbc-accent)" }]}
            format={countFormat}
            index={selected}
            onIndexChange={setFocusIndex}
            label={`${period.focus.metric || period.focus.title}, by day`}
          />
        </div>
        <div className="ui-kbc__legend">
          <span>{previousLabel}</span>
          <b data-soft="">{countFormat(at((source) => source.focus.previous))}</b>
          <span>{currentLabel}</span>
          <b>{countFormat(focusTotal)}</b>
        </div>
        {action && (
          <button type="button" className="ui-kbc__action" onClick={action.onClick}>
            <span title={action.label}>{action.label}</span>
          </button>
        )}
      </section>
    </div>
  );
}

const RANGES: KpiOption[] = [
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "90d", label: "Last 90 days" },
];
const SEGMENTS: KpiOption[] = [
  { id: "all", label: "All items" },
  { id: "pro", label: "Pro" },
  { id: "team", label: "Team" },
];

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TODAY = new Date(2026, 9, 12);

function labelsFor(count: number, step: number) {
  return Array.from({ length: count }, (_, index) => {
    if (index === count - 1) return "Today";
    const date = new Date(TODAY.getTime() - (count - 1 - index) * step * 864e5);
    return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  });
}

function walk(count: number, base: number, trend: number, jitter: number, seed: number) {
  const random = seeded(seed);
  let drift = 0;
  return Array.from({ length: count }, (_, index) => {
    const roll = random();
    if (roll > 0.22) drift = drift * 0.45 + (random() - 0.5) * jitter * 0.5;
    const spike = roll > 0.92 ? jitter * 0.22 : roll < 0.06 ? -jitter * 0.18 : 0;
    return Math.max(0, Math.round(base * (1 + trend * (index / count) + drift + spike)));
  });
}

function periodFor(count: number, step: number, seed: number, mult = 1): KpiPeriod {
  const labels = labelsFor(count, step);
  const revenue = walk(count, 156 * step * mult, 0.5, 0.5, seed);
  const licenses = walk(count, 24 * step * mult, 0.45, 0.5, seed + 4);
  return {
    stats: [
      { id: "revenue", label: "Total revenue", kind: "money", labels, values: revenue, previous: Math.round(sum(revenue) * 0.83) },
      { id: "emails", label: "Emails sent", kind: "count", labels, values: walk(count, 1620 * step * mult, 0.1, 0.7, seed + 2), previous: Math.round(1540 * step * count) },
      { id: "refunds", label: "Refunds", kind: "count", labels, values: walk(count, Math.max(3, 4 * step) * mult, -0.3, 1.5, seed + 3), previous: Math.round(Math.max(3, 4 * step) * 1.2 * count), lowerIsBetter: true },
    ],
    overview: {
      title: "Sales overview",
      labels,
      current: walk(count, 122 * step * mult, 0.9, 0.42, seed + 1),
      previous: walk(count, 98 * step * mult, 0.45, 0.3, seed + 7),
    },
    focus: {
      title: "Pro license",
      note: "One-time",
      metric: "Licenses sold",
      unit: "licenses",
      labels,
      values: licenses,
      previous: Math.round(sum(licenses) * 0.89),
    },
  };
}

function segmented(count: number, step: number, seed: number): KpiPeriod {
  const base = periodFor(count, step, seed);
  const pro = periodFor(count, step, 0.64, seed + 1).overview;
  const team = periodFor(count, step, 0.36, seed + 2).overview;
  return {
    ...base,
    overview: {
      ...base.overview,
      segments: { pro: { current: pro.current, previous: pro.previous }, team: { current: team.current, previous: team.previous } },
    },
  };
}

const DATA: Record<string, KpiPeriod> = {
  "7d": segmented(21, 1 / 3, 11),
  "30d": segmented(30, 1, 23),
  "90d": segmented(45, 2, 37),
};

const FRAME = 960;

export default function KpiBoardDemo({ thumbnail }: { thumbnail?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; card: boolean } | null>(null);
  const [range, setRange] = useState("30d");
  const paused = useRef(false);

  useLayoutEffect(() => {
    const el = root.current;
    const host = el?.closest("[data-catalog-stage]") as HTMLElement | null;
    if (!el || !host) return;
    const measure = () => {
      const width = host.clientWidth;
      if (thumbnail || width < 760) return setFit({ scale: (width - 48) / FRAME, card: true });
      setFit({ scale: Math.min(0.82, (width - 168) / FRAME), card: false });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [thumbnail]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!paused.current) setRange((current) => RANGES[(RANGES.findIndex((option) => option.id === current) + 1) % RANGES.length].id);
    }, 3600);
    return () => window.clearInterval(timer);
  }, []);

  const pause = () => { paused.current = true; };
  const frameStyle: CSSProperties | undefined = fit
    ? fit.card
      ? { width: FRAME, transform: `scale(${fit.scale})` }
      : { width: FRAME, zoom: fit.scale }
    : undefined;

  return (
    <div
      ref={root}
      className="kb-demo"
      data-fit={fit ? (fit.card ? "card" : "stage") : undefined}
      onPointerEnter={pause}
      onPointerDownCapture={pause}
      onKeyDownCapture={pause}
      onFocusCapture={pause}
    >
      <div className="kb-demo__frame" style={frameStyle}>
        <KpiBoard
          data={DATA}
          ranges={RANGES}
          range={range}
          onRangeChange={setRange}
          segments={SEGMENTS}
          compareLabel="vs. last period"
          title="Dashboard"
          setup={{ label: "Set up", onClick: () => {} }}
          action={{ label: "See full analytics", onClick: () => {} }}
        />
      </div>
    </div>
  );
}
