// Discovery is local: no Herdr CLI, registry, config or identity lookup. A plain shell
// without pane or Herdr Core metadata keeps the same capabilities as before.
import { isAbsolute } from "node:path";
import { isCoreEnv } from "./core.mjs";

const setup = `  install [--disabled] [--with-pi]  Link the Herdr TUI plugin; --with-pi adds the Pi inbox
  install --app [--with-pi]         Install the Herdr App / herdr-core bundle and Pi inbox
  uninstall [--app]                 Unlink without deleting sessions or bundles`;
const topics = "herdgate agents help [basic|advanced|expert|teams|all]";
const where = "Start workers inside the calling agent's Herdr TUI pane or a live Herdr App terminal.";
const outside = "With a running local Herdr TUI or Herdr App session, try herdgate agents ls --owner (machine-wide read).";

const overview = `Herdgate Agents — herdgate agents <command>
${where}
${outside}

  Basic      advisor for one opinion · committee for two · handoff for a fresh worker
             ls → status <id> → results → reply <id>
  Advanced   handoff --worktree · diff · verify · review · verdict · resume
  Expert     Teams (off by default): Lead + Peers, optional Supervisor, approvals

  context [--json]                  Check pane environment only, without contacting Herdr
${setup}

${topics}   (all = full command reference)`;

const basic = `Basic — one brief, then read the answer
${where}
${setup}
For automatic delivery to Pi: TUI — enable Herdr's Pi integration, install with --with-pi and /reload Pi;
Herdr App — run herdgate agents install --app from any terminal, then /reload Pi (or restart Pi).

Choose ONE (each starts real workers):
  herdgate agents advisor "Explain the failure; do not edit files"
  herdgate agents committee "Compare the two designs; report disagreements"
  herdgate agents handoff @brief.md

Back in the same pane:
  herdgate agents ls
  herdgate agents status <id>
  herdgate agents results
  herdgate agents reply <id>
  herdgate agents retire <id>   # after handling the result
${outside}`;

const advanced = `Advanced — isolate work and check it before accepting
${where}
From a Git checkout (starts a worker on its own branch):
  herdgate agents handoff @brief.md --worktree fix/parser
  herdgate agents results --verify      # check reply evidence, not project tests
  herdgate agents diff <id> --stat
  herdgate agents log <id>
  herdgate agents verify <id>           # runs npm run verify by default; inspect project code first
  herdgate agents review
  herdgate agents verdict <id> "accept — tests passed"   # records judgement, no merge outside Teams

Follow up: send <id> "…" · resume <id> · history <id> · trace <id>
See herdgate agents help all for models, retry policies and recovery.`;

const expert = `Expert — Teams (off by default)
Use a Lead to divide a workstream into Peer tasks. A Supervisor can coordinate several Leads.
For a single brief, use herdgate agents help basic instead.

Owner in a Herdr TUI pane or Herdr App terminal:
  herdgate agents config get enabled
  herdgate agents config set enabled true   # request a change only if you want Teams
Owner's own shell: review the exact request before deciding:
  herdgate agents approvals
  herdgate agents approve <id>          # or: herdgate agents reject <id>

Owner: charter → lead · Lead: handoff --task --scope → tasks → verdict
Team verdicts can merge work. Inspect the gate and evidence before accepting.
  herdgate agents team           # board; also from an owner shell with local Herdr running
  herdgate agents tasks <lead> --usage   # in the TUI pane
See herdgate agents help teams for syntax and roles.`;

export async function guide(topic) {
  switch (topic) {
    case undefined: return overview;
    case "basic": return basic;
    case "advanced": return advanced;
    case "expert": return expert;
    case "teams": return `${expert}\n\n${(await import("./team-cli.mjs")).TEAM_USAGE}`;
    case "all": return `${overview}\n\n${(await import("./delegate.mjs")).USAGE}`;
    default: throw new Error(`Use ${topics}`);
  }
}

// Presence is necessary, never proof of a live pane or permission to act. Do not print values.
export function paneContext(env) {
  const missing = [];
  if (env.HERDR_ENV !== "1") missing.push("HERDR_ENV=1");
  if (!env.HERDR_PANE_ID) missing.push("HERDR_PANE_ID");
  if (!env.HERDR_WORKSPACE_ID) missing.push("HERDR_WORKSPACE_ID");
  if (!isAbsolute(env.HERDR_SOCKET_PATH ?? "")) missing.push("absolute HERDR_SOCKET_PATH");
  const paneEnvironment = missing.length === 0;
  const core = !paneEnvironment && isCoreEnv(env);
  const next = paneEnvironment ? "Run herdgate agents ls to check the live pane and plugin."
    : core ? "Run herdgate agents commands from this Herdr App terminal; its live herdr-core terminal is checked when the command runs."
    : `${where} ${outside}`;
  // A TUI nested inside the App inherits HC_TERMINAL_ID. It is still a TUI
  // pane and keeps the TUI dispatch; a Core terminal ID without TUI pane
  // metadata is an App terminal.
  const environment = paneEnvironment ? "tui-pane" : core ? "core-terminal" : "shell";
  return { environment, paneEnvironment, missing, next };
}

export function describeContext({ environment, paneEnvironment, missing, next }) {
  if (environment === "core-terminal") return `Herdr App terminal environment present (live herdr-core terminal and Pi inbox are not checked).${missing.length ? ` Missing or invalid TUI pane fields: ${missing.join(", ")}.` : ""} ${next}`;
  return `${paneEnvironment ? "Herdr TUI pane environment present (live session and plugin not checked)" : `Missing or invalid: ${missing.join(", ")}`}. ${next}`;
}
