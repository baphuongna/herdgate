/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import type { ComponentType, ReactNode } from "react";
import type { AppShellProps, HugeIcon } from "../app-shell";
import * as impl from "./workflow";

/*
 * Workflow Builder – a node canvas inside the app shell: breadcrumbs (workspace / project / branch menus) and
 * Publish on top, a palette of triggers, tools, logic and actions on the left (click to add, drag onto the
 * canvas), nodes you drag, connect from their output ports and remove (⌘Z brings them back), comment pins, a
 * toolbar (select · comment · palette · fit · zoom · Run), a settings panel per node on the right and a run
 * panel at the bottom (payload, triggers, errors, timeline, runs) that steps through a test run node by node.
 *
 * Keyboard on the canvas: arrows move between nodes along the flow, Alt+arrows nudge (Shift: 50px), Enter opens
 * settings, Delete removes, E walks the node's connections, A opens Add after it, V/C pick select/comment,
 * +/− zoom, Shift+1 fits, Space+drag pans, ⌘Z undoes a removal, Escape steps back out.
 *
 * The implementation in ./workflow.tsx is a faithful conversion of upstream's minified chunk; this file types it.
 */

export type WorkflowNodeKind = "trigger" | "agent" | "tool" | "logic" | "action";

/** Settings a node keeps; which ones apply depends on its type */
export type WorkflowNodeConfig = {
  /** Triggers: where events come from (e.g. "Sign-up form") and whether the trigger is on */
  source?: string;
  active?: boolean;
  /** Document upload: any file, or only `exts` */
  fileMode?: "all" | "specific";
  exts?: string[];
  /** AI Agent */
  model?: string;
  instructions?: string;
  tools?: string[];
  /** HTTP request */
  method?: string;
  url?: string;
  /** Branch: the first condition decides Yes / No */
  conditions?: { field: string; op: "equals" | "not" | "contains"; value: string }[];
  /** Database */
  table?: string;
  operation?: string;
  /** Notification / Send email */
  channel?: string;
  message?: string;
  [key: string]: unknown;
};

export type WorkflowNode = {
  id: string;
  /** A palette item's type (signup, upload, schedule, hook-in, agent, http, calc, parser, validate, branch, merge, wait, loop, database, notify, email, hook-out, end) */
  type: string;
  title: string;
  description?: string;
  /** Mono line in place of the palette item's */
  sub?: string;
  /** Top left corner on the canvas, px */
  x: number;
  y: number;
  config?: WorkflowNodeConfig;
};

/** A connection from a node's output port ("out", or "yes" / "no" on a branch) to another node */
export type WorkflowEdge = { id: string; from: string; port: string; to: string };

export type WorkflowPaletteItem = {
  type: string;
  label: string;
  kind: WorkflowNodeKind;
  icon: HugeIcon;
  /** Mono line on the node, e.g. "[http]" */
  sub: string;
  description: string;
};
export type WorkflowPaletteGroup = { id: string; label: string; items: WorkflowPaletteItem[] };

/** A comment pin on the canvas */
export type WorkflowComment = { id: string; x: number; y: number; text: string; author?: string };

/** What a test run reports for one node (defaults per type otherwise); an error stops the run there */
export type WorkflowStepResult = { ms?: number; credits?: number; error?: string };

export type WorkflowBuilderScreenProps = Omit<AppShellProps, "children"> & {
  /** First breadcrumb (default "Northwind") */
  workspace?: string;
  /** Second breadcrumb (default "Customer onboarding") */
  project?: string;
  /** Third breadcrumb (default "Main") */
  branch?: string;
  nodes?: WorkflowNode[];
  edges?: WorkflowEdge[];
  palette?: WorkflowPaletteGroup[];
  comments?: WorkflowComment[];
  stepResults?: Record<string, WorkflowStepResult>;
  labels?: { publish?: string };
  /** Skeleton canvas */
  loading?: boolean;
  /** No nodes – the canvas asks for a trigger */
  empty?: boolean;
  children?: ReactNode;
};

/** The whole screen: app shell + workflow builder */
export const WorkflowBuilderScreen = impl.WorkflowBuilder as ComponentType<WorkflowBuilderScreenProps>;

export const sampleNodes = impl.sampleNodes as WorkflowNode[];
export const sampleEdges = impl.sampleEdges as WorkflowEdge[];
export const samplePalette = impl.samplePalette as WorkflowPaletteGroup[];
/** The test payload the run panel shows */
export const samplePayload = impl.samplePayload as Record<string, unknown>;
/** Node size on the canvas, px */
export const NODE_W = impl.NODE_W as number;
export const NODE_H = impl.NODE_H as number;
