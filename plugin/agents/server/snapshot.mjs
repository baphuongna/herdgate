// Snapshots of a member's checkout (herdgate-teams 02 §7.2, T15): the whole working tree — tracked
// edits and untracked files alike — as a commit under `refs/herdgate/snap/<member>/<seq>`, so a turn's
// work survives a removed checkout, a `reset --hard` or a deleted branch. A snapshot is built in a
// temporary index copied from the real one (`add -A` then only re-hashes what changed), then
// `write-tree`, `commit-tree` and a create-only `update-ref`: HEAD, the index, every branch and the files
// of the checkout are never touched. Untracked files over 50 MB and files that look like secrets are
// left out, and the snapshot's message names what was left out and why.
import { execFile } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
export const SNAP_PREFIX = "refs/herdgate/snap";
export const MAX_SNAP_FILE_BYTES = 50 * 1024 * 1024;
const MEMBER = /^[0-9A-Za-z][0-9A-Za-z_-]{0,63}$/;
// `.env*`, `*.pem`, `id_*`, `*.key` by file name (02 §7.2).
const SECRET = /^(?:\.env.*|id_.*|.*\.pem|.*\.key)$/;
const IDENTITY = { GIT_AUTHOR_NAME: "herdgate", GIT_AUTHOR_EMAIL: "herdgate@localhost", GIT_COMMITTER_NAME: "herdgate", GIT_COMMITTER_EMAIL: "herdgate@localhost" };

export const looksSecret = path => SECRET.test(basename(path));

// Git in the given directory only: no inherited GIT_* redirects it elsewhere. A non-zero exit is an answer.
async function git(cwd, args, extra = {}, { timeout = 120_000, maxBuffer = 64 * 1024 * 1024 } = {}) {
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))), GIT_OPTIONAL_LOCKS: "0", ...extra };
  try {
    const { stdout, stderr } = await exec("git", args, { cwd, env, timeout, maxBuffer, windowsHide: true });
    return { code: 0, stdout, stderr };
  } catch (error) {
    if (typeof error.code === "number" || typeof error.code === "string") return { code: typeof error.code === "number" ? error.code : 1, stdout: String(error.stdout ?? ""), stderr: String(error.stderr ?? "") };
    throw error;
  }
}

const memberRefs = member => `${SNAP_PREFIX}/${member}/`;
function checkMember(member) {
  if (typeof member !== "string" || !MEMBER.test(member)) throw new Error("A snapshot belongs to a member ID (letters, digits, - and _)");
}

/** Every snapshot of `member` in the repository `cwd` belongs to, oldest first:
 *  `{ seq, ref, commit, at, reason, skipped }` (`at` in epoch ms). */
export async function listSnapshots(cwd, member) {
  checkMember(member);
  const listed = await git(cwd, ["for-each-ref", "--format=%(refname)%00%(objectname)%00%(creatordate:unix)%00%(contents)%01", memberRefs(member)]);
  if (listed.code !== 0) throw new Error("git could not list the snapshots in this repository");
  const out = [];
  for (const record of listed.stdout.split("\x01")) {
    const [ref, commit, at, contents = ""] = record.replace(/^\n/, "").split("\0");
    if (!ref) continue;
    const seq = Number(ref.slice(memberRefs(member).length));
    if (!Number.isSafeInteger(seq)) continue;
    const reason = contents.match(/^reason: (.*)$/m)?.[1] ?? null;
    const skipped = [...contents.matchAll(/^skipped: (.*) \((large|secret|unreadable)\)$/gm)].map(m => ({ path: m[1], why: m[2] }));
    out.push({ seq, ref, commit, at: Number(at) * 1000, reason, skipped });
  }
  return out.sort((a, b) => a.seq - b.seq);
}

/** Take a snapshot of the checkout at `cwd` for `member`. Returns `{ seq, ref, commit, tree, head,
 *  skipped, reused }`; `reused` says the latest snapshot already holds exactly this state (same tree on
 *  the same HEAD), so no new ref was written. Throws when git cannot build one: the caller decides what
 *  that blocks (a close keeps the checkout). */
export async function takeSnapshot(cwd, member, { reason = "manual" } = {}) {
  checkMember(member);
  const top = await git(cwd, ["rev-parse", "--show-toplevel"]);
  if (top.code !== 0 || !top.stdout.trim()) throw new Error("not a Git checkout: there is nothing to snapshot");
  const root = top.stdout.trim();
  const indexPath = await git(root, ["rev-parse", "--path-format=absolute", "--git-path", "index"]);
  if (indexPath.code !== 0) throw new Error("git could not name the checkout's index");
  const realIndex = resolve(root, indexPath.stdout.trim());
  const head = (await git(root, ["rev-parse", "--verify", "-q", "HEAD^{commit}"])).stdout.trim() || null;
  const dir = mkdtempSync(join(tmpdir(), "herdgate-snap-"));
  try {
    const index = join(dir, "index");
    const env = { GIT_INDEX_FILE: index };
    // The real index is copied, never written: git re-hashes only what changed since it was last refreshed.
    let seeded = false;
    if (existsSync(realIndex)) { try { copyFileSync(realIndex, index); seeded = true; } catch { /* rebuilt below */ } }
    if (!seeded && head && (await git(root, ["read-tree", head], env)).code !== 0) throw new Error("git could not read HEAD into a temporary index");
    // What is left out: untracked files over 50 MB, and any changed or untracked file that looks like a secret.
    const skipped = [];
    const untracked = await git(root, ["ls-files", "-z", "--others", "--exclude-standard"], env);
    const modified = await git(root, ["ls-files", "-z", "--modified"], env);
    if (untracked.code !== 0 || modified.code !== 0) throw new Error("git could not list the checkout's changes");
    for (const path of untracked.stdout.split("\0").filter(Boolean)) {
      if (looksSecret(path)) { skipped.push({ path, why: "secret" }); continue; }
      try { if (lstatSync(join(root, path)).size > MAX_SNAP_FILE_BYTES) skipped.push({ path, why: "large" }); } catch { /* gone meanwhile */ }
    }
    for (const path of modified.stdout.split("\0").filter(Boolean)) if (looksSecret(path) && !skipped.some(s => s.path === path)) skipped.push({ path, why: "secret" });
    const specs = join(dir, "pathspec");
    writeFileSync(specs, [".", ...skipped.map(s => `:(exclude,literal)${s.path}`)].join("\0") + "\0");
    // `--ignore-errors`: a file git cannot read is named and left out, it does not cost the rest of the snapshot.
    const added = await git(root, ["add", "-A", "--ignore-errors", `--pathspec-from-file=${specs}`, "--pathspec-file-nul"], env);
    for (const m of added.stderr.matchAll(/^error: (?:open\("(.+)"\)|unable to index file '(.+)')/gm)) {
      const path = m[1] ?? m[2];
      if (!skipped.some(s => s.path === path)) skipped.push({ path, why: "unreadable" });
    }
    const written = await git(root, ["write-tree"], env);
    if (written.code !== 0) throw new Error(`git could not write the snapshot tree${added.code !== 0 ? `: ${added.stderr.trim().split("\n").at(-1)}` : ""}`);
    const tree = written.stdout.trim();
    const existing = await listSnapshots(root, member);
    const last = existing.at(-1);
    if (last) {
      const lastTree = (await git(root, ["rev-parse", "--verify", "-q", `${last.commit}^{tree}`])).stdout.trim();
      const lastParent = (await git(root, ["rev-parse", "--verify", "-q", `${last.commit}^1`])).stdout.trim() || null;
      if (lastTree === tree && lastParent === head) return { seq: last.seq, ref: last.ref, commit: last.commit, tree, head, skipped: last.skipped, reused: true };
    }
    const message = [`herdgate snapshot ${member}`, "", `reason: ${String(reason).replace(/[\r\n]+/g, " ").slice(0, 200)}`,
      ...skipped.map(s => `skipped: ${s.path.replace(/[\r\n]+/g, " ")} (${s.why})`)].join("\n");
    const made = await git(root, ["commit-tree", "--no-gpg-sign", tree, ...(head ? ["-p", head] : []), "-m", message], IDENTITY);
    if (made.code !== 0) throw new Error("git could not write the snapshot commit");
    const commit = made.stdout.trim();
    // Create-only: an empty old value refuses a ref another snapshot took meanwhile; the next number is tried.
    let seq = (last?.seq ?? 0) + 1;
    for (let tries = 0; tries < 5; tries += 1, seq += 1) {
      const ref = `${memberRefs(member)}${seq}`;
      if ((await git(root, ["update-ref", "-m", "herdgate snapshot", ref, commit, ""])).code === 0) return { seq, ref, commit, tree, head, skipped, reused: false };
    }
    throw new Error("git could not record the snapshot ref");
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** Put the files of snapshot `seq` back into the checkout at `cwd`: the current state is snapshotted
 *  first (so a restore never loses anything), then tracked files are made to match the snapshot; the
 *  index, HEAD and branches stay, so the restored work shows as uncommitted changes. Files the snapshot
 *  left out (large, secret) and other untracked files stay as they are. */
export async function restoreSnapshot(cwd, member, seq) {
  const snapshots = await listSnapshots(cwd, member);
  const target = snapshots.find(s => s.seq === seq);
  if (!target) throw new Error(`No snapshot #${seq} for this worker; snap list <id> names them`);
  const saved = await takeSnapshot(cwd, member, { reason: `before restore of #${seq}` });
  const top = (await git(cwd, ["rev-parse", "--show-toplevel"])).stdout.trim();
  const restored = await git(top, ["restore", `--source=${target.commit}`, "--worktree", "--", "."]);
  if (restored.code !== 0) throw new Error(`git could not restore snapshot #${seq}: ${restored.stderr.trim().split("\n").at(-1) ?? ""}; the state before it is snapshot #${saved.seq}`);
  // Files the snapshot holds that are not tracked yet are written too: `restore` covers the index's paths only.
  const added = await git(top, ["ls-tree", "-r", "-z", "--name-only", target.commit]);
  const tracked = await git(top, ["ls-files", "-z"]);
  const known = new Set(tracked.stdout.split("\0").filter(Boolean));
  const extra = added.stdout.split("\0").filter(path => path && !known.has(path));
  if (extra.length) {
    const dir = mkdtempSync(join(tmpdir(), "herdgate-snap-"));
    try {
      const env = { GIT_INDEX_FILE: join(dir, "index") };
      const read = await git(top, ["read-tree", target.commit], env);
      const out = read.code === 0 ? await git(top, ["checkout-index", "-f", "--", ...extra], env) : read;
      if (out.code !== 0) throw new Error(`git could not write the snapshot's new files back; the state before it is snapshot #${saved.seq}`);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  return { seq, commit: target.commit, saved };
}

// herdgate-teams 03 §2.3 (T18): before a git command that rewrites history or throws work away, the
// member's checkout is snapshotted. Never blocks the command; a match is a reason to save, not to refuse.
const DESTRUCTIVE = [
  /\bgit\b[^;&|\n]*\breset\b[^;&|\n]*--hard\b/,
  /\bgit\b[^;&|\n]*\bcheckout\b[^;&|\n]*(?:\s--(?:\s|$)|\s\.(?:\s|$)|\s-f\b|--force\b)/,
  /\bgit\b[^;&|\n]*\brestore\b/,
  /\bgit\b[^;&|\n]*\bclean\b[^;&|\n]*\s-[a-zA-Z]*[fxd]/,
  /\bgit\b[^;&|\n]*\b(?:rebase|filter-branch|filter-repo)\b/,
  /\bgit\b[^;&|\n]*\bstash\s+(?:drop|clear|pop)\b/,
  /\bgit\b[^;&|\n]*\bbranch\b[^;&|\n]*\s(?:-D|-d\s+--force|--delete\s+--force|-f)\b/,
  /\bgit\b[^;&|\n]*\bcommit\b[^;&|\n]*--amend\b/,
  /\bgit\b[^;&|\n]*\bpush\b[^;&|\n]*(?:\s-f\b|--force)/,
  /\bgit\b[^;&|\n]*\b(?:switch|checkout)\b[^;&|\n]*\s(?:-f|--force|--discard-changes)\b/,
];
/** Whether a shell command runs a git command that can lose work (a pure matcher; tested on its own). */
export const destructiveGit = command => typeof command === "string" && DESTRUCTIVE.some(re => re.test(command));
