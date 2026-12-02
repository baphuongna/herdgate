const nodes = [
  { label: "Project context", source: "This repo", top: "6%", left: "4%", tone: "bg-primary/20" },
  { label: "Working style", source: "12 chats", top: "6%", left: "62%", tone: "bg-sky-400/15" },
  { label: "Tool: GitHub", source: "Used 8m ago", top: "72%", left: "4%", tone: "bg-accent/15" },
  { label: "Tool: Linear", source: "Used 24m ago", top: "72%", left: "62%", tone: "bg-amber-400/15" },
];
export function MemoryGraph() {
  return (
    <div className="w-[28rem] max-w-full text-left text-[12px]">
      <div className="relative h-64 overflow-hidden rounded-xl border border-line bg-surface">
        <svg viewBox="0 0 448 256" preserveAspectRatio="none" className="absolute inset-0 size-full text-line"><path d="M224 128 L118 82 M224 128 L330 82 M224 128 L118 202 M224 128 L330 202" stroke="currentColor" strokeWidth="1" strokeDasharray="4 4" fill="none" /></svg>
        <div className="absolute top-1/2 left-1/2 grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-primary/40 bg-canvas text-center"><div><p className="font-medium">Agent</p><p className="text-[10px] text-muted">4 connected</p></div></div>
        {nodes.map((node) => (
          <div key={node.label} className={"absolute w-[9.5rem] rounded-lg border border-line p-2.5 " + node.tone} style={{ top: node.top, left: node.left }}>
            <p className="font-medium">{node.label}</p><p className="mt-1 text-[10px] text-muted">{node.source}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
