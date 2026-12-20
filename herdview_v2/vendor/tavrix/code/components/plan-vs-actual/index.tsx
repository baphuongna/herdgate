/* Rebuilt from the upstream Plan vs Actual preview DOM, CSS and motion code. */
"use client";

import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import "./index.css";

export type PlanStep = {
  id: string;
  title: string;
  /** Planned length in ms */
  plan: number;
  /** Ids of the steps that have to finish first */
  deps?: string[];
  start?: number;
  end?: number;
  cost?: number;
  planCost?: number;
  icon?: ReactNode;
};

export type PlanVsActualProps = {
  steps: PlanStep[];
  /** Where the run is, in ms from its start */
  now?: number;
  task?: string;
  formatTime?: (ms: number) => string;
  formatCost?: (amount: number) => string;
  title?: string;
  className?: string;
};

type StepStatus = "done" | "running" | "waiting";
type Computed = {
  step: PlanStep;
  index: number;
  status: StepStatus;
  ps: number;
  pe: number;
  as: number;
  ae: number;
};

const pad = (n: number) => String(n).padStart(2, "0");
const duration = (ms: number) =>
  ms >= 86400
    ? `${Math.floor(ms / 86400)}d ${Math.floor((ms % 86400) / 3600)}h`
    : ms >= 3600
      ? `${Math.floor(ms / 3600)}:${pad(Math.floor((ms % 3600) / 60))}:${pad(ms % 60)}`
      : `${Math.floor(ms / 60)}:${pad(ms % 60)}`;
const formatTime = (ms: number) => duration(Math.max(0, Math.round(ms / 1000)));
const signed = (ms: number) => {
  const seconds = Math.round(Math.abs(ms) / 1000);
  return `${ms < 0 ? "−" : "+"}${seconds < 60 ? `${seconds}s` : duration(seconds)}`;
};

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatCost = (amount: number) =>
  amount !== 0 && Math.abs(amount) < 0.005
    ? `${amount < 0 ? "-" : ""}<$0.01`
    : currency.format(amount);

const OVER = 1500;
const TICK_STEPS = [
  30000, 60000, 120000, 300000, 600000, 900000, 1800000, 3600000, 7200000,
  10800000, 21600000, 43200000, 86400000, 172800000, 604800000,
];
const finite = (value: number | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

function compute(steps: PlanStep[], now: number): Computed[] {
  const byId = new Map(steps.map((step) => [step.id, step]));
  const positions = new Map(steps.map((step, i) => [step.id, i]));
  const cache = new Map<string, Computed>();
  const visiting = new Set<string>();

  const visit = (step: PlanStep, index: number): Computed => {
    const cached = cache.get(step.id);
    if (cached) return cached;
    visiting.add(step.id);
    const deps = (step.deps ?? [])
      .map((id) => byId.get(id))
      .filter((dep): dep is PlanStep => !!dep && !visiting.has(dep.id))
      .map((dep) => visit(dep, positions.get(dep.id) ?? 0));
    visiting.delete(step.id);

    const ps = Math.max(0, ...deps.map((dep) => dep.pe));
    const pe = ps + step.plan;
    const status: StepStatus =
      step.end === undefined
        ? step.start === undefined
          ? "waiting"
          : "running"
        : "done";

    let as: number;
    let ae: number;
    if (status === "done") {
      as = step.start ?? (step.end as number) - step.plan;
      ae = step.end as number;
    } else if (status === "running") {
      as = step.start as number;
      ae = Math.max(now, as + step.plan);
    } else {
      as = Math.max(now, ...deps.map((dep) => dep.ae));
      ae = as + step.plan;
    }
    const result = { step, index, status, ps, pe, as, ae };
    cache.set(step.id, result);
    return result;
  };

  return steps.map(visit);
}

function MarkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1.5" y="2.5" width="7" height="3" rx="1.5" fill="currentColor" />
      <rect x="5" y="6.5" width="8" height="3" rx="1.5" fill="currentColor" opacity="0.6" />
      <rect x="8.5" y="10.5" width="6" height="3" rx="1.5" fill="currentColor" opacity="0.32" />
    </svg>
  );
}

function StateIcon({ status }: { status: StepStatus }) {
  if (status === "done") {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path d="M3 7.4 5.7 10 11 4.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (status === "running") {
    return (
      <svg className="ui-pvac__spin" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <circle cx="7" cy="7" r="5" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
        <path d="M7 2a5 5 0 0 1 5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 2" />
    </svg>
  );
}

const barVars = (start: number, end: number) =>
  ({ "--s": start, "--d": Math.max(0, end - start) }) as CSSProperties;

function useSpring(values: Record<string, number>, threshold: number) {
  const signature = JSON.stringify(values);
  const [animated, setAnimated] = useState<Record<string, number>>({});
  const [frameId, nextFrame] = useState(0);
  const state = useRef({
    previous: {} as Record<string, number>,
    active: new Set<string>(),
    last: 0,
  });

  useEffect(() => {
    const current = state.current;
    const now = performance.now();
    const dt = current.last ? Math.min(64, now - current.last) : 0;
    current.last = now;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const next: Record<string, number> = {};
    let running = false;
    for (const [key, target] of Object.entries(
      JSON.parse(signature) as Record<string, number>,
    )) {
      const old = current.previous[key];
      const delta = old === undefined ? 0 : Math.abs(target - old);
      if (delta > threshold) current.active.add(key);
      if (
        reduced ||
        old === undefined ||
        !current.active.has(key) ||
        delta < threshold * 0.04
      ) {
        current.active.delete(key);
        next[key] = target;
      } else {
        next[key] = old + (target - old) * (1 - Math.exp(-dt / 110));
        running = true;
      }
    }
    current.previous = next;
    const frame = requestAnimationFrame(() => {
      setAnimated(next);
      if (running) nextFrame((n) => n + 1);
    });
    return () => cancelAnimationFrame(frame);
  }, [signature, threshold, frameId]);

  return animated;
}

type MiniRowProps = {
  p: Computed;
  now: number;
  wait: number;
  range: number;
  track: number;
  focused: boolean;
  lit: boolean;
  formatTime: (ms: number) => string;
  formatCost: (amount: number) => string;
  setFocus: (value: string | null | ((current: string | null) => string | null)) => void;
};

const MiniRow = memo(function MiniRow({
  p,
  now,
  wait,
  range,
  track,
  focused,
  lit,
  formatTime: time,
  formatCost: cost,
  setFocus,
}: MiniRowProps) {
  const step = p.step;
  const plan = step.plan;
  const took = p.status === "done" ? p.ae - p.as : p.status === "running" ? now - p.as : 0;
  const over = p.status !== "waiting" && took - plan >= OVER;
  const diff = p.status === "done" || over ? took - plan : 0;
  const end = p.status === "running" ? now : p.ae;
  const showDiff = (p.status === "done" || over) && Math.abs(diff) >= OVER;
  const showCost = step.cost !== undefined && focused;
  const textWidth =
    (p.status === "waiting" ? time(plan) : time(took) + (showDiff ? signed(diff) : "") + (showCost ? cost(step.cost as number) : "")).length *
      7 +
    8 +
    (showDiff ? 13 : 0) +
    (showCost ? 10 : 0);
  const start = Math.min(p.as, p.ps);
  const finish = Math.max(p.ae, p.pe);
  let side = finish / range > 0.8 ? "before" : "after";
  if (track > 0) {
    const afterRoom = track - (finish / range) * track - 3;
    const beforeRoom = (start / range) * track - 3;
    if (side === "after" && textWidth > afterRoom && beforeRoom > afterRoom) side = "before";
    else if (side === "before" && textWidth > beforeRoom && afterRoom > beforeRoom) side = "after";
  }
  const id = step.id;
  const label = `${step.title}: ${
    p.status === "done"
      ? `took ${time(took)}, planned ${time(plan)}`
      : p.status === "running"
        ? `running for ${time(took)} of ${time(plan)} planned`
        : `starts in about ${time(wait * 1000)}`
  }${step.cost === undefined ? "" : `, ${cost(step.cost)}`}`;

  return (
    <div
      className="ui-pvac__row"
      role="listitem"
      tabIndex={0}
      data-status={p.status}
      data-lit={lit ? "" : undefined}
      data-focus={focused ? "" : undefined}
      onPointerEnter={() => setFocus(() => id)}
      onPointerLeave={() => setFocus((current) => (current === id ? null : current))}
      onFocus={() => setFocus(() => id)}
      onBlur={() => setFocus((current) => (current === id ? null : current))}
      aria-label={label}
    >
      <span className="ui-pvac__name">
        <span className="ui-pvac__state" data-status={p.status}>
          <StateIcon status={p.status} />
        </span>
        {step.icon ? <span className="ui-pvac__icon">{step.icon}</span> : null}
        <span className="ui-pvac__label" dir="auto" title={step.title}>
          {step.title}
        </span>
      </span>
      <span className="ui-pvac__track">
        {p.status === "waiting" ? (
          <span className="ui-pvac__bar" data-kind="forecast" style={barVars(p.as, p.ae)} />
        ) : (
          <>
            {p.status === "running" && !over ? (
              <span className="ui-pvac__bar" data-kind="forecast" data-rest="" style={barVars(now, p.ae)} />
            ) : null}
            <span
              className="ui-pvac__bar"
              data-kind="actual"
              data-status={p.status}
              data-over={over ? "" : undefined}
              style={barVars(p.as, end)}
            />
            {over ? (
              <span
                className="ui-pvac__bar"
                data-kind="over"
                data-status={p.status}
                style={barVars(p.as + plan, end)}
              />
            ) : null}
          </>
        )}
        <span className="ui-pvac__ghost" style={barVars(p.ps, p.pe)} />
        <span
          className="ui-pvac__tag"
          data-side={side}
          data-status={p.status}
          style={{ "--s": side === "after" ? finish : start, "--tw": textWidth } as CSSProperties}
        >
          {p.status === "waiting" ? (
            time(plan)
          ) : (
            <>
              <span className="ui-pvac__took">{time(took)}</span>
              {showDiff ? (
                <span className="ui-pvac__diff" data-late={diff > 0 ? "" : undefined}>
                  {signed(diff)}
                </span>
              ) : null}
            </>
          )}
          {showCost ? <span className="ui-pvac__cost">{cost(step.cost as number)}</span> : null}
        </span>
      </span>
    </div>
  );
}, (a, b) =>
  a.now === b.now &&
  a.wait === b.wait &&
  a.range === b.range &&
  a.track === b.track &&
  a.focused === b.focused &&
  a.lit === b.lit &&
  a.formatTime === b.formatTime &&
  a.formatCost === b.formatCost &&
  a.p.status === b.p.status &&
  a.p.as === b.p.as &&
  a.p.ae === b.p.ae &&
  a.p.ps === b.p.ps &&
  a.p.pe === b.p.pe &&
  a.p.step.id === b.p.step.id &&
  a.p.step.title === b.p.step.title &&
  a.p.step.icon === b.p.step.icon &&
  a.p.step.cost === b.p.step.cost &&
  a.p.step.plan === b.p.step.plan,
);

export function PlanVsActual({
  steps,
  now: nowProp,
  task,
  formatTime: time = formatTime,
  formatCost: cost = formatCost,
  title = "Plan vs actual",
  className,
}: PlanVsActualProps) {
  const titleId = useId();
  const [focus, setFocus] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const now = finite(nowProp) ?? 0;
  const normalized = steps.map((step) => ({
    ...step,
    plan: Math.max(0, finite(step.plan) ?? 0),
    start: finite(step.start),
    end: finite(step.end),
    cost: finite(step.cost),
    planCost: finite(step.planCost),
  }));
  const computed = compute(normalized, now);
  const planned = Math.max(0, ...computed.map((c) => c.pe));
  const eta = Math.max(0, ...computed.map((c) => c.ae));
  const finished = computed.filter((c) => c.status === "done").length === computed.length;
  const range = Math.max(planned, eta, now) * 1.22;
  let interval = Math.max(planned, eta) > 240000 ? 60000 : 30000;
  for (const step of TICK_STEPS) if (step > interval && range / interval > 10) interval = step;
  const end = Math.ceil(range / interval) * interval || interval;
  const ticks = Array.from({ length: Math.floor(end / interval) }, (_, i) => (i + 1) * interval).filter((t) => t < end);
  const [track, setTrack] = useState(0);
  const hasSteps = normalized.length > 0;

  useLayoutEffect(() => {
    const node = body.current?.querySelector(".ui-pvac__track");
    if (!node) return;
    const measure = () => setTrack(node.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasSteps]);

  const springValues: Record<string, number> = { eta };
  for (const c of computed) {
    springValues[`${c.step.id}:s`] = c.as;
    springValues[`${c.step.id}:e`] = c.ae;
  }
  const animated = useSpring(springValues, end * 0.012);
  const rows = computed.map((c) =>
    c.status === "waiting"
      ? {
          ...c,
          as: animated[`${c.step.id}:s`] ?? c.as,
          ae: animated[`${c.step.id}:e`] ?? c.ae,
        }
      : c,
  );
  const byId = new Map(rows.map((c) => [c.step.id, c]));
  const animatedEta = animated.eta ?? eta;
  const delta = eta - planned;
  const hasCost = normalized.some((s) => s.cost !== undefined || s.planCost !== undefined);
  const spent = normalized.reduce((sum, s) => sum + (s.cost ?? 0), 0);
  const budget = normalized.reduce((sum, s) => sum + (s.planCost ?? 0), 0);
  const focused = focus ? byId.get(focus) : undefined;
  const links = focused
    ? [
        ...(focused.step.deps ?? []).flatMap((id) => (byId.get(id) ? [[byId.get(id) as Computed, focused] as const] : [])),
        ...rows.filter((c) => c.step.deps?.includes(focused.step.id)).map((c) => [focused, c] as const),
      ]
    : [];
  const lit = new Set(links.flatMap(([from, to]) => [from.step.id, to.step.id]));
  const state = Math.abs(delta) < OVER ? "on" : delta > 0 ? "late" : "early";
  const verdict =
    Math.abs(delta) < OVER
      ? "On plan"
      : delta > 0
        ? `${signed(delta)} ${finished ? "late" : "behind"}`
        : `${signed(delta).slice(1)} ${finished ? "early" : "ahead"}`;

  return (
    <div
      className={["ui-pvac", className].filter(Boolean).join(" ")}
      style={{ "--ui-pvac-range": end, "--ui-pvac-rows": rows.length } as CSSProperties}
    >
      <header className="ui-pvac__head">
        <span className="ui-pvac__mark"><MarkIcon /></span>
        <span className="ui-pvac__title" id={titleId} dir="auto" title={title}>{title}</span>
        {task ? <span className="ui-pvac__task" dir="auto" title={task}>{task}</span> : null}
        <dl className="ui-pvac__stats">
          <div className="ui-pvac__stat" data-over={!finished && now > planned ? "" : undefined}>
            <dt>Time</dt>
            <dd>
              <b className="ui-pvac__live" data-live={finished ? undefined : ""}>{time(finished ? eta : now)}</b>
              <span> / {time(planned)}</span>
            </dd>
          </div>
          {hasCost ? (
            <div className="ui-pvac__stat" data-over={budget > 0 && spent > budget ? "" : undefined}>
              <dt>Cost</dt>
              <dd>
                <b className="ui-pvac__live" data-live={finished ? undefined : ""}>{cost(spent)}</b>
                {budget > 0 ? <span> / {cost(budget)}</span> : null}
              </dd>
            </div>
          ) : null}
        </dl>
        <span className="ui-pvac__verdict" data-state={state}>{verdict}</span>
      </header>

      <div
        ref={body}
        className="ui-pvac__body"
        role="list"
        aria-labelledby={titleId}
        data-focus={focus ? "" : undefined}
      >
        <div className="ui-pvac__layer" aria-hidden="true">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="ui-pvac__tick"
              data-flip={track > 0 && (tick / end) * track + 6 + time(tick).length * 7 > track ? "" : undefined}
              style={{ "--v": tick } as CSSProperties}
            >
              <span>{time(tick)}</span>
            </span>
          ))}
          {Math.abs(delta) >= OVER ? (
            <span
              className="ui-pvac__gap"
              data-state={delta > 0 ? "late" : "early"}
              style={barVars(Math.min(planned, animatedEta), Math.max(planned, animatedEta))}
            />
          ) : null}
          <span
            className="ui-pvac__finish"
            data-kind="plan"
            data-side={delta < 0 ? "right" : "left"}
            style={{ "--v": planned } as CSSProperties}
          >
            <span>Plan {time(planned)}</span>
          </span>
          <span
            className="ui-pvac__finish"
            data-kind="eta"
            data-side={delta < 0 ? "left" : "right"}
            data-state={state}
            data-hidden={Math.abs(delta) < OVER ? "" : undefined}
            style={{ "--v": animatedEta } as CSSProperties}
          >
            <span>{finished ? "Done" : "ETA"} {time(eta)}</span>
          </span>
          {!finished ? <span className="ui-pvac__now" style={{ "--v": now } as CSSProperties} /> : null}
        </div>

        <div className="ui-pvac__axis" aria-hidden="true">Step</div>

        {rows.map((row) => (
          <MiniRow
            key={row.step.id}
            p={row}
            now={row.status === "running" ? now : 0}
            wait={row.status === "waiting" ? Math.max(0, Math.round((row.as - now) / 1000)) : 0}
            range={end}
            track={track}
            focused={focus === row.step.id}
            lit={focus === row.step.id || lit.has(row.step.id)}
            formatTime={time}
            formatCost={cost}
            setFocus={setFocus}
          />
        ))}

        <div className="ui-pvac__links" aria-hidden="true">
          {links.map(([from, to]) => (
            <span
              key={`${from.step.id}-${to.step.id}`}
              className="ui-pvac__link"
              style={
                {
                  "--a0": from.as,
                  "--a1": from.ae,
                  "--b0": Math.max(from.ae, to.as),
                  "--from": from.index,
                  "--to": to.index,
                } as CSSProperties
              }
            />
          ))}
        </div>

        <div className="ui-pvac__foot" aria-hidden="true">
          <span className="ui-pvac__key" data-kind="plan">Plan</span>
          <span className="ui-pvac__key" data-kind="actual">Actual</span>
          <span className="ui-pvac__key" data-kind="over">Over plan</span>
        </div>
      </div>
    </div>
  );
}

export default PlanVsActual;
