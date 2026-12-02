"use client";

import { useEffect, useId, useReducer, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { checkpointIcons } from "./agent-checkpoint-icons";
import { activeCheckpoints, checkpointRun, initialRun } from "./agent-checkpoint-run";
import "./index.css";

const rowHeight = 30;
const y = (index: number) => index * rowHeight + 15;
const lastLane = 5;
// shortcut: deep runs share the last visual lane so rewinds never encroach on row content.
const x = (lane: number) => 16 + Math.min(lane, lastLane) * 8;
const railWidth = x(lastLane) + 12;

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function AgentCheckpoints() {
  const [rows, dispatch] = useReducer(checkpointRun, initialRun);
  const [focused, setFocused] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const id = useId();
  const head = rows.length - 1;
  const current = rows[head];
  const active = activeCheckpoints(rows);
  const scrolls = rows.length > 13;

  const complete = current.step === 8 && current.status === "done";

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => {
      if (complete) {
        // Keep focus in the list when replay removes the other rows.
        if (list.current?.contains(document.activeElement)) {
          list.current.querySelector("li")?.focus({ preventScroll: true });
        }
        dispatch({ type: "restart" });
      } else {
        dispatch({ type: "tick" });
      }
    }, complete ? 3500 : 720);
    return () => window.clearTimeout(timer);
  }, [complete, current, paused]);

  useEffect(() => {
    if (!scroll.current) return;
    if (head === 0) scroll.current.scrollTop = 0;
    else if (scrolls && !list.current?.contains(document.activeElement)) {
      scroll.current.scrollTop = scroll.current.scrollHeight;
    }
  }, [head, scrolls]);

  function handleKey(event: KeyboardEvent<HTMLLIElement>, index: number) {
    if (event.target !== event.currentTarget) return;
    const next = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: head }[event.key];
    if (typeof next === "number") {
      event.preventDefault();
      (list.current?.children[Math.max(0, Math.min(head, next))] as HTMLElement | undefined)?.focus();
    } else if (index !== head && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      dispatch({ type: "rewind", index });
    }
  }

  const cost = rows.reduce((total, row) => total + row.cents, 0);
  const attempts = current.lane + 1;
  const summary = `${rows.length} ${head ? "checkpoints" : "checkpoint"}${attempts > 1 ? ` · ${attempts} attempts` : ""} · $${(cost / 100).toFixed(2)}`;

  return (
    <section className="ack-card" data-paused={paused ? "" : undefined} aria-labelledby={`${id}-title`}>
      <header className="ack-header">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M5 2.5v11M5 8c0 2 1.6 2.6 3.2 2.6H9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity=".45" />
          <circle cx="5" cy="5" r="2.25" fill="currentColor" /><circle cx="11.25" cy="10.6" r="2.25" fill="currentColor" />
        </svg>
        <h2 id={`${id}-title`}>Checkpoints</h2>
        <span className="ack-task">Ship the pricing page</span>
        <span className="ack-summary" aria-live="polite">{summary}</span>
        <button type="button" className="ack-playback" aria-label={paused ? "Resume autoplay" : "Pause autoplay"} title={paused ? "Resume autoplay" : "Pause autoplay"} onClick={() => setPaused(!paused)}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
            {paused ? <path d="M4 2.5v9L11 7Z" /> : <path d="M4 3h2v8H4zm4 0h2v8H8z" />}
          </svg>
        </button>
      </header>
      <div className="ack-scroll" ref={scroll} data-scrolls={scrolls ? "" : undefined} style={{ height: rows.length * rowHeight + 10 }}>
        <div className="ack-track" style={{ "--ack-gutter": `${railWidth}px` } as CSSProperties}>
          <svg className="ack-rail" width={railWidth} height={rows.length * rowHeight} aria-hidden="true">
            <defs><linearGradient id={`${id}-shine`}><stop stopColor="white" stopOpacity="0" /><stop offset=".5" stopColor="white" stopOpacity=".55" /><stop offset="1" stopColor="white" stopOpacity="0" /></linearGradient></defs>
            {rows.map((row, i) => {
              if (row.parent < 0) return null;
              const start = y(row.parent), from = x(rows[row.parent].lane), to = x(row.lane);
              return <path key={i} className="ack-line" data-live={active.has(i) ? "" : undefined} data-fork={row.fork ? "" : undefined} pathLength="1" d={row.fork ? `M${from} ${start}C${from} ${start + 15} ${to} ${start + 12} ${to} ${start + 25.5}V${y(i)}` : `M${to} ${start}V${y(i)}`} />;
            })}
            {rows.map((row, i) => (
              <g key={i} className="ack-dot" data-live={active.has(i) ? "" : undefined} data-head={i === head ? "" : undefined}>
                <circle cx={x(row.lane)} cy={y(i)} r={i === head ? 4.5 : 3.5} />
                {i === head && <>
                  <clipPath id={`${id}-head`}><circle cx={x(row.lane)} cy={y(i)} r={4.5} /></clipPath>
                  <g clipPath={`url(#${id}-head)`}><rect className="ack-glint" x={x(row.lane) - 4} y={y(i) - 8} width="8" height="16" fill={`url(#${id}-shine)`} /></g>
                </>}
              </g>
            ))}
          </svg>
          <ol ref={list} className="ack-list" aria-labelledby={`${id}-title`}>
            {rows.map((row, i) => (
              <li key={i} className="ack-row" data-live={active.has(i) ? "" : undefined} data-status={row.status} aria-current={i === head ? "step" : undefined} tabIndex={i === (focused ?? head) ? 0 : -1}
                aria-label={`${row.name}${row.fork ? `, attempt ${row.lane + 1}` : ""}${row.status === "failed" || row.status === "stopped" ? `, ${row.status}` : ""}${active.has(i) ? "" : ", left behind"}${i === head ? ", current" : " – press Enter to rewind here"}`}
                onFocus={() => setFocused(i)} onBlur={(event) => { if (!list.current?.contains(event.relatedTarget)) setFocused(null); }} onKeyDown={(event) => handleKey(event, i)}>
                <span className="ack-icon">{checkpointIcons[row.icon]}</span>
                <span className="ack-name" title={row.name}>{row.name}</span>
                {row.fork && <span className="ack-attempt">Attempt {row.lane + 1}</span>}
                {row.status === "failed" && <span className="ack-failed">Failed</span>}
                {row.status === "stopped" && <span className="ack-stopped">Stopped</span>}
                <div className="ack-actions">
                  <span className="ack-meta">
                    {"files" in row && <span className="ack-files"><svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M1.4 3.1c0-.72.58-1.3 1.3-1.3h1.72c.38 0 .73.19.94.5l.6.9h3.34c.72 0 1.3.58 1.3 1.3V6H1.4Z"/><path opacity=".45" d="M1 6.95C.86 6.3 1.36 5.7 2.02 5.7h7.96c.66 0 1.16.6 1.02 1.25l-.5 2.4a1.3 1.3 0 0 1-1.27 1.05H2.77A1.3 1.3 0 0 1 1.5 9.35Z"/></svg>{row.files} {row.files === 1 ? "file" : "files"}</span>}
                    <span className="ack-time">{formatTime(row.elapsed)}</span>
                  </span>
                  {i !== head && <button type="button" tabIndex={-1} aria-label={`Rewind to ${row.name}`} className="ack-rewind" onClick={() => dispatch({ type: "rewind", index: i })}><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.6 3.6A4 4 0 1 1 2 6.4M2.2 1.6v2.4h2.4" /></svg>Rewind</button>}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
