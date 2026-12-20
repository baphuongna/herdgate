/**
 * A tunnel for the harnesses: a cloud with its sshd, an agent whose adapter is the real bridge over a
 * stand-in herdr-core, and one `act` device paired over the device leg. `test/tunnel-*.test.ts` drive a
 * real SSH stream through it (slow readers, photos, binary frames) the way a phone does.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { Client } from "ssh2";
import net from "node:net";
import WebSocket from "ws";
import { startCloud, type Cloud, type CloudConfig } from "../src/cloud/gateway.ts";
import { HerdGateAgent } from "../src/agent/index.ts";
import { type AgentAdapter } from "../src/agent/adapter.ts";
import { createSshBridge, type SshBridge } from "../src/host/ssh.ts";
import { encode } from "../src/protocol/envelope.ts";

/** The stand-in herdr-core that blasts BURST_BYTES on `connect` (test/fake-hc-burst.helper.mjs). */
export const FAKE_HC_BURST = join(import.meta.dirname, "fake-hc-burst.helper.mjs");

export interface Tunnel {
  /** `http://127.0.0.1:<port>` of the cloud. */
  base: string;
  accountToken: string;
  roomId: string;
  /** An `act` device paired over the device leg. */
  dev: { id: string; secret: string };
  cloud: Cloud;
  agent: HerdGateAgent;
  bridge: SshBridge;
  /** The cloud's SSH listener (the direct road). */
  sshPort: number;
  /** Every payload the gate delivered to the host (the host's inbox), in order: [device, payload]. */
  hostReceived: { device: string; payload: Record<string, unknown> }[];
  /** Every payload the host sent to the gate for a device, in order. */
  sentToHost: Record<string, unknown>[];
  /** The SSH channels the gate opened on the host: [device, ch]. */
  chans(): [string, string][];
  close(): Promise<void>;
}

export interface TunnelOptions {
  accountToken?: string;
  log?: (line: string) => void;
  /** The stand-in herdr-core; defaults to the burst one. */
  fakeHc?: string;
  /** Extra handling for frames the bridge does not answer. */
  onFrame?: AgentAdapter["onFrame"];
  /** Cloud overrides (`stallMs`, `heartbeatMs`…). */
  cloud?: Partial<CloudConfig>;
  /** Sees every frame the gate delivers to the host, before the bridge answers it. */
  tap?: (device: string, payload: unknown) => void;
  /** Whether the agent asks for binary `ssh.data` (gate-data-plane #06); default true. */
  binary?: boolean;
}

/** Provision one room (the device flow, both ends here): its id and token. */
export async function mintRoom(base: string, accountToken: string, name = "tunnel-host"): Promise<{ roomId: string; roomToken: string }> {
  const json = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }).then((r) => r.json());
  const mint = (await json("POST", "/v1/agent/code", { name })) as { code: string };
  await fetch(`${base}/v1/agent/approve`, { method: "POST", headers: { authorization: `Bearer ${accountToken}`, "content-type": "application/json" }, body: JSON.stringify({ code: mint.code }) });
  const st = (await json("GET", `/v1/agent/code/${mint.code}/status`)) as { roomId?: string; roomToken?: string };
  return { roomId: st.roomId!, roomToken: st.roomToken! };
}

/** Boot the cloud, the agent and the bridge; pair one `act` device. Call `close()` when done. */
export async function startTunnel(o: TunnelOptions = {}): Promise<Tunnel> {
  const accountToken = o.accountToken ?? "tunnel-account-tok";
  const log = o.log ?? (() => {});
  const dir = mkdtempSync(join(tmpdir(), "herdgate-tunnel-"));
  let agent!: HerdGateAgent;
  const bridge = createSshBridge({
    send: (device, payload) => {
      sentToHost.push(payload as Record<string, unknown>);
      return agent.send(device, payload);
    },
    scopeOf: (device) => agent.scopeOf(device),
    log,
    resolveHc: () => "hc",
    spawnImpl: (_bin, args, opts) => spawn(process.execPath, [o.fakeHc ?? FAKE_HC_BURST, ...args], opts),
  });
  const adapter: AgentAdapter = {
    info: () => ({ name: "tunnel-host", version: "0.0.0" }),
    onFrame: (device, payload) => {
      hostReceived.push({ device, payload: payload as Record<string, unknown> });
      o.tap?.(device, payload);
      if (bridge.handle(device, payload)) return;
      o.onFrame?.(device, payload);
    },
    onDevices: () => {},
    onPairAsk: (ask) => ask.scope === "act",
  };
  const hostReceived: { device: string; payload: Record<string, unknown> }[] = [];
  const sentToHost: Record<string, unknown>[] = [];
  const cloud = await startCloud({ ...o.cloud, accounts: [{ id: "a1", name: "owner", token: accountToken }], log, ssh: { port: 0, keyPath: join(dir, "hostkey.json"), ...(o.cloud?.ssh ?? {}) } });
  const base = `http://127.0.0.1:${cloud.port}`;
  const { roomId, roomToken } = await mintRoom(base, accountToken);
  agent = new HerdGateAgent({ endpoint: base.replace("http", "ws") + "/v1/agent/ws", roomToken, adapter, log: () => {}, binary: o.binary });
  agent.start();
  await agent.firstHello;
  const dev = await pairAct(base, accountToken, roomId);
  const sshPort = cloud.ssh?.port ?? 0;
  return {
    base,
    accountToken,
    roomId,
    dev,
    cloud,
    agent,
    bridge,
    sshPort,
    hostReceived,
    sentToHost,
    chans: () => hostReceived.filter((h) => h.payload.op === "ssh.open").map((h) => [h.device, String(h.payload.ch ?? "")]),
    async close() {
      bridge.closeAll();
      agent.stop();
      await cloud.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** Pair one `act` device over the device leg; its socket is closed afterwards (the secret is the credential). */
export async function pairAct(base: string, accountToken: string, roomId: string): Promise<{ id: string; secret: string }> {
  const ws = new WebSocket(base.replace("http", "ws") + "/v1/device/ws");
  await new Promise<void>((res, rej) => { ws.once("open", () => res()); ws.once("error", rej); });
  const granted = new Promise<{ device: { id: string }; deviceSecret?: string }>((res) => {
    ws.on("message", (d) => { const m = JSON.parse(String(d)); if (m.t === "pair.granted") res(m); });
  });
  ws.send(encode({ t: "hello", accountToken, name: "phone" }));
  ws.send(encode({ t: "pair.begin", roomId, name: "phone", scope: "act" }));
  const g = await granted;
  ws.close();
  if (!g.deviceSecret) throw new Error("pair.granted carried no device secret");
  return { id: g.device.id, secret: g.deviceSecret };
}

/** A raw TCP socket to `port` with a small receive buffer, carrying one SSH connection. */
export function dialSsh(port: number, username: string, password: string, rcvbuf = 16 * 1024): Promise<{ conn: Client; sock: net.Socket }> {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    const sock = new net.Socket();
    try { (sock as unknown as { setRecvBufferSize(size: number): void }).setRecvBufferSize(rcvbuf); } catch { /* not supported here */ }
    conn.on("ready", () => resolve({ conn, sock }));
    conn.on("error", reject);
    sock.connect(port, "127.0.0.1", () => conn.connect({ sock, username, password, readyTimeout: 8_000 }));
  });
}
