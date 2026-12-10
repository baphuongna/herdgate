"use client";

/*
 * One live terminal: xterm over the adapter's stream (ticket 07, job 1). A thin React wrapper around
 * `lib/client/attach.ts` `mountXterm`, which owns bytes, order, IME, Telex, paste and the focus lease (frozen, copied
 * from v1: this file adds no behaviour to them). What it owns is the lifecycle:
 *  - the xterm DOM node is mounted ONCE per (pane, host hello, reopen) and is never rebuilt by a theme change, a tab
 *    switch or a sibling's update: no prop that changes on those events is in the effect's dependency list, and the
 *    wrapper is keyed by pane key by its parent. `data-mount` counts mounts so a suite can assert it.
 *  - a stream that ends says why and offers Reopen; a read-only scope says why input is off (`composer.readOnly`).
 *  - Mod+F opens the find bar over the pane (`attachSearch` via `view.find`); the selection copy never leaves the page.
 * The padding sits on an outer box and xterm mounts in an inner one (the fit addon subtracts only `.xterm`'s own
 * padding; v1 measured the grid running 0.8 px into the padding otherwise): the frame's rule, kept.
 * xterm's colour slots (`theme`) are set by `attach.ts` (v1's THEME, frozen); `--aui-*` has no 1:1 slot for ANSI 0-15,
 * so the pane keeps its own palette and only the surrounding chrome follows the theme tokens.
 * Base: badge, button, text-field. Kit: none.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { isFindShortcut, type FindResults, type TerminalFinder } from "@/lib/client/find-keys";
import { useHost, useSession } from "@/lib/client/hosts";
import { clampFontSize, readFontSize, writeFontSize } from "@/lib/client/read-options";
import { subscribePrefs } from "@/lib/client/prefs";
import { useT } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Two fingers moving apart or together scale the font (A18): the distance between the first two touches. */
const spread = (touches: TouchList): number => {
  const a = touches[0];
  const b = touches[1];
  return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
};

export interface TerminalViewProps {
  terminal: Terminal;
  meta?: TerminalMeta;
  autoFocus: boolean;
  onFocused?: () => void;
  /** The view reports whether the stream is live, for the pane's status and for input gating. */
  onLive?: (live: boolean) => void;
  /** Exposes the focus call to the key row and the composer. */
  onHandle?: (handle: { focus: () => void; copy: () => string } | null) => void;
}

export function TerminalView({ terminal, meta, autoFocus, onFocused, onLive, onHandle }: TerminalViewProps) {
  const { t } = useT();
  const session = useHost();
  const { hello } = useSession();
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<{ dispose(): void; focus(): void; getSelection(): string; setFontSize(size: number): void; fontSize(): number; applyReading(): void } | null>(null);
  const [live, setLive] = useState(false);
  const [ended, setEnded] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [mounts, setMounts] = useState(0);
  const [inputError, setInputError] = useState<string | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [finder, setFinder] = useState<TerminalFinder | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FindResults>({ index: -1, count: 0 });
  const [selected, setSelected] = useState(false);
  const [copyNote, setCopyNote] = useState<string | null>(null);
  const { backend, id, key } = terminal;
  const native = backend === "tui";
  const piLatest = useRef(false);
  piLatest.current = native && meta?.agentName?.toLowerCase() === "pi";
  const autoFocusNow = useRef(autoFocus);
  autoFocusNow.current = autoFocus;
  const focusedNow = useRef(onFocused);
  focusedNow.current = onFocused;
  const liveNow = useRef(onLive);
  liveNow.current = onLive;
  const handleNow = useRef(onHandle);
  handleNow.current = onHandle;

  useLayoutEffect(() => {
    const container = box.current;
    setLive(false);
    setEnded(null);
    setInputError(null);
    liveNow.current?.(false);
    if (!container || !hello?.attachStreamIds || !hello.backends.some((b) => b.backend === backend && b.online)) return;
    let dispose: (() => void) | undefined;
    let cancelled = false;
    let loading = false;
    const ready = (): boolean => session.state.hello === hello && session.state.status === "online" && session.state.syncStatus === "ready";
    const start = (): void => {
      if (cancelled || loading || dispose || !ready()) return;
      loading = true;
      void import("@/lib/client/attach").then(({ mountXterm }) => {
        loading = false;
        if (cancelled || !ready()) return;
        const target = session.terminal(key);
        if (target?.id !== id || target.backend !== backend) return;
        const mounted = mountXterm(container, session, target, (reason) => {
          if (cancelled || session.state.hello !== hello) return;
          setLive(false);
          liveNow.current?.(false);
          setEnded(reason);
        }, {
          autoFocus: autoFocusNow.current,
          interactive: true,
          onFocused: () => focusedNow.current?.(),
          piLatest: () => piLatest.current,
          onReady: () => {
            if (cancelled) return;
            setLive(true);
            liveNow.current?.(true);
          },
          onInputError: (message: string | null) => { if (!cancelled) setInputError(message); },
          onSelectionChange: (value: boolean) => { if (!cancelled) setSelected(value); },
        });
        dispose = mounted.dispose;
        view.current = mounted;
        setFinder(mounted.find);
        setMounts((count) => count + 1);
        handleNow.current?.({ focus: mounted.focus, copy: mounted.getSelection });
      }).catch((error: unknown) => {
        loading = false;
        if (cancelled) return;
        setLive(false);
        setEnded(errorText(error));
      });
    };
    const unsubscribe = session.listen(start);
    start();
    return () => {
      cancelled = true;
      unsubscribe();
      view.current = null;
      handleNow.current?.(null);
      setFinder(null);
      setSelected(false);
      dispose?.();
    };
    // Only the identity of the pane, the host's hello and a reopen rebuild the terminal.
  }, [backend, id, key, hello, retry, session]);

  // A changed reading preference lands on the live xterm without a remount (A18/A19/A23/A27).
  useEffect(() => subscribePrefs(() => {
    view.current?.applyReading();
    view.current?.setFontSize(readFontSize());
  }), []);

  // A pinch writes the per-screen font size; the same size feeds both the live grid and the mirror.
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
  }, []);

  useEffect(() => finder?.onResults(setResults), [finder]);
  useEffect(() => () => finder?.clear(), [finder]);

  const copySelection = async (): Promise<void> => {
    const text = view.current?.getSelection();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopyNote(t("pane.copy"));
    } catch (error) {
      setCopyNote(errorText(error));
    }
  };
  const closeFind = (): void => {
    setFindOpen(false);
    finder?.clear();
    view.current?.focus();
  };
  const readOnly = hello?.scope !== undefined && hello.scope !== "act";

  if (hello && !hello.attachStreamIds) {
    return <p role="status" className="m-0 p-3 text-sm text-(--aui-muted)">{t("pane.opening")}</p>;
  }

  return (
    <div
      className="relative flex h-full min-h-0 flex-col bg-(--aui-page)"
      data-testid={TESTID.workbench.paneTerminal}
      data-live={live || undefined}
      data-mount={mounts}
      data-key={key}
      onKeyDownCapture={(event) => {
        if (!isFindShortcut(event)) return;
        event.preventDefault();
        event.stopPropagation();
        setFindOpen(true);
      }}
    >
      {readOnly && <p data-testid={TESTID.workbench.scopeNote} className="m-0 border-b border-(--aui-border) px-3 py-1 text-xs text-(--aui-muted)">{t("composer.readOnly")}</p>}
      {findOpen && (
        <form
          data-testid={TESTID.workbench.find}
          role="search"
          aria-label={t("pane.find")}
          className="flex items-center gap-1 border-b border-(--aui-border) px-2 py-1"
          onSubmit={(event) => {
            event.preventDefault();
            finder?.next(query);
          }}
          onKeyDown={(event) => { if (event.key === "Escape") closeFind(); }}
        >
          <TextField aria-label={t("pane.find")} value={query} autoFocus onChange={(event) => { setQuery(event.target.value); if (event.target.value) finder?.next(event.target.value); else finder?.clear(); }} />
          <span aria-live="polite" className="text-xs text-(--aui-muted)">{results.count > 0 ? `${Math.max(results.index + 1, 0)}/${results.count}` : ""}</span>
          <Button type="button" size="sm" variant="secondary" onClick={() => finder?.previous(query)}>↑</Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => finder?.next(query)}>↓</Button>
          <Button type="button" size="sm" variant="secondary" onClick={closeFind}>×</Button>
        </form>
      )}
      <div className="relative min-h-0 flex-1">
        <div className="h-full overflow-hidden px-1.5 py-1">
          <div ref={box} data-testid={native ? "herdr-native-terminal" : undefined} className="h-full" />
        </div>
        {selected && (
          <Button type="button" size="sm" variant="secondary" className="absolute right-2 top-2" onClick={() => void copySelection()}>
            {copyNote ?? t("pane.copySelection")}
          </Button>
        )}
        {ended && (
          <div data-testid={TESTID.workbench.ended} className="absolute inset-x-0 bottom-0 flex items-center gap-2 border-t border-(--aui-border) bg-(--aui-surface) px-3 py-2 text-xs text-(--aui-muted)">
            <Badge tone="warning">{t("status.offline")}</Badge>
            <span className="truncate">{ended}</span>
            <Button type="button" size="sm" variant="secondary" className="ml-auto" data-testid={TESTID.workbench.reopen} onClick={() => setRetry((count) => count + 1)}>
              {t("pane.refresh")}
            </Button>
          </div>
        )}
      </div>
      {inputError && <p role="alert" data-testid={TESTID.workbench.inputError} className="m-0 px-3 py-1 text-xs text-(--aui-danger)">{inputError}</p>}
    </div>
  );
}
