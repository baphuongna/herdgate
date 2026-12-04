/* Adapted from Affect UI (components/usage-meter-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

/*
 * Usage Meter – plan usage and AI credits. A stacked meter by category, a daily sparkline, plan
 * limits and a button that grows more insistent as the credits run out. One animation loop rolls
 * numbers and widths together so they never disagree.
 */

export type UsagePart = { label: string; value: number; color?: string };
export type UsageLimit = { label: string; used: number; total?: number | null; unit?: string; decimals?: number };
export type UsageDay = { label: string; value: number | null };
export type UsagePeriod = { id: string; label: string };
export type UsageState = "ok" | "warn" | "limit";

export type UsageMeterProps = {
  /** Credits included in the plan – the bar's full width */
  total?: number;
  /** What the credits went into */
  used?: UsagePart[];
  /** Thin meters below, e.g. seats and storage */
  limits?: UsageLimit[];
  /** Options of the period switch */
  periods?: UsagePeriod[];
  /** Controlled period id */
  period?: string;
  /** Starting period when uncontrolled */
  defaultPeriod?: string;
  /** Called when a period is picked */
  onPeriodChange?: (id: string) => void;
  /** When the credits reset */
  resetAt?: Date | string | number;
  /** Usage per day for the sparkline; null for days still to come */
  daily?: UsageDay[];
  /** Called by the button with the current state */
  onUpgrade?: (state: UsageState) => void;
  /** Card title */
  title?: string;
  /** Plan name in front of the reset date */
  plan?: string;
  /** Unit of the main meter */
  unit?: string;
  /** Share (0–1) from which the meter and the limits warn */
  warnAt?: number;
  /** Button text while there is room left */
  upgradeLabel?: string;
  /** Button text near and at the limit */
  topUpLabel?: string;
  className?: string;
};

const SHADES = [
  "var(--ui-umc-c1)",
  "var(--ui-umc-c2)",
  "var(--ui-umc-c3)",
  "var(--ui-umc-c4)",
  "var(--ui-umc-c5)",
];
const nf = new Intl.NumberFormat("en-US");
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const fullDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

const fixed = (n: number, decimals: number) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const withUnit = (value: string, unit?: string) => (unit ? `${value}\u00a0${unit}` : value);
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

const DEFAULT_PERIODS: UsagePeriod[] = [
  { id: "month", label: "This month" },
  { id: "last", label: "Last month" },
  { id: "7d", label: "7 days" },
];
const DEFAULT_USED: UsagePart[] = [
  { label: "Chat", value: 3980 },
  { label: "Search", value: 1640 },
  { label: "Image", value: 1120 },
  { label: "API", value: 680 },
];
const DEFAULT_LIMITS: UsageLimit[] = [
  { label: "Seats", used: 8, total: 10 },
  { label: "Storage", used: 3.2, total: 5, unit: "GB" },
  { label: "Projects", used: 12, total: null },
];

// The sample shares the pro demo's daily shape: 22 counted days followed by 8 future stubs.
const DAILY_VALUES: (number | null)[] = [
  253, 356, 331, 275, 467, 166, 179, 392, 399, 357, 346, 476, 151, 181, 462, 531, 418, 342, 382, 239, 224, 493,
  null, null, null, null, null, null, null, null,
];
const DEFAULT_DAILY: UsageDay[] = (() => {
  const now = new Date();
  const first = addDays(now, -21);
  return DAILY_VALUES.map((value, i) => ({ label: shortDate.format(addDays(first, i)), value }));
})();

type Values = Record<string, number>;

const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return reduced;
}

/** One rAF loop drives every number and width; reduced motion jumps straight to the values. */
function useAnimated(targets: Values, started: boolean, reduced: boolean) {
  const [values, setValues] = useState<Values>(() =>
    Object.fromEntries(Object.keys(targets).map((key) => [key, 0])),
  );
  const current = useRef<Values>(values);
  const first = useRef(true);
  const signature = JSON.stringify(targets);

  useEffect(() => {
    const next = JSON.parse(signature) as Values;
    if (reduced) {
      current.current = next;
      return;
    }
    if (!started) return;

    const from = { ...current.current };
    const duration = first.current ? 1200 : 650;
    first.current = false;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = easeOutQuart(t);
      const out: Values = {};
      for (const key in next) out[key] = (from[key] ?? 0) + (next[key] - (from[key] ?? 0)) * eased;
      current.current = out;
      setValues(out);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [signature, started, reduced]);

  return (key: string) => (reduced ? (targets[key] ?? 0) : (values[key] ?? 0));
}

function resetText(date: Date) {
  const days = Math.ceil((date.getTime() - Date.now()) / 86400000);
  if (days <= 0) return "Resets today";
  if (days === 1) return "Resets tomorrow";
  if (days > 60) return `Resets ${fullDate.format(date)}`;
  return `Resets in ${days}\u00a0days`;
}

export function UsageMeter({
  total = 10000,
  used = DEFAULT_USED,
  limits = DEFAULT_LIMITS,
  periods = DEFAULT_PERIODS,
  period,
  defaultPeriod,
  onPeriodChange,
  resetAt,
  daily = DEFAULT_DAILY,
  onUpgrade,
  title = "Acme AI",
  plan = "Pro plan",
  unit = "credits",
  warnAt = 0.8,
  upgradeLabel = "Upgrade",
  topUpLabel = "Add credits",
  className,
}: UsageMeterProps) {
  const id = useId();
  const rootRef = useRef<HTMLElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const switchRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const actionInnerRef = useRef<HTMLSpanElement>(null);

  const [ownPeriod, setOwnPeriod] = useState(() => defaultPeriod ?? periods[0]?.id ?? "");
  const activePeriod = period ?? ownPeriod;
  const [part, setPart] = useState<string | null>(null);
  const [tipLabel, setTipLabel] = useState<string | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const [live, setLive] = useState("");
  const [started, setStarted] = useState(false);
  const reduced = useReducedMotion();

  const labels = used.map((item) => item.label);
  const parts = used.map((item) => ({
    ...item,
    color: item.color ?? SHADES[labels.indexOf(item.label) % SHADES.length],
  }));

  const sum = parts.reduce((n, item) => n + Math.max(0, num(item.value)), 0);
  const ratio = total > 0 ? sum / total : sum > 0 ? Infinity : 0;
  const state: UsageState = ratio >= 1 ? "limit" : ratio >= (Number.isFinite(warnAt) ? warnAt : 0.8) ? "warn" : "ok";
  const scale = Math.max(total, sum) || 1;
  const days = daily;
  const maxDay = Math.max(1, ...days.map((item) => num(item.value)));
  const counted = days.filter((item) => item.value !== null);
  const avgDay = counted.length ? counted.reduce((n, item) => n + num(item.value), 0) / counted.length : 0;

  const targets: Values = {
    used: sum,
    left: Math.max(0, total - sum),
    pct: Math.min(ratio * 100, 1000),
  };
  parts.forEach((item) => {
    targets[`r:${item.label}`] = Math.max(0, num(item.value));
  });
  limits.forEach((item) => {
    targets[`l:${item.label}`] = num(item.used);
  });
  days.forEach((item, i) => {
    targets[`d:${i}`] = num(item.value);
  });
  const animated = useAnimated(targets, started, reduced);

  useEffect(() => {
    const node = rootRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setStarted(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // The card and the button glide to their measured sizes when their contents change.
  useLayoutEffect(() => {
    const card = cardRef.current;
    const inner = innerRef.current;
    if (!card || !inner) return;
    const sync = () => {
      card.style.height = `${inner.offsetHeight}px`;
    };
    sync();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(sync);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const button = actionRef.current;
    const content = actionInnerRef.current;
    if (!button || !content) return;
    const sync = () => {
      button.style.width = `${content.offsetWidth}px`;
    };
    sync();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(sync);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const group = switchRef.current;
    const pill = pillRef.current;
    if (!group || !pill) return;
    const sync = () => {
      const active = group.querySelector<HTMLElement>('[aria-checked="true"]');
      if (!active || !active.offsetWidth) {
        pill.style.opacity = "0";
        return;
      }
      const first = !pill.dataset.ready;
      if (first) pill.style.transition = "none";
      pill.style.opacity = "1";
      pill.style.width = `${active.offsetWidth}px`;
      pill.style.height = `${active.offsetHeight}px`;
      pill.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
      if (first) {
        pill.dataset.ready = "1";
        void pill.offsetWidth;
        pill.style.transition = "";
      }
    };
    sync();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(sync);
    observer.observe(group);
    return () => observer.disconnect();
  });

  const previousState = useRef(state);
  useEffect(() => {
    if (previousState.current === state) return;
    previousState.current = state;
    setLive(
      state === "limit"
        ? `${title}: limit reached, ${nf.format(sum)} of ${nf.format(total)} ${unit} used`
        : state === "warn"
          ? `${title}: running low, ${Math.round(ratio * 100)}% of ${unit} used`
          : `${title}: ${nf.format(sum)} of ${nf.format(total)} ${unit} used`,
    );
  }, [state, title, sum, total, unit, ratio]);

  const segments: { label: string; color: string; width: number; left: number }[] = [];
  let offset = 0;
  parts.forEach((item) => {
    const width = (animated(`r:${item.label}`) / scale) * 100;
    segments.push({ label: item.label, color: item.color, width, left: offset });
    offset += width;
  });
  const hovered = segments.find((segment) => segment.label === tipLabel);
  const tipAt = hovered ? Math.min(100, Math.max(0, hovered.left + hovered.width / 2)) : 50;
  const shownPart = parts.find((item) => item.label === tipLabel);

  const showPart = (label: string | null) => {
    setPart(label);
    if (label) setTipLabel(label);
  };
  const barKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const labels = parts.filter((item) => num(item.value) > 0).map((item) => item.label);
    if (!labels.length) return;
    const index = labels.indexOf(part ?? "");
    if (event.key === "ArrowRight") showPart(labels[(index + 1) % labels.length]);
    else if (event.key === "ArrowLeft") showPart(labels[(index - 1 + labels.length) % labels.length]);
    else if (event.key === "Escape") showPart(null);
    else return;
    event.preventDefault();
  };
  const partAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 100;
    return segments.find((segment) => segment.width > 0 && x >= segment.left && x <= segment.left + segment.width)
      ?.label ?? null;
  };

  const sparkKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!days.length) return;
    if (event.key === "ArrowRight") setDay((i) => Math.min(days.length - 1, i === null ? 0 : i + 1));
    else if (event.key === "ArrowLeft") setDay((i) => Math.max(0, i === null ? days.length - 1 : i - 1));
    else if (event.key === "Escape") setDay(null);
    else return;
    event.preventDefault();
  };
  const dayAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.min(days.length - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * days.length)));
  };
  const selectedDay = day === null ? undefined : days[day];

  const pickPeriod = (next: string) => {
    if (next === activePeriod) return;
    if (period === undefined) setOwnPeriod(next);
    onPeriodChange?.(next);
    showPart(null);
    setDay(null);
  };
  const switchKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!periods.length) return;
    const index = periods.findIndex((option) => option.id === activePeriod);
    let next = -1;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % periods.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + periods.length) % periods.length;
    if (next < 0) return;
    event.preventDefault();
    pickPeriod(periods[next].id);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };

  const checked = periods.findIndex((option) => option.id === activePeriod);
  const tabbed = checked >= 0 ? checked : 0;
  const resetDate = resetAt === undefined ? null : new Date(resetAt);
  const due = resetDate && !Number.isNaN(resetDate.getTime()) ? resetDate : addDays(new Date(), 9);
  const dueText = resetText(due);
  const percent = animated("pct");

  return (
    <section
      ref={rootRef}
      className={["ui-umc", className].filter(Boolean).join(" ")}
      aria-labelledby={`${id}-title`}
      data-state={state}
    >
      <div className="ui-umc__card" ref={cardRef}>
        <div className="ui-umc__inner" ref={innerRef}>
          <header className="ui-umc__head">
            <div className="ui-umc__heading">
              <h3 id={`${id}-title`} className="ui-umc__title" title={title} dir="auto">
                {title}
              </h3>
              <p className="ui-umc__sub" title={[plan, dueText].filter(Boolean).join(" · ")}>
                {plan}
                {plan && <span className="ui-umc__sep">·</span>}
                <time dateTime={due.toISOString()} title={`Resets on ${shortDate.format(due)}`}>
                  {dueText}
                </time>
              </p>
            </div>
            {periods.length > 1 && (
              <div className="ui-umc__switch" role="radiogroup" aria-label="Period" ref={switchRef} onKeyDown={switchKey}>
                <span className="ui-umc__pill" aria-hidden="true" ref={pillRef} />
                {periods.map((option, i) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={option.id === activePeriod}
                    tabIndex={i === tabbed ? 0 : -1}
                    className="ui-umc__option"
                    title={option.label}
                    onClick={() => pickPeriod(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </header>

          <div className="ui-umc__figure">
            <p className="ui-umc__amount">
              <span className="ui-umc__big">{nf.format(Math.round(animated("used")))}</span>
              <span className="ui-umc__of">{withUnit(nf.format(total), unit)}</span>
            </p>
            <span className="ui-umc__pct" data-state={state}>
              {state !== "ok" && <span className="ui-umc__dot" aria-hidden="true" />}
              {percent > 999 ? ">999" : nf.format(Math.round(percent))}%
            </span>
          </div>

          <div
            className="ui-umc__bar"
            tabIndex={0}
            role="group"
            aria-label={`${nf.format(sum)} of ${nf.format(total)} ${unit} used – arrow keys read each category`}
            data-active={part ? "" : undefined}
            onKeyDown={barKey}
            onPointerMove={(event) => {
              if (event.pointerType === "mouse") showPart(partAt(event));
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") showPart(null);
            }}
            onPointerUp={(event) => {
              if (event.pointerType !== "mouse") {
                const label = partAt(event);
                showPart(label === part ? null : label);
              }
            }}
            onBlur={() => showPart(null)}
          >
            <div
              className="ui-umc__track"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={Math.min(sum, total)}
              aria-valuetext={`${nf.format(sum)} of ${nf.format(total)} ${unit}`}
            >
              {segments.map((segment) => (
                <span
                  key={segment.label}
                  className="ui-umc__seg"
                  data-active={segment.label === part || undefined}
                  style={{ width: `${segment.width}%`, background: segment.color }}
                />
              ))}
            </div>
            <div
              className="ui-umc__tip"
              data-open={shownPart ? "" : undefined}
              aria-live="polite"
              style={{ left: `${tipAt}%`, "--ui-umc-tip-x": `${-tipAt}%` } as CSSProperties}
            >
              {shownPart && (
                <>
                  <span className="ui-umc__tip-label">
                    <span className="ui-umc__swatch" style={{ background: shownPart.color }} />
                    <span className="ui-umc__tip-name" dir="auto">
                      {shownPart.label}
                    </span>
                  </span>
                  <span className="ui-umc__tip-value">
                    {withUnit(nf.format(Math.round(animated(`r:${shownPart.label}`))), unit)}
                    <span className="ui-umc__muted"> · {nf.format(Math.round(sum ? (num(shownPart.value) / sum) * 100 : 0))}%</span>
                  </span>
                </>
              )}
            </div>
          </div>

          <ul className="ui-umc__legend" aria-label="By category" data-active={part ? "" : undefined}>
            {parts.map((item) => (
              <li key={item.label} className="ui-umc__row">
                <div
                  className="ui-umc__item"
                  data-active={item.label === part || undefined}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") showPart(item.label);
                  }}
                  onPointerLeave={(event) => {
                    if (event.pointerType === "mouse") showPart(null);
                  }}
                  onPointerUp={(event) => {
                    if (event.pointerType !== "mouse") showPart(item.label === part ? null : item.label);
                  }}
                >
                  <span className="ui-umc__swatch" style={{ background: item.color }} />
                  <span className="ui-umc__label" title={item.label} dir="auto">
                    {item.label}
                  </span>
                  <span className="ui-umc__value">{nf.format(Math.round(animated(`r:${item.label}`)))}</span>
                  <span className="ui-umc__share">{nf.format(Math.round(sum ? (num(item.value) / sum) * 100 : 0))}%</span>
                </div>
              </li>
            ))}
          </ul>

          {days.length > 0 && (
            <div className="ui-umc__daily">
              <div className="ui-umc__daily-head">
                <span>Per day</span>
                <span className="ui-umc__daily-read" key={selectedDay ? `d${day}` : "avg"}>
                  {selectedDay ? (
                    <>
                      {selectedDay.label} · <b>{selectedDay.value === null ? "–" : nf.format(Math.round(selectedDay.value))}</b>
                    </>
                  ) : (
                    <>
                      Avg <b>{nf.format(Math.round(avgDay))}</b> / day
                    </>
                  )}
                </span>
              </div>
              <div
                className="ui-umc__spark"
                tabIndex={0}
                role="img"
                aria-label={`${title} per day, ${nf.format(Math.round(avgDay))} ${unit} on average – arrow keys read each day`}
                data-hover={day !== null || undefined}
                data-few={days.length <= 14 || undefined}
                data-many={days.length > 45 ? (days.length > 120 ? "dense" : "") : undefined}
                onKeyDown={sparkKey}
                onPointerMove={(event) => setDay(dayAt(event))}
                onPointerDown={(event) => setDay(dayAt(event))}
                onPointerLeave={(event) => {
                  if (event.pointerType === "mouse") setDay(null);
                }}
                onBlur={() => setDay(null)}
              >
                {days.map((item, i) => (
                  <span
                    key={`${item.label}-${i}`}
                    className="ui-umc__day"
                    data-future={item.value === null || undefined}
                    data-active={i === day || undefined}
                    style={{ "--i": i } as CSSProperties}
                  >
                    <span
                      style={
                        item.value === null
                          ? undefined
                          : { height: `${Math.max(4, (animated(`d:${i}`) / maxDay) * 100)}%` }
                      }
                    />
                  </span>
                ))}
              </div>
            </div>
          )}

          {limits.length > 0 && (
            <ul className="ui-umc__limits" aria-label="Plan limits" style={{ "--n": Math.min(3, limits.length) } as CSSProperties}>
              {limits.map((limit) => {
                const unlimited = limit.total == null || !Number.isFinite(limit.total);
                const decimals =
                  limit.decimals ??
                  (Number.isInteger(num(limit.used)) && (unlimited || Number.isInteger(limit.total)) ? 0 : 1);
                const usedText = fixed(animated(`l:${limit.label}`), decimals);
                const totalText = unlimited ? "∞" : fixed(limit.total as number, Number.isInteger(limit.total) ? 0 : decimals);
                const fraction = unlimited ? 0 : num(limit.used) / Math.max(limit.total as number, 1e-9);
                const limitState: UsageState = unlimited
                  ? "ok"
                  : fraction >= 1
                    ? "limit"
                    : fraction >= (Number.isFinite(warnAt) ? warnAt : 0.8)
                      ? "warn"
                      : "ok";
                return (
                  <li key={limit.label} className="ui-umc__limit" data-state={limitState}>
                    <span className="ui-umc__limit-label">
                      <span className="ui-umc__limit-name" title={limit.label} dir="auto">
                        {limit.label}
                      </span>
                      {limitState !== "ok" && (
                        <span className="ui-umc__dot" aria-label={limitState === "limit" ? "At the limit" : "Close to the limit"} />
                      )}
                    </span>
                    <span className="ui-umc__limit-value">
                      {usedText}
                      <span className="ui-umc__muted">{withUnit(` of ${totalText}`, limit.unit)}</span>
                    </span>
                    {unlimited ? (
                      <span className="ui-umc__thin" data-unlimited="" aria-label={`${limit.label}: ${usedText}, unlimited`} role="img" />
                    ) : (
                      <span
                        className="ui-umc__thin"
                        role="meter"
                        aria-label={limit.label}
                        aria-valuemin={0}
                        aria-valuemax={limit.total as number}
                        aria-valuenow={Math.min(num(limit.used), limit.total as number)}
                        aria-valuetext={`${usedText} of ${withUnit(totalText, limit.unit)}`}
                      >
                        <span style={{ width: `${Math.min(100, fraction * 100)}%` }} />
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="ui-umc__foot">
        <span className="ui-umc__status">
          {state !== "ok" && <span className="ui-umc__dot" aria-hidden="true" />}
          {state === "limit" ? (
            <>
              <b>Limit reached</b>
              {sum > total && <span className="ui-umc__muted">{withUnit(nf.format(sum - total), "over")}</span>}
            </>
          ) : (
            <>
              {state === "warn" && <b>Running low</b>}
              <span className={state === "warn" ? "ui-umc__muted" : undefined}>
                {withUnit(nf.format(Math.round(animated("left"))), unit)} left
              </span>
            </>
          )}
        </span>
        <button
          ref={actionRef}
          type="button"
          className="ui-umc__action"
          data-strong={state !== "ok" || undefined}
          onClick={() => onUpgrade?.(state)}
        >
          <span className="ui-umc__action-inner" ref={actionInnerRef}>
            <span className="ui-umc__action-text" key={state === "ok" ? "upgrade" : "top-up"}>
              {state === "ok" ? upgradeLabel : topUpLabel}
            </span>
          </span>
        </button>
      </div>
      <span className="ui-umc__live" aria-live="polite">
        {live}
      </span>
    </section>
  );
}
