"use client";
import { useState } from "react";

const items = [
  { id: 1, title: "Send invoice to customer", risk: "High", file: "apps/billing/send.ts", line: "await mail.send(to, invoice)" },
  { id: 2, title: "Update pricing page", risk: "Medium", file: "app/pricing/page.tsx", line: "const price = plan.price * 1.1" },
  { id: 3, title: "Rename test file", risk: "Low", file: "tests/auth.test.ts", line: "describe('login', () => {}" },
];
export function ReviewCenter() {
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState<number[]>([]);
  const item = items[index];
  const act = () => { setDone([...done, item.id]); setIndex((index + 1) % items.length); };
  return (
    <div className="w-[28rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <div className="flex items-center justify-between"><p className="font-medium">Review center</p><span className="text-[11px] text-muted">{items.length - done.length} open</span></div>
      <div className="mt-3 flex gap-1">{items.map((entry, i) => <span key={entry.id} className={"h-1 flex-1 rounded-full " + (i <= index ? "bg-primary" : "bg-raised")} />)}</div>
      <div className="mt-4 rounded-lg border border-line bg-canvas p-3">
        <div className="flex items-center justify-between"><p className="font-medium">{item.title}</p><span className={"rounded-full px-2 py-0.5 text-[10px] " + (item.risk === "High" ? "bg-red-400/10 text-red-300" : item.risk === "Medium" ? "bg-amber-400/10 text-amber-300" : "bg-emerald-400/10 text-emerald-300")}>{item.risk} risk</span></div>
        <p className="mt-2 text-[10px] text-muted">{item.file}</p>
        <p className="mt-2 rounded bg-raised p-2 font-mono text-[10px] text-ink">{item.line.split(" ").map((word, i) => word.includes("send") || word.includes("price") ? <mark key={i} className="bg-amber-400/25 text-amber-200">{word} </mark> : <span key={i}>{word} </span>)}</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">{[["Approve", "primary"], ["Edit", "raised"], ["Reject", "raised"], ["Skip", "raised"]].map(([label, tone]) => <button key={label} type="button" onClick={() => act()} className={"rounded-full px-2.5 py-1 text-[11px] " + (tone === "primary" ? "bg-primary text-shell" : "bg-raised text-muted hover:text-ink")}>{label}<kbd className="ml-1 text-[9px] opacity-60">{"1234"[items.findIndex((i) => i.id === item.id)]}</kbd></button>)}</div>
    </div>
  );
}
