/*
 * When the page tells the server it is here (learn-orca-paseo-3 ticket 03): every 15 s while it is open, at once
 * on a visibility change, and on activity throttled to 5 s — never while the transport is down (the server would
 * only forget it later anyway). Read from Paseo's client-activity tracker (`01-learn` §1), written anew. Pure.
 */

export const HEARTBEAT_MS = 15_000;
export const ACTIVITY_THROTTLE_MS = 5_000;

export interface TrackerState {
  readonly lastSentAt: number | null;
  readonly connected: boolean;
}

export type Trigger = "interval" | "activity" | "visibility";

export const tracker = (connected: boolean): TrackerState => ({ lastSentAt: null, connected });

/** Whether a heartbeat goes out now for `trigger`. */
export function shouldSend(state: TrackerState, trigger: Trigger, now: number): boolean {
  if (!state.connected) return false;
  if (state.lastSentAt === null) return true;
  const since = now - state.lastSentAt;
  if (trigger === "visibility") return true;
  if (trigger === "activity") return since >= ACTIVITY_THROTTLE_MS;
  return since >= HEARTBEAT_MS;
}

/** The state after a heartbeat went out. */
export function sent(state: TrackerState, now: number): TrackerState {
  return { ...state, lastSentAt: now };
}

/** Milliseconds until the next interval heartbeat is due (0 when overdue), or null when disconnected or never sent. */
export function nextHeartbeatIn(state: TrackerState, now: number): number | null {
  if (!state.connected || state.lastSentAt === null) return null;
  return Math.max(0, HEARTBEAT_MS - (now - state.lastSentAt));
}
