/**
 * What the registry looks like on the wire: device lists, sign-in keys, the owner's roster and presence pushes,
 * the admin page's overview.
 */
import { type DeviceView } from "../protocol/index.ts";
import { type DeviceConn, BUILD_ID, type CloudContext } from "./context.ts";
import { canPayload } from "./push.ts";
import { type DeviceRecord, type Account } from "./stores.ts";

/** What `makeViews` hands to the context. */
export interface Views {
  markSeen: (deviceId: string, leg: "web" | "ssh") => void;
  deviceViews: (roomId: string) => DeviceView[];
  signKeyViews: (d: DeviceRecord | null) => { kid: string; name: string; at: string; }[];
  pairedDevice: (conn: DeviceConn) => DeviceRecord | null;
  pushRoomUpdate: (roomId: string) => void;
  kickDevice: (id: string, code: number, reason: string) => void;
  overview: (account: Account) => Record<string, unknown>;
  pushRoster: (accountId: string) => void;
}

export function makeViews(ctx: CloudContext): Views {
  const markSeen = (deviceId: string, leg: "web" | "ssh"): void => {
    ctx.deviceSeen.set(deviceId, { at: Date.now(), leg });
    ctx.state.touchDeviceSeen(deviceId, leg);
  };

  // ---- registry helpers ----
  const deviceViews = (roomId: string): DeviceView[] =>
    ctx.state.devicesOfRoom(roomId).map((d) => ({
      id: d.id,
      name: d.name,
      scope: d.scope,
      connected: [...ctx.deviceConns].some((c) => c.device?.id === d.id) || ctx.sshLive.has(d.id),
    }));

  /** A device's sign-in keys as the wire lists them: ids and names — there is nothing more to list. */
  const signKeyViews = (d: DeviceRecord | null): { kid: string; name: string; at: string }[] =>
    (d?.signKeys ?? []).map((k) => ({ kid: k.kid, name: k.name ?? "", at: k.at }));

  /** The device a `key.*` command is about (G2): the socket must be authenticated *as a paired device
   *  that still stands* — by its secret or by one of its keys. The owner's socket hears `device-only`:
   *  keys belong to a device, and the owner has their own route. Says the error; `null` once said. */
  const pairedDevice = (conn: DeviceConn): DeviceRecord | null => {
    const d = conn.device;
    if (!d || !(conn.viaDeviceSecret || conn.viaKey)) {
      ctx.fail(conn.ws, "device-only", "sign-in keys belong to a device: connect with its secret or one of its keys");
      return null;
    }
    if (ctx.state.deviceById(d.id) !== d) {
      ctx.fail(conn.ws, "not-paired", "the device was revoked");
      return null;
    }
    return d;
  };

  const pushRoomUpdate = (roomId: string): void => {
    const a = ctx.agentByRoom.get(roomId);
    if (a) ctx.send(a.ws, { t: "room.update", devices: deviceViews(roomId) });
  };

  /** Drop a device's live legs: its websocket(s) with `code`/`reason`, and every ssh
   *  connection it holds. Keys and the record stay — only the sessions end. */
  const kickDevice = (id: string, code: number, reason: string): void => {
    for (const c of ctx.deviceConns) {
      if (c.device?.id === id) {
        ctx.deviceConns.delete(c);
        try { c.ws.close(code, reason); } catch { /* already gone */ }
      }
    }
    ctx.sshd?.revoke(id);
  };

  /** Everything the admin page shows, in one answer instead of a request per room. */
  const overview = (account: Account): Record<string, unknown> => {
    const web = new Set<string>();
    for (const c of ctx.deviceConns) if (c.device) web.add(c.device.id);
    const rooms = ctx.state.roomsOfAccount(account.id).map((r) => {
      const devices = ctx.state.devicesOfRoom(r.id);
      return {
        id: r.id,
        name: r.name,
        created: r.created,
        host: r.hostInfo ? { name: r.hostInfo.name, version: r.hostInfo.version, ...(r.hostInfo.e2eFp ? { e2eFp: r.hostInfo.e2eFp } : {}) } : null,
        connected: ctx.agentByRoom.has(r.id),
        devices: { total: devices.length, live: devices.filter((d) => web.has(d.id) || ctx.sshLive.has(d.id)).length },
      };
    });
    const roomName = new Map(rooms.map((r) => [r.id, r.name] as const));
    const devices = ctx.state.devices.filter((d) => d.accountId === account.id).map((d) => {
      const legs = [...(web.has(d.id) ? ["web"] : []), ...(ctx.sshLive.has(d.id) ? ["ssh"] : [])];
      return {
        id: d.id,
        name: d.name,
        roomId: d.roomId,
        roomName: roomName.get(d.roomId) ?? "",
        scope: d.scope,
        connected: legs.length > 0,
        legs,
        lastSeen: ctx.deviceSeen.get(d.id) ?? null,
        keys: (d.sshKeys ?? []).length,
        // G2: the sign-in keys the admin lists and may forget, and whether the password is gone.
        signKeys: (d.signKeys ?? []).map((k) => ({ kid: k.kid, name: k.name ?? "", at: k.at, lastUsedAt: k.lastUsedAt ?? null })),
        keyOnly: !d.secretHash,
        created: d.created,
        push: !!d.push,
        payload: canPayload(d.push),
      };
    });
    const pending = ctx.codes.pending();
    return {
      gate: {
        version: BUILD_ID,
        startedAt: new Date(ctx.startedAt).toISOString(),
        uptimeSec: Math.round((Date.now() - ctx.startedAt) / 1000),
        // `hostKeyFp`: what every SSH client is asked to pin on its first connection (gate-identity 02).
        ssh: { enabled: !!ctx.sshd, publicPort: ctx.cfg.sshPublicPort ?? ctx.sshd?.port ?? ctx.cfg.ssh?.port ?? null, hostKeyFp: ctx.sshd?.hostKeyFingerprint ?? null },
        push: !!ctx.cfg.push,
        web: !!ctx.cfg.webRoot,
        health: ctx.healthSnapshot(),
        // Who is blocked right now (G1): the gate keyed them, so this is the list an owner reads after
        // "it says blocked". Both maps, because a device can be blocked on either leg.
        blocked: [...ctx.blockedKeys(), ...(ctx.sshd?.blockedKeys() ?? [])].sort((a, b) => b.leftMs - a.leftMs),
      },
      counts: {
        rooms: rooms.length,
        devices: devices.length,
        agentsOnline: rooms.filter((r) => r.connected).length,
        devicesLive: devices.filter((d) => d.connected).length,
        pendingCodes: pending.length,
      },
      rooms,
      devices,
      pairing: { pending },
    };
  };

  /**
   * The account's rooms as its devices' hello lists them (`agents`), sent again to every device socket
   * of the account whenever one of them comes, goes, is created, renamed or removed: a browser paired
   * with one host then sees the others' presence on the socket it already holds. It must not open a
   * second one for that — the Gate replaces a device's live connection with the newer socket
   * (Herdview's fleet, blueprint §14.O). A snapshot, not a stream message: nothing to resume.
   */
  const pushRoster = (accountId: string): void => {
    const rooms = ctx.state.roomsOfAccount(accountId);
    for (const c of ctx.deviceConns) {
      if (c.account.id !== accountId) continue;
      ctx.send(c.ws, {
        t: "roster",
        agents: rooms.map((r) => ({
          roomId: r.id,
          name: r.name,
          online: ctx.agentByRoom.has(r.id),
          scope: c.device && c.device.roomId === r.id ? c.device.scope : null,
        })),
      });
    }
  };

  const agentViews = (accountId: string) =>
    ctx.state.roomsOfAccount(accountId).map((r) => ({
      roomId: r.id,
      name: r.name,
      online: ctx.agentByRoom.has(r.id),
    }));
  return { markSeen, deviceViews, signKeyViews, pairedDevice, pushRoomUpdate, kickDevice, overview, pushRoster };
}
