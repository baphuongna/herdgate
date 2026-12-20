"use client";

import { useEffect, useState } from "react";
import AgentFlameGraph, { type FlameNode } from "./index";
import { ClaudeMark, GeminiMark, GithubIcon, LinearIcon, NotionIcon, OpenAIMark, ShellIcon, SlackIcon } from "./icons";

// One release run: orchestrator → subagents → their LLM and tool calls.
// Times are seconds from the start of the run; agents get their totals from children.
const ms = (seconds: number) => Math.round(seconds * 1000);

const llmIcon = (name: string) => name.includes("gpt") ? <OpenAIMark /> : name.includes("gemini") ? <GeminiMark /> : <ClaudeMark />;
const toolIcon = (name: string) => name.startsWith("linear") ? <LinearIcon />
  : name.startsWith("notion") ? <NotionIcon />
  : name.startsWith("github") ? <GithubIcon />
  : name.startsWith("slack") ? <SlackIcon />
  : <ShellIcon />;

const toolNames: Record<string, string> = { github: "GitHub", notion: "Notion", slack: "Slack", linear: "Linear", shell: "Shell" };

const llm = (
  id: string, name: string, from: number, to: number, tokens: number, cost: number,
  detail: string, children?: FlameNode[],
): FlameNode => ({
  id, name, kind: "llm", start: ms(from), end: ms(to), tokens, cost, detail,
  model: name, icon: llmIcon(name), children,
});

const tool = (id: string, name: string, from: number, to: number, detail: string, extra: Partial<FlameNode> = {}): FlameNode => ({
  id, name, kind: "tool", start: ms(from), end: ms(to), detail,
  tool: toolNames[name.split(".")[0]], icon: toolIcon(name), ...extra,
});

const agent = (id: string, name: string, model: string, from: number, to: number, children: FlameNode[]): FlameNode => ({
  id, name, kind: "agent", model, start: ms(from), end: ms(to), children,
});

const root: FlameNode = agent("orchestrator", "Orchestrator", "claude-opus-4.5", 0, 134, [
  llm("o-plan", "claude-opus-4.5", 0.3, 4.2, 6200, 0.615, "Split “Ship v2.4” into a plan for four agents", [
    tool("o-1", "linear.list_issues", 1.4, 2.6, "milestone: v2.4 · 23 issues"),
  ]),
  agent("planner", "Planner", "claude-sonnet-4.5", 4.5, 21, [
    llm("p-1", "claude-sonnet-4.5", 4.8, 11.2, 14800, 0.21, "Read the v2.4 milestone and draft the release plan", [
      tool("p-1a", "notion.fetch_page", 7, 8.6, "Release checklist"),
      tool("p-1b", "linear.list_issues", 8.9, 10.3, "label: breaking"),
    ]),
    llm("p-4", "claude-sonnet-4.5", 11.6, 20.6, 11600, 0.17, "Order the work and hand it out", [
      tool("p-4a", "linear.update_issue", 17.6, 19.2, "23 issues → v2.4 board"),
    ]),
  ]),
  agent("researcher", "Researcher", "gpt-5", 21.5, 52, [
    tool("r-1", "github.search_code", 22, 25.5, "useStream( · 41 results"),
    llm("r-2", "gpt-5", 25.8, 33, 18400, 0.29, "Which call sites break with the new stream API?", [
      tool("r-2a", "github.get_file", 29.5, 30.6, "src/stream.ts"),
      tool("r-2b", "github.get_file", 30.9, 32.2, "src/client.ts"),
    ]),
    agent("scout", "Docs Scout", "gemini-2.5-pro", 33.3, 45, [
      tool("r-3a", "notion.search", 33.6, 35.4, "“streaming” in Engineering docs"),
      llm("r-3b", "gemini-2.5-pro", 35.7, 41.8, 40100, 0.58, "Summarise 14 docs pages for breaking changes", [
        tool("r-3c", "notion.fetch_page", 37.2, 38.6, "Streaming guide"),
        tool("r-3d", "notion.fetch_page", 38.9, 40.3, "Migrating to v2"),
      ]),
      agent("links", "Link Checker", "gpt-5-mini", 42, 44.8, [
        llm("r-3e", "gpt-5-mini", 42.2, 44.6, 1800, 0.005, "Check every link in the changed docs", [
          tool("r-3f", "github.get_file", 43, 44.2, "docs/links.json"),
        ]),
      ]),
    ]),
    tool("r-4", "github.get_file", 45.3, 47.2, "packages/sdk/CHANGELOG.md"),
    llm("r-5", "gpt-5-mini", 47.5, 51.6, 6100, 0.02, "Write the findings for the Coder"),
  ]),
  agent("coder", "Coder", "claude-sonnet-4.5", 52.5, 123.5, [
    llm("c-1", "claude-sonnet-4.5", 53, 64, 30900, 0.58, "Write the patch for 9 files", [
      tool("c-1a", "github.get_file", 55, 56.4, "src/stream.ts"),
      tool("c-1b", "github.search_code", 57, 59, "onChunk( · 12 results"),
      tool("c-1c", "github.update_file", 61, 63, "9 files"),
    ]),
    tool("c-2", "github.create_branch", 64.2, 65.4, "release/v2.4"),
    tool("c-3", "shell.run", 65.6, 72, "pnpm install"),
    agent("tests", "Test Runner", "claude-haiku-4.5", 72.5, 112, [
      tool("t-1", "shell.run", 73, 80, "pnpm test", {
        status: "failed", error: "3 tests failed in stream.test.ts – timeout after 5000ms",
      }),
      agent("fixer", "Fixer", "claude-sonnet-4.5", 80.3, 106, [
        agent("repro", "Repro", "claude-haiku-4.5", 80.5, 95, [
          llm("x-1", "claude-haiku-4.5", 80.7, 84.5, 2600, 0.01, "Make the timeout happen on purpose", [
            tool("x-1a", "shell.run", 81.4, 84.2, "pnpm test stream --repeat 20"),
          ]),
          agent("bisect", "Bisect", "claude-haiku-4.5", 84.8, 94.8, [
            llm("x-2", "claude-haiku-4.5", 85, 88, 2100, 0.01, "Find the commit that broke it", [
              tool("x-2a", "shell.run", 85.9, 87.7, "git bisect start v2.3 HEAD"),
            ]),
            agent("shard-1", "Shard 1", "claude-haiku-4.5", 88.3, 91.4, [
              llm("x-3", "claude-haiku-4.5", 88.4, 91.2, 1400, 0.005, "Run the first half of the commits", [
                tool("x-3a", "shell.run", 89, 91, "git bisect run pnpm test"),
              ]),
            ]),
            agent("shard-2", "Shard 2", "claude-haiku-4.5", 91.6, 94.6, [
              llm("x-4", "claude-haiku-4.5", 91.7, 94.4, 1400, 0.005, "Run the second half of the commits", [
                tool("x-4a", "shell.run", 92.3, 94.2, "git bisect run pnpm test"),
              ]),
            ]),
          ]),
        ]),
        llm("f-1", "claude-sonnet-4.5", 95.3, 102, 8200, 0.11, "Patch the stream timeout", [
          tool("f-1a", "github.get_file", 96.4, 97.6, "src/stream.ts"),
          tool("f-1b", "github.update_file", 100, 101.6, "src/stream.ts"),
        ]),
        tool("f-2", "shell.run", 102.3, 105.8, "pnpm test stream"),
      ]),
      tool("t-3", "shell.run", 106.3, 111.8, "pnpm test"),
    ]),
    agent("linter", "Linter", "claude-haiku-4.5", 112.2, 117.6, [
      tool("l-1", "shell.run", 112.4, 115, "pnpm lint --fix"),
      llm("l-2", "claude-haiku-4.5", 115.2, 117.4, 4100, 0.015, "Explain the two rules it couldn’t fix"),
    ]),
    llm("c-6", "claude-sonnet-4.5", 117.8, 121.8, 19700, 0.47, "Review the diff and write the PR body", [
      tool("c-6a", "github.get_file", 118.4, 119.6, "the full diff"),
    ]),
    tool("c-7", "github.create_pr", 122, 123.3, "#1482 Ship v2.4"),
  ]),
  agent("writer", "Writer", "gemini-2.5-flash", 124, 134, [
    llm("w-1", "gemini-2.5-flash", 124.3, 128, 9800, 0.02, "Write the changelog", [
      tool("w-1a", "notion.fetch_page", 125.2, 126.4, "Changelog template"),
    ]),
    agent("notes", "Release Notes", "gemini-2.5-flash", 128.2, 131.4, [
      llm("w-2", "gemini-2.5-flash", 128.4, 131.2, 3200, 0.005, "Turn the changelog into release notes", [
        tool("w-2a", "notion.update_page", 129.8, 131, "Release notes · v2.4"),
      ]),
    ]),
    tool("w-3", "slack.post_message", 131.6, 133.6, "#releases · “v2.4 is out”"),
  ]),
]);

// Show only what has happened by `now`; in-flight blocks stay open and scale their totals.
function clip(node: FlameNode, now: number): FlameNode | null {
  if (node.start > now) return null;
  const children = node.children?.map((child) => clip(child, now)).filter((child): child is FlameNode => child !== null);
  if (node.end !== undefined && node.end <= now) return { ...node, children };
  const fraction = node.end !== undefined && node.end > node.start ? (now - node.start) / (node.end - node.start) : 1;
  return {
    ...node,
    status: "running",
    end: undefined,
    tokens: node.tokens ? Math.round(node.tokens * fraction) : node.tokens,
    cost: node.cost !== undefined ? node.cost * fraction : node.cost,
    children,
  };
}

// A retried block runs again, drops its error and finally turns green.
function finishRetry(node: FlameNode, id: string, progress: number): FlameNode {
  if (node.id === id && node.end !== undefined) {
    const next = { ...node };
    delete next.error;
    return progress < 1
      ? { ...next, status: "running", end: node.start + Math.max(0.02, progress) * (node.end - node.start) }
      : { ...next, status: "done" };
  }
  return node.children ? { ...node, children: node.children.map((child) => finishRetry(child, id, progress)) } : node;
}

const START = 92_000;
const END = 134_000;
const RESET_AT = 141_500;
const SPEED = 1.25;
const RETRY_MS = 4_000;

type Retry = { id: string; started: number };

export function AgentFlameGraphDemo() {
  const [{ elapsed, retry, clock }, setRun] = useState<{ elapsed: number; retry: Retry | null; clock: number }>({ elapsed: START, retry: null, clock: 0 });

  useEffect(() => {
    let last = performance.now();
    const timer = window.setInterval(() => {
      const current = performance.now();
      const delta = (current - last) * SPEED;
      last = current;
      setRun((run) => run.elapsed + delta > RESET_AT
        ? { elapsed: START, retry: null, clock: current }
        : { ...run, elapsed: run.elapsed + delta, clock: current });
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  const now = Math.min(elapsed, END);
  const clipped = clip(root, now);
  const tree = clipped && retry ? finishRetry(clipped, retry.id, (clock - retry.started) / RETRY_MS) : clipped;

  return (
    <AgentFlameGraph
      root={tree ?? root}
      now={now}
      title="Ship v2.4"
      onRetry={(node) => {
        const started = performance.now();
        setRun((run) => ({ ...run, retry: { id: node.id, started }, clock: started }));
      }}
    />
  );
}

export default AgentFlameGraphDemo;
