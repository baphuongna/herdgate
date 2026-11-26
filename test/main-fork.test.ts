import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

// F3 (docs/specs/2026-11-26-ovis-f3-f5-delivery.md item 4): the fork's app bundle is cut at build time. These tests load the
// vendor's own source under Node (strip-only TypeScript: src/lib/fork.ts has no import and nothing Node cannot parse), once
// pristine and once as the fork — the build-time constant is a global before the module loads, as `define` makes it a
// literal in the bundle. They never touch a Herdr session, and never read the operator's browser profile.
const image = new URL("../frontend/ovis/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, image), "utf8");
const RETIRED_GROUPS = ["auth", "account", "devices", "relay", "portal", "telemetry", "push", "updates", "access"] as const;

async function loadFork(fork: boolean) {
  Object.assign(globalThis, { __HERDGATE_FORK__: fork });
  return await import(`${pathToFileURL(new URL("src/lib/fork.ts", image).pathname)}?fork=${fork}&v=${Date.now()}`);
}

const matrix: [string, boolean][] = [
  ...RETIRED_GROUPS.flatMap((group) => [[`/api/${group}`, true], [`/api/${group}/x`, true], [`/api/${group}/`, true]] as [string, boolean][]),
  ["/api/herdr/update", true], ["/api/runtime/move", true], ["/api/runtime/move/install", true],
  ["/api/machines/abc123/session", true], ["/api/machines/abc123/panel/x", true],
  // a bare id, with or without its slash, names no route: the server answers 404 as upstream does, so nothing is refused here
  ["/api/machines/abc123", false], ["/api/machines/abc123/", false],
  ["/api/machines/tailnet", true], ["/api/machines/local/tailnet/nodes", false],
  ["/api/machines/local/relay", true], ["/api/machines/local/devices/pair", true], ["/api/machines/local/push/key", true],
  ["/callback", true], ["/callback/x", true],
  // the local alias is judged by what it names: a retired group through it is refused; an unknown is left to the 404
  // retained: this server's own routes, and the unknown
  ["/api/machines", false], ["/api/machines/events", false], ["/api/machines/local/session", false], ["/api/machines/local/agents", false], ["/api/machines/local/workspace/directories", false],
  ["/api/health", false], ["/api/session", false], ["/api/preferences", false], ["/api/seen", false], ["/api/usage", false], ["/api/alerts/webhook", false], ["/api/memory", false], ["/api/herdr-ui", false],
  ["/api/nope", false], ["/api/accountish", false], ["/api/devicesx", false], ["/api/accounting", false], ["/api/machines/locale", false], ["/callbacks", false], ["/", false], ["/ws", false],
];

test("fork bundle: retiredPath judges the server's inventory, at segment boundaries, through the local alias", async () => {
  const { retiredPath } = await loadFork(true);
  for (const [path, expected] of matrix) assert.equal(retiredPath(path), expected, path);
  // what the server's guard judges retired is what the bundle refuses: the same inventory (server/fork.ts RETIRED_GROUPS)
  const server = read("server/fork.ts");
  for (const group of RETIRED_GROUPS) assert.match(server, new RegExp(`"${group}"`));
});

test("fork bundle: in the fork, apiFetch's boundary refuses a retired path before any request, once reported per path", async () => {
  const fork = await loadFork(true);
  const errors: string[] = [];
  const original = console.error;
  console.error = (line: string) => { errors.push(String(line)); };
  try {
    const first = fork.retiredRefusal("/api/telemetry");
    const again = fork.retiredRefusal("/api/telemetry?x=1");
    const other = fork.retiredRefusal("http://127.0.0.1:41280/api/account/status?fresh=1");
    assert.deepEqual(first, { pathname: "/api/telemetry", status: 410, code: "removed_in_herdgate", detail: first!.detail });
    assert.match(first!.detail, /removed in Herdgate/);
    assert.equal(again!.pathname, "/api/telemetry");
    assert.equal(other!.pathname, "/api/account/status");
    assert.equal(fork.retiredRefusal("/api/health"), null);
    assert.equal(fork.retiredRefusal("/api/machines/local/session"), null);
    assert.equal(fork.retiredRefusal("not a url"), null);
    assert.deepEqual(fork.reportedRetiredPaths(), ["/api/telemetry", "/api/account/status"]);
    // one console line per path: the second ask of the same path is not reported again
    assert.deepEqual(errors.map((line) => line.split(" ")[1]), ["/api/telemetry", "/api/account/status"]);
    assert.match(errors[0], /removed in Herdgate.*still asked for it/);
  } finally { console.error = original; }
});

test("fork bundle: in the pristine bundle nothing is refused and nothing is reported", async () => {
  const pristine = await loadFork(false);
  assert.equal(pristine.HERDGATE_FORK, false);
  for (const [path] of matrix) assert.equal(pristine.retiredRefusal(path), null, path);
  assert.deepEqual(pristine.reportedRetiredPaths(), []);
  // retiredPath itself still knows the inventory: the refusal is what the build decides
  assert.equal(pristine.retiredPath("/api/account"), true);
});

test("fork bundle: the worker gate accepts only the fork worker's own answer, on the port it transferred", async () => {
  const { forkWorkerGate } = await loadFork(true);
  type Reply = { type?: string; build?: string; version?: string };
  function container(reply: Reply | "silent" | "none", controllerNow = true) {
    const listeners = new Set<() => void>();
    const worker = { postMessage(_message: unknown, ports: MessagePort[]) {
      if (reply === "silent") return;
      queueMicrotask(() => ports[0].postMessage(reply));
    } };
    return { controller: controllerNow ? worker : null, addEventListener(_type: "controllerchange", listener: () => void) { listeners.add(listener); }, removeEventListener(_type: "controllerchange", listener: () => void) { listeners.delete(listener); },
      change() { for (const listener of listeners) listener(); } };
  }
  const forkAnswer = { type: "sw-identity", build: "herdgate-fork", version: "abc" };
  assert.deepEqual(await forkWorkerGate(container(forkAnswer) as unknown as ServiceWorkerContainer, 2_000), { ok: true, version: "abc" });
  // an upstream worker: never answers this, so the gate runs out of its bound and says so
  assert.deepEqual(await forkWorkerGate(container("silent") as unknown as ServiceWorkerContainer, 200), { ok: false, reason: "timeout" });
  // another build's answer, or a malformed one, is not the fork's
  for (const wrong of [{ type: "sw-identity", build: "ovis", version: "1" }, { type: "other", build: "herdgate-fork", version: "1" }, { type: "sw-identity", build: "herdgate-fork" }]) {
    assert.deepEqual(await forkWorkerGate(container(wrong) as unknown as ServiceWorkerContainer, 150), { ok: false, reason: "timeout" }, JSON.stringify(wrong));
  }
  // no controller yet: the worker that takes control later is asked when controllerchange fires
  let controlled: object | null = null;
  const change = new Set<() => void>();
  const lateWorker = { postMessage(_message: unknown, ports: MessagePort[]) { queueMicrotask(() => ports[0].postMessage(forkAnswer)); } };
  const late = { get controller() { return controlled; }, addEventListener: (_: "controllerchange", listener: () => void) => { change.add(listener); }, removeEventListener: (_: "controllerchange", listener: () => void) => { change.delete(listener); } };
  const gate = forkWorkerGate(late as unknown as ServiceWorkerContainer, 2_000);
  setTimeout(() => { controlled = lateWorker; for (const listener of change) listener(); }, 50);
  assert.deepEqual(await gate, { ok: true, version: "abc" });
  assert.equal(change.size, 0, "the gate stops listening once settled");
  // no container at all (a plain http LAN address): nothing to prove
  assert.deepEqual(await forkWorkerGate(undefined, 200), { ok: true, version: "" });
  // the pristine bundle never gates
  const pristine = await loadFork(false);
  assert.deepEqual(await pristine.forkWorkerGate(container("silent") as unknown as ServiceWorkerContainer, 100), { ok: true, version: "" });
});

test("fork bundle: main.tsx names the account callback path exactly as the module it leaves out, and gates the cloud planes", () => {
  const main = read("src/main.tsx");
  const ownWindow = read("src/lib/account/ownWindow.ts");
  const spelled = /const SIGN_IN_RETURN_PATH = "(\/callback)";/.exec(main)?.[1];
  const original = /export const CALLBACK_PATH = "(\/callback)";/.exec(ownWindow)?.[1];
  assert.equal(spelled, original, "main.tsx must spell the sign-in return path as lib/account/ownWindow.ts does");
  // the flag is a literal in the module (an imported binding is not folded), and the two planes are dynamic imports behind it
  assert.match(main, /declare const __HERDGATE_FORK__: boolean;\nconst HERDGATE_FORK = __HERDGATE_FORK__;/);
  assert.match(main, /import\("\.\/lib\/relay\/boot\.ts"\)/);
  assert.match(main, /import\("\.\/lib\/account\/ownWindow\.ts"\)/);
  assert.match(main, /import\("\.\/components\/SignInReturn\.tsx"\)/);
  assert.doesNotMatch(main, /^import .*lib\/relay\/boot\.ts|^import .*lib\/account\/ownWindow\.ts|^import .*SignInReturn/m);
  // the mount waits for the fork's worker; the failure state is drawn, never the app under another worker
  assert.match(main, /if \(!HERDGATE_FORK\) \{ renderApp\(await rootTree\(\)\); return; \}\n  const workers = "serviceWorker" in navigator \? navigator\.serviceWorker : undefined;\n  const gate = await forkWorkerGate\(workers\);\n  if \(gate\.ok\) \{ renderApp\(await rootTree\(\)\); return; \}/);
  assert.match(main, /renderWorkerGateFailed\(\(\) => window\.location\.reload\(\)\)/);
});

test("fork bundle: the hooks and mounts that reached a retired route are behind the flag", () => {
  const behind = (path: string, pattern: RegExp) => assert.match(read(path), pattern, `${path} must gate ${pattern}`);
  behind("src/App.tsx", /const ownWindow = !HERDGATE_FORK && ownWindowHere\(health\?\.auth\);/);
  behind("src/App.tsx", /const updates = useUpdates\(!HERDGATE_FORK && locked === false\);/);
  behind("src/App.tsx", /enabled: !HERDGATE_FORK && locked === false,/);
  behind("src/App.tsx", /const otherDevicePaired = useOtherDevice\(!HERDGATE_FORK && rowOn,/);
  behind("src/App.tsx", /<TelemetryNotice enabled=\{!HERDGATE_FORK && locked === false/);
  behind("src/components/MachineSidebar.tsx", /\{!HERDGATE_FORK && !props\.watching && <SidebarAccountPcs/);
  behind("src/components/SettingsDialog.tsx", /if \(HERDGATE_FORK \|\| page !== "devices" && page !== "about" && !searching\) return;/);
  behind("src/components/SettingsDialog.tsx", /const move = HERDGATE_FORK \? null : <RuntimeMove/);
  behind("src/components/SettingsDialog.tsx", /\{!HERDGATE_FORK && <TelemetryControls \/>\}/);
  behind("src/components/SettingsDialog.tsx", /\{!HERDGATE_FORK && <UpdateControls updates=\{updates\}/);
  behind("src/components/SettingsDialog.tsx", /\{!HERDGATE_FORK && herdrRuntime !== "herdr-core" && <HerdrUpdateControls/);
  behind("src/components/SettingsDialog.tsx", /\{!HERDGATE_FORK && <PreviewAppUpdate \/>\}/);
  behind("src/components/SettingsDialog.tsx", /if \(HERDGATE_FORK\) \{\n    return \(\n      <>\n        <SettingsGroup section="devices">/);
  behind("src/lib/useRelay.ts", /if \(HERDGATE_FORK \|\| !visible \|\| unsupported\) return;/);
  behind("src/lib/usageCounters.ts", /on: COUNTS_ON && !HERDGATE_FORK,/);
  behind("src/lib/push.ts", /export function pushSupported\(\): boolean \{\n  \/\/ Herdgate's fork[\s\S]*?if \(HERDGATE_FORK\) return false;/);
  // every one of them takes the flag from the one module
  for (const path of ["src/App.tsx", "src/components/MachineSidebar.tsx", "src/components/SettingsDialog.tsx", "src/lib/useRelay.ts", "src/lib/usageCounters.ts", "src/lib/push.ts"]) {
    assert.match(read(path), /import \{ HERDGATE_FORK \} from "[./]*lib\/fork\.ts";|import \{ HERDGATE_FORK \} from "\.\/fork\.ts";/, path);
  }
});

test("fork bundle: the worker registers no cloud handler under the flag, keeps its cache behavior, and answers the handshake on the asker's port", () => {
  const worker = read("public/sw.js");
  assert.match(worker, /^const HERDGATE_FORK = false;$/m);
  for (const event of ["push", "pushsubscriptionchange"]) assert.match(worker, new RegExp(`if \\(!HERDGATE_FORK\\) self\\.addEventListener\\("${event}",`), event);
  assert.match(worker, /if \(!HERDGATE_FORK && button && event\.notification\.data\?\.prompt_id\)/);
  assert.match(worker, /if \(!HERDGATE_FORK && paneId && typeof self\.fetch === "function"\)/);
  assert.match(worker, /self\.skipWaiting\(\);/);
  assert.match(worker, /self\.clients\.claim\(\)/);
  assert.match(worker, /if \(HERDGATE_FORK\) self\.addEventListener\("message", \(event\) => \{\n  if \(event\.data\?\.type !== "sw-identity"\) return;\n  const reply = \{ type: "sw-identity", build: "herdgate-fork", version: BUILD \};/);
  assert.match(worker, /const port = event\.ports\?\.\[0\];\n  if \(port && typeof port\.postMessage === "function"\) port\.postMessage\(reply\);/);
  // the build turns exactly that line, and nothing else, by the fork mode's name
  const vite = read("vite.config.ts");
  assert.match(vite, /const HERDGATE_FORK = process\.env\["HERDGATE_FORK_BUILD"\] === "1";/);
  assert.match(vite, /const SW_FORK_MARKER = "const HERDGATE_FORK = false;";/);
  assert.match(vite, /__HERDGATE_FORK__: JSON\.stringify\(HERDGATE_FORK\)/);
  assert.match(vite, /themeBootstrapBuild\(undefined, HERDGATE_FORK\)/);
  // the fork's boot script leaves the regional relay redirect out; the pristine one keeps it byte for byte
  const bootstrap = read("src/theme-bootstrap.ts");
  assert.equal(bootstrap.split('import "./theme-regional.ts";').length, 2);
  assert.match(read("src/theme-regional.ts"), /regionalAppReady\(new URL\(regional\)\.origin\)/);
  const build = read("scripts/theme-bootstrap-build.ts");
  assert.match(build, /source\.split\(REGIONAL_IMPORT\)\.length !== 2\) throw/);
  assert.match(build, /plugins: fork \? \[forkEntry\] : \[\]/);
  assert.match(build, /build\.onLoad\(\{ filter: \/\[\\\\\/\]src\[\\\\\/\]theme-regional\\\.ts\$\/ }, \(\) => \(\{ contents: "", loader: "ts" \}\)\)/);
});

test("fork bundle: a fork dist, when one is given, is the fork's", { skip: process.env.HERDGATE_FRONTEND_TEST_FORK_DIST ? false : "set HERDGATE_FRONTEND_TEST_FORK_DIST to a dist built by build-frontend.sh --fork" }, () => {
  const dist = process.env.HERDGATE_FRONTEND_TEST_FORK_DIST!;
  assert.ok(existsSync(join(dist, "sw.js")), "dist has no worker");
  const worker = readFileSync(join(dist, "sw.js"), "utf8");
  assert.match(worker, /^const HERDGATE_FORK = true;$/m);
  assert.equal((worker.match(/addEventListener\("push",/g) ?? []).length, 1, "one push listener source, behind the flag");
  assert.match(worker, /"sw-identity"/);
  const assets = readdirSync(join(dist, "assets")).filter((name) => name.endsWith(".js"));
  const boot = assets.find((name) => name.startsWith("theme-bootstrap-"));
  assert.ok(boot, "no boot script in dist");
  const bootText = readFileSync(join(dist, "assets", boot!), "utf8");
  assert.equal(/app-ap\.ovis\.sh/.test(bootText), false, "the fork's boot script holds no regional relay table");
  assert.equal(/location\.replace/.test(bootText), false, "the fork's boot script redirects nowhere");
  assert.match(readFileSync(join(dist, "index.html"), "utf8"), new RegExp(boot!));
  const entry = assets.filter((name) => /^index-.*\.js$/.test(name)).map((name) => readFileSync(join(dist, "assets", name), "utf8")).join("\n");
  assert.match(entry, /herdgate-fork/);
  assert.equal(/ovis-pc-account-service/.test(readFileSync(join(dist, "index.html"), "utf8")), false);
});
