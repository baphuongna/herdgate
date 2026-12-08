/** One edge of a worker's handoff (O.7 §4): who sent what to whom, when, by whose hand. `at` is ISO or
 *  null where the moment was never recorded; `eventId` is `<phase>:<at|->:<requestId|->`. Lanes are
 *  `parent:<terminalId>` and `worker:<workerId>`. */
export interface HandoffEvent {
  eventId: string;
  workflowId: string | null;
  workerId: string | null;
  requestId: string | null;
  fromId: string;
  toId: string;
  /** `adopted` replaces `dispatched` for a request taken from a turn typed in the worker's pane (A4). */
  phase: "dispatched" | "adopted" | "replied" | "delivery_waiting" | "delivery_uncertain" | "accepted" | "taken_over" | "resumed" | "closed";
  at: string | null;
  origin: "cli" | "plugin" | "auto" | "pane";
  /** delivery_waiting only: why the result cannot reach the parent's conversation, as the worker is shown. */
  waiting?: "parent_gone" | "parent_session" | null;
  /** replied only: the result's kind (reply, provider_error, …). */
  outcome?: string;
  /** resumed only: a restore's note (send, resume, …). */
  note?: string;
  /** closed only: a retirement's reason code (pane_gone). */
  reason?: string;
  /** closed only: a close the parent forced (--yes). */
  forced?: boolean;
}

export interface HandoffInput {
  /** The registry record: `id`, `workflowId`, `parent.terminalId`, `log`, `handedOff`, `request.delivery`. */
  worker?: unknown;
  /** What `history()` gathers: `[{ report, current }]`, a report in `reportRecord`'s shape. */
  requests?: Array<{ report?: unknown; current?: boolean }>;
  /** The current request's `waiting` as `publicWorker` shows it; null when none. */
  liveWaiting?: string | null;
}

/** Pure and stable: the same input gives the same array, oldest first, edges without a time last. */
export declare function handoffsOf(input?: HandoffInput): HandoffEvent[];
/** The CLI's one line for an edge; `clock` formats epoch milliseconds for the terminal. */
export declare function handoffLine(edge: HandoffEvent, clock: (ms: number) => string): string;
