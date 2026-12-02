const steps = [
  { label: "Reading files", minutes: 12, color: "bg-primary" },
  { label: "Tool calls", minutes: 8, color: "bg-sky-400" },
  { label: "Thinking", minutes: 21, color: "bg-accent" },
  { label: "Writing", minutes: 6, color: "bg-emerald-400" },
];
export function ReasoningSummary() {
  const total = steps.reduce((sum, step) => sum + step.minutes, 0);
  return (
    <div className="w-[24rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><div><p className="font-medium">How it spent 47s</p><p className="text-muted">One answer · 4 steps</p></div><span className="rounded-full bg-raised px-2 py-1 text-[10px] text-muted">Sonnet 4.5</span></div>
      <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-raised">{steps.map((step) => <span key={step.label} className={step.color} style={{ width: step.minutes / total * 100 + "%" }} />)}</div>
      <div className="mt-4 space-y-1.5">{steps.map((step) => <div key={step.label} className="flex items-center justify-between"><span className="flex items-center gap-2 text-muted"><i className={"size-1.5 rounded-full " + step.color} />{step.label}</span><span>{step.minutes}s</span></div>)}</div>
      <p className="mt-4 border-t border-line pt-3 text-[11px] text-muted">Searched 5 sources · 2 models took part</p>
    </div>
  );
}
