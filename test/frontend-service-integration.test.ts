import assert from "node:assert/strict";
import test from "node:test";
import WebSocket from "ws";

const runtime = "../scripts/frontend/fixture-runtime.mjs";

const ovis = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR;
const bun = process.env.HERDGATE_FRONTEND_TEST_BUN;

test("real Ovis on a private fixture: health, built shell, observe role-ack and snapshot", {
  skip: ovis && bun ? false : "requires HERDGATE_FRONTEND_TEST_OVIS_DIR and HERDGATE_FRONTEND_TEST_BUN (built pinned Ovis and Bun)",
  timeout: 45_000,
}, async (t) => {
  const { scope, fixtureHerdr, fixtureFrontend } = await import(runtime);
  const run = scope();
  try {
    const fixture = await fixtureHerdr(run, { name: "service" });
    const service = await fixtureFrontend(run, fixture, "watch", { bun, ovis, localLogin: true });
    const origin = service.origin;
    const signal = AbortSignal.timeout(8_000);
    const auth = await fetch(`${origin}/herdgate/login`, {
      method: "POST", signal, headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ code: service.issueLoginCode() }),
    });
    assert.equal(auth.status, 200);
    await auth.arrayBuffer();
    const cookie = auth.headers.get("set-cookie")?.split(";", 1)[0];
    assert.ok(cookie, "login supplied a session cookie");
    const health = await fetch(`${origin}/api/health`, { headers: { cookie }, signal });
    assert.equal(health.status, 200);
    const h = await health.json() as { ok?: boolean; auth?: { via?: string; role?: string } };
    assert.deepEqual([h.ok, h.auth?.via, h.auth?.role], [true, "herdgate", "watch"]);
    const shell = await fetch(origin, { headers: { cookie }, signal });
    assert.equal(shell.status, 200);
    assert.ok(/<html[\s>]/i.test(await shell.text()), "Ovis served HTML, not the missing-build placeholder");
    assert.ok(shell.headers.has("content-security-policy"), "upstream CSP is forwarded");

    const ws = new WebSocket(`${origin.replace(/^http/, "ws")}/ws`, { headers: { origin, cookie }, handshakeTimeout: 5_000 });
    try {
      const counts = await new Promise<{ ack: number; snapshot: number }>((resolve, reject) => {
        const seen = { ack: 0, snapshot: 0 };
        const timer = setTimeout(() => { reject(new Error(`missing read-only WS frames: ${JSON.stringify(seen)}`)); }, 5_000);
        ws.once("close", () => { clearTimeout(timer); reject(new Error("Ovis WS closed")); });
        ws.once("error", () => { clearTimeout(timer); reject(new Error("Ovis WS failed")); });
        ws.once("open", () => ws.send(JSON.stringify({ type: "role", mode: "observe" })));
        ws.on("message", (data) => {
          const frame = JSON.parse(String(data)) as { type?: string; mode?: string };
          if (frame.type === "role-ack" && frame.mode === "observe") seen.ack++;
          if (frame.type === "snapshot") seen.snapshot++;
          if (seen.ack && seen.snapshot) { clearTimeout(timer); resolve(seen); }
        });
      });
      t.diagnostic(`real Ovis frame counts: role-ack=${counts.ack}, snapshot=${counts.snapshot}; application write frames=0`);
    } finally { ws.terminate(); }
  } finally { assert.equal(await run.close(), true, "private service cleanup"); }
});
