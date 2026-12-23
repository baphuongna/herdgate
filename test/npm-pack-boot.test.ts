/**
 * The npm package, the way its user meets it (spec: docs/specs/2026-11-25-uplift.md F4).
 *
 * Twice now the repo was green while the tarball was not: 0.14.0 shipped without admin.html
 * (a page listed nowhere in `files`), and `herdgate cloud serve` never once ran from an install —
 * Node refuses to strip TypeScript under node_modules. So this test does what a user does: it
 * takes the real tarball, lays it out under node_modules like a registry install, and runs the
 * documented command. What comes out the other side must be a gate: healthz, the PWA shell with
 * its service worker, the admin page, an API that refuses without a token.
 *
 * Runtime dependencies are symlinked from the checkout (the suite is offline); everything the
 * gate IS comes from the tarball alone.
 */

import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { exportTree } from "./util2.ts";

const repo = join(import.meta.dirname, "..");
const host = "gate.fixture.invalid";
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("HERDGATE_") && name !== "NODE_TEST_CONTEXT"));

/** Everything index.html, the service worker and the admin page ask the gate for. */
const SHELL = ["/", "/app.css", "/app.js", "/fuzzy.js", "/e2e.js", "/push-decision.js", "/devicekey.js", "/app.webmanifest", "/sw.js", "/icons/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png"];
const ADMIN = ["/admin", "/admin.css", "/admin.js", "/admin-model.js"];

function get(base: string, path: string, headers: Record<string, string> = {}): Promise<{ status: number; headers: import("node:http").IncomingHttpHeaders; text: string }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(base + path, { method: "GET", headers: { Host: host, ...headers }, signal: AbortSignal.timeout(3000) }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, text: Buffer.concat(chunks).toString("utf8") }));
    });
    req.once("error", reject);
    req.end();
  });
}

test("npm package: laid out like an install and started with `cloud serve`, it is a gate — and `view` serves Herdview v2 from it", { timeout: 900_000, skip: process.platform !== "linux" }, async () => {
  const stage = mkdtempSync(join(tmpdir(), "herdgate-npm-pack-"));
  let child: ChildProcess | undefined;
  let view: ChildProcess | undefined;
  let operator: ChildProcess | undefined;
  const viewState = join(stage, "view-state");
  // Bài học C34: whatever `npm pack` builds must not land in the checkout — only `prepack` (build:cloud, build:view) builds
  // now, and it builds in the copy; the checkout's own compiled cloud, when it has one, must come out untouched.
  const distStamp = ((): number | null => { try { return statSync(join(repo, "dist/cloud-runtime/cloud/main.js")).mtimeMs; } catch { return null; } })();
  try {
    // The real tarball — lifecycle scripts included, as `npm publish` runs them — packed from a copy of the tree
    // (util2.ts's exportTree, with herdview_v2's node_modules copied in: prepack's build:view builds what
    // `herdgate view` serves from an install). Scripts run in the background: npm ≥9 runs them in the foreground by
    // default, and then next build's stdout lands beside the --json document and the document no longer parses. In
    // the background npm holds their output and prints it on stderr only when a script fails.
    const tree = join(stage, "tree");
    exportTree(repo, tree);
    const packed = JSON.parse(execFileSync("npm", ["pack", "--json", "--foreground-scripts=false", "--pack-destination", stage], { cwd: tree, encoding: "utf8", env, timeout: 600_000 }))[0] as { filename: string; files: { path: string }[] };
    const shipped = new Set(packed.files.map((f) => f.path));
    for (const platform of ["darwin", "linux", "win32"]) {
      for (const arch of ["arm64", "x64"]) {
        const binary = platform === "win32" ? "herdr-db.exe" : "herdr-db";
        const directory = `dist/database-explorer/${platform}-${arch}`;
        assert.ok(shipped.has(`${directory}/${binary}`), `the npm package includes the database engine for ${platform}-${arch}`);
        assert.ok(shipped.has(`${directory}/THIRD-PARTY-NOTICES.txt`), `the engine for ${platform}-${arch} includes its notices`);
      }
    }
    if (distStamp !== null) assert.equal(statSync(join(repo, "dist/cloud-runtime/cloud/main.js")).mtimeMs, distStamp, "npm pack rebuilt dist/cloud-runtime in the checkout");
    const packlist = join(stage, "packlist.json");
    writeFileSync(packlist, JSON.stringify([...shipped]));
    // In the copy too: its dry-run packlist is taken where the real tarball was built, so the two agree whatever
    // ignored build output the checkout holds. Its dry run packs the six engine binaries too: minutes, not seconds.
    execFileSync(process.execPath, ["--test", "test/release-shape.test.ts"], {
      cwd: tree, env: { ...env, HG_TEST_BUILT_PACKLIST: packlist }, encoding: "utf8", timeout: 360_000,
    });

    const version = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).version as string;
    const pkg = join(stage, "app", "node_modules", "@bom0792", "herdgate");
    mkdirSync(pkg, { recursive: true });
    execFileSync("tar", ["-xzf", join(stage, packed.filename), "-C", pkg, "--strip-components=1"]);
    for (const dep of ["ssh2", "ws", "qrcode-terminal"]) {
      symlinkSync(realpathSync(join(repo, "node_modules", dep)), join(stage, "app", "node_modules", dep), "dir");
    }

    // Herdview v1 and its view runtime left the package (2026-12-20): nothing of them may come back through a glob.
    assert.deepEqual([...shipped].filter((path) => /^(herdview\/|dist\/view-runtime\/)/.test(path)), []);

    // The compiled cloud has to be IN the tarball: Node will not run the .ts entry from there.
    assert.ok(shipped.has("dist/cloud-runtime/cloud/main.js"), "the tarball carries the compiled cloud");
    assert.ok(shipped.has("dist/cloud-runtime/protocol/envelope.js"), "…with its compiled protocol");
    // The standalone host is compiled too, and an install runs no TypeScript at all (ADR 0005): every
    // relative import under dist/host-runtime lands on a file inside the install — the host side of the
    // 0.9.39 lesson, when a plugin imported a file the package did not carry.
    for (const path of ["dist/host-runtime/src/host/main.js", "dist/host-runtime/src/host/mobile-tui.js", "dist/host-runtime/src/protocol/envelope.js"]) {
      assert.ok(shipped.has(path), `the tarball carries ${path}`);
    }
    // (herdapp/ is the Herdgate mods fork — ADR 0006 — and may carry a mod's own .ts; it is not herdgate's.)
    assert.deepEqual([...shipped].filter((p) => !p.startsWith("herdapp/") && (/\.ts$/.test(p) || /(^|\/)tsconfig[^/]*\.json$/.test(p))), [], "no TypeScript source of herdgate's and no tsconfig ships");
    const unresolved = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
      import { readdirSync, readFileSync, existsSync, statSync } from "node:fs"; import { join, dirname, resolve } from "node:path";
      const root = join(${JSON.stringify(pkg)}, "dist/host-runtime"); const bad = [];
      const check = (file) => { for (const m of readFileSync(file, "utf8").matchAll(/(?:\\bfrom|\\bimport)\\s*\\(?\\s*["'](\\.[^"']+)["']/g)) if (!existsSync(resolve(dirname(file), m[1]))) bad.push(file.slice(root.length) + " -> " + m[1]); };
      const walk = (dir) => { for (const n of readdirSync(dir)) { const p = join(dir, n); statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") && check(p); } };
      walk(root); console.log(JSON.stringify(bad));`], { encoding: "utf8" }));
    assert.deepEqual(unresolved, [], "every relative import under dist/host-runtime resolves in the install");
    assert.ok(shipped.has("src/host/mobile-tui-core.mjs"), "the tarball carries the runtime shim the compiled mobile publisher loads");
    // The documented Linux Mobile TUI publisher (`dist/host-runtime/src/host/mobile-tui.js` after 0.21.0), run from
    // the install: its compiled entry finds the TUI Core adapter (src/host/mobile-tui-core.mjs -> plugin/server/)
    // and starts its agent. 0.22.0 shipped it looking for mobile-tui-core.mjs beside itself under
    // dist/host-runtime, and it died with "missing TUI Core adapter" before the agent ever started (the
    // first 0.23.0 build had the same defect and was replaced before the tag, by 205d02c1).
    let mobileLog = "";
    const mobile = spawn(process.execPath, [join(pkg, "dist", "host-runtime", "src", "host", "mobile-tui.js")], {
      cwd: stage, stdio: ["ignore", "pipe", "pipe"],
      env: { ...env, HERDGATE_URL: "https://127.0.0.1:1", HERDGATE_ROOM_TOKEN: "npm-pack-boot-mobile-room", HERDGATE_AGENT_LOOPBACK_PORT: "1" },
    });
    mobile.stdout?.on("data", (chunk) => { mobileLog += String(chunk); });
    mobile.stderr?.on("data", (chunk) => { mobileLog += String(chunk); });
    try {
      for (let i = 0; i < 400 && !/herdgate-mobile-tui: /.test(mobileLog); i++) {
        assert.equal(mobile.exitCode, null, `the compiled mobile publisher exited before its agent started:\n${mobileLog}`);
        await delay(25);
      }
      assert.match(mobileLog, /herdgate-mobile-tui: /, "the compiled mobile publisher gets past its TUI Core adapter and starts its agent");
      assert.doesNotMatch(mobileLog, /missing TUI Core adapter/, "the runtime adapter URL reaches the shipped shim");
    } finally {
      if (mobile.exitCode === null && mobile.signalCode === null) {
        mobile.kill("SIGTERM");
        await once(mobile, "close");
      }
    }
    for (const manifest of ["plugin/herdr-plugin.toml", "plugin/mirror/herdr-plugin.toml", "plugin/agents/herdr-plugin.toml"]) {
      assert.ok(readFileSync(join(pkg, manifest), "utf8").includes(`version = "${version}"`), `${manifest} carries the package version`);
    }
    // Herdview v2 as an install carries it: the server as plain JS, the pages — and nothing else of herdview_v2/.
    for (const path of ["dist/view-v2/herdview_v2/server/main.js", "dist/view-v2/herdview_v2/server/static-app.js", "dist/view-v2/src/cloud/static.js"]) {
      assert.ok(shipped.has(path), `the tarball carries ${path}`);
    }
    for (const path of ["index.html", "csp-hashes.json", "_not-found.html", "shell.json", "sw.js", "machines/_.html"]) {
      assert.ok(shipped.has(`herdview_v2/out-pkg/${path}`), `the tarball carries herdview_v2/out-pkg/${path}`);
    }
    assert.deepEqual([...shipped].filter((path) => /^herdview_v2\/(?!out-pkg\/)/.test(path)), [], "of herdview_v2, only the static build ships");
    // The compiled server reads a host's usage through the package's own plugin/server/quota.mjs — from where
    // tsconfig.view.json puts it, four levels up (a checkout's place is two; the loader tries the checkout's first).
    const quota = execFileSync(process.execPath, ["--input-type=module", "-e",
      `const m = await import(${JSON.stringify(pathToFileURL(join(pkg, "dist/view-v2/herdview_v2/adapter/quota.js")).href)}); console.log(typeof (await m.loadQuotaModule()).readHostQuota);`],
    { cwd: stage, env, encoding: "utf8", timeout: 20_000 });
    assert.equal(quota.trim(), "function", "the compiled server finds the package's usage read");
    const agentsHelp = execFileSync(process.execPath, [join(pkg, "bin", "herdgate.mjs"), "agents", "--help"], { cwd: stage, env, encoding: "utf8", timeout: 5000 });
    assert.match(agentsHelp, /install \[--disabled\]/);
    assert.match(agentsHelp, /uninstall/);
    assert.match(agentsHelp, /advisor\|committee\|handoff <brief \| @file \| ->/);
    assert.match(agentsHelp, /verdict <id> .*accept\|reject\|need evidence\|defer/);
    assert.match(agentsHelp, /history <id> \[--since <time>\]/);
    for (const page of ["admin.html", "admin.js", "admin.css", "admin-model.js", "sw.js", "push-decision.js", "e2e.js", "devicekey.js", "app.webmanifest"]) {
      assert.ok(shipped.has(`src/web/${page}`), `the tarball carries src/web/${page}`);
    }

    const state = join(stage, "state");
    const tokenFile = join(stage, "owner-token");
    writeFileSync(tokenFile, "npm-pack-boot-owner-token\n", { mode: 0o600 });
    const cloudEnv = {
      ...env,
      HERDGATE_ACCOUNT_TOKEN_FILE: tokenFile, HERDGATE_STATE: join(state, "state.json"),
      HERDGATE_PUBLIC_HOST: host, HERDGATE_PUBLIC_URL: `https://${host}`, HERDGATE_PORT: "0", HERDGATE_SSH_PORT: "0",
    };

    // The documented command, from outside the package (a user's shell is never inside it).
    let log = "";
    child = spawn(process.execPath, [join(pkg, "bin", "herdgate.mjs"), "cloud", "serve"], { cwd: stage, env: cloudEnv, stdio: ["ignore", "ignore", "pipe"] });
    child.stderr?.on("data", (chunk) => { log += String(chunk); });
    let base = "";
    for (let i = 0; i < 400 && !base; i++) {
      const port = log.match(/listening on http:\/\/127\.0\.0\.1:(\d+)/)?.[1];
      if (port) base = `http://127.0.0.1:${port}`;
      else {
        assert.equal(child.exitCode, null, `cloud serve exited:\n${log}`);
        await delay(25);
      }
    }
    assert.ok(base, `cloud serve did not come up:\n${log}`);
    assert.doesNotMatch(log, /ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING/, "the install runs; no type-stripping refusal");

    const health = await get(base, "/healthz");
    assert.deepEqual([health.status, health.text, health.headers["x-hg-build"]], [200, "ok", version], "the gate knows its own version from wherever package.json sits");

    for (const path of SHELL) {
      const r = await get(base, path);
      assert.equal(r.status, 200, `the PWA shell serves ${path}`);
    }
    assert.match((await get(base, "/")).text, /<div id="view"><\/div>/, "it is the real shell, not an error page");
    assert.match((await get(base, "/sw.js")).text, /addEventListener\("push"/, "and the real service worker");

    for (const path of ADMIN) {
      const r = await get(base, path);
      assert.equal(r.status, 200, `the admin page serves ${path}`);
      assert.ok(r.headers["content-security-policy"], `${path} under the CSP`);
      assert.equal(r.headers["cache-control"], "no-store", `${path} is never cached stale`);
    }
    assert.match((await get(base, "/admin.js")).text, /push-test/, "the admin client in the tarball is this one");

    const anon = await get(base, "/v1/admin/overview");
    assert.deepEqual([anon.status, anon.headers["cache-control"]], [401, "no-store"], "the API is there and refuses without the owner");
    const owner = await get(base, "/v1/admin/overview", { authorization: "Bearer npm-pack-boot-owner-token" });
    assert.equal(owner.status, 200);
    const overview = JSON.parse(owner.text);
    assert.deepEqual(overview.counts, { rooms: 0, devices: 0, agentsOnline: 0, devicesLive: 0, pendingCodes: 0 });
    assert.equal(overview.gate.health.node, process.version, "the installed gate reports its health");
    assert.match(String((await get(base, "/nope.js")).status === 404 ? "404" : ""), /404/);

    // The other documented command, from the same place: `herdgate view` serves Herdview v2 out of the install — no
    // checkout beside it, no `next` under the install's node_modules (only ssh2, ws and qrcode-terminal were linked).
    let viewLog = "";
    view = spawn(process.execPath, [join(pkg, "bin", "herdgate.mjs"), "view", "--no-open", "--port", "0"], {
      cwd: stage, stdio: ["ignore", "pipe", "pipe"],
      env: { ...env, HERDGATE_VIEW_STATE: viewState, HERDVIEW_DEVICE_STORE: "0", HERDVIEW_BACKENDS: "", HERDVIEW_V2_DIR: "", HERDVIEW_HERDR_BIN: "", HERDGATE_HERDR_BIN: "" },
    });
    view.stdout?.on("data", (chunk) => { viewLog += String(chunk); });
    view.stderr?.on("data", (chunk) => { viewLog += String(chunk); });
    let viewBase = "";
    for (let i = 0; i < 1200 && !viewBase; i++) {
      const port = viewLog.match(/Herdview: http:\/\/127\.0\.0\.1:(\d+)\//)?.[1];
      if (port) viewBase = `http://127.0.0.1:${port}`;
      else {
        assert.equal(view.exitCode, null, `herdgate view exited:\n${viewLog}`);
        await delay(25);
      }
    }
    assert.ok(viewBase, `herdgate view did not come up:\n${viewLog}`);
    assert.match(viewLog, new RegExp(`Herdview v2: ${join(pkg, "herdview_v2", "out-pkg").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`), "it says it serves the package's build");
    assert.doesNotMatch(viewLog, /requires Node\.js 22\.18|is TypeScript/, "plain JS runs on this Node without the TypeScript question");
    const page = await get(viewBase, "/");
    assert.match(String(page.headers["content-security-policy"] ?? ""), /script-src 'self' 'sha256-/, "a document with its own hashes, as the checkout's build serves it");
    assert.equal(page.headers["cache-control"], "no-cache");
    assert.match(String((await get(viewBase, "/machines/one")).headers["content-security-policy"] ?? ""), /sha256-/, "/machines/<id> is the /machines/_ document");
    assert.equal((await get(viewBase, "/shell.json")).status, 200);
    assert.equal((await get(viewBase, "/nope")).status, 404);

    // The operator from the same install (architecture review ticket 09): its entry is compiled with the bridge's, and
    // it serves the package's build where HERDVIEW_V2_STATIC names it - no checkout beside it, no .next anywhere.
    const operatorOrigin = "https://operator.example.test";
    const operatorPassword = "fixture-" + "o".repeat(32);
    const passwordFile = join(stage, "operator-password");
    writeFileSync(passwordFile, operatorPassword, { mode: 0o600 });
    const operatorPort = await new Promise<number>((resolve, reject) => {
      const probe = createServer();
      probe.once("error", reject);
      probe.listen(0, "127.0.0.1", () => {
        const { port } = probe.address() as AddressInfo;
        probe.close(() => resolve(port));
      });
    });
    let operatorLog = "";
    operator = spawn(process.execPath, [join(pkg, "dist", "view-v2", "herdview_v2", "server", "operator-main.js")], {
      cwd: stage, stdio: ["ignore", "pipe", "pipe"],
      env: { ...env, HERDVIEW_OPERATOR_PASSWORD_FILE: passwordFile, HERDVIEW_OPERATOR_PORT: String(operatorPort), HERDVIEW_OPERATOR_ORIGIN: operatorOrigin,
        HERDVIEW_OPERATOR_RESIDENT: "1", HERDVIEW_DEVICE_STORE: "0", HERDVIEW_BACKENDS: "", HERDVIEW_V2_STATIC: join(pkg, "herdview_v2", "out-pkg") },
    });
    operator.stdout?.on("data", (chunk) => { operatorLog += String(chunk); });
    operator.stderr?.on("data", (chunk) => { operatorLog += String(chunk); });
    const operatorBase = `http://127.0.0.1:${operatorPort}`;
    for (let i = 0; i < 1200 && !operatorLog.includes("Herdview operator ready"); i++) {
      assert.equal(operator.exitCode, null, `the operator exited:\n${operatorLog}`);
      await delay(25);
    }
    assert.match(operatorLog, new RegExp(`Herdview operator ready on 127\\.0\\.0\\.1:${operatorPort}; resident`), operatorLog);
    // The tunnel's headers: the operator answers https only, and checks each request's host against its origin.
    // (node's fetch will not send a Host of its own choosing, so these go through http.request.)
    const forwarded = { Host: new URL(operatorOrigin).host, "x-forwarded-proto": "https", "cf-visitor": '{"scheme":"https"}' };
    const through = (path: string, headers: Record<string, string> = {}, body?: string) => new Promise<{ status: number; cookie?: string; text: string; csp: string }>((resolve, reject) => {
      const req = httpRequest(operatorBase + path, { method: body === undefined ? "GET" : "POST", headers: { ...forwarded, ...headers, ...(body === undefined ? {} : { "content-type": "application/x-www-form-urlencoded" }) }, signal: AbortSignal.timeout(3000) }, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, cookie: res.headers["set-cookie"]?.[0], text: Buffer.concat(chunks).toString("utf8"), csp: String(res.headers["content-security-policy"] ?? "") }));
      });
      req.once("error", reject);
      req.end(body);
    });
    const passwordPage = await through("/");
    assert.deepEqual([passwordPage.status, /__operator\/login/.test(passwordPage.text)], [200, true], "the password page, from the package");
    assert.equal((await through("/index.html")).status, 401, "nothing of the build before the password");
    const signedIn = await through("/__operator/login", { origin: operatorOrigin }, new URLSearchParams({ password: operatorPassword }).toString());
    assert.equal(signedIn.status, 303, operatorLog);
    const session = { cookie: signedIn.cookie!.split(";", 1)[0]! };
    const document = await through("/", session);
    assert.deepEqual([document.status, /script-src 'self' 'sha256-/.test(document.csp)], [200, true], "the package's document with its hashes, through the operator");
    assert.equal((await through("/nope", session)).status, 404);
  } finally {
    for (const proc of [view, operator, child]) {
      if (proc && proc.exitCode === null && proc.signalCode === null) {
        const exited = once(proc, "exit");
        proc.kill("SIGTERM");
        const kill = setTimeout(() => proc?.kill("SIGKILL"), 2_500).unref();
        await exited;
        clearTimeout(kill);
      }
    }
    rmSync(stage, { recursive: true, force: true });
  }
});
