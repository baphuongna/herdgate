/*
 * Slice S7a, F27: the agent manifests Herdr reports (`server.agent_manifests`). The fixture below is one
 * sanitized `agent_manifest_status` answer in the shape herdr 0.9.5 (protocol 22) actually sends; the
 * assertions are about what the panel is allowed to claim with it — a version and a warning, never an
 * installation check.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { agentManifestsOf } from "../src/lib/model.ts";
import { Session } from "../src/lib/client/session.ts";
import type { TransportHandlers, TransportStatus } from "../src/lib/client/transport.ts";
import { LIMITS, type DevicePayload, type Hello, type Rpc } from "../src/lib/protocol/hv.ts";

const answer = {
  type: "agent_manifest_status",
  last_check_unix: 1_796_000_000,
  last_result: "checked",
  manifests: [
    {
      agent: "zebra",
      source: "remote:/fixture/agent-detection/remote/zebra.toml",
      source_kind: "remote",
      active_version: "2026.10.01.1",
      cached_remote_version: "2026.10.01.1",
      local_override_shadowing_remote: false,
      remote_update_result: "current",
      remote_last_checked_unix: 1_796_000_000,
    },
    {
      agent: "alpha",
      source: "local:/fixture/config/agents/alpha.toml",
      source_kind: "local",
      local_override_shadowing_remote: true,
      warning: "local definition shadows the remote one",
    },
    {
      agent: "broken",
      source: "remote:/fixture/agent-detection/remote/broken.toml",
      source_kind: "remote",
      remote_update_error: "network unreachable",
      local_override_shadowing_remote: false,
    },
  ],
};

test("manifests map to rows with the version, source kind and warning Herdr sent", () => {
  const rows = agentManifestsOf(answer);
  assert.deepEqual(rows.map((row) => row.agent), ["alpha", "broken", "zebra"], "ordered by agent name");
  assert.deepEqual(rows[2], {
    agent: "zebra",
    source: "remote:/fixture/agent-detection/remote/zebra.toml",
    sourceKind: "remote",
    activeVersion: "2026.10.01.1",
    cachedRemoteVersion: "2026.10.01.1",
    remoteUpdateResult: "current",
    localOverrideShadowingRemote: false,
  });
  assert.equal(rows[0]?.warning, "local definition shadows the remote one");
  assert.equal(rows[0]?.localOverrideShadowingRemote, true);
  assert.equal(rows[0]?.activeVersion, undefined, "a local manifest Herdr sent no version for has none");
  assert.equal(rows[1]?.remoteUpdateError, "network unreachable");
});

test("anything that is not a manifest answer is no rows, not a guess", () => {
  assert.deepEqual(agentManifestsOf(null), []);
  assert.deepEqual(agentManifestsOf("nope"), []);
  assert.deepEqual(agentManifestsOf({}), []);
  assert.deepEqual(agentManifestsOf({ type: "something_else", manifests: [] }), []);
  assert.deepEqual(agentManifestsOf({ manifests: [{ agent: "no-source" }, { source: "no-agent" }, "row"] }), [], "a row without both fields is dropped");
  // The adapter may hand the answer through wrapped; both shapes are read.
  assert.equal(agentManifestsOf({ result: answer }).length, 3);
});

// ---- the session's one read per inventory, and its own "check again" ----

function fake(methodResults: { manifests?: unknown; fail?: string }) {
  let handlers: TransportHandlers;
  let status: TransportStatus = "idle";
  const wire: DevicePayload[] = [];
  const hello: Hello = {
    hv: 1, kind: "hello", scope: "read", limits: LIMITS,
    backends: [{ backend: "hc", online: true }, { backend: "tui", online: true }],
  };
  const reply = (req: Rpc, result: unknown) => handlers.onPayload({ hv: 1, kind: "rpc.result", id: req.id, ok: true, result });
  return {
    hello, wire,
    calls: (method: string) => wire.filter((payload): payload is Rpc => payload.kind === "rpc" && payload.method === method),
    opener: (_url: string, _token: string | null, incoming: TransportHandlers) => {
      handlers = incoming;
      status = "connecting";
      handlers.onStatus(status);
      return {
        get status() { return status; },
        close() {},
        send(payload: DevicePayload) {
          if (status !== "online") return false;
          wire.push(payload);
          if (payload.kind !== "rpc") return true;
          if (payload.method === "session.snapshot") reply(payload, { snapshot: { panes: [{ pane_id: "p1", workspace_id: "w", tab_id: "t" }], workspaces: [{ workspace_id: "w" }], tabs: [{ tab_id: "t", workspace_id: "w" }] } });
          else if (payload.method === "terminal.list") reply(payload, { terminals: [] });
          else if (payload.method === "server.agent_manifests") {
            if (methodResults.fail) handlers.onPayload({ hv: 1, kind: "rpc.result", id: payload.id, ok: false, error: { code: "backend_error", message: methodResults.fail, backend: "tui" } });
            else reply(payload, methodResults.manifests ?? answer);
          } else reply(payload, {});
          return true;
        },
      };
    },
    online() {
      status = "online";
      handlers.onStatus(status);
      handlers.onHello(hello);
    },
  };
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
async function settle(session: Session): Promise<void> {
  for (let i = 0; i < 20; i++) await tick();
  assert.equal(session.state.syncStatus, "ready");
}

function connected(t: TestContext, link: ReturnType<typeof fake>): Session {
  const session = new Session();
  t.after(() => session.disconnect());
  session.connect("ws://mock", null, link.opener);
  return session;
}

test("an inventory on its own sends no manifest read; the panel asks once for it", async (t) => {
  const link = fake({});
  const session = connected(t, link);
  link.online();
  await settle(session);
  assert.equal(link.calls("server.agent_manifests").length, 0, "the session itself never asks for manifests");
  // What the panel's effect does for a `current` inventory.
  await session.refreshAgentManifests();
  assert.equal(link.calls("server.agent_manifests").length, 1, "the panel asks once for that inventory");
  assert.equal(session.state.agentManifests.forSnapshot, session.state.snapshotAt, "the answer is bound to the snapshot that asked for it");
  assert.equal(session.state.agentManifests.rows.length, 3);
  assert.notEqual(session.state.agentManifests.at, null);
  assert.equal(session.state.agentManifests.error, null);
  // A second, explicit read is the panel's "Check again" and does not need a new inventory.
  await session.refreshAgentManifests();
  assert.equal(link.calls("server.agent_manifests").length, 2);
});

test("a failed manifest read is reported and never made the inventory stale", async (t) => {
  const link = fake({ fail: "herdr said no" });
  const session = connected(t, link);
  link.online();
  await settle(session);
  await session.refreshAgentManifests();
  assert.equal(session.state.agentManifests.rows.length, 0);
  assert.match(session.state.agentManifests.error ?? "", /herdr said no/);
  assert.equal(session.state.inventory.tui, "current", "the manifests are not part of the inventory's freshness");
});

test("no manifest read is sent when the Herdr TUI is not connected", async (t) => {
  const link = fake({});
  link.hello.backends = [{ backend: "hc", online: true }, { backend: "tui", online: false }];
  const session = connected(t, link);
  link.online();
  await tick();
  await session.refreshAgentManifests();
  assert.equal(link.calls("server.agent_manifests").length, 0, "herdr-core has no such method, so nothing is asked");
});
