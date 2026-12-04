/* Adapted from Affect UI (blocks/live-session-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";

import { useState, type ReactNode } from "react";
import { AgentSteering } from "../../components/agent-steering";
import { CollaborationStream } from "../../components/collaboration-stream";
import { ContextWindow } from "../../components/context-window";

/*
 * Live Session – a team of agents at work. The conversation is in the middle, the team's plan
 * ticks off beside it and the shared context sits under it. Picking an agent narrows the
 * stream and lights up that agent's steps in the plan.
 */

export type LiveSessionAgent = {
  /** Id of the agent – "you" is the person on the other side */
  id: string;
  /** Name shown in the tabs */
  name: string;
  /** Model the agent runs on */
  model?: string;
  /** Picture instead of the generated mark */
  avatar?: ReactNode;
};

export type LiveSessionAttachment = {
  /** Name of the file, tool or link */
  label: string;
  /** "tool" or "link" for attachments that are not a file */
  kind?: string;
  /** Short note – "4 rows", "Figma" */
  meta?: string;
  /** Content shown when the attachment is opened */
  preview?: string;
};

export type LiveSessionMessage = {
  /** Id of the message */
  id: string;
  /** Who sends it – an agent id or "you" */
  from: string;
  /** Who it goes to – an agent id, "all" or a list of ids */
  to: string | string[];
  /** "ask", "spawn", "share", "reply", "handoff" or "question" */
  kind: string;
  /** What is said */
  text: string;
  /** Time of the message */
  at?: string;
  /** The message this one answers */
  replyTo?: string;
  /** The author is still writing */
  typing?: boolean;
  /** Files, tools and links that come with it */
  attachments?: LiveSessionAttachment[];
  /** Facts and items shown when the message is opened */
  details?: unknown;
};

export type LiveSessionStep = {
  /** Id of the step */
  id: string;
  /** What the step is */
  title: string;
  /** The agent that works on it – "you" for a step that is yours */
  agent: string;
  /** Where the step stands */
  status: "pending" | "active" | "done";
  /** When the step started */
  startedAt?: number | Date;
  /** How long it took */
  duration?: number;
};

export type LiveSessionContextPart = {
  /** Id of the part */
  id: string;
  /** Name of the part */
  label: string;
  /** Tokens the part takes */
  tokens: number;
  /** The part cannot be removed */
  locked?: boolean;
  /** Color of the part */
  color?: string;
};

export type LiveSessionContext = {
  /** The parts of the context */
  parts: LiveSessionContextPart[];
  /** Tokens the window holds */
  limit: number;
  /** Model the context belongs to */
  model?: string;
  /** Mark of the model */
  modelIcon?: ReactNode;
};

export type LiveSessionProps = {
  /** The agents in the session – "you" is there on its own */
  agents: LiveSessionAgent[];
  /** The conversation */
  messages: LiveSessionMessage[];
  /** What the team works on – the label of the whole session */
  task: string;
  /** The team's plan */
  steps: LiveSessionStep[];
  /** How the plan stands */
  status?: "running" | "paused" | "done";
  /** When the session started – the plan counts its running time from here */
  startedAt?: number | Date;
  /** The shared context – leave it out to show the plan alone */
  context?: LiveSessionContext;
  /** Agents are still at work – the stream follows new messages and says so */
  live?: boolean;
  /** Names that get their logo when a message mentions them */
  logos?: Record<string, ReactNode>;
  /** Controlled agent the session is narrowed to */
  focusAgent?: string | null;
  /** Called when an agent is picked or let go */
  onFocusAgentChange?: (id: string | null) => void;
  /** A message from you */
  onSend?: (message: { text: string; to: string[]; replyTo?: string }) => void;
  /** The plan's pause button */
  onPause?: () => void;
  /** The plan's resume button */
  onResume?: () => void;
  /** The stream's height when the plan goes under it on narrow screens */
  maxHeight?: number;
  className?: string;
};

export function LiveSession({
  agents,
  messages,
  task,
  steps,
  status = "running",
  startedAt,
  context,
  live,
  logos,
  focusAgent,
  onFocusAgentChange,
  onSend,
  onPause,
  onResume,
  maxHeight = 560,
  className,
}: LiveSessionProps) {
  const [own, setOwn] = useState<string | null>(null);
  const focus = focusAgent === undefined ? own : focusAgent;
  const pick = (id: string | null) => {
    setOwn(id);
    onFocusAgentChange?.(id);
  };
  const highlight = focus ? steps.filter((step) => step.agent === focus).map((step) => step.id) : null;
  const agents_ = new Set(steps.filter((step) => step.agent && step.agent !== "you").map((step) => step.agent)).size;

  return (
    <section
      className={["ui-lssc", className].filter(Boolean).join(" ")}
      aria-label={task}
      style={{ "--ui-lssc-stream-h": `${maxHeight}px` } as React.CSSProperties}
    >
      <div className="ui-lssc__grid">
        <div className="ui-lssc__main">
          <CollaborationStream
            agents={agents}
            messages={messages}
            task={task}
            live={live}
            selected={null}
            onSelectedChange={() => {}}
            focusAgent={focus}
            onFocusAgentChange={pick}
            maxHeight={maxHeight}
            logos={logos}
            onSend={onSend}
            className={undefined}
          />
        </div>
        <aside className="ui-lssc__side">
          <AgentSteering
            title="Team plan"
            agent={agents_ === 1 ? "1 agent" : `${agents_} agents`}
            steps={steps}
            queue={[]}
            compose={false}
            status={status}
            startedAt={startedAt}
            highlight={highlight}
            onPause={onPause}
            onResume={onResume}
            onQueue={() => {}}
            onInterrupt={() => {}}
            onRemove={() => {}}
            draft={undefined}
            onDraftChange={() => {}}
            className={undefined}
          />
          {context && (
            <ContextWindow
              parts={context.parts}
              limit={context.limit}
              model={context.model}
              modelIcon={context.modelIcon}
              title="Shared context"
              cells={120}
              columns={30}
              onRemoveItem={() => {}}
              onCompact={() => {}}
              action={undefined}
              className={undefined}
            />
          )}
        </aside>
      </div>
    </section>
  );
}

export default LiveSession;
