// The Herdr this plugin talks to: its plugin id, a client over the `herdr` CLI, and where Herdr keeps this session's dirs.
/** The plugin's id in Herdr. */
export declare const ID: "dev.herdgate.agents";
/** A Herdr command that failed. `code` is Herdr's own api code, `timeout`, or `command_failed` — never the output, which can echo a brief. */
export declare class HerdrError extends Error {
  code: string;
  apiCode: string | null;
  constructor(args: string[], error: { stderr?: string; killed?: boolean });
}
export interface HerdrCli {
  /** The stdout of `herdr <args …>` run with `env`, within `timeout` ms. */
  text(args: string[], timeout?: number): Promise<string>;
  /** The `result` of a `--json` command; anything else is "unexpected response". */
  json<T extends Record<string, any> = Record<string, any>>(args: string[], timeout?: number): Promise<T>;
}
export declare function herdrCli(env: Record<string, string | undefined>): HerdrCli;
export interface HerdrClient extends HerdrCli {
  /** The session's snapshot; panes, agents and workspaces are each an array or it is "incomplete". */
  snapshot<T extends Record<string, any> = Record<string, any>>(): Promise<T>;
  /** One key per socket path: the session's state directory is keyed by it. */
  readonly key: string;
}
/** A client for the Herdr named by `HERDR_SOCKET_PATH` (an absolute path) in `env`; `HERDR_BIN_PATH` names the CLI. */
export declare function client(env: Record<string, string | undefined>): HerdrClient;
export interface HerdrContext { workspace?: string; pane?: string; terminal?: string; tab?: string; source?: string }
/** Where an invocation comes from: `panel` reads the HG_AGENTS_* variables, `action` the plugin context JSON. */
export declare function context(env: Record<string, string | undefined>, source: string): HerdrContext;
export interface InstalledPlugin { plugin_id: string; enabled: boolean; plugin_root?: string; actions?: { id: string }[]; [key: string]: any }
/** The installed, enabled Herdgate Agents plugin, of a build that has the `inbox-scan` action. */
export declare function installedAgents(herdr: HerdrClient): Promise<InstalledPlugin>;
/** The plugin's config directory and this session's state directory; `publish` writes the locator an ordinary pane reads. */
export declare function paths(herdr: HerdrClient, env: Record<string, string | undefined>, options?: { publish?: boolean }): Promise<{ config: string; state: string }>;
/** Terminal text without C0/C1 or bidi controls: no agent output, path or message may inject a control sequence. */
export declare function plain(value: unknown): string;
