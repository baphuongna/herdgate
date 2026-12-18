"use client";

/*
 * The xterm lifecycle of `TerminalView`, split out with no change in behaviour. `useTerminalMount` mounts
 * `lib/client/attach.ts` `mountXterm` once per (pane, host hello, reopen) and reports live / ended / input errors;
 * `usePinchFont` turns a two-finger pinch into the per-screen font size. Neither adds behaviour to the frozen attach layer.
 */
import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { TerminalFinder } from "@/lib/client/find-keys";
import { useHost, useSession, type HostSession } from "@/lib/client/hosts";
import { clampFontSize, readFontSize, writeFontSize } from "@/lib/client/read-options";
import { subscribePrefs } from "@/lib/client/prefs";
import type { Terminal, TerminalMeta } from "@/lib/model";

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export interface MountedView {
  dispose(): void;
  focus(): void;
  getSelection(): string;
  setFontSize(size: number): void;
  fontSize(): number;
  applyReading(): void;
  /** Spec 2026-12-18-herdview-v2-observed-pane 01: Herdr's row count of the pane; an observed pane is drawn with it. */
  setViewportRows(rows: number | undefined): void;
  /** Spec 2026-12-18-herdview-v2-observed-pane 01: back to the pane's last row that shows something, kept in view. */
  pinBottom(): void;
  /** Spec 2026-12-18-herdview-v2-observed-pane 01: whether the pane's box rests on that row; a Herdr pane's only. */
  boxPinned?(): boolean;
}

export interface TerminalHandle { focus: () => void; copy: () => string; openFind?: () => void }

export interface TerminalMountOptions {
  terminal: Terminal;
  meta?: TerminalMeta;
  autoFocus: boolean;
  onFocused?: () => void;
  onLive?: (live: boolean) => void;
  onHandle?: (handle: TerminalHandle | null) => void;
}

/** The latest value of a prop, readable from the mount effect without making it a dependency (a prop change never remounts). */
function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

/** What the mount reports to React state, and the props it reads through refs. */
interface MountSinks {
  view: RefObject<MountedView | null>;
  setLive: Dispatch<SetStateAction<boolean>>;
  setEnded: Dispatch<SetStateAction<string | null>>;
  setInputError: Dispatch<SetStateAction<string | null>>;
  setFinder: Dispatch<SetStateAction<TerminalFinder | null>>;
  setSelected: Dispatch<SetStateAction<boolean>>;
  setMounts: Dispatch<SetStateAction<number>>;
  piLatest: RefObject<boolean>;
  autoFocusNow: RefObject<boolean>;
  focusedNow: RefObject<(() => void) | undefined>;
  liveNow: RefObject<((live: boolean) => void) | undefined>;
  handleNow: RefObject<((handle: TerminalHandle | null) => void) | undefined>;
  viewportRowsNow: RefObject<number | undefined>;
}

type Hello = NonNullable<HostSession["state"]["hello"]>;

type XtermOptions = NonNullable<Parameters<typeof import("@/lib/client/attach").mountXterm>[4]>;

/** One attach attempt's flags: `cancelled` once the effect cleans up, `loading` while attach.ts is being imported. */
interface AttachRun {
  cancelled: boolean;
  loading: boolean;
  dispose: (() => void) | undefined;
}

/** What xterm calls back with; every callback checks `cancelled` first so a late call after cleanup does nothing. */
function xtermOptions(run: AttachRun, sinks: MountSinks): XtermOptions {
  return {
    autoFocus: sinks.autoFocusNow.current,
    interactive: true,
    onFocused: () => sinks.focusedNow.current?.(),
    piLatest: () => sinks.piLatest.current,
    onReady: () => {
      if (run.cancelled) return;
      sinks.setLive(true);
      sinks.liveNow.current?.(true);
    },
    onInputError: (message: string | null) => { if (!run.cancelled) sinks.setInputError(message); },
    onSelectionChange: (value: boolean) => { if (!run.cancelled) sinks.setSelected(value); },
    viewportRows: sinks.viewportRowsNow.current,
  };
}

interface AttachTarget {
  container: HTMLDivElement;
  session: HostSession;
  hello: Hello;
  pane: Pick<Terminal, "backend" | "id" | "key">;
}

/** The host is still the one this attach was made for, online and synced. */
const isReady = ({ session, hello }: AttachTarget): boolean =>
  session.state.hello === hello && session.state.status === "online" && session.state.syncStatus === "ready";

/** Imports attach.ts and mounts xterm, unless the attempt was cancelled or the pane changed while it loaded. */
async function mountOnce(target: AttachTarget, run: AttachRun, sinks: MountSinks): Promise<void> {
  const { container, session, hello, pane } = target;
  const { mountXterm } = await import("@/lib/client/attach");
  run.loading = false;
  if (run.cancelled || !isReady(target)) return;
  const terminal = session.terminal(pane.key);
  if (terminal?.id !== pane.id || terminal.backend !== pane.backend) return;
  const mounted = mountXterm(container, session, terminal, (reason) => {
    if (run.cancelled || session.state.hello !== hello) return;
    sinks.setLive(false);
    sinks.liveNow.current?.(false);
    sinks.setEnded(reason);
  }, xtermOptions(run, sinks));
  run.dispose = mounted.dispose;
  sinks.view.current = mounted;
  sinks.setFinder(mounted.find);
  sinks.setMounts((count) => count + 1);
  sinks.handleNow.current?.({ focus: mounted.focus, copy: mounted.getSelection });
}

/**
 * Mounts xterm into `container` as soon as the host session is ready and the pane is still the one asked for, and again
 * if it becomes ready later. Returns the cleanup that disposes it.
 */
function attachWhenReady(container: HTMLDivElement, session: HostSession, hello: Hello, pane: Pick<Terminal, "backend" | "id" | "key">, sinks: MountSinks): () => void {
  const target: AttachTarget = { container, session, hello, pane };
  const run: AttachRun = { cancelled: false, loading: false, dispose: undefined };
  const start = (): void => {
    if (run.cancelled || run.loading || run.dispose || !isReady(target)) return;
    run.loading = true;
    mountOnce(target, run, sinks).catch((error: unknown) => {
      run.loading = false;
      if (run.cancelled) return;
      sinks.setLive(false);
      sinks.setEnded(errorText(error));
    });
  };
  const unsubscribe = session.listen(start);
  start();
  return () => {
    run.cancelled = true;
    unsubscribe();
    sinks.view.current = null;
    sinks.handleNow.current?.(null);
    sinks.setFinder(null);
    sinks.setSelected(false);
    run.dispose?.();
  };
}

export function useTerminalMount(box: RefObject<HTMLDivElement | null>, options: TerminalMountOptions) {
  const { terminal, meta, autoFocus, onFocused, onLive, onHandle } = options;
  const session = useHost();
  const { hello } = useSession();
  const view = useRef<MountedView | null>(null);
  const [live, setLive] = useState(false);
  const [ended, setEnded] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [mounts, setMounts] = useState(0);
  const [inputError, setInputError] = useState<string | null>(null);
  const [finder, setFinder] = useState<TerminalFinder | null>(null);
  const [selected, setSelected] = useState(false);
  const { backend, id, key } = terminal;
  const piLatest = useLatest(backend === "tui" && meta?.agentName?.toLowerCase() === "pi");
  const autoFocusNow = useLatest(autoFocus);
  const focusedNow = useLatest(onFocused);
  const liveNow = useLatest(onLive);
  const handleNow = useLatest(onHandle);
  const viewportRows = meta?.viewportRows;
  const viewportRowsNow = useLatest(viewportRows);

  useLayoutEffect(() => {
    const container = box.current;
    setLive(false);
    setEnded(null);
    setInputError(null);
    liveNow.current?.(false);
    if (!container || !hello?.attachStreamIds || !hello.backends.some((b) => b.backend === backend && b.online)) return;
    const sinks: MountSinks = { view, setLive, setEnded, setInputError, setFinder, setSelected, setMounts, piLatest, autoFocusNow, focusedNow, liveNow, handleNow, viewportRowsNow };
    return attachWhenReady(container, session, hello, { backend, id, key }, sinks);
    // Only the identity of the pane, the host's hello and a reopen rebuild the terminal: the props are read through refs.
  }, [backend, id, key, hello, retry, session, box, liveNow, autoFocusNow, focusedNow, piLatest, handleNow, viewportRowsNow]);

  // A snapshot that reports other rows for the pane (it was released, the Herdr TUI resized it) redraws an observed
  // pane with them (spec 2026-12-18-herdview-v2-observed-pane 01); the mount reads the same ref, so no remount.
  useLayoutEffect(() => { view.current?.setViewportRows(viewportRows); }, [viewportRows, view]);

  // A changed reading preference lands on the live xterm without a remount (A18/A19/A23/A27).
  useEffect(() => subscribePrefs(() => {
    view.current?.applyReading();
    view.current?.setFontSize(readFontSize());
  }), []);

  return { view, live, ended, mounts, inputError, finder, selected, reopen: () => setRetry((count) => count + 1) };
}

/** Two fingers moving apart or together scale the font (A18): the distance between the first two touches. */
const spread = (touches: TouchList): number => {
  const a = touches[0];
  const b = touches[1];
  return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
};

/** A pinch writes the per-screen font size; the same size feeds both the live grid and the mirror. */
export function usePinchFont(box: RefObject<HTMLDivElement | null>, view: RefObject<MountedView | null>): void {
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let start = 0;
    let base = 0;
    const onStart = (event: TouchEvent): void => {
      start = event.touches.length === 2 ? spread(event.touches) : 0;
      base = view.current?.fontSize() ?? readFontSize();
    };
    const onMove = (event: TouchEvent): void => {
      if (event.touches.length !== 2 || start <= 0) return;
      const ratio = spread(event.touches) / start;
      if (Number.isFinite(ratio) && ratio > 0) writeFontSize(clampFontSize(base * ratio));
    };
    const onEnd = (): void => { start = 0; };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: true });
    el.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [box, view]);
}
