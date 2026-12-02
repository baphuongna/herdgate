"use client";
import { useState } from "react";

const calls = [
  { name: "POST /v1/messages", kind: "LLM", start: 0, width: 42, ms: 840 },
  { name: "github.search", kind: "Tool", start: 18, width: 26, ms: 520 },
  { name: "read_file", kind: "Tool", start: 44, width: 18, ms: 360 },
  { name: "POST /v1/messages", kind: "LLM", start: 64, width: 34, ms: 680 },
];
export function ToolCallsNetwork() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="w-[30rem] max-w-full rounded-xl border border-line bg-surface p-3 text-left text-[12px]">
      <div className="flex items-center gap-1.5 px-1 pb-3"><span className="rounded-full bg-raised px-2 py-1 text-[10px] text-ink">All</span><span className="rounded-full px-2 py-1 text-[10px] text-muted">LLM</span><span className="rounded-full px-2 py-1 text-[10px] text-muted">Tools</span><span className="ml-auto text-[10px] text-muted">4 calls · 2.4s</span></div>
      {calls.map((call, i) => (
        <div key={i} className="border-t border-line">
          <button type="button" onClick={() => setOpen(open === i ? null : i)} className="grid w-full grid-cols-[1fr_5rem] items-center gap-2 px-1 py-2 text-left">
            <span><span className="block truncate font-medium">{call.name}</span><span className="text-[10px] text-muted">{call.kind} · {call.ms}ms</span></span>
            <span className="relative h-2 rounded-full bg-raised"><span className={"absolute inset-y-0 rounded-full " + (call.kind === "LLM" ? "bg-primary" : "bg-sky-400")} style={{ left: call.start + "%", width: call.width + "%" }} /></span>
          </button>
          {open === i && <pre className="mb-2 overflow-x-auto rounded-md bg-canvas p-2 text-[10px] text-muted">{"{\n  \"status\": \"ok\",\n  \"ms\": " + call.ms + ",\n  \"retries\": 0\n}"}</pre>}
        </div>
      ))}
    </div>
  );
}
