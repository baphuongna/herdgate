/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

/* The thread's stylesheet (.ui-th / .ui-th-tp) is upstream's agent-thread string, kept once in agent-chat-rail */
import "../agent-chat-rail/index.css";
import "./index.css";

import type { ReactElement } from "react";
import type { AgentThreadProps } from "../agent-chat-rail";
import { AgentThread as ThreadImpl } from "../agent-chat-rail/thread";

/*
 * Agent Thread – the orchestrator's conversation inside the App Shell: your messages, the agent's tool steps, task
 * cards with progress rings, questions waiting in a dock above the composer, a task panel, offline / reconnecting
 * banners with a queued message, uploads, dictation, "jump to latest", the unread divider and the "while you were
 * away" card. The sidebar is the agent menu (Thread, Inbox, Tasks, Memory · Workspace).
 *
 * Upstream this screen and Agent Chat Rail share one chunk; its faithful conversion lives in
 * ../agent-chat-rail/thread.tsx and is reused here. Without `messages` the built-in sample plays the scenario
 * named by `simulate`.
 */

/** The sample scenarios the built-in thread can play (upstream's stage toolbar states) */
export type AgentThreadSimulation =
  | "live"
  | "decision"
  | "scrolled"
  | "offline"
  | "uploading"
  | "dictating"
  | "away"
  | "error";

export type AgentThreadScreenProps = Omit<AgentThreadProps, "simulate"> & {
  /** Which sample scenario plays when `messages` isn't given (default: a finished thread with two questions) */
  simulate?: AgentThreadSimulation;
};

const Thread = ThreadImpl as (props: AgentThreadScreenProps) => ReactElement;

export function AgentThreadScreen(props: AgentThreadScreenProps) {
  return <Thread {...props} />;
}
