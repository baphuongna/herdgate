import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import WebSocket from "ws";
import { loadFrontendConfig, startFrontend } from "../src/frontend/supervisor.ts";

const ovis = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR;
const bun = process.env.HERDGATE_FRONTEND_TEST_BUN;

test("real Ovis through proxy: health, built shell, observe role-ack and snapshot", {
  skip: ovis && bun ? false : "requires HERDGATE_FRONTEND_TEST_OVIS_DIR and HERDGATE_FRONTEND_TEST_BUN (built pinned Ovis and Bun)",
  timeout: 45_000,
}, async (t) => {
  const root = mkdtempSync(join(tmpdir(), "hg-f2b-live-"));
  for (const subdir of ["home", "tmp"]) mkdirSync(join(root, subdir), { mode: 0o700 });
  const config = loadFrontendConfig({
    PATH: process.env.PATH,
    HOME: join(root, "home"), TMPDIR: join(root, "tmp"), LANG: process.env.LANG,
    XDG_CONFIG_HOME: join(root, "home", ".config"), XDG_STATE_HOME: join(root, "state"),
    HERDR_SOCKET: process.env.HERDR_SOCKET ?? join(homedir(), ".config", "herdr", "herdr.sock"),
    HERDGATE_FRONTEND_BUN: bun, HERDGATE_FRONTEND_OVIS_DIR: ovis,
    HERDGATE_FRONTEND_STATE_DIR: join(root, "frontend"), HERDGATE_FRONTEND_PORT: "0", HERDGATE_FRONTEND_OVIS_PORT: "0",
    HERDGATE_FRONTEND_LOCAL_LOGIN: "1",
  });
  try {
    const service = await startFrontend(config, { readyTimeoutMs: 5_000, waitBackoff: async () => {} });
    try {
      assert.ok(service.status().status === "ready", service.status().reason ?? "Ovis not ready");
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
      assert.equal((await health.json() as { ok?: boolean }).ok, true);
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
    } finally { await service.close(); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});
