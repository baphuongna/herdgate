/**
 * Where the two backends listen, as each of them works it out, so this side guesses no path.
 *
 * herdr-core (`hc`): `HC_SOCKET`, else `socket` in its config.toml, else `<session>.sock` under
 * herdr-core in the runtime dir (XDG_RUNTIME_DIR, else /run/user/<uid>), else beside the state in
 * `$XDG_STATE_HOME/herdr-core/<session>/` (macOS). The session is `HC_SESSION`, else `default`.
 * (The same order frontend/ovis/server/herdr-core/core-socket.ts reads.)
 *
 * Herdr TUI server: `HERDR_SOCKET_PATH`, else `~/.config/herdr/sessions/<HERDR_SESSION>/herdr.sock`
 * for a named session, else `~/.config/herdr/herdr.sock` (herdr 0.9.5, "Socket API": Socket paths).
 *
 * Windows (observed on herdr-core 0.1.21 and Herdr 0.9.x):
 *   - hc listens on the named pipe `\\.\pipe\herdr-core-<user>-<session>.sock`. Node's `existsSync`
 *     cannot see a pipe (stat answers EBUSY), so pipes are found by listing `\\.\pipe\`.
 *   - Herdr's socket file lives under `%APPDATA%\herdr\` instead of `~/.config/herdr/`, and is only a
 *     marker: Herdr listens on the named pipe `\\.\pipe\<that file's full path>`. The same goes for the
 *     client socket Herdr names `<socket>-client.sock` beside it (`socketListed`).
 */

import { accessSync, constants, existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join, posix, win32 } from "node:path";

type Env = Record<string, string | undefined>;

export interface DiscoverOptions {
  env?: Env;
  home?: string;
  /** `/run/user/<uid>` when that folder exists, else null */
  runtimeRoot?: string | null;
  /** Defaults to `process.platform`; tests pass "win32" to exercise the Windows paths anywhere. */
  platform?: NodeJS.Platform;
  /** Windows: the names under `\\.\pipe\` (injected by tests; listed live otherwise). */
  pipes?: () => readonly string[];
  /** Windows: the account name in hc's pipe name; defaults to the OS user. */
  user?: string;
}

/** `\\.\pipe\` — the Windows named-pipe namespace. */
const PIPE_ROOT = "\\\\.\\pipe\\";

function livePipes(): readonly string[] {
  try {
    return readdirSync(PIPE_ROOT);
  } catch {
    // Not Windows, or the pipe namespace is not listable here: no pipe can be found.
    return [];
  }
}

function osUser(): string {
  try {
    return userInfo().username;
  } catch {
    return "";
  }
}

/** The pipe path when `name` is a live pipe, else null. */
function pipeIfListed(name: string, options: DiscoverOptions): string | null {
  const names = (options.pipes ?? livePipes)();
  return names.includes(name) ? `${PIPE_ROOT}${name}` : null;
}

const firstExisting = (candidates: string[]): string | null => candidates.find((path) => existsSync(path)) ?? null;

/** The pipe a Windows socket path denotes: a pipe path keeps only its name; any other path is the name. */
const pipeName = (path: string): string => path.startsWith(PIPE_ROOT) ? path.slice(PIPE_ROOT.length) : path;

/**
 * Whether a Herdr socket is live at `path`. A Unix socket is a file of that kind. On Windows Herdr
 * writes only a marker file and listens on `\\.\pipe\<that file's full path>`, so there the pipe is
 * looked up by name (pipe names ignore case), whichever form the path takes.
 */
export function socketListed(path: string, options: DiscoverOptions = {}): boolean {
  if ((options.platform ?? process.platform) !== "win32") return statSync(path).isSocket();
  const name = pipeName(path).toLowerCase();
  return (options.pipes ?? livePipes)().some((listed) => listed.toLowerCase() === name);
}

/**
 * Where Herdr's client socket listens: `<socket>-client.sock` beside the API socket (herdr 0.9.5,
 * `derive_client_socket_from_api_socket`), read with the platform's own path rules.
 */
export function clientSocketPath(socket: string, platform: NodeJS.Platform = process.platform): string {
  const { basename, dirname, join } = platform === "win32" ? win32 : posix;
  return join(dirname(socket), `${basename(socket, ".sock")}-client.sock`);
}

/**
 * The socket Herdr's own client is told about (`HERDR_SOCKET_PATH`). Herdr maps a Windows marker file
 * to its pipe itself, so a pipe path this side connected to is given back as the file it came from.
 */
export function herdrSocketPath(path: string, platform: NodeJS.Platform = process.platform): string {
  return platform === "win32" ? pipeName(path) : path;
}

function defaultRuntimeRoot(): string | null {
  const uid = process.getuid?.();
  if (uid === undefined) return null;
  const dir = `/run/user/${uid}`;
  try {
    return statSync(dir).isDirectory() ? dir : null;
  } catch {
    return null;
  }
}

export function hcSocketPath(options: DiscoverOptions = {}): string | null {
  const env = options.env ?? process.env;
  const home = options.home ?? homedir();
  const session = env["HC_SESSION"] || "default";
  const fromConfig = (): string | null => {
    const file = join(home, ".config", "herdr-core", "config.toml");
    if (!existsSync(file)) return null;
    const match = /^\s*socket\s*=\s*"([^"]+)"/m.exec(readFileSync(file, "utf8"));
    return match?.[1] ?? null;
  };
  const runtime = env["XDG_RUNTIME_DIR"] ?? (options.runtimeRoot !== undefined ? options.runtimeRoot : defaultRuntimeRoot());
  const configured = fromConfig();
  if ((options.platform ?? process.platform) === "win32") {
    // An explicit HC_SOCKET still wins; a pipe it names is checked by listing, like the default one.
    const explicit = env["HC_SOCKET"];
    if (explicit?.startsWith(PIPE_ROOT) && pipeIfListed(explicit.slice(PIPE_ROOT.length), options)) return explicit;
    if (!explicit || !existsSync(explicit)) {
      const pipe = pipeIfListed(`herdr-core-${options.user ?? osUser()}-${session}.sock`, options);
      if (pipe) return pipe;
    }
  }
  return firstExisting([
    ...(env["HC_SOCKET"] ? [env["HC_SOCKET"]] : []),
    ...(runtime ? [join(runtime, "herdr-core", `${session}.sock`)] : []),
    join(env["XDG_STATE_HOME"] ?? join(home, ".local", "state"), "herdr-core", session, `${session}.sock`),
    ...(configured ? [configured] : []),
  ]);
}

export function tuiSocketPath(options: DiscoverOptions = {}): string | null {
  const env = options.env ?? process.env;
  const home = options.home ?? homedir();
  const session = env["HERDR_SESSION"];
  const isWindows = (options.platform ?? process.platform) === "win32";
  const appData = isWindows ? env["APPDATA"] : undefined;
  const found = firstExisting([
    ...(env["HERDR_SOCKET_PATH"] ? [env["HERDR_SOCKET_PATH"]] : []),
    ...(appData && session ? [join(appData, "herdr", "sessions", session, "herdr.sock")] : []),
    ...(appData ? [join(appData, "herdr", "herdr.sock")] : []),
    ...(session ? [join(home, ".config", "herdr", "sessions", session, "herdr.sock")] : []),
    join(home, ".config", "herdr", "herdr.sock"),
  ]);
  if (!found || !isWindows) return found;
  // On Windows the file is only a marker (`<pid>:<nonce>`); Herdr listens on a named pipe whose name
  // is the file's full path, so a client connects to `\\.\pipe\<path>`.
  return pipeIfListed(found, options) ? `${PIPE_ROOT}${found}` : found;
}

/**
 * The Herdr CLI for read-only lookups (plugin list, machine list): not the opt-in native terminal control,
 * which stays the host's explicit choice (`terminalBin`). An explicit variable wins; else PATH; else Herdr's own
 * install location, `~/.local/bin/herdr`. That last step matters under systemd, whose PATH leaves it out: without
 * it the teams, subagents and machines lookups all failed as "Herdr did not list its plugins" (2026-12-16).
 */
export function herdrCliPath(options: { env?: Env; home?: string; platform?: NodeJS.Platform; runnable?: (file: string) => boolean } = {}): string | null {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const runnable = options.runnable ?? ((file: string) => {
    try { accessSync(file, constants.X_OK); return statSync(file).isFile(); } catch { return false; }
  });
  const explicit = env["HERDVIEW_HERDR_BIN"] || env["HERDGATE_HERDR_BIN"] || env["HERDR_BIN_PATH"];
  if (explicit) return runnable(explicit) ? explicit : null;
  const path = platform === "win32" ? win32 : posix;
  const name = platform === "win32" ? "herdr.exe" : "herdr";
  const onPath = (env["PATH"] ?? "").split(path.delimiter).filter(Boolean).map((dir) => path.join(dir, name));
  const home = options.home ?? homedir();
  const installed = platform === "win32" ? [] : [posix.join(home, ".local", "bin", name)];
  return [...onPath, ...installed].find(runnable) ?? null;
}
