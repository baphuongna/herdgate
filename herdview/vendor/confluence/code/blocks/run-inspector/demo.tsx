"use client";

import { useEffect, useState } from "react";
import { RunInspector, type RunSpan } from ".";

const span = (id: string, name: string, kind: RunSpan["kind"], start: number, end: number, now: number, extra: Partial<RunSpan> = {}): RunSpan => ({ id, name, kind, start, end: now >= end ? end : undefined, status: now >= end ? extra.status ?? "done" : "running", ...extra, ...(now < end ? { status: "running", end: undefined } : {}) });

export default function RunInspectorDemo() {
  const [now, setNow] = useState(1);
  useEffect(() => { const id = window.setInterval(() => setNow((value) => value >= 85000 ? 1 : value + 1000), 1000); return () => window.clearInterval(id); }, []);
  const calls = (items: RunSpan[]) => items.filter((item) => item.start <= now);
  const research: RunSpan = { ...span("research", "Researcher", "agent", 4000, 34000, now, { model: "Sonnet 5.5", task: "Compare the pricing of five competitors" }), children: calls([
    span("search-linear", "Search Linear pricing", "tool", 4500, 9900, now, { tool: "web_search", cost: .003, result: "Found current pricing and plan limits." }),
    span("search-notion", "Search Notion pricing", "tool", 10000, 17200, now, { tool: "web_search", cost: .003 }),
    span("query", "Query plan usage", "tool", 17500, 21000, now, { tool: "query_usage", cost: .004 }),
    span("reviews", "Read G2 reviews", "tool", 21000, 34000, now, { tool: "web_search", cost: .01 }),
    span("summary", "Summarize findings", "llm", 25000, 34300, now, { model: "Sonnet 5.5", tokensIn: 12000, tokensOut: 3000, cost: .03 }),
  ]) };
  const writer: RunSpan = { ...span("writer", "Writer", "agent", 8000, 45000, now, { model: "Sonnet 5.5", task: "Write the copy for the three plans" }), children: calls([
    span("voice", "Read brand voice", "tool", 8500, 12100, now, { tool: "read_file", cost: .002 }),
    span("frames", "Read pricing frames", "tool", 12000, 17100, now, { tool: "read_file", cost: .002 }),
    span("draft", "Draft plan copy", "llm", 17000, 40000, now, { model: "Sonnet 5.5", tokensIn: 16000, tokensOut: 4000, cost: .08 }),
    span("save", "Save draft", "tool", 40000, 43600, now, { tool: "write_file", cost: .002 }),
  ]) };
  const coder: RunSpan = { ...span("coder", "Coder", "agent", 12000, 76000, now, { model: "GPT-6 Sol", task: "Build the page and wire up checkout" }), children: calls([
    span("branch", "Create branch", "tool", 12500, 14600, now, { tool: "git", cost: .002 }),
    span("page", "Write pricing page", "llm", 15000, 35000, now, { model: "GPT-6 Sol", tokensIn: 20000, tokensOut: 5000, cost: .18 }),
    span("prices", "Create prices", "tool", 35000, 38000, now, { tool: "stripe", cost: .002 }),
    span("test", "Run checkout tests", "tool", 38000, 46400, now, { tool: "run_tests", status: "failed", error: "2 of 14 checkout tests fail – coupon codes aren't applied to seat prices", args: '{command: "pnpm test checkout"}', cost: .002 }),
    span("fix", "Fix coupon calculation", "llm", 46500, 68000, now, { model: "GPT-6 Sol", tokensIn: 10000, tokensOut: 2000, cost: .05 }),
    span("retest", "Run checkout tests again", "tool", 68000, 74000, now, { tool: "run_tests", result: "14 tests passed", cost: .002 }),
  ]) };
  const run: RunSpan = { ...span("orchestrator", "Orchestrator", "agent", 1, 80000, now, { model: "Opus 5.5", task: "Launch the new pricing page by Friday" }), children: [...calls([span("plan", "Plan the launch", "llm", 1, 6901, now, { model: "Opus 5.5", tokensIn: 4000, tokensOut: 1000, cost: .06 })]), ...[research, writer, coder].filter((item) => item.start <= now)] };
  const supervisor: RunSpan = { ...span("inspector", "Inspector", "agent", 1000, 79000, now, { model: "Haiku 5.5", task: "Watches cost, errors and what reaches main" }), children: calls([span("budget", "Check budget", "tool", 1500, 3900, now, { tool: "check_budget", cost: .001 }), span("secrets", "Scan for secrets", "tool", 20000, 22400, now, { tool: "scan", cost: .001 }), span("review", "Review failed tests", "tool", 47000, 51500, now, { tool: "review", cost: .002 })]) };
  return <RunInspector run={run} supervisor={supervisor} now={now} />;
}
