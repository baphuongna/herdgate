/* Adapted from Affect UI (components/agent-issue-stack-clean), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

/*
 * Agent Issue Stack (clean style) — one issue at a time. In the stack the cards behind peek
 * out like toasts; in the cycle the next issue waits as a strip above and opens into the card
 * while the open one folds into the strip below. Click, swipe, arrows or the buttons move on.
 * Self-contained: the stylesheet is hoisted by React from the <style> tag below (one file, no deps).
 */

export type IssuePriority = "urgent" | "high" | "medium" | "low";
export type IssueRefKind = "pr" | "merged" | "branch";
export type IssueRef = { kind: IssueRefKind; label: string };
export type IssueDiff = { add: number; del: number };
export type IssueOwner = { kind?: string; id: string; name: string; color?: string; working?: boolean };

export type AgentIssue = {
  id: string;
  ref?: IssueRef;
  icon?: ReactNode;
  color?: string;
  time?: string;
  title: string;
  text?: string;
  priority?: IssuePriority;
  users?: number;
  diff?: IssueDiff;
  owner?: IssueOwner;
};

export type AgentIssueStackVariant = "stack" | "cycle";

export type AgentIssueStackProps = {
  /** The issues, in the order they come up. */
  issues: AgentIssue[];
  /** Stack — the cards behind peek out; cycle — strips above and below the open card. */
  variant?: AgentIssueStackVariant;
  /** Goes on by itself; hover, focus, a hidden tab and reduced motion pause it. */
  autoPlay?: boolean;
  /** How long each issue stays in front, in ms — never under 1200. */
  interval?: number;
  /** The name screen readers give the carousel. */
  label?: string;
  /** The issue in front changed — by itself or by the user. */
  onChange?: (issue: AgentIssue, index: number) => void;
  className?: string;
};

const i = 164;
const a = 44;
const o = 10;
const s = 3;
const c = { above: -22, top: 0, open: 52, bottom: 224, below: 246 } as const;
const l = ["above", "top", "open", "bottom", "below"] as const;
type Slot = (typeof l)[number];

function slotFor(index: number, total: number): Slot {
  if (index === 0) return "open";
  if (index === 1) return "top";
  if (total >= 4 && index === total - 1) return "bottom";
  if (total >= 3 && index === (total >= 4 ? total - 2 : total - 1)) return "below";
  return "above";
}

const PRIORITIES = {
  urgent: { label: "Urgent", level: 4 },
  high: { label: "High", level: 3 },
  medium: { label: "Medium", level: 2 },
  low: { label: "Low", level: 1 },
} as const;

const formatNumber = (value: number) =>
  new Intl.NumberFormat("en", {
    notation: value >= 1e5 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(Math.max(0, Math.round(value)));

const PIXEL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

function pixelMatrix(id: string): boolean[] {
  let seed = 0;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  for (let round = 0; round < 64; round++) {
    const n = (seed >> (round % 26)) & 63;
    const cells = [0, 1, 2].flatMap((row) => {
      const bit = (n >> (row * 2)) & 1;
      return [bit, (n >> (row * 2 + 1)) & 1, bit];
    });
    if (cells.filter(Boolean).length >= 5) return cells.map(Boolean);
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1].map(Boolean);
}

function useAutoPlay(enabled: boolean, interval: number, advance: () => void, active: number) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => setReduced(media.matches);
    const onVisibility = () => setHidden(document.hidden);
    onMotion();
    onVisibility();
    media.addEventListener("change", onMotion);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      media.removeEventListener("change", onMotion);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const paused = !enabled || hovered || focused || hidden || reduced;
  const advanceRef = useRef(advance);
  useEffect(() => {
    advanceRef.current = advance;
  }, [advance]);

  useEffect(() => {
    if (paused) return;
    const id = window.setTimeout(() => advanceRef.current(), Math.max(1200, Number.isFinite(interval) ? interval : 3200));
    return () => window.clearTimeout(id);
  }, [paused, active, interval]);

  return {
    paused,
    hoverProps: {
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType === "mouse") setHovered(true);
      },
      onPointerLeave: () => setHovered(false),
    },
    focusProps: {
      onFocus: () => setFocused(true),
      onBlur: (event: FocusEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      },
    },
  };
}

function PixelMark({ owner }: { owner: IssueOwner }) {
  const cells = pixelMatrix(owner.id);
  return (
    <span
      className="ui-aisc__mark"
      data-working={owner.working ? "" : undefined}
      style={owner.color ? ({ "--ui-aisc-agent": owner.color } as CSSProperties) : undefined}
      aria-hidden="true"
    >
      {cells.map((on, index) => (
        <i key={index} data-on={on ? "" : undefined} style={{ animationDelay: `${PIXEL_DELAYS[index]}ms` }} />
      ))}
    </span>
  );
}

function PriorityBars({ level }: { level: number }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className={level >= 4 ? "ui-aisc__urgent" : undefined}>
      {[0, 1, 2].map((bar) => (
        <rect key={bar} x={1.5 + bar * 4} y={9 - bar * 3} width="3" height={4 + bar * 3} rx="0.9" fill="currentColor" opacity={bar < level ? 1 : 0.3} />
      ))}
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="7.5" r="3.5" />
      <path d="M5.5 19.2c.4-3.3 3.1-5.7 6.5-5.7s6.1 2.4 6.5 5.7c.1.7-.5 1.3-1.2 1.3H6.7c-.7 0-1.3-.6-1.2-1.3Z" />
      <circle cx="5.2" cy="9.3" r="2.4" opacity="0.7" />
      <circle cx="18.8" cy="9.3" r="2.4" opacity="0.7" />
      <path d="M1.6 17.4c.3-2.2 1.9-3.8 4-4-1.2 1.2-2 2.8-2.2 4.6l-.1.9H2.7c-.7 0-1.2-.7-1.1-1.5ZM22.4 17.4c-.3-2.2-1.9-3.8-4-4 1.2 1.2 2 2.8 2.2 4.6l.1.9h.6c.7 0 1.2-.7 1.1-1.5Z" opacity="0.7" />
    </svg>
  );
}

function PrevIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function NextIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function RefIcon({ kind }: { kind: IssueRefKind }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === "pr" ? (
        <>
          <circle cx="6" cy="5.5" r="2.5" />
          <circle cx="6" cy="18.5" r="2.5" />
          <circle cx="18" cy="18.5" r="2.5" />
          <path d="M6 8v8M18 16V9.5a3 3 0 0 0-3-3h-4" />
          <path d="M13 4l-2.5 2.5L13 9" />
        </>
      ) : kind === "merged" ? (
        <>
          <circle cx="6" cy="5.5" r="2.5" />
          <circle cx="6" cy="18.5" r="2.5" />
          <circle cx="18" cy="12" r="2.5" />
          <path d="M6 8v8M6 8c0 2.5 2 4 4.5 4h5" />
        </>
      ) : (
        <>
          <circle cx="6" cy="18.5" r="2.5" />
          <circle cx="18" cy="5.5" r="2.5" />
          <circle cx="6" cy="5.5" r="2.5" />
          <path d="M6 8v8M18 8c0 5-6 4.5-11 9" />
        </>
      )}
    </svg>
  );
}

const REF_LABELS: Record<IssueRefKind, string> = { pr: "Pull request", merged: "Merged", branch: "Branch" };

function RefBadge({ issue }: { issue: AgentIssue }) {
  const ref = issue.ref;
  if (!ref?.label?.trim()) return null;
  const kind = (ref.kind in REF_LABELS ? ref.kind : "branch") as IssueRefKind;
  return (
    <span className="ui-aisc__ref" title={`${REF_LABELS[kind]} ${ref.label}`}>
      <RefIcon kind={kind} />
      <span dir="auto">{ref.label.trim()}</span>
    </span>
  );
}

function DefaultIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
    </svg>
  );
}

const validColor = (value?: string): boolean => !!value && (typeof CSS === "undefined" || CSS.supports("color", value));

function Tile({ issue, small }: { issue: AgentIssue; small?: boolean }) {
  return (
    <span
      className="ui-aisc__tile"
      data-small={small ? "" : undefined}
      data-plain={issue.icon ? undefined : ""}
      style={validColor(issue.color) ? ({ "--ui-aisc-tint": issue.color } as CSSProperties) : undefined}
    >
      {issue.icon ?? <DefaultIcon />}
    </span>
  );
}

function IssueBody({ issue, id }: { issue: AgentIssue; id: string }) {
  const priority = PRIORITIES[issue.priority ?? "medium"] ?? PRIORITIES.medium;
  const owner = issue.owner;
  const ownerName = owner ? owner.name.trim() || "Agent" : "";
  return (
    <>
      <div className="ui-aisc__head">
        <Tile issue={issue} />
        <RefBadge issue={issue} />
        {issue.time ? <span className="ui-aisc__time" dir="auto">{issue.time}</span> : null}
      </div>
      <p className="ui-aisc__title" id={id} dir="auto">{issue.title.trim() || "Untitled issue"}</p>
      {issue.text ? <p className="ui-aisc__text" dir="auto">{issue.text}</p> : null}
      <div className="ui-aisc__foot">
        <span className="ui-aisc__prio" data-priority={issue.priority ?? "medium"}>
          <PriorityBars level={priority.level} />{priority.label}
        </span>
        {issue.users !== undefined && Number.isFinite(issue.users) ? (
          <span className="ui-aisc__users" title={`${formatNumber(issue.users)} ${issue.users === 1 ? "user" : "users"} affected`}>
            <UsersIcon />{formatNumber(issue.users)}
          </span>
        ) : null}
        {issue.diff && Number.isFinite(issue.diff.add) && Number.isFinite(issue.diff.del) ? (
          <span className="ui-aisc__diff" title={`${formatNumber(issue.diff.add)} lines added, ${formatNumber(issue.diff.del)} removed`}>
            <b>+{formatNumber(issue.diff.add)}</b><i>−{formatNumber(issue.diff.del)}</i>
          </span>
        ) : null}
        {owner ? (
          <span className="ui-aisc__who" title={ownerName}>
            <span dir="auto">{owner.working ? `${ownerName} is on it` : ownerName}</span>
            <PixelMark owner={owner} />
          </span>
        ) : null}
      </div>
    </>
  );
}

export function AgentIssueStack({
  issues,
  variant = "stack",
  autoPlay = true,
  interval = 3200,
  label = "Issues",
  onChange,
  className,
}: AgentIssueStackProps) {
  const uid = useId();
  const total = issues.length;
  const [index, setIndex] = useState(0);
  const active = total ? Math.min(index, total - 1) : 0;
  const cycling = variant === "cycle";
  const [leaving, setLeaving] = useState<string | null>(null);
  const leaveTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(leaveTimer.current), []);

  // Two frames without a snap flag let the moved cards take their new positions before
  // transitions are switched back on.
  const [direction, setDirection] = useState(1);
  const [snapping, setSnapping] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    if (!snapping.size) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setSnapping(new Set()));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [snapping]);

  // Duplicate ids still need distinct React keys.
  const keys = (() => {
    const seen = new Map<string, number>();
    return issues.map((issue) => {
      const count = seen.get(issue.id) ?? 0;
      seen.set(issue.id, count + 1);
      return count ? `${issue.id}~${count}` : issue.id;
    });
  })();
  const keyAt = (position: number) => keys[position];

  const go = (target: number, direction: number) => {
    if (total < 2) return;
    const next = ((target % total) + total) % total;
    if (next === active) return;
    if (cycling) {
      const moved = new Set<string>();
      issues.forEach((_, position) => {
        const from = l.indexOf(slotFor((position - active + total) % total, total));
        const to = l.indexOf(slotFor((position - next + total) % total, total));
        if ((direction === 1 && to < from) || (direction === -1 && to > from)) moved.add(keyAt(position));
      });
      setDirection(direction);
      setSnapping(moved);
    } else if (direction === 1) {
      setLeaving(keyAt(active));
      window.clearTimeout(leaveTimer.current);
      leaveTimer.current = window.setTimeout(() => setLeaving(null), 280);
    } else {
      setLeaving(null);
    }
    setIndex(next);
    onChange?.(issues[next], next);
  };

  const nextIssue = () => go(active + 1, 1);
  const prevIssue = () => go(active - 1, -1);
  const auto = useAutoPlay(autoPlay && total > 1, interval, nextIssue, active);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      nextIssue();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      prevIssue();
    } else if (event.key === "Home") {
      event.preventDefault();
      go(0, -1);
    } else if (event.key === "End") {
      event.preventDefault();
      go(total - 1, 1);
    }
  };

  const pointerStart = useRef<{ x: number; y: number; id: number } | null>(null);
  const [drag, setDrag] = useState(0);
  const dragging = useRef(false);

  const onPointerDown = (event: PointerEvent) => {
    if (event.button === 0) {
      pointerStart.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
      dragging.current = false;
    }
  };
  const onPointerMove = (event: PointerEvent) => {
    const start = pointerStart.current;
    if (!start || start.id !== event.pointerId) return;
    const delta = event.clientX - start.x;
    if (!dragging.current && Math.abs(delta) > 6 && Math.abs(delta) > Math.abs(event.clientY - start.y)) {
      dragging.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (dragging.current) setDrag(delta);
  };
  const onPointerUp = () => {
    const delta = drag;
    pointerStart.current = null;
    setDrag(0);
    if (dragging.current) {
      if (delta < -60) nextIssue();
      else if (delta > 60) prevIssue();
    }
  };

  const behind = Math.min(s, Math.max(0, total - 1));

  return (
    <div className={["ui-aisc", className].filter(Boolean).join(" ")} data-variant={cycling ? "cycle" : "stack"} {...auto.hoverProps}>
      <style href="ui-agent-issue-stack-clean" precedence="default">{css}</style>
      <div
        className="ui-aisc__stack"
        role="region"
        aria-roledescription="carousel"
        aria-label={label}
        tabIndex={0}
        data-empty={total === 0 ? "" : undefined}
        onKeyDown={onKeyDown}
        {...auto.focusProps}
        style={
          {
            "--ui-aisc-behind": behind,
            height: cycling && total ? (total === 1 ? i : total >= 4 ? c.bottom + a : c.open + i) : undefined,
          } as CSSProperties
        }
      >
        {total === 0 ? (
          <p className="ui-aisc__empty">No open issues</p>
        ) : (
          issues.map((issue, position) => {
            const rel = (position - active + total) % total;
            const title = issue.title.trim() || "Untitled issue";
            const body = <IssueBody issue={issue} id={`${uid}-${position}`} />;
            const slideProps = {
              role: "group" as const,
              "aria-roledescription": "slide",
              "aria-label": `${position + 1} of ${total}: ${title}`,
              "aria-hidden": rel !== 0,
            };
            if (cycling) {
              const snap = snapping.has(keys[position]);
              const slot: Slot = snap ? (direction === 1 ? "above" : "below") : slotFor(rel, total);
              const edge = slot === "top" || slot === "bottom";
              return (
                <article
                  key={keys[position]}
                  className="ui-aisc__card"
                  data-slot={slot}
                  data-snap={snap ? "" : undefined}
                  {...slideProps}
                  style={{ top: total === 1 ? 0 : c[slot], zIndex: slot === "open" ? 3 : edge ? 2 : 1 }}
                  onClick={() => {
                    if (slot === "top") nextIssue();
                    else if (slot === "bottom") prevIssue();
                  }}
                >
                  <div className="ui-aisc__strip">
                    <Tile issue={issue} small />
                    <span className="ui-aisc__name" dir="auto">{issue.title.trim() || "Untitled issue"}</span>
                    <RefBadge issue={issue} />
                  </div>
                  <div className="ui-aisc__full">{body}</div>
                </article>
              );
            }
            const isLeaving = leaving === keys[position];
            return (
              <article
                key={keys[position]}
                className="ui-aisc__card"
                data-pos={Math.min(rel, 4)}
                data-leave={isLeaving ? "" : undefined}
                data-drag={rel === 0 && drag ? "" : undefined}
                {...slideProps}
                style={
                  {
                    "--ui-aisc-pos": Math.min(rel, s),
                    "--ui-aisc-drag": rel === 0 ? `${drag}px` : "0px",
                    zIndex: isLeaving ? total + 1 : total - rel,
                  } as CSSProperties
                }
                onPointerDown={rel === 0 ? onPointerDown : undefined}
                onPointerMove={rel === 0 ? onPointerMove : undefined}
                onPointerUp={rel === 0 ? onPointerUp : undefined}
                onPointerCancel={rel === 0 ? onPointerUp : undefined}
                onClick={() => {
                  if (!dragging.current) {
                    if (rel === 0) nextIssue();
                    else go(position, -1);
                  }
                }}
              >
                <div className="ui-aisc__full">{body}</div>
              </article>
            );
          })
        )}
      </div>
      {!cycling && total > 1 ? (
        <div className="ui-aisc__nav">
          <button type="button" className="ui-aisc__btn" aria-label="Previous issue" onClick={prevIssue}>
            <PrevIcon />
          </button>
          <span className="ui-aisc__count" aria-live={auto.paused ? "polite" : "off"}>{active + 1} / {total}</span>
          <button type="button" className="ui-aisc__btn" aria-label="Next issue" onClick={nextIssue}>
            <NextIcon />
          </button>
        </div>
      ) : null}
      {cycling ? (
        <span className="ui-aisc__sr" aria-live={auto.paused ? "polite" : "off"}>
          {total ? `${active + 1} of ${total}: ${issues[active].title}` : ""}
        </span>
      ) : null}
    </div>
  );
}

export default AgentIssueStack;

/* The original stylesheet, inlined so the component stays a single file. */
const css = `.ui-aisc{--ui-aisc-card: var(--aui-surface, #ffffff);--ui-aisc-strong: var(--aui-ink, #000000);--ui-aisc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88));--ui-aisc-text: var(--aui-muted, rgba(0, 0, 0, 0.61));--ui-aisc-muted: rgba(0, 0, 0, 0.45);--ui-aisc-line: var(--aui-border, rgba(0, 0, 0, 0.06));--ui-aisc-agent: rgba(0, 96, 226, 0.78);--ui-aisc-tint-alpha: 12%;--ui-aisc-focus: rgba(0, 96, 226, 0.7);--ui-aisc-urgent: #e5533d;--ui-aisc-bars: rgba(0, 0, 0, 0.62);--ui-aisc-shadow: 0 0 0 0.5px var(--aui-border, rgba(0, 0, 0, 0.06)), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);--ui-aisc-shadow-front: 0 0 0 0.5px rgba(0, 0, 0, 0.07), 0 10px 28px -12px rgba(0, 0, 0, 0.16), 0 1px 2px 0 rgba(0, 0, 0, 0.05);--ui-aisc-ease: cubic-bezier(0.32, 0.72, 0, 1);--ui-aisc-morph: 640ms;box-sizing: border-box;display: grid;justify-items: center;gap: 14px;width: 100%;font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);font-size: 13px;line-height: 20px;letter-spacing: -0.15px;color: var(--ui-aisc-text);text-align: left;-webkit-font-smoothing: antialiased}.ui-aisc *, .ui-aisc *::before, .ui-aisc *::after{box-sizing: border-box}:where(.ui-aisc) p{margin: 0}:where(.ui-aisc) button{margin: 0;padding: 0;border: 0;background: none;font: inherit;color: inherit;cursor: pointer;-webkit-tap-highlight-color: transparent}.ui-aisc__stack{position: relative;width: 100%;max-width: 360px;border-radius: calc(var(--aui-radius-lg, 10px) + 6px);outline: none;container-type: inline-size}.ui-aisc__stack:focus-visible{outline: 2px solid var(--ui-aisc-focus);outline-offset: 2px}.ui-aisc__empty{padding: 40px 0;color: var(--ui-aisc-muted);text-align: center}.ui-aisc__card{border-radius: calc(var(--aui-radius-lg, 10px) + 4px);background: var(--ui-aisc-card);box-shadow: var(--aui-shadow-card, var(--ui-aisc-shadow));user-select: none;-webkit-user-select: none}.ui-aisc__full{display: flex;flex-direction: column;height: ${i}px;padding: 14px 16px 0}.ui-aisc__head{display: flex;align-items: center;gap: 8px;height: 24px;margin-bottom: 10px}.ui-aisc__tile{--ui-aisc-tint: rgba(0, 0, 0, 0.45);display: grid;flex: none;place-items: center;width: 24px;height: 24px;border-radius: 7px;background: color-mix(in srgb, var(--ui-aisc-tint) var(--ui-aisc-tint-alpha), transparent)}.ui-aisc__tile > svg{width: 14px;height: 14px}.ui-aisc__tile[data-plain]{color: var(--ui-aisc-muted)}.ui-aisc__tile[data-small]{width: 26px;height: 26px}.ui-aisc__tile[data-small] > svg{width: 15px;height: 15px}.ui-aisc__ref{display: inline-flex;flex: 0 1 auto;align-items: center;gap: 4px;min-width: 0;color: var(--ui-aisc-muted);font-size: 12px;line-height: 16px;font-weight: 500;font-variant-numeric: tabular-nums}.ui-aisc__ref > svg{flex: none}.ui-aisc__ref > span{min-width: 0;overflow: hidden;white-space: nowrap;text-overflow: ellipsis}.ui-aisc__strip .ui-aisc__ref{flex: 0 1 auto;max-width: 42%}@container (max-width: 320px){.ui-aisc__strip .ui-aisc__ref{display: none}}.ui-aisc__time{flex: 1 1 auto;min-width: 0;overflow: hidden;color: var(--ui-aisc-muted);font-size: 12px;line-height: 16px;white-space: nowrap;text-overflow: ellipsis;text-align: right}.ui-aisc__title{min-width: 0;overflow: hidden;color: var(--ui-aisc-strong);font-size: 14px;font-weight: 500;line-height: 20px;white-space: nowrap;text-overflow: ellipsis}.ui-aisc__text{display: -webkit-box;margin-top: 4px;overflow: hidden;color: var(--ui-aisc-text);-webkit-box-orient: vertical;-webkit-line-clamp: 2;overflow-wrap: anywhere}.ui-aisc__foot{display: flex;flex: none;align-items: center;gap: 10px;height: 20px;min-width: 0;margin: auto 0 14px;font-size: 12px;line-height: 16px;font-variant-numeric: tabular-nums}.ui-aisc__diff{display: inline-flex;flex: none;gap: 6px;color: var(--ui-aisc-text)}.ui-aisc__diff > b, .ui-aisc__diff > i{font-style: normal;font-weight: 400}.ui-aisc__prio{display: inline-flex;flex: none;align-items: center;gap: 6px;color: var(--ui-aisc-text)}.ui-aisc__prio > svg{flex: none;color: var(--ui-aisc-bars)}.ui-aisc__prio > svg.ui-aisc__urgent{color: var(--ui-aisc-urgent)}.ui-aisc__users{display: inline-flex;flex: none;align-items: center;gap: 4px;color: var(--ui-aisc-text)}.ui-aisc__users > svg{color: var(--ui-aisc-muted)}.ui-aisc__who{display: flex;flex: 1 1 auto;align-items: center;justify-content: flex-end;gap: 6px;min-width: 0;color: var(--ui-aisc-muted)}.ui-aisc__who > span{min-width: 0;overflow: hidden;white-space: nowrap;text-overflow: ellipsis}.ui-aisc__mark{display: grid;flex: none;grid-template-columns: repeat(3, 3px);grid-auto-rows: 3px;gap: 1.5px;place-content: center;width: 16px;height: 16px}.ui-aisc__mark > i{border-radius: 0.75px;background: var(--ui-aisc-agent);opacity: 0}.ui-aisc__mark > i[data-on]{opacity: 1}.ui-aisc__mark[data-working] > i[data-on]{animation: ui-aisc-pixel 1.2s ease-in-out infinite both}.ui-aisc__mark[data-working] > i:not([data-on]){opacity: 0.16}.ui-aisc[data-variant="stack"] .ui-aisc__stack{display: grid;grid-template-columns: minmax(0, 1fr);padding-top: calc(var(--ui-aisc-behind, 0) * ${o}px);touch-action: pan-y}.ui-aisc[data-variant="stack"] .ui-aisc__card{grid-area: 1 / 1;min-width: 0;cursor: pointer;transform-origin: 50% 0;transform: translate(var(--ui-aisc-drag, 0px), calc(var(--ui-aisc-pos) * -${o}px)) scale(calc(1 - var(--ui-aisc-pos) * 0.05));transition: transform 420ms var(--ui-aisc-ease), opacity 320ms ease, box-shadow 320ms ease}.ui-aisc[data-variant="stack"] .ui-aisc__card[data-pos="0"]{box-shadow: var(--ui-aisc-shadow-front)}.ui-aisc[data-variant="stack"] .ui-aisc__full{transition: opacity 240ms ease}.ui-aisc[data-variant="stack"] .ui-aisc__card:not([data-pos="0"]) .ui-aisc__full{opacity: 0}.ui-aisc__card[data-pos="1"]{opacity: 0.85}.ui-aisc__card[data-pos="2"]{opacity: 0.6}.ui-aisc__card[data-pos="3"]{opacity: 0.35}.ui-aisc__card[data-pos="4"]{opacity: 0;pointer-events: none}.ui-aisc[data-variant="stack"] .ui-aisc__card[data-drag]{transition: opacity 320ms ease}.ui-aisc[data-variant="stack"] .ui-aisc__card[data-leave]{opacity: 0;transform: translateY(28px) scale(0.96);transition: transform 280ms var(--ui-aisc-ease), opacity 220ms ease}.ui-aisc[data-variant="stack"] .ui-aisc__card[data-leave] .ui-aisc__full{opacity: 1}.ui-aisc__nav{display: flex;align-items: center;gap: 8px}.ui-aisc__btn{display: grid;place-items: center;width: 28px;height: 28px;border-radius: 6px;background: var(--ui-aisc-card);box-shadow: var(--aui-shadow-card, var(--ui-aisc-shadow));color: var(--ui-aisc-text);transition: color 140ms ease}.ui-aisc__btn:hover{color: var(--ui-aisc-ink)}.ui-aisc__btn:focus-visible{outline: 2px solid var(--ui-aisc-focus);outline-offset: 2px}.ui-aisc__count{min-width: 44px;color: var(--ui-aisc-muted);font-size: 12px;line-height: 16px;text-align: center;font-variant-numeric: tabular-nums}.ui-aisc[data-variant="cycle"] .ui-aisc__stack{height: ${c.bottom+a}px}.ui-aisc[data-variant="cycle"] .ui-aisc__stack[data-empty]{height: auto}.ui-aisc[data-variant="cycle"] .ui-aisc__card{position: absolute;left: 14px;right: 14px;height: ${a}px;overflow: hidden;border-radius: calc(var(--aui-radius-lg, 10px) + 1px);transition: top var(--ui-aisc-morph) var(--ui-aisc-ease), left var(--ui-aisc-morph) var(--ui-aisc-ease), right var(--ui-aisc-morph) var(--ui-aisc-ease), height var(--ui-aisc-morph) var(--ui-aisc-ease), border-radius var(--ui-aisc-morph) var(--ui-aisc-ease), box-shadow var(--ui-aisc-morph) ease, opacity 360ms ease}.ui-aisc[data-variant="cycle"] .ui-aisc__card[data-slot="open"]{left: 0;right: 0;height: ${i}px;border-radius: calc(var(--aui-radius-lg, 10px) + 4px);box-shadow: var(--ui-aisc-shadow-front)}.ui-aisc__card:is([data-slot="top"], [data-slot="bottom"]){cursor: pointer}.ui-aisc[data-variant="cycle"] .ui-aisc__card:is([data-slot="above"], [data-slot="below"]){left: 24px;right: 24px;opacity: 0;pointer-events: none}.ui-aisc[data-variant="cycle"] .ui-aisc__card[data-snap]{transition: none}.ui-aisc__strip{position: absolute;inset: 0 0 auto;display: flex;align-items: center;gap: 8px;height: ${a}px;padding: 0 12px 0 9px;transition: opacity 260ms ease 240ms, filter 260ms ease 240ms}.ui-aisc__name{flex: 1 1 auto;min-width: 0;overflow: hidden;color: var(--ui-aisc-ink);font-size: 12px;font-weight: 500;line-height: 16px;white-space: nowrap;text-overflow: ellipsis}.ui-aisc[data-variant="cycle"] .ui-aisc__full{position: absolute;top: 0;left: 50%;width: 100cqw;opacity: 0;filter: blur(6px);transform: translate(-50%, 6px);transition: opacity 200ms ease, filter 200ms ease, transform 200ms ease;pointer-events: none}.ui-aisc__card[data-slot="open"] .ui-aisc__strip{opacity: 0;filter: blur(4px);transition-duration: 160ms;transition-delay: 0ms}.ui-aisc[data-variant="cycle"] .ui-aisc__card[data-slot="open"] .ui-aisc__full{opacity: 1;filter: blur(0);transform: translate(-50%, 0);transition: opacity 380ms ease 180ms, filter 380ms ease 180ms, transform 480ms var(--ui-aisc-ease) 180ms;pointer-events: auto}.ui-aisc__sr{position: absolute;width: 1px;height: 1px;overflow: hidden;clip-path: inset(50%);white-space: nowrap}@keyframes ui-aisc-pixel{0%, 100%{opacity: 1}50%{opacity: 0.2}}@media (prefers-reduced-motion: reduce){.ui-aisc *, .ui-aisc *::before, .ui-aisc *::after{animation: none !important;transition: none !important}}:where(.dark, [data-theme="dark"]) .ui-aisc{--ui-aisc-card: var(--aui-surface, #1c1c1e);--ui-aisc-strong: var(--aui-ink, #ffffff);--ui-aisc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9));--ui-aisc-text: var(--aui-muted, rgba(255, 255, 255, 0.62));--ui-aisc-muted: rgba(255, 255, 255, 0.45);--ui-aisc-line: var(--aui-border, rgba(255, 255, 255, 0.08));--ui-aisc-agent: rgba(77, 141, 255, 0.85);--ui-aisc-tint-alpha: 20%;--ui-aisc-focus: rgba(77, 141, 255, 0.8);--ui-aisc-urgent: #ff6a4d;--ui-aisc-bars: rgba(255, 255, 255, 0.7);--ui-aisc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);--ui-aisc-shadow-front: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 10px 28px -12px rgba(0, 0, 0, 0.7)}`;
