/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import type { ComponentType } from "react";
import type { AppShellProps, HugeIcon } from "../app-shell";
import * as impl from "./orchestration";

/*
 * Agent / Orchestration – a live multi-agent run as a tree on a canvas. The path bar (project · run menus) and run
 * controls (Pause / Resume / Stop / Run again) on top; the canvas draws the orchestrator and every agent it started as
 * cards with links where work flows to running agents (pan, zoom, fit, locate; arrow keys follow the tree). The run
 * panel below shows Trace (a bar per agent with its LLM and tool calls), Tokens & cost and Events. Opening an agent
 * shows its Overview, Tasks and Context on the right; an agent that waits for you asks there (Approve / Reject).
 * The clock runs on while live: running agents add time, tokens and cost.
 *
 * The screen itself is a faithful conversion of upstream's chunk in ./orchestration.tsx (untyped – the canvas, trace,
 * drawer and run simulation are ~4 000 lines); this file gives it its typed API.
 */

export type AoStatus = "queued" | "running" | "waiting" | "done" | "failed" | "stopped";

export type AoTask = { task: string; tool?: string; status?: "done" | "running" | "failed"; result?: string; tokens?: number; ms?: number };

export type AoAgent = {
  id: string;
  /** The agent that started it – the one without a parent is the orchestrator on top */
  parent?: string;
  name: string;
  role: string;
  task: string;
  model: string;
  maker?: string;
  mark?: string;
  /** Tool ids (see `tools`) */
  tools?: string[];
  status: AoStatus;
  /** ms from the start of the run */
  start?: number;
  end?: number;
  tokensIn?: number;
  tokensOut?: number;
  tokensCached?: number;
  /** Its own cost – the branch is summed up */
  cost?: number;
  /** Per second, keeps a running agent ticking */
  rate?: { tokens: number; cost: number };
  /** What a waiting agent asks you */
  ask?: string;
  /** What failed */
  error?: string;
  /** The agent it retries */
  retryOf?: string;
  tasks?: AoTask[];
  context?: unknown;
};

export type AoTool = { id: string; label: string; icon: HugeIcon };

export type AoSpan = {
  id: string;
  agent: string;
  name: string;
  kind: "agent" | "llm" | "tool";
  start: number;
  end?: number;
  status: AoStatus;
  detail?: string;
};

export type AoEvent = {
  id: string;
  /** ms from the start of the run – shows under Events once the clock reaches it */
  at: number;
  agent: string;
  type: "start" | "handoff" | "tool" | "approval" | "error" | "retry" | "done";
  text: string;
};

export type AoTab = "Trace" | "Tokens & cost" | "Events";

export type AoRunAction = "start" | "pause" | "resume" | "stop" | "restart";

export type AgentOrchestrationScreenProps = Omit<AppShellProps, "children" | "workspace"> & {
  /** Workspace in the sidebar (default "Northwind") */
  workspace?: string;
  /** Project in the path (default "Market research") */
  project?: string;
  /** The run in the path (default "run_8f3a2c") */
  runId?: string;
  agents?: AoAgent[];
  tools?: AoTool[];
  /** The trace's bars – made up from each agent's tasks when left out */
  spans?: AoSpan[];
  events?: AoEvent[];
  /** How far the run is when the screen opens, in ms (default 94 000) */
  elapsed?: number;
  /** Whether the clock runs on (default true) */
  live?: boolean;
  defaultTab?: AoTab;
  /** An agent's panel opened (null: closed) */
  onSelect?: (agent: AoAgent | null) => void;
  /** An answer to an agent that waits for you */
  onResolve?: (agent: AoAgent, answer: "approve" | "reject") => void;
  onRunControl?: (action: AoRunAction) => void;
  labels?: { start?: string; pause?: string; resume?: string; stop?: string; restart?: string };
  loading?: boolean;
  /** A run that hasn't started */
  empty?: boolean;
  className?: string;
};

export const AgentOrchestrationScreen = impl.AgentOrchestrationScreen as ComponentType<AgentOrchestrationScreenProps>;

/** Upstream's sample run: the orchestrator and its agents, 94 s in */
export const sampleAgents = impl.sampleAgents as AoAgent[];
export const sampleTools = impl.sampleTools as AoTool[];
export const sampleEvents = impl.sampleEvents as AoEvent[];
export const sampleElapsed = impl.sampleElapsed as number;
