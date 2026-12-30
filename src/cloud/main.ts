// FROZEN after 0.24.17: reference only, excluded from local releases. See docs/frozen/STATUS.md.
/** Cloud CLI entry. Configure by environment (DEPLOY.md has the full story):
 *
 *   HERDGATE_PORT          listen port            (default 8787)
 *   HERDGATE_BIND          bind address           (default 127.0.0.1)
 *   HERDGATE_STATE         state JSON path        (default: none, in-memory)
 *   HERDGATE_ACCOUNT_TOKEN or HERDGATE_ACCOUNT_TOKEN_FILE (required; pick one)
 *   HERDGATE_ACCOUNT_NAME  display name           (default "owner")
 *   HERDGATE_PUBLIC_HOST   enforce this Host header (the cloudflared hostname)
 *   HERDGATE_PUBLIC_URL    shown in pairing URLs  (e.g. https://herd.example.com)
 *   HERDGATE_WEB_ROOT      the PWA directory      (default: src/web beside this file)
 *   HERDGATE_NO_WEB        "1" disables the PWA (API only)
 *   HERDGATE_NO_SSH       "1" disables both SSH listeners (TCP and WSS)
 *   HERDGATE_SSH_PORT      the SSH leg for phones (default 2222; 0 picks a free port)
 *   HERDGATE_SSH_BIND      its bind address       (default 127.0.0.1; 0.0.0.0 for LAN)
 *   HERDGATE_SSH_KEY       host key file          (default: beside the state file)
 *   HERDGATE_ENABLE_PUSH   "1" enables wake via supported HTTPS push providers (off by default)
 *   HERDGATE_NO_PUSH       "1" overrides that opt-in and disables push
 *   HERDGATE_SSH_HOST      the hostname phones dial for SSH (a DNS-only name)
 *   HERDGATE_SSH_PUBLIC_PORT optional port advertised for an external TCP edge
 *   HERDGATE_TRUSTED_PROXY  "1"/"0" forces trusted-proxy mode on or off (below). Unset: on when the gate
 *                          is bound to loopback AND a public URL/host says something terminates TLS in
 *                          front of it; off otherwise (a public bind can set its own header).
 *   HERDGATE_REAL_IP_HEADER  the trusted header name (default CF-Connecting-IP)
 *   HERDGATE_SSH_TUNNELS_PER_IP  per-client SSH-over-WSS cap (default 6)
 *   HERDGATE_SSH_TUNNELS_TOTAL   global SSH-over-WSS cap (default 64)
 *   HERDGATE_STALL_MS      how long a sink may make no progress while the gate holds bytes for it
 *                          before that one channel is closed `stalled` (default 30 s expressed in ms)
 *   HERDGATE_DEVICE_KEYS   "0" is the emergency off switch for device sign-in keys and pairing by
 *                          phone (G2): a hello by key or a proposal is a bad hello, key.* answers
 *                          `unsupported`, /v1/auth/challenge is 404 — passwords and tokens carry on.
 *                          Unset or anything else: on (the default).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { stallMsFromEnv } from "../protocol/index.ts";
import { startCloud } from "./gateway.ts";
import { generateVapidKeys, loadVapidKeys, type VapidKeys } from "./vapid.ts";

const env = process.env;
const token = accountToken();

function accountToken(): string {
  const direct = env.HERDGATE_ACCOUNT_TOKEN;
  const file = env.HERDGATE_ACCOUNT_TOKEN_FILE;
  if (direct !== undefined && file !== undefined) {
    console.error("herdgate: set only one of HERDGATE_ACCOUNT_TOKEN and HERDGATE_ACCOUNT_TOKEN_FILE");
    process.exit(2);
  }
  let value = direct;
  if (file !== undefined) {
    try { value = readFileSync(file, "utf8").trim(); }
    catch {
      console.error("herdgate: could not read HERDGATE_ACCOUNT_TOKEN_FILE");
      process.exit(2);
    }
  }
  if (!value) {
    console.error("herdgate: HERDGATE_ACCOUNT_TOKEN or a nonempty HERDGATE_ACCOUNT_TOKEN_FILE is required");
    process.exit(2);
  }
  return value;
}

/** Default web root, wherever this file runs from. The first that exists wins:
 *    src/cloud/            → ../web            a checkout (`npm start`)
 *    runtime/cloud/        → ../web            the Cloud archive (web copied beside it)
 *    dist/cloud-runtime/cloud/ → ../../../src/web   the npm package (web stays in src/web) */
const here = dirname(fileURLToPath(import.meta.url));
const defaultWebRoot = [join(here, "..", "web"), join(here, "..", "..", "..", "src", "web")].find((p) => existsSync(p));
const webRoot = env.HERDGATE_NO_WEB === "1" ? undefined : (env.HERDGATE_WEB_ROOT ?? defaultWebRoot);

// The one switch for the device sign-in keys (G2, gateway.ts `deviceKeys`): exactly "0" turns them
// off. Any other value is a typo waiting to be believed, so it is said out loud and leaves them on.
const deviceKeysOff = env.HERDGATE_DEVICE_KEYS === "0";
if (env.HERDGATE_DEVICE_KEYS !== undefined && !deviceKeysOff) {
  console.error(`herdgate: HERDGATE_DEVICE_KEYS=${JSON.stringify(env.HERDGATE_DEVICE_KEYS)} is not "0" — device sign-in keys stay ON`);
}
if (deviceKeysOff) {
  console.error("herdgate: device sign-in keys are OFF (HERDGATE_DEVICE_KEYS=0): sign-in by key and pairing by phone answer bad hello / unsupported; passwords and tokens carry on");
}

const sshPort = Number(env.HERDGATE_SSH_PORT ?? 2222);
const sshPublicPort = env.HERDGATE_SSH_PUBLIC_PORT === undefined ? undefined : Number(env.HERDGATE_SSH_PUBLIC_PORT);
if (sshPublicPort !== undefined && (!Number.isInteger(sshPublicPort) || sshPublicPort < 1 || sshPublicPort > 65535)) {
  console.error("herdgate: HERDGATE_SSH_PUBLIC_PORT must be a port from 1 to 65535");
  process.exit(2);
}
const sshKeyPath =
  env.HERDGATE_SSH_KEY ?? (env.HERDGATE_STATE ? join(dirname(env.HERDGATE_STATE), "ssh_host_ed25519.json") : undefined);

// Abuse-limit client addressing. Behind a same-host proxy (cloudflared) loopback
// connections already get per-connection budgets; trusted-proxy mode restores
// real per-client keys when the edge forwards one (e.g. CF-Connecting-IP).
//
// Which mode the gate runs in must not depend on somebody remembering a drop-in
// (G8/B4, 2026-12-22): a deployment behind cloudflared that forgot it had every
// strike, every tunnel cap and every mint budget switched off, silently, because
// behind a same-host proxy each connection gets its own key. So the default is
// derived: loopback bind + a public URL/host ⇒ something is terminating TLS in
// front of the gate and `CF-Connecting-IP` is the nearest thing to a client address
// there is. A public bind keeps the old default (off: a client would set its own
// header). The environment still wins, both ways.
const bindAddress = env.HERDGATE_BIND ?? "127.0.0.1";
const loopbackBind = bindAddress === "127.0.0.1" || bindAddress === "::1" || bindAddress === "::ffff:127.0.0.1" || bindAddress === "localhost";
const behindTunnel = loopbackBind && !!((env.HERDGATE_PUBLIC_URL ?? "").trim() || (env.HERDGATE_PUBLIC_HOST ?? "").trim());
const trustedProxyMode: "env" | "default" | "off" =
  env.HERDGATE_TRUSTED_PROXY === "1" ? "env"
  : env.HERDGATE_TRUSTED_PROXY === "0" ? "off"
  : behindTunnel ? "default" : "off";
const trustedProxy = trustedProxyMode !== "off";
const portOption = (name: string): number | undefined => {
  if (env[name] === undefined) return undefined;
  const value = Number(env[name]);
  if (!Number.isInteger(value) || value < 1 || value > 65_535) {
    console.error(`herdgate: ${name} must be a port from 1 to 65535`);
    process.exit(2);
  }
  return value;
};
const tunnelPerKey = portOption("HERDGATE_SSH_TUNNELS_PER_IP");
const tunnelTotal = portOption("HERDGATE_SSH_TUNNELS_TOTAL");

// Push wake (VAPID): keys live beside the state file so the public key browsers
// subscribed to never changes behind their backs. Off unless explicitly enabled.
let push: { keys: VapidKeys; sub: string } | null = null;
if (env.HERDGATE_ENABLE_PUSH === "1" && env.HERDGATE_NO_PUSH !== "1") {
  const vapidPath = env.HERDGATE_STATE ? join(dirname(env.HERDGATE_STATE), "vapid.json") : undefined;
  let keys: VapidKeys | undefined;
  if (vapidPath) {
    try {
      keys = loadVapidKeys(JSON.parse(readFileSync(vapidPath, "utf8")).jwk);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw new Error("herdgate: cannot load existing VAPID key; restore it from backup");
      keys = generateVapidKeys();
      mkdirSync(dirname(vapidPath), { recursive: true, mode: 0o700 });
      writeFileSync(vapidPath, JSON.stringify({ jwk: keys.privateJwk }), { mode: 0o600, flag: "wx" });
    }
  } else {
    keys = generateVapidKeys();
  }
  push = { keys, sub: env.HERDGATE_PUSH_SUB ?? "mailto:owner@herdgate.invalid" };
}

const cloud = await startCloud({
  bind: bindAddress,
  port: Number(env.HERDGATE_PORT ?? 8787),
  statePath: env.HERDGATE_STATE,
  expectedHost: env.HERDGATE_PUBLIC_HOST,
  publicUrl: env.HERDGATE_PUBLIC_URL ?? null,
  webRoot,
  ssh: env.HERDGATE_NO_SSH === "1" ? undefined : {
    port: sshPort,
    bind: env.HERDGATE_SSH_BIND ?? "127.0.0.1",
    keyPath: sshKeyPath,
  },
  push,
  sshHost: env.HERDGATE_SSH_HOST || undefined,
  sshPublicPort,
  trustedProxy,
  realIpHeader: env.HERDGATE_REAL_IP_HEADER || "CF-Connecting-IP",
  ...(deviceKeysOff ? { deviceKeys: false } : {}),
  ...(tunnelPerKey !== undefined || tunnelTotal !== undefined
    ? { sshTunnelLimits: { ...(tunnelPerKey !== undefined ? { perKey: tunnelPerKey } : {}), ...(tunnelTotal !== undefined ? { total: tunnelTotal } : {}) } }
    : {}),
  // The one environment variable that sizes a clock of the gate itself; every other tunable keeps its
  // default (`CLOUD_TUNABLES`, tunables.ts) unless a caller sets it.
  tunables: { stallMs: stallMsFromEnv(env) },
  accounts: [{ id: "a_owner", name: env.HERDGATE_ACCOUNT_NAME ?? "owner", token }],
  log: (l) => console.error(`herdgate: ${l}`),
});

if (env.HERDGATE_NO_SSH !== "1" && !cloud.ssh) {
  await cloud.close();
  console.error("herdgate: refusing to start without the configured SSH leg");
  process.exit(1);
}

console.error(`herdgate: listening on http://${bindAddress}:${cloud.port}`);
// Which mode the abuse limits are in, and why — the first thing to read when "the gate says blocked".
console.error(`herdgate: trusted proxy header: ${trustedProxy ? `${env.HERDGATE_REAL_IP_HEADER || "CF-Connecting-IP"} (${trustedProxyMode})` : "off"}`);
console.error(`herdgate: app on  ${env.HERDGATE_PUBLIC_URL ?? `http://${env.HERDGATE_BIND ?? "127.0.0.1"}:${cloud.port}`}/${webRoot ? "" : " (disabled)"}`);
console.error(`herdgate: pair a host:  curl -XPOST ${env.HERDGATE_PUBLIC_URL ?? `http://127.0.0.1:${cloud.port}`}/v1/agent/code -d '{"name":"my-mac"}'`);

const bye = (): void => {
  console.error("herdgate: shutting down");
  void cloud.close().then(() => process.exit(0));
};
process.on("SIGINT", bye);
process.on("SIGTERM", bye);
