import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createMachineCatalog } from "../src/frontend/machine-catalog.ts";

const native = process.env.TEST_HERDR_BIN;
const rows = [
  { id: "1".repeat(32), label: "Fixture enabled", target: "ssh://fixture@enabled.example.invalid:2201", session: "private-session", enabled: true },
  { id: "2".repeat(32), label: "Fixture disabled", target: "disabled.example.invalid", session: "default", enabled: false },
];

test("saved machine catalog projects the native Herdr list, coalesces reads and recovers from unreadable state", { skip: !native }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), "hg-catalog-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, "state/herdr/client");
  const bin = join(root, "bin");
  mkdirSync(dir, { mode: 0o700, recursive: true });
  mkdirSync(bin, { mode: 0o700 });
  symlinkSync(native!, join(bin, "herdr-real"));
  assert.ok(existsSync(join(bin, "herdr-real")), "set TEST_HERDR_BIN to an absolute Herdr executable");
  writeFileSync(join(bin, "herdr"), '#!/bin/sh\n[ "$#" = 3 ] && [ "$1 $2 $3" = "machine list --json" ] || exit 91\n' +
    'printf x >> "$HOME/catalog-calls"\nexec "${0%/*}/herdr-real" "$@"\n', { mode: 0o700 });
  const path = join(dir, "endpoints.json");
  const env = { PATH: `${bin}:/usr/bin:/bin`, HOME: root, XDG_CONFIG_HOME: join(root, "config"), XDG_STATE_HOME: join(root, "state") };
  const save = (ssh: typeof rows) => writeFileSync(path, JSON.stringify({ version: 1, ssh }), { mode: 0o600 });
  const calls = () => readFileSync(join(root, "catalog-calls")).length;
  save(rows);
  assert.equal(JSON.parse(execFileSync(native!, ["machine", "list", "--json"], { env, encoding: "utf8" })).length, 2);
  let tick = 0;
  const list = createMachineCatalog(env, new AbortController().signal, () => tick);
  const [a, b] = await Promise.all([list(), list()]);
  assert.equal(calls(), 1);
  assert.deepEqual(a, b);
  assert.deepEqual(a.map(({ id, ...machine }) => {
    assert.match(id, /^[a-f0-9]{64}$/);
    return machine;
  }), [{ label: rows[0]!.label, enabled: true }, { label: rows[1]!.label, enabled: false }]);
  assert.doesNotMatch(JSON.stringify(a), /\.invalid|private-session/);
  save([{ ...rows[0]!, label: "Renamed fixture" }]);
  assert.deepEqual(await list(), a);
  tick += 5001;
  assert.deepEqual(await list(), [{ ...a[0], label: "Renamed fixture" }]);
  writeFileSync(path, "not JSON");
  tick += 5001;
  await assert.rejects(list());
  await assert.rejects(list());
  assert.equal(calls(), 3, "short negative cache prevents repeated failed spawns");
  tick += 5001;
  save([]);
  assert.deepEqual(await list(), []);
  assert.equal(calls(), 4);
});
