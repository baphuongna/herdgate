const hours = [42, 38, 51, 47, 62, 58, 73, 66, 81, 74, 96, 88, 104, 92, 118, 109, 132, 121, 148, 137, 162, 151, 178, 166];
export function LatencyRange() {
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><div><p className="font-medium">Response latency</p><p className="text-muted">p50 to p95, last 24 hours</p></div><span className="rounded-full bg-raised px-2 py-1 text-[11px] text-muted">Target 180ms</span></div>
      <div className="mt-5 flex h-28 items-end gap-1">
        {hours.map((p95, i) => { const p50 = p95 * 0.45; const last = i === hours.length - 1; return (
          <div key={i} className="relative flex h-full flex-1 items-end" title={i + ":00 · " + Math.round(p50) + "–" + p95 + "ms"}>
            <span className={"absolute bottom-0 w-full rounded-t " + (last ? "bg-primary" : p95 > 150 ? "bg-pink-400/60" : "bg-primary/25")} style={{ height: p50 / 180 * 100 + "%" }} />
            <span className={"absolute w-full rounded " + (last ? "bg-primary/50" : p95 > 150 ? "bg-pink-400/25" : "bg-primary/10")} style={{ bottom: p50 / 180 * 100 + "%", height: (p95 - p50) / 180 * 100 + "%" }} />
          </div>
        ); })}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-muted"><span>00:00</span><span>12:00</span><span>Now · 166ms</span></div>
    </div>
  );
}
