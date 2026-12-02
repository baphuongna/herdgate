"use client";
import { useState } from "react";

const tools = [{ name: "GitHub", calls: 12, state: "used" }, { name: "Linear", calls: 4, state: "failed" }, { name: "Files", calls: 8, state: "live" }, { name: "Web", calls: 0, state: "idle" }];
export function ToolAccessMap() {
  const [active, setActive] = useState(0);
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <p className="font-medium">Tool access</p><p className="text-muted">What this agent can reach.</p>
      <div className="relative mt-4 h-32"><span className="absolute top-1/2 left-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-primary/40 bg-canvas text-[11px]">Agent</span>
        {tools.map((tool, i) => <button key={tool.name} type="button" onClick={() => setActive(i)} className={"absolute rounded-lg border px-2 py-1.5 text-[10px] " + (i === 0 ? "top-0 left-2" : i === 1 ? "top-0 right-2" : i === 2 ? "bottom-0 left-2" : "bottom-0 right-2") + " " + (active === i ? "border-primary bg-primary/10" : "border-line bg-canvas")}>{tool.name} <i className={"ml-1 size-1 rounded-full " + (tool.state === "live" ? "bg-primary" : tool.state === "failed" ? "bg-red-400" : "bg-muted")} /></button>)}
      </div>
      <div className="flex items-center justify-between border-t border-line pt-3 text-[11px]"><span className="text-muted">{tools[active].name} · {tools[active].calls} calls</span><button type="button" className="text-primary">Replay last</button></div>
    </div>
  );
}
