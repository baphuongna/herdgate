/* tui: the pane's own screen on xterm.js as a mirror of Herdr (no live stream in 0.9.5), with find and jump to bottom. */
import { TerminalComposer, type ComposerHandle } from "./TerminalComposer";
import type { Drafts } from "./shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, Bot, Check, Copy, Keyboard, RefreshCw, Search } from "lucide-react";
import { Button } from "@confluence/components/button/index";
import { IconButton } from "@confluence/components/icon-button/index";
import { SegmentedControl, type SegmentOption } from "@confluence/components/segmented-control/index";
import { ThinkingLoader } from "@confluence/components/thinking-loader/index";
import { Tooltip } from "@confluence/components/tooltip/index";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { session, useSession } from "@/lib/client/session";
import { paneReadsFor, paneText, FOCUSED_POLL_MS } from "@/lib/client/workbench-reads";
import { TerminalInputQueue, type InputItem } from "@/lib/client/input-queue";
import { isFindShortcut, isScrolledUp, type TerminalFinder } from "@/lib/client/find-keys";
import { clampFontSize, historyLinesFor, shouldFold, writeFold, writeFontSize, writeHistoryLines } from "@/lib/client/read-options";
import { INPUT_MODE_PREF, asInputMode, inputModeAllowsDirect, useStoredPref } from "@/lib/client/input-mode";
import { TerminalFindBar } from "@/components/TerminalFindBar";
import { ReadingTools, useReadingOptions } from "./ReadingTools";
import type { TuiTerminal } from "@/lib/client/attach";
import { errorText } from "./shared";

/**
 * A15: the History label names the count in force, so a phone that asked for 2000 lines reads
 * "History (2000)" — the count itself is chosen in the reading tools.
 */
const viewOptions = (historyLines: number): SegmentOption<"viewport" | "history">[] => [
  { value: "viewport", label: "Viewport" },
  { value: "history", label: `History (${historyLines})` },
];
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

export function TuiTerminalView({ terminal, meta, canAct, drafts, autoFocus, compact, grid, onDrop }: {
  terminal: Terminal;
  meta?: TerminalMeta;
  canAct: boolean;
  drafts: Drafts;
  autoFocus: boolean;
  compact: boolean;
  /** The pane's grid in cells, from the Herdr layout. */
  grid: { cols: number; rows: number };
  onDrop(message: string): void;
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
  const [scrolledUp, setScrolledUp] = useState(false);
  const [folded, setFolded] = useState(false);
  const reading = useReadingOptions();
  const openFind = (): void => { setFindOpen(true); setFindToken((n) => n + 1); };
  const scroller = useRef<HTMLDivElement>(null);
  const interactiveRef = useRef(false);
  const { status, hello, syncStatus } = useSession();
  const paneId = terminal.id;
  const key = terminal.key;
  const reads = paneReadsFor(session);
  const canRead = status === "online" && !!hello?.backends.some((b) => b.backend === "tui" && b.online) && syncStatus !== "syncing";
  const [inputMode] = useStoredPref<string>(INPUT_MODE_PREF, "auto");
  const interactive = canAct && mode === "viewport" && inputModeAllowsDirect(asInputMode(inputMode));
  interactiveRef.current = interactive;
  const blocked = terminal.status?.state === "blocked";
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
        onInputError: setInputError,
        onSelectionChange: (selected) => {
          if (selected) {
            updateSelection("selected");
            setCopyError(null);
          } else if (copySelection.current !== "changed") updateSelection("none");
        },
        onSelectionInvalidated: () => updateSelection("changed"),
        onFocus: (on) => { focusedRef.current = on; if (on) reads.invalidate(paneId); },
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
    const sync = (): void => setFolded(shouldFold(applyReading.current.fold, el.getBoundingClientRect().width));
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    sync();
    return () => observer.disconnect();
  }, [mounted, reading.fold]);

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

  // A18: a pinch writes `s2.fontSize`, which lands on the mirror (as its ceiling) or on the live grid
  // (as a fit). A read-scope mirror never sends the resulting size anywhere.
  useLayoutEffect(() => {
    if (!mounted) return;
    const el = ref.current;
    if (!el) return;
    let start = 0;
    let base = 0;
    const onStart = (event: TouchEvent): void => {
      start = event.touches.length === 2 ? spread(event.touches) : 0;
      base = applyReading.current.fontSize;
    };
    const onMove = (event: TouchEvent): void => {
      if (event.touches.length !== 2 || start <= 0) return;
      const ratio = spread(event.touches) / start;
      if (!Number.isFinite(ratio) || ratio <= 0) return;
      const next = clampFontSize(base * ratio);
      if (next === applyReading.current.fontSize) return;
      // A pinch is a read gesture: it changes the drawing and never the pane's grid.
      writeFontSize(next);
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
  }, [mounted]);

  useLayoutEffect(() => {
    // A different source is a different copy target. A refresh of the same source is not.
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
    const onRead = (result: unknown) => {
      if (cancelled) return;
      const ansi = paneText(result);
      // A21: an unchanged screen is not written again — an idle pane costs no parse and no repaint,
      // and a fresh, different screen is always drawn whole (no partial frame is skipped).
      setError(null); // An identical successful read still clears an earlier read error.
      if (ansi === drawn) return;
      drawn = ansi;
      view.write(ansi, () => {
        if (cancelled) return;
        lastPlain.current = ansi.replace(ANSI, "");
        setAt(Date.now());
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

  // The page scrolls the mirror's rows; "jump to the bottom" (A14) is offered only while scrolled back.
  // xterm renders a frame after the write callback, so watch the sizes rather than the write itself.
  useEffect(() => {
    const el = scroller.current;
    const content = el?.firstElementChild;
    if (!el || !content) return;
    const sync = (): void => setScrolledUp(isScrolledUp(el));
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    observer.observe(content);
    sync();
    return () => observer.disconnect();
  }, [mounted]);

  const copyLabel = selection === "none" ? "Copy visible output" : "Copy selection";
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

  return (
    <div className="flex h-full min-h-0 flex-col bg-(--hv-terminal)">
      <div className="flex flex-wrap items-center gap-2 border-b border-(--aui-border) bg-(--hv-rail)/60 px-3 py-1.5 text-[12px] text-(--aui-muted)">
        <SegmentedControl aria-label="Pane view" size="sm" options={viewOptions(reading.historyLines)} value={mode} onChange={setMode} />
        <span className="text-[11px]" title={at ? `Last update ${new Date(at).toLocaleTimeString()}` : undefined}>
          {error ? "update failed" : !canRead ? "paused" : mode === "history" ? (at ? "on demand" : "reading…") : at ? "Live" : "opening…"}
        </span>
        {folded && mode === "viewport" && <span className="hv-s2-badge" title={`Wrapped to the screen (${grid.cols} columns folded)`}>Fold</span>}
        {terminal.status?.state === "working" && (
          <ThinkingLoader variant="plain" size="sm" phases={[terminal.status.msg ?? `${meta?.agentName ?? "Agent"} working…`]} />
        )}
        <span className="ml-auto flex items-center gap-2">
          <code className="hidden font-(--aui-font-mono) text-[11px] sm:inline">{grid.cols}×{grid.rows}</code>
          <ReadingTools
            showHistory
            fold={folded}
            onFold={() => writeFold(folded ? "off" : "on")}
            historyLines={reading.historyLines}
            onHistoryLines={(lines) => { writeHistoryLines(lines); setReload((n) => n + 1); }}
          />
          <Tooltip content="Find in pane (Mod+F)">
            <IconButton size="sm" label="Find in pane" icon={<Search className="size-3.5" aria-hidden="true" />} disabled={!mounted} onClick={openFind} />
          </Tooltip>
          <Tooltip content={copyLabel}>
            <IconButton
              size="sm"
              label={copyLabel}
              icon={copied ? <Check className="size-3.5 text-(--aui-success)" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
              onClick={() => void copyOutput()}
              disabled={!at}
            />
          </Tooltip>
          <Tooltip content="Read the pane again now">
            <IconButton size="sm" label="Re-read pane" icon={<RefreshCw className="size-3.5" aria-hidden="true" />} disabled={!canRead} onClick={() => (mode === "viewport" ? reads.invalidate(paneId) : setReload((n) => n + 1))} />
          </Tooltip>
          <IconButton label="Keyboard" size="sm" icon={<Keyboard className="size-3.5" aria-hidden="true" />} disabled={!mounted || mode !== "viewport" || !canAct} onClick={openKeyboard} />
          <Button size="sm" variant="ghost" onClick={() => setShowComposer((v) => !v)}>
            {showComposer ? "Hide bar" : "Prompt bar"}
          </Button>
        </span>
      </div>

      {blocked && !showComposer && (
        <div className="flex items-center gap-2 border-b border-(--aui-border) bg-(--aui-warning-soft) px-3 py-1.5 text-xs text-(--aui-warning)">
          <Bot className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">Agent waiting — reply in the pane, or use the prompt bar.</span>
          <Button size="sm" variant="secondary" onClick={() => setShowComposer(true)}>Reply…</Button>
        </div>
      )}
      {copyError && <p role="alert" className="m-0 px-3 py-1 text-xs text-(--aui-danger)">{copyError}</p>}
      {error && <p role="alert" className="m-0 px-3 py-1 text-xs text-(--aui-danger)">Could not read pane: {error}</p>}
      {inputError && (
        <p role="alert" className="m-0 px-3 py-1 text-xs text-(--aui-danger)">
          Input was not delivered: {inputError}
          <Button size="sm" variant="ghost" className="ml-2" onClick={() => setInputError(null)}>Dismiss</Button>
        </p>
      )}
      {findOpen && <TerminalFindBar finder={finder} focusToken={findToken} onClose={() => { setFindOpen(false); term.current?.focus(); }} />}
      <div className="relative min-h-0 flex-1" onKeyDownCapture={(event) => { if (isFindShortcut(event)) { event.preventDefault(); event.stopPropagation(); openFind(); } }}>
        <div ref={scroller} className="h-full overflow-auto" onScroll={(event) => setScrolledUp(isScrolledUp(event.currentTarget))}>
          <div ref={ref} className={folded ? "hv-tui-terminal hv-s2-fold min-h-full px-1.5 py-1" : "hv-tui-terminal min-h-full px-1.5 py-1"} aria-label="Herdr pane terminal" />
        </div>
        {scrolledUp && (
          <Button size="sm" variant="secondary" className="absolute bottom-3 right-3 shadow" icon={<ArrowDown className="size-3.5" aria-hidden="true" />} aria-label="Jump to bottom" onClick={() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })}>
            Jump to bottom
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
