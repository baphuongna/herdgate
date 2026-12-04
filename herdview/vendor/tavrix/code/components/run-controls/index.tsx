/* Adapted from Affect UI (components/run-controls-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import "./index.css";

/*
 * Run Controls – every control a running agent needs, in one composer: stop, resume from the word it
 * stopped at, retry, steer mid-answer or queue what comes next, with Chat or Act and a permission menu.
 * The transcript is focusable and scrolls on its own; status changes are announced, streamed words are not.
 */

export type RunStatus = "idle" | "running" | "stopped" | "error" | "done";
export type RunMode = "chat" | "act";
export type Permission = "ask" | "edits" | "full";
export type RunSteer = { at: number; text: string };
export type QueuedMessage = { id: string; text: string };

export type RunControlsProps = {
  /** The agent – its id gives it its own pixel mark */
  agent?: { id: string; name: string };
  /** What was asked; without it the run area shows a quiet start */
  prompt?: string;
  /** The answer so far – it streams in as you update it */
  answer?: string;
  /** Running shows the caret and Stop; stopped and error show Resume, Retry and Dismiss */
  status?: RunStatus;
  /** Notes sent while it ran, drawn into the answer at the character they landed on */
  steers?: RunSteer[];
  /** Messages waiting for the run to finish */
  queue?: QueuedMessage[];
  /** Share of the context window in use, 0–1 */
  context?: number;
  /** Seconds the run took */
  took?: number;
  /** Chat only answers; Act may change things */
  mode?: RunMode;
  defaultMode?: RunMode;
  onModeChange?: (mode: RunMode) => void;
  /** What the agent may do without asking */
  permission?: Permission;
  defaultPermission?: Permission;
  onPermissionChange?: (permission: Permission) => void;
  onSend?: (text: string) => void;
  /** Enter while it runs */
  onSteer?: (text: string) => void;
  /** Option Enter while it runs */
  onQueue?: (text: string) => void;
  onUnqueue?: (id: string) => void;
  onStop?: () => void;
  onResume?: () => void;
  onRetry?: () => void;
  onDismiss?: () => void;
  placeholder?: string;
  className?: string;
};

const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480];

/** Count whole words the way a reader would, including punctuation inside them. */
function countWords(value: string) {
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    const parts = new Intl.Segmenter(undefined, { granularity: "word" }).segment(value);
    let words = 0;
    for (const part of parts) if (part.isWordLike) words++;
    return words;
  }
  return value.trim().split(/\s+/).filter(Boolean).length;
}
const PERMISSIONS: { id: Permission; label: string }[] = [
  { id: "ask", label: "Ask first" },
  { id: "edits", label: "Edits only" },
  { id: "full", label: "Full access" },
];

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

export function RunControls({
  agent = { id: "travel", name: "Trip planner" },
  prompt = "Plan four days in Lisbon in March – good food, one day trip, nothing too touristy.",
  answer = "March in Lisbon is mild but changeable – around 17 °C by day, cooler and windy by the river at night.",
  status = "running",
  steers = [],
  queue = [],
  context = 0.34,
  took,
  mode,
  defaultMode = "act",
  onModeChange,
  permission,
  defaultPermission = "ask",
  onPermissionChange,
  onSend,
  onSteer,
  onQueue,
  onUnqueue,
  onStop,
  onResume,
  onRetry,
  onDismiss,
  placeholder = "Ask the agent…",
  className,
}: RunControlsProps) {
  const [draft, setDraft] = useState("");
  const [ownMode, setOwnMode] = useState<RunMode>(defaultMode);
  const [ownPermission, setOwnPermission] = useState<Permission>(defaultPermission);
  const [menu, setMenu] = useState(false);
  const keysId = useId();
  const logRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const permissionRef = useRef<HTMLButtonElement>(null);
  const activeMode = mode ?? ownMode;
  const activePermission = permission ?? ownPermission;
  const running = status === "running";
  const share = Math.min(Math.max(Number.isFinite(context) ? context : 0, 0), 1);
  const percent = Math.round(share * 100);

  const chooseMode = (next: RunMode) => {
    if (mode === undefined) setOwnMode(next);
    onModeChange?.(next);
  };
  const choosePermission = (next: Permission) => {
    if (permission === undefined) setOwnPermission(next);
    onPermissionChange?.(next);
    setMenu(false);
  };
  const submit = (queued = false) => {
    const text = draft.trim();
    const action = queued && running ? onQueue : running ? onSteer : onSend;
    if (!text || !action) return;
    action(text);
    setDraft("");
  };
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [answer, steers, prompt]);
  useEffect(() => {
    if (menu) menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [menu]);
  // Esc always stops a run – the permission menu closes on the way out.
  useEffect(() => {
    if (!running) return;
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (menu) { setMenu(false); permissionRef.current?.focus(); }
      else onStop?.();
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [running, menu, onStop]);

  const keys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit(event.altKey);
    }
  };

  const statusText = running ? "Writing" : status === "stopped" ? "Stopped" : status === "error" ? "Failed" : status === "done" ? "Done" : "Ready";
  const notice = running
    ? "Writing"
    : status === "stopped"
      ? `Stopped at ${countWords(answer)} words`
      : status === "error"
        ? "Failed"
        : status === "done"
          ? "Done"
          : "";

  // Draw the steers into the answer at their character offsets.
  const marks = (Array.isArray(steers) ? steers : [])
    .filter((s) => s && Number.isFinite(s.at) && s.at >= 0 && s.at <= answer.length)
    .sort((a, b) => a.at - b.at);
  const pieces: { text: string; steer?: RunSteer }[] = [];
  let cursor = 0;
  marks.forEach((s) => {
    pieces.push({ text: answer.slice(cursor, s.at) });
    pieces.push({ text: "", steer: s });
    cursor = s.at;
  });
  pieces.push({ text: answer.slice(cursor) });

  return (
    <section className={["ui-rclc", className].filter(Boolean).join(" ")} data-status={status} aria-label={`${agent?.name ?? "Agent"} run`}>
      <div ref={logRef} className="ui-rclc__log" role="region" tabIndex={0} aria-label="Conversation">
        {prompt ? <div className="ui-rclc__turn">
          <p className="ui-rclc__you">{prompt}</p>
          <div className="ui-rclc__agent">
            <span className="ui-rclc__mark" aria-hidden="true" data-busy={running || undefined}>
              {pattern(agent?.id ?? "agent").map((on, i) => <i key={i} data-on={on ? "" : undefined} style={{ animationDelay: `${WAVE[i]}ms` }} />)}
            </span>
            <span className="ui-rclc__name">{agent?.name}</span><span className="ui-rclc__state" data-tone={status === "error" ? "alert" : undefined}>{running && !answer ? "Thinking" : statusText}{running && marks.length ? " · steered" : ""}</span>
          </div>
          <div className="ui-rclc__answer">
            {pieces.map((piece, i) => piece.steer ? <span key={`steer-${i}`} className="ui-rclc__steer" aria-label={`Steered: ${piece.steer.text}`}>↗ <span>{piece.steer.text}</span></span> : <span key={`text-${i}`}>{piece.text}</span>)}
            {running && (answer ? <span className="ui-rclc__caret" aria-hidden="true" /> : <span className="ui-rclc__dots" aria-hidden="true"><i/><i/><i/></span>)}
            {(status === "stopped" || status === "error") && <span className="ui-rclc__cut" data-tone={status === "error" ? "alert" : undefined} aria-hidden="true" />}
          </div>
          <div className="ui-rclc__after">
            <span className="ui-rclc__note" data-keys={running || undefined}>{running ? <><kbd>Esc</kbd> to stop</> : status === "stopped" ? `Stopped at ${countWords(answer)} words` : status === "error" ? "Connection lost" : status === "done" && took !== undefined ? `Done in ${formatSeconds(took)}` : ""}</span>
            <div className="ui-rclc__acts">
              {(status === "stopped" || status === "error") && <><button type="button" className="ui-rclc__act" onClick={onDismiss}>Dismiss</button><button type="button" className="ui-rclc__act" onClick={onRetry}>↻ Retry</button><button type="button" className="ui-rclc__act" data-main onClick={onResume}>▶ Resume</button></>}
              {status === "done" && <button type="button" className="ui-rclc__act" onClick={onRetry}>↻ Retry</button>}
            </div>
          </div>
        </div> : <div className="ui-rclc__empty">Start a run to see the answer here.</div>}
      </div>
      <div className="ui-rclc__composer">
        {queue.length > 0 && <ul className="ui-rclc__queue" aria-label="Queued messages">{queue.map((item, i) => <li className="ui-rclc__queued" key={item.id}><span className="ui-rclc__queued-text">{item.text}</span><span className="ui-rclc__queued-n">{i === 0 ? "Next" : `+${i + 1}`}</span>{onUnqueue && <button type="button" className="ui-rclc__icon" aria-label={`Remove queued message ${item.text}`} onClick={() => onUnqueue(item.id)}>×</button>}</li>)}</ul>}
        <div className="ui-rclc__write">
          <textarea className="ui-rclc__field" value={draft} rows={2} placeholder={running ? "Steer the agent, or queue what's next…" : placeholder} aria-label={running ? "Steer or queue a message" : `Message ${agent?.name ?? "the agent"}`} aria-describedby={keysId} onChange={(e) => setDraft(e.target.value)} onKeyDown={keys} />
          <span id={keysId} className="ui-rclc__sr">{running ? "Enter steers the agent now, Option Enter queues the message, Escape stops the run" : "Enter sends, Shift Enter adds a line"}</span>
          <div className="ui-rclc__tools">
            <div className="ui-rclc__left">
              <div className="ui-rclc__mode" role="radiogroup" aria-label="Mode" onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); const next = activeMode === "chat" ? "act" : "chat"; chooseMode(next); e.currentTarget.querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)?.focus(); } }}>
                {(["chat", "act"] as RunMode[]).map((m) => <button key={m} type="button" role="radio" data-mode={m} tabIndex={activeMode === m ? 0 : -1} aria-checked={activeMode === m} onClick={() => chooseMode(m)}>{m === "chat" ? "Chat" : "Act"}</button>)}
              </div>
              <div className="ui-rclc__perm-wrap" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false); }}>
                <button ref={permissionRef} type="button" className="ui-rclc__perm" aria-haspopup="menu" aria-expanded={menu} aria-label={`Permissions: ${PERMISSIONS.find((p) => p.id === activePermission)?.label}`} onClick={() => setMenu(!menu)}><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M8 1.8 13 4v4c0 3-2 5.2-5 6.2C5 13.2 3 11 3 8V4z" /></svg><span className="ui-rclc__perm-label">{PERMISSIONS.find((p) => p.id === activePermission)?.label}</span><span aria-hidden="true">⌄</span></button>
                {menu && <div ref={menuRef} className="ui-rclc__menu" role="menu" aria-label="Permissions" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setMenu(false); permissionRef.current?.focus(); } else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')); const index = buttons.indexOf(document.activeElement as HTMLButtonElement); buttons[(index + (e.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length]?.focus(); } }}>
                  {PERMISSIONS.map((p) => <button key={p.id} type="button" role="menuitemradio" aria-checked={activePermission === p.id} className="ui-rclc__item" onClick={() => { choosePermission(p.id); permissionRef.current?.focus(); }}><span className="ui-rclc__item-icon">{p.id === "ask" ? "◇" : p.id === "edits" ? "✎" : "⚡"}</span><span className="ui-rclc__item-text"><span>{p.label}</span><span>{p.id === "ask" ? "Ask before taking action" : p.id === "edits" ? "Allow edits without asking" : "Allow all actions"}</span></span><span className="ui-rclc__item-check">{activePermission === p.id ? "✓" : ""}</span></button>)}
                </div>}
              </div>
            </div>
            <div className="ui-rclc__right"><span className="ui-rclc__ctx" data-high={percent >= 80 || undefined} title={`${percent}% of the context in use`} aria-label={`${percent}% of the context in use`}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle className="ui-rclc__ctx-track" cx="8" cy="8" r="6"/><circle className="ui-rclc__ctx-fill" cx="8" cy="8" r="6" pathLength="100" strokeDasharray={`${percent} 100`} transform="rotate(-90 8 8)"/></svg><span>{percent}%</span></span>
              {running && draft.trim() ? <><button type="button" className="ui-rclc__btn" onClick={() => submit(true)} disabled={!onQueue}>Queue</button><button type="button" className="ui-rclc__btn" data-solid onClick={() => submit()} disabled={!onSteer}>↑ Steer</button></> : running ? <button type="button" className="ui-rclc__round" aria-label="Stop run" onClick={onStop}><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1" fill="currentColor"/></svg></button> : <button type="button" className="ui-rclc__round" aria-label="Send message" disabled={!draft.trim() || !onSend} onClick={() => submit()}>↑</button>}
            </div>
          </div>
        </div>
      </div>
      <p className="ui-rclc__sr" role="status" aria-live="polite">{agent?.name}: {notice}{queue.length ? `, ${queue.length} queued` : ""}</p>
    </section>
  );
}

function formatSeconds(s: number) {
  const n = Math.max(0, Math.round(s));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
}
