"use client";

/*
 * The 3×3 pixel mark for an agent pane (kit-first K8, sketch A): tinted by the pane's reported
 * lane (`waiting` amber, `running` blue, `done` green, `idle` muted), twinkling while running; motion and
 * reduced motion come from `useIndicatorMotion`.
 */
import { TESTID } from "../../../scripts/testids.ts";
import { useIndicatorMotion } from "../../ui/motion/use-indicator-motion";
import { dashArray } from "../../ui/motion/waiting-ring";
import type { MarkTone } from "./shell-format";
export { answerHintKeyOf, compactAge, paneToneOf, type MarkTone } from "./shell-format";

const TONE_CLASS: Readonly<Record<MarkTone, string>> = {
  waiting: "text-(--aui-warning)",
  running: "text-(--aui-info)",
  done: "text-(--aui-success)",
  idle: "text-(--aui-muted)",
};

const DOT_CLASS: Readonly<Record<MarkTone, string>> = {
  waiting: "bg-(--aui-warning)",
  running: "bg-(--aui-info)",
  done: "bg-(--aui-success)",
  idle: "bg-(--aui-placeholder)",
};

const PATTERNS: readonly (readonly number[])[] = [
  [0, 1, 0, 1, 0, 1, 0, 1, 0],
  [1, 0, 1, 1, 1, 1, 0, 1, 0],
  [0, 1, 0, 1, 1, 1, 1, 0, 1],
  [1, 1, 1, 0, 1, 0, 1, 0, 1],
];

function patternFor(seed?: string | null): readonly number[] {
  if (!seed) return PATTERNS[0]!;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return PATTERNS[Math.abs(hash) % PATTERNS.length]!;
}

export function AgentMark({ tone, seed, busy, showing = true }: { tone: MarkTone; seed?: string | null; busy?: boolean; showing?: boolean }) {
  const motion = useIndicatorMotion(showing);
  if (tone === "waiting") {
    return (
      <span
        className={`hv-agent-mark ${TONE_CLASS[tone]}`}
        data-ring=""
        data-motion={motion}
        data-testid={TESTID.tree.waitingMark}
        aria-hidden="true"
      >
        <svg viewBox="0 0 10 10" width="10" height="10" fill="none" aria-hidden="true">
          <circle cx="5" cy="5" r="4" stroke="currentColor" strokeWidth="1" strokeDasharray={dashArray(4, 8)} />
        </svg>
      </span>
    );
  }
  const cells = patternFor(seed);
  return (
    <span
      className={`hv-agent-mark ${TONE_CLASS[tone]}`}
      data-busy={busy || tone === "running" ? "" : undefined}
      data-motion={motion}
      aria-hidden="true"
    >
      {cells.map((on, index) => (
        <i key={index} data-on={on ? "" : undefined} />
      ))}
    </span>
  );
}

export function StatusDot({ tone }: { tone: MarkTone }) {
  return <span className={`inline-block size-1.5 shrink-0 rounded-full ${DOT_CLASS[tone]}`} aria-hidden="true" />;
}
