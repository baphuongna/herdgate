/*
 * Who is here (learn-orca-paseo-3 ticket 03): the presence each connected WebSocket reported through
 * `presence.heartbeat`, kept by device id and forgotten the moment the socket closes. A heartbeat is read field by
 * field — a shape that is not the protocol's is refused in words, never throws — and a `lastActivityAt` in the future
 * (a wrong clock) is clamped to now when it arrives, so a stamp can never keep a client present forever.
 */
import type { Presence } from "../server/attention-plan.ts";

/** What the table keeps: the client's last heartbeat with the server's own stamp. */
export type PresenceRecord = Presence;

export type HeartbeatReply = { readonly ok: true; readonly seen: number } | { readonly ok: false; readonly error: string };

type Fields = Record<string, unknown>;
const isObj = (v: unknown): v is Fields => {
  const kind = typeof v;
  return kind === "object" && v !== null && !Array.isArray(v);
};
/** A short non-empty string (ids, keys); null for anything else. */
const word = (v: unknown): string | null => {
  const text = typeof v === "string" ? v : "";
  return text.length > 0 && text.length <= 256 ? text : null;
};

/** A pane as a client names it: the key always, the host only when the client speaks for more than one (the adapter's own client leaves it out). */
function paneRef(v: unknown, where: string): { hostId?: string; paneKey: string } {
  const obj = isObj(v) ? v : null;
  const paneKey = obj ? word(obj["paneKey"]) : null;
  if (paneKey === null) throw new Error(`${where}: a pane is named`);
  const hostId = obj && obj["hostId"] !== undefined ? word(obj["hostId"]) : null;
  return hostId === null ? { paneKey } : { hostId, paneKey };
}

type Mute = { hostId?: string; paneKey?: string };

function refs(v: unknown, where: string): Mute[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 200) throw new Error(`${where}: at most 200 entries`);
  const out: Mute[] = [];
  for (const item of v) {
    const obj = isObj(item) ? item : null;
    if (!obj) throw new Error(`${where}: every entry is an object`);
    const hostId = obj["hostId"] === undefined ? undefined : word(obj["hostId"]);
    const paneKey = obj["paneKey"] === undefined ? undefined : word(obj["paneKey"]);
    if (!hostId && !paneKey) throw new Error(`${where}: an entry names a host or a pane`);
    out.push({ ...(hostId ? { hostId } : {}), ...(paneKey ? { paneKey } : {}) });
  }
  return out;
}

/** One heartbeat as the protocol sends it: `{ lastActivityAt, appVisible, focus, seen?, muted? }`; anything else is refused. */
export function parseHeartbeat(raw: unknown, now: number): Omit<Presence, "at"> {
  if (!isObj(raw)) throw new Error("the heartbeat is not an object");
  const stamp = raw["lastActivityAt"];
  if (stamp !== null && stamp !== undefined && typeof stamp !== "number") throw new Error("lastActivityAt: a number or null");
  if (typeof raw["appVisible"] !== "boolean") throw new Error("appVisible: true or false");
  const focus = raw["focus"] == null ? null : paneRef(raw["focus"], "focus");
  return {
    lastActivityAt: stamp == null ? null : Math.min(Math.max(0, stamp), now),
    appVisible: raw["appVisible"],
    focus,
    seen: refs(raw["seen"], "seen").flatMap((ref) => (ref.paneKey ? [{ ...(ref.hostId ? { hostId: ref.hostId } : {}), paneKey: ref.paneKey }] : [])),
    muted: refs(raw["muted"], "muted"),
  };
}

export function createPresence(now: () => number = Date.now) {
  const table = new Map<string, PresenceRecord>();
  return {
    /** Records a heartbeat; `seen` is handed back so the caller clears its unread marks. */
    heartbeat(device: string, raw: unknown): HeartbeatReply {
      try {
        const parsed = parseHeartbeat(raw, now());
        table.set(device, { ...parsed, at: now() });
        return { ok: true, seen: parsed.seen?.length ?? 0 };
      } catch (refused) {
        return { ok: false, error: refused instanceof Error ? refused.message : String(refused) };
      }
    },
    get: (device: string): PresenceRecord | undefined => table.get(device),
    all: (): Record<string, Presence> => Object.fromEntries(table),
    forget: (device: string): PresenceRecord | undefined => {
      const gone = table.get(device);
      table.delete(device);
      return gone;
    },
  };
}

export type PresenceTable = ReturnType<typeof createPresence>;
