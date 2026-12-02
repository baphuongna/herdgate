const runs = [38, 52, 41, 67, 45, 59, 72, 48, 81, 63, 74, 58];
export function TokenBudget() {
  const limit = 65;
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex justify-between"><div><p className="font-medium">Token budget</p><p className="text-muted">Across 12 runs today</p></div><span className="text-2xl font-medium">58k</span></div>
      <div className="relative mt-4 h-2 rounded-full bg-raised">{runs.map((run, i) => <span key={i} className="absolute top-0 h-2 w-1.5 rounded-full" style={{ left: i * 8 + "%", background: run > limit ? "var(--color-accent, #ee83c5)" : "var(--color-primary, #c9affd)" }} />)}<span className="absolute -top-1 h-4 w-px bg-accent" style={{ left: limit + "%" }} /></div>
      <div className="mt-2 flex justify-between text-[10px] text-muted"><span>Avg 4.8k / run</span><span>Limit 65k</span></div>
      <div className="mt-4 space-y-1.5">{[["Sonnet 4.5", "62%", "bg-primary"], ["Haiku 4.5", "26%", "bg-sky-400"], ["Opus 4.1", "12%", "bg-accent"]].map(([name, share, color]) => <div key={name} className="flex items-center justify-between"><span className="flex items-center gap-2 text-muted"><i className={"size-1.5 rounded-full " + color} />{name}</span><span>{share}</span></div>)}</div>
    </div>
  );
}
