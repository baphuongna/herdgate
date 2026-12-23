/**
 * What the gate's parts share (architecture review ticket 02): the tables and the resolved tunables, made once
 * by `createCloudContext` and handed to every part as `ctx`. A part that needs another part's function reads it
 * off `ctx` at call time - the parts are attached to the context by `startCloud` before anything can call them.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket } from "ws";
import { type SshStreamLimits, SSH_STREAM_LIMITS, type Scope } from "../protocol/index.ts";
import { EventRing } from "./events.ts";
import { type Hold } from "./hold.ts";
import { type Http } from "./http.ts";
import { ChallengeStore, type SignPub } from "./keys.ts";
import { type AgentLeg } from "./legs/agent.ts";
import { type BridgeLeg } from "./legs/bridge.ts";
import { type DeviceLeg } from "./legs/device.ts";
import { type SshWsLeg } from "./legs/ssh-ws.ts";
import { VirtualSshSocket } from "./legs/virtual-socket.ts";
import { type Limits } from "./limits.ts";
import { type PairHost } from "./pair-host.ts";
import { type PairOffers } from "./pair-offers.ts";
import { AgentCodes } from "./pairing.ts";
import { type Refusals } from "./refusals.ts";
import { type SshHandle } from "./sshd.ts";
import { State, type RoomRecord, type DeviceRecord, type Account } from "./stores.ts";
import { type Streams } from "./streams.ts";
import { type Views } from "./views.ts";
import { type Ws } from "./ws.ts";
import type { CloudConfig } from "./gateway.ts";
import { resolveTunables, type CloudTunables } from "./tunables.ts";

export interface AgentConn {
  ws: WebSocket;
  room: RoomRecord;
  /** Both hellos said `binary: true`: `ssh.data` rides binary frames in both directions (gate-data-plane #06). */
  binary: boolean;
}

export interface DeviceConn {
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

/** The gate's own build id (npm package version) — served on /healthz so a PWA can
 *  detect that the bundle it is running is older than the gate and offer a reload. */
export const BUILD_ID: string = (() => {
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

/** Log lines kept for the owner's event tail. Bounded; the journal stays the record of truth. */
export const EVENT_RING = 300;

export interface StreamMsg {
  seq: number;
  msg: Record<string, unknown>;
  bytes: number;
  at: number;
  device?: string;
}

export interface RoomStream {
  gen: string;
  seq: number;
  buf: StreamMsg[];
  bytes: number;
  /** Everything at or below this was evicted: resuming from earlier = gap. */
  evictedUpTo: number;
}

export interface Held {
  items: (string | Buffer)[];
  bytes: number;
  lastAmount: number;
  silentSince: number;
  timer: NodeJS.Timeout | null;
  /** Sockets this hold paused (device and tunnel sockets of the room); resumed on release. */
  paused: WebSocket[];
}

// ---- pairing by phone (G2-3; contract §3b third hello, §3d) ----
// A browser that has never paired proves a key it has just made (a third hello: kid + pub, then a
// proof by that very key) and proposes to join a room. An `act` device of that room reads the code
// off the browser's screen, types it, and approves with one of its own registered keys. The
// proposer's socket is never a device connection: it has no account, and `pushRoster` reads
// `account.id` off every element of `deviceConns`.
export interface ProposerConn {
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

export interface PairOffer {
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

// ---- SSH bridges: a reachable front door for the SSH leg --------------------
// A bridge runs on any host with an open port (e.g. a tiny VPS), dials the cloud
// over wss (outbound only) and pipes raw SSH bytes both ways. Device auth, scopes
// and the read-only allowlist all live in the sshd behind the gate — the bridge
// carries no secrets, so the account token (owner-level) is its credential.
export interface BridgeConn {
  ws: WebSocket;
  account: Account;
  /** What phones should dial ({host, port}); when set, the device hello prefers it. */
  advertise: { host: string; port: number } | null;
}

export const FAILS_MAX = 4_096;
// Per-client pairing-code mint rate (audit pairing:unbounded-code-mint).
export const MINT_PER_KEY = 10;
export const MINT_WINDOW_MS = 10 * 60_000;
// The budget map itself must stay bounded too (audit
// gateway:mint-budget-map-unbounded): per-connection keys behind a
// same-host proxy must not accumulate forever.
export const MINTS_MAX = 4_096;
// Polls of a pairing code that does not exist. Counted, never struck (G10): a strike blocks the key on
// every leg for 60 s, so a mistyped code would cost an operator his publish socket and his SSH. The
// ceiling is generous because a legitimate poller asks about a code that does exist.
export const UNKNOWN_CODE_PER_KEY = 30;
export const UNKNOWN_CODE_WINDOW_MS = 10 * 60_000;
export const UNKNOWN_CODES_MAX = 4_096;

/** What the parts share first: the caller's config, the resolved tunables, and the tables. */
export interface CloudBase {
  cfg: CloudConfig;
  tunables: CloudTunables;
  events: EventRing;
  streamLimits: SshStreamLimits;
  startedAt: number;
  log: (line: string) => void;
  state: State;
  codes: AgentCodes;
  sshd: SshHandle | null;
  sshTunnelSockets: Map<WebSocket, VirtualSshSocket>;
  agentByRoom: Map<string, AgentConn>;
  deviceConns: Set<DeviceConn>;
  sshLive: Set<string>;
  deviceSeen: Map<string, { at: number; leg: "web" | "ssh"; }>;
  pendingPairs: Map<string, { host: WebSocket; owner: WebSocket; finish: (ok: boolean, reason?: string) => void; }>;
  proposers: Map<WebSocket, ProposerConn>;
  pairOffers: Map<string, PairOffer>;
  proposals: Map<string, { n: number; until: number; at: number; }>;
  bridges: Set<BridgeConn>;
  streams: Map<string, RoomStream>;
  pendingWakes: Set<string>;
  fails: Map<string, { n: number; until: number; at: number; }>;
  challenges: ChallengeStore;
  mints: Map<string, { n: number; until: number; at: number; }>;
  /** Unknown pairing-code polls per key, `mints`' shape and ceiling (G10). */
  unknownCodes: Map<string, { n: number; until: number; at: number; }>;
  stallMs: number;
  pauseBytes: number;
  resumeBytes: number;
  heldMaxBytes: number;
  held: Map<WebSocket, Held>;
  sshTunnels: Map<string, number>;
  SSH_TUNNELS_PER_KEY: number;
  SSH_TUNNELS_TOTAL: number;
}

/** The context: the tables, and every part's functions. */
export type CloudContext = CloudBase & Refusals & Limits & Hold & Streams & Views & PairHost & PairOffers & Ws & Http & AgentLeg & BridgeLeg & SshWsLeg & DeviceLeg;
/** The tables and the resolved tunables. `cfg` is the caller's; the tunables are resolved here, once. */
export function createCloudContext(cfg: CloudConfig): CloudBase {
  const tunables = resolveTunables(cfg);
  const events = new EventRing(EVENT_RING);
  const streamLimits: SshStreamLimits = { ...SSH_STREAM_LIMITS, ...cfg.sshStreamLimits };
  const startedAt = Date.now();
  const log = (line: string): void => {
    cfg.log?.(line);
    events.push(line);
  };
  log(`gate started (v${BUILD_ID || "?"})`);
  const state = new State(cfg.accounts, cfg.statePath);
  const codes = new AgentCodes(Date.now, cfg.publicUrl ?? null, tunables.maxPendingCodes, tunables.pendingCodesPerKey);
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
  for (const d of state.devices) {
    if (d.seen && (d.seen.leg === "web" || d.seen.leg === "ssh") && Number.isFinite(Date.parse(d.seen.at))) {
      deviceSeen.set(d.id, { at: Date.parse(d.seen.at), leg: d.seen.leg });
    }
  }
  const pendingPairs = new Map<string, { host: WebSocket; owner: WebSocket; finish: (ok: boolean, reason?: string) => void }>();
  /** Third-hello sockets, proving or proved: never in `deviceConns`. */
  const proposers = new Map<WebSocket, ProposerConn>();
  /** Open offers by id; RAM only. */
  const pairOffers = new Map<string, PairOffer>();
  /** Proposals per key per window, shaped like `mints` and bounded the same way. */
  const proposals = new Map<string, { n: number; until: number; at: number }>();
  const bridges = new Set<BridgeConn>();
  const streams = new Map<string, RoomStream>();
  const pendingWakes = new Set<string>();

  // ---- rate limiting: failed hellos per client ----
  // The key is the client address, with two guards against a shared-address
  // collapse (audit gateway:shared-address-ip-controls): loopback connections
  // (a same-host proxy like cloudflared) always get a per-connection key, and a
  // trusted-proxy header restores real per-client keys behind an edge.
  const fails = new Map<string, { n: number; until: number; at: number }>();

  // Pending device-key challenges (G2): RAM only, one use, short-lived (keys.ts). Both legs share
  // the store, but a challenge is bound to its channel: one asked for over HTTP cannot finish a
  // websocket hello, nor the reverse.
  const challenges = new ChallengeStore(tunables.keyChallengeTtlMs);
  const mints = new Map<string, { n: number; until: number; at: number }>();
  const unknownCodes = new Map<string, { n: number; until: number; at: number }>();

  // ---- held sinks (gate-data-plane #04) ----
  // A socket whose buffer would pass SEND_PAUSE_BYTES gets no terminate. What it is owed waits here,
  // in order; the sources feeding an agent socket are paused while it is held and resumed when its
  // buffer is under SEND_RESUME_BYTES. A sink that makes no progress for `stallMs` — or one whose
  // held sends pass HELD_MAX_BYTES — is closed 1013 `stalled`: that socket, never the publisher's
  // because a phone stalled, and never a phone because the publisher did. Before this the gate
  // terminated on the mark, and a 1 MiB mark sat under the SSH window it was holding for the device.
  const stallMs = tunables.stallMs;
  const pauseBytes = tunables.sendPauseBytes;
  const resumeBytes = Math.max(1, Math.floor(pauseBytes / 4));
  const heldMaxBytes = tunables.heldMaxBytes;
  const held = new Map<WebSocket, Held>();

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
  const SSH_TUNNELS_PER_KEY = Math.max(1, Math.min(1_024, tunables.sshTunnelLimits.perKey));
  const SSH_TUNNELS_TOTAL = Math.max(1, Math.min(1_024, tunables.sshTunnelLimits.total));

  return {
    cfg,
    tunables,
    events,
    streamLimits,
    startedAt,
    log,
    state,
    codes,
    sshTunnelSockets,
    agentByRoom,
    deviceConns,
    sshLive,
    deviceSeen,
    pendingPairs,
    proposers,
    pairOffers,
    proposals,
    bridges,
    streams,
    pendingWakes,
    fails,
    challenges,
    mints,
    unknownCodes,
    stallMs,
    pauseBytes,
    resumeBytes,
    heldMaxBytes,
    held,
    sshTunnels,
    SSH_TUNNELS_PER_KEY,
    SSH_TUNNELS_TOTAL,
    sshd: null,
  };
}
