import assert from "node:assert/strict";
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileManifest } from "../scripts/frontend/vendor-manifest.mjs";

const root = join(import.meta.dirname, "..");
const enabled = process.env.HERDGATE_FRONTEND_BUILD === "1";
const skip = !enabled && "set HERDGATE_FRONTEND_BUILD=1 with the local Ovis toolchain and bwrap to run frontend build tests";
const cache = process.env.HERDGATE_FRONTEND_TOOLCHAIN ?? join(process.env.HOME!, ".cache/herdgate-console-toolchain");

function start(cwd: string, args: string[], env = process.env) {
  const log = join(mkdtempSync(join(tmpdir(), "hg-frontend-test-")), "build.log");
  const fd = openSync(log, "w", 0o600);
  let child: ChildProcess;
  try {
    child = spawn(join(cwd, "scripts/frontend/build-frontend.sh"), args, { cwd, env, stdio: ["ignore", fd, fd] });
  } finally {
    closeSync(fd);
  }
  let ended = false;
  const result = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => { ended = true; resolve({ code, signal }); });
  });
  async function wait(timeoutMs: number) {
    const deadline = new AbortController();
    try {
      return await Promise.race([result, sleep(timeoutMs, undefined, { signal: deadline.signal }).then(() => {
        child.kill("SIGTERM");
        return Promise.race([result, sleep(7000, undefined, { signal: deadline.signal }).then(() => {
          child.kill("SIGKILL");
          throw new Error(`Frontend build did not stop after SIGTERM; log: ${log}`);
        })]).then(() => { throw new Error(`Frontend build timed out; log: ${log}`); });
      })]);
    } finally {
      deadline.abort();
    }
  }
  return { child, log, wait, ended: () => ended };
}

test("frontend build: vendor then reference share the Git cache and match their dist manifests", { skip, timeout: 600_000 }, async () => {
  for (const args of [["--check"], ["--check", "--reference"]]) {
    const run = start(root, args);
    assert.equal((await run.wait(280_000)).code, 0, `log: ${run.log}`);
  }
  const sparse = execFileSync("git", ["--git-dir", join(cache, "ovis-build.git"), "config", "--bool", "core.sparseCheckout"], { encoding: "utf8" });
  assert.equal(sparse.trim(), "false", "the reference must disable the effective worktree setting");
});

function fixture() {
  const cwd = mkdtempSync(join(tmpdir(), "hg-frontend-fixture-"));
  const src = join(cwd, "frontend/ovis");
  const toolchain = join(cwd, "toolchain");
  mkdirSync(src, { recursive: true });
  mkdirSync(join(toolchain, "bun-bin"), { recursive: true });
  mkdirSync(join(cwd, "scripts"));
  cpSync(join(root, "scripts/frontend"), join(cwd, "scripts/frontend"), { recursive: true });
  for (const asset of ["ovis-pin.git", "registry-stub.py", "local-registry"]) symlinkSync(join(cache, asset), join(toolchain, asset));
  writeFileSync(join(src, "bun.lock"), "");
  const env = { ...process.env, HERDGATE_FRONTEND_TOOLCHAIN: toolchain };
  const bun = join(toolchain, "bun-bin/bun");
  return { cwd, src, env, bun };
}

function stubBun(path: string, body: string) {
  writeFileSync(path, `#!/bin/bash\nset -eu\nif [[ $1 == --version ]]; then echo 1.4.4; exit; fi\n${body}\n`, { mode: 0o755 });
}

test("frontend build: rejects a checkout dotenv file before running Bun install or Vite", { skip, timeout: 20_000 }, async () => {
  const { cwd, src, env, bun } = fixture();
  try {
    // A synthetic flag, not a credential. Never include its value in diagnostics.
    writeFileSync(join(src, ".env.production.local"), "HERDR_TEST_HOOKS=1\n");
    stubBun(bun, "exit 37");
    const run = start(cwd, [], env);
    assert.equal((await run.wait(10_000)).code, 1, `log: ${run.log}`);
    assert.ok(readFileSync(run.log, "utf8").includes("Checkout dotenv files are not allowed"), `log: ${run.log}`);
    assert.ok(!existsSync(join(src, "node_modules")));
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("frontend build: --check uses a separate manifest for a declared vendor patch", { skip, timeout: 20_000 }, async () => {
  const { cwd, src, env, bun } = fixture();
  try {
    mkdirSync(join(src, "node_modules/vite/bin"), { recursive: true });
    writeFileSync(join(src, "node_modules/vite/bin/vite.js"), "");
    const frontend = join(cwd, "frontend");
    const reference = join(frontend, "DIST-MANIFEST.sha256");
    const baseline = "pristine expectation\n";
    writeFileSync(reference, baseline);
    writeFileSync(join(frontend, "PATCHED-FILES.txt"), "src/example.ts\n");
    const expected = join(cwd, "expected");
    mkdirSync(expected);
    const report = '{"revision":"fe3058a39947f73fdcca3ef50aaacb55dc5f326b","dirty":true}';
    writeFileSync(join(expected, "build.json"), `${report}\n`);
    writeFileSync(join(frontend, "PATCHED-DIST-MANIFEST.sha256"), fileManifest(expected));
    stubBun(bun, `printf '%s\\n' '${report}' > dist/build.json`);
    const run = start(cwd, ["--check"], env);
    assert.equal((await run.wait(10_000)).code, 0, `log: ${run.log}`);
    assert.ok(readFileSync(run.log, "utf8").includes("matches frontend/PATCHED-DIST-MANIFEST.sha256"), `log: ${run.log}`);
    assert.equal(readFileSync(reference, "utf8"), baseline);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

// Check the host PID tree; PIDs seen from inside the sandbox are namespace-local.
function processes() {
  return execFileSync("ps", ["-eo", "pid=,ppid=,stat="], { encoding: "utf8" }).trim().split("\n").map((line) => {
    const [pid, ppid, state] = line.trim().split(/\s+/);
    return { pid: Number(pid), ppid: Number(ppid), state };
  });
}

for (const phase of ["install", "build"]) {
  test(`frontend build: SIGTERM stops and reaps a hung ${phase} sandbox`, { skip, timeout: 22_000 }, async () => {
    const { cwd, src, env, bun } = fixture();
    let run: ReturnType<typeof start> | undefined;
    try {
      if (phase === "build") {
        mkdirSync(join(src, "node_modules/vite/bin"), { recursive: true });
        writeFileSync(join(src, "node_modules/vite/bin/vite.js"), "");
      }
      stubBun(bun, `
[[ $1 == --no-env-file && $GIT_OPTIONAL_LOCKS == 0 ]]
# Actual bwrap bind policy, not permission bits of the host fixture.
if ( : > ./unexpected-write ) 2>/dev/null || ( : > "$GIT_DIR/unexpected-write" ) 2>/dev/null; then exit 38; fi
for dir in node_modules dist "$HOME" "$BUN_INSTALL" "$TMPDIR"; do : > "$dir/bind-probe"; done
trap '' TERM
/usr/bin/sleep 120 &
printf '%s\\n' '${phase}-ready'
wait`);
      run = start(cwd, [], env);
      const deadline = Date.now() + 8_000;
      while (!readFileSync(run.log, "utf8").includes(`${phase}-ready`) && !run.ended() && Date.now() < deadline) await sleep(30);
      assert.ok(readFileSync(run.log, "utf8").includes(`${phase}-ready`), `sandbox did not start; log: ${run.log}`);
      const descendants = [run.child.pid!];
      const table = processes();
      for (const pid of descendants) descendants.push(...table.filter((p) => p.ppid === pid).map((p) => p.pid));
      assert.ok(descendants.length > 2);
      const stopped = Date.now();
      assert.ok(run.child.kill("SIGTERM"));
      assert.deepEqual(await run.wait(6_000), { code: 143, signal: null }, `log: ${run.log}`);
      assert.ok(Date.now() - stopped < 6000);
      const living = processes().filter((p) => descendants.includes(p.pid) && !p.state.startsWith("Z"));
      assert.deepEqual(living, [], "cancelled sandbox left live descendants");
      assert.equal(existsSync(join(src, "node_modules")), phase === "build", "discard only a partial install");
    } finally {
      if (run && !run.ended()) {
        run.child.kill("SIGTERM");
        await run.wait(1000).catch(() => undefined);
      }
      rmSync(cwd, { recursive: true, force: true });
    }
  });
}
