// Wire-side pacing for the stream mirror: every ask for a frame (the poll's and predictive echo's) shares one throttle.
export declare class AskScheduler {
  constructor(options?: { minIntervalMs?: number; now?: () => number });
  readonly minIntervalMs: number;
  readonly now: () => number;
  private lastAsk;
  /** The next ask goes out now: record it. */
  mark(): void;
  /** How long to wait before the next ask is allowed (0 = now). Pure. */
  nextDelayMs(): number;
}
