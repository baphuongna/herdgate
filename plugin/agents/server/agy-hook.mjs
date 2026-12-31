#!/usr/bin/env node
// Hooks of an agy member (written into the member's private `--gemini_dir/config/hooks.json`):
//   session       — SessionStart: records the conversation id and transcript path under <state>/agy/<member>.
//   preinvocation — before every model call: a `/herd …` prompt is answered here and the call terminated,
//                   so it never reaches the model (agy's lastUserInput may carry TUI mode prefixes such as `/plan`).
//   pretool       — PreToolUse: read-only roles deny everything but reads and herdgate's team tools; a writable
//                   role snapshots its checkout before a destructive git command, and never blocks it otherwise.
//   stop          — Stop: records terminationReason/error so a provider error or cancellation is visible at once.
// Hooks fail open: a failure writes a reason on stderr and never wedges the pane. Identity is the hook's
// process ancestry, through openTeamContext, never payload fields.
import { readFileSync } from "node:fs";
import { connect } from "node:net";
import { pathToFileURL } from "node:url";
import { readPayload } from "./claude-hook.mjs";
import { agyStopPath, writeAgySession, writeAgyStop } from "./agy-member.mjs";
import { removeFile } from "./member-files.mjs";

const HERD = /^\s*\/herd(?:\s|$)/;

/** Tell Herdr's own pane bookkeeping the conversation (same call as its agy integration hook). */
function reportHerdr(payload, env = process.env) {
  if (env.HERDR_ENV !== "1" || !env.HERDR_SOCKET_PATH || !env.HERDR_PANE_ID) return Promise.resolve();
  const conversationId = stringOf(payload?.conversationId);
  if (!conversationId) return Promise.resolve();
  const seq = Date.now() * 1000;
  const params = { pane_id: env.HERDR_PANE_ID, source: "herdr:antigravity_cli", agent: "agy", seq, agent_session_id: conversationId };
  const transcriptPath = stringOf(payload?.transcriptPath);
  if (transcriptPath) params.agent_session_path = transcriptPath;
  const request = `${JSON.stringify({ id: `herdr:antigravity_cli:${seq}`, method: "pane.report_agent_session", params })}\n`;
  return new Promise(resolve => {
    let done = false;
    const finish = () => { if (!done) { done = true; try { socket.destroy(); } catch { /* already closed */ } resolve(); } };
    const socket = connect(env.HERDR_SOCKET_PATH);
    const timer = setTimeout(finish, 500);
    socket.on("connect", () => socket.write(request));
    socket.on("data", () => { clearTimeout(timer); finish(); });
    socket.on("error", () => { clearTimeout(timer); finish(); });
    socket.on("close", () => { clearTimeout(timer); finish(); });
  });
}
const stringOf = value => typeof value === "string" && value ? value : null;

/** Strip agy's TUI mode prefix from lastUserInput (`/plan do it` → `do it`); `null` when not a /herd. */
export function agyHerdPrompt(payload) {
  let text = stringOf(payload?.lastUserInput) ?? "";
  const mode = text.match(/^\s*\/plan\s+/);
  if (mode) text = text.slice(mode[0].length);
  if (!HERD.test(text)) return null;
  return text.trim();
}

/**
 * What PreInvocation returns to block a `/herd` prompt: its output shown to the user, never sent to the
 * model. `errorMessage.userMessage` is the one step agy 1.6.6 renders in the pane for a hook-terminated
 * turn (checked against the real CLI with the four shapes its contract documents): `systemMessage` —
 * with or without `metadata.user_markdown` — left nothing on screen, and a plain `userMessage` would
 * enter the model's context on later turns. "Error" is the display kind only; the turn ends before any
 * model call, and the Stop hook records nothing for it.
 */
export function herdInjection(output) {
  return {
    injectSteps: [{ errorMessage: { userMessage: output || "(no output)" } }],
    terminationBehavior: "terminate",
  };
}
export function herdFailure(error) {
  return {
    injectSteps: [{ errorMessage: { userMessage: `/herd failed: ${String(error?.message ?? error).slice(0, 300)}` } }],
    terminationBehavior: "terminate",
  };
}

/**
 * The tools a read-only member may call: reads, step bookkeeping and herdgate's MCP tools. agy exposes
 * MCP servers lazily through `call_mcp_tool`/`list_resources`/`read_resource`; those are allowed only
 * when they name the `herdgate` server, never another server.
 */
export function agyToolAllowed(name, args = {}) {
  const tool = String(name ?? "").toLowerCase();
  if (tool === "read_file" || tool === "update_steps") return true;
  if (/^(?:mcp[_-]+)?herdgate(?:[_.:-]|$)/.test(tool)) return true;
  if (tool === "call_mcp_tool" || tool === "list_resources" || tool === "read_resource") {
    const server = args?.ServerName ?? args?.serverName ?? args?.server ?? args?.server_name;
    return server === "herdgate";
  }
  return false;
}

export function agyToolName(payload) {
  const call = payload?.toolCall ?? payload?.tool_call ?? payload?.tool ?? {};
  return String(call?.name ?? payload?.toolName ?? payload?.tool_name ?? "");
}
export function agyToolArgs(payload) {
  const call = payload?.toolCall ?? payload?.tool_call ?? payload?.tool ?? {};
  const args = call?.args ?? call?.arguments ?? payload?.args ?? payload?.toolInput ?? {};
  return args && typeof args === "object" ? args : {};
}

async function openContext(state, control) {
  const { openTeamContext } = await import("./team-context.mjs");
  return openTeamContext({ state, control });
}

async function main(argv) {
  const [mode] = argv;
  const flag = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
  const state = flag("--state"), member = flag("--member");
  const readOnly = argv.includes("--readonly");
  if (!["session", "preinvocation", "pretool", "stop"].includes(mode) || !state || !member) {
    console.error("usage: agy-hook.mjs session|preinvocation|pretool|stop --state <dir> --member <id> [--readonly]");
    return;
  }
  const payload = readPayload(readFileSync(0, "utf8"));
  const conversationId = stringOf(payload.conversationId) ?? stringOf(payload.rootConversationId);
  const transcriptPath = stringOf(payload.transcriptPath);
  if (mode === "session") {
    removeFile(agyStopPath(state, member));
    if (conversationId || transcriptPath) {
      writeAgySession(state, member, {
        conversationId, rootConversationId: stringOf(payload.rootConversationId) ?? conversationId,
        transcriptPath, cwd: stringOf(payload.cwd), model: stringOf(payload.modelName), at: Date.now(),
      });
      await reportHerdr(payload);
    }
    return;
  }
  if (mode === "stop") {
    // A turn PreInvocation terminated for `/herd` is not an agent turn: its Stop (TERMINAL_CUSTOM_HOOK)
    // would otherwise be read as the fate of whatever prompt the controller has in flight.
    if (agyHerdPrompt(payload)) { process.stdout.write('{}\n'); return; }
    const { agyPromptHash, agyStripMode } = await import("./agy-transcript.mjs");
    const lastUserInput = stringOf(payload.lastUserInput);
    writeAgyStop(state, member, {
      conversationId, terminationReason: stringOf(payload.terminationReason), error: stringOf(payload.error),
      fullyIdle: payload.fullyIdle === true, continuationActive: payload.continuationActive === true,
      executionNum: Number.isFinite(payload.executionNum) ? payload.executionNum : null,
      // The prompt this turn answered (agy names it in the Stop payload), so an outcome can tell this
      // record from one left by a turn typed by hand after it.
      ...(lastUserInput ? { prompt: agyPromptHash(agyStripMode(lastUserInput)) } : {}),
      at: Date.now(),
    });
    // The record is the hook's whole job. `{}` is what Herdr's own agy integration emits on every path
    // ("the CLI expects a JSON object on stdout; this hook never injects anything"); an unknown field
    // such as a guessed `decision` could be refused by the CLI's strict parser, so nothing else is said.
    process.stdout.write('{}\n');
    return;
  }
  if (mode === "preinvocation") {
    const text = agyHerdPrompt(payload);
    // Not a /herd: say nothing but `{}`, exactly what Herdr's own agy PreInvocation hook prints on every path.
    if (!text) { process.stdout.write('{}\n'); return; }
    let ctx;
    try {
      const { herdCommand } = await import("./herd.mjs");
      ctx = await openContext(state, true);
      const output = (await herdCommand(text, ctx)).output;
      process.stdout.write(`${JSON.stringify(herdInjection(output))}\n`);
    } catch (error) {
      process.stdout.write(`${JSON.stringify(herdFailure(error))}\n`);
    } finally { try { ctx?.close(); } catch { /* already closed */ } }
    return;
  }
  // pretool
  const name = agyToolName(payload), args = agyToolArgs(payload);
  if (readOnly) {
    // An allowed tool is simply not denied: say nothing (the CLI's default), as no allow output has been
    // verified; only `deny` with a reason was, and it hard-blocks the call.
    if (agyToolAllowed(name, args)) return;
    // The reason reaches the model as the tool's result (observed in the transcript): say that retrying is useless.
    process.stdout.write(`${JSON.stringify({ decision: "deny", reason: `read-only role: ${name || "this tool"} is not available here and will not become available; do not retry it, answer from what you can read` })}\n`);
    return;
  }
  const command = typeof args.CommandLine === "string" ? args.CommandLine : typeof args.command === "string" ? args.command : typeof args.command_line === "string" ? args.command_line : null;
  if (String(name).toLowerCase() !== "run_command" || !command) return;
  const { destructiveGit } = await import("./snapshot.mjs");
  if (!destructiveGit(command)) return;
  let ctx;
  try {
    const { takeSnapshot } = await import("./snapshot.mjs");
    const { loadTeams } = await import("./teams-config.mjs");
    ctx = await openContext(state, false);
    const actor = ctx.actor;
    const actorMember = actor?.kind === "lead" || actor?.kind === "peer" ? actor.id : null;
    if (!actorMember) return;
    if (!loadTeams(ctx.db, ctx.state).config.enabled) return;
    await takeSnapshot(payload.cwd || process.cwd(), actorMember, { reason: `before: ${String(command).replace(/\s+/g, " ").slice(0, 160)}` });
  } catch (error) {
    console.error(`herdgate hook: ${String(error?.message ?? error).slice(0, 300)}`);
  } finally { try { ctx?.close(); } catch { /* already closed */ } }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try { await main(process.argv.slice(2)); }
  catch (error) { console.error(`herdgate hook: ${String(error?.message ?? error).slice(0, 300)}`); }
}
