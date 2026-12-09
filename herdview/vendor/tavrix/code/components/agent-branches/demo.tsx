/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import AgentBranches, { type AgentBranchesAgent, type AgentBranchesTask } from "./index";

/* The live demo from upstream: a report lead forks three researchers at once,
 * waits for each to join back, forks two more for the final pass, then finishes.
 * The whole run takes 64 seconds, then starts over. */

const AGENTS: AgentBranchesAgent[] = [
  { id: "lead", name: "Report lead" },
  { id: "market", name: "Market research", parent: "lead", start: 6.5, summary: 2400 },
  { id: "rivals", name: "Competitors", parent: "lead", start: 6.5, summary: 3100 },
  { id: "voice", name: "Customer voice", parent: "lead", start: 6.5, summary: 1800 },
  { id: "facts", name: "Fact check", parent: "lead", start: 46.5, summary: 1200 },
  { id: "style", name: "Style edit", parent: "lead", start: 46.5, summary: 600 },
];

const TASKS: AgentBranchesTask[] = [
  { id: "t1", agent: "lead", label: "Plan", start: 0, end: 6, tokens: 4000 },
  { id: "t2", agent: "market", label: "Search", start: 8, end: 14, tokens: 18000 },
  { id: "t3", agent: "market", label: "Read 12 sources", start: 14, end: 22, tokens: 96000 },
  { id: "t4", agent: "market", label: "Sum up", start: 22, end: 25, tokens: 3000 },
  { id: "t5", agent: "rivals", label: "Crawl 5 sites", start: 8, end: 18, tokens: 54000 },
  { id: "t6", agent: "rivals", label: "Compare pricing", start: 18, end: 28, tokens: 22000 },
  { id: "t7", agent: "rivals", label: "Sum up", start: 28, end: 32, tokens: 3000 },
  { id: "t8", agent: "voice", label: "Query CRM", start: 8, end: 13, tokens: 12000 },
  { id: "t9", agent: "voice", label: "Cluster 1,284 tickets", start: 13, end: 23, tokens: 41000 },
  { id: "t10", agent: "lead", label: "Write the draft", start: 35, end: 46, tokens: 14000 },
  { id: "t11", agent: "facts", label: "Check 18 claims", start: 48, end: 55, tokens: 28000 },
  { id: "t12", agent: "style", label: "Tone", start: 48, end: 52, tokens: 9000 },
  { id: "t13", agent: "lead", label: "Final edit", start: 58, end: 64, tokens: 6000 },
];

export default function AgentBranchesDemo() {
  return (
    <div className="abr-demo mx-auto w-full max-w-[860px] px-4">
      <AgentBranches title="Q4 market report" agents={AGENTS} tasks={TASKS} duration={64} />
    </div>
  );
}
