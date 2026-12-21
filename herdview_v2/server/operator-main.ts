import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCore } from "../adapter/index.ts";
import { serveApp } from "./served-app.ts";
import { createOperator } from "./operator.ts";
import { readOperatorExpiry } from "./operator-window.ts";
import { deviceStoreFile, fileDeviceStore, viewStateDir } from "./device-store.ts";

const required = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is required`);
  return value;
};
// D9 / user story 29: the operator serves a production build only - Next's, or the package's static pages where
// HERDVIEW_V2_STATIC names them - never the dev server.
if (process.argv.includes("--dev") || process.env.HERDVIEW_OPERATOR_DEV !== undefined) throw new Error("The operator serves the production build only; it refuses dev mode");
const path = required("HERDVIEW_OPERATOR_PASSWORD_FILE");
const stat = statSync(path);
if (!stat.isFile() || stat.uid !== process.getuid?.() || (stat.mode & 0o077) !== 0 || stat.size > 97) {
  throw new Error("Operator password must be a private file owned by this user");
}
const dir = resolve(process.env.HERDVIEW_OPERATOR_DIR ?? fileURLToPath(new URL("../", import.meta.url)));
if (!process.env.HERDVIEW_V2_STATIC && !statSync(resolve(dir, ".next", "BUILD_ID"), { throwIfNoEntry: false })?.isFile()) throw new Error("Build the terminal app first (`npm run build`)");
const port = Number(required("HERDVIEW_OPERATOR_PORT"));
if (!Number.isSafeInteger(port) || port < 1024 || port > 65535 || port === 7474 || port === 7475) throw new Error("Use a separate loopback port");
const expiresAt = readOperatorExpiry(process.env);
const app = await serveApp({ env: process.env, root: dir, dev: false, hostname: "127.0.0.1", port });
// §14.O.3: pairings are remembered on this machine (the file the loopback bridge also uses); HERDVIEW_DEVICE_STORE=0 leaves them in each browser.
const devices = process.env.HERDVIEW_DEVICE_STORE === "0" ? null : fileDeviceStore(deviceStoreFile(viewStateDir()), (line) => console.log(line));
const operator = createOperator({ core: buildCore(), handler: app.handler, origin: required("HERDVIEW_OPERATOR_ORIGIN"), password: readFileSync(path, "utf8").trim(), expiresAt, credentials: devices ?? undefined });
const stop = (): void => {
  clearTimeout(timer);
  setTimeout(() => process.exit(0), 1_500).unref();
  operator.close();
  void app.close();
};
// A resident window ends when the unit stops it, not on a clock: no exit timer is armed.
const timer = expiresAt === null ? undefined : setTimeout(stop, Math.max(0, expiresAt - Date.now())).unref();
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
operator.server.listen(port, "127.0.0.1", () => console.log(`Herdview operator ready on 127.0.0.1:${port}; ${expiresAt === null ? "resident" : `expires ${new Date(expiresAt).toISOString()}`}${devices ? `; pairings remembered in ${devices.file}` : "; pairings stay in each browser"}`));
