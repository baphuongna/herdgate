const nodes = [
  { label: "Run failed: timeout", state: "root", depth: 0 },
  { label: "API rate limit", state: "ruled", depth: 1 },
  { label: "Tool hung on fetch", state: "confirmed", depth: 1 },
  { label: "Network slow", state: "ruled", depth: 2 },
  { label: "No timeout set", state: "confirmed", depth: 2 },
];
export function RootCauseTree() {
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <p className="font-medium">Root cause</p><p className="text-muted">One hypothesis at a time, until the cause lights up.</p>
      <div className="mt-4 space-y-1.5">{nodes.map((node) => (
        <div key={node.label} style={{ marginLeft: node.depth * 22 + "px" }} className={"relative flex items-center gap-2 rounded-lg border px-2.5 py-2 " + (node.state === "confirmed" ? "border-primary/40 bg-primary/10" : node.state === "root" ? "border-line bg-raised" : "border-line bg-canvas opacity-60")}>
          {node.depth > 0 && <span className="absolute -left-3 top-1/2 h-px w-3 bg-line" />}
          <span className={"size-1.5 rounded-full " + (node.state === "confirmed" ? "bg-primary" : node.state === "ruled" ? "bg-muted" : "bg-amber-400")} />
          <span className="flex-1">{node.label}</span>
          <span className="text-[10px] text-muted">{node.state === "root" ? "failure" : node.state === "confirmed" ? "confirmed" : "ruled out"}</span>
        </div>
      ))}</div>
    </div>
  );
}
