"use client";
import { useState } from "react";

export function PermissionRequest() {
  const [granted, setGranted] = useState<string | null>(null);
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-start gap-3"><span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-amber-400/10 text-amber-300">!</span>
        <div className="min-w-0"><p className="font-medium">Agent wants to send an email</p><p className="mt-1 text-muted">Who: the customer in thread #482 · Why: answer their billing question · What: one message with the latest invoice attached.</p></div>
      </div>
      {granted ? (
        <div className="mt-4 flex items-center justify-between rounded-lg bg-raised px-2.5 py-2 text-[11px] text-muted"><span>Allowed {granted} · Send email</span><button type="button" onClick={() => setGranted(null)} className="text-primary">Revoke</button></div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">{[["Once", "once"], ["For an hour", "1h"], ["Always", "always"]].map(([label, value]) => <button key={value} type="button" onClick={() => setGranted(label)} className="rounded-full border border-line bg-raised px-2.5 py-1 text-[11px] hover:text-primary">{label}</button>)}<button type="button" className="rounded-full px-2.5 py-1 text-[11px] text-muted">Deny</button></div>
      )}
    </div>
  );
}
