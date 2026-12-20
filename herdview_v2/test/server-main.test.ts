// `herdgate view` starts this server and waits for its `listening on …` line, or for the process's end. A port
// that is taken is said and ends the start. Next keeps a process alive after an uncaught error, so without the
// server's own handling that end would never come and the view would wait out its whole start timeout.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const entry = join(root, "server/main.ts");
const built = existsSync(join(root, ".next", "BUILD_ID")) && existsSync(join(root, "node_modules", "next", "package.json"));

test("server-main: a taken port is said and the start ends there", { timeout: 30_000, skip: !built && "run npm ci && npm run build first" }, async (t) => {
  const busy = createServer();
  busy.listen(0, "127.0.0.1");
  await new Promise<void>((done) => busy.once("listening", done));
  t.after(() => busy.close());
  const port = (busy.address() as AddressInfo).port;
  const startedAt = Date.now();
  const run = spawnSync(process.execPath, [entry], { encoding: "utf8", timeout: 20_000, env: { ...process.env, HERDVIEW_V2_PORT: String(port), HERDVIEW_BACKENDS: "" } });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, new RegExp(`cannot listen on 127\\.0\\.0\\.1:${port}: EADDRINUSE`));
  assert.ok(Date.now() - startedAt < 15_000, `the start ended in ${Date.now() - startedAt} ms`);
});
