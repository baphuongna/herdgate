/* Preview based on Affect UI's Tool Access Map Clean example. */
"use client";

import { useState } from "react";
import { ToolAccessMap, type MapAgent } from "./index";
import "./demo.css";

const initialAgents: MapAgent[] = [
  { id: "researcher", name: "Researcher", model: "Sonnet 5.5", status: "done", task: "Read the docs", tools: [
    { id: "github", calls: [{ id: "r1", status: "done", input: { repo: "acme/web" }, duration: 310 }] },
    { id: "web", calls: [{ id: "r2", status: "done", input: { q: "rate limits" }, duration: 890 }] }, { id: "notion" },
  ] },
  { id: "coder", name: "Coder", model: "GPT-6 Sol", status: "running", task: "Build the pricing page and wire up checkout", tools: [
    { id: "github", calls: [{ id: "c1", status: "done", input: { path: "app/pricing/page.tsx", lines: 184 }, output: { sha: "4b1e09a" }, duration: 520 }, { id: "c2", status: "done", input: { branch: "pricing-page", from: "main" }, duration: 450 }] },
    { id: "terminal", calls: [{ id: "c3", status: "done", input: { cmd: "npm install" }, duration: 2100 }, { id: "c4", status: "running", input: { cmd: "npm test" } }] },
    { id: "stripe", calls: [{ id: "c5", status: "done", input: { id: "price_1" }, duration: 730 }] },
    { id: "figma", calls: [{ id: "c6", status: "done", input: { file: "pricing" }, duration: 1200 }] },
    { id: "database", calls: [{ id: "c7", status: "done", input: { table: "plans" }, duration: 280 }] }, { id: "web" },
  ] },
  { id: "writer", name: "Writer", model: "Sonnet 5.5", status: "waiting", task: "Draft the changelog", tools: [{ id: "notion", calls: [{ id: "w1", status: "waiting", input: { page: "changelog" } }] }, { id: "slack" }] },
  { id: "analyst", name: "Analyst", model: "Grok 5", status: "done", task: "Compare usage", tools: [{ id: "database", calls: [{ id: "a1", status: "done", input: { sql: "select 1" }, duration: 640 }] }, { id: "hubspot" }] },
];

export default function ToolAccessMapDemo() {
  const [agents, setAgents] = useState(initialAgents);
  return <div className="tam-demo"><ToolAccessMap agents={agents} onReplay={(_call, input, tool, agent) => {
    setAgents((current) => current.map((item) => item.id !== agent.id ? item : { ...item, tools: item.tools.map((entry) => entry.id !== tool.id ? entry : { ...entry, calls: [{ id: crypto.randomUUID(), input, status: "done", replay: true }, ...(entry.calls ?? [])] }) }));
  }} /></div>;
}
