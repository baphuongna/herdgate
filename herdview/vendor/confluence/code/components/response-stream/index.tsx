"use client";
import { useState } from "react";

const full = "Lisbon is the best fit. It meets the travel budget, and most of the team is free Thursday to Sunday.";
export function ResponseStream() {
  const [state, setState] = useState<"streaming" | "stopped" | "failed" | "done">("streaming");
  const [count, setCount] = useState(58);
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center gap-1.5">{["streaming", "stopped", "failed", "done"].map((item) => <button key={item} type="button" onClick={() => setState(item as typeof state)} className={"rounded-full px-2 py-1 text-[10px] capitalize " + (state === item ? "bg-raised text-ink" : "text-muted")}>{item}</button>)}</div>
      <div className="mt-4 min-h-20 rounded-lg bg-canvas p-3 leading-6 text-ink">
        {state === "failed" ? <span className="text-red-300">Connection lost after “Lisbon is”. </span> : null}
        {full.slice(0, state === "done" ? full.length : state === "failed" ? 12 : count)}
        {state === "streaming" && <span className="ml-0.5 inline-block h-3 w-1 animate-pulse bg-primary align-middle" />}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">{state === "streaming" ? <button type="button" onClick={() => setState("stopped")} className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted">Stop at word</button> : <button type="button" onClick={() => setState("streaming")} className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted">{state === "failed" ? "Retry from there" : "Continue"}</button>}
        <button type="button" onClick={() => { setCount(Math.min(full.length, count + 20)); setState("streaming"); }} className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted">Steer</button>
        <button type="button" onClick={() => setState("done")} className="rounded-full bg-ink px-2.5 py-1 text-[11px] text-shell">Finish</button>
      </div>
    </div>
  );
}
