#!/usr/bin/env node
// The hooks of a Claude member (its settings file, claude-member.mjs; spike S1 in 05 §5):
//   prompt  — UserPromptSubmit: a `/herd …` prompt is answered here and blocked, so it never reaches the
//             model; any other prompt passes untouched. Claude records the block's reason in the
//             transcript (S1), so the reason is the command's output and never a code.
//   pretool — PreToolUse on Bash: a destructive git command snapshots the member's checkout first
//             (teams on); and the context window Claude reports is kept for `contextUse`. Never blocks.
// Identity is the hook's process ancestry (hook → sh → claude), never the payload. A failure here
// says why on stderr and lets the prompt or the tool through: a hook never wedges a member's pane.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { contextFile } from "./claude-member.mjs";

export function readPayload(text) {
  try { const value = JSON.parse(text); return value && typeof value === "object" ? value : {}; } catch { return {}; }
}

/** The output of the prompt hook for one payload: `null` to let it through, else the block decision. */
export async function promptHook(payload, open) {
  const { isHerd, herdCommand } = await import("./herd.mjs");
  if (!isHerd(payload.prompt)) return null;
  let output;
  const ctx = await open({ control: true });
  try { output = (await herdCommand(payload.prompt, ctx)).output; }
  finally { ctx.close(); }
  return { decision: "block", reason: output || "(no output)" };
}

/** The pre-tool hook: snapshot before a destructive git command, keep the context window. Returns nothing. */
export async function pretoolHook(payload, open, { snapshot } = {}) {
  const window = payload?.context_window?.context_window_size;
  const command = payload?.tool_input?.command;
  const { destructiveGit, takeSnapshot } = await import("./snapshot.mjs");
  const destructive = payload?.tool_name === "Bash" && destructiveGit(command);
  if (!Number.isFinite(window) && !destructive) return;
  const ctx = await open({ control: false });
  try {
    const member = ctx.actor.kind === "lead" || ctx.actor.kind === "peer" ? ctx.actor.id : null;
    if (!member) return;
    if (Number.isFinite(window)) writeWindow(ctx.state, member, { window, model: payload.model ?? null, at: Date.now() });
    if (!destructive) return;
    const { loadTeams } = await import("./teams-config.mjs");
    if (!loadTeams(ctx.db, ctx.state).config.enabled) return;
    await (snapshot ?? takeSnapshot)(payload.cwd || process.cwd(), member, { reason: `before: ${String(command).replace(/\s+/g, " ").slice(0, 160)}` });
  } finally { ctx.close(); }
}

function writeWindow(state, member, value) {
  const file = contextFile(state, member);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value)}\n`, { mode: 0o600 });
  renameSync(tmp, file);
}

async function main(argv) {
  const [mode, flag, state] = argv;
  if (!["prompt", "pretool"].includes(mode) || flag !== "--state" || !state) {
    console.error("usage: claude-hook.mjs prompt|pretool --state <dir>");
    return;
  }
  const payload = readPayload(readFileSync(0, "utf8"));
  const { openTeamContext } = await import("./team-context.mjs");
  const open = options => openTeamContext({ state, ...options });
  try {
    if (mode === "prompt") {
      const decision = await promptHook(payload, open);
      if (decision) process.stdout.write(`${JSON.stringify(decision)}\n`);
    } else await pretoolHook(payload, open);
  } catch (error) {
    // A /herd that failed is still not sent to the model.
    if (mode === "prompt" && typeof payload.prompt === "string" && /^\s*\/herd(?:\s|$)/.test(payload.prompt)) {
      process.stdout.write(`${JSON.stringify({ decision: "block", reason: `/herd failed: ${String(error?.message ?? error).slice(0, 300)}` })}\n`);
    } else console.error(`herdgate hook: ${String(error?.message ?? error).slice(0, 300)}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main(process.argv.slice(2));
