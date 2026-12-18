"use client";

/*
 * One live terminal: xterm over the adapter's stream (ticket 07, job 1). A thin React wrapper around
 * `lib/client/attach.ts` `mountXterm`, which owns bytes, order, IME, Telex, paste and the focus lease (frozen, copied
 * from v1: this file adds no behaviour to them). What it owns is the lifecycle (in `use-terminal-mount.ts`):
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
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { isFindShortcut, type FindResults, type TerminalFinder } from "@/lib/client/find-keys";
import { useSession } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { usePinchFont, useTerminalMount, type TerminalHandle } from "./use-terminal-mount";

type TerminalMount = ReturnType<typeof useTerminalMount>;

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export interface TerminalViewProps {
  terminal: Terminal;
  meta?: TerminalMeta;
  autoFocus: boolean;
  onFocused?: () => void;
  /** The view reports whether the stream is live, for the pane's status and for input gating. */
  onLive?: (live: boolean) => void;
  /** Exposes the focus call to the key row and the composer. */
  onHandle?: (handle: TerminalHandle | null) => void;
}

interface FindBarProps { finder: TerminalFinder | null; onClose(): void; query: string; setQuery(query: string): void }

/** Mod+F's find bar: Enter and the arrows move through the matches, Escape closes it. The query lives in `TerminalView`
 *  (`useFindToggle`): the bar unmounts on close and while the hello has no stream ids, and the query must outlive both. */
function FindBar({ finder, onClose, query, setQuery }: FindBarProps) {
  const { t } = useT();
  const [results, setResults] = useState<FindResults>({ index: -1, count: 0 });
  useEffect(() => finder?.onResults(setResults), [finder]);
  const edit = (value: string): void => {
    setQuery(value);
    if (value) finder?.next(value); else finder?.clear();
  };
  return (
    <form
      data-testid={TESTID.workbench.find}
      role="search"
      aria-label={t("pane.find")}
      className="flex items-center gap-1 border-b border-(--aui-border) px-2 py-1"
      onSubmit={(event) => { event.preventDefault(); finder?.next(query); }}
      onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}
    >
      <TextField aria-label={t("pane.find")} value={query} autoFocus onChange={(event) => edit(event.target.value)} />
      <span aria-live="polite" className="text-xs text-(--aui-muted)">{results.count > 0 ? `${Math.max(results.index + 1, 0)}/${results.count}` : ""}</span>
      <Button type="button" size="sm" variant="secondary" onClick={() => finder?.previous(query)}>↑</Button>
      <Button type="button" size="sm" variant="secondary" onClick={() => finder?.next(query)}>↓</Button>
      <Button type="button" size="sm" variant="secondary" onClick={onClose}>×</Button>
    </form>
  );
}

/** The stream ended: say why and offer Reopen. */
function EndedBar({ reason, onReopen }: { reason: string; onReopen(): void }) {
  const { t } = useT();
  return (
    <div
      data-testid={TESTID.workbench.ended}
      className="absolute inset-x-0 bottom-0 flex items-center gap-2 border-t border-(--aui-border) bg-(--aui-surface) px-3 py-2 text-xs text-(--aui-muted)"
    >
      <Badge tone="warning">{t("status.offline")}</Badge>
      <span className="truncate">{reason}</span>
      <Button type="button" size="sm" variant="secondary" className="ml-auto" data-testid={TESTID.workbench.reopen} onClick={onReopen}>
        {t("pane.refresh")}
      </Button>
    </div>
  );
}

/** The selection copy button: the label shows the result (copied, or why it failed) until the next selection. */
function useCopySelection(view: TerminalMount["view"]) {
  const { t } = useT();
  const [copyNote, setCopyNote] = useState<string | null>(null);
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
  return { copyNote, copySelection };
}

/** Mod+F opens the find bar; closing clears the highlights and gives the focus back to the terminal. */
function useFindToggle(mount: TerminalMount) {
  const { view, finder } = mount;
  const [findOpen, setFindOpen] = useState(false);
  const [query, setQuery] = useState("");
  const closeFind = (): void => {
    setFindOpen(false);
    finder?.clear();
    view.current?.focus();
  };
  return { findOpen, openFind: () => setFindOpen(true), closeFind, query, setQuery };
}

interface TerminalBodyProps {
  box: RefObject<HTMLDivElement | null>;
  backend: Terminal["backend"];
  mount: TerminalMount;
}

/** Watches xterm's scroll viewport — and, for an observed Herdr pane, the padded box around it (spec 2026-12-18-herdview-v2-observed-pane 01) — so a Jump-to-bottom button appears when scrolled up. */
function useScrollBottom(box: RefObject<HTMLDivElement | null>, mounts: number, view: TerminalMount["view"]) {
  const [scrolledUp, setScrolledUp] = useState(false);
  useEffect(() => {
    const vp = box.current?.querySelector<HTMLElement>(".xterm-viewport");
    const outer = box.current?.parentElement ?? undefined;
    if (!vp) { setScrolledUp(false); return; }
    const scrollers = outer ? [vp, outer] : [vp];
    const sync = (): void => {
      const gapOf = (el: HTMLElement): number => el.scrollHeight - el.scrollTop - el.clientHeight;
      if (view.current?.boxPinned) {
        // A Herdr pane observed taller than its box rests on its last row that shows something — attach.ts knows where
        // that is, and the blank rows under it are not "scrolled up" (spec 2026-12-18-herdview-v2-observed-pane 01).
        // What still is: its own viewport scrolled back (a leased pane's scrollback).
        setScrolledUp(!view.current.boxPinned() || gapOf(vp) > 64);
        return;
      }
      setScrolledUp(Math.max(...scrollers.map(gapOf)) > 64);
    };
    sync();
    for (const el of scrollers) el.addEventListener("scroll", sync, { passive: true });
    // A box that stops overflowing while nobody scrolls (a resize, a lease) is at its bottom without a scroll event.
    const observer = outer ? new ResizeObserver(sync) : undefined;
    if (outer && observer) observer.observe(outer);
    return () => {
      for (const el of scrollers) el.removeEventListener("scroll", sync);
      observer?.disconnect();
    };
  }, [box, mounts]);
  const jumpBottom = (): void => {
    // The box first: pinning it is the view's (the next frame keeps it at the bottom).
    const outer = box.current?.parentElement;
    if (outer) outer.scrollTop = outer.scrollHeight;
    // A Herdr pane: the pin is its last row that shows something, and the next frame keeps it there (spec 2026-12-18-…-observed-pane 01).
    view.current?.pinBottom();
    const vp = box.current?.querySelector<HTMLElement>(".xterm-viewport");
    if (vp) vp.scrollTop = vp.scrollHeight;
    setScrolledUp(false);
    view.current?.focus();
  };
  return { scrolledUp, jumpBottom };
}

/** The padded box xterm mounts in, with the selection copy button, jump-to-bottom and the ended bar over it. */
function TerminalBody({ box, backend, mount }: TerminalBodyProps) {
  const { t } = useT();
  const { copyNote, copySelection } = useCopySelection(mount.view);
  const { scrolledUp, jumpBottom } = useScrollBottom(box, mount.mounts, mount.view);
  return (
    <div className="relative min-h-0 flex-1">
      {/* A Herdr pane observed taller than its box (spec 2026-12-18-herdview-v2-observed-pane 01) scrolls here, pinned to the
          bottom. attach.ts lets the box scroll only while the pane is observed: a leased pane keeps its whole width. */}
      {/* attach.ts sets the box's overflow-y itself (a style of its own): "auto" while the pane is observed, "hidden" while leased. */}
      <div className={backend === "tui" ? "h-full overflow-x-hidden px-1.5 py-1" : "h-full overflow-hidden px-1.5 py-1"}>
        <div ref={box} data-testid={backend === "tui" ? "herdr-native-terminal" : undefined} className="h-full" />
      </div>
      {mount.selected && (
        <Button type="button" size="sm" variant="secondary" className="absolute right-2 top-2" onClick={() => void copySelection()}>
          {copyNote ?? t("pane.copySelection")}
        </Button>
      )}
      {scrolledUp && !mount.ended && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          data-testid={TESTID.workbench.jumpBottom}
          className="absolute right-2 bottom-2"
          onClick={jumpBottom}
        >
          {t("pane.jumpBottom")}
        </Button>
      )}
      {mount.ended && <EndedBar reason={mount.ended} onReopen={mount.reopen} />}
    </div>
  );
}

export function TerminalView({ terminal, meta, autoFocus, onFocused, onLive, onHandle }: TerminalViewProps) {
  const { t } = useT();
  const { hello } = useSession();
  const box = useRef<HTMLDivElement>(null);
  const openFindRef = useRef<() => void>(() => {});
  const wrapHandle = useCallback((handle: TerminalHandle | null) => {
    onHandle?.(handle ? { ...handle, openFind: () => openFindRef.current() } : null);
  }, [onHandle]);
  const mount = useTerminalMount(box, { terminal, meta, autoFocus, onFocused, onLive, onHandle: wrapHandle });
  const { finder } = mount;
  const { findOpen, openFind, closeFind, query, setQuery } = useFindToggle(mount);
  openFindRef.current = openFind;
  usePinchFont(box, mount.view);
  useEffect(() => () => finder?.clear(), [finder]);
  const readOnly = hello?.scope !== undefined && hello.scope !== "act";

  if (hello && !hello.attachStreamIds) {
    return <p role="status" className="m-0 p-3 text-sm text-(--aui-muted)">{t("pane.opening")}</p>;
  }

  return (
    <div
      className="relative flex h-full min-h-0 flex-col bg-(--aui-page)"
      data-testid={TESTID.workbench.paneTerminal}
      data-live={mount.live || undefined}
      data-mount={mount.mounts}
      data-key={terminal.key}
      onKeyDownCapture={(event) => {
        if (!isFindShortcut(event)) return;
        event.preventDefault();
        event.stopPropagation();
        openFind();
      }}
    >
      {readOnly && <p data-testid={TESTID.workbench.scopeNote} className="m-0 border-b border-(--aui-border) px-3 py-1 text-xs text-(--aui-muted)">{t("composer.readOnly")}</p>}
      {findOpen && <FindBar finder={finder} onClose={closeFind} query={query} setQuery={setQuery} />}
      <TerminalBody box={box} backend={terminal.backend} mount={mount} />
      {mount.inputError && <p role="alert" data-testid={TESTID.workbench.inputError} className="m-0 px-3 py-1 text-xs text-(--aui-danger)">{mount.inputError}</p>}
    </div>
  );
}
