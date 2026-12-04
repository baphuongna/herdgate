"use client";

import { useEffect, useRef, useState } from "react";
import "./demo.css";

type Status = "streaming" | "stopped" | "failed" | "done";
const first = "Roll the new billing page out in three steps. First, ship it behind a flag to the internal team for a week and watch the error rate and the time to first payment. Then open it to 10 % of new sign-ups, keeping the old page as the fallback, and compare conversion day by day.";
const second = "In short: flag it for the team, then 10 % of new sign-ups, then everyone once the numbers look good.";
const words = `${first} ${second}`.split(" ");
const bendAt = first.split(" ").length;

export function ResponseStreamDemo() {
  const [count, setCount] = useState(0);
  const [status, setStatus] = useState<Status>("streaming");
  const [queued, setQueued] = useState(true);
  const [copied, setCopied] = useState(false);
  const phase = useRef(0);
  const automatic = useRef(true);

  useEffect(() => {
    if (status !== "streaming") return;
    const timer = window.setInterval(() => setCount((n) => Math.min(n + 1, words.length)), 90);
    return () => window.clearInterval(timer);
  }, [status]);
  useEffect(() => {
    if (status !== "streaming") return;
    let next: Status | undefined;
    if (automatic.current && phase.current === 0 && count >= 28) { phase.current = 1; next = "stopped"; }
    else if (automatic.current && phase.current === 1 && count >= bendAt + 8) { phase.current = 2; next = "failed"; }
    else if (count === words.length) next = "done";
    if (next) {
      const timer = window.setTimeout(() => setStatus(next), 0);
      return () => window.clearTimeout(timer);
    }
  }, [count, status]);
  useEffect(() => {
    if (!automatic.current || status === "streaming") return;
    const timer = window.setTimeout(() => {
      if (status === "done") { setCount(0); setQueued(true); phase.current = 0; }
      setStatus("streaming");
    }, status === "done" ? 2800 : 1600);
    return () => window.clearTimeout(timer);
  }, [status]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && status === "streaming" && !(event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)))) { automatic.current = false; setStatus("stopped"); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [status]);
  const restart = () => { phase.current = 0; automatic.current = true; setCount(0); setQueued(true); setCopied(false); setStatus("streaming"); };

  return <div className="rstr-demo"><div className="rstr-demo__ask" dir="auto">How should we roll out the new billing page?</div>
    <article className="rstr-copy" data-status={status} aria-label="Atlas answer" aria-busy={status === "streaming"}>
      {queued && count > 18 && <ul className="rstr-copy__chips" aria-label="Sent while it writes"><li className="rstr-copy__chip" data-kind="queued"><span className="rstr-copy__chip-icon" aria-hidden="true">◷</span><span className="rstr-copy__badge">Next</span><span className="rstr-copy__chip-text">Then draft the email to the finance team</span><button className="rstr-copy__x" aria-label="Remove queued message" onClick={() => setQueued(false)}>×</button></li></ul>}
      <header className="rstr-copy__head"><span className="rstr-copy__mark" data-busy={status === "streaming" || undefined} aria-hidden="true">{Array.from({length: 9}, (_, i) => <i key={i} data-on="" style={{animationDelay: `${[0,120,240,120,240,360,240,360,480][i]}ms`}} />)}</span><span className="rstr-copy__name">Atlas</span>{status === "streaming" && <span className="rstr-copy__state">Writing</span>}</header>
      <div className="rstr-copy__body"><p className="rstr-copy__p">{words.slice(0, Math.min(count, bendAt)).map((word, i) => <span className="rstr-copy__w" key={i}>{word} </span>)}{status === "streaming" && count <= bendAt && <span className="rstr-copy__caret" aria-hidden="true" />}</p>
        {count > bendAt && <><div className="rstr-copy__bend"><span>↷ Steered · Keep it shorter</span></div><p className="rstr-copy__p">{words.slice(bendAt, count).map((word, i) => <span className="rstr-copy__w" key={i}>{word} </span>)}{status === "streaming" && <span className="rstr-copy__caret" aria-hidden="true" />}</p></>}
        {status === "failed" && <p className="rstr-copy__fail">Rate limit – the model is busy. Retrying picks up from here.</p>}
      </div>
      <footer className="rstr-copy__foot">{status === "streaming" && <button className="rstr-copy__btn" onClick={() => { automatic.current = false; setStatus("stopped"); }}>□ Stop <kbd className="rstr-copy__kbd">Esc</kbd></button>}
        {(status === "stopped" || status === "failed") && <><span className="rstr-copy__badge" data-tone={status === "failed" ? "red" : undefined}>{status === "failed" ? "Failed" : "Stopped"}</span><button className="rstr-copy__btn" onClick={() => setStatus("streaming")}>{status === "failed" ? "Retry" : "Continue"}</button><button className="rstr-copy__btn" onClick={restart}>Dismiss</button></>}
        {status === "done" && <><button className="rstr-copy__icon" aria-label="Copy answer" onClick={() => { navigator.clipboard?.writeText(`${first} ${second}`).then(() => setCopied(true)).catch(() => {}); }}>⧉</button><button className="rstr-copy__icon" aria-label="Regenerate answer" onClick={restart}>↻</button><span className="rstr-copy__state">{copied ? "Copied" : "6.4s · 182 tokens"}</span></>}
      </footer><span className="rstr-copy__sr" role="status">{status === "done" ? "Answer finished" : status === "stopped" ? "Answer stopped" : status === "failed" ? "Answer failed" : "Writing an answer"}</span>
    </article>
  </div>;
}
