// node test/perf/serve-build.mjs <build-dir>
//
// The perf lanes have to measure the build they were given, but `server/main.ts` serves `herdview/dist`
// — the checkout's own copy — no matter which `--outDir` a build was written to. This wrapper is the
// same bridge with the one difference that matters here: `dist` is the directory in argv.
//
//   const bridge = createBridge({ core, dist: <build>, vendor, scope, token, loopback, devOrigin, log })
//
// Options are read from the environment exactly as `server/main.ts:5-22` documents them, so a lane that
// spawns this file passes the same HERDVIEW_* variables it passes there. The one palatable difference:
// HERDVIEW_PORT defaults to 0 (an ephemeral port), because a lane must not collide with a bridge the
// operator already has on 7474. The port is printed in the same `listening on http://host:port` line the
// lanes already parse, so the caller needs no second protocol.
//
// Nothing here is product code: `server/bridge.ts` and `adapter/` are imported as they are, and this
// file never writes to the repo. Its only job is to serve the caller's build from a pid of its own.
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCore } from "../../adapter/index.ts";
import { createBridge } from "../../server/bridge.ts";

const build = process.argv[2] ? fileURLToPath(new URL(`file://${process.argv[2]}`)) : null;
// Test hook for `gate-mutants.mjs`: serve a *different* directory than the one the lane will hash, which
// is exactly the defect this wrapper exists to prevent. Never set by a real run.
const served = process.env["HV_SERVE_INSTEAD"] ? fileURLToPath(new URL(`file://${process.env["HV_SERVE_INSTEAD"]}`)) : build;
if (!build || !existsSync(join(build, "index.html"))) {
  console.error(`serve-build: needs a build directory containing index.html, got ${JSON.stringify(process.argv[2] ?? null)}`);
  process.exit(2);
}

const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
const env = process.env;
const host = env["HERDVIEW_HOST"] ?? "127.0.0.1";
// 0 (ephemeral) unless the caller asks otherwise: a lane must never fight the operator's port 7474.
const port = Number(env["HERDVIEW_PORT"] ?? 0);
const scope = env["HERDVIEW_SCOPE"] === "read" ? "read" : "act";
const token = env["HERDVIEW_TOKEN"] || null;
const backends = (env["HERDVIEW_BACKENDS"] ?? "hc,tui").split(",").filter((b) => b === "hc" || b === "tui");
const log = (line) => console.log(`herdview-server: ${line}`);

const loopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
if (!loopback && (token === null || scope !== "read")) {
  console.error("serve-build: binding outside loopback needs HERDVIEW_TOKEN and HERDVIEW_SCOPE=read");
  process.exit(1);
}

/** sha256 of a file's bytes, the identity the lane's raw.json records. */
const digestOf = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

const bridge = createBridge({ core: buildCore({ backends, log }), dist: served, vendor, scope, token, loopback, devOrigin: env["HERDVIEW_DEV_ORIGIN"], log });
bridge.server.listen(port, host, () => {
  const address = bridge.server.address();
  const boundPort = address && typeof address === "object" ? address.port : port;
  // The two facts a caller must be able to check: which directory is served, and the sha of the file
  // that directory will hand out for `/`. A "build" that was not the one measured is the bug this
  // wrapper exists to make impossible, so it is printed, not implied.
  log(`serving build ${served}`);
  log(`sha256 ${digestOf(join(served, "index.html"))} index.html`);
  log(`listening on http://${host === "::1" ? "[::1]" : host}:${boundPort}`);
  void bridge.status().then((hello) => {
    for (const b of hello.backends) log(`${b.backend}: ${b.online ? "online" : "offline"}${b.detail ? ` (${b.detail})` : ""}`);
  });
});

let closing = false;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    bridge.server.once("close", () => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
    bridge.close();
  });
}
