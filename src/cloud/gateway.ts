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
import { type Server } from "node:http";
import { sshDataBytes, encodeAgentBinary, binaryFrameHeader, type SshStreamLimits } from "../protocol/index.ts";
import { sendPush } from "./push.ts";
import { type SshHandle, startSshd, type SshConfig } from "./sshd.ts";
import { type VapidKeys } from "./vapid.ts";
import { createCloudContext, type CloudContext } from "./context.ts";
import type { CloudTunables } from "./tunables.ts";
import { makeRefusals } from "./refusals.ts";
import { makeLimits } from "./limits.ts";
import { makeHold } from "./hold.ts";
import { makeStreams } from "./streams.ts";
import { makeViews } from "./views.ts";
import { makePairHost } from "./pair-host.ts";
import { makePairOffers } from "./pair-offers.ts";
import { makeWs } from "./ws.ts";
import { makeHttp } from "./http.ts";
import { makeAgentLeg } from "./legs/agent.ts";
import { makeBridgeLeg } from "./legs/bridge.ts";
import { makeSshWsLeg } from "./legs/ssh-ws.ts";
import { makeDeviceLeg } from "./legs/device.ts";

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
  /** Header name read in trusted-proxy mode; default `CF-Connecting-IP` (limits.ts holds the default
   *  too: turning `trustedProxy` on is enough). */
  realIpHeader?: string;
  /** SSH-over-WSS budget. Defaults: 6 per client, 64 total. Raw-TCP edges cannot
   * convey real client addresses, so size these for the shared edge address. */
  sshTunnelLimits?: { perKey?: number; total?: number };
  /** Cap on concurrently pending pairing codes; default 1024. */
  maxPendingCodes?: number;
  /** Pending pairing codes one client address may hold; default 2 (gate-identity #03). */
  pendingCodesPerKey?: number;
  heartbeatMs?: number;
  /** How long a websocket may stay silent before its hello is due. Default HELLO_TIMEOUT_MS. */
  helloTimeoutMs?: number;
  /** Sockets upgraded but not yet saying hello, per client and in total (G6). Defaults 32 and 512;
   *  a socket waiting for its hello holds a slot for `helloTimeoutMs`. */
  preHelloPerKey?: number;
  preHelloTotal?: number;
  /** How long a sink may make no progress while the gate holds bytes for it before it is closed
   *  1013 `stalled`. Default STALL_MS (30 s); main.ts maps `HERDGATE_STALL_MS` onto it (gate-data-plane #04). */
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
  /** The tunables this cloud runs with, as one nested object: `CloudTunables` in tunables.ts, with its
   *  default `CLOUD_TUNABLES`. The flat fields above keep their meaning and win over this one when both
   *  set the same thing. */
  tunables?: Partial<CloudTunables>;
}


export interface Cloud {
  server: Server;
  port: number;
  /** The SSH leg, when enabled. */
  ssh: SshHandle | null;
  close(): Promise<void>;
}

/**
 * The gate: one context (context.ts) and the parts attached to it, then the listener. What the parts are and
 * how they share the context is written there (architecture review ticket 02); the SSH leg starts with the
 * listener, because it shares this process's state and device sockets.
 */
export function startCloud(cfg: CloudConfig): Promise<Cloud> {
  const ctx = createCloudContext(cfg) as CloudContext;
  // The parts are attached here, before anything can call them. A part keeps `ctx` and reads another part's
  // function off it at call time, never while it is being made - which is why each factory is handed the
  // context before every part is on it.
  Object.assign(
    ctx,
    makeRefusals(ctx),
    makeLimits(ctx),
    makeHold(ctx),
    makeStreams(ctx),
    makeViews(ctx),
    makePairHost(ctx),
    makePairOffers(ctx),
    makeWs(ctx),
    makeHttp(ctx),
    makeAgentLeg(ctx),
    makeBridgeLeg(ctx),
    makeSshWsLeg(ctx),
    makeDeviceLeg(ctx),
  );

  ctx.server.on("upgrade", (req, socket, head) => {
    if (!ctx.hostOk(req)) {
      socket.write("HTTP/1.1 421 Misdirected Request\r\n\r\n");
      return socket.destroy();
    }
    let path: string;
    try { path = new URL(req.url ?? "/", "http://x").pathname; }
    catch { socket.end("HTTP/1.1 400 Bad Request\r\n\r\n"); return; }
    if (path === "/v1/agent/ws") return ctx.upgrade(req, socket, head, "agent");
    if (path === "/v1/device/ws") return ctx.upgrade(req, socket, head, "device");
    if (path === "/v1/bridge/ws") return ctx.upgrade(req, socket, head, "bridge");
    if (path === "/v1/ssh/ws") return ctx.upgrade(req, socket, head, "ssh-ws");
    socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
    socket.destroy();
  });

  return new Promise((resolve) => {
    ctx.server.listen(ctx.cfg.port ?? 0, ctx.cfg.bind ?? "127.0.0.1", () => {
      const addr = ctx.server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;

      // The SSH leg shares this process (state + device sockets). `ssh` unset
      // disables it; port 0 gives an ephemeral listener.
      // The cloud resolves only once the leg is up or has failed, so callers see the truth.
      const sshPromise: Promise<SshHandle | null> = ctx.cfg.ssh
        ? startSshd({
            config: { ...ctx.cfg.ssh, stallMs: ctx.cfg.ssh.stallMs ?? ctx.stallMs },
            state: ctx.state,
            log: ctx.log,
            sendAsDevice: (deviceId, payload) => {
              const dev = ctx.state.deviceById(deviceId);
              if (!dev) return false;
              const agent = ctx.agentByRoom.get(dev.roomId);
              if (!agent) return false;
              // #06: on a binary socket an `ssh.data` goes as `[len][header][bytes]` — the sshd hands the
              // raw Buffer (`bytes`), the base64 is never made. A text socket takes the same frame as
              // `b64` (the bytes are decoded once, here).
              if (payload.op === "ssh.data") {
                const bytes = sshDataBytes(payload);
                if (bytes && agent.binary) {
                  const frame = encodeAgentBinary(binaryFrameHeader(deviceId, payload), bytes);
                  if (frame) {
                    ctx.sendText(agent.ws, frame);
                    return true;
                  }
                }
                if (bytes) payload = { ...payload, bytes: undefined, b64: bytes.toString("base64") };
              }
              ctx.send(agent.ws, { t: "frame", device: deviceId, payload });
              return true;
            },
            deviceOnline: (deviceId) => [...ctx.deviceConns].some((c) => c.device?.id === deviceId),
            onPresence: (deviceId, online) => {
              const had = ctx.sshLive.has(deviceId);
              if (online) ctx.sshLive.add(deviceId);
              else ctx.sshLive.delete(deviceId);
              if (had !== online) {
                const roomId = ctx.state.deviceById(deviceId)?.roomId;
                if (roomId) ctx.pushRoomUpdate(roomId);
              }
            },
            onSeen: (deviceId) => ctx.markSeen(deviceId, "ssh"),
          }).catch((e) => {
            ctx.log(`ssh: failed to start (${e instanceof Error ? e.message : String(e)})`);
            return null;
          })
        : Promise.resolve(null);

      // Resolve the Cloud only once the sshd has bound (or cleanly failed):
      // a caller reading cloud.ssh?.port right after `await startCloud` used to
      // race the bind, fall back to port 22 in ssh2's defaults, and flake with
      // ECONNREFUSED under load (ssh.test.ts publickey, seen ~1/3 full runs).
      sshPromise.then((h) => {
        ctx.sshd = h;
        resolve({
          server: ctx.server,
          port,
          get ssh() {
            return ctx.sshd;
          },
          close: async () => {
            // Say why first (G12). `terminate()` on the way out left every client with 1006 —
            // indistinguishable from a network drop, and the publisher doubled its backoff for it.
            // 1001 "going away" is what a restart is; a peer that will not take the close frame gets
            // `terminate()` after a moment it will not miss.
            const going = [...ctx.wss.clients];
            for (const ws of going) {
              try { ws.close(1001, "going away"); } catch { /* already closing */ }
            }
            if (going.length) {
              await new Promise<void>((done) => {
                const t = setTimeout(done, 1_000);
                t.unref?.();
                let left = going.length;
                for (const ws of going) ws.once("close", () => { if (--left === 0) { clearTimeout(t); done(); } });
              });
            }
            for (const ws of ctx.wss.clients) ws.terminate();
            await Promise.all([ctx.sshd?.close(), new Promise<void>((done) => ctx.server.close(() => done()))]);
          },
        });
      });
    });
  });
}
