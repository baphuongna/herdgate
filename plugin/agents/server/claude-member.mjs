// What a Claude team member is launched with (herdgate-teams 02 §4.1, 04 §4; spike S1 in 05 §5):
// a settings file and an MCP config that herdgate writes, owner-only, under `<state>/claude/<member>/`.
//
// - Settings come only from the project, the checkout's local file and this file
//   (`--setting-sources project,local --settings <file>`): the owner's user settings — their plugins,
//   skills, hooks and auto-memory — are not loaded. `autoMemoryEnabled: false` keeps the session from
//   reading or writing a MEMORY.md (S1: with it, no memory section is in the system prompt).
// - The role's allowlist is `permissions.allow` / `permissions.deny` here, with `--permission-mode
//   dontAsk`: anything else is refused at once, never a dialog nobody answers (S1).
// - Hooks: `UserPromptSubmit` intercepts `/herd`; `PreToolUse` on Bash snapshots before a destructive
//   git command and never blocks it (02 §7.2).
// - MCP: only herdgate's own server (`--strict-mcp-config`), whose tools act as the caller its process
//   ancestry proves.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SERVER_DIR = dirname(fileURLToPath(import.meta.url));
export const memberDir = (state, member) => join(state, "claude", member);

/** The role a worker launches as, for its allowlist: a Lead, a handoff Peer (writes), or a read-only role. */
export function claudeRole(worker) {
  if (worker.role === "lead") return "lead";
  if (worker.role === "handoff") return "handoff";
  return "readonly";
}

const READ = ["Read", "Grep", "Glob"];
// ToolSearch loads a deferred tool's schema; without it a deferred MCP tool could not be called.
const BUILTIN = { readonly: [...READ, "ToolSearch"], handoff: [...READ, "Edit", "Write", "Bash", "ToolSearch"], lead: [...READ, "Edit", "Write", "Bash", "ToolSearch"] };
const MCP = "mcp__herdgate";
// A handoff Peer: edit files, build and test, commit on its own branch; never push (02 §4.1; hooks refuse other refs, §7.3).
const PEER_BASH = ["git add", "git commit", "git status", "git diff", "git log", "git show", "git restore", "git stash", "git rm", "git mv",
  "npm test", "npm run", "npx tsc", "node --test", "herdgate agents"];
const NO_PUSH = ["Bash(git push:*)", "Bash(git tag:*)"];

/** `{ tools, allow, deny }` of a role: `tools` the built-ins Claude offers (`--tools`), `allow`/`deny` the permission rules. */
export function allowlist(role, { testCommands = {} } = {}) {
  if (role === "lead") return { tools: BUILTIN.lead, allow: [...READ, "Edit", "Write", "Bash", MCP], deny: [] };
  if (role === "handoff") {
    // The owner's test commands (teams.json), never a command from the checkout under test (02 §4.1).
    const tests = Object.values(testCommands).filter(cmd => typeof cmd === "string" && cmd.trim() && !/[()]/.test(cmd)).map(cmd => `Bash(${cmd.trim()}:*)`);
    return { tools: BUILTIN.handoff, allow: [...READ, "Edit", "Write", MCP, ...PEER_BASH.map(cmd => `Bash(${cmd}:*)`), ...new Set(tests)], deny: NO_PUSH };
  }
  return { tools: BUILTIN.readonly, allow: [...READ, MCP], deny: [] };
}

const quote = text => `'${String(text).replace(/'/g, `'\\''`)}'`;
const hookCommand = (event, state, node, serverDir) => `${quote(node)} --disable-warning=ExperimentalWarning ${quote(join(serverDir, "claude-hook.mjs"))} ${event} --state ${quote(state)}`;

/** The settings object of a member (pure). */
export function memberSettings({ state, role, testCommands, node = process.execPath, serverDir = SERVER_DIR }) {
  const { allow, deny } = allowlist(role, { testCommands });
  return {
    autoMemoryEnabled: false,
    permissions: { allow, deny },
    hooks: {
      UserPromptSubmit: [{ hooks: [{ type: "command", command: hookCommand("prompt", state, node, serverDir), timeout: 30 }] }],
      PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: hookCommand("pretool", state, node, serverDir), timeout: 30 }] }],
    },
  };
}

/** The MCP config of a member (pure): herdgate's server alone. */
export function mcpConfig({ state, node = process.execPath, serverDir = SERVER_DIR }) {
  return { mcpServers: { herdgate: { type: "stdio", command: node, args: ["--disable-warning=ExperimentalWarning", join(serverDir, "herdgate-mcp.mjs"), "--state", state] } } };
}

function writePrivate(path, value) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  renameSync(tmp, path);
  return path;
}

/** Write a member's settings and MCP config; their paths. */
export function prepareClaudeMember({ state, member, role, testCommands = {}, node, serverDir }) {
  const dir = memberDir(state, member);
  return {
    settings: writePrivate(join(dir, "settings.json"), memberSettings({ state, role, testCommands, node, serverDir })),
    mcpConfig: writePrivate(join(dir, "mcp.json"), mcpConfig({ state, node, serverDir })),
  };
}

/** Where the PreToolUse hook leaves the context window Claude reported (S1: the hook's input carries it). */
export const contextFile = (state, member) => join(memberDir(state, member), "context.json");
export function reportedWindow(state, member) {
  try { const value = JSON.parse(readFileSync(contextFile(state, member), "utf8")); return Number.isFinite(value?.window) ? value.window : null; } catch { return null; }
}

/** `~/.claude.json` (or `$CLAUDE_CONFIG_DIR/.claude.json`): where Claude keeps which folders are trusted. */
export const claudeState = (env = process.env) => env.CLAUDE_CONFIG_DIR ? join(env.CLAUDE_CONFIG_DIR, ".claude.json") : join(homedir(), ".claude.json");

/** Whether `path` or a folder above it is trusted (S1: a trusted parent covers its children). */
export function isTrusted(projects, path) {
  for (let dir = resolve(path); ; dir = dirname(dir)) {
    if (projects?.[dir]?.hasTrustDialogAccepted === true) return true;
    if (dirname(dir) === dir) return false;
  }
}

/**
 * Pre-trust a member's checkout so a new worktree does not open on Claude's trust dialog (02 §4.1,
 * S1). Nothing is written when the folder or a parent is already trusted. Otherwise the one key is
 * added by read–modify–rename, re-reading just before, so other keys Claude keeps are left as they are.
 * `{ trusted, wrote }`; never throws (a member that meets the dialog is visible in its pane).
 */
export function ensureTrusted(path, { file = claudeState() } = {}) {
  try {
    if (!path || !existsSync(file)) return { trusted: false, wrote: false, reason: "no Claude state file" };
    const read = () => JSON.parse(readFileSync(file, "utf8"));
    if (isTrusted(read().projects, path)) return { trusted: true, wrote: false };
    const current = read();
    const key = resolve(path);
    current.projects = { ...(current.projects ?? {}), [key]: { ...(current.projects?.[key] ?? {}), hasTrustDialogAccepted: true } };
    const tmp = `${file}.herdgate-${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(current, null, 2), { mode: 0o600 });
    try { renameSync(tmp, file); } finally { rmSync(tmp, { force: true }); }
    return { trusted: true, wrote: true };
  } catch (error) { return { trusted: false, wrote: false, reason: String(error?.message ?? error).slice(0, 200) }; }
}

