// FROZEN after 0.24.17: reference only, excluded from local releases. See docs/frozen/STATUS.md.
/**
 * HerdGateAgent: one outbound WebSocket from the host to the cloud, with
 * hello-first auth, exponential backoff + jitter on reconnect, and app-level
 * ping/pong. The old connection is superseded server-side when a new one hellos
 * with the same room token.
 */

import { agentBinaryEnabled, binaryFrameHeader, decodeAgentBinary, encode, encodeAgentBinary, sshDataBytes } from "../protocol/envelope.ts";
import type { AgentToCloud, AgentWakeNote, CloudHelloAgent, CloudToAgent, DeviceView } from "../protocol/agent.ts";
import { type AgentAdapter, type PairAsk } from "./adapter.ts";
import WebSocket from "ws";

export interface AgentOptions {
  endpoint: string; // wss://host/v1/agent/ws
  roomToken: string;
  adapter: AgentAdapter;
  log?: (line: string) => void;
  /** Reconnect bounds (ms). Defaults: 1s..30s, doubling, +0..500ms jitter. */
  backoff?: { minMs?: number; maxMs?: number };
  /** Passed to the underlying WebSocket (e.g. `rejectUnauthorized` for dev certs). */
  wsOptions?: Record<string, unknown>;
  /** Keepalive interval (ms). A ping goes out every interval; three silent intervals mean
   *  the cloud is gone and the socket is redialed. Default 25 s. */
  keepaliveMs?: number;
  /** Ask the gate for binary `ssh.data` frames (gate-data-plane #06). Default true; `HERDGATE_AGENT_BINARY=off`
   *  on either side refuses, and the text path is used unchanged. */
  binary?: boolean;
}

export class HerdGateAgent {
  readonly #o: AgentOptions;
  readonly #log: (line: string) => void;
  #ws: WebSocket | null = null;
  #stop = false;
  #attempt = 0;
  #devices: DeviceView[] = [];
  #limits: CloudHelloAgent["limits"] = undefined;
  /** Set by the gate's hello: `ssh.data` goes out as binary frames on this socket. */
  #binary = false;
  #firstHello!: () => void;
  /** Resolves after the cloud's first `hello`; rejects on stop before that. */
  readonly firstHello: Promise<void>;

  constructor(o: AgentOptions) {
    this.#o = o;
    this.#log = o.log ?? (() => {});
    this.firstHello = new Promise((res, rej) => {
      this.#firstHello = res;
      o.adapter.info; // touch: adapter is required at runtime by callers
      this.#stopPromiseCatch = rej;
    });
  }
  #stopPromiseCatch: (e: Error) => void = () => {};
  #unpaired = false;

  /** True once the gate said the room token no longer exists; no more dials after that. */
  get unpaired(): boolean {
    return this.#unpaired;
  }

  start(): void {
    this.#stop = false;
    this.#unpaired = false;
    this.#connect();
  }

  stop(): void {
    this.#stop = true;
    this.#stopPromiseCatch(new Error("agent stopped"));
    this.#ws?.close(1000, "stopped");
  }

  /** A `frame` as the text envelope, whatever was negotiated — the shape every gate takes (`ssh.data` as `b64`). */
  sendText(device: string, payload: unknown): void {
    const p = payload as Record<string, unknown> | null;
    const wire = p && typeof p === "object" && Buffer.isBuffer(p.bytes) ? { ...p, bytes: undefined, b64: p.bytes.toString("base64") } : payload;
    this.#send({ t: "frame", device, payload: wire } as AgentToCloud);
  }

  /** Ask the cloud to push-wake a device that is not connected, optionally with an encrypted note. */
  wake(device: string, note?: AgentWakeNote): void {
    this.#send({ t: "wake", device, ...(note ? { note } : {}) } satisfies AgentToCloud);
  }

  presence(online: boolean, detail?: string): void {
    this.#send({ t: "presence", online, detail } satisfies AgentToCloud);
  }

  /** Answer a `pair.request`. */
  respond(requestId: string, ok: boolean): void {
    this.#send({ t: "pair.response", requestId, ok } satisfies AgentToCloud);
  }

  get devices(): readonly DeviceView[] {
    return this.#devices;
  }

  scopeOf(device: string): "read" | "act" | null {
    return this.#devices.find((d) => d.id === device)?.scope ?? null;
  }

  /** The gate's last `hello`'s budgets; `ssh` is what a bridged host may put on this socket (absent on an older gate). */
  get limits(): CloudHelloAgent["limits"] {
    return this.#limits;
  }

  #send(msg: AgentToCloud): void {
    if (this.#ws?.readyState === WebSocket.OPEN) this.#ws.send(encode(msg as unknown as Record<string, unknown>));
  }

  /** True once the gate agreed: `ssh.data` frames this agent sends ride binary (`envelope.ts` `encodeAgentBinary`). */
  get binary(): boolean {
    return this.#binary;
  }

  /** A `frame` to a device. An `ssh.data` goes binary on a negotiated socket (the bytes as they are — no
   *  base64 made); on a text one, raw `bytes` are encoded to `b64` here, so the wire is today's shape. */
  send(device: string, payload: unknown): void {
    const ws = this.#ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const p = payload as Record<string, unknown> | null;
    if (p && typeof p === "object" && p.op === "ssh.data") {
      const bytes = sshDataBytes(p);
      if (bytes) {
        if (this.#binary) {
          const frame = encodeAgentBinary(binaryFrameHeader(device, p), bytes);
          if (frame) return void ws.send(frame, { binary: true });
        }
        return void ws.send(encode({ t: "frame", device, payload: { ...p, bytes: undefined, b64: bytes.toString("base64") } } as unknown as Record<string, unknown>));
      }
    }
    this.#send({ t: "frame", device, payload } as AgentToCloud);
  }

  #connect(): void {
    if (this.#stop) return;
    const ws = new WebSocket(this.#o.endpoint, { maxPayload: 256 * 1024, ...this.#o.wsOptions });
    this.#ws = ws;
    let helloed = false;
    // Any frame from the cloud is proof of life; the keepalive below reads it.
    let lastInbound = Date.now();

    ws.on("open", () => {
      const info = this.#o.adapter.info();
      const binary = this.#o.binary !== false && agentBinaryEnabled();
      this.#binary = false;
      ws.send(encode({ t: "hello", roomToken: this.#o.roomToken, info, ...(binary ? { binary: true } : {}) } as unknown as Record<string, unknown>));
    });
    ws.on("message", (data, isBinary) => {
      lastInbound = Date.now();
      let m: CloudToAgent;
      if (isBinary) {
        // gate-data-plane #06: a negotiated `ssh.data` — the envelope's header plus the raw bytes.
        const bin = decodeAgentBinary(data as Buffer);
        if (!bin) return;
        m = { ...bin.header, payload: { ...bin.header.payload, bytes: bin.bytes } } as unknown as CloudToAgent;
      } else {
        try {
          m = JSON.parse(String(data)) as CloudToAgent;
        } catch {
          return;
        }
      }
      if (!helloed && m.t === "hello") {
        helloed = true;
        this.#binary = m.binary === true;
        this.#attempt = 0;
        this.#devices = m.devices ?? [];
        this.#limits = m.limits ?? undefined;
        this.#log(`cloud hello: room ${m.roomId} (${m.roomName}), ${this.#devices.length} device(s)${this.#binary ? ", binary ssh.data" : ""}`);
        this.#o.adapter.onDevices(this.#devices);
        this.#o.adapter.onCloudHello?.(m);
        this.#firstHello();
        return;
      }
      switch (m.t) {
        case "room.update":
          this.#devices = m.devices ?? [];
          this.#o.adapter.onDevices(this.#devices);
          return;
        case "frame":
          void this.#o.adapter.onFrame(m.device, m.payload);
          return;
        case "pair.request": {
          const ask: PairAsk = { requestId: m.requestId, device: m.device, scope: m.scope };
          void Promise.resolve(this.#o.adapter.onPairAsk(ask)).then((ok) => this.respond(ask.requestId, ok));
          return;
        }
        default:
          return;
      }
    });
    ws.on("error", (e) => this.#log(`ws error: ${e.message}`));
    ws.on("close", (code: number, reason: Buffer) => {
      if (this.#stop) return;
      // The gate removed this room: the token is gone for good. Redialing it would only
      // pile failed hellos onto this network's address (five of them block it for a minute).
      if (code === 4001 && reason.toString() === "unknown room token") {
        this.#unpaired = true;
        this.#log("cloud refused the room token: this host is no longer paired — run `herdgate pair` again");
        return;
      }
      const min = this.#o.backoff?.minMs ?? 1_000;
      const max = this.#o.backoff?.maxMs ?? 30_000;
      const wait = Math.min(max, min * 2 ** this.#attempt) + Math.random() * 500;
      this.#attempt += 1;
      this.#log(`disconnected; retry in ${Math.round(wait)}ms`);
      setTimeout(() => this.#connect(), wait);
    });

    // Keepalive with a verdict. The ping alone was not one: a path that died without a
    // reset leaves the socket "OPEN" and TCP retransmitting for ~15–30 minutes, so the host
    // kept believing it was published while the gate (8 s heartbeat) had dropped the room
    // minutes earlier (2026-11-21: tunnel back at 23:11:37, agent redialed at 23:21:04).
    // Three silent intervals ⇒ terminate; `close` owns the redial and its backoff.
    // (unref: a timer alone must not hold the process.)
    const keepaliveMs = this.#o.keepaliveMs ?? 25_000;
    const iv = setInterval(() => {
      if (ws.readyState !== WebSocket.OPEN) return clearInterval(iv);
      ws.send(encode({ t: "ping", n: Date.now() } as unknown as Record<string, unknown>));
      const silent = Date.now() - lastInbound;
      if (silent > 3 * keepaliveMs) {
        clearInterval(iv);
        this.#log(`cloud silent for ${Math.round(silent / 1000)}s; redialing`);
        ws.terminate();
      }
    }, keepaliveMs);
    iv.unref?.();
  }
}

/**
 * Host provisioning (device flow): mint a code, surface it to the human, poll
 * until an account approves it, return the room token. Store that token — it is
 * the host's long-lived credential (revoke = re-provision).
 */
export async function provision(o: {
  baseUrl: string; // http(s)://host[:port]
  name: string;
  onCode?: (info: { url: string; code: string }) => void;
  pollMs?: number;
  timeoutMs?: number;
}): Promise<{ roomToken: string; roomId: string }> {
  const res = await fetch(`${o.baseUrl.replace(/\/$/, "")}/v1/agent/code`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: o.name }),
  });
  if (!res.ok) throw new Error(`agent/code: ${res.status}`);
  const minted = (await res.json()) as { code: string; url: string };
  // Both fields go to the caller: the url to click, the code for the pairing QR
  // (see ../agent/qr.ts — the PWA opens with `#pair=<code>` prefilled).
  (o.onCode ?? ((i) => console.log(`pair this host: ${i.url}`)))({ url: minted.url, code: minted.code });
  const deadline = Date.now() + (o.timeoutMs ?? 11 * 60_000);
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, o.pollMs ?? 3_000));
    const st = (await (await fetch(`${o.baseUrl.replace(/\/$/, "")}/v1/agent/code/${minted.code}/status`)).json()) as {
      status: string;
      roomToken?: string;
      roomId?: string;
    };
    if (st.status === "approved" && st.roomToken) return { roomToken: st.roomToken, roomId: st.roomId! };
    if (st.status === "unknown") throw new Error("pairing code expired or unknown");
  }
  throw new Error("pairing timed out");
}
