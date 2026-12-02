const columns = [
  { title: "Sources", items: [["System prompt", 18], ["Tool results", 34], ["Memory", 12], ["Files", 24]] },
  { title: "Models", items: [["Sonnet 4.5", 46], ["Haiku 4.5", 28]] },
  { title: "Outcome", items: [["Answered", 58], ["Retried", 12], ["Cancelled", 4]] },
];
export function TokenFlow() {
  return (
    <div className="w-[30rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex justify-between"><p className="font-medium">Token flow</p><span className="text-[11px] text-muted">74k tokens · $1.28</span></div>
      <div className="relative mt-4 grid grid-cols-3 gap-6">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full text-line"><path d="M33 30 C50 30 50 35 66 35 M33 55 C50 55 50 45 66 45 M33 75 C50 75 50 70 66 70" stroke="currentColor" fill="none" strokeWidth="0.6" /></svg>
        {columns.map((column) => <div key={column.title} className="relative space-y-1.5"><p className="text-[10px] text-muted">{column.title}</p>{column.items.map(([name, value], i) => <div key={name} className={"rounded-md border border-line px-2 py-1.5 " + (i === 0 ? "bg-primary/10" : "bg-canvas")}><p className="truncate">{name}</p><p className="text-[10px] text-muted">{value}k tokens</p></div>)}</div>)}
      </div>
    </div>
  );
}
