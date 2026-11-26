#!/usr/bin/env node
// F3 runtime projection (docs/specs/2026-11-26-ovis-f3-f5-delivery.md F3 item 5): `relay/` and `site/` are not product or
// runtime imports — upstream tests alone import those fixtures. The proof: a copy of the image without either directory
// boots the fork's server, serves the shell, health and the retained routes; the pristine-lane unit comparison is the
// test baseline's own business (it keeps the directories). Any runtime dependency found is reported as a blocker.
//
//   node scripts/frontend/f3-projection.mjs      # writes experiments/ovis-fork/evidence/f3-projection.json
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fixtureHerdr, scope, until } from "./fixture-runtime.mjs";

const image = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR ?? fileURLToPath(new URL("../../frontend/ovis/", import.meta.url));
const bun = process.env.HERDGATE_FRONTEND_TEST_BUN ?? process.env.HERDGATE_FRONTEND_BUN ?? join(process.env.HOME ?? "/", ".cache", "herdgate-console-toolchain", "bun-bin", "bun");
const evidenceFile = new URL("../../experiments/ovis-fork/evidence/f3-projection.json", import.meta.url);
const EXCLUDED = ["relay", "site"];
const STATIC_ROOTS = ["server", "shared", "src"];

async function prove() {
  const run = scope(120_000);
  const out = { phase: "F3 runtime projection", at: new Date().toISOString(), abortAt: null, cleanup: false, verdict: null };
  let phase = "copy";
  try {
    herdr = await fixtureHerdr(run, { name: "f3proj" });
    const projection = join(run.root, "ovis-projection");
    mkdirSync(projection, { mode: 0o700 });
    // the image without relay/ and site/ (and without what a build, not the runtime, owns)
    cpSync(image, projection, { recursive: true, filter: (source) => {
      const relative = source.slice(image.length + 1);
      const first = relative.split("/")[0];
      return relative === "" || (!EXCLUDED.includes(first) && !["node_modules", "dist"].includes(first) && first !== ".git");
    } });
    for (const link of ["node_modules", "dist"]) if (existsSync(join(image, link))) symlinkSync(join(image, link), join(projection, link));
    for (const name of EXCLUDED) if (existsSync(join(projection, name))) throw new Error(`${name}/ survived the copy`);
    // static: no file under the runtime roots names either directory as an import
    const offenders = [];
    // the runtime roots alone (scripts/ holds upstream's QA and regression runs, which are test-only and may import site/):
    // a relative specifier is judged by where it lands, under the projection's own root
    const specifier = /(from|import)\s*\(?\s*["']([^"']+)["']/g;
    const roots = { relay: join(projection, "relay"), site: join(projection, "site") };
    for (const root of STATIC_ROOTS) (function walk(dir) {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (/\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)) {
          const text = readFileSync(path, "utf8");
          for (const match of text.matchAll(specifier)) {
            if (!match[2].startsWith(".")) continue;
            const target = resolve(dirname(path), match[2]);
            if (Object.values(roots).some((excluded) => target === excluded || target.startsWith(excluded + "/"))) offenders.push(`${path.slice(projection.length + 1)} -> ${match[2]}`);
          }
        }
      }
    })(join(projection, root));
    for (const root of STATIC_ROOTS) if (!existsSync(join(projection, root))) throw new Error(`${root}/ missing from the projection`);
    out.static = { excluded: EXCLUDED, runtimeRoots: STATIC_ROOTS, importsOfExcluded: offenders.sort() };
    phase = "boot";
    const seed = mkdtempSync(join(run.root, "state-"));
    for (const dir of ["home", "tmp", "state", "cache"]) mkdirSync(join(seed, dir), { mode: 0o700 });
    const { spawn } = await import("node:child_process");
    const output = [];
    const child = spawn(bun, ["--no-env-file", "server/index.ts"], { cwd: projection, stdio: ["ignore", "pipe", "pipe"],
      env: { PATH: "/usr/bin:/bin", HOME: join(seed, "home"), TMPDIR: join(seed, "tmp"), XDG_CACHE_HOME: join(seed, "cache"), OVIS_STATE_DIR: join(seed, "state"), HOST: "127.0.0.1", PORT: "0", OVIS_TELEMETRY: "off", DO_NOT_TRACK: "1", HERDR_SOCKET: herdr.socket, HERDGATE_FORK: "ovis-local-only" } });
    run.defer(async () => { if (child.exitCode === null) { child.kill("SIGKILL"); } });
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (chunk) => output.push(chunk));
    const port = await until(run, async () => { const found = /Ovis listening on http:\/\/127\.0\.0\.1:(\d+)/.exec(output.join("")); return found ? Number(found[1]) : false; }, 40_000);
    const get = (path) => fetch(`http://127.0.0.1:${port}${path}`, { headers: { "x-herdr-machine": "1" }, signal: AbortSignal.timeout(5000) }).then((r) => r.status, () => "error");
    const statuses = {};
    for (const path of ["/", "/api/health", "/api/machines", "/api/session", "/api/preferences", "/api/agent-catalog", "/api/herdr-ui", "/sw.js"]) statuses[path] = await get(path);
    const health = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(5000) }).then((r) => r.json(), () => null);
    child.kill("SIGTERM");
    const exited = await until(run, async () => child.exitCode !== null || child.signalCode !== null, 15_000).catch(() => null);
    if (exited === null) child.kill("SIGKILL");
    out.runtime = { listened: true, statuses, healthOk: health?.ok === true, herdrProtocol: health?.herdr?.protocol ?? null, exit: child.exitCode ?? child.signalCode ?? "killed" };
    out.verdict = offenders.length === 0 && statuses["/"] === 200 && statuses["/api/health"] === 200 && statuses["/sw.js"] === 200 && health?.ok === true && Number.isInteger(health?.herdr?.protocol) ? "passed" : "failed";
  } catch (error) {
    out.abortAt = phase;
    out.error = String(error.message ?? error).slice(0, 300);
    out.verdict = "aborted";
  }
  out.cleanup = await run.close();
  if (!out.cleanup) out.verdict = "failed";
  mkdirSync(new URL(".", evidenceFile), { recursive: true });
  writeFileSync(evidenceFile, JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify(out));
  if (out.verdict !== "passed") process.exitCode = 1;
}

let herdr;
if (process.env.HERDR_TEST_LIVE === "1") throw new Error("never run the proof against the operator's session");
await prove();
