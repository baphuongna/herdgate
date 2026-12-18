/*
 * learn-orca-paseo-4 ticket 05 (S5): the Quick row's send path. One tap is at most one launch and at most
 * one send, into the pane this attempt opened itself; anything unclear ends the attempt with a reason and
 * types nothing. There is no retry and no queue, and a pane an earlier attempt opened is never reused
 * (the ruling of 2026-12-17: manual recovery only). Pure: the hook calls it and shows the result.
 */
import { launchArgv, tuiAgentStartParams } from "../../lib/client/s7-agents.ts";
import type { Terminal, TerminalMeta } from "../../lib/model.ts";
import { QUICK_TEXT_LIMIT, type QuickCommand } from "../../lib/protocol/quick-commands.ts";

/** The agents a stored prompt may start. A closed list: a row can never name an arbitrary command. */
export const QUICK_AGENTS = ["claude", "codex", "pi"] as const;
export type QuickAgent = (typeof QUICK_AGENTS)[number];
const isQuickAgent = (value: string | undefined): value is QuickAgent =>
  value !== undefined && (QUICK_AGENTS as readonly string[]).includes(value);

/** How long a launched agent has to say it is ready. After that the attempt is cancelled for good. */
export const QUICK_READY_MS = 15_000;
/** How often the wait looks again, in case the ready event never reached the session. */
const LOOK_MS = 1_000;

/** What the runner needs from a host session. `HostSession` has all of it; a test passes a fake. */
export interface QuickRunHost {
  readonly id: string;
  readonly kind: "local" | "cloud";
  readonly canAct: boolean;
  readonly state: {
    readonly status: string;
    readonly hello: { readonly scope: string } | null;
    readonly terminals: readonly Terminal[];
    readonly selected: string | null;
  };
  listen(listener: () => void): () => void;
  terminal(key: string | null): Terminal | null;
  meta(key: string | null): TerminalMeta | undefined;
  rpc(backend: "tui" | "hc", method: string, params?: object): Promise<unknown>;
  sendPromptOrText(terminal: Terminal, text: string, options?: { asAgentPrompt?: boolean; submit?: boolean }): Promise<void>;
  createTuiTab(workspaceId: string, label: string, cwd?: string): Promise<string | null>;
  createHcTerminal(options?: { name?: string; cwd?: string; line?: string }): Promise<string | null>;
  /** A fresh read of the inventory; the wait asks for one on every look. */
  refresh?(): Promise<void>;
}

export interface QuickRunInput {
  /** The composer's current pane: where a shell command is typed, and where a new pane's folder and backend come from. */
  terminal: Terminal | null;
  /** The Herdr workspace a new tab is opened in. */
  workspaceId: string;
}

/** Why a row was not run at all. Nothing was opened, started or typed. */
export type QuickRefusal =
  | "remote-host"
  | "other-host"
  | "not-connected"
  | "read-only"
  | "no-terminal"
  | "agent-waiting"
  | "blank-text"
  | "text-too-long"
  | "unknown-agent"
  | "no-workspace";

export type QuickRunReason =
  | "refused"
  | "aborted"
  | "no-new-pane"
  | "agent-start-failed"
  | "not-ready"
  | "blocked"
  | "target-lost"
  | "switched-away"
  | "host-lost"
  | "failed";

export type QuickRunResult =
  | { ok: true; key: string }
  | { ok: false; reason: "refused"; detail: QuickRefusal }
  | { ok: false; reason: Exclude<QuickRunReason, "refused">; message?: string };

type Failure = Extract<QuickRunResult, { ok: false }>;
type Ready = { terminal: Terminal };

/** What a row sends: its text as typed, without the line end at its end, the way the composer's own line goes. A
 *  carriage return is an Enter key to a terminal, so it goes with the newlines, whoever stored it. */
function sentText(command: QuickCommand): string {
  return command.text.replace(/[\r\n]+$/, "");
}

/** The text a person can read out of whatever a call threw. */
function words(thrown: unknown): string {
  if (thrown instanceof Error) return thrown.message;
  return `${thrown}`;
}

/** One launch. It owns its listener and timers and drops them on every exit, so a late event cannot send. */
class Attempt {
  readonly host: QuickRunHost;
  readonly signal: AbortSignal | undefined;
  readonly keysBefore: ReadonlySet<string>;
  readonly selectedBefore: string | null;
  #unlisten: (() => void) | null = null;
  #wake: (() => void) | null = null;
  #look: ReturnType<typeof setInterval> | undefined;
  #deadline: ReturnType<typeof setTimeout> | undefined;

  constructor(host: QuickRunHost, signal: AbortSignal | undefined) {
    this.host = host;
    this.signal = signal;
    this.keysBefore = new Set(host.state.terminals.map((item) => item.key));
    this.selectedBefore = host.state.selected;
  }

  /** Why the attempt must end now, or null to go on. Given a key, the new pane must still exist and be the selected one. */
  halt(key?: string): Failure | null {
    if (this.signal?.aborted) return { ok: false, reason: "aborted" };
    if (!this.host.canAct) return { ok: false, reason: "host-lost" };
    if (key !== undefined) {
      if (this.host.state.selected !== key) return { ok: false, reason: "switched-away" };
      if (!this.host.terminal(key)) return { ok: false, reason: "target-lost" };
    }
    return null;
  }

  /** The new pane once its agent takes a prompt, a failure once it never will, null to keep waiting. */
  inspect(key: string, agent: QuickAgent): Ready | Failure | null {
    const terminal = this.host.terminal(key);
    if (!terminal) return { ok: false, reason: "target-lost" };
    if (terminal.status?.state === "blocked") return { ok: false, reason: "blocked" };
    const meta = this.host.meta(key);
    const named = (meta?.agentName ?? "").trim().toLowerCase() === agent;
    const idle = terminal.status?.state === "idle";
    if (named && idle && (terminal.backend === "hc" || meta?.interactiveReady === true)) return { terminal };
    return null;
  }

  /** Waits at most QUICK_READY_MS for `inspect` to decide, looking again every LOOK_MS. */
  waitForReady(key: string, agent: QuickAgent): Promise<Ready | Failure> {
    return new Promise((resolve) => {
      // The first decision wins; a timer that fires after it changes nothing.
      let decided = false;
      const finish = (result: Ready | Failure): void => {
        if (decided) return;
        decided = true;
        this.close();
        resolve(result);
      };
      // A state change is looked at, never answered with a refresh: the session tells its listeners after every
      // refresh, so a listener that refreshed would not stop (measured: 49 refreshes in 0.6 s, then the bridge
      // dropped the socket for rate). Only the ticks re-read the host.
      const look = (refresh: boolean): void => {
        const stopped = this.halt(key);
        if (stopped) return finish(stopped);
        const verdict = this.inspect(key, agent);
        if (verdict) return finish(verdict);
        if (!refresh) return;
        try {
          void this.host.refresh?.().catch(() => {});
        } catch {
          // A refresh that throws synchronously is treated like one that rejects: look again later.
        }
      };
      const onState = (): void => look(false);
      const onTick = (): void => look(true);
      this.#unlisten = this.host.listen(onState);
      this.#wake = onState;
      // A stop ends the wait at once, not at the next look.
      this.signal?.addEventListener("abort", onState);
      this.#look = setInterval(onTick, LOOK_MS);
      this.#deadline = setTimeout(() => finish({ ok: false, reason: "not-ready" }), QUICK_READY_MS);
      onTick();
    });
  }

  /** Ends the wait for good: no listener, no timer. Calling it again is harmless. */
  close(): void {
    this.#unlisten?.();
    this.#unlisten = null;
    if (this.#wake) this.signal?.removeEventListener("abort", this.#wake);
    this.#wake = null;
    clearInterval(this.#look);
    clearTimeout(this.#deadline);
  }
}

function refuse(host: QuickRunHost, command: QuickCommand, input: QuickRunInput): QuickRefusal | null {
  if (host.kind !== "local") return "remote-host";
  if (command.hostId !== host.id) return "other-host";
  const state = host.state;
  if (state.status !== "online") return "not-connected";
  if (state.hello?.scope !== "act") return "read-only";
  if (command.text.trim() === "") return "blank-text";
  if (command.text.length > QUICK_TEXT_LIMIT) return "text-too-long";
  if (!host.canAct) return "not-connected";
  const pane = input.terminal ? host.terminal(input.terminal.key) : null;
  if (!pane) return "no-terminal";
  if (pane.status?.state === "blocked") return "agent-waiting";
  if (command.kind === "agent-prompt") {
    if (!isQuickAgent(command.agent)) return "unknown-agent";
    if (pane.backend === "tui" && input.workspaceId.trim() === "") return "no-workspace";
  }
  return null;
}

async function runShell(host: QuickRunHost, command: QuickCommand, input: QuickRunInput, signal: AbortSignal | undefined): Promise<QuickRunResult> {
  const target = input.terminal ? host.terminal(input.terminal.key) : null;
  if (!target) return { ok: false, reason: "target-lost" };
  if (signal?.aborted) return { ok: false, reason: "aborted" };
  try {
    await host.sendPromptOrText(target, sentText(command), { submit: command.appendEnter });
  } catch (error) {
    return { ok: false, reason: "failed", message: words(error) };
  }
  return { ok: true, key: target.key };
}

/** Opens the pane on the current pane's backend and, on Herdr, starts the agent in it. Answers the new key. */
async function openPane(host: QuickRunHost, command: QuickCommand, input: QuickRunInput, agent: QuickAgent, attempt: Attempt): Promise<string | Failure> {
  const source = input.terminal ? host.terminal(input.terminal.key) : null;
  if (!source) return { ok: false, reason: "target-lost" };
  if (source.backend === "tui") {
    let key: string | null;
    try {
      key = await host.createTuiTab(input.workspaceId.trim(), command.label, source.cwd);
    } catch (error) {
      return { ok: false, reason: "no-new-pane", message: words(error) };
    }
    const stopped = attempt.halt();
    if (stopped) return stopped;
    if (typeof key !== "string" || key === "" || attempt.keysBefore.has(key) || key === attempt.selectedBefore) {
      return { ok: false, reason: "no-new-pane" };
    }
    const pane = host.terminal(key);
    if (!pane || pane.backend !== "tui") return { ok: false, reason: "no-new-pane" };
    try {
      await host.rpc("tui", "agent.start", tuiAgentStartParams({ kind: agent }, pane.id));
    } catch (error) {
      return { ok: false, reason: "agent-start-failed", message: words(error) };
    }
    const halted = attempt.halt();
    if (halted) return halted;
    return key;
  }
  let key: string | null;
  try {
    key = await host.createHcTerminal({
      ...(source.cwd?.trim() ? { cwd: source.cwd } : {}),
      line: launchArgv({ kind: agent })[0] ?? agent,
    });
  } catch (error) {
    return { ok: false, reason: "no-new-pane", message: words(error) };
  }
  const stopped = attempt.halt();
  if (stopped) return stopped;
  if (typeof key !== "string" || key === "" || attempt.keysBefore.has(key) || key === attempt.selectedBefore) {
    return { ok: false, reason: "no-new-pane" };
  }
  const pane = host.terminal(key);
  if (!pane || pane.backend !== "hc") return { ok: false, reason: "no-new-pane" };
  return key;
}

async function runPrompt(host: QuickRunHost, command: QuickCommand, input: QuickRunInput, signal: AbortSignal | undefined): Promise<QuickRunResult> {
  const agent = command.agent as QuickAgent;
  const attempt = new Attempt(host, signal);
  const opened = await openPane(host, command, input, agent, attempt);
  if (typeof opened !== "string") return opened;
  const ready = await attempt.waitForReady(opened, agent);
  if ("ok" in ready) return ready;
  const stopped = attempt.halt(opened);
  if (stopped) return stopped;
  // Looked at once more on the same turn as the send: a pane that stopped taking a prompt on the event that
  // said it takes one is not sent to.
  const again = attempt.inspect(opened, agent);
  if (!again || "ok" in again) return again ?? { ok: false, reason: "not-ready" };
  const target = again.terminal;
  const options = target.backend === "tui" ? { asAgentPrompt: true } : {};
  try {
    await host.sendPromptOrText(target, sentText(command), options);
  } catch (error) {
    return { ok: false, reason: "failed", message: words(error) };
  }
  return { ok: true, key: opened };
}

/**
 * Runs one saved row for the pane the composer shows. A shell command is typed into that pane; an agent
 * prompt opens a new pane next to it, starts the agent and sends when the agent says it is ready.
 * `signal` cancels a wait; a cancelled attempt never sends and is never resumed.
 */
export async function runQuickCommand(host: QuickRunHost, command: QuickCommand, input: QuickRunInput, signal?: AbortSignal): Promise<QuickRunResult> {
  const detail = refuse(host, command, input);
  if (detail) return { ok: false, reason: "refused", detail };
  if (signal?.aborted) return { ok: false, reason: "aborted" };
  return command.kind === "terminal-command" ? runShell(host, command, input, signal) : runPrompt(host, command, input, signal);
}
