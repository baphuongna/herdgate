import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { deploy, HERDVIEW, MAX_WINDOW_MS, parseWindow, plan, swapDist } from "../scripts/deploy.mjs";
import { assetsOf, verifyPublic } from "../scripts/verify-public.mjs";

const runScript = fileURLToPath(new URL("../scripts/operator-run.sh", import.meta.url));

test("--expiry is a length a window can hold: 45s, 90m, 2h; never zero, over 2 h, a day, or prose", () => {
  assert.deepEqual(parseWindow("2h"), { ms: MAX_WINDOW_MS, text: "2 hours" });
  assert.deepEqual(parseWindow("90m"), { ms: 90 * 60_000, text: "90 minutes" });
  assert.deepEqual(parseWindow(" 45s "), { ms: 45_000, text: "45 seconds" });
  for (const bad of ["3h", "1d", "0m", "2 h 5m", "soon", "", undefined, null]) assert.throws(() => parseWindow(bad as string), /--expiry/, String(bad));
});

test("swapDist puts a new build in place with two renames and leaves no old copy behind; a first deploy has nothing to replace", () => {
  const dir = mkdtempSync(join(tmpdir(), "hv-deploy-"));
  const dist = join(dir, "dist"), staging = join(dir, "dist.new-1");
  mkdirSync(staging);
  writeFileSync(join(staging, "index.html"), "first");
  swapDist(dist, staging);
  assert.equal(readFileSync(join(dist, "index.html"), "utf8"), "first");
  assert.deepEqual(readdirSync(dir), ["dist"]);
  mkdirSync(staging);
  writeFileSync(join(staging, "index.html"), "second");
  swapDist(dist, staging);
  assert.equal(readFileSync(join(dist, "index.html"), "utf8"), "second");
  assert.deepEqual(readdirSync(dir), ["dist"], "the previous build does not linger");
});

test("assetsOf names what an index.html pulls — scripts, styles, fonts, icons, the manifest — by absolute path only", () => {
  assert.deepEqual(assetsOf('<!doctype html><script type="module" crossorigin src="/assets/index-B0Ed_8It.js"></script>'
    + '<link rel="stylesheet" crossorigin href="/assets/index-D1x.css"><link rel="manifest" href="/manifest.webmanifest">'
    + '<link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="icon" href="/favicon.ico">'
    + '<a href="/other?x=1#y">x</a><img src="data:image/png;base64,xx"><script src="https://cdn.example/x.js"></script>'),
  ["/assets/index-B0Ed_8It.js", "/assets/index-D1x.css", "/manifest.webmanifest", "/apple-touch-icon.png", "/favicon.ico"]);
});

// An authenticated share in memory. `stale` serves bytes that do not match the build on disk.
function publicWindow(dist: string, { stale = false, native = true, resident = false, expiresAt = new Date(Date.now() + 90 * 60_000).toISOString() } = {}) {
  const index = '<!doctype html><script type="module" crossorigin src="/assets/index-abc.js"></script><link rel="stylesheet" crossorigin href="/assets/index-abc.css">';
  writeFileSync(join(dist, "index.html"), index);
  mkdirSync(join(dist, "assets"), { recursive: true });
  writeFileSync(join(dist, "assets", "index-abc.js"), 'console.log("the build on disk")');
  writeFileSync(join(dist, "assets", "index-abc.css"), "body{margin:0}");
  const files = {
    "/shell.json": '{"version":"fixture"}', "/sw.js": "// shell worker",
    "/assets/CatalogView-fixture.js": "// Catalog", "/assets/LabTab-fixture.js": "// Lab",
  } as const;
  for (const [path, body] of Object.entries(files)) writeFileSync(join(dist, path), body);
  const calls: string[] = [];
  const methods: string[] = [];
  let cookie = "";
  const sockets: FakeSocket[] = [];
  const res = (status: number, body = "", headers: Record<string, string> = {}) => ({ status, headers: new Map(Object.entries(headers)), arrayBuffer: async () => new TextEncoder().encode(body).buffer });
  const fetchImpl = (async (url: string | URL, init: RequestInit = {}) => {
    const path = new URL(url).pathname;
    calls.push(`${init.method ?? "GET"} ${path}`);
    if (path === "/__operator/login") {
      if (new URLSearchParams(String(init.body)).get("password") !== "the password") return res(403, "no");
      cookie = `__Host-herdview_operator=${"c".repeat(43)}`;
      return res(303, "", { "set-cookie": `${cookie}; Path=/; Max-Age=${resident ? 2592000 : 5400}; Secure; HttpOnly; SameSite=Strict` });
    }
    if (!cookie) return path === "/" ? res(200, '<form action="/__operator/login" method="post"></form>') : res(401);
    if (path === "/__operator/logout") { cookie = ""; for (const s of sockets) s.shutdown(); return res(303); }
    if (path === "/__operator/session") return res(200, JSON.stringify(resident
      ? { resident: true, expiresAt: null, idleMs: 43_200_000, absoluteMs: 2_592_000_000, lastSeenAt: new Date().toISOString() }
      : { expiresAt }));
    if (path === "/") return res(200, index);
    if (path === "/assets/index-abc.js") return res(200, stale ? 'console.log("an older build still public")' : 'console.log("the build on disk")');
    if (path === "/assets/index-abc.css") return res(200, "body{margin:0}");
    if (Object.hasOwn(files, path)) return res(200, files[path as keyof typeof files]);
    return res(404);
  }) as unknown as typeof fetch;
  class FakeSocket extends EventEmitter {
    url: string; options: object;
    constructor(url: string, options: object) { super(); this.url = url; this.options = options; sockets.push(this); queueMicrotask(() => this.emit("open")); }
    send(text: string) {
      const m = JSON.parse(text);
      if (m.t !== "hello") methods.push(m.payload.method);
      const reply = m.t === "hello"
        ? { t: "hello", scope: "act", attachStreamIds: true, backends: [{ backend: "tui", online: true, nativeTerminal: native }, { backend: "hc", online: true }] }
        : { t: "frame", payload: { ...m.payload, ok: true, result: { snapshot: { panes: [{ pane_id: "a" }, { pane_id: "b" }] } } } };
      queueMicrotask(() => this.emit("message", Buffer.from(JSON.stringify(reply))));
    }
    shutdown() { this.emit("close"); }
  }
  return { calls, methods, fetchImpl, WebSocketImpl: FakeSocket };
}

test("verify-public checks the gate, the cookie, the socket and the deadline against the build on disk, and fails on a public byte that differs", async () => {
  const dist = mkdtempSync(join(tmpdir(), "hv-dist-"));
  const lines: string[] = [];
  const log = (line: string) => { lines.push(line); };
  const window = publicWindow(dist);
  const good = await verifyPublic({ origin: "https://herdview.example", dist, password: "the password", ...window, log });
  assert.equal(good.ok, true, lines.join("\n"));
  assert.deepEqual(good.assets, ["/assets/index-abc.js", "/assets/index-abc.css", "/shell.json", "/sw.js", "/assets/CatalogView-fixture.js", "/assets/LabTab-fixture.js"]);
  assert.deepEqual(window.methods, ["session.snapshot", "workspace.list"], "verification never runs a write");
  assert.equal(good.panes, 2);
  assert.match(good.expiresAt!, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(good.checks.filter(c => !c.ok), []);
  assert.match(lines.join("\n"), new RegExp(`^ok   login gate — GET / → 200\\nok   assets sit behind the gate\\nok   a wrong password is refused — → 403\\nok   login sets a __Host- session cookie — → 303\\nok   the build includes Catalog and Lab\nok   public bytes match ${dist} — 7 file\\(s\\)\\nok   act hello with stream attach\\nok   the native Herdr terminal is offered\\nok   the shared Herdr read RPCs answer\\nok   the window names its deadline — .+ \\(in (89|90) min\\)\\nok   logout — → 303\\nok   a logged-out cookie opens nothing\\nPUBLIC operator OK — https://herdview\\.example, backends \\{"tui":true,"hc":true\\}, 2 TUI panes, window ends .+: review before then$`));
  // A public build that is not the one on disk is the failure this command exists to name.
  const stale = await verifyPublic({ origin: "https://herdview.example", dist, password: "the password", ...publicWindow(dist, { stale: true }), log: () => {} });
  assert.equal(stale.ok, false);
  assert.deepEqual(stale.mismatches, [{ path: "/assets/index-abc.js", reason: "bytes differ", public: stale.mismatches[0]!.public, dist: stale.mismatches[0]!.dist }]);
  assert.notEqual(stale.mismatches[0]!.public, stale.mismatches[0]!.dist);
  assert.equal(stale.checks.find(c => c.name.startsWith("public bytes match"))!.detail, "/assets/index-abc.js: bytes differ (public " + stale.mismatches[0]!.public + ", dist " + stale.mismatches[0]!.dist + ")");
  // A window opened without the native terminal, or one whose deadline passed, is named too.
  const mirror = await verifyPublic({ origin: "https://herdview.example", dist, password: "the password", ...publicWindow(dist, { native: false }), log: () => {} });
  assert.equal(mirror.checks.find(c => c.name === "the native Herdr terminal is offered")!.ok, false);
  const expired = await verifyPublic({ origin: "https://herdview.example", dist, password: "the password", ...publicWindow(dist, { expiresAt: new Date(Date.now() - 60_000).toISOString() }), log: () => {} });
  assert.equal(expired.checks.find(c => c.name === "the window names its deadline")!.ok, false);
  assert.equal(expired.ok, false);
});

test("verify-public waits for a tunnel that is still waking up (the edge's 530 right after a restart), then checks the window", async () => {
  const dist = mkdtempSync(join(tmpdir(), "hv-dist-"));
  const window = publicWindow(dist);
  const real = window.fetchImpl;
  let down = 2;
  let gates = 0;
  const fetchImpl: typeof fetch = (async (url: string | URL, init: RequestInit = {}) => {
    if (new URL(url).pathname === "/") { gates++; if (down > 0) { down--; return { status: 530, headers: new Map(), arrayBuffer: async () => new ArrayBuffer(0) } as unknown as Response; } }
    return real(url, init);
  }) as typeof fetch;
  const lines: string[] = [];
  const waits: number[] = [];
  const result = await verifyPublic({ origin: "https://herdview.example", dist, password: "the password", ...window, fetchImpl, log: line => lines.push(line), sleep: async ms => { waits.push(ms); } });
  assert.equal(result.ok, true, lines.join("\n"));
  assert.deepEqual(waits, [500, 500], "two 530s, two half-second waits, then the window answers");
  assert.equal(gates, 4, "two refusals from the edge, the window's answer, and the logged-out probe at the end");
});

test("deploy builds into a staging directory, swaps it in, writes the window and the checkout, installs run.sh, restarts the unit and verifies the public site; --dry-run only says so", async () => {
  const share = mkdtempSync(join(tmpdir(), "hv-share-"));
  const cwd = mkdtempSync(join(tmpdir(), "hv-cwd-"));
  mkdirSync(join(cwd, "scripts"));
  writeFileSync(join(cwd, "scripts", "operator-run.sh"), readFileSync(runScript));
  const calls: string[] = [];
  const run = (command: string, args: string[], options: { cwd: string; env?: unknown; allowExitCodes?: number[] }) => {
    calls.push(`${command} ${args.join(" ")}`);
    if (args[0] === "build") {
      assert.deepEqual(options, { cwd }, "build normal Herdview in the checkout, with no profile override");
      mkdirSync(args[2]!, { recursive: true });
      writeFileSync(join(args[2]!, "index.html"), '<script type="module" src="/assets/x.js">');
    }
  };
  // The guard reads the unit directory: name a private one, or a resident drop-in on this host leaks into the test.
  const unitDir = join(share, "unit");
  const dry = await deploy({ expiry: "2h", share, cwd, unitDir, dryRun: true, run, log: line => calls.push(line) });
  assert.ok("dryRun" in dry && dry.dryRun === true);
  assert.match(calls.join("\n"), new RegExp(`^would build Herdview into ${share}/dist\\.new-\\d+ \\(vite build\\)\\nwould swap it into ${share}/dist\\nwould write ${share}/window = 2 hours, ${share}/checkout = ${cwd} and ${share}/node = ${process.execPath}\\nwould install ${share}/run\\.sh from scripts/operator-run\\.sh\\nwould systemctl --user restart herdview-operator\\.service\\nwould verify https://herdview\\.phuongnb\\.io\\.vn against ${share}/dist \\(scripts/verify-public\\.mjs\\) and print the window's deadline$`));
  assert.ok(!existsSync(share) || readdirSync(share).length === 0, "a dry run writes nothing");
  const result = await deploy({ expiry: "90m", share, cwd, unitDir, run, log: () => {} });
  assert.ok(!("dryRun" in result) && result.ok === true);
  assert.equal(readFileSync(join(share, "window"), "utf8"), "90 minutes\n", "the length run.sh reads back with date -d");
  assert.equal(readFileSync(join(share, "checkout"), "utf8"), `${cwd}\n`);
  assert.equal(readFileSync(join(share, "node"), "utf8"), `${process.execPath}\n`, "the Node the checkout was built with");
  assert.equal(statSync(join(share, "node")).mode & 0o777, 0o600);
  assert.equal(readFileSync(join(share, "dist", "index.html"), "utf8"), '<script type="module" src="/assets/x.js">');
  assert.equal(readFileSync(join(share, "run.sh"), "utf8"), readFileSync(runScript, "utf8"));
  assert.equal(statSync(join(share, "run.sh")).mode & 0o777, 0o700);
  assert.equal(statSync(join(share, "window")).mode & 0o777, 0o600, "the window file is private");
  assert.equal(statSync(share).mode & 0o777, 0o700);
  assert.deepEqual(readdirSync(share).sort(), ["checkout", "dist", "node", "run.sh", "window"]);
  const real = calls.filter(c => !c.startsWith("would")).map(c => c.replace(/dist\.new-\d+/, "dist.new-N"));
  assert.deepEqual(real, [`vite build --outDir ${share}/dist.new-N`, "systemctl --user restart herdview-operator.service",
    `${process.execPath} ${cwd}/scripts/verify-public.mjs --origin https://herdview.phuongnb.io.vn --dist ${share}/dist`]);
  // --no-verify skips the public check; a window over 2 h is refused before anything runs.
  calls.length = 0;
  await deploy({ expiry: "45m", share, cwd, unitDir, verify: false, run, log: () => {} });
  assert.equal(calls.some(c => c.includes("verify-public")), false);
  calls.length = 0;
  await assert.rejects(deploy({ expiry: "3h", share, cwd, unitDir, run, log: () => {} }), /over the 2 h/);
  assert.deepEqual(calls, [], "nothing runs for a refused window");
  // The run script reads what deploy wrote and starts the server on the checkout's Node.
  const script = readFileSync(join(share, "run.sh"), "utf8");
  assert.match(script, /cat "\$share\/window"/);
  assert.match(script, /cat "\$share\/checkout"/);
  assert.match(script, /cat "\$share\/node"/);
  assert.match(script, /server\/operator-main\.ts$/m);
  // Everything the server starts — the Herdr CLI's ssh ProxyCommand among them — must find the same Node:
  // on the system Node 18 it dies with "WebSocket is not defined" (measured 04/12).
  assert.match(script, /export PATH="\$\(dirname "\$node_bin"\):\$PATH"/, "the checkout's Node comes first on PATH");
  assert.doesNotMatch(script, /^exec /m, "the tunnel dies with the server, so the server is not exec'd");
});

const PIN = "a".repeat(40);

test("resident deploy plans and stages a restart drop-in without reading or printing the parent unit env", async (t) => {
  const scratch = mkdtempSync(join(tmpdir(), "hv-resident-deploy-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const share = join(scratch, "share"), unitDir = join(scratch, "unit");
  const unit = join(unitDir, "herdview-operator.service");
  const base = "[Service]\nEnvironment=FIXTURE=private\nRestart=no\n";
  mkdirSync(unitDir);
  writeFileSync(unit, base);
  const logs: string[] = [], calls: string[] = [];
  const run = (cmd: string, args: string[]) => {
    calls.push([cmd, ...args].join(" "));
    if (args[0] === "build") {
      mkdirSync(args[2]!);
      writeFileSync(join(args[2]!, "index.html"), "fixture");
    }
    return { status: 0 };
  };
  // The real checkout may itself sit under /tmp (a verification clone); the law is about the tree it names.
  const options = { resident: true, checkout: HERDVIEW, sha: PIN, share, unitDir, run, log: (line: string) => logs.push(line), tmpRoot: join(scratch, "forbidden") };
  const planned = plan(options);
  assert.deepEqual(planned.window, { ms: null, text: "resident" });
  assert.equal(planned.unitText, "[Service]\nRestart=always\nRestartSec=3\n");
  await deploy({ ...options, dryRun: true });
  assert.deepEqual(calls, []);
  assert.equal(existsSync(share), false);
  assert.doesNotMatch(logs.join("\n"), /Environment=|private/);
  await deploy(options);
  assert.equal(readFileSync(unit, "utf8"), base);
  assert.equal(readFileSync(join(unit + ".d", "resident.conf"), "utf8"), planned.unitText);
  assert.equal(readFileSync(join(share, "window"), "utf8"), "resident\n");
  assert.equal(readFileSync(join(share, "pinned"), "utf8"), `${PIN}\n`);
  assert.equal(readFileSync(join(share, "checkout"), "utf8"), `${planned.cwd}\n`);
  assert.equal(readFileSync(join(share, "dist", "index.html"), "utf8"), "fixture");
  const smoke = readFileSync(join(share, "smoke-public.mjs"), "utf8");
  assert.match(smoke, /verifyPublic\(\{ resident: true/);
  // The generated smoke script reads the Access pair from its own environment (never a file) and keeps the
  // three exit codes apart: 0 checked, 1 wrong window, 2 cannot check.
  assert.match(smoke, /accessFromEnv\(process\.env\)/);
  assert.match(smoke, /process\.exitCode = result\.blocked \? 2 : result\.ok \? 0 : 1;/);
  assert.doesNotMatch(smoke, /CLIENT_SECRET\s*[:=]\s*["']/, "no token value is baked into the file");
  assert.match(readFileSync(join(share, "run.sh"), "utf8"), /if \[ "\$window" = resident \]; then\n  export HERDVIEW_OPERATOR_RESIDENT=1/);
  assert.deepEqual(calls.slice(1, 3), ["systemctl --user daemon-reload", "systemctl --user restart herdview-operator.service"]);
  assert.match(calls[3]!, /verify-public\.mjs .* --resident$/);
  await assert.rejects(deploy({ expiry: "2h", share, unitDir, run }), /Remove the resident configuration/);
});

test("resident deploy refuses a checkout under /tmp and conflicting modes", (t) => {
  assert.throws(() => plan({ resident: true, sha: PIN, checkout: "/tmp" }), /outside \/tmp/);
  assert.throws(() => plan({ resident: true, sha: PIN, cwd: "/tmp/hv-pinned/herdview" }), /outside \/tmp/);
  assert.throws(() => plan({ resident: true, expiry: "2h", sha: PIN }), /mutually exclusive/);
  // A symlink that only resolves into the forbidden tree is refused too; nothing is written inside the checkout.
  const scratch = mkdtempSync(join(tmpdir(), "hv-resident-link-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const forbidden = join(scratch, "forbidden");
  mkdirSync(forbidden);
  const link = join(scratch, "checkout");
  symlinkSync(forbidden, link);
  assert.throws(() => plan({ resident: true, sha: PIN, checkout: link, tmpRoot: forbidden }), /outside \/tmp/);
});

test("verify-public checks the resident policy instead of a deadline when requested", async (t) => {
  const dist = mkdtempSync(join(tmpdir(), "hv-resident-probe-"));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  const options = { origin: "https://herdview.example", dist, password: "the password", resident: true, log: () => {} };
  const good = await verifyPublic({ ...options, ...publicWindow(dist, { resident: true }) });
  assert.equal(good.ok, true);
  assert.equal(good.expiresAt, null);
  assert.equal(good.checks.find(c => c.name === "the window is resident")?.ok, true);
  const wrong = await verifyPublic({ ...options, ...publicWindow(dist) });
  assert.equal(wrong.ok, false, "a still-bounded deployment is not resident");
});

test("verify-public in its own process survives a tunnel that is still waking up: the default half-second wait keeps Node alive until the verdict is printed", { timeout: 60_000 }, () => {
  const dist = mkdtempSync(join(tmpdir(), "hv-dist-"));
  const script = fileURLToPath(new URL("../scripts/verify-public.mjs", import.meta.url));
  // Measured 06/12: deploy.mjs's verify step exited 0 six seconds after a restart with no verdict and
  // no deadline printed. The first GET had failed while cloudflared was registering, the warm-up loop
  // waited on an unref'd timer, nothing else held the loop, and Node exited. The warm-up test above
  // injects its own sleep and never saw it; this one runs the default sleep in a child process.
  const program = `
    import { verifyPublic } from ${JSON.stringify(script)};
    let calls = 0;
    const fetchImpl = async () => { calls++; throw new TypeError("fetch failed"); };
    const started = Date.now();
    const result = await verifyPublic({ origin: "https://herdview.example", dist: ${JSON.stringify(dist)}, password: "the password", fetchImpl, warmupMs: 1500, sleepMs: 300, log: line => console.log(line) });
    console.log("RESULT " + JSON.stringify({ ok: result.ok, calls, waitedMs: Date.now() - started }));
  `;
  const child = spawnSync(process.execPath, ["--input-type=module", "-e", program], { encoding: "utf8", timeout: 50_000 });
  assert.equal(child.status, 0, `exit ${child.status}\n${child.stdout}${child.stderr}`);
  assert.match(child.stdout, /^FAIL login gate — GET \/ failed: fetch failed$/m);
  assert.match(child.stdout, /^PUBLIC operator FAILED — https:\/\/herdview\.example$/m);
  const result = JSON.parse(child.stdout.split("\n").find(line => line.startsWith("RESULT "))!.slice("RESULT ".length)) as { ok: boolean; calls: number; waitedMs: number };
  assert.equal(result.ok, false, "a tunnel that never wakes up is a failure, said out loud");
  assert.ok(result.calls >= 4 && result.waitedMs >= 1500, `the whole warm-up window was used: ${JSON.stringify(result)}`);
});

// Cloudflare Access stands in front of the public hostname: every request without a service token is a
// redirect to its own login host, so the window is unreachable from a cron job. These tests are the
// difference between "the window is broken" (exit 1) and "this machine cannot see the window" (exit 2).
function accessWindow(dist: string, { accessHost = "x.cloudflareaccess.com", status = 302, alwaysRedirect = false } = {}) {
  const indexed = publicWindow(dist);
  const seen: Array<Record<string, string>> = [];
  const fetchImpl = (async (url: string | URL, init: RequestInit = {}) => {
    const headers = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>));
    seen.push(headers);
    // `alwaysRedirect` is Access refusing the token itself (wrong token, no Service Auth policy): the door
    // stays shut with the key in the lock.
    if (alwaysRedirect || !headers["CF-Access-Client-Id"]) {
      return { status, headers: new Map([["location", `https://${accessHost}/?redirect_url=${encodeURIComponent(String(url))}`]]), arrayBuffer: async () => new ArrayBuffer(0) };
    }
    return (indexed.fetchImpl as unknown as (url: string | URL, init: RequestInit) => Promise<unknown>)(url, init);
  }) as unknown as typeof fetch;
  return { ...indexed, fetchImpl, seen };
}

test("a Cloudflare Access redirect is named as such, with the two variables that answer it, not as a window that is down", async (t) => {
  const dist = mkdtempSync(join(tmpdir(), "hv-access-"));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  const lines: string[] = [];
  const blocked = await verifyPublic({ origin: "https://herdview.example", dist, password: "the password", ...accessWindow(dist), log: line => lines.push(line) });
  assert.equal(blocked.blocked, "cloudflare-access");
  assert.equal(blocked.ok, false);
  assert.deepEqual(blocked.checks.map(c => [c.name, c.ok]), [["Cloudflare Access is in front", false]]);
  assert.equal(blocked.detail, "GET / → 302 x.cloudflareaccess.com; cần service token: đặt HERDVIEW_ACCESS_CLIENT_ID + HERDVIEW_ACCESS_CLIENT_SECRET");
  assert.match(lines.join("\n"), /^FAIL Cloudflare Access is in front — GET \/ → 302 x\.cloudflareaccess\.com; cần service token: đặt HERDVIEW_ACCESS_CLIENT_ID \+ HERDVIEW_ACCESS_CLIENT_SECRET\nPUBLIC operator BLOCKED — https:\/\/herdview\.example$/);
  // Every 3xx count: the edge may answer 302, 303 or 307 depending on how the policy is written.
  for (const status of [301, 303, 307]) assert.equal((await verifyPublic({ origin: "https://herdview.example", dist, password: "the password", ...accessWindow(dist, { status }), log: () => {} })).blocked, "cloudflare-access", String(status));
  // A redirect anywhere else is not Access: it is the window's own behaviour, and still a failure.
  const elsewhere = await verifyPublic({ origin: "https://herdview.example", dist, password: "the password", ...accessWindow(dist, { accessHost: "example.com" }), log: () => {} });
  assert.equal(elsewhere.blocked, null);
  assert.equal(elsewhere.checks.find(c => c.name === "the window is open")!.ok, false);
});

test("a token Access still refuses is the window failing, not this machine being blocked: no 'blocked', exit would be 1", async (t) => {
  const dist = mkdtempSync(join(tmpdir(), "hv-access-refused-"));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  const lines: string[] = [];
  const refused = await verifyPublic({ origin: "https://herdview.example", dist, password: "the password", access: { clientId: "id", clientSecret: "secret" }, ...accessWindow(dist, { alwaysRedirect: true }), log: line => lines.push(line) });
  assert.equal(refused.blocked, null, "the token was offered and refused: a failure to fix, not a lack of credentials");
  assert.equal(refused.ok, false);
  assert.deepEqual(refused.checks.map(c => [c.name, c.ok]), [["login gate", false], ["the window is open", false]]);
  assert.equal(refused.checks[0]!.detail, "GET / → 302");
  assert.match(lines.join("\n"), /^PUBLIC operator FAILED — https:\/\/herdview\.example$/m);
});

test("in its own process a blocked smoke test exits 2 and says BLOCKED, so a cron job reads 'cannot see' apart from 'broken'", { timeout: 60_000 }, async (t) => {
  const dist = mkdtempSync(join(tmpdir(), "hv-access-exit-"));
  const passwordFile = join(dist, "password");
  writeFileSync(passwordFile, "the password\n");
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  // A real loopback server in this process plays the edge: every request answered with Access's redirect.
  // The child is awaited, not spawnSync'd: a sync wait would block the very server it talks to (measured:
  // the child then hangs until it is killed, with nothing printed).
  const server = createServer((_req, res) => { res.writeHead(302, { location: "https://x.cloudflareaccess.com/?redirect_url=x" }); res.end(); });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { port } = server.address() as { port: number };
  const script = fileURLToPath(new URL("../scripts/verify-public.mjs", import.meta.url));
  const env = { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", LANG: "C.UTF-8" };
  const child = spawn(process.execPath, [script, "--origin", `http://127.0.0.1:${port}`, "--dist", dist, "--password-file", passwordFile], { env });
  let stdout = "", stderr = "";
  child.stdout.setEncoding("utf8").on("data", chunk => { stdout += chunk; });
  child.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
  const killer = setTimeout(() => child.kill("SIGKILL"), 50_000);
  const status = await new Promise<number | null>(resolve => child.once("close", code => resolve(code)));
  clearTimeout(killer);
  assert.equal(status, 2, `exit ${status}\n${stdout}${stderr}`);
  assert.match(stdout, /^FAIL Cloudflare Access is in front — GET \/ → 302 x\.cloudflareaccess\.com; /m);
  assert.match(stdout, new RegExp(`^PUBLIC operator BLOCKED — http://127\\.0\\.0\\.1:${port}$`, "m"));
  assert.match(stderr, /^blocked, not failed: GET \/ → 302 x\.cloudflareaccess\.com; /m);
});

test("a service token rides every request, and no value of it reaches the output", async (t) => {
  const dist = mkdtempSync(join(tmpdir(), "hv-access-token-"));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  const access = { clientId: "id-0123456789abcdef.access", clientSecret: "s3cr3t-value-that-must-not-print" };
  const window = accessWindow(dist);
  const lines: string[] = [];
  const result = await verifyPublic({ origin: "https://herdview.example", dist, password: "the password", access, ...window, log: line => lines.push(line) });
  assert.equal(result.ok, true, lines.join("\n"));
  assert.equal(result.blocked, null);
  assert.ok(window.seen.length >= 8, `every request carried headers: ${window.seen.length}`);
  for (const headers of window.seen) {
    assert.equal(headers["CF-Access-Client-Id"], access.clientId);
    assert.equal(headers["CF-Access-Client-Secret"], access.clientSecret);
  }
  const output = lines.join("\n") + JSON.stringify(result);
  assert.doesNotMatch(output, /s3cr3t-value-that-must-not-print|id-0123456789abcdef/, "neither the id nor the secret is ever printed");
  // A socket that takes headers — the `ws` package, which is verify-public's default — is checked with them.
  type FixtureSocket = EventEmitter & { send(text: string): void };
  const wsWindow = accessWindow(dist);
  const sockets: Array<{ options: { headers: Record<string, string> } }> = [];
  const Base = wsWindow.WebSocketImpl as unknown as new (url: string, options: { headers: Record<string, string> }) => FixtureSocket;
  class HeaderSocket extends Base {
    constructor(url: string, options: { headers: Record<string, string> }) { super(url, options); sockets.push({ options }); }
  }
  const viaHeaders = await verifyPublic({ origin: "https://herdview.example", dist, password: "the password", access, ...wsWindow, WebSocketImpl: HeaderSocket as never });
  assert.equal(viaHeaders.ok, true);
  assert.equal(viaHeaders.checks.some(c => c.skip), false, "a socket that takes headers is checked, not skipped");
  assert.equal(sockets[0]!.options.headers["CF-Access-Client-Secret"], access.clientSecret);
});

test("a socket that cannot take headers (Node's global WebSocket) skips the socket checks with the reason, and only those", async (t) => {
  assert.equal(typeof globalThis.WebSocket, "function", "this test is about Node's header-less global WebSocket");
  const dist = mkdtempSync(join(tmpdir(), "hv-access-nosock-"));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  const lines: string[] = [];
  const access = { clientId: "id-1", clientSecret: "secret-1" };
  const result = await verifyPublic({ ...accessWindow(dist), origin: "https://herdview.example", dist, password: "the password", access, WebSocketImpl: globalThis.WebSocket as never, log: line => lines.push(line) });
  const skipped = result.checks.filter(c => c.skip);
  assert.deepEqual(skipped.map(c => c.name), ["the socket upgrades through the tunnel", "act hello with stream attach", "the native Herdr terminal is offered", "the shared Herdr read RPCs answer"]);
  assert.ok(skipped.every(c => c.detail === "Access headers cannot reach the WebSocket" && c.ok), "a skip is not a failure");
  assert.match(lines.join("\n"), /^skip the socket upgrades through the tunnel — Access headers cannot reach the WebSocket$/m);
  assert.equal(result.panes, null);
  assert.equal(result.ok, true, "the HTTP checks still decide the verdict");
  // Without Access there is nothing a socket could not carry: a header-less socket is tried, not skipped.
  const plain = await verifyPublic({ ...accessWindow(dist), origin: "https://herdview.example", dist, password: "the password", WebSocketImpl: globalThis.WebSocket as never });
  assert.equal(plain.checks.filter(c => c.skip).length, 0, "without Access there is nothing a socket could fail to carry");
});

test("one Access variable without the other is an input error that names the missing one, and never reaches the network", async (t) => {
  const script = fileURLToPath(new URL("../scripts/verify-public.mjs", import.meta.url));
  const dist = mkdtempSync(join(tmpdir(), "hv-access-half-"));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  const passwordFile = join(dist, "password");
  writeFileSync(passwordFile, "the password\n", { mode: 0o600 });
  const env = { HOME: process.env.HOME ?? "/tmp", PATH: process.env.PATH ?? "/usr/bin:/bin" };
  const cases: Array<[Record<string, string>, RegExp]> = [
    [{ HERDVIEW_ACCESS_CLIENT_ID: "id-abc" }, /HERDVIEW_ACCESS_CLIENT_SECRET is missing/],
    [{ HERDVIEW_ACCESS_CLIENT_SECRET: "secret-abc" }, /HERDVIEW_ACCESS_CLIENT_ID is missing/],
  ];
  for (const [extra, expected] of cases) {
    const child = spawnSync(process.execPath, [script, "--origin", "https://herdview.example", "--dist", dist, "--password-file", passwordFile], { encoding: "utf8", timeout: 30_000, env: { ...env, ...extra } });
    assert.equal(child.status, 2, child.stdout + child.stderr);
    assert.match(child.stderr, expected);
    assert.doesNotMatch(child.stdout + child.stderr, /secret-abc|id-abc/, "the given half is not echoed back");
  }
  // Both present but the site unreachable: the network is tried (a blocked verdict), so the pair passed the gate.
  const child = spawnSync(process.execPath, [script, "--origin", "https://herdview.example", "--dist", dist, "--password-file", passwordFile], {
    encoding: "utf8", timeout: 60_000, env: { ...env, HERDVIEW_ACCESS_CLIENT_ID: "id-abc", HERDVIEW_ACCESS_CLIENT_SECRET: "secret-abc" },
  });
  assert.notEqual(child.status, 2, "a complete pair is not an input error");
});

test("the preflight in run.sh refuses a checkout on a commit other than the pin, before the tunnel or the server starts", (t) => {
  const scratch = mkdtempSync(join(tmpdir(), "hv-run-pin-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  // A checkout with one commit and no Node: the run reaches the Node search, which is where a passing
  // preflight must land. HERDVIEW_NODE points nowhere and the machine's /usr/bin/node is 18 (the shell
  // script always probes it), so the search ends in "no Node >= 22" without starting anything.
  const checkout = join(scratch, "checkout");
  mkdirSync(checkout);
  const git = (...args: string[]) => spawnSync("/usr/bin/git", ["-C", checkout, ...args], { encoding: "utf8", timeout: 20_000 });
  assert.equal(git("init", "-q", "-b", "main").status, 0);
  assert.equal(git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-q", "--allow-empty", "-m", "one").status, 0);
  const head = git("rev-parse", "HEAD").stdout.trim();
  const share = join(scratch, "share");
  mkdirSync(share);
  writeFileSync(join(share, "checkout"), `${checkout}\n`);
  writeFileSync(join(share, "window"), "resident\n");
  const runScriptOnce = () => {
    const env: Record<string, string> = {
      HOME: scratch, HERDVIEW_OPERATOR_SHARE: share, HERDVIEW_NODE: "/nonexistent/node",
      PATH: "/usr/bin:/bin", LANG: "C.UTF-8", SHELL: "/bin/bash", TERM: "dumb",
    };
    const started = Date.now();
    const child = spawnSync("/bin/bash", [runScript, ...[]], { encoding: "utf8", timeout: 20_000, env, cwd: scratch });
    return { ...child, ms: Date.now() - started };
  };
  // Matching pin (seven hex characters are enough): the preflight passes and the run dies later on Node.
  writeFileSync(join(share, "pinned"), `${head.slice(0, 7)}\n`);
  const matched = runScriptOnce();
  assert.equal(matched.status, 1, matched.stdout + matched.stderr);
  assert.match(matched.stderr, /no Node >= 22/);
  assert.doesNotMatch(matched.stderr, /refusing to start/);
  // A different pin: refused, with the two shas named, and no Node search — nothing else started either.
  writeFileSync(join(share, "pinned"), "deadbee\n");
  const refused = runScriptOnce();
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, new RegExp(`^checkout ${checkout} is ${head}, pinned is deadbee: refusing to start$`, "m"));
  assert.doesNotMatch(refused.stderr, /no Node/, "the refusal comes before anything looks for Node");
  // A pin is not a prefix match of the wrong kind: a shorter checkout sha does not satisfy a longer pin.
  writeFileSync(join(share, "pinned"), `${"f".repeat(40)}\n`);
  assert.match(runScriptOnce().stderr, /refusing to start/);
  // No pinned file (a bounded window): the old behavior, straight to the Node search.
  rmSync(join(share, "pinned"));
  const unpinned = runScriptOnce();
  assert.match(unpinned.stderr, /no Node >= 22/);
  assert.doesNotMatch(unpinned.stderr, /refusing to start/);
});

test("a resident deploy says out loud that it moves the pin, and never refuses to", async (t) => {
  const scratch = mkdtempSync(join(tmpdir(), "hv-pin-move-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const share = join(scratch, "share"), unitDir = join(scratch, "unit");
  mkdirSync(share);
  mkdirSync(unitDir);
  writeFileSync(join(share, "pinned"), `${PIN}\n`, { mode: 0o600 });
  const logs: string[] = [];
  const run = (cmd: string, args: string[]) => {
    if (args[0] === "build") { mkdirSync(args[2]!); writeFileSync(join(args[2]!, "index.html"), "fixture"); }
    return { status: 0 };
  };
  const next = "b".repeat(40);
  const planned = plan({ resident: true, checkout: HERDVIEW, sha: next, share, unitDir, tmpRoot: join(scratch, "forbidden") });
  assert.equal(planned.previousPin, PIN);
  assert.deepEqual(planned.pinMoved, [PIN, next]);
  assert.equal(planned.steps[0], `pin moves ${PIN} → ${next}`);
  const options = { resident: true, checkout: HERDVIEW, sha: next, share, unitDir, run, log: (line: string) => logs.push(line), tmpRoot: join(scratch, "forbidden") };
  await deploy({ ...options, dryRun: true });
  assert.ok(logs.includes(`would pin moves ${PIN} → ${next}`), logs.join("\n"));
  logs.length = 0;
  await deploy(options);
  assert.equal(readFileSync(join(share, "pinned"), "utf8"), `${next}\n`, "the move is applied, not refused");
  assert.ok(logs.includes(`pin moves ${PIN} → ${next}`), logs.join("\n"));
  // The same pin, or a checkout whose HEAD is the same commit, says nothing.
  assert.equal(plan({ resident: true, checkout: HERDVIEW, sha: next, share, unitDir, tmpRoot: join(scratch, "forbidden") }).pinMoved, null);
  assert.equal(plan({ resident: true, checkout: HERDVIEW, sha: next.slice(0, 12), share, unitDir, tmpRoot: join(scratch, "forbidden") }).pinMoved, null);
  // A first resident deploy has nothing to compare against.
  const fresh = join(scratch, "fresh");
  mkdirSync(fresh);
  assert.equal(plan({ resident: true, checkout: HERDVIEW, sha: next, share: fresh, unitDir, tmpRoot: join(scratch, "forbidden") }).pinMoved, null);
});

test("a deploy whose verify step is blocked by Access fails with the token instruction, not with a wrong build", async (t) => {
  const scratch = mkdtempSync(join(tmpdir(), "hv-blocked-deploy-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const share = join(scratch, "share"), unitDir = join(scratch, "unit");
  mkdirSync(unitDir);
  const unblocked = mkdtempSync(join(tmpdir(), "hv-blocked-cwd-"));
  t.after(() => rmSync(unblocked, { recursive: true, force: true }));
  mkdirSync(join(unblocked, "scripts"));
  writeFileSync(join(unblocked, "scripts", "operator-run.sh"), readFileSync(runScript));
  const run = (cmd: string, args: string[], options: { allowExitCodes?: number[] }) => {
    if (args[0] === "build") { mkdirSync(args[2]!); writeFileSync(join(args[2]!, "index.html"), "fixture"); }
    if (cmd === process.execPath) {
      assert.deepEqual(options.allowExitCodes, [2], "the verifier's 2 is a verdict to read, not a crash");
      return { status: 2 };
    }
    return { status: 0 };
  };
  await assert.rejects(
    deploy({ expiry: "2h", share, cwd: unblocked, unitDir, run, log: () => {} }),
    /verify-public: exit 2 — https:\/\/herdview\.phuongnb\.io\.vn is behind Cloudflare Access; set HERDVIEW_ACCESS_CLIENT_ID \+ HERDVIEW_ACCESS_CLIENT_SECRET .*the public site is unverified/,
  );
  // The deploy itself finished before the verdict: the build is in place and the unit was restarted.
  assert.equal(readFileSync(join(share, "dist", "index.html"), "utf8"), "fixture");
});
