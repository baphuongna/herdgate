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

test("fork bundle: the worker gate fails closed without a container, and accepts only this build's answer from the controller it asked", async () => {
  const fork = await loadFork(true);
  const { forkWorkerGate } = fork;
  const SW_MARKER = "const HERDGATE_FORK = false;";
  const build = "0f3a9c2d7b11"; // the id the page's shell carries (index.html meta): the gate takes it as the build to vouch for
  type Reply = { type?: string; build?: string; version?: string };
  /** A worker that answers `reply` on the transferred port after `delayMs` (`silent`: never). */
  function worker(reply: Reply | "silent", delayMs = 0) {
    return { asks: 0, postMessage(_message: unknown, ports: MessagePort[]) { this.asks++; if (reply === "silent") return; setTimeout(() => ports[0].postMessage(reply), delayMs); } };
  }
  type Fake = object;
  function container(controllerNow: Fake | null) {
    const listeners = new Set<() => void>();
    const state = { controller: controllerNow as Fake | null, changes: 0, listening: 0 };
    const c = { get controller() { return state.controller; }, set controller(value: Fake | null) { state.controller = value; },
      addEventListener(type: "controllerchange", listener: () => void) { assert.equal(type, "controllerchange"); listeners.add(listener); state.listening = listeners.size; },
      removeEventListener(type: "controllerchange", listener: () => void) { assert.equal(type, "controllerchange"); listeners.delete(listener); state.listening = listeners.size; },
      change() { state.changes++; for (const listener of listeners) listener(); } };
    return { c, state };
  }
  const thisBuild = { type: "sw-identity", build: "herdgate-fork", version: build };
  // no service worker container (an insecure origin, or none disabled): fail closed, at once, with nothing asked
  assert.deepEqual(await forkWorkerGate(undefined, build, 10_000), { ok: false, reason: "unsupported" });
  // a shell that carries no build id (servedBuildId read nothing): fail closed, at once, with nothing asked
  const unstamped = container(worker(thisBuild));
  assert.deepEqual(await forkWorkerGate(unstamped.c as unknown as ServiceWorkerContainer, null, 10_000), { ok: false, reason: "unstamped" });
  assert.equal(unstamped.c.controller.asks, 0, "nothing was asked");
  // this build's answer, from the controller the page asked, on the port it transferred
  const own = container(worker(thisBuild));
  assert.deepEqual(await forkWorkerGate(own.c as unknown as ServiceWorkerContainer, build, 2_000), { ok: true, version: build });
  assert.equal(own.state.listening, 0, "the gate stops listening once settled");
  // another build of the fork, another build name, a malformed answer, or an upstream worker (silent): none is this build's
  for (const wrong of [{ type: "sw-identity", build: "herdgate-fork", version: `${build}0` }, { type: "sw-identity", build: "herdgate-fork", version: "abc" },
    { type: "sw-identity", build: "ovis", version: build }, { type: "other", build: "herdgate-fork", version: build }, { type: "sw-identity", build: "herdgate-fork" }, "silent"]) {
    const asked = worker(wrong as Reply | "silent");
    assert.deepEqual(await forkWorkerGate(container(asked).c as unknown as ServiceWorkerContainer, build, 150), { ok: false, reason: "timeout" }, JSON.stringify(wrong));
    assert.equal(asked.asks, 1);
  }
  // a container with no controller within the bound
  assert.deepEqual(await forkWorkerGate(container(null).c as unknown as ServiceWorkerContainer, build, 150), { ok: false, reason: "unavailable" });
  // no controller yet: the worker that takes control later is asked when controllerchange fires
  const lateWorker = worker(thisBuild);
  const late = container(null);
  const gate = forkWorkerGate(late.c as unknown as ServiceWorkerContainer, build, 2_000);
  setTimeout(() => { late.c.controller = lateWorker; late.c.change(); }, 50);
  assert.deepEqual(await gate, { ok: true, version: build });
  assert.equal(lateWorker.asks, 1);
  assert.equal(late.state.listening, 0);
  // the controller swapped mid-handshake (the old worker answers late, after the swap): its valid reply is void, and the
  // new controller's resolves the gate
  const stale = worker(thisBuild, 80);
  const fresh = worker(thisBuild);
  const swapped = container(stale);
  let settled = false;
  const mid = forkWorkerGate(swapped.c as unknown as ServiceWorkerContainer, build, 2_000).then((result) => { settled = true; return result; });
  await new Promise((done) => setTimeout(done, 20));
  swapped.c.controller = fresh; swapped.c.change();
  assert.deepEqual(await mid, { ok: true, version: build });
  assert.equal(fresh.asks, 1, "the new controller was asked");
  assert.equal(swapped.state.listening, 0);
  // swapped, but the change is not announced yet when the stale reply lands: that reply is still void, and the new
  // controller is asked only when the change is announced; the stale worker's reply arriving after its swap is dropped
  const stale2 = worker(thisBuild, 40);
  const fresh2 = worker(thisBuild);
  const swapped2 = container(stale2);
  let settled2 = false;
  const mid2 = forkWorkerGate(swapped2.c as unknown as ServiceWorkerContainer, build, 2_000).then((result) => { settled2 = true; return result; });
  await new Promise((done) => setTimeout(done, 20));
  swapped2.c.controller = fresh2;
  await new Promise((done) => setTimeout(done, 60));
  assert.equal(settled2, false, "a reply from a worker that no longer controls the page is discarded, announced or not");
  assert.equal(fresh2.asks, 0);
  swapped2.c.change();
  assert.deepEqual(await mid2, { ok: true, version: build });
  assert.equal(fresh2.asks, 1);
  assert.equal(swapped2.state.listening, 0);
  // the same swap, where the new controller is not this build's: the stale reply stays void and the gate runs out of time
  const stale3 = worker(thisBuild, 40);
  const other3 = worker({ type: "sw-identity", build: "herdgate-fork", version: "another-build" });
  const swapped3 = container(stale3);
  const mid3 = forkWorkerGate(swapped3.c as unknown as ServiceWorkerContainer, build, 400);
  await new Promise((done) => setTimeout(done, 20));
  swapped3.c.controller = other3; swapped3.c.change();
  assert.deepEqual(await mid3, { ok: false, reason: "timeout" });
  // the pristine bundle never gates
  const pristine = await loadFork(false);
  // a worker-only upgrade (review round 2, BLOCK): the build id covers the fork worker's own bytes (scripts/build-id.ts),
  // so sw.js alone changing moves it; the page of the new build (its shell carries the new id) asks the old worker still
  // in control, whose answer carries the old id: not accepted, the gate stays open, and the new worker's answer, once it
  // takes control, settles it
  const { buildId } = await import("../frontend/ovis/scripts/build-id.ts");
  const { forkWorkerSource, stampShell } = await import("../frontend/ovis/scripts/fork-build.ts");
  const names = ["assets/index-7i1LGtTj.js", "assets/react-CQOZoUwH.js", "assets/boot-CKLAk5iR.js"];
  const workerBefore = forkWorkerSource(`${SW_MARKER}\nself.addEventListener("fetch", () => {});\n`);
  const workerAfter = forkWorkerSource(`${SW_MARKER}\nself.addEventListener("fetch", () => { /* one byte more */ });\n`);
  const oldId = buildId(names, workerBefore);
  const newId = buildId(names, workerAfter);
  assert.match(oldId, /^[0-9a-f]{12}$/);
  assert.notEqual(oldId, newId, "a worker-only change moves the build id");
  assert.equal(buildId(names, workerBefore), oldId, "the computation is a function of its inputs");
  assert.equal(buildId(names), buildId([...names].reverse()), "the app build's computation is unchanged by the order");
  assert.notEqual(buildId(names, forkWorkerSource(SW_MARKER)), buildId(names), "the fork's marker alone moves the id");
  const upgraded = container(worker({ type: "sw-identity", build: "herdgate-fork", version: oldId }));
  const newcomer = worker({ type: "sw-identity", build: "herdgate-fork", version: newId });
  let upgradeSettled = false;
  const upgrade = forkWorkerGate(upgraded.c as unknown as ServiceWorkerContainer, newId, 400).then((result) => { upgradeSettled = true; return result; });
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(upgradeSettled, false, "the old worker's answer (the old build) does not settle the page of the new build");
  upgraded.c.controller = newcomer;
  upgraded.c.change();
  assert.deepEqual(await upgrade, { ok: true, version: newId }, "the new worker's answer, once it controls the page, does");
  // and with no new worker taking control, the page fails closed (the cached-upgrade case: whatever an old chunk or an old
  // worker may carry, the page's id is the served shell's, and a controller of another build never vouches for it)
  const cached = container(worker({ type: "sw-identity", build: "herdgate-fork", version: oldId }));
  assert.deepEqual(await forkWorkerGate(cached.c as unknown as ServiceWorkerContainer, newId, 150), { ok: false, reason: "timeout" });
  // the shell's stamp: the meta is written once, after <head>, with the id; a second stamp is an error
  const shell = stampShell('<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n  </head>\n  <body></body>\n</html>\n', newId);
  assert.match(shell, /<head>\n    <meta name="herdgate-fork-build" content="[0-9a-f]{12}" \/>\n    <meta charset="UTF-8" \/>/);
  assert.match(shell, new RegExp(`content="${newId}"`));
  assert.throws(() => stampShell(shell, newId), /already carries/);
  assert.throws(() => stampShell("<html><head></head><head></head></html>", newId), /exactly one <head>/);
  // and the page reads it: the id the shell carries, or null
  const { servedBuildId, FORK_BUILD_META } = fork;
  assert.equal(FORK_BUILD_META, "herdgate-fork-build");
  const documentOf = (content: string | null) => ({ querySelector: (selector: string) => (content !== null && selector === `meta[name="herdgate-fork-build"]` ? { getAttribute: () => content } : null) });
  assert.equal(servedBuildId(documentOf(newId)), newId);
  assert.equal(servedBuildId(documentOf(null)), null);
  assert.deepEqual(await pristine.forkWorkerGate(undefined, build, 100), { ok: true, version: "" });
  assert.deepEqual(await pristine.forkWorkerGate(container("silent" as unknown as Fake).c as unknown as ServiceWorkerContainer, build, 100), { ok: true, version: "" });
});

test("fork bundle: main.tsx takes the sign-in return synchronously from one source, and loads the cloud planes lazily or never", async () => {
  const main = read("src/main.tsx");
  // one source for the callback path and the capture: main.tsx imports it, and spells nothing of its own
  assert.match(main, /import \{ CALLBACK_PATH, takeReturn \} from "\.\/lib\/account\/signInReturn\.ts";/);
  assert.doesNotMatch(main, /const SIGN_IN_RETURN_PATH|ownWindow\.ts"\)\.then/);
  assert.match(main, /const signInReturn: string \| null = HERDGATE_FORK \|\| shellMode\(\) === "relay" \? null\n  : window\.location\.pathname === CALLBACK_PATH \? takeReturn\(window\.location, window\.history\) : null;/);
  // the fork captures no return (the literal flag makes the expression null), and the page that draws one is a lazy import
  assert.match(main, /const returned = signInReturn;\n  if \(returned !== null\) \{\n    const \{ SignInReturn \} = await import\("\.\/components\/SignInReturn\.tsx"\);/);
  assert.match(main, /const relayShell = shellMode\(\) === "relay" && !HERDGATE_FORK;/);
  assert.match(main, /import\("\.\/lib\/relay\/boot\.ts"\)/);
  assert.doesNotMatch(main, /^import .*(lib\/relay\/boot\.ts|lib\/account\/ownWindow\.ts|components\/SignInReturn\.tsx)/m);
  // ownWindow.ts keeps the names exported (SignInReturn.tsx and the tests import them from there) from the one module
  const ownWindow = read("src/lib/account/ownWindow.ts");
  assert.match(ownWindow, /export \{ CALLBACK_PATH, carriesReturn, takeReturn \} from "\.\/signInReturn\.ts";/);
  assert.doesNotMatch(ownWindow, /export function takeReturn|export const CALLBACK_PATH/);
  // the mount waits for the fork's worker; a failure is the load-failed view with the reason said, never the app under another worker
  assert.match(main, /if \(!HERDGATE_FORK\) \{ renderApp\(await rootTree\(\)\); return; \}\n  const workers = "serviceWorker" in navigator \? navigator\.serviceWorker : undefined;\n  const gate = await forkWorkerGate\(workers, servedBuildId\(document\)\);\n  if \(gate\.ok\) \{ renderApp\(await rootTree\(\)\); return; \}/);
  assert.match(main, /renderWorkerGateFailed\(gate, \(\) => window\.location\.reload\(\)\)/);
  assert.match(main, /unsupported: "Ovis could not load: this page needs a secure context \(HTTPS or localhost\) with service-worker support\./);
  assert.match(main, /root\.render\(<AppLoadFailed retry=\{retry\} message=\{WORKER_GATE_MESSAGES\[gate\.reason\]\} \/>\)/);
  // the pristine lane strips the return from the address at once, as upstream's takeReturn did (the same function, on a fake address)
  const { CALLBACK_PATH, carriesReturn, takeReturn } = await import(`${pathToFileURL(new URL("src/lib/account/signInReturn.ts", image).pathname)}?v=${Date.now()}`);
  assert.equal(CALLBACK_PATH, "/callback");
  const replaced: unknown[][] = [];
  const history = { replaceState(...args: unknown[]) { replaced.push(args); } };
  assert.equal(takeReturn({ search: "?code=c0de&state=st4te" }, history), "?code=c0de&state=st4te");
  assert.deepEqual(replaced, [[null, "", "/callback"]]);
  assert.equal(takeReturn({ search: "" }, { replaceState() {} }), "");
  assert.equal(carriesReturn("?code=x&state=y"), true);
  assert.equal(carriesReturn("?code=x"), false);
  assert.equal(carriesReturn(""), false);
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
    assert.match(read(path), /import \{[^}]*\bHERDGATE_FORK\b[^}]*\} from "(?:\.\/fork|[./]*lib\/fork)\.ts";/, path);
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
  assert.match(vite, /serviceWorkerBuild\(mode === "shell", HERDGATE_FORK \? forkWorker : undefined\), \.\.\.\(HERDGATE_FORK \? \[forkBuild\(\)\] : \[\]\)/);
  // the fork's build plugin (scripts/fork-build.ts): the worker's own bytes for the id, the page's id in index.html alone,
  // after vite:build-html, never in a content-named chunk; the worker's BUILD checked against the page's
  const forkBuild = read("scripts/fork-build.ts");
  assert.match(forkBuild, /export const SW_FORK_MARKER = "const HERDGATE_FORK = false;";/);
  assert.match(forkBuild, /forkBuildId = buildId\(Object\.keys\(bundle\), worker\);/);
  assert.match(forkBuild, /shell\.source = stampShell\(String\(shell\.source\), forkBuildId\);/);
  assert.match(forkBuild, /enforce: "post",/);
  assert.match(forkBuild, /if \(workerBuild !== forkBuildId\) throw new Error\(`the worker's BUILD/);
  assert.doesNotMatch(forkBuild, /chunk\.code\s*=/);
  const buildIdSource = read("scripts/build-id.ts");
  assert.match(buildIdSource, /if \(workerSource !== undefined\) hash\.update\(`\\0\$\{workerSource\}`\);/);
  assert.match(read("scripts/service-worker-build.ts"), /build = buildId\(Object\.keys\(bundle\), workerSource\?\.\(publicDir\)\);/);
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

test("fork dist: Herdgate is the initial and installed-app name without changing PWA identity", { skip: !process.env.HERDGATE_FRONTEND_TEST_FORK_DIST }, () => {
  const dist = process.env.HERDGATE_FRONTEND_TEST_FORK_DIST!;
  const html = readFileSync(join(dist, "index.html"), "utf8");
  const manifest = JSON.parse(readFileSync(join(dist, "manifest.webmanifest"), "utf8"));
  assert.match(html, /<title>Herdgate<\/title>/);
  assert.match(html, /name="apple-mobile-web-app-title" content="Herdgate"/);
  assert.match(html, /property="og:title" content="Herdgate"/);
  assert.match(html, /Loading Herdgate/);
  assert.doesNotMatch(html, /https:\/\/ovis\.sh|sheep1/);
  assert.match(html, /rel="apple-touch-icon" href="\/icons\/herdgate-192\.png"/);
  assert.equal(readFileSync(join(dist, "OVIS-LICENSE.txt"), "utf8"), read("LICENSE"));
  assert.equal(manifest.name, "Herdgate");
  assert.equal(manifest.short_name, "Herdgate");
  assert.deepEqual([manifest.id, manifest.scope, manifest.start_url, manifest.display], ["/", "/", "/", "standalone"]);
  assert.deepEqual(manifest.icons.map((icon: { sizes: string }) => icon.sizes), ["192x192", "512x512"]);
  for (const icon of manifest.icons) {
    assert.match(icon.src, /^\/icons\/herdgate-\d+\.png$/);
    const png = readFileSync(join(dist, icon.src));
    assert.equal(png.readUInt32BE(16), Number(icon.sizes.split("x")[0]));
    assert.equal(png.readUInt32BE(20), png.readUInt32BE(16));
    assert.deepEqual(png, readFileSync(new URL(`../src/web/icons/icon-${png.readUInt32BE(16)}.png`, import.meta.url)));
  }
});

test("fork bundle: a fork dist, when one is given, is the fork's: the page's build id is the worker's, in the shell alone", { skip: process.env.HERDGATE_FRONTEND_TEST_FORK_DIST ? false : "set HERDGATE_FRONTEND_TEST_FORK_DIST to a dist built by build-frontend.sh --fork" }, () => {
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
  const chunks = assets.map((name) => ({ name, text: readFileSync(join(dist, "assets", name), "utf8") }));
  const entry = chunks.filter((chunk) => /^index-.*\.js$/.test(chunk.name)).map((chunk) => chunk.text).join("\n");
  // the page carries the worker's build id (one value, one computation): sw.js's BUILD and index.html's one meta agree,
  // and no content-named chunk carries it (nothing changes under an unchanged URL: a cached old chunk is never an old page)
  const build = /^const BUILD = "([0-9a-f]+)";$/m.exec(worker)?.[1];
  assert.ok(build, "the worker carries no BUILD");
  const shell = readFileSync(join(dist, "index.html"), "utf8");
  const metas = [...shell.matchAll(/<meta name="herdgate-fork-build" content="([^"]*)" \/>/g)];
  assert.deepEqual(metas.map((m) => m[1]), [build], "index.html carries the worker's build id in exactly one meta");
  const quoted = (text: string) => new RegExp(`["'\`]${text}["'\`]`); // the minifier picks the quote style
  assert.equal(chunks.some((chunk) => quoted(build).test(chunk.text)), false, `the build id ${build} is stamped into no chunk`);
  // the shell names the entry chunk the dist holds, and the worker's precache list names it too
  const entryName = /src="\/assets\/(index-[\w-]+\.js)"/.exec(shell)?.[1];
  assert.ok(entryName && chunks.some((chunk) => chunk.name === entryName), "index.html names the entry chunk");
  assert.ok(entryName && worker.includes(`/assets/${entryName}`), "BUILD_FILES names the entry chunk");
  // the sign-in return is never loaded: under the literal flag its import is folded away, so no chunk carries the
  // page's or the own window's code (the fork captures nothing), and the entry names no such chunk
  assert.equal(chunks.some((chunk) => chunk.name.startsWith("SignInReturn-")), false, "a SignInReturn chunk ships in the fork dist");
  assert.equal(chunks.some((chunk) => /handOverReturn|carriesReturn/.test(chunk.text)), false, "the own window's sign-in code ships in the fork dist");
  assert.equal(/SignInReturn-/.test(entry), false, "the entry names a SignInReturn chunk");
  // the hosted relay's boot and shell are reached through dynamic imports alone: the entry's static closure (its
  // own imports, transitively) names neither chunk, whichever lazy chunk does the importing
  const esc = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const staticImports = (text: string) => [...text.matchAll(/(?:^|[;,{}])(?:import|export)\s*(?:[\w$]+\s*,?\s*|\{[^}]*\}\s*|\*\s*as\s*[\w$]+\s*)?from\s*["']\.\/([^"']+)["']/g)].map((m) => m[1]!);
  const seen = new Set<string>([entryName!]);
  const queue = [chunks.find((chunk) => chunk.name === entryName)!];
  let hasWorkerHandshake = false;
  for (let chunk = queue.shift(); chunk; chunk = queue.shift()) {
    hasWorkerHandshake ||= quoted("herdgate-fork").test(chunk.text) && quoted("sw-identity").test(chunk.text);
    for (const name of staticImports(chunk.text)) {
      if (seen.has(name)) continue;
      seen.add(name);
      const next = chunks.find((c) => c.name === name);
      if (next) queue.push(next);
    }
  }
  assert.ok(hasWorkerHandshake, "the entry or its static imports carry the worker handshake");
  for (const name of ["boot", "shell"]) {
    const chunk = chunks.find((c) => c.name.startsWith(`${name}-`) && c.name.endsWith(".js"));
    assert.ok(chunk, `no ${name} chunk`);
    assert.equal(seen.has(chunk.name), false, `the entry's static closure imports the ${name} chunk (${chunk.name})`);
    assert.ok(chunks.some((c) => new RegExp(`import\\((["'\`])\\.\\/${esc(chunk.name)}\\1\\)`).test(c.text)), `nothing imports the ${name} chunk dynamically`);
  }
  assert.equal(/ovis-pc-account-service/.test(readFileSync(join(dist, "index.html"), "utf8")), false);
});
