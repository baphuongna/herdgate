"use client";
import { useState } from "react";

const templates = [
  { id: 1, title: "Summarize thread", text: "Summarize {thread} for {audience}, keeping {count} key points." },
  { id: 2, title: "Draft release note", text: "Write a release note for {feature} in a {tone} tone." },
];
export function PromptLibrary() {
  const [selected, setSelected] = useState(1);
  const template = templates.find((t) => t.id === selected) ?? templates[0];
  const [values, setValues] = useState<Record<string, string>>({ thread: "#482", audience: "the team", count: "3", feature: "Filters", tone: "calm" });
  const names = [...template.text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  const result = template.text.replace(/\{(\w+)\}/g, (_, name) => values[name] || "{" + name + "}");
  const complete = names.every((name) => values[name]?.trim());
  return (
    <div className="w-[26rem] max-w-full rounded-xl border border-line bg-surface p-4 text-left text-[12px]">
      <p className="font-medium">Prompt library</p>
      <div className="mt-3 flex gap-1">{templates.map((t) => <button key={t.id} type="button" onClick={() => setSelected(t.id)} className={"rounded-full px-2 py-1 text-[11px] " + (selected === t.id ? "bg-raised text-ink" : "text-muted")}>{t.title}</button>)}</div>
      <div className="mt-4 space-y-2">{names.map((name) => <label key={name} className="flex items-center gap-2 text-muted"><span className="w-20 shrink-0">{name}</span><input value={values[name] ?? ""} onChange={(e) => setValues({ ...values, [name]: e.target.value })} className="min-w-0 flex-1 rounded-md border border-line bg-canvas px-2 py-1 text-ink outline-none focus:border-primary" /></label>)}</div>
      <p className="mt-4 rounded-lg bg-canvas p-2.5 text-muted">{result}</p>
      <button type="button" disabled={!complete} className="mt-3 rounded-full bg-ink px-3 py-1.5 text-[11px] font-medium text-shell disabled:opacity-40">Use prompt</button>
    </div>
  );
}
