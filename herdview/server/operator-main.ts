import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCore } from "../adapter/index.ts";
import { createOperator } from "./operator.ts";
import { readOperatorExpiry } from "./operator-window.ts";
import { deviceStoreFile, fileDeviceStore, viewStateDir } from "./device-store.ts";

const required = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is required`);
  return value;
};
const path = required("HERDVIEW_OPERATOR_PASSWORD_FILE");
const stat = statSync(path);
if (!stat.isFile() || stat.uid !== process.getuid?.() || (stat.mode & 0o077) !== 0 || stat.size > 97) {
  throw new Error("Operator password must be a private file owned by this user");
}
const dist = resolve(required("HERDVIEW_OPERATOR_DIST"));
if (!statSync(resolve(dist, "index.html")).isFile()) throw new Error("Build the terminal app first");
const port = Number(required("HERDVIEW_OPERATOR_PORT"));
if (!Number.isSafeInteger(port) || port < 1024 || port > 65535 || port === 7474) throw new Error("Use a separate loopback port");
const expiresAt = readOperatorExpiry(process.env);
const vendor = fileURLToPath(new URL("../vendor", import.meta.url));
// §14.O.3: pairings are remembered on this machine (the file `herdgate view` also uses); HERDVIEW_DEVICE_STORE=0 leaves them in each browser.
const devices = process.env.HERDVIEW_DEVICE_STORE === "0" ? null : fileDeviceStore(deviceStoreFile(viewStateDir()), (line) => console.log(line));
const operator = createOperator({ core: buildCore(), dist, vendor, origin: required("HERDVIEW_OPERATOR_ORIGIN"), password: readFileSync(path, "utf8").trim(), expiresAt, credentials: devices ?? undefined });
const stop = (): void => {
  clearTimeout(timer);
  setTimeout(() => process.exit(0), 1_500).unref();
  operator.close();
};
// A resident window ends when the unit stops it, not on a clock: no exit timer is armed.
const timer = expiresAt === null ? undefined : setTimeout(stop, Math.max(0, expiresAt - Date.now())).unref();
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
operator.server.listen(port, "127.0.0.1", () => console.log(`Herdview operator ready on 127.0.0.1:${port}; ${expiresAt === null ? "resident" : `expires ${new Date(expiresAt).toISOString()}`}${devices ? `; pairings remembered in ${devices.file}` : "; pairings stay in each browser"}`));
