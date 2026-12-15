// `/herd <command> …`: the team commands typed into an agent's own pane (herdgate-teams 02 §3, step 3).
// Claude reaches it through its UserPromptSubmit hook (claude-hook.mjs), Pi through `registerCommand`
// (pi-inbox.mjs). The prompt never reaches the model. Three classes, by code (team.mjs COMMAND_CLASS):
// - a read (`team`, `messages`, `tasks`, `lessons`, `search`, `approvals`, `config get`) runs at once;
// - anything else creates an approval for the owner — whoever typed it, the pane is an agent's;
// - `confirm <code>` runs the one pending approval that code was issued for (herdview showed it to the
//   owner, nowhere else), once; wrong codes are counted and lock this path for the hour.
// Nothing here prints a code, and the hook's reason (which Claude keeps in its transcript) is this output.
import { parseArgs } from "node:util";
import { confirmByCode, TEAM_COMMANDS, teamCommand } from "./team-cli.mjs";

const OPTIONS = { json: { type: "boolean" }, all: { type: "boolean", short: "a" }, "no-wait": { type: "boolean" }, kind: { type: "string" }, name: { type: "string" },
  charter: { type: "string" }, reason: { type: "string" }, override: { type: "string" }, evidence: { type: "string", multiple: true }, scope: { type: "string", multiple: true },
  confidence: { type: "string" }, drop: { type: "string" }, model: { type: "string" }, thinking: { type: "string" } };

export const HERD_USAGE = `/herd <command> — herdgate team commands from this pane (the agent never sees them):
  /herd team | messages | tasks | lessons [show <id>] | search <words> | approvals | config get [key]   run now
  /herd <any other team command>      becomes an approval for the owner (herdview, or approve <id> from a shell)
  /herd confirm <code>                runs the approval herdview gave that code for (one use)`;

/** Whether a prompt is a `/herd` command (and so never goes to the model). */
export const isHerd = text => typeof text === "string" && /^\s*\/herd(?:\s|$)/.test(text);

/** Shell-like words: whitespace-separated, single or double quotes group, a backslash escapes in double quotes. */
export function words(text) {
  const out = [];
  let current = null, quote = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === "\\" && quote === "\"" && i + 1 < text.length) current += text[++i];
      else current += c;
    } else if (c === "'" || c === "\"") { quote = c; current ??= ""; }
    else if (/\s/.test(c)) { if (current !== null) { out.push(current); current = null; } }
    else current = (current ?? "") + c;
  }
  if (quote) throw new Error("Unclosed quote");
  if (current !== null) out.push(current);
  return out;
}

/** Run one `/herd` line. `ctx`: `{ db, state, actor, control? }` from team-context.mjs. Returns `{ ok, output }`. */
export async function herdCommand(text, ctx) {
  let argv;
  try { argv = words(String(text).replace(/^\s*\/herd/, "")); } catch (error) { return { ok: false, output: `/herd: ${error.message}` }; }
  const [command, ...rest] = argv;
  if (!command || command === "help" || command === "--help") return { ok: true, output: HERD_USAGE };
  if (command === "confirm") {
    if (rest.length !== 1) return { ok: false, output: "Use /herd confirm <code>" };
    const result = await confirmByCode(rest[0], ctx);
    return { ok: result.ok !== false, output: result.output ?? "" };
  }
  if (!TEAM_COMMANDS.has(command)) return { ok: false, output: `/herd ${command}: not a team command\n${HERD_USAGE}` };
  let parsed;
  try { parsed = parseArgs({ args: rest, allowPositionals: true, options: OPTIONS }); } catch (error) { return { ok: false, output: `/herd ${command}: ${error.message}` }; }
  const result = await teamCommand(command, parsed.positionals, parsed.values, { ...ctx, via: "herd" });
  return { ok: result.ok !== false, output: result.output ?? "", ...(result.pending ? { approval: result.approval } : {}) };
}
