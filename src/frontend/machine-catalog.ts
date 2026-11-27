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
}

function publicRows(stdout: string): SavedMachine[] {
  const raw: unknown = JSON.parse(stdout);
  if (!Array.isArray(raw) || raw.length > 1024) throw new Error("Invalid Herdr catalog");
  const ids = new Set<string>();
  return raw.map((row: unknown) => {
    if (!row || typeof row !== "object") throw new Error("Invalid Herdr catalog row");
    const { id, label, enabled } = row as Record<string, unknown>;
    if (typeof id !== "string" || !id || id.length > 256 || ids.has(id) || typeof label !== "string" || !label.trim()
      || label.length > 256 || /\p{Cc}/u.test(label) || typeof enabled !== "boolean") throw new Error("Invalid Herdr catalog row");
    ids.add(id);
    return { id: createHash("sha256").update(id).digest("hex"), label, enabled };
  });
}

/** One local, non-connecting CLI read at a time. No request input becomes an argument or affects the environment. */
export function createMachineCatalog(environment: NodeJS.ProcessEnv, signal: AbortSignal, now = () => performance.now()) {
  const { PATH, HOME, XDG_CONFIG_HOME, XDG_STATE_HOME, LANG } = environment;
  const env = { PATH, HOME, XDG_CONFIG_HOME, XDG_STATE_HOME, LANG };
  let cached: Promise<readonly SavedMachine[]> | undefined;
  let expires = 0;
  return (): Promise<readonly SavedMachine[]> => {
    if (cached && now() < expires) return cached;
    expires = Infinity;
    cached = run("herdr", ["machine", "list", "--json"], {
      env, signal, timeout: 2_500, killSignal: "SIGKILL", maxBuffer: 512 * 1024, encoding: "utf8",
    }).then(({ stdout }) => publicRows(stdout)).finally(() => { expires = now() + CACHE_MS; });
    return cached;
  };
}
