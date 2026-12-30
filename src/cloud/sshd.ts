// FROZEN after 0.24.17: reference only, excluded from local releases. See docs/frozen/STATUS.md.
/**
 * The SSH leg: phones reach the host's herdr-core through herdgate.
 *
 *   phone (Herdr app "add machine") ──SSH──▶ herdgate sshd ──agent WS──▶ host bridge ──spawn──▶ hc connect
 *
 * What this module owns:
 *   - the SSH listener (ssh2): authenticates a PAIRED DEVICE (username = device id,
 *     password = the device secret `pair.granted` issued once), never an account token;
 *   - one SSH exec session ⇒ one bridge channel: bytes from the phone go to the host as
 *     opaque `ssh.*` frames (the cloud never inspects them — the host's bridge decides
 *     what a `read` device may do);
 *   - its own per-IP auth-failure strikes, host key minted once and persisted 0600.
 *
 * What it deliberately does NOT do: no shell, no sftp, no port forwarding, no agent
 * forwarding. Only `exec` — the phone speaks the herdr-core API over stdin/stdout
 * (`ssh <host> hc connect`), and that channel is relayed byte by byte.
 */

import { createHash, createPublicKey, verify as cryptoVerify, type KeyObject } from "node:crypto";
import { SSH_DATA_B64_MAX, SSH_DATA_BYTES_MAX, STALL_MS, checkPayload, sshDataBytes } from "../protocol/index.ts";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer as tcpServer, type Socket } from "node:net";
import { dirname } from "node:path";
import type { Duplex } from "node:stream";
import ssh2Pkg from "ssh2";
import { type State } from "./stores.ts";
import { pruneBudget, randomToken } from "./util.ts";

const { Server } = ssh2Pkg;
const utils = (ssh2Pkg as unknown as {
  utils?: {
    generateKeyPairSync?(type: string): { private: string; public: string };
    parseKey(key: string): unknown;
  };
}).utils;

const MAX_CHANNELS_PER_DEVICE = 3;

/**
 * What the gate will hold for one device that stopped reading before it closes that channel
 * instead. The window of an ssh2 peer (2 MiB) and the gate's write buffer for it (2 MiB) fill
 * before the host is asked to hold; a host that honors the hold stops within one round trip.
 * A host that predates or ignores it keeps the stream coming — this cap turns that into a
 * closed channel (exit 111, "too slow") rather than a gate growing with every image.
 */
/** How much of one channel's data the gate holds for a device that stopped reading before it closes
 *  that channel. It cannot sit under the host's burst budget (`RATE_SSH_BURST_BYTES`, 64 MiB): the
 *  host may lawfully put a whole burst on the wire before `ssh.flow paused` reaches it, and a paused
 *  device leaves all of it in this channel's write queue. Measured 2026-12-20: with a 4 MiB limit a
 *  12 MiB stream through a 2 s pause was cut at 6.06 MiB on both roads. The deadline for a device
 *  that never comes back is `stallMs` (gate-data-plane #04), not this number. */
export const SSH_FLOW_BACKLOG_LIMIT = 64 * 1024 * 1024;
const AUTH_STRIKES = 5;
const AUTH_BLOCK_MS = 60_000;

/** The algos herdgate authorizes for device keys. */
const SSH_KEY_ALGOS = new Set(["ssh-ed25519", "ssh-rsa", "ecdsa-sha2-nistp256", "ecdsa-sha2-nistp384", "ecdsa-sha2-nistp521"]);

/** Fingerprint of an SSH public key blob, OpenSSH style (`SHA256:…`, no padding). */
export function sshKeyFingerprint(b64: string): string {
  return "SHA256:" + createHash("sha256").update(Buffer.from(b64, "base64")).digest("base64").replace(/=+$/, "");
}

/** Parse a `authorized_keys`-style line → { algo, b64, comment } | null. */
export function parseAuthorizedKey(line: string): { algo: string; b64: string; comment?: string } | null {
  const parts = line.trim().split(/\s+/);
  if (parts.length < 2) return null;
  const [algo, b64, ...rest] = parts;
  if (!SSH_KEY_ALGOS.has(algo) || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
  let blob: Buffer;
  try {
    blob = Buffer.from(b64, "base64");
  } catch {
    return null;
  }
  // The blob must open with its own algo name (SSH wire format's first string).
  if (blob.length < 8 || blob.readUInt32BE(0) !== algo.length || blob.subarray(4, 4 + algo.length).toString() !== algo) return null;
  return { algo, b64, comment: rest.join(" ").slice(0, 200) || undefined };
}

/** SSH wire pubkey blob → a node KeyObject for verification; null when unparsable. */
function sshPubKeyToKeyObject(algo: string, data: Buffer): KeyObject | null {
  let off = 0;
  const rstr = (): Buffer | null => {
    if (off + 4 > data.length) return null;
    const len = data.readUInt32BE(off);
    off += 4;
    if (off + len > data.length) return null;
    const b = data.subarray(off, off + len);
    off += len;
    return b;
  };
  const mpintB64url = (b: Buffer): string => (b[0] === 0 ? b.subarray(1) : b).toString("base64url");
  try {
    if (algo === "ssh-ed25519") {
      rstr(); // the algo string, redundant with the wire-level algorithm name
      const raw = rstr();
      if (!raw || raw.length !== 32) return null;
      return createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: raw.toString("base64url") }, format: "jwk" });
    }
    if (algo === "ssh-rsa") {
      rstr(); // the algo string
      const e = rstr();
      const n = rstr();
      if (!e || !n) return null;
      return createPublicKey({ key: { kty: "RSA", e: mpintB64url(e), n: mpintB64url(n) }, format: "jwk" });
    }
    const m = algo.match(/^ecdsa-sha2-nistp(256|384|521)$/);
    if (m) {
      rstr(); // the algo string
      rstr(); // the curve name, redundant with the algo
      const point = rstr();
      if (!point || point[0] !== 4) return null;
      const byteLen = { "256": 32, "384": 48, "521": 66 }[m[1] as "256" | "384" | "521"];
      if (point.length !== 1 + 2 * byteLen) return null;
      return createPublicKey({
        key: { kty: "EC", crv: `P-${m[1]}`, x: point.subarray(1, 1 + byteLen).toString("base64url"), y: point.subarray(1 + byteLen).toString("base64url") },
        format: "jwk",
      });
    }
  } catch {
    return null;
  }
  return null;
}

export interface SshConfig {
  port?: number;
  bind?: string;
  /** Where the host key lives; `dirname(statePath)` by default. Ephemeral if absent. */
  keyPath?: string;
  /** Deadline from transport accept through successful SSH user authentication. */
  authTimeoutMs?: number;
  /** How long a strike blocks a key, in ms. Default `AUTH_BLOCK_MS` (60 s); a test seam only. */
  authBlockMs?: number;
  /** Test seam: the host key generator. Default: ssh2's ed25519 pair. */
  mintKey?: () => { private: string; public: string };
  /** How long a held channel — the device stopped reading, the host is holding — may make no progress
   *  before that one channel is closed with the reason (gate-data-plane #04). Default 30 s. */
  stallMs?: number;
}

export interface SshDeps {
  config: SshConfig;
  state: State;
  log: (line: string) => void;
  /**
   * Gateway: deliver an opaque payload to the device's ROOM AGENT, addressed from the
   * device (that is the channel the host bridge reads). False when the host is offline.
   */
  sendAsDevice(deviceId: string, payload: Record<string, unknown>): boolean;
  /** Gateway: is that device's socket open right now? */
  deviceOnline(deviceId: string): boolean;
  /** Gateway: an ssh connection authenticated (or the last one closed) for this
   *  device — the roster counts the ssh leg as device liveness too. */
  onPresence?: (deviceId: string, online: boolean) => void;
  /** Gateway: a successful authentication JUST happened — the device was seen
   *  on the ssh leg. Short-lived clients (the mobile native app) re-authenticate
   *  per 1–2s burst, so "seen" is its own signal, refreshed every burst; fired
   *  once per connection, after signature/secret verification (PK_OK probes do
   *  not count — a probe proves nothing). */
  onSeen?: (deviceId: string) => void;
}

export interface SshHandle {
  port: number | null;
  bind: string | null;
  hostKeyFingerprint: string | null;
  /**
   * Feed a virtual (non-TCP) socket into the SSH server — how the bridge leg
   * (`/v1/bridge/ws`) delivers a phone's raw SSH bytes. Auth, strikes and the
   * read-only allowlist apply unchanged; `socket.remoteAddress` is the strike key.
   */
  inject(socket: Duplex & { remoteAddress?: string }): void;
  /** Disconnect a revoked device, or just sessions authenticated with a removed key. */
  revoke(deviceId: string, fingerprint?: string): void;
  close(): Promise<void>;
  /** Gateway calls this when a HOST sends an `ssh.*` frame to a device. */
  onHostFrame(deviceId: string, payload: Record<string, unknown>): boolean;
  /** The device an injected transport authenticated as (null before auth or for a stranger). */
  deviceOf(socket: Duplex): string | null;
  /** The sshd's blocks right now (G1), for the owner's page. */
  blockedKeys(): { key: string; until: number; leftMs: number }[];
  /** Lift one of them. */
  unblock(key: string): boolean;
}

interface ChannelStream {
  write(chunk: Buffer): boolean;
  end(chunk?: Buffer): void;
  exit(code: number): void;
  stderr: { write(chunk: Buffer): boolean };
  /** A duplex (ssh2's channel): `drain` when the write buffer fell back under its mark, and how much it holds. */
  on?(event: "drain", listener: () => void): unknown;
  readonly writableLength?: number;
}

interface Channel {
  deviceId: string;
  ch: string;
  stream: ChannelStream | null;
  /** The phone keeps sending after we asked the host to stop; drop until CLOSE arrives. */
  closing: boolean;
  /** The no-progress watch while the device is holding this channel (see `holdChannel`). */
  stallTimer?: NodeJS.Timeout;
  /** The gate asked the host to hold this channel (`ssh.flow paused`): the device's window is shut. */
  flowPaused?: boolean;
}

export async function startSshd(deps: SshDeps): Promise<SshHandle | null> {
  // Enabled/disabled is the gateway's decision (`ssh` unset ⇒ no leg). Port 0 is a
  // legitimate ephemeral listener (tests), not "off".
  const port = deps.config.port ?? 2222;
  const bind = deps.config.bind ?? "127.0.0.1";

  const hostKey = loadOrMintHostKey(deps);
  const channels = new Map<string, Channel>(); // `${deviceId}:${ch}` → channel
  const strikes = new Map<string, { n: number; until: number; at: number }>();
  // Bounded like the gateway's failed-hello map (audit
  // sshd:auth-strike-map-unbounded): WSS tunnels each authenticate under a
  // per-connection key, so failed-auth churn must not accumulate forever.
  const STRIKES_MAX = 4_096;

  const ipOf = (ctx: { ip?: string }): string => ctx.ip ?? "?";
  const blocked = (ip: string): boolean => {
    const f = strikes.get(ip);
    return Boolean(f && f.until > Date.now());
  };
  /** The sshd's blocks, for the owner's page and for an unblock (G1). */
  const blockedKeys = (): { key: string; until: number; leftMs: number }[] => {
    const now = Date.now();
    const out: { key: string; until: number; leftMs: number }[] = [];
    for (const [key, f] of strikes) if (f.until > now) out.push({ key, until: f.until, leftMs: f.until - now });
    return out.sort((a, b) => b.leftMs - a.leftMs);
  };
  const unblock = (key: string): boolean => {
    const had = strikes.delete(key);
    if (had) deps.log(`ssh: unblocked ${key}`);
    return had;
  };
  // How long a block lasts; a test seam only (60 s in production, `sshd.ts` AUTH_BLOCK_MS).
  const blockMs = deps.config.authBlockMs ?? AUTH_BLOCK_MS;
  // A failure that named a device is that device's, not the address's (G1): after 2026-12-22 a wrong
  // password for one device no longer takes SSH away from every other device behind the same NAT.
  const blockerOf = (deviceId: string | null, ip: string): string => (deviceId ? `${deviceId}@${ip}` : ip);
  const strike = (key: string): void => {
    pruneBudget(strikes, STRIKES_MAX, Math.max(blockMs, AUTH_BLOCK_MS));
    const f = strikes.get(key) ?? { n: 0, until: 0, at: Date.now() };
    f.n += 1;
    f.at = Date.now();
    if (f.n >= AUTH_STRIKES) {
      f.until = Date.now() + blockMs;
      f.n = 0;
      deps.log(`ssh: ${key} blocked for ${Math.round(blockMs / 1000)}s after repeated failures`);
    }
    strikes.set(key, f);
  };

  type Transport = Duplex & { remoteAddress?: string };
  interface Peer {
    socket: Transport;
    ip: string;
    deadline: NodeJS.Timeout | null;
    deviceId?: string;
    fingerprint?: string;
    /** Auth succeeded and this peer is counted in sshPresence — close must decrement. */
    counted?: boolean;
  }
  const peers = new Map<Transport, Peer>();
  // Authenticated-connection refcount per device: presence is ">=1 live ssh
  // connection", so several concurrent sessions (or a reconnect overlap)
  // stay online until the LAST one closes. The roster used to count only the
  // PWA websocket leg — ssh-only devices (the machine lane) never showed live
  // (caught live 2026-11-23: an operator read 0/6 as "laptop disconnected").
  const sshPresence = new Map<string, number>();
  const bumpPresence = (deviceId: string, delta: number): void => {
    const n = (sshPresence.get(deviceId) ?? 0) + delta;
    const was = sshPresence.has(deviceId);
    if (n <= 0) sshPresence.delete(deviceId);
    else sshPresence.set(deviceId, n);
    const now = sshPresence.has(deviceId);
    if (was !== now) deps.onPresence?.(deviceId, now);
  };
  const authTimeoutMs = deps.config.authTimeoutMs ?? 12_000;

  const channelKey = (deviceId: string, ch: string): string => `${deviceId}:${ch}`;
  const deviceChannels = (deviceId: string): Channel[] => [...channels.values()].filter((c) => c.deviceId === deviceId);

  /** To the HOST, addressed as the device (the bridge on the host consumes these). */
  const toHost = (deviceId: string, payload: Record<string, unknown>): boolean => deps.sendAsDevice(deviceId, payload);

  const server = new Server({ hostKeys: [hostKey.private], ...(process.env.HERDGATE_SSH_AUTH_DEBUG === "1" ? { debug: (msg: string) => console.error(`ssh2: ${msg}`) } : {}) }, (client, info) => {
    // ssh2's server-side Client stores the socket supplied to injectSocket as
    // _sock (1.17). Do not authorize a connection if that transport is unknown.
    const socket = (client as unknown as { _sock?: Transport })._sock;
    const peer = socket && peers.get(socket);
    client.on("error", () => socket?.destroy());
    if (!peer) { client.end(); return; }
    const ip = info?.ip ?? "?";
    // What the device and the gate agreed to compress — ssh2 says it at every key exchange. SSH takes the first
    // algorithm of the *device's* own list that the gate also offers: `none` for every default OpenSSH and ssh2
    // client, `zlib@openssh.com` for `ssh -C`. The gate offers both (ssh2's default list); this line is written
    // only when something is compressed, so whether Herdr Mobile asks is read off its next connection
    // (gate-data-plane #11, test/tunnel-compression.test.ts).
    client.on("handshake", (negotiated) => {
      const cs = negotiated?.cs?.compress ?? "?";
      const sc = negotiated?.sc?.compress ?? "?";
      if (cs !== "none" || sc !== "none") deps.log(`ssh: compression from ${ip}: device→gate ${cs}, gate→device ${sc}`);
    });
    client.on("authentication", (ctx) => {
      // The device this attempt names, if it names one: `d_x` in the username. Read before the block
      // check, because the check now has two keys to consult.
      const namedId = /^d_[A-Za-z0-9]+$/.test(ctx.username.trim()) ? ctx.username.trim() : null;
      if (blocked(ip) || (namedId && blocked(blockerOf(namedId, ip)))) return ctx.reject();
      // The initial `none` request discovers supported methods. An empty list
      // can make clients stop before offering a key. Keep the list independent
      // of whether this username is registered.
      const reject = () => ctx.reject(["publickey", "password"]);
      const id = ctx.username.trim();
      const rec = /^d_[A-Za-z0-9]+$/.test(id) ? deps.state.deviceById(id) : null;
      if (ctx.method === "publickey") {
        const pk = ctx as unknown as { key?: { algo: string; data: Buffer }; signature?: Buffer; blob?: Buffer; hashAlgo?: string };
        const key = pk.key;
        if (process.env.HERDGATE_SSH_AUTH_DEBUG === "1") deps.log(`ssh-auth-debug: user=${ctx.username} sig=${Boolean(pk.signature)} algo=${key?.algo} blocked=${blocked(ip)}`);
        if (!rec || !key?.data) { if (process.env.HERDGATE_SSH_AUTH_DEBUG === "1") deps.log(`ssh-auth-debug: reject rec=${Boolean(rec)} key=${Boolean(key?.data)}`); return reject(); }
        const entry = rec.sshKeys?.find((k) => k.algo === key.algo && Buffer.from(k.b64, "base64").equals(key.data));
        if (!entry) { if (process.env.HERDGATE_SSH_AUTH_DEBUG === "1") deps.log(`ssh-auth-debug: reject entry (algos=${rec.sshKeys?.map((k) => k.algo).join(",")})`); return reject(); } // agent key not for us: no strike, just no
        if (!pk.signature) return ctx.accept();
        const keyObj = sshPubKeyToKeyObject(key.algo, key.data);
        if (!keyObj || !cryptoVerify(pk.hashAlgo ?? undefined, pk.blob ?? Buffer.alloc(0), keyObj, pk.signature)) {
          if (process.env.HERDGATE_SSH_AUTH_DEBUG === "1") deps.log(`ssh-auth-debug: reject verify keyObj=${Boolean(keyObj)} hashAlgo=${pk.hashAlgo} sigLen=${pk.signature?.length} blobLen=${pk.blob?.length}`);
          strike(blockerOf(rec.id, ip));
          deps.log(`ssh: bad key signature for ${rec.id} from ${ip}`);
          return reject();
        }
        peer.deviceId = rec.id;
        peer.fingerprint = sshKeyFingerprint(entry.b64);
        if (!peer.counted) { peer.counted = true; bumpPresence(rec.id, 1); }
        deps.onSeen?.(rec.id);
        deps.log(`ssh: device ${rec.id} (${rec.name}, ${rec.scope}) authenticated with key ${peer.fingerprint} from ${ip}`);
        return ctx.accept();
      }
      if (ctx.method !== "password") {
        // Per-device passwords (and registered public keys) are the only ways in.
        return reject();
      }
      const ok = rec ? deps.state.deviceByCredentials(id, ctx.password ?? "") : null;
      if (!ok) {
        strike(blockerOf(rec ? rec.id : null, ip));
        deps.log(`ssh: auth failed for "${id.slice(0, 12)}" from ${ip}`);
        return reject();
      }
      peer.deviceId = ok.id;
      peer.fingerprint = undefined;
      if (!peer.counted) { peer.counted = true; bumpPresence(ok.id, 1); }
      deps.onSeen?.(ok.id);
      deps.log(`ssh: device ${ok.id} (${ok.name}, ${ok.scope}) authenticated from ${ip}`);
      ctx.accept();
    });

    const owned = new Map<string, Channel>();
    const closeChannel = (channel: Channel) => {
      const { deviceId, ch } = channel;
      if (channel.stallTimer) clearInterval(channel.stallTimer);
      channel.stallTimer = undefined;
      owned.delete(ch);
      if (!channels.delete(channelKey(deviceId, ch))) return;
      toHost(deviceId, { op: "ssh.close", ch });
    };

    client.on("ready", () => {
      if (peer.deadline) clearTimeout(peer.deadline);
      peer.deadline = null;
      client.on("session", (accept, reject) => {
        if (peer.socket.destroyed || !peer.deviceId || !deps.state.deviceById(peer.deviceId)) return reject();
        const session = accept();
        session.on("sftp", (acceptSftp, rejectSftp) => rejectSftp());
        session.on("shell", (acceptShell, rejectShell) => rejectShell());
        // Clients like herdr-core's `machine add` ask for a PTY while probing; the
        // real process runs on the host leg over pipes regardless, so accepting the
        // request (without allocating anything) is honest and keeps exec-only policy.
        session.on("pty", (accept) => accept());
        session.on("exec", (acceptExec, rejectExec, info) => {
          const dvc = peer.deviceId ? deps.state.deviceById(peer.deviceId) : null;
          if (peer.socket.destroyed || !dvc || (peer.fingerprint && !dvc.sshKeys?.some(k => sshKeyFingerprint(k.b64) === peer.fingerprint))) return rejectExec();
          // Only this session's own scope may end it (G1). An address block is somebody else's failures
          // on a shared address — the neighbour's bad password must not close this terminal. The device
          // that earned the strikes is already out: it could not have authenticated at all.
          if (peer.deviceId && blocked(blockerOf(peer.deviceId, ip))) return rejectExec();

          // No device-socket gate here: a phone on the SSH leg has no WebSocket open.
          // Reachability is the host agent's, and it fails honestly below (exit 111).
          const ch = randomToken(6).replace(/[^A-Za-z0-9]/g, "").slice(0, 8);
          if (deviceChannels(dvc.id).length >= MAX_CHANNELS_PER_DEVICE) {
            deps.log(`ssh: ${dvc.id} hit the channel cap`);
            return rejectExec();
          }
          const stream = acceptExec();
          const channel: Channel = { deviceId: dvc.id, ch, stream, closing: false };
          channels.set(channelKey(dvc.id, ch), channel);
          owned.set(ch, channel);

          // Ask the host to run it. The command travels inside the opaque payload; the
          // host's bridge decides whether to run it and answers ssh.granted / ssh.denied.
          const opened = toHost(dvc.id, { op: "ssh.open", ch, cmd: String(info.command ?? "") });
          if (!opened) {
            closeChannel(channel);
            stream.exit(111);
            stream.end(Buffer.from("herdgate: the host is not connected\r\n"));
            return;
          }

          stream.on("data", (buf: Buffer) => {
            if (channel.closing) return;
            // The raw Buffer: on a binary agent socket the gate frames it as is (gate-data-plane #06),
            // on a text one it makes the base64 — the sshd never does.
            toHost(dvc.id, { op: "ssh.data", ch, bytes: buf });
          });
          stream.on("end", () => {
            // The client closed its stdin (an exec script is complete): tell the
            // host, so script channels can match and spawned processes see EOF.
            if (!channel.closing) toHost(dvc.id, { op: "ssh.eof", ch });
          });
          stream.on("close", () => closeChannel(channel));
          stream.stderr?.on?.("data", () => {
            /* stderr is merged by the phone side in exec mode; drop duplicates */
          });
          // Held for a device that stopped reading (see `holdChannel`): the write buffer fell
          // back under its mark, so the device is reading again — let the host's stream move.
          stream.on?.("drain", () => {
            if (!channel.flowPaused) return;
            channel.flowPaused = false;
            if (channel.stallTimer) clearInterval(channel.stallTimer);
            channel.stallTimer = undefined;
            toHost(dvc.id, { op: "ssh.flow", ch, paused: false });
          });
        });
      });
    });

    client.on("close", () => {
      for (const c of owned.values()) closeChannel(c);
      if (peer.deviceId && deviceChannels(peer.deviceId).length === 0) deps.log(`ssh: device ${peer.deviceId} disconnected`);
    });
  });

  /**
   * The device's SSH window is shut and the gate is now holding this channel's data in its own
   * write buffer: ask the host to hold the channel (`ssh.flow`) — it stops reading the process,
   * which blocks on its pipe, and resumes on the release that `drain` sends. Asked once per hold.
   * Past SSH_FLOW_BACKLOG_LIMIT the host is not listening (an older publisher, or a bug): close
   * this one channel, with the reason, rather than buffer a stream without end.
   */
  const holdChannel = (channel: Channel): void => {
    const held = channel.stream?.writableLength ?? 0;
    if (held > SSH_FLOW_BACKLOG_LIMIT) {
      const { deviceId, ch } = channel;
      deps.log(`ssh: ${deviceId}/${ch} closed: device too slow (held ${(held / 1048576).toFixed(0)} MiB for it)`);
      channel.closing = true;
      channels.delete(channelKey(deviceId, ch));
      toHost(deviceId, { op: "ssh.close", ch });
      try {
        channel.stream?.write(Buffer.from("herdgate: closed: your link is too slow for this stream\r\n"));
        channel.stream?.exit(111);
        channel.stream?.end();
      } catch {
        /* already gone */
      }
      return;
    }
    if (channel.flowPaused) return;
    channel.flowPaused = true;
    toHost(channel.deviceId, { op: "ssh.flow", ch: channel.ch, paused: true });
    // … and watched: a device that makes no progress for `stallMs` (a phone that left) loses this one
    // channel, with the reason, instead of holding the host's process forever (gate-data-plane #04).
    const { deviceId, ch } = channel;
    let last = channel.stream?.writableLength ?? 0;
    let silentSince = Date.now();
    if (channel.stallTimer) clearInterval(channel.stallTimer);
    channel.stallTimer = setInterval(() => {
      if (channel.closing || !channel.flowPaused) return clearInterval(channel.stallTimer);
      const now = channel.stream?.writableLength ?? 0;
      if (now < last - 1024 || now === 0) {
        last = now;
        silentSince = Date.now();
        return;
      }
      if (Date.now() - silentSince < stallMs) return;
      clearInterval(channel.stallTimer);
      deps.log(`ssh: ${deviceId}/${ch} closed: no progress for ${Math.round(stallMs / 1000)} s (held ${(now / 1048576).toFixed(1)} MiB for the device)`);
      channel.closing = true;
      channels.delete(channelKey(deviceId, ch));
      toHost(deviceId, { op: "ssh.close", ch });
      try {
        channel.stream?.write(Buffer.from("herdgate: closed: no progress for too long — your link stalled\r\n"));
        channel.stream?.exit(111);
        channel.stream?.end();
      } catch {
        /* already gone */
      }
    }, 1_000);
    channel.stallTimer.unref?.();
  };
  const stallMs = deps.config.stallMs ?? STALL_MS;

  const inject = (socket: Transport): void => {
    const ip = socket.remoteAddress ?? "?";
    const pending = [...peers.values()].filter(p => p.deadline !== null);
    if (peers.size >= 128 || pending.length >= 32 || pending.filter(p => p.ip === ip).length >= 12) {
      socket.destroy();
      return;
    }
    const peer: Peer = { socket, ip, deadline: setTimeout(() => socket.destroy(), authTimeoutMs) };
    peer.deadline?.unref();
    peers.set(socket, peer);
    socket.once("close", () => {
      if (peer.deadline) clearTimeout(peer.deadline);
      if (peer.counted && peer.deviceId) bumpPresence(peer.deviceId, -1);
      peers.delete(socket);
    });
    socket.on("error", () => socket.destroy());
    try { server.injectSocket(socket as Socket); }
    catch { socket.destroy(); }
  };
  // Nagle off on the TCP leg: ssh2 sends each packet as its own small write, and
  // with Nagle on the second one waits ~40 ms for the client's delayed ACK
  // (measured on loopback: KEX 59 ms here vs 10 ms over the WS leg, a Duplex).
  const tcp = tcpServer((sock) => {
    sock.setNoDelay(true);
    inject(sock);
  });
  await new Promise<void>((resolve, reject) => {
    tcp.once("error", reject);
    tcp.listen(port, bind, () => resolve());
  });

  const addr = tcp.address();
  const realPort = typeof addr === "object" && addr ? addr.port : null;
  deps.log(`ssh: listening on ${bind}:${realPort} (devices auth with their device id + key)`);

  return {
    port: realPort,
    bind,
    hostKeyFingerprint: hostKey.fingerprint,
    inject,
    blockedKeys,
    unblock,
    revoke(deviceId, fingerprint) {
      for (const peer of peers.values()) {
        if (peer.deviceId === deviceId && (fingerprint === undefined || peer.fingerprint === fingerprint)) {
          peer.socket.destroy();
        }
      }
    },
    /** The HOST's ssh.* frames come back through the agent leg; write them into the phone's stream. */
    deviceOf(socket) {
      const peer = peers.get(socket as Transport);
      return peer?.deviceId ?? null;
    },
    onHostFrame(deviceId, payload) {
      const op = typeof payload.op === "string" ? payload.op : "";
      const ch = typeof payload.ch === "string" ? payload.ch : "";
      const channel = channels.get(channelKey(deviceId, ch));
      if (!channel) return false;

      if (op === "ssh.granted") return true;
      if (op === "ssh.denied") {
        // The host refused (scope, command, no hc): close the channel honestly.
        const reason = typeof payload.reason === "string" ? payload.reason : "refused by the host";
        channel.closing = true;
        channel.stream?.write(Buffer.from(`herdgate: ${reason}\r\n`));
        channel.stream?.exit(111);
        channel.stream?.end();
        channels.delete(channelKey(deviceId, ch));
        return true;
      }
      if (op === "ssh.data") {
        // The table's call (gate-data-plane #07): a `ssh.data` past the budget is answered and logged,
        // and the channel closes with the reason — it used to be dropped in silence, which is what a
        // user saw as a terminal that stopped filling.
        const bad = checkPayload(payload);
        if (bad) {
          const { deviceId, ch } = channel;
          // The table names the field; whether it was the length is read here, so a mistyped field is not
          // called "too large". Raw bytes on the binary path (06), base64 characters on the text one.
          const b64Len = typeof payload.b64 === "string" ? payload.b64.length : 0;
          const rawLen = Buffer.isBuffer(payload.bytes) ? payload.bytes.length : 0;
          const tooLarge = b64Len > SSH_DATA_B64_MAX || rawLen > SSH_DATA_BYTES_MAX;
          const why = tooLarge ? "frame too large" : `bad shape (${bad})`;
          deps.log(`ssh: ${deviceId}/${ch} closed: ${why} from the host (${b64Len ? `${b64Len} chars` : `${rawLen} bytes`})`);
          channel.closing = true;
          channels.delete(channelKey(deviceId, ch));
          toHost(deviceId, { op: "ssh.error", ch, reason: tooLarge ? "frame too large" : `bad shape: ${bad}` });
          toHost(deviceId, { op: "ssh.close", ch });
          try {
            channel.stream?.write(Buffer.from("herdgate: closed: a frame from the host was too large\r\n"));
            channel.stream?.exit(111);
            channel.stream?.end();
          } catch {
            /* already gone */
          }
          return true;
        }
        const buf = sshDataBytes(payload) as Buffer; // raw on the binary path, decoded once on the text one
        try {
          // Only the data stream's backpressure holds the channel; stderr is a trickle, and its
          // drain is not the one `drain` below listens for.
          if (payload.stderr === true) channel.stream?.stderr.write(buf);
          else if (channel.stream?.write(buf) === false) holdChannel(channel);
        } catch {
          /* the phone vanished mid-write; close carries it */
        }
        return true;
      }
      if (op === "ssh.closed") {
        channel.closing = true;
        const code = typeof payload.code === "number" ? payload.code : 0;
        const reason = typeof payload.reason === "string" ? payload.reason : undefined;
        if (reason) channel.stream?.write(Buffer.from(`herdgate: ${reason}\r\n`));
        channel.stream?.exit(code);
        channel.stream?.end();
        channels.delete(channelKey(deviceId, ch));
      }
      return true;
    },
    async close() {
      for (const peer of peers.values()) peer.socket.destroy();
      await new Promise<void>((done) => tcp.close(() => done()));
    },
  } satisfies SshHandle;
}

/** Mint once, keep at mode 0600; ephemeral (per-boot) when no key path is configured. */
/** A malformed mint is a ~0.3% event (see hostKeyDefect), so this many tries is exhaustive in practice. */
const MINT_TRIES = 8;

/**
 * The one parser that matters: `new Server({ hostKeys })` runs the same code, so a pair that
 * fails here can never bring the leg up. ssh2 1.17.0's `generateKeyPairSync("ed25519")` returns
 * a malformed pair about once in 300 mints (keygen.js strips real leading 0x00 key bytes as if
 * they were BIT STRING padding; measured 2026-11-24). Returns null when the pair is usable.
 */
function hostKeyDefect(key: { private: string; public: string }): string | null {
  if (!utils?.parseKey) return "this ssh2 build has no parseKey";
  const prv = utils.parseKey(key.private);
  if (prv instanceof Error) return `private: ${prv.message}`;
  const pub = utils.parseKey(key.public);
  if (pub instanceof Error) return `public: ${pub.message}`;
  return null;
}

function loadOrMintHostKey(deps: SshDeps): { private: string; public: string; fingerprint: string } {
  const path = deps.config.keyPath;
  if (path) {
    try {
      const f = JSON.parse(readFileSync(path, "utf8")) as { private: string; public: string };
      if (typeof f.private !== "string" || !f.private || typeof f.public !== "string" || !f.public) {
        throw new Error("private/public missing or not strings");
      }
      const defect = hostKeyDefect(f);
      if (defect) throw new Error(defect);
      return { private: f.private, public: f.public, fingerprint: fingerprintOf(f.public) };
    } catch (e) {
      // ENOENT is the one recoverable case: nothing to load, mint below. Anything else is a
      // broken identity and must stop the leg — with the reason, not a parser stack from ssh2.
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") {
        throw new Error(`cannot load existing SSH host key (${e instanceof Error ? e.message : String(e)}); restore it from backup`);
      }
    }
  }
  // ssh2.utils is the generator: it emits the OpenSSH format ssh2 itself parses. (A node-crypto
  // PEM pair is NOT a fallback — ssh2 1.17 answers "Unsupported key format" to pkcs8 ed25519.)
  const generate = utils?.generateKeyPairSync?.bind(utils);
  const mint =
    deps.config.mintKey ??
    (() => {
      if (!generate) throw new Error("this ssh2 build has no generateKeyPairSync — cannot mint a host key");
      return generate("ed25519");
    });
  // Mint until the pair parses. A key that does not parse must never reach `new Server()`
  // (the leg would be null) nor the disk (every restart would repeat it).
  let key = mint();
  let defect = hostKeyDefect(key);
  for (let attempt = 1; defect; attempt++) {
    if (attempt >= MINT_TRIES) throw new Error(`cannot mint a valid ed25519 host key after ${MINT_TRIES} tries (last: ${defect})`);
    deps.log(`ssh: minted host key malformed (${defect}); minting again`);
    key = mint();
    defect = hostKeyDefect(key);
  }
  const fingerprint = fingerprintOf(key.public);
  if (path) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    writeFileSync(path, JSON.stringify({ ...key, fingerprint }), { mode: 0o600, flag: "wx" });
    deps.log(`ssh: host key minted at ${path} (${fingerprint})`);
  } else {
    deps.log(`ssh: ephemeral host key (${fingerprint}) — set HERDGATE_SSH_KEY to keep it`);
  }
  return { ...key, fingerprint };
}

/**
 * SHA256 of the public key's SSH blob — the second column of `ssh-keygen -lf`. Taken from
 * ssh2's parser, so it never depends on how the key happens to be spelled: the first version
 * stripped "first and last line" as if every key were PEM, and for the authorized_keys line
 * ssh2 mints that glued the algorithm name onto the base64 before hashing (the production
 * key reported SHA256:ER5U4j… where ssh-keygen says SHA256:OCMQlB…).
 */
function fingerprintOf(publicKeyText: string): string {
  const parsed = utils?.parseKey(publicKeyText);
  const blob = parsed && !(parsed instanceof Error) ? (parsed as { getPublicSSH(): Buffer }).getPublicSSH() : null;
  if (!blob) throw new Error("host key public half does not parse — no fingerprint");
  return `SHA256:${createHash("sha256").update(blob).digest("base64").replace(/=+$/, "")}`;
}
