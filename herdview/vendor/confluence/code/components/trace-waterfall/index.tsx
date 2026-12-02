const spans = [
  { name: "Orchestrator", start: 0, width: 96, cost: "$0.18", color: "bg-primary" },
  { name: "LLM · plan", start: 4, width: 28, cost: "$0.06", color: "bg-primary/70" },
  { name: "Tool · search", start: 34, width: 18, cost: "$0.02", color: "bg-sky-400" },
  { name: "Sub-agent · build", start: 54, width: 38, cost: "$0.08", color: "bg-accent" },
  { name: "LLM · review", start: 78, width: 16, cost: "$0.02", color: "bg-primary/70" },
];
export function TraceWaterfall() {
  return (
    <div className="w-[28rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex justify-between"><p className="font-medium">Run trace</p><span className="text-[11px] text-muted">4.2s · $0.36</span></div>
      <div className="mt-4 flex justify-between text-[10px] text-muted"><span>0s</span><span>2s</span><span>4s</span></div>
      <div className="mt-2 space-y-2">{spans.map((span) => (
        <div key={span.name} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-2">
          <span className="truncate text-[11px] text-muted">{span.name}</span>
          <span className="relative h-3 rounded-full bg-raised"><span className={"absolute inset-y-0 rounded-full " + span.color} style={{ left: span.start + "%", width: span.width + "%" }} /></span>
          <span className="text-right text-[10px] text-muted">{span.cost}</span>
        </div>
      ))}</div>
      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-amber-300"><i className="size-1.5 rounded-full bg-amber-300" />Slowest call: sub-agent build · 1.6s</p>
    </div>
  );
}
