"use client";

/*
 * The 3×3 pixel mark for an agent pane (kit-first K8, sketch A): tinted by the pane's reported
 * lane (`waiting` amber, `running` blue, `done` green, `idle` muted), twinkling while running and
 * still under `prefers-reduced-motion`.
 */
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

export function AgentMark({ tone, seed, busy }: { tone: MarkTone; seed?: string | null; busy?: boolean }) {
  const cells = patternFor(seed);
  return (
    <span
      className={`hv-agent-mark ${TONE_CLASS[tone]}`}
      data-busy={busy || tone === "running" ? "" : undefined}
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
