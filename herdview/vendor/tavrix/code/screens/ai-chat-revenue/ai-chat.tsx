/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  TrendChart,
  type TrendChartProps,
  type TrendSeries,
} from "../../components/trend-chart";
import {
  AppShell,
  EmptyState,
  Icon,
  Loading,
  Skeleton,
  type AppShellProps,
  type ShellChat,
} from "../app-shell";
import {
  ArrowUpRight01Icon,
  Copy01Icon,
  Download04Icon,
} from "../app-shell/icons";
import { RefreshIcon } from "../crm/icons";
import { sampleChats } from "../agent-chat/chat";
import { ChatComposer } from "../../components/chat-composer";
import { ChartLineData02Icon, ThumbsUpIcon } from "./icons";
import { ModelUsage as ScreenModelUsage } from "../../components/model-usage";

/*
 * The AI-chat layout upstream gives its data-chat screens (AI Chat / Revenue, AI Chat / Spend Planner): a chat in the
 * App Shell whose answers come as cards – a pixel mark, the text typed out word by word, KPI tiles, a chart you can
 * ask about (drag across a trend or forecast, click a bar of a split), sources, actions and follow-up questions.
 * Upstream inlines the same code in each screen with its own class prefix (ui-rva, ui-spc); here it is shared and
 * takes the prefix, so each screen keeps its own stylesheet (`.ui-rva-*` rules in ai-chat-revenue/index.css).
 * The CSS variables the code references inline are `--<prefix without "ui-">-*` (`--rva-blue`, `--rva-good`, `--rva-gray`).
 */

/* ── Data ─────────────────────────────────────────────────────────────────────────────────────────── */

/** Weekly values this year against last year; `mark` labels one week */
export type AiChatTrend = {
  kind: "trend";
  labels: string[];
  current: number[];
  previous: number[];
  mark?: { at: number; text: string };
};
/** Actual months, then the forecast starting at the last actual value; an optional monthly target */
export type AiChatForecast = {
  kind: "forecast";
  labels: string[];
  actual: number[];
  forecast: number[];
  target?: number;
};
/** Stacked bars (Model Usage) – one bar per group, one segment per part; values in raw units */
export type AiChatSplit = {
  kind: "split";
  title: string;
  /** Total of the period before, for the change badge */
  previous?: number;
  since?: string;
  groups: {
    name: string;
    color?: string;
    logo?: ReactNode;
    parts: { name: string; value: number }[];
  }[];
};
export type AiChatChart = AiChatTrend | AiChatForecast | AiChatSplit;

export type AiChatKpi = {
  label: string;
  value: string;
  /** Percent change; shown as "+18.2% vs. <since>" */
  change?: number;
  since?: string;
  /** The change is good when negative (churn, cost) */
  goodWhenDown?: boolean;
};

/**
 * A chart a screen draws itself in the chart slot of an answer (AI Chat / Spend Planner's plan). `render` gets the
 * answer's caption and the screen's ask function; it isn't askable by drag or click.
 */
export type AiChatCustomChart = {
  kind: "custom";
  render: (props: { caption?: string; onAsk: AiChatAsk }) => ReactNode;
};

export type AiChatAnswer = {
  role: "assistant";
  text: string;
  kpis?: AiChatKpi[];
  chart?: AiChatChart | AiChatCustomChart;
  caption?: string;
  sources?: string[];
  /** Follow-up questions under the answer */
  next?: string[];
};
export type AiChatTurn = (
  { role: "user"; text: string; quote?: string } | AiChatAnswer
) & { id: string };

/** A part of a chart the reader picked: indexes, plus the label and detail `describe` gave it */
export type AiChatPick = {
  chart: AiChatChart;
  from: number;
  to: number;
  label: string;
  detail: string;
};

/** What one screen brings: its prefix, texts, sample answers and how it reads a picked part of a chart */
export type AiChatConfig = {
  /** Class prefix, e.g. "ui-rva" */
  prefix: string;
  /** The chat's title (sidebar, active item, screen heading) */
  title: string;
  /** Project folder of the chat in the sidebar */
  folder: string;
  /** The sidebar chat id */
  chatId: string;
  /** The conversation the screen opens with */
  intro: AiChatTurn[];
  /** Scripted answers by question */
  replies: Record<string, AiChatAnswer>;
  /** Questions on the empty start page; one not in `replies` replays `intro` */
  starters: string[];
  /** Answer to anything else */
  fallback: AiChatAnswer;
  /** Label and detail for a picked part of a chart (`from`/`to` are indexes) */
  describe: (
    chart: AiChatChart,
    from: number,
    to: number,
  ) => { label: string; detail: string };
  /** The answer to a question about a picked part */
  answerPick: (text: string, pick: AiChatPick) => AiChatAnswer;
  /** Chart values on the axis and in the tooltip */
  format: (value: number) => string;
  /** The forecast's actual series and the accessible name of a chart without a caption, e.g. "Revenue" */
  chartLabel: string;
  /** Legend of a trend's two series, e.g. ["This year", "Last year"] */
  trendLabels: [string, string];
  /** While an answer is coming, e.g. "Reading Stripe and HubSpot…" */
  thinking: string;
  placeholder: string;
  start: { title: string; text: string };
};

export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
/** Percent change from `before` to `now` (0 when there is nothing before) */
export const growth = (now: number, before: number) =>
  before ? ((now - before) / before) * 100 : 0;
/** "+18.2%", "−0.6%" (a real minus sign) */
export const formatChange = (n: number) =>
  `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}%`;

const reduceMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const vars = (prefix: string) => `--${prefix.replace(/^ui-/, "")}`;
const PALETTE = [
  "var(--aui-blue, #0190fe)",
  "var(--aui-purple, #a651f0)",
  "var(--aui-teal, #13b3a0)",
  "var(--aui-amber, #e8b000)",
  "var(--aui-pink, #ee3e9e)",
];

/* ── Mark ─────────────────────────────────────────────────────────────────────────────────────────── */

const MARK_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const MARK_ON = [1, 0, 1, 1, 1, 1, 1, 0, 1];

/** The assistant's 3 × 3 pixel mark; pulses while busy */
export function AiChatMark({
  prefix,
  busy,
}: {
  prefix: string;
  busy?: boolean;
}) {
  return (
    <span
      className={`${prefix}-mark`}
      data-busy={busy || undefined}
      aria-hidden="true"
    >
      {MARK_ON.map((on, i) => (
        <i
          key={i}
          data-on={on ? "" : undefined}
          style={{ animationDelay: `${MARK_DELAYS[i]}ms` }}
        />
      ))}
    </span>
  );
}

/* ── Charts ───────────────────────────────────────────────────────────────────────────────────────── */

/** Asks a question: with a pick it is about that part of a chart; `quote` shows above the question instead */
export type AiChatAsk = (
  text: string,
  pick?: AiChatPick,
  quote?: string,
) => void;
type Ask = AiChatAsk;

function seriesOf(
  chart: AiChatTrend | AiChatForecast,
  config: AiChatConfig,
): TrendSeries[] {
  const blue = `var(${vars(config.prefix)}-blue)`;
  if (chart.kind === "trend")
    return [
      { label: config.trendLabels[0], values: chart.current, color: blue },
      { label: config.trendLabels[1], values: chart.previous, previous: true },
    ];
  return [
    {
      label: config.chartLabel,
      values: [...chart.actual, ...chart.forecast.slice(1).map(() => null)],
      color: blue,
    },
    {
      label: "Forecast",
      values: [...chart.actual.slice(0, -1).map(() => null), ...chart.forecast],
      color: blue,
      previous: true,
    },
    ...(chart.target === undefined
      ? []
      : [
          {
            label: "Target",
            values: chart.labels.map(() => chart.target ?? null),
            color: `var(${vars(config.prefix)}-good)`,
            previous: true,
          },
        ]),
  ];
}

function Hint({
  prefix,
  mouse,
  touch,
  children,
}: {
  prefix: string;
  mouse: string;
  touch: string;
  children: ReactNode;
}) {
  return (
    <p className={`${prefix}-hint`}>
      <span className={`${prefix}-hint__mouse`}>{mouse}</span>
      <span className={`${prefix}-hint__touch`}>{touch}</span>
      {children}
    </p>
  );
}

/** A chart in an answer: a split as Model Usage bars, a trend or forecast as a Trend Chart figure */
export function AiChatChartView({
  config,
  chart,
  caption,
  onAsk,
}: {
  config: AiChatConfig;
  chart: AiChatChart;
  caption?: string;
  onAsk: Ask;
}) {
  const p = config.prefix;
  if (chart.kind === "split")
    return (
      <div className={`${p}-usage-wrap`}>
        <AiChatAskable config={config} chart={chart} onAsk={onAsk}>
          <ScreenModelUsage
            className={`${p}-usage`}
            title={chart.title}
            previous={
              chart.previous === undefined
                ? undefined
                : { cost: chart.previous }
            }
            since={chart.since}
            metrics={["cost"]}
            companies={chart.groups.map((g, i) => ({
              id: g.name,
              name: g.name,
              logo: g.logo,
              color: g.color ?? PALETTE[i % PALETTE.length],
              models: g.parts.map((part) => ({
                id: part.name,
                name: part.name,
                usage: { cost: part.value },
              })),
            }))}
          />
        </AiChatAskable>
        <Hint prefix={p} mouse="Click" touch="Tap">
          {" a bar to ask about it"}
        </Hint>
      </div>
    );
  const series = seriesOf(chart, config);
  return (
    <figure className={`${p}-figure`}>
      <figcaption className={`${p}-figure__head`}>
        <span>{caption}</span>
        <span className={`${p}-legend`}>
          {series.map((s) => (
            <span key={s.label}>
              <i
                style={{ background: s.color ?? `var(${vars(p)}-gray)` }}
                data-dashed={s.previous || undefined}
              />
              {s.label}
            </span>
          ))}
        </span>
      </figcaption>
      <AiChatAskable
        config={config}
        chart={chart}
        onAsk={onAsk}
        trend={{
          labels: chart.labels,
          series,
          variant: chart.kind === "trend" ? "area" : "line",
          format: config.format,
          height: 190,
          zero: false,
          defaultIndex:
            chart.kind === "trend" ? chart.mark?.at : chart.actual.length - 1,
          label: caption ?? config.chartLabel,
        }}
      />
      <Hint prefix={p} mouse="Drag across" touch="Slide a finger across">
        {" the chart to ask about those "}
        {chart.kind === "trend" ? "weeks" : "months"}
        <span className={`${p}-hint__keys`}>
          {" – or press Enter, move with ← →, then Enter again"}
        </span>
      </Hint>
    </figure>
  );
}

type Rect = { left: number; top: number; width: number; height: number };
type Picked = {
  from: number;
  to: number;
  rect: Rect;
  done: boolean;
  width: number;
};

/**
 * Makes a chart askable: drag across a trend/forecast (or Enter, ← →, Enter) or click a split's bar, and a small
 * field opens above the picked part; what you type there is asked with the pick. Escape or a press outside closes it.
 * Pass `trend` (Trend Chart props) to render the chart it tracks for the keyboard pick, or `children` (Model Usage).
 */
export function AiChatAskable({
  config,
  chart,
  onAsk,
  trend,
  children,
}: {
  config: AiChatConfig;
  chart: AiChatChart;
  onAsk: Ask;
  trend?: Omit<TrendChartProps, "onIndexChange">;
  children?: ReactNode;
}) {
  const p = config.prefix;
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ start: number; plot: DOMRect } | null>(null);
  const anchor = useRef<number | null>(null);
  const active = useRef<number | null>(null);
  const [pick, setPick] = useState<Picked | null>(null);
  const [draft, setDraft] = useState("");

  const close = (refocus = false) => {
    setPick(null);
    setDraft("");
    anchor.current = null;
    if (refocus)
      rootRef.current
        ?.querySelector<HTMLElement>(
          ".ui-muc__col[data-on], .ui-muc__col[tabindex='0'], [tabindex='0']",
        )
        ?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!pick?.done) return;
    const outside = (e: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [pick?.done]);

  useEffect(() => {
    if (pick?.done) inputRef.current?.focus({ preventScroll: true });
  }, [pick?.done]);

  const count =
    chart.kind === "split" ? chart.groups.length : chart.labels.length;
  const width = () => rootRef.current?.clientWidth ?? 0;
  const rectFor = (from: number, to: number, plot: DOMRect): Rect => {
    const root = rootRef.current!.getBoundingClientRect();
    const step = plot.width / Math.max(1, count - 1);
    const left = Math.max(plot.left, plot.left + from * step - step / 2);
    const right = Math.min(plot.right, plot.left + to * step + step / 2);
    return {
      left: left - root.left,
      top: plot.top - root.top,
      width: Math.max(4, right - left),
      height: plot.height,
    };
  };
  const plotRect = () =>
    rootRef.current?.querySelector(".ui-trc__plot")?.getBoundingClientRect();
  const indexAt = (x: number, plot: DOMRect) =>
    Math.max(
      0,
      Math.min(
        count - 1,
        Math.round(((x - plot.left) / Math.max(1, plot.width)) * (count - 1)),
      ),
    );

  /* Keyboard: Enter on a highlighted point starts a pick, moving extends it, Enter again opens the field */
  const onIndexChange = (index: number | null) => {
    active.current = index;
    const start = anchor.current;
    const plot = plotRect();
    if (start === null || index === null || !plot) return;
    const from = Math.min(start, index);
    const to = Math.max(start, index);
    setPick((cur) =>
      cur?.done
        ? cur
        : {
            from,
            to,
            rect: rectFor(from, to, plot),
            done: false,
            width: width(),
          },
    );
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (
      chart.kind === "split" ||
      (e.target as HTMLElement).closest(`.${p}-ask`)
    )
      return;
    if (e.key === "Escape" && pick) {
      e.preventDefault();
      e.stopPropagation();
      return close(true);
    }
    const index = active.current;
    if (e.key !== "Enter" || index === null) return;
    const plot = plotRect();
    if (!plot) return;
    e.preventDefault();
    if (anchor.current === null) {
      anchor.current = index;
      setPick({
        from: index,
        to: index,
        rect: rectFor(index, index, plot),
        done: false,
        width: width(),
      });
    } else setPick((cur) => cur && { ...cur, done: true });
  };

  const dragHandlers =
    chart.kind === "split"
      ? {}
      : {
          onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
            const plotEl = (e.target as HTMLElement).closest(".ui-trc__plot");
            if (!plotEl || e.button !== 0) return;
            const plot = plotEl.getBoundingClientRect();
            const at = indexAt(e.clientX, plot);
            drag.current = { start: at, plot };
            anchor.current = null;
            e.currentTarget.setPointerCapture(e.pointerId);
            setPick({
              from: at,
              to: at,
              rect: rectFor(at, at, plot),
              done: false,
              width: width(),
            });
            e.preventDefault();
          },
          onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
            const d = drag.current;
            if (!d) return;
            const at = indexAt(e.clientX, d.plot);
            const from = Math.min(d.start, at);
            const to = Math.max(d.start, at);
            setPick({
              from,
              to,
              rect: rectFor(from, to, d.plot),
              done: false,
              width: width(),
            });
          },
          onPointerUp: () => {
            if (!drag.current) return;
            drag.current = null;
            setPick((cur) => cur && { ...cur, done: true });
          },
        };

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (chart.kind !== "split") return;
    const col = (e.target as HTMLElement).closest(".ui-muc__col");
    const root = rootRef.current;
    if (!col || !root) return;
    const index = [...root.querySelectorAll(".ui-muc__col")].indexOf(col);
    const bar = (
      col.querySelector(".ui-muc__stack") ?? col
    ).getBoundingClientRect();
    const box = root.getBoundingClientRect();
    setPick({
      from: index,
      to: index,
      rect: {
        left: bar.left - box.left - 6,
        top: bar.top - box.top - 6,
        width: bar.width + 12,
        height: bar.height + 12,
      },
      done: true,
      width: root.clientWidth,
    });
  };

  const info = pick ? config.describe(chart, pick.from, pick.to) : null;
  const submit = (text: string) => {
    if (!pick || !info) return;
    onAsk(text.trim(), {
      chart,
      from: pick.from,
      to: pick.to,
      label: info.label,
      detail: info.detail,
    });
    close();
  };
  const center = pick ? pick.rect.left + pick.rect.width / 2 : 0;

  return (
    <div
      ref={rootRef}
      className={`${p}-askable`}
      data-kind={chart.kind}
      data-dragging={(pick && !pick.done) || undefined}
      onClick={onClick}
      onKeyDown={onKeyDown}
      {...dragHandlers}
    >
      {trend ? (
        <TrendChart {...trend} onIndexChange={onIndexChange} />
      ) : (
        children
      )}
      {pick && (
        <span
          className={`${p}-pick`}
          data-bar={chart.kind === "split" || undefined}
          style={{
            left: pick.rect.left,
            top: pick.rect.top,
            width: pick.rect.width,
            height: pick.rect.height,
          }}
          aria-hidden="true"
        />
      )}
      {pick?.done && info && (
        <div
          className={`${p}-ask`}
          role="dialog"
          aria-label={`Ask about ${info.label}`}
          style={{
            left: Math.max(150, Math.min(pick.width - 150, center)),
            top: pick.rect.top,
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.preventDefault();
            e.stopPropagation();
            close(true);
          }}
        >
          <form
            className={`${p}-ask__field`}
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) submit(draft);
            }}
          >
            <input
              ref={inputRef}
              value={draft}
              placeholder={`Ask about ${info.label}…`}
              aria-label={`Ask about ${info.label} – ${info.detail}`}
              dir="auto"
              enterKeyHint="send"
              onChange={(e) => setDraft(e.target.value)}
            />
          </form>
        </div>
      )}
    </div>
  );
}

/* ── Answer ───────────────────────────────────────────────────────────────────────────────────────── */

/** An answer card: the text typed out (28 ms a word) when `live`, then KPIs, chart, sources, actions, follow-ups */
export function AiChatAnswerCard({
  config,
  turn,
  live,
  onAsk,
  onCopy,
}: {
  config: AiChatConfig;
  turn: AiChatAnswer;
  live?: boolean;
  onAsk: Ask;
  onCopy: (text: string) => void;
}) {
  const p = config.prefix;
  const words = turn.text.split(" ");
  const [shown, setShown] = useState(() =>
    live && !reduceMotion() ? 0 : words.length,
  );
  useEffect(() => {
    if (shown >= words.length) return;
    const timer = window.setTimeout(() => setShown((n) => n + 1), 28);
    return () => window.clearTimeout(timer);
  }, [shown, words.length]);
  const done = shown >= words.length;

  return (
    <article className={`${p}-answer`} aria-busy={!done || undefined}>
      <AiChatMark prefix={p} busy={!done} />
      <div className={`${p}-answer__body`}>
        <p className={`${p}-text`}>
          {words.slice(0, shown).join(" ")}
          {!done && <span className={`${p}-caret`} aria-hidden="true" />}
        </p>
        {done && (
          <div className={`${p}-out`}>
            {turn.kpis && (
              <div className={`${p}-kpis`}>
                {turn.kpis.map((kpi, i) => (
                  <div
                    key={kpi.label}
                    className={`${p}-kpi`}
                    style={{ animationDelay: `${i * 70}ms` }}
                  >
                    <span className={`${p}-kpi__label`}>{kpi.label}</span>
                    <span className={`${p}-kpi__value`} title={kpi.value}>
                      {kpi.value}
                    </span>
                    {kpi.change !== undefined && (
                      <span
                        className={`${p}-kpi__change`}
                        data-good={
                          (kpi.goodWhenDown
                            ? kpi.change < 0
                            : kpi.change > 0) || undefined
                        }
                      >
                        {formatChange(kpi.change)}
                        {" vs. "}
                        {kpi.since ?? "before"}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
            {turn.chart &&
              (turn.chart.kind === "custom" ? (
                turn.chart.render({ caption: turn.caption, onAsk })
              ) : (
                <AiChatChartView
                  config={config}
                  chart={turn.chart}
                  caption={turn.caption}
                  onAsk={onAsk}
                />
              ))}
            <div className={`${p}-foot`}>
              {turn.sources && (
                <span className={`${p}-sources`}>
                  From
                  {turn.sources.map((s) => (
                    <span key={s} className={`${p}-source`}>
                      {s}
                    </span>
                  ))}
                </span>
              )}
              <span className={`${p}-acts`}>
                <button
                  type="button"
                  className={`${p}-icon`}
                  aria-label="Copy answer"
                  data-tip="Copy"
                  onClick={() => onCopy(turn.text)}
                >
                  <Icon icon={Copy01Icon} size={14} />
                </button>
                {turn.chart && (
                  <button
                    type="button"
                    className={`${p}-icon`}
                    aria-label="Download chart"
                    data-tip="Download"
                  >
                    <Icon icon={Download04Icon} size={14} />
                  </button>
                )}
                <button
                  type="button"
                  className={`${p}-icon`}
                  aria-label="Good answer"
                  data-tip="Good answer"
                >
                  <Icon icon={ThumbsUpIcon} size={14} />
                </button>
                <button
                  type="button"
                  className={`${p}-icon`}
                  aria-label="Try again"
                  data-tip="Try again"
                >
                  <Icon icon={RefreshIcon} size={14} />
                </button>
              </span>
            </div>
            {turn.next?.length ? (
              <div className={`${p}-next`} aria-label="Ask next">
                {turn.next.map((q) => (
                  <button key={q} type="button" onClick={() => onAsk(q)}>
                    {q}
                    <Icon icon={ArrowUpRight01Icon} size={13} />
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

/* ── Screen ───────────────────────────────────────────────────────────────────────────────────────── */

export type AiChatScreenProps = Partial<AppShellProps> & {
  config: AiChatConfig;
  /** The conversation to show (default: config.intro); changing it replaces the thread */
  turns?: AiChatTurn[];
  /** Answers questions instead of the scripted replies (may be async) */
  onAsk?: (
    text: string,
    pick?: AiChatPick,
  ) => AiChatAnswer | Promise<AiChatAnswer>;
  /** Skeleton thread while the chat loads */
  loading?: boolean;
  /** A new chat: the start page with suggested questions */
  empty?: boolean;
};

/** The whole screen: App Shell (sidebar folded, no side cards), the thread of answer cards and the reply composer */
export function AiChatScreen({
  config,
  turns: initial,
  onAsk,
  chats,
  loading,
  empty,
  ...shellProps
}: AiChatScreenProps) {
  const p = config.prefix;
  const start = initial ?? config.intro;
  const [turns, setTurns] = useState(start);
  const [shownStart, setShownStart] = useState(start);
  if (shownStart !== start) {
    setShownStart(start);
    setTurns(start);
  }
  const [thinking, setThinking] = useState<string | null>(null);
  const [live, setLive] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);
  const shown = empty ? [] : turns;

  /* A new answer grows for a while (typing, charts rising): keep the thread at the bottom for 5 s */
  useEffect(() => {
    const el = threadRef.current;
    if (!el || !live) return;
    const follow = window.setInterval(
      () =>
        el.scrollTo({
          top: el.scrollHeight,
          behavior: reduceMotion() ? "auto" : "smooth",
        }),
      400,
    );
    const stop = window.setTimeout(() => window.clearInterval(follow), 5000);
    return () => {
      window.clearInterval(follow);
      window.clearTimeout(stop);
    };
  }, [live]);

  const ask: Ask = async (raw, pick, quote) => {
    const text = raw.trim();
    if (!text || thinking) return;
    /* "ask-" keeps them apart from the intro turns' ids (u1, a1, …) */
    const userId = `ask-u${nextId.current++}`;
    setTurns((list) => [
      ...list,
      {
        id: userId,
        role: "user",
        text,
        quote: pick ? `${pick.label} · ${pick.detail}` : quote,
      },
    ]);
    setThinking(text);
    window.setTimeout(
      () =>
        threadRef.current?.scrollTo({
          top: threadRef.current.scrollHeight,
          behavior: "smooth",
        }),
      30,
    );
    const scripted = pick
      ? config.answerPick(text, pick)
      : (config.replies[text] ?? config.fallback);
    const [answer] = await Promise.all([
      Promise.resolve(onAsk ? onAsk(text, pick) : scripted),
      new Promise((resolve) =>
        window.setTimeout(resolve, reduceMotion() ? 0 : 1400),
      ),
    ]);
    const answerId = `ask-a${nextId.current++}`;
    setThinking(null);
    setLive(answerId);
    setTurns((list) => [...list, { id: answerId, ...answer }]);
  };

  const copy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const sidebarChats: ShellChat[] =
    chats ??
    (empty
      ? sampleChats
      : [
          { id: config.chatId, title: config.title, folder: config.folder },
          ...sampleChats,
        ]);

  return (
    <AppShell
      active={empty ? undefined : config.title}
      chats={sidebarChats}
      sideCards={false}
      defaultCollapsed
      {...shellProps}
    >
      <div className={p}>
        <h1 className={`${p}-sr`}>{empty ? "New chat" : config.title}</h1>
        <div ref={threadRef} className={`${p}-thread`}>
          <div className={`${p}-col`}>
            {loading ? (
              <Loading label="Loading the chat" className={`${p}-turns`}>
                <div className={`${p}-user ${p}-user--skel`}>
                  <Skeleton width={220} height={10} />
                </div>
                <div className={`${p}-answer`}>
                  <Skeleton width={16} height={16} radius={4} />
                  <div className={`${p}-answer__body`}>
                    <Skeleton width="96%" height={10} />
                    <Skeleton width="80%" height={10} />
                    <div className={`${p}-kpis`}>
                      {[0, 1, 2].map((i) => (
                        <Skeleton
                          key={i}
                          width="100%"
                          height={84}
                          radius={12}
                        />
                      ))}
                    </div>
                    <Skeleton width="100%" height={268} radius={14} />
                  </div>
                </div>
              </Loading>
            ) : shown.length === 0 ? (
              <div className={`${p}-start`}>
                <EmptyState
                  bare
                  title={config.start.title}
                  text={config.start.text}
                  action={
                    <div className={`${p}-next ${p}-next--start`}>
                      {config.starters.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => {
                            if (q in config.replies) return void ask(q);
                            setTurns(config.intro);
                            setLive(
                              config.intro[config.intro.length - 1]?.id ?? null,
                            );
                          }}
                        >
                          {q}
                          <Icon icon={ArrowUpRight01Icon} size={13} />
                        </button>
                      ))}
                    </div>
                  }
                />
              </div>
            ) : (
              <div className={`${p}-turns`}>
                {shown.map((turn) =>
                  turn.role === "user" ? (
                    <div key={turn.id} className={`${p}-user-wrap`}>
                      {turn.quote && (
                        <p className={`${p}-quote`} dir="auto">
                          <Icon icon={ChartLineData02Icon} size={12} />
                          {turn.quote}
                        </p>
                      )}
                      <p className={`${p}-user`} dir="auto">
                        {turn.text}
                      </p>
                    </div>
                  ) : (
                    <AiChatAnswerCard
                      key={turn.id}
                      config={config}
                      turn={turn}
                      live={live === turn.id}
                      onAsk={ask}
                      onCopy={copy}
                    />
                  ),
                )}
                {thinking && (
                  <div
                    className={`${p}-answer ${p}-answer--thinking`}
                    role="status"
                  >
                    <AiChatMark prefix={p} busy />
                    <span className={`${p}-thinking`}>{config.thinking}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        <div className={`${p}-composer`}>
          <ChatComposer
            placeholder={config.placeholder}
            tray={false}
            onSend={(text) => void ask(text)}
          />
        </div>
        <span className={`${p}-sr`} aria-live="polite">
          {copied ? "Copied" : thinking ? "Working on it" : ""}
        </span>
      </div>
    </AppShell>
  );
}
