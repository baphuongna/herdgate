"use client";
import { useState } from "react";

type Toast = { id: number; title: string; text: string; kind: "success" | "promise" | "info"; pending?: boolean };

export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([
    { id: 0, title: "Run complete", text: "Weekly report is ready.", kind: "success" },
    { id: 1, title: "Syncing workspace", text: "12 files in progress", kind: "promise", pending: true },
  ]);
  const [next, setNext] = useState(2);
  const add = (kind: Toast["kind"]) => {
    const id = next;
    setNext(id + 1);
    setToasts((list) => [...list, { id, title: kind === "info" ? "Agent needs you" : kind === "success" ? "Saved" : "Working…", text: kind === "info" ? "Approve the tool call to continue." : "The change was applied.", kind, pending: kind === "promise" }]);
    if (kind === "promise") setTimeout(() => setToasts((list) => list.map((t) => t.id === id ? { ...t, pending: false, title: "Done", text: "Finished in 1.2s" } : t)), 1200);
  };
  return (
    <div className="w-[24rem] max-w-full text-left text-[12px]">
      <div className="mb-3 flex gap-2">
        <button type="button" onClick={() => add("success")} className="rounded-full border border-line bg-raised px-2.5 py-1 text-muted hover:text-ink">Success</button>
        <button type="button" onClick={() => add("promise")} className="rounded-full border border-line bg-raised px-2.5 py-1 text-muted hover:text-ink">Promise</button>
        <button type="button" onClick={() => add("info")} className="rounded-full border border-line bg-raised px-2.5 py-1 text-muted hover:text-ink">Info</button>
      </div>
      <div className="group/stack space-y-2">
        {toasts.map((toast, i) => (
          <div key={toast.id} style={{ transform: "translateY(" + i * 3 + "px)" }} className="flex items-start gap-2.5 rounded-xl border border-line bg-surface p-3 shadow-lg transition-transform hover:translate-y-0! motion-safe:hover:-translate-x-1">
            <span className={"mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[10px] " + (toast.pending && toast.kind === "promise" ? "animate-spin border-2 border-primary border-t-transparent" : toast.kind === "info" ? "bg-amber-400/15 text-amber-300" : "bg-emerald-400/15 text-emerald-300")}>{toast.pending && toast.kind === "promise" ? "" : toast.kind === "info" ? "!" : "✓"}</span>
            <div className="min-w-0 flex-1"><p className="font-medium">{toast.title}</p><p className="mt-0.5 text-muted">{toast.text}</p></div>
            <button type="button" aria-label={"Dismiss " + toast.title} onClick={() => setToasts((list) => list.filter((t) => t.id !== toast.id))} className="text-muted hover:text-ink">×</button>
          </div>
        ))}
        {toasts.length === 0 && <p className="rounded-xl border border-dashed border-line p-5 text-center text-muted">No toasts. Add one above.</p>}
      </div>
    </div>
  );
}
