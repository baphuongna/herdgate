// User story 29: the operator serves Next's production build only. Refusing dev mode happens before
// any password file or port is read, so a bare `--dev` is enough to prove it.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../server/operator-main.ts", import.meta.url));

test("operator-main refuses --dev and HERDVIEW_OPERATOR_DEV", () => {
  for (const [args, env] of [[["--dev"], {}], [[], { HERDVIEW_OPERATOR_DEV: "1" }]] as const) {
    const run = spawnSync(process.execPath, [entry, ...args], { encoding: "utf8", timeout: 20_000, env: { ...process.env, ...env } });
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /refuses dev mode/);
  }
});
