export function UsageMeter() {
  const parts = [{ label: "Chat", value: 42, tone: "bg-primary" }, { label: "Tools", value: 27, tone: "bg-accent" }, { label: "Agents", value: 15, tone: "bg-sky-400" }];
  const used = parts.reduce((sum, part) => sum + part.value, 0);
  const days = [28, 40, 32, 55, 48, 72, 61, 84, 66, 91, 78, 96];
  return (
    <div className="w-[24rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><div><p className="font-medium">Plan usage</p><p className="text-muted">Resets in 9 days</p></div><span className="rounded-full bg-raised px-2 py-1 text-[11px] text-muted">Pro</span></div>
      <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-raised">{parts.map((part) => <span key={part.label} className={part.tone} style={{ width: part.value + "%" }} />)}<span className="flex-1" /></div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">{parts.map((part) => <span key={part.label} className="flex items-center gap-1.5"><i className={"size-1.5 rounded-full " + part.tone} />{part.label} <b className="font-medium text-ink">{part.value}%</b></span>)}</div>
      <div className="mt-5 flex h-12 items-end gap-1">{days.map((day, i) => <span key={i} className="flex-1 rounded-t bg-primary/30" style={{ height: day + "%", opacity: 0.4 + i / 18 }} />)}</div>
      <div className="mt-3 flex items-center justify-between border-t border-line pt-3"><span className="text-muted">{used}% of 1M credits used</span><button type="button" className="rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-[11px] text-accent">Upgrade</button></div>
    </div>
  );
}
