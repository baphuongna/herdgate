/* Herdr's own screen on xterm.js: the snapshot mirror, or the native stream's grid. */
import { TerminalComposer, type ComposerHandle } from "./TerminalComposer";
import type { Drafts } from "./shared";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { useDecisionInput } from "@/components/chat/DecisionCard";
import { Button } from "@confluence/components/button/index";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { session, useSession } from "@/lib/client/session";
import { paneReadsFor, paneText, FOCUSED_POLL_MS } from "@/lib/client/workbench-reads";
import { TerminalInputQueue, type InputItem } from "@/lib/client/input-queue";
import { isFindShortcut, type TerminalFinder } from "@/lib/client/find-keys";
import { clampFontSize, historyLinesFor, shouldFold, writeFontSize, writeHistoryLines } from "@/lib/client/read-options";
import { INPUT_MODE_PREF, asInputMode, inputModeAllowsDirect, useStoredPref } from "@/lib/client/input-mode";
import { TerminalFindBar } from "@/components/TerminalFindBar";
import { useReadingOptions } from "./ReadingTools";
import { PaneToolbar, type PaneToolbarActions, type PaneToolbarBand, type PaneToolbarState } from "./PaneToolbar";
import type { TuiTerminal } from "@/lib/client/attach";
import { errorText } from "./shared";
import { useT } from "@/lib/i18n";

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b[()][0-9A-Za-z]|\x1b[=>78]/g;

/** A18: two fingers moving apart or together scale the terminal font (half-pixel steps, clamped). */
const PINCH_STEP = 0.5;
const spread = (touches: TouchList): number => {
  const a = touches[0];
  const b = touches[1];
  if (!a || !b) return 0;
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
};

/**
 * tui: the pane's own screen on xterm.js. Herdr 0.9.5 has no live stream, so the viewport is
 * re-read as ANSI (right after every key, fast while focused) and redrawn whole on the pane's
 * real `cols×rows`; this side never resizes the pane. Keys go back as Herdr key names or raw
 * bytes, in the order typed; a paste goes through Herdr so bracketed paste stays correct.
 */
type CopySelection = "none" | "selected" | "changed";

export function TuiTerminalView({ terminal, meta, canAct, drafts, autoFocus, compact, grid, onDrop, band, onFocused, fit = false }: {
  terminal: Terminal;
  meta?: TerminalMeta;
  canAct: boolean;
  drafts: Drafts;
  autoFocus: boolean;
  compact: boolean;
  /** The pane's grid in cells, from the Herdr layout. */
  grid: { cols: number; rows: number };
  onDrop(message: string): void;
  /** The band a drawn tab layout shares between its panes: given, this pane publishes its reading
   * toolbar's state and actions there instead of drawing the toolbar itself (the band shows the
   * focused pane's). Left out, the toolbar is drawn inline above the mirror. */
  band?: PaneToolbarBand;
  /** The mirror took the keyboard focus – in a tab layout that is the pane the header now describes. */
  onFocused?(): void;
  /** Scale the whole grid into the box instead of folding it: a pane of a drawn tab layout is narrow
   * by design, and a folded pane there would not read as the TUI's pane. */
  fit?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const term = useRef<TuiTerminal | null>(null);
  const queue = useRef<TerminalInputQueue | null>(null);
  const focusedRef = useRef(false);
  const lastPlain = useRef("");
  const copySelection = useRef<CopySelection>("none");
  const [selection, setSelection] = useState<CopySelection>("none");
  const updateSelection = (next: CopySelection) => {
    copySelection.current = next;
    setSelection(next);
  };
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [mode, setMode] = useState<"viewport" | "history">("viewport");
  const [browsing, setBrowsing] = useState(false);
  const historyOffset = useRef(0); // Pixels back from the live end on the first wheel/swipe.
  const liveDrawn = useRef(false);
  const changeMode = (next: "viewport" | "history") => {
    historyOffset.current = 0;
    setBrowsing(false);
    setMode(next);
  };
  const browseHistory = (offset: number) => {
    historyOffset.current = Math.max(1, offset);
    setBrowsing(true);
    setMode("history");
  };
  const [error, setError] = useState<string | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [showComposer, setShowComposer] = useState(compact);
  const [reload, setReload] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findToken, setFindToken] = useState(0);
  const [finder, setFinder] = useState<TerminalFinder | null>(null);
  const [folded, setFolded] = useState(false);
  const reading = useReadingOptions();
  const { t } = useT();
  const [zoomOnFocus, setZoomOnFocus] = useState(false);
  const openFind = (): void => { setFindOpen(true); setFindToken((n) => n + 1); };
  const scroller = useRef<HTMLDivElement>(null);
  const interactiveRef = useRef(false);
  const { hello } = useSession();
  const paneId = terminal.id;
  const key = terminal.key;
  const reads = paneReadsFor(session);
  const [inputMode] = useStoredPref<string>(INPUT_MODE_PREF, "auto");
  const interactive = canAct && mode === "viewport" && inputModeAllowsDirect(asInputMode(inputMode));
  interactiveRef.current = interactive;
  const piLatest = useRef(false);
  piLatest.current = canAct && mode === "viewport" && meta?.agentName?.toLowerCase() === "pi";
  // B05: the toolbar's Keyboard button opens whatever takes the keys in this device's mode — the
  // mirror in `direct`, the composer's draft when the device types on the input line. Opening the
  // draft also unhides the prompt bar, and the token re-runs the focus once the bar has mounted.
  const composer = useRef<ComposerHandle | null>(null);
  const [draftFocus, setDraftFocus] = useState(0);
  useEffect(() => {
    if (draftFocus && showComposer) composer.current?.focusDraft();
  }, [draftFocus, showComposer]);
  const openKeyboard = (): void => {
    if (interactive) term.current?.focus();
    else {
      setShowComposer(true);
      setDraftFocus((n) => n + 1);
    }
  };

  useLayoutEffect(() => {
    const container = ref.current;
    if (!container) return;
    let disposed = false;
    let view: TuiTerminal | null = null;
    setInputError(null);
    const pending = new TerminalInputQueue(
      async (item) => {
        const live = session.terminal(key) ?? terminal;
        if (session.state.hello !== hello) throw new Error("Terminal connection changed");
        if (item.kind === "keys") await session.sendKeys(live, item.keys);
        else if ("submit" in item) await session.sendPromptOrText(live, item.text, { submit: true });
        else if ("asAgentPrompt" in item) await session.sendPromptOrText(live, item.text, { asAgentPrompt: true });
        else if (item.kind === "paste") await session.sendPaste(live, item.text);
        else await session.sendText(live, item.text);
      },
      {
        onError: (err, dropped) => {
          if (!disposed) setInputError(dropped ? `${err.message} — ${dropped} item${dropped === 1 ? "" : "s"} dropped` : err.message);
        },
        onDrop: (err) => onDrop(`${paneId}: ${err.message}`),
      },
    );
    queue.current = pending;
    // Session invalidates after delivery; a pre-send read competes with input and may still be stale.
    const take = (item: InputItem) => pending.push(item);
    void import("@/lib/client/attach").then(({ mountTuiTerminal }) => {
      if (disposed) return;
      view = mountTuiTerminal(container, {
        cols: grid.cols, rows: grid.rows, interactive: false,
        onData: take,
        onPaste: (text) => take({ kind: "paste", text }),
        piLatest: () => session.canAct && piLatest.current,
        onInputError: setInputError,
        onZoomHint: setZoomOnFocus,
        onSelectionChange: (selected) => {
          if (selected) {
            updateSelection("selected");
            setCopyError(null);
          } else if (copySelection.current !== "changed") updateSelection("none");
        },
        onSelectionInvalidated: () => updateSelection("changed"),
        onFocus: (on) => { focusedRef.current = on; if (on) { reads.invalidate(paneId); onFocused?.(); } },
      });
      term.current = view;
      view.setInteractive(interactiveRef.current);
      setFinder(view.find);
      setMounted(true);
    }).catch((err) => { if (!disposed) setError(errorText(err)); });
    return () => {
      disposed = true;
      pending.dispose();
      queue.current = null;
      view?.dispose();
      term.current = null;
      focusedRef.current = false;
      setFinder(null);
      setMounted(false);
    };
    // One terminal and queue per pane/connection. Grid and input mode are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paneId, hello]);

  useLayoutEffect(() => { if (mounted) term.current?.setInteractive(interactive); }, [interactive, mounted]);

  const applyReading = useRef(reading);
  applyReading.current = reading;
  // A05: `auto` folds a phone-width pane, so the container's own width decides; a resize only re-reads it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = (): void => setFolded(!fit && shouldFold(applyReading.current.fold, el.getBoundingClientRect().width));
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    sync();
    return () => observer.disconnect();
  }, [mounted, reading.fold, fit]);

  // A05/A15/A19/A23/A27: every reading preference lands on the mounted mirror (and, at most, re-reads
  // the pane's history length); none of them reaches a backend. The History read depends on
  // `reading.historyLines`, so that effect reads it from the ref rather than re-running on each change.
  useLayoutEffect(() => {
    if (!mounted) return;
    // A18: the pinch's ceiling for the mirror; the fitting scale still keeps an unfolded grid in view.
    if (folded) term.current?.setFontRange(reading.fontSize - 2, reading.fontSize);
    term.current?.setFold(folded);
    term.current?.applyReading();
  }, [mounted, folded, reading.fontFamily, reading.lineHeight, reading.cursor, reading.cursorBlink, reading.screenReader, reading.fontSize]);

  useLayoutEffect(() => {
    if (mounted) term.current?.setFitFocus(mode === "viewport" ? (fit ? autoFocus : true) : null);
  }, [mounted, fit, mode, autoFocus]);

  // A18: a pinch writes `s2.fontSize`, which lands on the mirror (as its ceiling) or on the live grid
  // (as a fit). A read-scope mirror never sends the resulting size anywhere.
  useLayoutEffect(() => {
    if (!mounted) return;
    const el = ref.current;
    if (!el) return;
    let start = 0;
    let base = 0;
    let swipe: { x: number; y: number } | null = null;
    const onStart = (event: TouchEvent): void => {
      start = event.touches.length === 2 ? spread(event.touches) : 0;
      base = applyReading.current.fontSize;
      const box = scroller.current;
      const finger = event.touches[0];
      swipe = mode === "viewport" && event.touches.length === 1 && box && box.scrollHeight - box.clientHeight <= 8
        ? { x: finger.clientX, y: finger.clientY } : null;
    };
    const onMove = (event: TouchEvent): void => {
      if (swipe && event.touches.length === 1) {
        const finger = event.touches[0];
        const dy = finger.clientY - swipe.y;
        if (dy > 24 && dy > Math.abs(finger.clientX - swipe.x)) {
          swipe = null;
          browseHistory(dy);
        }
      }
      if (event.touches.length !== 2 || start <= 0) return;
      const ratio = spread(event.touches) / start;
      if (!Number.isFinite(ratio) || ratio <= 0) return;
      const next = clampFontSize(base * ratio);
      if (next === applyReading.current.fontSize) return;
      // A pinch is a read gesture: it changes the drawing and never the pane's grid.
      writeFontSize(next);
    };
    const onEnd = (): void => { start = 0; swipe = null; };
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
  }, [mounted, mode]);

  useLayoutEffect(() => {
    // A different source is a different copy target. A refresh of the same source is not.
    liveDrawn.current = false;
    term.current?.write("");
    lastPlain.current = "";
    updateSelection("none");
    clearTimeout(copyTimer.current);
    setCopyError(null);
    setCopied(false);
    setAt(null);
  }, [paneId, hello, mode, mounted]);

  useLayoutEffect(() => {
    const view = term.current;
    if (!mounted || !view) return;
    let cancelled = false;
    let drawn: string | undefined;
    if (mode === "viewport") view.resize(grid.cols, grid.rows);
    setError(null);
    let scrollFrame = 0;
    const onRead = (result: unknown) => {
      if (cancelled) return;
      const ansi = paneText(result);
      // A21: an unchanged screen is not written again — an idle pane costs no parse and no repaint,
      // and a fresh, different screen is always drawn whole (no partial frame is skipped).
      setError(null); // An identical successful read still clears an earlier read error.
      if (ansi === drawn) return;
      const box = scroller.current;
      const before = box?.scrollTop ?? 0;
      // The outer DOM box, not xterm's buffer, scrolls a folded or overflowing mirror.
      const follow = mode === "viewport" && box &&
        (!liveDrawn.current || box.scrollHeight - box.clientHeight - before <= 2);
      drawn = ansi;
      view.write(ansi, () => {
        if (cancelled) return;
        lastPlain.current = ansi.replace(ANSI, "");
        setAt(Date.now());
        if (follow) {
          cancelAnimationFrame(scrollFrame);
          scrollFrame = requestAnimationFrame(() => {
            if (cancelled) return;
            liveDrawn.current = true;
            const end = box.scrollHeight - box.clientHeight;
            // Respect a scroll up that happened while the frame was being painted.
            if (box.scrollTop >= Math.min(before, end) - 2) box.scrollTop = end;
          });
        }
        if (mode === "history" && historyOffset.current > 0) requestAnimationFrame(() => {
          if (cancelled || !scroller.current) return;
          const box = scroller.current;
          box.scrollTop = Math.max(0, box.scrollHeight - box.clientHeight - historyOffset.current);
          historyOffset.current = 0;
        });
      });
    };
    const onError = (err: unknown) => { if (!cancelled) setError(errorText(err)); };
    const isVisible = () => !document.hidden && !!ref.current?.getClientRects().length;
    const resume = () => { if (isVisible()) reads.invalidate(paneId); };
    const unwatch = mode === "viewport" ? reads.watch(paneId, {
      source: "visible",
      format: "ansi",
      intervalMs: () => (focusedRef.current ? FOCUSED_POLL_MS : 700),
      isVisible, onRead, onError,
    }) : undefined;
    if (unwatch) document.addEventListener("visibilitychange", resume);
    if (mode === "history") {
      // A15: the offered counts are the ones the envelope carries in one frame; a wide pane gets fewer
      // lines than asked for rather than a frame the socket would close on.
      const lines = historyLinesFor(applyReading.current.historyLines, grid.cols);
      void session.rpc("tui", "pane.read", { pane_id: paneId, source: "recent", lines, format: "ansi" })
        .then(onRead, onError);
    }
    return () => {
      cancelled = true;
      cancelAnimationFrame(scrollFrame);
      if (unwatch) {
        document.removeEventListener("visibilitychange", resume);
        unwatch();
      }
    };
  }, [paneId, hello, reads, mode, reload, mounted, grid.cols, grid.rows]);

  useEffect(() => {
    if (!autoFocus || !canAct || compact || !mounted) return;
    const active = document.activeElement;
    const typing = active instanceof HTMLElement && !active.closest(".xterm") && active.matches("input, textarea, select, [contenteditable=true]");
    if (typing || document.querySelector("dialog[open]")) return;
    term.current?.focus();
  }, [autoFocus, canAct, compact, mode, mounted, paneId]);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  const copyOutput = async (): Promise<void> => {
    const selected = term.current?.getSelection();
    if ((selection !== "none" || copySelection.current !== "none") && !selected) {
      setCopied(false);
      setCopyError("Selection changed — select again");
      return;
    }
    const value = selected || lastPlain.current;
    if (!value) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      setCopied(false);
      setCopyError(errorText(err));
    }
  };

  // The reading toolbar is this pane's state (mode, find, copy, composer) in one entry. Drawn
  // inline above the mirror, it is a child of this view; in a drawn tab layout the entry is
  // published to the tab's band, whose single toolbar serves whichever pane is focused.
  useDecisionInput(key, mode, mounted, (text) =>
    queue.current?.enqueue({ kind: "paste", text, submit: true }) ?? Promise.reject(new Error("Terminal input is closed")));
  const toolbarState = useMemo<PaneToolbarState>(() => ({
    key, paneId, terminal, meta, grid: { cols: grid.cols, rows: grid.rows },
    mode, at, error, folded, mounted, selection, copied, copyError, showComposer, canAct,
  }), [key, paneId, terminal, meta, grid.cols, grid.rows, mode, at, error, folded, mounted, selection, copied, copyError, showComposer, canAct]);
  // The actions are stable for the life of the view and always reach the latest render's closures.
  const handlers = useRef({ changeMode, openFind, copyOutput, openKeyboard, reread: () => (mode === "viewport" ? reads.invalidate(paneId) : setReload((n) => n + 1)) });
  handlers.current = { changeMode, openFind, copyOutput, openKeyboard, reread: () => (mode === "viewport" ? reads.invalidate(paneId) : setReload((n) => n + 1)) };
  const toolbarActions = useMemo<PaneToolbarActions>(() => ({
    setMode: (next) => handlers.current.changeMode(next),
    openFind: () => handlers.current.openFind(),
    copyOutput: () => handlers.current.copyOutput(),
    toggleComposer: () => setShowComposer((v) => !v),
    openKeyboard: () => handlers.current.openKeyboard(),
    reread: () => handlers.current.reread(),
    historyLines: (lines) => { writeHistoryLines(lines); setReload((n) => n + 1); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);
  useLayoutEffect(() => { band?.publish({ s: toolbarState, a: toolbarActions }); }, [band, toolbarState, toolbarActions]);

  return (
    <div className={fit && mode === "viewport" ? "hv-fit flex h-full min-h-0 flex-col bg-(--hv-terminal)" : "flex h-full min-h-0 flex-col bg-(--hv-terminal)"}>
      {band === undefined && <PaneToolbar s={toolbarState} a={toolbarActions} />}

      {copyError && <p role="alert" className="m-0 px-3 py-1 text-xs text-(--aui-danger)">{copyError}</p>}
      {error && <p role="alert" className="m-0 px-3 py-1 text-xs text-(--aui-danger)">Could not read pane: {error}</p>}
      {inputError && (
        <p role="alert" className="m-0 px-3 py-1 text-xs text-(--aui-danger)">
          Input was not delivered: {inputError}
          <Button size="sm" variant="ghost" className="ml-2" onClick={() => setInputError(null)}>Dismiss</Button>
        </p>
      )}
      {findOpen && <TerminalFindBar finder={finder} focusToken={findToken} onClose={() => { setFindOpen(false); term.current?.focus(); }} />}
      <div className="hv-term-body relative min-h-0 flex-1" onKeyDownCapture={(event) => { if (isFindShortcut(event)) { event.preventDefault(); event.stopPropagation(); openFind(); } }}>
        {zoomOnFocus && <span className="hv-zoom-on-focus" title={t("pane.zoomOnFocus")}>{t("pane.zoomOnFocus")}</span>}
        <div ref={scroller} className="hv-term-scroll h-full overflow-auto"
          onWheelCapture={(event) => {
            if (event.ctrlKey || event.metaKey || !event.deltaY) return;
            // Let the browser scroll the mirror, not xterm's private (and replaced each poll) buffer.
            event.stopPropagation();
            const box = event.currentTarget;
            if (mode === "viewport" && event.deltaY < 0 && box.scrollTop <= 1) {
              const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? box.clientHeight : 1;
              browseHistory(-event.deltaY * scale);
            }
          }}>
          {/* Only the live view is fitted; History is allowed to grow into the native scroll box. */}
          <div ref={ref} className={folded ? "hv-tui-terminal hv-s2-fold min-h-full px-1.5 py-1" : fit && mode === "viewport" ? "hv-tui-terminal h-full px-1.5 py-1" : "hv-tui-terminal min-h-full px-1.5 py-1"} aria-label="Herdr pane terminal" />
        </div>
        {browsing && (
          <Button size="sm" variant="secondary" className="hv-back-to-live shadow" icon={<ArrowDown className="size-3.5" aria-hidden="true" />} aria-label="Back to live" onClick={() => changeMode("viewport")}>
            Back to live
          </Button>
        )}
      </div>

      {showComposer && <TerminalComposer terminal={terminal} meta={meta} canAct={canAct && mounted} drafts={drafts} ref={composer}
        onFocusTerminal={() => term.current?.focus()}
        getSelection={() => term.current?.getSelection() ?? ""}
        hasSelection={selection === "selected"}
        enqueue={(item) => queue.current?.enqueue(item) ?? Promise.reject(new Error("Terminal input is closed"))} />}
    </div>
  );
}
