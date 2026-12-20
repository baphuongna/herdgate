/*
 * herdview_v2's local bridge: the adapter core behind a WebSocket at /ws, and Next (D9) beside it.
 *
 *   HERDVIEW_V2_HOST    bind address (default 127.0.0.1)
 *   HERDVIEW_V2_PORT    port (default 7475; herdview keeps 7474 and 7847)
 *   HERDVIEW_SCOPE      read | act (default act: this is the user's own machine)
 *   HERDVIEW_TOKEN      if set, the device's hello must carry it
 *   HERDVIEW_BACKENDS   comma list: hc,tui (default both; empty means neither)
 *   HERDVIEW_DEV_ORIGIN single trusted HTTP(S) origin for a dev client that bypasses the bridge's own origin
 *   HERDVIEW_V2_STATIC a static build's directory (the npm package's herdview_v2/out-pkg/): the pages are served
 *                      from it by server/static-app.ts and next is not loaded. `herdgate view` sets it from an install.
 *   --dev               next dev (Turbopack, HMR); no CSP (dev scripts are not hashable). Plain bridge only.
 *
 * Browser policy and the bind rule are v1's, unchanged: same-origin HTTP only; native clients still need
 * hello and any token; a non-loopback bind needs HERDVIEW_TOKEN and HERDVIEW_SCOPE=read.
 */
import { fileURLToPath } from "node:url";
import { buildCore } from "../adapter/index.ts";
import { createBridge } from "./bridge.ts";
import type { App } from "./app-policy.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const env = process.env;
const dev = process.argv.includes("--dev");
const host = env["HERDVIEW_V2_HOST"] ?? "127.0.0.1";
const port = Number(env["HERDVIEW_V2_PORT"] ?? 7475);
const staticDir = env["HERDVIEW_V2_STATIC"] ?? "";
const scope = env["HERDVIEW_SCOPE"] === "read" ? "read" : "act";
const token = env["HERDVIEW_TOKEN"] || null;
const backends = (env["HERDVIEW_BACKENDS"] ?? "hc,tui").split(",").filter((b): b is "hc" | "tui" => b === "hc" || b === "tui");
const log = (line: string): void => console.log(`herdview_v2-server: ${line}`);

const loopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
if (!loopback && (token === null || scope !== "read")) {
  console.error("herdview_v2-server: binding outside loopback needs HERDVIEW_TOKEN and HERDVIEW_SCOPE=read");
  process.exit(1);
}

if (staticDir && dev) {
  console.error("herdview_v2-server: --dev needs a checkout with herdview_v2/; a static build has no dev server");
  process.exit(1);
}

// One of the two is loaded, never both: the packaged build's server runs where there is no `next` to import.
const app: App = staticDir
  ? (await import("./static-app.ts")).createStaticApp({ webRoot: staticDir })
  : await (await import("./app-handler.ts")).createApp({ dir: root, dev, hostname: host, port });
const bridge = createBridge({
  core: buildCore({ backends, log }),
  handler: app.handler,
  scope,
  token,
  loopback,
  devOrigin: env["HERDVIEW_DEV_ORIGIN"],
  passUpgrades: dev,
  log,
});
// Next keeps this process alive after an uncaught error, so a port that is taken is said and ends the start.
bridge.server.once("error", (error: NodeJS.ErrnoException) => {
  console.error(`herdview_v2-server: cannot listen on ${host}:${port}: ${error.code ?? error.message}`);
  process.exit(1);
});
bridge.server.listen(port, host, () => {
  const address = bridge.server.address();
  const boundPort = address && typeof address === "object" ? address.port : port;
  log(`listening on http://${host === "::1" ? "[::1]" : host}:${boundPort}${dev ? " (dev)" : ""}`);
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
    void app.close();
  });
}
