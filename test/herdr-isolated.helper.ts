/**
 * One place that knows what an isolated Herdr server is: a home of its own, and none of the four variables a
 * pane inside Herdr inherits.
 *
 * 2026-12-20: an ad hoc probe retyped that list from a display cut at column 200 and lost the four. From a
 * pane in the owner's Herdr — where the agent itself runs, and `HERDR_SOCKET_PATH` names the live server —
 * every `herdr …` of that probe went to the live one: it created four workspaces in the live TUI, ran a
 * script in a pane, and its `herdr server stop` took the owner's TUI down, twice (docs/DEV-LOOP.md, C49).
 * So a harness builds its environment with `isolatedHerdrEnv` and stops its server through
 * `stopIsolatedHerdrServer`, which asks the status of the Herdr that same environment names and runs
 * nothing unless its socket lies inside the harness's own directory.
 */
import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

/** A Herdr's environment with a home of its own: the paths are strings, the four inherited names are unset. */
export interface HerdrEnv extends NodeJS.ProcessEnv {
  HOME: string;
  XDG_CONFIG_HOME: string;
  XDG_STATE_HOME: string;
  XDG_DATA_HOME: string;
  HERDR_CONFIG_PATH: string;
  HERDR_SOCKET_PATH: undefined;
  HERDR_CLIENT_SOCKET_PATH: undefined;
  HERDR_SESSION: undefined;
  HERDR_ENV: undefined;
}

/** What `herdr status server --json` says of the Herdr an environment names; null when it says nothing usable. */
export interface HerdrStatus {
  running: boolean;
  socket: string | null;
}

/**
 * The environment of a Herdr that is nobody's: `dir` is its home, and the variables naming somebody's server
 * are unset — last, so neither `base` nor `extra` can bring one back.
 */
export function isolatedHerdrEnv(dir: string, extra: NodeJS.ProcessEnv = {}, base: NodeJS.ProcessEnv = process.env): HerdrEnv {
  return {
    ...base,
    ...extra,
    HOME: dir,
    XDG_CONFIG_HOME: join(dir, "config"),
    XDG_STATE_HOME: join(dir, "state"),
    XDG_DATA_HOME: join(dir, "data"),
    HERDR_CONFIG_PATH: join(dir, "config", "herdr", "config.toml"),
    HERDR_SOCKET_PATH: undefined,
    HERDR_CLIENT_SOCKET_PATH: undefined,
    HERDR_SESSION: undefined,
    HERDR_ENV: undefined,
  };
}

/** The status of the Herdr `env` names, asked with `env` itself; null when it cannot be read. */
export async function herdrStatus(bin: string, env: HerdrEnv, cwd: string): Promise<HerdrStatus | null> {
  try {
    const { stdout } = await run(bin, ["status", "server", "--json"], { env, cwd, timeout: 10_000 });
    const parsed = JSON.parse(stdout) as { running?: unknown; socket?: unknown };
    return { running: parsed.running === true, socket: typeof parsed.socket === "string" && parsed.socket ? parsed.socket : null };
  } catch {
    return null;
  }
}

/** True only for a socket inside `dir`: the proof that a call made with `env` cannot reach anybody's live server. */
export function herdrIsInside(dir: string, socket: string | null): boolean {
  const root = dir.endsWith("/") ? dir : `${dir}/`;
  return typeof socket === "string" && socket.startsWith(root);
}

/**
 * `herdr server stop` for the server that lives in `dir`, and for no other. Never throws: a harness's
 * `finally` calls it. Returns whether the stop was run.
 */
export async function stopIsolatedHerdrServer(bin: string, env: HerdrEnv, dir: string): Promise<boolean> {
  const status = await herdrStatus(bin, env, dir);
  if (!status || !herdrIsInside(dir, status.socket)) return false;
  try {
    await run(bin, ["server", "stop"], { env, cwd: dir, timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
}
