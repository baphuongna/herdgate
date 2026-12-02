"use client";
import { useState } from "react";

export function RunControls() {
  const [mode, setMode] = useState<"Chat" | "Act">("Chat");
  const [queued, setQueued] = useState<string[]>([]);
  const [note, setNote] = useState("");
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-3 text-left text-[12px]">
      <div className="flex items-center gap-1"><span className="size-1.5 animate-pulse rounded-full bg-primary" /><span className="font-medium">Agent running</span><span className="ml-auto text-[10px] text-muted">00:42</span></div>
      <p className="mt-3 text-muted">Writing the release notes…</p>
      {queued.map((item) => <p key={item} className="mt-1 rounded bg-raised px-2 py-1 text-[10px] text-muted">Queued: {item}</p>)}
      <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-line bg-canvas p-1.5">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Steer or queue a note…" className="min-w-0 flex-1 bg-transparent px-1 text-[11px] outline-none placeholder:text-muted" />
        <button type="button" disabled={!note.trim()} onClick={() => { setQueued([...queued, note]); setNote(""); }} className="rounded-md bg-primary px-2 py-1 text-[10px] text-shell disabled:opacity-40">Queue</button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5"><div className="flex gap-0.5 rounded-full bg-raised p-0.5">{(["Chat", "Act"] as const).map((item) => <button key={item} type="button" onClick={() => setMode(item)} className={"rounded-full px-2 py-0.5 text-[10px] " + (mode === item ? "bg-line text-ink" : "text-muted")}>{item}</button>)}</div>
        {[["Stop", "text-muted"], ["Retry", "text-muted"], ["Resume", "text-primary"]].map(([label, tone]) => <button key={label} type="button" className={"rounded-full border border-line px-2 py-0.5 text-[10px] " + tone}>{label}</button>)}
      </div>
    </div>
  );
}
