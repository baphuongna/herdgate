"use client";

import { useEffect, useState } from "react";
import AgentGraph, { type GraphCall, type GraphNode, type GraphStatus } from "./index";
import { ClaudeMark, DatabaseIcon, GeminiMark, GithubIcon, HubspotIcon, NotionIcon, OpenAIMark, SlackIcon, StripeIcon, WebSearchIcon, YouIcon } from "./icons";

const baseNodes: GraphNode[] = [
  { id: "lead", kind: "agent", name: "Orchestrator", short: "Lead", detail: "Opus 5.5", icon: <ClaudeMark />, lead: true },
  { id: "research", kind: "agent", name: "Researcher", short: "Research", detail: "Sonnet 5.5", icon: <ClaudeMark /> },
  { id: "analyst", kind: "agent", name: "Analyst", detail: "Gemini 3.8 Pro", icon: <GeminiMark /> },
  { id: "coder", kind: "agent", name: "Coder", detail: "GPT-6 Sol", icon: <OpenAIMark /> },
  { id: "writer", kind: "agent", name: "Writer", detail: "Sonnet 5.5", icon: <ClaudeMark /> },
  { id: "web", kind: "tool", name: "Web search", short: "Search", detail: "Search API", icon: <WebSearchIcon /> },
  { id: "notion", kind: "tool", name: "Notion", detail: "Launch workspace", icon: <NotionIcon /> },
  { id: "hubspot", kind: "tool", name: "HubSpot", detail: "CRM", icon: <HubspotIcon /> },
  { id: "db", kind: "tool", name: "Database", short: "DB", detail: "Postgres, read-only", icon: <DatabaseIcon /> },
  { id: "github", kind: "tool", name: "GitHub", detail: "acme/web", icon: <GithubIcon /> },
  { id: "stripe", kind: "tool", name: "Stripe", detail: "Payments, test mode", icon: <StripeIcon /> },
  { id: "slack", kind: "tool", name: "Slack", detail: "#launch", icon: <SlackIcon /> },
  { id: "you", kind: "user", name: "You", icon: <YouIcon />, doing: "Asked for the pricing launch" },
];

const baseEdges: [string, string][] = [
  ["you", "lead"],
  ["lead", "research"],
  ["lead", "analyst"],
  ["lead", "coder"],
  ["lead", "writer"],
  ["lead", "slack"],
  ["research", "web"],
  ["research", "notion"],
  ["analyst", "db"],
  ["analyst", "hubspot"],
  ["coder", "github"],
  ["coder", "stripe"],
  ["writer", "notion"],
  ["writer", "slack"],
  ["writer", "you"],
];

type Beat = [string, string, number, number, string, boolean?];
const beats: Beat[] = [
  ["you", "lead", 0, 12.2, "Ship the new pricing page"],
  ["lead", "research", 0.5, 5.6, "Compare competitor pricing"],
  ["lead", "coder", 0.8, 10.4, "Build the page and checkout"],
  ["lead", "analyst", 1.1, 6, "Pull plan usage numbers"],
  ["lead", "writer", 1.4, 9.5, "Write and announce the copy"],
  ["research", "web", 1.2, 0.9, "pricing linear.app"],
  ["research", "web", 1.9, 0.8, "pricing notion.so"],
  ["research", "web", 2.6, 0.9, "pricing vercel.com"],
  ["research", "web", 3.3, 0.7, "G2 reviews about price"],
  ["research", "web", 4, 0.8, "pricing figma.com"],
  ["research", "notion", 4.8, 0.7, "Save the comparison"],
  ["research", "notion", 5.5, 0.6, "Add the sources"],
  ["analyst", "db", 1.7, 0.9, "Seats per plan"],
  ["analyst", "hubspot", 2.1, 0.9, "Deals lost on price"],
  ["analyst", "db", 2.6, 0.8, "Revenue per seat"],
  ["analyst", "db", 3.4, 1, "Churn by plan"],
  ["analyst", "hubspot", 4.1, 0.8, "Top objections"],
  ["analyst", "db", 4.7, 0.8, "Upgrades in 90 days"],
  ["analyst", "hubspot", 6.2, 0.7, "Tag the lost deals"],
  ["coder", "github", 1.5, 0.8, "Create branch pricing-v2"],
  ["coder", "github", 2.8, 1, "Read PricingTable.tsx"],
  ["coder", "github", 4, 0.9, "Commit the new layout"],
  ["coder", "stripe", 5.3, 0.8, "Create three prices"],
  ["coder", "stripe", 6.1, 0.7, "Create coupon LAUNCH20"],
  ["coder", "stripe", 7, 0.8, "Test a checkout session"],
  ["coder", "github", 8, 1, "Run the checkout tests", true],
  ["coder", "github", 10.6, 0.8, "Fix the coupon, run again"],
  ["coder", "github", 11.5, 0.7, "Open PR #482"],
  ["writer", "notion", 2.4, 0.7, "Read the brief"],
  ["writer", "notion", 3.6, 0.8, "Draft the plan copy"],
  ["writer", "notion", 5, 0.8, "Draft the announcement"],
  ["writer", "notion", 6.1, 0.7, "Add the Analyst's numbers"],
  ["writer", "you", 7, 2.2, "Post the announcement to #launch?"],
  ["writer", "slack", 9.6, 0.7, "Post to #launch"],
  ["writer", "slack", 10.4, 0.6, "Ping @design for the hero"],
  ["lead", "slack", 12.3, 0.6, "Summary to #team"],
  ["analyst", "db", 12.8, 0.8, "Refresh the dashboard"],
  ["research", "web", 13.2, 0.6, "Check annual discounts"],
];

type Scene = [number, GraphStatus, string];
const scenes: Record<string, Scene[]> = {
  lead: [
    [0, "working", "Splitting the launch into four jobs"],
    [2, "working", "Waiting on four agents"],
    [12.4, "done", "Sent you the summary"],
  ],
  research: [
    [0, "idle", "Waiting for a job"],
    [1, "working", "Reading the pricing pages of five competitors"],
    [4.7, "working", "Saving the comparison to Notion"],
    [6.2, "done", "The comparison is in Notion"],
  ],
  analyst: [
    [0, "idle", "Waiting for a job"],
    [1.5, "working", "Counting seats and upgrades per plan"],
    [4, "working", "Reading lost deals in HubSpot"],
    [7, "done", "Sent the usage summary to the Orchestrator"],
  ],
  coder: [
    [0, "idle", "Waiting for a job"],
    [1.3, "working", "Building the pricing page on a new branch"],
    [5, "working", "Setting up prices and a coupon in Stripe"],
    [7.9, "working", "Running the checkout tests"],
    [9, "error", "2 of 14 checkout tests fail – the coupon isn't applied"],
    [10.6, "working", "Fixing the coupon and running the tests again"],
    [12.2, "done", "Opened PR #482"],
  ],
  writer: [
    [0, "idle", "Waiting for a job"],
    [1.9, "working", "Drafting the copy for the three plans"],
    [7, "waiting", "Asks you: post the announcement to #launch?"],
    [9.2, "working", "Posting the announcement"],
    [11, "done", "The announcement is live in #launch"],
  ],
};

const LOOP = 14;
const STRIPE_WINDOW: [number, number] = [4.8, 13.4];
const LEAD_IN = 1.5;
const costOf = ([from]: Beat, index: number) => (from === "you" ? 0 : from === "lead" ? 0.021 : 0.004 + ((index * 37) % 7) * 0.001);
const perAgent = new Map<string, number>();
beats.forEach((beat, index) => perAgent.set(beat[0], (perAgent.get(beat[0]) ?? 0) + costOf(beat, index)));

function snapshot(elapsed: number, startedAt: number) {
  const cycle = Math.floor(elapsed / LOOP);
  const local = elapsed - cycle * LOOP;
  const hasStripe = local >= STRIPE_WINDOW[0] && local < STRIPE_WINDOW[1];
  const nodes: GraphNode[] = baseNodes
    .filter((node) => node.id !== "stripe" || hasStripe)
    .map((node) => {
      const timeline = scenes[node.id];
      const total = perAgent.has(node.id)
        ? cycle * perAgent.get(node.id)! +
          beats.reduce((sum, beat, index) => sum + (beat[0] === node.id && beat[2] <= local ? costOf(beat, index) : 0), 0)
        : undefined;
      if (!timeline) return node.kind === "user" ? node : { ...node, cost: total };
      const [, status, doing] = [...timeline].reverse().find(([at]) => local >= at) ?? timeline[0];
      return { ...node, status, doing, cost: total };
    });
  const liveIds = new Set(nodes.map((node) => node.id));
  const calls: GraphCall[] = [];
  for (let c = Math.max(0, cycle - 4); c <= cycle; c++) {
    beats.forEach(([from, to, at, ms, label, failed], index) => {
      const start = c * LOOP + at;
      if (start > elapsed || !liveIds.has(from) || !liveIds.has(to)) return;
      calls.push({
        id: `${c}:${index}`,
        from,
        to,
        label,
        at: startedAt + start * 1000,
        ms: ms * 1000,
        status: elapsed >= start + ms ? (failed ? "error" : "ok") : "pending",
      });
    });
  }
  calls.sort((a, b) => a.at - b.at);
  return { nodes, calls, edges: baseEdges.filter(([a, b]) => liveIds.has(a) && liveIds.has(b)) };
}

export function AgentGraphDemo() {
  const [elapsed, setElapsed] = useState(0);
  const [startedAt] = useState(() => Date.now());
  const [origin] = useState(() => performance.now());
  useEffect(() => {
    const timer = window.setInterval(() => setElapsed(Math.max(0, (performance.now() - origin) / 1000 - LEAD_IN)), 100);
    return () => window.clearInterval(timer);
  }, []);
  const { nodes, calls, edges } = snapshot(elapsed, startedAt);
  return <AgentGraph nodes={nodes} calls={calls} edges={edges} now={startedAt + elapsed * 1000} />;
}

export default AgentGraphDemo;
