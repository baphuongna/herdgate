import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { failureReason, finish, globToRegExp, leftoverTabs, loadManifest, plan, renderReport, reportHash, rerunOn, select, SUITE_FILE, verify, waitFor, fixtureUp, resolveFixtureBin, resolvePiTui } from "../scripts/verify.mjs";
import { PRESETS, type DevicePreset } from "./ui/presets.ts";

const manifest = loadManifest();

test("every device a suite proves is a preset the browser helper knows, with a pointer, a viewport and a pixel ratio", () => {
  assert.deepEqual(Object.keys(PRESETS), ["desktop", "phone", "landscape", "tablet"]);
  const presets: Record<string, DevicePreset> = PRESETS;
  for (const [name, preset] of Object.entries(presets)) {
    assert.ok(["coarse", "fine"].includes(preset.pointer), name);
    assert.ok(preset.viewport.width > 0 && preset.viewport.height > 0, name);
    assert.ok(preset.dpr >= 1, name);
  }
  for (const suite of loadManifest().suites) {
    for (const device of suite.devices ?? []) assert.ok(presets[device], `${suite.name}: ${device}`);
  }
});

test("the manifest names real suite files, known builds and input sets, and no suite twice", () => {
  const names = manifest.suites.map(suite => suite.name);
  for (const name of names) {
    const suite = manifest.suites.find(candidate => candidate.name === name)!;
    const file = new URL(`../test/ui/${name}-${suite.browser ?? "firefox"}.mjs`, import.meta.url);
    assert.ok(readFileSync(file, "utf8").length > 0, `${name}: suite file`);
    assert.ok(!suite.browser || suite.browser === "chrome", `${name}: known browser`);
  }
  for (const suite of manifest.suites) {
    for (const input of suite.inputs ?? ["@default"]) assert.ok(input === "@default" || manifest.inputs[input] || input.includes("/"), `${suite.name}: input ${input}`);
    assert.ok(suite.fixture === "fake" || suite.fixture === "real", `${suite.name}: fixture`);
    assert.ok(suite.proves, `${suite.name}: says what it proves`);
  }
  // Tools that share the directory are not suites.
  for (const tool of ["firefox", "chrome", "frame-diff", "s2d-shots", "measure-new-dialog", "shots-new-dialog"]) assert.ok(!names.includes(tool), tool);
  // Every browser check in the directory is either a suite or one of the known tools, whichever driver it names.
  const files = readdirSync(new URL("../test/ui/", import.meta.url)).filter(name => /-(firefox|chrome)\.mjs$/.test(name)).map(name => name.replace(/-(firefox|chrome)\.mjs$/, ""));
  assert.deepEqual(files.filter(name => !names.includes(name)), ["frame-diff"], "frame-diff is the parity tool; everything else runs through the manifest");
  assert.deepEqual(files.filter(name => name === "fit").length, 1);
});

test("globs: ** crosses directories, * stays in one name, dots are literal", () => {
  assert.ok(globToRegExp("herdview/src/**").test("herdview/src/a/b/c.tsx"));
  assert.ok(!globToRegExp("herdview/src/**").test("herdview/srcx/a.ts"));
  assert.ok(!globToRegExp("herdview/src/**").test("herdview/src"));
  assert.ok(globToRegExp("herdview/src/lib/client/cloud*.ts").test("herdview/src/lib/client/cloudCredentials.ts"));
  assert.ok(!globToRegExp("herdview/src/lib/client/cloud*.ts").test("herdview/src/lib/client/keys.ts"));
  assert.ok(globToRegExp("herdview/vite.config.ts").test("herdview/vite.config.ts"));
  assert.ok(!globToRegExp("herdview/vite.config.ts").test("herdview/viteXconfig.ts"));
});

test("selection: a docs change runs nothing, the app and share use one build, --builds filters lanes, --real gates the fixture", () => {
  assert.deepEqual(Object.keys(manifest.builds).sort(), ["kit", "web"], "the app and authenticated share have no separate build profiles");
  const none = select(manifest, { changed: ["docs/specs/x.md"] });
  assert.ok(none.every(job => job.status === "skipped" && job.reason === "no input changed" && job.skipKind === "changed"), "every skip carries its machine-readable kind beside the sentence");
  const src = select(manifest, { changed: ["herdview/src/App.tsx"] });
  const queued = src.filter(job => job.status === "queued").map(job => `${job.suite}:${job.build}`);
  assert.ok(queued.includes("workbench:web") && queued.includes("cloud:web"), "a src change reaches every default suite");
  assert.equal(src.find(job => job.suite === "kit")?.reason, "no input changed", "the kit page reads only its own inputs");
  assert.ok(src.filter(job => job.status === "queued").every(job => !("skipKind" in job)), "a job that runs has no skip kind");
  assert.equal(src.find(job => job.suite === "catalog")?.reason, "no input changed");
  assert.ok(!queued.includes("terminal-real:web"), "real fixtures wait for --real");
  assert.equal(src.find(job => job.suite === "terminal-real")?.reason, "real fixture: give --real");
  assert.equal(src.find(job => job.suite === "terminal-real")?.skipKind, "real_fixture");
  assert.ok(queued.includes("decision-card:web") && queued.includes("share:web"), "the share exercises the ordinary build");
  const narrowed = select(manifest, { changed: ["herdview/vendor/tavrix/code/x.tsx"], builds: ["web", "preview"] });
  assert.ok(narrowed.some(job => job.suite === "catalog" && job.build === "preview"), "preview serves the web build");
  assert.ok(!narrowed.some(job => job.suite === "kit" && job.status === "queued"), "kit is not in --builds");
  assert.equal(narrowed.find(job => job.suite === "kit")?.reason, "builds kit not in --builds");
  assert.equal(narrowed.find(job => job.suite === "kit")?.skipKind, "builds");
  const real = select(manifest, { changed: ["herdview/adapter/tui-backend.ts"], real: true });
  assert.deepEqual(real.filter(job => job.status === "queued" && ["terminal-pi", "terminal-native", "terminal-real"].includes(job.suite)).map(job => job.suite), ["terminal-pi", "terminal-native", "terminal-real"]);
  assert.ok(real.some(job => job.suite === "terminal-find" && job.status === "queued"), "the fake terminal suites run without --real");
});

test("selection: inputs narrow a change to the suites that read it; a suite's own file and the helper reach every suite", () => {
  const kitOnly = select(manifest, { changed: ["herdview/test/ui/kit/index.html"] });
  assert.deepEqual(kitOnly.filter(job => job.status === "queued").map(job => job.suite), ["kit"]);
  const cloudOnly = select(manifest, { changed: ["src/cloud/gateway.ts"] });
  assert.deepEqual(cloudOnly.filter(job => job.status === "queued").map(job => job.suite), ["cloud", "deeplink", "credentials", "fleet", "fleet-health"]);
  const vendor = select(manifest, { changed: ["herdview/vendor/tavrix/code/x.tsx"] });
  assert.equal(vendor.filter(job => job.status === "queued").length, manifest.suites.filter(suite => suite.fixture !== "real").length, "vendor code is every fake suite's input");
  const own = select(manifest, { changed: [SUITE_FILE("roster")] });
  assert.deepEqual(own.filter(job => job.status === "queued").map(job => job.suite), ["roster"]);
  const helper = select(manifest, { changed: ["herdview/test/ui/firefox.mjs"] });
  assert.equal(helper.filter(job => job.status === "queued").length, manifest.suites.length - 3, "the shared helper reaches every fake suite; the real three wait for --real");
  const only = select(manifest, { only: ["roster", "nope"] });
  assert.deepEqual(only.filter(job => job.status === "queued").map(job => job.suite), ["roster"]);
  assert.equal(only.filter(job => job.reason === "not selected (--only)").length, manifest.suites.length - 1);
  assert.ok(only.filter(job => job.reason === "not selected (--only)").every(job => job.skipKind === "selected" && job.status === "skipped" && job.build === null));
});

test("a known fail is skipped with its reason until its date, unless asked for", () => {
  const stub = { ...manifest, suites: [
    { name: "roster", builds: ["web"], knownFail: { reason: "flaky since f5fc7511", until: "2026-12-10" } },
    { name: "workbench", builds: ["web"], knownFail: { reason: "red once" } },
  ] };
  const jobs = select(stub, {});
  assert.equal(jobs[0].status, "skipped");
  assert.equal(jobs[0].reason, "known fail: flaky since f5fc7511 (until 2026-12-10)");
  assert.equal(jobs[1].reason, "known fail: red once");
  assert.deepEqual(jobs.map(job => job.skipKind), ["known_fail", "known_fail"], "the five kinds: selected, known_fail, changed, real_fixture, builds");
  assert.ok(select(stub, { includeKnownFail: true }).every(job => job.status === "queued" && !("skipKind" in job)));
});

test("a failed job says why from its log's first failing line, a timeout from its limit; anything else is the exit code", () => {
  assert.equal(failureReason("ok 1 - a\nnot ok 2 - b renders\n  ---\n", 1), "not ok 2 - b renders");
  assert.equal(failureReason("  ✖ s5 › the workbench renders\nmore text", 3), "✖ s5 › the workbench renders", "leading blanks and vitest's mark");
  assert.equal(failureReason("× suite > case", 7), "× suite > case");
  assert.equal(failureReason("Error: A ServiceWorker intercepted the request", 4), "exit 4", "no failing line: the exit code");
  assert.equal(failureReason("", null), "exit null");
  assert.equal(failureReason(null, undefined), "exit undefined");
  assert.equal(failureReason("✖ " + "x".repeat(400), 1).length, 240, "cut at 240 characters");
  assert.equal(failureReason("not ok 1 - trailing   ", 1), "not ok 1 - trailing");
  assert.equal(failureReason("✘ not one of the marks", 2), "exit 2", "only `not ok `, ✖ and × count");
});

test("plan: parallel work keeps its order at the requested width, exclusive suites run after it, alone", () => {
  const jobs = [
    { suite: "a", build: "web", status: "queued" }, { suite: "s5", build: "web", status: "queued", exclusive: true },
    { suite: "b", build: "web", status: "queued" }, { suite: "kit", build: "kit", status: "queued" }, { suite: "x", build: "web", status: "skipped" },
  ];
  const planned = plan(jobs, 4);
  assert.deepEqual(planned.order, ["a:web", "b:web", "kit:kit", "s5:web"]);
  assert.equal(planned.concurrency, 3, "never more workers than parallel jobs");
  assert.equal(plan(jobs, 1).concurrency, 1);
});

test("a quirk reruns once on its text, and only on failure", () => {
  const suite = { quirk: { rerunOn: "ServiceWorker" } };
  assert.equal(rerunOn(suite, "Error: A ServiceWorker intercepted …"), true);
  assert.equal(rerunOn(suite, "AssertionError: expected 44"), false);
  assert.equal(rerunOn({}, "A ServiceWorker intercepted …"), false);
});

test("waitFor accepts sync readiness and retries an async rejection", async () => {
  assert.equal(await waitFor(() => true), true);
  let calls = 0;
  assert.equal(await waitFor(async () => {
    if (++calls === 1) throw new Error("starting");
    return "ready";
  }, { every: 1 }), "ready");
});

test("failed fixture startup reaps its child and removes the scratch directory", { skip: process.platform !== "linux" }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "hv-fixture-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const marker = join(dir, "child");
  const hc = join(dir, "hc");
  writeFileSync(hc, `#!/bin/sh
printf '%s\\n%s\\n' "$$" "$PWD" > '${marker}'
exec sleep 60
`, { mode: 0o755 });
  await assert.rejects(fixtureUp({ hc, herdr: hc, readyTimeoutMs: 700 }), /not ready in time/);
  const [pid, scratch] = readFileSync(marker, "utf8").trim().split("\n");
  assert.throws(() => process.kill(Number(pid), 0), { code: "ESRCH" });
  assert.equal(existsSync(scratch), false);
});

test("leftover tabs are the ones beyond the fixture's own; the report renders pass, fail, rerun and refusal with the hash", () => {
  assert.deepEqual(leftoverTabs(1, [{ tab_id: "a" }, { tab_id: "b" }, { tab_id: "c" }]), [{ tab_id: "b" }, { tab_id: "c" }]);
  assert.deepEqual(leftoverTabs(1, [{ tab_id: "a" }]), []);
  assert.deepEqual(leftoverTabs(0, [{ tab_id: "a" }]), [{ tab_id: "a" }]);
  assert.deepEqual(leftoverTabs(0, []), []);
  const bytes = JSON.stringify({ a: 1 });
  assert.match(reportHash(bytes), /^sha256:[0-9a-f]{64}$/);
  assert.equal(reportHash(bytes), reportHash(bytes));
  assert.notEqual(reportHash(bytes), reportHash(JSON.stringify({ a: 2 })));
  const out = mkdtempSync(join(tmpdir(), "hv-verify-report "));
  const report = finish({ v: 1, startedAt: 1_000, finishedAt: 61_000, exit: 1, head: "0123456789abcdef0123", dirty: true, changed: ["x"], builds: [], jobs: [
    { suite: "roster", build: "web", status: "pass", exit: 0, durationMs: 1_500, log: "logs/roster-web.log" },
    { suite: "s8-shell", build: "web", status: "pass", exit: 0, durationMs: 2_000, rerun: true, log: "logs/s8-shell-web.log" },
    { suite: "s5", build: "web", status: "fail", exit: 1, durationMs: 3_000, log: "logs/s5-web.log" },
    { suite: "kit", build: "kit", status: "skipped", reason: "no input changed" },
    { suite: "terminal-real", build: "operator", status: "refused", reason: "2 leftover tab(s)…" },
  ] }, out);
  assert.equal(report.exit, 1);
  assert.deepEqual(report.summary, { pass: 2, fail: 1, timeout: 0, refused: 1, skipped: 1 });
  const md = renderReport(report);
  assert.match(md, /^# Herdview verify — FAIL\n/);
  assert.match(md, /- head `0123456789ab` \(dirty working tree\)/);
  assert.match(md, /- 1 changed file\(s\); 2 pass, 1 fail, 0 timeout, 1 refused, 1 skipped; \d+ s/);
  assert.match(md, /\| roster \| web \| pass \| 0 \| 2 s \| `logs\/roster-web.log` \|/);
  assert.match(md, /\| s8-shell \| web \| pass \| 0 \| 2 s \| rerun on quirk; `logs\/s8-shell-web.log` \|/);
  assert.match(md, /\| kit \| kit \| skipped \|  \|  \| no input changed \|/);
  assert.match(md, /\| terminal-real \| operator \| refused \|  \|  \| 2 leftover tab\(s\)… \|/);
  assert.equal(readFileSync(join(out, "report.hash"), "utf8"), report.hash + "\n");
  assert.equal(JSON.parse(readFileSync(join(out, "report.json"), "utf8")).jobs.length, 5);
  assert.ok(!("hash" in JSON.parse(readFileSync(join(out, "report.json"), "utf8"))), "the hash covers the report, so it is not inside it");
  assert.equal(finish({ v: 1, startedAt: 1, finishedAt: 0, exit: 1, head: "x", dirty: false, changed: null, builds: [], jobs: [{ suite: "a", build: "web", status: "timeout" }] }, out).exit, 1);
  assert.equal(finish({ v: 1, startedAt: 1, finishedAt: 0, exit: 1, head: "x", dirty: false, changed: null, builds: [], jobs: [{ suite: "a", build: "web", status: "skipped", reason: "no input changed" }] }, out).exit, 0);
  rmSync(out, { recursive: true, force: true });
});

// A throwaway repository whose "build" and "suites" are shell scripts, so the whole pass
// runs in a second: the runner's own plumbing (builds, preview, order, quirk, logs, report)
// is what is measured here, not Firefox.
function stubRepo(t: TestContext) {
  const repo = mkdtempSync(join(tmpdir(), "hv-verify-stub "));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const git = (...args: string[]) => spawnGit(repo, args);
  git("init", "-q", "--initial-branch=main");
  git("config", "user.email", "t@t"); git("config", "user.name", "t");
  const bin = join(repo, "herdview", "node_modules", ".bin");
  mkdirSync(bin, { recursive: true });
  const script = (name: string, body: string) => { writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`); chmodSync(join(bin, name), 0o755); };
  script("stub-build", 'mkdir -p "$2"; echo "<script type=\\"module\\" src=\\"/assets/index-stub.js\\"></script>" > "$2/index.html"; echo built; echo "cache $HV_VITE_CACHE_DIR"');
  script("stub-preview", 'exec node -e \'const http=require("http");const fs=require("fs");const dir=process.argv[1];const port=Number(process.argv[2]);fs.writeFileSync(dir+"/.preview-cache",process.env.HV_VITE_CACHE_DIR??"");http.createServer((q,r)=>{r.setHeader("content-type","text/html");r.end(fs.readFileSync(dir+"/index.html"))}).listen(port,"127.0.0.1",()=>console.log("ready"))\' "$2" "$4"');
  const ui = join(repo, "herdview", "test", "ui");
  mkdirSync(ui, { recursive: true });
  writeFileSync(join(ui, "firefox.mjs"), "// helper\n");
  const suite = (name: string, body: string) => writeFileSync(join(ui, `${name}-firefox.mjs`), body);
  // alpha passes; beta fails once with the quirk text and passes when run again (a marker in the build dir).
  suite("alpha", 'console.log("alpha ok");');
  suite("beta", 'import fs from "node:fs";import p from "node:path";const m=p.join(process.argv[2],"beta.ran");if(fs.existsSync(m)){console.log("beta ok on rerun");process.exit(0);}fs.writeFileSync(m,"1");console.error("Error: A ServiceWorker intercepted the request and encountered an unexpected error.");process.exit(1);');
  suite("gamma", 'fetch(process.argv[2]).then(r=>r.text()).then(t=>{const ok=t.includes("index-stub");console.log("gamma saw", ok?"preview":"no preview");process.exit(ok?0:1);},e=>{console.error(String(e));process.exit(1);});');
  suite("delta", 'console.log("delta", process.argv[2]);');
  const manifest = { v: 1, inputs: { default: ["herdview/src/**"] },
    builds: { web: { cwd: "herdview", command: ["stub-build", "--outDir", "{out}"] }, kit: { cwd: "herdview", command: ["stub-build", "--outDir", "{out}"] } },
    preview: { build: "web", command: ["stub-preview", "--outDir", "{build}", "--port", "{port}"] }, defaults: { timeoutSec: 60, concurrency: 2 },
    suites: [
      { name: "alpha", builds: ["web", "kit"], proves: "a" }, { name: "beta", builds: ["web"], quirk: { rerunOn: "ServiceWorker" }, proves: "b" },
      { name: "gamma", serves: "preview", proves: "c" }, { name: "delta", builds: ["web"], fixture: "real", proves: "d" },
    ] };
  mkdirSync(join(repo, "herdview", "src"));
  writeFileSync(join(repo, "herdview", "src", "App.tsx"), "export {};\n");
  writeFileSync(join(repo, ".gitignore"), "out/\n");
  git("add", "."); git("commit", "-qm", "base");
  return { repo, manifest, commit: git("rev-parse", "HEAD").trim(), out: join(repo, "out") };
}
test("real terminal suites never share a fixture concurrently", async t => {
  const { repo, out } = stubRepo(t);
  const names = ["terminal-pi", "terminal-native", "terminal-real"];
  const report = await verify({ manifest, root: repo, out, real: true, only: names, dryRun: true, concurrency: 3, log: () => {} });
  assert.equal(report.exit, 0);
  const real = report.jobs.filter(job => job.status === "queued");
  assert.deepEqual(real.map(job => [job.suite, job.exclusive]), names.map(name => [name, true]));
});

test("real dependencies resolve executable PATH entries and the newest usable Pi release", { skip: process.platform === "win32" }, t => {
  const dir = mkdtempSync(join(tmpdir(), "hv-real-deps "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "bin"));
  for (const name of ["herdr", "herdr-core"]) {
    const executable = join(dir, "bin", name);
    writeFileSync(executable, "#!/bin/sh\n", { mode: 0o755 });
    assert.equal(resolveFixtureBin(name, { PATH: "bin" }, dir), executable);
    assert.equal(resolveFixtureBin(`./bin/${name}`, { PATH: "" }, dir), executable);
  }
  assert.throws(() => resolveFixtureBin("missing", { PATH: "bin" }, dir), /executable "missing" not found/);
  assert.throws(() => resolvePiTui({ HOME: dir }), /pi-tui\/dist\/index\.js not found/);
  const releases = ["1.9.0", "1.10.0", "2.0.0"].map(v => join(dir, `.pi/agent/install/releases/${v}/node_modules/@earendil-works/pi-tui/dist`));
  releases.forEach(path => mkdirSync(path, { recursive: true }));
  for (const path of releases.slice(0, 2)) writeFileSync(join(path, "index.js"), "");
  assert.equal(resolvePiTui({ HOME: dir }), releases[1]);
  assert.equal(resolvePiTui({ HOME: dir, HV_PI_TUI_DIST: releases[0] }), releases[0]);
  assert.throws(() => resolvePiTui({ HOME: dir, HV_PI_TUI_DIST: releases[2] }), /HV_PI_TUI_DIST has no index.js/);
});

test("a failing real suite reaps detached scratch processes before removing the fixture", { skip: process.platform !== "linux" }, async t => {
  const { repo, manifest, out } = stubRepo(t);
  const bin = join(repo, "herdview/node_modules/.bin");
  const server = `#!${process.execPath}
const {createServer} = require('node:net');
createServer(socket => socket.on('data', data => {
  const {id} = JSON.parse(data);
  socket.end(JSON.stringify({id, result: {tabs: []}}) + '\\n');
})).listen(process.env.HERDR_SOCKET_PATH || process.env.HC_SOCKET);
`;
  for (const name of ["herdr", "herdr-core"]) writeFileSync(join(bin, name), server, { mode: 0o755 });
  Object.assign(manifest.suites.find(s => s.name === "delta")!, { argv: ["{scratch}", "{herdr}", "{hc}"] });
  writeFileSync(join(repo, SUITE_FILE("delta")), `
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {join} from 'node:path';
const [scratch, herdr, hc] = process.argv.slice(2);
assert.equal(herdr, ${JSON.stringify(join(bin, "herdr"))});
assert.equal(hc, ${JSON.stringify(join(bin, "herdr-core"))});
const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
  detached: true, stdio: 'ignore', env: { XDG_CONFIG_HOME: join(scratch, 'config') },
});
console.log('detached PID:', child.pid);
child.unref();
process.exitCode = 23;
`);
  const report = await verify({ manifest, root: repo, out, real: true, only: ["delta"],
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, HV_HERDR_BIN: undefined, HV_HC_BIN: undefined }, log: () => {} });
  assert.equal(report.exit, 1);
  assert.equal(report.jobs.find(job => job.suite === "delta")?.exit, 23, report.error);
  const log = readFileSync(join(out, "logs/delta-web.log"), "utf8");
  const pid = Number(log.match(/detached PID: (\d+)/)?.[1]);
  assert.ok(report.fixture?.stopped && report.fixture.pids?.includes(pid), JSON.stringify(report.fixture));
  assert.equal(existsSync(report.fixture.scratch), false);
  // An orphan zombie can retain its PID until init reaps it, but has no live env.
  assert.ok(!existsSync(`/proc/${pid}/environ`) || readFileSync(`/proc/${pid}/environ`).length === 0);
});

function spawnGit(cwd: string, args: string[]) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}
test("both Vite configs follow HV_VITE_CACHE_DIR, and the runner names a cache under --out for every build and the preview", () => {
  // The runner names the cache; the two configs must be the ones listening (measured 08/12: without it,
  // two verify runs in one checkout refused each other at the build — "Found another Vite build process").
  for (const file of ["../vite.config.ts", "../test/ui/kit/vite.config.ts"]) {
    const text = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(text, /process\.env\["HV_VITE_CACHE_DIR"\]/, file);
    assert.match(text, /\.\.\.\(cacheDir \? \{ cacheDir \} : \{\}\)/, `${file} hands the override to Vite`);
  }
  const runner = readFileSync(new URL("../scripts/verify.mjs", import.meta.url), "utf8");
  assert.match(runner, /HV_VITE_CACHE_DIR: join\(out, "vite-cache", build\)/);
  assert.equal([...runner.matchAll(/\.\.\.viteCache\(out, (build|spec\.build)\)/g)].length, 2, "the build and the preview both carry it");
});

test("a full pass on stub suites: builds, preview, the quirk rerun, --real gating, logs and a hashed report", { skip: process.platform === "win32" }, async t => {
  const { repo, manifest, commit, out } = stubRepo(t);
  const lines: string[] = [];
  const report = await verify({ manifest, root: repo, out, concurrency: 2, log: line => lines.push(line) });
  const logsDir = join(out, "logs");
  const logs = Object.fromEntries(readdirSync(logsDir).map(name => [name, readFileSync(join(logsDir, name), "utf8").slice(0, 300)]));
  assert.equal(report.exit, 0, JSON.stringify({ error: report.error, jobs: report.jobs, builds: report.builds, logs }));
  assert.equal(report.head, commit);
  assert.equal(report.dirty, false);
  assert.deepEqual(report.builds.map(b => [b.build, b.exit]), [["web", 0]]);
  assert.equal(report.preview?.url.startsWith("http://127.0.0.1:"), true);
  const by = (name: string) => report.jobs.find(job => job.suite === name)!;
  assert.equal(by("alpha").status, "pass");
  assert.equal(by("alpha").build, "web", "the first lane");
  assert.equal(by("beta").status, "pass");
  assert.equal(by("beta").rerun, true, "the quirk reran once");
  assert.equal(by("beta").exit, 0);
  assert.equal(by("gamma").status, "pass");
  assert.match(readFileSync(join(out, "logs", "gamma-preview.log"), "utf8"), /gamma saw preview/, "the preview served the web build");
  assert.equal(by("delta").status, "skipped");
  assert.equal(by("delta").reason, "real fixture: give --real");
  assert.equal(by("delta").skipKind, "real_fixture");
  assert.equal(readFileSync(join(out, "report.hash"), "utf8").trim(), report.hash ?? "");
  assert.match(report.hash ?? "", /^sha256:/);
  const saved = JSON.parse(readFileSync(join(out, "report.json"), "utf8"));
  assert.equal(saved.jobs.length, 4);
  assert.ok(lines.some(line => line.startsWith("build web: stub-build")));
  // The run's Vite cache — and with it Vite 8's build/preview lock at `<cacheDir>/lock` — lives under
  // --out: two verify runs in one checkout never refuse each other ("Found another Vite build process").
  assert.ok(readFileSync(join(out, "logs", "build-web.log"), "utf8").split("\n").includes(`cache ${join(out, "vite-cache", "web")}`), "the build is told its own cache dir");
  assert.equal(readFileSync(join(out, "build", "web", ".preview-cache"), "utf8"), join(out, "vite-cache", "web"), "and the preview the same one");
  // What the plugin reads back beside the hash (O7-1): where and with what the run happened, and when it ended.
  assert.equal(saved.worktree, realpathSync(repo), "the tree root the run measured");
  assert.deepEqual(saved.runner, { node: process.version, platform: process.platform });
  assert.equal(typeof saved.finishedAt, "number");
  assert.ok(saved.startedAt <= saved.finishedAt && saved.finishedAt <= Date.now(), "epoch milliseconds like startedAt; the plugin turns them into ISO");
  assert.match(renderReport(report), /; \d+ s\n- report sha256:/, "report.md still gives the run's length from the two epochs");
  assert.ok(readdirSync(join(out, "logs")).includes("beta-web.rerun.log"), "the rerun keeps its own log");
  assert.equal(reportHash(readFileSync(join(out, "report.json"), "utf8")), report.hash, "the hash is of the saved report");
});

test("--changed selects by inputs against the base commit and includes uncommitted edits; --at measures a detached checkout; --dry-run writes the plan only", { skip: process.platform === "win32" }, async t => {
  const { repo, manifest, commit, out } = stubRepo(t);
  writeFileSync(join(repo, "docs-note.md"), "nothing\n");
  spawnGit(repo, ["add", "."]); spawnGit(repo, ["commit", "-qm", "docs only"]);
  const unchanged = await verify({ manifest, root: repo, out: join(out, "unchanged"), changed: commit, log: () => {} });
  assert.equal(unchanged.exit, 0);
  assert.ok(unchanged.jobs.every(job => job.status === "skipped" && job.reason === "no input changed"));
  assert.equal(unchanged.builds.length, 0, "nothing to build");
  writeFileSync(join(repo, "herdview", "src", "App.tsx"), "export const x = 1;\n");
  const edited = await verify({ manifest, root: repo, out: join(out, "edited"), changed: commit, dryRun: true, log: () => {} });
  assert.equal(edited.dirty, true);
  assert.deepEqual(edited.changed, ["docs-note.md", "herdview/src/App.tsx"], "the committed docs note and the uncommitted edit");
  assert.equal(edited.jobs.filter(job => job.status === "queued").length, 3, "the real one still waits for --real");
  assert.equal(edited.exit, 0);
  assert.equal(readdirSync(join(out, "edited")).some(name => name === "build"), false, "a dry run builds nothing");
  // --at: the commit, not the dirty tree.
  const at = await verify({ manifest, root: repo, out: join(out, "at"), at: commit, only: ["alpha"], builds: ["kit"], log: () => {} });
  assert.equal(at.exit, 0, JSON.stringify({ error: at.error, jobs: at.jobs, builds: at.builds }));
  assert.equal(at.at, commit);
  assert.equal(at.head, commit);
  assert.equal(at.dirty, false);
  assert.equal(at.jobs.find(job => job.suite === "alpha")?.build, "kit");
  assert.deepEqual(at.builds.map(b => b.build), ["kit"]);
  assert.equal(readdirSync(join(out, "at")).includes("checkout"), false, "the detached checkout is removed with the run");
  const bad = await verify({ manifest, root: repo, out: join(out, "bad"), changed: "no-such-ref", log: () => {} });
  assert.equal(bad.exit, 1);
  assert.match(bad.error ?? "", /not a commit/);
  const missing = await verify({ manifest, root: repo, out: join(out, "missing"), at: "0000000", log: () => {} });
  assert.equal(missing.exit, 1);
});

// O7-1: what the plugin reads back from a report beside the hash — why a job failed or timed out,
// why another was skipped, and where and with what the run happened.
test("a failing suite reports its first failing line and a timed-out suite its limit; --only makes every other suite a `selected` skip", { skip: process.platform === "win32" }, async t => {
  const { repo, manifest, out } = stubRepo(t);
  const ui = join(repo, "herdview", "test", "ui");
  writeFileSync(join(ui, "epsilon-firefox.mjs"), 'console.log("ok 1 - fine");\nconsole.log("not ok 2 - epsilon renders");\nconsole.log("  ---");\nprocess.exit(2);\n');
  writeFileSync(join(ui, "zeta-firefox.mjs"), 'setTimeout(() => console.log("never"), 8000);\n');
  const suites: { name: string; builds?: string[]; proves: string; timeoutSec?: number }[] = manifest.suites;
  suites.push({ name: "epsilon", builds: ["web"], proves: "e" }, { name: "zeta", builds: ["web"], timeoutSec: 1, proves: "f" });
  const report = await verify({ manifest, root: repo, out, only: ["epsilon", "zeta"], concurrency: 2, log: () => {} });
  assert.equal(report.error, undefined, JSON.stringify(report.jobs));
  assert.equal(report.exit, 1);
  const by = (name: string) => report.jobs.find(job => job.suite === name)!;
  assert.equal(by("epsilon").status, "fail");
  assert.equal(by("epsilon").exit, 2);
  assert.equal(by("epsilon").reason, "not ok 2 - epsilon renders", "the first failing line of the log, not the exit code");
  assert.equal(by("zeta").status, "timeout");
  assert.equal(by("zeta").exit, 128, "killed on its limit");
  assert.equal(by("zeta").reason, "timeout after 1 s");
  for (const name of ["alpha", "beta", "gamma", "delta"]) {
    assert.equal(by(name).status, "skipped", name);
    assert.equal(by(name).skipKind, "selected", name);
  }
  assert.deepEqual(report.summary, { pass: 0, fail: 1, timeout: 1, refused: 0, skipped: 4 });
  assert.equal(reportHash(readFileSync(join(out, "report.json"), "utf8")), report.hash, "the hash is still of the saved file, new fields included");
});
