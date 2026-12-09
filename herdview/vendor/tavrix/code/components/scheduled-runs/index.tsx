/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { Fragment, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import "./index.css";

/*
 * Scheduled Runs – a week of sessions with a usage limit each. Small tasks fill the gaps, big ones
 * are split across sessions, and any card can be dragged or moved with the keyboard between them.
 * `planWeek` is exported so the same plan can be made on the server.
 */

export type StatIconName = "doc" | "check" | "link" | "pr" | "ticket" | "issues";
export type ScheduledStat = {
  label: string;
  value: string | number;
  icon?: StatIconName;
};
export type ScheduledTask = {
  id: string;
  title: string;
  /** Share of one session's limit, in percent */
  usage: number;
  agent?: string;
  detail?: string;
  /** The task's own mark – any 16px node */
  mark?: ReactNode;
  stats?: ScheduledStat[];
  /** Booked cards keep their place */
  at?: { day: number; session: number };
};
export type WeekSlot = { day: number; session: number };
export type ScheduledPart = {
  task: ScheduledTask;
  day: number;
  session: number;
  usage: number;
  part: number;
  parts: number;
};
export type ScheduledAgent = { name: string; logo?: ReactNode };

export type ScheduledRunsProps = {
  tasks?: ScheduledTask[];
  /** Column heads */
  days?: (string | { name: string; date?: string })[];
  /** Row heads – when a session starts */
  sessions?: string[];
  /** The session running now – earlier ones are dimmed and take no new tasks */
  now?: WeekSlot;
  /** What one session can take */
  limit?: number;
  /** A split task never leaves a smaller piece */
  minPiece?: number;
  agents?: ScheduledAgent[];
  defaultMode?: "auto" | "manual";
  /** In Auto: sorts the stack in on its own – after 800ms, or after the number of ms */
  autoRun?: boolean | number;
  /** Clears the week and sorts in again, over and over – for demos */
  loop?: boolean;
  title?: string;
  note?: string;
  onScheduled?: (parts: ScheduledPart[]) => void;
  onPlace?: (task: ScheduledTask, parts: ScheduledPart[]) => void;
  onMove?: (part: ScheduledPart, to: WeekSlot) => void;
  className?: string;
};

const GITHUB_MARK = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-srn-strong)" }}>
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);
const NPM_MARK = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-srn-strong)" }}>
    <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" />
  </svg>
);
const LINEAR_MARK = (
  <svg viewBox="0 0 24 24" fill="#5E6AD2" aria-hidden="true">
    <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" />
  </svg>
);
const SLACK_MARK = (
  <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
    <g transform="translate(0 0)"><path d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z" fill="#36C5F0" /><path d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z" fill="#36C5F0" /></g>
    <g transform="translate(26.28 0)"><path d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z" fill="#2EB67D" /><path d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z" fill="#2EB67D" /></g>
    <g transform="translate(0 26.28)"><path d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z" fill="#E01E5A" /><path d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z" fill="#E01E5A" /></g>
    <g transform="translate(26.28 26.28)"><path d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z" fill="#ECB22E" /><path d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z" fill="#ECB22E" /></g>
  </svg>
);
const CLAUDE_LOGO = (
  <svg viewBox="0 0 24 24" fill="#D97757" aria-hidden="true">
    <path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z" />
  </svg>
);
const CODEX_LOGO = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-srn-strong)" }}>
    <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
  </svg>
);
const GEMINI_LOGO = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <defs>
      <linearGradient id="ui-srn-gm" x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#1C7DFF" />
        <stop offset="0.5" stopColor="#8A55F0" />
        <stop offset="1" stopColor="#E8508B" />
      </linearGradient>
    </defs>
    <path fill="url(#ui-srn-gm)" d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81" />
  </svg>
);

const STAT_PATHS: Record<StatIconName, ReactNode> = {
  doc: <><path d="M4 2.5h5l3 3v8H4z" /><path d="M9 2.5v3h3" /></>,
  check: <><circle cx="8" cy="8" r="5.5" /><path d="m5.75 8.25 1.5 1.5 3-3.25" /></>,
  link: <path d="m6.5 9.5 3-3M5.75 7.25l-1 1a2.12 2.12 0 0 0 3 3l1-1M10.25 8.75l1-1a2.12 2.12 0 0 0-3-3l-1 1" />,
  pr: <><circle cx="4.5" cy="3.75" r="1.5" /><circle cx="4.5" cy="12.25" r="1.5" /><circle cx="11.5" cy="12.25" r="1.5" /><path d="M4.5 5.25v5.5M11.5 10.75V8a2 2 0 0 0-2-2H7.5" /></>,
  ticket: <path d="M3 3.5h10v7.5H7.5L4.5 13.5V11H3z" />,
  issues: <><circle cx="8" cy="8" r="5.5" /><circle cx="8" cy="8" r="1" fill="currentColor" stroke="none" /></>,
};
const statIcon = (label: string): StatIconName => {
  const l = label.toLowerCase();
  if (l.includes("pull request")) return "pr";
  if (l.includes("endpoint") || l.includes("quer")) return "link";
  if (l.includes("test")) return "check";
  if (l.includes("issue")) return "issues";
  if (l.includes("ticket") || l.includes("comment")) return "ticket";
  return "doc";
};
const StatIcon = ({ icon }: { icon: StatIconName }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">{STAT_PATHS[icon]}</svg>
);

const SPARKLE = (
  <svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
    <path d="M8 1.75c.3 2.9 1.35 3.95 4.25 4.25C9.35 6.3 8.3 7.35 8 10.25 7.7 7.35 6.65 6.3 3.75 6 6.65 5.7 7.7 4.65 8 1.75Z" />
    <path d="M12.25 9.5c.15 1.3.6 1.75 1.9 1.9-1.3.15-1.75.6-1.9 1.9-.15-1.3-.6-1.75-1.9-1.9 1.3-.15 1.75-.6 1.9-1.9Z" />
  </svg>
);

const DEFAULT_DAYS = [
  { name: "TUE", date: "27" },
  { name: "WED", date: "28" },
  { name: "THU", date: "29" },
];
const DEFAULT_SESSIONS = ["07:00", "12:00", "17:00"];
const DEFAULT_AGENTS = [
  { name: "Claude Code", logo: CLAUDE_LOGO },
  { name: "Codex", logo: CODEX_LOGO },
  { name: "Gemini CLI", logo: GEMINI_LOGO },
];
const DEFAULT_TASKS: ScheduledTask[] = [
  { id: "upgrade", title: "Upgrade to React 19", usage: 30, agent: "Claude Code", mark: GITHUB_MARK, stats: [{ label: "files changed", value: 48 }], detail: "Bump every package and fix the breaking changes", at: { day: 0, session: 0 } },
  { id: "triage", title: "Triage 120 open issues", usage: 25, agent: "Codex", mark: GITHUB_MARK, stats: [{ label: "issues", value: 120 }], detail: "Label, size and route every issue older than a week", at: { day: 1, session: 0 } },
  { id: "release", title: "Ship the v3.0 release", usage: 60, agent: "Claude Code", mark: GITHUB_MARK, stats: [{ label: "pull requests", value: 14 }], detail: "Changelog, migration guide, tags and the publish step", at: { day: 2, session: 0 } },
  { id: "metrics", title: "Q4 metrics report", usage: 40, agent: "Claude Code", mark: GITHUB_MARK, stats: [{ label: "sheets", value: 6 }, { label: "comments", value: 3 }], detail: "Signups, activation and churn with a one-page summary for the board", at: { day: 0, session: 1 } },
  { id: "search", title: "Rebuild help center search", usage: 20, agent: "Gemini CLI", mark: GEMINI_LOGO, stats: [{ label: "articles", value: 340 }, { label: "queries", value: 50 }], detail: "Index 340 articles and tune ranking on the top 50 queries", at: { day: 1, session: 2 } },
  { id: "oauth", title: "Migrate auth to OAuth 2.1", usage: 140, agent: "Claude Code", mark: GITHUB_MARK, stats: [{ label: "files changed", value: 63 }, { label: "tests", value: 210 }], detail: "Move every login to PKCE and keep the old tokens working" },
  { id: "api-docs", title: "Public API reference", usage: 45, agent: "Codex", mark: NPM_MARK, stats: [{ label: "pages", value: 38 }, { label: "endpoints", value: 52 }], detail: "Every endpoint with a curl and an SDK example" },
  { id: "flaky", title: "Fix the flaky checkout suite", usage: 35, agent: "Claude Code", mark: GITHUB_MARK, stats: [{ label: "flaky tests", value: 12 }, { label: "pull request", value: 1 }], detail: "Find why 12 tests fail one run in twenty and fix them" },
  { id: "support", title: "Support themes for October", usage: 25, agent: "Gemini CLI", mark: SLACK_MARK, stats: [{ label: "tickets", value: 480 }], detail: "Cluster 480 tickets into themes, with quotes for each" },
  { id: "billing", title: "Split billing into a service", usage: 90, agent: "Claude Code", mark: LINEAR_MARK, stats: [{ label: "files changed", value: 112 }, { label: "pull requests", value: 3 }], detail: "Move invoices, usage and webhooks out of the monolith" },
  { id: "changelog", title: "November changelog", usage: 20, agent: "Gemini CLI", mark: NPM_MARK, stats: [{ label: "pull requests", value: 46 }], detail: "Everything merged since November 1, grouped for skimmers" },
];

/** Booked tasks keep their slot; the rest fill the first session with room, splitting only when needed. */
export function planWeek(
  tasks: ScheduledTask[],
  days: number,
  sessions: number,
  limit: number,
  minPiece: number,
  now: WeekSlot = { day: 0, session: 0 },
): { parts: ScheduledPart[]; stack: ScheduledTask[] } {
  const parts: ScheduledPart[] = [];
  const used: number[] = Array(days * sessions).fill(0);
  const stack: ScheduledTask[] = [];
  const valid = (t: ScheduledTask) => t && Number.isFinite(t.usage);
  const size = (t: ScheduledTask) => Math.max(1, t.usage);
  const first = now.day * sessions + now.session;
  const slots = Array.from({ length: days * sessions }, (_, i) => ({ day: Math.floor(i / sessions), session: i % sessions })).filter((slot) => slot.day * sessions + slot.session >= first);

  tasks.filter(valid).forEach((task) => {
    if (task.at && task.at.day >= 0 && task.at.day < days && task.at.session >= 0 && task.at.session < sessions) {
      const key = task.at.day * sessions + task.at.session;
      const whole = Math.min(limit, size(task));
      parts.push({ task, ...task.at, usage: whole, part: 1, parts: 1 });
      used[key] += whole;
      return;
    }
    stack.push(task);
  });

  // In stack order: a task that fits waits for the first session with room; only a task bigger than the limit is split.
  const rest: ScheduledTask[] = [];
  stack.forEach((task) => {
    const need = size(task);
    if (need <= limit) {
      const free = slots.find((s) => used[s.day * sessions + s.session] + need <= limit);
      if (free) {
        parts.push({ task, ...free, usage: need, part: 1, parts: 1 });
        used[free.day * sessions + free.session] += need;
        return;
      }
      rest.push(task);
      return;
    }
    let left = need;
    const pieces: ScheduledPart[] = [];
    for (const slot of slots) {
      if (left <= 0) break;
      const room = limit - used[slot.day * sessions + slot.session];
      if (room < minPiece) continue;
      let take = Math.min(room, left);
      if (left > take && left - take < minPiece) take -= minPiece - (left - take);
      if (take < minPiece && left >= minPiece) continue;
      pieces.push({ task, ...slot, usage: take, part: pieces.length + 1, parts: 0 });
      used[slot.day * sessions + slot.session] += take;
      left -= take;
    }
    if (left > 0) {
      pieces.forEach((p) => { used[p.day * sessions + p.session] -= p.usage; });
      rest.push(task);
    } else {
      pieces.forEach((p) => { p.parts = pieces.length; parts.push(p); });
    }
  });

  return { parts, stack: rest };
}

const dayName = (days: NonNullable<ScheduledRunsProps["days"]>, i: number) => {
  const d = days[i];
  return typeof d === "string" ? d : d.name;
};

export function ScheduledRuns({
  tasks = DEFAULT_TASKS,
  days = DEFAULT_DAYS,
  sessions = DEFAULT_SESSIONS,
  now = { day: 0, session: 0 },
  limit = 100,
  minPiece = 15,
  agents = DEFAULT_AGENTS,
  defaultMode = "auto",
  autoRun = false,
  loop = false,
  title = "This week",
  note = "5-hour sessions",
  onScheduled,
  onPlace,
  onMove,
  className,
}: ScheduledRunsProps) {
  const [mode, setMode] = useState<"auto" | "manual">(defaultMode);
  const bookedOf = () => tasks.filter((t) => t.at && Number.isFinite(t.usage)).map((t) => ({ task: t, ...t.at!, usage: Math.min(limit, Math.max(1, t.usage)), part: 1, parts: 1 }));
  const [parts, setParts] = useState<ScheduledPart[]>(bookedOf);
  const [stack, setStack] = useState<ScheduledTask[]>(() => tasks.filter((t) => !t.at && Number.isFinite(t.usage)));
  const [gone, setGone] = useState<string[]>([]);
  const [flying, setFlying] = useState<string[]>([]);
  const [fresh, setFresh] = useState<string[]>([]);
  const [landing, setLanding] = useState<string[]>([]);
  const [details, setDetails] = useState<{ key: string; left: number; top: number } | null>(null);
  const [held, setHeld] = useState<{ key: string; day: number; session: number } | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [live, setLive] = useState("");
  const [cycle, setCycle] = useState(0);
  const root = useRef<HTMLElement>(null);
  const tiles = useRef<Map<string, HTMLElement>>(new Map());
  const flier = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ x: number; y: number; key: string; day: number; session: number; moved: boolean } | null>(null);
  const flights = useRef<Animation[]>([]);
  const gen = useRef(0);
  const helpId = useId();
  const agentList: ScheduledAgent[] = agents.length ? agents : Array.from(new Set(tasks.map((t) => t.agent).filter(Boolean) as string[])).map((name) => ({ name }));

  const reset = () => {
    gen.current += 1;
    flights.current.forEach((a) => a.cancel());
    flights.current = [];
    setParts(bookedOf());
    setStack(tasks.filter((t) => !t.at && Number.isFinite(t.usage)));
    setGone([]);
    setFlying([]);
    setFresh([]);
    setLanding([]);
    setHeld(null);
    setDetails(null);
  };

  // A flier clone glides from the source to the target chip (650ms, the house ease), then the chip drops in.
  const flyAndLand = (made: ScheduledPart[], source: { el?: HTMLElement | null; rect?: DOMRect; flier?: HTMLDivElement | null }, onLanded?: () => void) => {
    const keys = made.map((p) => `${p.task.id}-${p.part}`);
    const g = gen.current;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (g !== gen.current) return;
      const rootEl = root.current;
      const to = tiles.current.get(keys[0]);
      const finish = () => {
        if (g !== gen.current) return;
        source.flier?.remove();
        setLanding((l) => l.filter((k) => !keys.includes(k)));
        onLanded?.();
      };
      const from = source.rect ?? source.el?.getBoundingClientRect();
      if (!rootEl || !to || !from) { finish(); return; }
      const base = rootEl.getBoundingClientRect();
      const b = to.getBoundingClientRect();
      const flier = source.flier ?? document.createElement("div");
      if (!source.flier) {
        flier.className = "ui-srn__flier";
        const clone = source.el?.cloneNode(true) as HTMLElement | undefined;
        if (!clone) { finish(); return; }
        clone.removeAttribute("data-held");
        clone.removeAttribute("data-flying");
        clone.removeAttribute("data-open");
        flier.appendChild(clone);
        rootEl.appendChild(flier);
      }
      flier.style.transform = "";
      flier.style.width = `${from.width}px`;
      flier.style.left = `${from.left - base.left}px`;
      flier.style.top = `${from.top - base.top}px`;
      const anim = flier.animate(
        [
          { left: `${from.left - base.left}px`, top: `${from.top - base.top}px`, width: `${from.width}px` },
          { left: `${b.left - base.left}px`, top: `${b.top - base.top}px`, width: `${b.width}px` },
        ],
        { duration: 650, easing: "cubic-bezier(0.32, 0.72, 0.24, 1)", fill: "forwards" },
      );
      flights.current.push(anim);
      anim.onfinish = () => { flier.remove(); finish(); };
    }));
  };

  // Auto: the stack flies in one card at a time, top to bottom; loop clears the week and does it again.
  const runAutoSort = () => {
    const plan = planWeek(tasks, days.length, sessions.length, limit, minPiece, now);
    const seq: Array<[ScheduledTask, ScheduledPart[]]> = [];
    plan.parts.filter((p) => !p.task.at).forEach((p) => {
      const last = seq[seq.length - 1];
      if (last && last[0].id === p.task.id) last[1].push(p);
      else seq.push([p.task, [p]]);
    });
    const g = gen.current;
    let i = 0;
    const step = () => {
      if (g !== gen.current) return;
      if (i >= seq.length) {
        setLive("Auto-schedule is done");
        onScheduled?.(plan.parts);
        if (loop) window.setTimeout(() => { if (g === gen.current) { reset(); setCycle((c) => c + 1); } }, 3000);
        return;
      }
      const [task, parts] = seq[i++];
      const src = tiles.current.get(`stack:${task.id}`);
      const rect = src?.getBoundingClientRect();
      const clone = src ? (src.cloneNode(true) as HTMLElement) : undefined;
      const first = parts[0], rest = parts.slice(1);
      setParts((cur) => [...cur, first]);
      setGone((gl) => [...gl, task.id]);
      setFlying((fl) => [...fl, task.id]);
      setLanding((l) => [...l, `${first.task.id}-${first.part}`]);
      flyAndLand([first], { el: clone ?? null, rect }, () => {
        // Extra parts pop in with the drop animation as the first one lands.
        if (rest.length) {
          setParts((cur) => [...cur, ...rest]);
          setFresh((f) => [...f, ...rest.map((p) => `${p.task.id}-${p.part}`)]);
        }
      });
      window.setTimeout(step, 810);
    };
    if (seq.length) step();
    else { setLive("Auto-schedule is done"); onScheduled?.(plan.parts); }
  };

  useEffect(() => {
    if (mode !== "auto" || !autoRun) return;
    const delay = typeof autoRun === "number" ? autoRun : 800;
    const id = window.setTimeout(runAutoSort, delay);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, autoRun, cycle, tasks, days.length, sessions.length, limit, minPiece, now.day, now.session, loop]);

  // Stack slots collapse, then leave the list; fresh chips stop animating.
  useEffect(() => {
    if (!gone.length && !fresh.length && !landing.length) return;
    const id = window.setTimeout(() => {
      if (gone.length) { const g = new Set(gone); setStack((all) => all.filter((t) => !g.has(t.id))); setGone([]); setFlying([]); }
      if (fresh.length) setFresh([]);
    }, 600);
    return () => window.clearTimeout(id);
  }, [gone, fresh, landing]);

  // Unmount: stop any flight mid-air.
  useEffect(() => () => {
    gen.current += 1;
    flights.current.forEach((a) => a.cancel());
  }, []);

  const usedBy = (day: number, session: number, excludeTask?: string) =>
    parts.filter((p) => p.day === day && p.session === session && p.task.id !== excludeTask).reduce((n, p) => n + p.usage, 0);

  const allocate = (task: ScheduledTask, usage: number, from: WeekSlot, existing: ScheduledPart[]) => {
    const total = days.length * sessions.length;
    const first = now.day * sessions.length + now.session;
    if (from.day * sessions.length + from.session < first) return null;
    const made: ScheduledPart[] = [];
    let left = usage;
    for (let n = 0; n < total - first && left > 0; n++) {
      const index = first + (from.day * sessions.length + from.session - first + n) % (total - first);
      const day = Math.floor(index / sessions.length), session = index % sessions.length;
      const used = existing.filter((p) => p.day === day && p.session === session).reduce((sum, p) => sum + p.usage, 0);
      const amount = Math.min(left, Math.max(0, limit - used));
      if (!amount) continue;
      made.push({ task, day, session, usage: amount, part: 1, parts: 1 });
      left -= amount;
    }
    if (left > 0) return null;
    made.forEach((p, i) => { p.part = i + 1; p.parts = made.length; });
    return made;
  };

  const focusChip = (key: string) => window.setTimeout(() => tiles.current.get(key)?.focus({ preventScroll: true }), 30);

  const place = (task: ScheduledTask, slot: WeekSlot, source?: { el?: HTMLElement | null; rect?: DOMRect; flier?: HTMLDivElement | null }, onLanded?: () => void) => {
    const made = allocate(task, Math.max(1, task.usage), slot, parts);
    if (!made) { setLive(`No room for ${task.title} in this week`); return false; }
    setParts([...parts, ...made]);
    setGone((g) => [...g, task.id]);
    setLanding((l) => [...l, ...made.map((p) => `${p.task.id}-${p.part}`)]);
    setLive(`${task.title} placed in ${dayName(days, slot.day)} ${sessions[slot.session]}`);
    onPlace?.(task, made);
    flyAndLand(made, source ?? {}, onLanded);
    return true;
  };

  const move = (part: ScheduledPart, to: WeekSlot, source?: { el?: HTMLElement | null; rect?: DOMRect; flier?: HTMLDivElement | null }, onLanded?: () => void) => {
    const remaining = parts.filter((p) => p.task.id !== part.task.id);
    const usage = parts.filter((p) => p.task.id === part.task.id).reduce((sum, p) => sum + p.usage, 0);
    const made = allocate(part.task, usage, to, remaining);
    if (!made) { setLive(`No room for ${part.task.title} in this week`); return false; }
    setParts([...remaining, ...made]);
    setLanding((l) => [...l, ...made.map((p) => `${p.task.id}-${p.part}`)]);
    setLive(`${part.task.title} moved to ${dayName(days, to.day)} ${sessions[to.session]}`);
    onMove?.(part, to);
    flyAndLand(made, source ?? {}, onLanded);
    return true;
  };

  const heldTask = (key: string) =>
    key.startsWith("stack:") ? stack.find((t) => `stack:${t.id}` === key) : parts.find((p) => `${p.task.id}-${p.part}` === key)?.task;

  // Space picks a card up; the arrows aim it at a session; Space drops it there.
  const aim = (day: number, session: number) => {
    if (!held) return;
    const d = Math.max(0, Math.min(days.length - 1, day));
    const s = Math.max(0, Math.min(sessions.length - 1, session));
    setHeld({ ...held, day: d, session: s });
    const task = heldTask(held.key);
    if (!task) return;
    const past = d * sessions.length + s < now.day * sessions.length + now.session;
    const need = Math.max(1, task.usage);
    const used = usedBy(d, s, task.id);
    const why = past ? "that session is over" : used + need > limit ? `not enough room – ${limit - used}% left and it needs ${need}%` : `${used}% of ${limit}% used, ${limit - used}% left`;
    setLive(`${task.title} aimed at ${dayName(days, d)} ${sessions[s]} – ${why}.`);
  };

  const dropHeld = () => {
    if (!held) return;
    const { key, day, session } = held;
    const slot = { day, session };
    const src = tiles.current.get(key);
    setHeld(null);
    if (key.startsWith("stack:")) {
      const task = stack.find((t) => `stack:${t.id}` === key);
      if (task && place(task, slot, { el: src ?? null }, () => focusChip(`${task.id}-1`))) return;
    } else {
      const part = parts.find((p) => `${p.task.id}-${p.part}` === key);
      if (part && move(part, slot, { el: src ?? null }, () => focusChip(`${part.task.id}-1`))) return;
    }
  };

  const pickup = (key: string, day: number, session: number) => {
    setDetails(null);
    const task = heldTask(key);
    setHeld({ key, day, session });
    setLive(`${task?.title ?? "Card"} picked up. Use the arrows to aim at a session, Space to drop, Escape to put it back.`);
  };

  // Pointer drag: the card follows the cursor as a ghost, the cell under it lights up.
  const startDrag = (e: ReactPointerEvent<HTMLElement>, key: string, day: number, session: number) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, key, day, session, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const dragMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
      d.moved = true;
      setDetails(null);
      const el = tiles.current.get(d.key);
      if (el && root.current) {
        const ghost = document.createElement("div");
        ghost.className = "ui-srn__ghost";
        ghost.style.width = `${el.offsetWidth}px`;
        const clone = el.cloneNode(true) as HTMLElement;
        clone.removeAttribute("data-held");
        ghost.appendChild(clone);
        root.current.appendChild(ghost);
        flier.current = ghost;
      }
      root.current?.setAttribute("data-dragging", "");
      setHeld({ key: d.key, day: d.day, session: d.session });
    }
    if (flier.current && root.current) {
      const rect = root.current.getBoundingClientRect();
      flier.current.style.transform = `translate(${e.clientX - rect.left - 60}px, ${e.clientY - rect.top - 30}px)`;
      const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-cell]");
      root.current.querySelectorAll("[data-over]").forEach((el) => el.removeAttribute("data-over"));
      if (cell && root.current.contains(cell)) cell.setAttribute("data-over", "");
    }
  };
  const dragEnd = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    drag.current = null;
    root.current?.removeAttribute("data-dragging");
    root.current?.querySelectorAll("[data-over]").forEach((el) => el.removeAttribute("data-over"));
    const fl = flier.current;
    flier.current = null;
    if (!d?.moved) return;
    const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-cell]");
    if (cell && root.current?.contains(cell)) {
      const slot = { day: Number(cell.dataset.day), session: Number(cell.dataset.session) };
      const done = () => setHeld(null);
      if (d.key.startsWith("stack:")) {
        const task = stack.find((t) => `stack:${t.id}` === d.key);
        if (task && place(task, slot, { flier: fl }, done)) return;
      } else {
        const part = parts.find((p) => `${p.task.id}-${p.part}` === d.key);
        if (part && move(part, slot, { flier: fl }, done)) return;
      }
    }
    // Dropped nowhere: the ghost fades out where it was let go.
    if (fl) { fl.style.opacity = "0"; window.setTimeout(() => fl.remove(), 260); }
    setHeld(null);
  };

  const changeMode = (next: "auto" | "manual") => {
    if (next === mode) return;
    if (next === "manual") reset();
    else if (!autoRun) {
      const plan = planWeek(tasks, days.length, sessions.length, limit, minPiece, now);
      setParts(plan.parts);
      setStack(plan.stack);
      setLive("Auto-schedule is done");
      onScheduled?.(plan.parts);
    }
    setMode(next);
  };

  const openDetails = (key: string, el?: HTMLElement | null) => {
    if (!el || !root.current) { setDetails({ key, left: 4, top: 74 }); return; }
      const rect = el.getBoundingClientRect(), base = root.current.getBoundingClientRect();
      const left = Math.max(4, Math.min(rect.left - base.left, base.width - 272));
      const top = rect.bottom - base.top + 6;
      setDetails((cur) => (cur?.key === key ? null : { key, left, top }));
  };
  // The popup's first position can land before the refs settle – snap it to the tile once rendered.
  useEffect(() => {
    if (!details) return;
    const el = tiles.current.get(details.key);
    if (!el || !root.current) return;
    const rect = el.getBoundingClientRect(), base = root.current.getBoundingClientRect();
    const left = Math.max(4, Math.min(rect.left - base.left, base.width - 272));
    const top = rect.bottom - base.top + 6;
    if (Math.abs(left - details.left) > 2 || Math.abs(top - details.top) > 2) setDetails({ ...details, left, top });
  }, [details]);

  const filtered = (t: ScheduledTask) => !filter || t.agent === filter;
  const isPast = (day: number, session: number) => day * sessions.length + session < now.day * sessions.length + now.session;
  const chipKey = (p: ScheduledPart) => `${p.task.id}-${p.part}`;
  const statsOf = (t: ScheduledTask) => (t.stats ?? []).map((s) => ({ ...s, icon: s.icon ?? statIcon(s.label) }));
  const sessionLabel = (p: ScheduledPart) => `${dayName(days, p.day)} · ${sessions[p.session]}${p.parts > 1 ? ` (part ${p.part} of ${p.parts})` : ""}`;

  const tile = (t: ScheduledTask, opts: { key: string; past?: boolean; part?: ScheduledPart; movable?: boolean; chip?: boolean; landing?: boolean }) => {
    const Tag = (opts.chip ? "li" : "div") as "li";
    const need = Math.max(1, t.usage);
    return (
      <Tag
        key={opts.key}
        ref={(el: HTMLElement | null) => { if (el) tiles.current.set(opts.key, el); else tiles.current.delete(opts.key); }}
        className={`ui-srn__tile ui-srn__card${opts.chip ? " ui-srn__chip" : ""}`}
        data-card={t.id}
        data-chip={opts.chip ? opts.key : undefined}
        data-landing={opts.landing || undefined}
        data-movable={opts.movable || undefined}
        data-held={held?.key === opts.key || undefined}
        data-flying={!opts.chip && flying.includes(t.id) || undefined}
        data-fresh={opts.chip && fresh.includes(opts.key) || undefined}
        data-open={details?.key === opts.key || undefined}
        tabIndex={0}
        role="button"
        aria-describedby={opts.past ? `${helpId}-past` : helpId}
        aria-expanded={details?.key === opts.key || undefined}
        data-dim={!filtered(t) || undefined}
        onPointerDown={(e: ReactPointerEvent<HTMLElement>) => opts.movable !== false && startDrag(e, opts.key, opts.part?.day ?? -1, opts.part?.session ?? -1)}
        onPointerMove={dragMove}
        onPointerUp={dragEnd}
        onPointerCancel={dragEnd}
        onClick={(e: React.MouseEvent<HTMLElement>) => { if (!drag.current?.moved && !held) openDetails(opts.key, e.currentTarget); }}
        onKeyDown={(e: React.KeyboardEvent<HTMLElement>) => {
          if (e.key === "Enter" && held && opts.key === held.key) { e.preventDefault(); dropHeld(); }
          else if (e.key === "Enter") { e.preventDefault(); if (!drag.current?.moved) openDetails(opts.key, e.currentTarget); }
          else if (held && opts.key === held.key) {
            const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
            const mv = moves[e.key];
            if (mv) { e.preventDefault(); aim(held.day + mv[0], held.session + mv[1]); }
            else if (e.key === " ") { e.preventDefault(); dropHeld(); }
          }
          else if (e.key === " " && opts.movable !== false) { e.preventDefault(); pickup(opts.key, opts.part?.day ?? -1, opts.part?.session ?? -1); }
          else if (e.key === "Escape") { setDetails(null); if (held) { setHeld(null); setLive(`${t.title} put back.`); } }
        }}
        title={`${t.title} · ${need}%`}
      >
        <span className="ui-srn__tile-top">
          <span className="ui-srn__mark" aria-hidden="true">{t.mark}</span>
          <span className="ui-srn__tile-title">{t.title}</span>
          {opts.part && opts.part.parts > 1 && <span className="ui-srn__tile-part">{opts.part.part}/{opts.part.parts}</span>}
        </span>
        <span className="ui-srn__tile-meta" title={t.detail}>{t.agent} · {t.detail}</span>
        <span className="ui-srn__tile-stats">
          {statsOf(t).map((s) => (
            <span key={s.label} className="ui-srn__stat" aria-label={`${s.value} ${s.label}`}>
              <StatIcon icon={s.icon!} />
              {s.value}
            </span>
          ))}
          <span className="ui-srn__tag">{need}%</span>
        </span>
      </Tag>
    );
  };

  const infoTask = details ? (details.key.startsWith("stack:") ? stack.find((t) => `stack:${t.id}` === details.key) : parts.find((p) => chipKey(p) === details.key)?.task) : undefined;
  const infoPart = details && !details.key.startsWith("stack:") ? parts.find((p) => chipKey(p) === details.key) : undefined;
  const infoHint = infoPart ? (isPast(infoPart.day, infoPart.session) ? "This session is over, so it can't be moved." : "Drag it to another session to move it.") : "Drag it into a session to book it.";
  const infoRows: [string, string][] = infoTask
    ? [
        ["Agent", infoTask.agent ?? "No agent"],
        ["Session", infoPart ? sessionLabel(infoPart) : "Not scheduled yet"],
        ...statsOf(infoTask).map((s) => [s.label[0].toUpperCase() + s.label.slice(1), String(s.value)] as [string, string]),
        ["Needs", `${infoTask.usage}%${infoTask.usage > limit ? ` · split over ${Math.ceil(infoTask.usage / limit)} sessions` : " of the limit"}`],
      ]
    : [];

  return (
    <section ref={root} className={["ui-srn", className].filter(Boolean).join(" ")} aria-label={title} onPointerDown={(e) => { if (details && !(e.target as HTMLElement).closest(".ui-srn__info, .ui-srn__tile")) setDetails(null); }}>
      <p className="ui-srn__sr" role="status" aria-live="polite">{live}</p>
      <p id={helpId} hidden>Enter shows the details. Space picks it up to move it.</p>
      <p id={`${helpId}-past`} hidden>Enter shows the details. This session is over, so it can't be moved.</p>
      <div className="ui-srn__bar">
        <div className="ui-srn__heading">
          <span className="ui-srn__title">{title}</span>
          <span className="ui-srn__note">{note}</span>
        </div>
        <div className="ui-srn__tools">
          <div className="ui-srn__crew" role="group" aria-label="Show one agent's tasks" data-open={filter || undefined}>
            {agentList.map((agent, i) => (
              <button key={agent.name} type="button" className="ui-srn__agent" aria-pressed={filter === agent.name} aria-label={agent.name} title={agent.name} style={{ zIndex: agentList.length - i }} onClick={() => setFilter((f) => (f === agent.name ? null : agent.name))}>
                <span className="ui-srn__agent-logo" aria-hidden="true">{agent.logo ?? <span>{agent.name.slice(0, 2).toUpperCase()}</span>}</span>
                <span className="ui-srn__agent-name" aria-hidden="true">{agent.name}</span>
              </button>
            ))}
          </div>
          <span className="ui-srn__total">{tasks.length} tasks</span>
          <div className="ui-srn__modes" role="radiogroup" aria-label="Scheduling" onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); changeMode(mode === "auto" ? "manual" : "auto"); }
          }}>
            <button type="button" role="radio" data-mode="auto" aria-checked={mode === "auto"} aria-label="Auto" tabIndex={mode === "auto" ? 0 : -1} onClick={() => changeMode("auto")}>{SPARKLE}</button>
            <button type="button" role="radio" data-mode="manual" aria-checked={mode === "manual"} tabIndex={mode === "manual" ? 0 : -1} onClick={() => changeMode("manual")}>Manual</button>
          </div>
        </div>
      </div>
      <div className="ui-srn__body">
        <section className="ui-srn__stack" aria-label="To schedule">
          <header className="ui-srn__stack-head">
            <span>To schedule</span>
            <span className="ui-srn__count">{stack.length - gone.length}</span>
          </header>
          <ul className="ui-srn__cards">
            {stack.map((task) => (
              <li key={task.id} className="ui-srn__slot" data-gone={gone.includes(task.id) || undefined}>
                {tile(task, { key: `stack:${task.id}`, movable: true })}
              </li>
            ))}
          </ul>
          <p className="ui-srn__empty" aria-hidden="true" data-show={stack.length === gone.length || undefined}>Everything's scheduled</p>
        </section>
        <div className="ui-srn__scroll">
          <div className="ui-srn__week" role="grid" aria-label={title} style={{ "--ui-srn-days": days.length } as CSSProperties}>
            <div className="ui-srn__row ui-srn__row--head" role="row">
              <span aria-hidden="true" />
              {days.map((day, di) => (
                <span key={di} className="ui-srn__day" role="columnheader" data-today={di === now.day || undefined}>
                  {typeof day === "string" ? day : day.name} <b>{typeof day === "string" ? "" : day.date ?? ""}</b>
                </span>
              ))}
            </div>
            {sessions.map((session, si) => (
              <div key={si} className="ui-srn__row" role="row">
                <span className="ui-srn__time" role="rowheader">{session}</span>
                {days.map((_day, di) => {
                  const cards = parts.filter((p) => p.day === di && p.session === si);
                  const used = cards.reduce((n, p) => n + p.usage, 0);
                  const past = isPast(di, si);
                  const over = !!held && held.day === di && held.session === si;
                  const heldNeeds = held ? Math.max(1, heldTask(held.key)?.usage ?? 0) : 0;
                  const blocked = over && (past || usedBy(di, si, heldNeeds ? heldTask(held.key)?.id : undefined) + heldNeeds > limit);
                  return (
                    <div key={di} className="ui-srn__cell" role="gridcell" data-day={di} data-session={si} data-cell={di * sessions.length + si} data-past={past || undefined} data-over={over && !blocked || undefined} data-blocked={blocked || undefined} title={`${used}% of the session limit booked`} onClick={() => held && dropHeld()}>
                      <ul className="ui-srn__chips">
                        {cards.slice(0, 2).map((part) => tile(part.task, { key: chipKey(part), past, part, movable: !past, chip: true, landing: landing.includes(chipKey(part)) }))}
                        {cards.length > 2 && <li className="ui-srn__more" aria-hidden="true">+{cards.length - 2} more</li>}
                      </ul>
                      {blocked && <span className="ui-srn__why">{past ? "Session's over" : "Not enough room"}</span>}
                      {di === now.day && si === now.session && <span className="ui-srn__now" aria-hidden="true" />}
                      <span className="ui-srn__use" aria-hidden="true"><i style={{ width: `${Math.min((used / limit) * 100, 100)}%` }} /></span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      {infoTask && details && (
        <div className="ui-srn__info" role="dialog" aria-label={infoTask.title} style={{ left: details.left, top: details.top }}>
          <div className="ui-srn__info-head">
            <span className="ui-srn__mark" aria-hidden="true">{infoTask.mark}</span>
            <span className="ui-srn__info-title">{infoTask.title}</span>
          </div>
          <p className="ui-srn__info-text">{infoTask.detail}</p>
          <dl className="ui-srn__info-rows">
            {infoRows.map(([k, v]) => (<Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>))}
          </dl>
          <p className="ui-srn__info-hint">{infoHint}</p>
        </div>
      )}
    </section>
  );
}
