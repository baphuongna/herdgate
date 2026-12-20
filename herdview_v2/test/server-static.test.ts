// With HERDVIEW_V2_STATIC set, server/main.ts serves a static build and loads no Next — the way `herdgate view`
// runs it from an npm install (src/host/view.mjs). Every `next` import in the child is refused by
// fixtures/refuse-next.mjs, so the start itself is the proof. The Next mode is test/server-main.test.ts.
import assert from "node:assert/strict";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const entry = join(root, "server/main.ts");
const hook = fileURLToPath(new URL("./fixtures/refuse-next.mjs", import.meta.url));
const env = { HERDVIEW_BACKENDS: "", HERDVIEW_V2_PORT: "0", NODE_OPTIONS: `--import=${hook}` };

/** A static build small enough for the server: one document and the record that names it (`record: null`: no record). */
function build(t: TestContext, { record = JSON.stringify({ "/": ["'sha256-root'"], "/_not-found": [] }) }: { record?: string | null } = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "hv-main-static-"));
  writeFileSync(join(dir, "index.html"), "<html><body>static</body></html>");
  if (record !== null) writeFileSync(join(dir, "csp-hashes.json"), record);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Runs the server to its `listening on …` line; what it said before then is in the failure. */
function start(t: TestContext, dir: string, ...args: string[]): Promise<{ child: ChildProcess; port: number }> {
  const child = spawn(process.execPath, [entry, ...args], { env: { ...process.env, ...env, HERDVIEW_V2_STATIC: dir }, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); });
  return new Promise((done, fail) => {
    let said = "";
    const timer = setTimeout(() => { child.kill("SIGKILL"); fail(new Error(`no listening line in 20 s:\n${said}`)); }, 20_000);
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => {
      said += data;
      const found = /listening on http:\/\/127\.0\.0\.1:(\d+)/.exec(said);
      if (found) { clearTimeout(timer); done({ child, port: Number(found[1]) }); }
    });
    child.once("exit", (code, signal) => { clearTimeout(timer); fail(new Error(`exited (${signal ?? code}) before listening:\n${said}`)); });
  });
}

test("server-main with HERDVIEW_V2_STATIC: starts without Next, answers a document with its hashes, a 404 as the 404 document, and stops on SIGTERM", { timeout: 40_000 }, async (t) => {
  const dir = build(t);
  writeFileSync(join(dir, "_not-found.html"), "<html><body>not found</body></html>");
  const { child, port } = await start(t, dir);
  const page = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy") ?? "", /script-src 'self' 'sha256-root';/);
  assert.equal(await page.text(), "<html><body>static</body></html>");
  const missing = await fetch(`http://127.0.0.1:${port}/nope`);
  assert.equal(missing.status, 404);
  assert.equal(await missing.text(), "<html><body>not found</body></html>");
  const exit = new Promise<number | null>((done) => child.once("exit", (code) => done(code)));
  child.kill("SIGTERM");
  assert.equal(await exit, 0);
});

test("server-main: a static directory without a hash record is refused in the words of what is missing", { timeout: 30_000 }, (t) => {
  const dir = build(t, { record: null });
  const run = spawnSync(process.execPath, [entry], { encoding: "utf8", timeout: 20_000, env: { ...process.env, ...env, HERDVIEW_V2_STATIC: dir } });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr + run.stdout, /no csp-hashes\.json in .*: not a build made with HERDVIEW_V2_PACKAGE=1/);
});

test("server-main: --dev asks for a checkout — a static build has no dev server", { timeout: 30_000 }, (t) => {
  const dir = build(t);
  const run = spawnSync(process.execPath, [entry, "--dev"], { encoding: "utf8", timeout: 20_000, env: { ...process.env, ...env, HERDVIEW_V2_STATIC: dir } });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /--dev needs a checkout with herdview_v2\/; a static build has no dev server/);
});
