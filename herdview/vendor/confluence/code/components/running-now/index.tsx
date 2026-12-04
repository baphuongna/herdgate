/* Adapted from Affect UI (components/running-now-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import "./index.css";

/*
 * Running Now – a live pill for a header or sidebar that opens into the background tasks: each row
 * shows its step on a ring, Pause or Resume, and Open for the ones waiting for you. Focus stays in
 * the popover and Esc hands it back to the trigger.
 */

export type RunningState = "running" | "paused" | "needs-you" | "done";
export type RunningTask = {
  /** Stable id – keeps rows from swapping places */
  id: string;
  title: string;
  step: string;
  done: number;
  total: number;
  state: RunningState;
};

export type RunningNowLabels = {
  title: string;
  running: string;
  needsYou: string;
  needsYouOne: string;
  needsYouBadge: string;
  paused: string;
  pausedCount: string;
  done: string;
  pause: string;
  resume: string;
  open: string;
  openAll: string;
  empty: string;
  idle: string;
};

export type RunningNowProps = {
  /** In the order they should be listed */
  tasks?: RunningTask[];
  onPause?: (id: string) => void;
  onResume?: (id: string) => void;
  onOpen?: (id: string) => void;
  onOpenAll?: () => void;
  /** Starts open */
  defaultOpen?: boolean;
  /** Control the popover from outside */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Which edge the popover lines up with */
  align?: "start" | "end";
  /** Every word in the component */
  labels?: Partial<RunningNowLabels>;
  className?: string;
};

const DEFAULT_LABELS: RunningNowLabels = {
  title: "Background tasks",
  running: "running",
  needsYou: "need you",
  needsYouOne: "1 needs you",
  needsYouBadge: "Needs you",
  paused: "paused",
  pausedCount: "paused",
  done: "done",
  pause: "Pause",
  resume: "Resume",
  open: "Open",
  openAll: "Open Tasks",
  empty: "No tasks",
  idle: "No tasks running",
};

const DEFAULT_TASKS: RunningTask[] = [
  { id: "ingest", title: "Ingest pipeline", step: "Embedding chunks", done: 2, total: 4, state: "running" },
  { id: "refund", title: "Refund review", step: "Approve a $240 refund to Acme", done: 1, total: 3, state: "needs-you" },
  { id: "weekly", title: "Weekly report", step: "Drafting the summary", done: 2, total: 5, state: "running" },
  { id: "deps", title: "Dependency upgrade", step: "Running 212 tests", done: 1, total: 4, state: "paused" },
  { id: "leads", title: "Lead enrichment", step: "Loading 420 leads", done: 0, total: 6, state: "running" },
];

export function RunningNow({
  tasks = DEFAULT_TASKS,
  onPause,
  onResume,
  onOpen,
  onOpenAll,
  defaultOpen = true,
  open,
  onOpenChange,
  align = "end",
  labels,
  className,
}: RunningNowProps) {
  const text = { ...DEFAULT_LABELS, ...labels };
  const listId = useId();
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const visible = open ?? ownOpen;
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const rows = useRef<(HTMLButtonElement | null)[]>([]);

  const setVisible = (next: boolean) => {
    if (open === undefined) setOwnOpen(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!visible) return;
    const onDown = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) {
        setVisible(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  });

  const running = tasks.filter((t) => t.state === "running").length;
  const paused = tasks.filter((t) => t.state === "paused").length;
  const needs = tasks.filter((t) => t.state === "needs-you").length;
  const summary = tasks.length === 0
    ? text.idle
    : [running ? `${running} ${text.running}` : "", needs ? (needs === 1 ? text.needsYouOne : `${needs} ${text.needsYou}`) : "", !running && !needs && paused ? `${paused} ${text.pausedCount}` : ""].filter(Boolean).join(" · ") || text.idle;

  const openList = (to: "first" | "last") => {
    setVisible(true);
    const index = to === "last" ? Math.max(0, tasks.length - 1) : 0;
    setActive(index);
    requestAnimationFrame(() => rows.current[index]?.focus());
  };
  const close = (focusBack = true) => {
    setVisible(false);
    if (focusBack) requestAnimationFrame(() => trigger.current?.focus());
  };

  const onTriggerKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openList(event.key === "ArrowDown" ? "first" : "last");
    } else if (event.key === "Escape" && visible) {
      event.preventDefault();
      close();
    }
  };

  const onRowKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const next = event.key === "Home" ? 0
        : event.key === "End" ? tasks.length - 1
          : Math.min(Math.max(active + (event.key === "ArrowDown" ? 1 : -1), 0), tasks.length - 1);
      setActive(next);
      rows.current[next]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  };

  return (
    <div
      ref={root}
      className={["ui-rnc", className].filter(Boolean).join(" ")}
      data-align={align}
      data-open={visible || undefined}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setVisible(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="ui-rnc__trigger"
        aria-haspopup="dialog"
        aria-expanded={visible}
        aria-controls={listId}
        aria-label={`Background tasks: ${summary}`}
        onClick={() => (visible ? close() : openList("first"))}
        onKeyDown={onTriggerKey}
      >
        {running > 0 && <span className="ui-rnc__part"><i data-state="running" aria-hidden="true" />{running}<span>{text.running}</span></span>}
        {running > 0 && needs > 0 && <span className="ui-rnc__sep" aria-hidden="true">·</span>}
        {needs > 0 && <span className="ui-rnc__part"><i data-state="needs" aria-hidden="true" />{needs === 1 ? text.needsYouOne : <>{needs}<span>{text.needsYou}</span></>}</span>}
        {running === 0 && needs === 0 && <span className="ui-rnc__part">{paused ? `${paused} ${text.pausedCount}` : text.idle}</span>}
        <span className="ui-rnc__chev" aria-hidden="true">⌄</span>
      </button>

      {visible && (
        <div className="ui-rnc__pop" id={listId} role="dialog" aria-label={text.title} onKeyDown={onRowKey}>
          <p className="ui-rnc__pop-title">{text.title} {tasks.length > 0 && <span>{tasks.length}</span>}</p>
          {tasks.length === 0 && <p className="ui-rnc__empty">{text.empty}</p>}
          <div className="ui-rnc__rows">
            {tasks.map((task, i) => {
              const total = Math.max(0, task.total);
              const done = Math.min(Math.max(task.done, 0), total);
              const share = total ? (done / total) * 100 : 0;
              const state = task.state;
              return (
                <div
                  key={task.id}
                  className="ui-rnc__row"
                  data-state={state}
                  data-active={active === i || undefined}
                >
                  <button
                    ref={(el) => { rows.current[i] = el; }}
                    type="button"
                    className="ui-rnc__row-main"
                    aria-label={`${task.title} – ${state === "needs-you" ? text.needsYouBadge.toLowerCase() : state}. ${task.step}. ${done} of ${total} steps`}
                    onClick={() => { setActive(i); onOpen?.(task.id); }}
                    onFocus={() => setActive(i)}
                  >
                    <span className="ui-rnc__ring" style={{ "--ui-rnc-pct": `${share}%` } as CSSProperties} aria-hidden="true"><i /></span>
                    <span className="ui-rnc__row-text">
                      <b>{task.title}</b>
                      <span key={task.step} className="ui-rnc__step">{state === "paused" ? `${text.paused} · ` : ""}{task.step}</span>
                    </span>
                  </button>
                  <span className="ui-rnc__count">{done}/{total}</span>
                  {state === "needs-you" && <span className="ui-rnc__badge">{text.needsYouBadge}</span>}
                  {state === "running" && (
                    <button type="button" className="ui-rnc__row-btn" aria-label={`${text.pause} ${task.title}`} onClick={() => onPause?.(task.id)}><span aria-hidden="true">Ⅱ</span></button>
                  )}
                  {state === "paused" && (
                    <button type="button" className="ui-rnc__row-btn" aria-label={`${text.resume} ${task.title}`} onClick={() => onResume?.(task.id)}><span aria-hidden="true">▷</span></button>
                  )}
                  {state === "needs-you" && (
                    <button type="button" className="ui-rnc__row-btn" aria-label={`${text.open} ${task.title} – ${text.needsYouBadge.toLowerCase()}`} onClick={() => onOpen?.(task.id)}>{text.open}</button>
                  )}
                </div>
              );
            })}
          </div>
          {onOpenAll && <button type="button" className="ui-rnc__all" onClick={() => { onOpenAll(); close(false); }}>{text.openAll}</button>}
        </div>
      )}
      <span className="ui-rnc__sr" role="status" aria-live="polite">
        {tasks.filter((task) => task.state === "needs-you").map((task) => `${task.title}: ${text.needsYouBadge}`).join(". ")}
        {tasks.some((task) => task.state === "needs-you") && tasks.some((task) => task.state === "done") ? ". " : ""}
        {tasks.filter((task) => task.state === "done").map((task) => `${task.title}: ${text.done}`).join(". ")}
      </span>
    </div>
  );
}
