const days = [42, 58, 35, 71, 64, 89, 76, 95, 83, 68, 92, 78, 54, 63];
export function MeteringChart() {
  const total = days.reduce((a, b) => a + b, 0);
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><div><p className="font-medium">Daily usage</p><p className="text-muted">Last 14 days</p></div><span className="flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2 py-1 text-[10px] text-emerald-300"><i className="size-1.5 animate-pulse rounded-full bg-emerald-300" />Real-time</span></div>
      <div className="mt-5 flex h-28 items-end gap-1.5">{days.map((day, i) => <div key={i} className="relative flex-1" style={{ height: day + "%" }}><div className="absolute inset-0 rounded-t bg-gradient-to-t from-primary/10 to-primary/70" /><div className="absolute inset-x-0 bottom-0 h-1/3 rounded-t bg-accent/20" />{i === days.length - 1 && <span className="absolute -top-1 left-1/2 size-1.5 -translate-x-1/2 animate-pulse rounded-full bg-accent" />}</div>)}</div>
      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-[11px]"><div><p className="text-muted">This period</p><p className="text-sm font-medium">{(total * 1.4).toFixed(0)}k tokens</p></div><div><p className="text-muted">Daily avg</p><p className="text-sm font-medium">{Math.round(total / days.length * 1.4)}k</p></div><div><p className="text-muted">Today</p><p className="text-sm font-medium text-accent">{Math.round(days[days.length - 1] * 1.4)}k</p></div></div>
    </div>
  );
}
