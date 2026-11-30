/*
 * Herdview's local bridge: the adapter core behind a WebSocket at /ws and the built app beside it.
 *
 *   HERDVIEW_HOST       bind address (default 127.0.0.1)
 *   HERDVIEW_PORT       port (default 7474)
 *   HERDVIEW_SCOPE      read | act (default act: this is the user's own machine)
 *   HERDVIEW_TOKEN      if set, the device's hello must carry it
 *   HERDVIEW_BACKENDS   comma list: hc,tui (default both; empty means neither)
 *   HERDVIEW_DEV_ORIGIN single trusted HTTP(S) origin, e.g. http://localhost:5174
 *                       Only needed if a dev client bypasses the Vite /ws proxy (or that proxy
 *                       rewrites Host). Opt in only for a page trusted with the bridge's scope.
 *
 * The default browser policy is same-origin HTTP (including Vite's Host-preserving proxy).
 * Forwarded headers don't confer trust. Native clients without Origin still require hello and any
 * configured token. Non-loopback binds still require a token and read scope.
 */

import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCore } from "../adapter/index.ts";
import { createBridge } from "./bridge.ts";

const dist = fileURLToPath(new URL("../dist", import.meta.url));
const vendor = fileURLToPath(new URL("../vendor", import.meta.url));
const env = process.env;
const host = env["HERDVIEW_HOST"] ?? "127.0.0.1";
const port = Number(env["HERDVIEW_PORT"] ?? 7474);
const scope = env["HERDVIEW_SCOPE"] === "read" ? "read" : "act";
const token = env["HERDVIEW_TOKEN"] || null;
const backends = (env["HERDVIEW_BACKENDS"] ?? "hc,tui").split(",").filter((b): b is "hc" | "tui" => b === "hc" || b === "tui");
const log = (line: string): void => console.log(`herdview-server: ${line}`);

const loopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
if (!loopback && (token === null || scope !== "read")) {
  console.error("herdview-server: binding outside loopback needs HERDVIEW_TOKEN and HERDVIEW_SCOPE=read");
  process.exit(1);
}

const bridge = createBridge({ core: buildCore({ backends, log }), dist, vendor, scope, token, loopback, devOrigin: env["HERDVIEW_DEV_ORIGIN"], log });
bridge.server.listen(port, host, () => {
  const address = bridge.server.address();
  const boundPort = address && typeof address === "object" ? address.port : port;
  log(`listening on http://${host === "::1" ? "[::1]" : host}:${boundPort}${existsSync(join(dist, "index.html")) ? "" : " (no dist/: run npm run build for the app)"}`);
  void bridge.status().then((hello) => {
    for (const b of hello.backends) log(`${b.backend}: ${b.online ? "online" : "offline"}${b.detail ? ` (${b.detail})` : ""}`);
  });
});

let closing = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    bridge.server.once("close", () => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
    bridge.close();
  });
}
