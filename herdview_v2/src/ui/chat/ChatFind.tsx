/*
 * learn-05: find in chat — the kit FindBar over the loaded entries' visible text (from Paseo's chat find: exact
 * positions, honest about what it searched). The model is `lib/client/chat-find.ts`; this file owns the state
 * (open, query, which match), the chord that opens it and the reveal: the row scrolls into view and flashes.
 */
import { FindBar } from "@/components/kit";
import { chordFromEvent } from "@/lib/client/key-bindings";
import { findInChat, type ChatMatch } from "@/lib/client/chat-find";
import { useT } from "@/lib/i18n";
import { useEffect, useMemo, useState, type RefObject } from "react";
import type { TranscriptEntry } from "@/lib/protocol/transcript-read";
import { TESTID } from "../../../scripts/testids.ts";
import { jumpBehavior } from "@/ui/chat/follow-bottom";

/** What a revealed row wears for a moment (one token each: classList takes no whitespace); Settings' search (ticket 09) should wear the same. */
export const HIT_FLASH_CLASSES: readonly string[] = ["rounded-(--aui-radius-md)", "bg-(--aui-subtle)", "ring-2", "ring-(--aui-focus)"];
export const HIT_FLASH_MS = 1200;
const flash = (el: Element, on: boolean): void => { for (const token of HIT_FLASH_CLASSES) el.classList.toggle(token, on); };

export interface ChatFindState {
  open: boolean;
  query: string;
  setQuery(query: string): void;
  /** The match shown: 0-based into `matches`. */
  current: number;
  matches: readonly ChatMatch[];
  next(): void;
  prev(): void;
  close(): void;
  reveal(): void;
}

/** Ctrl/Cmd+F opens the bar when the key lands outside a field (the composer's own chords go to the pane; the terminal is not this view). */
export function useChatFind(entries: readonly TranscriptEntry[], active: boolean): ChatFindState {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState(0);
  const matches = useMemo(() => findInChat(entries, query), [entries, query]);
  useEffect(() => { setCurrent(0); }, [query]);
  // the poll can shorten the list under the reader: back to the first match
  useEffect(() => { if (current > 0 && current >= matches.length) setCurrent(0); }, [current, matches.length]);
  const step = (dir: 1 | -1): void => { if (matches.length > 0) setCurrent((c) => (c + dir + matches.length) % matches.length); };
  const close = (): void => { setOpen(false); setQuery(""); setCurrent(0); };
  const reveal = (): void => setOpen(true);
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent): void => {
      // Escape closes the bar wherever the focus is (the field's own Escape closes through onClose, which returns the focus to the view)
      if (event.key === "Escape" && open) { event.preventDefault(); close(); return; }
      const chord = chordFromEvent(event);
      if (chord !== "ctrl f" && chord !== "meta f") return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest(`[data-testid="${TESTID.workbench.chatFind}"]`)) {
        event.preventDefault();
        target.closest("input")?.select();
        return;
      }
      // a field keeps its own chords (the composer sends them to the pane in Key mode; the terminal's helper textarea is the terminal's)
      if (target?.closest("input, textarea, select, [contenteditable=true]")) return;
      event.preventDefault();
      reveal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, open]); // eslint-disable-line react-hooks/exhaustive-deps -- `close` is stable in effect

  return { open, query, setQuery, current, matches, next: () => step(1), prev: () => step(-1), close, reveal };
}

const reducedMotion = (): boolean => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The bar over the chat view; a match scrolls its row into view and flashes it. A row the display level folded away
 * is asked for through `onReveal` (the view opens its turn) and found on the next pass (`rowsVersion` changes with it).
 */
export function ChatFindBar({ find, loaded, truncated, root, rowsVersion, onReveal, onClose }: {
  find: ChatFindState;
  /** Entries loaded (the count note never overclaims). */
  loaded: number;
  truncated: boolean;
  root: RefObject<HTMLElement | null>;
  /** Changes whenever the drawn rows may have (a turn opened, the level changed). */
  rowsVersion: string;
  onReveal(entryId: string): void;
  onClose(): void;
}) {
  const { t } = useT();
  const target = find.open && find.matches.length > 0 ? find.matches[find.current] ?? null : null;
  const key = target ? `${target.entryId}:${find.current}:${find.query}` : "";
  useEffect(() => {
    if (!find.open) return;
    document.querySelector<HTMLInputElement>(`[data-testid="${TESTID.workbench.chatFindInput}"]`)?.focus();
  }, [find.open]);
  useEffect(() => {
    if (!target) return;
    const el = root.current?.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(target.entryId)}"], [data-entry="${CSS.escape(target.entryId)}"]`);
    if (!el) { onReveal(target.entryId); return; }
    el.scrollIntoView({ block: "center", behavior: jumpBehavior(reducedMotion()) });
    flash(el, true);
    const timer = setTimeout(() => flash(el, false), HIT_FLASH_MS);
    return () => { clearTimeout(timer); flash(el, false); };
    // `key` carries the target; `rowsVersion` lets a reveal retry once the row exists
  }, [key, rowsVersion, root]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!find.open) return null;
  return (
    <FindBar
      testId={TESTID.workbench.chatFind}
      ids={{ input: TESTID.workbench.chatFindInput, count: TESTID.workbench.chatFindCount, prev: TESTID.workbench.chatFindPrev, next: TESTID.workbench.chatFindNext }}
      query={find.query}
      onQuery={find.setQuery}
      placeholder={t("chat.findPlaceholder")}
      current={find.matches.length > 0 ? find.current + 1 : 0}
      total={find.matches.length}
      note={truncated ? <span className="text-xs text-(--aui-muted)">{t("chat.findScope", { n: loaded })}</span> : null}
      labels={{ count: (current, total) => t("chat.findCount", { current, total }), prev: t("chat.findPrev"), next: t("chat.findNext") }}
      onPrev={find.prev}
      onNext={find.next}
      onClose={onClose}
    />
  );
}
