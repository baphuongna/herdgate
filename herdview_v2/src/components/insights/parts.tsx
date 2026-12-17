"use client";

/*
 * Small pieces every Insights tab shares (ticket 09). Built from T2: base stat-card, skeleton, button.
 * `Stat` wraps the base StatCard, which fills missing props with demo data (a sparkline, "up 16.5%"): NaN says there
 * is no change, an empty chart replaces the sparkline and its slot is hidden (same recipe as MachinesScreen).
 */
import { Button } from "@tavrix/components/button";
import { StatCard } from "@tavrix/components/stat-card";
import type { ReactNode } from "react";
import { useIndicatorMotion } from "@/ui/motion/use-indicator-motion";

export function Stat({ label, value, testId }: { label: string; value: number | string; testId?: string }) {
  return (
    // `data-value`: the base card draws the number twice (visible and a screen-reader copy), so a suite reads it here.
    <div data-testid={testId} data-value={value}>
      <StatCard label={label} value={value} change={Number.NaN} changeLabel="" chart={<span />} className="[&_.ui-statc__chart]:hidden" />
    </div>
  );
}

/** A titled block: one heading, one body, no card chrome beyond a hairline (hierarchy by scale, not by boxes). */
export function Block({ title, note, testId, children }: { title: string; note?: string; testId?: string; children: ReactNode }) {
  return (
    <section data-testid={testId} className="flex flex-col gap-2">
      <header className="flex flex-col gap-0.5">
        <h3 className="text-sm font-semibold tracking-tight text-(--aui-ink)">{title}</h3>
        {note ? <p className="text-xs text-(--aui-muted)">{note}</p> : null}
      </header>
      {children}
    </section>
  );
}

/** One quiet sentence with an optional retry button: an error, an empty state or an offline note. */
export function Notice({ text, why, action, testId }: { text: string; why?: string; action?: { label: string; onPress: () => void; testId?: string; disabled?: boolean }; testId?: string }) {
  return (
    <div data-testid={testId} role="status" className="flex flex-col items-start gap-2 rounded-lg border border-(--aui-border) bg-(--aui-surface) p-4">
      <p className="text-sm text-(--aui-ink)">{text}</p>
      {why ? <p className="text-xs text-(--aui-muted)">{why}</p> : null}
      {action ? (
        <Button size="sm" variant="secondary" disabled={action.disabled} onClick={action.onPress} data-testid={action.testId}>{action.label}</Button>
      ) : null}
    </div>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  const motion = useIndicatorMotion();
  return (
    <div aria-hidden className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, index) => <div key={index} className="hv-pulse h-8 w-full rounded-md bg-(--aui-subtle)" data-motion={motion} />)}
    </div>
  );
}

/** "12:04" style stamp for "read at"; the host's own clock is never invented. */
export const stamp = (ms: number): string => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
