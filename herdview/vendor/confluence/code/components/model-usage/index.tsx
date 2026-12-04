/* Adapted from Affect UI (components/model-usage-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

/*
 * Model Usage – one stacked bar per AI company, a segment per model, and a switch between tokens,
 * cost and requests. Bars are buttons with a card that points at the one you're on; the task list
 * below names what the usage went into, for all models or for the company pointed at.
 */

export type UsageMetric = "tokens" | "cost" | "requests";
export type UsageValues = { tokens?: number; cost?: number; requests?: number };
export type UsageModel = {
  id: string;
  name: string;
  /** What it used in the period, per measure – cost in dollars */
  usage: UsageValues;
  /** What its usage went into */
  tasks?: Record<string, UsageValues>;
};
export type UsageCompany = {
  id: string;
  name: string;
  /** One segment per model – most used first */
  models: UsageModel[];
  /** Company color; the palette is used when left out */
  color?: string;
  /** Logo under the bar and in the card */
  logo?: ReactNode;
  /** Task usage for this company, when it is not on the models */
  tasks?: Record<string, UsageValues>;
};
export type UsageKind = { label: string; color: string; icon?: ReactNode };

export type ModelUsageProps = {
  /** One bar each */
  companies?: UsageCompany[];
  /** Last period's totals */
  previous?: UsageValues;
  /** Period name above the total */
  since?: string;
  /** Measures to switch between */
  metrics?: UsageMetric[];
  /** Measure shown first */
  defaultMetric?: UsageMetric;
  /** Name of the period above the total */
  title?: string;
  /** Names, colors and icons for the task kinds */
  kinds?: Record<string, UsageKind>;
  /** Override how numbers are shown, e.g. compact revenue values */
  format?: (value: number, metric: UsageMetric) => string;
  /** Override the top of the value axis */
  axisMax?: number;
  className?: string;
};

const PALETTE = [
  "var(--aui-red, #f04438)",
  "var(--aui-amber, #e8b000)",
  "var(--aui-green, #5fc88a)",
  "var(--aui-blue, #0190fe)",
  "var(--aui-purple, #a651f0)",
];
const nf = new Intl.NumberFormat("en-US");
const two = (n: number) => Number(n.toFixed(2));
const four = (n: number) => Number(n.toFixed(4));
/** Compact numbers with a lowercase k: 9.76M, 960k, 0. */
const compact = (n: number) => {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${two(n / 1_000_000)}M`;
  if (abs >= 1000) return `${two(n / 1000)}k`;
  return nf.format(n);
};
const SHADES = [1, 0.5, 0.26, 0.14];

const kindIcon = (d: string) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const CLAUDE_LOGO = <svg viewBox="0 0 1200 1200" aria-hidden="true"><path fill="#D97757" d="M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z"></path></svg>;
const OPENAI_LOGO = <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-muc-strong, #000)" }}><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"></path></svg>;
const GOOGLE_LOGO = <svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="gm_r_a_" x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse"><stop stopColor="#1C7DFF"></stop><stop offset="0.52" stopColor="#1C69FF"></stop><stop offset="1" stopColor="#B04DFF"></stop></linearGradient></defs><path fill="url(#gm_r_a_)" d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"></path></svg>;
const XAI_LOGO = <svg viewBox="0 0 33.4 32" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-muc-strong, #000)" }}><path d="M12.8734 20.5407L23.9549 12.3506C24.4982 11.9491 25.2747 12.1057 25.5336 12.7294C26.896 16.0185 26.2873 19.9712 23.5766 22.6851C20.866 25.3989 17.0944 25.9941 13.6471 24.6386L9.88123 26.3843C15.2826 30.0806 21.8416 29.1665 25.9403 25.0601C29.1914 21.8051 30.1983 17.3683 29.2568 13.3673L29.2653 13.3758C27.9 7.49809 29.601 5.14871 33.0853 0.344576C33.1677 0.230667 33.2502 0.116757 33.3327 0L28.7476 4.59055V4.57631L12.8706 20.5436"></path><path d="M10.5867 22.5312C6.70979 18.8234 7.37821 13.0852 10.6862 9.77618C13.1323 7.3271 17.14 6.32755 20.6385 7.79698L24.3959 6.05986C23.719 5.57005 22.8514 5.04322 21.8559 4.67301C17.3562 2.81914 11.969 3.7418 8.31115 7.40114C4.79271 10.9238 3.68626 16.3402 5.58628 20.9621C7.0056 24.4164 4.67893 26.8597 2.3352 29.3259C1.50465 30.2001 0.67126 31.0744 0 31.9999L10.5838 22.534"></path></svg>;

const KINDS: Record<string, UsageKind> = {
  search: { label: "Search", color: PALETTE[0], icon: kindIcon("M17 17l4 4M19 11a8 8 0 1 0-16 0 8 8 0 0 0 16 0Z") },
  analyze: { label: "Analyze", color: PALETTE[1], icon: kindIcon("M3 3v15a3 3 0 0 0 3 3h15M8 16v-4M12.5 16V8M17 16v-6") },
  code: { label: "Code", color: PALETTE[2], icon: kindIcon("M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5M14 4l-4 16") },
  test: { label: "Test", color: PALETTE[3], icon: kindIcon("M9 3h6M10 3v6.5L4.6 18.4A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.4-2.6L14 9.5V3M7 15h10") },
  plan: { label: "Plan", color: PALETTE[4], icon: kindIcon("M4 6h16v14H4zM8 3v6M16 3v6M4 11h16") },
  read: { label: "Read", color: "#4fb0fe", icon: kindIcon("M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z") },
  write: { label: "Write", color: "#f97316", icon: kindIcon("M4 20h4L20 8l-4-4L4 16v4ZM14 6l4 4") },
  check: { label: "Check", color: "#8a8f98", icon: kindIcon("M20 6 9 17l-5-5") },
};

const DEFAULT_COMPANIES: UsageCompany[] = [
  {
    id: "anthropic", name: "Anthropic", color: PALETTE[0], logo: CLAUDE_LOGO,
    models: [
      { id: "sonnet", name: "Claude Sonnet 5.5", usage: { tokens: 2_180_000, cost: 6.54, requests: 838 }, tasks: { search: { tokens: 869000, cost: 2.61, requests: 334 }, analyze: { tokens: 526000, cost: 1.58, requests: 202 }, code: { tokens: 494000, cost: 1.48, requests: 190 }, test: { tokens: 291000, cost: 0.87, requests: 112 } } },
      { id: "opus", name: "Claude Opus 5.5", usage: { tokens: 1_240_000, cost: 18.6, requests: 477 }, tasks: { search: { tokens: 494000, cost: 7.41, requests: 190 }, analyze: { tokens: 300000, cost: 4.5, requests: 115 }, code: { tokens: 281000, cost: 4.21, requests: 108 }, test: { tokens: 165000, cost: 2.48, requests: 63 } } },
      { id: "haiku", name: "Claude Haiku 5.5", usage: { tokens: 640000, cost: 1.12, requests: 585 }, tasks: { search: { tokens: 255000, cost: 0.45, requests: 233 }, analyze: { tokens: 155000, cost: 0.27, requests: 142 }, code: { tokens: 145000, cost: 0.25, requests: 133 }, test: { tokens: 85000, cost: 0.15, requests: 78 } } },
    ],
  },
  {
    id: "openai", name: "OpenAI", color: PALETTE[1], logo: OPENAI_LOGO,
    models: [
      { id: "gpt", name: "GPT-5.5", usage: { tokens: 1_520_000, cost: 15.2, requests: 585 }, tasks: { search: { tokens: 606000, cost: 6.06, requests: 233 }, analyze: { tokens: 367000, cost: 3.67, requests: 141 }, code: { tokens: 344000, cost: 3.44, requests: 132 }, test: { tokens: 203000, cost: 2.03, requests: 78 } } },
      { id: "mini", name: "GPT-5.5 mini", usage: { tokens: 930000, cost: 3.4, requests: 720 }, tasks: { search: { tokens: 371000, cost: 1.36, requests: 287 }, analyze: { tokens: 224000, cost: 0.82, requests: 173 }, code: { tokens: 211000, cost: 0.77, requests: 163 }, test: { tokens: 124000, cost: 0.45, requests: 96 } } },
      { id: "o", name: "o5", usage: { tokens: 310000, cost: 4.1, requests: 190 }, tasks: { search: { tokens: 124000, cost: 1.64, requests: 76 }, analyze: { tokens: 75000, cost: 0.99, requests: 46 }, code: { tokens: 70000, cost: 0.93, requests: 43 }, test: { tokens: 41000, cost: 0.54, requests: 25 } } },
    ],
  },
  {
    id: "google", name: "Google", color: PALETTE[2], logo: GOOGLE_LOGO,
    models: [
      { id: "gemini", name: "Gemini 3 Pro", usage: { tokens: 1_160_000, cost: 9.8, requests: 512 }, tasks: { search: { tokens: 462000, cost: 3.9, requests: 204 }, analyze: { tokens: 280000, cost: 2.37, requests: 124 }, code: { tokens: 263000, cost: 2.22, requests: 116 }, test: { tokens: 155000, cost: 1.31, requests: 68 } } },
      { id: "flash", name: "Gemini 3 Flash", usage: { tokens: 820000, cost: 1.9, requests: 604 }, tasks: { search: { tokens: 327000, cost: 0.76, requests: 241 }, analyze: { tokens: 198000, cost: 0.46, requests: 146 }, code: { tokens: 186000, cost: 0.43, requests: 137 }, test: { tokens: 109000, cost: 0.25, requests: 80 } } },
    ],
  },
  {
    id: "xai", name: "xAI", color: PALETTE[3], logo: XAI_LOGO,
    models: [
      { id: "grok", name: "Grok 5", usage: { tokens: 540000, cost: 7.2, requests: 286 }, tasks: { search: { tokens: 215000, cost: 2.87, requests: 114 }, analyze: { tokens: 131000, cost: 1.75, requests: 69 }, code: { tokens: 122000, cost: 1.63, requests: 65 }, test: { tokens: 72000, cost: 0.96, requests: 38 } } },
      { id: "mini", name: "Grok 5 mini", usage: { tokens: 420000, cost: 1.4, requests: 412 }, tasks: { search: { tokens: 168000, cost: 0.56, requests: 165 }, analyze: { tokens: 101000, cost: 0.34, requests: 99 }, code: { tokens: 95000, cost: 0.32, requests: 93 }, test: { tokens: 56000, cost: 0.19, requests: 55 } } },
    ],
  },
];

const formatValue = (n: number, metric: UsageMetric) =>
  metric === "cost" ? `$${n < 10 ? n.toFixed(2) : n.toFixed(1)}` : metric === "requests" ? nf.format(n) : compact(n);

/** Rolls a number into place; reduced motion jumps straight to the final value. */
function useRoll(target: number, duration = 760) {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      queueMicrotask(() => { from.current = target; setValue(target); });
      return;
    }
    const start = performance.now();
    const initial = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setValue(initial + (target - initial) * (1 - Math.pow(1 - t, 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = target;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

export function ModelUsage({
  companies = DEFAULT_COMPANIES,
  previous = { tokens: 7_070_000, cost: 22.7, requests: 1173 },
  since = "since last week",
  metrics = ["tokens", "cost", "requests"],
  defaultMetric = "tokens",
  title = "This week",
  kinds = KINDS,
  format = formatValue,
  axisMax,
  className,
}: ModelUsageProps) {
  const [metric, setMetric] = useState<UsageMetric>(defaultMetric);
  const [tabAt, setTabAt] = useState(() => Math.max(0, metrics.indexOf(defaultMetric)));
  const [barAt, setBarAt] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const [closed, setClosed] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const barRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tipId = useId();

  const list = Array.isArray(companies) ? companies.filter((c) => c && Array.isArray(c.models)) : [];
  const valueOf = (v: UsageValues | undefined) => Math.max(0, v?.[metric] ?? 0);
  const totals = list.map((c) => c.models.reduce((n, m) => n + valueOf(m.usage), 0));
  const total = totals.reduce((a, b) => a + b, 0);
  const max = Math.max(...totals, 1);
  const axisTop = axisMax ?? niceMax(max);
  const shownRoll = useRoll(total);
  const previousTotal = previous ? valueOf(previous) : 0;
  const change = previousTotal > 0 ? Math.round(((total - previousTotal) / previousTotal) * 100) : 0;
  const showSwitch = metrics.length > 1;
  const active = closed ? null : focus ?? hover;
  const picked = active !== null ? list[active] : null;
  const pickedTotal = active !== null ? totals[active] : 0;
  const columns = `repeat(${Math.max(list.length, 1)}, minmax(0, 1fr))`;
  const measure = metric[0].toUpperCase() + metric.slice(1);

  const taskTotals: Record<string, number> = {};
  const source = picked ? [picked] : list;
  source.forEach((company) => {
    company.models.forEach((model) => {
      Object.entries(model.tasks ?? {}).forEach(([kind, usage]) => {
        const v = valueOf(usage);
        if (v > 0) taskTotals[kind] = (taskTotals[kind] ?? 0) + v;
      });
    });
    Object.entries(company.tasks ?? {}).forEach(([kind, usage]) => {
      const v = valueOf(usage);
      if (v > 0) taskTotals[kind] = (taskTotals[kind] ?? 0) + v;
    });
  });
  const taskSum = Object.values(taskTotals).reduce((a, b) => a + b, 0);
  const taskList = Object.entries(taskTotals).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const taskLabel = picked ? `${picked.name} tasks` : "Tasks across all models";

  const moveBar = (index: number) => {
    if (!list.length) return;
    const next = Math.min(Math.max(index, 0), list.length - 1);
    setBarAt(next);
    setClosed(false);
    barRefs.current[next]?.focus();
  };
  const moveTab = (index: number) => {
    if (!metrics.length) return;
    const next = ((index % metrics.length) + metrics.length) % metrics.length;
    setTabAt(next);
    setMetric(metrics[next]);
    tabRefs.current[next]?.focus();
  };
  const onBarsKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      moveBar(barAt + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveBar(barAt - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      moveBar(0);
    } else if (event.key === "End") {
      event.preventDefault();
      moveBar(list.length - 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setClosed(true);
    }
  };
  const onTabsKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      moveTab(tabAt + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveTab(tabAt - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      moveTab(0);
    } else if (event.key === "End") {
      event.preventDefault();
      moveTab(metrics.length - 1);
    }
  };

  return (
    <section
      className={["ui-muc", className].filter(Boolean).join(" ")}
      aria-label={`Model usage, ${title}`}
      onKeyDown={(event) => { if (event.key === "Escape") setClosed(true); }}
    >
      <div className="ui-muc__head">
        <div className="ui-muc__sum">
          <p className="ui-muc__title">{title}</p>
          <p className="ui-muc__total">
            <b><span className="ui-muc__roll"><span>{format(shownRoll, metric)}</span></span></b>
            {previousTotal > 0 && (
              <span className="ui-muc__change" data-down={change < 0 ? true : undefined}>
                {change >= 0 ? "+" : "−"}<span className="ui-muc__roll"><span>{Math.abs(change)}%</span></span> {since}
              </span>
            )}
          </p>
        </div>
        {showSwitch && (
          <div className="ui-muc__tabs" role="group" aria-label="Measure" onKeyDown={onTabsKey}>
            {metrics.map((m, i) => (
              <button
                key={m}
                ref={(node) => { tabRefs.current[i] = node; }}
                type="button"
                className="ui-muc__tab"
                aria-pressed={metric === m}
                tabIndex={i === tabAt ? 0 : -1}
                onClick={() => { setMetric(m); setTabAt(i); }}
              >{m[0].toUpperCase() + m.slice(1)}</button>
            ))}
          </div>
        )}
      </div>

      <div className="ui-muc__chart">
        <div className="ui-muc__grid" aria-hidden="true">
          {[1, 0.5, 0].map((share) => (
            <span key={share} style={{ bottom: `${share * 100}%` }}><i><span className="ui-muc__roll"><span>{format(axisTop * share, metric)}</span></span></i></span>
          ))}
        </div>
        <div
          className="ui-muc__cols"
          role="group"
          aria-label={`${measure} per company`}
          data-tight={list.length > 4 ? true : undefined}
          style={{ gridTemplateColumns: columns }}
          onKeyDown={onBarsKey}
        >
          {list.map((company, i) => {
            const color = company.color ?? PALETTE[i % PALETTE.length];
            const segments = company.models.map((m) => valueOf(m.usage)).sort((a, b) => b - a);
            return (
              <button
                key={company.id}
                ref={(node) => { barRefs.current[i] = node; }}
                type="button"
                className="ui-muc__col"
                tabIndex={i === barAt ? 0 : -1}
                aria-label={`${company.name}: ${format(totals[i], metric)}`}
                data-on={active === i ? true : undefined}
                data-dim={active !== null && active !== i ? true : undefined}
                style={{ "--ui-muc-c": color, "--ui-muc-h": `${four((totals[i] / axisTop) * 100)}%`, animationDelay: `${i * 60}ms` } as CSSProperties}
                onPointerEnter={() => { setClosed(false); setHover(i); }}
                onPointerLeave={() => setHover(null)}
                onFocus={() => { setBarAt(i); setClosed(false); setFocus(i); }}
                onBlur={() => setFocus(null)}
                onClick={() => setClosed(false)}
              >
                <span className="ui-muc__value"><span className="ui-muc__roll"><span>{format(totals[i], metric)}</span></span></span>
                <span className="ui-muc__stack">
                  {segments.map((v, k) => (
                    <i
                      key={k}
                      style={{ "--ui-muc-s": SHADES[k] ?? 0.12, flexBasis: `${four((v / (totals[i] || 1)) * 100)}%` } as CSSProperties}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        {!list.length && <p className="ui-muc__empty">No usage data</p>}
        <div
          id={tipId}
          role="tooltip"
          className="ui-muc__tip"
          data-side={(active ?? 0) < list.length / 2 ? "right" : "left"}
          data-open={active !== null ? true : undefined}
          style={active !== null ? { left: `${(((active + 0.5) / Math.max(list.length, 1)) * 100)}%` } : undefined}
        >
          {picked && (
            <>
              <p className="ui-muc__tip-head">
                {picked.logo && <span className="ui-muc__tip-logo">{picked.logo}</span>}
                {picked.name} <b>{format(pickedTotal, metric)}</b>
              </p>
              <ul>
                {picked.models.map((m, k) => {
                  const v = valueOf(m.usage);
                  return (
                    <li key={m.id}>
                      <i style={{ "--ui-muc-c": picked.color ?? PALETTE[(active ?? 0) % PALETTE.length], "--ui-muc-s": SHADES[k] ?? 0.12 } as CSSProperties} />
                      <span>{m.name}</span>
                      <em>{four(pickedTotal ? (v / pickedTotal) * 100 : 0)}%</em>
                      <b>{format(v, metric)}</b>
                    </li>
                  );
                })}
              </ul>
              <p className="ui-muc__tip-total"><span>Total</span><b>{format(pickedTotal, metric)}</b></p>
            </>
          )}
        </div>
      </div>

      <div className="ui-muc__axis" aria-hidden="true" style={{ gridTemplateColumns: columns }}>
        {list.map((company, i) => (
          <span key={company.id} data-on={active === i ? true : undefined} data-dim={active !== null && active !== i ? true : undefined}>
            {company.logo && <span className="ui-muc__axis-logo">{company.logo}</span>}
            <span className="ui-muc__axis-name" title={company.name}>{company.name}</span>
          </span>
        ))}
      </div>

      <div className="ui-muc__tasks-wrap">
        <p className="ui-muc__tasks-title">{taskLabel}</p>
        {taskList.length ? (
          <ul className="ui-muc__tasks" aria-label={taskLabel}>
            {taskList.map(([kind, value]) => {
              const info = kinds[kind] ?? { label: kind, color: "#8a8f98" };
              const pct = taskSum ? (value / taskSum) * 100 : 0;
              return (
                <li
                  key={kind}
                  className="ui-muc__task"
                  title={`${info.label}: ${format(value, metric)}`}
                  data-none={pct === 0 ? true : undefined}
                  style={{ "--ui-muc-k": info.color } as CSSProperties}
                >
                  <span className="ui-muc__icon" aria-hidden="true">{info.icon ?? <i />}</span>
                  <span className="ui-muc__task-name">{info.label}</span>
                  <span className="ui-muc__task-bar" aria-hidden="true"><i style={{ width: `${four(pct)}%` }} /></span>
                  <span className="ui-muc__task-pct"><span className="ui-muc__roll"><span>{Math.round(pct)}%</span></span></span>
                  <span className="ui-muc__sr">{format(value, metric)}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="ui-muc__empty">No tasks for this period</p>
        )}
      </div>
    </section>
  );
}

function niceMax(n: number) {
  if (n <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(n)));
  const step = n / power;
  return (step <= 1 ? 1 : step <= 2 ? 2 : step <= 2.5 ? 2.5 : step <= 5 ? 5 : 10) * power;
}
