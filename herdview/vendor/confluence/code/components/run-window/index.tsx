/* Copied from Affect UI (components/run-window-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import "./index.css";

export type RunAgent = { id: string; name: string };

export type RunWindowProps = {
  /** The ruler, in minutes from midnight */
  range: [number, number];
  /** The window, in minutes from midnight */
  start?: number;
  end?: number;
  /** Now, in minutes – a thin line on the ruler */
  now?: number;
  /** Makes the window and its grips movable */
  onChange?: (start: number, end: number) => void;
  /** What the window snaps to, in minutes */
  step?: number;
  /** The agent that runs in it */
  agent?: RunAgent;
  /** What runs – shown under the ruler with the window's length */
  label?: string;
  /** Heading on the frame */
  title?: string;
  /** A small mark before the title – defaults to a calendar */
  icon?: ReactNode;
  /** Button label on the top right */
  actionLabel?: string;
  /** Shows the button when given */
  onAction?: () => void;
  className?: string;
};

const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480];

const finite = (n: number | undefined) => n !== undefined && Number.isFinite(n);

/** Minutes from midnight to "HH:MM" */
const clock = (minutes: number) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** A length of time, "45m" or "1h 20m" */
const length = (minutes: number) => {
  const m = Math.max(0, Math.round(minutes));
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};

/** An agent's own pixel pattern, mirrored left to right, from its id. */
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
    <span className="ui-rwnc__mark" data-busy={busy ? "" : undefined} aria-hidden="true">
      {pattern(id).map((on, i) => <i key={i} data-on={on ? "" : undefined} style={{ animationDelay: `${WAVE[i]}ms` }} />)}
    </span>
  );
}

const CalendarIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="2" y="3" width="12" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="M5.25 1.75v2.5M10.75 1.75v2.5M2 6.75h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <rect x="5" y="9" width="6" height="2.5" rx="1" fill="currentColor" />
  </svg>
);
const ArrowIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M20 12L4 12M20 12L15 17M20 12L15 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

type Mode = "move" | "start" | "end";

export function RunWindow({
  range,
  start,
  end,
  now,
  onChange,
  step = 5,
  agent,
  label,
  title = "Run Window",
  icon,
  actionLabel = "Open",
  onAction,
  className,
}: RunWindowProps) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ kind: Mode; x: number; s: number; e: number } | null>(null);

  const tick = Math.max(1, finite(step) ? (step as number) : 5);
  const lo = finite(range[0]) ? range[0] : 0;
  const hi = finite(range[1]) && range[1] > lo ? range[1] : lo + 60;
  const span = hi - lo;
  const minWidth = Math.min(tick * 2, span);
  const a = Math.max(lo, Math.min(hi - minWidth, finite(start) ? (start as number) : lo));
  const b = Math.max(a + minWidth, Math.min(hi, finite(end) ? (end as number) : a + minWidth));
  const pct = (m: number) => ((m - lo) / span) * 100;

  const running = finite(now) && (now as number) >= a && (now as number) < b;
  const state = finite(now) ? ((now as number) < a ? "ahead" : (now as number) < b ? "running" : "done") : "planned";
  const editable = !!onChange;

  const commit = (mode: Mode, fromStart: number, fromEnd: number, delta: number) => {
    const snapped = Math.round(delta / tick) * tick;
    let s = fromStart;
    let e = fromEnd;
    if (mode === "move") {
      const width = fromEnd - fromStart;
      s = Math.max(lo, Math.min(hi - width, fromStart + snapped));
      e = s + width;
    } else if (mode === "start") {
      s = Math.max(lo, Math.min(fromEnd - minWidth, fromStart + snapped));
    } else {
      e = Math.min(hi, Math.max(fromStart + minWidth, fromEnd + snapped));
    }
    if (s !== a || e !== b) onChange?.(s, e);
  };

  const begin = (mode: Mode) => (event: PointerEvent<HTMLElement>) => {
    if (editable && event.button === 0) {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { kind: mode, x: event.clientX, s: a, e: b };
    }
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    const rail = track.current;
    if (!d || !rail) return;
    const width = rail.getBoundingClientRect().width || 1;
    commit(d.kind, d.s, d.e, ((event.clientX - d.x) / width) * span);
  };
  const endDrag = () => { drag.current = null; };

  const keys = (mode: Mode) => (event: KeyboardEvent<HTMLElement>) => {
    const dir: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 };
    const n = dir[event.key];
    if (n !== undefined && editable) {
      event.preventDefault();
      commit(mode, a, b, n * (event.shiftKey ? 30 : tick));
    }
  };

  // Time labels: hide edge labels too close to the window, merge them when the window is narrow.
  const edge = span * 0.12;
  const narrow = b - a < span * 0.16;
  const atEdge = (m: number): "start" | "end" | undefined => (pct(m) < 6 ? "start" : pct(m) > 94 ? "end" : undefined);
  const labels: { t: number; text: string; strong?: boolean; edge?: "start" | "end"; hide?: boolean }[] = [
    { t: lo, text: clock(lo), edge: "start", hide: a - lo < edge },
    ...(narrow
      ? [{ t: (a + b) / 2, text: `${clock(a)}–${clock(b)}`, strong: true, edge: pct((a + b) / 2) < 14 ? "start" as const : pct((a + b) / 2) > 86 ? "end" as const : undefined }]
      : [{ t: a, text: clock(a), strong: true, edge: atEdge(a) }, { t: b, text: clock(b), strong: true, edge: atEdge(b) }]),
    { t: hi, text: clock(hi), edge: "end", hide: hi - b < edge || (narrow && hi - (a + b) / 2 < span * 0.2) },
  ];

  const tickStep = span <= 360 ? 15 : span <= 1440 ? 60 : 180;
  const ticks: number[] = [];
  for (let m = Math.ceil(lo / tickStep) * tickStep; m <= hi; m += tickStep) ticks.push(m);

  const status = state === "ahead" ? `Starts in ${length(a - (now as number))}`
    : state === "running" ? `Running · ${length(b - (now as number))} left`
    : state === "done" ? "Done"
    : `${clock(a)} – ${clock(b)}`;

  const cut = running ? ((now as number) - a) / (b - a) * 100 : state === "done" ? 100 : 0;

  return (
    <div className={["ui-rwnc", className].filter(Boolean).join(" ")} data-state={state} data-editable={editable ? "" : undefined}>
      <header className="ui-rwnc__head">
        <span className="ui-rwnc__icon">{icon ?? <CalendarIcon />}</span>
        <span className="ui-rwnc__title" title={title}>{title}</span>
        {onAction && <button type="button" className="ui-rwnc__btn" onClick={onAction}>{actionLabel}<ArrowIcon /></button>}
      </header>

      <div className="ui-rwnc__panel">
        <div className="ui-rwnc__times" aria-hidden="true">
          {labels.map((item, i) => item.hide ? null : (
            <span key={i} className="ui-rwnc__time" data-strong={item.strong ? "" : undefined} data-edge={item.edge} style={{ "--x": `${pct(item.t)}%` } as CSSProperties}>
              {item.text}
            </span>
          ))}
        </div>
        <div ref={track} className="ui-rwnc__track" onPointerMove={move} onPointerUp={endDrag} onPointerCancel={endDrag}>
          {ticks.map((m) => (
            <span key={m} className="ui-rwnc__minor" data-hour={m % (tickStep === 15 ? 60 : tickStep * 6) === 0 ? "" : undefined} style={{ "--x": `${pct(m)}%` } as CSSProperties} aria-hidden="true" />
          ))}
          {finite(now) && (now as number) >= lo && (now as number) <= hi && (
            <span className="ui-rwnc__now" style={{ "--x": `${pct(now as number)}%` } as CSSProperties} aria-hidden="true" />
          )}
          <div
            className="ui-rwnc__block"
            style={{ "--a": `${pct(a)}%`, "--b": `${pct(b)}%`, "--cut": `${cut}%` } as CSSProperties}
            role={editable ? "slider" : undefined}
            tabIndex={editable ? 0 : undefined}
            aria-label={editable ? `Move the window, ${clock(a)} to ${clock(b)}` : undefined}
            aria-valuemin={editable ? lo : undefined}
            aria-valuemax={editable ? hi - (b - a) : undefined}
            aria-valuenow={editable ? a : undefined}
            aria-valuetext={editable ? `${clock(a)} to ${clock(b)}` : undefined}
            onPointerDown={begin("move")}
            onKeyDown={keys("move")}
          >
            <span className="ui-rwnc__fill" aria-hidden="true" />
            <span className="ui-rwnc__who">
              <Mark id={agent?.id ?? "agent"} busy={running} />
              {agent?.name && <span className="ui-rwnc__name" dir="auto">{agent.name}</span>}
            </span>
            {editable && (
              <span
                className="ui-rwnc__grip"
                data-side="start"
                role="slider"
                tabIndex={0}
                aria-label="Start"
                aria-valuemin={lo}
                aria-valuemax={b - minWidth}
                aria-valuenow={a}
                aria-valuetext={clock(a)}
                onPointerDown={begin("start")}
                onKeyDown={(e) => { e.stopPropagation(); keys("start")(e); }}
              />
            )}
            <span
              className="ui-rwnc__grip"
              data-side="end"
              role={editable ? "slider" : undefined}
              tabIndex={editable ? 0 : undefined}
              aria-label={editable ? "End" : undefined}
              aria-hidden={!editable || undefined}
              aria-valuemin={editable ? a + minWidth : undefined}
              aria-valuemax={editable ? hi : undefined}
              aria-valuenow={editable ? b : undefined}
              aria-valuetext={editable ? clock(b) : undefined}
              onPointerDown={begin("end")}
              onKeyDown={(e) => { e.stopPropagation(); keys("end")(e); }}
            />
          </div>
        </div>
      </div>

      <div className="ui-rwnc__foot">
        <span className="ui-rwnc__what" dir="auto">
          {label || "Run"}<span className="ui-rwnc__sep"> · </span><span className="ui-rwnc__len">{length(b - a)}</span>
        </span>
        <span key={state} className="ui-rwnc__status">{status}</span>
      </div>
    </div>
  );
}

export default RunWindow;
