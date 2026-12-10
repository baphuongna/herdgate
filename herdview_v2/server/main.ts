/*
 * herdview_v2's server: Next inside a plain Node HTTP server (D9 later grows this into the bridge).
 *
 *   HERDVIEW_V2_HOST  bind address (default 127.0.0.1)
 *   HERDVIEW_V2_PORT  port (default 7475; herdview keeps 7474 and 7847)
 *   --dev             next dev (Turbopack, HMR); the CSP is not sent (dev scripts are not hashable)
 */
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import next from "next";
import { cspFor } from "./csp.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const dev = process.argv.includes("--dev");
const host = process.env["HERDVIEW_V2_HOST"] ?? "127.0.0.1";
const port = Number(process.env["HERDVIEW_V2_PORT"] ?? 7475);
const log = (line: string): void => console.log(`herdview_v2-server: ${line}`);

function loadHashes(): Record<string, string[]> {
  const file = join(root, ".next", "csp-hashes.json");
  if (!existsSync(file)) {
    if (!dev) throw new Error("no .next/csp-hashes.json: run `npm run build` (its postbuild writes it)");
    return {};
  }
  return JSON.parse(readFileSync(file, "utf8")) as Record<string, string[]>;
}

const hashes = loadHashes();
const app = next({ dev, dir: root, hostname: host, port, turbopack: true });
const handle = app.getRequestHandler();
await app.prepare();

const server = createServer((req, res) => {
  const pathname = (req.url ?? "/").split("?")[0] ?? "/";
  const route = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  if (!dev) res.setHeader("content-security-policy", cspFor(hashes[route] ?? []));
  handle(req, res).catch((error: unknown) => {
    log(`request failed: ${error instanceof Error ? error.message : String(error)}`);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});

server.listen(port, host, () => log(`listening on http://${host}:${port}${dev ? " (dev)" : ""}`));

let closing = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
  });
}
