/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import * as React from "react";

export type AgentBranchesAgent = {
  id: string;
  name: string;
  /** Parent agent this branch forks from – the first agent without one is the lead. */
  parent?: string;
  tone?: string;
  /** When the branch forks; defaults to just before its first task. */
  start?: number;
  /** When the branch joins back; defaults to just after its last task. */
  end?: number;
  /** Tokens the branch spends before its first task shows. */
  base?: number;
  /** Tokens the branch hands back to the parent at the join. */
  summary?: number;
};

export type AgentBranchesTask = {
  id: string;
  agent: string;
  label: string;
  start: number;
  end?: number;
  tokens?: number;
  tool?: React.ReactNode;
  failed?: boolean;
};

type AgentBranchesProps = {
  title: string;
  agents: AgentBranchesAgent[];
  tasks: AgentBranchesTask[];
  duration?: number;
  startAt?: number;
  window?: number;
  contextLimit?: number;
  autoPlay?: boolean;
  speed?: number;
  className?: string;
};

type Lane = {
  agent: AgentBranchesAgent;
  row: number;
  tone: string;
  from: number;
  to: number;
  joinAt: number;
  parentRow: number | null;
  nth: number;
  of: number;
};

type BranchGroup = { key: string; parent: string; at: number; joinAt: number; kids: string[] };

type LaneModel = {
  lead?: AgentBranchesAgent;
  lanes: Lane[];
  groups: BranchGroup[];
  total: number;
  rows: number;
};

type CycleRender = {
  lines: React.ReactNode[];
  waits: React.ReactNode[];
  points: React.ReactNode[];
  lanes: React.ReactNode[];
};

// One row of the git graph, in px.
const ROW = 52;
const ROW_PAD = 34;
const CURVE = 10;
const STACK = 6;
const SPARK_DASH = 0.16;
const LOOP_GAP = 2.5;
const TONES = ["blue", "purple", "teal", "orange", "pink", "green"];
const MARK_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const finite = (value: unknown, fallback = 0): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const clock = (seconds: number) => {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};
const formatTokens = (value: number) =>
  value >= 1e6
    ? `${(value / 1e6).toFixed(1).replace(/\.0$/, "")}M`
    : value >= 1e3
      ? `${Math.round(value / 1e3)}k`
      : `${Math.round(value)}`;

// A stable 3×3 pixel pattern per agent id, at least five cells on.
function pixelPattern(id: string): number[] {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  for (let round = 0; round < 64; round++) {
    const bits = (hash >> (round % 26)) & 63;
    const cells = [0, 1, 2].flatMap((row) => {
      const middle = (bits >> (row * 2)) & 1;
      return [middle, (bits >> (row * 2 + 1)) & 1, middle];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

function PixelMark({ id, busy }: { id: string; busy: boolean }) {
  return (
    <span className="ui-abrc__mark" data-busy={busy ? "" : undefined} aria-hidden="true">
      {pixelPattern(id).map((on, index) => (
        <i key={index} data-on={on ? "" : undefined} style={{ animationDelay: `${MARK_DELAYS[index]}ms` }} />
      ))}
    </span>
  );
}

function PauseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1.2" />
      <rect x="14" y="5" width="4" height="14" rx="1.2" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.3 0-1.7l-10-6.4C8.9 4.3 8 4.8 8 5.6Z" />
    </svg>
  );
}

function BranchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="5.5" r="2" />
      <circle cx="6" cy="18.5" r="2" />
      <circle cx="18" cy="8.5" r="2" />
      <path d="M6 7.5v9M18 10.5c0 4-6 3.5-11 6.5" />
    </svg>
  );
}

// A comet of three dashes riding a lane curve while work flows along it.
function Spark({ d, p, tone }: { d: string; p: number; tone: string }) {
  return (
    <g className="ui-abrc__spark" data-tone={tone}>
      {[1, 0.66, 0.33].map((strength) => {
        const dash = SPARK_DASH * strength;
        return (
          <path
            key={strength}
            d={d}
            pathLength={1}
            style={{ strokeDasharray: `${dash} 2`, strokeDashoffset: dash - p * (1 + dash) }}
          />
        );
      })}
    </g>
  );
}

const CSS = `.ui-abrc{--ui-abrc-card: var(--aui-surface, #ffffff);--ui-abrc-strong: var(--aui-ink, #000000);--ui-abrc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88));--ui-abrc-text: var(--aui-muted, rgba(0, 0, 0, 0.61));--ui-abrc-muted: var(--aui-muted, rgba(0, 0, 0, 0.45));--ui-abrc-faint: var(--aui-placeholder, rgba(0, 0, 0, 0.3));--ui-abrc-fill: var(--aui-subtle, rgba(0, 0, 0, 0.04));--ui-abrc-line: var(--aui-border, rgba(0, 0, 0, 0.08));--ui-abrc-blue: var(--aui-blue, #0190fe);--ui-abrc-blue-fg: var(--aui-info, #0070d6);--ui-abrc-blue-bg: var(--aui-info-soft, rgba(1, 144, 254, 0.1));--ui-abrc-danger: var(--aui-danger, #c4320a);--ui-abrc-focus: rgba(0, 96, 226, 0.7);--ui-abrc-shadow: 0 0 0 0.5px var(--aui-border, rgba(0, 0, 0, 0.06)), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);--ui-abrc-ease: cubic-bezier(0.32, 0.72, 0.24, 1);position: relative;box-sizing: border-box;width: 100%;container-type: inline-size;font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);font-size: 13px;line-height: 20px;color: var(--ui-abrc-text);text-align: left;-webkit-font-smoothing: antialiased;font-variant-numeric: tabular-nums}.ui-abrc *, .ui-abrc *::before, .ui-abrc *::after{box-sizing: border-box}.ui-abrc svg{display: block;flex: none}.ui-abrc__empty{margin: 0;padding: 48px 16px;color: var(--ui-abrc-muted);text-align: center}.ui-abrc__sr{position: absolute;width: 1px;height: 1px;overflow: hidden;clip-path: inset(50%);white-space: nowrap}.ui-abrc [data-tone]{--tone: var(--aui-blue, #0190fe)}.ui-abrc [data-tone="purple"]{--tone: var(--aui-purple, #a651f0)}.ui-abrc [data-tone="teal"]{--tone: var(--aui-teal, #13b3a0)}.ui-abrc [data-tone="orange"]{--tone: var(--aui-orange, #f28a2e)}.ui-abrc [data-tone="pink"]{--tone: var(--aui-pink, #ee3e9e)}.ui-abrc [data-tone="green"]{--tone: var(--aui-green, #5fc88a)}.ui-abrc__card{border-radius: calc(var(--aui-radius-lg, 10px) + 2px);background: var(--aui-surface, var(--ui-abrc-card));box-shadow: var(--aui-shadow-card, var(--ui-abrc-shadow))}.ui-abrc__frame{position: relative}.ui-abrc__frame > .ui-abrc__card{position: relative;z-index: 1}.ui-abrc__context{position: relative;z-index: 0;margin-top: -14px;padding: 24px 16px 12px;border: 1px solid var(--ui-abrc-line);border-radius: calc(var(--aui-radius-lg, 10px) + 2px);background: color-mix(in srgb, var(--ui-abrc-ink) 4%, var(--ui-abrc-card));animation: ui-abrc-tray 520ms var(--ui-abrc-ease) 200ms backwards}.ui-abrc__context-head{display: flex;justify-content: space-between;gap: 12px;margin-bottom: 6px;color: var(--ui-abrc-muted);font-size: 11px;line-height: 16px}.ui-abrc__context-head > span:first-child{color: var(--ui-abrc-text);font-weight: 500}.ui-abrc__context-list{display: grid;grid-template-columns: repeat(2, minmax(0, 1fr));column-gap: 24px;margin: 0;padding: 0;list-style: none}.ui-abrc__context-list > li{display: flex;align-items: center;gap: 8px;min-width: 0;height: 22px;transition: opacity 200ms ease}.ui-abrc__context-list > li[data-idle], .ui-abrc__context-list > li[data-faded]{opacity: 0.45}.ui-abrc__context-name{flex: none;width: 104px;overflow: hidden;color: var(--ui-abrc-text);font-size: 11.5px;white-space: nowrap;text-overflow: ellipsis}.ui-abrc__context-bar{flex: 1;min-width: 24px;height: 5px;overflow: hidden;border-radius: 3px;background: color-mix(in srgb, var(--ui-abrc-ink) 7%, transparent)}.ui-abrc__context-bar > i{display: block;height: 100%;border-radius: inherit;background: color-mix(in srgb, var(--tone) 70%, transparent);transition: width 240ms linear}.ui-abrc__context-num{flex: none;min-width: 30px;color: var(--ui-abrc-ink);font-size: 11px;font-weight: 500;text-align: right}.ui-abrc__context-list > li[data-full] .ui-abrc__context-bar > i{background: var(--ui-abrc-danger)}.ui-abrc__context-list > li[data-full] .ui-abrc__context-num{color: var(--ui-abrc-danger)}.ui-abrc__bar{display: flex;align-items: center;gap: 10px;min-width: 0;padding: 12px 12px 12px 16px;border-bottom: 0.5px solid var(--ui-abrc-line)}.ui-abrc__icon{display: grid;flex: none;place-items: center;color: var(--ui-abrc-muted)}.ui-abrc__title{flex: 0 1 auto;max-width: 55%;min-width: 0;overflow: hidden;color: var(--ui-abrc-strong);font-weight: 500;white-space: nowrap;text-overflow: ellipsis}.ui-abrc__summary{display: flex;flex: 1;min-width: 0;overflow: hidden;font-size: 12px;line-height: 16px;color: var(--ui-abrc-muted);white-space: nowrap}.ui-abrc__summary > span{display: inline-flex;align-items: center;gap: 6px;min-width: 0;overflow: hidden;text-overflow: ellipsis}.ui-abrc__summary > span::before{content: "";flex: none;width: 9px;height: 9px;border: 1.5px solid color-mix(in srgb, var(--ui-abrc-blue) 22%, transparent);border-top-color: var(--ui-abrc-blue);border-radius: 50%;animation: ui-abrc-spin 800ms linear infinite}.ui-abrc__summary > [data-kind="done"]::before{width: 6px;height: 6px;border: 0;background: var(--aui-success, #1e8a4f);animation: none}.ui-abrc__clock{flex: none;padding: 1px 7px;border-radius: 6px;background: var(--ui-abrc-fill);color: var(--ui-abrc-text);font-size: 12px;font-weight: 500;line-height: 16px}.ui-abrc__icon-btn{display: grid;flex: none;place-items: center;width: 26px;height: 26px;padding: 0;border: 0;border-radius: 7px;background: none;color: var(--ui-abrc-muted);cursor: pointer;transition: background-color 140ms ease, color 140ms ease}.ui-abrc__icon-btn:hover{background: var(--ui-abrc-fill);color: var(--ui-abrc-ink)}.ui-abrc__icon-btn:focus-visible{outline: 2px solid var(--ui-abrc-focus);outline-offset: 2px}.ui-abrc__body{--ui-abrc-pad: 20px;padding: 30px var(--ui-abrc-pad) 16px}.ui-abrc__ticks{position: relative;height: 0}.ui-abrc__ticks > span{position: absolute;bottom: 8px;font-size: 11px;line-height: 14px;color: var(--ui-abrc-faint);white-space: nowrap;transform: translateX(-50%)}.ui-abrc__track{position: relative;transition: height 420ms var(--ui-abrc-ease)}.ui-abrc__track::before{content: "";position: absolute;inset: 0 calc(var(--ui-abrc-pad) * -1);background: repeating-linear-gradient(to bottom, transparent 0, transparent 51.5px, var(--ui-abrc-line) 51.5px, var(--ui-abrc-line) ${ROW}px);-webkit-mask: linear-gradient(to bottom, #000 calc(100% - 1px), transparent calc(100% - 1px));mask: linear-gradient(to bottom, #000 calc(100% - 1px), transparent calc(100% - 1px));pointer-events: none}.ui-abrc__grid{position: absolute;inset: 0;pointer-events: none}.ui-abrc__grid > i{position: absolute;top: 0;bottom: 0;width: 0;border-left: 0.5px dashed var(--ui-abrc-line)}.ui-abrc__clip{position: absolute;inset: -6px 0 0;overflow: hidden;-webkit-mask-image: linear-gradient(to right, transparent 0, #000 56px);mask-image: linear-gradient(to right, transparent 0, #000 56px)}.ui-abrc__clip > *{translate: 0 6px}.ui-abrc__lane--lead{top: 0;pointer-events: none}.ui-abrc__lane--lead > .ui-abrc__who{pointer-events: auto;padding-right: 6px;background: var(--ui-abrc-card)}.ui-abrc__lines{position: absolute;top: 0;left: 0;overflow: visible;pointer-events: none}.ui-abrc__rail{fill: none;stroke: color-mix(in srgb, var(--tone) 45%, transparent);stroke-width: 1.5;stroke-linecap: round;transition: stroke 200ms ease}.ui-abrc__curve{fill: none;stroke: color-mix(in srgb, var(--tone) 55%, transparent);stroke-width: 1.5;stroke-linecap: round;stroke-dasharray: 1;transition: stroke 200ms ease}.ui-abrc__rail[data-wait]{stroke-dasharray: 2 4}.ui-abrc__spark{filter: drop-shadow(0 0 3px color-mix(in srgb, var(--tone) 70%, transparent))}.ui-abrc__spark > path{fill: none;stroke: var(--tone);stroke-width: 2.25;stroke-linecap: round;stroke-opacity: 0.45}.ui-abrc__wait{fill: none;stroke: color-mix(in srgb, var(--tone) 40%, transparent);stroke-width: 1.5;stroke-dasharray: 2 4;stroke-linecap: round}.ui-abrc__g{transition: opacity 200ms ease}.ui-abrc__g[data-faded]{opacity: 0.25}:is(.ui-abrc__rail, .ui-abrc__curve)[data-hot]{stroke: var(--tone)}.ui-abrc__node{position: absolute;z-index: 2;width: 9px;height: 9px;border-radius: 50%;background: var(--ui-abrc-card);box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--tone) 70%, transparent);transform: translate(-50%, -50%);animation: ui-abrc-pop 260ms var(--ui-abrc-ease) both}.ui-abrc__join{position: absolute;z-index: 2;padding: 0 5px;border-radius: 5px;background: var(--ui-abrc-card);box-shadow: inset 0 0 0 1px var(--ui-abrc-line);color: var(--ui-abrc-muted);font-size: 10.5px;font-weight: 500;line-height: 16px;white-space: nowrap;transform: translate(-50%, -50%);transition: background-color 300ms ease, color 300ms ease, box-shadow 300ms ease}.ui-abrc__join[data-joined]{background: color-mix(in srgb, var(--tone) 12%, var(--ui-abrc-card));box-shadow: none;color: color-mix(in srgb, var(--tone) 80%, #000)}.ui-abrc__lane{position: absolute;right: 0;left: 0;z-index: 1;height: ${ROW}px;transition: opacity 200ms ease}.ui-abrc__lane[data-faded]{opacity: 0.35}.ui-abrc__who{position: absolute;top: 2px;display: inline-flex;align-items: center;gap: 6px;max-width: 220px;height: 18px;margin: 0;padding: 0 4px 0 2px;border: 0;border-radius: 5px;background: none;color: var(--ui-abrc-ink);font: inherit;font-size: 12px;font-weight: 500;line-height: 18px;white-space: nowrap;cursor: default;animation: ui-abrc-fade 300ms ease both}.ui-abrc__who > span:last-child{min-width: 0;overflow: hidden;text-overflow: ellipsis}.ui-abrc__who:focus-visible{outline: 2px solid var(--ui-abrc-focus);outline-offset: 2px}.ui-abrc__mark{display: grid;flex: none;grid-template-columns: repeat(3, 3px);grid-auto-rows: 3px;gap: 1.5px;place-content: center;width: 14px;height: 14px}.ui-abrc__mark i{border-radius: 0.75px;background: var(--tone);opacity: 0}.ui-abrc__mark i[data-on]{opacity: 1}.ui-abrc__mark[data-busy] i{animation: ui-abrc-pixel 1.2s ease-in-out infinite both}.ui-abrc__mark[data-busy] i:not([data-on]){opacity: 0.16}.ui-abrc__block{position: absolute;display: flex;align-items: center;gap: 5px;height: 22px;padding: 0 7px;overflow: hidden;border-radius: 6px;background: color-mix(in srgb, var(--tone) 11%, var(--ui-abrc-card));box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--tone) 30%, transparent);color: color-mix(in srgb, var(--tone) 70%, #000);font-size: 11.5px;font-weight: 500;line-height: 16px;white-space: nowrap}.ui-abrc__block[data-live]{background: color-mix(in srgb, var(--tone) 16%, var(--ui-abrc-card));box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--tone) 45%, transparent), inset -2px 0 0 var(--tone)}.ui-abrc__block[data-live]::after{content: "";position: absolute;inset: 0;background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.55) 50%, transparent 100%) 0 0 / 50% 100% no-repeat;animation: ui-abrc-shimmer 2000ms ease-in-out infinite}.ui-abrc__block[data-failed]{--tone: var(--ui-abrc-danger)}.ui-abrc__label{min-width: 0;overflow: hidden;text-overflow: ellipsis}.ui-abrc__tool{display: grid;flex: none;place-items: center;width: 12px;height: 12px}.ui-abrc__tool > svg{width: 12px;height: 12px}.ui-abrc__now{position: absolute;top: -6px;right: 0;bottom: 0;z-index: 3;width: 0;border-left: 1px solid color-mix(in srgb, var(--ui-abrc-blue) 45%, transparent);pointer-events: none}.ui-abrc__now > span{position: absolute;bottom: 100%;left: 0;margin-bottom: 2px;transform: translateX(-50%);padding: 0 5px;border-radius: 4px;background: var(--ui-abrc-blue-bg);color: var(--ui-abrc-blue-fg);font-size: 10px;font-weight: 500;line-height: 14px}@keyframes ui-abrc-spin{to{transform: rotate(360deg)}}@keyframes ui-abrc-tray{from{clip-path: inset(0 -2px 100% -2px)}to{clip-path: inset(0 -2px -2px -2px)}}@keyframes ui-abrc-pixel{0%, 100%{opacity: 1}50%{opacity: 0.2}}@keyframes ui-abrc-shimmer{from{background-position: -100% 0}to{background-position: 200% 0}}@keyframes ui-abrc-pop{from{transform: translate(-50%, -50%) scale(0.3);opacity: 0}}@keyframes ui-abrc-fade{from{opacity: 0;transform: translateX(-4px)}}@container (max-width: 560px){.ui-abrc__context-list{grid-template-columns: minmax(0, 1fr)}.ui-abrc__body{--ui-abrc-pad: 12px}.ui-abrc__context-name{width: 84px}.ui-abrc__title{max-width: none}.ui-abrc__who > span:last-child{display: none}.ui-abrc__summary{display: none}.ui-abrc__label{display: none}}@media (prefers-reduced-motion: reduce){.ui-abrc *, .ui-abrc *::before, .ui-abrc *::after{animation: none !important;transition: none !important}.ui-abrc__block[data-live]::after{display: none}}:where(.dark, [data-theme="dark"]) .ui-abrc{--ui-abrc-card: var(--aui-surface, #1c1c1e);--ui-abrc-strong: var(--aui-ink, #ffffff);--ui-abrc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9));--ui-abrc-text: var(--aui-muted, rgba(255, 255, 255, 0.62));--ui-abrc-muted: var(--aui-muted, rgba(255, 255, 255, 0.46));--ui-abrc-faint: var(--aui-placeholder, rgba(255, 255, 255, 0.3));--ui-abrc-fill: var(--aui-subtle, rgba(255, 255, 255, 0.06));--ui-abrc-line: var(--aui-border, rgba(255, 255, 255, 0.12));--ui-abrc-blue: var(--aui-blue, #4fb0fe);--ui-abrc-blue-fg: var(--aui-info, #4fb0fe);--ui-abrc-blue-bg: var(--aui-info-soft, rgba(79, 176, 254, 0.14));--ui-abrc-danger: var(--aui-danger, #ff8a7a);--ui-abrc-focus: rgba(77, 141, 255, 0.8);--ui-abrc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4)}:where(.dark, [data-theme="dark"]) .ui-abrc__block{background: color-mix(in srgb, var(--tone) 18%, var(--ui-abrc-card));color: color-mix(in srgb, var(--tone) 65%, #fff)}:where(.dark, [data-theme="dark"]) .ui-abrc__block[data-live]::after{background-image: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.12) 50%, transparent 100%)}:where(.dark, [data-theme="dark"]) .ui-abrc__join[data-joined]{color: color-mix(in srgb, var(--tone) 70%, #fff)}`;

export default function AgentBranches({
  title,
  agents,
  tasks,
  duration,
  startAt,
  window: windowSeconds,
  contextLimit = 2e5,
  autoPlay = true,
  speed = 4,
  className,
}: AgentBranchesProps) {
  // Build the git-graph model once: a lead lane plus one lane per sub-agent,
  // grouped by the moment they fork so same-moment branches share a join badge.
  const model = React.useMemo<LaneModel>(() => {
    const byId = new Map(agents.map((agent) => [agent.id, agent]));
    const lead = agents.find((agent) => !agent.parent || !byId.has(agent.parent)) ?? agents[0];
    const lastEnd = (agentId: string) =>
      Math.max(0, ...tasks.filter((task) => task.agent === agentId).map((task) => finite(task.end)));
    const firstStart = (agentId: string) =>
      Math.min(...tasks.filter((task) => task.agent === agentId).map((task) => finite(task.start)), Infinity);
    const total = Math.max(1, finite(duration, 0) || Math.max(1, ...tasks.map((task) => finite(task.end))));
    const branches = agents.filter((agent) => agent !== lead && agent.parent && byId.has(agent.parent));
    const groups = new Map<string, BranchGroup>();
    branches.forEach((agent) => {
      const at = finite(agent.start, Math.max(0, firstStart(agent.id) - 1));
      const key = `${agent.parent}@${at}`;
      const group = groups.get(key) ?? { key, parent: agent.parent!, at, joinAt: at, kids: [] };
      group.kids.push(agent.id);
      group.joinAt = Math.max(group.joinAt, finite(agent.end, lastEnd(agent.id)));
      groups.set(key, group);
    });
    groups.forEach((group) => {
      group.joinAt = Math.min(total, group.joinAt + total * 0.012);
    });

    const lanes: Lane[] = [];
    const rows: number[] = [Infinity];
    if (lead) {
      lanes.push({ agent: lead, row: 0, tone: lead.tone ?? "blue", from: 0, to: total, joinAt: total, parentRow: null, nth: 0, of: 1 });
    }
    const ordered = [...groups.values()].sort((a, b) => a.at - b.at);
    let toneIndex = 1;
    ordered.forEach((group) => {
      group.kids.forEach((kidId) => {
        const agent = byId.get(kidId)!;
        let row = 1;
        while (row < rows.length && rows[row] > group.at) row++;
        rows[row] = group.joinAt;
        const parentLane = lanes.find((lane) => lane.agent.id === group.parent);
        lanes.push({
          agent,
          row,
          tone: agent.tone ?? TONES[toneIndex++ % TONES.length],
          from: group.at,
          to: finite(agent.end, lastEnd(kidId)),
          joinAt: group.joinAt,
          parentRow: parentLane?.row ?? 0,
          nth: 0,
          of: group.kids.length,
        });
      });
      lanes
        .filter((lane) => group.kids.includes(lane.agent.id))
        .sort((a, b) => a.row - b.row)
        .forEach((lane, index) => {
          lane.nth = index;
        });
    });
    return { lead, lanes, groups: ordered, total, rows: Math.max(1, rows.length) };
  }, [agents, tasks, duration]);

  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const [playing, setPlaying] = React.useState(autoPlay);
  const loopSpan = model.total + LOOP_GAP;
  const windowSpan = clamp(finite(windowSeconds, model.total * 0.75), 5, model.total * 2);
  const firstGroup = model.groups[0];
  const initialHead = clamp(finite(startAt, firstGroup ? (firstGroup.at + firstGroup.joinAt) / 2 : 0), 0, model.total);
  const [playhead, setPlayhead] = React.useState(initialHead);
  const playheadRef = React.useRef(initialHead);
  // eslint-disable-next-line react-hooks/refs -- latest-ref for the rAF loop, same as the original
  playheadRef.current = playhead;
  React.useEffect(() => {
    if (reduced || !playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const step = Math.min(100, now - last);
      last = now;
      setPlayhead(playheadRef.current + (step / 1e3) * Math.max(0.1, speed));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduced, playing, speed]);

  const trackRef = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(0);
  React.useLayoutEffect(() => {
    const node = trackRef.current;
    if (!node) return;
    const measure = () => setWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Time flows right to left: now sits at the right edge, older work slides away.
  const timeToX = (time: number) => width * (1 - (playhead - time) / windowSpan);
  const rowY = (row: number) => row * ROW + ROW_PAD;
  const [hover, setHover] = React.useState<string | null>(null);
  const laneOf = (id: string) => model.lanes.find((lane) => lane.agent.id === id);

  const currentCycle = Math.floor(playhead / loopSpan);
  const cycleTime = playhead - currentCycle * loopSpan;
  const inGap = cycleTime >= model.total;
  const time = Math.min(cycleTime, model.total);
  const busyIds = new Set(
    tasks.filter((task) => finite(task.start) <= time && finite(task.end) > time && !inGap).map((task) => task.agent),
  );
  const activeCount = inGap ? 0 : model.lanes.filter((lane) => lane.row > 0 && lane.from <= time && time < lane.to).length;
  const activeGroup = inGap ? undefined : model.groups.find((group) => group.at <= time && time < group.joinAt);
  const doneCount = activeGroup ? activeGroup.kids.filter((id) => (laneOf(id)?.to ?? 0) <= time).length : 0;
  const limit = Math.max(1e3, finite(contextLimit, 2e5));

  const contextRows = model.lanes.map((lane) => {
    const agent = lane.agent;
    const started = lane.row === 0 || time >= lane.from;
    let used = started ? finite(agent.base, lane.row === 0 ? 3e3 : 1500) : 0;
    tasks
      .filter((task) => task.agent === agent.id)
      .forEach((task) => {
        const start = finite(task.start);
        const end = finite(task.end, start);
        const progress = end > start ? clamp((time - start) / (end - start), 0, 1) : +(time >= start);
        used += progress * Math.max(0, finite(task.tokens));
      });
    model.groups
      .filter((group) => group.parent === agent.id && time >= group.joinAt)
      .forEach((group) =>
        group.kids.forEach((kidId) => {
          used += Math.max(0, finite(model.lanes.find((lane) => lane.agent.id === kidId)?.agent.summary, 2e3));
        }),
      );
    return { lane, used, started, busy: busyIds.has(agent.id) };
  });

  const tickStep =
    [1, 2, 5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600].find((step) => windowSpan / step <= 4) ?? windowSpan;
  const ticks = Array.from({ length: Math.floor(windowSpan / tickStep) }, (_, index) => (index + 1) * tickStep).filter(
    (value) => width * (1 - value / windowSpan) > 24,
  );

  // Draw one cycle of the graph: lines into the svg, join badges and task blocks on top.
  const renderCycle = (cycle: number): CycleRender => {
    const cycleOffset = cycle * loopSpan;
    const localTime = clamp(playhead - cycleOffset, 0, model.total);
    const x = (at: number) => timeToX(at + cycleOffset);
    const progress = (from: number, to: number) =>
      to <= from ? +(localTime >= from) : clamp((localTime - from) / (to - from), 0, 1);
    const busy = cycle === currentCycle ? busyIds : new Set<string>();

    const lines = model.lanes.map((lane) => {
      const agentId = lane.agent.id;
      const hot =
        hover === agentId || (hover && lane.agent.parent === hover) || (hover && laneOf(hover)?.agent.parent === agentId);
      const startX = x(lane.from) + (lane.of - 1 - lane.nth) * STACK;
      const joinX = x(lane.joinAt) - (lane.of - 1 - lane.nth) * STACK;
      const railX = lane.row === 0 ? x(0) : x(lane.from) + 28 + (lane.of - 1) * STACK;
      const paths: React.ReactNode[] = [];

      // Fork: drop out of the parent lane and curve into this one.
      if (lane.parentRow !== null && localTime >= lane.from) {
        const outPath = `M${startX} ${rowY(lane.parentRow)}V${rowY(lane.row) - CURVE}Q${startX} ${rowY(lane.row)} ${startX + CURVE} ${rowY(lane.row)}H${railX}`;
        const outProgress = progress(lane.from, lane.from + model.total * 0.03);
        paths.push(
          <path
            key="out"
            d={outPath}
            pathLength={1}
            className="ui-abrc__curve"
            data-tone={lane.tone}
            data-hot={hot ? "" : undefined}
            style={{ strokeDashoffset: 1 - outProgress }}
          />,
        );
        const sparkProgress = progress(lane.from, lane.from + model.total * 0.045);
        if (!reduced && sparkProgress > 0 && sparkProgress < 1) {
          paths.push(<Spark key="out-spark" d={outPath} p={sparkProgress} tone={lane.tone} />);
        }
      }

      // Rails along the lane, split around each join so the badge has room.
      const drawn = Math.min(localTime, lane.row === 0 ? model.total : lane.to);
      let cursor = lane.row === 0 ? 0 : lane.from;
      const segments: Array<[number, number]> = [];
      model.groups
        .filter((group) => group.parent === agentId)
        .forEach((group) => {
          if (group.at > cursor) segments.push([cursor, Math.min(group.at, drawn)]);
          cursor = Math.max(cursor, group.joinAt);
        });
      if (drawn > cursor) segments.push([cursor, drawn]);
      segments.forEach(([from, to], index) => {
        const fromX = Math.max(railX, x(from));
        const toX = x(to);
        if (toX > fromX) {
          paths.push(
            <path
              key={`along-${index}`}
              d={`M${fromX} ${rowY(lane.row)}H${toX}`}
              className="ui-abrc__rail"
              data-tone={lane.tone}
              data-hot={hot ? "" : undefined}
            />,
          );
        }
      });

      // The lead's idle rail between one run's end and the next loop.
      if (lane.row === 0 && localTime >= model.total && playhead - cycleOffset > model.total) {
        const endX = x(model.total);
        const waitX = Math.min(x(loopSpan), timeToX(playhead));
        if (waitX > endX) {
          paths.push(
            <path key="between" d={`M${endX} ${rowY(0)}H${waitX}`} className="ui-abrc__rail" data-wait="" data-tone={lane.tone} />,
          );
        }
      }

      // Wait for the kids, then curve back into the parent lane.
      if (lane.parentRow !== null && localTime >= lane.to) {
        const waitStartX = x(lane.to);
        const backStartX = Math.max(waitStartX, joinX - CURVE);
        const backEndX = Math.min(x(localTime), backStartX);
        if (backEndX > waitStartX) {
          paths.push(
            <path
              key="wait"
              d={`M${waitStartX} ${rowY(lane.row)}H${backEndX}`}
              className="ui-abrc__rail"
              data-wait=""
              data-tone={lane.tone}
              data-hot={hot ? "" : undefined}
            />,
          );
        }
        const backAt = lane.joinAt - model.total * 0.012;
        if (localTime >= backAt) {
          const backPath = `M${backStartX} ${rowY(lane.row)}Q${joinX} ${rowY(lane.row)} ${joinX} ${rowY(lane.row) - CURVE}V${rowY(lane.parentRow)}`;
          paths.push(
            <path
              key="back"
              d={backPath}
              pathLength={1}
              className="ui-abrc__curve"
              data-tone={lane.tone}
              data-hot={hot ? "" : undefined}
              style={{ strokeDashoffset: 1 - progress(backAt, lane.joinAt) }}
            />,
          );
          const sparkProgress = progress(backAt, lane.joinAt + model.total * 0.012);
          if (!reduced && sparkProgress > 0 && sparkProgress < 1) {
            paths.push(<Spark key="back-spark" d={backPath} p={sparkProgress} tone={lane.tone} />);
          }
        }
      }

      return (
        <g key={`${cycle}-${agentId}`} data-faded={hover && !hot ? "" : undefined} className="ui-abrc__g">
          {paths}
        </g>
      );
    });

    const waits = model.groups.map((group) => {
      const parentLane = laneOf(group.parent);
      if (!parentLane || localTime < group.at) return null;
      return (
        <path
          key={`${cycle}-${group.key}`}
          d={`M${x(group.at)} ${rowY(parentLane.row)}H${x(Math.min(localTime, group.joinAt))}`}
          className="ui-abrc__wait"
          data-tone={parentLane.tone}
        />
      );
    });

    const points = model.groups.map((group) => {
      const parentLane = laneOf(group.parent);
      if (!parentLane || localTime < group.at) return null;
      const joined = localTime >= group.joinAt;
      const back = group.kids.filter((id) => (laneOf(id)?.to ?? 0) <= localTime).length;
      return (
        <span key={`${cycle}-${group.key}`}>
          <i
            className="ui-abrc__node"
            data-tone={parentLane.tone}
            style={{ left: x(group.at), top: rowY(parentLane.row) }}
            aria-hidden="true"
          />
          <span
            className="ui-abrc__join"
            data-joined={joined ? "" : undefined}
            data-tone={parentLane.tone}
            style={{ left: x(group.joinAt), top: rowY(parentLane.row) }}
            title={`${back} of ${group.kids.length} back`}
          >
            {back}/{group.kids.length}
          </span>
        </span>
      );
    });

    const lanes = model.lanes.map((lane) => {
      const agentId = lane.agent.id;
      if (lane.row > 0 && localTime < lane.from) return null;
      const visible = !hover || hover === agentId || lane.agent.parent === hover || laneOf(hover)?.agent.parent === agentId;
      const isBusy = busy.has(agentId);
      return (
        <div
          key={`${cycle}-${agentId}`}
          className="ui-abrc__lane"
          data-tone={lane.tone}
          data-faded={visible ? undefined : ""}
          style={{ top: lane.row * ROW }}
        >
          {lane.row > 0 && (
            <button
              type="button"
              className="ui-abrc__who"
              style={{ left: x(lane.from) + 30 + (lane.of - 1) * STACK }}
              tabIndex={cycle === currentCycle ? 0 : -1}
              data-busy={isBusy ? "" : undefined}
              aria-label={`${lane.agent.name}${isBusy ? ", working" : localTime >= lane.to ? ", done" : ""}`}
              onPointerEnter={() => setHover(agentId)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(agentId)}
              onBlur={() => setHover(null)}
            >
              <PixelMark id={agentId} busy={isBusy} />
              <span dir="auto">{lane.agent.name}</span>
            </button>
          )}
          {tasks
            .filter((task) => task.agent === agentId && finite(task.start) < localTime)
            .map((task) => {
              const start = finite(task.start);
              const end = finite(task.end, start);
              const live = end > localTime;
              const blockX = x(start);
              const blockWidth = Math.max(2, x(Math.min(end, localTime)) - blockX - 2);
              if (blockX + blockWidth < 0) return null;
              return (
                <span
                  key={task.id}
                  className="ui-abrc__block"
                  data-live={live ? "" : undefined}
                  data-failed={task.failed && !live ? "" : undefined}
                  style={{ left: blockX, width: blockWidth, top: 23 }}
                  title={`${task.label} · ${clock(start)}–${live ? "now" : clock(end)}`}
                >
                  {task.tool && <span className="ui-abrc__tool">{task.tool}</span>}
                  <span className="ui-abrc__label" dir="auto">
                    {task.label}
                  </span>
                </span>
              );
            })}
        </div>
      );
    });

    return { lines, waits, points, lanes };
  };

  const firstCycle = Math.floor((playhead - windowSpan) / loopSpan);
  const cycles: number[] = [];
  for (let cycle = firstCycle; cycle <= currentCycle; cycle++) cycles.push(cycle);
  const cycleRenders = cycles.map(renderCycle);

  const leadLane = model.lanes[0];
  const leadBusy = !!leadLane && busyIds.has(leadLane.agent.id);

  if (!model.lead) {
    return (
      <section className={["ui-abrc", className].filter(Boolean).join(" ")} aria-label={`${title} – agent branches`}>
        <style href="ui-agent-branches-clean" precedence="default">
          {CSS}
        </style>
        <div className="ui-abrc__card">
          <p className="ui-abrc__empty">No agents in this run yet</p>
        </div>
      </section>
    );
  }

  return (
    <section className={["ui-abrc", className].filter(Boolean).join(" ")} aria-label={`${title} – agent branches`}>
      <style href="ui-agent-branches-clean" precedence="default">
        {CSS}
      </style>
      <div className="ui-abrc__frame">
        <div className="ui-abrc__card">
          <div className="ui-abrc__bar">
            <span className="ui-abrc__icon">
              <BranchIcon />
            </span>
            <b className="ui-abrc__title" title={title}>
              {title}
            </b>
            <span className="ui-abrc__summary">
              {inGap ? (
                <span data-kind="done">
                  Done · {model.lanes.length - 1} sub-agents
                </span>
              ) : activeCount ? (
                <span data-kind="running">
                  {activeCount} {activeCount === 1 ? "sub-agent" : "sub-agents"} at work
                </span>
              ) : (
                <span data-kind="lead">{model.lead?.name ?? "Lead"} at work</span>
              )}
            </span>
            <span className="ui-abrc__clock">
              {clock(time)} / {clock(model.total)}
            </span>
            {!reduced && (
              <button
                type="button"
                className="ui-abrc__icon-btn"
                aria-label={playing ? "Pause" : "Play"}
                onClick={() => setPlaying((value) => !value)}
              >
                {playing ? <PauseIcon /> : <PlayIcon />}
              </button>
            )}
          </div>
          <div className="ui-abrc__body">
            <div className="ui-abrc__ticks" aria-hidden="true">
              {ticks.map((value) => (
                <span key={value} style={{ left: width * (1 - value / windowSpan) }}>
                  −{value < 60 ? `${value}s` : clock(value)}
                </span>
              ))}
            </div>
            <div ref={trackRef} className="ui-abrc__track" style={{ height: model.rows * ROW }} data-hot={hover ? "" : undefined}>
              <div className="ui-abrc__grid" aria-hidden="true">
                {ticks.map((value) => (
                  <i key={value} style={{ left: width * (1 - value / windowSpan) }} />
                ))}
              </div>
              {leadLane && (
                <div
                  className="ui-abrc__lane ui-abrc__lane--lead"
                  data-tone={leadLane.tone}
                  data-faded={
                    !hover || hover === leadLane.agent.id || laneOf(hover)?.agent.parent === leadLane.agent.id ? undefined : ""
                  }
                >
                  <button
                    type="button"
                    className="ui-abrc__who"
                    style={{ left: 0 }}
                    data-busy={leadBusy ? "" : undefined}
                    aria-label={`${leadLane.agent.name}${leadBusy ? ", working" : ""}`}
                    onPointerEnter={() => setHover(leadLane.agent.id)}
                    onPointerLeave={() => setHover(null)}
                    onFocus={() => setHover(leadLane.agent.id)}
                    onBlur={() => setHover(null)}
                  >
                    <PixelMark id={leadLane.agent.id} busy={leadBusy} />
                    <span dir="auto">{leadLane.agent.name}</span>
                  </button>
                </div>
              )}
              <div className="ui-abrc__clip">
                <svg className="ui-abrc__lines" width={width} height={model.rows * ROW} aria-hidden="true">
                  {cycleRenders.map((render) => render.lines)}
                  {cycleRenders.map((render) => render.waits)}
                </svg>
                {cycleRenders.map((render) => render.points)}
                {cycleRenders.map((render) => render.lanes)}
              </div>
              <span className="ui-abrc__now" aria-hidden="true">
                <span>now</span>
              </span>
            </div>
          </div>
        </div>
        <div className="ui-abrc__context" role="group" aria-label="Context windows">
          <div className="ui-abrc__context-head">
            <span>Context</span>
            <span>{formatTokens(limit)} window each</span>
          </div>
          <ul className="ui-abrc__context-list">
            {contextRows.map((row) => (
              <li
                key={row.lane.agent.id}
                data-tone={row.lane.tone}
                data-full={row.used > limit ? "" : undefined}
                data-idle={row.started ? undefined : ""}
                data-faded={hover && hover !== row.lane.agent.id ? "" : undefined}
              >
                <PixelMark id={row.lane.agent.id} busy={row.busy} />
                <span className="ui-abrc__context-name" dir="auto" title={row.lane.agent.name}>
                  {row.lane.agent.name}
                </span>
                <span className="ui-abrc__context-bar" aria-hidden="true">
                  <i style={{ width: `${clamp(row.used / limit, 0, 1) * 100}%` }} />
                </span>
                <span
                  className="ui-abrc__context-num"
                  aria-label={`${formatTokens(row.used)} of ${formatTokens(limit)} tokens${row.used > limit ? ", over the window" : ""}`}
                  title={row.used > limit ? "Over its context window" : undefined}
                >
                  {row.started ? formatTokens(row.used) : "–"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="ui-abrc__sr" aria-live="polite">
        {inGap
          ? `${title}: done in ${clock(model.total)} with ${model.lanes.length - 1} sub-agents`
          : activeGroup && doneCount === activeGroup.kids.length
            ? `All ${doneCount} sub-agents are back`
            : ""}
      </p>
    </section>
  );
}
