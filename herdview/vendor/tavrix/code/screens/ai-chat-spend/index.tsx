/* upstream styling, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";

import { useId, useState, type CSSProperties } from "react";
import { TrendChart } from "../../components/trend-chart";
import {
  AiChatScreen,
  formatChange,
  growth,
  sum,
  type AiChatAnswer,
  type AiChatAsk,
  type AiChatChart,
  type AiChatConfig,
  type AiChatPick,
  type AiChatScreenProps,
  type AiChatTurn,
} from "../ai-chat-revenue/ai-chat";

/*
 * AI Chat / Spend Planner – a chat about what AI costs, in the App Shell. Answers come as cards: spend by provider and
 * model (Model Usage bars), the weekly trend against the weeks before, spend by team, and a plan to play with – move
 * three levers and the savings and the six-month forecast follow; "Turn into rules" asks the next question with the
 * plan quoted above it. The chat layout and answer parts are shared with AI Chat / Revenue (../ai-chat-revenue/ai-chat);
 * the plan is drawn here and passed to an answer as a custom chart.
 */

const TITLE = "AI spend in November";
const FIRST_QUESTION = "Where does our AI spend go?";

/**
 * Money in thousands: 48.2 → "$48.2K", 0.45 → "$450", 1240 → "$1.24M". Rounds once, then moves up a unit when the
 * rounded value reaches the next one (999.6 → "$1M", not "$1000K").
 */
export function formatSpend(k: number): string {
  if (k === 0) return "$0";
  let n = k;
  if (n < 1) {
    const dollars = Math.round(n * 1e3);
    if (dollars < 1e3) return `$${dollars}`;
    n = 1;
  }
  if (n < 1e3) {
    const value = +n.toFixed(+(n < 100));
    if (value < 1e3) return `$${value}K`;
    n = 1e3;
  }
  if (n < 1e6) {
    const value = +(n / 1e3).toFixed(2);
    if (value < 1e3) return `$${value}M`;
    n = 1e6;
  }
  return `$${+(n / 1e6).toFixed(2)}B`;
}

/* ── Provider logos ───────────────────────────────────────────────────────────────────────────────── */

function AnthropicLogo() {
  return (
    <svg viewBox="0 0 1200 1200" aria-hidden="true">
      <path
        fill="#D97757"
        d="M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z"
      />
    </svg>
  );
}

function OpenAiLogo() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
    </svg>
  );
}

function GeminiLogo() {
  const id = `gm${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient
          id={id}
          x1="0"
          y1="24"
          x2="24"
          y2="0"
          gradientUnits="userSpaceOnUse"
        >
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

const PROVIDER_COLORS = {
  anthropic: "#d97757",
  openai: "var(--aui-teal, #13b3a0)",
  google: "var(--aui-blue, #0190fe)",
};

/* ── Plan ─────────────────────────────────────────────────────────────────────────────────────────── */

/** A change the plan offers: `base` is what it touches a month in dollars, `save` the share of that it saves at full */
export type SpendLever = {
  id: string;
  label: string;
  detail: string;
  /** A slider from 0 to `max` % (default 100), or a switch – on (1) or off (0) */
  kind: "range" | "switch";
  base: number;
  save: number;
  max?: number;
  value: number;
};

/** Spend a month now (dollars), the months to forecast, monthly growth and the levers */
export type SpendPlan = {
  now: number;
  months: string[];
  growth: number;
  levers: SpendLever[];
};

const leverSaves = (lever: SpendLever, value: number) =>
  lever.kind === "switch"
    ? value
      ? lever.base * lever.save
      : 0
    : lever.base * lever.save * (value / 100);

/** The plan in an answer: three totals, the levers, the forecast with and without the plan, and "Turn into rules" */
export function SpendPlanView({
  plan,
  caption,
  onAsk,
}: {
  plan: SpendPlan;
  caption?: string;
  onAsk: AiChatAsk;
}) {
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(plan.levers.map((lever) => [lever.id, lever.value])),
  );
  const id = useId();
  const saved = plan.levers.reduce(
    (total, lever) => total + leverSaves(lever, values[lever.id] ?? 0),
    0,
  );
  const withPlan = plan.now - saved;
  const path = plan.months.map(
    (_, i) => +((plan.now * (1 + plan.growth) ** (i + 1)) / 1e3).toFixed(1),
  );
  const planned = path.map((v) => +(v * (withPlan / plan.now)).toFixed(1));
  const percent = Math.round((saved / plan.now) * 100);
  const set = (lever: string, value: number) =>
    setValues((current) => ({ ...current, [lever]: value }));
  const summary = plan.levers
    .filter((lever) => values[lever.id])
    .map((lever) =>
      lever.kind === "switch"
        ? lever.label
        : `${lever.label} ${values[lever.id]}%`,
    )
    .join(" · ");

  return (
    <div className="ui-spc-plan">
      <div className="ui-spc-kpis">
        <div className="ui-spc-kpi">
          <span className="ui-spc-kpi__label">Now</span>
          <span className="ui-spc-kpi__value">
            {formatSpend(plan.now / 1e3)}
          </span>
          <span className="ui-spc-kpi__note">a month</span>
        </div>
        <div className="ui-spc-kpi">
          <span className="ui-spc-kpi__label">With the plan</span>
          <span
            key={Math.round(withPlan / 100)}
            className="ui-spc-kpi__value ui-spc-roll"
          >
            {formatSpend(withPlan / 1e3)}
          </span>
          <span className="ui-spc-kpi__note">a month</span>
        </div>
        <div className="ui-spc-kpi">
          <span className="ui-spc-kpi__label">You save</span>
          <span
            key={`s${Math.round(saved / 100)}`}
            className="ui-spc-kpi__value ui-spc-roll"
          >
            {formatSpend(saved / 1e3)}
          </span>
          <span className="ui-spc-kpi__change" data-good="">
            {"−"}
            {percent}
            {"% a month"}
          </span>
        </div>
      </div>
      <div className="ui-spc-levers" role="group" aria-label="What to change">
        {plan.levers.map((lever) => {
          const value = values[lever.id] ?? 0;
          const max = lever.max ?? 100;
          const saves = leverSaves(lever, value);
          return (
            <div
              key={lever.id}
              className="ui-spc-lever"
              // Upstream's expression: a switch renders data-on="1", a slider data-on="true"
              data-on={(lever.kind === "switch" ? value : value > 0) || undefined}
            >
              <div className="ui-spc-lever__text">
                <label
                  className="ui-spc-lever__label"
                  htmlFor={`${id}-${lever.id}`}
                >
                  {lever.label}
                </label>
                <span className="ui-spc-lever__detail">{lever.detail}</span>
              </div>
              <span className="ui-spc-lever__save" aria-live="off">
                {saves > 0 ? `−${formatSpend(saves / 1e3)}` : "—"}
              </span>
              {lever.kind === "switch" ? (
                <button
                  type="button"
                  id={`${id}-${lever.id}`}
                  role="switch"
                  aria-checked={!!value}
                  className="ui-spc-switch"
                  onClick={() => set(lever.id, value ? 0 : 1)}
                >
                  <span aria-hidden="true" />
                </button>
              ) : (
                <span className="ui-spc-range-wrap">
                  <input
                    id={`${id}-${lever.id}`}
                    className="ui-spc-range"
                    type="range"
                    min={0}
                    max={max}
                    step={5}
                    value={value}
                    aria-valuetext={`${value}% – saves ${formatSpend(saves / 1e3)} a month`}
                    style={{ "--p": `${(value / max) * 100}%` } as CSSProperties}
                    onChange={(e) => set(lever.id, Number(e.target.value))}
                  />
                  <span className="ui-spc-range-value">
                    {value}
                    {"%"}
                  </span>
                </span>
              )}
            </div>
          );
        })}
      </div>
      <figure className="ui-spc-figure">
        <figcaption className="ui-spc-figure__head">
          <span>{caption}</span>
          <span className="ui-spc-legend">
            <span>
              <i style={{ background: "var(--spc-gray)" }} data-dashed="" />
              {"Today's path"}
            </span>
            <span>
              <i style={{ background: "var(--spc-blue)" }} />
              {"With the plan"}
            </span>
          </span>
        </figcaption>
        <TrendChart
          labels={plan.months}
          series={[
            { label: "With the plan", values: planned, color: "var(--spc-blue)" },
            { label: "Today's path", values: path, previous: true },
          ]}
          variant="area"
          format={formatSpend}
          height={170}
          label={caption ?? "Forecast"}
        />
      </figure>
      <div className="ui-spc-plan__foot">
        <span className="ui-spc-plan__sum">
          {"Over "}
          {plan.months.length}
          {" months: "}
          <b>{formatSpend(sum(planned))}</b>
          {" instead of "}
          {formatSpend(sum(path))}
        </span>
        <button
          type="button"
          className="ui-spc-apply"
          onClick={() =>
            onAsk("Turn the plan into rules", undefined, summary || "No changes")
          }
        >
          Turn into rules
        </button>
      </div>
    </div>
  );
}

const planChart = (plan: SpendPlan): AiChatAnswer["chart"] => ({
  kind: "custom",
  render: ({ caption, onAsk }) => (
    <SpendPlanView plan={plan} caption={caption} onAsk={onAsk} />
  ),
});

/* ── Sample answers ───────────────────────────────────────────────────────────────────────────────── */

const PROVIDERS: AiChatAnswer = {
  role: "assistant",
  text: "You spent $48.2K on AI this month – 22% more than in October. Opus 5.5 is more than half of it, mostly long agent runs; GPT-6 and Gemini are small and steady.",
  kpis: [
    {
      label: "Spend this month",
      value: "$48.2K",
      change: 22,
      since: "October",
      goodWhenDown: true,
    },
    {
      label: "Per active user",
      value: "$3.10",
      change: 4.2,
      since: "October",
      goodWhenDown: true,
    },
    { label: "Runs", value: "18.4K", change: 31.5, since: "October" },
  ],
  chart: {
    kind: "split",
    title: "November",
    previous: 39500,
    since: "October",
    groups: [
      {
        name: "Anthropic",
        logo: <AnthropicLogo />,
        color: PROVIDER_COLORS.anthropic,
        parts: [
          { name: "Opus 5.5", value: 26100 },
          { name: "Sonnet 5.5", value: 9800 },
          { name: "Haiku 5.5", value: 1400 },
        ],
      },
      {
        name: "OpenAI",
        logo: <OpenAiLogo />,
        color: PROVIDER_COLORS.openai,
        parts: [
          { name: "GPT-6", value: 5900 },
          { name: "GPT-6 mini", value: 1100 },
        ],
      },
      {
        name: "Google",
        logo: <GeminiLogo />,
        color: PROVIDER_COLORS.google,
        parts: [
          { name: "Gemini 3.8 Pro", value: 3000 },
          { name: "Gemini 3.8 Flash", value: 900 },
        ],
      },
    ],
  },
  caption: "AI spend by provider, by model · November",
  sources: ["Usage API", "Billing"],
  next: ["Where can we save?", "Show the trend", "Which team spends most?"],
};

const TREND: AiChatAnswer = {
  role: "assistant",
  text: "Spend grew steadily – about 4% a week – with one spike in W44, when the full eval suite ran twice on Opus. Without it, November would be closer to $40K.",
  kpis: [
    {
      label: "Weekly average",
      value: "$9.3K",
      change: 51,
      since: "the 12 weeks before",
      goodWhenDown: true,
    },
    { label: "Biggest week", value: "$17.6K" },
    { label: "Growth per week", value: "+4.1%" },
  ],
  chart: {
    kind: "trend",
    labels: Array.from({ length: 12 }, (_, i) => `W${36 + i}`),
    current: [7.1, 7.4, 7.6, 7.9, 8.3, 8.1, 8.8, 9.2, 17.6, 10.1, 10.6, 11.2],
    previous: [5.2, 5.4, 5.3, 5.6, 5.9, 6, 6.1, 6.4, 6.6, 6.9, 7, 7.2],
    mark: { at: 8, text: "Eval run · +$8K" },
  },
  caption:
    "Weekly AI spend · the last 12 weeks against the 12 before · eval run in W44",
  sources: ["Usage API"],
  next: ["Where can we save?", "Which team spends most?"],
};

export const samplePlan: SpendPlan = {
  now: 48200,
  months: ["Dec", "Jan", "Feb", "Mar", "Apr", "May"],
  growth: 0.06,
  levers: [
    {
      id: "route",
      label: "Route routine work to Haiku",
      detail: "Summaries, tagging and checks don't need Opus",
      kind: "range",
      base: 18000,
      save: 0.85,
      value: 40,
    },
    {
      id: "cache",
      label: "Cache shared prompts",
      detail: "System prompts and tool docs go out with every run",
      kind: "range",
      base: 12000,
      save: 0.9,
      max: 80,
      value: 30,
    },
    {
      id: "batch",
      label: "Run overnight evals as a batch",
      detail: "Half the price when results can wait until morning",
      kind: "switch",
      base: 7400,
      save: 0.5,
      value: 1,
    },
  ],
};

const SAVE: AiChatAnswer = {
  role: "assistant",
  text: "Three changes would cut about a quarter of it without slowing anything down. Move the levers to see what each one saves – the forecast follows.",
  chart: planChart(samplePlan),
  caption: "Monthly AI spend · today's path against the plan",
  sources: ["Usage API"],
  next: ["Show the trend", "Which team spends most?"],
};

const TEAMS: AiChatAnswer = {
  role: "assistant",
  text: "Engineering is half of it – Builder and Reviewer run long Opus sessions on every pull request. Research comes second, mostly deep-research runs across three providers.",
  chart: {
    kind: "split",
    title: "November",
    groups: [
      {
        name: "Engineering",
        parts: [
          { name: "Opus 5.5", value: 21000 },
          { name: "Sonnet 5.5", value: 4200 },
        ],
      },
      {
        name: "Research",
        parts: [
          { name: "Opus 5.5", value: 5100 },
          { name: "Gemini 3.8 Pro", value: 3000 },
          { name: "GPT-6", value: 1800 },
          { name: "Gemini 3.8 Flash", value: 900 },
          { name: "Haiku 5.5", value: 200 },
        ],
      },
      {
        name: "Marketing",
        parts: [
          { name: "GPT-6", value: 4100 },
          { name: "Sonnet 5.5", value: 2800 },
        ],
      },
      {
        name: "Support",
        parts: [
          { name: "Sonnet 5.5", value: 2800 },
          { name: "Haiku 5.5", value: 1200 },
          { name: "GPT-6 mini", value: 1100 },
        ],
      },
    ],
  },
  caption: "AI spend by team, by model · November",
  sources: ["Usage API"],
  next: ["Where can we save?"],
};

const RULES: AiChatAnswer = {
  role: "assistant",
  text: "Done – three rules wait for your review in Permissions: routine tasks try Haiku first, shared prompts are cached for an hour, and overnight evals run as a batch. They start on Monday unless you change them.",
  sources: ["Permissions"],
  next: ["Show the trend"],
};

const INTRO: AiChatTurn[] = [
  { id: "u1", role: "user", text: FIRST_QUESTION },
  { id: "a1", ...PROVIDERS },
];

const REPLIES: Record<string, AiChatAnswer> = {
  "Where can we save?": SAVE,
  "Show the trend": TREND,
  "Which team spends most?": TEAMS,
  "Turn the plan into rules": RULES,
};

/* ── Picks ────────────────────────────────────────────────────────────────────────────────────────── */

const total = (group: { parts: { value: number }[] }) =>
  sum(group.parts.map((part) => part.value));

function describe(chart: AiChatChart, from: number, to: number) {
  if (chart.kind === "split") {
    const group = chart.groups[from];
    const all = sum(chart.groups.map(total));
    const value = total(group);
    return {
      label: group.name,
      detail: `${formatSpend(value / 1e3)} · ${Math.round((value / all) * 100)}% of spend`,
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
      detail: `${formatSpend(now)} · ${formatChange(growth(now, before))} on the weeks before`,
    };
  }
  const values = [...chart.actual, ...chart.forecast.slice(1)].slice(
    from,
    to + 1,
  );
  return {
    label,
    detail: `${formatSpend(sum(values))}${to >= chart.actual.length ? " · partly forecast" : ""}`,
  };
}

function answerPick(_text: string, pick: AiChatPick): AiChatAnswer {
  const chart = pick.chart;
  if (chart.kind === "split") {
    const group = chart.groups[pick.from];
    const value = total(group);
    const models = [...group.parts].sort((a, b) => b.value - a.value);
    const top = models[0];
    const last = models[models.length - 1];
    return {
      role: "assistant",
      text: `${group.name} cost ${formatSpend(value / 1e3)} in ${chart.title}. ${top.name} is most of it with ${Math.round((top.value / value) * 100)}%${
        models.length > 1
          ? ` – ${last.name} is only ${formatSpend(last.value / 1e3)}`
          : ""
      }.`,
      kpis: models.map((model) => ({
        label: model.name,
        value: formatSpend(model.value / 1e3),
      })),
      chart: {
        kind: "split",
        title: `${group.name} · ${chart.title}`,
        groups: models.map((model) => ({
          name: model.name,
          color: group.color,
          parts: [{ name: model.name, value: model.value }],
        })),
      },
      caption: `${group.name} by model`,
      sources: ["Usage API"],
      next: ["Where can we save?"],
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
      text: `${pick.label} cost ${formatSpend(sum(now))} – ${formatChange(change)} on the weeks before.${
        mark
          ? ` Most of the gap is the eval run in ${chart.labels[mark.at]}, which ran the full suite on Opus twice – ${formatSpend(chart.current[mark.at] - chart.previous[mark.at])} more than a usual week.`
          : " Growth here is steady – no single week stands out."
      }`,
      kpis: [
        { label: "Now", value: formatSpend(sum(now)) },
        { label: "Before", value: formatSpend(sum(before)) },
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
      caption: `Weekly AI spend · ${pick.label}`,
      sources: ["Usage API"],
      next: ["Where can we save?", "Which team spends most?"],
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
    text: `${pick.label} adds up to ${formatSpend(sum(values))}${
      forecast
        ? ", most of it still forecast – the closer to December, the wider the range"
        : ""
    }. ${
      target === undefined
        ? ""
        : `That's ${values.filter((v) => v >= target).length} of ${values.length} months at or above the ${formatSpend(target)} monthly target.`
    }`,
    kpis: [
      { label: "Total", value: formatSpend(sum(values)) },
      { label: "Per month", value: formatSpend(sum(values) / values.length) },
    ],
    sources: ["Usage API", "Forecast model"],
    next: ["What if churn doubles?"],
  };
}

export const spendChat: AiChatConfig = {
  prefix: "ui-spc",
  title: TITLE,
  folder: "Operations",
  chatId: "c-spend",
  intro: INTRO,
  replies: REPLIES,
  starters: [FIRST_QUESTION, ...Object.keys(REPLIES).slice(0, 3)],
  fallback: {
    role: "assistant",
    text: "I can only answer the sample questions here – connect your usage data to ask anything.",
    next: Object.keys(REPLIES),
  },
  describe,
  answerPick,
  format: formatSpend,
  chartLabel: "Spend",
  trendLabels: ["Now", "Before"],
  thinking: "Reading your usage…",
  placeholder: "Ask about spend, models or teams…",
  start: {
    title: "Ask about your AI spend",
    text: "Answers come with charts – where the money goes, how it grows and what to change, from your usage data.",
  },
};

export type AiChatSpendScreenProps = Omit<AiChatScreenProps, "config">;

export function AiChatSpendScreen(props: AiChatSpendScreenProps) {
  return <AiChatScreen config={spendChat} {...props} />;
}
