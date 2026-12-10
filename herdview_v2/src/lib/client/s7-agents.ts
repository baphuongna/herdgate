/*
 * Slice S7b, F26 (the part with a source) and F06 (the part with a source): a new session's command
 * line, and the agent session a pane reports.
 *
 * F26 asks for agent + folder + model. The schema answers two of the three directly and refuses the
 * third:
 *  - agent: herdr-core's `templates.list` names roles, and `terminal.run {argv|line, cwd, name, on}`
 *    starts any program; Herdr TUI's `agent.start {name, kind, args, pane_id}` starts a known agent in
 *    an existing pane. Both take an argv.
 *  - folder: `terminal.run.cwd` ("Working directory (default: where hc runs…)") and
 *    `tab.create {cwd}` for a Herdr tab.
 *  - model: **no field anywhere** — `agent.start` has `args: string[]`, `terminal.run` has `argv` /
 *    `line`, and Herdr's `AgentStartParams` carries no model either. So the only way to choose a model
 *    is the agent's own command-line convention (`claude --model opus`, `codex -m gpt-…`), which is a
 *    per-agent convention and not a field. The wizard therefore builds an argv, shows the exact command
 *    line it will run before it runs, and says in the panel that a model is argv, not a field.
 *
 * The conventions below are the ones the vendor CLIs document and the ones Ovis already encodes
 * (`frontend/ovis/src/lib/agentLaunchMode.ts`: `claude` `--model`/`--effort`, `codex` `--model`,
 * `pi` `--model`); an agent this file does not know gets no model flag at all rather than a guess.
 *
 * Nothing here starts anything: these functions build the strings the wizard shows and the parameters
 * the caller passes to `terminal.run` / `agent.start`. The wizard refuses on `scope=read` before it
 * gets that far.
 */

import type { AgentManifestInfo } from "../model.ts";

/** F26: what a Herdr-known agent definition says about starting it. */
export interface AgentChoice {
  /** The kind Herdr knows (`agent.start.kind`, the manifest's `agent`). */
  kind: string;
  /** The command name to run on herdr-core (the same key; hc has no manifest, so this is all it has). */
  command: string;
  /** Herdr's manifest version, when one was read. Never an installation check. */
  version?: string;
  source: "manifest" | "convention";
  warning?: string;
}

/**
 * F26's agent list. With a Herdr TUI connected the rows are the manifests Herdr reported (F27's own
 * read, already in the session); each manifest is a definition this Herdr knows, so its `agent` is the
 * `kind` `agent.start` takes. herdr-core has no manifest at all, so on an hc-only host the list is the
 * conventions below — named as conventions, because nothing on the host confirmed them.
 */
export function agentChoices(manifests: readonly AgentManifestInfo[]): AgentChoice[] {
  if (manifests.length > 0) {
    return manifests.map((manifest): AgentChoice => ({
      kind: manifest.agent,
      command: manifest.agent,
      ...(manifest.activeVersion ? { version: manifest.activeVersion } : {}),
      source: "manifest",
      ...(manifest.warning ?? manifest.remoteUpdateError ? { warning: manifest.warning ?? manifest.remoteUpdateError } : {}),
    }));
  }
  return CONVENTIONS.map((item): AgentChoice => ({ kind: item.kind, command: item.command, source: "convention" }));
}

interface Convention {
  kind: string;
  command: string;
  /** Whether the vendor CLI documents a model flag, and how it is spelled. */
  model?: (model: string) => string[];
}

/**
 * The command-line conventions this wizard knows. A kind that is not here gets its bare command and no
 * model flag: an invented flag would be a write that fails in the pane, after the person asked for it.
 */
const CONVENTIONS: readonly Convention[] = [
  { kind: "claude", command: "claude", model: (model) => ["--model", model] },
  { kind: "codex", command: "codex", model: (model) => ["--model", model] },
  { kind: "pi", command: "pi", model: (model) => ["--model", model] },
  { kind: "dsh-tui", command: "dsh-tui" },
  { kind: "aider", command: "aider", model: (model) => ["--model", model] },
];

const conventionOf = (kind: string): Convention | undefined => CONVENTIONS.find((item) => item.kind === kind);

/** Whether this kind's model can be chosen at all — the panel says "model: argv" and this is why. */
export function modelIsArgv(kind: string): boolean {
  if (conventionOf(kind)) return conventionOf(kind)!.model !== undefined;
  // A manifest kind with no known convention: the flag is the agent's own business, so the wizard
  // accepts free-form extra argv instead of claiming one.
  return false;
}

export interface LaunchChoice {
  kind: string;
  /** The command to start; defaults to the kind's own command name. */
  command?: string;
  model?: string;
  /** Anything else to append, verbatim (a mode flag, an effort level, a task). */
  extra?: string;
  cwd?: string;
  /** A name for the terminal/tab (hc's `name` is unique among live terminals). */
  name?: string;
}

/** The raw argv one launch would run, before any quoting. */
export function launchArgv(choice: LaunchChoice): string[] {
  const command = (choice.command ?? "").trim() || choice.kind.trim();
  const argv = command ? [command] : [];
  const model = choice.model?.trim() ?? "";
  if (model) {
    const flag = conventionOf(choice.kind)?.model;
    argv.push(...(flag ? flag(model) : ["--model", model]));
  }
  const extra = choice.extra?.trim();
  if (extra) argv.push(...splitArgs(extra));
  return argv;
}

/**
 * Split a free-form field on whitespace, keeping quoted runs together, without a shell's expansions:
 * there is no `$VAR`, no glob and no `;`, so what is shown is what runs. A quote inside a token ends the
 * quoting and the rest of the token continues (`--mode='x y'` is one argument).
 */
export function splitArgs(text: string): string[] {
  const out: string[] = [];
  let current = "";
  let open: string | null = null;
  let started = false;
  for (const char of text) {
    if (open) {
      if (char === open) open = null;
      else current += char;
      continue;
    }
    if (char === '"' || char === "'") {
      open = char;
      started = true;
      continue;
    }
    if (/\s/.test(char)) {
      if (started) out.push(current);
      current = "";
      started = false;
      continue;
    }
    current += char;
    started = true;
  }
  if (started) out.push(current);
  return out;
}

/** A command line the panel can show and a person can read back: argv with the spaces made explicit. */
export function commandLine(argv: readonly string[]): string {
  return argv.map((item) => (/[\s"'`$\\]/.test(item) || item === "" ? `'${item.replace(/'/g, `'\\''`)}'` : item)).join(" ");
}

/**
 * F26 on herdr-core: `terminal.run`'s parameters for this launch. `line` is deliberately not used —
 * argv is what the person was shown, so what runs is what was displayed. `keep: true` matches the
 * rest of Herdview's hc creation: a lost program comes back as a shell in place.
 */
export function hcRunParams(choice: LaunchChoice): Record<string, unknown> {
  const argv = launchArgv(choice);
  const cwd = choice.cwd?.trim();
  const name = choice.name?.trim();
  return {
    argv,
    keep: true,
    ...(cwd ? { cwd } : {}),
    ...(name ? { name, labels: { name } } : {}),
  };
}

/**
 * F26 on Herdr TUI: `agent.start {name, kind, args, pane_id}` starts a known agent in a pane the session
 * already has (Herdr has no "create a pane with this agent" method: `tab.create` makes a shell pane).
 * `name` is the agent's name in Herdr's own registry, which is the manifest's `agent`.
 */
export function tuiAgentStartParams(choice: LaunchChoice, paneId: string): Record<string, unknown> {
  const argv = launchArgv(choice);
  const args = argv.slice(1);
  return {
    name: choice.kind.trim(),
    kind: choice.kind.trim(),
    pane_id: paneId,
    ...(args.length > 0 ? { args } : {}),
  };
}

export type LaunchTarget = "hc" | "tui";

/**
 * Which backend the wizard may start on, from what the adapter reports. herdr-core answers
 * `terminal.run` (and its own templates); Herdr TUI answers `agent.start` into an existing pane, which
 * needs a pane — so the wizard needs one selected before that target is offered.
 */
export function launchTargets(input: { hcOnline: boolean; tuiOnline: boolean; hasPane: boolean }): LaunchTarget[] {
  const targets: LaunchTarget[] = [];
  if (input.hcOnline) targets.push("hc");
  if (input.tuiOnline && input.hasPane) targets.push("tui");
  return targets;
}

/** The refusal a read-only connection gets, or null when the wizard may create. */
export function launchRefusal(input: { targets: readonly LaunchTarget[]; scope: "read" | "act" | null; canAct: boolean; argv: readonly string[] }): string | null {
  if (input.targets.length === 0) return "No backend here can start a session (herdr-core offline, and a Herdr pane is needed for agent.start).";
  if (input.scope !== "act") return "This connection is read only: the wizard shows the command it would run and cannot start it.";
  if (!input.canAct) return "Unavailable until the backend inventory is current.";
  if (input.argv.length === 0) return "Choose an agent first: there is no command to run.";
  return null;
}

/** F26's fixed sentence about the third field: there is no model field to bind, only the agent's argv. */
export const MODEL_NOTE = "Không có field model ở cả hai backend (`terminal.run.argv`, `agent.start.args`). Model chỉ đi được như argv theo quy ước của từng agent — dòng lệnh dưới đây là đúng thứ sẽ chạy.";
export const MODEL_NOTE_EN = "Neither backend has a model field: a model is an argv flag in the agent's own convention. The command line shown is exactly what runs.";

// ---- F06: the agent session a pane reports ----

/**
 * F06's one source: `AgentInfo.agent_session{source, agent, kind, value}` (Herdr 0.9.5, protocol 22;
 * `kind` is `id` or `path`). It is a **pointer to a session**, not the session's text: Herdr 0.9.5
 * publishes no RPC that reads a transcript, so this slice shows the pointer and offers the pane's
 * terminal — it never turns `agent.read`'s screen text into a transcript (discovery §7, U06).
 */
export interface AgentSessionRef {
  source: string;
  agent: string;
  kind: "id" | "path" | string;
  value: string;
}

/** The session pointer from an `AgentInfo` (or a raw snapshot pane), or null when there is none. */
export function agentSessionOf(record: unknown): AgentSessionRef | null {
  if (typeof record !== "object" || record === null) return null;
  const value = (record as Record<string, unknown>)["agent_session"];
  if (typeof value !== "object" || value === null) return null;
  const session = value as Record<string, unknown>;
  const source = typeof session["source"] === "string" ? session["source"] : "";
  const agent = typeof session["agent"] === "string" ? session["agent"] : "";
  const kind = typeof session["kind"] === "string" ? session["kind"] : "";
  const pointer = typeof session["value"] === "string" ? session["value"] : "";
  if (!source || !agent || !kind || !pointer) return null;
  return { source, agent, kind, value: pointer };
}

/**
 * What F06 says instead of a transcript. Herdr 0.9.5's socket API (protocol 22, 102 methods) has no
 * `agent.session.read` and no `turn[]`: `agent.read` answers `ReadSource = visible|recent|
 * recent_unwrapped|detection` — the pane's *screen*, ANSI or stripped. A transcript built from that
 * would be a reading of output, which is exactly what U06 forbids, so the panel says this instead.
 */
export const NO_TRANSCRIPT = "Herdr 0.9.5 chưa có transcript có cấu trúc";
export const NO_TRANSCRIPT_EN = "Herdr 0.9.5 publishes no structured transcript RPC (no agent.session.read, no turn[]); agent.read returns the pane's screen, so this panel shows the session pointer and offers the terminal instead.";

/** The line a panel prints for the pointer: `kind: value` with the source that reported it. */
export function sessionRefText(ref: AgentSessionRef): string {
  return `${ref.kind}: ${ref.value}`;
}
