/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import type { ReactElement } from "react";
import type { ChatModel } from "../../components/chat-composer";
import type { AppShellProps, HugeIcon, ShellArtifact, WorkspaceSource } from "../app-shell";
import { AgentThread as ThreadImpl } from "./thread";

/*
 * Agent Chat Rail – a chat with an assistant inside the App Shell with an app rail on its left: the thread
 * (your messages, the agent's tool steps, text and artifact chips, streaming replies), a composer with voice input
 * and attachments, a summary of running tasks and questions in the header, offline / reconnecting banners,
 * "jump to latest", an unread divider and an "while you were away" card, and the artifacts in the work area.
 *
 * Upstream it is the Agent Thread page component (`.ui-th`) given a rail, chats, and plain chat data. The page is a
 * faithful conversion of upstream's minified chunk in ./thread.tsx; this file gives it types.
 */

/** One tool step under an agent message ("Searched the web for …") */
export type ThreadTool = {
  id: string;
  label: string;
  icon?: HugeIcon;
  status: "running" | "done" | "failed" | "stopped";
  /** How long it took (done) */
  ms?: number;
  startedAt?: number;
};

/** A piece of an agent message */
export type ThreadPart =
  | { kind: "tools"; id: string; tools: ThreadTool[] }
  | { kind: "text"; text: string }
  | { kind: "artifacts"; names: string[] }
  | { kind: "task"; [key: string]: unknown }
  | { kind: "decision"; [key: string]: unknown }
  | { kind: "error"; text: string };

export type ThreadAttachment = { kind: "file" | "voice" | "video"; name?: string; size?: number; seconds?: number };

export type ThreadMessage =
  | {
      id: string;
      role: "user";
      /** Sent at (ms since epoch) */
      at: number;
      text: string;
      status?: "queued" | "sending" | "sent" | "failed";
      attachments?: ThreadAttachment[];
    }
  | {
      id: string;
      role: "agent";
      at: number;
      parts: ThreadPart[];
      /** Still writing: a caret and Stop */
      streaming?: boolean;
    };

/** A question the agent waits on, shown in the dock above the composer */
export type ThreadDecision = { id: string; kind?: "decision" | "pick" | "approval"; title?: string; [key: string]: unknown };

export type AgentThreadProps = Omit<AppShellProps, "children" | "workArea" | "panel"> & {
  /** Workspace name (default "Fieldwork") */
  workspace?: string;
  /** Controlled thread; without it the built-in sample conversation plays */
  messages?: ThreadMessage[];
  /** Called with the text and the attachments of a sent message */
  onSend?: (text: string, attachments: ThreadAttachment[]) => void;
  onStop?: () => void;
  onRetry?: (id: string) => void;
  /** Forces the connection state; without it the browser's online state is used */
  connection?: "online" | "offline" | "reconnecting";
  onReconnect?: () => void;
  /** When you last read the thread – newer messages get an unread divider */
  lastSeen?: number;
  /** Minutes away before the "while you were away" card shows (default 5) */
  awayAfter?: number;
  onMarkRead?: () => void;
  /** Header summary: tasks running and questions waiting */
  running?: { running: number; needs: number };
  decisions?: ThreadDecision[];
  onDecide?: (id: string, answer: unknown) => void;
  onLater?: (id: string) => void;
  tasks?: Record<string, unknown>[];
  onOpenTask?: (id: string) => void;
  onShowTask?: (id: string) => void;
  onOpenInbox?: (id?: string) => void;
  /** Content of the artifacts by file name */
  artifacts?: Record<string, ShellArtifact>;
  /** Artifacts open as tabs in the work area */
  openArtifacts?: string[];
  models?: ChatModel[];
  /** Suggested sources on a New tab of the work area (default: the first three artifacts) */
  suggested?: WorkspaceSource[];
  /** Uploads an attached file, reporting progress 0–1; without it uploads are simulated */
  upload?: (file: File, progress: (value: number) => void, signal: AbortSignal) => Promise<unknown>;
  /** Turns a voice note into text for the composer; without it a sample sentence is used */
  transcribe?: (recording: Record<string, unknown>) => Promise<string>;
  simulate?: Record<string, unknown>;
  loading?: boolean;
  empty?: boolean;
  /** Overrides for every text the page shows (title, orchestrator, placeholder, …) */
  labels?: Partial<Record<string, string>>;
};

export const AgentThread = ThreadImpl as (props: AgentThreadProps) => ReactElement;

export type AgentChatRailScreenProps = AgentThreadProps;

/** The thread with an app rail left of the sidebar – pass `rail` (see the demo for upstream's) */
export function AgentChatRailScreen(props: AgentChatRailScreenProps) {
  return <AgentThread {...props} />;
}
