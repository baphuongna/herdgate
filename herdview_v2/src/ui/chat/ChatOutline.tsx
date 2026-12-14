/*
 * learn-05: the chat outline (from Paseo's chat outline: a rail of ticks, one per prompt, capped, partitioned
 * proportionally; hover or keyboard opens the list of prompts; a touch tap opens the list, mouse and keyboard jump).
 * The model is `lib/client/chat-outline.ts`; this file draws the rail on the chat view's right edge, keeps the tick of
 * the prompt in view current from the scroller's offsets, and jumps to a bubble on request. Desktop only.
 */
import { compactAge } from "@/components/shell/shell-format";
import { useMediaQuery } from "@/lib/client/use-media-query";
import { OUTLINE_EDGE_PX, outlineTicks, promptInView, promptsOf, showOutline, tickIndexOf } from "@/lib/client/chat-outline";
import { useT } from "@/lib/i18n";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { jumpBehavior } from "@/ui/chat/follow-bottom";
import type { TranscriptEntry } from "@/lib/protocol/transcript-read";

export const OUTLINE_MIN_VIEW_PX = 480;
/** The list: 320 px wide, at most eleven rows of 28 px. */
const LIST_WIDTH = "w-80";
const LIST_MAX = "max-h-80";

const reducedMotion = (): boolean => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const rowOf = (scroller: HTMLElement, id: string): HTMLElement | null => scroller.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(id)}"]`);

/** Whether the rail is shown: desktop (≥ 1 024 px), the chat view ≥ 480 px wide, at least three prompts. */
export function useOutlineShown(entries: readonly TranscriptEntry[], scroller: RefObject<HTMLDivElement | null>): boolean {
  const desktop = useMediaQuery("(min-width: 1024px)");
  const [wide, setWide] = useState(false);
  const prompts = useMemo(() => promptsOf(entries).length, [entries]);
  useEffect(() => {
    const el = scroller.current?.parentElement ?? null;
    if (!el) return;
    const update = (): void => setWide(el.getBoundingClientRect().width >= OUTLINE_MIN_VIEW_PX);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [scroller]);
  return desktop && wide && showOutline(prompts);
}

export function ChatOutline({ entries, scroller, shown }: { entries: readonly TranscriptEntry[]; scroller: RefObject<HTMLDivElement | null>; shown: boolean }) {
  const { t } = useT();
  const prompts = useMemo(() => promptsOf(entries), [entries]);
  const ticks = useMemo(() => outlineTicks(prompts.length), [prompts.length]);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [anchorY, setAnchorY] = useState(0);
  const railRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const touch = useRef(false);

  // the prompt in view, from the scroller's offsets: on scroll (once a frame), on a change of rows, on a resize
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el || prompts.length === 0) return;
    const origin = el.getBoundingClientRect().top - el.scrollTop;
    const tops = prompts.map((p) => { const node = rowOf(el, p.id); return node ? node.getBoundingClientRect().top - origin : Number.POSITIVE_INFINITY; });
    const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - OUTLINE_EDGE_PX;
    setActive(promptInView(tops, el.scrollTop, el.clientHeight, atEnd));
  }, [scroller, prompts]);
  useEffect(() => { measure(); }, [measure, shown]);
  useEffect(() => {
    const el = scroller.current;
    if (!shown || !el) return;
    let frame = 0;
    const schedule = (): void => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    el.addEventListener("scroll", schedule, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    observer?.observe(el);
    if (el.firstElementChild) observer?.observe(el.firstElementChild);
    return () => { cancelAnimationFrame(frame); el.removeEventListener("scroll", schedule); observer?.disconnect(); };
  }, [shown, scroller, measure]);
  useEffect(() => { setCursor((c) => { const at = tickIndexOf(ticks, active); return at === -1 ? c : at; }); }, [active, ticks]);
  // the list follows the active row
  useEffect(() => {
    if (!open) return;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-index="${ticks[cursor]?.index ?? 0}"]`);
    row?.scrollIntoView({ block: "nearest" });
  }, [open, cursor, ticks]);

  const jump = useCallback((id: string) => {
    const el = scroller.current;
    const node = el && rowOf(el, id);
    if (!el || !node) return;
    node.scrollIntoView({ block: "start", behavior: jumpBehavior(reducedMotion()) });
  }, [scroller]);

  if (!shown || prompts.length === 0) return null;
  const activeTick = tickIndexOf(ticks, active);
  const railTop = railRef.current?.getBoundingClientRect().top ?? 0;
  const railHeight = railRef.current?.getBoundingClientRect().height ?? 0;
  // the list centres on the tick it was opened from, inside the rail's span
  const top = Math.max(0, Math.min(anchorY - railTop - 160, Math.max(0, railHeight - 320)));
  const hover = (y: number): void => { setAnchorY(y); setOpen(true); };
  const leave = (): void => { if (!railRef.current?.contains(document.activeElement)) setOpen(false); };
  const blur = (event: React.FocusEvent<HTMLElement>): void => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false); };
  const pick = (index: number): void => { jump(prompts[index]!.id); setOpen(false); };
  const onKey = (event: React.KeyboardEvent<HTMLElement>): void => {
    const at = tickIndexOf(ticks, cursor) === -1 ? 0 : cursor;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setCursor((at + (event.key === "ArrowDown" ? 1 : ticks.length - 1)) % ticks.length); setOpen(true); }
    else if (event.key === "Home") { event.preventDefault(); setCursor(0); }
    else if (event.key === "End") { event.preventDefault(); setCursor(ticks.length - 1); }
    else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pick(ticks[at]!.index); }
    else if (event.key === "Escape") { setOpen(false); }
  };
  return (
    <div className="absolute inset-y-5 right-1 z-10 flex" onMouseLeave={leave} onFocus={() => setOpen(true)} onBlur={blur}>
      {open ? (
        <div ref={listRef} data-testid={TESTID.workbench.outlineList} className={`absolute right-full top-0 mr-1 ${LIST_MAX} ${LIST_WIDTH} overflow-y-auto rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface) p-1 shadow-popover`} style={{ top }}>
          {prompts.map((p) => (
            <button key={p.id} type="button" data-index={p.index} aria-current={p.index === active} onClick={() => pick(p.index)}
              className={`flex h-7 w-full items-center gap-2 rounded-(--aui-radius-sm) px-2 text-left text-(length:--aui-text-12) text-(--aui-text) hover:bg-(--aui-subtle) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--aui-focus) ${p.index === active ? "text-(--aui-ink)" : ""}`}>
              <span className="min-w-0 flex-1 truncate">{p.text}</span>
              {compactAge(p.at ? Date.parse(p.at) : null) ? <span className="shrink-0 tabular-nums text-(--aui-muted)">{compactAge(p.at ? Date.parse(p.at) : null)}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      <div
        ref={railRef}
        role="listbox"
        aria-label={t("chat.outline")}
        aria-activedescendant={open ? `outline-${ticks[cursor]?.index ?? 0}` : undefined}
        tabIndex={0}
        data-testid={TESTID.workbench.outline}
        className="flex w-3 flex-col justify-between rounded-(--aui-radius-sm) outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--aui-focus)"
        onMouseEnter={(event) => hover(event.clientY)}
        onKeyDown={onKey}
        onPointerDown={(event) => { touch.current = event.pointerType === "touch"; }}
      >
        {ticks.map((tick, i) => (
          <div
            key={tick.index}
            id={`outline-${tick.index}`}
            role="option"
            aria-selected={i === activeTick}
            data-testid={TESTID.workbench.outlineTick}
            data-index={tick.index}
            title={prompts[tick.index]!.text}
            className="flex h-3 w-3 cursor-pointer items-center justify-center"
            onClick={() => { if (touch.current) { touch.current = false; setCursor(i); setAnchorY(0); setOpen(true); return; } pick(tick.index); }}
          >
            <span aria-hidden="true" className={`h-2 w-0.5 rounded-full ${i === activeTick ? "bg-(--aui-ink)" : "bg-(--aui-border)"}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
