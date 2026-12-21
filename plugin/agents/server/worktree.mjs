// Checkpoints of a worker's checkout. A clean checkout that goes leaves its
// ignored build directories (node_modules, dist, …) in a per-branch cache, so
// the next checkout of that branch links them back instead of rebuilding. A
// dirty checkout that the parent explicitly removes leaves its uncommitted
// work as a patch and an untracked tarball beside the worker's reports, to be
// applied again when the branch is checked out once more. Nothing here ever
// commits. `diff`, `log` and `gc` are read-only views of what is on disk.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { plain } from "./herdr.mjs";

const exec = promisify(execFile);
export const MAX_VIEW_BYTES = 64 * 1024;
const MAX_PATCH_BYTES = 64 * 1024 * 1024;
const SETUP_TIMEOUT_MS = 10 * 60_000;
const gitEnv = () => Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));

// Git in the recorded directory, never a repo redirected by inherited Git
// environment. A non-zero exit is an answer, not an exception.
export async function git(cwd, args, { timeout = 30_000, maxBuffer = 16 * 1024 * 1024 } = {}) {
  try {
    const { stdout, stderr } = await exec("git", args, { cwd, env: gitEnv(), timeout, maxBuffer, windowsHide: true });
    return { code: 0, stdout, stderr };
  } catch (error) {
    if (typeof error.code === "number" || typeof error.code === "string") return { code: typeof error.code === "number" ? error.code : 1, stdout: String(error.stdout ?? ""), stderr: String(error.stderr ?? "") };
    throw error;
  }
}

async function tar(args, cwd) {
  try {
    const { stdout, stderr } = await exec("tar", args, { cwd, env: gitEnv(), timeout: 60_000, maxBuffer: 1024 * 1024, windowsHide: true });
    return { code: 0, stdout, stderr };
  } catch (error) {
    if (error.killed) return { code: null, stdout: "", stderr: "timeout" };
    return { code: typeof error.code === "number" ? error.code : 1, stdout: String(error.stdout ?? ""), stderr: String(error.stderr ?? "") };
  }
}

/** Whether Git describes `path` as a directory inside a work tree: true in any repository, even one without a commit yet; false outside every repository, where Git is not installed, and wherever Git refuses or does not answer. */
export async function inWorkTree(path) {
  const { code, stdout } = await git(path, ["rev-parse", "--is-inside-work-tree"]);
  return code === 0 && stdout.trim() === "true";
}

/** The top-level state of a checkout: modified, untracked and ignored names. */
export async function statusOf(path) {
  const { code, stdout } = await git(path, ["status", "--porcelain=v1", "--ignored", "--", "."]);
  if (code !== 0) throw new Error("git status failed in the checkout");
  const modified = [], untracked = [], ignored = [];
  for (const line of stdout.split("\n")) {
    if (!line) continue;
    const mark = line.slice(0, 2);
    const name = line.slice(3);
    if (mark === "!!") ignored.push(name.replace(/\/$/, ""));
    else if (mark === "??") untracked.push(name);
    else modified.push(name);
  }
  return { dirty: modified.length + untracked.length > 0, modified, untracked, ignored };
}

const hash16 = value => createHash("sha256").update(String(value)).digest("hex").slice(0, 16);
/** `<state>/wt-cache/<repo-hash>/<branch-hash>/`: ignored directories of one branch of one repository. */
export const cacheDir = (state, repoKey, branch) => join(state, "wt-cache", hash16(repoKey), hash16(branch));
const cacheEntries = cache => { try { return readdirSync(cache).sort(); } catch { return []; } };

// A cached directory comes back as a real directory of the same name whose
// entries are links into the cache: Git keeps ignoring it by name (a link
// called node_modules would not match an ignore rule written for a directory),
// and removing the checkout deletes links, never the cache.
export function linkCached(path, cache) {
  const linked = [];
  for (const name of cacheEntries(cache)) {
    const source = join(cache, name);
    const target = join(path, name);
    let present = false;
    try { lstatSync(target); present = true; } catch { /* not there */ }
    if (present) continue;
    try {
      if (lstatSync(source).isDirectory()) {
        mkdirSync(target, { mode: 0o755 });
        for (const child of readdirSync(source)) symlinkSync(join(source, child), join(target, child));
      } else symlinkSync(source, target);
      linked.push(name);
    } catch { /* left to the checkout's own build */ }
  }
  return linked;
}

// Links that point into the cache are replaced by the cached content itself,
// so a directory that was linked back and then added to is whole again.
function unfoldCached(source, target) {
  let real;
  try { real = realpathSync(target); } catch { return; }
  for (const child of readdirSync(source)) {
    const link = join(source, child);
    try {
      if (!lstatSync(link).isSymbolicLink() || realpathSync(link) !== join(real, child)) continue;
      rmSync(link);
      renameSync(join(target, child), link);
    } catch { /* a link that is not the cache's stays */ }
  }
}

// Move the ignored directories of a clean checkout into the cache. A directory
// that is only links into the cache is left for git to delete (its content is
// already there); anything added to it since is brought back first. A directory
// that cannot be moved is left for git to delete, like before.
export function stashIgnored(path, cache, ignored) {
  const cached = [];
  for (const name of ignored) {
    const source = join(path, name);
    let stat;
    try { stat = lstatSync(source); } catch { continue; }
    if (!stat.isDirectory()) continue;
    const target = join(cache, name);
    if (existsSync(target)) {
      unfoldCached(source, target);
      if (readdirSync(source).every(child => { try { return lstatSync(join(source, child)).isSymbolicLink(); } catch { return false; } })) continue;
    }
    mkdirSync(cache, { recursive: true, mode: 0o700 });
    rmSync(target, { recursive: true, force: true });
    try { renameSync(source, target); }
    catch (error) {
      if (error.code !== "EXDEV") continue;
      // Another filesystem: copy, keeping symlinks as they are (node_modules/.bin).
      try { cpSync(source, target, { recursive: true, verbatimSymlinks: true }); rmSync(source, { recursive: true, force: true }); }
      catch { rmSync(target, { recursive: true, force: true }); continue; }
    }
    cached.push(name);
  }
  return cached.sort();
}

// Uncommitted work as `git diff --binary HEAD` plus a tarball of untracked
// files, beside the worker's reports. No commit is made or referenced.
export async function savePatch(state, workerId, path) {
  const dir = join(state, "reports", workerId);
  const diff = await git(path, ["diff", "--binary", "HEAD", "--"], { maxBuffer: MAX_PATCH_BYTES });
  const saved = {};
  if (diff.code === 0 && diff.stdout.length) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = join(dir, "worktree.patch");
    writeFileSync(file, diff.stdout, { mode: 0o600 });
    saved.patch = file;
    saved.modified = (diff.stdout.match(/^diff --git /gm) ?? []).length;
  } else if (diff.code !== 0) saved.error = /maxBuffer|buffer/.test(diff.stderr) ? "too_large" : "diff_failed";
  const others = await git(path, ["ls-files", "--others", "--exclude-standard", "-z"]);
  const files = others.stdout.split("\0").filter(Boolean);
  if (others.code === 0 && files.length) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const list = join(dir, "worktree.untracked.list");
    const file = join(dir, "worktree.untracked.tar");
    writeFileSync(list, `${files.join("\0")}\0`, { mode: 0o600 });
    const packed = await tar(["-cf", file, "-C", path, "--null", "-T", list], path);
    rmSync(list, { force: true });
    if (packed.code === 0) { saved.untracked = file; saved.untrackedFiles = files.length; }
    else { rmSync(file, { force: true }); saved.error ??= "tar_failed"; }
  }
  return saved;
}

// Put saved work back onto a checkout of the same branch. A patch that no
// longer applies is kept on disk and reported, never forced.
export async function applyPatch(path, { patch, untracked }) {
  const result = { patch: false, untracked: false };
  if (patch && existsSync(patch)) {
    const applied = await git(path, ["apply", "--3way", "--whitespace=nowarn", patch], { maxBuffer: 8 * 1024 * 1024 });
    result.patch = applied.code === 0;
    if (!result.patch) result.reason = /conflict|does not apply|patch failed|already exists/i.test(applied.stderr) ? "conflict" : "failed";
  }
  if (untracked && existsSync(untracked)) result.untracked = (await tar(["-xf", untracked, "-C", path], path)).code === 0;
  return result;
}

// The parent's own setup command, run once in the checkout before Pi starts.
// Its outcome is recorded with the checkout; a failure refuses the launch.
export async function runSetup(path, command) {
  const started = Date.now();
  const shell = process.platform === "win32" ? [process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", command]] : ["/bin/sh", ["-c", command]];
  const run = await new Promise(resolve => execFile(shell[0], shell[1], { cwd: path, env: gitEnv(), timeout: SETUP_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024, windowsHide: true },
    (error, stdout, stderr) => resolve({ exitCode: error ? (error.killed ? null : Number(error.code) || 1) : 0, timedOut: Boolean(error?.killed), output: plain(`${stdout ?? ""}\n${stderr ?? ""}`).trim().slice(-4000) })));
  return { command, at: started, durationMs: Date.now() - started, exitCode: run.exitCode, ...(run.timedOut ? { timedOut: true } : {}), ...(run.output ? { outputTail: run.output } : {}) };
}

export const VERIFY_TIMEOUT_MS = 30 * 60_000;

// One argument as the shell reads it back: bare when it is plain, quoted otherwise.
const shellWord = word => /^[A-Za-z0-9_@%+=:,./-]+$/.test(word) ? word : `'${word.replace(/'/g, `'\\''`)}'`;

// The project's verification, as the parent wrote it, in the checkout. The
// output is kept short; the report the command writes is the evidence.
export async function runVerify(path, argv, { env = {} } = {}) {
  const started = Date.now();
  const command = argv.map(shellWord).join(" ");
  const shell = process.platform === "win32" ? [process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", argv.join(" ")]] : ["/bin/sh", ["-c", command]];
  const run = await new Promise(resolve => execFile(shell[0], shell[1], { cwd: path, env: { ...gitEnv(), ...env }, timeout: VERIFY_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
    (error, stdout, stderr) => resolve({ exitCode: error ? (error.killed ? null : Number(error.code) || 1) : 0, timedOut: Boolean(error?.killed), output: plain(`${stdout ?? ""}\n${stderr ?? ""}`).trim().slice(-4000) })));
  return { command, at: started, durationMs: Date.now() - started, exitCode: run.exitCode, ...(run.timedOut ? { timedOut: true } : {}), ...(run.output ? { outputTail: run.output } : {}) };
}

const bounded = text => {
  const value = plain(text);
  if (Buffer.byteLength(value) <= MAX_VIEW_BYTES) return value;
  const cut = Buffer.from(value).subarray(0, MAX_VIEW_BYTES).toString("utf8");
  return `${cut}\n(output cut at 64 KiB; read the checkout for the rest)`;
};

/** `git status --short` and the diff against `base` (HEAD by default), bounded. */
export async function diffView(path, { stat = false, base = "HEAD" } = {}) {
  const status = await git(path, ["status", "--short", "--"], { maxBuffer: 8 * 1024 * 1024 });
  if (status.code !== 0) throw new Error("git status failed in the checkout");
  const diff = await git(path, ["diff", ...(stat ? ["--stat"] : []), ...(base ? [base] : []), "--"], { maxBuffer: 16 * 1024 * 1024 });
  if (diff.code !== 0) throw new Error(`git diff failed in the checkout: ${plain(diff.stderr).trim().slice(-200)}`);
  return bounded(`${status.stdout}${diff.stdout}`.trimEnd());
}

/** The branch's own commits since `base` (or the last `n` commits), bounded. */
export async function logView(path, { n = 50, base } = {}) {
  // A base is never read as an option, whoever the caller (the CLI checks it first, as for diff).
  if (base && (typeof base !== "string" || base.startsWith("-"))) throw new Error("Give --base as a Git ref (branch, tag or commit)");
  const log = await git(path, ["log", "--oneline", "--no-decorate", `-n`, String(n), "--end-of-options", ...(base ? [`${base}..HEAD`] : []), "--"], { maxBuffer: 8 * 1024 * 1024 });
  if (log.code !== 0) throw new Error(`git log failed in the checkout: ${plain(log.stderr).trim().slice(-200)}`);
  return bounded(log.stdout.trimEnd());
}


const listDirs = (at) => { try { return readdirSync(at, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort(); } catch { return []; } };

/** Real bytes under `dir` and the newest mtime in it; links are not followed. */
function measure(dir) {
  let bytes = 0, newest = 0;
  const walk = (at) => {
    for (const name of listNames(at)) {
      const full = join(at, name);
      let st; try { st = lstatSync(full); } catch { continue; }
      if (st.isDirectory()) walk(full);
      else if (!st.isSymbolicLink()) { bytes += st.size; if (st.mtimeMs > newest) newest = st.mtimeMs; }
    }
  };
  try { walk(dir); } catch { /* removed meanwhile */ }
  return { bytes, newest };
}
const listNames = (at) => { try { return readdirSync(at); } catch { return []; } };

/**
 * Keep the worktree cache under `maxBytes` by removing the least recently written branch caches
 * (`gc.cache_gb`; 22/12/2026 — the knob was in the config but nothing had ever read it, and a state
 * dir held 758 MB of node_modules and dist for branches long gone). With `dryRun` nothing is
 * removed and every cache that would go is still reported.
 */
export function trimCache(state, { maxBytes = 0, dryRun = false } = {}) {
  const items = [];
  if (!(maxBytes > 0)) return items;
  const root = join(state, "wt-cache");
  const entries = listDirs(root).flatMap(repo => listDirs(join(root, repo)).map(branch => join(root, repo, branch))).map(dir => ({ dir, ...measure(dir) }));
  const total = entries.reduce((sum, e) => sum + e.bytes, 0);
  if (total <= maxBytes) return items;
  let left = total;
  for (const e of entries.sort((a, b) => a.newest - b.newest)) {
    if (left <= maxBytes) break;
    if (!dryRun) rmSync(e.dir, { recursive: true, force: true });
    left -= e.bytes;
    items.push({ path: e.dir, bytes: e.bytes, action: dryRun ? "would delete" : "deleted", why: `wt-cache is ${Math.round(total / 1e8) / 10} GB, over the ${maxBytes / 1e9} GB cap; least recently written first` });
  }
  return items;
}
