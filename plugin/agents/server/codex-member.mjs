// Where a Codex worker's private launch record, cached session and rollout live. Codex takes its
// home from `CODEX_HOME` (else `~/.codex`), so a worker uses the owner's own installation and
// credentials; a unique member worktree cwd plus the launch timestamp find its rollout in the
// owner's `sessions/` tree, and the first find is cached in `<state>/codex/<member>/session.json`.
import { closeSync, constants, existsSync, openSync, readdirSync, readSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { readJson, removeFile, writeJson } from "./member-files.mjs";

const UUID = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/i;

export const codexHome = (env = process.env) => env.CODEX_HOME || join(env.HOME || homedir(), ".codex");
const memberId = member => typeof member === "string" ? member : member?.id;
export const codexMemberDir = (state, member) => join(state, "codex", memberId(member));
export const codexLaunchPath = (state, member) => join(codexMemberDir(state, member), "launch.json");
export const codexSessionPath = (state, member) => join(codexMemberDir(state, member), "session.json");

export const codexMarker = member => `herdgate-worker:${memberId(member)}`;

/** A new generation: forget the old cached session and stamp the launch time (before agent start). */
export function beginCodexLaunch({ state, member, cwd }) {
  const dir = codexMemberDir(state, member);
  removeFile(join(dir, "session.json"));
  writeJson(codexLaunchPath(state, member), { at: Date.now(), cwd: resolve(String(cwd ?? "")), home: codexHome(), marker: codexMarker(member) });
  return dir;
}

export const readCodexLaunch = (state, member) => readJson(codexLaunchPath(state, member));
export const readCodexSession = (state, member) => readJson(codexSessionPath(state, member));
export const writeCodexSession = (state, member, value) => writeJson(codexSessionPath(state, member), value);

function sameDir(a, b) {
  if (!a || !b) return false;
  if (resolve(a) === resolve(b)) return true;
  try { return realpathSync(a) === realpathSync(b); } catch { return false; }
}

function hasMarker(path, marker) {
  if (typeof marker !== "string" || !marker) return true;
  let text;
  try {
    const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      const buffer = Buffer.alloc(512 * 1024);
      const got = readSync(fd, buffer, 0, buffer.length, 0);
      text = buffer.subarray(0, got).toString("utf8");
    } finally { closeSync(fd); }
  } catch { return false; }
  // The marker is the last line of the developer_instructions value (`…\nherdgate-worker:<id>\n`), so in
  // the rollout it is followed by the JSON-escaped newline, or closes the string; `w1` never then matches `w10`.
  const escaped = JSON.stringify(marker).slice(1, -1);
  return [marker, escaped].some(m => text.includes(`${m}\\n`) || text.includes(`${m}"`));
}

function readMeta(path) {
  let fd;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const buffer = Buffer.alloc(64 * 1024);
    const got = readSync(fd, buffer, 0, buffer.length, 0);
    const text = buffer.subarray(0, got).toString("utf8");
    const nl = text.indexOf("\n");
    const row = JSON.parse(nl < 0 ? text : text.slice(0, nl));
    return row?.type === "session_meta" && row.payload && typeof row.payload === "object" ? row.payload : null;
  } catch { return null; } finally { if (fd !== undefined) try { closeSync(fd); } catch { /* gone */ } }
}

const subagent = meta => /subagent|sub-agent/i.test(typeof meta?.source === "string" ? meta.source : JSON.stringify(meta?.source ?? ""));

function rollouts(root) {
  const found = [];
  const walk = (dir, depth) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) { if (depth < 5) walk(path, depth + 1); continue; }
      if (!entry.isFile() || !entry.name.endsWith(".jsonl")) continue;
      try { found.push({ path, mtime: statSync(path).mtimeMs }); } catch { /* removed while scanning */ }
    }
  };
  walk(root, 0);
  return found.sort((a, b) => b.mtime - a.mtime || b.path.localeCompare(a.path));
}

/** The rollout created for this launch: newest file since the launch whose session_meta cwd is the member's. */
export function findCodexRollout({ home, since = null, cwd = null, marker = null } = {}) {
  const root = join(home, "sessions");
  if (!existsSync(root)) return null;
  for (const candidate of rollouts(root)) {
    if (since !== null && candidate.mtime < since - 2_500) continue;
    const meta = readMeta(candidate.path);
    if (!meta) continue;
    if (subagent(meta)) continue;
    if (cwd && !sameDir(meta.cwd, cwd)) continue;
    if (marker && !hasMarker(candidate.path, marker)) continue;
    const id = typeof meta.id === "string" && meta.id ? meta.id : candidate.path.match(UUID)?.[1] ?? basename(candidate.path, ".jsonl");
    return { file: candidate.path, sessionId: id, cwd: meta.cwd ?? cwd ?? null, home };
  }
  return null;
}

/** The member's current rollout, discovered once and cached; `null` until Codex writes it. */
export function locateCodex(state, member, { env = process.env } = {}) {
  const launch = readCodexLaunch(state, member);
  const cached = readCodexSession(state, member);
  if (cached?.file && existsSync(cached.file) && (!launch || cached.launchAt === launch.at)) return cached;
  const cwd = launch?.cwd ?? member?.cwd ?? null;
  // The home stamped at launch is where Codex was expected to write; the one this process sees now is
  // where it wrote if the two environments differed (a CODEX_HOME set in a shell rc the pane's agent
  // did not get, or the reverse). Both are read, the stamped one first.
  const homes = [...new Set([launch?.home, codexHome(env)].filter(Boolean))];
  let found = null;
  for (const home of homes) {
    found = findCodexRollout({ home, since: launch?.at ?? null, cwd, marker: launch?.marker ?? null });
    if (found) break;
  }
  if (!found) return null;
  const session = { ...found, launchAt: launch?.at ?? null, at: Date.now() };
  try { writeCodexSession(state, member, session); } catch { /* the read still works */ }
  return session;
}

export const codexSessionId = session => session?.sessionId ?? (session?.file ? session.file.match(UUID)?.[1] ?? basename(session.file, ".jsonl") : null);
