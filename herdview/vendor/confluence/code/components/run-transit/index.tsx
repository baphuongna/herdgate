/* Copied from Affect UI (components/run-transit-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import type { CSSProperties, ReactNode } from "react";
import "./index.css";

export type TransitPlace = { code: string; label?: string };
export type TransitAgent = { id: string; name: string };
export type TransitStatus = "running" | "paused" | "done" | "failed";

export type RunTransitProps = {
  from: TransitPlace;
  to: TransitPlace;
  /** How far it is, 0 to 1 */
  progress?: number;
  /** Time left in ms – shown in the pill while it runs */
  eta?: number;
  /** How long it took in ms – shown in the pill once it's done */
  took?: number;
  status?: TransitStatus;
  agent?: TransitAgent;
  title?: string;
  /** A small mark before the title – defaults to a route */
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
};

const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480];

/** An agent's own 3×3 pattern, mirrored left to right, from its id. */
function pattern(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let k = 0; k < 64; k++) {
    const bits = (h >> (k % 26)) & 63;
    const cells = [0, 1, 2].flatMap((r) => [(bits >> (r * 2)) & 1, (bits >> (r * 2 + 1)) & 1, (bits >> (r * 2)) & 1]);
    if (cells.filter(Boolean).length >= 5) return cells;
    h = (h * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

function Mark({ id, busy }: { id: string; busy: boolean }) {
  return (
    <span className="ui-rtrc__mark" aria-hidden="true" data-busy={busy ? "" : undefined}>
      {pattern(id).map((on, i) => <i key={i} data-on={on ? "" : undefined} style={{ animationDelay: `${WAVE[i]}ms` }} />)}
    </span>
  );
}

const clamp01 = (n: number | undefined) => (Number.isFinite(n) ? Math.min(Math.max(n ?? 0, 0), 1) : 0);

/** "13s", "1m 20s", "1h 05m" */
function duration(ms: number | undefined) {
  if (!Number.isFinite(ms) || (ms ?? 0) < 0) return "—";
  const seconds = Math.max(0, Math.round((ms ?? 0) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m` : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

const RouteIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="3.5" cy="12.5" r="2" fill="currentColor" />
    <circle cx="12.5" cy="3.5" r="2" fill="currentColor" />
    <path d="M5.5 12.5H10a2.25 2.25 0 0 0 0-4.5H6a2.25 2.25 0 0 1 0-4.5h4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
  </svg>
);
const ArrowIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M20 12L4 12M20 12L15 17M20 12L15 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function RunTransit({
  from,
  to,
  progress,
  eta,
  took,
  status = "running",
  agent,
  title = "Run Transit",
  icon,
  actionLabel = "Open",
  onAction,
  className,
}: RunTransitProps) {
  const value = status === "done" ? 1 : clamp01(progress);
  const percent = Math.round(value * 100);
  const pill = status === "done"
    ? { label: "Done", value: duration(took) }
    : status === "failed"
      ? { label: "Failed", value: `${percent}%` }
      : status === "paused"
        ? { label: "Paused", value: `${percent}%` }
        : { label: "ETA", value: duration(eta) };
  const label = `${agent ? `${agent.name}: ` : ""}${from.code} to ${to.code}, ${
    status === "running" ? `${percent}%, ${duration(eta)} left` : status === "done" ? `done in ${duration(took)}` : `${status} at ${percent}%`
  }`;

  return (
    <div className={["ui-rtrc", className].filter(Boolean).join(" ")} data-status={status} style={{ "--p": value } as CSSProperties}>
      <header className="ui-rtrc__head">
        <span className="ui-rtrc__icon" aria-hidden="true">{icon ?? <RouteIcon />}</span>
        <span className="ui-rtrc__title" title={title}>{title}</span>
        {onAction && (
          <button type="button" className="ui-rtrc__btn" onClick={onAction}>
            {actionLabel}<ArrowIcon />
          </button>
        )}
      </header>
      <div className="ui-rtrc__panel">
        <div className="ui-rtrc__ends">
          <span className="ui-rtrc__end">
            <span className="ui-rtrc__code" dir="auto" title={from.code}>{from.code}</span>
            {from.label && <span className="ui-rtrc__label" dir="auto" title={from.label}>{from.label}</span>}
          </span>
          <span className="ui-rtrc__way" aria-hidden="true">
            <span className="ui-rtrc__pill" key={status}>
              {pill.label}<span className="ui-rtrc__sep">·</span><b>{pill.value}</b>
            </span>
          </span>
          <span className="ui-rtrc__end" data-to="">
            <span className="ui-rtrc__code" dir="auto" title={to.code}>{to.code}</span>
            {to.label && <span className="ui-rtrc__label" dir="auto" title={to.label}>{to.label}</span>}
          </span>
        </div>
        <div className="ui-rtrc__bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <span className="ui-rtrc__fill">
            <span className="ui-rtrc__head-mark"><Mark id={agent?.id ?? "agent"} busy={status === "running"} /></span>
          </span>
        </div>
      </div>
    </div>
  );
}

export default RunTransit;
