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
 * On Windows the server is a named pipe: not resolved here yet.
 */

import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

type Env = Record<string, string | undefined>;

export interface DiscoverOptions {
  env?: Env;
  home?: string;
  /** `/run/user/<uid>` when that folder exists, else null */
  runtimeRoot?: string | null;
}

const firstExisting = (candidates: string[]): string | null => candidates.find((path) => existsSync(path)) ?? null;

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
  return firstExisting([
    ...(env["HERDR_SOCKET_PATH"] ? [env["HERDR_SOCKET_PATH"]] : []),
    ...(session ? [join(home, ".config", "herdr", "sessions", session, "herdr.sock")] : []),
    join(home, ".config", "herdr", "herdr.sock"),
  ]);
}
