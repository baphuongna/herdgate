export function RunTransit() {
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between text-[11px] text-muted"><span>Job #4821</span><span>ETA 1m 20s</span></div>
      <div className="mt-5 flex items-center justify-between"><div><p className="text-[10px] text-muted">FROM</p><p className="font-medium">Inbox agent</p></div><div className="text-right"><p className="text-[10px] text-muted">TO</p><p className="font-medium">Billing agent</p></div></div>
      <div className="relative mt-5 h-1.5 rounded-full bg-raised"><span className="absolute inset-y-0 left-0 w-2/3 rounded-full bg-primary" /><span className="absolute top-1/2 left-2/3 grid size-4 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-primary bg-canvas text-[8px]">◆</span></div>
      <div className="mt-3 flex justify-between text-[10px] text-muted"><span>Started 2m ago</span><span>Handoff at 67%</span></div>
    </div>
  );
}
