import type { RunUsage } from "./run-trace.mjs";

/** One of a worker's requests as `usage` returns it: the record's own start and end (`endedAt` null
 *  until a phase ended), the request's usage read through its proof (null when nothing could be read),
 *  and the reason of a read that failed — the trace's own words (`no_file`, `no_proof`, `busy`,
 *  `lineage`, `prompt`, `structure`, `entry_type`, `tool_result`), or `no_report` (a report file that
 *  could not be read), `unreadable` (the read threw) or `incomplete` (the reading came back with
 *  `complete: false` — the live request while Pi is still writing, or a cut walk). */
export interface UsageRow {
  requestId: string;
  startedAt: string | null;
  endedAt: string | null;
  usage: RunUsage | null;
  reason: string | null;
}

/** `agents.usage <worker-id>`: the worker's requests (oldest first), their sum and what could not be
 *  read. `partial` counts the rows with no usage or an incomplete read and names their reasons once;
 *  null when every row was read completely. `sum` is null only when the worker has no request on record. */
export interface UsageList {
  workerId: string;
  requests: UsageRow[];
  sum: RunUsage | null;
  partial: { requests: number; reason: string } | null;
}

/** What a request's read answers: `traceRequest`'s usage and reason. */
export interface UsageReading { usage: RunUsage | null; reason: string | null }

/** Sums a worker's readings column by column: a column any row lacks is null; cost needs every
 *  figure and a single basis, else `mixed`; turns and tool counts add; context is the last row's;
 *  complete only when every row's read was complete. Null for an empty list. */
export declare function sumUsage(list: UsageRow[], ref?: { workflowId?: string | null; workerId?: string | null }): RunUsage | null;

/** Enumerates one worker's requests from its report files and the live request, reading each once
 *  through its proof (an ended request's complete reading is cached in this process). */
export declare function usageList(options: { state: string; worker: unknown; read: (requestId: string, proof: unknown) => UsageReading }): UsageList;

/** Clears the process's cached readings. */
export declare function forgetReadings(): void;
