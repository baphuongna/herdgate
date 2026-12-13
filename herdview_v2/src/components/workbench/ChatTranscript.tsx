"use client";

/*
 * The transcript part of the Chat view (ticket 18, sketch a-chat): the conversation as the agent's own
 * session file records it. A user line is a bubble on the right; assistant text sits left under the agent's
 * mark; tool calls are ONE row each (icon, summary, duration, tick or error), folded into one card while they
 * run in a row, and open on click to show input and output. Nothing is invented: when the host has no
 * session file for the pane (a plain shell, an SSH machine) the view says so and offers the terminal.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AgentMark } from "@/components/shell/AgentMark";
import { Icon, PencilEdit02Icon, File01Icon, CommandLineIcon, Search01Icon, Folder01Icon, Tick02Icon } from "@/screens/app-shell";
import type { TranscriptEntry, TranscriptToolBody } from "@/lib/protocol/transcript-read";
import type { TranscriptState } from "./use-transcript";

const MONO = "font-mono text-(length:--aui-text-12)";

/** Inline `code` and **bold** in an agent's prose; a line that starts with `- ` or `* ` hangs as a bullet.
 *  Nothing else is interpreted (no HTML, no links, no headings). */
export function proseOf(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`\n]+`|\*\*[^*\n]+\*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const token = m[0];
    const key = `t${i++}`;
    if (token.startsWith("`")) out.push(<code key={key} className={`rounded-(--aui-radius-sm) bg-(--aui-subtle) px-1 ${MONO}`}>{token.slice(1, -1)}</code>);
    else out.push(<strong key={key} className="font-semibold text-(--aui-ink)">{token.slice(2, -2)}</strong>);
    last = m.index + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Lines of the prose, with `- `/`* ` lines drawn as bullets (a hanging marker, no list markup). */
export function Prose({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let key = 0;
  const flushPara = () => {
    if (para.length === 0) return;
    blocks.push(<p key={`p${key++}`} className="m-0 whitespace-pre-wrap">{proseOf(para.join("\n"))}</p>);
    para = [];
  };
  for (const line of lines) {
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    if (bullet) {
      flushPara();
      blocks.push(
        <div key={`b${key++}`} className="flex gap-2 pl-3">
          <span className="shrink-0 text-(--aui-muted)" aria-hidden="true">•</span>
          <span className="min-w-0 whitespace-pre-wrap break-words">{proseOf(bullet[1]!)}</span>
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

export function MessageBubble({ text, mine }: { text: string; mine: boolean }) {
  return (
    <div
      className={
        mine
          ? "max-w-[78%] self-end whitespace-pre-wrap break-words rounded-xl rounded-br-sm border border-(--aui-border) bg-(--aui-raise) px-3.5 py-2.5 text-(length:--aui-text-13) text-(--aui-ink)"
          : "max-w-[92%] text-(length:--aui-text-13) leading-relaxed text-(--aui-ink)"
      }
    >
      {mine ? text : <Prose text={text} />}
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

/** One tool call: a row that opens to its input and output (fetched by id when opened; the list itself is light). */
export function ToolRow({ entry, last, loadBody }: {
  entry: Extract<TranscriptEntry, { kind: "tool" }>;
  last: boolean;
  loadBody: (id: string) => Promise<TranscriptToolBody | null>;
}) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState<TranscriptToolBody | null>(null);
  const [loading, setLoading] = useState(false);
  const tone = entry.status === "error" ? "text-(--aui-danger)" : entry.status === "running" ? "text-(--aui-info)" : "text-(--aui-success)";
  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && body === null && entry.hasBody) {
      setLoading(true);
      try { setBody(await loadBody(entry.id)); } finally { setLoading(false); }
    }
  };
  const rowClass = "flex min-h-8 w-full items-center gap-2 px-3 py-1.5 text-left text-(length:--aui-text-12) text-(--aui-text) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--aui-focus)";
  const openable = entry.hasBody ? "hover:bg-(--aui-subtle)" : "cursor-default";
  return (
    <div className={last ? "" : "border-b border-(--aui-border)"}>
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
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-(--aui-info)" />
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
          ) : <p className="m-0 text-(--aui-muted)">—</p>}
        </div>
      ) : null}
    </div>
  );
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
}

/** Groups consecutive tool calls into one card; user and assistant lines stand alone. */
export function TranscriptList({ entries, seed, program, loadBody }: { entries: readonly TranscriptEntry[]; seed: string; program: string | null; loadBody: (id: string) => Promise<TranscriptToolBody | null> }) {
  const rows: ReactNode[] = [];
  let tools: Extract<TranscriptEntry, { kind: "tool" }>[] = [];
  const flush = (key: string) => {
    if (tools.length === 0) return;
    rows.push(
      <div key={key} data-testid="chat-tool-card" className="overflow-hidden rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-surface)">
        {tools.map((t, i) => <ToolRow key={`${key}:${t.id}`} entry={t} last={i === tools.length - 1} loadBody={loadBody} />)}
      </div>,
    );
    tools = [];
  };
  entries.forEach((e, i) => {
    if (e.kind === "tool") { tools.push(e); return; }
    flush(`tools-${i}`);
    if (e.kind === "user") rows.push(<MessageBubble key={`u-${i}`} text={e.text} mine />);
    else {
      rows.push(
        <div key={`a-${i}`} className="flex items-start gap-2.5">
          <div className="pt-1"><AgentMark tone="idle" seed={program ?? seed} /></div>
          <div className="min-w-0 flex-1"><MessageBubble text={e.text} mine={false} /></div>
        </div>,
      );
    }
  });
  flush("tools-end");
  return <>{rows}</>;
}

/** Keeps the newest line in view while the transcript grows, unless the reader scrolled up to read. */
export function useFollowBottom(dep: unknown) {
  const ref = useRef<HTMLDivElement | null>(null);
  const stick = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [dep]);
  return {
    ref,
    onScroll: () => { const el = ref.current; if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; },
    jump: () => { const el = ref.current; if (el) { stick.current = true; el.scrollTop = el.scrollHeight; } },
    stuck: () => stick.current,
  };
}

export type { TranscriptState };
