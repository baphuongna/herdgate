"use client";

/*
 * The transcript part of the Chat view (ticket 18, sketch a-chat): the conversation as the agent's own
 * session file records it. A user line is a bubble on the right; assistant text sits left under the agent's
 * mark; tool calls are ONE row each (icon, summary, duration, tick or error), folded into one card while they
 * run in a row, and open on click to show input and output. Nothing is invented: when the host has no
 * session file for the pane (a plain shell, an SSH machine) the view says so and offers the terminal.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, PencilEdit02Icon, File01Icon, CommandLineIcon, Search01Icon, Folder01Icon, Tick02Icon, Image01Icon } from "@/screens/app-shell";
import { formatDuration } from "@/lib/client/chat-display";
import { useT } from "@/lib/i18n";
import type { TranscriptEntry, TranscriptToolBody } from "@/lib/protocol/transcript-read";
import type { TranscriptState } from "./use-transcript";
import { TESTID } from "../../../scripts/testids.ts";
import { arrivedSince, atEnd, followCount, jumpBehavior, prefersReducedMotion } from "@/ui/chat/follow-bottom";
import { fileLinkOf, splitFileLinks, type FileLink } from "@/lib/client/file-links";
import { stabilize } from "@/lib/client/markdown-stabilize";
import { FileRef, ProseBlocks, proseBlocksOf, type OpenFileAt } from "@/ui/chat/prose-blocks";
import { prosePath } from "@/ui/chat/prose-path";
import { useIndicatorMotion } from "@/ui/motion/use-indicator-motion";

export type LoadImage = (id: string, n: number) => Promise<string | null>;

/** The image at full size, over everything: Escape or the backdrop closes, the close button is focused on open. */
function Lightbox({ src, alt, onClose }: { src: string; alt: string; onClose(): void }) {
  const { t } = useT();
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={alt} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-2 bg-black/80 p-4" onClick={onClose} data-testid={TESTID.workbench.chatLightbox}>
      <img src={src} alt={alt} className="max-h-[88vh] max-w-[94vw] rounded-(--aui-radius-md) object-contain shadow-lg" onClick={(event) => event.stopPropagation()} />
      <button ref={close} type="button" className="rounded-(--aui-radius-sm) bg-white/15 px-3 py-1.5 text-(length:--aui-text-12) font-medium text-white hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-(--aui-focus)" onClick={onClose}>
        {t("chat.image.close")}
      </button>
    </div>
  );
}

/** One image of an entry: a chip naming it; opened, it fetches the image in chunks and shows it at full size.
 *  A tool row opens its images as thumbnails (fetched when the row opens); a user line shows chips. */
function ImageChip({ n, thumbnail, onOpen }: { n: number; thumbnail?: string; onOpen(): void }) {
  const { t } = useT();
  const label = t("chat.image.open", { n: n + 1 });
  if (thumbnail) return <button type="button" aria-label={label} className="max-h-40 max-w-[60%] overflow-hidden rounded-(--aui-radius-sm) border border-(--aui-border) focus-visible:outline-2 focus-visible:outline-(--aui-focus)" onClick={onOpen}><img src={thumbnail} alt={label} className="block max-h-40 object-contain" /></button>;
  return (
    <button type="button" aria-label={label} data-testid={TESTID.workbench.chatImage} className="inline-flex min-h-7 items-center gap-1 rounded-full border border-(--aui-border) bg-(--aui-subtle) px-2.5 text-(length:--aui-text-12) text-(--aui-text) hover:bg-(--aui-raise) focus-visible:outline-2 focus-visible:outline-(--aui-focus)" onClick={onOpen}>
      <Icon icon={Image01Icon} size={14} />
      <span>{t("chat.image.one")}</span>
    </button>
  );
}

/** The images of one entry (none drawn when `count` is 0). `eager`: fetch now (a tool row just opened); else on click. */
export function TranscriptImages({ id, count, loadImage, eager }: { id: string; count: number; eager?: boolean; loadImage: LoadImage }) {
  const { t } = useT();
  const [urls, setUrls] = useState<(string | null)[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!eager || count === 0 || urls.length > 0) return;
    let alive = true;
    setBusy(true);
    void (async () => {
      const got: (string | null)[] = [];
      for (let n = 0; n < count; n++) got.push(await loadImage(id, n));
      if (alive) { setUrls(got); setBusy(false); setFailed(got.some((u) => u === null)); }
    })();
    return () => { alive = false; };
  }, [id, count, eager, loadImage]); // urls is deliberately absent: fetch once per entry
  if (count === 0) return null;
  const show = async (n: number) => {
    const have = urls[n];
    if (have) { setOpen(have); return; }
    setBusy(true);
    const url = await loadImage(id, n);
    setBusy(false);
    if (url) { setUrls((prev) => { const next = [...prev]; next[n] = url; return next; }); setOpen(url); }
    else setFailed(true);
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {Array.from({ length: count }, (_, n) => (
          <ImageChip key={n} n={n} thumbnail={urls[n] ?? undefined} onOpen={() => void show(n)} />
        ))}
        {busy ? <span className="text-(length:--aui-text-11) text-(--aui-muted)">{t("chat.image.loading")}</span> : null}
        {!busy && failed ? <span className="text-(length:--aui-text-11) text-(--aui-muted)">{t("chat.image.failed")}</span> : null}
      </div>
      {open ? <Lightbox src={open} alt={t("chat.image.open", { n: urls.indexOf(open) + 1 })} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

const MONO = "font-mono text-(length:--aui-text-12)";

/** Inline `code` and **bold** in an agent's prose, a file reference as a link; a line that starts with `- ` or `* ` hangs as a bullet. */
export function proseOf(text: string, root: string, onOpenFile: OpenFileAt): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`\n]+`|\*\*[^*\n]+\*\*|[^`*\n]+|\n)/g;
  let i = 0;
  const ref = (link: FileLink & { text: string }) => <FileRef key={`f${i++}`} link={link} onOpenFile={onOpenFile} />;
  for (const match of text.matchAll(re)) {
    const token = match[0];
    if (token.startsWith("`")) {
      const link = fileLinkOf(token.slice(1, -1), root);
      out.push(link ? ref({ ...link, text: token.slice(1, -1) }) : <code key={`t${i++}`} className={`rounded-(--aui-radius-sm) bg-(--aui-subtle) px-1 ${MONO}`}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("**")) out.push(<strong key={`t${i++}`} className="font-semibold text-(--aui-ink)">{token.slice(2, -2)}</strong>);
    else for (const part of splitFileLinks(token, root)) out.push(part.kind === "link" ? ref(part) : part.text);
  }
  return out;
}

/** Lines of the prose: today's look for a one-paragraph text (a hanging marker, no list markup); the model's blocks otherwise. A live text (`live`) is stabilized first. */
export function Prose({ text, root, live = false, onOpenFile }: { text: string; root: string; live?: boolean; onOpenFile: OpenFileAt }) {
  const shown = live ? stabilize(text) : text;
  if (prosePath(shown) === "blocks") return <ProseBlocks blocks={proseBlocksOf(shown)} root={root} onOpenFile={onOpenFile} />;
  const lines = shown.split("\n");
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let key = 0;
  const flushPara = () => {
    if (para.length === 0) return;
    blocks.push(<p key={`p${key++}`} className="m-0 whitespace-pre-wrap">{proseOf(para.join("\n"), root, onOpenFile)}</p>);
    para = [];
  };
  for (const line of lines) {
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    if (bullet) {
      flushPara();
      blocks.push(
        <div key={`b${key++}`} className="flex gap-2 pl-3">
          <span className="shrink-0 text-(--aui-muted)" aria-hidden="true">•</span>
          <span className="min-w-0 whitespace-pre-wrap break-words">{proseOf(bullet[1]!, root, onOpenFile)}</span>
        </div>,
      );
      continue;
    }
    if (line.trim() === "") { flushPara(); continue; }
    para.push(line);
  }
  flushPara();
  return <div className="flex flex-col gap-1.5">{blocks}</div>;
}

export function MessageBubble({ text, mine, images, rowKey, turn, root = "", live = false, onOpenFile = () => {} }: { text: string; mine: boolean; images?: ReactNode; rowKey?: string; turn?: string; /** The pane's root (file references in the agent's words). */ root?: string; /** The text is still being written: its open constructs are closed for the reader. */ live?: boolean; onOpenFile?: OpenFileAt }) {
  return (
    <div
      data-row-key={rowKey}
      data-turn={turn}
      className={
        mine
          ? "flex max-w-[78%] flex-col gap-2 self-end rounded-xl rounded-br-sm border border-(--aui-border) bg-(--aui-raise) px-3.5 py-2.5 text-(length:--aui-text-13) text-(--aui-ink)"
          : "flex max-w-[92%] flex-col gap-2 text-(length:--aui-text-13) leading-relaxed text-(--aui-ink)"
      }
    >
      {text ? <div className="whitespace-pre-wrap break-words">{mine ? text : <Prose text={text} root={root} live={live} onOpenFile={onOpenFile} />}</div> : null}
      {images}
    </div>
  );
}

function iconFor(name: string) {
  const n = name.toLowerCase();
  if (/edit|write|update|patch/.test(n)) return PencilEdit02Icon;
  if (/read|file|glob|grep|ls|find|view|cat|search/.test(n)) return n.includes("search") || n.includes("grep") ? Search01Icon : File01Icon;
  if (/ls|list|dir|tree/.test(n)) return Folder01Icon;
  return CommandLineIcon;
}

/** The tool row's classes — shared with the learn-04 turn summary (K8: same rail, no new colour). */
export const TOOL_ROW_CLASS = "flex min-h-8 w-full items-center gap-2 px-3 py-1.5 text-left text-(length:--aui-text-12) text-(--aui-text) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--aui-focus)";
const CARD_CLASS = "overflow-hidden rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface)";

/** One tool call: a row that opens to its input and output (fetched by id when opened; the list itself is light). learn-04: `open` can be the list's (a turn with an open row stays open under Collapse turns). */
export function ToolRow({ entry, last, loadBody, loadImage, open: controlled, onOpenChange }: {
  entry: Extract<TranscriptEntry, { kind: "tool" }>;
  last: boolean;
  loadBody: (id: string) => Promise<TranscriptToolBody | null>;
  loadImage: LoadImage;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const motion = useIndicatorMotion();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = controlled ?? ownOpen;
  const [body, setBody] = useState<TranscriptToolBody | null>(null);
  const [loading, setLoading] = useState(false);
  const tone = entry.status === "error" ? "text-(--aui-danger)" : entry.status === "running" ? "text-(--aui-info)" : "text-(--aui-success)";
  const toggle = async () => {
    const next = !open;
    if (onOpenChange) onOpenChange(next); else setOwnOpen(next);
    if (next && body === null && entry.hasBody) {
      setLoading(true);
      try { setBody(await loadBody(entry.id)); } finally { setLoading(false); }
    }
  };
  const rowClass = TOOL_ROW_CLASS;
  const openable = entry.hasBody ? "hover:bg-(--aui-subtle)" : "cursor-default";
  return (
    <div data-entry={entry.id} className={last ? "" : "border-b border-(--aui-border)"}>
      <button
        type="button"
        aria-expanded={open}
        disabled={!entry.hasBody}
        onClick={() => void toggle()}
        className={`${rowClass} ${openable}`}
      >
        <Icon icon={iconFor(entry.name)} size={14} />
        <span className="min-w-0 flex-1 truncate">
          <span className="font-medium text-(--aui-ink)">{entry.summary}</span>
          {entry.truncated ? <span className="text-(--aui-muted)"> · …</span> : null}
        </span>
        {entry.durationMs !== null ? <span className={`shrink-0 tabular-nums text-(--aui-muted) ${MONO}`}>{formatDuration(entry.durationMs)}</span> : null}
        {entry.status === "running" ? (
          <span className="shrink-0" aria-label="running">
            <span data-motion={motion} className="hv-pulse h-2 w-2 shrink-0 rounded-full inline-block bg-(--aui-info)" />
          </span>
        ) : entry.status === "error" ? (
          <span className={`shrink-0 text-xs font-semibold ${tone}`}>✕</span>
        ) : (
          <span className={`shrink-0 ${tone}`} aria-hidden="true"><Icon icon={Tick02Icon} size={14} /></span>
        )}
      </button>
      {open ? (
        <div className="flex flex-col gap-2 px-3 pb-3 text-(length:--aui-text-12)">
          {loading ? <p className="m-0 text-(--aui-muted)">…</p> : body ? (
            <>
              {body.input ? <pre className="m-0 max-h-48 overflow-auto rounded-(--aui-radius-sm) bg-(--aui-subtle) p-2.5 whitespace-pre-wrap break-words text-(--aui-ink)">{body.input}</pre> : null}
              {body.output ? <pre className={`m-0 max-h-64 overflow-auto rounded-(--aui-radius-sm) bg-(--aui-page) p-2.5 whitespace-pre-wrap break-words ${entry.status === "error" ? "text-(--aui-danger)" : "text-(--aui-text)"}`}>{body.output}</pre> : null}
              {body.truncated ? <p className="m-0 text-(length:--aui-text-11) text-(--aui-muted)">…</p> : null}
            </>
          ) : entry.imageCount === 0 ? <p className="m-0 text-(--aui-muted)">—</p> : null}
          <TranscriptImages id={entry.id} count={entry.imageCount} loadImage={loadImage} eager />
        </div>
      ) : null}
    </div>
  );
}

export function useFollowBottom(dep: unknown, ids?: readonly string[]) {
  const ref = useRef<HTMLDivElement | null>(null);
  const stick = useRef(true);
  const jumping = useRef(false);
  const seen = useRef<ReadonlySet<string> | null>(null);
  const [state, setState] = useState<{ stuck: boolean; newCount: number }>({ stuck: true, newCount: 0 });
  useEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
    // how many lines this change brought: the ids not seen at the last change when the caller names them, else one (a version)
    const arrived = ids === undefined ? 1 : arrivedSince(seen.current, ids);
    if (ids !== undefined) seen.current = new Set(ids);
    setState((prev) => (stick.current && prev.newCount === 0 ? prev : { stuck: stick.current, newCount: followCount(prev.newCount, stick.current, arrived) }));
  }, [dep]); // eslint-disable-line react-hooks/exhaustive-deps -- `ids` is read, not a trigger
  const settle = (): void => {
    const el = ref.current;
    if (!el) return;
    const end = atEnd(el.scrollTop, el.scrollHeight, el.clientHeight);
    if (jumping.current && !end) return;
    jumping.current = false;
    stick.current = end;
    setState((prev) => (prev.stuck === end && (end || prev.newCount === 0) ? prev : { stuck: end, newCount: end ? 0 : prev.newCount }));
  };
  return {
    ref,
    stuck: state.stuck,
    newCount: state.newCount,
    onScroll: settle,
    jump: () => {
      const el = ref.current;
      if (!el) return;
      stick.current = true;
      jumping.current = true;
      el.scrollTo({ top: el.scrollHeight, behavior: jumpBehavior(prefersReducedMotion()) });
      setState((prev) => (prev.stuck && prev.newCount === 0 ? prev : { stuck: true, newCount: 0 }));
    },
  };
}

export type { TranscriptState };
