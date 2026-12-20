/**
 * The herdgate gateway (v0): HTTP + two WebSocket legs behind one gate.
 *
 *   GET  /healthz                     liveness (public)
 *   POST /v1/agent/code               mint a host pairing code (rate-limited, no auth)
 *   POST /v1/agent/approve            approve a code (account token)
 *   GET  /v1/agent/code/:code/status  the host polls for its room token
 *   GET  /v1/agent/ws                 host-agent leg  (hello-first, room token)
 *   GET  /v1/device/ws                device leg      (hello-first: account token, or the device's
 *                                     secret, or one of its sign-in keys — challenge then proof, G2;
 *                                     or, G2-3, a browser that has never paired proves a fresh key
 *                                     and proposes — `pair.propose` → a phone of the room approves)
 *   GET  /v1/auth/challenge           a sign-in key's challenge for the HTTP routes below
 *   POST/DELETE /v1/device/push       device's push subscription  (device secret, key proof, or account token)
 *   GET/POST/DELETE /v1/device/sshkey device's SSH public keys    (same three identities)
 *   DELETE /v1/device/signkey         forget one of a device's sign-in keys (account token)
 *
 * Deployment: bind 127.0.0.1, publish through `cloudflared` (DEPLOY.md). The
 * cloud is the identity provider — no Cloudflare Access in front is required,
 * and none of its headers are trusted. If `expectedHost` is set, every request
 * must carry that Host (the public hostname), else 421.
 *
 * Payload rule: `frame.payload` is routed, never parsed (see protocol/envelope.ts).
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { isIP } from "node:net";
import { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import {
  decode,
  checkFrame,
  agentBinaryEnabled,
  binaryFrameHeader,
  decodeAgentBinary,
  encodeAgentBinary,
  sshDataBytes,
  streamCharge,
  decodeBridgeBinary,
  encode,
  encodeBridgeBinary,
  HELD_MAX_BYTES,
  HELLO_TIMEOUT_MS,
  isScope,
  isSshFrame,
  MAX_FRAME_BYTES,
  PAIR_ANSWER_MS,
  RATE_BURST,
  RATE_MSG_PER_S,
  type SshStreamLimits,
  SSH_STREAM_LIMITS,
  SEND_PAUSE_BYTES,
  stallMsFromEnv,
  type DeviceView,
  type Envelope,
  type Scope,
} from "../protocol/index.ts";
import { AgentCodes } from "./pairing.ts";
import { ChallengeStore, KID, SIGN_ALG, kidOf, parseSignPub, parseSignKey, verifyProof, type SignPub } from "./keys.ts";
import { parseAuthorizedKey, sshKeyFingerprint } from "./sshd.ts";
import { type Account, type DeviceRecord, type RoomRecord, SIGN_KEYS_MAX, type SignKeyRecord, State } from "./stores.ts";
import { cleanName, pruneBudget, randomCode, randomId, readJsonBody, sameSecret, sha256Hex } from "./util.ts";
import { serveStatic } from "./static.ts";
import { EventRing } from "./events.ts";
import { startSshd, type SshHandle, type SshConfig } from "./sshd.ts";
import { pushEndpoint, sendPush, encryptPayload, canPayload, type PushKeys } from "./push.ts";
import { type VapidKeys } from "./vapid.ts";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The gate's own build id (npm package version) — served on /healthz so a PWA can
 *  detect that the bundle it is running is older than the gate and offer a reload. */
const BUILD_ID: string = (() => {
  // src/cloud/ and the archive's runtime/cloud/ sit two below their package.json; the npm
  // package's dist/cloud-runtime/cloud/ sits three below it.
  const here = dirname(fileURLToPath(import.meta.url));
  for (const rel of ["../../package.json", "../../../package.json"]) {
    try {
      const version = String(JSON.parse(readFileSync(join(here, rel), "utf8")).version ?? "");
      if (version) return version;
    } catch {
      /* try the next place */
    }
  }
  return "";
})();

/** What changed on the host, for the encrypted push payload (Vietnamese copy is PWA-side). */
export interface WakeNote {
  kind: "settle" | "died" | "needs-you" | "activity";
  agent?: string;
}

export interface CloudConfig {
  accounts: { id: string; name: string; token: string }[];
  bind?: string;
  port?: number;
  /** JSON state file (rooms + devices); omit for in-memory. */
  statePath?: string;
  /** The public hostname cloudflared serves; enforced as `Host` when set. */
  expectedHost?: string;
  /** Shown in pairing-code responses; e.g. `https://herd.example.com`. */
  publicUrl?: string | null;
  /** Directory of the PWA (src/web). Served on `/`; omit to serve no UI. */
  webRoot?: string;
  /** The SSH leg; omit to disable, or set `port: 0` for an ephemeral listener. */
  ssh?: SshConfig;
  /** Public address advertised to clients, when an edge maps a different port. */
  sshHost?: string;
  sshPublicPort?: number;
  /** VAPID keys for silent wake pushes; omit to disable the push endpoints. */
  push?: {
    keys: VapidKeys;
    /** mailto contact required by the VAPID spec. */
    sub: string;
    /** Test seam: the POST to the push service. Default `sendPush`. */
    send?: typeof sendPush;
  } | null;
  /**
   * Trust a reverse-proxy header (e.g. CF-Connecting-IP) as the client address for
   * abuse limits. Without it, loopback connections (a same-host proxy such as
   * cloudflared) get a per-connection budget so one abusive client can never lock
   * out everyone behind the proxy.
   */
  trustedProxy?: boolean;
  /** Header name read in trusted-proxy mode; default CF-Connecting-IP. */
  realIpHeader?: string;
  /** SSH-over-WSS budget. Defaults: 6 per client, 64 total. Raw-TCP edges cannot
   * convey real client addresses, so size these for the shared edge address. */
  sshTunnelLimits?: { perKey?: number; total?: number };
  /** Cap on concurrently pending pairing codes; default 256. */
  maxPendingCodes?: number;
  heartbeatMs?: number;
  /** How long a websocket may stay silent before its hello is due. Default HELLO_TIMEOUT_MS. */
  helloTimeoutMs?: number;
  /** How long a sink may make no progress while the gate holds bytes for it before it is closed
   *  1013 `stalled`. Default `HERDGATE_STALL_MS`, else STALL_MS (gate-data-plane #04). */
  stallMs?: number;
  /** Test seams for the held-sink marks (gate-data-plane #04): the buffer a socket may have waiting
   *  before the gate holds its sends (default SEND_PAUSE_BYTES), and the most one socket's held sends
   *  may add up to before it is closed `stalled` (default HELD_MAX_BYTES). */
  sendPauseBytes?: number;
  heldMaxBytes?: number;
  /** Device sign-in keys (G2, keys.ts): `false` is the emergency off switch — a hello by key is a
   *  bad hello, `key.*` answers `unsupported`, `/v1/auth/challenge` is 404 — while passwords and
   *  tokens carry on exactly as before. Default on. */
  deviceKeys?: boolean;
  /** How long a sign-in key's challenge may be answered. Default 30 s. */
  keyChallengeTtlMs?: number;
  /** G2-3 (pairing by phone): how long a browser that proved a fresh key may wait before its
   *  `pair.propose`; then the socket closes (4001 `no proposal`). Default 60 s. */
  proposerIdleMs?: number;
  /** G2-3: how long a pairing offer may wait for a phone's approval. Default 5 min. */
  pairOfferTtlMs?: number;
  /** G2-3: cap on pairing offers waiting for a phone. Default 256. */
  maxPendingOffers?: number;
  /** How long the host has to answer an `act` pairing (`pair.request`). Default `PAIR_ANSWER_MS`
   *  (60 s); a test seam only. */
  pairAnswerMs?: number;
  /** The budget for bridged stream frames on an agent socket (SSH_STREAM_LIMITS); a partial
   *  override for small hosts and for tests, filled in field by field. */
  sshStreamLimits?: Partial<SshStreamLimits>;
  /** The refusal log's budget: `lines` per `windowMs`, then one summary line for the rest.
   *  The counters in overview.gate.health are never cut. Default 60 lines per 10 s. */
  logBudget?: { lines: number; windowMs: number };
  log?: (line: string) => void;
}

interface AgentConn {
  ws: WebSocket;
  room: RoomRecord;
  /** Both hellos said `binary: true`: `ssh.data` rides binary frames in both directions (gate-data-plane #06). */
  binary: boolean;
}
interface DeviceConn {
  ws: WebSocket;
  /** The client's address as the abuse limits key it (strikes for a bad approval proof). */
  ip: string;
  account: Account;
  device: DeviceRecord | null;
  /** True when this socket authenticated with a device secret, not the account token. */
  viaDeviceSecret: boolean;
  /** G2: true when a device sign-in key got this socket in (challenge, then proof); `kid` is that key. */
  viaKey: boolean;
  kid: string | null;
  /** G2: this socket has done `key.add`. It may not then remove a key or drop the password
   *  (law 4.8): a taken-over session must not finish the takeover in one go. */
  addedKey: boolean;
}

export interface Cloud {
  server: Server;
  port: number;
  /** The SSH leg, when enabled. */
  ssh: SshHandle | null;
  close(): Promise<void>;
}

/** The admin page's pretty URL → its file (static.ts refuses to guess; it only serves real files). */
const ADMIN_ALIASES = { "/admin": "/admin.html" };
/** Log lines kept for the owner's event tail. Bounded; the journal stays the record of truth. */
const EVENT_RING = 300;

export function startCloud(cfg: CloudConfig): Promise<Cloud> {
  const events = new EventRing(EVENT_RING);
  const streamLimits: SshStreamLimits = { ...SSH_STREAM_LIMITS, ...cfg.sshStreamLimits };
  const startedAt = Date.now();
  const log = (line: string): void => {
    cfg.log?.(line);
    events.push(line);
  };
  log(`gate started (v${BUILD_ID || "?"})`);
  const state = new State(cfg.accounts, cfg.statePath);

  // ---- refusals: counted always, said once each, never louder than the budget ----
  // A refused hello used to leave no trace, so an agent stuck redialing looked exactly like an
  // agent that was off (2026-11-25 08:41: a laptop away for half an hour, the journal silent).
  // What is said: the leg, the client's address as the gate keys it, the reason — never the
  // token that was refused.
  const health = { refused: { total: 0, blocked: 0, hello: 0, timeout: 0, rate: 0 } };
  type Refusal = "blocked" | "hello" | "timeout" | "rate";
  let saidInWindow = 0;
  let windowEnds = 0;
  let folded = 0;
  let foldTimer: NodeJS.Timeout | null = null;
  const refuse = (leg: string, key: string, reason: string, kind: Refusal): void => {
    health.refused.total += 1;
    health.refused[kind] += 1;
    const now = Date.now();
    if (now >= windowEnds) {
      saidInWindow = 0;
      folded = 0;
      windowEnds = now + (cfg.logBudget?.windowMs ?? 10_000);
    }
    if (saidInWindow >= (cfg.logBudget?.lines ?? 60)) {
      folded += 1;
      if (!foldTimer) {
        foldTimer = setTimeout(() => {
          foldTimer = null;
          if (folded) log(`refused: ${folded} more suppressed`);
          folded = 0;
        }, Math.max(1, windowEnds - Date.now()));
        foldTimer.unref?.();
      }
      return;
    }
    saidInWindow += 1;
    log(`refused ${leg} ${key} ${reason}`);
  };
  /** How much the gate is refusing right now — the owner's answer to "is it me or the gate?". */
  const healthSnapshot = (): Record<string, unknown> => ({
    ws: {
      agent: agentByRoom.size,
      device: deviceConns.size,
      bridge: bridges.size,
      ssh: [...sshTunnels.values()].reduce((a, b) => a + b, 0),
    },
    refused: { ...health.refused },
    blockedNow: [...fails.values()].filter((f) => f.until > Date.now()).length,
    node: process.version,
    rssMb: Math.round(process.memoryUsage().rss / 1_048_576),
  });
  /** The end of a disconnect line: why the socket went, and how long it had been up. */
  const closeDetail = (code: number, reason: Buffer, since: number): string =>
    ` code=${code} reason="${String(reason).replace(/[^\x20-\x7e]/g, "?").slice(0, 64)}" after=${Math.max(0, Math.round((Date.now() - since) / 1000))}s`;
  const codes = new AgentCodes(Date.now, cfg.publicUrl ?? null, cfg.maxPendingCodes ?? 256);
  let sshd: SshHandle | null = null;
  /** Every `/v1/ssh/ws` tunnel: its WebSocket and the virtual socket the sshd was given (held sinks pause them). */
  const sshTunnelSockets = new Map<WebSocket, VirtualSshSocket>();

  const agentByRoom = new Map<string, AgentConn>(); // roomId → conn
  const deviceConns = new Set<DeviceConn>();
  // Devices with >=1 authenticated ssh connection (the sshd leg reports
  // presence): the roster's `connected` counts BOTH legs — a machine-lane
  // device that never opens a PWA websocket is still live (2026-11-23: it
  // never showed, and 0/6 live was misread as "laptop disconnected").
  const sshLive = new Set<string>();
  // Third presence axis (2026-11-23 evening): the mobile native app authenticates
  // in 1–2s bursts every ~17s, so "socket open right now" (`connected`/`legs`)
  // almost never catches it — the roster read `offline, legs []` while the owner
  // was inside the app. `lastSeen` is the honest "it was just here": refreshed
  // at every successful auth (ssh) and every device-ws hello (web), never faked
  // into `connected`. Kept in RAM for the present tense, and written down (at most once a
  // minute per device) so a restart does not turn "seen this morning" into "never seen"
  // (2026-11-25: right after a deploy the roster read 7 of 13 devices as never seen).
  const deviceSeen = new Map<string, { at: number; leg: "web" | "ssh" }>();
  const markSeen = (deviceId: string, leg: "web" | "ssh"): void => {
    deviceSeen.set(deviceId, { at: Date.now(), leg });
    state.touchDeviceSeen(deviceId, leg);
  };
  for (const d of state.devices) {
    if (d.seen && (d.seen.leg === "web" || d.seen.leg === "ssh") && Number.isFinite(Date.parse(d.seen.at))) {
      deviceSeen.set(d.id, { at: Date.parse(d.seen.at), leg: d.seen.leg });
    }
  }
  const pendingPairs = new Map<string, { host: WebSocket; owner: WebSocket; finish: (ok: boolean, reason?: string) => void }>();
  const cancelPairs = (ws: WebSocket, side: "host" | "owner", reason?: string): void => {
    for (const pair of pendingPairs.values()) if (pair[side] === ws) pair.finish(false, reason);
  };

  // ---- pairing by phone (G2-3; contract §3b third hello, §3d) ----
  // A browser that has never paired proves a key it has just made (a third hello: kid + pub, then a
  // proof by that very key) and proposes to join a room. An `act` device of that room reads the code
  // off the browser's screen, types it, and approves with one of its own registered keys. The
  // proposer's socket is never a device connection: it has no account, and `pushRoster` reads
  // `account.id` off every element of `deviceConns`.
  interface ProposerConn {
    ws: WebSocket;
    ip: string;
    kid: string;
    pub: SignPub;
    /** Set once the proof verified; until then only `hello.prove` is heard. */
    proved: boolean;
    /** The one proposal this socket may make, while it lives. */
    offer: PairOffer | null;
    idle: NodeJS.Timeout | null;
  }
  interface PairOffer {
    id: string;
    /** What the phone must type; it never travels to the phone in a `pair.offer`. */
    code: string;
    room: RoomRecord;
    name: string;
    scope: Scope;
    kid: string;
    pub: SignPub;
    proposer: ProposerConn;
    expiresAt: number;
    timer: NodeJS.Timeout | null;
    /** Taken by the first valid approval: no second phone may approve, and the browser going away
     *  from here on is what ends it (the phone then hears `proposer gone`). */
    approved: boolean;
    approver: { device: DeviceRecord; ws: WebSocket } | null;
  }
  const PROPOSERS_PER_KID = 2;
  const PROPOSERS_MAX = 256;
  const PROPOSALS_PER_KID = 5;
  const PROPOSAL_WINDOW_MS = 10 * 60_000;
  const PROPOSALS_MAX = 4_096;
  /** Per client address (the abuse-budget key): proposer sockets proving or proved, and open offers.
   *  The ceilings above are per key and in all — and a key is free to make, so one address could otherwise
   *  hold every slot for a minute, or five with an offer. Refused `busy`, never struck. */
  const PROPOSERS_PER_IP = 4;
  const OFFERS_PER_IP = 2;
  /** Third-hello sockets, proving or proved: never in `deviceConns`. */
  const proposers = new Map<WebSocket, ProposerConn>();
  /** Open offers by id; RAM only. */
  const pairOffers = new Map<string, PairOffer>();
  /** Proposals per key per window, shaped like `mints` and bounded the same way. */
  const proposals = new Map<string, { n: number; until: number; at: number }>();
  /** Devices of `room` that may approve an offer: `act`, authenticated as themselves, still on record. */
  const approversOf = (room: RoomRecord): DeviceConn[] =>
    [...deviceConns].filter((c) => c.device?.roomId === room.id && c.device.scope === "act" && (c.viaDeviceSecret || c.viaKey) && state.deviceById(c.device.id) === c.device);
  /** What a phone hears about an offer: everything but the code. `pub` (the browser's public key, four
   *  members) rides along because the approval signature names it — a kid is a hash of it, so a phone
   *  that got only the kid could not sign (contract §3d; not in the brief's field list — reported). */
  const offerView = (o: PairOffer): Record<string, unknown> => ({
    t: "pair.offer", offerId: o.id, roomId: o.room.id, roomName: o.room.name, name: o.name, scope: o.scope, kid: o.kid, pub: o.pub, expiresAt: new Date(o.expiresAt).toISOString(),
  });
  /** An id for the log: the gate's own shape or a question mark — never what a client typed. */
  const idForLog = (id: unknown): string => (typeof id === "string" && /^[A-Za-z0-9_-]{1,24}$/.test(id) ? id : "?");

  // ---- SSH bridges: a reachable front door for the SSH leg --------------------
  // A bridge runs on any host with an open port (e.g. a tiny VPS), dials the cloud
  // over wss (outbound only) and pipes raw SSH bytes both ways. Device auth, scopes
  // and the read-only allowlist all live in the sshd behind the gate — the bridge
  // carries no secrets, so the account token (owner-level) is its credential.
  interface BridgeConn {
    ws: WebSocket;
    account: Account;
    /** What phones should dial ({host, port}); when set, the device hello prefers it. */
    advertise: { host: string; port: number } | null;
  }
  const bridges = new Set<BridgeConn>();

  /** A virtual SSH client socket: bytes arrive from / leave to a bridged wss frame. */
  class VirtualSshSocket extends Duplex {
    readonly remoteAddress: string; // the sshd's strike map sees this source — documented
    readonly remoteFamily = "IPv4";
    readonly remotePort = 0;
    constructor(addr: string) {
      super({ allowHalfOpen: false });
      this.remoteAddress = addr;
    }
    // ssh2 (isWritable) also reads these — Duplex provides writable/_readableState.
    _write(chunk: Buffer, _enc: string, cb: (err?: Error | null) => void): void {
      this.emit("tobytes", chunk);
      cb(null);
    }
    /** The sshd wants more bytes: the tunnel's handler resumes the WebSocket (gate-data-plane #04). */
    _read(): void {
      this.emit("want");
    }
  }

  // ---- room streams (resume support) ----
  // Messages a phone must not lose while it is away (host frames, presence) are
  // stamped with a room-scoped `seq` and buffered briefly. A reconnecting device
  // says how far it read (`resume: { room, gen, seq }`) and gets the tail back;
  // `gen` changes whenever the gateway process is (re)started, which invalidates
  // stale bookkeeping in one comparison. `ssh.*` frames are ephemeral by
  // contract — they belong to an SSH channel that died with the drop — so they
  // are sent raw and never buffered or replayed.
  const STREAM_KEEP_MS = 120_000;
  const STREAM_MAX_BYTES = 256 * 1024;
  interface StreamMsg {
    seq: number;
    msg: Record<string, unknown>;
    bytes: number;
    at: number;
    device?: string;
  }
  interface RoomStream {
    gen: string;
    seq: number;
    buf: StreamMsg[];
    bytes: number;
    /** Everything at or below this was evicted: resuming from earlier = gap. */
    evictedUpTo: number;
  }
  const streams = new Map<string, RoomStream>();
  const streamOf = (roomId: string): RoomStream => {
    let s = streams.get(roomId);
    if (!s) {
      s = { gen: randomId("g"), seq: 0, buf: [], bytes: 0, evictedUpTo: 0 };
      streams.set(roomId, s);
    }
    return s;
  };
  const pendingWakes = new Set<string>();
  /** Push a wake to an away device. `note` (from the host) upgrades the ping to an
   *  encrypted payload when the subscription captured its p256dh/auth keys — the
   *  provider still sees only ciphertext; keyless subscriptions keep the silent ping. */
  /** What a wake to this device is: its subscription, the body (an encrypted payload when the
   *  subscription captured its keys and something is worth saying, else the silent nothing) and
   *  the urgency. Null when there is nothing to send to. */
  const wakeFor = (deviceId: string, note?: WakeNote): { endpoint: URL; body: Buffer | null; urgency: "normal" | "high" } | null => {
    const push = cfg.push;
    const rec = state.deviceById(deviceId);
    const endpoint = pushEndpoint(rec?.push?.endpoint ?? "");
    if (!push || !endpoint) return null;
    const keys = rec?.push;
    if (note && keys && canPayload(keys)) {
      const payload = Buffer.from(JSON.stringify({
        v: 1, kind: note.kind, room: rec!.roomId, ...(note.agent ? { agent: note.agent } : {}),
      }), "utf8");
      return {
        endpoint,
        body: encryptPayload(payload, keys.p256dh!, keys.auth!),
        urgency: note.kind === "needs-you" || note.kind === "died" ? "high" : "normal",
      };
    }
    return { endpoint, body: null, urgency: "normal" };
  };
  const sendWake = (wake: { endpoint: URL; body: Buffer | null; urgency: "normal" | "high" }): Promise<void> => {
    const send = cfg.push!.send ?? sendPush;
    return send(wake.endpoint, cfg.push!.keys, cfg.push!.sub, wake.body, wake.urgency);
  };
  const wakeDevice = (deviceId: string, note?: WakeNote): void => {
    if (!cfg.push || pendingWakes.has(deviceId) || pendingWakes.size >= 8) return;
    const wake = wakeFor(deviceId, note);
    if (!wake) return;
    pendingWakes.add(deviceId);
    void sendWake(wake).catch(() => log("push: wake failed")).finally(() => pendingWakes.delete(deviceId));
  };

  const streamEmit = (roomId: string, msg: Record<string, unknown>, device?: string): void => {
    const s = streamOf(roomId);
    s.seq += 1;
    const stamped = { ...msg, seq: s.seq };
    const text = encode(stamped);
    const bytes = Buffer.byteLength(text);
    const at = Date.now();
    const evict = (): void => {
      const old = s.buf.shift();
      if (!old) return;
      s.bytes -= old.bytes;
      if (old.seq > s.evictedUpTo) s.evictedUpTo = old.seq;
    };
    while (s.buf.length && s.buf[0].at < at - STREAM_KEEP_MS) evict();
    if (bytes > STREAM_MAX_BYTES) {
      // Too big to ever keep: a hole for anyone not connected right now.
      if (s.seq > s.evictedUpTo) s.evictedUpTo = s.seq;
    } else {
      while (s.bytes + bytes > STREAM_MAX_BYTES) evict();
      s.buf.push({ seq: s.seq, msg: stamped, bytes, at, device });
      s.bytes += bytes;
    }
    for (const c of deviceConns) {
      if (c.device?.roomId !== roomId || (device !== undefined && c.device.id !== device)) continue;
      sendText(c.ws, text);
    }
  };

  // ---- rate limiting: failed hellos per client ----
  // The key is the client address, with two guards against a shared-address
  // collapse (audit gateway:shared-address-ip-controls): loopback connections
  // (a same-host proxy like cloudflared) always get a per-connection key, and a
  // trusted-proxy header restores real per-client keys behind an edge.
  const fails = new Map<string, { n: number; until: number; at: number }>();
  const FAILS_MAX = 4_096;
  const loopbackOf = (addr: string): boolean => addr === "127.0.0.1" || addr === "::1" || addr === "::ffff:127.0.0.1";
  const clientKeyOf = (req: IncomingMessage): string => {
    const addr = req.socket.remoteAddress ?? "?";
    if (cfg.trustedProxy) {
      const raw = cfg.realIpHeader ? req.headers[cfg.realIpHeader.toLowerCase()] : undefined;
      const value = (Array.isArray(raw) ? raw[0] : raw) ?? "";
      const ip = String(value).trim();
      if (ip && !ip.includes(",") && isIP(ip) !== 0) return ip;
      return `${addr}#${randomId("k")}`; // no usable header: never share a budget
    }
    if (loopbackOf(addr)) return `${addr}#${randomId("k")}`;
    return addr;
  };
  const pruneFails = (): void => pruneBudget(fails, FAILS_MAX, 60_000);
  const strike = (key: string): void => {
    pruneFails();
    const f = fails.get(key) ?? { n: 0, until: 0, at: Date.now() };
    f.n += 1;
    f.at = Date.now();
    if (f.n >= 5) {
      f.until = Date.now() + 60_000;
      f.n = 0;
      log(`blocked ${key} for 60s after 5 failed hellos`);
    }
    fails.set(key, f);
  };
  const blocked = (key: string): boolean => {
    const f = fails.get(key);
    return !!f && f.until > Date.now();
  };

  // Pending device-key challenges (G2): RAM only, one use, short-lived (keys.ts). Both legs share
  // the store, but a challenge is bound to its channel: one asked for over HTTP cannot finish a
  // websocket hello, nor the reverse.
  const challenges = new ChallengeStore(cfg.keyChallengeTtlMs ?? 30_000);
  const keyPathsOn = (): boolean => cfg.deviceKeys !== false;

  // Per-client pairing-code mint rate (audit pairing:unbounded-code-mint).
  const MINT_PER_KEY = 10;
  const MINT_WINDOW_MS = 10 * 60_000;
  const mints = new Map<string, { n: number; until: number; at: number }>();
  // The budget map itself must stay bounded too (audit
  // gateway:mint-budget-map-unbounded): per-connection keys behind a
  // same-host proxy must not accumulate forever.
  const MINTS_MAX = 4_096;
  const pruneMints = (): void => pruneBudget(mints, MINTS_MAX, MINT_WINDOW_MS);

  // ---- held sinks (gate-data-plane #04) ----
  // A socket whose buffer would pass SEND_PAUSE_BYTES gets no terminate. What it is owed waits here,
  // in order; the sources feeding an agent socket are paused while it is held and resumed when its
  // buffer is under SEND_RESUME_BYTES. A sink that makes no progress for `stallMs` — or one whose
  // held sends pass HELD_MAX_BYTES — is closed 1013 `stalled`: that socket, never the publisher's
  // because a phone stalled, and never a phone because the publisher did. Before this the gate
  // terminated on the mark, and a 1 MiB mark sat under the SSH window it was holding for the device.
  const stallMs = cfg.stallMs ?? stallMsFromEnv();
  const pauseBytes = cfg.sendPauseBytes ?? SEND_PAUSE_BYTES;
  const resumeBytes = Math.max(1, Math.floor(pauseBytes / 4));
  const heldMaxBytes = cfg.heldMaxBytes ?? HELD_MAX_BYTES;
  interface Held {
    items: (string | Buffer)[];
    bytes: number;
    lastAmount: number;
    silentSince: number;
    timer: NodeJS.Timeout | null;
    /** Sockets this hold paused (device and tunnel sockets of the room); resumed on release. */
    paused: WebSocket[];
  }
  const held = new Map<WebSocket, Held>();
  const sizeOf = (text: string | Buffer): number => (typeof text === "string" ? Buffer.byteLength(text) : text.length);
  const sendNow = (ws: WebSocket, text: string | Buffer): void => {
    try { ws.send(text); } catch { ws.terminate(); }
  };
  /** The device and tunnel sockets of an agent socket's room — what feeds it. */
  const sourcesOfAgent = (ws: WebSocket): WebSocket[] => {
    let roomId: string | null = null;
    for (const c of agentByRoom.values()) if (c.ws === ws) roomId = c.room.id;
    if (!roomId) return [];
    const out: WebSocket[] = [];
    for (const c of deviceConns) if (c.device?.roomId === roomId && c.ws.readyState === WebSocket.OPEN) out.push(c.ws);
    for (const [tws, tsock] of sshTunnelSockets) {
      const deviceId = sshd?.deviceOf(tsock);
      if (deviceId && state.deviceById(deviceId)?.roomId === roomId && tws.readyState === WebSocket.OPEN) out.push(tws);
    }
    return out;
  };
  const releaseHeld = (ws: WebSocket, why: string): void => {
    const h = held.get(ws);
    if (!h) return;
    held.delete(ws);
    if (h.timer) clearTimeout(h.timer);
    for (const p of h.paused) if (p.readyState === WebSocket.OPEN) p.resume();
    if (h.items.length) log(`gate: a held socket released with ${h.items.length} send(s) undelivered (${why})`);
  };
  const closeStalled = (ws: WebSocket, why: string): void => {
    log(`gate: socket closed 1013 stalled — ${why}`);
    releaseHeld(ws, why);
    if (ws.readyState === WebSocket.OPEN) ws.close(1013, "stalled");
    else if (ws.readyState !== WebSocket.CLOSED) ws.terminate();
  };
  const flushHeld = (ws: WebSocket): void => {
    const h = held.get(ws);
    if (!h) return;
    h.timer = null;
    if (ws.readyState !== WebSocket.OPEN) return releaseHeld(ws, "socket closed");
    // One frame bigger than the mark goes out alone rather than never (the mark is a buffer
    // budget, not a frame cap — `maxPayload` is the cap).
    while (h.items.length && (ws.bufferedAmount === 0 || ws.bufferedAmount + sizeOf(h.items[0]) <= pauseBytes)) {
      const text = h.items.shift()!;
      h.bytes -= sizeOf(text);
      sendNow(ws, text);
    }
    if (ws.bufferedAmount <= resumeBytes) {
      for (const p of h.paused) if (p.readyState === WebSocket.OPEN) p.resume();
      h.paused = [];
      if (!h.items.length) return releaseHeld(ws, "drained");
    }
    const now = Date.now();
    if (ws.bufferedAmount < h.lastAmount - 1024) {
      h.lastAmount = ws.bufferedAmount;
      h.silentSince = now;
    } else if (now - h.silentSince >= stallMs) {
      return closeStalled(ws, `no progress for ${Math.round((now - h.silentSince) / 1000)} s (buffered ${(ws.bufferedAmount / 1048576).toFixed(1)} MiB, ${h.items.length} held)`);
    }
    h.timer = setTimeout(() => flushHeld(ws), 100);
    h.timer.unref?.();
  };
  const sendText = (ws: WebSocket, text: string | Buffer): void => {
    if (ws.readyState !== WebSocket.OPEN) return;
    const size = sizeOf(text);
    if (!held.has(ws) && (ws.bufferedAmount === 0 || ws.bufferedAmount + size <= pauseBytes)) return sendNow(ws, text);
    let h = held.get(ws);
    if (!h) {
      h = { items: [], bytes: 0, lastAmount: ws.bufferedAmount, silentSince: Date.now(), timer: null, paused: sourcesOfAgent(ws) };
      for (const p of h.paused) p.pause();
      held.set(ws, h);
      ws.once("close", () => releaseHeld(ws, "socket closed"));
      log(`gate: a socket is held — buffer over ${pauseBytes} B; ${h.paused.length} source(s) paused`);
    }
    h.items.push(text);
    h.bytes += size;
    if (h.bytes > heldMaxBytes) return closeStalled(ws, `held sends passed ${(heldMaxBytes / 1048576).toFixed(0)} MiB`);
    if (!h.timer) flushHeld(ws);
  };
  const send = (ws: WebSocket, msg: Record<string, unknown>): void => sendText(ws, encode(msg));
  const fail = (ws: WebSocket, code: string, message: string): void => send(ws, { t: "error", code, message });

  /** Host hello `info`: strings only, few keys, sane lengths — anything else is
   *  dropped whole (never partially trusted), keeping the roster honest. */
  const asHostInfo = (v: unknown): { name?: string; version?: string } | undefined => {
    if (typeof v !== "object" || v === null) return undefined;
    const keys = Object.keys(v);
    if (keys.length > 4) return undefined;
    const o = v as Record<string, unknown>;
    for (const k of ["name", "version"]) {
      if (k in o && !(typeof o[k] === "string" && (o[k] as string).length > 0 && (o[k] as string).length <= 64)) return undefined;
    }
    return { name: typeof o.name === "string" ? o.name : undefined, version: typeof o.version === "string" ? o.version : undefined };
  };

  // ---- registry helpers ----
  const deviceViews = (roomId: string): DeviceView[] =>
    state.devicesOfRoom(roomId).map((d) => ({
      id: d.id,
      name: d.name,
      scope: d.scope,
      connected: [...deviceConns].some((c) => c.device?.id === d.id) || sshLive.has(d.id),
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
      fail(conn.ws, "device-only", "sign-in keys belong to a device: connect with its secret or one of its keys");
      return null;
    }
    if (state.deviceById(d.id) !== d) {
      fail(conn.ws, "not-paired", "the device was revoked");
      return null;
    }
    return d;
  };

  const pushRoomUpdate = (roomId: string): void => {
    const a = agentByRoom.get(roomId);
    if (a) send(a.ws, { t: "room.update", devices: deviceViews(roomId) });
  };

  /** Drop a device's live legs: its websocket(s) with `code`/`reason`, and every ssh
   *  connection it holds. Keys and the record stay — only the sessions end. */
  const kickDevice = (id: string, code: number, reason: string): void => {
    for (const c of deviceConns) {
      if (c.device?.id === id) {
        deviceConns.delete(c);
        try { c.ws.close(code, reason); } catch { /* already gone */ }
      }
    }
    sshd?.revoke(id);
  };

  /** Everything the admin page shows, in one answer instead of a request per room. */
  const overview = (account: Account): Record<string, unknown> => {
    const web = new Set<string>();
    for (const c of deviceConns) if (c.device) web.add(c.device.id);
    const rooms = state.roomsOfAccount(account.id).map((r) => {
      const devices = state.devicesOfRoom(r.id);
      return {
        id: r.id,
        name: r.name,
        created: r.created,
        host: r.hostInfo ? { name: r.hostInfo.name, version: r.hostInfo.version } : null,
        connected: agentByRoom.has(r.id),
        devices: { total: devices.length, live: devices.filter((d) => web.has(d.id) || sshLive.has(d.id)).length },
      };
    });
    const roomName = new Map(rooms.map((r) => [r.id, r.name] as const));
    const devices = state.devices.filter((d) => d.accountId === account.id).map((d) => {
      const legs = [...(web.has(d.id) ? ["web"] : []), ...(sshLive.has(d.id) ? ["ssh"] : [])];
      return {
        id: d.id,
        name: d.name,
        roomId: d.roomId,
        roomName: roomName.get(d.roomId) ?? "",
        scope: d.scope,
        connected: legs.length > 0,
        legs,
        lastSeen: deviceSeen.get(d.id) ?? null,
        keys: (d.sshKeys ?? []).length,
        // G2: the sign-in keys the admin lists and may forget, and whether the password is gone.
        signKeys: (d.signKeys ?? []).map((k) => ({ kid: k.kid, name: k.name ?? "", at: k.at, lastUsedAt: k.lastUsedAt ?? null })),
        keyOnly: !d.secretHash,
        created: d.created,
        push: !!d.push,
        payload: canPayload(d.push),
      };
    });
    const pending = codes.pending();
    return {
      gate: {
        version: BUILD_ID,
        startedAt: new Date(startedAt).toISOString(),
        uptimeSec: Math.round((Date.now() - startedAt) / 1000),
        ssh: { enabled: !!sshd, publicPort: cfg.sshPublicPort ?? sshd?.port ?? cfg.ssh?.port ?? null },
        push: !!cfg.push,
        web: !!cfg.webRoot,
        health: healthSnapshot(),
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

  const pushPresence = (room: RoomRecord, online: boolean): void => {
    streamEmit(room.id, { t: "presence", roomId: room.id, online });
    pushRoster(room.accountId);
  };

  /**
   * The account's rooms as its devices' hello lists them (`agents`), sent again to every device socket
   * of the account whenever one of them comes, goes, is created, renamed or removed: a browser paired
   * with one host then sees the others' presence on the socket it already holds. It must not open a
   * second one for that — the Gate replaces a device's live connection with the newer socket
   * (Herdview's fleet, blueprint §14.O). A snapshot, not a stream message: nothing to resume.
   */
  const pushRoster = (accountId: string): void => {
    const rooms = state.roomsOfAccount(accountId);
    for (const c of deviceConns) {
      if (c.account.id !== accountId) continue;
      send(c.ws, {
        t: "roster",
        agents: rooms.map((r) => ({
          roomId: r.id,
          name: r.name,
          online: agentByRoom.has(r.id),
          scope: c.device && c.device.roomId === r.id ? c.device.scope : null,
        })),
      });
    }
  };

  const agentViews = (accountId: string) =>
    state.roomsOfAccount(accountId).map((r) => ({
      roomId: r.id,
      name: r.name,
      online: agentByRoom.has(r.id),
    }));

  // ---- WebSocket plumbing ----
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES });

  const keepAlive = (ws: WebSocket): void => {
    let alive = true;
    ws.on("pong", () => { alive = true; });
    const iv = setInterval(() => {
      if (!alive) return ws.terminate();
      alive = false;
      if (ws.readyState === WebSocket.OPEN) ws.ping();
    }, cfg.heartbeatMs ?? 8_000);
    iv.unref?.();
    ws.once("close", () => clearInterval(iv));
  };

  /** Token bucket: returns false when over the rate (the caller closes 1008). `cost` is 1 for a
   * message or the frame's bytes for a stream budget. */
  const bucket = (perSec = RATE_MSG_PER_S, burst = RATE_BURST) => {
    let tokens = burst;
    let last = Date.now();
    return (cost = 1): boolean => {
      const now = Date.now();
      tokens = Math.min(burst, tokens + ((now - last) / 1000) * perSec);
      last = now;
      if (tokens < cost) return false;
      tokens -= cost;
      return true;
    };
  };

  const upgrade = (req: IncomingMessage, socket: import("node:stream").Duplex, head: Buffer, leg: "agent" | "device" | "bridge" | "ssh-ws"): void => {
    const key = clientKeyOf(req);
    if (blocked(key)) {
      refuse(leg, key, "blocked", "blocked");
      socket.write("HTTP/1.1 429 Too Many Requests\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      // ws emits receiver errors on the connection, including before its app hello.
      ws.on("error", () => ws.terminate());
      if (leg === "agent") attachAgent(ws, key);
      else if (leg === "bridge") attachBridge(ws, key);
      else if (leg === "ssh-ws") attachSshTunnel(ws, key);
      else attachDevice(ws, key);
    });
  };

  const attachAgent = (ws: WebSocket, ip: string): void => {
    let conn: AgentConn | null = null;
    let done = false;
    let openedAt = 0;
    const take = bucket();
    // Bridged stream frames (`ssh.*`) are budgeted by bytes and by a generous message count
    // (SSH_STREAM_LIMITS), not one message each out of the small control budget above.
    const takeStream = bucket(streamLimits.msgPerS, streamLimits.msgBurst);
    const takeStreamBytes = bucket(streamLimits.bytesPerS, streamLimits.burstBytes);
    const helloTimer = setTimeout(() => {
      if (!done) {
        refuse("agent", ip, "hello timeout", "timeout");
        ws.close(4001, "hello timeout");
      }
    }, cfg.helloTimeoutMs ?? HELLO_TIMEOUT_MS);
    keepAlive(ws);
    ws.on("message", (data, isBinary) => {
      // A closing socket still drains what the peer already sent; the rest of a burst that got
      // it closed is not a second offence (one flood, one verdict, one line).
      if (ws.readyState !== WebSocket.OPEN) return;
      // Size is enforced by `maxPayload` on the server; decode still guards shape. The budget is
      // chosen per message (a stream frame is not a reply), so the envelope is read first: a bad
      // one closes the socket on the spot, and an over-budget one costs one parse.
      let m: Envelope;
      let charge: number;
      if (isBinary) {
        // gate-data-plane #06: a binary frame is a negotiated `ssh.data` and nothing else — before
        // the negotiation it is a protocol error (1003), a malformed one closes 1002.
        if (!conn?.binary) return ws.close(1003, "binary not negotiated");
        const bin = decodeAgentBinary(data as Buffer);
        if (!bin || bin.header.payload.op !== "ssh.data") return ws.close(1002, "bad binary frame");
        m = { ...bin.header, payload: { ...bin.header.payload, bytes: bin.bytes } };
        charge = streamCharge(0, bin.bytes.length);
      } else {
        const text = String(data);
        const parsed = decode(text);
        if (!parsed) return fail(ws, "bad-message", "not a v1 envelope");
        m = parsed;
        charge = Buffer.byteLength(text);
      }
      // Authenticated sockets: the shape of every frame is the table's call (gate-data-plane #07). A hello
      // that is not shaped as one is the refusal the hello branch has always given (a strike, 4001).
      if (conn) {
        const badShape = checkFrame(m, "agent");
        if (badShape) return fail(ws, "bad-message", badShape);
        const over = isSshFrame(m) ? !(takeStream() && takeStreamBytes(charge)) : !take();
        if (over) {
          refuse("agent", ip, "rate", "rate");
          return ws.close(1008, "rate");
        }
      }

      if (!conn) {
        if (m.t !== "hello" || checkFrame(m, "agent")) {
          strike(ip);
          refuse("agent", ip, "bad hello", "hello");
          return ws.close(4001, "bad hello");
        }
        const room = state.roomByTokenHash(sha256Hex(m.roomToken as string));
        if (!room) {
          strike(ip);
          refuse("agent", ip, "unknown room token", "hello");
          return ws.close(4001, "unknown room token");
        }
        done = true;
        clearTimeout(helloTimer);
        const old = agentByRoom.get(room.id);
        if (old) {
          cancelPairs(old.ws, "host", "host reconnected; try Pair again");
          send(old.ws, { t: "error", code: "superseded", message: "another connection took this room" });
          old.ws.close(4000, "superseded");
        }
        // The binary path is taken only when the host asked and neither side was forced off (#06).
        conn = { ws, room, binary: (m as { binary?: unknown }).binary === true && agentBinaryEnabled() };
        openedAt = Date.now();
        agentByRoom.set(room.id, conn);
        // Host info: absent key → honest absence (clear stale); present but
        // invalid → ignored whole (the last valid hello stands).
        const rawInfo = (m as { info?: unknown }).info;
        if (rawInfo === undefined) state.setRoomHostInfo(room.id, undefined);
        else {
          const parsed = asHostInfo(rawInfo);
          if (parsed) state.setRoomHostInfo(room.id, parsed);
        }
        log(`agent ${room.id} (${room.name}) connected`);
        send(ws, { t: "hello", roomId: room.id, roomName: room.name, devices: deviceViews(room.id), resumed: false, limits: { ssh: streamLimits }, ...(conn.binary ? { binary: true } : {}) });
        pushPresence(room, true);
        return;
      }

      const room = conn.room;
      if (agentByRoom.get(room.id)?.ws !== ws) return;
      switch (m.t) {
        case "frame": {
          // The table (checkFrame above) has typed `device` and `payload`; what is left here is dispatch.
          const device = m.device as string;
          const payload = m.payload as { op?: unknown };
          const isSsh = typeof payload.op === "string" && payload.op.startsWith("ssh.");
          // Host→device ssh.* frames also feed the sshd, which writes them into the
          // phone's SSH channel; the payload stays opaque to this layer either way.
          if (isSsh) {
            if (state.deviceById(device)?.roomId !== room.id) return;
            if (sshd?.onHostFrame(device, payload as Record<string, unknown>)) return;
            // Ephemeral: raw, unstamped, never buffered (see room streams above).
            const text = encode({ t: "frame", payload });
            for (const c of deviceConns) {
              if (c.device?.id === device) sendText(c.ws, text);
            }
            return;
          }
          if (state.deviceById(device)?.roomId !== room.id) return;
          streamEmit(room.id, { t: "frame", payload }, device);
          return;
        }
        case "presence": {
          pushPresence(room, m.online === true);
          return;
        }
        case "pair.response": {
          const requestId = m.requestId as string;
          const pair = pendingPairs.get(requestId);
          if (!pair || pair.host !== ws) return fail(ws, "bad-message", "unknown requestId");
          pair.finish(m.ok === true);
          return;
        }
        case "wake": {
          // The host asks for a phone to be woken: deliver a silent push only if the
          // device is not connected right now (a connected one is already live). A
          // `note` upgrades the ping to an encrypted payload (settle / died / needs-you)
          // when the subscription carries its RFC 8291 keys.
          if (!cfg.push) return fail(ws, "no-push", "push is not configured");
          const deviceId = m.device as string;
          const rec = state.deviceById(deviceId);
          if (!rec || rec.roomId !== room.id) return fail(ws, "no-such-device", "not one of this room's devices");
          const rawNote = m.note;
          let note: WakeNote | undefined;
          if (rawNote && typeof rawNote === "object") {
            const kind = (rawNote as { kind?: unknown }).kind;
            const agent = (rawNote as { agent?: unknown }).agent;
            if (kind !== "settle" && kind !== "died" && kind !== "needs-you" && kind !== "activity") {
              return fail(ws, "bad-message", "wake.note.kind");
            }
            note = { kind, ...(typeof agent === "string" && agent.length <= 64 ? { agent: agent.slice(0, 64) } : {}) };
          }
          if ([...deviceConns].some((c) => c.device?.id === deviceId)) return;
          wakeDevice(deviceId, note);
          return;
        }
        case "ping":
          return send(ws, { t: "pong", n: m.n ?? 0 });
        default:
          return fail(ws, "unknown", `agent leg has no ${m.t}`);
      }
    });
    ws.on("close", (code: number, reason: Buffer) => {
      clearTimeout(helloTimer);
      cancelPairs(ws, "host", "host disconnected; try Pair again once it is online");
      if (conn && agentByRoom.get(conn.room.id)?.ws === ws) {
        agentByRoom.delete(conn.room.id);
        log(`agent ${conn.room.id} disconnected${closeDetail(code, reason, openedAt)}`);
        pushPresence(conn.room, false);
        pushRoomUpdate(conn.room.id);
      }
    });
  };

  /**
   * The bridge leg (`/v1/bridge/ws`): owner-token hello, then `bridge.open/data/close`
   * frames carrying one phone's raw SSH bytes each. Bytes land in the sshd through a
   * virtual socket — auth, scopes and the allowlist are unchanged, inside SSH.
   */
  const attachBridge = (ws: WebSocket, ip: string): void => {
    let conn: BridgeConn | null = null;
    let done = false;
    let openedAt = 0;
    const sessions = new Map<string, VirtualSshSocket>();
    /** Set by the hello: both sides said `binary: true` (gate-data-plane #05). */
    let binary = false;
    const take = bucket(600, 1200); // SSH chunks: higher ceiling than interactive legs
    const helloTimer = setTimeout(() => {
      if (!done) {
        refuse("bridge", ip, "hello timeout", "timeout");
        ws.close(4001, "hello timeout");
      }
    }, cfg.helloTimeoutMs ?? HELLO_TIMEOUT_MS);
    keepAlive(ws);

    ws.on("message", (data, isBinary) => {
      // A closing socket still drains what the peer already sent; the rest of a burst that got
      // it closed is not a second offence (one flood, one verdict, one line).
      if (ws.readyState !== WebSocket.OPEN) return;
      // gate-data-plane #05: on a socket whose two hellos said `binary: true`, `bridge.data` rides a
      // binary frame ([n][sid][payload]); anything else on the socket is still a text envelope.
      if (isBinary) {
        if (!binary) return ws.close(1003, "text only");
        const frame = decodeBridgeBinary(data as Buffer);
        if (!frame) return ws.close(1002, "bad-frame");
        if (!take()) {
          refuse("bridge", ip, "rate", "rate");
          return ws.close(1008, "rate");
        }
        sessions.get(frame.sid)?.push(frame.payload);
        return;
      }
      const m = decode(String(data));
      if (!m) return fail(ws, "bad-message", "not a v1 envelope");
      if (conn) {
        const badShape = checkFrame(m, "bridge");
        if (badShape) return fail(ws, "bad-message", badShape);
      }
      if (conn && !take()) {
        refuse("bridge", ip, "rate", "rate");
        return ws.close(1008, "rate");
      }

      if (!conn) {
        if (m.t !== "hello" || checkFrame(m, "bridge")) {
          strike(ip);
          refuse("bridge", ip, "bad hello", "hello");
          return ws.close(4001, "bad hello");
        }
        const bridgeToken = m.bridgeToken;
        const account = typeof bridgeToken === "string" ? (cfg.accounts.find((a) => sameSecret(a.token, bridgeToken)) ?? null) : null;
        if (!account) {
          strike(ip);
          refuse("bridge", ip, "unknown bridge token", "hello");
          return ws.close(4001, "unknown bridge token");
        }
        if (!sshd) {
          return ws.close(4001, "ssh leg disabled on this cloud");
        }
        const ad = m.advertise;
        const advertise =
          ad && typeof ad === "object" && typeof (ad as { host?: unknown }).host === "string" && typeof (ad as { port?: unknown }).port === "number" && Number.isSafeInteger((ad as { port: number }).port) && (ad as { port: number }).port > 0 && (ad as { port: number }).port < 65536
            ? { host: String((ad as { host: string }).host).slice(0, 255), port: (ad as { port: number }).port }
            : null;
        done = true;
        clearTimeout(helloTimer);
        conn = { ws, account, advertise };
        openedAt = Date.now();
        bridges.add(conn);
        binary = m.binary === true;
        log(`bridge (${account.name}) connected${advertise ? ` — phones dial ${advertise.host}:${advertise.port}` : ""}${binary ? " — binary frames" : ""}`);
        send(ws, { t: "hello", ok: true, ...(binary ? { binary: true } : {}) });
        return;
      }

      switch (m.t) {
        case "bridge.open": {
          const sid = m.sid as string;
          if (sessions.has(sid)) return fail(ws, "bad-message", "bridge.open.sid");
          if (!sshd) return fail(ws, "no-ssh", "ssh leg disabled");
          const sock = new VirtualSshSocket("bridge");
          sessions.set(sid, sock);
          sock.on("tobytes", (chunk: Buffer) => {
            const frame = binary ? encodeBridgeBinary(sid, chunk) : null;
            if (frame) sendText(ws, frame);
            else send(ws, { t: "bridge.data", sid, b64: chunk.toString("base64") });
          });
          sock.on("close", () => {
            sessions.delete(sid);
            send(ws, { t: "bridge.close", sid });
          });
          sshd.inject(sock as unknown as import("node:net").Socket);
          return;
        }
        case "bridge.data": {
          const sid = m.sid as string;
          const sock = sessions.get(sid);
          if (!sock) return fail(ws, "bad-message", "bridge.data");
          sock.push(Buffer.from(m.b64 as string, "base64"));
          return;
        }
        case "bridge.close": {
          const sid = m.sid as string;
          const sock = sessions.get(sid);
          if (sock) {
            sock.push(null); // EOF into the sshd
            sock.destroy();
          }
          return;
        }
        case "ping":
          return send(ws, { t: "pong", n: m.n ?? 0 });
        default:
          return fail(ws, "unknown", `bridge leg has no ${m.t}`);
      }
    });

    ws.on("close", (code: number, reason: Buffer) => {
      clearTimeout(helloTimer);
      for (const sock of sessions.values()) sock.destroy();
      sessions.clear();
      if (conn && bridges.has(conn)) {
        bridges.delete(conn);
        log(`bridge (${conn.account.name}) disconnected${closeDetail(code, reason, openedAt)}`);
      }
    });
  };

  /**
   * The ssh-ws leg (`/v1/ssh/ws`): one WebSocket = one raw SSH connection, piped
   * into the sshd via `inject`. For clients whose network cannot reach the TCP
   * leg (IPv4-only vs an AAAA-only host) — the tunnel rides port 443 like the
   * web app. No pre-auth: the SSH protocol itself authenticates (device id +
   * publickey/password) and the sshd's strike map keys on the tunnel's client key —
   * a real address, a trusted-proxy header value, or a per-connection key for
   * same-host proxies (audit gateway:shared-address-ip-controls).
   */
  const sshTunnels = new Map<string, number>();
  const SSH_TUNNELS_PER_KEY = Math.max(1, Math.min(1_024, cfg.sshTunnelLimits?.perKey ?? 6));
  const SSH_TUNNELS_TOTAL = Math.max(1, Math.min(1_024, cfg.sshTunnelLimits?.total ?? 64));
  const attachSshTunnel = (ws: WebSocket, key: string): void => {
    const n = sshTunnels.get(key) ?? 0;
    const total = [...sshTunnels.values()].reduce((a, b) => a + b, 0);
    if (!sshd || n >= SSH_TUNNELS_PER_KEY || total >= SSH_TUNNELS_TOTAL) {
      ws.close(1013, !sshd ? "ssh leg disabled" : "busy");
      return;
    }
    sshTunnels.set(key, n + 1);
    keepAlive(ws);
    const sock = new VirtualSshSocket(key);
    sshTunnelSockets.set(ws, sock);
    let closed = false;
    const bye = (): void => {
      if (closed) return;
      closed = true;
      sshTunnelSockets.delete(ws);
      const left = (sshTunnels.get(key) ?? 1) - 1;
      if (left > 0) sshTunnels.set(key, left);
      else sshTunnels.delete(key);
    };
    // The device's bytes in: when the sshd has more than it has read (its window, its parse), the
    // WebSocket is paused until the sshd asks for more — not terminated, as before #04.
    ws.on("message", (data, isBinary) => {
      if (!isBinary) return ws.close(1003, "binary only");
      if (!sock.push(Buffer.from(data as Buffer))) ws.pause();
    });
    sock.on("want", () => { if (ws.readyState === WebSocket.OPEN) ws.resume(); });
    ws.on("close", () => {
      bye();
      sock.push(null); // EOF: the sshd hangs up cleanly
      sock.destroy();
    });
    sock.on("tobytes", (chunk: Buffer) => sendText(ws, chunk));
    sock.on("close", () => {
      bye();
      // Do not let a peer hold the transport open after the SSH deadline or
      // revocation by declining to complete a WebSocket close handshake.
      ws.terminate();
    });
    sshd.inject(sock);
  };

  const attachDevice = (ws: WebSocket, ip: string): void => {
    let conn: DeviceConn | null = null;
    let done = false;
    const take = bucket();
    // G2: hello by sign-in key takes two messages — the challenge, then the proof. Between them the
    // socket is still unauthenticated: the hello clock runs on and only `hello.prove` is heard.
    let pendingKey: { device: DeviceRecord; kid: string; challengeId: string; challenge: string; resume: unknown } | null = null;
    let proving = false;
    // G2-3: the third hello — a browser that has never paired proves a key it has just made, then
    // may propose (§3b, §3d). `proposer` from the first message; `pendingPropose` until the proof is in.
    let proposer: ProposerConn | null = null;
    let pendingPropose: { conn: ProposerConn; challengeId: string; challenge: string } | null = null;
    let provingPropose = false;
    // Challenges this socket asked for and may leave unused: dropped when it goes, not left to
    // expire (bounded: at most 8 can pend per device and asker, plus the one before hello).
    const asked: string[] = [];
    const helloTimer = setTimeout(() => {
      if (!done) {
        refuse("device", ip, "hello timeout", "timeout");
        ws.close(4001, "hello timeout");
      }
    }, cfg.helloTimeoutMs ?? HELLO_TIMEOUT_MS);
    keepAlive(ws);
    /** G2, step two of a key hello: take the challenge (one use, whatever the proof turns out to
     *  be), check the signature with the key's own public half, and in. A failure strikes once and
     *  closes once. */
    const proveHello = (m: Envelope): void => {
      const p = pendingKey!;
      const c = challenges.take(m.challengeId);
      const quoted = !!c && c.deviceId === p.device.id && c.kid === p.kid && c.channel === "ws" && c.challenge === p.challenge;
      proving = true;
      void (async () => {
        const key = quoted ? state.deviceSignKey(p.device.id, p.kid) : null;
        const ok = !!key && (await verifyProof(key.pub, ["device.hello", p.device.id, p.kid, p.challengeId, p.challenge], m.sig));
        proving = false;
        // The hello clock or a close got there first, or the socket moved on.
        if (done || conn || ws.readyState !== WebSocket.OPEN || pendingKey !== p) return;
        if (!ok) {
          strike(ip);
          refuse("device", ip, quoted ? "bad proof" : "unknown challenge", "hello");
          return ws.close(4001, quoted ? "bad proof" : "unknown challenge");
        }
        asked.length = 0;
        const device = state.deviceById(p.device.id);
        const account = device ? state.accountById(device.accountId) : null;
        // Revoked between the two messages: not the client's doing, so no strike.
        if (!device || !account) return ws.close(4001, "unknown device");
        admit(account, device, { secret: false, key: p.kid }, p.resume);
      })();
    };
    /** G2-3, step two of the third hello: the challenge is spent on first look whatever the proof
     *  turns out to be; the proof is checked with the key the browser PROPOSED — nothing is stored
     *  until a phone approves. A failure strikes once and closes once, like `proveHello`. */
    const provePropose = (m: Envelope): void => {
      const pend = pendingPropose!;
      const p = pend.conn;
      const c = challenges.take(m.challengeId);
      const quoted = !!c && c.deviceId === "" && c.kid === p.kid && c.channel === "ws" && c.challenge === pend.challenge;
      provingPropose = true;
      void (async () => {
        const ok = quoted && (await verifyProof(p.pub, ["pair.propose", p.kid, pend.challengeId, pend.challenge], m.sig));
        provingPropose = false;
        // The hello clock or a close got there first, or the socket moved on.
        if (done || conn || ws.readyState !== WebSocket.OPEN || pendingPropose !== pend) return;
        if (!ok) {
          strike(ip);
          refuse("device", ip, quoted ? "bad proof" : "unknown challenge", "hello");
          return ws.close(4001, quoted ? "bad proof" : "unknown challenge");
        }
        pendingPropose = null;
        asked.length = 0;
        done = true;
        clearTimeout(helloTimer);
        p.proved = true;
        send(ws, { t: "hello", session: randomId("s"), device: null, agents: [], proposer: true });
        // Proved, the browser has a while to name a room; then the socket goes.
        p.idle = setTimeout(() => {
          p.idle = null;
          if (p.offer || proposer !== p || ws.readyState !== WebSocket.OPEN) return;
          refuse("device", ip, "no proposal", "timeout");
          ws.close(4001, "no proposal");
        }, cfg.proposerIdleMs ?? 60_000);
        p.idle.unref?.();
      })();
    };
    ws.on("message", (data, isBinary) => {
      // A closing socket still drains what the peer already sent; the rest of a burst that got
      // it closed is not a second offence (one flood, one verdict, one line).
      if (ws.readyState !== WebSocket.OPEN) return;
      if (isBinary) return ws.close(1003, "text only");
      // Size is enforced by `maxPayload` on the server; decode still guards shape.
      if ((conn || proposer) && !take()) {
        refuse("device", ip, "rate", "rate");
        return ws.close(1008, "rate");
      }
      const m = decode(String(data));
      if (!m) return fail(ws, "bad-message", "not a v1 envelope");

      if (!conn) {
        if (pendingPropose) {
          // The proof of a fresh key, and nothing else before it.
          if (provingPropose || m.t !== "hello.prove") {
            strike(ip);
            refuse("device", ip, "bad hello", "hello");
            return ws.close(4001, "bad hello");
          }
          return provePropose(m);
        }
        if (proposer) {
          // A browser that proved a fresh key: its one proposal, and pings. Anything else is
          // refused without a strike — this socket can do no harm.
          switch (m.t) {
            case "pair.propose": return propose(proposer, m);
            case "ping": return send(ws, { t: "pong", n: m.n ?? 0 });
            default: return fail(ws, "proposer", "an unpaired browser may only pair.propose or ping");
          }
        }
        if (pendingKey) {
          // Only the proof, once: anything else before it is checked is a bad hello.
          if (proving || m.t !== "hello.prove") {
            strike(ip);
            refuse("device", ip, "bad hello", "hello");
            return ws.close(4001, "bad hello");
          }
          return proveHello(m);
        }
        if (m.t !== "hello") {
          strike(ip);
          refuse("device", ip, "bad hello", "hello");
          return ws.close(4001, "bad hello");
        }
        // Three identities: the owner (account token), a paired device (id + its own secret), or a
        // paired device's sign-in key (G2: id + kid, then a proof). Secret and kid together take
        // the secret path, as today. With the emergency switch off a key hello is just a bad hello.
        const wantsKey = keyPathsOn() && typeof m.device === "string" && typeof m.kid === "string" && typeof m.deviceSecret !== "string" && typeof m.accountToken !== "string";
        if (wantsKey) {
          const device = state.deviceById(m.device as string);
          const key = device ? state.deviceSignKey(device.id, m.kid as string) : null;
          if (!device || !key) {
            strike(ip);
            refuse("device", ip, "unknown device key", "hello");
            return ws.close(4001, "unknown device key");
          }
          const c = challenges.issue(device.id, key.kid, "ws", ip);
          if (!c) {
            strike(ip);
            refuse("device", ip, "busy", "hello");
            return ws.close(4001, "busy");
          }
          asked.push(c.id);
          pendingKey = { device, kid: key.kid, challengeId: c.id, challenge: c.challenge, resume: m.resume };
          return send(ws, { t: "hello.challenge", challengeId: c.id, challenge: c.challenge, alg: SIGN_ALG, expiresMs: challenges.ttlMs });
        }
        // The third hello (G2-3): a browser that has never paired, with a key it has just made.
        // No device, no secret, no token. The key must be well formed and the kid its own; the
        // proof is checked against this very public key. Ceilings first (2 sockets per key, 256 in
        // all): refused without a strike — a second tab is not an attack. With the emergency switch
        // off this is not a hello shape at all: the bad hello below says so.
        const wantsPropose = keyPathsOn() && typeof m.kid === "string" && m.pub !== undefined && typeof m.device !== "string" && typeof m.deviceSecret !== "string" && typeof m.accountToken !== "string";
        if (wantsPropose) {
          const pub = parseSignPub(m.pub);
          if (!pub || kidOf(pub) !== m.kid) {
            strike(ip);
            refuse("device", ip, "bad hello", "hello");
            return ws.close(4001, "bad hello");
          }
          if ([...proposers.values()].filter((p) => p.kid === m.kid).length >= PROPOSERS_PER_KID || [...proposers.values()].filter((q) => q.ip === ip).length >= PROPOSERS_PER_IP || proposers.size >= PROPOSERS_MAX) {
            refuse("device", ip, "busy", "hello");
            return ws.close(4001, "busy");
          }
          const c = challenges.issue("", m.kid, "ws", ip);
          if (!c) {
            refuse("device", ip, "busy", "hello");
            return ws.close(4001, "busy");
          }
          asked.push(c.id);
          proposer = { ws, ip, kid: m.kid, pub, proved: false, offer: null, idle: null };
          proposers.set(ws, proposer);
          pendingPropose = { conn: proposer, challengeId: c.id, challenge: c.challenge };
          return send(ws, { t: "hello.challenge", challengeId: c.id, challenge: c.challenge, alg: SIGN_ALG, expiresMs: challenges.ttlMs });
        }
        const wantsDevice = typeof m.device === "string" && typeof m.deviceSecret === "string";
        if (!wantsDevice && typeof m.accountToken !== "string") {
          strike(ip);
          refuse("device", ip, "bad hello", "hello");
          return ws.close(4001, "bad hello");
        }
        let account: Account | null = null;
        let device: DeviceRecord | null = null;
        let viaDeviceSecret = false;
        if (wantsDevice) {
          device = state.deviceByCredentials(m.device as string, m.deviceSecret as string);
          if (!device) {
            strike(ip);
            refuse("device", ip, "unknown device credentials", "hello");
            return ws.close(4001, "unknown device credentials");
          }
          account = state.accountById(device.accountId);
          viaDeviceSecret = true;
        } else {
          account = state.accountByToken(m.accountToken as string);
          if (!account) {
            strike(ip);
            refuse("device", ip, "unknown account token", "hello");
            return ws.close(4001, "unknown account token");
          }
          if (typeof m.device === "string" && m.device) {
            const d = state.deviceById(m.device);
            device = d && d.accountId === account.id ? d : null;
            if (!device) return fail(ws, "unknown-device", "device id does not belong to this account");
          }
        }
        return admit(account!, device, { secret: viaDeviceSecret, key: null }, m.resume);
      }

      // Authenticated sockets: the shape of every frame is the table's call (gate-data-plane #07).
      const badShape = checkFrame(m, "device");
      if (badShape) return fail(ws, "bad-message", badShape);
      switch (m.t) {
        case "frame": {
          const device = conn.device;
          if (!device || state.deviceById(device.id) !== device) return fail(ws, "not-paired", "pair.begin first");
          const op = (m.payload as { op?: unknown } | null)?.op;
          if (typeof op === "string" && op.startsWith("ssh.")) return fail(ws, "bad-message", "SSH frames require an authenticated SSH channel");
          const agent = agentByRoom.get(device.roomId);
          if (!agent) return fail(ws, "host-offline", "the host is not connected");
          send(agent.ws, { t: "frame", device: device.id, payload: m.payload });
          return;
        }
        case "pair.begin": {
          // Pairing is the owner's. A device is a device however it got in — secret or key (G2).
          if (conn.viaDeviceSecret || conn.viaKey) return fail(ws, "owner-only", "pairing uses the account token");
          const roomId = m.roomId as string;
          const name = String(m.name ?? "").trim().slice(0, 64);
          const scope = m.scope as string;
          const room = state.rooms.find((r) => r.id === roomId) ?? null;
          if (!room || room.accountId !== conn.account.id) return fail(ws, "no-such-room", "roomId is not one of yours");
          if (!name) return fail(ws, "bad-message", "pair.begin.name");
          if (!isScope(scope)) return fail(ws, "bad-message", "pair.begin.scope");
          grantPair(conn, room, name, scope);
          return;
        }
        // ---- sign-in keys (G2) — for a paired device, on a socket authenticated as that device ----
        case "key.challenge": {
          const device = pairedDevice(conn);
          if (!device) return;
          if (!keyPathsOn()) return fail(ws, "unsupported", "device keys are off on this gate");
          const kid = m.kid as string;
          if (!KID.test(kid)) return fail(ws, "bad-key", "key.challenge.kid"); // the id's syntax, beyond the table's length
          const c = challenges.issue(device.id, kid, "ws", ip);
          if (!c) return fail(ws, "busy", "too many challenges pending");
          asked.push(c.id);
          if (asked.length > 16) asked.shift();
          return send(ws, { t: "key.challenge", challengeId: c.id, challenge: c.challenge, alg: SIGN_ALG, expiresMs: challenges.ttlMs });
        }
        case "key.add": {
          const device = pairedDevice(conn);
          if (!device) return;
          if (!keyPathsOn()) return fail(ws, "unsupported", "device keys are off on this gate");
          // Shape first, as the contract orders: the client's mistake, so the challenge is not
          // spent and nothing is struck.
          const parsed = parseSignKey(m.key);
          if (!parsed.ok) return fail(ws, parsed.code, `key.add: ${parsed.code}`);
          const { kid, pub } = parsed.key;
          const held = device.signKeys?.find((k) => k.kid === kid) ?? null;
          if (held && (held.pub.x !== pub.x || held.pub.y !== pub.y)) return fail(ws, "kid-collision", "this kid names another key");
          if (!held && (device.signKeys?.length ?? 0) >= SIGN_KEYS_MAX) return fail(ws, "too-many-keys", `a device holds at most ${SIGN_KEYS_MAX} sign-in keys`);
          // Then the challenge, spent on first look; then the proof, by the new key itself — a
          // wrong key cannot be attached to a device.
          const c = challenges.take(m.challengeId);
          if (!c || c.deviceId !== device.id || c.kid !== kid || c.channel !== "ws") {
            strike(ip);
            return fail(ws, "unknown challenge", "key.add: the challenge is unknown, expired, or already used");
          }
          const me: DeviceConn = conn;
          void verifyProof(pub, ["key.add", device.id, kid, c.id, c.challenge], m.sig).then((ok) => {
            // The socket may have gone, or the device been revoked, while the signature was checked.
            if (!deviceConns.has(me) || state.deviceById(device.id) !== device) return;
            if (!ok) {
              strike(ip);
              refuse("device", ip, "bad proof", "hello");
              return fail(me.ws, "bad-proof", "key.add: the signature does not verify");
            }
            const name = cleanName(m.name);
            const rec: SignKeyRecord = { kid, alg: SIGN_ALG, pub, ...(name ? { name } : {}), at: new Date().toISOString() };
            const st = state.addDeviceSignKey(device.id, rec);
            if (st !== "added" && st !== "present") return fail(me.ws, st === "collision" ? "kid-collision" : st === "full" ? "too-many-keys" : "not-paired", `key.add: ${st}`);
            if (st === "added") log(`device ${device.id} attached key ${kid}${name ? ` (${name})` : ""}`);
            me.addedKey = true;
            return send(me.ws, { t: "key.added", kid, keys: signKeyViews(state.deviceById(device.id)) });
          });
          return;
        }
        case "key.remove": {
          const device = pairedDevice(conn);
          if (!device) return;
          if (!keyPathsOn()) return fail(ws, "unsupported", "device keys are off on this gate");
          if (conn.addedKey) return fail(ws, "rotate-on-a-new-connection", "this connection added a key; reconnect before removing one or dropping the secret");
          const kid = m.kid as string;
          if (!state.deviceSignKey(device.id, kid)) return fail(ws, "no-such-key", "the device holds no such key");
          if (!device.secretHash && (device.signKeys?.length ?? 0) <= 1) return fail(ws, "last-credential", "the device would have no way in; revoke it instead");
          if (!state.removeDeviceSignKey(device.id, kid)) return fail(ws, "not-paired", "the device is gone");
          log(`device ${device.id} removed key ${kid}`);
          return send(ws, { t: "key.removed", kid, keys: signKeyViews(state.deviceById(device.id)) });
        }
        case "secret.drop": {
          const device = pairedDevice(conn);
          if (!device) return;
          // With keys off, a device that dropped its password could never get back in.
          if (!keyPathsOn()) return fail(ws, "unsupported", "device keys are off on this gate");
          if (conn.addedKey) return fail(ws, "rotate-on-a-new-connection", "this connection added a key; reconnect before removing one or dropping the secret");
          // Already key-only: answered, not argued with.
          if (!device.secretHash) return send(ws, { t: "secret.dropped", keyOnly: true });
          if (!device.signKeys?.length) return fail(ws, "key-required", "attach a sign-in key before dropping the secret");
          if (!state.dropDeviceSecret(device.id)) return fail(ws, "not-paired", "the device is gone");
          log(`device ${device.id} dropped its secret (key-only)`);
          return send(ws, { t: "secret.dropped", keyOnly: true });
        }
        // ---- pairing by phone (G2-3) — the phone's side; the browser's side lives in `propose` ----
        case "pair.propose":
          // A socket that hello'd as the owner or as a device is not an unpaired browser.
          return fail(ws, "not-paired", "pair.propose comes from a browser that has not paired: hello with kid and pub");
        case "pair.approve":
          approveOffer(conn, m);
          return;
        case "pair.deny":
          denyOffer(conn, m);
          return;
        case "ping":
          return send(ws, { t: "pong", n: m.n ?? 0 });
        default:
          return fail(ws, "unknown", `device leg has no ${m.t}`);
      }
    });
    ws.on("close", () => {
      clearTimeout(helloTimer);
      cancelPairs(ws, "owner");
      // A socket that leaves with a challenge unanswered gives it back (G2).
      challenges.forget(asked);
      // A proposer that leaves takes its offer with it (G2-3); a phone that had approved hears why.
      const p = proposer;
      if (p) {
        proposers.delete(ws);
        if (p.idle) clearTimeout(p.idle);
        if (p.offer) offerCancelled(p.offer);
      }
      if (conn) {
        deviceConns.delete(conn);
        if (conn.device) pushRoomUpdate(conn.device.roomId);
      }
    });

    /** The tail every device hello ends in, kept whole for the third identity (G2): the connection
     *  record, the roster, resume, the stream's head, the advertised ssh address, presence. */
    const admit = (account: Account, device: DeviceRecord | null, via: { secret: boolean; key: string | null }, resume: unknown): void => {
      done = true;
      clearTimeout(helloTimer);
      pendingKey = null;
      conn = { ws, ip, account, device, viaDeviceSecret: via.secret, viaKey: via.key !== null, kid: via.key, addedKey: false };
      deviceConns.add(conn);
      if (device) markSeen(device.id, "web");
      if (via.key) {
        state.touchSignKeyUsed(device!.id, via.key);
        log(`device ${device!.id} (${account.name}) connected by key ${via.key}`);
      } else {
        log(`device ${device ? device.id : "?"} (${account.name}${via.secret ? ", device secret" : ""}) connected`);
      }
      const agents = state.roomsOfAccount(account.id).map((r) => {
        const mine = device && device.roomId === r.id ? device.scope : null;
        return { roomId: r.id, name: r.name, online: agentByRoom.has(r.id), scope: mine };
      });
      const helloMsg: Record<string, unknown> = {
        t: "hello",
        session: randomId("s"),
        device: device ? { id: device.id, name: device.name, scope: device.scope, roomId: device.roomId } : null,
        agents,
      };

      // Resume: a returning device replays what it missed (bounded, best effort).
      // No match (no resume, wrong room, stale gen, seq from another life) falls
      // through to a fresh hello — the device re-requests state on its own.
      const wantResume = ((): { room: string; device: string; gen: string; seq: number } | null => {
        if (!device) return null;
        const r = resume;
        if (typeof r !== "object" || r === null) return null;
        const room = (r as { room?: unknown }).room;
        const gen = (r as { gen?: unknown }).gen;
        const seq = (r as { seq?: unknown }).seq;
        if (room !== device.roomId || typeof gen !== "string") return null;
        if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 0) return null;
        return { room, device: device.id, gen, seq };
      })();
      const resuming = ((): { replay: StreamMsg[]; gap: boolean } | null => {
        if (!wantResume) return null;
        const s = streams.get(wantResume.room);
        if (!s || s.gen !== wantResume.gen || wantResume.seq > s.seq) return null;
        const tail = s.buf.filter((b) => b.seq > wantResume.seq);
        const replay = tail.filter((b) => b.device === undefined || b.device === wantResume.device);
        // Missed more than we kept: say so, the device re-syncs its state.
        const gap = tail.length < s.seq - wantResume.seq;
        return { replay, gap };
      })();

      if (resuming && device) {
        const s = streamOf(device.roomId);
        send(ws, {
          ...helloMsg,
          resumed: true,
          stream: { gen: s.gen, seq: s.seq, gap: resuming.gap },
        });
        for (const b of resuming.replay) {
          send(ws, b.msg);
        }
        if (resuming.gap) log(`device ${device.id} resumed with a gap (re-requests state)`);
      } else {
        const s = device ? streamOf(device.roomId) : null;
        send(ws, {
          ...helloMsg,
          resumed: false,
          ...(s ? { stream: { gen: s.gen, seq: s.seq } } : {}),
          ...((): Record<string, unknown> => {
            // A live bridge with an advertised address wins: phones reach the bridge,
            // not the gate machine (which may sit behind NAT with no IPv6).
            if (!cfg.ssh) return {};
            for (const b of bridges) if (b.advertise) return { ssh: { ...b.advertise } };
            // The real port (the listener may be ephemeral), falling back to config.
            return { ssh: { port: cfg.sshPublicPort ?? sshd?.port ?? cfg.ssh.port, ...(cfg.sshHost ? { host: cfg.sshHost } : {}) } };
          })(),
        });
      }
      if (device) {
        pushRoomUpdate(device.roomId);
        // A phone of this room that comes online while a pairing offer is open hears it now (G2-3).
        deliverOffers(ws, device, via);
      }
    };
  };

  /** `act` needs the host's answer: `pair.request` up, `pair.response` down, `PAIR_ANSWER_MS` at
   *  most, and nothing done if `waiter` has gone by then. The owner's `pair.begin` and a phone-approved
   *  pairing offer (G2-3) both stand on this leg; `onDenied` carries the host's reason. */
  const askHostThen = (waiter: WebSocket, room: RoomRecord, name: string, scope: "read" | "act", onOk: () => void, onDenied: (reason: string) => void): void => {
    const agent = agentByRoom.get(room.id);
    if (agent?.ws.readyState !== WebSocket.OPEN) return onDenied("host offline");
    const requestId = randomId("pr");
    const complete = (ok: boolean, reason = "denied on the host"): void => {
      clearTimeout(timer);
      pendingPairs.delete(requestId);
      if (waiter.readyState !== WebSocket.OPEN) return;
      if (ok) onOk();
      else onDenied(reason);
    };
    const timer = setTimeout(() => complete(false, "host did not answer"), cfg.pairAnswerMs ?? PAIR_ANSWER_MS);
    pendingPairs.set(requestId, { host: agent.ws, owner: waiter, finish: complete });
    send(agent.ws, { t: "pair.request", requestId, device: { name }, scope });
  };

  /** `read` pairs at once; `act` needs the host's answer while this socket waits. */
  const grantPair = (conn: DeviceConn, room: RoomRecord, name: string, scope: "read" | "act"): void => {
    const finish = (): void => {
      const { device: rec, secret } = state.addDevice(room, name, scope);
      conn.device = rec;
      deviceConns.add(conn);
      markSeen(rec.id, "web");
      send(conn.ws, {
        t: "pair.granted",
        device: { id: rec.id, name: rec.name, scope: rec.scope, roomId: rec.roomId },
        // One-time: the device stores it (PWA keeps it locally) and re-attaches with it.
        deviceSecret: secret,
      });
      pushRoomUpdate(room.id);
      log(`device ${rec.id} paired to ${room.id} (${scope})`);
    };
    if (scope === "read") return finish();
    askHostThen(conn.ws, room, name, scope, finish, (reason) => send(conn.ws, { t: "pair.denied", reason }));
  };

  // ---- pairing by phone (G2-3): the browser's proposal, the phone's verdict, the grant ----

  /** The end of an offer, whichever way it went: gone from the table, its clock stopped, the
   *  proposer's socket no longer owns it. Idempotent. */
  const endOffer = (o: PairOffer): void => {
    if (pairOffers.get(o.id) === o) pairOffers.delete(o.id);
    if (o.timer) {
      clearTimeout(o.timer);
      o.timer = null;
    }
    if (o.proposer.offer === o) o.proposer.offer = null;
  };
  /** Bad news for the browser, then its socket goes: one proposal per socket, so it has nothing
   *  left to wait for (and must not sit on a proposer slot). */
  const denyProposer = (o: PairOffer, reason: string): void => {
    const ws = o.proposer.ws;
    if (ws.readyState !== WebSocket.OPEN) return;
    send(ws, { t: "pair.denied", reason });
    ws.close(1000, "offer ended");
  };
  /** The browser went away with its offer open: the offer is gone, and a phone that had already
   *  approved hears why (a host question still pending finds the waiter gone and does nothing). */
  const offerCancelled = (o: PairOffer): void => {
    endOffer(o);
    log(`pair offer ${o.id} cancelled (proposer gone)`);
    if (o.approver) send(o.approver.ws, { t: "pair.refused", offerId: o.id, reason: "proposer gone" });
  };
  /** A phone of the room coming online while an offer is open hears it at once (Cha, 07/12 00:40). */
  const deliverOffers = (ws: WebSocket, device: DeviceRecord, via: { secret: boolean; key: string | null }): void => {
    if (device.scope !== "act" || !(via.secret || via.key) || state.deviceById(device.id) !== device) return;
    for (const o of pairOffers.values()) if (!o.approved && o.room.id === device.roomId) send(ws, offerView(o));
  };

  /** `pair.propose {roomId, name, scope}` from a proved proposer: its one proposal. The code is told
   *  to the browser alone — a phone reads it off the browser's screen and types it. */
  const propose = (p: ProposerConn, m: Envelope): void => {
    if (p.offer) return fail(p.ws, "bad-message", "one proposal per connection");
    const roomId = m.roomId as string;
    // The name ends up in a log line (law 7): the strict cleaner, not a bare trim.
    const name = cleanName(m.name) ?? "";
    const scope = m.scope;
    const room = roomId ? state.rooms.find((r) => r.id === roomId) : null;
    if (!room) return fail(p.ws, "no-such-room", "roomId is not a room of this gate");
    if (!name) return fail(p.ws, "bad-message", "pair.propose.name");
    if (!isScope(scope)) return fail(p.ws, "bad-message", "pair.propose.scope");
    if (!keyPathsOn()) return fail(p.ws, "unsupported", "device keys are off on this gate");
    // Five proposals per key per ten minutes — counted when an offer is made (as `mints` counts
    // codes minted): a proposal the gate refused for want of room is not held against the key.
    const pending = [...pairOffers.values()].filter((o) => !o.approved).length;
    if (pending >= (cfg.maxPendingOffers ?? 256)) return fail(p.ws, "busy", "too many pairing offers pending");
    if ([...pairOffers.values()].filter((o) => !o.approved && o.proposer.ip === p.ip).length >= OFFERS_PER_IP) return fail(p.ws, "busy", "too many pairing offers from this address");
    pruneBudget(proposals, PROPOSALS_MAX, PROPOSAL_WINDOW_MS);
    const now = Date.now();
    const mint = proposals.get(p.kid) ?? { n: 0, until: 0, at: now };
    if (mint.until > now) return fail(p.ws, "busy", "too many pairing proposals from this key; retry later");
    if (now - mint.at > PROPOSAL_WINDOW_MS) mint.n = 0;
    if (mint.n >= PROPOSALS_PER_KID) {
      mint.until = now + PROPOSAL_WINDOW_MS;
      proposals.set(p.kid, mint);
      return fail(p.ws, "busy", "too many pairing proposals from this key; retry later");
    }
    mint.n += 1;
    mint.at = now;
    proposals.set(p.kid, mint);
    const id = randomId("po");
    const offer: PairOffer = { id, code: randomCode(8), room, name, scope, kid: p.kid, pub: p.pub, proposer: p, expiresAt: now + (cfg.pairOfferTtlMs ?? 300_000), timer: null, approved: false, approver: null };
    pairOffers.set(id, offer);
    p.offer = offer;
    if (p.idle) {
      clearTimeout(p.idle);
      p.idle = null;
    }
    log(`pair offer ${id} room ${room.id} (${name}, ${scope}, key ${p.kid}) by ${p.ip}`);
    const approvers = approversOf(room);
    for (const c of approvers) send(c.ws, offerView(offer));
    send(p.ws, { t: "pair.offered", offerId: id, code: offer.code, expiresAt: new Date(offer.expiresAt).toISOString(), approvers: approvers.length });
    offer.timer = setTimeout(() => {
      offer.timer = null;
      // Approved offers end with the host's answer, not with the clock.
      if (offer.approved || pairOffers.get(id) !== offer) return;
      endOffer(offer);
      log(`pair offer ${id} expired`);
      denyProposer(offer, "offer expired");
    }, Math.max(1, offer.expiresAt - now));
    offer.timer.unref?.();
  };

  /** The device is created, the browser is told (once, with its password and key) and let go, the
   *  phone hears the outcome. The tail is `grantPair`'s: seen, roster, log. */
  const grantOffer = (offer: PairOffer): void => {
    endOffer(offer);
    const { device: rec, secret } = state.addDevice(offer.room, offer.name, offer.scope, { kid: offer.kid, alg: SIGN_ALG, pub: offer.pub, at: new Date().toISOString() });
    markSeen(rec.id, "web");
    log(`pair offer ${offer.id} approved by device ${offer.approver!.device.id} → device ${rec.id}`);
    const ws = offer.proposer.ws;
    send(ws, {
      t: "pair.granted",
      device: { id: rec.id, name: rec.name, scope: rec.scope, roomId: rec.roomId },
      // password + key (Cha, 06/12 18:45): a password as every pairing gives one, returned once.
      deviceSecret: secret,
      key: { kid: offer.kid },
    });
    // The browser comes back on a device hello; this socket was never a device connection.
    ws.close(1000, "paired");
    send(offer.approver!.ws, { t: "pair.result", offerId: offer.id, ok: true, deviceId: rec.id });
    pushRoomUpdate(offer.room.id);
  };

  /** `pair.approve {offerId, code, kid, sig}` from a socket authenticated as a device: the table of
   *  §3d, answered `pair.refused {offerId, reason}`. The signature is the phone's, over the offer as
   *  the browser named it and the code as the phone typed it. */
  const approveOffer = (conn: DeviceConn, m: Envelope): void => {
    const device = pairedDevice(conn);
    if (!device) return;
    const offerId = m.offerId as string;
    const kid = m.kid as string;
    const refused = (reason: string): void => {
      log(`device ${device.id} refused offer ${idForLog(offerId)} (${reason})`);
      send(conn.ws, { t: "pair.refused", offerId, reason });
    };
    const offer = pairOffers.get(offerId) ?? null;
    if (!offer || offer.approved) return refused("no such offer");
    if (device.roomId !== offer.room.id || device.scope !== "act") return refused("act scope required");
    const key = state.deviceSignKey(device.id, kid);
    if (!key) return refused("key not registered");
    const code = (m.code as string).toUpperCase().replace(/-/g, "");
    if (code !== offer.code) return refused("code mismatch");
    const ip = conn.ip;
    const ws = conn.ws;
    void verifyProof(key.pub, ["pair.approve", device.id, kid, offer.id, code, offer.room.id, offer.scope, offer.name, `EC.P-256.${offer.pub.x}.${offer.pub.y}`], m.sig as string).then((ok) => {
      if (!ok) {
        strike(ip);
        refuse("device", ip, "bad proof", "hello");
        return refused("bad proof");
      }
      // First valid approval wins.
      if (pairOffers.get(offer.id) !== offer || offer.approved) return refused("no such offer");
      offer.approved = true;
      offer.approver = { device, ws };
      if (offer.proposer.ws.readyState !== WebSocket.OPEN) return offerCancelled(offer);
      if (state.rooms.find((r) => r.id === offer.room.id) !== offer.room) {
        endOffer(offer);
        log(`pair offer ${offer.id} cancelled (room removed)`);
        denyProposer(offer, "no such room");
        return send(ws, { t: "pair.result", offerId: offer.id, ok: false, reason: "no such room" });
      }
      if (offer.scope === "read") return grantOffer(offer);
      askHostThen(offer.proposer.ws, offer.room, offer.name, offer.scope, () => grantOffer(offer), (reason) => {
        if (offer.proposer.ws.readyState !== WebSocket.OPEN) return offerCancelled(offer);
        endOffer(offer);
        log(`pair offer ${offer.id} denied (${reason})`);
        denyProposer(offer, reason);
        send(ws, { t: "pair.result", offerId: offer.id, ok: false, reason });
      });
    });
  };

  /** `pair.deny {offerId}` from a device of the room that may approve: the browser is told, and let go. */
  const denyOffer = (conn: DeviceConn, m: Envelope): void => {
    const device = pairedDevice(conn);
    if (!device) return;
    const offer = pairOffers.get(m.offerId as string) ?? null;
    if (!offer || offer.approved) return send(conn.ws, { t: "pair.refused", offerId: m.offerId, reason: "no such offer" });
    if (device.roomId !== offer.room.id || device.scope !== "act") return send(conn.ws, { t: "pair.refused", offerId: m.offerId, reason: "act scope required" });
    endOffer(offer);
    log(`device ${device.id} denied offer ${offer.id}`);
    denyProposer(offer, "denied on the phone");
  };

  // ---- HTTP ----
  const hostOk = (req: IncomingMessage): boolean => {
    if (!cfg.expectedHost) return true;
    const host = (req.headers.host ?? "").toLowerCase();
    return host === cfg.expectedHost || host === `${cfg.expectedHost}:443` || host === `${cfg.expectedHost}:80`;
  };

  const json = (res: ServerResponse, status: number, body: unknown): void => {
    res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify(body));
  };

  const accountByAuth = (req: IncomingMessage): Account | null => {
    const h = req.headers.authorization ?? "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : "";
    if (!token) return null;
    return cfg.accounts.find((a) => sameSecret(a.token, token)) ?? null;
  };
  const headerOf = (req: IncomingMessage, name: string): string => {
    const raw = req.headers[name];
    return (Array.isArray(raw) ? raw[0] : raw) ?? "";
  };

  /** The identity of a device-scoped HTTP request, in one place (G2): the device's own secret, then
   *  a proof by one of its sign-in keys, then the owner's token — the first and third exactly as they
   *  were before the second existed. `null` once the answer (401/403) has been sent.
   *
   *  The proof signs `["device.http", device, kid, challengeId, challenge, METHOD, path]`, so a
   *  captured signature is worth nothing on another request, and its challenge is spent on first
   *  look whatever the signature turns out to be. */
  const deviceByRequest = async (req: IncomingMessage, res: ServerResponse, deviceId: string, deviceSecret: string, path: string): Promise<DeviceRecord | null> => {
    if (deviceId && deviceSecret) {
      const bySecret = state.deviceByCredentials(deviceId, deviceSecret);
      if (bySecret) return bySecret;
    }
    const kid = headerOf(req, "x-herdgate-key");
    const challengeId = headerOf(req, "x-herdgate-challenge");
    const signature = headerOf(req, "x-herdgate-signature");
    if (keyPathsOn() && (kid || challengeId || signature)) {
      const device = deviceId ? state.deviceById(deviceId) : null;
      const signKey = device ? state.deviceSignKey(device.id, kid) : null;
      const c = signKey ? challenges.take(challengeId) : null;
      const bound = !!c && c.deviceId === deviceId && c.kid === kid && c.channel === "http";
      const ok = bound && !!signKey && (await verifyProof(signKey.pub, ["device.http", deviceId, kid, c!.id, c!.challenge, req.method ?? "", path], signature));
      if (!ok) {
        const key = clientKeyOf(req);
        strike(key);
        refuse("device", key, bound ? "bad proof" : "unknown challenge", "hello");
        json(res, 401, { error: "bad key proof" });
        return null;
      }
      state.touchSignKeyUsed(device!.id, kid);
      return device;
    }
    const account = accountByAuth(req);
    if (!account) {
      json(res, 401, { error: "device credentials or account token required" });
      return null;
    }
    const owned = deviceId ? state.deviceById(deviceId) : null;
    if (!owned || owned.accountId !== account.id) {
      json(res, 403, { error: "not one of this account's devices" });
      return null;
    }
    return owned;
  };

  /** On every answer, whatever its status. HSTS only once the trusted edge says the client
   *  spoke https — a direct http request (tests, a LAN address) must never pin the name. */
  const baselineHeaders = (req: IncomingMessage): Record<string, string> => ({
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
    ...(cfg.trustedProxy && req.headers["x-forwarded-proto"] === "https" ? { "strict-transport-security": "max-age=31536000" } : {}),
  });

  const server = createServer((req, res) => {
    for (const [name, value] of Object.entries(baselineHeaders(req))) res.setHeader(name, value);
    if (!hostOk(req)) {
      res.writeHead(421);
      return res.end("wrong host");
    }
    let url: URL;
    try { url = new URL(req.url ?? "/", "http://x"); }
    catch { return json(res, 400, { error: "bad request target" }); }
    const path = url.pathname;

    if (req.method === "GET" && path === "/healthz") {
      res.writeHead(200, BUILD_ID ? { "x-hg-build": BUILD_ID } : undefined);
      return res.end("ok");
    }

    if (req.method === "POST" && path === "/v1/agent/code") {
      const key = clientKeyOf(req);
      if (blocked(key)) return json(res, 429, { error: "rate limited" });
      // Two budgets so minting cannot be driven without limit (audit
      // pairing:unbounded-code-mint): a small per-client rate and a global
      // pending cap inside AgentCodes.
      pruneMints();
      const m = mints.get(key) ?? { n: 0, until: 0, at: Date.now() };
      const now = Date.now();
      if (m.until > now) {
        return json(res, 429, { error: "too many pairing codes; retry shortly" });
      }
      if (now - m.at > MINT_WINDOW_MS) m.n = 0;
      if (m.n >= MINT_PER_KEY) {
        m.until = now + MINT_WINDOW_MS;
        mints.set(key, m);
        return json(res, 429, { error: "too many pairing codes; retry shortly" });
      }
      m.n += 1;
      m.at = now;
      mints.set(key, m);
      return void readJsonBody(req).then((body) => {
        const name = typeof body?.name === "string" && body.name.trim() ? body.name.trim().slice(0, 64) : "host";
        const minted = codes.mint(name);
        if (!minted) return json(res, 429, { error: "too many pending pairing codes" });
        json(res, 200, minted);
      });
    }

    if (req.method === "POST" && path === "/v1/agent/approve") {
      const account = accountByAuth(req);
      if (!account) return json(res, 401, { error: "account token required" });
      return void readJsonBody(req).then(async (body) => {
        const code = typeof body?.code === "string" ? body.code : "";
        const st = codes.status(code);
        if (st.status !== "pending") return json(res, 404, { error: "unknown or used code" });
        // Re-mint the pending entry's room (fulfill binds the token to it).
        const minted = state.addRoom(account.id, st.hostName ?? "host");
        codes.fulfill(code, minted.token, minted.room.id);
        log(`room ${minted.room.id} (${minted.room.name}) approved by ${account.name}`);
        pushRoster(account.id);
        json(res, 200, { roomId: minted.room.id, name: minted.room.name });
      });
    }

    const statusMatch = path.match(/^\/v1\/agent\/code\/([A-Za-z0-9]+)\/status$/);
    if (req.method === "GET" && statusMatch) {
      if (blocked(clientKeyOf(req))) return json(res, 429, { error: "rate limited" });
      const st = codes.status(statusMatch[1]);
      if (st.status === "unknown") return json(res, 404, { status: st.status });
      return json(res, 200, st);
    }

    if (cfg.push && req.method === "GET" && path === "/v1/push/key") {
      return json(res, 200, { publicKey: cfg.push.keys.publicBase64Url });
    }
    // A sign-in key's challenge for the two device routes below (G2, contract §3c option B): ask,
    // then send the request signed over method + path. Not cached (every answer here is no-store).
    // An unknown (device, kid) pair is a probe: refused like a wrong password — struck, and all.
    if (keyPathsOn() && path === "/v1/auth/challenge") {
      const key = clientKeyOf(req);
      if (blocked(key)) return json(res, 429, { error: "rate limited" });
      if (req.method !== "GET") return json(res, 405, { error: "method not allowed" });
      const deviceId = url.searchParams.get("device") ?? "";
      const kid = url.searchParams.get("kid") ?? "";
      const device = deviceId ? state.deviceById(deviceId) : null;
      const signKey = device ? state.deviceSignKey(device.id, kid) : null;
      if (!device || !signKey) {
        strike(key);
        refuse("device", key, "unknown device key", "hello");
        return json(res, 404, { error: "no such device key" });
      }
      const c = challenges.issue(device.id, signKey.kid, "http", key);
      if (!c) return json(res, 429, { error: "busy", message: "too many challenges pending" });
      return json(res, 200, { challengeId: c.id, challenge: c.challenge, alg: SIGN_ALG, expiresMs: challenges.ttlMs });
    }
    if (cfg.push && path === "/v1/device/push") {
      if (blocked(clientKeyOf(req))) return json(res, 429, { error: "rate limited" });
      // Three identities, same as the WS leg: the paired device (id + its own secret in the
      // body), the paired device by a sign-in key's proof (headers; G2), or the owner (account
      // token in Authorization, device id in the body).
      return void readJsonBody(req).then(async (body) => {
        const deviceId = typeof body?.device === "string" ? body.device : "";
        const deviceSecret = typeof body?.deviceSecret === "string" ? body.deviceSecret : "";
        const device = await deviceByRequest(req, res, deviceId, deviceSecret, path);
        if (!device) return;
        if (req.method === "DELETE") {
          state.setDevicePush(device.id, null);
          return json(res, 200, { ok: true });
        }
        const endpoint = typeof body?.endpoint === "string" && body.endpoint.length <= 2048 ? body.endpoint.trim() : "";
        if (req.method !== "POST") return json(res, 405, { error: "method not allowed" });
        const validated = pushEndpoint(endpoint);
        if (!validated) return json(res, 400, { error: "unsupported push endpoint" });
        // Optional RFC 8291 keys: validate the shapes once here, then store verbatim.
        // A subscription without them keeps working as a silent wake ping.
        const p256dh = typeof body?.p256dh === "string" ? body.p256dh : "";
        const auth = typeof body?.auth === "string" ? body.auth : "";
        if ((p256dh || auth) && !canPayload({ p256dh, auth })) {
          return json(res, 400, { error: "bad push keys" });
        }
        const keys: PushKeys | undefined = p256dh && auth ? { p256dh, auth } : undefined;
        state.setDevicePush(device.id, validated.href, keys);
        return json(res, 200, { ok: true });
      });
    }

    // The owner's device roster (per room) and un-pairing. Account-token auth —
    // the same identity that approved the machine.
    if (path === "/v1/devices") {
      if (blocked(clientKeyOf(req))) return json(res, 429, { error: "rate limited" });
      if (req.method !== "GET") return json(res, 405, { error: "method not allowed" });
      const account = accountByAuth(req);
      if (!account) return json(res, 401, { error: "account token required" });
      const q = new URL(req.url ?? "/", "http://x").searchParams;
      const room = state.rooms.find((r) => r.id === (q.get("room") ?? ""));
      if (!room || room.accountId !== account.id) return json(res, 403, { error: "not one of this account's rooms" });
      const live = new Set<string>();
      for (const c of deviceConns) if (c.device) live.add(c.device.id);
      return json(res, 200, {
        // The roster's host block separates publisher-alive (the agent's live
        // websocket) from device liveness below — the two axes were conflated
        // once too often in an incident (2026-11-23).
        host: room.hostInfo
          ? { name: room.hostInfo.name, version: room.hostInfo.version, connected: agentByRoom.has(room.id) }
          : { connected: agentByRoom.has(room.id) },
        devices: state.devices
          .filter((d) => d.roomId === room.id)
          .map((d) => {
            const legs = [
              ...(live.has(d.id) ? ["web"] : []),
              ...(sshLive.has(d.id) ? ["ssh"] : []),
            ];
            return { id: d.id, name: d.name, scope: d.scope, connected: legs.length > 0, legs, lastSeen: deviceSeen.get(d.id) ?? null, keys: (d.sshKeys ?? []).length, signKeys: (d.signKeys ?? []).map((k) => ({ kid: k.kid, name: k.name ?? "", at: k.at, lastUsedAt: k.lastUsedAt ?? null })), keyOnly: !d.secretHash, created: d.created, push: !!d.push, payload: canPayload(d.push) };
          }),
      });
    }
    if (path === "/v1/device/revoke") {
      if (blocked(clientKeyOf(req))) return json(res, 429, { error: "rate limited" });
      if (req.method !== "POST") return json(res, 405, { error: "method not allowed" });
      const account = accountByAuth(req);
      if (!account) return json(res, 401, { error: "account token required" });
      return void readJsonBody(req).then((body) => {
        const deviceId = typeof body?.device === "string" ? body.device : "";
        const device = deviceId ? state.deviceById(deviceId) : null;
        if (!device || device.accountId !== account.id) return json(res, 404, { error: "no such device" });
        const gone = state.removeDevice(device.id);
        if (!gone) return json(res, 404, { error: "no such device" });
        deviceSeen.delete(device.id);
        kickDevice(device.id, 4001, "revoked");
        pushRoomUpdate(device.roomId);
        log(`device ${device.id} (${device.name}) revoked by ${account.name}`);
        return json(res, 200, { ok: true });
      });
    }

    // Device SSH public keys: register the key of the machine that will `hc machine
    // add` this device, so system ssh logs in without a password prompt. Same three
    // identities as /v1/device/push (the device's own secret, a sign-in key's proof, or the owner's token).
    if (path === "/v1/device/sshkey") {
      if (blocked(clientKeyOf(req))) return json(res, 429, { error: "rate limited" });
      return void readJsonBody(req).then(async (body) => {
        // GET carries no body: the device id rides the query, its secret a header
        // (never a query string — those end up in proxy logs).
        const q = new URL(req.url ?? "/", "http://x").searchParams;
        const headerSecret = req.headers["x-herdgate-secret"];
        const deviceId = typeof body?.device === "string" ? body.device : q.get("device") ?? "";
        const deviceSecret = typeof body?.deviceSecret === "string" ? body.deviceSecret : typeof headerSecret === "string" ? headerSecret : "";
        const device = await deviceByRequest(req, res, deviceId, deviceSecret, path);
        if (!device) return;
        if (req.method === "GET") {
          return json(res, 200, {
            keys: (device.sshKeys ?? []).map((k) => ({ algo: k.algo, fp: sshKeyFingerprint(k.b64), comment: k.comment ?? "", at: k.at, b64: k.b64 })),
          });
        }
        if (req.method === "DELETE") {
          const b64 = typeof body?.b64 === "string" ? body.b64 : "";
          if (!b64) return json(res, 400, { error: "b64 required" });
          const removed = state.removeDeviceSshKey(device.id, b64);
          if (removed) sshd?.revoke(device.id, sshKeyFingerprint(b64));
          return json(res, removed ? 200 : 404, { ok: removed });
        }
        if (req.method !== "POST") return json(res, 405, { error: "method not allowed" });
        const parsed = parseAuthorizedKey(typeof body?.pubkey === "string" ? body.pubkey : "");
        if (!parsed) return json(res, 400, { error: "bad pubkey (want an authorized_keys line: <algo> <base64> [comment])" });
        const added = state.addDeviceSshKey(device.id, parsed.algo, parsed.b64, parsed.comment);
        if (!added && !(state.deviceById(device.id)?.sshKeys ?? []).some((k) => k.algo === parsed.algo && k.b64 === parsed.b64)) {
          return json(res, 422, { error: "too many keys (max 5)" });
        }
        return json(res, 200, { ok: true, fp: sshKeyFingerprint(parsed.b64) });
      });
    }

    // ---- The owner's admin page (src/web/admin.*): one aggregate, the event tail, and the
    // lifecycle actions nothing else had — rename, remove a room, withdraw an act grant. ----
    if (path === "/v1/admin/overview") {
      if (blocked(clientKeyOf(req))) return json(res, 429, { error: "rate limited" });
      if (req.method !== "GET") return json(res, 405, { error: "method not allowed" });
      const account = accountByAuth(req);
      if (!account) return json(res, 401, { error: "account token required" });
      return json(res, 200, overview(account));
    }
    if (path === "/v1/admin/events") {
      if (blocked(clientKeyOf(req))) return json(res, 429, { error: "rate limited" });
      if (req.method !== "GET") return json(res, 405, { error: "method not allowed" });
      if (!accountByAuth(req)) return json(res, 401, { error: "account token required" });
      const after = new URL(req.url ?? "/", "http://x").searchParams.get("after");
      const items = events.since(after === null ? undefined : Number(after));
      return json(res, 200, { items, latest: items.length ? items[items.length - 1].seq : Number(after) || 0, capped: events.cap });
    }

    /** The four checks every owner write starts with; `null` once the answer is sent. */
    const ownerWrite = (method: string = "POST"): Account | null => {
      if (blocked(clientKeyOf(req))) {
        json(res, 429, { error: "rate limited" });
        return null;
      }
      if (req.method !== method) {
        json(res, 405, { error: "method not allowed" });
        return null;
      }
      const account = accountByAuth(req);
      if (!account) {
        json(res, 401, { error: "account token required" });
        return null;
      }
      return account;
    };
    const roomOf = (body: Record<string, unknown> | null, account: Account): RoomRecord | null => {
      const id = typeof body?.room === "string" ? body.room : "";
      const room = id ? state.rooms.find((r) => r.id === id) : null;
      return room && room.accountId === account.id ? room : null;
    };
    const deviceOf = (body: Record<string, unknown> | null, account: Account): DeviceRecord | null => {
      const id = typeof body?.device === "string" ? body.device : "";
      const device = id ? state.deviceById(id) : null;
      return device && device.accountId === account.id ? device : null;
    };

    if (path === "/v1/admin/push-test") {
      const account = ownerWrite();
      if (!account) return;
      return void readJsonBody(req).then(async (body) => {
        const device = deviceOf(body, account);
        if (!device) return json(res, 404, { error: "no such device" });
        const wake = wakeFor(device.id, { kind: "activity" });
        if (!wake) return json(res, 409, { ok: false, error: cfg.push ? "device has no push subscription" : "push is not configured on this gate" });
        log(`push: test wake to ${device.id} by ${account.name}`);
        try {
          await sendWake(wake);
          return json(res, 200, { ok: true });
        } catch (e) {
          return json(res, 502, { ok: false, error: e instanceof Error ? e.message : String(e) });
        }
      });
    }
    if (path === "/v1/agent/deny") {
      const account = ownerWrite();
      if (!account) return;
      return void readJsonBody(req).then((body) => {
        const code = typeof body?.code === "string" ? body.code.trim().toUpperCase() : "";
        if (!code || !codes.deny(code)) return json(res, 404, { error: "no such pending code" });
        log(`pairing code ${code} denied by ${account.name}`);
        return json(res, 200, { ok: true });
      });
    }
    if (path === "/v1/room/rename") {
      const account = ownerWrite();
      if (!account) return;
      return void readJsonBody(req).then((body) => {
        const room = roomOf(body, account);
        if (!room) return json(res, 404, { error: "no such room" });
        if (!state.setRoomName(room.id, body?.name)) return json(res, 400, { error: "name must be 1-64 characters without control characters" });
        log(`room ${room.id} renamed to "${room.name}" by ${account.name}`);
        pushRoster(account.id);
        return json(res, 200, { ok: true, name: room.name });
      });
    }
    if (path === "/v1/room/remove") {
      const account = ownerWrite();
      if (!account) return;
      return void readJsonBody(req).then((body) => {
        const room = roomOf(body, account);
        if (!room) return json(res, 404, { error: "no such room" });
        const gone = state.removeRoom(room.id)!;
        for (const d of gone.devices) {
          deviceSeen.delete(d.id);
          kickDevice(d.id, 4001, "revoked");
        }
        const agent = agentByRoom.get(room.id);
        if (agent) {
          agentByRoom.delete(room.id);
          cancelPairs(agent.ws, "host", "room removed");
          // The exact pair the agent treats as "unpaired": it stops redialing (F3b).
          try { agent.ws.close(4001, "unknown room token"); } catch { /* already gone */ }
        }
        streams.delete(room.id);
        // Offers to join this room die with it (G2-3): the browsers are told and let go.
        for (const o of [...pairOffers.values()]) {
          if (o.room.id !== room.id) continue;
          endOffer(o);
          log(`pair offer ${o.id} cancelled (room removed)`);
          denyProposer(o, "no such room");
        }
        log(`room ${room.id} (${gone.room.name}) removed by ${account.name} with ${gone.devices.length} device(s)`);
        pushRoster(account.id);
        return json(res, 200, { ok: true, devicesRemoved: gone.devices.length });
      });
    }
    if (path === "/v1/device/rename") {
      const account = ownerWrite();
      if (!account) return;
      return void readJsonBody(req).then((body) => {
        const device = deviceOf(body, account);
        if (!device) return json(res, 404, { error: "no such device" });
        if (!state.setDeviceName(device.id, body?.name)) return json(res, 400, { error: "name must be 1-64 characters without control characters" });
        log(`device ${device.id} renamed to "${device.name}" by ${account.name}`);
        return json(res, 200, { ok: true, name: device.name });
      });
    }
    if (path === "/v1/device/scope") {
      const account = ownerWrite();
      if (!account) return;
      return void readJsonBody(req).then((body) => {
        const device = deviceOf(body, account);
        if (!device) return json(res, 404, { error: "no such device" });
        if (body?.scope === "act") return json(res, 422, { error: "act is granted by the host at pairing; the gate only withdraws it" });
        if (body?.scope !== "read") return json(res, 400, { error: "scope must be read" });
        if (device.scope !== "read") {
          state.setDeviceScope(device.id, "read");
          // Live legs authenticated as act must not carry on: they re-attach with the new scope.
          kickDevice(device.id, 4003, "scope changed");
          pushRoomUpdate(device.roomId);
          log(`device ${device.id} (${device.name}) withdrawn to read by ${account.name}`);
        }
        return json(res, 200, { ok: true, scope: device.scope });
      });
    }
    // G2: forget one of a device's sign-in keys. The device's password and its other keys stay.
    // A device with no password and this one key would be shut out of its own record: that is
    // what revoking is for, and the answer says so (409).
    if (path === "/v1/device/signkey") {
      const account = ownerWrite("DELETE");
      if (!account) return;
      return void readJsonBody(req).then((body) => {
        const device = deviceOf(body, account);
        if (!device) return json(res, 404, { error: "no such device" });
        const kid = typeof body?.kid === "string" ? body.kid : "";
        if (!state.deviceSignKey(device.id, kid)) return json(res, 404, { error: "no such device key" });
        if (!device.secretHash && (device.signKeys?.length ?? 0) <= 1) return json(res, 409, { error: "last credential: revoke the device instead" });
        if (!state.removeDeviceSignKey(device.id, kid)) return json(res, 404, { error: "no such device key" });
        log(`device ${device.id} removed key ${kid} by ${account.name}`);
        return json(res, 200, { ok: true, signKeys: signKeyViews(state.deviceById(device.id)) });
      });
    }

    // The PWA, same-origin with the WS legs. Only GET/HEAD, and only after the API
    // routes above, so `/v1/*` can never be shadowed by a file.
    if ((req.method === "GET" || req.method === "HEAD") && cfg.webRoot) {
      return void serveStatic(res, cfg.webRoot, path, { aliases: ADMIN_ALIASES });
    }

    res.writeHead(404);
    return res.end("not found");
  });

  server.on("upgrade", (req, socket, head) => {
    if (!hostOk(req)) {
      socket.write("HTTP/1.1 421 Misdirected Request\r\n\r\n");
      return socket.destroy();
    }
    let path: string;
    try { path = new URL(req.url ?? "/", "http://x").pathname; }
    catch { socket.end("HTTP/1.1 400 Bad Request\r\n\r\n"); return; }
    if (path === "/v1/agent/ws") return upgrade(req, socket, head, "agent");
    if (path === "/v1/device/ws") return upgrade(req, socket, head, "device");
    if (path === "/v1/bridge/ws") return upgrade(req, socket, head, "bridge");
    if (path === "/v1/ssh/ws") return upgrade(req, socket, head, "ssh-ws");
    socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
    socket.destroy();
  });

  return new Promise((resolve) => {
    server.listen(cfg.port ?? 0, cfg.bind ?? "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;

      // The SSH leg shares this process (state + device sockets). `ssh` unset
      // disables it; port 0 gives an ephemeral listener.
      // The cloud resolves only once the leg is up or has failed, so callers see the truth.
      const sshPromise: Promise<SshHandle | null> = cfg.ssh
        ? startSshd({
            config: { ...cfg.ssh, stallMs: cfg.ssh.stallMs ?? stallMs },
            state,
            log,
            sendAsDevice: (deviceId, payload) => {
              const dev = state.deviceById(deviceId);
              if (!dev) return false;
              const agent = agentByRoom.get(dev.roomId);
              if (!agent) return false;
              // #06: on a binary socket an `ssh.data` goes as `[len][header][bytes]` — the sshd hands the
              // raw Buffer (`bytes`), the base64 is never made. A text socket takes the same frame as
              // `b64` (the bytes are decoded once, here).
              if (payload.op === "ssh.data") {
                const bytes = sshDataBytes(payload);
                if (bytes && agent.binary) {
                  const frame = encodeAgentBinary(binaryFrameHeader(deviceId, payload), bytes);
                  if (frame) {
                    sendText(agent.ws, frame);
                    return true;
                  }
                }
                if (bytes) payload = { ...payload, bytes: undefined, b64: bytes.toString("base64") };
              }
              send(agent.ws, { t: "frame", device: deviceId, payload });
              return true;
            },
            deviceOnline: (deviceId) => [...deviceConns].some((c) => c.device?.id === deviceId),
            onPresence: (deviceId, online) => {
              const had = sshLive.has(deviceId);
              if (online) sshLive.add(deviceId);
              else sshLive.delete(deviceId);
              if (had !== online) {
                const roomId = state.deviceById(deviceId)?.roomId;
                if (roomId) pushRoomUpdate(roomId);
              }
            },
            onSeen: (deviceId) => markSeen(deviceId, "ssh"),
          }).catch((e) => {
            log(`ssh: failed to start (${e instanceof Error ? e.message : String(e)})`);
            return null;
          })
        : Promise.resolve(null);

      // Resolve the Cloud only once the sshd has bound (or cleanly failed):
      // a caller reading cloud.ssh?.port right after `await startCloud` used to
      // race the bind, fall back to port 22 in ssh2's defaults, and flake with
      // ECONNREFUSED under load (ssh.test.ts publickey, seen ~1/3 full runs).
      sshPromise.then((h) => {
        sshd = h;
        resolve({
        server,
        port,
          get ssh() {
            return sshd;
          },
          close: async () => {
            for (const ws of wss.clients) ws.terminate();
            await Promise.all([sshd?.close(), new Promise<void>((done) => server.close(() => done()))]);
          },
        });
      });
    });
  });
}

/** Silence the unused-import lint for Envelope (kept for API surface clarity). */
export type { Envelope };
