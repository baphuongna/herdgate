/**
 * Cloud state: accounts (config-provided), rooms (one host) and devices.
 * Persisted to one JSON file with an atomic tmp+rename write; room tokens are
 * stored **hashed** (sha256), the plaintext exists only at mint time.
 *
 * v0 is a single JSON file — the interfaces are shaped so a Postgres/Redis
 * implementation can replace it without touching the gateway.
 */

import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { Scope } from "../protocol/envelope.ts";
import { randomId, randomToken, sameSecret, sha256Hex, cleanName } from "./util.ts";

/** How stale a device's stored sighting must be before the next one is written to disk. */
export const SEEN_WRITE_MS = 60_000;

/** Sign-in keys a device may hold at once (G2). The browser may hold fewer by its own rule. */
export const SIGN_KEYS_MAX = 3;

/** A public key the browser keeps the private half of (G2): it signs in by proving possession.
 *  The gate never sees a private key, and this record holds nothing secret. */
export interface SignKeyRecord {
  /** `k_` + 12 hex of sha256 over the public point — content-derived, so it cannot be renamed. */
  kid: string;
  alg: "ES256";
  /** Exactly four JWK members (kty, crv, x, y); no `d`, no `key_ops`. */
  pub: { kty: "EC"; crv: "P-256"; x: string; y: string };
  /** The name the browser gave itself when it attached the key (absent when it said nothing). */
  name?: string;
  at: string;
  /** When this key last signed in (RAM keeps the exact second; this copy is refreshed at most
   *  once a minute, like `seen`). Absent until the first sign-in. */
  lastUsedAt?: string;
}

export interface Account {
  id: string;
  name: string;
  /** Config-provided; the only plaintext secret the cloud holds. */
  token: string;
}

/** What a room's publisher said in its hello `info`, after the gate's `asHostInfo` kept what it trusts. */
export interface HostInfo {
  name?: string;
  version?: string;
  /** The host's capabilities said `e2e`: it speaks Noise_XX to its devices (gate-identity 01). */
  e2e?: boolean;
  /** …and `e2e-required`: it answers nothing in the clear, handshake or not. */
  e2eRequired?: boolean;
  /** Its E2E public key as `SHA256:` + 43 base64 characters: the line `herdgate status` prints on the host,
   *  the admin page shows, and a device compares with the key its handshake presented (gate-identity 02). */
  e2eFp?: string;
  at: string;
}

/** The one shape a fingerprint is kept in: `ssh-keygen -l`'s, SHA-256 of the public key, no padding. */
export const isFingerprint = (v: unknown): v is string => typeof v === "string" && /^SHA256:[A-Za-z0-9+/]{43}$/.test(v);

export interface RoomRecord {
  id: string;
  accountId: string;
  name: string;
  tokenHash: string;
  created: string;
  /** What the room's publisher advertised in its hello — the owner's answer to "which machine runs which
   *  build", and what that host said about E2E. Absent when the publisher is older than this field or said
   *  nothing. */
  hostInfo?: HostInfo;
}

export interface DeviceRecord {
  id: string;
  roomId: string;
  accountId: string;
  name: string;
  scope: Scope;
  created: string;
  /** sha256 of the device's own secret; the plaintext exists only at pair time. */
  secretHash?: string;
  /** The device's web-push subscription: endpoint for silent wake pings (VAPID) plus
   *  the user-agent half for encrypted payloads (RFC 8291) — p256dh (65-byte point,
   *  base64url) and auth (16 bytes). Old subscriptions carry the endpoint only. */
  push?: { endpoint: string; at: string; p256dh?: string; auth?: string };
  /** SSH public keys this device may log in with (authorized_keys lines, parsed). */
  sshKeys?: { algo: string; b64: string; comment?: string; at: string }[];
  /** Sign-in keys (G2). Optional: a state file written before them loads as-is. Absent and `secretHash`
   *  present = password only; both = password or key; keys and no `secretHash` = key-only, one-way. */
  signKeys?: SignKeyRecord[];
  /** When the gate last saw it, and on which leg. RAM keeps the exact second; this is the
   *  copy that outlives a restart, refreshed at most once a minute per device (the mobile
   *  native app says hello every ~17 s). Absent until the first sighting. */
  seen?: { at: string; leg: "web" | "ssh" };
}

interface StateFile {
  v: 1;
  rooms: RoomRecord[];
  devices: DeviceRecord[];
}

export class State {
  readonly accounts: Account[];
  rooms: RoomRecord[] = [];
  devices: DeviceRecord[] = [];
  readonly #path: string | null;

  constructor(accounts: Account[], path?: string) {
    this.accounts = accounts;
    this.#path = path ?? null;
    if (this.#path) {
      this.#load();
      this.#sweepOrphanedTmp();
    }
  }

  /** #save() is tmp+rename; a kill between the two lines strands a
   *  `<file>.tmp-<rand>` forever (observed live: a 3-day-old orphan in the
   *  home gate's state dir). Single-instance per state dir (README), so any
   * tmp left at OUR exact prefix when we boot is debris from a dead run —
   * sweep it. Exact-prefix match only: strangers' files are not ours. */
  #sweepOrphanedTmp(): void {
    const dir = dirname(this.#path!);
    const prefix = `${basename(this.#path!)}.tmp-`;
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      return; // no dir yet — nothing to sweep
    }
    for (const name of names) {
      if (name.startsWith(prefix)) {
        try { rmSync(join(dir, name), { force: true }); } catch { /* best effort */ }
      }
    }
  }

  #load(): void {
    try {
      const f = JSON.parse(readFileSync(this.#path!, "utf8")) as StateFile;
      if (f.v === 1) {
        this.rooms = f.rooms ?? [];
        this.devices = f.devices ?? [];
      }
    } catch (e) {
      if (!(e instanceof Error && "code" in e && (e as { code?: string }).code === "ENOENT")) {
        throw e;
      }
    }
  }

  #save(): void {
    if (!this.#path) return;
    const file: StateFile = { v: 1, rooms: this.rooms, devices: this.devices };
    const tmp = `${this.#path}.tmp-${Math.random().toString(36).slice(2)}`;
    mkdirSync(dirname(this.#path), { recursive: true });
    writeFileSync(tmp, JSON.stringify(file), { mode: 0o600 });
    renameSync(tmp, this.#path);
  }

  accountByToken(token: string): Account | null {
    // Constant time, like every other secret compare (DESIGN.md §5; the HTTP and bridge
    // paths already did this). `===` on a 256-bit token is not practically exploitable — a
    // timing oracle over a network cannot resolve a byte boundary — but one rule for all
    // secrets is worth more than the argument about this one (G3).
    return this.accounts.find((a) => sameSecret(a.token, token)) ?? null;
  }

  roomByTokenHash(hash: string): RoomRecord | null {
    return this.rooms.find((r) => r.tokenHash === hash) ?? null;
  }

  roomsOfAccount(accountId: string): RoomRecord[] {
    return this.rooms.filter((r) => r.accountId === accountId);
  }

  /** Remember what the room's publisher advertised in its hello. Last valid
   *  hello wins; an absent `info` clears it (honest absence beats stale data).
   *  Skips the disk write while the value is unchanged and fresh. */
  setRoomHostInfo(roomId: string, info: Omit<HostInfo, "at"> | undefined): void {
    const r = this.rooms.find((x) => x.id === roomId);
    if (!r) return;
    if (!info) {
      if (!r.hostInfo) return;
      delete r.hostInfo;
      this.#save();
      return;
    }
    const next = { ...info, at: new Date().toISOString() };
    if (r.hostInfo && r.hostInfo.name === next.name && r.hostInfo.version === next.version && r.hostInfo.e2e === next.e2e && r.hostInfo.e2eRequired === next.e2eRequired && Date.now() - Date.parse(r.hostInfo.at) < 60_000) return;
    r.hostInfo = next;
    this.#save();
  }

  addRoom(accountId: string, name: string): { room: RoomRecord; token: string } {
    const token = randomToken(32);
    const room: RoomRecord = {
      id: randomId("r"),
      accountId,
      name,
      tokenHash: sha256Hex(token),
      created: new Date().toISOString(),
    };
    this.rooms.push(room);
    this.#save();
    return { room, token };
  }

  devicesOfRoom(roomId: string): DeviceRecord[] {
    return this.devices.filter((d) => d.roomId === roomId);
  }

  deviceById(id: string): DeviceRecord | null {
    return this.devices.find((d) => d.id === id) ?? null;
  }

  /** Remember (or forget, with a null endpoint) where to wake a device. `keys` is
   *  the subscription's p256dh/auth pair (validated by the caller) — present only
   *  on subscriptions made by the current PWA; absent keeps the legacy silent ping. */
  setDevicePush(id: string, endpoint: string | null, keys?: { p256dh: string; auth: string }): boolean {
    const d = this.deviceById(id);
    if (!d) return false;
    d.push = endpoint ? { endpoint, at: new Date().toISOString(), ...keys } : undefined;
    if (!endpoint) delete d.push;
    this.#save();
    return true;
  }

  /** Remember a sighting. Writes only when the leg changed or the stored time is a minute
   *  old, so a chatty device costs the disk one small write a minute at most. Returns whether
   *  anything was written. */
  touchDeviceSeen(id: string, leg: "web" | "ssh"): boolean {
    const d = this.deviceById(id);
    if (!d) return false;
    const now = Date.now();
    if (d.seen && d.seen.leg === leg && now - Date.parse(d.seen.at) < SEEN_WRITE_MS) return false;
    d.seen = { at: new Date(now).toISOString(), leg };
    this.#save();
    return true;
  }

  /** A device's sign-in key by id — null when there is no such device or it holds no such kid. */
  deviceSignKey(id: string, kid: string): SignKeyRecord | null {
    const d = this.deviceById(id);
    return d?.signKeys?.find((k) => k.kid === kid) ?? null;
  }

  /** Attach a sign-in key. "present" is idempotent (same kid, same key); "collision" is the kid naming
   *  another key and is never stored (two keys cannot share a content-derived id unless one lies);
   *  "full" at `SIGN_KEYS_MAX` and a kid not yet held. */
  addDeviceSignKey(id: string, key: SignKeyRecord): "added" | "present" | "collision" | "full" | "missing" {
    const d = this.deviceById(id);
    if (!d) return "missing";
    d.signKeys ??= [];
    const known = d.signKeys.find((k) => k.kid === key.kid);
    if (known) return known.pub.x === key.pub.x && known.pub.y === key.pub.y ? "present" : "collision";
    if (d.signKeys.length >= SIGN_KEYS_MAX) return "full";
    d.signKeys.push(key);
    this.#save();
    return "added";
  }

  removeDeviceSignKey(id: string, kid: string): boolean {
    const d = this.deviceById(id);
    if (!d?.signKeys) return false;
    const n = d.signKeys.length;
    d.signKeys = d.signKeys.filter((k) => k.kid !== kid);
    if (d.signKeys.length === n) return false;
    if (d.signKeys.length === 0) delete d.signKeys;
    this.#save();
    return true;
  }

  /** Key-only: the device's password dies. The caller has checked a key remains (a device with
   *  neither is un-reachable by its own means — that is what revocation is for). One-way: the gate
   *  mints a password only at pair time. */
  dropDeviceSecret(id: string): boolean {
    const d = this.deviceById(id);
    if (!d?.secretHash) return false;
    delete d.secretHash;
    this.#save();
    return true;
  }

  /** Note a sign-in by key. Like `touchDeviceSeen`: exact in RAM, one disk write a minute at most. */
  touchSignKeyUsed(id: string, kid: string): boolean {
    const d = this.deviceById(id);
    const key = d?.signKeys?.find((k) => k.kid === kid);
    if (!key) return false;
    const now = Date.now();
    if (key.lastUsedAt && now - Date.parse(key.lastUsedAt) < SEEN_WRITE_MS) return false;
    key.lastUsedAt = new Date(now).toISOString();
    this.#save();
    return true;
  }

  /** A paired device presenting its own secret (not the account token). */
  deviceByCredentials(id: string, secret: string): DeviceRecord | null {
    const d = this.deviceById(id);
    if (!d || !d.secretHash) return null;
    return sameSecret(d.secretHash, sha256Hex(secret)) ? d : null;
  }

  /** Authorize an SSH public key for a device (deduped, capped). */
  addDeviceSshKey(id: string, algo: string, b64: string, comment?: string): boolean {
    const d = this.deviceById(id);
    if (!d) return false;
    d.sshKeys ??= [];
    if (d.sshKeys.some((k) => k.algo === algo && k.b64 === b64)) return true;
    if (d.sshKeys.length >= 5) return false;
    d.sshKeys.push({ algo, b64, comment: comment?.slice(0, 200) || undefined, at: new Date().toISOString() });
    this.#save();
    return true;
  }

  removeDeviceSshKey(id: string, b64: string): boolean {
    const d = this.deviceById(id);
    if (!d?.sshKeys) return false;
    const n = d.sshKeys.length;
    d.sshKeys = d.sshKeys.filter((k) => k.b64 !== b64);
    if (d.sshKeys.length === n) return false;
    if (d.sshKeys.length === 0) delete d.sshKeys;
    this.#save();
    return true;
  }

  /** Un-pair: the owner revoked a device. Its secret dies with it (hash gone),
 *  its websocket is kicked by the gateway, its push subscription with it. */
  removeDevice(id: string): DeviceRecord | null {
    const i = this.devices.findIndex((d) => d.id === id);
    if (i < 0) return null;
    const [gone] = this.devices.splice(i, 1);
    this.#save();
    return gone;
  }

  accountById(id: string): Account | null {
    return this.accounts.find((a) => a.id === id) ?? null;
  }

  /** The owner renames a room (the pairing name is usually a hostname). */
  setRoomName(id: string, name: unknown): boolean {
    const r = this.rooms.find((x) => x.id === id);
    const clean = cleanName(name);
    if (!r || !clean) return false;
    if (r.name === clean) return true;
    r.name = clean;
    this.#save();
    return true;
  }

  setDeviceName(id: string, name: unknown): boolean {
    const d = this.deviceById(id);
    const clean = cleanName(name);
    if (!d || !clean) return false;
    if (d.name === clean) return true;
    d.name = clean;
    this.#save();
    return true;
  }

  /** Scope only ever goes DOWN here: `act` is the host's grant at pairing, and the
   *  owner withdrawing it is the one change the gate may make on its own. */
  setDeviceScope(id: string, scope: Scope): "ok" | "missing" | "upgrade" {
    const d = this.deviceById(id);
    if (!d) return "missing";
    if (scope === "act" && d.scope !== "act") return "upgrade";
    if (d.scope !== scope) {
      d.scope = scope;
      this.#save();
    }
    return "ok";
  }

  /** Remove a room together with every device on it; the caller kicks their live
   *  sockets. The room's token hash goes with it, so its agent can never re-hello. */
  removeRoom(id: string): { room: RoomRecord; devices: DeviceRecord[] } | null {
    const i = this.rooms.findIndex((r) => r.id === id);
    if (i < 0) return null;
    const [room] = this.rooms.splice(i, 1);
    const devices = this.devices.filter((d) => d.roomId === id);
    for (const d of devices) {
      const j = this.devices.indexOf(d);
      if (j >= 0) this.devices.splice(j, 1);
    }
    this.#save();
    return { room, devices };
  }

  /** Mints the device and its one-time secret (returned plaintext, stored hashed). `signKey`
   *  (G2) is a sign-in key attached at birth — the device still gets its password this slice;
   *  key-only begins when the device drops it (`dropDeviceSecret`). */
  addDevice(room: RoomRecord, name: string, scope: Scope, signKey?: SignKeyRecord): { device: DeviceRecord; secret: string } {
    const secret = randomToken(32);
    const d: DeviceRecord = {
      id: randomId("d"),
      roomId: room.id,
      accountId: room.accountId,
      name,
      scope,
      created: new Date().toISOString(),
      secretHash: sha256Hex(secret),
      ...(signKey ? { signKeys: [signKey] } : {}),
    };
    this.devices.push(d);
    this.#save();
    return { device: d, secret };
  }
}
