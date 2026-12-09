/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useId, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { TrendChart, type TrendSeries } from "../../components/trend-chart";
import {
  AnalyticsIcon,
  AppShell,
  EmptyState,
  Icon,
  Loading,
  ShellMenu,
  Skeleton,
  UserMultiple02Icon,
  rovingKey,
  useToast,
  type AppShellProps,
  type HugeIcon,
  type ShellNavItem,
} from "../app-shell";
import { ArrowDown01Icon, ArrowUpRight01Icon, Download04Icon, PlusSignIcon } from "../app-shell/icons";
import { AiBrain01Icon, CheckmarkCircle02Icon, PlayCircleIcon, RepeatIcon } from "../agent-run/icons";
import { DashboardSquare01Icon } from "../prompt-explorer/icons";
import { Settings02Icon } from "../settings-profile/icons";
import { Coins01Icon, ToolsIcon } from "./icons";

/*
 * Agent / Analytics – how a project's agents use their models. A project switcher (menu) above Overview · Agents ·
 * Models · Runs · Tools tabs (only Models is this screen; the others toast), the period (7d · 14d · 30d · Custom), four
 * numbers (runs, success rate, tokens, most used model), and "Tokens by model": an area chart per model with a legend
 * that hides and shows a model (hovering one dims the others), and a table – clicking a row (or Enter/Space) shows
 * only that model, again shows all; ↑/↓ move between rows.
 */

export type AgentModel = {
  id: string;
  name: string;
  /** Who makes it – "Anthropic" */
  maker: string;
  logo?: ReactNode;
  /** Its line and meter colour (hex: the chart dims it with an alpha suffix) */
  color: string;
  runs: number;
  tokens: number;
  cost: number;
  /** 0–1 */
  success: number;
  /** Change on the previous period */
  change: { runs: number; tokens: number };
  lastUsed: string;
  /** Tokens per day, oldest first */
  daily: number[];
};

export type AnalyticsProject = { name: string; sub?: string };

export type AnalyticsPeriod = "7d" | "14d" | "30d" | "custom";

export type AnalyticsTab = (typeof TABS)[number];

export type AgentAnalyticsScreenProps = Omit<AppShellProps, "children" | "workspace" | "projects"> & {
  /** Workspace name (default "Northwind") */
  workspace?: string;
  /** The project open first */
  project?: string;
  projects?: AnalyticsProject[];
  /** Models, or a function of the period that returns them (default: sample models for the period) */
  models?: AgentModel[] | ((period: AnalyticsPeriod) => AgentModel[]);
  /** The last day on the chart (default 25 Nov 2026) */
  today?: Date;
  onTab?: (tab: AnalyticsTab) => void;
  /** Export clicked (default: a toast) */
  onExport?: (period: AnalyticsPeriod) => void;
  loading?: boolean;
  empty?: boolean;
};

const nav: ShellNavItem[] = [
  { label: "Overview", icon: DashboardSquare01Icon },
  { label: "Agents", icon: UserMultiple02Icon },
  { label: "Model usage", icon: AnalyticsIcon },
  { label: "Runs", icon: PlayCircleIcon },
  { label: "Tools", icon: ToolsIcon },
];

const TABS = ["Overview", "Agents", "Models", "Runs", "Tools"] as const;

const PERIODS: { id: AnalyticsPeriod; label: string; days: number }[] = [
  { id: "7d", label: "Last 7d", days: 7 },
  { id: "14d", label: "Last 14d", days: 14 },
  { id: "30d", label: "Last 30d", days: 30 },
  { id: "custom", label: "Custom", days: 21 },
];

export const sampleProjects: AnalyticsProject[] = [
  { name: "Support Copilot", sub: "6 agents · Production" },
  { name: "Research Desk", sub: "4 agents · Production" },
  { name: "Sales Assistant", sub: "3 agents · Staging" },
];

/* ── Model logos ───────────────────────────────────────────────────────────────────────────────────────────────── */

function AnthropicLogo() {
  return (
    <svg viewBox="0 0 24 24" fill="#D97757" aria-hidden="true">
      <path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z" />
    </svg>
  );
}

function OpenAILogo() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="ui-aan-ink" aria-hidden="true">
      <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
    </svg>
  );
}

function GeminiLogo() {
  const id = `gm${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1C7DFF" />
          <stop offset="0.52" stopColor="#1C69FF" />
          <stop offset="1" stopColor="#B04DFF" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${id})`}
        d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"
      />
    </svg>
  );
}

function DeepSeekLogo() {
  return (
    <svg viewBox="0 0 24 24" fill="#4D6BFE" aria-hidden="true">
      <path d="M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45" />
    </svg>
  );
}

/* ── Sample data ───────────────────────────────────────────────────────────────────────────────────────────────── */

/** A seeded random walk around `base` (never below a quarter of it) – the same days every load */
const walk = (seed: string, length: number, base: number, spread: number) => {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const rand = () => (h = (h * 1103515245 + 12345) >>> 0) / 2 ** 32;
  let v = base;
  return Array.from({ length }, (_, i) => {
    v = Math.max(base * 0.25, v + (rand() - 0.5) * spread * 2.4 + (base - v) * 0.35 + Math.sin(i / 1.6 + base) * spread * 0.6);
    return Math.round(v);
  });
};

/** Upstream's sample models for a period of `days` (the weekly numbers scaled to the period) */
export function sampleModels(days: number): AgentModel[] {
  const k = days / 7;
  const model = (
    id: string,
    name: string,
    maker: string,
    logo: ReactNode,
    color: string,
    runs: number,
    tokensM: number,
    cost: number,
    success: number,
    runsChange: number,
    tokensChangeM: number,
    lastUsed: string,
    base: number,
    spread: number,
  ): AgentModel => ({
    id,
    name,
    maker,
    logo,
    color,
    runs: Math.round(runs * k),
    tokens: Math.round(tokensM * 1e6 * k),
    cost: cost * k,
    success,
    change: { runs: Math.round(runsChange * k), tokens: Math.round(tokensChangeM * 1e6 * k) },
    lastUsed,
    daily: walk(id, days, base, spread),
  });
  return [
    model("sonnet", "Sonnet 5.5", "Anthropic", <AnthropicLogo />, "#0190fe", 6240, 21.4, 642.1, 0.962, 520, 1.9, "2 mins ago", 31e5, 52e4),
    model("opus", "Opus 5.5", "Anthropic", <AnthropicLogo />, "#d97757", 1880, 14.2, 1065.4, 0.948, 210, 1.1, "4 mins ago", 2e6, 42e4),
    model("gpt", "GPT-6", "OpenAI", <OpenAILogo />, "#13b3a0", 2310, 7.1, 213, 0.931, -140, -0.4, "13 mins ago", 1e6, 26e4),
    model("gemini", "Gemini 3.8 Pro", "Google", <GeminiLogo />, "#a651f0", 1420, 4.3, 98.9, 0.917, 90, 0.3, "21 mins ago", 61e4, 19e4),
    model("haiku", "Haiku 5.5", "Anthropic", <AnthropicLogo />, "#e8458b", 410, 1, 4.1, 0.985, 60, 0.1, "1 hour ago", 14e4, 5e4),
    model("deepseek", "DeepSeek V4", "DeepSeek", <DeepSeekLogo />, "#4d6bfe", 120, 0.3, 0.9, 0.875, -30, -0.1, "Yesterday", 42e3, 2e4),
  ];
}

/* ── Formatting ────────────────────────────────────────────────────────────────────────────────────────────────── */

/** 1.2k, 21.4M, 1.1B – rounded once, so 999 950 reads 1M, not 1000k */
const compact = (n: number, digits = 1) => {
  const v = Math.abs(n);
  if (!Number.isFinite(v)) return "–";
  if (v >= 99995e4) return `${+(v / 1e9).toFixed(digits)}B`;
  if (v >= 999950) return `${+(v / 1e6).toFixed(digits)}M`;
  if (v >= 1e3) return `${+(v / 1e3).toFixed(digits)}k`;
  return `${Math.round(v)}`;
};
const signed = (n: number) => (Number.isFinite(n) ? `${n > 0 ? "+" : n < 0 ? "−" : ""}${compact(n)}` : "–");
const money = (n: number) => (Number.isFinite(n) ? (n >= 1e3 ? `$${+(n / 1e3).toFixed(1)}k` : `$${n.toFixed(n < 10 ? 2 : 0)}`) : "–");
const percent = (n: number, digits = 1) => (Number.isFinite(n) ? `${(n * 100).toFixed(digits)}%` : "–");
const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const finite = (n: number) => (Number.isFinite(n) ? n : 0);

type Kpi = { label: string; icon: HugeIcon; value: ReactNode; change?: string; dir?: "up" | "down"; title?: string };

export function AgentAnalyticsScreen({
  workspace = "Northwind",
  project: initialProject = sampleProjects[0].name,
  projects = sampleProjects,
  models: modelsProp,
  today = new Date(2026, 10, 25),
  onTab,
  onExport,
  loading = false,
  empty = false,
  ...props
}: AgentAnalyticsScreenProps) {
  const [project, setProject] = useState(initialProject);
  const [tab, setTab] = useState<AnalyticsTab>("Models");
  const [period, setPeriod] = useState<AnalyticsPeriod>("7d");
  const [hidden, setHidden] = useState<string[]>([]);
  const [hovered, setHovered] = useState<string | null>(null);
  const [toast, showToast] = useToast();

  const days = PERIODS.find((p) => p.id === period)?.days ?? 7;
  const models = useMemo(
    () => (empty ? [] : typeof modelsProp === "function" ? modelsProp(period) : (modelsProp ?? sampleModels(days))),
    [modelsProp, period, days, empty],
  );
  const labels = useMemo(() => {
    const count = Math.max(1, models[0]?.daily.length ?? days);
    return Array.from({ length: count }, (_, i) =>
      i === count - 1 ? "Today" : dayFormat.format(new Date(today.getTime() - (count - 1 - i) * 864e5)),
    );
  }, [models, days, today]);

  const sum = (key: "runs" | "tokens" | "cost") => models.reduce((t, m) => t + (Number.isFinite(m[key]) ? m[key] : 0), 0);
  const runs = sum("runs");
  const tokens = sum("tokens");
  const success = runs
    ? models.reduce((t, m) => t + (Number.isFinite(m.success) ? m.success * m.runs : 0), 0) / runs
    : NaN;
  const top = [...models].sort((a, b) => finite(b.runs) - finite(a.runs))[0];
  const maxRuns = Math.max(1, ...models.map((m) => finite(m.runs)));
  const maxTokens = Math.max(1, ...models.map((m) => finite(m.tokens)));
  const shown = models.filter((m) => !hidden.includes(m.id));
  const shownTokens = shown.reduce((t, m) => t + finite(m.tokens), 0);
  const shownChange = shown.reduce((t, m) => t + finite(m.change.tokens), 0);
  const series: TrendSeries[] = shown.map((m) => ({
    label: m.name,
    values: m.daily,
    color: hovered && hovered !== m.id ? `${m.color}40` : m.color,
  }));

  const pickTab = (next: AnalyticsTab) => {
    setTab(next);
    onTab?.(next);
    if (next !== "Models") showToast(`${next} opens here – this screen shows Models`);
  };
  /* A row shows only its model; clicking the only one shown shows all again */
  const solo = (id: string) =>
    setHidden((h) => (h.length === models.length - 1 && !h.includes(id) ? [] : models.filter((m) => m.id !== id).map((m) => m.id)));

  const kpis: Kpi[] = [
    { label: "Agent runs", icon: RepeatIcon, value: compact(runs), change: "+8%", dir: "up", title: runs.toLocaleString("en-US") },
    { label: "Success rate", icon: CheckmarkCircle02Icon, value: percent(success), change: "+1.3%", dir: "up" },
    {
      label: "Tokens used",
      icon: Coins01Icon,
      value: compact(tokens),
      change: signed(models.reduce((t, m) => t + finite(m.change.tokens), 0)),
      dir: "up",
      title: `${tokens.toLocaleString("en-US")} tokens · ${money(sum("cost"))}`,
    },
    {
      label: "Most used model",
      icon: AiBrain01Icon,
      value: top ? (
        <span className="ui-aan-kpi__model">
          {top.logo && <span className="ui-aan-logo">{top.logo}</span>}
          <span dir="auto" title={top.name}>
            {top.name}
          </span>
        </span>
      ) : (
        "–"
      ),
    },
  ];

  return (
    <AppShell active="Model usage" nav={nav} groups={[]} workspace={workspace} workspaceMeta="Pro plan" {...props}>
      <div className="ui-aan">
        <header className="ui-aan-head">
          <ShellMenu
            items={[
              ...projects.map((p) => ({
                label: p.name,
                description: p.sub,
                icon: DashboardSquare01Icon,
                checked: p.name === project,
                onSelect: () => setProject(p.name),
              })),
              { label: "New project", icon: PlusSignIcon, divider: true, onSelect: () => showToast("A new project starts here") },
            ]}
            trigger={({ open, toggle }) => (
              <button type="button" className="ui-aan-project" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
                <h1 dir="auto" title={project}>
                  {project}
                </h1>
                <Icon icon={ArrowDown01Icon} size={14} />
              </button>
            )}
          />
          <div className="ui-aan-tabsrow">
            <div
              className="ui-aan-tabs"
              role="tablist"
              aria-label={`${project} analytics`}
              onKeyDown={(e) => rovingKey(e, [...TABS], tab, pickTab)}
            >
              {TABS.map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} tabIndex={tab === t ? 0 : -1} onClick={() => pickTab(t)}>
                  {t}
                </button>
              ))}
            </div>
            <button type="button" className="ui-aan-link" onClick={() => showToast("Project settings open here")}>
              <Icon icon={Settings02Icon} size={15} />
              Settings
            </button>
          </div>
        </header>

        <div className="ui-aan-bar">
          <div
            className="ui-aan-seg"
            role="radiogroup"
            aria-label="Period"
            onKeyDown={(e) =>
              rovingKey(
                e,
                PERIODS.map((p) => p.id),
                period,
                setPeriod,
              )
            }
          >
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={period === p.id}
                tabIndex={period === p.id ? 0 : -1}
                onClick={() => setPeriod(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <span className="ui-aan-bar__gap" />
          <button type="button" className="ui-aan-btn" onClick={() => (onExport ? onExport(period) : showToast("model-usage.csv downloaded"))}>
            <Icon icon={Download04Icon} size={15} />
            Export
          </button>
          <button type="button" className="ui-aan-btn" onClick={() => showToast("All runs open here")}>
            Runs
            <Icon icon={ArrowUpRight01Icon} size={14} />
          </button>
        </div>

        <section className="ui-aan-kpis" aria-label="This period in numbers">
          {kpis.map((k) => (
            <div key={k.label} className="ui-aan-kpi" title={k.title}>
              <span className="ui-aan-kpi__label">
                {k.label}
                <Icon icon={k.icon} size={16} />
              </span>
              {loading ? (
                <Loading label={`Loading ${k.label.toLowerCase()}`}>
                  <span className="ui-aan-kpi__skel">
                    <Skeleton width={96} height={12} />
                  </span>
                </Loading>
              ) : (
                <span className="ui-aan-kpi__value">
                  <b className="ui-aan-num">{empty ? "–" : k.value}</b>
                  {!empty && k.change && (
                    <span className="ui-aan-delta ui-aan-num" data-dir={k.dir}>
                      {k.change}
                    </span>
                  )}
                </span>
              )}
            </div>
          ))}
        </section>

        <section className="ui-aan-card" aria-label="Tokens by model">
          <header className="ui-aan-card__head">
            <div>
              <h2>Tokens by model</h2>
              {loading ? (
                <Loading label="Loading the total">
                  <span className="ui-aan-total">
                    <Skeleton width={120} height={16} />
                  </span>
                </Loading>
              ) : empty ? null : (
                <p className="ui-aan-total">
                  <b className="ui-aan-num">{shownTokens.toLocaleString("en-US")}</b>
                  <span
                    className="ui-aan-delta ui-aan-num"
                    data-dir={shownChange > 0 ? "up" : shownChange < 0 ? "down" : undefined}
                  >
                    {signed(shownChange)}
                  </span>
                </p>
              )}
            </div>
            <button type="button" className="ui-aan-btn" onClick={() => showToast("Every model's usage opens here")}>
              View all
              <Icon icon={ArrowUpRight01Icon} size={14} />
            </button>
          </header>

          {!loading && !empty && (
            <div className="ui-aan-legend" role="group" aria-label="Show models">
              {models.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={!hidden.includes(m.id)}
                  onClick={() => setHidden((h) => (h.includes(m.id) ? h.filter((id) => id !== m.id) : [...h, m.id]))}
                  onPointerEnter={() => setHovered(m.id)}
                  onPointerLeave={() => setHovered(null)}
                  style={{ "--c": m.color } as CSSProperties}
                >
                  <i aria-hidden="true" />
                  <span dir="auto">{m.name}</span>
                </button>
              ))}
            </div>
          )}

          <div className="ui-aan-chart">
            {loading ? (
              <Loading label="Loading the chart" className="ui-aan-chart__skel">
                <Skeleton width="100%" height={260} radius={8} />
              </Loading>
            ) : empty ? (
              <EmptyState
                bare
                icon={AnalyticsIcon}
                title="No runs yet"
                text="Once this project's agents run, the tokens each model uses show up here day by day."
              />
            ) : shown.length ? (
              <TrendChart
                labels={labels}
                series={series}
                variant="area"
                fill={{ opacity: 0.12, fade: 0.55 }}
                height={280}
                format={(n) => compact(n)}
                zero={false}
                label="Tokens by model, per day"
              />
            ) : (
              <EmptyState bare icon={AnalyticsIcon} title="Every model is hidden" text="Pick one in the legend above to see its line again." />
            )}
          </div>

          {!empty && (
            <div className="ui-aan-table" role="table" aria-label="Models">
              <div className="ui-aan-row ui-aan-row--head" role="row">
                <span role="columnheader">Model</span>
                <span role="columnheader">Runs</span>
                <span role="columnheader">Tokens</span>
                <span role="columnheader" data-num="true">
                  Cost
                </span>
                <span role="columnheader" data-num="true" className="ui-aan-col-success">
                  Success
                </span>
                <span role="columnheader" className="ui-aan-col-last">
                  Last used
                </span>
              </div>
              {loading ? (
                <Loading label="Loading the models">
                  {[120, 96, 84, 110, 72].map((w, i) => (
                    <div key={i} className="ui-aan-row" data-skel="">
                      <span className="ui-aan-cell-model">
                        <Skeleton width={16} height={16} radius={4} />
                        <Skeleton width={w} height={9} />
                      </span>
                      <Skeleton width={110} height={8} />
                      <Skeleton width={110} height={8} />
                      <Skeleton width={44} height={8} />
                      <span className="ui-aan-col-success">
                        <Skeleton width={40} height={8} />
                      </span>
                      <span className="ui-aan-col-last">
                        <Skeleton width={70} height={8} />
                      </span>
                    </div>
                  ))}
                </Loading>
              ) : (
                models.map((m) => (
                  <div
                    key={m.id}
                    role="row"
                    tabIndex={0}
                    className="ui-aan-row"
                    data-off={hidden.includes(m.id) || undefined}
                    aria-label={`${m.name} by ${m.maker}: ${Number.isFinite(m.runs) ? m.runs.toLocaleString("en-US") : "no"} runs, ${compact(m.tokens)} tokens, ${money(m.cost)}, ${percent(m.success)} succeeded, last used ${m.lastUsed}`}
                    style={{ "--c": m.color } as CSSProperties}
                    onPointerEnter={() => setHovered(m.id)}
                    onPointerLeave={() => setHovered(null)}
                    onFocus={() => setHovered(m.id)}
                    onBlur={() => setHovered(null)}
                    onClick={() => solo(m.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        solo(m.id);
                      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                        e.preventDefault();
                        const rows = [...(e.currentTarget.parentElement?.querySelectorAll<HTMLElement>(".ui-aan-row[tabindex]") ?? [])];
                        const at = rows.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1);
                        rows[Math.max(0, Math.min(rows.length - 1, at))]?.focus();
                      }
                    }}
                  >
                    <span role="cell" className="ui-aan-cell-model">
                      <span className="ui-aan-logo" aria-hidden="true">
                        {m.logo}
                      </span>
                      <b dir="auto" title={m.name}>
                        {m.name}
                      </b>
                      <small dir="auto">{m.maker}</small>
                    </span>
                    <span role="cell" className="ui-aan-cell-bar">
                      <span className="ui-aan-num">
                        {compact(m.runs)} <em data-dir={m.change.runs >= 0 ? "up" : "down"}>{signed(m.change.runs)}</em>
                      </span>
                      <span className="ui-aan-meter" aria-hidden="true">
                        <i style={{ width: `${(Math.max(0, finite(m.runs)) / maxRuns) * 100}%` }} />
                      </span>
                    </span>
                    <span role="cell" className="ui-aan-cell-bar">
                      <span className="ui-aan-num">
                        {compact(m.tokens)} <em data-dir={m.change.tokens >= 0 ? "up" : "down"}>{signed(m.change.tokens)}</em>
                      </span>
                      <span className="ui-aan-meter" aria-hidden="true">
                        <i style={{ width: `${(Math.max(0, finite(m.tokens)) / maxTokens) * 100}%` }} />
                      </span>
                    </span>
                    <span role="cell" data-num="true" className="ui-aan-num">
                      {money(m.cost)}
                    </span>
                    <span role="cell" data-num="true" className="ui-aan-num ui-aan-col-success">
                      {percent(m.success)}
                    </span>
                    <span role="cell" className="ui-aan-col-last">
                      <span title={m.lastUsed}>{m.lastUsed}</span>
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
        {toast}
      </div>
    </AppShell>
  );
}
