/*
 * The herdview host adapter loads its core on first use. A load that fails must not stay cached:
 * the next frame gets a fresh attempt instead of the same rejection until the host restarts.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { HerdviewAdapter } from "../../src/host/herdview.ts";

type Sent = { device: string; payload: Record<string, unknown> };

test("a failed core load is retried on the next frame instead of staying cached", async () => {
  let loads = 0;
  const handled: unknown[] = [];
  const core = { handle: (_ctx: unknown, payload: unknown) => { handled.push(payload); }, close() {}, dropDevice() {} };
  const adapter = new HerdviewAdapter({
    loadCore: () => {
      loads += 1;
      return loads === 1 ? Promise.reject(new Error("module missing")) : Promise.resolve(core as never);
    },
  });
  const sent: Sent[] = [];
  adapter.attach({ send: (device, payload) => { sent.push({ device, payload: payload as Record<string, unknown> }); }, devices: [], scopeOf: () => "act" });

  await adapter.onFrame("d1", { hv: 1, kind: "first" });
  await adapter.onFrame("d1", { hv: 1, kind: "second" });

  assert.equal(loads, 2, "the second frame loads the core again");
  assert.equal(sent[0]?.payload["kind"], "error", "the failed frame is answered with an error");
  assert.deepEqual(handled, [{ hv: 1, kind: "second" }], "the retried frame reaches the core");
});
