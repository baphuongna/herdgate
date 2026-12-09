/* upstream styling, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";

import {
  AiChatScreen,
  formatChange,
  growth,
  sum,
  type AiChatAnswer,
  type AiChatChart,
  type AiChatConfig,
  type AiChatPick,
  type AiChatScreenProps,
  type AiChatTurn,
} from "./ai-chat";

/*
 * AI Chat / Revenue – a chat about revenue in the App Shell. Answers come as cards: the text typed out, KPI tiles, a
 * chart (weekly trend against last year, a split by region and plan, a forecast) and follow-up questions. Drag across
 * the trend or forecast (or press Enter, move with ← →, Enter again) or click a bar of the split to ask about just
 * that part. The layout and answer parts live in ./ai-chat.tsx, shared with the other AI-chat screens.
 */

const TITLE = "Q3 revenue review";

/** Money in thousands: 1240 → "$1.24M", 86 → "$86K" */
export const formatRevenue = (k: number) =>
  k === 0
    ? "$0"
    : k >= 1e6
      ? `$${+(k / 1e6).toFixed(2)}B`
      : k >= 1e3
        ? `$${+(k / 1e3).toFixed(2)}M`
        : `$${Math.round(k)}K`;

const QUARTER: AiChatAnswer = {
  role: "assistant",
  text: "Q3 closed at $1.24M – 18% more than a year ago. Growth was steady through August and jumped in the back-to-school week, then settled about 12% higher than before.",
  kpis: [
    { label: "Revenue", value: "$1.24M", change: 18.2, since: "last year" },
    { label: "New MRR", value: "$86K", change: 9.4, since: "last year" },
    {
      label: "Churn",
      value: "2.1%",
      change: -0.6,
      since: "last year",
      goodWhenDown: true,
    },
  ],
  chart: {
    kind: "trend",
    labels: Array.from({ length: 13 }, (_, i) => `W${27 + i}`),
    current: [82, 86, 84, 89, 91, 94, 93, 97, 134, 104, 102, 106, 109],
    previous: [74, 75, 73, 77, 78, 79, 81, 80, 84, 86, 85, 88, 90],
    mark: { at: 8, text: "Back to school · +38%" },
  },
  caption: "Weekly revenue · Q3 2026 against Q3 2025 · back to school in W35",
  sources: ["Stripe", "HubSpot"],
  next: ["Split it by region", "Forecast Q4", "Why did week 35 jump?"],
};

const REGIONS: AiChatAnswer = {
  role: "assistant",
  text: "Europe still brings in half, but North America grew fastest – up 31% on last quarter. Asia-Pacific is small and flat.",
  chart: {
    kind: "split",
    title: "Q3 2026",
    previous: 1052e3,
    since: "Q2",
    groups: [
      {
        name: "Europe",
        parts: [
          { name: "Business", value: 318e3 },
          { name: "Pro", value: 196e3 },
          { name: "Starter", value: 99e3 },
        ],
      },
      {
        name: "North America",
        parts: [
          { name: "Business", value: 236e3 },
          { name: "Pro", value: 128e3 },
          { name: "Starter", value: 57e3 },
        ],
      },
      {
        name: "Asia-Pacific",
        parts: [
          { name: "Pro", value: 74e3 },
          { name: "Business", value: 52e3 },
          { name: "Starter", value: 35e3 },
        ],
      },
      {
        name: "Latin America",
        parts: [
          { name: "Pro", value: 21e3 },
          { name: "Starter", value: 14e3 },
          { name: "Business", value: 9e3 },
        ],
      },
    ],
  },
  caption: "Revenue by region, by plan",
  sources: ["Stripe"],
  next: ["Forecast Q4", "Which plans grew in North America?"],
};

const FORECAST: AiChatAnswer = {
  role: "assistant",
  text: "At this pace Q4 lands around $1.41M – likely between $1.33M and $1.49M. That clears the $1.35M target unless churn doubles.",
  kpis: [
    {
      label: "Q4 forecast",
      value: "$1.41M",
      change: 13.7,
      since: "last quarter",
    },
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

const INTRO: AiChatTurn[] = [
  { id: "u1", role: "user", text: "How did revenue develop last quarter?" },
  { id: "a1", ...QUARTER },
];

const REPLIES: Record<string, AiChatAnswer> = {
  "Split it by region": REGIONS,
  "Forecast Q4": FORECAST,
};

const total = (group: { parts: { value: number }[] }) =>
  sum(group.parts.map((part) => part.value));

function describe(chart: AiChatChart, from: number, to: number) {
  if (chart.kind === "split") {
    const group = chart.groups[from];
    const all = sum(chart.groups.map(total));
    const value = total(group);
    return {
      label: group.name,
      detail: `${formatRevenue(value / 1e3)} · ${Math.round((value / all) * 100)}% of revenue`,
    };
  }
  const label =
    from === to
      ? chart.labels[from]
      : `${chart.labels[from]} – ${chart.labels[to]}`;
  if (chart.kind === "trend") {
    const now = sum(chart.current.slice(from, to + 1));
    const before = sum(chart.previous.slice(from, to + 1));
    return {
      label,
      detail: `${formatRevenue(now)} · ${formatChange(growth(now, before))} on last year`,
    };
  }
  const values = [...chart.actual, ...chart.forecast.slice(1)].slice(
    from,
    to + 1,
  );
  return {
    label,
    detail: `${formatRevenue(sum(values))}${to >= chart.actual.length ? " · partly forecast" : ""}`,
  };
}

function answerPick(_text: string, pick: AiChatPick): AiChatAnswer {
  const chart = pick.chart;
  if (chart.kind === "split") {
    const group = chart.groups[pick.from];
    const value = total(group);
    const plans = [...group.parts].sort((a, b) => b.value - a.value);
    const top = plans[0];
    const last = plans[plans.length - 1];
    return {
      role: "assistant",
      text: `${group.name} brought in ${formatRevenue(value / 1e3)} in ${chart.title}. ${top.name} is its biggest plan with ${Math.round((top.value / value) * 100)}% – ${last.name} is still small at ${formatRevenue(last.value / 1e3)}.`,
      kpis: plans.map((plan) => ({
        label: plan.name,
        value: formatRevenue(plan.value / 1e3),
      })),
      chart: {
        kind: "split",
        title: `${group.name} · ${chart.title}`,
        groups: plans.map((plan) => ({
          name: plan.name,
          parts: [{ name: plan.name, value: plan.value }],
        })),
      },
      caption: `${group.name} by plan`,
      sources: ["Stripe"],
      next: ["Forecast Q4"],
    };
  }
  if (chart.kind === "trend") {
    const now = chart.current.slice(pick.from, pick.to + 1);
    const before = chart.previous.slice(pick.from, pick.to + 1);
    const mark =
      chart.mark && chart.mark.at >= pick.from && chart.mark.at <= pick.to
        ? chart.mark
        : undefined;
    const change = growth(sum(now), sum(before));
    return {
      role: "assistant",
      text: `${pick.label} made ${formatRevenue(sum(now))} – ${formatChange(change)} on the same weeks last year.${
        mark
          ? ` Most of the gap is the back-to-school week, when the annual plans on discount sold ${formatChange(growth(chart.current[mark.at], chart.previous[mark.at]))} more.`
          : " Growth here is steady – no single week stands out."
      }`,
      kpis: [
        { label: "This year", value: formatRevenue(sum(now)) },
        { label: "Last year", value: formatRevenue(sum(before)) },
        { label: "Change", value: formatChange(change) },
      ],
      chart:
        now.length > 1
          ? {
              kind: "trend",
              labels: chart.labels.slice(pick.from, pick.to + 1),
              current: now,
              previous: before,
            }
          : undefined,
      caption: `Weekly revenue · ${pick.label}`,
      sources: ["Stripe"],
      next: ["Split it by region", "Forecast Q4"],
    };
  }
  const values = [...chart.actual, ...chart.forecast.slice(1)].slice(
    pick.from,
    pick.to + 1,
  );
  const forecast = pick.to >= chart.actual.length;
  const target = chart.target;
  return {
    role: "assistant",
    text: `${pick.label} adds up to ${formatRevenue(sum(values))}${
      forecast
        ? ", most of it still forecast – the closer to December, the wider the range"
        : ""
    }. ${
      target === undefined
        ? ""
        : `That's ${values.filter((v) => v >= target).length} of ${values.length} months at or above the ${formatRevenue(target)} monthly target.`
    }`,
    kpis: [
      { label: "Total", value: formatRevenue(sum(values)) },
      { label: "Per month", value: formatRevenue(sum(values) / values.length) },
    ],
    sources: ["Stripe", "Forecast model"],
    next: ["What if churn doubles?"],
  };
}

export const revenueChat: AiChatConfig = {
  prefix: "ui-rva",
  title: TITLE,
  folder: "Q3 Campaign",
  chatId: "c-revenue",
  intro: INTRO,
  replies: REPLIES,
  starters: ["How did revenue develop last quarter?", ...Object.keys(REPLIES)],
  fallback: {
    role: "assistant",
    text: "I can only answer the sample questions here – connect your revenue data to ask anything.",
    next: Object.keys(REPLIES),
  },
  describe,
  answerPick,
  format: formatRevenue,
  chartLabel: "Revenue",
  trendLabels: ["This year", "Last year"],
  thinking: "Reading Stripe and HubSpot…",
  placeholder: "Ask about revenue, customers or plans…",
  start: {
    title: "Ask about your revenue",
    text: "Answers come with charts – trends, splits and forecasts from your Stripe and HubSpot data.",
  },
};

export type AiChatRevenueScreenProps = Omit<AiChatScreenProps, "config">;

export function AiChatRevenueScreen(props: AiChatRevenueScreenProps) {
  return <AiChatScreen config={revenueChat} {...props} />;
}
