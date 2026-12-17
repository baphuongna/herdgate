/*
 * The plan (learn-orca-paseo-3 ticket 03, pure): who is told about an attention edge — one in-app client, the
 * push pipe, or nobody — decided from the presence each connected client reported. Re-worded from Orca's
 * agent-attention policy after reading it (`01-learn` §1): nothing copied.
 *
 *   present      a client whose last heartbeat is within 3 minutes (a future stamp is clamped to now); heartbeats
 *                come every 15 s, so 3 minutes is twelve missed ones
 *   focused      the client whose focus names the pane and whose page is visible: it is looking at it, so it is
 *                told nothing (the chip on its own screen is the page's business)
 *   in-app       the present client that is not the focused one and touched the page most recently (its clock
 *                says so; the server's says when it was last heard)
 *   push         nobody is present and the pipe is eligible (a device is subscribed, the reason is allowed)
 */

export interface Presence {
  /** When the server heard this client (its own clock). */
  readonly at: number;
  /** When the person last touched the page (the client's clock); null before any touch. */
  readonly lastActivityAt: number | null;
  readonly appVisible: boolean;
  /** The pane the page shows; `hostId` is left out by a client that speaks for one host (the adapter's own). */
  readonly focus: { readonly hostId?: string; readonly paneKey: string } | null;
  /** Panes this client has looked at since its last heartbeat (once-per-unread clears on them). */
  readonly seen?: readonly { readonly hostId?: string; readonly paneKey: string }[];
  /** The panes and machines this device muted (the mute lives on the device, ticket 07). */
  readonly muted?: readonly { readonly hostId?: string; readonly paneKey?: string }[];
}

export interface AttentionTarget {
  readonly hostId: string;
  readonly paneKey: string;
}

export interface Plan {
  /** The client id that shows the in-app notification, or null. */
  readonly inApp: string | null;
  readonly push: boolean;
  /** A focused, visible client is watching the pane: nothing is sent anywhere. */
  readonly suppressedByFocus: boolean;
}

export const PRESENT_MS = 180_000;

/** Until when the client counts as present: its last heartbeat plus 3 minutes (a stamp in the future is now, so a wrong clock never keeps it present forever). */
export function presentUntil(presence: Presence, now: number): number | null {
  return Math.min(presence.at, now) + PRESENT_MS;
}

export function isPresent(presence: Presence, now: number): boolean {
  const until = presentUntil(presence, now);
  return until !== null && now <= until;
}

function focusedOn(presence: Presence, target: AttentionTarget): boolean {
  return presence.appVisible && presence.focus !== null && (presence.focus.hostId === undefined || presence.focus.hostId === target.hostId) && presence.focus.paneKey === target.paneKey;
}

/** The plan for an edge on `target`. Every client that is focused on the pane suppresses; otherwise the most recently present client not focused on it is told in app; otherwise push. */
export function plan(clients: Readonly<Record<string, Presence>>, target: AttentionTarget, now: number, pushEligible: boolean): Plan {
  const entries = Object.entries(clients);
  if (entries.some(([, presence]) => isPresent(presence, now) && focusedOn(presence, target))) return { inApp: null, push: false, suppressedByFocus: true };
  let best: { id: string; at: number } | null = null;
  for (const [id, presence] of entries) {
    if (!isPresent(presence, now) || focusedOn(presence, target)) continue;
    const at = Math.min(presence.lastActivityAt ?? 0, now);
    if (best === null || at > best.at) best = { id, at };
  }
  if (best !== null) return { inApp: best.id, push: false, suppressedByFocus: false };
  return { inApp: null, push: pushEligible, suppressedByFocus: false };
}

/** A client whose heartbeat names the pane as seen clears the unread mark; so does a mute that covers it. */
export function mutedBy(presence: Presence, target: AttentionTarget): boolean {
  return (presence.muted ?? []).some((mute) => (mute.hostId === undefined || mute.hostId === target.hostId) && (mute.paneKey === undefined || mute.paneKey === target.paneKey));
}

/* ---------- Once per unread ---------- */

/** `hostId|paneKey|reason` — the journal's key; the same reason for the same pane is one unread. */
export function unreadKey(target: AttentionTarget, reason: "waiting" | "finished"): string {
  return `${target.hostId}|${target.paneKey}|${reason}`;
}

export type UnreadJournal = Map<string, number>;

/** Marks the key, or answers false when it was already marked: the edge is then not news. */
export function markUnread(journal: UnreadJournal, key: string, at: number): boolean {
  if (journal.has(key)) return false;
  journal.set(key, at);
  return true;
}

/** Clears the marks a heartbeat's `seen` names (every reason of that pane). */
export function clearSeen(journal: UnreadJournal, seen: readonly { readonly hostId?: string; readonly paneKey: string }[]): number {
  let cleared = 0;
  for (const key of [...journal.keys()]) {
    const [hostId, paneKey] = key.split("|");
    if (seen.some((pane) => (pane.hostId === undefined || pane.hostId === hostId) && pane.paneKey === paneKey)) {
      journal.delete(key);
      cleared += 1;
    }
  }
  return cleared;
}

/* ---------- Edges ---------- */

export type AgentStatus = "working" | "blocked" | "idle" | "done" | "unknown";

export type Edge = { readonly reason: "waiting"; readonly words: "waiting" } | { readonly reason: "finished"; readonly words: "finished" | "ended" } | null;

/** The edge a status change makes: `blocked` is a wait; a working pane that goes idle or done finished; a pane that exits while working ended. Anything else is not news. */
export function edgeOf(next: AgentStatus, prev: AgentStatus | null, exited = false): Edge {
  if (exited) return prev === "working" ? { reason: "finished", words: "ended" } : null;
  if (next === "blocked" && prev !== "blocked") return { reason: "waiting", words: "waiting" };
  if (prev === "working" && (next === "idle" || next === "done")) return { reason: "finished", words: "finished" };
  return null;
}
