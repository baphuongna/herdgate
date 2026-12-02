/* Adapted from Affect UI (components/agent-plan-clean), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

/*
 * Agent Plan (clean style) — an editable plan the user reviews before an agent runs it,
 * then watches as it executes: spinners, per-step timings, a failed step with retry, and a
 * status line that closes the run. Editing, reordering and removal only happen in draft.
 * The stylesheet is hoisted from the <style> tag in the root (one self-contained file).
 */

export type PlanStepStatus = "pending" | "active" | "done" | "failed" | "skipped";
export type PlanStatus = "draft" | "running" | "done";

export type PlanStep = {
  id: string;
  title: string;
  detail?: string;
  tool?: string;
  status?: PlanStepStatus;
  /** Duration in milliseconds. Measured from "active" when left out. */
  duration?: number;
  error?: string;
};

export type AgentPlanProps = {
  /** Controlled steps — pair with onChange. */
  steps?: PlanStep[];
  /** Initial steps when uncontrolled; edits stay inside the component. */
  defaultSteps?: PlanStep[];
  status?: PlanStatus;
  onChange?: (steps: PlanStep[]) => void;
  /** "Run plan" pressed with the final order. Also powers "Run again" when done. */
  onRun?: (steps: PlanStep[]) => void;
  onCancel?: () => void;
  onRetry?: (stepId: string) => void;
  title?: string;
  estimate?: string;
  className?: string;
};

let uid = 0;
const newId = () => `step-${Date.now().toString(36)}-${(uid++).toString(36)}`;
const SPOKES = Array.from({ length: 8 }, (_, i) => i);

function move<T>(list: T[], from: number, to: number) {
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

const reducedMotion = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches;

function translateY(element: HTMLElement) {
  const transform = getComputedStyle(element).transform;
  if (!transform || transform === "none") return 0;
  try {
    return new DOMMatrixReadOnly(transform).m42;
  } catch {
    return 0;
  }
}

const finite = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;
const pad = (value: number) => String(value).padStart(2, "0");

function hms(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${pad(seconds % 60)}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${pad(minutes % 60)}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}
function formatMs(value: unknown) {
  const seconds = Math.max(0, finite(value) ?? 0) / 1000;
  return seconds < 10
    ? `${seconds.toFixed(1)}s`
    : seconds < 60
      ? `${Math.round(seconds)}s`
      : hms(Math.round(seconds));
}
function formatWholeMs(value: unknown) {
  const seconds = Math.max(1, Math.round((finite(value) ?? 0) / 1000));
  return seconds < 60 ? `${seconds}s` : hms(seconds);
}

const number = new Intl.NumberFormat("en");

/* One shared 100ms ticker drives every running timer on the page. */
const ticker = { subs: new Set<() => void>(), id: 0 as number };
function useClock(enabled: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const update = () => setNow(Date.now());
    update();
    ticker.subs.add(update);
    ticker.id ||= window.setInterval(() => ticker.subs.forEach((sub) => sub()), 100);
    return () => {
      ticker.subs.delete(update);
      if (!ticker.subs.size) {
        window.clearInterval(ticker.id);
        ticker.id = 0;
      }
    };
  }, [enabled]);
  return now;
}

function Time({ since, whole }: { since?: number; whole?: boolean }) {
  const now = useClock(since !== undefined);
  const elapsed = since === undefined ? 0 : now - since;
  return <>{whole ? formatWholeMs(elapsed) : formatMs(elapsed)}</>;
}

const stepLabels: Record<PlanStepStatus, string> = {
  pending: "Pending",
  active: "In progress",
  done: "Done",
  failed: "Failed",
  skipped: "Skipped",
};

function Spinner() {
  return (
    <svg className="ui-plc__spinner" viewBox="0 0 16 16">
      {SPOKES.map((i) => (
        <line
          key={i}
          x1="8"
          y1="1.75"
          x2="8"
          y2="4.75"
          transform={`rotate(${i * 45} 8 8)`}
          style={{ animationDelay: `${(i - 8) * 100}ms` }}
        />
      ))}
    </svg>
  );
}

type TimingState = {
  startedAt: number | null;
  elapsed: number | null;
  measured: ReadonlyMap<string, number>;
  activeSince: ReadonlyMap<string, number>;
  entered: ReadonlySet<string>;
  announcement: string;
};

const EMPTY_TIMING: TimingState = {
  startedAt: null,
  elapsed: null,
  measured: new Map(),
  activeSince: new Map(),
  entered: new Set(),
  announcement: "",
};

/* Timings and announcements live in a tiny external store: effects write to it, renders
 * read an immutable snapshot, and nothing calls setState from an effect or a ref in render. */
function createTimingStore() {
  let startedAt: number | null = null;
  let elapsed: number | null = null;
  let announcement = "";
  const measured = new Map<string, number>();
  const activeSince = new Map<string, number>();
  const entered = new Set<string>();
  let snapshot = EMPTY_TIMING;
  const listeners = new Set<() => void>();

  const publish = () => {
    snapshot = {
      startedAt,
      elapsed,
      measured: new Map(measured),
      activeSince: new Map(activeSince),
      entered: new Set(entered),
      announcement,
    };
    listeners.forEach((listener) => listener());
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    getServerSnapshot: () => EMPTY_TIMING,
    setStartedAt(value: number | null) {
      if (startedAt !== value) {
        startedAt = value;
        publish();
      }
    },
    setElapsed(value: number | null) {
      if (elapsed !== value) {
        elapsed = value;
        publish();
      }
    },
    announce(message: string) {
      const next = announcement === message ? `${message} ` : message;
      if (announcement !== next) {
        announcement = next;
        publish();
      }
    },
    markActive(id: string, at: number) {
      if (!activeSince.has(id)) {
        activeSince.set(id, at);
        publish();
      }
    },
    finishActive(id: string, at: number, record: boolean) {
      const since = activeSince.get(id);
      if (since === undefined) return;
      if (record) measured.set(id, at - since);
      activeSince.delete(id);
      publish();
    },
    clearMeasured(id: string) {
      if (measured.delete(id)) publish();
    },
    addEntered(id: string) {
      if (!entered.has(id)) {
        entered.add(id);
        publish();
      }
    },
    deleteEntered(id: string) {
      if (entered.delete(id)) publish();
    },
  };
}

type TimingStore = ReturnType<typeof createTimingStore>;

type DragState = {
  id: string;
  pointer: number;
  ids: string[];
  from: number;
  to: number;
  startY: number;
  scale: number;
  dy: number;
  tops: number[];
  heights: number[];
};

export function AgentPlan({
  steps,
  defaultSteps = [],
  status = "draft",
  onChange,
  onRun,
  onCancel,
  onRetry,
  title,
  estimate,
  className,
}: AgentPlanProps) {
  const [internal, setInternal] = useState(defaultSteps);
  const list = steps ?? internal;
  const isDraft = status === "draft";
  const [timing] = useState<TimingStore>(createTimingStore);
  const tick = useSyncExternalStore(timing.subscribe, timing.getSnapshot, timing.getServerSnapshot);

  const listRef = useRef(list);
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  const editingRef = useRef(editing);

  const [adding, setAdding] = useState("");
  const [removing, setRemoving] = useState<string[]>([]);
  const [dragging, setDragging] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLInputElement>(null);
  const nodes = useRef(new Map<string, HTMLLIElement>());
  const tops = useRef(new Map<string, number>());
  const drag = useRef<DragState | null>(null);
  const focusNext = useRef<string | null>(null);
  const pendingTimers = useRef(new Set<number>());
  const previousStatus = useRef(new Map<string, PlanStepStatus>());
  const listId = useId();

  // Handlers always see the latest render's values without touching refs while rendering.
  useLayoutEffect(() => {
    listRef.current = list;
    editingRef.current = editing;
  });

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      pendingTimers.current.delete(id);
      fn();
    }, ms);
    pendingTimers.current.add(id);
  };

  useEffect(() => {
    const timerIds = pendingTimers.current;
    return () => timerIds.forEach((id) => window.clearTimeout(id));
  }, []);

  const commit = (next: PlanStep[]) => {
    if (steps === undefined) setInternal(next);
    onChange?.(next);
  };
  const announce = (message: string) => timing.announce(message);

  const idsKey = list.map((step) => step.id).join("\n");
  const idsKeyRef = useRef(idsKey);

  // FLIP: the dragged step and any prop-driven reorder glide from their old positions.
  useLayoutEffect(() => {
    const changed = idsKeyRef.current !== idsKey;
    idsKeyRef.current = idsKey;
    const nextTops = new Map<string, number>();
    const animate = changed && !reducedMotion();
    nodes.current.forEach((node, id) => {
      const top = node.offsetTop;
      nextTops.set(id, top);
      if (!changed) return;
      const old = tops.current.get(id);
      if (animate && old !== undefined && old !== top) {
        node.style.transition = "none";
        node.style.transform = `translateY(${old - top}px)`;
        node.getBoundingClientRect();
      }
      node.style.transition = "";
      node.style.transform = "";
    });
    tops.current = nextTops;
    if (focusNext.current) {
      const node = nodes.current.get(focusNext.current);
      focusNext.current = null;
      if (node && document.activeElement !== node) node.focus();
    }
  });

  const statusRef = useRef(status);
  useLayoutEffect(() => {
    const previous = statusRef.current;
    statusRef.current = status;
    const before = timing.getSnapshot();
    if (status === "running" && (before.startedAt === null || previous === "done")) {
      timing.setStartedAt(Date.now());
    }
    if (status === "draft") {
      timing.setStartedAt(null);
      timing.setElapsed(null);
    }
    if (status === "done") {
      const after = timing.getSnapshot();
      const total = listRef.current.reduce(
        (sum, step) => sum + (finite(step.duration) ?? after.measured.get(step.id) ?? 0),
        0,
      );
      timing.setElapsed(after.startedAt === null ? total : Date.now() - after.startedAt);
    }
  }, [status, timing]);

  // Track when each step became active so undated steps can report their own duration.
  useLayoutEffect(() => {
    const at = Date.now();
    list.forEach((step) => {
      const state = step.status ?? "pending";
      if (state === "active") timing.markActive(step.id, at);
      else timing.finishActive(step.id, at, state === "done");
      if (state === "pending") timing.clearMeasured(step.id);
    });
  });

  useEffect(() => {
    const notes: string[] = [];
    list.forEach((step, index) => {
      const state = step.status ?? "pending";
      const previous = previousStatus.current.get(step.id);
      if (!isDraft && previous !== undefined && previous !== state) {
        if (state === "done") notes.push(`Step ${index + 1} done: ${step.title}`);
        if (state === "failed")
          notes.push(`Step ${index + 1} failed: ${step.title}${step.error ? `. ${step.error}` : ""}`);
        if (state === "skipped") notes.push(`Step ${index + 1} skipped`);
      }
      previousStatus.current.set(step.id, state);
    });
    if (notes.length) timing.announce(notes.join(". "));
  });

  useEffect(() => {
    if (status === "running") timing.announce("Running plan");
    if (status === "done" && tick.elapsed !== null)
      timing.announce(`Plan done in ${formatWholeMs(tick.elapsed)}`);
  }, [status, tick.elapsed, timing]);

  useEffect(() => {
    if (!isDraft) queueMicrotask(() => {
      setEditing(null);
      setAdding("");
    });
  }, [isDraft]);

  const focusStep = (id?: string) => {
    if (id) nodes.current.get(id)?.focus();
    else addRef.current?.focus();
  };

  const moveStep = (id: string, delta: number) => {
    const current = listRef.current;
    const from = current.findIndex((step) => step.id === id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= current.length) return;
    focusNext.current = id;
    commit(move(current, from, to));
    announce(`Moved “${current[from].title}” to position ${to + 1} of ${current.length}`);
  };

  const removeStep = (id: string) => {
    if (!isDraft || removing.includes(id)) return;
    const current = listRef.current;
    const index = current.findIndex((step) => step.id === id);
    if (index < 0) return;
    const node = nodes.current.get(id);
    if (node?.contains(document.activeElement)) {
      focusStep((current[index + 1] ?? current[index - 1])?.id);
    }
    announce(`Removed “${current[index].title}”`);
    if (!node || reducedMotion()) {
      commit(current.filter((step) => step.id !== id));
      return;
    }
    node.style.height = `${node.offsetHeight}px`;
    node.getBoundingClientRect();
    setRemoving((prev) => [...prev, id]);
    later(() => {
      node.style.height = "";
      setRemoving((prev) => prev.filter((key) => key !== id));
      commit(listRef.current.filter((step) => step.id !== id));
    }, 260);
  };

  const startRename = (id: string) => {
    if (!isDraft) return;
    const step = listRef.current.find((item) => item.id === id);
    if (step) setEditing({ id, value: step.title });
  };

  const finishRename = (save: boolean, refocus = false) => {
    const draft = editingRef.current;
    if (!draft) return;
    editingRef.current = null;
    setEditing(null);
    if (refocus) focusNext.current = draft.id;
    const value = draft.value.trim();
    const step = listRef.current.find((item) => item.id === draft.id);
    if (save && step && value && value !== step.title) {
      commit(listRef.current.map((item) => (item.id === draft.id ? { ...item, title: value } : item)));
      announce(`Renamed to “${value}”`);
    }
  };

  const addStep = () => {
    const value = adding.trim();
    if (!value) return;
    const id = newId();
    timing.addEntered(id);
    commit([...listRef.current, { id, title: value }]);
    setAdding("");
    announce(`Added “${value}” as step ${listRef.current.length + 1}`);
  };

  const stepKeyDown = (event: ReactKeyboardEvent<HTMLLIElement>, id: string) => {
    if (!isDraft || event.target !== event.currentTarget) return;
    const current = listRef.current;
    const index = current.findIndex((step) => step.id === id);
    if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      moveStep(id, event.key === "ArrowUp" ? -1 : 1);
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const next = current[index + (event.key === "ArrowUp" ? -1 : 1)];
      if (next) focusStep(next.id);
      else if (event.key === "ArrowDown") addRef.current?.focus();
    } else if (event.key === "Enter" || event.key === "F2") {
      event.preventDefault();
      startRename(id);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      removeStep(id);
    }
  };

  const onGripDown = (event: ReactPointerEvent<HTMLSpanElement>, id: string) => {
    if (!isDraft || event.button !== 0 || editingRef.current || removing.length) return;
    const current = listRef.current;
    const ids = current.map((step) => step.id);
    const elements = ids.map((key) => nodes.current.get(key));
    if (elements.some((node) => !node)) return;
    const items = elements as HTMLLIElement[];
    const from = ids.indexOf(id);
    const active = items[from];
    const scale = active.offsetHeight
      ? active.getBoundingClientRect().height / active.offsetHeight
      : 1;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture is best-effort */
    }
    drag.current = {
      id,
      pointer: event.pointerId,
      ids,
      from,
      to: from,
      startY: event.clientY,
      scale: scale || 1,
      dy: 0,
      tops: items.map((node) => node.offsetTop),
      heights: items.map((node) => node.offsetHeight),
    };
    setDragging(id);
  };

  const onGripMove = (event: ReactPointerEvent<HTMLSpanElement>) => {
    const state = drag.current;
    if (!state || state.pointer !== event.pointerId) return;
    const last = state.ids.length - 1;
    const min = state.tops[0] - state.tops[state.from];
    const max =
      state.tops[last] + state.heights[last] - (state.tops[state.from] + state.heights[state.from]);
    state.dy = Math.min(max, Math.max(min, (event.clientY - state.startY) / state.scale));
    const active = nodes.current.get(state.id);
    active?.style.setProperty("transform", `translateY(${state.dy}px)`);
    const center = state.tops[state.from] + state.dy + state.heights[state.from] / 2;
    let to = 0;
    state.ids.forEach((key, index) => {
      if (index !== state.from && state.tops[index] + state.heights[index] / 2 < center) to++;
    });
    if (to === state.to) return;
    state.to = to;
    const height = state.heights[state.from];
    state.ids.forEach((key, index) => {
      if (index === state.from) return;
      const offset =
        state.from < to && index > state.from && index <= to
          ? -height
          : to < state.from && index >= to && index < state.from
            ? height
            : 0;
      const node = nodes.current.get(key);
      if (node) node.style.transform = offset ? `translateY(${offset}px)` : "";
    });
  };

  const onGripEnd = (event: ReactPointerEvent<HTMLSpanElement>) => {
    const state = drag.current;
    if (!state || state.pointer !== event.pointerId) return;
    drag.current = null;
    setDragging(null);
    if (state.to === state.from) {
      const node = nodes.current.get(state.id);
      if (node) node.style.transform = "";
      return;
    }
    nodes.current.forEach((node, id) => {
      tops.current.set(id, node.offsetTop + translateY(node));
      node.style.transition = "none";
      node.style.transform = "";
    });
    const current = listRef.current;
    const moved = current.find((step) => step.id === state.id);
    commit(move(current, state.from, state.to));
    requestAnimationFrame(() =>
      nodes.current.forEach((node) => (node.style.transition = "")),
    );
    if (moved) announce(`Moved “${moved.title}” to position ${state.to + 1} of ${current.length}`);
  };

  const total = list.length;
  const stepStatus = (step: PlanStep) => step.status ?? "pending";
  const activeIndex = list.findIndex((step) => stepStatus(step) === "active");
  const failedIndex = list.findIndex((step) => stepStatus(step) === "failed");
  const settled = list.filter(
    (step) => stepStatus(step) === "done" || stepStatus(step) === "skipped",
  ).length;

  let phase: "draft" | "running" | "done" | "failed" = "draft";
  let footerLabel = "";
  if (status === "done") {
    phase = "done";
    footerLabel = `Done in ${formatWholeMs(tick.elapsed ?? 0)}`;
  } else if (status === "running") {
    if (failedIndex >= 0 && activeIndex < 0) {
      phase = "failed";
      footerLabel = `Stopped · step ${number.format(failedIndex + 1)} failed`;
    } else {
      phase = "running";
      footerLabel = `Running · ${number.format(activeIndex >= 0 ? activeIndex + 1 : Math.min(settled + 1, total))} of ${number.format(total)}`;
    }
  }

  return (
    <div
      ref={rootRef}
      className={["ui-plc", className].filter(Boolean).join(" ")}
      data-status={status}
      data-dragging={dragging ? "" : undefined}
    >
      <style href="ui-agent-plan-clean" precedence="default">{css}</style>

      <div className="ui-plc__card">
        <div className="ui-plc__head">
          <div className="ui-plc__meta">
            <span className="ui-plc__state">
              <span className="ui-plc__state-icon" aria-hidden="true">
                <svg viewBox="0 0 16 16">
                  <path d="M6.5 4.5h7M6.5 8h7M6.5 11.5h7" />
                  <circle cx="3.25" cy="4.5" r=".6" />
                  <circle cx="3.25" cy="8" r=".6" />
                  <circle cx="3.25" cy="11.5" r=".6" />
                </svg>
              </span>
              <span className="ui-plc__state-label">
                Plan · {number.format(total)} {total === 1 ? "step" : "steps"}
              </span>
            </span>
            {isDraft && estimate ? (
              <span className="ui-plc__estimate" title={estimate}>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <circle cx="8" cy="8" r="6" />
                  <path d="M8 5v3.2l2 1.3" />
                </svg>
                <span>
                  <span className="ui-plc__sr">Estimated time </span>
                  {estimate}
                </span>
              </span>
            ) : null}
          </div>
          {title && (
            <h3 className="ui-plc__title" dir="auto">
              {title}
            </h3>
          )}
        </div>

        <p id={listId} className="ui-plc__sr">
          Press Enter to rename, Alt plus arrow keys to move, Delete to remove.
        </p>

        <ol className="ui-plc__list" aria-label={title ? `Plan: ${title}` : "Plan"}>
          {list.map((step, index) => {
            const state = stepStatus(step);
            const isEditing = isDraft && editing?.id === step.id;
            const duration = finite(step.duration) ?? tick.measured.get(step.id);
            const since = tick.activeSince.get(step.id);
            return (
              <li
                key={step.id}
                ref={(node) => {
                  if (node) nodes.current.set(step.id, node);
                  return () => {
                    nodes.current.delete(step.id);
                  };
                }}
                className="ui-plc__step"
                data-step={isDraft ? undefined : state}
                data-dragging={dragging === step.id ? "" : undefined}
                data-removing={removing.includes(step.id) ? "" : undefined}
                data-enter={tick.entered.has(step.id) ? "" : undefined}
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget) timing.deleteEntered(step.id);
                }}
                tabIndex={isDraft && !isEditing ? 0 : undefined}
                aria-describedby={isDraft ? listId : undefined}
                aria-current={state === "active" && !isDraft ? "step" : undefined}
                onKeyDown={(event) => stepKeyDown(event, step.id)}
              >
                {isDraft && (
                  <span
                    className="ui-plc__grip"
                    aria-hidden="true"
                    title="Drag to reorder"
                    onPointerDown={(event) => onGripDown(event, step.id)}
                    onPointerMove={onGripMove}
                    onPointerUp={onGripEnd}
                    onPointerCancel={onGripEnd}
                  >
                    <svg viewBox="0 0 16 16">
                      <circle cx="6" cy="4" r="1.1" />
                      <circle cx="10" cy="4" r="1.1" />
                      <circle cx="6" cy="8" r="1.1" />
                      <circle cx="10" cy="8" r="1.1" />
                      <circle cx="6" cy="12" r="1.1" />
                      <circle cx="10" cy="12" r="1.1" />
                    </svg>
                  </span>
                )}
                <span className="ui-plc__marker" aria-hidden="true">
                  {isDraft || state === "pending" ? (
                    <span className="ui-plc__num">{index + 1}</span>
                  ) : state === "active" ? (
                    <Spinner />
                  ) : state === "done" ? (
                    <svg viewBox="0 0 16 16" className="ui-plc__mark">
                      <path d="M4.2 8.4 6.8 11l5-5.6" pathLength={1} className="ui-plc__draw" />
                    </svg>
                  ) : state === "failed" ? (
                    <svg viewBox="0 0 16 16" className="ui-plc__mark">
                      <path d="M8 4.2v4.4M8 11.6h.01" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 16 16" className="ui-plc__mark">
                      <path d="M5 8h6" />
                    </svg>
                  )}
                </span>
                <div className="ui-plc__main">
                  {isEditing ? (
                    <input
                      className="ui-plc__edit"
                      dir="auto"
                      value={editing!.value}
                      aria-label={`Rename step ${index + 1}`}
                      autoFocus
                      onFocus={(event) => event.currentTarget.select()}
                      onChange={(event) => setEditing({ id: step.id, value: event.target.value })}
                      onBlur={() => finishRename(true)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          finishRename(true, true);
                        } else if (event.key === "Escape") {
                          event.preventDefault();
                          event.stopPropagation();
                          finishRename(false, true);
                        }
                      }}
                    />
                  ) : (
                    <span className="ui-plc__name" dir="auto" onDoubleClick={() => startRename(step.id)}>
                      {step.title}
                    </span>
                  )}
                  {(step.detail || step.tool) && (
                    <span className="ui-plc__sub">
                      {step.detail && (
                        <span className="ui-plc__detail" dir="auto">
                          {step.detail}
                        </span>
                      )}
                      {step.tool && (
                        <code className="ui-plc__tool" title={step.tool}>
                          {step.tool}
                        </code>
                      )}
                    </span>
                  )}
                  {!isDraft && (
                    <span className="ui-plc__sr">, {stepLabels[state]}</span>
                  )}
                  {!isDraft && state === "failed" && (
                    <span className="ui-plc__fail">
                      <span className="ui-plc__error" dir="auto">
                        {step.error ?? "This step failed"}
                      </span>
                      {onRetry && (
                        <button
                          type="button"
                          className="ui-plc__retry"
                          onClick={() => onRetry(step.id)}
                        >
                          <svg viewBox="0 0 16 16" aria-hidden="true">
                            <path d="M13 8a5 5 0 1 1-1.6-3.7" />
                            <path d="M13 3v2.6h-2.6" />
                          </svg>
                          Retry from here
                        </button>
                      )}
                    </span>
                  )}
                </div>
                <span className="ui-plc__aside">
                  {isDraft ? (
                    <button
                      type="button"
                      className="ui-plc__remove"
                      aria-label={`Remove step ${index + 1}: ${step.title}`}
                      onClick={() => removeStep(step.id)}
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
                      </svg>
                    </button>
                  ) : state === "active" ? (
                    <span className="ui-plc__time" aria-hidden="true">
                      <Time since={since} />
                    </span>
                  ) : state === "done" && duration !== undefined ? (
                    <span className="ui-plc__time ui-plc__time--done">
                      <span className="ui-plc__sr">took </span>
                      {formatMs(duration)}
                    </span>
                  ) : state === "skipped" ? (
                    <span className="ui-plc__time" aria-hidden="true">
                      Skipped
                    </span>
                  ) : null}
                </span>
                {index < total - 1 && <span className="ui-plc__rail" aria-hidden="true" />}
              </li>
            );
          })}
        </ol>

        <div className="ui-plc__tail" inert={!isDraft}>
          <div className="ui-plc__tail-inner">
            <label className="ui-plc__add">
              <span className="ui-plc__add-icon" aria-hidden="true">
                <svg viewBox="0 0 16 16">
                  <path d="M8 4.5v7M4.5 8h7" />
                </svg>
              </span>
              <input
                ref={addRef}
                value={adding}
                placeholder="Add step"
                aria-label="Add a step at the end"
                enterKeyHint="done"
                onChange={(event) => setAdding(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addStep();
                  } else if (event.key === "Escape") setAdding("");
                  else if (event.key === "ArrowUp" && !adding) {
                    const last = listRef.current[listRef.current.length - 1];
                    if (last) {
                      event.preventDefault();
                      focusStep(last.id);
                    }
                  }
                }}
              />
            </label>
          </div>
        </div>

        <div className="ui-plc__foot" data-phase={phase}>
          {phase === "draft" ? (
            <>
              <span className="ui-plc__hint" aria-hidden="true">
                Drag to reorder · double-click to rename
              </span>
              <span className="ui-plc__actions">
                {onCancel && (
                  <button
                    type="button"
                    className="ui-plc__btn ui-plc__btn--secondary"
                    onClick={onCancel}
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  className="ui-plc__btn ui-plc__btn--primary ui-plc__run"
                  disabled={!total}
                  onClick={() => onRun?.(listRef.current)}
                >
                  Run plan
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M5.5 3.8v8.4L12 8z" />
                  </svg>
                </button>
              </span>
            </>
          ) : (
            <>
              <span className="ui-plc__status">
                <span className="ui-plc__status-icon" aria-hidden="true">
                  {phase === "running" ? (
                    <Spinner />
                  ) : phase === "done" ? (
                    <svg viewBox="0 0 16 16" className="ui-plc__badge">
                      <circle cx="8" cy="8" r="7" />
                      <path d="M5.2 8.2 7.1 10l3.7-4" pathLength={1} className="ui-plc__draw" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 16 16" className="ui-plc__badge">
                      <circle cx="8" cy="8" r="7" />
                      <path d="M8 4.8v3.8M8 11.2h.01" />
                    </svg>
                  )}
                </span>
                <span
                  className={
                    phase === "running"
                      ? "ui-plc__status-label ui-plc__shimmer"
                      : "ui-plc__status-label"
                  }
                  data-text={footerLabel}
                >
                  {footerLabel}
                </span>
              </span>
              {phase === "running" ? (
                <span className="ui-plc__elapsed" aria-hidden="true">
                  <Time since={tick.startedAt ?? undefined} whole />
                </span>
              ) : phase === "done" && onRun ? (
                <span className="ui-plc__actions">
                  <button
                    type="button"
                    className="ui-plc__btn ui-plc__btn--secondary ui-plc__again"
                    onClick={() => onRun(listRef.current)}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M13 8a5 5 0 1 1-1.6-3.7" />
                      <path d="M13 3v2.6h-2.6" />
                    </svg>
                    Run again
                  </button>
                </span>
              ) : null}
            </>
          )}
        </div>
      </div>

      <p className="ui-plc__sr" role="status" aria-live="polite">
        {tick.announcement}
      </p>
    </div>
  );
}

export default AgentPlan;

/* The original stylesheet, inlined verbatim so the component stays a single file. */
const css = `.ui-plc{--ui-plc-card: #ffffff;--ui-plc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88));--ui-plc-strong: var(--aui-ink, #000000);--ui-plc-text: var(--aui-muted, rgba(0, 0, 0, 0.61));--ui-plc-muted: var(--aui-muted, rgba(0, 0, 0, 0.45));--ui-plc-faint: var(--aui-placeholder, rgba(0, 0, 0, 0.27));--ui-plc-icon: var(--aui-muted, rgba(0, 0, 0, 0.447));--ui-plc-line: var(--aui-border, rgba(0, 0, 0, 0.06));--ui-plc-ring: rgba(0, 0, 0, 0.1);--ui-plc-rail: rgba(0, 0, 0, 0.08);--ui-plc-fill: var(--aui-subtle, rgba(0, 0, 0, 0.06));--ui-plc-wash: var(--aui-subtle, rgba(0, 0, 0, 0.03));--ui-plc-chip: var(--aui-subtle, rgba(0, 0, 0, 0.045));--ui-plc-accent: rgba(0, 96, 226, 0.765);--ui-plc-on-accent: #ffffff;--ui-plc-red: var(--aui-red, #f04438);--ui-plc-red-bg: color-mix(in srgb, var(--aui-red, #f04438) 8%, transparent);--ui-plc-primary: var(--aui-primary, rgba(0, 0, 0, 0.88));--ui-plc-primary-hover: rgba(0, 0, 0, 0.78);--ui-plc-on-primary: var(--aui-on-primary, #fcfcfc);--ui-plc-raise-hover: #fafafa;--ui-plc-shine: rgba(255, 255, 255, 0.82);--ui-plc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);--ui-plc-shadow-pop: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 12px 28px -10px rgba(0, 0, 0, 0.16), 0 1px 2px 0 rgba(0, 0, 0, 0.05);--ui-plc-focus: var(--aui-focus, rgba(0, 96, 226, 0.7));--ui-plc-edit-glow: rgba(0, 96, 226, 0.1);--ui-plc-ease: var(--aui-ease, cubic-bezier(0.22, 1, 0.36, 1));--ui-plc-inset: 30px;container-type: inline-size;position: relative;box-sizing: border-box;display: grid;grid-template-columns: minmax(0, 1fr);width: 100%;max-width: 440px;color: var(--ui-plc-ink);font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);font-size: 13px;font-weight: 400;line-height: 20px;text-align: left;-webkit-font-smoothing: antialiased}.ui-plc__card{position: relative;border-radius: var(--aui-radius-lg, 10px);background: var(--aui-surface, var(--ui-plc-card));box-shadow: var(--aui-shadow-card, var(--ui-plc-shadow))}.ui-plc:not([data-status="draft"]){--ui-plc-inset: 10px}.ui-plc[data-dragging]{cursor: grabbing;user-select: none;-webkit-user-select: none}.ui-plc *, .ui-plc *::before, .ui-plc *::after{box-sizing: border-box}.ui-plc svg{display: block;width: 100%;height: 100%;overflow: visible}:where(.ui-plc) button{margin: 0;padding: 0;border: 0;background: none;font: inherit;letter-spacing: inherit;color: inherit;cursor: pointer}.ui-plc__sr{position: absolute;width: 1px;height: 1px;margin: -1px;padding: 0;overflow: hidden;clip: rect(0 0 0 0);white-space: nowrap;border: 0}.ui-plc__head{display: grid;grid-template-columns: minmax(0, 1fr);gap: 4px;padding: 16px 16px 10px}.ui-plc__meta{display: flex;align-items: center;gap: 10px;min-height: 16px;font-size: 12px;line-height: 16px;color: var(--ui-plc-muted)}.ui-plc__state{display: inline-flex;align-items: center;gap: 6px;flex: none}.ui-plc__state-label{overflow: hidden;text-overflow: ellipsis;white-space: nowrap;font-variant-numeric: tabular-nums}.ui-plc__state-icon{flex: none;width: 16px;height: 16px;color: var(--ui-plc-icon);fill: none;stroke: currentColor;stroke-width: 1.1;stroke-linecap: round;stroke-linejoin: round}.ui-plc__state-icon circle[r=".6"]{fill: currentColor}.ui-plc__estimate{display: inline-flex;align-items: center;min-width: 0;gap: 6px;margin-left: auto;white-space: nowrap;font-variant-numeric: tabular-nums}.ui-plc__estimate > span{overflow: hidden;text-overflow: ellipsis}.ui-plc__estimate svg{flex: none;width: 16px;height: 16px;color: var(--ui-plc-icon);fill: none;stroke: currentColor;stroke-width: 1.1;stroke-linecap: round;stroke-linejoin: round}.ui-plc__title{margin: 0;color: var(--ui-plc-strong);font-size: 15px;font-weight: 500;line-height: 24px;text-wrap: balance;overflow-wrap: anywhere;text-align: start}.ui-plc__list{position: relative;margin: 0;padding: 0 6px 6px;list-style: none}.ui-plc__step{position: relative;display: grid;grid-template-columns: 20px minmax(0, 1fr) auto;column-gap: 10px;align-items: start;padding: 8px 10px 8px var(--ui-plc-inset);border-radius: calc(var(--aui-radius-sm, 5px) + 1px);outline: none;transition: transform 420ms var(--ui-plc-ease), padding 420ms var(--ui-plc-ease), height 260ms var(--ui-plc-ease), opacity 180ms ease, background-color 140ms ease, box-shadow 200ms ease}.ui-plc[data-status="draft"] .ui-plc__step:hover{background: var(--ui-plc-wash)}.ui-plc__step:focus-visible{outline: 2px solid var(--ui-plc-focus);outline-offset: -2px}.ui-plc__step[data-dragging]{z-index: 2;background: var(--aui-surface, var(--ui-plc-card)) !important;box-shadow: var(--ui-plc-shadow-pop);transition: background-color 140ms ease, box-shadow 200ms ease}.ui-plc__step[data-removing]{height: 0 !important;padding-top: 0;padding-bottom: 0;overflow: hidden;opacity: 0;pointer-events: none}.ui-plc__step[data-enter]{animation: ui-plc-enter 380ms var(--ui-plc-ease) both}.ui-plc__grip{position: absolute;top: 8px;left: 6px;display: grid;place-items: center;width: 18px;height: 20px;border-radius: var(--aui-radius-sm, 5px);color: var(--ui-plc-faint);fill: currentColor;cursor: grab;touch-action: none;opacity: 0;transition: opacity 140ms ease, color 140ms ease, background-color 140ms ease}.ui-plc__grip svg{width: 16px;height: 16px}.ui-plc__step:hover .ui-plc__grip, .ui-plc__step:focus-visible .ui-plc__grip, .ui-plc__step[data-dragging] .ui-plc__grip{opacity: 1}.ui-plc__grip:hover, .ui-plc__step[data-dragging] .ui-plc__grip{color: var(--ui-plc-icon);background: var(--ui-plc-fill)}.ui-plc__step[data-dragging] .ui-plc__grip{cursor: grabbing}.ui-plc__marker{position: relative;z-index: 1;display: grid;place-items: center;width: 20px;height: 20px;border-radius: 50%;background: var(--ui-plc-card);box-shadow: inset 0 0 0 0.5px var(--ui-plc-ring), 0 1px 1px -1px rgba(0, 0, 0, 0.1);color: var(--ui-plc-muted);font-size: 11px;font-weight: 500;line-height: 1;font-variant-numeric: tabular-nums;transition: background-color 320ms ease, color 320ms ease, box-shadow 320ms ease}.ui-plc__marker > *{grid-area: 1 / 1;animation: ui-plc-pop 360ms var(--ui-plc-ease) both}.ui-plc__num{animation: none !important}.ui-plc__marker .ui-plc__spinner{width: 14px;height: 14px}.ui-plc__mark{width: 12px !important;height: 12px !important;fill: none;stroke: currentColor;stroke-width: 1.6;stroke-linecap: round;stroke-linejoin: round}.ui-plc__step[data-step="active"] .ui-plc__marker{box-shadow: none;color: var(--ui-plc-accent)}.ui-plc__step[data-step="done"] .ui-plc__marker{background: var(--ui-plc-accent);box-shadow: none;color: var(--ui-plc-on-accent)}.ui-plc__step[data-step="failed"] .ui-plc__marker{background: var(--ui-plc-red-bg);box-shadow: none;color: var(--ui-plc-red)}.ui-plc__step[data-step="skipped"] .ui-plc__marker{box-shadow: none;outline: 1px dashed var(--ui-plc-faint);outline-offset: -1px}.ui-plc__draw{stroke-dasharray: 1;stroke-dashoffset: 1;animation: ui-plc-draw 420ms var(--ui-plc-ease) 80ms forwards}.ui-plc__spinner line{stroke: currentColor;stroke-width: 1.4;stroke-linecap: round;opacity: 0.18;animation: ui-plc-ray 800ms linear infinite}.ui-plc__main{display: grid;gap: 2px;min-width: 0}.ui-plc__name{color: var(--ui-plc-ink);font-weight: 500;overflow-wrap: anywhere;text-align: start;transition: color 300ms ease}.ui-plc[data-status="draft"] .ui-plc__name{cursor: text}.ui-plc__step[data-step="pending"] .ui-plc__name{color: var(--ui-plc-text)}.ui-plc__step[data-step="skipped"] .ui-plc__name{color: var(--ui-plc-muted);text-decoration: line-through;text-decoration-color: var(--ui-plc-faint)}.ui-plc__sub{display: flex;flex-wrap: wrap;align-items: center;gap: 4px 8px;min-width: 0;color: var(--ui-plc-muted);font-size: 12px;line-height: 16px}.ui-plc__detail{min-width: 0;overflow-wrap: anywhere;white-space: pre-line;text-align: start}.ui-plc__tool{padding: 0 5px;border-radius: var(--aui-radius-sm, 5px);background: var(--ui-plc-chip);color: var(--ui-plc-text);font-family: var(--aui-font-mono, ui-monospace, "SF Mono", Menlo, monospace);font-size: 11px;line-height: 16px;letter-spacing: 0;white-space: nowrap;max-width: 100%;overflow: hidden;text-overflow: ellipsis}.ui-plc__edit{width: calc(100% + 14px);height: 28px;margin: -4px -7px;padding: 0 6px;border: 0;border-radius: calc(var(--aui-radius, 7px) - 1px);background: var(--aui-surface, var(--ui-plc-card));box-shadow: 0 0 0 0.5px var(--ui-plc-faint);color: var(--ui-plc-ink);font: inherit;font-weight: 500;letter-spacing: inherit;outline: none}.ui-plc__fail{display: grid;justify-items: start;gap: 8px;margin-top: 4px;animation: ui-plc-fade 360ms var(--ui-plc-ease) both}.ui-plc__error{color: var(--ui-plc-red);font-size: 12px;line-height: 16px;overflow-wrap: anywhere;white-space: pre-line;text-align: start}.ui-plc__retry, .ui-plc__btn{display: inline-flex;align-items: center;gap: 6px;height: 28px;padding: 0 10px;border-radius: calc(var(--aui-radius, 7px) - 1px);font-size: 13px;font-weight: 500;white-space: nowrap;transition: background-color 140ms ease, opacity 140ms ease, transform 160ms var(--ui-plc-ease)}.ui-plc__retry, .ui-plc__btn--secondary{background: var(--aui-surface, var(--ui-plc-card));box-shadow: var(--ui-plc-shadow);color: var(--ui-plc-strong)}.ui-plc__retry, .ui-plc__again{padding: 0 10px 0 8px}.ui-plc__retry svg, .ui-plc__btn--secondary svg{width: 16px;height: 16px;color: var(--ui-plc-icon);fill: none;stroke: currentColor;stroke-width: 1.1;stroke-linecap: round;stroke-linejoin: round}.ui-plc__retry:hover, .ui-plc__btn--secondary:hover{background: var(--ui-plc-raise-hover)}.ui-plc__retry:active, .ui-plc__btn:active{transform: scale(0.97)}.ui-plc__aside{display: flex;align-items: center;min-height: 20px;color: var(--ui-plc-muted);font-size: 12px;font-variant-numeric: tabular-nums;white-space: nowrap}.ui-plc__time{animation: ui-plc-fade 300ms ease both}.ui-plc__step[data-step="active"] .ui-plc__time{color: var(--ui-plc-ink)}.ui-plc__remove{display: grid;place-items: center;width: 28px;height: 28px;margin: -4px -6px -4px 0;border-radius: calc(var(--aui-radius-sm, 5px) + 1px);color: var(--ui-plc-icon);fill: none;stroke: currentColor;stroke-width: 1.1;stroke-linecap: round;opacity: 0;transition: opacity 140ms ease, color 140ms ease, background-color 140ms ease}.ui-plc__remove svg{width: 16px;height: 16px}.ui-plc__step:hover .ui-plc__remove, .ui-plc__step:focus-visible .ui-plc__remove, .ui-plc__remove:focus-visible{opacity: 1}.ui-plc__remove:hover{color: var(--ui-plc-ink);background: var(--ui-plc-wash)}.ui-plc__remove:focus-visible, .ui-plc__retry:focus-visible, .ui-plc__btn:focus-visible{outline: 2px solid var(--ui-plc-focus);outline-offset: 2px}.ui-plc__rail{position: absolute;top: 31px;bottom: -5px;left: calc(var(--ui-plc-inset) + 9.5px);width: 1px;overflow: hidden;background: var(--ui-plc-rail);opacity: 0;pointer-events: none;transition: opacity 300ms ease}.ui-plc:not([data-status="draft"]) .ui-plc__rail{opacity: 1;transition-delay: 240ms}.ui-plc__rail::after{content: "";position: absolute;inset: 0;background: var(--ui-plc-accent);transform: scaleY(0);transform-origin: top;transition: transform 560ms var(--ui-plc-ease)}.ui-plc__step[data-step="done"] .ui-plc__rail::after, .ui-plc__step[data-step="skipped"] .ui-plc__rail::after{transform: scaleY(1)}.ui-plc__tail{display: grid;grid-template-rows: 1fr;transition: grid-template-rows 420ms var(--ui-plc-ease), opacity 260ms ease}.ui-plc:not([data-status="draft"]) .ui-plc__tail{grid-template-rows: 0fr;opacity: 0}.ui-plc__tail-inner{min-height: 0;overflow: hidden}.ui-plc__add{display: grid;grid-template-columns: 20px minmax(0, 1fr);column-gap: 10px;align-items: center;margin: -4px 6px 8px;padding: 6px 10px 6px var(--ui-plc-inset);border-radius: calc(var(--aui-radius-sm, 5px) + 1px);cursor: text;transition: background-color 140ms ease}.ui-plc__add:hover, .ui-plc__add:focus-within{background: var(--ui-plc-wash)}.ui-plc__add-icon{display: grid;place-items: center;width: 20px;height: 20px;color: var(--ui-plc-icon);fill: none;stroke: currentColor;stroke-width: 1.1;stroke-linecap: round}.ui-plc__add-icon svg{width: 16px;height: 16px}.ui-plc__add input{width: 100%;min-width: 0;height: 20px;padding: 0;border: 0;background: none;color: var(--ui-plc-ink);font: inherit;letter-spacing: inherit;outline: none}.ui-plc__add input::placeholder{color: var(--ui-plc-faint);opacity: 1}.ui-plc__foot{display: flex;align-items: center;gap: 12px;min-height: 48px;padding: 0 10px 0 16px;border-top: 0.5px solid var(--ui-plc-line);color: var(--ui-plc-muted);font-size: 12px;line-height: 16px}.ui-plc__foot > *{animation: ui-plc-fade 320ms var(--ui-plc-ease) both}.ui-plc__hint{min-width: 0;overflow: hidden;text-overflow: ellipsis;white-space: nowrap}.ui-plc__actions{display: flex;flex: none;gap: 8px;margin-left: auto}.ui-plc__btn--primary{padding: 0 8px 0 10px;background: var(--ui-plc-primary);color: var(--ui-plc-on-primary)}.ui-plc__btn--primary:hover{background: var(--ui-plc-primary-hover)}.ui-plc__btn--primary:disabled{opacity: 0.4;cursor: default;transform: none}.ui-plc__btn--primary svg{width: 16px;height: 16px;fill: currentColor}.ui-plc__status{display: inline-flex;align-items: center;gap: 8px;min-width: 0;color: var(--ui-plc-ink);font-size: 13px;line-height: 20px}.ui-plc__status-icon{flex: none;width: 16px;height: 16px;color: var(--ui-plc-accent)}.ui-plc__status-icon .ui-plc__spinner{width: 14px;height: 14px;margin: 1px}.ui-plc__badge circle{fill: currentColor}.ui-plc__badge path{fill: none;stroke: var(--ui-plc-on-accent);stroke-width: 1.4;stroke-linecap: round;stroke-linejoin: round}.ui-plc__foot[data-phase="failed"] .ui-plc__status-icon{color: var(--ui-plc-red-bg)}.ui-plc__foot[data-phase="failed"] .ui-plc__badge path{stroke: var(--ui-plc-red);stroke-width: 1.6}.ui-plc__foot[data-phase="failed"] .ui-plc__status{color: var(--ui-plc-red)}.ui-plc__status-label{position: relative;overflow: hidden;text-overflow: ellipsis;white-space: nowrap;font-variant-numeric: tabular-nums}.ui-plc__foot[data-phase="done"] .ui-plc__status-label{font-weight: 500}.ui-plc__shimmer{color: var(--ui-plc-muted)}.ui-plc__shimmer::after{content: attr(data-text);content: attr(data-text) / "";position: absolute;inset: 0;white-space: nowrap;color: transparent;background: linear-gradient(90deg, transparent 38%, var(--ui-plc-shine) 50%, transparent 62%) 100% 0 / 300% 100% no-repeat;-webkit-background-clip: text;background-clip: text;animation: ui-plc-sweep 1.6s linear infinite;pointer-events: none}.ui-plc__elapsed{margin-left: auto;padding-right: 6px;color: var(--ui-plc-faint);font-variant-numeric: tabular-nums;white-space: nowrap}@media (hover: none){.ui-plc__grip, .ui-plc__remove{opacity: 1}}@media (pointer: coarse){.ui-plc__foot{min-height: 56px}.ui-plc__btn, .ui-plc__retry{height: 36px}.ui-plc__remove{width: 36px;height: 36px;margin: -8px -10px -8px 0}.ui-plc__grip::after{content: "";position: absolute;inset: -8px -6px}}@container (max-width: 400px){.ui-plc__hint{display: none}}@container (max-width: 340px){.ui-plc__head{padding: 14px 14px 10px}.ui-plc__list{padding-inline: 4px}.ui-plc__step, .ui-plc__add{column-gap: 8px;padding-right: 8px}.ui-plc__add{margin-inline: 4px}.ui-plc__foot{padding-left: 14px}}@keyframes ui-plc-fade{from{opacity: 0;transform: translateY(3px)}to{opacity: 1;transform: none}}@keyframes ui-plc-enter{from{opacity: 0;transform: translateY(6px)}to{opacity: 1;transform: none}}@keyframes ui-plc-pop{from{opacity: 0;transform: scale(0.5)}to{opacity: 1;transform: none}}@keyframes ui-plc-draw{to{stroke-dashoffset: 0}}@keyframes ui-plc-ray{0%{opacity: 1}100%{opacity: 0.18}}@keyframes ui-plc-sweep{from{background-position: 100% 0}to{background-position: 0% 0}}@media (prefers-reduced-motion: reduce){.ui-plc *, .ui-plc *::before, .ui-plc *::after{animation-duration: 1ms !important;animation-delay: 0ms !important;animation-iteration-count: 1 !important;transition-duration: 1ms !important;transition-delay: 0ms !important}.ui-plc__spinner line{opacity: 0.6}.ui-plc__draw{stroke-dashoffset: 0}.ui-plc__shimmer::after{display: none}}:where(.dark, [data-theme="dark"]) .ui-plc{--ui-plc-card: #1c1c1e;--ui-plc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9));--ui-plc-strong: var(--aui-ink, #ffffff);--ui-plc-text: var(--aui-muted, rgba(255, 255, 255, 0.62));--ui-plc-muted: var(--aui-muted, rgba(255, 255, 255, 0.46));--ui-plc-faint: var(--aui-placeholder, rgba(255, 255, 255, 0.3));--ui-plc-icon: var(--aui-muted, rgba(255, 255, 255, 0.5));--ui-plc-line: var(--aui-border, rgba(255, 255, 255, 0.08));--ui-plc-ring: rgba(255, 255, 255, 0.14);--ui-plc-rail: rgba(255, 255, 255, 0.1);--ui-plc-fill: var(--aui-subtle, rgba(255, 255, 255, 0.08));--ui-plc-wash: var(--aui-subtle, rgba(255, 255, 255, 0.04));--ui-plc-chip: var(--aui-subtle, rgba(255, 255, 255, 0.07));--ui-plc-accent: var(--aui-blue, #4fb0fe);--ui-plc-red: var(--aui-red, #ff6b5f);--ui-plc-red-bg: color-mix(in srgb, var(--aui-red, #ff6b5f) 14%, transparent);--ui-plc-primary: var(--aui-primary, rgba(255, 255, 255, 0.9));--ui-plc-primary-hover: rgba(255, 255, 255, 0.8);--ui-plc-on-primary: var(--aui-on-primary, #1c1c1e);--ui-plc-raise-hover: #232326;--ui-plc-shine: #ffffff;--ui-plc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);--ui-plc-shadow-pop: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 12px 28px -10px rgba(0, 0, 0, 0.6);--ui-plc-focus: var(--aui-focus, rgba(77, 141, 255, 0.8));--ui-plc-edit-glow: rgba(77, 141, 255, 0.14)}:where(.dark, [data-theme="dark"]) .ui-plc__marker{box-shadow: inset 0 0 0 0.5px var(--ui-plc-ring)}`;
