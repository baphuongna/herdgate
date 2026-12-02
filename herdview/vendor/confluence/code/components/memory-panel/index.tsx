"use client";
import { useState } from "react";

const initial = [
  { id: 1, group: "Preferences", text: "Prefers short, direct answers", paused: false },
  { id: 2, group: "Preferences", text: "Uses metric units", paused: false },
  { id: 3, group: "Projects", text: "Working on the Confluence catalog", paused: false },
  { id: 4, group: "People", text: "Jamie reviews agent changes", paused: true },
];
export function MemoryPanel() {
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState("All");
  const [enabled, setEnabled] = useState(true);
  const [last, setLast] = useState<string | null>(null);
  const update = (id: number, patch: Partial<(typeof initial)[number]>) => setItems((list) => list.map((item) => item.id === id ? { ...item, ...patch } : item));
  const forget = (item: (typeof initial)[number]) => { setItems((list) => list.filter((x) => x.id !== item.id)); setLast(item.text); };
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><div><p className="font-medium">Memory</p><p className="text-muted">What the assistant remembers</p></div>
        <button type="button" role="switch" aria-checked={enabled} onClick={() => setEnabled(!enabled)} className={"relative h-5 w-9 rounded-full transition-colors " + (enabled ? "bg-primary" : "bg-raised")}><span className={"absolute top-0.5 size-4 rounded-full bg-white transition-all " + (enabled ? "left-[1.15rem]" : "left-0.5")} /></button>
      </div>
      <div className="mt-4 flex gap-1">{["All", "Preferences", "Projects", "People"].map((name) => <button key={name} type="button" onClick={() => setFilter(name)} className={"rounded-full px-2 py-1 text-[11px] " + (filter === name ? "bg-raised text-ink" : "text-muted hover:text-ink")}>{name}</button>)}</div>
      <div className="mt-3 space-y-1.5">{items.filter((item) => filter === "All" || item.group === filter).map((item) => (
        <div key={item.id} className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-2.5 py-2">
          <span className="min-w-0 flex-1 truncate text-ink">{item.text}</span>
          <button type="button" onClick={() => update(item.id, { paused: !item.paused })} className="text-[10px] text-muted hover:text-ink">{item.paused ? "Resume" : "Pause"}</button>
          <button type="button" onClick={() => forget(item)} className="text-[11px] text-muted hover:text-red-300">×</button>
        </div>
      ))}{items.length === 0 && <p className="py-4 text-center text-muted">Nothing remembered yet.</p>}</div>
      {last && <div className="mt-3 flex items-center justify-between border-t border-line pt-2 text-[11px] text-muted"><span>Forgot “{last}”</span><button type="button" onClick={() => { setItems([...items, { id: Date.now(), group: "Preferences", text: last, paused: false }]); setLast(null); }} className="text-primary">Undo</button></div>}
    </div>
  );
}
