/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import type { ComponentType, ReactNode } from "react";
import type { AppShellProps } from "../app-shell";
import * as impl from "./tool-calls";

/*
 * Agent Tool Calls – one agent and the tools it can call, as a board you can pan and zoom (or an org chart / compact
 * list): each tool card shows its calls, failures and state (Calling, Needs you, Failed, Ready, Paused); links pulse
 * while a call runs. Below sits the calls table (Tool calls · Failed) with time, tool, input, duration and tokens.
 * Clicking the agent, a tool or a call opens it in a side panel: the agent's numbers, a tool's mode (Allowed, Ask first,
 * Paused) and recent calls, or a call's input and output with Copy. Calls waiting for approval can be approved or
 * rejected; "+ Connect a tool" opens the Integration Picker. With `live` the agent keeps calling tools on a timer.
 *
 * The screen itself is a faithful conversion of upstream's chunk in ./tool-calls.tsx; this file is its typed API.
 */

/** The agent whose tool calls are shown */
export type ToolCallsAgent = {
  id: string;
  name: string;
  /** What it does, under its name */
  task?: string;
  model?: string;
  /** Who makes the model – "anthropic" and "openai" draw their logo */
  maker?: string;
};

/** How a tool may be called: freely, after approval, or not at all */
export type ToolMode = "auto" | "ask" | "off";

/** A tool the agent can call */
export type AgentTool = {
  id: string;
  name: string;
  /** The function the agent calls, e.g. "browse" */
  fn: string;
  logo?: ReactNode;
  /** Where it comes from, e.g. "Built-in · Browser" */
  source: string;
  description?: string;
  features?: string[];
  params?: { name: string; type: string; required?: boolean }[];
  mode?: ToolMode;
};

export type ToolCallStatus =
  "running" | "waiting" | "done" | "failed" | "rejected";

/** One call of a tool */
export type ToolCall = {
  id: string;
  /** The tool's id */
  tool: string;
  /** When it started, epoch ms */
  at: number;
  status: ToolCallStatus;
  input: Record<string, unknown>;
  /** How long it took; leave out while it runs */
  ms?: number;
  output?: string;
  tokens?: number;
  /** The run it belongs to */
  run?: string;
  error?: string;
};

/** What a click opened: the agent, a tool or a call (null when the panel closes) */
export type ToolCallsSelection = {
  kind: "agent" | "tool" | "call";
  id: string;
} | null;

export type AgentToolCallsScreenProps = Omit<
  AppShellProps,
  "children" | "layout"
> & {
  /** Workspace name (default "Northwind") */
  workspace?: string;
  agent?: ToolCallsAgent;
  tools?: AgentTool[];
  calls?: ToolCall[];
  /** The time the screen treats as now, epoch ms (default the sample's Nov 19 2026, 09:41) */
  now?: number;
  /** Keep calling tools on a timer (default true) */
  live?: boolean;
  defaultRange?: "today" | "7d" | "30d";
  onSelect?: (selection: ToolCallsSelection) => void;
  onResolve?: (call: ToolCall, decision: "approve" | "reject") => void;
  onModeChange?: (tool: AgentTool, mode: ToolMode) => void;
  onDisconnect?: (tool: AgentTool) => void;
  onConnect?: (tool: AgentTool) => void;
  /** Tools that can be connected from "+ Connect a tool" */
  catalog?: AgentTool[];
  onAddTool?: () => void;
  /** Called with true when the agent is paused, false when it works again */
  onPause?: (paused: boolean) => void;
  loading?: boolean;
  empty?: boolean;
  /** org: agent above its tools · canvas: free board · compact: a list (default org) */
  layout?: "org" | "canvas" | "compact";
};

export const AgentToolCallsScreen =
  impl.AgentToolCallsScreen as ComponentType<AgentToolCallsScreenProps>;
export const sampleAgent = impl.sampleAgent as ToolCallsAgent;
export const sampleTools = impl.sampleTools as AgentTool[];
export const sampleCalls = impl.sampleCalls as ToolCall[];
export const toolCatalog = impl.toolCatalog as AgentTool[];
/** The sample's "now": Nov 19 2026, 09:41 local time */
export const SAMPLE_NOW = impl.SAMPLE_NOW as number;
