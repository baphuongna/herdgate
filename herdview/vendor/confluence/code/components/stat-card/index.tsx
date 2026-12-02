export function StatCard() {
  const bars = [22, 34, 28, 48, 41, 62, 55, 74];
  return (
    <a href="#stat" className="block w-[18rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px] transition-colors hover:border-muted">
      <p className="text-muted">Runs completed</p>
      <div className="mt-1 flex items-end justify-between"><span className="text-2xl font-medium tracking-tight">1,284</span><span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-[10px] text-emerald-300">↑ 8.2%</span></div>
      <div className="mt-4 flex h-10 items-end gap-1">{bars.map((bar, i) => <span key={i} className={"flex-1 rounded-t " + (i === bars.length - 1 ? "bg-primary" : "bg-primary/25")} style={{ height: bar + "%" }} />)}</div>
      <p className="mt-3 text-[10px] text-muted">Last 7 days · lower is not always better</p>
    </a>
  );
}
