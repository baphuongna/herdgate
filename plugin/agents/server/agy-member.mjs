// What an agy worker is launched with: a private `--gemini_dir` under `<state>/agy/<member>/gemini`,
// holding only what agy needs to boot without its onboarding screens (the owner's onboarding cache
// and, when present, a link to the owner's OAuth token) plus hooks and — for team members — the herdgate
// MCP config. The real `~/.gemini` is never written by herdgate; agy itself may refresh the linked token.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readJson, removeFile, writeJson } from "./member-files.mjs";

export const SERVER_DIR = dirname(fileURLToPath(import.meta.url));
const memberId = member => typeof member === "string" ? member : member?.id;
export const agyMemberDir = (state, member) => join(state, "agy", memberId(member));
export const agyGeminiDir = (state, member) => join(agyMemberDir(state, member), "gemini");
export const agyDataDir = (state, member) => join(agyGeminiDir(state, member), "antigravity-cli");
export const agyLaunchPath = (state, member) => join(agyMemberDir(state, member), "launch.json");
export const agySessionPath = (state, member) => join(agyMemberDir(state, member), "session.json");
export const agyStopPath = (state, member) => join(agyMemberDir(state, member), "stop.json");

export const readAgyLaunch = (state, member) => readJson(agyLaunchPath(state, member));
export const readAgySession = (state, member) => readJson(agySessionPath(state, member));
export const writeAgySession = (state, member, value) => writeJson(agySessionPath(state, member), value);
export const readAgyStop = (state, member) => readJson(agyStopPath(state, member));
export const writeAgyStop = (state, member, value) => writeJson(agyStopPath(state, member), value);

const quote = text => `'${String(text).replace(/'/g, `'\\''`)}'`;

/** The `--settings` JSON a member boots with: its checkout trusted; API-key installs also name the provider. */
export function agySettings({ cwd, env = process.env }) {
  const settings = { trustedWorkspaces: [resolve(String(cwd ?? ""))] };
  if (env.GEMINI_API_KEY) settings.modelProvider = "gemini";
  return settings;
}

const HOME_ONBOARDING = ["cache/onboarding.json", "jetski_state.pbtxt"];

function copyOnboarding(realRoot, dataRoot) {
  for (const rel of HOME_ONBOARDING) {
    const from = join(realRoot, rel), to = join(dataRoot, rel);
    if (existsSync(to) || !existsSync(from)) continue;
    try {
      mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
      writeFileSync(to, readFileSync(from), { mode: 0o600 });
    } catch { /* agy still starts on its own onboarding in the pane */ }
  }
  // The OAuth token is linked, never copied, so the worker always starts from the owner's current token
  // (an access token lives an hour; a copy taken at launch could already be stale). Observed: when agy
  // refreshes it, it replaces the link with a regular file of its own, so the owner's file is not
  // written; the owner's refresh token stays valid (Google issues new access tokens from the same
  // refresh token). Nothing else under the owner's ~/.gemini is reachable from the private dir, and a
  // worker runs as the owner's uid anyway, so this grants it nothing it did not have.
  const token = "antigravity-oauth-token";
  const from = join(realRoot, token), to = join(dataRoot, token);
  if (existsSync(to) || !existsSync(from)) return;
  try {
    mkdirSync(dataRoot, { recursive: true, mode: 0o700 });
    symlinkSync(from, to);
  } catch { /* an API-key or unauthenticated run has no token to share */ }
}

function hookCommand(mode, { state, member, node, serverDir, readOnly }) {
  return `${quote(node)} --disable-warning=ExperimentalWarning ${quote(join(serverDir, "agy-hook.mjs"))} ${mode} --state ${quote(state)} --member ${quote(member)}${readOnly ? " --readonly" : ""}`;
}

/** The hooks file (pure): named hook `herdgate`, events agy documents. */
export function agyHooks({ state, member, node = process.execPath, serverDir = SERVER_DIR, readOnly = false }) {
  const command = mode => ({ type: "command", command: hookCommand(mode, { state, member, node, serverDir, readOnly }), timeout: 30 });
  return {
    herdgate: {
      SessionStart: [{ ...command("session"), timeout: 10 }],
      PreInvocation: [command("preinvocation")],
      PreToolUse: [{ matcher: "*", hooks: [command("pretool")] }],
      Stop: [{ ...command("stop"), timeout: 10 }],
    },
  };
}

export function agyMcpConfig({ state, node = process.execPath, serverDir = SERVER_DIR, enabled = true }) {
  if (!enabled) return { mcpServers: {} };
  return { mcpServers: { herdgate: { command: node, args: ["--disable-warning=ExperimentalWarning", join(serverDir, "herdgate-mcp.mjs"), "--state", state] } } };
}

/**
 * Prepare a member's private agy home before launch:
 * `{ geminiDir, settings }` — `--gemini_dir` and the `--settings` JSON string.
 */
export function prepareAgyMember({ state, member, cwd, readOnly = false, appendSystemPrompt = null, teamTools = [], node = process.execPath,
  serverDir = SERVER_DIR, env = process.env }) {
  const dir = agyMemberDir(state, member);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  removeFile(agySessionPath(state, member));
  removeFile(agyStopPath(state, member));
  writeJson(agyLaunchPath(state, member), { at: Date.now(), cwd: resolve(String(cwd ?? "")), home: env.HOME ?? null });
  const gemini = agyGeminiDir(state, member), data = agyDataDir(state, member), config = join(gemini, "config");
  mkdirSync(data, { recursive: true, mode: 0o700 });
  mkdirSync(config, { recursive: true, mode: 0o700 });
  // Only an explicit HOME names the owner: with HOME unset, os.homedir() would answer the real user's
  // home and hand this worker the owner's token (found the hard way in an isolated run whose harness
  // forgot HOME: the worker refreshed the owner's OAuth token and ran on the owner's account).
  const realRoot = typeof env.HOME === "string" && env.HOME ? join(env.HOME, ".gemini", "antigravity-cli") : null;
  if (realRoot) copyOnboarding(realRoot, data);
  // The memory pack reaches agy as its global rule (config/AGENTS.md is injected as RULE[user_global]).
  const pack = join(config, "AGENTS.md");
  let packText = null;
  if (appendSystemPrompt) {
    try { packText = readFileSync(appendSystemPrompt, "utf8"); } catch { packText = null; }
  }
  if (packText && packText.trim()) {
    // A read-only role keeps agy's full tool list and denies the rest by hook; said once up front, a model
    // does not spend a call per denied tool finding that out (seen with a real model: three rounds of retries).
    packText = readOnly ? `${packText.trimEnd()}\n\n${AGY_READONLY_NOTE}\n` : packText;
    writeFileSync(pack, packText, { mode: 0o600 });
  } else removeFile(pack);
  writeJson(join(config, "hooks.json"), agyHooks({ state, member, node, serverDir, readOnly }));
  writeJson(join(config, "mcp_config.json"), agyMcpConfig({ state, node, serverDir, enabled: Array.isArray(teamTools) && teamTools.length > 0 }));
  return { geminiDir: gemini, settings: JSON.stringify(agySettings({ cwd, env })) };
}

/** What a read-only agy member is told about its tools (appended to its memory pack). */
export const AGY_READONLY_NOTE = "## Tools in this role\nThis is a read-only herdgate role. agy still lists its command, file-edit and web tools, but a herdgate hook denies every one of them, and the denial is final: each retry costs a model call and changes nothing. Read with `read_file`, use the herdgate tools, and answer from what you read.";

function transcriptOf(member, conversationId) {
  const brain = join(agyMemberDir(member.state, member.member), "gemini", "antigravity-cli", "brain", conversationId);
  for (const name of ["transcript_full.jsonl", "transcript.jsonl"]) {
    const path = join(brain, ".system_generated", "logs", name);
    if (existsSync(path)) return path;
  }
  return null;
}

/** The worker's live conversation: hook-reported first, then a scan of its own brain dir for the launch. */
export function locateAgy(state, member, { env = process.env } = {}) {
  const memberId = typeof member === "string" ? member : member?.id;
  const key = { state, member: memberId };
  let session = readAgySession(state, memberId);
  if (session?.transcriptPath && existsSync(session.transcriptPath)) return session;
  if (session?.conversationId) {
    const path = transcriptOf(key, session.conversationId);
    if (path) {
      const next = { ...session, transcriptPath: path };
      try { writeAgySession(state, memberId, next); } catch { /* read still works */ }
      return next;
    }
  }
  const launch = readAgyLaunch(state, memberId);
  const root = join(agyDataDir(state, memberId), "brain");
  if (!existsSync(root)) return session ?? null;
  let newest = null;
  try {
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = join(root, entry.name);
      for (const name of ["transcript_full.jsonl", "transcript.jsonl"]) {
        const path = join(dir, ".system_generated", "logs", name);
        let stat;
        try { stat = statSync(path); } catch { continue; }
        if (launch?.at && stat.mtimeMs < launch.at - 2_500) continue;
        if (!newest || stat.mtimeMs > newest.mtime) newest = { path, mtime: stat.mtimeMs, conversationId: entry.name };
      }
    }
  } catch { return session ?? null; }
  if (!newest) return session ?? null;
  const found = { conversationId: newest.conversationId, rootConversationId: newest.conversationId, transcriptPath: newest.path,
    cwd: launch?.cwd ?? null, launchAt: launch?.at ?? null, at: Date.now() };
  try { writeAgySession(state, memberId, found); } catch { /* read still works */ }
  return found;
}
