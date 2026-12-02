/* Live hc byte stream or Herdr-rendered native pane stream. */
import { TerminalComposer, type ComposerHandle } from "./TerminalComposer";
import type { Drafts } from "./shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Copy, Keyboard, Search } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import { Button } from "@confluence/components/button/index";
import { EmptyState } from "@confluence/components/empty-state/index";
import { IconButton } from "@confluence/components/icon-button/index";
import { ThinkingLoader } from "@confluence/components/thinking-loader/index";
import { Tooltip } from "@confluence/components/tooltip/index";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { session, useSession } from "@/lib/client/session";
import { isFindShortcut, type TerminalFinder } from "@/lib/client/find-keys";
import { clampFontSize, writeFontSize } from "@/lib/client/read-options";
import { floorFontSize } from "@/lib/client/fit-floor";
import { INPUT_MODE_PREF, asInputMode, inputModeAllowsDirect, useStoredPref } from "@/lib/client/input-mode";
import { TerminalFindBar } from "@/components/TerminalFindBar";
import { useDecisionInput } from "@/components/chat/DecisionCard";
import type { Hello } from "@/lib/protocol";
import { ReadingTools, useReadingOptions } from "./ReadingTools";
import { errorText } from "./shared";
import { PaneToolbar, type PaneToolbarBand, type PaneToolbarEntry } from "./PaneToolbar";

/** A18: two fingers moving apart or together scale the terminal font (half-pixel steps, clamped). */
const spread = (touches: TouchList): number => {
  const a = touches[0];
  const b = touches[1];
  if (!a || !b) return 0;
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
};

export function XtermView({ terminal, meta, canAct, autoFocus, hello, drafts, band, compact, onFocused }: {
  terminal: Terminal; meta?: TerminalMeta; canAct: boolean; autoFocus: boolean; hello: Hello | null; drafts: Drafts;
  band?: PaneToolbarBand; compact?: boolean; onFocused?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const focusTerminal = useRef<(() => void) | null>(null);
  const readingView = useRef<{ applyReading(): void; setFontSize(size: number): void; setDirect(on: boolean): void } | null>(null);
  // B11: what this pane has selected, and the copy that never leaves the page. The live pane has
  // no other copy affordance (its toolbar had Find and Keyboard only), so the selection is the button.
  const getSelection = useRef<(() => string) | null>(null);
  const [selection, setSelection] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reading = useReadingOptions();
  const latest = useRef(reading);
  latest.current = reading;
  const [ended, setEnded] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [grid, setGrid] = useState({ cols: 0, rows: 0 });
  const [inputError, setInputError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [showComposer, setShowComposer] = useState(() => terminal.backend === "tui" && !!compact);
  const [findOpen, setFindOpen] = useState(false);
  const [findToken, setFindToken] = useState(0);
  const [finder, setFinder] = useState<TerminalFinder | null>(null);
  const openFind = (): void => { setFindOpen(true); setFindToken((n) => n + 1); };
  const { backend, id, key } = terminal;
  const { selected } = useSession();
  const native = backend === "tui";
  const piLatest = useRef(false);
  piLatest.current = native && meta?.agentName?.toLowerCase() === "pi";
  const [inputMode] = useStoredPref<string>(INPUT_MODE_PREF, "auto");
  const direct = inputModeAllowsDirect(asInputMode(inputMode));
  const directNow = useRef(direct);
  directNow.current = direct;
  useLayoutEffect(() => { readingView.current?.setDirect(direct); }, [direct]);
  // B05: the toolbar's Keyboard button opens the live grid in `direct`, the composer's draft when
  // the device types on the input line (unhiding the prompt bar with it).
  const composer = useRef<ComposerHandle | null>(null);
  const [draftFocus, setDraftFocus] = useState(0);
  useEffect(() => {
    if (draftFocus && showComposer) composer.current?.focusDraft();
  }, [draftFocus, showComposer]);
  const openKeyboard = (): void => {
    if (direct) focusTerminal.current?.();
    else {
      setShowComposer(true);
      setDraftFocus((n) => n + 1);
    }
  };
  /** B11: copy the selection — a local write to the clipboard, no byte reaches the backend. */
  const copySelection = async (): Promise<void> => {
    const text = getSelection.current?.();
    if (!text) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      setCopied(false);
      setCopyError(errorText(err));
    }
  };
  const focusOnMount = useRef(autoFocus);
  focusOnMount.current = autoFocus;

  useLayoutEffect(() => {
    const container = ref.current;
    setLive(false);
    setEnded(null);
    setInputError(null);
    if (!container || !hello?.attachStreamIds || !hello.backends.some((b) => b.backend === backend && b.online)) return;
    let dispose: (() => void) | undefined;
    let cancelled = false;
    let loading = false;
    const ready = () => session.state.hello === hello && session.state.status === "online" && session.state.syncStatus === "ready";
    const start = () => {
      if (cancelled || loading || dispose || !ready()) return;
      loading = true;
      void import("@/lib/client/attach").then(({ mountXterm }) => {
        loading = false;
        if (cancelled || !ready()) return;
        const target = session.terminal(key);
        if (target?.id !== id || target.backend !== backend) return;
        const view = mountXterm(container, session, target, (reason) => {
          if (!cancelled && session.state.hello === hello) {
            setLive(false);
            setEnded(reason);
          }
        }, {
          autoFocus: focusOnMount.current, interactive: directNow.current, onFocused, piLatest: () => piLatest.current,
          onReady: () => { if (!cancelled) setLive(true); },
          onGrid: native ? (cols, rows) => {
            if (!cancelled) {
              if (ref.current) { ref.current.dataset.gridCols = String(cols); ref.current.dataset.gridRows = String(rows); }
              setGrid({ cols, rows });
            }
          } : undefined,
          onInputError: setInputError, onSelectionChange: (selected) => { if (!cancelled) setSelection(selected); },
        });
        dispose = view.dispose;
        focusTerminal.current = view.focus;
        readingView.current = view;
        getSelection.current = view.getSelection;
        setFinder(view.find);
      }).catch((error) => {
        loading = false;
        if (!cancelled) {
          setLive(false);
          setEnded(errorText(error));
        }
      });
    };
    const unsubscribe = session.listen(start);
    start();
    return () => {
      cancelled = true;
      unsubscribe();
      focusTerminal.current = null;
      readingView.current = null;
      getSelection.current = null;
      setFinder(null);
      setSelection(false);
      dispose?.();
    };
  }, [backend, id, key, hello, retry]);

  // A18/A19/A23/A27: a changed reading preference lands on the live xterm without a remount. Under
  // `read` the view sends nothing back, so a font change cannot become a resize.
  useLayoutEffect(() => {
    readingView.current?.applyReading();
    const box = ref.current?.getBoundingClientRect();
    const fine = !window.matchMedia("(pointer: coarse)").matches;
    const size = fine && box ? floorFontSize({ boxW: box.width, boxH: box.height, cols: 1, rows: 1, focused: selected === key || !band, base: reading.fontSize }) : reading.fontSize;
    readingView.current?.setFontSize(size);
  }, [reading.fontSize, reading.fontFamily, reading.lineHeight, reading.cursor, reading.screenReader, live, selected, key, band]);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  // A18: a pinch writes `s2.fontSize` for this device, for both the live grid and the mirror.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let start = 0;
    let base = 0;
    const onStart = (event: TouchEvent): void => {
      start = event.touches.length === 2 ? spread(event.touches) : 0;
      base = latest.current.fontSize;
    };
    const onMove = (event: TouchEvent): void => {
      if (event.touches.length !== 2 || start <= 0) return;
      const ratio = spread(event.touches) / start;
      if (!Number.isFinite(ratio) || ratio <= 0) return;
      const next = clampFontSize(base * ratio);
      if (next !== latest.current.fontSize) writeFontSize(next);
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
  }, []);

  const nativeToolbar: PaneToolbarEntry = {
    s: { key, paneId: id, terminal, meta, grid, mode: "viewport", native: true, at: live ? 1 : null,
      error: ended, folded: false, mounted: live, selection: selection ? "selected" : "none", copied, copyError, showComposer, canAct },
    a: { setMode: () => {}, openFind, copyOutput: copySelection, toggleComposer: () => setShowComposer((v) => !v),
      openKeyboard, reread: () => {}, historyLines: () => {} },
  };
  useLayoutEffect(() => { if (native) band?.publish(nativeToolbar); });
  // The parent cannot infer readiness from inventory: only this view knows when the attach opened.
  useDecisionInput(key, nativeToolbar.s.mode, live, (text) => session.sendPromptOrText(terminal, text, { submit: true }));

  if (hello && !hello.attachStreamIds) {
    return <EmptyState title="Live stream unavailable" text="Update the Herdview adapter on this host to enable live streams. Inventory and other actions are still available." />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-(--hv-terminal)">
      {native ? !band && <PaneToolbar {...nativeToolbar} /> : <div className="flex items-center gap-2 border-b border-(--aui-border) bg-(--hv-rail)/60 px-3 py-1 text-[11.5px] text-(--aui-muted)">
        <Badge size="sm" tone={live ? "success" : "neutral"} dot live={live}>
          {ended ? "ended" : live ? (canAct ? "Live · interactive" : "Live · input paused") : "Opening live stream…"}
        </Badge>
        {terminal.cwd && <code className="truncate">{terminal.cwd}</code>}
        {terminal.status?.state === "working" && (
          <ThinkingLoader variant="plain" size="sm" phases={[terminal.status.msg ?? "Working…"]} />
        )}
        {live && (
          <span className="ml-auto flex items-center gap-2">
            <ReadingTools />
            <IconButton label="Find in pane" size="sm" icon={<Search className="size-3.5" aria-hidden="true" />} onClick={openFind} />
            <Tooltip content="Copy selection">
              <IconButton
                label="Copy selection"
                size="sm"
                icon={copied ? <Check className="size-3.5 text-(--aui-success)" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                disabled={!selection}
                onClick={() => void copySelection()}
              />
            </Tooltip>
          </span>
        )}
        {live && canAct && (
          <span className="flex items-center gap-2">
            <IconButton label="Keyboard" size="sm" icon={<Keyboard className="size-3.5" aria-hidden="true" />} onClick={openKeyboard} />
            <Button size="sm" variant="ghost" onClick={() => setShowComposer((v) => !v)}>
              {showComposer ? "Hide bar" : "Prompt bar"}
            </Button>
          </span>
        )}
      </div>}

      {findOpen && <TerminalFindBar finder={finder} focusToken={findToken} onClose={() => { setFindOpen(false); focusTerminal.current?.(); }} />}
      <div className="hv-term-body relative min-h-0 flex-1" onKeyDownCapture={(event) => { if (isFindShortcut(event)) { event.preventDefault(); event.stopPropagation(); openFind(); } }}>
        {/* The outer box carries the padding and only clips; xterm mounts in an inner box without
         * padding. The fit addon subtracts only the `.xterm` element's own padding from its parent's
         * size, so with the padding on the mount box the grid ran into the right and bottom padding
         * (measured: 0.8 px and 0.2 px left of 6 px and 4 px) and was clipped there. */}
        <div className="h-full overflow-hidden px-1.5 py-1">
          <div ref={ref} data-testid={native ? "herdr-native-terminal" : undefined} className="h-full" />
        </div>
        {ended && (
          <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 border-t border-(--aui-border) bg-(--hv-page)/95 px-3 py-2 text-[12px] text-(--aui-muted)">
            <Badge tone="warning">stream ended</Badge>
            <span className="truncate">{ended}</span>
            <Button size="sm" variant="secondary" className="ml-auto" onClick={() => setRetry((n) => n + 1)}>
              Reopen stream
            </Button>
          </div>
        )}
      </div>

      {inputError && <p role="alert" className="m-0 px-3 py-1 text-xs text-(--aui-danger)">{inputError}</p>}
      {copyError && <p role="alert" className="m-0 px-3 py-1 text-xs text-(--aui-danger)">{copyError}</p>}
      {showComposer && <TerminalComposer terminal={terminal} meta={meta} canAct={canAct && live} drafts={drafts} ref={composer}
        onFocusTerminal={() => focusTerminal.current?.()}
        enqueue={undefined} />}
    </div>
  );
}
