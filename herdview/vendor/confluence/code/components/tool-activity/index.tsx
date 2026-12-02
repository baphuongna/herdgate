const tools = [
  { name: "GitHub", color: "bg-primary" },
  { name: "Files", color: "bg-sky-400" },
  { name: "Web", color: "bg-accent" },
  { name: "Linear", color: "bg-amber-400" },
];
const days = [1, 2, 1, 3, 2, 4, 1, 2, 3, 4, 2, 5, 3, 4];
export function ToolActivity() {
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex justify-between"><div><p className="font-medium">Tool activity</p><p className="text-muted">Last 14 days</p></div><div className="text-right text-[11px]"><p className="font-medium">34 today</p><p className="text-muted">412 total</p></div></div>
      <div className="mt-4 space-y-2">{tools.map((tool, row) => (
        <div key={tool.name} className="flex items-center gap-2"><span className="w-14 shrink-0 text-[10px] text-muted">{tool.name}</span>
          <div className="flex flex-1 gap-1">{days.map((day, i) => <span key={i} className={"h-3 flex-1 rounded-sm " + tool.color} style={{ opacity: ((row * 3 + i * 5 + day) % 6 + 1) / 7 }} />)}</div>
        </div>
      ))}</div>
      <div className="mt-3 flex justify-between pl-16 text-[10px] text-muted"><span>14 days ago</span><span>Today</span></div>
    </div>
  );
}
