/*
 * `agent.cli` / `agent.cliLatest` (protocol/agent-cli.ts; learn-orca-paseo-4 ticket 06): the agent CLIs installed on
 * THIS machine and the latest version the npm registry publishes. Answered by the tui adapter itself — no Herdr
 * call, nothing on a remote machine, nothing that runs an updater.
 *
 * - `agent.cli` runs `<bin> --version` for claude, codex and pi in parallel (2 s each). A missing binary, a failed
 *   run or an output with no dotted version is `{ installed: null, missing: true }`.
 * - `agent.cliLatest` runs `npm view <pkg> version` for the three in parallel, 12 s each (all three concurrent, so
 *   the whole RPC stays under the browser's 15 s deadline). A daily slot per agent: the registry is asked only
 *   when the last attempt (success or failure) is 24 h old. A success stores `latest` and its `at`; a failure
 *   keeps the previous `latest` and `at` and records `lastAttemptAt` — so a dead registry is not hammered and the
 *   previous good version is still shown. Concurrent callers share one in-flight request. The cache lives in
 *   `<stateDir>/agent-cli.json` (0600, written temp-then-rename, `HERDGATE_AGENT_CLI_STATE` overrides the dir) and
 *   survives a restart; it is also held in process, so a failed write keeps today's slot and the previous good
 *   data. Logs carry a fixed reason and the agent only — never a child's stderr, a path or a package URL.
 *
 * Pure parsing and the version comparison live in protocol/agent-cli.ts; the runner, clock and state dir are
 * injectable for node:test.
 */
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, renameSync as moveFile, writeFileSync } from "node:fs";
import { homedir as homeDir } from "node:os";
import { join as joinPath, resolve as resolvePath } from "node:path";
import { promisify as nodePromisify } from "node:util";
import { AdapterError } from "./types.ts";
import {
  AGENT_CLI_METHOD, AGENT_CLI_LATEST_METHOD, AGENT_NAMES, AGENT_TABLE, versionOf,
  type AgentCliLatestReply, type AgentCliLatestRow, type AgentCliMethod, type AgentCliReply, type AgentCliRow, type AgentName,
} from "../src/lib/protocol/agent-cli.ts";

/** One agent's daily slot: 24 h between registry asks, counted from the last attempt (success or failure). */
export const AGENT_CLI_DAY_MS = 24 * 60 * 60 * 1000;
/** `--version` answers in well under a second; 2 s is a hung binary, not a slow one. */
export const AGENT_CLI_VERSION_TIMEOUT_MS = 2_000;
/** `npm view` needs a moment on a cold cache; 12 s once for all three parallel calls stays under the 15 s RPC deadline. */
export const AGENT_CLI_NPM_TIMEOUT_MS = 12_000;
const MAX_BUFFER = 64 * 1024;

export type CliRunner = (command: string, argv: readonly string[], limitMs: number) => Promise<string>;

export interface AgentCliOptions {
  /** Runs a command and resolves with its stdout; reject when it fails or times out. Default: `execFile`. */
  run?: CliRunner;
  now?: () => number;
  /** The directory that holds `agent-cli.json`. Default: `agentCliStateDir()`. */
  stateDir?: string;
  /** Used for `HERDGATE_AGENT_CLI_STATE` when `stateDir` is not given. */
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  home?: string;
  log?: (line: string) => void;
}

export interface AgentCli {
  call(method: AgentCliMethod, params?: unknown): Promise<unknown>;
  versions(): Promise<AgentCliReply>;
  latest(): Promise<AgentCliLatestReply>;
}

interface CacheRow {
  latest: string | null;
  at: number;
  lastAttemptAt: number;
}
type Cache = Partial<Record<AgentName, CacheRow>>;

/** `~/.local/state/herdgate/agent-cli` — the push store's rule one sibling deep; `HERDGATE_AGENT_CLI_STATE` overrides the dir. */
export function agentCliStateDir(env: NodeJS.ProcessEnv = process.env, platform = process.platform, home = homeDir()): string {
  const base = platform === "win32" ? env.LOCALAPPDATA || joinPath(home, "AppData", "Local")
    : platform === "darwin" ? joinPath(home, "Library", "Application Support")
    : env.XDG_STATE_HOME || joinPath(home, ".local", "state");
  return resolvePath(env.HERDGATE_AGENT_CLI_STATE || joinPath(base, "herdgate", "agent-cli"));
}

const execFileAsync = nodePromisify(execFile);
const defaultRun: CliRunner = async (command, argv, limitMs) => {
  const { stdout } = await execFileAsync(command, [...argv], {
    timeout: limitMs, maxBuffer: MAX_BUFFER, encoding: "utf8", windowsHide: true, killSignal: "SIGKILL",
  });
  return typeof stdout === "string" ? stdout : String(stdout ?? "");
};

/** A semver text through the door: what `parseSemver` would accept (and therefore what `versionOf` returns). */
const versionText = (raw: unknown): string | null => (typeof raw === "string" && versionOf(raw) === raw ? raw : null);
const timeNumber = (raw: unknown): number => (typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? raw : 0);
/** A JSON object box (not a list, not a primitive), or null. */
function asBox(maybe: unknown): Record<string, unknown> | null {
  if (maybe === undefined || maybe === null) return null;
  if (typeof maybe !== "object" || Array.isArray(maybe)) return null;
  return maybe as Record<string, unknown>;
}

/** The cache through the door: unknown keys and wrong shapes are dropped, never guessed. */
export function parseCache(raw: unknown): Cache {
  const box = asBox(raw);
  const agents = box === null ? null : asBox(box["agents"]);
  if (agents === null) return {};
  const cache: Cache = {};
  for (const agent of AGENT_NAMES) {
    const row = asBox(agents[agent]);
    if (row === null) continue;
    const latest = row["latest"] === null || row["latest"] === undefined ? null : versionText(row["latest"]);
    if (row["latest"] !== null && row["latest"] !== undefined && latest === null) continue;
    cache[agent] = { latest, at: timeNumber(row["at"]), lastAttemptAt: timeNumber(row["lastAttemptAt"]) };
  }
  return cache;
}

function readCacheFile(path: string): Cache {
  try {
    return parseCache(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    return {};
  }
}

/** Temp-then-rename, mode 0600 from the first byte: no reader ever sees a half-written cache. */
function writeCacheFile(path: string, cache: Cache): void {
  const body = JSON.stringify({ v: 1, agents: cache });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, body, { mode: 0o600 });
  moveFile(tmp, path);
}

export function createAgentCli(options: AgentCliOptions = {}): AgentCli {
  const run = options.run ?? defaultRun;
  const log = options.log ?? (() => {});
  const now = options.now ?? Date.now;
  const dir = options.stateDir ?? agentCliStateDir(options.env, options.platform, options.home);
  const file = joinPath(dir, "agent-cli.json");

  // One in-flight request per job; a second caller waits on the same promise.
  let versionsInflight: Promise<AgentCliReply> | null = null;
  let latestInflight: Promise<AgentCliLatestReply> | null = null;
  // The cache held in process once read: a failed write never forgets today's slot or the previous good version.
  let held: Cache | null = null;

  const readVersion = async (agent: AgentName): Promise<AgentCliRow> => {
    const spec = AGENT_TABLE[agent];
    try {
      const out = await run(spec.bin, ["--version"], AGENT_CLI_VERSION_TIMEOUT_MS);
      const version = versionOf(out);
      return version === null ? { agent, installed: null, missing: true } : { agent, installed: version, missing: false };
    } catch {
      return { agent, installed: null, missing: true };
    }
  };

  const versions = (): Promise<AgentCliReply> => {
    const running = versionsInflight;
    if (running !== null) return running;
    const pending = (async (): Promise<AgentCliReply> => {
      const rows = await Promise.all(AGENT_NAMES.map((agent) => readVersion(agent)));
      return { versions: rows, readAt: now() };
    })();
    versionsInflight = pending;
    return pending.finally(() => {
      if (versionsInflight === pending) versionsInflight = null;
    });
  };

  const readRegistry = async (agent: AgentName): Promise<string | null> => {
    const spec = AGENT_TABLE[agent];
    try {
      const out = await run("npm", ["view", spec.pkg, "version"], AGENT_CLI_NPM_TIMEOUT_MS);
      return versionOf(out);
    } catch {
      // Fixed words only: a child's stderr can carry paths and tokens, and the log is copied into reports.
      log(`agent.cliLatest: ${agent} registry lookup failed`);
      return null;
    }
  };

  const latest = (): Promise<AgentCliLatestReply> => {
    const running = latestInflight;
    if (running !== null) return running;
    const pending = (async (): Promise<AgentCliLatestReply> => {
      const at = now();
      const cache: Cache = held ?? readCacheFile(file);
      const due: AgentName[] = [];
      for (const agent of AGENT_NAMES) {
        const entry = cache[agent];
        if (entry === undefined || at - entry.lastAttemptAt >= AGENT_CLI_DAY_MS) due.push(agent);
      }
      let checked = false;
      if (due.length > 0) {
        checked = true;
        const measured = await Promise.all(due.map(async (agent) => [agent, await readRegistry(agent)] as const));
        for (const [agent, version] of measured) {
          const previous = cache[agent] ?? { latest: null, at: 0, lastAttemptAt: 0 };
          // A failure keeps the previous good version and its success time; only the daily slot moves.
          cache[agent] = version === null
            ? { latest: previous.latest, at: previous.at, lastAttemptAt: at }
            : { latest: version, at, lastAttemptAt: at };
        }
        // Hold in process first: the daily slot and the previous good data survive a persistence failure.
        held = cache;
        try {
          mkdirSync(dir, { recursive: true, mode: 0o700 });
          writeCacheFile(file, cache);
        } catch {
          log("agent.cliLatest: cache write failed");
        }
      }
      held = cache;
      const rows: AgentCliLatestRow[] = AGENT_NAMES.map((agent) => {
        const entry = cache[agent];
        return entry === undefined
          ? { agent, latest: null, at: 0, lastAttemptAt: 0 }
          : { agent, latest: entry.latest, at: entry.at, lastAttemptAt: entry.lastAttemptAt };
      });
      return { latest: rows, checked };
    })();
    latestInflight = pending;
    return pending.finally(() => {
      if (latestInflight === pending) latestInflight = null;
    });
  };

  return {
    versions,
    latest,
    async call(method) {
      if (method === AGENT_CLI_METHOD) return versions();
      if (method === AGENT_CLI_LATEST_METHOD) return latest();
      const asked = method as string;
      throw new AdapterError("unknown_method", `${asked} is not an agent-cli method`);
    },
  };
}
