/* Adapted from Affect UI (blocks/revenue-chat), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";

import {
  createElement,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { ChatComposer } from "../../components/chat-composer";
import { EmptyState, type HugeIcon } from "../../components/empty-state";
import { Loading, Skeleton } from "../../components/skeleton";
import { ModelUsage, type UsageCompany, type UsageMetric } from "../../components/model-usage";
import { TrendChart, type TrendSeries } from "../../components/trend-chart";

/*
 * Revenue Chat – a chat that answers questions about numbers with charts. KPI cards, a trend against
 * last year, a regional split and a forecast arrive under plain lines of text; drag across a line or
 * click a bar to ask about just that part, and a small field opens over the pick.
 */

/** An icon from Hugeicons, drawn inline */
export type RevenueIcon = HugeIcon;

export type TrendChartData = {
  kind: "trend";
  labels: string[];
  current: number[];
  previous: number[];
  mark?: { at: number; text: string };
};
export type ForecastChartData = {
  kind: "forecast";
  labels: string[];
  actual: number[];
  forecast: number[];
  target?: number;
};
export type SplitChartData = {
  kind: "split";
  title: string;
  previous?: number;
  since?: string;
  groups: { name: string; parts: { name: string; value: number }[] }[];
};
export type ChartData = TrendChartData | ForecastChartData | SplitChartData;

/** What is passed to `onAsk` when a question is about part of a chart */
export type ChartFocus = { chart: ChartData; from: number; to: number; label: string; detail: string };
export type Kpi = { label: string; value: string; change?: number };
export type Answer = {
  role: "assistant";
  text: string;
  kpis?: Kpi[];
  chart?: ChartData;
  caption?: string;
  sources?: string[];
  next?: string[];
};
export type UserTurn = { id?: string; role: "user"; text: string; quote?: string };
export type ChatTurn = UserTurn | (Answer & { id?: string });

export type RevenueChatProps = {
  /** How the screen answers – return an answer or a promise of one */
  onAsk?: (question: string, focus?: ChartFocus) => Answer | Promise<Answer>;
  /** The conversation so far */
  turns?: ChatTurn[];
  /** Gray lines, cards and chart in place of the conversation */
  loading?: boolean;
  /** A new chat – a short note and questions to start with */
  empty?: boolean;
  className?: string;
};

const TITLE = "Q3 revenue review";

const TREND_ANSWER: Answer = {
  role: "assistant",
  text: "Q3 closed at $1.24M – 18% more than a year ago. Growth was steady through August and jumped in the back-to-school week, then settled about 12% higher than before.",
  kpis: [
    { label: "Revenue", value: "$1.24M", change: 18.2 },
    { label: "New MRR", value: "$86K", change: 9.4 },
    { label: "Churn", value: "2.1%", change: -0.6 },
  ],
  chart: {
    kind: "trend",
    labels: Array.from({ length: 13 }, (_, index) => `W${27 + index}`),
    current: [82, 86, 84, 89, 91, 94, 93, 97, 134, 104, 102, 106, 109],
    previous: [74, 75, 73, 77, 78, 79, 81, 80, 84, 86, 85, 88, 90],
    mark: { at: 8, text: "Back to school · +38%" },
  },
  caption: "Weekly revenue · Q3 2026 against Q3 2025 · back to school in W35",
  sources: ["Stripe", "HubSpot"],
  next: ["Split it by region", "Forecast Q4", "Why did week 35 jump?"],
};

const REGION_ANSWER: Answer = {
  role: "assistant",
  text: "Europe still brings in half, but North America grew fastest – up 31% on last quarter. Asia-Pacific is small and flat.",
  chart: {
    kind: "split",
    title: "Q3 2026",
    previous: 1052_000,
    since: "Q2",
    groups: [
      { name: "Europe", parts: [{ name: "Business", value: 318_000 }, { name: "Pro", value: 196_000 }, { name: "Starter", value: 99_000 }] },
      { name: "North America", parts: [{ name: "Business", value: 236_000 }, { name: "Pro", value: 128_000 }, { name: "Starter", value: 57_000 }] },
      { name: "Asia-Pacific", parts: [{ name: "Pro", value: 74_000 }, { name: "Business", value: 52_000 }, { name: "Starter", value: 35_000 }] },
      { name: "Latin America", parts: [{ name: "Pro", value: 21_000 }, { name: "Starter", value: 14_000 }, { name: "Business", value: 9_000 }] },
    ],
  },
  caption: "Revenue by region, by plan",
  sources: ["Stripe"],
  next: ["Forecast Q4", "Which plans grew in North America?"],
};

const FORECAST_ANSWER: Answer = {
  role: "assistant",
  text: "At this pace Q4 lands around $1.41M – likely between $1.33M and $1.49M. That clears the $1.35M target unless churn doubles.",
  kpis: [
    { label: "Q4 forecast", value: "$1.41M", change: 13.7 },
    { label: "Likely range", value: "$1.33–1.49M" },
    { label: "Chance to hit target", value: "78%" },
  ],
  chart: {
    kind: "forecast",
    labels: ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    actual: [366, 399, 430],
    forecast: [430, 452, 468, 490],
    target: 450,
  },
  caption: "Monthly revenue · forecast from 18 months of history",
  sources: ["Stripe", "Forecast model"],
  next: ["What if churn doubles?", "Export as slides"],
};

const SAMPLE_TURNS: ChatTurn[] = [
  { id: "u1", role: "user", text: "How did revenue develop last quarter?" },
  { id: "a1", ...TREND_ANSWER },
];
const SAMPLE_ANSWERS: Record<string, Answer> = { "Split it by region": REGION_ANSWER, "Forecast Q4": FORECAST_ANSWER };

const money = (value: number) => (value === 0 ? "$0" : value >= 1e6 ? `$${+(value / 1e6).toFixed(2)}B` : value >= 1e3 ? `$${+(value / 1e3).toFixed(2)}M` : `$${Math.round(value)}K`);
const changeText = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(1)}%`;
/** Compact labels for the regional bars, as the source uses: $613k, $1.24M */
const compactRevenue = (value: number) => {
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${+(value / 1e12).toFixed(abs >= 1e13 ? 0 : 1)}T`;
  if (abs >= 1e9) return `${+(value / 1e9).toFixed(abs >= 1e10 ? 0 : 1)}B`;
  if (abs >= 1e6) return `${+(value / 1e6).toFixed(abs >= 1e7 ? 1 : 2)}M`;
  if (abs >= 1e3) return `${+(value / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}k`;
  return String(value < 10 ? +value.toFixed(1) : Math.round(value));
};
const revenueFormat = (value: number, metric: UsageMetric) => (metric === "cost" ? `$${compactRevenue(value)}` : String(Math.round(value)));
/** The split chart's axis uses finer steps than the generic Model Usage chart */
const revenueAxis = (value: number) => {
  if (value <= 0) return 1;
  const base = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) if (step * base >= value) return step * base;
  return 10 * base;
};
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The assistant's pixel mark – the nine dots twinkle while it works */
const PIXELS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const PIXEL_ON = [1, 0, 1, 1, 1, 1, 1, 0, 1];

function Mark({ busy }: { busy?: boolean }) {
  return (
    <span className="ui-rcb-mark" data-busy={busy || undefined} aria-hidden="true">
      {PIXEL_ON.map((on, index) => (
        <i key={index} data-on={on ? "" : undefined} style={{ animationDelay: `${PIXELS[index]}ms` }} />
      ))}
    </span>
  );
}

const line = { stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5" };
const ARROW: RevenueIcon = [["path", { d: "M9 6.65032C9 6.65032 15.9383 6.10759 16.9154 7.08463C17.8924 8.06167 17.3496 15 17.3496 15M16.5 7.5L6.5 17.5", ...line }]];
const QUOTE: RevenueIcon = [
  ["circle", { cx: "8.5", cy: "10.5", r: "1.5", stroke: "currentColor", strokeWidth: "1.5" }],
  ["circle", { cx: "14.5", cy: "15.5", r: "1.5", stroke: "currentColor", strokeWidth: "1.5" }],
  ["circle", { cx: "18.5", cy: "7.5", r: "1.5", stroke: "currentColor", strokeWidth: "1.5" }],
  ["path", { d: "M15.4341 14.2963L18 9M9.58251 11.5684L13.2038 14.2963M3 19L7.58957 11.8792", ...line }],
  ["path", { d: "M20 21H9C5.70017 21 4.05025 21 3.02513 19.9749C2 18.9497 2 17.2998 2 14V3", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5" }],
];
const COPY: RevenueIcon = [
  ["path", { d: "M7.5 14.5C7.5 11.2002 7.5 9.55025 8.52513 8.52513C9.55025 7.5 11.2002 7.5 14.5 7.5C17.7998 7.5 19.4497 7.5 20.4749 8.52513C21.5 9.55025 21.5 11.2002 21.5 14.5C21.5 17.7998 21.5 19.4497 20.4749 20.4749C19.4497 21.5 17.7998 21.5 14.5 21.5C11.2002 21.5 9.55025 21.5 8.52513 20.4749C7.5 19.4497 7.5 17.7998 7.5 14.5Z", ...line }],
  ["path", { d: "M7.5 16.5C6.10355 16.5 5.40533 16.5 4.84402 16.3036C3.83866 15.9518 3.0482 15.1613 2.69641 14.156C2.5 13.5947 2.5 12.8964 2.5 11.5V9.5C2.5 6.20017 2.5 4.55025 3.52513 3.52513C4.55025 2.5 6.20017 2.5 9.5 2.5H11.5C12.8964 2.5 13.5947 2.5 14.156 2.69641C15.1613 3.0482 15.9518 3.83866 16.3036 4.84402C16.5 5.40533 16.5 6.10355 16.5 7.5", ...line }],
];
const DOWNLOAD: RevenueIcon = [
  ["path", { d: "M16.9504 12.1817C17.1981 12.814 16.5076 13.5726 15.1267 15.0899C13.6702 16.6902 12.9201 17.4904 12 17.5C11.0799 17.4904 10.3298 16.6902 8.87331 15.0899C7.49239 13.5726 6.80193 12.814 7.04964 12.1817C7.05868 12.1586 7.06851 12.1359 7.0791 12.1135C7.34928 11.542 8.24477 11.5029 10 11.5002V4.99998C10 4.53501 10 4.30253 10.0511 4.11179C10.1898 3.59414 10.5941 3.1898 11.1118 3.05111C11.3025 3 11.535 3 12 3C12.4649 3 12.6974 3 12.8882 3.05111C13.4058 3.1898 13.8102 3.59414 13.9489 4.11179C14 4.30253 14 4.53501 14 4.99998V11.5002C15.7552 11.5029 16.6507 11.542 16.9209 12.1135C16.9315 12.1359 16.9413 12.1586 16.9504 12.1817Z", ...line }],
  ["path", { d: "M5.00006 21H19.0001", ...line }],
];
const REFRESH: RevenueIcon = [["path", { d: "M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12", ...line }]];
const THUMBS_UP: RevenueIcon = [
  ["path", { d: "M2 12.5C2 11.3954 2.89543 10.5 4 10.5C5.65685 10.5 7 11.8431 7 13.5V17.5C7 19.1569 5.65685 20.5 4 20.5C2.89543 20.5 2 19.6046 2 18.5V12.5Z", ...line }],
  ["path", { d: "M15.4787 7.80626L15.2124 8.66634C14.9942 9.37111 14.8851 9.72349 14.969 10.0018C15.0369 10.2269 15.1859 10.421 15.389 10.5487C15.64 10.7065 16.0197 10.7065 16.7791 10.7065H17.1831C19.7532 10.7065 21.0382 10.7065 21.6452 11.4673C21.7145 11.5542 21.7762 11.6467 21.8296 11.7437C22.2965 12.5921 21.7657 13.7351 20.704 16.0211C19.7297 18.1189 19.2425 19.1678 18.338 19.7852C18.2505 19.8449 18.1605 19.9013 18.0683 19.9541C17.116 20.5 15.9362 20.5 13.5764 20.5H13.0646C10.2057 20.5 8.77628 20.5 7.88814 19.6395C7 18.7789 7 17.3939 7 14.6239V13.6503C7 12.1946 7 11.4668 7.25834 10.8006C7.51668 10.1344 8.01135 9.58664 9.00069 8.49112L13.0921 3.96056C13.1947 3.84694 13.246 3.79012 13.2913 3.75075C13.7135 3.38328 14.3652 3.42464 14.7344 3.84235C14.774 3.8871 14.8172 3.94991 14.9036 4.07554C15.0388 4.27205 15.1064 4.37031 15.1654 4.46765C15.6928 5.33913 15.8524 6.37436 15.6108 7.35715C15.5838 7.46692 15.5488 7.5801 15.4787 7.80626Z", ...line }],
];

function Glyph({ icon, size = 16 }: { icon: RevenueIcon; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" focusable="false" width={size} height={size} strokeWidth={1.9} color="currentColor" aria-hidden="true">
      {icon.map(([tag, attrs], index) => {
        const { key, ...rest } = attrs;
        return createElement(tag, { ...rest, key: String(key ?? index) });
      })}
    </svg>
  );
}

const BLUE = "var(--rcb-blue)";
const GOOD = "var(--rcb-good)";
const SPLIT_COLORS = ["var(--aui-blue, #0190fe)", "var(--aui-purple, #a651f0)", "var(--aui-teal, #13b3a0)", "var(--aui-amber, #e8b000)", "var(--aui-pink, #ee3e9e)"];

function seriesOf(chart: Exclude<ChartData, SplitChartData>): TrendSeries[] {
  if (chart.kind === "trend") {
    return [
      { label: "This year", values: chart.current, color: BLUE },
      { label: "Last year", values: chart.previous, previous: true },
    ];
  }
  return [
    { label: "Revenue", values: [...chart.actual, ...chart.forecast.slice(1).map(() => null)], color: BLUE },
    { label: "Forecast", values: [...chart.actual.slice(0, -1).map(() => null), ...chart.forecast], color: BLUE, previous: true },
    ...(chart.target === undefined ? [] : [{ label: "Target", values: chart.labels.map(() => chart.target as number), color: GOOD, previous: true }]),
  ];
}

type Rect = { left: number; top: number; width: number; height: number };
type Pick = { from: number; to: number; rect: Rect; done: boolean; left: number };

/** The chart wrapped in a draggable click-to-ask layer */
function Askable({ chart, children, onAsk, active = null }: { chart: ChartData; children: ReactNode; onAsk?: (question: string, focus?: ChartFocus) => void; active?: number | null }) {
  const wrap = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const drag = useRef<{ start: number; plot: DOMRect } | null>(null);
  const anchor = useRef<number | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [text, setText] = useState("");

  const close = (refocus = false) => {
    setPick(null);
    setText("");
    anchor.current = null;
    if (refocus) wrap.current?.querySelector<HTMLElement>(".ui-muc__col[data-on], .ui-muc__col[tabindex='0'], [tabindex='0']")?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!pick?.done) return;
    const outside = (event: globalThis.PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [pick?.done]);

  useEffect(() => {
    if (pick?.done) field.current?.focus({ preventScroll: true });
  }, [pick?.done]);

  const count = chart.kind === "split" ? chart.groups.length : chart.labels.length;
  const rectOf = (from: number, to: number, plot: DOMRect): Rect => {
    const root = wrap.current!.getBoundingClientRect();
    const step = plot.width / Math.max(1, count - 1);
    const left = Math.max(plot.left, plot.left + from * step - step / 2);
    const right = Math.min(plot.right, plot.left + to * step + step / 2);
    return { left: left - root.left, top: plot.top - root.top, width: Math.max(4, right - left), height: plot.height };
  };
  const plotRect = () => wrap.current?.querySelector(".ui-trc__plot")?.getBoundingClientRect();
  const pickAt = (from: number, to: number, rect: Rect, done: boolean): Pick => ({
    from,
    to,
    rect,
    done,
    left: Math.max(150, Math.min((wrap.current?.clientWidth ?? 0) - 150, rect.left + rect.width / 2)),
  });

  useEffect(() => {
    const from = anchor.current;
    const plot = plotRect();
    if (from === null || active === null || !plot || pick?.done) return;
    const first = Math.min(from, active);
    const last = Math.max(from, active);
    setPick(pickAt(first, last, rectOf(first, last, plot), false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (chart.kind === "split" || (event.target as HTMLElement).closest(".ui-rcb-ask")) return;
    if (event.key === "Escape" && pick) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.key !== "Enter" || active === null) return;
    const plot = plotRect();
    if (!plot) return;
    event.preventDefault();
    if (anchor.current === null) {
      anchor.current = active;
      setPick(pickAt(active, active, rectOf(active, active, plot), false));
    } else {
      setPick((current) => (current ? { ...current, done: true } : current));
    }
  };

  const indexAt = (clientX: number, plot: DOMRect) => Math.max(0, Math.min(count - 1, Math.round(((clientX - plot.left) / Math.max(1, plot.width)) * (count - 1))));

  const dragHandlers =
    chart.kind === "split"
      ? {}
      : {
          onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
            const plot = (event.target as HTMLElement).closest<HTMLElement>(".ui-trc__plot");
            if (!plot || event.button !== 0) return;
            const rect = plot.getBoundingClientRect();
            const index = indexAt(event.clientX, rect);
            drag.current = { start: index, plot: rect };
            anchor.current = null;
            event.currentTarget.setPointerCapture(event.pointerId);
            setPick(pickAt(index, index, rectOf(index, index, rect), false));
            event.preventDefault();
          },
          onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
            const start = drag.current;
            if (!start) return;
            const index = indexAt(event.clientX, start.plot);
            const from = Math.min(start.start, index);
            const to = Math.max(start.start, index);
            setPick(pickAt(from, to, rectOf(from, to, start.plot), false));
          },
          onPointerUp: () => {
            if (!drag.current) return;
            drag.current = null;
            setPick((current) => (current ? { ...current, done: true } : current));
          },
        };

  const onBarClick = (event: MouseEvent<HTMLDivElement>) => {
    if (chart.kind !== "split") return;
    const col = (event.target as HTMLElement).closest<HTMLElement>(".ui-muc__col");
    if (!col || !wrap.current) return;
    const index = [...wrap.current.querySelectorAll<HTMLElement>(".ui-muc__col")].indexOf(col);
    const bar = (col.querySelector<HTMLElement>(".ui-muc__stack") ?? col).getBoundingClientRect();
    const root = wrap.current.getBoundingClientRect();
    setPick(pickAt(index, index, { left: bar.left - root.left - 6, top: bar.top - root.top - 6, width: bar.width + 12, height: bar.height + 12 }, true));
  };

  const info = pick ? describeFocus(chart, pick.from, pick.to) : null;
  const submit = (question: string) => {
    if (!pick || !info) return;
    onAsk?.(question.trim(), { chart, from: pick.from, to: pick.to, label: info.label, detail: info.detail });
    close();
  };

  return (
    <div
      ref={wrap}
      className="ui-rcb-askable"
      data-kind={chart.kind}
      data-dragging={(pick && !pick.done) || undefined}
      onClick={onBarClick}
      onKeyDown={onKeys}
      {...dragHandlers}
    >
      {children}
      {pick && (
        <span
          className="ui-rcb-pick"
          data-bar={chart.kind === "split" || undefined}
          style={{ left: pick.rect.left, top: pick.rect.top, width: pick.rect.width, height: pick.rect.height }}
          aria-hidden="true"
        />
      )}
      {pick?.done && info && (
        <div
          className="ui-rcb-ask"
          role="dialog"
          aria-label={`Ask about ${info.label}`}
          style={{ left: pick.left, top: pick.rect.top }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              close(true);
            }
          }}
        >
          <form
            className="ui-rcb-ask__field"
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              if (text.trim()) submit(text);
            }}
          >
            <input
              ref={field}
              value={text}
              placeholder={`Ask about ${info.label}…`}
              aria-label={`Ask about ${info.label} – ${info.detail}`}
              dir="auto"
              enterKeyHint="send"
              onChange={(event) => setText(event.target.value)}
            />
          </form>
        </div>
      )}
    </div>
  );
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const delta = (value: number, previous: number) => (previous ? ((value - previous) / previous) * 100 : 0);

/** What the picked stretch reads like, quoted above the follow-up question */
function describeFocus(chart: ChartData, from: number, to: number) {
  if (chart.kind === "split") {
    const group = chart.groups[from];
    const all = sum(chart.groups.map((entry) => sum(entry.parts.map((part) => part.value))));
    const value = sum(group.parts.map((part) => part.value));
    return { label: group.name, detail: `${money(value / 1e3)} · ${Math.round((value / all) * 100)}% of revenue` };
  }
  const label = from === to ? chart.labels[from] : `${chart.labels[from]} – ${chart.labels[to]}`;
  if (chart.kind === "trend") {
    const current = sum(chart.current.slice(from, to + 1));
    const previous = sum(chart.previous.slice(from, to + 1));
    return { label, detail: `${money(current)} · ${changeText(delta(current, previous))} on last year` };
  }
  const values = [...chart.actual, ...chart.forecast.slice(1)];
  return { label, detail: `${money(sum(values.slice(from, to + 1)))}${to >= chart.actual.length ? " · partly forecast" : ""}` };
}

/** A question about a picked part works out its own answer from the chart's numbers */
function answerForFocus(chart: ChartData, focus: { from: number; to: number; label: string }): Answer {
  if (chart.kind === "split") {
    const group = chart.groups[focus.from];
    const total = sum(group.parts.map((part) => part.value));
    const sorted = [...group.parts].sort((a, b) => b.value - a.value);
    return {
      role: "assistant",
      text: `${group.name} brought in ${money(total / 1e3)} in ${chart.title}. ${sorted[0].name} is its biggest plan with ${Math.round((sorted[0].value / total) * 100)}% – ${sorted[sorted.length - 1].name} is still small at ${money(sorted[sorted.length - 1].value / 1e3)}.`,
      kpis: sorted.map((part) => ({ label: part.name, value: money(part.value / 1e3) })),
      chart: {
        kind: "split",
        title: `${group.name} · ${chart.title}`,
        groups: sorted.map((part) => ({ name: part.name, parts: [{ name: part.name, value: part.value }] })),
      },
      caption: `${group.name} by plan`,
      sources: ["Stripe"],
      next: ["Forecast Q4"],
    };
  }
  if (chart.kind === "trend") {
    const current = chart.current.slice(focus.from, focus.to + 1);
    const previous = chart.previous.slice(focus.from, focus.to + 1);
    const crossed = chart.mark && chart.mark.at >= focus.from && chart.mark.at <= focus.to;
    const change = delta(sum(current), sum(previous));
    return {
      role: "assistant",
      text: `${focus.label} made ${money(sum(current))} – ${changeText(change)} on the same weeks last year.${crossed ? ` Most of the gap is the back-to-school week, when the annual plans on discount sold ${changeText(delta(chart.current[chart.mark!.at], chart.previous[chart.mark!.at]))} more.` : " Growth here is steady – no single week stands out."}`,
      kpis: [
        { label: "This year", value: money(sum(current)) },
        { label: "Last year", value: money(sum(previous)) },
        { label: "Change", value: changeText(change) },
      ],
      chart: current.length > 1 ? { kind: "trend", labels: chart.labels.slice(focus.from, focus.to + 1), current, previous } : undefined,
      caption: `Weekly revenue · ${focus.label}`,
      sources: ["Stripe"],
      next: ["Split it by region", "Forecast Q4"],
    };
  }
  const values = [...chart.actual, ...chart.forecast.slice(1)].slice(focus.from, focus.to + 1);
  const partlyForecast = focus.to >= chart.actual.length;
  return {
    role: "assistant",
    text: `${focus.label} adds up to ${money(sum(values))}${partlyForecast ? ", most of it still forecast – the closer to December, the wider the range" : ""}. ${chart.target === undefined ? "" : `That's ${values.filter((value) => value >= chart.target!).length} of ${values.length} months at or above the ${money(chart.target)} monthly target.`}`,
    kpis: [
      { label: "Total", value: money(sum(values)) },
      { label: "Per month", value: money(sum(values) / values.length) },
    ],
    sources: ["Stripe", "Forecast model"],
    next: ["What if churn doubles?"],
  };
}

function ChartBlock({ chart, caption, onAsk }: { chart: ChartData; caption?: string; onAsk?: (question: string, focus?: ChartFocus) => void }) {
  if (chart.kind === "split") {
    const companies: UsageCompany[] = chart.groups.map((group, index) => ({
      id: group.name,
      name: group.name,
      color: SPLIT_COLORS[index % SPLIT_COLORS.length],
      models: group.parts.map((part) => ({ id: part.name, name: part.name, usage: { cost: part.value } })),
    }));
    return (
      <div className="ui-rcb-usage-wrap">
        <Askable chart={chart} onAsk={onAsk}>
          <ModelUsage
            className="ui-rcb-usage"
            title={chart.title}
            previous={chart.previous === undefined ? undefined : { cost: chart.previous }}
            since={chart.since ? `since ${chart.since}` : undefined}
            metrics={["cost"]}
            defaultMetric="cost"
            format={revenueFormat}
            axisMax={revenueAxis(Math.max(0, ...companies.map((company) => sum(company.models.map((model) => model.usage.cost ?? 0)))))}
            companies={companies}
          />
        </Askable>
        <p className="ui-rcb-hint">
          <span className="ui-rcb-hint__mouse">Click</span>
          <span className="ui-rcb-hint__touch">Tap</span> a bar to ask about it
        </p>
      </div>
    );
  }
  return <TrendBlock chart={chart} caption={caption} onAsk={onAsk} />;
}

function TrendBlock({ chart, caption, onAsk }: { chart: Exclude<ChartData, SplitChartData>; caption?: string; onAsk?: (question: string, focus?: ChartFocus) => void }) {
  const [active, setActive] = useState<number | null>(null);
  const series = seriesOf(chart);
  return (
    <figure className="ui-rcb-figure">
      <figcaption className="ui-rcb-figure__head">
        <span>{caption}</span>
        <span className="ui-rcb-legend">
          {series.map((entry) => (
            <span key={entry.label}>
              <i style={{ background: entry.color ?? "var(--rcb-gray)" }} data-dashed={entry.previous || undefined} />
              {entry.label}
            </span>
          ))}
        </span>
      </figcaption>
      <Askable chart={chart} onAsk={onAsk} active={active}>
        <TrendChart
          onIndexChange={setActive}
          labels={chart.labels}
          series={series}
          variant={chart.kind === "trend" ? "area" : "line"}
          format={money}
          height={190}
          zero={false}
          defaultIndex={chart.kind === "trend" ? chart.mark?.at : chart.actual.length - 1}
          label={caption ?? "Revenue"}
        />
      </Askable>
      <p className="ui-rcb-hint">
        <span className="ui-rcb-hint__mouse">Drag across</span>
        <span className="ui-rcb-hint__touch">Slide a finger across</span> the chart to ask about those {chart.kind === "trend" ? "weeks" : "months"}
        <span className="ui-rcb-hint__keys"> – or press Enter, move with ← →, then Enter again</span>
      </p>
    </figure>
  );
}

function AnswerView({
  turn,
  live,
  onAsk,
  onCopy,
}: {
  turn: Answer & { id?: string };
  live: boolean;
  onAsk: (question: string, focus?: ChartFocus) => void;
  onCopy: (text: string) => void;
}) {
  const words = turn.text.split(" ");
  const [shown, setShown] = useState(live && !reduced() ? 0 : words.length);
  useEffect(() => {
    if (shown >= words.length) return;
    const timer = window.setTimeout(() => setShown((count) => count + 1), 28);
    return () => window.clearTimeout(timer);
  }, [shown, words.length]);
  const done = shown >= words.length;

  return (
    <article className="ui-rcb-answer" aria-busy={!done || undefined}>
      <Mark busy={!done} />
      <div className="ui-rcb-answer__body">
        <p className="ui-rcb-text">
          {words.slice(0, shown).join(" ")}
          {!done && <span className="ui-rcb-caret" aria-hidden="true" />}
        </p>
        {done && (
          <div className="ui-rcb-out">
            {turn.kpis && (
              <div className="ui-rcb-kpis">
                {turn.kpis.map((kpi, index) => (
                  <div key={kpi.label} className="ui-rcb-kpi" style={{ animationDelay: `${index * 70}ms` } as CSSProperties}>
                    <span className="ui-rcb-kpi__label">{kpi.label}</span>
                    <span className="ui-rcb-kpi__value" title={kpi.value}>
                      {kpi.value}
                    </span>
                    {kpi.change !== undefined && (
                      <span className="ui-rcb-kpi__change" data-good={(kpi.label === "Churn" ? kpi.change < 0 : kpi.change > 0) || undefined}>
                        {changeText(kpi.change)} vs. last {kpi.label.includes("Q4") ? "quarter" : "year"}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
            {turn.chart && <ChartBlock chart={turn.chart} caption={turn.caption} onAsk={onAsk} />}
            <div className="ui-rcb-foot">
              {turn.sources && (
                <span className="ui-rcb-sources">
                  From
                  {turn.sources.map((source) => (
                    <span key={source} className="ui-rcb-source">
                      {source}
                    </span>
                  ))}
                </span>
              )}
              <span className="ui-rcb-acts">
                <button type="button" className="ui-rcb-icon" aria-label="Copy answer" data-tip="Copy" onClick={() => onCopy(turn.text)}>
                  <Glyph icon={COPY} size={14} />
                </button>
                <button type="button" className="ui-rcb-icon" aria-label="Download chart" data-tip="Download">
                  <Glyph icon={DOWNLOAD} size={14} />
                </button>
                <button type="button" className="ui-rcb-icon" aria-label="Good answer" data-tip="Good answer">
                  <Glyph icon={THUMBS_UP} size={14} />
                </button>
                <button type="button" className="ui-rcb-icon" aria-label="Try again" data-tip="Try again">
                  <Glyph icon={REFRESH} size={14} />
                </button>
              </span>
            </div>
            {turn.next?.length ? (
              <div className="ui-rcb-next" aria-label="Ask next">
                {turn.next.map((question) => (
                  <button key={question} type="button" onClick={() => onAsk(question)}>
                    {question}
                    <Glyph icon={ARROW} size={13} />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </article>
  );
}

export function RevenueChat({ turns = SAMPLE_TURNS, onAsk, loading, empty, className }: RevenueChatProps) {
  const [messages, setMessages] = useState<ChatTurn[]>(turns);
  useEffect(() => setMessages(turns), [turns]); // eslint-disable-line react-hooks/set-state-in-effect -- keep the conversation in step with the `turns` prop
  const [pending, setPending] = useState<string | null>(null);
  const [latest, setLatest] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
  const shown = empty ? [] : messages;

  useEffect(() => {
    const element = thread.current;
    if (!element || !latest) return;
    const interval = window.setInterval(() => element.scrollTo({ top: element.scrollHeight, behavior: reduced() ? "auto" : "smooth" }), 400);
    const timeout = window.setTimeout(() => window.clearInterval(interval), 5000);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [latest]);

  const ask = async (question: string, focus?: ChartFocus) => {
    const text = question.trim();
    if (!text || pending) return;
    // eslint-disable-next-line react-hooks/purity -- ids are made in an event handler, not during render
    const userId = `u${Date.now()}`;
    setMessages((current) => [...current, { id: userId, role: "user", text, quote: focus ? `${focus.label} · ${focus.detail}` : undefined }]);
    setPending(text);
    window.setTimeout(() => thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: "smooth" }), 30);
    const sample = focus
      ? answerForFocus(focus.chart, focus)
      : (SAMPLE_ANSWERS[text] ?? { role: "assistant" as const, text: "I can only answer the sample questions here – connect your revenue data to ask anything.", next: Object.keys(SAMPLE_ANSWERS) });
    const [answer] = await Promise.all([
      Promise.resolve(onAsk ? onAsk(text, focus) : sample),
      new Promise<void>((resolve) => window.setTimeout(resolve, reduced() ? 0 : 1400)),
    ]);
    setPending(null);
    // eslint-disable-next-line react-hooks/purity -- ids are made after the answer resolves, not during render
    const answerId = `a${Date.now()}`;
    setLatest(answerId);
    setMessages((current) => [...current, { id: answerId, ...answer }]);
  };

  const copy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className={["ui-rcb", className].filter(Boolean).join(" ")}>
      <h2 className="ui-rcb-sr">{empty ? "New chat" : TITLE}</h2>
      <div ref={thread} className="ui-rcb-thread">
        <div className="ui-rcb-col">
          {loading ? (
            <Loading label="Loading the chat" className="ui-rcb-turns">
              <div className="ui-rcb-user ui-rcb-user--skel">
                <Skeleton width={220} height={10} />
              </div>
              <div className="ui-rcb-answer">
                <Skeleton width={16} height={16} radius={4} />
                <div className="ui-rcb-answer__body">
                  <Skeleton width="96%" height={10} />
                  <Skeleton width="80%" height={10} />
                  <div className="ui-rcb-kpis">{[0, 1, 2].map((index) => <Skeleton key={index} width="100%" height={84} radius={12} />)}</div>
                  <Skeleton width="100%" height={268} radius={14} />
                </div>
              </div>
            </Loading>
          ) : shown.length === 0 ? (
            <div className="ui-rcb-start">
              <EmptyState
                bare
                title="Ask about your revenue"
                text="Answers come with charts – trends, splits and forecasts from your Stripe and HubSpot data."
                action={
                  <div className="ui-rcb-next ui-rcb-next--start">
                    {["How did revenue develop last quarter?", ...Object.keys(SAMPLE_ANSWERS)].map((question) => (
                      <button
                        key={question}
                        type="button"
                        onClick={() => {
                          if (question in SAMPLE_ANSWERS) void ask(question);
                          else {
                            setMessages(SAMPLE_TURNS);
                            setLatest("a1");
                          }
                        }}
                      >
                        {question}
                        <Glyph icon={ARROW} size={13} />
                      </button>
                    ))}
                  </div>
                }
              />
            </div>
          ) : (
            <div className="ui-rcb-turns">
              {shown.map((turn) =>
                turn.role === "user" ? (
                  <div key={turn.id} className="ui-rcb-user-wrap">
                    {turn.quote && (
                      <p className="ui-rcb-quote" dir="auto">
                        <Glyph icon={QUOTE} size={12} />
                        {turn.quote}
                      </p>
                    )}
                    <p className="ui-rcb-user" dir="auto">
                      {turn.text}
                    </p>
                  </div>
                ) : (
                  <AnswerView key={turn.id} turn={turn} live={latest === turn.id} onAsk={(question, focus) => void ask(question, focus)} onCopy={copy} />
                ),
              )}
              {pending && (
                <div className="ui-rcb-answer ui-rcb-answer--thinking" role="status">
                  <Mark busy />
                  <span className="ui-rcb-thinking">Reading Stripe and HubSpot…</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="ui-rcb-composer">
        <ChatComposer placeholder="Ask about revenue, customers or plans…" onSend={(message) => void ask(message)} />
      </div>
      <span className="ui-rcb-sr" aria-live="polite">
        {copied ? "Copied" : pending ? "Working on it" : ""}
      </span>
    </div>
  );
}

export default RevenueChat;
