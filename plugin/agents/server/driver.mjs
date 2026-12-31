// `AgentDriver` (herdgate-teams 02 §4): everything that depends on which agent runs in a member's
// pane, behind one seam. The controller asks the driver of a record (`driverOf(worker)`) how to
// launch it, whether a Herdr agent is it, where its conversation is, what a turn's outcome was,
// and how to deliver a prompt or interrupt it. Pi, Claude, Codex and agy each have an object of
// the same shape and an entry in `DRIVERS`.
//
// Not part of the shape: `classifyError` (inside each `outcome`), `installHooks` (a Claude member's
// hooks are in the settings file its launch names, claude-member.mjs; agy's in its private
// `--gemini_dir/config/hooks.json`, agy-member.mjs), `setModel`.
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { randomUUID } from "node:crypto";
import { adoptPrompt, beforePrompt, matchingSession, outcome, savedSession } from "./transcript.mjs";
import { claudeAdopt, claudeContextUse, claudeEntries, claudeOutcome, claudeProofBefore, locateClaude } from "./claude-transcript.mjs";
import { allowlist, reportedWindow, SERVER_DIR } from "./claude-member.mjs";
import { beginCodexLaunch, codexMarker, codexSessionId, locateCodex } from "./codex-member.mjs";
import { codexAdopt, codexContextUse, codexEntries, codexOutcome, codexProofBefore, codexTokensSpent } from "./codex-transcript.mjs";
import { locateAgy, prepareAgyMember } from "./agy-member.mjs";
import { agyAdopt, agyContextUse, agyEntries, agyOutcome, agyProofBefore, agyTokensSpent, agyTranscriptPath } from "./agy-transcript.mjs";
import { loadEntries } from "./recall.mjs";
import { labelOf } from "./tables.mjs";
import { piContextUse } from "./session-handoff.mjs";
import { claudeTokensSpent, piTokensSpent } from "./budget.mjs";
import { modelsStorePath } from "./run-trace.mjs";

/** Pi's tools for a read-only role: `--tools` is an allowlist, and `--no-mcp` drops every MCP server too (05 R10). */
const READ_ONLY_TOOLS = "read,grep,find,ls";

export const piDriver = {
  kind: "pi",

  /** The agent arguments after `herdr agent start … --`, and the environment it should get (none: Herdr's `agent start` passes no env). */
  launch({ id, sessionDir, session, model, thinking, readOnly, appendSystemPrompt = null, teamTools = [], extension = null }) {
    return {
      args: ["--session-dir", sessionDir, ...(session ? ["--session", session] : ["--session-id", id]),
        ...(model ? ["--model", model] : []), ...(thinking ? ["--thinking", thinking] : []),
        // A read-only role gets no MCP server either: `--tools` limits Pi's own tools only, and an MCP tool
        // (a VPS, DNS or billing API) is not read-only (05 R10). A handoff launches as it always has (T11).
        ...(readOnly ? ["--no-mcp", "--tools", [READ_ONLY_TOOLS, ...teamTools].join(",")] : []),
        // A Supervisor (step 5, 02 §4.1): no discovered extension, skill or prompt template; herdgate's own
        // extension (its team tools) is the only one loaded, by path.
        ...(extension ? ["-ne", "-e", extension, "--no-skills", "-np"] : []),
        // A team member's memory pack (herdgate-teams 04 §4): a file Pi appends to its system prompt.
        ...(appendSystemPrompt ? ["--append-system-prompt", appendSystemPrompt] : [])],
      env: {},
      sessionId: session ? undefined : id,
    };
  },

  /** Whether a Herdr agent entry is this member's own Pi: its name, its kind and its conversation. */
  identifies(agent, member, state) {
    return Boolean(agent) && agent.name === member.name && agent.agent === "pi" && matchingSession(agent, member, state);
  },

  /** The member's saved conversation file, or `null` while Pi has persisted none. */
  locateTranscript(state, member) {
    try { return savedSession(state, member.id); } catch { return null; }
  },

  /** The proof taken just before a prompt leaves, which the turn's outcome is later read against. */
  proofBefore(state, member, text) { return beforePrompt(state, member.id, text); },
  /** The proof of a turn typed by hand in the pane, built back from the conversation, or `null`. */
  adoptTurn(state, member) { return adoptPrompt(state, member.id); },
  /** The outcome of the turn `proof` started (reply, interruption, provider error…), or `null` while unreadable. */
  outcome(state, member, proof, progress) { return outcome(state, member.id, proof, progress); },

  /** Submit a prompt at a turn boundary and confirm Herdr delivered it to this member's own Pi; the live agent entry. */
  async deliver(herdr, member, text, state) {
    // The unique live name is resolved by Herdr again at send time. A pane ID alone would also
    // address a different process in a reused pane. Herdr 0.9.5 accepts no `--` for this command.
    const { agent } = await herdr.json(["agent", "prompt", member.name, text], 9_000);
    if (agent?.terminal_id !== member.terminalId || !piDriver.identifies(agent, member, state)) throw new Error("Herdr did not confirm the prompt target");
    return agent;
  },

  /** How long a blocking `ask` waits for its answer before it returns `pending` (herdgate-teams 03 §3.3). */
  safeWaitMs: 90_000,

  /** Pi's interrupt key. */
  interruptKeys: ["esc"],
  async interrupt(herdr, member) { await herdr.json(["agent", "send-keys", member.name, ...piDriver.interruptKeys]); },

  /** The label a reply starts with (03 §3.1); the same rule for every kind. */
  labelOf,
  /** Recall's entries of a saved conversation. */
  entries: path => loadEntries(path),
  /** `{ used, window, model, estimated }` from the last answer's `usage` in Pi's conversation (04 §5.1); the window from Pi's models store, else 200k. */
  contextUse(state, member) {
    let path = null;
    try { path = savedSession(state, member.id); } catch { return null; }
    return piContextUse(path, { modelsStore: modelsStorePath() });
  },
  /** `{ tokens, estimated, source }` the member's conversation spent (step 5 budgets); its context use as an estimate when no usage is written. */
  tokensSpent(state, member) {
    let path = null;
    try { path = savedSession(state, member.id); } catch { return null; }
    const tokens = piTokensSpent(path);
    if (tokens !== null) return { tokens, estimated: false, source: path };
    const use = path ? piContextUse(path) : null;
    return use ? { tokens: use.used, estimated: true, source: path } : null;
  },
  /** What ends the session at a turn boundary, typed as a prompt (a session handoff stops it, 04 §5.4): Pi's own `/quit`. */
  quitCommand: "/quit",
};

// Claude's effort levels; Pi's thinking levels map onto them (off and minimal are the least effort).
const EFFORT = { off: "low", minimal: "low", low: "low", medium: "medium", high: "high", xhigh: "xhigh", max: "max" };
// Only a Claude model reaches Claude: a bare name, or `anthropic/<name>`. A record that kept another provider's model
// (a Pi profile, before profileFor) launches on Claude's default instead of stopping at its first prompt.
const claudeModel = model => {
  if (typeof model !== "string" || !model) return null;
  const slash = model.lastIndexOf("/");
  if (slash < 0) return model;
  return model.slice(0, slash) === "anthropic" ? model.slice(slash + 1) : null;
};
const claudeSession = member => member.agentSession ?? null;
const claudePath = member => locateClaude(claudeSession(member), member.cwd);

/**
 * Claude Code in a member's pane (02 §4–§4.1, 04 §4; spike S1). A new `--session-id` every launch,
 * never `--resume` (a resumed session replays its recorded system prompt, so a new pack would not
 * load); the pack through `--append-system-prompt-file`; `dontAsk` with the role's allowlist in the
 * settings file; only herdgate's MCP server; no `--bare` (it turns hooks off, and `/herd` is a hook).
 */
export const claudeDriver = {
  kind: "claude",

  /** `spec.settings` / `spec.mcpConfig`: the files `prepareClaudeMember` wrote. `sessionId` is new unless given. */
  launch({ model, thinking, appendSystemPrompt = null, settings, mcpConfig, role = "readonly", testCommands = {}, sessionId = randomUUID() }) {
    if (!settings || !mcpConfig) throw new Error("A Claude member needs its settings and MCP config written first");
    const { tools } = allowlist(role, { testCommands });
    return {
      args: ["--session-id", sessionId, "--permission-mode", "dontAsk", "--setting-sources", "project,local", "--settings", settings,
        "--strict-mcp-config", "--mcp-config", mcpConfig, "--tools", tools.join(","),
        ...(claudeModel(model) ? ["--model", claudeModel(model)] : []), ...(EFFORT[thinking] ? ["--effort", EFFORT[thinking]] : []),
        ...(appendSystemPrompt ? ["--append-system-prompt-file", appendSystemPrompt] : [])],
      env: {},
      sessionId,
    };
  },

  /** Its name, kind and — when Herdr reports one ([CHƯA KIỂM] for Claude) — its session. */
  identifies(agent, member) {
    if (!agent || agent.name !== member.name || agent.agent !== "claude") return false;
    const ref = agent.agent_session;
    if (!ref) return true;
    if (ref.agent && ref.agent !== "claude") return false;
    const session = claudeSession(member);
    if (ref.kind === "id") return ref.value === session;
    if (ref.kind === "path") return typeof ref.value === "string" && basename(ref.value) === `${session}.jsonl`;
    return false;
  },

  locateTranscript(_state, member) { return claudePath(member); },
  proofBefore(_state, member, text) { return claudeProofBefore(claudePath(member), text, claudeSession(member)); },
  adoptTurn(_state, member) { return claudeAdopt(claudePath(member), claudeSession(member)); },
  outcome(_state, member, proof, progress) {
    // A proof of an earlier session of this member (a relaunch is a new session) proves nothing here.
    if (proof?.session && proof.session !== claudeSession(member)) return { kind: "unverified_reply", reason: "session" };
    return claudeOutcome(claudePath(member), proof, progress);
  },

  async deliver(herdr, member, text, state) {
    const { agent } = await herdr.json(["agent", "prompt", member.name, text], 9_000);
    if (agent?.terminal_id !== member.terminalId || !claudeDriver.identifies(agent, member, state)) throw new Error("Herdr did not confirm the prompt target");
    return agent;
  },

  /** Below Claude's Bash tool timeout (2 min by default) and an MCP tool call's. */
  safeWaitMs: 90_000,
  interruptKeys: ["esc"],
  async interrupt(herdr, member) { await herdr.json(["agent", "send-keys", member.name, ...claudeDriver.interruptKeys]); },

  labelOf,
  entries: path => claudeEntries(path),
  /** `{ used, window, model }` from the last answer's usage; the window the PreToolUse hook reported, else by model. */
  contextUse(state, member) { return claudeContextUse(claudePath(member), { window: reportedWindow(state, member.id) }); },
  /** `{ tokens, estimated, source }` the member's Claude session spent (step 5 budgets). */
  tokensSpent(_state, member) {
    const path = claudePath(member);
    const tokens = claudeTokensSpent(path);
    return tokens === null ? null : { tokens, estimated: false, source: path };
  },
  /** Claude Code's built-in `/exit` ([CHƯA KIỂM] through `herdr agent prompt`: 05 §5 S1). */
  quitCommand: "/exit",
};


// Codex's effort levels (model_reasoning_effort); Pi's off/minimal are the least effort it supports.
const CODEX_EFFORT = { off: "low", minimal: "low", low: "low", medium: "medium", high: "high", xhigh: "xhigh", max: "max" };
// Only a Codex model reaches Codex: a bare name, or `openai/<name>` / `openai-codex/<name>`. A record
// that kept another provider's model (a Pi profile, before profileFor) launches on Codex's default.
const codexModel = model => {
  if (typeof model !== "string" || !model) return null;
  const slash = model.lastIndexOf("/");
  if (slash < 0) return model;
  const prefix = model.slice(0, slash);
  return prefix === "openai" || prefix === "openai-codex" ? model.slice(slash + 1) : null;
};
const tomlString = value => JSON.stringify(String(value));
const codexSession = member => member.agentSession ?? null;
const codexPath = (state, member) => state ? locateCodex(state, member)?.file ?? null : null;

/**
 * Codex in a member's pane (herdr gate agents, all roles). Launched on the owner's own Codex install
 * and credentials (`CODEX_HOME`, else ~/.codex): the worktree is pre-trusted with `-c projects=…`, the
 * memory pack becomes `developer_instructions`, and a team member gets herdgate's MCP server through
 * `-c mcp_servers.herdgate.*` (no config file is written into the owner's CODEX_HOME). The agent
 * session id is Codex's own rollout id, discovered from the rollout it writes in that cwd.
 */
/** What a read-only Codex member is told about its sandbox (in its developer instructions). */
export const CODEX_READONLY_NOTE = "This is a read-only herdgate role: the sandbox denies every write and all network access (a command that writes fails with \"Read-only file system\"), and approvals are never asked. Do not retry what the sandbox denies; answer from what you read.";

export const codexDriver = {
  kind: "codex",

  /** `spec.state`, `spec.id`, `spec.cwd`: record this launch and pre-trust the checkout. */
  launch({ id, state, cwd, model, thinking, readOnly = false, appendSystemPrompt = null, teamTools = [] }) {
    if (state && id && cwd) beginCodexLaunch({ state, member: id, cwd });
    let pack = null;
    if (appendSystemPrompt) { try { pack = readFileSync(appendSystemPrompt, "utf8"); } catch { pack = null; } }
    const args = ["--no-daemon", "-s", readOnly ? "read-only" : "workspace-write", "-a", "never"];
    // A writable role (a handoff Peer, a Lead) gets the network a Pi's handoff has always had: its tests
    // install dependencies. A read-only role keeps the sandbox without network (nothing to send, nowhere to send it).
    if (!readOnly) args.push("-c", "sandbox_workspace_write.network_access=true");
    if (cwd) args.push("-C", cwd, "-c", `projects={${tomlString(cwd)}={trust_level="trusted"}}`);
    if (codexModel(model)) args.push("-m", codexModel(model));
    if (CODEX_EFFORT[thinking]) args.push("-c", `model_reasoning_effort=${tomlString(CODEX_EFFORT[thinking])}`);
    // A marker in the developer instructions names this worker's rollout among concurrent Codex runs in one cwd.
    // A read-only role's sandbox denies every write and all network; said once, a model does not spend a
    // turn per denied command finding that out.
    const instructions = [pack && pack.trim() ? pack.trimEnd() : null, readOnly ? CODEX_READONLY_NOTE : null, state && id ? codexMarker(id) : null]
      .filter(Boolean).join("\n");
    if (instructions) args.push("-c", `developer_instructions=${tomlString(`${instructions}\n`)}`);
    if (Array.isArray(teamTools) && teamTools.length) {
      if (!state) throw new Error("A Codex team member needs its state directory for herdgate's MCP server");
      const server = join(SERVER_DIR, "herdgate-mcp.mjs");
      args.push("-c", `mcp_servers.herdgate.command=${tomlString(process.execPath)}`,
        "-c", `mcp_servers.herdgate.args=[${[ "--disable-warning=ExperimentalWarning", server, "--state", state ].map(tomlString).join(", ")}]`);
    }
    return { args, env: {}, sessionId: undefined };
  },

  /** Its name, kind and — when Herdr reports one — its rollout id/path (or a fresh launch's unknown one). */
  identifies(agent, member, state) {
    if (!agent || agent.name !== member.name || agent.agent !== "codex") return false;
    const ref = agent.agent_session;
    if (!ref) return true;
    if (ref.agent && ref.agent !== "codex") return false;
    const session = codexPath(state, member) ? locateCodex(state, member) : codexSession(member);
    if (!session) return true;
    if (ref.kind === "id") return ref.value === codexSessionId(session);
    if (ref.kind === "path") return typeof ref.value === "string" && (ref.value === session.file || basename(ref.value) === basename(session.file));
    return false;
  },

  locateTranscript(state, member) { return codexPath(state, member); },
  proofBefore(state, member, text) { return codexProofBefore(state, member, text); },
  adoptTurn(state, member) { return codexAdopt(state, member); },
  outcome(state, member, proof, progress) { return codexOutcome(state, member, proof, progress); },

  async deliver(herdr, member, text, state) {
    const { agent } = await herdr.json(["agent", "prompt", member.name, text], 9_000);
    if (agent?.terminal_id !== member.terminalId || !codexDriver.identifies(agent, member, state)) throw new Error("Herdr did not confirm the prompt target");
    return agent;
  },

  safeWaitMs: 90_000,
  interruptKeys: ["esc"],
  async interrupt(herdr, member) { await herdr.json(["agent", "send-keys", member.name, ...codexDriver.interruptKeys]); },

  labelOf,
  entries: path => codexEntries(path),
  contextUse(state, member) { return codexContextUse(state, member); },
  tokensSpent(state, member) { return codexTokensSpent(state, member); },
  /** Codex's own `/quit` (twice `/exit` also exits). */
  quitCommand: "/quit",
};

// agy's effort levels (--effort); Pi's off/minimal map onto its least effort.
const AGY_EFFORT = { off: "none", minimal: "low", low: "low", medium: "medium", high: "high", xhigh: "xhigh", max: "max" };
const agyModel = model => {
  if (typeof model !== "string" || !model) return null;
  const slash = model.lastIndexOf("/");
  if (slash < 0) return model;
  const prefix = model.slice(0, slash);
  return ["google", "gemini", "google-gemini", "antigravity", "anthropic", "claude"].includes(prefix) ? model.slice(slash + 1) : null;
};
const agySession = member => member.agentSession ?? null;
const agyPath = (state, member) => state ? agyTranscriptPath(state, member) : null;

/**
 * agy (Antigravity CLI) in a member's pane. Its private `--gemini_dir` (under `<state>/agy/<member>/`)
 * holds hooks, the memory pack as config/AGENTS.md, and for team members herdgate's MCP config; the
 * owner's onboarding cache is copied and the OAuth token linked into it; herdgate writes nothing under ~/.gemini.
 * A read-only role launches in plan mode and its PreToolUse hook denies anything but reads and the
 * herdgate MCP tools; a handoff/lead member edits its checkout (`accept-edits`, skip permissions).
 */
export const agyDriver = {
  kind: "agy",

  /** `spec.state`, `spec.id`, `spec.cwd`: write the member's private gemini dir; or pass `geminiDir`+`settings`. */
  launch({ id, state, cwd, model, thinking, readOnly = false, appendSystemPrompt = null, teamTools = [], geminiDir = null, settings = null }) {
    let gemini = geminiDir, setting = settings;
    if (state && id && cwd) {
      const prepared = prepareAgyMember({ state, member: id, cwd, readOnly: Boolean(readOnly), appendSystemPrompt, teamTools });
      gemini = prepared.geminiDir; setting = prepared.settings;
    }
    if (!gemini || !setting) throw new Error("An agy member needs its private gemini_dir and settings prepared first");
    const args = ["--gemini_dir", gemini, "--settings", setting, "--mode", readOnly ? "plan" : "accept-edits", "--dangerously-skip-permissions"];
    if (agyModel(model)) args.push("--model", agyModel(model));
    if (AGY_EFFORT[thinking]) args.push("--effort", AGY_EFFORT[thinking]);
    return { args, env: {}, sessionId: undefined };
  },

  identifies(agent, member, state) {
    if (!agent || agent.name !== member.name || agent.agent !== "agy") return false;
    const ref = agent.agent_session;
    if (!ref) return true;
    if (ref.agent && ref.agent !== "agy") return false;
    const session = agyPath(state, member) ? locateAgy(state, member) : agySession(member);
    if (!session) return true;
    if (ref.kind === "id") return ref.value === session.conversationId;
    if (ref.kind === "path") return typeof ref.value === "string" && (ref.value === session.transcriptPath || basename(ref.value) === basename(session.transcriptPath ?? ""));
    return false;
  },

  locateTranscript(state, member) { return agyPath(state, member); },
  proofBefore(state, member, text) { return agyProofBefore(state, member, text); },
  adoptTurn(state, member) { return agyAdopt(state, member); },
  outcome(state, member, proof, progress) { return agyOutcome(state, member, proof, progress); },

  async deliver(herdr, member, text, state) {
    const { agent } = await herdr.json(["agent", "prompt", member.name, text], 9_000);
    if (agent?.terminal_id !== member.terminalId || !agyDriver.identifies(agent, member, state)) throw new Error("Herdr did not confirm the prompt target");
    return agent;
  },

  safeWaitMs: 90_000,
  interruptKeys: ["esc"],
  async interrupt(herdr, member) { await herdr.json(["agent", "send-keys", member.name, ...agyDriver.interruptKeys]); },

  labelOf,
  entries: path => agyEntries(path),
  contextUse(state, member) { return agyContextUse(state, member); },
  tokensSpent(state, member) {
    const spent = agyTokensSpent(state, member);
    if (spent !== null) return spent;
    const path = agyPath(state, member), use = agyContextUse(state, member);
    return use && path ? { tokens: use.used, estimated: true, source: path } : null;
  },
  /** agy's own `/quit`. */
  quitCommand: "/quit",
};

const DRIVERS = { pi: piDriver, claude: claudeDriver, codex: codexDriver, agy: agyDriver };
export const DRIVER_KINDS = Object.keys(DRIVERS);

/** The driver of a member record; a record without `kind` is a Pi, as every record before step 3. */
export function driverOf(member) {
  const driver = DRIVERS[member?.kind ?? "pi"];
  if (!driver) throw new Error(`No agent driver for ${member.kind}`);
  return driver;
}
