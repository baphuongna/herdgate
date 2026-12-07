// `heap.mjs --package <tgz>`: measure the server's idle PSS on the *shipped* runtime instead of the
// working tree's TypeScript.
//
// Why this exists (O8-plan A2, DEV-LOOP C37): the old lane spawned `test/perf/serve-build.mjs`, which
// imports `herdview/adapter/*.ts` and `herdview/server/bridge.ts` through Node's type stripping. That
// is the checkout's own source, run by a dev-mode runtime — 60.5–71 MiB of PSS for a command that
// ships as `dist/view-runtime/herdview/**/*.js` behind `bin/herdgate.mjs view`. The operator measured
// the packaged 0.16.11 build by hand at 23.4 MiB idle and 35.0 MiB with one client; the lane was
// measuring a different program. This module installs the tarball into a throw-away prefix outside
// the repo and starts the bridge the way the package starts it, so the number is the number of the
// artifact that ships.
//
// The tarball is copied first: `npm install` must never be pointed at a path that a later step could
// move, and the install's own dependencies resolve from its own directory. Nothing is written under
// the repo; the prefix lives in `mkdtemp(tmpdir())` and is removed by `cleanup()`.

import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Refusal } from "./refusal.mjs";

/** sha256 of a file's bytes, hex. */
export const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

/**
 * The digest `SHA256SUMS` records for `file`, or null when the file is not listed / the sums file is
 * absent. Coreutils' format: `<hex><space><space or *><name>`; `name` may carry a `./` prefix, which a
 * producer that ran `sha256sum out/*.tgz` from the release directory will have used. Only the basename
 * is compared — the sums file names its siblings relative to itself.
 */
export function digestFromSums(sumsPath, file) {
  if (!existsSync(sumsPath)) return null;
  const wanted = basename(file);
  for (const line of readFileSync(sumsPath, "utf8").split("\n")) {
    const match = /^([0-9a-f]{64})\s+\*?(.+?)\s*$/.exec(line);
    if (!match) continue;
    if (basename(match[2].replace(/^\.\//, "")) === wanted) return match[1];
  }
  return null;
}

/**
 * What `npm install <tgz>` produced, read from the lockfile npm wrote beside it. `installedCount` counts
 * every installed package directory including the tarball's own package, so a reader comparing two runs
 * compares the same quantity; `dependencies` lists the registry packages, which is what makes "11 gói"
 * in the operator's hand measurement checkable rather than remembered.
 */
function readInstall(prefix) {
  const lock = JSON.parse(readFileSync(join(prefix, "node_modules/.package-lock.json"), "utf8"));
  const entries = Object.entries(lock.packages ?? {});
  const own = entries.find(([key, value]) => value.link !== true && /^node_modules\/(@[^/]+\/)?[^/]+$/.test(key) && value.resolved && String(value.resolved).startsWith("file:"));
  return {
    root: own ? join(prefix, own[0]) : null,
    installedCount: entries.filter(([key]) => key !== "").length,
    dependencies: entries.filter(([key]) => key !== "").map(([key, value]) => `${key.replace(/^node_modules\//, "")}@${value.version ?? "?"}`),
  };
}

/**
 * The bridge entry the package runs for `herdgate view`, from the package's own manifest: the `bin`
 * entry is `bin/herdgate.mjs`, and that file dispatches `view` into `src/host/view.mjs` (bin/herdgate.mjs
 * `runView` import). Returned as an object so the report names both, and so a package whose layout
 * changed is caught here rather than by a mysterious exit.
 */
function findViewEntry(root) {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const bin = manifest.bin?.herdgate ?? null;
  if (!bin) throw new Refusal("no-bin", `gói không khai báo bin.herdgate trong package.json (${root})`);
  const binPath = join(root, bin);
  if (!existsSync(binPath)) throw new Refusal("no-bin-file", `bin.herdgate trỏ tới ${bin} nhưng tệp không có trong gói`);
  // `view` has to reach a module the tarball actually ships: the compiled runtime is what makes the
  // packaged bridge different from the source lane, so its absence is a refusal, not a fallback.
  const compiled = join(root, "dist/view-runtime/herdview/server/bridge.js");
  if (!existsSync(compiled)) {
    throw new Refusal("no-compiled-runtime", `gói thiếu dist/view-runtime/herdview/server/bridge.js — bridge đóng gói không chạy được`);
  }
  return { bin: binPath, viewModule: join(root, "src/host/view.mjs"), compiled };
}

/**
 * Install `<tgz>` into a fresh prefix outside the repo and locate the packaged bridge.
 *
 * Refuses (rather than falling back to the source lane) when: the tarball is missing; `SHA256SUMS`
 * beside it names a digest for this file that does not match; the install fails or leaves no lockfile;
 * the package has no `bin.herdgate`; or the compiled view runtime is absent. Each of those would make
 * the PSS number mean something other than "the shipped server", which is the only thing this lane is
 * for.
 *
 * @param {string} tgz path to the release tarball
 * @returns {Promise<{tgz: string, sha256: string, installDir: string, root: string, entry: object, installedCount: number, dependencies: string[], execPath: string, cleanup: () => void}>}
 */
export async function installPackage(tgz, { log = () => {} } = {}) {
  const tarball = join(tgz);
  if (!existsSync(tarball) || !statSync(tarball).isFile()) throw new Refusal("tgz-missing", `không có tệp tgz: ${tgz}`);
  const actual = sha256(tarball);
  const sumsPath = join(dirname(tarball), "SHA256SUMS");
  const expected = digestFromSums(sumsPath, tarball);
  // A sums file that exists but does not list this tarball is not a mismatch — it is an unverified
  // tarball, and the lane says which. `null` (no sums at all) is the documented "nếu có" case.
  if (expected !== null && expected !== actual) {
    throw new Refusal("tgz-sha-mismatch", `sha256 ${basename(tarball)} = ${actual}, SHA256SUMS ghi ${expected}`);
  }

  const installDir = mkdtempSync(join(tmpdir(), "hv-pkg-"));
  const cleanup = () => rmSync(installDir, { recursive: true, force: true, maxRetries: 2 });
  try {
    // The tarball is copied in so npm resolves it as a local file inside the prefix it installs into.
    const local = join(installDir, basename(tarball));
    copyFileSync(tarball, local);
    // A HOME of its own: npm writes a cache and may write a config, and a lane must not touch the
    // operator's home. `--ignore-scripts` because the package's postinstall patches ssh2 and installs
    // Pi skills — neither is part of the bridge's PSS, and a lane does not run a package's scripts.
    // `npm` from PATH. When this file is run through `npm run`, npm_execpath names its own js entry —
    // running that with this Node keeps the lane from depending on a shell alias.
    const npmArgv = ["install", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund", local];
    const npmCmd = process.env.npm_execpath ? process.execPath : "npm";
    const npm = spawnSync(npmCmd, process.env.npm_execpath ? [process.env.npm_execpath, ...npmArgv] : npmArgv, {
      cwd: installDir,
      encoding: "utf8",
      timeout: 180_000,
      env: { PATH: process.env.PATH, HOME: installDir, npm_config_cache: join(installDir, ".npm"), LANG: "C.UTF-8", TERM: "dumb" },
    });
    if (npm.status !== 0) {
      throw new Refusal("install-failed", `npm install ${basename(tarball)} thoát ${npm.status}: ${(npm.stderr ?? "").slice(-400) || (npm.stdout ?? "").slice(-400)}`);
    }
    if (!existsSync(join(installDir, "node_modules/.package-lock.json"))) {
      throw new Refusal("install-no-lock", `npm install xong nhưng không có node_modules/.package-lock.json — không kiểm được đã cài gì`);
    }
    const install = readInstall(installDir);
    if (!install.root) throw new Refusal("install-no-package", `node_modules không có gói nào cài từ file: (lockfile không nêu gói tgz)`);
    const entry = findViewEntry(install.root);
    const manifest = JSON.parse(readFileSync(join(install.root, "package.json"), "utf8"));
    log(`  package: ${manifest.name}@${manifest.version} → ${install.root} (${install.installedCount} gói)`);
    return {
      tgz: tarball, sha256: actual, expectedSha256: expected, installDir, root: install.root,
      entry: { bin: entry.bin, viewModule: entry.viewModule, compiled: entry.compiled },
      installedCount: install.installedCount, dependencies: install.dependencies,
      version: manifest.version, name: manifest.name,
      // The interpreter that will run the bridge: the same Node this lane runs on, resolved once so the
      // record names it rather than implying it.
      execPath: process.execPath,
      cleanup,
    };
  } catch (error) {
    cleanup();
    throw error;
  }
}

/**
 * Start the packaged bridge in its own pid and wait for the port it prints.
 *
 * `bin/herdgate.mjs view --foreground --no-open --port 0` is the exact command the operator runs; the
 * environment is the fixture's, so the bridge finds the fixture's hc/Herdr sockets and nothing of the
 * operator's. `--foreground` keeps it as this child instead of a detached worker, so the lane owns the
 * pid and stops it in `finally`.
 *
 * @returns {Promise<{pid: number, port: number, exit: Promise<void>, log: () => string, stop: (ms?: number) => Promise<string|null>}>}
 */
export async function startPackagedBridge(installed, env, { log = () => {} } = {}) {
  const argv = [installed.entry.bin, "view", "--foreground", "--no-open", "--port", "0"];
  const child = spawn(installed.execPath, argv, { cwd: installed.root, env, stdio: ["ignore", "pipe", "pipe"] });
  let text = "";
  const collect = (data) => { text = (text + String(data)).slice(-8000); };
  child.stdout.on("data", collect);
  child.stderr.on("data", collect);
  const exit = new Promise((resolve_) => child.once("exit", (code, signal) => resolve_({ code, signal })));
  const port = await new Promise((resolve_, reject) => {
    const deadline = Date.now() + 40_000;
    const timer = setInterval(() => {
      // `herdgate view` prints `Herdview: http://127.0.0.1:<port>/ (scope act)` once the server listens.
      const match = /Herdview: http:\/\/127\.0\.0\.1:(\d+)\//.exec(text);
      if (match) { clearInterval(timer); resolve_(Number(match[1])); return; }
      if (child.exitCode !== null || child.signalCode !== null) {
        clearInterval(timer);
        reject(new Refusal("entry-exit", `bridge đóng gói thoát trước khi in cổng (exit ${child.exitCode}): ${text.slice(-600)}`));
        return;
      }
      if (Date.now() > deadline) {
        clearInterval(timer);
        // A bridge that never said its port is still a live bridge: the caller gets no handle to stop,
        // so it is stopped here, or a refused run would leave a server behind it (C27/C30).
        try { process.kill(child.pid, "SIGKILL"); } catch { /* already gone */ }
        reject(new Refusal("entry-timeout", `bridge đóng gói không in cổng trong 40 s (đã kill pid ${child.pid}): ${text.slice(-600)}`));
      }
    }, 100);
  });
  log(`  packaged bridge: pid ${child.pid} on 127.0.0.1:${port}`);
  const alive = () => { try { process.kill(child.pid, 0); return true; } catch { return false; } };
  return {
    pid: child.pid,
    port,
    argv,
    exit,
    log: () => text,
    async stop(graceMs = 4000) {
      if (!alive()) return null;
      try { process.kill(child.pid, "SIGTERM"); } catch { /* already gone */ }
      const racing = await Promise.race([exit, delay(graceMs, "timeout", { ref: false })]);
      if (racing === "timeout" && alive()) {
        try { process.kill(child.pid, "SIGKILL"); } catch { /* already gone */ }
        await Promise.race([exit, delay(3000, undefined, { ref: false })]);
      }
      return alive() ? "still-alive" : null;
    },
  };
}

/** Files the packaged bridge must be able to serve for the app shell to boot; absent means "not a view build". */
const VIEW_SHELL = ["index.html", "manifest.webmanifest", "shell.json", "sw.js", "offline.html"];

/**
 * The build the packaged bridge serves: `src/host/view.mjs` resolves it from `herdview/dist` inside the
 * package (`HERDGATE_VIEW_DIST` overrides), so every file the shell needs must be there. A package
 * missing them cannot render a page and the lane has nothing to attach to.
 */
export function packagedBuildDir(installed) {
  const dist = join(installed.root, "herdview/dist");
  const missing = VIEW_SHELL.filter((file) => !existsSync(join(dist, file)));
  if (missing.length) throw new Refusal("no-view-build", `gói thiếu ${missing.join(", ")} trong herdview/dist — không có app shell để gắn`);
  return dist;
}
