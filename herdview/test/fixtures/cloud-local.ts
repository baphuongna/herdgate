import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCloud } from "../../../src/cloud/gateway.ts";
import { HerdGateAgent } from "../../../src/agent/index.ts";
import { HerdviewAdapter } from "../../../src/host/herdview.ts";
import type { HerdviewCore } from "../../adapter/core.ts";

const OWNER = "local-test-account-token-not-for-production";

/** Real gateway and agent, with either the Herdview host adapter or an injected core over fakes. */
export async function localCloud(webRoot?: string) {
  const dir = mkdtempSync(join(tmpdir(), "hv-gate-"));
  const path = join(dir, "synthetic.sock");
  const sockets = new Set<Socket>();
  const methods: string[] = [];
  const writeReplies: (() => void)[] = [];
  let snapshot = { version: 1, workspaces: [{ workspace_id: "w1", label: "Before reconnect" }], tabs: [], panes: [] };
  const backend = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    socket.setEncoding("utf8");
    let data = "";
    socket.on("data", (chunk) => {
      data += chunk;
      const nl = data.indexOf("\n");
      if (nl === -1) return;
      const { id, method } = JSON.parse(data.slice(0, nl)) as { id: string; method: string };
      data = data.slice(nl + 1);
      methods.push(method);
      const response = JSON.stringify({ id, result: method === "session.snapshot" ? snapshot : { ok: true } }) + "\n";
      if (method === "events.subscribe") socket.write(response);
      else if (method === "pane.send_text") writeReplies.push(() => socket.end(response));
      else socket.end(response);
    });
  });
  await new Promise<void>((resolve, reject) => backend.once("error", reject).listen(path, resolve));
  const oldHome = process.env.HOME;
  const oldSocket = process.env.HERDR_SOCKET_PATH;
  const oldSession = process.env.HERDR_SESSION;
  process.env.HOME = dir;
  process.env.HERDR_SOCKET_PATH = path;
  delete process.env.HERDR_SESSION;

  const cloud = await startCloud({ accounts: [{ id: "a", name: "Owner fixture", token: OWNER }], webRoot });
  const base = `http://127.0.0.1:${cloud.port}`;
  const wsBase = `ws://127.0.0.1:${cloud.port}`;
  async function post(path: string, body: Record<string, unknown>) {
    const res = await fetch(base + path, {
      method: "POST", body: JSON.stringify(body), signal: AbortSignal.timeout(2_000),
      headers: { authorization: `Bearer ${OWNER}`, "content-type": "application/json" },
    });
    assert.equal(res.ok, true, `${path} (${res.status})`);
    return res;
  }
  const { code } = await (await post("/v1/agent/code", { name: "Synthetic TUI" })).json() as { code: string };
  await (await post("/v1/agent/approve", { code })).json();
  const { roomToken, roomId } = await fetch(`${base}/v1/agent/code/${code}/status`, {
    signal: AbortSignal.timeout(2_000),
  }).then((res) => res.json()) as { roomToken: string; roomId: string };
  let host: HerdGateAgent | null = null;
  let stopAdapter: (() => void) | undefined;
  const stopHost = () => {
    host?.stop();
    stopAdapter?.();
    host = null;
    stopAdapter = undefined;
  };
  return {
    base, endpoint: `${wsBase}/v1/device/ws`, roomId, methods,
    releaseWriteReplies: () => { for (const reply of writeReplies.splice(0)) reply(); },
    loadOwner: (flow: { start(token: string): void }) => flow.start(OWNER),
    ownerLeaked: (text: string) => text.includes(OWNER),
    setSnapshot: (name: string) => { snapshot = { ...snapshot, workspaces: [{ workspace_id: "w1", label: name }] }; },
    async startHost(allowAct: boolean, core?: HerdviewCore) {
      stopHost();
      if (core) {
        const agent = new HerdGateAgent({ endpoint: `${wsBase}/v1/agent/ws`, roomToken, adapter: {
          info: () => ({ name: "herdview fixture", version: "0" }),
          onPairAsk: () => allowAct,
          onDevices: () => {},
          onFrame: (device, payload) => core.handle({ device, scope: agent.scopeOf(device) ?? "read", send: (response) => agent.send(device, response) }, payload),
        } });
        host = agent;
        stopAdapter = () => core.close();
      } else {
        const adapter = new HerdviewAdapter({ backends: ["tui"], allowAct });
        host = new HerdGateAgent({ endpoint: `${wsBase}/v1/agent/ws`, roomToken, adapter });
        adapter.attach(host);
        adapter.start();
        stopAdapter = () => adapter.stop();
      }
      host.start();
      await host.firstHello;
      return host;
    },
    stopHost,
    revoke: async (device: string) => { await (await post("/v1/device/revoke", { device })).json(); },
    withdrawAct: async (device: string) => { await (await post("/v1/device/scope", { device, scope: "read" })).json(); },
    async close() {
      stopHost();
      await cloud.close();
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => backend.close(() => resolve()));
      rmSync(dir, { recursive: true, force: true });
      for (const [key, value] of [["HOME", oldHome], ["HERDR_SOCKET_PATH", oldSocket], ["HERDR_SESSION", oldSession]] as const) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    },
  };
}
