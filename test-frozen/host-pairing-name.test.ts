/**
 * A pairing name a stranger mints is cleaned at the mint (`cleanName`, the same rule as room/device
 * renames): trimmed, 1–64 characters, no control/format characters — else `"host"`. Before, the route
 * only trimmed and sliced, so a newline or ESC could ride into the pending list, the room name, the
 * log line an owner approves and every roster after.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { startCloud } from "../src/cloud/gateway.ts";

const TOKEN = "host-pairing-name-owner";
const OWNER = { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" };

test("host pairing names: cleanName at the mint — control characters fall back to `host`, a clean name is kept trimmed", async () => {
  const lines: string[] = [];
  const cloud = await startCloud({ accounts: [{ id: "a", name: "owner", token: TOKEN }], trustedProxy: true, realIpHeader: "X-Client-Ip", log: (l) => lines.push(l) });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    let n = 0;
    const mint = async (name: unknown): Promise<{ code: string }> => {
      const r = await fetch(base + "/v1/agent/code", {
        method: "POST", headers: { "content-type": "application/json", "X-Client-Ip": `203.0.113.${(n += 1)}` }, body: JSON.stringify({ name }),
      });
      assert.equal(r.status, 200);
      return await r.json() as { code: string };
    };
    const status = async (code: string) => await (await fetch(`${base}/v1/agent/code/${code}/status`)).json() as { status: string; hostName?: string; roomId?: string };
    const approve = async (code: string) => {
      const r = await fetch(base + "/v1/agent/approve", { method: "POST", headers: OWNER, body: JSON.stringify({ code }) });
      assert.equal(r.status, 200);
      return await r.json() as { roomId: string; name: string };
    };

    // Newline, ESC, an over-long name and no name are all refused by `cleanName`: the fallback is `host`.
    for (const [what, name] of [
      ["a newline and a forged log line", "laptop\nroom r_fake (injected) approved by owner"],
      ["an ESC sequence", "\x1b[31mlaptop"],
      ["a name over 64 characters", "x".repeat(65)],
      ["no name at all", undefined],
    ] as const) {
      const { code } = await mint(name);
      assert.equal((await status(code)).hostName, "host", `${what}: the pending entry says host`);
      const ok = await approve(code);
      assert.equal(ok.name, "host", `${what}: the room is named host`);
      assert.equal((await status(code)).hostName, "host", `${what}: the approved answer says host too`);
    }
    // A clean name is kept, trimmed — in the pending entry and in the room the owner approves.
    const clean = await mint("  My Laptop  ");
    assert.equal((await status(clean.code)).hostName, "My Laptop");
    assert.equal((await approve(clean.code)).name, "My Laptop");

    assert.ok(!lines.some((l) => l.includes("\n") || l.includes("\r")), "a name can never split a log line");
    assert.ok(!lines.some((l) => l.includes("\x1b") || l.includes("r_fake")), "nor inject terminal control or text");
    assert.ok(lines.some((l) => l.includes("(host) approved by owner")), "the approval line names the clean room");
  } finally {
    await cloud.close();
  }
});
