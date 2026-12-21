// User story 29: the operator serves a production build only - Next's, or the static build an npm install carries
// where HERDVIEW_V2_STATIC names it (architecture review ticket 09: an operator unit may run from an install, where
// there is no checkout and no .next). Refusing dev mode happens before any password file or port is read, so a bare
// `--dev` is enough to prove it.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { until } from "./helpers.ts";

const entry = fileURLToPath(new URL("../server/operator-main.ts", import.meta.url));

test("operator-main refuses --dev and HERDVIEW_OPERATOR_DEV", () => {
  for (const [args, env] of [[["--dev"], {}], [[], { HERDVIEW_OPERATOR_DEV: "1" }]] as const) {
    const run = spawnSync(process.execPath, [entry, ...args], { encoding: "utf8", timeout: 20_000, env: { ...process.env, ...env } });
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /refuses dev mode/);
  }
});

test("operator-main serves the static build HERDVIEW_V2_STATIC names, with no .next anywhere - and without it, a checkout with no build is refused", { timeout: 30_000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hv-operator-static-"));
  // A build directory as test/static-app.test.ts builds one: the documents the server tells apart, and its hash record.
  const webRoot = join(dir, "out-pkg");
  mkdirSync(join(webRoot, "_next", "static", "chunks"), { recursive: true });
  for (const [name, body] of Object.entries({ "index.html": "ROOT", "_not-found.html": "NOTFOUND", "shell.json": "{}", "sw.js": "// worker", "_next/static/chunks/a.js": "// a" })) {
    writeFileSync(join(webRoot, name), body);
  }
  writeFileSync(join(webRoot, "csp-hashes.json"), JSON.stringify({ "/": ["'sha256-root'"], "/_not-found": ["'sha256-missing'"] }));
  const password = "fixture-" + "s".repeat(32);
  const passwordFile = join(dir, "password");
  writeFileSync(passwordFile, password, { mode: 0o600 });
  const noBuild = join(dir, "no-build-here");
  mkdirSync(noBuild);
  const env = {
    HERDVIEW_OPERATOR_PASSWORD_FILE: passwordFile, HERDVIEW_OPERATOR_PORT: "", HERDVIEW_OPERATOR_ORIGIN: "https://operator.example.test",
    HERDVIEW_OPERATOR_RESIDENT: "1", HERDVIEW_DEVICE_STORE: "0", HERDVIEW_BACKENDS: "", HERDVIEW_HERDR_BIN: "", HERDGATE_HERDR_BIN: "",
    HERDVIEW_OPERATOR_DIR: noBuild,
  };
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  // Without a static build, a directory with no .next/BUILD_ID is refused as before.
  const refused = spawnSync(process.execPath, [entry], { encoding: "utf8", timeout: 20_000, env: { ...process.env, ...env } });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /Build the terminal app first/);

  const port = await new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });
  const child = spawn(process.execPath, [entry], { env: { ...process.env, ...env, HERDVIEW_OPERATOR_PORT: String(port), HERDVIEW_V2_STATIC: webRoot }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "", err = "";
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => { out += chunk; });
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => { err += chunk; });
  t.after(() => { child.kill("SIGTERM"); });
  await until(() => /Herdview operator ready/.test(out) || child.exitCode !== null, 15_000);
  assert.match(out, new RegExp(`Herdview operator ready on 127\\.0\\.0\\.1:${port}; resident`), err);

  // The tunnel's headers: the operator serves https only, and checks each request's host against its origin.
  const origin = "https://operator.example.test";
  const forwarded = { host: new URL(origin).host, "cf-visitor": '{"scheme":"https"}', "x-forwarded-proto": "https" };
  const call = (path: string, headers: Record<string, string> = {}, body?: string) => new Promise<{ status: number; cookie?: string; body: string; cache?: string }>((resolve, reject) => {
    const req = request(`http://127.0.0.1:${port}${path}`, { method: body === undefined ? "GET" : "POST", headers: { ...forwarded, ...headers, ...(body === undefined ? {} : { "content-type": "application/x-www-form-urlencoded" }) } }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => { text += chunk; });
      res.on("end", () => resolve({ status: res.statusCode!, cookie: res.headers["set-cookie"]?.[0], body: text, cache: res.headers["cache-control"] }));
    });
    req.on("error", reject);
    req.end(body);
  });
  const page = await call("/");
  assert.deepEqual([page.status, /__operator\/login/.test(page.body)], [200, true], "the password page, before any password");
  const signed = await call("/__operator/login", { origin }, new URLSearchParams({ password }).toString());
  assert.equal(signed.status, 303, "the sign-in through the static build's operator is the same");
  const cookie = signed.cookie!.split(";", 1)[0]!;
  const withSession = (path: string) => call(path, { cookie });
  assert.deepEqual([await withSession("/"), await withSession("/nope")].map((r) => [r.status, r.body]), [[200, "ROOT"], [404, "NOTFOUND"]], "the build's own documents and its 404, behind the password");
  assert.equal((await withSession("/")).cache, "private, no-store", "a document stays private, no-store");
  const hashed = await withSession("/_next/static/chunks/a.js");
  assert.deepEqual([hashed.status, hashed.body, hashed.cache], [200, "// a", "public, max-age=31536000, immutable"], "a hashed asset keeps its tier");
  const missingAsset = await withSession("/_next/static/nope.js");
  assert.deepEqual([missingAsset.status, missingAsset.cache], [404, "private, no-store"], "a missing hashed asset is never cacheable");
  assert.equal((await call("/index.html")).status, 401, "and nothing of the build without the session");});
