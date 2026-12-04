/* Reconstructed from the public Affect UI (blocks/agent-overview-clean) demo bundle, MIT. */
"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ToolActivity } from "./cards/tool-activity";
import { AgentTimeSplit } from "./cards/agent-time-split";
import { TokenBudget } from "./cards/token-budget";
import { LatencyRange } from "./cards/latency-range";
import { RunTransit } from "./cards/run-transit";
import { RunWindow } from "./cards/run-window";

/** Each prop is the full props object of one of the six cards. */
type CardProps = Record<string, unknown>;

export type AgentOverviewProps = {
  title?: string;
  subtitle?: string;
  activity?: CardProps;
  timeSplit?: CardProps;
  budget?: CardProps;
  latency?: CardProps;
  transit?: CardProps;
  window?: CardProps;
  className?: string;
};

/** One agent's dashboard: what it did, what it costs, how fast it is, what's next. */
export function AgentOverview({ title, subtitle, activity, timeSplit, budget, latency, transit, window: windowProps, className }: AgentOverviewProps) {
  return (
    <section className={["ui-aovc", className].filter(Boolean).join(" ")} aria-label={title || "Agent overview"}>
      {(title || subtitle) && (
        <header className="ui-aovc__head">
          {title && <h2 className="ui-aovc__title">{title}</h2>}
          {subtitle && <p className="ui-aovc__sub">{subtitle}</p>}
        </header>
      )}
      <div className="ui-aovc__grid">
        {activity && <ToolActivity {...(activity as any)} />}
        {timeSplit && <AgentTimeSplit {...(timeSplit as any)} />}
        {budget && <TokenBudget {...(budget as any)} />}
        {latency && <LatencyRange {...(latency as any)} />}
        {transit && <RunTransit {...(transit as any)} />}
        {windowProps && <RunWindow {...(windowProps as any)} />}
      </div>
    </section>
  );
}

/* ---------- demo: the same live data and fit logic as the Affect UI preview ---------- */

const FRAME = 1012;
const MIN = 6e4;
const noise = (seed: number) => {
  const value = Math.sin(seed * 9301 + 49297) * 233280;
  return value - Math.floor(value);
};

const tools = [
  { id: "search", name: "Web search" },
  { id: "code", name: "Code runner" },
  { id: "browser", name: "Browser" },
  { id: "email", name: "Email" },
  { id: "db", name: "Database" },
];
const gates = [0.85, 0.7, 0.5, 0.3, 0.55];
const counts = [90, 60, 40, 12, 30];
const days = Array.from({ length: 13 }, (_, t) => ({
  label: String(13 + t),
  counts: Object.fromEntries(tools.map((tool, n) => [tool.id, noise(t * 7 + n) < gates[n] ? Math.round(counts[n] * (0.3 + noise(t * 11 + n + 3))) : 0])),
}));
const order = ["search", "search", "code", "search", "db", "code", "search", "browser", "code", "search", "db", "search", "code", "browser", "search"];
const models = [
  { id: "opus", name: "Opus 5.5" },
  { id: "gpt", name: "GPT-5" },
  { id: "gemini", name: "Gemini Pro" },
  { id: "haiku", name: "Haiku 5.5" },
];
const modelOrder = ["opus", "gpt", "opus", "gemini", "haiku", "opus", "gpt", "haiku"];

const run = (i: number) => {
  const model = modelOrder[Math.floor(noise(i + 7) * modelOrder.length)];
  const base = model === "haiku" ? 6e4 : model === "opus" ? 15e4 : 12e4;
  const extra = noise(i + 31) > 0.86 ? 12e4 + noise(i + 3) * 6e4 : 0;
  return { id: `r${i}`, label: `Run #${1200 + i}`, model, tokens: Math.round(base + noise(i) * 8e4 + extra) };
};

const point = (i: number) => {
  const hourOfDay = i % 24;
  const curve = Math.exp(-((hourOfDay - 13) ** 2) / 14);
  const p50 = 620 + curve * 420 + noise(i) * 180;
  const p95 = p50 + 900 + curve * 900 + noise(i + 40) * 500 + (hourOfDay === 15 ? 1400 : 0);
  return { label: String(hourOfDay).padStart(2, "0"), p50: Math.round(p50), p95: Math.round(p95), runs: Math.round(180 + curve * 640 + noise(i + 80) * 90) };
};

const SHORT = 14e3;
const TOTAL = 846e3;

export default function AgentOverviewDemo({ thumbnail }: { thumbnail?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; card: boolean } | null>(null);
  const [tick, setTick] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [windowRange, setWindowRange] = useState<[number, number]>([540, 600]);

  useLayoutEffect(() => {
    const el = root.current;
    const host = el?.closest(".stage, [data-catalog-stage]") as HTMLElement | null;
    if (!el || !host) return;
    const measure = () => {
      const width = host.clientWidth;
      if (thumbnail || width < 760) setFit({ scale: (width - 48) / FRAME, card: true });
      else setFit({ scale: Math.min(0.86, (width - 120) / FRAME), card: false });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [thumbnail]);

  useEffect(() => {
    const start = performance.now();
    const clock = setInterval(() => setElapsed(performance.now() - start), 200);
    const steps = setInterval(() => setTick((n) => n + 1), 700);
    return () => { clearInterval(clock); clearInterval(steps); };
  }, []);

  const phase = tick % (order.length * 6 + 8);
  const today: Record<string, number> = {};
  for (let i = 0; i < Math.min(phase, order.length * 6); i++) today[order[i % order.length]] = (today[order[i % order.length]] ?? 0) + 4;
  const activityDays = [...days, { label: "26", counts: today }];

  const minute = Math.floor(tick / 2) % 60;
  const stalled = minute % 10 >= 7;
  const slices = [
    { id: "work", label: "Working", ms: 8808e4 + minute * 7 * MIN - (stalled ? (minute % 10 - 6) * 7 * MIN : 0) },
    { id: "tools", label: "Tool calls", ms: 2232e4 + minute * 3 * MIN },
    { id: "wait", label: "Waiting on you", ms: 3846e4 + Math.floor(minute / 10) * 18 * MIN + (stalled ? (minute % 10 - 6) * 6 * MIN : 0) },
    { id: "idle", label: "Idle", ms: 1314e4 },
  ];

  const runs = Array.from({ length: 26 }, (_, i) => run(Math.floor(tick / 3) % 200 + i));
  const latencyPoints = Array.from({ length: 16 }, (_, i) => point(3 + Math.floor(tick / 4) % 24 + i));

  const progressTime = elapsed % 17500;
  const complete = progressTime >= SHORT;
  const ratio = Math.min(1, progressTime / SHORT);
  const progress = complete ? 1 : ratio - Math.sin(ratio * Math.PI) * 0.06;
  const now = 520 + (elapsed % 20000) / 20000 * 100;

  const frameStyle: CSSProperties | undefined = fit
    ? fit.card
      ? { width: FRAME, transform: `scale(${fit.scale})` }
      : { width: FRAME, zoom: fit.scale }
    : undefined;

  return (
    <div ref={root} className="aovc-demo" data-fit={fit ? (fit.card ? "card" : "stage") : undefined}>
      <div className="aovc-demo__frame" style={frameStyle}>
        <AgentOverview
          activity={{ title: "Tool calls", tools, days: activityDays, onAction: () => {} }}
          timeSplit={{ title: "Time this week", slices, live: !stalled, onAction: () => {} }}
          budget={{ title: "Tokens per run", runs, limit: 25e4, models, onAction: () => {} }}
          latency={{ title: "Response time", points: latencyPoints, target: 2500, onAction: () => {} }}
          transit={{ title: "Customer migration", from: { code: "Postgres", label: "prod-eu-1" }, to: { code: "Supabase", label: "eu-central-1" }, progress, eta: TOTAL * (1 - progress), took: TOTAL, status: complete ? "done" : "running", agent: { id: "migrator", name: "Migrator" }, onAction: () => {} }}
          window={{ title: "Next run", range: [510, 690], start: windowRange[0], end: windowRange[1], now, onChange: (start: number, end: number) => setWindowRange([start, end]), agent: { id: "indexer", name: "Indexer" }, label: "Reindex search", onAction: () => {} }}
        />
      </div>
    </div>
  );
}
