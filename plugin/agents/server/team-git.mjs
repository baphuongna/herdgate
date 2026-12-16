// Git for teams (herdgate-teams 02 §7): the branches of a Lead, the Peer hooks, and the merges code
// makes. Every command runs in a directory the registry recorded, with no inherited GIT_* variable
// and none of a member's or Herdr's variables; a ref code writes is written with the repository's
// own hooks off (`core.hooksPath=/dev/null`) and with its old value checked (`update-ref <new> <old>`).
// Nothing here checks out, resets or merges inside a working tree a person or an agent uses: the
// integration branch is never checked out, a trial merge is `merge-tree --write-tree`, and the test
// of a trial runs in a temporary worktree of its own.
import { execFile } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, isAbsolute, join, resolve } from "node:path";
import { scrubbedEnv } from "./runner.mjs";
import { releaseLock, takeLock } from "./tables.mjs";

export const ZERO = /^0+$/;
const IDENTITY = { GIT_AUTHOR_NAME: "herdgate", GIT_AUTHOR_EMAIL: "herdgate@localhost", GIT_COMMITTER_NAME: "herdgate", GIT_COMMITTER_EMAIL: "herdgate@localhost" };
const NO_HOOKS = ["-c", "core.hooksPath=/dev/null"];
export const TEST_TIMEOUT_MS = 30 * 60_000;

/** The environment of every git and test process here: scrubbed of members, Herdr and Pi (02 §5), and of GIT_*. */
export const cleanEnv = (env = process.env) => Object.fromEntries(Object.entries(scrubbedEnv(env)).filter(([key]) => !/^GIT_/i.test(key)));

/**
 * The environment of a test command: `cleanEnv`, with the directory of the node herdgate runs on first on PATH. A gate
 * runs in whichever process confirms it — a shell with nvm, or a user service whose PATH holds only the system node
 * (v18 here, which refuses `--test-timeout`) — and the same approved command has to mean the same node in both.
 */
export function testEnv(env = process.env, execPath = process.execPath) {
  const out = cleanEnv(env);
  const key = Object.keys(out).find(name => name.toUpperCase() === "PATH") ?? "PATH";
  const dirs = String(out[key] ?? "").split(delimiter).filter(Boolean);
  const own = dirname(execPath);
  out[key] = [own, ...dirs.filter(dir => dir !== own)].join(delimiter);
  return out;
}

/** Git in `cwd`; a non-zero exit is an answer `{ code, stdout, stderr }`, never an exception. */
export function git(cwd, args, { env = {}, input = null, timeout = 120_000, maxBuffer = 64 * 1024 * 1024 } = {}) {
  return new Promise(done => {
    const child = execFile("git", args, { cwd, env: { ...cleanEnv(), GIT_OPTIONAL_LOCKS: "0", ...env }, timeout, maxBuffer, windowsHide: true },
      (error, stdout, stderr) => done({ code: error ? (typeof error.code === "number" ? error.code : 1) : 0, stdout: String(stdout ?? ""), stderr: String(stderr ?? "") }));
    if (input !== null) child.stdin.end(input);
  });
}
const ok = async (cwd, args, options) => {
  const out = await git(cwd, args, options);
  if (out.code !== 0) throw new Error(`git ${args.filter(a => !a.startsWith("core.hooksPath")).slice(0, 3).join(" ")} failed: ${out.stderr.trim().split("\n").at(-1) ?? ""}`);
  return out.stdout.trim();
};

// ---- names (02 §7.1): never a bare team/<lead>, which git could not keep beside team/<lead>/… ----

const SAFE = /^[a-z0-9][a-z0-9._-]{0,39}$/;
export const TASK_NAME = SAFE;
export function branchesOf(lead) {
  if (!SAFE.test(lead ?? "")) throw new Error("A team name is lowercase letters, digits, . _ and -");
  return { work: `team/${lead}/work`, int: `team/${lead}/int`, task: task => {
    if (!SAFE.test(task ?? "")) throw new Error("A task name is lowercase letters, digits, . _ and - (at most 40)");
    return `team/${lead}/t/${task}`;
  } };
}

/** `{ top, common }` of the repository `cwd` is in, or `null` outside any. */
export async function repoOf(cwd) {
  if (!cwd || !existsSync(cwd)) return null;
  const out = await git(cwd, ["rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir"]);
  if (out.code !== 0) return null;
  const [top, common] = out.stdout.trim().split("\n");
  return top && common ? { top, common } : null;
}

/** The commit `ref` names, or `null`. */
export async function commitOf(cwd, ref) {
  const out = await git(cwd, ["rev-parse", "--verify", "-q", "--end-of-options", `${ref}^{commit}`]);
  return out.code === 0 ? out.stdout.trim() : null;
}
export const isAncestor = async (cwd, a, b) => (await git(cwd, ["merge-base", "--is-ancestor", a, b])).code === 0;

/** Write `ref` to `next` only if it still holds `old` (`null`: only if it does not exist yet). Hooks off. */
export async function casRef(cwd, ref, next, old, message = "herdgate") {
  const out = await git(cwd, [...NO_HOOKS, "update-ref", "-m", message, ref, next, old ?? ""]);
  return out.code === 0;
}
/** Delete `ref` only if it still holds `old`. */
export async function deleteRef(cwd, ref, old) {
  return (await git(cwd, [...NO_HOOKS, "update-ref", "-d", ref, old])).code === 0;
}

/** `.herdgate/` in the repository's `info/exclude` (02 §4.1: it is never anyone's change). Returns whether it was added. */
export function excludeHerdgate(common) {
  const file = join(common, "info", "exclude");
  let text = "";
  try { text = readFileSync(file, "utf8"); } catch { /* none yet */ }
  if (text.split("\n").some(line => line.trim() === ".herdgate/")) return false;
  mkdirSync(join(common, "info"), { recursive: true });
  writeFileSync(file, `${text}${text && !text.endsWith("\n") ? "\n" : ""}.herdgate/\n`);
  return true;
}

/**
 * The Lead's branches (02 §7.1): `team/<lead>/int` created from `base` and checked out nowhere, and
 * the reflogs of every `team/*` branch kept (`gc.refs/heads/team/*.reflogExpire never`, in the
 * repository's common config: a per-worktree setting only binds a gc run inside that worktree — S6).
 */
export async function prepareTeamRepo(cwd, lead, { base = "main" } = {}) {
  const repo = await repoOf(cwd);
  if (!repo) return null;
  const { work, int } = branchesOf(lead);
  const baseCommit = await commitOf(repo.top, base) ?? await commitOf(repo.top, "HEAD");
  if (!baseCommit) throw new Error(`The repository has no commit to start ${int} from`);
  const existing = await commitOf(repo.top, `refs/heads/${int}`);
  const created = existing ? false : await casRef(repo.top, `refs/heads/${int}`, baseCommit, null, `herdgate: integration branch of ${lead}`);
  if (!existing && !created) throw new Error(`Could not create ${int}`);
  for (const key of ["reflogExpire", "reflogExpireUnreachable"]) await git(repo.top, ["config", "--file", join(repo.common, "config"), `gc.refs/heads/team/*.${key}`, "never"]);
  excludeHerdgate(repo.common);
  return { ...repo, work, int, base: baseCommit, intCreated: created, workExists: Boolean(await commitOf(repo.top, `refs/heads/${work}`)) };
}

// ---- the Peer hooks (02 §7.3, spike S6) ----

/** Client hooks a repository may have: each is chained, so installing ours changes none of them. */
export const HOOK_NAMES = ["applypatch-msg", "pre-applypatch", "post-applypatch", "pre-commit", "pre-merge-commit", "prepare-commit-msg", "commit-msg",
  "post-commit", "pre-rebase", "post-checkout", "post-merge", "pre-push", "reference-transaction", "post-rewrite", "pre-auto-gc", "post-index-change", "push-to-checkout", "sendemail-validate"];

const HOOK = `#!/bin/sh
# herdgate Peer hook (herdgate-teams 02 §7.3), written by code. A guard against mistakes, not a sandbox:
# it refuses a push, and a ref write to any branch but the Peer's own (or a tag), then runs the
# repository's own hook of the same name. The Peer's branch and the original hooks are in this
# worktree's own config (extensions.worktreeConfig).
name=\${0##*/}
own=$(git config --get herdgate.peerBranch)
orig=$(git config --get herdgate.origHooks)
input=
case "$name" in
  pre-push)
    echo "herdgate: a Peer does not push; your Lead integrates your branch ($own)" >&2
    exit 1 ;;
  reference-transaction)
    input=$(cat)
    if [ "$1" = prepared ]; then
      printf '%s\\n' "$input" | while read -r old new ref; do
        [ -n "$ref" ] || continue
        case "$new" in *[!0]*) gone= ;; *) gone=1 ;; esac
        case "$ref" in
          "$own") if [ -n "$gone" ]; then echo "herdgate: refused deleting $ref: it is your task branch" >&2; exit 1; fi ;;
          refs/heads/*|refs/tags/*) echo "herdgate: refused $ref: a Peer writes only its own branch \${own#refs/heads/}" >&2; exit 1 ;;
        esac
      done || exit 1
    fi ;;
esac
# Chained once, never to a herdgate hook directory (ours or another's): HERDGATE_HOOK_DEPTH marks a
# hook already inside the chain, and a directory whose hook is a herdgate script is not an original.
if [ -n "$orig" ] && [ -z "$HERDGATE_HOOK_DEPTH" ]; then
  case "$orig" in /*) dir=$orig ;; *) dir="$(git rev-parse --show-toplevel 2>/dev/null)/$orig" ;; esac
  hook="$dir/$name"
  self=$(cd "\${0%/*}" 2>/dev/null && pwd -P)
  there=$(cd "$dir" 2>/dev/null && pwd -P)
  if [ "$there" = "$self" ] || grep -q '^# herdgate .* hook (herdgate-teams' "$hook" 2>/dev/null; then hook=; fi
  HERDGATE_HOOK_DEPTH=1
  export HERDGATE_HOOK_DEPTH
  if [ -n "$hook" ] && [ -f "$hook" ] && [ -x "$hook" ]; then
    if [ "$name" = reference-transaction ]; then
      if [ -n "$input" ]; then printf '%s\\n' "$input" | "$hook" "$@"; else "$hook" "$@" </dev/null; fi
      exit $?
    fi
    exec "$hook" "$@"
  fi
fi
exit 0
`;

/** Whether `dir` holds herdgate's own hook scripts (a Peer's or a Lead's), never an original to chain to. */
export function isHerdgateHookDir(dir) {
  try { return /^# herdgate .* hook \(herdgate-teams/m.test(readFileSync(join(dir, "reference-transaction"), "utf8")); } catch { return false; }
}

/**
 * `core.hooksPath` of one worktree set to `hooksDir`, and `herdgate.origHooks` to the hooks it ran
 * before: a configured hooks path such as husky's, else `<common>/hooks` — never a herdgate hook
 * directory. That matters because `git worktree add` copies the source worktree's `config.worktree`:
 * a Peer's worktree made from its Lead's starts with the Lead's hooks path, and taking it as the
 * original made the Lead hook chain to itself forever. Keys of the other role (`drop`) copied that
 * way are removed.
 */
async function bindHooks(worktree, repo, hooksDir, { drop = [] } = {}) {
  await ok(worktree, ["config", "--file", join(repo.common, "config"), "extensions.worktreeConfig", "true"]);
  const current = (await git(worktree, ["config", "--get", "core.hooksPath"])).stdout.trim();
  const kept = (await git(worktree, ["config", "--worktree", "--get", "herdgate.origHooks"])).stdout.trim();
  const usable = path => {
    if (!path) return false;
    const absolute = isAbsolute(path) ? path : join(worktree, path);
    return resolve(absolute) !== resolve(hooksDir) && !isHerdgateHookDir(absolute);
  };
  const orig = usable(current) ? current : usable(kept) ? kept : join(repo.common, "hooks");
  await ok(worktree, ["config", "--worktree", "core.hooksPath", hooksDir]);
  await ok(worktree, ["config", "--worktree", "herdgate.origHooks", orig]);
  for (const key of drop) await git(worktree, ["config", "--worktree", "--unset-all", key]);
  return orig;
}

/** Write the hook directory (one script under every client hook name); idempotent. */
export function writeHookDir(dir) { return writeScripts(dir, HOOK); }
function writeScripts(dir, script) {
  mkdirSync(dir, { recursive: true, mode: 0o755 });
  for (const name of HOOK_NAMES) {
    const file = join(dir, name);
    let same = false;
    try { same = readFileSync(file, "utf8") === script; } catch { /* new */ }
    if (!same) writeFileSync(file, script, { mode: 0o755 });
    chmodSync(file, 0o755);
  }
  return dir;
}

/**
 * Bind the Peer hooks to one worktree only: `extensions.worktreeConfig`, then in that worktree's own
 * config `core.hooksPath` (our directory), `herdgate.peerBranch` and `herdgate.origHooks` (the hooks
 * the worktree ran before: a configured `core.hooksPath` such as husky's, else `<common>/hooks`).
 * The owner's, the Lead's and the main checkout's hooks are untouched.
 */
export async function installPeerHooks(worktree, { branch, hooksDir }) {
  const repo = await repoOf(worktree);
  if (!repo) throw new Error("The Peer's checkout is not a git worktree");
  writeHookDir(hooksDir);
  const orig = await bindHooks(worktree, repo, hooksDir, { drop: ["herdgate.leadLog", "herdgate.leadWatch"] });
  await ok(worktree, ["config", "--worktree", "herdgate.peerBranch", `refs/heads/${branch}`]);
  return { hooksDir, branch, orig };
}

// ---- the Lead hook (02 §7.4): log-only, it never blocks ----

const LEAD_HOOK = `#!/bin/sh
# herdgate Lead hook (herdgate-teams 02 §7.4), written by code. It only records: when a ref transaction
# in this worktree commits a change to the watched ref (refs/heads/main), one JSON line goes to the log
# herdgate reads (snapshot of the old ref, the live-checkout policy, the Lead's owner told, the charter's
# order checked). It never refuses anything; then the repository's own hook of the same name runs.
name=\${0##*/}
log=$(git config --get herdgate.leadLog)
watch=$(git config --get herdgate.leadWatch)
[ -n "$watch" ] || watch=refs/heads/main
orig=$(git config --get herdgate.origHooks)
input=
if [ "$name" = reference-transaction ]; then
  input=$(cat)
  if [ "$1" = committed ] && [ -n "$log" ]; then
    printf '%s\\n' "$input" | while read -r old new ref; do
      [ "$ref" = "$watch" ] || continue
      printf '{"old":"%s","new":"%s","ref":"%s","at":%s}\\n' "$old" "$new" "$ref" "$(date +%s)" >> "$log" 2>/dev/null
    done
  fi
fi
# Chained once, never to a herdgate hook directory (ours or another's): HERDGATE_HOOK_DEPTH marks a
# hook already inside the chain, and a directory whose hook is a herdgate script is not an original.
if [ -n "$orig" ] && [ -z "$HERDGATE_HOOK_DEPTH" ]; then
  case "$orig" in /*) dir=$orig ;; *) dir="$(git rev-parse --show-toplevel 2>/dev/null)/$orig" ;; esac
  hook="$dir/$name"
  self=$(cd "\${0%/*}" 2>/dev/null && pwd -P)
  there=$(cd "$dir" 2>/dev/null && pwd -P)
  if [ "$there" = "$self" ] || grep -q '^# herdgate .* hook (herdgate-teams' "$hook" 2>/dev/null; then hook=; fi
  HERDGATE_HOOK_DEPTH=1
  export HERDGATE_HOOK_DEPTH
  if [ -n "$hook" ] && [ -f "$hook" ] && [ -x "$hook" ]; then
    if [ "$name" = reference-transaction ]; then
      if [ -n "$input" ]; then printf '%s\\n' "$input" | "$hook" "$@"; else "$hook" "$@" </dev/null; fi
      exit $?
    fi
    exec "$hook" "$@"
  fi
fi
exit 0
`;

/** Write the Lead hook directory (one script under every client hook name); idempotent. */
export function writeLeadHookDir(dir) { return writeScripts(dir, LEAD_HOOK); }

/**
 * Bind the Lead hook to the Lead's worktree only (as the Peer hooks are): `core.hooksPath` in that
 * worktree's config, `herdgate.leadLog` (the file the hook appends to), `herdgate.leadWatch`
 * (refs/heads/<target>) and `herdgate.origHooks` (chained). The main checkout's hooks are untouched.
 */
export async function installLeadHooks(worktree, { hooksDir, log, target = "main" }) {
  const repo = await repoOf(worktree);
  if (!repo) throw new Error("The Lead's checkout is not a git worktree");
  writeLeadHookDir(hooksDir);
  mkdirSync(dirname(log), { recursive: true, mode: 0o700 });
  const orig = await bindHooks(worktree, repo, hooksDir, { drop: ["herdgate.peerBranch"] });
  await ok(worktree, ["config", "--worktree", "herdgate.leadLog", log]);
  await ok(worktree, ["config", "--worktree", "herdgate.leadWatch", `refs/heads/${target}`]);
  return { hooksDir, log, orig };
}

// ---- what a branch changed, and trial merges ----

/** The files `head` changed since it left `base` (three-dot: the merge base), `.herdgate/**` included. */
export async function changedFiles(cwd, base, head) {
  const out = await git(cwd, ["diff", "--name-only", "-z", "--no-renames", `${base}...${head}`, "--"]);
  if (out.code !== 0) throw new Error(`git could not list what ${head} changed`);
  return out.stdout.split("\0").filter(Boolean);
}

/** `git merge-tree --write-tree ours theirs`: `{ clean, tree, conflicts }`; nothing is checked out. */
export async function trialMerge(cwd, ours, theirs) {
  const out = await git(cwd, ["merge-tree", "--write-tree", "--name-only", "--no-messages", ours, theirs]);
  const lines = out.stdout.split("\n").filter(Boolean);
  if (out.code === 0) return { clean: true, tree: lines[0], conflicts: [] };
  if (out.code === 1 && lines[0]) return { clean: false, tree: lines[0], conflicts: [...new Set(lines.slice(1))] };
  throw new Error(`git merge-tree failed: ${out.stderr.trim().split("\n").at(-1) ?? ""}`);
}

/** A commit of `tree` with `parents` (author and committer herdgate), never on any branch by itself. */
export const commitTree = (cwd, tree, parents, message) => ok(cwd, ["commit-tree", "--no-gpg-sign", tree, ...parents.flatMap(p => ["-p", p]), "-m", message], { env: IDENTITY });

/** The commit `source` merged into `target` would make: a fast-forward, nothing (already in), or a merge commit. */
export async function mergeCommit(cwd, target, source, message) {
  const old = await commitOf(cwd, target);
  const from = await commitOf(cwd, source);
  if (!old || !from) throw new Error(`No commit at ${old ? source : target}`);
  if (await isAncestor(cwd, from, old)) return { old, commit: old, kind: "noop" };
  if (await isAncestor(cwd, old, from)) return { old, commit: from, kind: "ff" };
  const trial = await trialMerge(cwd, old, from);
  if (!trial.clean) return { old, commit: null, kind: "conflict", conflicts: trial.conflicts };
  return { old, commit: await commitTree(cwd, trial.tree, [old, from], message), kind: "merge" };
}

/**
 * The code merge (02 §7.4): under lock `merge:<repo>`, `source` into the branch `target` (a full ref)
 * by `merge-tree` and `commit-tree`, then `update-ref <new> <old>`: a ref that moved meanwhile is never
 * overwritten. `write` (optional) replaces the ref update, for a branch checked out somewhere (merge-main).
 */
export async function codeMerge(db, cwd, { target, source, message, holder, write = null }) {
  const repo = await repoOf(cwd);
  if (!repo) throw new Error("Not a git repository");
  const lock = `merge:${repo.common}`;
  if (!takeLock(db, lock, holder, { ttlMs: 10 * 60_000 })) return { ok: false, reason: "busy", detail: "another merge into this repository is running; try again" };
  try {
    const made = await mergeCommit(repo.top, target, source, message);
    if (made.kind === "conflict") return { ok: false, reason: "conflict", conflicts: made.conflicts, old: made.old };
    if (made.kind === "noop") return { ok: true, kind: "noop", old: made.old, commit: made.old };
    const written = write ? await write(made) : await casRef(repo.top, target, made.commit, made.old, message);
    if (!written) return { ok: false, reason: "moved", detail: `${target} moved during the merge; nothing was written`, old: made.old };
    return { ok: true, kind: made.kind, old: made.old, commit: made.commit, ...(typeof written === "object" ? written : {}) };
  } finally { releaseLock(db, lock, holder); }
}

/** The TAP `not ok` lines of a test run (node --test and most runners), at most 20: what a gate's reason names first. */
export function failingTests(output, max = 20) {
  const out = [];
  for (const line of String(output).split("\n")) {
    const match = /^\s*(not ok \d+ - .*)$/.exec(line);
    if (match && !out.includes(match[1].slice(0, 200))) out.push(match[1].slice(0, 200));
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Run `command` (a line from teams.json `test_commands`) on `commit` in a temporary worktree of its own,
 * with the scrubbed environment and the repository's hooks off; the worktree goes afterwards.
 */
export async function testOnCommit(cwd, commit, command, { timeout = TEST_TIMEOUT_MS } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-gate-"));
  const path = join(dir, "tree");
  const started = Date.now();
  try {
    await ok(cwd, [...NO_HOOKS, "worktree", "add", "--detach", "--", path, commit]);
    const run = await new Promise(done => execFile("/bin/sh", ["-c", command], { cwd: path, env: testEnv(), timeout, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        const output = `${stdout ?? ""}\n${stderr ?? ""}`.trim();
        done({ exitCode: error ? (error.killed ? null : Number(error.code) || 1) : 0, timedOut: Boolean(error?.killed),
          tail: output.slice(-2000), failing: failingTests(output) });
      }));
    return { command, ...run, durationMs: Date.now() - started };
  } finally {
    await git(cwd, [...NO_HOOKS, "worktree", "remove", "--force", "--", path]);
    rmSync(dir, { recursive: true, force: true });
    await git(cwd, ["worktree", "prune"]);
  }
}

/** The working trees that have `refs/heads/<branch>` checked out. */
export async function checkoutsOf(cwd, branch) {
  const out = await git(cwd, ["worktree", "list", "--porcelain", "-z"]);
  const paths = [];
  let path = null;
  for (const field of out.stdout.split("\0")) {
    if (field.startsWith("worktree ")) path = field.slice(9);
    else if (field === `branch refs/heads/${branch}` && path) paths.push(path);
  }
  return paths;
}

/** Whether a working tree has no change and no untracked file (ignored files do not count). */
export async function cleanTree(path) {
  const out = await git(path, ["status", "--porcelain=v1", "-z", "--untracked-files=normal"]);
  return out.code === 0 && out.stdout === "";
}

/** The files `after` differs from `before` in (two commits or trees). */
export async function filesBetween(cwd, before, after) {
  const out = await git(cwd, ["diff", "--name-only", "-z", "--no-renames", before, after, "--"]);
  return out.code === 0 ? out.stdout.split("\0").filter(Boolean) : null;
}

/** Whether `path` is a file in `commit`'s tree. */
export async function fileIn(cwd, commit, path) {
  return (await git(cwd, ["cat-file", "-e", `${commit}:${path.replace(/^\.\//, "")}`])).code === 0;
}

export const absolute = path => typeof path === "string" && isAbsolute(path);
