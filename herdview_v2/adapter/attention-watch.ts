/*
 * The watcher (learn-orca-paseo-3 ticket 03): the server is the observer, so an edge is seen even when no page is
 * open. It registers on every backend at boot and never unregisters (the events stream stays open, N3), keeps the
 * previous status of each pane, and on an edge asks the plan: one in-app client is told with `shouldNotify: true`
 * (the others get the event for their badges), or the push pipe carries it to the devices whose prefs allow the
 * reason outside their quiet hours. Once per unread: the same reason for the same pane is not news again until a
 * heartbeat names the pane seen. A pane a present client muted is not news to that client.
 */
import type { BackendHandler, EventFields } from "./types.ts";
import { isQuietNow } from "../src/lib/client/settings-data.ts";
import { notifyBody } from "../src/lib/client/notify-preview.ts";
import type { PushSubscriptionRecord } from "../src/lib/protocol/push.ts";
import { clearSeen, edgeOf, markUnread, mutedBy, plan, unreadKey, type AgentStatus, type AttentionTarget, type UnreadJournal } from "../server/attention-plan.ts";
import { fallbackOf, titleOf } from "../server/attention-words.ts";
import type { PresenceTable } from "./presence.ts";

export interface AttentionNotify {
  readonly hostId: string;
  readonly paneKey: string;
  readonly reason: "waiting" | "finished";
  readonly words: "waiting" | "finished" | "ended";
  readonly at: number;
  /** The transcript entry a tap reveals (the agent's last words), when one was read. */
  readonly entry: string | null;
  readonly body: string;
  readonly title: string;
  readonly shouldNotify: boolean;
}

/** What the watcher may ask of the push pipe (the adapter's own `Push`, narrowed). */
export interface PushPipe {
  subscriptions(): Promise<readonly PushSubscriptionRecord[]>;
  deliver(subscription: PushSubscriptionRecord, payload: { v: 1; title: string; body: string; url: string; entry?: string; host?: string; pane?: string; reason?: "waiting" | "finished" | "test" }, reason: "waiting" | "finished", topic?: string): Promise<unknown>;
}

export interface AttentionWatchOptions {
  readonly backends: readonly BackendHandler[];
  readonly presence: PresenceTable;
  /** The pane's name as the tree shows it; null when the pane is not listed. */
  readonly paneTitle: (paneId: string) => Promise<string | null>;
  /** The agent's last words and the entry they live in; null when there is no session file or no assistant line. */
  readonly preview: (paneId: string) => Promise<{ readonly text: string; readonly entry: string } | null>;
  readonly push: PushPipe;
  /** One client: the event with its own `shouldNotify`. */
  readonly notify: (device: string, data: AttentionNotify) => void;
  readonly log: (line: string) => void;
  readonly now?: () => number;
}

/** The events that carry a status edge, by backend (Herdr 0.9.5 names). */
export const ATTENTION_EVENTS: Readonly<Record<"tui" | "hc", readonly string[]>> = {
  tui: ["pane.agent_status_changed", "pane.exited"],
  hc: ["status", "finished", "removed"],
};

export const WATCHER_DEVICE = "@attention";

const obj = (v: unknown): Record<string, unknown> | null => (!Array.isArray(v) && typeof v === "object" && v !== null ? (v as Record<string, unknown>) : null);
const STATUSES: readonly AgentStatus[] = ["working", "blocked", "idle", "done"];

/** The status an event carries, read field by field: Herdr's `agent_status`, or herdr-core's `status.state` / `state`. */
export function statusOf(event: EventFields): AgentStatus {
  const data = obj(event.data);
  const nested = data ? obj(data["status"]) : null;
  const candidate = [data?.["agent_status"], nested?.["state"], data?.["state"], data?.["agentStatus"]].find((v) => typeof v === "string") as string | undefined;
  return candidate && STATUSES.includes(candidate as AgentStatus) ? (candidate as AgentStatus) : "unknown";
}

export function paneIdOf(event: EventFields): string | null {
  const data = obj(event.data);
  const id = data?.["pane_id"] ?? data?.["paneId"] ?? data?.["terminal"] ?? event.pane ?? event.terminal;
  return typeof id === "string" && id ? id : null;
}

export function createAttentionWatch(options: AttentionWatchOptions) {
  const now = options.now ?? Date.now;
  const prev = new Map<string, AgentStatus>();
  const journal: UnreadJournal = new Map();
  let started = false;
  const keyOf = (backend: "tui" | "hc", paneId: string): string => `${backend}:${paneId}`;
  const targetOf = (paneKey: string): AttentionTarget => ({ hostId: "local", paneKey });

  /** One event from a backend: the edge it makes, and the delivery the plan decides. */
  const onEvent = (backend: "tui" | "hc", event: EventFields): void => {
    const paneId = paneIdOf(event);
    if (paneId === null) return;
    const key = keyOf(backend, paneId);
    const exited = event.type === "pane.exited" || event.type === "removed";
    const status = statusOf(event);
    const before = prev.get(key) ?? null;
    if (exited) prev.delete(key);
    else prev.set(key, status);
    const edge = edgeOf(status, before, exited);
    if (edge === null) return;
    const paneKey = `${backend}:${paneId}`;
    const target = targetOf(paneKey);
    const at = now();
    const unread = unreadKey(target, edge.reason);
    if (!markUnread(journal, unread, at)) return;
    const clients = options.presence.all();
    const anyMuted = Object.values(clients).some((presence) => mutedBy(presence, target));
    void deliver(backend, paneId, target, edge, at, clients, anyMuted).catch((error: unknown) => {
      options.log(`attention: ${paneKey} ${edge.words} not delivered: ${error instanceof Error ? error.message : `${error}`}`);
      journal.delete(unread);
    });
  };

  const deliver = async (backend: "tui" | "hc", paneId: string, target: AttentionTarget, edge: NonNullable<ReturnType<typeof edgeOf>>, at: number, clients: ReturnType<PresenceTable["all"]>, anyMuted: boolean): Promise<void> => {
    const [title, preview] = await Promise.all([options.paneTitle(paneId).catch(() => null), options.preview(paneId).catch(() => null)]);
    const paneKey = target.paneKey;
    const name = title ?? paneKey;
    const body = notifyBody(preview?.text, fallbackOf(edge.words, "en"));
    let subscriptions: readonly PushSubscriptionRecord[] = [];
    try {
      subscriptions = await options.push.subscriptions();
    } catch (error) {
      options.log(`attention: the push subscriptions could not be read: ${error instanceof Error ? error.message : `${error}`}`);
    }
    const eligible = subscriptions.some((subscription) => subscription.prefs[edge.reason] && !(subscription.prefs.quiet && isQuietNow(subscription.prefs.quietStart, subscription.prefs.quietEnd, new Date(at))));
    const decided = plan(clients, target, at, eligible && !anyMuted);
    for (const [device, presence] of Object.entries(clients)) {
      const mine = device === decided.inApp;
      options.notify(device, {
        hostId: target.hostId,
        paneKey,
        reason: edge.reason,
        words: edge.words,
        at,
        entry: preview?.entry ?? null,
        title: name,
        body,
        shouldNotify: mine && !mutedBy(presence, target),
      });
    }
    if (!decided.push) return;
    const link = `/#pane=${encodeURIComponent(paneKey)}${preview ? `&entry=${encodeURIComponent(preview.entry)}` : ""}`;
    for (const subscription of subscriptions) {
      const prefs = subscription.prefs;
      if (!prefs[edge.reason]) continue;
      if (prefs.quiet && isQuietNow(prefs.quietStart, prefs.quietEnd, new Date(at))) continue;
      const result = await options.push.deliver(subscription, {
        v: 1,
        title: titleOf(edge.reason, subscription.lang),
        body: `${name}: ${body}`,
        url: link,
        host: target.hostId,
        pane: paneKey,
        entry: preview?.entry ?? undefined,
        reason: edge.reason,
      }, edge.reason, `${backend}:${paneId}:${edge.reason}`);
      options.log(`attention: push ${edge.words} ${paneKey} → ${subscription.id} (${JSON.stringify(result).slice(0, 80)})`);
    }
  };

  return {
    onEvent,
    journal,
    start(): void {
      if (started) return;
      started = true;
      for (const backend of options.backends) {
        const name = backend.backend;
        void backend.subscribe(WATCHER_DEVICE, [...ATTENTION_EVENTS[name]], (event) => onEvent(name, event)).catch((error: unknown) => {
          options.log(`attention: ${name} events not subscribed: ${error instanceof Error ? error.message : `${error}`}`);
        });
      }
    },
    stop(): void {
      if (!started) return;
      started = false;
      for (const backend of options.backends) backend.unsubscribe(WATCHER_DEVICE);
    },
    /** A heartbeat's `seen` list clears the unread marks of those panes. */
    seen(seen: readonly { readonly hostId?: string; readonly paneKey: string }[]): number {
      return clearSeen(journal, seen);
    },
  };
}

export type AttentionWatch = ReturnType<typeof createAttentionWatch>;
