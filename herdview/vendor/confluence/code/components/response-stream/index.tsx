/* Adapted from Affect UI (components/response-stream-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import "./index.css";

/*
 * Response Stream – one answer through every state: words arriving, stopped and continued from the
 * exact word, failed and retried from there, done with its footer. Steers bend the answer where they
 * landed; queued messages wait their turn. Only whole sentences are announced, never every word.
 */

export type StreamStatus = "streaming" | "stopped" | "failed" | "done";
export type ResponseSteer = { id: string; text: string; kind?: "steer" | "queued" };
export type ResponseBend = { at: number; text?: string };

export type ResponseStreamProps = {
  /** The answer so far – keep appending while it streams */
  text?: string;
  /** Which state the answer is in */
  status?: StreamStatus;
  /** What went wrong, in one sentence */
  error?: string;
  /** Chips above the answer */
  steer?: ResponseSteer[];
  /** Character offsets where a steer bent the answer */
  bends?: ResponseBend[];
  /** Who answers */
  agent?: { id: string; name: string; color?: string; logo?: ReactNode };
  /** The question above the answer */
  prompt?: string;
  /** Time and tokens in the done footer */
  meta?: { tokens?: number; ms?: number };
  onStop?: () => void;
  onContinue?: () => void;
  onRetry?: () => void;
  onDismiss?: () => void;
  onRemoveSteer?: (id: string) => void;
  onCopy?: (text: string) => void;
  onRegenerate?: () => void;
  /** Esc stops a streaming answer, unless focus is in a text field */
  escToStop?: boolean;
  className?: string;
};

const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const DEFAULT_TEXT = "Roll the new billing page out ";

function pattern(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let k = 0; k < 64; k++) {
    const bits = (h >> (k % 26)) & 63;
    const cells = [0, 1, 2].flatMap((r) => [(bits >> (r * 2)) & 1, (bits >> (r * 2 + 1)) & 1, (bits >> (r * 2)) & 1]);
    if (cells.filter(Boolean).length >= 5) return cells;
    h = (h * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

/** Whole words get their own span; a trailing half word is held until it is complete. */
function wordSpans(value: string, streaming: boolean, start: number): ReactNode[] {
  const tokens = value.match(/\S+\s*|\s+/g) ?? [];
  const complete = streaming && tokens.length > 0 && !/\s$/.test(tokens[tokens.length - 1]) ? tokens.slice(0, -1) : tokens;
  return complete.map((token, i) => <span className="ui-rstrc__w" key={start + i}>{token}</span>);
}

/** Split an answer into prose and ``` fenced code blocks. */
function answerParts(value: string, streaming: boolean): ReactNode[] {
  const out: ReactNode[] = [];
  const fence = /```([\w-]*)\n?([\s\S]*?)```/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = fence.exec(value)) !== null) {
    out.push(<div className="ui-rstrc__p" key={`p-${key}`}>{wordSpans(value.slice(cursor, match.index), false, key)}</div>);
    key += 1000;
    out.push(<pre className="ui-rstrc__code" key={`code-${key}`} data-lang={match[1] || undefined}><code>{match[2].replace(/\n$/, "")}</code></pre>);
    key += 1;
    cursor = match.index + match[0].length;
  }
  out.push(<div className="ui-rstrc__p" key={`p-${key}`}>{wordSpans(value.slice(cursor), streaming, key)}</div>);
  return out;
}

export function ResponseStream({
  text = DEFAULT_TEXT,
  status = "streaming",
  error = "Connection lost before the answer was finished.",
  steer = [],
  bends = [],
  agent = { id: "atlas", name: "Atlas" },
  prompt,
  meta = { tokens: 182, ms: 6400 },
  onStop,
  onContinue,
  onRetry,
  onDismiss,
  onRemoveSteer,
  onCopy,
  onRegenerate,
  escToStop = true,
  className,
}: ResponseStreamProps) {
  const [copied, setCopied] = useState(false);
  const chips = Array.isArray(steer) ? steer : [];
  const shown = chips.slice(0, 3);

  useEffect(() => {
    if (!escToStop || status !== "streaming") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
      onStop?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [escToStop, status, onStop]);

  const copy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
    onCopy?.(text);
    setCopied(true);
  };

  const marks = (Array.isArray(bends) ? bends : [])
    .filter((b) => b && Number.isFinite(b.at) && b.at >= 0 && b.at <= text.length)
    .sort((a, b) => a.at - b.at);
  const chunks: { text: string; bend?: ResponseBend; last?: boolean }[] = [];
  let cursor = 0;
  marks.forEach((b) => {
    chunks.push({ text: text.slice(cursor, b.at) });
    chunks.push({ text: "", bend: b });
    cursor = b.at;
  });
  chunks.push({ text: text.slice(cursor), last: true });

  const statusText = status === "streaming" ? "Writing" : status === "stopped" ? "Stopped" : status === "failed" ? "Failed" : "";
  const seconds = meta?.ms != null ? `${(meta.ms / 1000).toFixed(1)}s` : "";

  return (
    <article className={["ui-rstrc", className].filter(Boolean).join(" ")} data-status={status} aria-label={`Answer from ${agent.name}`}>
      {prompt && <div className="ui-rstrc__prompt">{prompt}</div>}
      <div className="ui-rstrc__head">
        <span className="ui-rstrc__mark" aria-hidden="true" data-working={status === "streaming" || undefined} style={agent.color ? ({ "--ui-rstrc-mark": agent.color } as CSSProperties) : undefined}>
          {agent.logo ?? pattern(agent.id).map((on, i) => <i key={i} data-on={on ? "" : undefined} style={{ "--ui-rstrc-delay": `${WAVE[i]}ms` } as CSSProperties} />)}
        </span>
        <b className="ui-rstrc__name">{agent.name}</b>
        {statusText && <span className="ui-rstrc__state">{statusText}</span>}
      </div>

      {chips.length > 0 && (
        <div className="ui-rstrc__chips" aria-label="Messages sent while writing">
          {shown.map((chip) => (
            <span className="ui-rstrc__chip" key={chip.id} data-kind={chip.kind ?? "steer"}>
              {chip.kind === "queued" && <i>Next</i>}{chip.text}
              {onRemoveSteer && <button type="button" aria-label={`Remove ${chip.text}`} onClick={() => onRemoveSteer(chip.id)}>×</button>}
            </span>
          ))}
          {chips.length > 3 && <span className="ui-rstrc__more">+{chips.length - 3} more</span>}
        </div>
      )}

      <div className="ui-rstrc__answer" aria-busy={status === "streaming" || undefined}>
        {status === "failed" && <p className="ui-rstrc__error">{error}</p>}
        <div className="ui-rstrc__body">
          {chunks.map((chunk, i) => chunk.bend ? (
            <span key={i} className="ui-rstrc__bend" role="separator" aria-label={chunk.bend.text ? `Steered: ${chunk.bend.text}` : "Steered"}>
              <span>↷ Steered{chunk.bend.text ? ` · ${chunk.bend.text}` : ""}</span>
            </span>
          ) : (
            <Fragment key={i}>{answerParts(chunk.text, !!(chunk.last && status === "streaming"))}</Fragment>
          ))}
          {status === "streaming" && <span className="ui-rstrc__caret" aria-hidden="true" />}
        </div>
      </div>

      <div className="ui-rstrc__foot">
        {status === "streaming" && <button type="button" className="ui-rstrc__btn" onClick={onStop}>Stop <kbd>Esc</kbd></button>}
        {status === "stopped" && (
          <>
            <button type="button" className="ui-rstrc__btn" onClick={onContinue}>Continue</button>
            <button type="button" className="ui-rstrc__btn" onClick={onDismiss}>Dismiss</button>
          </>
        )}
        {status === "failed" && (
          <>
            <button type="button" className="ui-rstrc__btn" onClick={onRetry}>Retry</button>
            <button type="button" className="ui-rstrc__btn" onClick={onDismiss}>Dismiss</button>
          </>
        )}
        {status === "done" && (
          <>
            <button type="button" className="ui-rstrc__icon-btn" aria-label="Copy answer" onClick={copy}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3"><rect x="5" y="5" width="9" height="9" rx="1.5" /><path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5" /></svg>
              {copied && <span className="ui-rstrc__copied">Copied</span>}
            </button>
            {onRegenerate && (
              <button type="button" className="ui-rstrc__icon-btn" aria-label="Regenerate answer" onClick={onRegenerate}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"><path d="M13 6.5A5.2 5.2 0 1 0 13.1 10" /><path d="M13 2.8v3.8H9.2" /></svg>
              </button>
            )}
            {(seconds || meta?.tokens != null) && <span className="ui-rstrc__meta">{seconds}{seconds && meta?.tokens != null ? " · " : ""}{meta?.tokens != null ? `${meta.tokens} tokens` : ""}</span>}
          </>
        )}
      </div>
      <p className="ui-rstrc__sr" role="status" aria-live="polite">{status === "done" ? "Answer finished" : status === "failed" ? `Failed. ${error}` : status === "stopped" ? "Answer stopped" : ""}</p>
    </article>
  );
}
