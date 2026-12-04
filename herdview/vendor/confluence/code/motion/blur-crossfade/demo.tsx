/* Adapted from Affect UI (motion/blur-crossfade demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef, useState } from "react";
import { BlurCrossfade } from "./index";
import "./demo.css";

const notes = [
  { tag: "Shipped", text: "Dark mode is live for everyone." },
  { tag: "Improved", text: "Search now looks through comments and attachments too, and results show up while you type – no more waiting for the full page." },
  { tag: "Fixed", text: "Exports keep their column order, even with hidden fields in between." },
];

/** Local preview: the release card from the upstream page. */
export function BlurCrossfadeDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("idle");
  const [note, setNote] = useState(0);
  const timers = useRef<number[]>([]);

  const publish = () => {
    if (status !== "idle") return;
    setStatus("busy");
    timers.current.push(window.setTimeout(() => setStatus("done"), 1500));
    timers.current.push(window.setTimeout(() => setStatus("idle"), 3600));
  };
  const next = () => setNote((value) => (value + 1) % notes.length);

  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);
  // The upstream card autoplays inside its own preview grid; the local catalog leaves it to you.
  useEffect(() => {
    if (!ref.current?.closest(".card__preview")) return;
    let step = 0;
    const interval = window.setInterval(() => {
      step++;
      if (step % 2) setNote((value) => (value + 1) % notes.length);
      else setStatus((value) => (value === "idle" ? "busy" : value === "busy" ? "done" : "idle"));
    }, 1300);
    return () => window.clearInterval(interval);
  }, []);

  const current = notes[note];
  return (
    <div className="blur-crossfade-demo" ref={ref}>
      <div className="bxd-card">
        <div className="bxd-head">
          <div className="bxd-meta">
            <span className="bxd-title">Release 2.4</span>
            <span className="bxd-sub">3 changes · draft</span>
          </div>
          <button type="button" className="bxd-primary" data-status={status} onClick={publish} aria-live="polite">
            <BlurCrossfade id={status} morph="both" as="span" blur={6} duration={380}>
              {status === "idle" && <span className="bxd-btn">Publish</span>}
              {status === "busy" && <span className="bxd-btn"><span className="bxd-spin" aria-hidden="true" />Publishing…</span>}
              {status === "done" && (
                <span className="bxd-btn">
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3.5 8.5l3 3 6-7" />
                  </svg>
                  Published
                </span>
              )}
            </BlurCrossfade>
          </button>
        </div>
        <div className="bxd-panel">
          <BlurCrossfade id={String(note)}>
            <div className="bxd-note">
              <span className="bxd-tag" data-kind={current.tag}>{current.tag}</span>
              <p>{current.text}</p>
            </div>
          </BlurCrossfade>
        </div>
        <div className="bxd-foot">
          <span className="bxd-dots" aria-hidden="true">
            {notes.map((item, index) => <i key={item.tag} data-on={index === note || undefined} />)}
          </span>
          <button type="button" className="bxd-chip" onClick={next}>Next</button>
        </div>
      </div>
    </div>
  );
}

export default BlurCrossfadeDemo;
