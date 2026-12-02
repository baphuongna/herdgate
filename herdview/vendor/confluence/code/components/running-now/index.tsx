"use client";
import { useState } from "react";

const tasks = [{ title: "Sync invoices", step: "Writing files", state: "Running" }, { title: "Weekly report", step: "Awaiting approval", state: "Waiting" }, { title: "Clean up tags", step: "Done", state: "Done" }];
export function RunningNow() {
  const [open, setOpen] = useState(false);
  return (
    <div className="w-[20rem] max-w-full text-left text-[12px]">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 hover:bg-raised"><i className="size-1.5 animate-pulse rounded-full bg-primary" /><span className="font-medium">3 agents running</span><span className="ml-auto text-[10px] text-muted">{open ? "Close" : "Open"} ▾</span></button>
      {open && <div className="mt-2 overflow-hidden rounded-xl border border-line bg-surface">{tasks.map((task) => (
        <div key={task.title} className="flex items-center gap-2 border-b border-line px-3 py-2 last:border-0">
          <span className={"size-1.5 rounded-full " + (task.state === "Running" ? "bg-primary" : task.state === "Waiting" ? "bg-amber-400" : "bg-muted")} />
          <span className="min-w-0 flex-1"><span className="block truncate font-medium">{task.title}</span><span className="text-[10px] text-muted">{task.step}</span></span>
          <button type="button" className="text-[10px] text-muted hover:text-ink">{task.state === "Done" ? "Open" : "Pause"}</button>
        </div>
      ))}</div>}
    </div>
  );
}
