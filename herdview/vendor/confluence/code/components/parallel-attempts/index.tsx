"use client";
import { useState } from "react";

const attempts = [
  { model: "Sonnet 4.5", progress: 100, score: 92 },
  { model: "Opus 4.1", progress: 100, score: 88 },
  { model: "Haiku 4.5", progress: 74, score: null },
  { model: "GPT-5 mini", progress: 46, score: null },
];
export function ParallelAttempts() {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><p className="font-medium">Parallel attempts</p><span className="rounded-full bg-raised px-2 py-1 text-[10px] text-muted">4 running</span></div>
      <p className="mt-1 text-muted">Same task, different models — best score wins.</p>
      <div className="mt-4 space-y-2">{attempts.map((attempt, i) => (
        <button key={attempt.model} type="button" onClick={() => attempt.score !== null && setPicked(i)} className={"flex w-full items-center gap-3 rounded-lg border px-2.5 py-2 text-left " + (picked === i ? "border-primary bg-primary/10" : "border-line bg-canvas")}>
          <span className="w-24 shrink-0 font-medium">{attempt.model}</span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full bg-primary" style={{ width: attempt.progress + "%" }} /></span>
          <span className="w-12 shrink-0 text-right text-muted">{attempt.score === null ? attempt.progress + "%" : attempt.score + "/100"}</span>
        </button>
      ))}</div>
      <p className="mt-3 text-[11px] text-muted">{picked === null ? "Pick a finished attempt to promote it." : "Using " + attempts[picked].model + " as the answer."}</p>
    </div>
  );
}
