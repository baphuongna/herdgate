import type { Status, Terminal, TerminalMeta } from "../../src/lib/model.ts";
import type { QuickCommand } from "../../src/lib/protocol/quick-commands.ts";
import type { QuickRunHost, QuickRunInput } from "../../src/ui/quick/quick-run.ts";

/*
 * A host for the Quick row's tests: the runner's port with a scriptable inventory, a record of every
 * call, and `seal()` to prove that nothing reads the host after an attempt ended.
 */
export const pane = (key: string, state: Status["state"], extra: Partial<Terminal> = {}): Terminal => {
  const [backend, id] = key.split(":") as ["tui" | "hc", string];
  return { key, backend, id, label: key, status: { state }, attachable: false, ...extra };
};
export const shell: QuickCommand = { id: "quick-1", label: "tests", kind: "terminal-command", text: "npm test", appendEnter: true, hostId: "local" };
export const prompt: QuickCommand = { id: "quick-2", label: "review", kind: "agent-prompt", text: "summarize the change", appendEnter: true, agent: "pi", hostId: "local" };
export const current: Terminal = pane("tui:p1", "idle", { cwd: "/repo", workspaceId: "w1" });
export const fresh = (command: QuickCommand, terminal: Terminal | null = current): QuickRunInput => ({ terminal, workspaceId: "w1" });
/** One macrotask: every promise step of the runner has run, so a prompt is now waiting or done. */
export function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(done);
  });
}

export type Sent = { key: string; text: string; options: { asAgentPrompt?: boolean; submit?: boolean } };
export type Call = { backend: "tui" | "hc"; method: string; params: Record<string, unknown> | undefined };

export class FakeHost implements QuickRunHost {
  id = "local";
  kind: "local" | "cloud" = "local";
  status = "online";
  scope = "act";
  #canAct = true;
  get canAct(): boolean { this.#check(); return this.#canAct; }
  set canAct(value: boolean) { this.#canAct = value; }
  selected: string | null = "tui:p1";
  terminals: Terminal[] = [current];
  metas: Record<string, TerminalMeta> = {};
  readonly sent: Sent[] = [];
  readonly rpcs: Call[] = [];
  readonly creates: { workspaceId?: string; label?: string; cwd?: string | undefined; line?: string }[] = [];
  /** `null`: the create answered nothing; `stale`: it named the pane that was selected before. */
  createAnswer: "new" | "stale" | null = "new";
  startError: Error | null = null;
  sendError: Error | null = null;
  refreshCalls = 0;
  /** Reads attempted after `seal()`: a runner that touches its host after the attempt ended leaves a count here. */
  lateReads = 0;
  /** The real session tells its listeners after every refresh, each with a new state object. */
  refreshNotifies = false;
  #held: (() => void) | null = null;
  #sealed = false;
  #listeners: (() => void)[] = [];
  #next = 9;

  /** From now on every read throws, so a runner that still polls its host after the attempt ended fails the test. */
  seal(): void { this.#sealed = true; }
  #check(): void {
    if (this.#sealed) {
      this.lateReads += 1;
      throw new Error("the runner read the host after the attempt ended");
    }
  }
  /** From now on every refresh answers only when `releaseRefresh()` says so: a bridge that is slow. */
  holdRefresh(): void { this.#held = () => {}; }
  releaseRefresh(): void {
    const release = this.#held;
    this.#held = null;
    release?.();
  }
  get state(): QuickRunHost["state"] {
    this.#check();
    return { status: this.status, hello: { scope: this.scope }, terminals: this.terminals, selected: this.selected };
  }
  get listenerCount(): number { return this.#listeners.length; }
  listen(listener: () => void): () => void {
    this.#check();
    const list = this.#listeners;
    list.push(listener);
    return () => {
      const at = list.indexOf(listener);
      if (at >= 0) list.splice(at, 1);
    };
  }
  /** `after` runs on the same event, once every listener has returned: what else that event starts. */
  emit(after?: () => void): void {
    this.#listeners.slice().forEach((listener) => listener());
    after?.();
  }
  terminal(key: string | null): Terminal | null { this.#check(); return key ? this.terminals.find((item) => item.key === key) ?? null : null; }
  meta(key: string | null): TerminalMeta | undefined { this.#check(); return key ? this.metas[key] : undefined; }
  async refresh(): Promise<void> {
    this.#check();
    this.refreshCalls += 1;
    // Bounded: a wait that feeds itself refreshes fails the next count, not on a hang (15 s of looks is 15).
    if (this.refreshCalls > 200) throw new Error(`a wait asked for ${this.refreshCalls} refreshes`);
    // Bounded, so a runner that answers every notification with another refresh fails on the count, not on a hang.
    if (this.#held) await new Promise<void>((done) => { this.#held = done; });
    if (this.refreshNotifies && this.refreshCalls <= 50) {
      await Promise.resolve();
      this.#listeners.slice().forEach((listener) => listener());
    }
  }
  async rpc(backend: "tui" | "hc", method: string, params?: object): Promise<unknown> {
    this.rpcs.push({ backend, method, params: params as Record<string, unknown> | undefined });
    if (method === "agent.start" && this.startError) throw this.startError;
    return {};
  }
  async sendPromptOrText(terminal: Terminal, text: string, options: { asAgentPrompt?: boolean; submit?: boolean } = {}): Promise<void> {
    this.sent.push({ key: terminal.key, text, options });
    if (this.sendError) throw this.sendError;
  }
  async createTuiTab(workspaceId: string, label: string, cwd?: string): Promise<string | null> {
    this.creates.push({ workspaceId, label, cwd });
    if (this.createAnswer === null) return null;
    if (this.createAnswer === "stale") return "tui:p1";
    const key = `tui:p${this.#next++}`;
    this.terminals.push(pane(key, "working", { workspaceId, ...(cwd ? { cwd } : {}) }));
    this.selected = key;
    return key;
  }
  async createHcTerminal(options: { name?: string; cwd?: string; line?: string } = {}): Promise<string | null> {
    this.creates.push({ line: options.line, cwd: options.cwd });
    if (this.createAnswer === null) return null;
    const key = `hc:t${this.#next++}`;
    this.terminals.push(pane(key, "working", options.cwd ? { cwd: options.cwd } : {}));
    this.selected = key;
    return key;
  }
  /** The pane names the agent and sits idle; on Herdr it also says it takes interactive input. */
  ready(key: string, agent: string, interactive = true): void {
    this.metas[key] = { key, agentName: agent, ...(interactive ? { interactiveReady: true } : {}) };
    const target = this.terminal(key);
    if (target) target.status = { state: "idle" };
  }
}
