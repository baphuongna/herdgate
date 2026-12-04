/*
 * A03, the part a pane can answer: a read-only peek at a pane's terminal from the chat shell.
 *
 * The overlay shows the pane's own screen through a *second* reader and never through an attach: the
 * Herdr TUI answers `pane.read {source:"visible", format:"ansi"}` (the same call the mirror makes) and
 * herdr-core answers `terminal.read`. Neither resizes, focuses or sends to the pane, so the peek is
 * only a reading; the views it sits above own the real mirror and are left untouched.
 *
 * A03 also asks to come back to the same reading position. The pane's own number is
 * `PaneInfo.scroll.offset_from_bottom` (Herdr TUI only); a herdr-core terminal reports none, so there the
 * overlay compares this page's own scroll position of the visible mirror and says that it is local. The
 * overlay never scrolls either one: it records the value before it opens and again after it closes.
 */
import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import { Button } from "@tavrix/components/button/index";
import { IconButton } from "@tavrix/components/icon-button/index";
import { fromHcRead, type Terminal, type TerminalMeta } from "@/lib/model.ts";
import { useHost } from "@/lib/client/hosts.ts";
import { compareScroll, peekBaseline, peekReadParams, scrollMark, type PeekBaseline } from "@/lib/client/s7-prefs.ts";
import { paneText } from "@/lib/client/workbench-reads.ts";
import { errorText } from "@/components/terminal/shared";
import "@/styles/s7.css";

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b[()][0-9A-Za-z]|\x1b[=>78]/g;
/** A peek is a glance: read again on a timer only while the document is visible. */
const PEEK_POLL_MS = 2_000;

/**
 * The scroll box of *this* pane's terminal, found from a node inside that pane's frame so a split view
 * never reads the other pane's position. The mirror (TuiTerminalView) scrolls its page container; the
 * live hc grid scrolls xterm's own element. Neither is created or moved here: the dock only reads what
 * it finds, and a pane with no mounted terminal simply has no local position to compare.
 */
function localScroller(from: HTMLElement | null, key: string): HTMLElement | null {
  // The dock sits in the same panel as the terminal view, so the panel is the frame to look inside.
  const frame = from?.parentElement ?? null;
  if (!frame) return null;
  const marked = frame.querySelector<HTMLElement>(`[data-terminal-key="${CSS.escape(key)}"]`);
  if (marked) return marked;
  const mirror = frame.querySelector<HTMLElement>(".hv-tui-terminal");
  if (mirror) return mirror.closest<HTMLElement>(".overflow-auto") ?? mirror;
  return frame.querySelector<HTMLElement>(".xterm .xterm-scrollable-element");
}

export interface PeekProps {
  terminal: Terminal;
  meta?: TerminalMeta;
  /** A node inside this pane's frame, so the local position belongs to this pane and not another. */
  frame?: HTMLElement | null;
  onClose(): void;
}

export function TerminalPeek({ terminal, meta, frame, onClose }: PeekProps) {
  const session = useHost();
  const [text, setText] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const baseline = useRef<PeekBaseline | null>(null);
  const body = useRef<HTMLPreElement>(null);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  // The position is recorded once, when the peek opens (a pane switch mid-peek re-records for the
  // new pane): an offset the pane reports *while the peek is open* never rewrites the baseline, so
  // "kept/moved" is always measured against where the reader was at open, never a moment between.
  useEffect(() => {
    const scroller = localScroller(frame ?? null, terminal.key);
    baseline.current = peekBaseline(baseline.current, terminal.key, {
      ...(meta?.scrollOffset !== undefined ? { herdrOffset: meta.scrollOffset } : {}),
      localOffset: scroller ? scroller.scrollTop : null,
    });
  }, [terminal.key, frame]);

  // One read now, then one per visible tick: `pane.read` is a snapshot the pane answers, not a stream.
  useEffect(() => {
    let cancelled = false;
    const read = async (): Promise<void> => {
      const live = session.terminal(terminal.key);
      if (!live) {
        setError("The pane is no longer in the inventory.");
        return;
      }
      const { method, params } = peekReadParams(live.backend, live.id, 200);
      try {
        const result = await session.rpc(live.backend, method as "pane.read" | "terminal.read", params);
        if (cancelled) return;
        if (live.backend === "tui") {
          setText(paneText(result).replace(ANSI, ""));
          setNote(null);
        } else {
          const view = fromHcRead(result);
          setText(view?.text ?? "");
          setNote(view && !view.complete ? `${view.how ?? "partial read"}${view.why ? `: ${view.why}` : ""}` : null);
        }
        setError(null);
        setAt(Date.now());
      } catch (thrown) {
        if (!cancelled) setError(errorText(thrown));
      }
    };
    void read();
    const timer = setInterval(() => {
      if (!document.hidden) void read();
    }, PEEK_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [terminal.key]);

  // Escape closes the peek and nothing else: the pane under it keeps its keys.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", onKeyDown, true);
    closeRef.current?.focus({ preventScroll: true });
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  /** The baseline this peek's comparisons use: the mark latched when it opened. */
  const atOpen = baseline.current?.mark ?? scrollMark(null);

  const close = (): void => {
    const scroller = localScroller(frame ?? null, terminal.key);
    const after = scrollMark({
      ...(meta?.scrollOffset !== undefined ? { herdrOffset: meta.scrollOffset } : {}),
      localOffset: scroller ? scroller.scrollTop : null,
    });
    setNote(compareScroll(atOpen, after).text);
    onClose();
  };

  const position = compareScroll(atOpen, scrollMark({
    ...(meta?.scrollOffset !== undefined ? { herdrOffset: meta.scrollOffset } : {}),
    localOffset: localScroller(frame ?? null, terminal.key)?.scrollTop ?? null,
  }));

  return (
    <div className="hv-s7-peek" role="dialog" aria-modal="false" aria-labelledby={titleId} data-testid="s7-peek" data-terminal={terminal.key}>
      <div className="hv-s7-peek__bar">
        <Badge size="sm" tone="info">read-only peek</Badge>
        <strong id={titleId}>{meta?.name ?? terminal.label}</strong>
        <code>{terminal.id}</code>
        {at !== null && <span className="hv-s7-note">read {new Date(at).toLocaleTimeString()}</span>}
        <span className="hv-s7-note" data-testid="s7-peek-position">{position.text}</span>
        <IconButton ref={closeRef} size="sm" label="Close peek" icon={<X className="size-3.5" aria-hidden="true" />} onClick={close} className="ml-auto" />
      </div>
      {error && <p className="hv-s7-error" role="alert">{error}</p>}
      {note && <p className="hv-s7-note">{note}</p>}
      {text === null ? (
        <div className="hv-s7-peek__empty">Reading the pane…</div>
      ) : text.trim() === "" ? (
        <div className="hv-s7-peek__empty">The pane reported no text for its visible screen.</div>
      ) : (
        <pre ref={body} className="hv-s7-peek__body" aria-label={`${terminal.label} terminal, read-only`}>{text}</pre>
      )}
      <div className="hv-s7-peek__bar">
        <span className="hv-s7-note">Nothing here resizes, focuses or types into the pane.</span>
        <Button size="sm" variant="ghost" onClick={close}>Close</Button>
      </div>
    </div>
  );
}

/** The dock's control: open the peek for the pane the dock is beside. */
export function PeekButton({ terminal, meta, frame }: { terminal: Terminal; meta?: TerminalMeta; frame?: HTMLElement | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="ghost" aria-haspopup="dialog" onClick={() => setOpen(true)}>Peek terminal</Button>
      {open && <TerminalPeek terminal={terminal} meta={meta} frame={frame} onClose={() => setOpen(false)} />}
    </>
  );
}
