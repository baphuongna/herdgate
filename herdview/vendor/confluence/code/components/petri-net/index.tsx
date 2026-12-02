const places = [
  { label: "Task ready", x: 8, tokens: 2 },
  { label: "Researching", x: 38, tokens: 1 },
  { label: "Need approval", x: 68, tokens: 1 },
  { label: "Done", x: 88, tokens: 0 },
];
export function PetriNet() {
  return (
    <div className="w-[28rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <p className="font-medium">Agent workflow</p><p className="text-muted">A transition fires when every input has a token.</p>
      <div className="relative mt-5 h-32">
        <div className="absolute inset-x-4 top-9 h-px bg-line" />
        {places.map((place, i) => (
          <div key={place.label} className="absolute top-2 -translate-x-1/2 text-center" style={{ left: place.x + "%" }}>
            <div className={"mx-auto grid size-11 place-items-center rounded-full border text-[10px] " + (place.tokens ? "border-primary bg-primary/10 text-primary" : "border-line bg-canvas text-muted")}>● {place.tokens}</div>
            <p className="mt-1 whitespace-nowrap text-[10px] text-muted">{place.label}</p>
            {i < places.length - 1 && <span className="absolute top-2 left-12 h-4 w-1.5 rounded-sm bg-raised" />}
          </div>
        ))}
        <div className="absolute top-[4.5rem] left-[38%] -translate-x-1/2 rounded border border-primary/40 bg-canvas px-2 py-0.5 text-[10px] text-primary">research ▸</div>
        <div className="absolute top-[4.5rem] left-[68%] -translate-x-1/2 rounded border border-amber-400/40 bg-canvas px-2 py-0.5 text-[10px] text-amber-300">approval ▸</div>
      </div>
      <div className="flex justify-between border-t border-line pt-3 text-[11px] text-muted"><span>2 agents active</span><span>1 waiting on you</span></div>
    </div>
  );
}
