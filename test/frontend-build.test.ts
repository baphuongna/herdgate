import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import test from "node:test";

const root = join(import.meta.dirname, "..");

test("frontend build: offline vendor output matches the committed dist manifest", {
  skip: process.env.HERDGATE_FRONTEND_BUILD !== "1" && "set HERDGATE_FRONTEND_BUILD=1 with the local Ovis toolchain and bwrap to run the offline build",
  timeout: 300_000,
}, () => {
  const result = spawnSync(join(root, "scripts/frontend/build-frontend.sh"), ["--check"], {
    cwd: root, encoding: "utf8", timeout: 290_000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});
