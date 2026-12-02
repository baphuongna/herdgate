export function VoiceSession() {
  const wave = Array.from({ length: 28 }, (_, i) => 20 + Math.abs(Math.sin(i * 0.7)) * 70);
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><span className="flex items-center gap-2"><i className="size-1.5 animate-pulse rounded-full bg-primary" />Live voice call</span><span className="text-[11px] text-muted">02:14</span></div>
      <div className="mt-4 space-y-2">{[
        { label: "You", color: "bg-sky-400" },
        { label: "Agent", color: "bg-primary" },
      ].map((side) => <div key={side.label} className="flex items-center gap-2"><span className="w-10 text-[10px] text-muted">{side.label}</span><div className="flex h-8 flex-1 items-center gap-0.5">{wave.map((height, i) => <span key={i} className={"w-1 rounded-full " + side.color} style={{ height: height + "%", opacity: 0.4 + (i % 4) / 6 }} />)}</div></div>)}</div>
      <div className="mt-4 rounded-lg bg-canvas p-2.5 text-[11px] text-muted">“Check the invoice total against the latest pricing page.”</div>
      <div className="mt-3 flex justify-between border-t border-line pt-3 text-[10px] text-muted"><span>Voice-to-voice 640ms</span><span>Budget 800ms</span></div>
    </div>
  );
}
