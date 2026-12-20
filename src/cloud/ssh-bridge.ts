/**
 * herdgate SSH bridge — a reachable front door for the SSH leg, on any host.
 *
 * The problem it solves: the Herdr phone app speaks plain SSH over TCP, which cannot
 * cross Cloudflare. When the gate machine itself has no reachable port (NAT, no
 * IPv6), run this on a host that does (a tiny VPS is enough): it dials the cloud over
 * an OUTBOUND WebSocket and pipes each phone's raw SSH bytes both ways. Everything
 * that matters — device-key auth, act-scope enforcement, the read-only allowlist,
 * brute-force strikes — stays in the cloud's sshd, untouched; the bridge carries no
 * secrets, so its credential is the account (owner) token.
 *
 * Zero dependencies beyond Node ≥ 22 (global WebSocket). One file: copy it to the
 * VPS and run it.
 *
 *   HERDGATE_URL               the cloud (e.g. https://gate.example.com)   (required)
 *   HERDGATE_BRIDGE_TOKEN      the account token — owner-level              (required)
 *   HERDGATE_BRIDGE_BIND       local TCP bind           (default 0.0.0.0)
 *   HERDGATE_BRIDGE_PORT       local TCP port           (default 2299)
 *   HERDGATE_BRIDGE_PUBLIC_HOST  advertise this host to phones (default: none —
 *   HERDGATE_BRIDGE_PUBLIC_PORT  with PUBLIC_HOST, the PWA's SSH hint shows it)
 *
 *   npm run ssh-bridge
 *   node ssh-bridge.ts          (standalone; no repo imports)
 */

import { createServer as tcpServer, type Socket } from "node:net";
import { hostname } from "node:os";

export interface BridgeOptions {
  /** The cloud base URL (https://…). */
  cloudUrl: string;
  /** Account (owner) token — the bridge is owner infrastructure carrying no secrets. */
  token: string;
  /** Local TCP listener. Defaults: 0.0.0.0:2299. */
  bind?: string;
  port?: number;
  /** Tell phones (via the device hello) to dial this address instead of the gate. */
  advertise?: { host: string; port: number } | null;
  log?: (line: string) => void;
  /** How long a side may make no progress before its session is closed (gate-data-plane #04).
   *  Default `HERDGATE_STALL_MS`, else 30 s. */
  stallMs?: number;
}

// Held sinks (gate-data-plane #04). The bridge runs on Node's global WebSocket, which cannot be
// paused, so each direction is bounded its own way: the local TCP socket is paused while the gate
// has more than PAUSE_BYTES waiting and resumed under RESUME_BYTES; gate→TCP writes are watched,
// and a TCP end that stays over QUEUE_MAX_BYTES for `stallMs` has its session closed. Before this
// the bridge pumped both ways with no backpressure at all.
const PAUSE_BYTES = 512 * 1024;
const RESUME_BYTES = 256 * 1024;
const QUEUE_MAX_BYTES = 1024 * 1024;
const STALL_MS_DEFAULT = 30_000;

// Binary `bridge.data` frames (gate-data-plane #05): after a hello in which both sides said
// `binary: true`, a session's SSH bytes ride one binary WebSocket frame each,
// `[1 byte sid length n, 1..64][n bytes sid][payload]` — no JSON, no base64. The same codec as
// src/protocol/envelope.ts, copied because this file ships alone (zero dependencies).
const SID_MAX = 64;
function encodeBridgeBinary(sid: string, payload: Uint8Array): Uint8Array | null {
  const id = new TextEncoder().encode(sid);
  if (id.length < 1 || id.length > SID_MAX) return null;
  const out = new Uint8Array(1 + id.length + payload.length);
  out[0] = id.length;
  out.set(id, 1);
  out.set(payload, 1 + id.length);
  return out;
}
function decodeBridgeBinary(frame: ArrayBuffer): { sid: string; payload: Uint8Array } | null {
  const bytes = new Uint8Array(frame);
  if (bytes.length < 2) return null;
  const n = bytes[0];
  if (n < 1 || n > SID_MAX || bytes.length < 1 + n) return null;
  return { sid: new TextDecoder().decode(bytes.subarray(1, 1 + n)), payload: bytes.subarray(1 + n) };
}

export interface BridgeHandle {
  port: number;
  /** Resolves once the cloud accepted our hello — phones can dial from then on. */
  whenReady: Promise<void>;
  close(): Promise<void>;
}

/** Encode a v1 envelope. Inlined (no repo imports) so the file ships alone. */
const enc = (msg: Record<string, unknown>): string => JSON.stringify({ v: 1, ...msg });

export function startSshBridge(o: BridgeOptions): Promise<BridgeHandle> {
  const log = o.log ?? (() => {});
  const wsUrl = o.cloudUrl.replace(/\/$/, "").replace(/^http/, "ws") + "/v1/bridge/ws";
  const bind = o.bind ?? "0.0.0.0";
  const port = o.port ?? 2299;

  let ws: WebSocket | null = null;
  /** The gate answered `binary: true` on the current socket (gate-data-plane #05). */
  let binary = false;
  let backoff = 1_000;
  let closing = false;
  let sidSeq = 0;
  const sessions = new Map<string, Socket>();

  const envStall = Number(process.env.HERDGATE_STALL_MS);
  const stallMs = o.stallMs ?? (Number.isSafeInteger(envStall) && envStall > 0 ? envStall : STALL_MS_DEFAULT);

  const server = tcpServer((sock) => {
    const sid = `bs_${++sidSeq}`;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      sock.destroy(); // no cloud behind us: fail fast, the phone retries
      return;
    }
    sessions.set(sid, sock);
    ws.send(enc({ t: "bridge.open", sid }));

    // TCP → gate: pause the phone's socket while the gate has more than PAUSE_BYTES of ours.
    let pausedForGate = false;
    const gatePoll = setInterval(() => {
      if (!pausedForGate) return;
      if (!ws || ws.readyState !== WebSocket.OPEN) return clearInterval(gatePoll);
      if (ws.bufferedAmount < RESUME_BYTES) {
        pausedForGate = false;
        sock.resume();
      }
    }, 100);
    gatePoll.unref?.();

    // Gate → TCP: a phone that stops reading is watched, not guessed at; past QUEUE_MAX_BYTES for
    // `stallMs` its session is closed with the reason.
    let lastHeld = 0;
    let silentSince = Date.now();
    const stallPoll = setInterval(() => {
      if (sock.destroyed) return clearInterval(stallPoll);
      if (sock.writableLength < lastHeld - 1024 || sock.writableLength <= RESUME_BYTES) {
        lastHeld = sock.writableLength;
        silentSince = Date.now();
        return;
      }
      if (sock.writableLength > QUEUE_MAX_BYTES && Date.now() - silentSince >= stallMs) {
        log(`bridge: ${sid} closed: the phone made no progress for ${Math.round(stallMs / 1000)} s (held ${(sock.writableLength / 1048576).toFixed(1)} MiB for it)`);
        clearInterval(stallPoll);
        sessions.delete(sid);
        if (ws?.readyState === WebSocket.OPEN) ws.send(enc({ t: "bridge.close", sid }));
        sock.destroy();
      }
    }, 1_000);
    stallPoll.unref?.();
    sock.once("close", () => { clearInterval(gatePoll); clearInterval(stallPoll); });

    sock.on("data", (d: Buffer) => {
      if (ws?.readyState !== WebSocket.OPEN) return;
      if (binary) {
        const frame = encodeBridgeBinary(sid, d);
        if (frame) ws.send(frame);
      } else {
        ws.send(enc({ t: "bridge.data", sid, b64: d.toString("base64") }));
      }
      if (!pausedForGate && ws.bufferedAmount > PAUSE_BYTES) {
        pausedForGate = true;
        sock.pause();
      }
    });
    const bye = (): void => {
      if (sessions.delete(sid) && ws?.readyState === WebSocket.OPEN) ws.send(enc({ t: "bridge.close", sid }));
    };
    sock.on("close", bye);
    sock.on("error", bye);
  });

  /** Declared before `dial` so the catch can reference it (hoisting by hand). */
  let retry: () => void = () => {};
  let readyOk: () => void;
  /** Resolves on the first accepted cloud hello (rejects never; retries forever). */
  const whenReady = new Promise<void>((res) => {
    readyOk = res;
  });

  const dial = (): void => {
    if (closing) return;
    let sock2: WebSocket;
    try {
      sock2 = new WebSocket(wsUrl);
    } catch {
      return retry();
    }
    ws = sock2;
    sock2.binaryType = "arraybuffer";
    // Ask for binary frames; the gate's hello says whether it will (an older gate does not, and the
    // text path stays). Binary is only ever used after the gate said yes.
    sock2.onopen = () => {
      sock2.send(enc({
        t: "hello",
        bridgeToken: o.token,
        ...(o.advertise ? { advertise: o.advertise } : {}),
        binary: true,
      }));
    };
    sock2.onmessage = (ev) => {
      if (typeof ev.data !== "string") {
        // A binary frame from the gate: `bridge.data` on the binary path ([n][sid][payload]).
        const frame = ev.data instanceof ArrayBuffer ? decodeBridgeBinary(ev.data) : null;
        if (!frame) return log("bridge: a malformed binary frame from the gate — closing");
        const s = sessions.get(frame.sid);
        if (s && !s.destroyed) s.write(Buffer.from(frame.payload.buffer, frame.payload.byteOffset, frame.payload.byteLength));
        return;
      }
      let m: { t?: string; sid?: string; b64?: string; ok?: boolean; binary?: boolean };
      try {
        m = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (m.t === "hello" && m.ok === true) {
        binary = m.binary === true;
        backoff = 1_000;
        readyOk();
        log(`connected to ${o.cloudUrl}${o.advertise ? ` (advertising ${o.advertise.host}:${o.advertise.port})` : ""}${binary ? " — binary frames" : ""}`);
        return;
      }
      if (m.t === "bridge.data" && m.sid && typeof m.b64 === "string") {
        const s = sessions.get(m.sid);
        if (s && !s.destroyed) s.write(Buffer.from(m.b64, "base64"));
        return;
      }
      if (m.t === "bridge.close" && m.sid) {
        const s = sessions.get(m.sid);
        if (s) {
          sessions.delete(m.sid);
          s.end();
          s.destroy();
        }
        return;
      }
    };
    retry = (): void => {
      const wait = Math.min(30_000, backoff) + Math.random() * 500;
      backoff *= 2;
      log(`disconnected from the cloud; retrying in ${Math.round(wait)}ms`);
      setTimeout(dial, wait).unref?.();
    };
    sock2.onclose = () => {
      // The cloud went away: end every phone session (they redial on their own).
      for (const s of sessions.values()) s.destroy();
      sessions.clear();
      ws = null;
      binary = false; // the next gate says again whether it speaks binary
      retry();
    };
    sock2.onerror = () => {
      /* onclose carries the retry */
    };
  };
  dial();

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, bind, () => {
      const addr = server.address();
      const realPort = typeof addr === "object" && addr ? addr.port : port;
      log(`ssh bridge listening on ${bind}:${realPort} → ${o.cloudUrl} (${hostname()})`);
      resolve({
        port: realPort,
        whenReady,
        close: () =>
          new Promise<void>((done) => {
            closing = true;
            for (const s of sessions.values()) s.destroy();
            sessions.clear();
            try {
              // Plain close(): the WHATWG client API rejects close(1001) — only 1000
              // and 3000-4999 are valid client codes — and a throw here would leave
              // the socket (and the cloud's bridge registry) hanging open.
              ws?.close();
            } catch {
              /* already gone */
            }
            server.close(() => done());
          }),
      });
    });
  });
}

// ---- CLI (run directly) ------------------------------------------------------

const ranDirectly = process.argv[1]?.endsWith("ssh-bridge.ts");
if (ranDirectly) {
  const env = process.env;
  if (!env.HERDGATE_URL || !env.HERDGATE_BRIDGE_TOKEN) {
    console.error("ssh-bridge: HERDGATE_URL and HERDGATE_BRIDGE_TOKEN are required");
    process.exit(2);
  }
  const adv =
    env.HERDGATE_BRIDGE_PUBLIC_HOST
      ? {
          host: env.HERDGATE_BRIDGE_PUBLIC_HOST,
          port: Number(env.HERDGATE_BRIDGE_PUBLIC_PORT ?? env.HERDGATE_BRIDGE_PORT ?? 2299),
        }
      : null;
  const bridge = await startSshBridge({
    cloudUrl: env.HERDGATE_URL,
    token: env.HERDGATE_BRIDGE_TOKEN,
    bind: env.HERDGATE_BRIDGE_BIND,
    port: Number(env.HERDGATE_BRIDGE_PORT ?? 2299),
    advertise: adv,
    log: (l) => console.error(`herdgate-bridge: ${l}`),
  });
  console.error(`herdgate-bridge: phones dial ${adv ? `${adv.host}:${adv.port}` : `this host:${bridge.port}`}`);
  const bye = (): void => {
    void bridge.close().then(() => process.exit(0));
  };
  process.on("SIGINT", bye);
  process.on("SIGTERM", bye);
}
