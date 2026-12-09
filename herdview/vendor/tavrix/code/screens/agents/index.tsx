/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  AppShell,
  EmptyState,
  GridViewIcon,
  Icon,
  Loading,
  Skeleton,
  UserMultiple02Icon,
  useToast,
  useWorkArea,
  type AppShellProps,
  type ShellNavItem,
} from "../app-shell";
import { ArrowRight01Icon, LeftToRightListBulletIcon, PlusSignIcon, SidebarLeftIcon_r } from "../app-shell/icons";
import { agentApps, agentGroups, agentNav } from "../agent-activity/agent-layout";
import { AiMagicIcon } from "../agent-inbox-board/icons";
import { Message01Icon } from "../agent-activity/icons";
import { PlayIcon } from "../evals/icons";
import { GlobalSearchIcon } from "../settings-preferences/icons";
import { PauseIcon } from "./icons";

/*
 * Agents – the team of agents working for you: a grid (or list) of cards with each agent's mark, job, status, the
 * apps it may use, its model and this week's runs and cost. Tabs filter All agents · Working · Idle · Paused (←/→),
 * J/K and the arrow keys move between agents. An agent opens in the work area on the right: status, model, who it
 * reports to, a 14-day runs chart, its instructions (Show all), skills, apps (links to Skills and Permissions) and
 * recent tasks, with Message and Pause/Resume. "New agent" opens a dialog (name, job, model, colour) that adds it.
 */

export type AgentStatus = "working" | "idle" | "paused";
export type AgentTaskState = "running" | "done" | "failed";

export type Agent = {
  id: string;
  name: string;
  /** What it does, one line */
  role: string;
  /** Colour of its mark */
  color?: string;
  model: string;
  status: AgentStatus;
  /** What it is doing right now (working agents) */
  doing?: string;
  /** When it last ran (ms) */
  lastRun?: number;
  /** Runs this week */
  runs: number;
  /** Cost this week in EUR */
  cost: number;
  owner?: string;
  instructions?: string;
  skills?: string[];
  /** Names of the apps it may use */
  apps?: string[];
  recent?: { title: string; state: AgentTaskState; at: number }[];
  /** Runs per day, oldest first (the chart shows the last 14); without it a stable sample is drawn from the id */
  daily?: number[];
};

export type AgentsView = "grid" | "list";

export type AgentsScreenProps = Omit<AppShellProps, "children" | "onNavigate" | "workspace"> & {
  /** Workspace name (default "Fieldwork") */
  workspace?: string;
  agents?: Agent[];
  /** Grid or list (default "grid") */
  defaultView?: AgentsView;
  /** Agent open at the start (default "builder") */
  defaultOpen?: string | null;
  /** Called after Pause (paused = true) or Resume */
  onPause?: (agent: Agent, paused: boolean) => void;
  /** Message – without it the button navigates to "Thread" */
  onMessage?: (agent: Agent) => void;
  /** Called with the agent the New agent dialog created */
  onCreate?: (agent: Agent) => void;
  /** Skeleton cards and panel */
  loading?: boolean;
  /** No agents yet */
  empty?: boolean;
  /** Called with a sidebar label, "Thread", "Permissions" or "Skills" */
  onNavigate?: (label: string) => void;
};

const MIN = 6e4;
const HOUR = 60 * MIN;

/** Upstream's sample team; times are relative to `now` */
export const sampleAgents = (now = Date.now()): Agent[] => [
  {
    id: "builder",
    name: "Builder",
    role: "Writes and ships code",
    color: "#0190fe",
    model: "Opus 5.5",
    status: "working",
    doing: "Running the migration on staging",
    runs: 38,
    cost: 46.2,
    owner: "Alex Morgan",
    instructions:
      "You work in the Fieldwork monorepo. Keep pull requests small, write tests first and never deploy to production without a person approving it. When a migration touches user data, do a dry run on staging first and post the result.",
    skills: ["Code review", "Release notes", "Spreadsheet analysis"],
    apps: ["GitHub", "Linear", "Slack"],
    recent: [
      { title: "Migrate users table", state: "running", at: now - 6 * MIN },
      { title: "Fix flaky checkout test", state: "done", at: now - 3 * HOUR },
      { title: "Billing webhooks", state: "done", at: now - 26 * HOUR },
    ],
  },
  {
    id: "reviewer",
    name: "Reviewer",
    role: "Reviews pull requests",
    color: "#a651f0",
    model: "Sonnet 5.5",
    status: "working",
    doing: "Writing comments on PR #482",
    runs: 64,
    cost: 21.8,
    owner: "Alex Morgan",
    instructions:
      "Review every pull request within an hour. Bugs and security first, naming and style last. Approve only when the tests pass.",
    skills: ["Code review"],
    apps: ["GitHub", "Slack"],
    recent: [
      { title: "Review PR #482", state: "running", at: now - 4 * MIN },
      { title: "Review PR #479", state: "done", at: now - 2 * HOUR },
      { title: "Review PR #477", state: "done", at: now - 5 * HOUR },
    ],
  },
  {
    id: "writer",
    name: "Writer",
    role: "Drafts posts, emails and notes",
    color: "#ee3e9e",
    model: "Sonnet 5.5",
    status: "working",
    doing: "Drafting the release highlights",
    runs: 27,
    cost: 12.4,
    owner: "Priya Shah",
    instructions:
      "Write in Fieldwork's voice – short sentences, warm, no jargon, British spelling. Always send drafts to a person before anything goes out.",
    skills: ["Brand voice", "Weekly report", "Release notes"],
    apps: ["Google Drive", "Slack", "Gmail"],
    recent: [
      { title: "Release notes v2.4", state: "running", at: now - 2 * MIN },
      { title: "Weekly metrics digest", state: "done", at: now - 20 * MIN },
      { title: "Onboarding emails", state: "done", at: now - HOUR },
    ],
  },
  {
    id: "ops",
    name: "Ops",
    role: "Keeps data and tools tidy",
    color: "#13b3a0",
    model: "GPT-6 mini",
    status: "idle",
    lastRun: now - 7 * MIN,
    runs: 112,
    cost: 8.6,
    owner: "Jonas Weber",
    instructions:
      "Clean up CRM contacts, check dependencies every night and pay invoices that match a purchase order – ask before any payment over € 1,000.",
    skills: ["Spreadsheet analysis", "Invoice extraction"],
    apps: ["HubSpot", "Stripe", "GitHub"],
    recent: [
      { title: "Clean up CRM contacts", state: "failed", at: now - 7 * MIN },
      { title: "Dependency audit", state: "done", at: now - 9 * HOUR },
    ],
  },
  {
    id: "researcher",
    name: "Researcher",
    role: "Reads widely, writes cited briefs",
    color: "#f28a2e",
    model: "Gemini 3.8 Pro",
    status: "idle",
    lastRun: now - 2 * HOUR,
    runs: 9,
    cost: 31.5,
    owner: "Priya Shah",
    instructions:
      "Answer with sources. Check every claim against two of them, and say clearly what you couldn't confirm.",
    skills: ["Deep research", "Competitor watch"],
    apps: ["Web", "Google Drive"],
    recent: [{ title: "Competitor scan", state: "done", at: now - 2 * HOUR }],
  },
  {
    id: "support",
    name: "Support",
    role: "Answers customer questions",
    color: "#e8b000",
    model: "Grok 5",
    status: "paused",
    lastRun: now - 72 * HOUR,
    runs: 0,
    cost: 0,
    owner: "Jonas Weber",
    instructions: "Answer from the help centre only. Hand anything about billing or refunds to a person.",
    skills: ["Brand voice"],
    apps: ["Gmail", "Slack"],
    recent: [{ title: "Answered 41 tickets", state: "done", at: now - 72 * HOUR }],
  },
];

/** What the working sample agents move through in upstream's preview (one step every 2.6 s, in turn) */
export const sampleSteps: Record<string, string[]> = {
  builder: ["Running the migration on staging", "Checking 48,210 rows", "Writing the summary for review"],
  reviewer: ["Writing comments on PR #482", "Running the test suite", "Approving PR #482"],
  writer: ["Drafting the release highlights", "Matching the brand voice", "Sending the draft to Priya"],
};

const STATUS: Record<AgentStatus, string> = { working: "Working", idle: "Idle", paused: "Paused" };
const SCOPES = ["all", "working", "idle", "paused"] as const;
type Scope = (typeof SCOPES)[number];

const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euroCents = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const number = new Intl.NumberFormat("en");
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const euroCompact = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 1,
});
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const cost = (value: number) => (value >= 1e4 ? euroCompact.format(value) : euro.format(value));

/** "just now", "5 minutes ago", "2 hours ago", "yesterday" */
function ago(at: number, now: number) {
  const minutes = Math.max(0, Math.round((now - at) / MIN));
  if (minutes < 1) return "just now";
  if (minutes < 60) return relative.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  return hours < 24 ? relative.format(-hours, "hour") : relative.format(-Math.round(hours / 24), "day");
}

const isTyping = (el: Element | null) =>
  !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);

const COLORS = ["#0190fe", "#a651f0", "#13b3a0", "#ee3e9e", "#f28a2e", "#e8b000"];
const MODELS = ["Opus 5.5", "Sonnet 5.5", "Haiku 5.5", "GPT-6", "GPT-6 mini", "Gemini 3.8 Pro", "Gemini 3.8 Flash", "Grok 5"];

/** Runs per day for the last 14 days – `daily`, or a stable sample seeded by the id */
function dailyRuns(agent: Agent) {
  if (agent.daily?.length) return agent.daily.slice(-14);
  let seed = [...agent.id].reduce((h, c) => h * 31 + c.charCodeAt(0), 7) >>> 0;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  return Array.from({ length: 14 }, (_, i) =>
    agent.runs ? Math.max(0, Math.round((agent.runs / 7) * (i < 7 ? 0.8 : 1) * (0.35 + rand() * 1.3))) : 0,
  );
}

/* ── Logos ─────────────────────────────────────────────────────────────────────────────────────────────────────── */

const glyph = (d: string, fill = "currentColor") => (
  <svg viewBox="0 0 24 24" fill={fill} aria-hidden="true">
    <path d={d} />
  </svg>
);
/** Gmail, Slack and Google Drive are the same logos the other agent screens draw */
const sharedLogo = (id: string) => agentApps.find((app) => app.id === id)?.logo;

const APP_LOGOS: Record<string, () => ReactNode> = {
  GitHub: () =>
    glyph(
      "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
    ),
  Notion: () =>
    glyph(
      "M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z",
    ),
  Linear: () =>
    glyph(
      "M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z",
      "#5E6AD2",
    ),
  Slack: () => sharedLogo("slack"),
  Gmail: () => sharedLogo("gmail"),
  "Google Drive": () => sharedLogo("drive"),
  HubSpot: () =>
    glyph(
      "M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z",
      "#FF7A59",
    ),
  Stripe: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#635BFF" />
      <path
        fill="#fff"
        transform="translate(5 5) scale(0.5833)"
        d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
      />
    </svg>
  ),
};

function ClaudeLogo() {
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
  return glyph(
    "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z",
  );
}

function GeminiLogo() {
  const id = "gm" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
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

function GrokLogo() {
  return glyph(
    "M3.005 8.858 11.788 21.4h3.904L6.908 8.858zM6.905 15.825 3 21.402h3.907l1.951-2.788zM16.585 2l-6.75 9.64 1.953 2.79L20.492 2zM17.292 21.402h3.205V6.16l-3.205 4.58z",
  );
}

function ModelLogo({ model }: { model: string }) {
  const name = model.toLowerCase();
  const Logo: ComponentType | null = /gpt|o\d|openai/.test(name)
    ? OpenAiLogo
    : name.includes("gemini")
      ? GeminiLogo
      : name.includes("grok")
        ? GrokLogo
        : /opus|sonnet|haiku|claude/.test(name)
          ? ClaudeLogo
          : null;
  return Logo ? (
    <span className="ui-agn-model-logo" aria-hidden="true">
      <Logo />
    </span>
  ) : null;
}

function Model({ model }: { model: string }) {
  return (
    <span className="ui-agn-model">
      <ModelLogo model={model} />
      <span>{model}</span>
    </span>
  );
}

function AppLogo({ name }: { name: string }) {
  const logo = APP_LOGOS[name];
  if (logo) return <>{logo()}</>;
  return name === "Web" ? <Icon icon={GlobalSearchIcon} size={10} /> : <b>{name.slice(0, 1)}</b>;
}

function Apps({ apps }: { apps: string[] }) {
  const shown = apps.length > 4 ? apps.slice(0, 3) : apps;
  return (
    <span className="ui-agn-apps" title={apps.join(", ")}>
      <span className="ui-agn-apps__tiles" aria-hidden="true">
        {shown.map((app) => (
          <span key={app} className="ui-agn-apps__tile">
            <AppLogo name={app} />
          </span>
        ))}
        {apps.length > 4 && <span className="ui-agn-apps__tile ui-agn-apps__tile--more">+{apps.length - 3}</span>}
      </span>
      <span className="ui-agn-apps__text">
        {apps.length ? `Access to ${apps.length} ${apps.length === 1 ? "app" : "apps"}` : "No app access yet"}
      </span>
    </span>
  );
}

function Status({ status }: { status: AgentStatus }) {
  return (
    <span className="ui-agn-status" data-status={status}>
      {STATUS[status]}
    </span>
  );
}

/* The agent's mark: a 3 × 3 pixel pattern seeded by its id, mirrored left to right; the pixels pulse while it works */
const PIXEL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
function markPixels(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let i = 0; i < 64; i++) {
    const bits = (h >> (i % 26)) & 63;
    const cells = [0, 1, 2].flatMap((row) => {
      const side = (bits >> (row * 2)) & 1;
      return [side, (bits >> (row * 2 + 1)) & 1, side];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    h = (h * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

function AgentMark({ id, color, busy, size }: { id: string; color?: string; busy?: boolean; size?: "lg" }) {
  return (
    <span
      className="ui-agn-mark"
      data-busy={busy || undefined}
      data-size={size}
      style={color ? ({ "--agn-mark": color } as CSSProperties) : undefined}
      aria-hidden="true"
    >
      {markPixels(id || "agent").map((on, i) => (
        <i key={i} data-on={on ? "" : undefined} style={{ animationDelay: `${PIXEL_DELAYS[i]}ms` }} />
      ))}
    </span>
  );
}

const agentLabel = (agent: Agent) =>
  `${agent.name}, ${agent.role}. ${agent.status === "working" ? (agent.doing ?? "Working") : STATUS[agent.status]}`;

/* ── Screen ────────────────────────────────────────────────────────────────────────────────────────────────────── */

export function AgentsScreen({
  workspace = "Fieldwork",
  agents,
  defaultView = "grid",
  defaultOpen = "builder",
  onPause,
  onMessage,
  onCreate,
  loading,
  empty,
  onNavigate,
  ...props
}: AgentsScreenProps) {
  const isEmpty = !!empty && !loading;
  const [sample] = useState(() => sampleAgents());
  const source = agents ?? sample;
  const [list, setList] = useState(() => (isEmpty ? [] : source));
  // A new agents prop (or the empty switch) replaces the list
  const [synced, setSynced] = useState({ source, isEmpty });
  if (synced.source !== source || synced.isEmpty !== isEmpty) {
    setSynced({ source, isEmpty });
    setList(isEmpty ? [] : source);
  }
  const [view, setView] = useState<AgentsView>(defaultView);
  const [scope, setScope] = useState<Scope>("all");
  const [openId, setOpenId] = useState(defaultOpen);
  /** The New agent dialog is open; it portals into the app root */
  const [creating, setCreating] = useState<Element | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [toast, showToast] = useToast();
  const rootRef = useRef<HTMLDivElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 3e4);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!fresh) return;
    const timer = window.setTimeout(() => setFresh(null), 1400);
    return () => window.clearTimeout(timer);
  }, [fresh]);

  const shown = list.filter((agent) => scope === "all" || agent.status === scope);
  const count = (s: Scope) => (s === "all" ? list.length : list.filter((agent) => agent.status === s).length);
  const open = loading ? undefined : list.find((agent) => agent.id === openId);

  const togglePause = (agent: Agent) => {
    const pause = agent.status !== "paused";
    setList((all) =>
      all.map((a) =>
        a.id === agent.id
          ? { ...a, status: pause ? "paused" : "idle", doing: undefined, lastRun: a.lastRun ?? Date.now() }
          : a,
      ),
    );
    showToast(pause ? `${agent.name} paused` : `${agent.name} is back`);
    onPause?.(agent, pause);
  };
  const message = (agent: Agent) => (onMessage ? onMessage(agent) : onNavigate?.("Thread"));
  const openCreate = () => setCreating(rootRef.current?.closest(".ui-as-app") ?? null);
  const create = (agent: Agent) => {
    setList((all) => [...all, agent]);
    setCreating(null);
    setScope("all");
    setFresh(agent.id);
    setOpenId(agent.id);
    workArea.show("agent");
    showToast(`${agent.name} joined the team`);
    onCreate?.(agent);
  };

  const workArea = useWorkArea({
    tabs: [
      {
        id: "agent",
        title: loading ? "Loading" : open ? open.name : "Agent",
        icon: UserMultiple02Icon,
        content: loading ? (
          <PanelSkeleton />
        ) : open ? (
          <AgentPanel
            key={open.id}
            agent={open}
            now={now}
            onPause={() => togglePause(open)}
            onMessage={() => message(open)}
            onPermissions={() => onNavigate?.("Permissions")}
            onSkills={() => onNavigate?.("Skills")}
          />
        ) : (
          <div className="ui-agn-panel ui-agn-panel--empty">
            <EmptyState
              bare
              title="Nothing open"
              text="Pick an agent to see what it does, what it can use and what it worked on."
            />
          </div>
        ),
      },
    ],
    defaultTabs: ["agent"],
    newTab: false,
  });
  const select = (id: string) => {
    setOpenId(id);
    workArea.show("agent");
  };

  const agentButtons = () => [...(rootRef.current?.querySelectorAll<HTMLElement>("[data-agent]") ?? [])];
  const step = (by: number) => {
    const buttons = agentButtons();
    if (!buttons.length) return;
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    (at < 0 ? buttons[0] : buttons[Math.min(buttons.length - 1, Math.max(0, at + by))])?.focus();
  };

  /* J / K move between agents while focus is on the page (not in a field, a dialog or a menu) */
  const onWindowKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const active = document.activeElement;
    if (
      (active && active !== document.body && !rootRef.current?.contains(active)) ||
      isTyping(active) ||
      document.querySelector(".ui-agn-modal, .ui-as-popover")
    )
      return;
    const key = e.key.toLowerCase();
    if (key === "j" || key === "k") {
      e.preventDefault();
      step(key === "j" ? 1 : -1);
    }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onWindowKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const onListKey = (e: ReactKeyboardEvent<HTMLUListElement>) => {
    if ((e.target as HTMLElement).dataset.agent === undefined) return;
    if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    step(e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1);
  };
  /* ← / → move the selection inside the scope tabs and the view switch */
  const onGroupKey = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const buttons = [...e.currentTarget.querySelectorAll("button")];
    const next =
      buttons[
        (buttons.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) %
          buttons.length
      ];
    e.preventDefault();
    next?.focus();
    next?.click();
  };

  const [thread, inbox, tasks, memory] = agentNav(2);
  const nav: ShellNavItem[] = [
    thread,
    inbox,
    { label: "Agents", icon: UserMultiple02Icon },
    tasks,
    memory,
    { label: "Skills", icon: AiMagicIcon },
  ];

  return (
    <AppShell
      active="Agents"
      nav={nav}
      groups={agentGroups()}
      workspace={workspace}
      workspaceMeta="Pro · Personal"
      sideCards={false}
      workArea={workArea}
      panelTitle="Agent"
      panelWidth={{ default: 360, min: 300, max: 520 }}
      onNavigate={onNavigate}
      {...props}
    >
      <div ref={rootRef} className="ui-agn" data-view={view}>
        <div className="ui-agn__toolbar">
          <span className="ui-agn__scopes" role="tablist" aria-label="Agents" onKeyDown={onGroupKey}>
            {SCOPES.map((s) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={scope === s}
                tabIndex={scope === s ? 0 : -1}
                onClick={() => setScope(s)}
              >
                {s === "all" ? "All agents" : STATUS[s]}
                {!loading && <span className="ui-agn-num">{count(s)}</span>}
              </button>
            ))}
          </span>
          <span className="ui-agn__tools">
            <span className="ui-agn__views" role="radiogroup" aria-label="View" onKeyDown={onGroupKey}>
              {(["grid", "list"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={view === v}
                  aria-label={v === "grid" ? "Grid" : "List"}
                  data-tip={v === "grid" ? "Grid" : "List"}
                  tabIndex={view === v ? 0 : -1}
                  onClick={() => setView(v)}
                >
                  <Icon icon={v === "grid" ? GridViewIcon : LeftToRightListBulletIcon} size={15} />
                </button>
              ))}
            </span>
            <button ref={newRef} type="button" className="ui-agn__new" aria-haspopup="dialog" onClick={openCreate}>
              <Icon icon={PlusSignIcon} size={14} />
              <span>New agent</span>
            </button>
          </span>
        </div>
        <div className="ui-agn__scroll">
          {loading ? (
            <Loading label="Loading agents" className={view === "grid" ? "ui-agn-grid" : "ui-agn-rows"}>
              {[0, 1, 2, 3, 4, 5].map((i) => (view === "grid" ? <CardSkeleton key={i} i={i} /> : <RowSkeleton key={i} i={i} />))}
            </Loading>
          ) : list.length === 0 ? (
            <div className="ui-agn__none">
              <EmptyState
                icon={UserMultiple02Icon}
                title="No agents yet"
                text="An agent works for you in the background – give it a job, the apps it may use, and it reports back here."
                action={
                  <button type="button" className="ui-agn-btn" onClick={openCreate}>
                    <Icon icon={PlusSignIcon} size={14} />
                    New agent
                  </button>
                }
              />
            </div>
          ) : shown.length === 0 ? (
            <p className="ui-agn__nothing">No {STATUS[scope as AgentStatus].toLowerCase()} agents right now.</p>
          ) : view === "grid" ? (
            <ul className="ui-agn-grid" onKeyDown={onListKey}>
              {shown.map((agent, i) => (
                <li
                  key={agent.id}
                  className="ui-agn-card ui-as-rise"
                  style={{ "--i": i } as CSSProperties}
                  data-status={agent.status}
                  data-fresh={fresh === agent.id || undefined}
                >
                  <button
                    type="button"
                    className="ui-agn-card__main"
                    data-agent={agent.id}
                    aria-current={openId === agent.id || undefined}
                    aria-label={agentLabel(agent)}
                    onClick={() => select(agent.id)}
                  >
                    <span className="ui-agn-card__top">
                      <span className="ui-agn-card__tile" style={{ "--agn-mark": agent.color } as CSSProperties}>
                        <AgentMark id={agent.id} color={agent.color} busy={agent.status === "working"} />
                      </span>
                      <span className="ui-agn-card__titles">
                        <span className="ui-agn-card__name" dir="auto" title={agent.name}>
                          {agent.name}
                        </span>
                        <span className="ui-agn-card__role" dir="auto" title={agent.role}>
                          {agent.role}
                        </span>
                      </span>
                      <Status status={agent.status} />
                    </span>
                    <Apps apps={agent.apps ?? []} />
                    <span className="ui-agn-card__foot">
                      <span className="ui-agn-chip">
                        <Model model={agent.model} />
                      </span>
                      <span className="ui-agn-card__stats ui-agn-num">
                        <span title={`${number.format(agent.runs)} runs this week`}>{compact.format(agent.runs)} runs</span>
                        <span title={`${euroCents.format(agent.cost)} this week`}>{cost(agent.cost)}</span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="ui-agn-rows" onKeyDown={onListKey}>
              {shown.map((agent, i) => (
                <li
                  key={agent.id}
                  className="ui-agn-row ui-as-rise"
                  style={{ "--i": i } as CSSProperties}
                  data-status={agent.status}
                  data-fresh={fresh === agent.id || undefined}
                >
                  <button
                    type="button"
                    className="ui-agn-row__main"
                    data-agent={agent.id}
                    aria-current={openId === agent.id || undefined}
                    aria-label={agentLabel(agent)}
                    onClick={() => select(agent.id)}
                  >
                    <AgentMark id={agent.id} color={agent.color} busy={agent.status === "working"} />
                    <b className="ui-agn-row__name" dir="auto">
                      {agent.name}
                    </b>
                    <span className="ui-agn-row__role" dir="auto">
                      {agent.role}
                    </span>
                    <span className="ui-agn-row__apps">
                      <Apps apps={agent.apps ?? []} />
                    </span>
                    <span className="ui-agn-row__tag">
                      <Status status={agent.status} />
                    </span>
                    <span className="ui-agn-row__model">
                      <Model model={agent.model} />
                    </span>
                    <span className="ui-agn-row__num ui-agn-num">{compact.format(agent.runs)}</span>
                    <span className="ui-agn-row__num ui-agn-num">{cost(agent.cost)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <span className="ui-agn-sr" aria-live="polite">
          {loading ? "" : `${count("working")} working, ${count("idle")} idle, ${count("paused")} paused`}
        </span>
      </div>
      {creating &&
        createPortal(
          <NewAgent
            taken={list.map((agent) => agent.id)}
            onCreate={create}
            onClose={() => {
              setCreating(null);
              newRef.current?.focus();
            }}
          />,
          creating,
        )}
      {toast}
    </AppShell>
  );
}

/* ── Skeletons ─────────────────────────────────────────────────────────────────────────────────────────────────── */

function CardSkeleton({ i }: { i: number }) {
  return (
    <div className="ui-agn-card" data-skel="">
      <div className="ui-agn-card__main">
        <span className="ui-agn-card__top">
          <Skeleton width={22} height={22} radius={6} />
          <span className="ui-agn-card__titles">
            <span className="ui-agn-skel">
              <Skeleton width={[90, 70, 84][i % 3]} height={10} />
            </span>
            <span className="ui-agn-skel ui-agn-skel--sm">
              <Skeleton width={[130, 110, 150][i % 3]} height={8} />
            </span>
          </span>
        </span>
        <span className="ui-agn-skel">
          <Skeleton width="76%" height={9} />
        </span>
        <span className="ui-agn-card__foot">
          <Skeleton width={64} height={16} radius={5} />
          <Skeleton width={70} height={8} />
        </span>
      </div>
    </div>
  );
}

function RowSkeleton({ i }: { i: number }) {
  return (
    <div className="ui-agn-row" data-skel="">
      <div className="ui-agn-row__main">
        <Skeleton width={16} height={16} radius={4} />
        <Skeleton width={[90, 70, 84][i % 3]} height={10} />
        <span className="ui-agn-row__doing">
          <Skeleton width="60%" height={9} />
        </span>
      </div>
    </div>
  );
}

function PanelSkeleton() {
  return (
    <Loading label="Loading the agent" className="ui-agn-panel ui-agn-panel--skel">
      <div className="ui-agn-panel__head">
        <Skeleton width={22} height={22} radius={6} />
        <span className="ui-agn-panel__titles">
          <span className="ui-agn-skel">
            <Skeleton width={80} height={10} />
          </span>
          <span className="ui-agn-skel ui-agn-skel--sm">
            <Skeleton width={120} height={8} />
          </span>
        </span>
        <span className="ui-agn-panel__acts">
          <Skeleton width={88} height={28} radius={8} />
          <Skeleton width={28} height={28} radius={8} />
        </span>
      </div>
      <div className="ui-agn-props ui-agn-props--skel">
        {[120, 72, 96].map((width, i) => (
          <span key={i} className="ui-agn-props__skel">
            <Skeleton width={52} height={9} />
            <Skeleton width={width} height={9} />
          </span>
        ))}
      </div>
      <div className="ui-agn-panel__section">
        <Skeleton width={60} height={8} />
        <Skeleton width="100%" height={72} radius={8} />
      </div>
      <div className="ui-agn-panel__section">
        <Skeleton width={80} height={8} />
        <div className="ui-agn-well ui-agn-well--skel">
          {[92, 84, 60].map((width, i) => (
            <span key={i} className="ui-agn-skel">
              <Skeleton width={`${width}%`} height={9} />
            </span>
          ))}
        </div>
      </div>
    </Loading>
  );
}

/* ── Work area: the open agent ─────────────────────────────────────────────────────────────────────────────────── */

/** Runs per day over two weeks; this week's bars in the agent's colour, a scale rounded to 1 · 2 · 5 · 10 */
function RunsChart({ agent }: { agent: Agent }) {
  const days = dailyRuns(agent);
  if (!days.some(Boolean)) return null;
  const half = Math.max(1, ...days) / 2;
  const unit = 10 ** Math.floor(Math.log10(half));
  const mid = Math.max(1, [1, 2, 5, 10].map((m) => m * unit).find((v) => v >= half) ?? half);
  const top = mid * 2;
  return (
    <section className="ui-agn-panel__section" aria-label="Runs">
      <h3 className="ui-agn-panel__label ui-agn-panel__label--split">
        Runs
        <span className="ui-agn-num">
          {number.format(agent.runs)} this week · {euroCents.format(agent.cost)}
        </span>
      </h3>
      <div
        className="ui-agn-chart"
        style={{ "--agn-tone": agent.color } as CSSProperties}
        data-off={agent.status === "paused" || undefined}
        aria-hidden="true"
      >
        <div className="ui-agn-chart__y ui-agn-num">
          {[top, mid, 0].map((v) => (
            <span key={v}>{number.format(v)}</span>
          ))}
        </div>
        <div className="ui-agn-chart__plot">
          <i />
          <i />
          <i />
          <div className="ui-agn-bars">
            {days.map((v, i) => (
              <span
                key={i}
                data-now={i >= days.length - 7 || undefined}
                style={{ height: v ? `${Math.max(4, (v / top) * 100)}%` : "2px", animationDelay: `${i * 24}ms` }}
              />
            ))}
          </div>
        </div>
        <span />
        <div className="ui-agn-chart__x">
          <span>2 weeks ago</span>
          <span>Today</span>
        </div>
      </div>
    </section>
  );
}

function AgentPanel({
  agent,
  now,
  onPause,
  onMessage,
  onPermissions,
  onSkills,
}: {
  agent: Agent;
  now: number;
  onPause: () => void;
  onMessage: () => void;
  onPermissions: () => void;
  onSkills: () => void;
}) {
  const [more, setMore] = useState(false);
  const paused = agent.status === "paused";
  return (
    <div className="ui-agn-panel" aria-label={agent.name}>
      <div className="ui-agn-panel__head">
        <span className="ui-agn-panel__tile" style={{ "--agn-mark": agent.color } as CSSProperties}>
          <AgentMark id={agent.id} color={agent.color} busy={agent.status === "working"} />
        </span>
        <span className="ui-agn-panel__titles">
          <h2 className="ui-agn-panel__name" dir="auto" title={agent.name}>
            {agent.name}
          </h2>
          <span className="ui-agn-panel__role" dir="auto" title={agent.role}>
            {agent.role}
          </span>
        </span>
        <span className="ui-agn-panel__acts">
          <button type="button" className="ui-agn-btn ui-agn-btn--primary" aria-label="Message" onClick={onMessage}>
            <Icon icon={Message01Icon} size={14} />
            <span className="ui-agn-btn__label">Message</span>
          </button>
          <button
            type="button"
            className="ui-agn-btn ui-agn-btn--icon"
            aria-label={paused ? "Resume" : "Pause"}
            data-tip={paused ? "Resume" : "Pause"}
            onClick={onPause}
          >
            <Icon icon={paused ? PlayIcon : PauseIcon} size={14} />
          </button>
        </span>
      </div>
      <dl className="ui-agn-props">
        <dt>Status</dt>
        <dd>
          <span className="ui-agn-dot" data-status={agent.status} aria-hidden="true" />
          <span dir="auto">{agent.status === "working" ? (agent.doing ?? "Working") : STATUS[agent.status]}</span>
        </dd>
        <dt>Model</dt>
        <dd>
          <Model model={agent.model} />
        </dd>
        {agent.owner && (
          <>
            <dt>Reports to</dt>
            <dd>
              <span className="ui-agn-avatar" aria-hidden="true">
                {agent.owner
                  .split(" ")
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join("")}
              </span>
              <span dir="auto">{agent.owner}</span>
            </dd>
          </>
        )}
        {agent.status !== "working" && agent.lastRun && (
          <>
            <dt>Last ran</dt>
            <dd>{ago(agent.lastRun, now)}</dd>
          </>
        )}
      </dl>
      <RunsChart agent={agent} />
      {agent.instructions && (
        <section className="ui-agn-panel__section" aria-label="Instructions">
          <h3 className="ui-agn-panel__label">Instructions</h3>
          <div className="ui-agn-well">
            <p className="ui-agn-instructions" data-more={more || undefined} dir="auto">
              {agent.instructions}
            </p>
            {agent.instructions.length > 140 && (
              <button type="button" className="ui-agn-link" aria-expanded={more} onClick={() => setMore((m) => !m)}>
                {more ? "Show less" : "Show all"}
              </button>
            )}
          </div>
        </section>
      )}
      {agent.skills?.length || agent.apps?.length ? (
        <section className="ui-agn-panel__section" aria-label="Skills and apps">
          {agent.skills?.length ? (
            <>
              <h3 className="ui-agn-panel__label ui-agn-panel__label--split">
                Skills
                <button type="button" className="ui-agn-link" onClick={onSkills}>
                  Skills
                  <Icon icon={ArrowRight01Icon} size={12} />
                </button>
              </h3>
              <div className="ui-agn-tags">
                {agent.skills.map((skill) => (
                  <span key={skill} className="ui-agn-tag" dir="auto">
                    <Icon icon={AiMagicIcon} size={12} />
                    {skill}
                  </span>
                ))}
              </div>
            </>
          ) : null}
          {agent.apps?.length ? (
            <>
              <h3 className="ui-agn-panel__label ui-agn-panel__label--split ui-agn-panel__label--gap">
                Can use
                <button type="button" className="ui-agn-link" onClick={onPermissions}>
                  Permissions
                  <Icon icon={ArrowRight01Icon} size={12} />
                </button>
              </h3>
              <div className="ui-agn-tags">
                {agent.apps.map((app) => (
                  <span key={app} className="ui-agn-tag" dir="auto">
                    <span className="ui-agn-apps__tile" aria-hidden="true">
                      <AppLogo name={app} />
                    </span>
                    {app}
                  </span>
                ))}
              </div>
            </>
          ) : null}
        </section>
      ) : null}
      <section className="ui-agn-panel__section" aria-label="Recent tasks">
        <h3 className="ui-agn-panel__label">Recent tasks</h3>
        {agent.recent?.length ? (
          <ul className="ui-agn-recent">
            {agent.recent.map((task, i) => (
              <li key={task.title + i}>
                <span className="ui-agn-state" data-state={task.state} aria-hidden="true" />
                <span className="ui-agn-recent__title" dir="auto" title={task.title}>
                  {task.title}
                </span>
                <span className="ui-agn-faint">{task.state === "running" ? "now" : ago(task.at, now)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ui-agn-faint">Nothing yet – give it a first task in the Thread.</p>
        )}
      </section>
    </div>
  );
}

/* ── New agent dialog ──────────────────────────────────────────────────────────────────────────────────────────── */

function NewAgent({
  taken,
  onCreate,
  onClose,
}: {
  taken: string[];
  onCreate: (agent: Agent) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [model, setModel] = useState(MODELS[1]);
  const [color, setColor] = useState(COLORS[0]);
  const base =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "agent";
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  const ready = name.trim() && role.trim();
  const submit = () =>
    ready &&
    onCreate({
      id,
      name: name.trim(),
      role: role.trim(),
      color,
      model,
      status: "idle",
      runs: 0,
      cost: 0,
      lastRun: undefined,
      instructions: `You are ${name.trim()}. ${role.trim()}.`,
      skills: [],
      apps: [],
      recent: [],
    });
  return (
    <div className="ui-agn-modal" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="ui-agn-modal__box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ui-agn-new-title"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            return onClose();
          }
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit();
            return;
          }
          if (e.key !== "Tab") return;
          const items = [...e.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), input, textarea")];
          if (e.shiftKey && document.activeElement === items[0]) {
            e.preventDefault();
            items[items.length - 1]?.focus();
          } else if (!e.shiftKey && document.activeElement === items[items.length - 1]) {
            e.preventDefault();
            items[0]?.focus();
          }
        }}
      >
        <header className="ui-agn-modal__head">
          <span className="ui-agn-panel__tile ui-agn-modal__preview" style={{ "--agn-mark": color } as CSSProperties}>
            <AgentMark key={id} id={id} color={color} size="lg" />
          </span>
          <span className="ui-agn-modal__heading">
            <b id="ui-agn-new-title">New agent</b>
            <small>Give it a job – then the apps it may use</small>
          </span>
          <button type="button" className="ui-agn-modal__close" aria-label="Close" onClick={onClose}>
            <Icon icon={SidebarLeftIcon_r} size={15} />
          </button>
        </header>
        <div className="ui-agn-modal__body">
          <label className="ui-agn-field">
            <span>Name</span>
            <input
              autoFocus
              value={name}
              maxLength={40}
              placeholder="e.g. Scout"
              dir="auto"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="ui-agn-field">
            <span>What does it do?</span>
            <textarea
              rows={2}
              value={role}
              maxLength={120}
              placeholder="e.g. Finds leads that look like our best customers"
              dir="auto"
              onChange={(e) => setRole(e.target.value)}
            />
          </label>
          <div className="ui-agn-field">
            <span id="ui-agn-new-model">Model</span>
            <div className="ui-agn-pick" role="radiogroup" aria-labelledby="ui-agn-new-model">
              {MODELS.map((m) => (
                <button key={m} type="button" role="radio" aria-checked={model === m} onClick={() => setModel(m)}>
                  <Model model={m} />
                </button>
              ))}
            </div>
          </div>
          <div className="ui-agn-field">
            <span id="ui-agn-new-color">Color</span>
            <div className="ui-agn-swatches" role="radiogroup" aria-labelledby="ui-agn-new-color">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={c}
                  style={{ "--agn-swatch": c } as CSSProperties}
                  onClick={() => setColor(c)}
                />
              ))}
            </div>
          </div>
        </div>
        <footer className="ui-agn-modal__foot">
          <button type="button" className="ui-agn-modal__cancel" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="ui-agn__new" disabled={!ready} onClick={submit}>
            Create agent
          </button>
        </footer>
      </div>
    </div>
  );
}
