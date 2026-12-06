import type { Limits, Proof } from "./transcript.mjs";

/** The three IDs a trace belongs to; `null` where the caller named none. */
export interface RequestRef { workflowId: string | null; workerId: string; requestId: string | null }

/** One thing that happened in a request, as Pi's saved conversation records it. `eventId` is the entry's
 *  id, or `<entry id>#<block number>` for a tool call block; `detailRef` names the file and entry and
 *  nothing of their text. A tool event starts when its assistant row was written and ends when its
 *  result is written (`running` until then). Times are ISO, or null where Pi wrote none. */
export interface RunEvent {
  eventId: string;
  request: RequestRef;
  kind: "message" | "tool" | "compaction" | "model_change" | "thinking_change";
  role: "user" | "assistant" | "toolResult" | null;
  toolName: string | null;
  status: "ok" | "error" | "aborted" | "limit" | "running" | "unknown";
  startAt: string | null;
  endAt: string | null;
  durationMs: number | null;
  parentEventId: string | null;
  detailRef: string;
  /** compaction only */
  tokensBefore?: number | null;
  /** model_change only: "provider/model" */
  model?: string | null;
  /** thinking_change only */
  thinking?: string | null;
}

export interface EventPage { request: RequestRef; source: "pi-transcript"; events: RunEvent[]; next: string | null; truncated: boolean; inFlight: boolean }

/** What the request used, over its assistant rows. Token totals are null when a turn has no `usage`
 *  (then `turnsWithoutUsage` counts it); `cost` is Pi's arithmetic on its price table (`pi-price-table`),
 *  the provider's figure (`provider`), or `mixed` — never a bill. `contextUsed` is the last turn's
 *  prompt size; `contextLimit` the model's `contextWindow` in Pi's models store, null when unknown. */
export interface RunUsage {
  v: 1;
  request: RequestRef;
  source: "pi-transcript";
  observedAt: string;
  complete: boolean;
  model: string | null;
  thinking: string | null;
  turns: number;
  turnsWithoutUsage: number;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheWriteTokens: number | null;
  reasoningTokens: number | null;
  totalTokens: number | null;
  cost: { total: number; currency: null; basis: "pi-price-table" | "provider" | "mixed"; fromProvider: boolean } | null;
  contextUsed: number | null;
  contextLimit: number | null;
  toolCalls: number;
  toolErrors: number;
  compactions: number;
  startedAt: string | null;
  endedAt: string | null;
}

export type TraceReason = "no_proof" | "no_file" | "busy" | "lineage" | "prompt" | "structure" | "entry_type" | "tool_result";

export interface RunTrace { request: RequestRef; source: "pi-transcript"; usage: RunUsage | null; page: EventPage; reason: TraceReason | null }

export interface TraceOptions {
  /** The last event ID of the page before; events after it come back. One not in the timeline throws `Unknown cursor`. */
  cursor?: string;
  /** 1 to 100 events per page, 50 by default. */
  limit?: number;
  limits?: Limits;
  /** Path of Pi's models store; the default is `<PI_CODING_AGENT_DIR or ~/.pi/agent>/models-store.json`; `null` reads none. */
  modelsStore?: string | null;
  request?: { workflowId?: string | null; requestId?: string | null };
}

/** Read-only. Throws on a malformed `cursor`/`limit` and on an unknown cursor; every other failure is a `reason`. */
export declare function traceRequest(state: string, id: string, proof: Proof | null | undefined, options?: TraceOptions): RunTrace;
export declare function modelsStorePath(env?: NodeJS.ProcessEnv): string;
export declare function contextLimit(file: string | null | undefined, model: string | null | undefined): number | null;
