import { accessSync, constants, lstatSync, mkdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validatePublicHost } from "./proxy.ts";

const PACKAGE = fileURLToPath(new URL("../../", import.meta.url));
const CHILD_ENV = ["PATH", "HOME", "TMPDIR", "LANG", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME",
  "XDG_CACHE_HOME", "XDG_RUNTIME_DIR", "XDG_DATA_DIRS", "XDG_CONFIG_DIRS", "HERDR_SOCKET"] as const;
export const PROXY_SECRET_FILE_ENV = "HERDGATE_PROXY_SECRET_FILE"; // Path only; never put the credential in a child environment.
/** The Ovis fork's local-only profile (docs/specs/2026-11-26-ovis-f3-f5-delivery.md F3 item 2): named here, in the child's
 *  environment, before any startup service or data discovery; never taken from the supervisor's own environment, a request
 *  header or the browser. The fork server refuses to start without it. */
export const FORK_MARKER = "ovis-local-only";
/** The Ovis fork's Usage vendor setting (docs/specs/2026-11-27-ovis-usage-vendors-lock.md): `on` puts exactly
 *  `HERDGATE_FORK_USAGE_VENDORS=1` into the child's environment, `off` (the default, and the only safe default) never
 *  does, so the fork server latches the Usage feature's vendor access locked and answers its routes 403. The value is
 *  the operator's alone: the passthrough list above never carries a `HERDGATE_FORK_*` name, so a stray
 *  `HERDGATE_FORK_USAGE_VENDORS=1` in this process's own environment changes nothing. */
export const USAGE_VENDORS_ENV = "HERDGATE_FRONTEND_USAGE_VENDORS";
export const USAGE_VENDORS_MARKER = "1";

export interface FrontendConfig {
  ovisDir: string;
  stateDir: string;
  ovisStateDir: string;
  bun: string;
  port: number;
  ovisPort: number;
  publicHost?: string;
  role: "watch" | "drive";
  localLogin: boolean;
  /** the operator's Usage vendor setting, latched into the child's environment at launch (USAGE_VENDORS_ENV) */
  usageVendors: "off" | "on";
  remoteRead?: string;
  remoteDrive?: boolean;
  childEnv: NodeJS.ProcessEnv;
}

export function frontendStateDir(env: NodeJS.ProcessEnv = process.env) {
  return resolve(env.HERDGATE_FRONTEND_STATE_DIR || join(env.XDG_STATE_HOME || join(env.HOME || homedir(), ".local", "state"), "herdgate", "frontend"));
}

export function loadFrontendConfig(env: NodeJS.ProcessEnv = process.env): FrontendConfig {
  function port(name: string, fallback: number) {
    const value = env[name];
    if (value === undefined) return fallback;
    if (!/^\d{1,5}$/.test(value) || Number(value) > 65535) throw new Error(`${name} must be a TCP port (0–65535)`);
    return Number(value);
  }
  const role = env.HERDGATE_FRONTEND_ROLE ?? "drive";
  if (role !== "drive" && role !== "watch") throw new Error("HERDGATE_FRONTEND_ROLE must be drive or watch");
  const localLogin = env.HERDGATE_FRONTEND_LOCAL_LOGIN ?? "0";
  if (localLogin !== "0" && localLogin !== "1") throw new Error("HERDGATE_FRONTEND_LOCAL_LOGIN must be 0 or 1");
  const usageVendors = env[USAGE_VENDORS_ENV] ?? "off";
  if (usageVendors !== "off" && usageVendors !== "on") throw new Error(`${USAGE_VENDORS_ENV} must be off or on`);
  const remoteRead = env.HERDGATE_FRONTEND_REMOTE_READ;
  if (remoteRead !== undefined && !/^[a-f0-9]{64}$/.test(remoteRead)) throw new Error("HERDGATE_FRONTEND_REMOTE_READ must pin one saved Herdr profile");
  const remoteDrive = env.HERDGATE_FRONTEND_REMOTE_DRIVE;
  if (remoteDrive !== undefined && (!remoteRead || remoteDrive !== remoteRead || role !== "drive")) {
    throw new Error("HERDGATE_FRONTEND_REMOTE_DRIVE must match the read grant and requires the drive role");
  }
  const proxyPort = port("HERDGATE_FRONTEND_PORT", 41280);
  const ovisPort = port("HERDGATE_FRONTEND_OVIS_PORT", 7391);
  if (proxyPort !== 0 && proxyPort === ovisPort) throw new Error("Herdgate frontend and Ovis need distinct ports");
  const stateDir = frontendStateDir(env);
  const ovisStateDir = join(stateDir, "ovis");
  const childEnv: NodeJS.ProcessEnv = Object.create(null);
  for (const key of CHILD_ENV) if (env[key] !== undefined) childEnv[key] = env[key];
  childEnv.HOME ||= homedir();
  Object.assign(childEnv, { HOST: "127.0.0.1", PORT: String(ovisPort), OVIS_STATE_DIR: ovisStateDir, OVIS_TELEMETRY: "off", DO_NOT_TRACK: "1", HERDGATE_FORK: FORK_MARKER });
  // the Usage vendor lock, latched by the fork server at boot: exactly the marker when on, never set when off
  if (usageVendors === "on") childEnv.HERDGATE_FORK_USAGE_VENDORS = USAGE_VENDORS_MARKER;
  if (env.HERDGATE_FRONTEND_REVISION !== undefined) childEnv.OVIS_REVISION = env.HERDGATE_FRONTEND_REVISION;
  return {
    ovisDir: resolve(env.HERDGATE_FRONTEND_OVIS_DIR || join(PACKAGE, "frontend", "ovis")), stateDir, ovisStateDir,
    bun: resolve(env.HERDGATE_FRONTEND_BUN || join(env.HOME || homedir(), ".cache", "herdgate-console-toolchain", "bun-bin", "bun")),
    port: proxyPort, ovisPort, role, localLogin: localLogin === "1", usageVendors, remoteRead, remoteDrive: remoteDrive !== undefined,
    publicHost: env.HERDGATE_FRONTEND_PUBLIC_HOST ? validatePublicHost(env.HERDGATE_FRONTEND_PUBLIC_HOST) : undefined, childEnv,
  };
}

export function preflightFrontend(config: FrontendConfig) {
  function available(path: string, mode: number) {
    try { accessSync(path, mode); return statSync(path).isFile(); } catch { return false; }
  }
  if (!available(join(config.ovisDir, "server/index.ts"), constants.R_OK)) {
    throw new Error("Ovis image is missing server/index.ts; set HERDGATE_FRONTEND_OVIS_DIR to the prepared Ovis image (npm packaging is F7)");
  }
  if (!available(join(config.ovisDir, "dist/index.html"), constants.R_OK)) {
    throw new Error("Ovis is missing dist/index.html; build it from the Ovis image with Bun: bun node_modules/vite/bin/vite.js build --configLoader runner");
  }
  if (!available(config.bun, constants.X_OK)) throw new Error("Bun is missing or not executable; set HERDGATE_FRONTEND_BUN to the pinned Bun executable");
}

export function privateStateDir(path: string, create = false) {
  if (process.getuid === undefined) throw new Error("Herdgate frontend requires a Unix control socket with owner-only permissions");
  if (create) mkdirSync(path, { recursive: true, mode: 0o700 });
  const entry = lstatSync(path);
  if (!entry.isDirectory() || entry.uid !== process.getuid() || (entry.mode & 0o7777) !== 0o700) {
    throw new Error("Frontend state directory must be owned by the current user and mode 0700");
  }
}
