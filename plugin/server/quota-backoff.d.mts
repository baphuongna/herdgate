// The quota backoff book: an account the provider rate-limited waits before it is asked again.
export type Env = Record<string, string | undefined>;
export interface BackoffContext { home?: string | null; env?: Env }
/** The floor of each strike, in milliseconds: 5 min, 15 min, 30 min, 1 h. */
export declare const WAIT_FLOOR_MS: readonly [300000, 900000, 1800000, 3600000];
/** `<state>/quota/backoff.json` (the state dir, or ~/.local/state/herdgate). */
export declare function backoffFilePath(home?: string | null, env?: Env): string;
/** When the account may be asked again, or null when it is not waiting. */
export declare function rateLimitWait(account: string, now?: number, context?: BackoffContext): number | null;
/** Throws the error carrying `retryAt` while the account waits. */
export declare function assertNotRateLimited(account: string, now?: number, context?: BackoffContext): void;
/** One more strike: the wait is the strike's floor or the Retry-After (a delay in seconds, or a date), capped, with a jitter `random` picks. Answers the new `retryAt`. */
export declare function recordRateLimit(account: string, retryAfter: number | string | null | undefined, now?: number, random?: number, context?: BackoffContext): number;
/** One strike less; the last one clears the account. */
export declare function decayRateLimit(account: string, context?: BackoffContext): void;
