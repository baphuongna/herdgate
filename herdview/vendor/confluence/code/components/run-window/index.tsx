"use client";
import { useState } from "react";

export function RunWindow() {
  const [start, setStart] = useState(36);
  const width = 28;
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><p className="font-medium">Run window</p><span className="text-[11px] text-muted">{Math.round(start / 4)}:00 – {Math.round((start + width) / 4)}:00</span></div>
      <div className="relative mt-6 h-12">
        <div className="absolute inset-x-0 top-4 h-px bg-line" />
        {[0, 25, 50, 75, 100].map((tick) => <span key={tick} className="absolute top-6 h-2 w-px bg-line" style={{ left: tick + "%" }} />)}
        <div className="absolute top-2 h-8 rounded-md border border-primary bg-primary/20" style={{ left: start + "%", width: width + "%" }}>
          <button type="button" aria-label="Move start earlier" onClick={() => setStart(Math.max(0, start - 4))} className="absolute -left-1 top-0 h-full w-2 cursor-ew-resize rounded bg-primary" />
          <button type="button" aria-label="Move start later" onClick={() => setStart(Math.min(72, start + 4))} className="absolute -right-1 top-0 h-full w-2 cursor-ew-resize rounded bg-primary" />
          <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[9px] text-primary">◆</span>
        </div>
        <span className="absolute top-0 h-11 w-px bg-amber-400" style={{ left: "58%" }}><i className="absolute -top-1 -left-1 size-2 rounded-full bg-amber-400" /></span>
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-muted"><span>00:00</span><span>Now</span><span>24:00</span></div>
      <p className="mt-3 border-t border-line pt-3 text-[11px] text-muted">Drag the grips to move the allowed window.</p>
    </div>
  );
}
