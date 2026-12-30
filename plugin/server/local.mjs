// Shared by the local CLI, quota and wake hooks. No publisher or SSH imports.
import { readFileSync } from "node:fs";
import { accessSync, constants, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
function executable(bin) {
  try {
    if (!isAbsolute(bin) || /[\r\n\0]/.test(bin) || !statSync(bin).isFile()) return false;
    accessSync(bin, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function resolveHerdr(env = process.env) {
  const explicit = env.HERDGATE_HERDR_BIN?.trim();
  if (explicit) return executable(explicit) ? explicit : null;
  if (process.platform === "win32") {
    const bin = env.HERDR_BIN_PATH?.trim();
    return bin && executable(bin) ? bin : null;
  }
  return [env.HERDR_BIN_PATH ?? "", join(homedir(), ".local/bin/herdr"), "/usr/local/bin/herdr", "/usr/bin/herdr"].find(executable) ?? null;
}

export function herdrChildEnv(env = process.env, extra = {}) {
  const publisherEnv = /^(?:HERDGATE_|HERDR_PLUGIN_|HERDR_(?:ENV|PANE_ID|TAB_ID|WORKSPACE_ID|BIN_PATH)$)/i;
  const inherited = Object.entries(env).filter(([name]) => !publisherEnv.test(name));
  return { ...Object.fromEntries(inherited), ...extra };
}

export function pkgVersion() {
  try {
    const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
    return typeof pkg.version === "string" && pkg.version.length <= 32 ? pkg.version : "unknown";
  } catch {
    return "unknown";
  }
}
