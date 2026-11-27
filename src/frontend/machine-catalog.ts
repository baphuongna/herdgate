import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";

export const SAVED_MACHINE_CATALOG_PATH = "/api/herdgate/machine-catalog";
const CACHE_MS = 5_000;
const run = promisify(execFile);

export interface SavedMachine {
  id: string;
  label: string;
  enabled: boolean;
  remote_read?: true;
}

interface Profile { id: string; label: string; enabled: boolean; target?: string; session?: string }

function profiles(stdout: string): Profile[] {
  const raw: unknown = JSON.parse(stdout);
  if (!Array.isArray(raw) || raw.length > 1024) throw new Error("Invalid Herdr catalog");
  const ids = new Set<string>();
  return raw.map((row: unknown) => {
    if (!row || typeof row !== "object") throw new Error("Invalid Herdr catalog row");
    const { id, label, enabled, target, session } = row as Record<string, unknown>;
    if (typeof id !== "string" || !id || id.length > 256 || ids.has(id) || typeof label !== "string" || !label.trim()
      || label.length > 256 || /\p{Cc}/u.test(label) || typeof enabled !== "boolean") throw new Error("Invalid Herdr catalog row");
    ids.add(id);
    return { id, label, target: typeof target === "string" ? target : undefined,
      session: typeof session === "string" ? session : undefined, enabled };
  });
}

const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export function createMachineCatalog(environment: NodeJS.ProcessEnv, signal: AbortSignal, now = () => performance.now(), grant?: string) {
  const { PATH, HOME, XDG_CONFIG_HOME, XDG_STATE_HOME, LANG } = environment;
  const env = { PATH, HOME, XDG_CONFIG_HOME, XDG_STATE_HOME, LANG };
  let cached: Promise<readonly SavedMachine[]> | undefined;
  let expires = 0;
  const read = async (cancel = signal) => {
    const { stdout } = await run("herdr", ["machine", "list", "--json"], {
      env, signal: cancel, timeout: 2_500, killSignal: "SIGKILL", maxBuffer: 512 * 1024, encoding: "utf8",
    });
    return profiles(stdout);
  };
  const approved = ({ id, target, session, enabled }: Profile) => grant !== undefined && enabled && /^[a-f0-9]{32}$/.test(id) &&
    !!target && !!session && digest(JSON.stringify([id, target, session])) === grant;
  // Listing is passive. Remote grants use a separate fresh read even if this cache is warm.
  const list = (): Promise<readonly SavedMachine[]> => {
    if (cached && now() < expires) return cached;
    expires = Infinity;
    cached = read().then(rows => rows.map(row => ({ id: digest(row.id), label: row.label, enabled: row.enabled,
      ...(approved(row) ? { remote_read: true as const } : {}) }))).finally(() => { expires = now() + CACHE_MS; });
    return cached;
  };
  return Object.assign(list, { env, async resolveRemote(id: string, cancel: AbortSignal) {
    if (!grant || !/^[a-f0-9]{64}$/.test(id)) return undefined;
    const row = (await read(cancel)).find(row => digest(row.id) === id && approved(row));
    return row && { id: row.id, label: row.label, target: row.target!, session: row.session!, enabled: row.enabled };
  } });
}
