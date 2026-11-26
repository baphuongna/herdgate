import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { constants } from "node:fs";
import { accessSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test, { type TestContext } from "node:test";
import { FORK_MARKER, REMOVED_CODE, RETIRED_GROUPS, ForkRefusal, forkEntry, forkProfile, hostedShellNonCanonical, hostedShellPath, removedRoute, retiredPath } from "../frontend/ovis/server/fork.ts";

// F3 (docs/specs/2026-11-26-ovis-f3-f5-delivery.md items 2 and 3): the fork's profile is decided once, fail closed, and under
// it every retired route answers 410 removed_in_herdgate before upstream auth or dispatch.
const image = join(fileURLToPath(new URL("../frontend/ovis/", import.meta.url)), "server", "fork.ts");
const bun = process.env.HERDGATE_FRONTEND_TEST_BUN || process.env.HERDGATE_FRONTEND_BUN || join(process.env.HOME ?? "", ".cache", "herdgate-console-toolchain", "bun-bin", "bun");
const ovis = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR;
const fixtureModule = "../scripts/frontend/fixture-runtime.mjs";
const J: Record<string, string> = { "content-type": "application/json" };
const machine = { "x-herdr-machine": "1" };
type Json = Record<string, unknown>;

/** A lane decided by the environment, in a Bun of its own (the module latches, so one process is one lane). */
function lane(t: TestContext, env: Record<string, string | undefined>, script: string): { status: number | null; stdout: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "hg-f3-lane-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "lane.ts");
  writeFileSync(file, script, { mode: 0o600 });
  const home = join(dir, "home");
  mkdirSync(home, { mode: 0o700 });
  const run = spawnSync(bun, ["--no-env-file", file], { cwd: dir, env: { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: home, TMPDIR: dir, HERDR_TEST_MODE: "unit", ...env }, encoding: "utf8", timeout: 60_000 });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

test("fork profile requires the exact marker, except for the explicit pristine lane", () => {
  assert.equal(forkProfile({ HERDGATE_FORK: FORK_MARKER }), "herdgate");
  assert.equal(forkProfile({ OVIS_FORK_TESTS_PRISTINE: "1" }), "pristine");
  for (const env of [{}, { HERDGATE_FORK: "" }, { HERDGATE_FORK: "unknown" }, { HERDGATE_FORK: "ovis-local-only " }, { HERDGATE_FORK: FORK_MARKER.toUpperCase() },
    { HERDGATE_FORK: "", OVIS_FORK_TESTS_PRISTINE: "1" },
    { HERDGATE_FORK: "unknown", OVIS_FORK_TESTS_PRISTINE: "1" }]) {
    assert.throws(() => forkProfile(env), /HERDGATE_FORK/);
  }
  // the marker alone is not enough for the pristine lane: it must be absent, and the lane must be named
  assert.throws(() => forkProfile({ OVIS_FORK_TESTS_PRISTINE: "true" }), /HERDGATE_FORK/);
});

test("fork profile: the bridge entry's options are refused under the lane (a remote PC is deferred), and pass in the pristine lane", { skip: bunAvailable(), timeout: 60_000 }, (t) => {
  // server/remote-entry.ts (the bridge the app starts on a remote PC) asks createServer for `bridgeOnly: true`; under the
  // lane that option is a refused start, and createServer decides the lane before anything else (server/index.ts). The lane
  // latches, so every case is a Bun of its own.
  const script = `import { ForkRefusal, forkEntry } from ${JSON.stringify(pathToFileURL(image).href)};
const options = JSON.parse(process.env.OPTS!);
try { console.log(JSON.stringify({ lane: forkEntry(options) })); }
catch (error) { console.log(JSON.stringify({ refused: error instanceof ForkRefusal ? error.message : String(error) })); process.exitCode = 3; }`;
  const bridge = { port: 0, hostname: "127.0.0.1", token: "t", machines: false, bridgeOnly: true, stateDir: "/nonexistent/state", shellAgents: {}, agentDetector: {} };
  const run = (env: Record<string, string | undefined>, options: Record<string, unknown>) => {
    const result = lane(t, { ...env, OPTS: JSON.stringify(options) }, script);
    assert.ok(result.status === 0 || result.status === 3, result.stderr); // 3: refused
    return JSON.parse(result.stdout.trim()) as { lane?: string; refused?: string };
  };
  const herdgate = { HERDGATE_FORK: FORK_MARKER };
  const refused = run(herdgate, bridge);
  assert.match(refused.refused ?? "", /^createServer\(bridgeOnly\) asks for a cloud or remote-PC service, which the Herdgate local-only profile does not have: no server was started\.$/);
  assert.equal(refused.lane, undefined);
  assert.match(run(herdgate, { profile: "machine" }).refused ?? "", /^The machine profile \(a bridge this app starts on a remote PC\) is not part of the Herdgate local-only profile/);
  // the refusal is the option's, not the lane's: the same options without it decide the lane
  const { bridgeOnly: _omitted, ...local } = bridge;
  assert.deepEqual(run(herdgate, local), { lane: "herdgate" });
  // the pristine lane keeps the bridge
  assert.deepEqual(run({ OVIS_FORK_TESTS_PRISTINE: "1" }, bridge), { lane: "pristine" });
  // the entry itself, under the marker, with nothing to connect to: it starts no bridge (its own exit comes before the
  // refusal or at it; either way no descriptor is registered), and says why
  const dir = mkdtempSync(join(tmpdir(), "hg-f3-bridge-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, "home");
  mkdirSync(home, { mode: 0o700 });
  const entry = spawnSync(bun, ["--no-env-file", join(ovis ?? join(fileURLToPath(new URL("../frontend/ovis/", import.meta.url))), "server", "remote-entry.ts")], {
    cwd: dir, env: { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: home, TMPDIR: dir, HERDR_TEST_MODE: "unit", HERDGATE_FORK: FORK_MARKER, XDG_CONFIG_HOME: join(home, ".config"), XDG_STATE_HOME: join(home, ".local", "state"), XDG_DATA_HOME: join(home, ".local", "share") }, timeout: 30_000 });
  t.diagnostic(`remote-entry.ts under HERDGATE_FORK=${FORK_MARKER}, no herdr socket: exit ${entry.status}, stderr ${JSON.stringify(entry.stderr.toString().trim().split("\n")[0].slice(0, 160))}`);
  assert.notEqual(entry.status, 0);
  assert.equal(readdirSync(home).some((name) => name.includes("descriptor")), false);
});

test("fork profile: the lane is latched per process, and a cleared marker reopens nothing", { skip: bunAvailable(), timeout: 60_000 }, (t) => {
  // a process that started under the marker stays in the fork after the marker is cleared (the lane is latched)
  const latched = lane(t, { HERDGATE_FORK: FORK_MARKER }, `
import { decideForkLane, forkLane } from ${JSON.stringify(pathToFileURL(image).href)};
const first = decideForkLane(process.env);
delete process.env["HERDGATE_FORK"];
const again = decideForkLane(process.env);
console.log(JSON.stringify({ first, again, lane: forkLane() }));
`);
  assert.equal(latched.status, 0, latched.stderr);
  assert.deepEqual(JSON.parse(latched.stdout), { first: "herdgate", again: "herdgate", lane: "herdgate" });
  // the marker set mid-run does not turn a pristine process into the fork either: the lane is not re-read
  const late = lane(t, { OVIS_FORK_TESTS_PRISTINE: "1" }, `
import { decideForkLane, forkLane } from ${JSON.stringify(pathToFileURL(image).href)};
const first = decideForkLane(process.env);
process.env["HERDGATE_FORK"] = ${JSON.stringify(FORK_MARKER)};
const again = decideForkLane(process.env);
console.log(JSON.stringify({ first, again, lane: forkLane() }));
`);
  assert.equal(late.status, 0, late.stderr);
  assert.deepEqual(JSON.parse(late.stdout), { first: "pristine", again: "pristine", lane: "pristine" });
  // and a refused start is a refusal, in a process of its own
  for (const env of [{}, { HERDGATE_FORK: "" }, { HERDGATE_FORK: "other" }]) {
    const refused = lane(t, env, `import { decideForkLane } from ${JSON.stringify(pathToFileURL(image).href)}; decideForkLane(process.env);`);
    assert.notEqual(refused.status, 0, JSON.stringify(env));
    assert.match(refused.stderr, /HERDGATE_FORK/);
  }
});

test("fork removal guard: the retired set answers 410 removed_in_herdgate, every method, no-store", async () => {
  // the dispatch's own rule (server/machine-security.ts sameOrigin): a same-origin page, or a read with no Origin at all
  const sameOrigin = (request: Request) => !request.headers.has("origin") || request.headers.get("sec-fetch-site") === "same-origin";
  // server/http.ts jsonResponse, as the pin spells it (the module itself loads under Bun alone)
  const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
  const rules = { sameOrigin, jsonResponse };
  const ask = (method: string, path: string, headers: Record<string, string> = {}) => {
    const response = removedRoute(new Request(`http://127.0.0.1${path}`, { method, headers }), path, "herdgate", rules);
    assert.ok(response, `${method} ${path} is retired`);
    return response;
  };
  for (const group of RETIRED_GROUPS) {
    for (const path of [`/api/${group}`, `/api/${group}/status`, `/api/${group}/a/b/c`]) {
      for (const method of ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"]) {
        const response = ask(method, path);
        assert.equal(response.status, 410, `${method} ${path}`);
        assert.equal(response.headers.get("cache-control"), "no-store");
      }
    }
    // a trailing slash is not a route at all (upstream's not_found comes first), never a 410
    assert.equal(removedRoute(new Request(`http://127.0.0.1/api/${group}/`), `/api/${group}/`, "herdgate", { jsonResponse })?.status, 404);
  }
  const retired = ["/api/herdr/update", "/api/herdr/update/x", "/api/runtime/move", "/api/runtime/move/install", "/api/machines/tailnet", "/api/machines/tailnet/x", "/api/machines/address",
    "/api/machines/ssh-candidates", "/api/machines/relay/account/pair", "/api/machines/setup", "/api/machines/0123456789abcdef/session", "/api/machines/0123456789abcdef/agent/start",
    "/callback", "/callback/x", "/api/account/local-confirm"];
  for (const path of retired) assert.ok(retiredPath(path), path);
  for (const path of ["/api/health", "/api/session", "/api/machines", "/api/machines/events", "/api/machines/local/session", "/api/machines/local/devices", "/api/machines/local",
    "/api/machines/nope", "/api/machines/local/nope", "/api/auth-x", "/api/devicesx", "/api/herdr", "/api/herdr-ui", "/api/runtime", "/api/alerts/webhook", "/api/push-x", "/callbacks", "/s/x", "/"]) {
    assert.equal(retiredPath(path), false, path);
  }
  // the alias passes the app's own checks first, in upstream's order (server/machine-api.ts handleMachineRequest), then
  // its canonical path is judged: 410 for a retired one
  const page = { origin: "http://127.0.0.1", "sec-fetch-site": "same-origin" };
  const codeOf = async (response: Response) => ((JSON.parse(await response.text()) as Json).error as Json).code;
  assert.equal(ask("GET", "/api/machines/local/auth").status, 410, "a read with no Origin at all, as upstream's event stream");
  assert.equal(ask("GET", "/api/machines/local/auth", page).status, 410);
  const crossSite = removedRoute(new Request("http://127.0.0.1/api/machines/local/auth", { headers: { origin: "http://evil.test", "sec-fetch-site": "cross-site" } }), "/api/machines/local/auth", "herdgate", rules);
  assert.equal(crossSite?.status, 403, "another page");
  assert.equal(await codeOf(crossSite!), "invalid_origin");
  const noMarker = removedRoute(new Request("http://127.0.0.1/api/machines/local/auth", { method: "POST", headers: page }), "/api/machines/local/auth", "herdgate", rules);
  assert.equal(noMarker?.status, 403, "a write without the app's marker");
  assert.equal(await codeOf(noMarker!), "invalid_machine_request");
  assert.equal(ask("GET", "/api/machines/local/auth/", page).status, 404, "an empty segment is not a route, before the 410");
  // the alias of a retained route keeps its upstream answer (null: dispatch continues)
  assert.equal(removedRoute(new Request("http://127.0.0.1/api/machines/local/session", { headers: page }), "/api/machines/local/session", "herdgate", rules), null);
  // a caller with no origin rule to hand judges no alias: the dispatch's own checks stand
  assert.equal(removedRoute(new Request("http://127.0.0.1/api/machines/local/auth"), "/api/machines/local/auth", "herdgate", { jsonResponse }), null);
  // non-canonical spellings of a retired path are the existing not_found (the controller's pristine baseline), never
  // 410: the canonical check comes first
  for (const path of ["/api/account/", "/api//account", "/api/account%2F", "/api/%2Faccount", "/api/machines/local//auth", "/api/machines/local/auth/"]) {
    assert.equal(removedRoute(new Request(`http://127.0.0.1${path}`), path, "herdgate", rules)?.status, 404, path);
  }
  // an encoded segment is not the retired path at all (segment boundaries only), and the pristine build answers it
  // not_found itself: the guard stands aside so that answer is kept (the integration test measures it through the proxy)
  for (const path of ["/api/%61ccount", "//api/account", "/api/machines/local/%61ccount"]) {
    assert.equal(retiredPath(path), false, path);
    assert.equal(removedRoute(new Request(`http://127.0.0.1${path}`), path, "herdgate", rules), null, path);
  }
  // the hosted relay shell's prefix, whole (hostedShellPath): the prefix, its root, a scope root and everything under it,
  // every method, 410 no-store; a spelling that is no route (a child's trailing slash, an empty segment, an encoded
  // separator) is 404 first; `//s/…`, `/sx` and `/` are not under it
  const id = "a".repeat(32);
  for (const path of ["/s", "/s/", `/s/${id}`, `/s/${id}/`, `/s/${id}/~render`, `/s/${id}/~api/fs/file`, `/s/${id}/api/health`, `/s/${id}/assets/index-x.js`, `/s/${id}/sw.js`]) {
    assert.equal(hostedShellPath(path), true, path);
    assert.equal(hostedShellNonCanonical(path), false, path);
    for (const method of ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"]) {
      const response = ask(method, path);
      assert.equal(response.status, 410, `${method} ${path}`);
      assert.equal(response.headers.get("cache-control"), "no-store", `${method} ${path}`);
    }
    assert.equal(removedRoute(new Request(`http://127.0.0.1${path}`), path, "pristine", rules), null, `pristine ${path}`);
  }
  for (const path of [`/s/${id}/x/`, `/s/${id}//x`, `/s/${id}/%2F`, "/s/%2F", "/s//"]) {
    assert.equal(hostedShellPath(path), true, path);
    assert.equal(hostedShellNonCanonical(path), true, path);
    assert.equal(removedRoute(new Request(`http://127.0.0.1${path}`), path, "herdgate", rules)?.status, 404, path);
  }
  for (const path of [`//s/${id}/x`, "/sx", "/", "/sxx/x"]) {
    assert.equal(hostedShellPath(path), false, path);
    assert.equal(removedRoute(new Request(`http://127.0.0.1${path}`), path, "herdgate", rules), null, path);
  }
  assert.equal(removedRoute(new Request("http://127.0.0.1/api/account"), "/api/account", "pristine", rules), null, "the pristine lane has upstream behavior");
  assert.equal(removedRoute(new Request("http://127.0.0.1/api/account"), "/api/account", undefined, rules), null, "no lane decided: upstream behavior");
});

test("fork removal guard (integration): through the proxy, watch and drive alike, retired routes answer 410 and retained routes keep upstream behavior", {
  skip: ovis && !bunAvailable() ? false : "requires HERDGATE_FRONTEND_TEST_OVIS_DIR (built, patched Ovis image) and the pinned Bun",
  timeout: 180_000,
}, async (t) => {
  const { scope, fixtureHerdr, fixtureFrontend } = await import(fixtureModule);
  const scopeRun = scope();
  t.after(async () => assert.equal(await scopeRun.close(), true, "owned F3 fixtures closed"));
  const herdr = await fixtureHerdr(scopeRun, { name: "f3" });
  const created = herdr.write(["workspace", "create", "--cwd", herdr.root, "--label", "f3-guard", "--no-focus"]);
  const workspaceId: string = created.workspace.workspace_id;
  const shellId = "a".repeat(32);
  const cases: [string, string, Record<string, string>?][] = [
    ...RETIRED_GROUPS.flatMap((group) => [["GET", `/api/${group}`, undefined], ["POST", `/api/${group}`, J], ["DELETE", `/api/${group}/x`, undefined]] as [string, string, Record<string, string>?][]),
    ["POST", "/api/herdr/update", J], ["GET", "/api/runtime/move", undefined], ["GET", "/api/machines/tailnet", undefined], ["GET", "/api/machines/address", undefined],
    ["GET", "/api/machines/ssh-candidates", undefined], ["GET", "/api/machines/0123456789abcdef/session", undefined], ["GET", "/callback", undefined],
    ["HEAD", "/api/devices", undefined], ["OPTIONS", "/api/push", undefined], ["PUT", "/api/account", J], ["PATCH", "/api/telemetry", J],
    // the hosted relay shell's prefix, whole (hostedShellPath): the pristine build answers the app shell for every one of these
    ["GET", "/s", undefined], ["GET", "/s/", undefined], ["GET", `/s/${shellId}`, undefined], ["GET", `/s/${shellId}/`, undefined], ["HEAD", `/s/${shellId}/~render`, undefined],
    ["POST", `/s/${shellId}/~api/fs/file?x=1`, J], ["OPTIONS", `/s/${shellId}/api/health`, undefined], ["GET", `/s/${shellId}/assets/index-x.js`, undefined], ["GET", `/s/${shellId}/sw.js`, undefined],
    ["PUT", `/s/${shellId}/api/session`, J], ["DELETE", `/s/${shellId}/x/y`, undefined],
  ];
  try {
    for (const role of ["watch", "drive"] as const) {
      const frontend = await fixtureFrontend(scopeRun, herdr, role, { bun, ovis: ovis! });
      const origin = frontend.origin;
      const ask = async (method: string, path: string, extra: Record<string, string> = {}) => {
        const body = extra["content-type"] !== undefined;
        const response = await fetch(`${origin}${path}`, { method, headers: extra, redirect: "manual", signal: AbortSignal.timeout(8_000), ...(body ? { body: JSON.stringify({}) } : {}) });
        const text = await response.text();
        let code: string | null = null;
        // the controller probe's convention (probe.mjs): the error code, else "ok" for a body that says so, else null
        try { const parsed = JSON.parse(text) as Json; code = (parsed.error as Json | undefined)?.code as string ?? (parsed.ok === true ? "ok" : null); } catch { code = null; }
        return { status: response.status, code, cache: response.headers.get("cache-control") ?? "" };
      };
      // retired: 410 removed_in_herdgate, no-store, before any credential is judged (watch and drive are the same here)
      for (const [method, path, body] of cases) {
        const answer = await ask(method, path, body);
        // HEAD carries no body: its status and header alone say it
        const expected = [410, method === "HEAD" ? null : REMOVED_CODE, true];
        assert.deepEqual([answer.status, answer.code, answer.cache.includes("no-store")], expected, `${role} ${method} ${path}`);
      }
      // the local alias of a retired route (upstream: 400 invalid_route, never proxied): the app's own checks first, in
      // upstream's order, then 410 for the retired name. A read needs no marker (as upstream's sameOrigin lets a read
      // with no Origin pass); a write without it is 403 invalid_machine_request; another page is 403 invalid_origin
      assert.deepEqual(await ask("GET", "/api/machines/local/auth"), { status: 410, code: REMOVED_CODE, cache: expectNoStore });
      assert.deepEqual(await ask("GET", "/api/machines/local/auth", machine), { status: 410, code: REMOVED_CODE, cache: expectNoStore });
      assert.equal((await ask("POST", "/api/machines/local/auth", J)).status, 403);
      assert.deepEqual(await ask("POST", "/api/machines/local/auth", { ...J, ...machine }), { status: 410, code: REMOVED_CODE, cache: expectNoStore });
      assert.equal((await ask("GET", "/api/machines/local/auth", { origin: "http://evil.test", "sec-fetch-site": "cross-site" })).status, 403);
      // retained alias routes: as upstream (the machines.local.session agents of the pristine baseline)
      assert.equal((await ask("GET", "/api/machines/local/agents")).status, 200);
      assert.equal((await ask("GET", "/api/machines/local/nope")).status, 400, "an unknown alias route is upstream's invalid_route");
      assert.equal((await ask("GET", "/api/machines/local")).status, 404);
      // non-canonical and odd spellings: exactly the pristine build's answers (controller baseline), never a 410
      for (const [path, status, code] of [["/api/%61ccount", 404, "not_found"], ["/api/account/", 404, "not_found"], ["//api/account", 400, "invalid_target"],
        ["/api//account", 404, "not_found"], ["/api/account%2F", 404, "not_found"], ["/api/%2Faccount", 404, "not_found"],
        ["/api/machines/local/%61ccount", 400, "invalid_route"], ["/api/machines/local/auth/", 404, "not_found"]] as const) {
        const answer = await ask("GET", path);
        assert.deepEqual([answer.status, answer.code], [status, code], path);
      }
      // a dot segment is normalized away by Bun before any handler (measured: request.url holds the canonical path), so
      // `/api/./account` *is* `/api/account`: retired here, as the pristine build's own 404 was for its `/api/account`
      for (const path of ["/api/./account", "/api/a/../account"]) {
        assert.deepEqual(await ask("GET", path), { status: 410, code: REMOVED_CODE, cache: expectNoStore }, path);
      }
      // the hosted shell's spellings that are no route: 404 not_found first (the pristine build serves its shell for them)
      for (const path of [`/s/${shellId}/x/`, `/s/${shellId}//x`, "/s/%2F"]) {
        const { status, code } = await ask("GET", path);
        assert.deepEqual([status, code], [404, "not_found"], `${role} ${path}`);
      }
      // `//s/…` is not under the prefix (an empty segment leads): the proxy's own answer for such a path (as for `//api/account`),
      // before the server; the pristine server alone answers the app shell for it (the pristine test above measures that)
      const { status, code } = await ask("GET", `//s/${shellId}/x`);
      assert.deepEqual([status, code], [400, "invalid_target"], `${role} //s/<id>/x`);
      // retained and unknown: exactly the pristine build's answers (the controller's baseline, /tmp/hg-f3/controller/baseline.log,
      // measured at 62d27da through the same proxy), for both roles; the two rows that depend on the role are spelled out
      const retained: [string, number, string | null][] = [
        ["/api/health", 200, "ok"], ["/api/session", 200, null], ["/api/machines", 200, null], ["/api/machines/local/session", 200, null], ["/api/machines/local/agents", 200, null],
        ["/api/machines/local/agent-catalog", 200, null], ["/api/preferences", 200, null], ["/api/seen", 200, null], ["/api/system", 200, null], ["/api/runtime", 400, "method_not_allowed"],
        ["/api/usage", 200, null], ["/api/usage/statusline", 200, null], ["/api/alerts/webhook", 200, null], ["/api/connection-diagnostics", 405, "method_not_allowed"],
        ["/api/memory", 200, null], ["/api/agent-catalog", 200, null], ["/api/herdr-ui", 200, null], ["/api/nope", 404, "not_found"], ["/api/machines/local/nope", 400, "invalid_route"],
        ["/api/machines/local", 404, "not_found"], ["/api/machines/local/", 404, "not_found"], ["/api/machines/nope", 404, "not_found"],
      ];
      for (const [path, status, code] of retained) {
        const answer = await ask("GET", path);
        assert.deepEqual([answer.status, answer.code], [status, code], `${role} ${path}`);
      }
      assert.deepEqual(await ask("GET", "/api/bridge?discover=herdr"), role === "watch" ? { status: 403, code: "forbidden", cache: "" } : { status: 200, code: null, cache: "" }, "/api/bridge?discover=herdr");
      assert.deepEqual(await ask("GET", "/api/machines/local/workspace/directories"), role === "watch" ? { status: 403, code: "read_only", cache: "" } : { status: 200, code: null, cache: "" }, "/api/machines/local/workspace/directories");
      // the event stream opens and stays open (200, text/event-stream) as upstream's does
      const events = await fetch(`${origin}/api/machines/events`, { signal: AbortSignal.timeout(1_500) }).then((r) => r.status, () => "timeout");
      assert.equal(events, 200, "/api/machines/events");
      // the shell: no account meta, no account origin in the CSP
      const page = await fetch(`${origin}/`, { signal: AbortSignal.timeout(8_000) });
      const html = await page.text();
      assert.equal(page.status, 200);
      assert.equal(/ovis-pc-account-service/.test(html), false, "no account-service meta in the shell");
      assert.equal(/account\.ovis\.sh/.test(html + (page.headers.get("content-security-policy") ?? "")), false, "no account origin in the shell or its CSP");
      assert.match(page.headers.get("content-security-policy") ?? "", /connect-src 'self'/);
      await frontend.stop();
    }
  } finally {
    herdr.write(["workspace", "close", workspaceId]);
  }
});

const expectNoStore = "no-store";

function bunAvailable() {
  try { accessSync(bun, constants.X_OK); return false; } catch { return `pinned Bun is not executable at ${bun}; set HERDGATE_FRONTEND_TEST_BUN`; }
}

test("fork removal guard: the hosted relay shell's paths are the app shell on the pristine build (measured: it is booted and asked), 410 under the lane", {
  skip: ovis && !bunAvailable() ? false : "requires HERDGATE_FRONTEND_TEST_OVIS_DIR and the pinned Bun",
  timeout: 90_000,
}, async (t) => {
  // the pristine lane (OVIS_FORK_TESTS_PRISTINE=1, no marker): the server alone, the way the smoke boots it, with nothing to
  // reach (no herdr socket); what it answers for the hosted shell's path shapes is recorded here, then judged under the lane
  // by the integration test above (410, or 404 for a spelling that is no route)
  const dir = mkdtempSync(join(tmpdir(), "hg-f3-pristine-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, "home");
  mkdirSync(home, { mode: 0o700 });
  const env = { PATH: "/usr/bin:/bin", HOME: home, TMPDIR: dir, OVIS_STATE_DIR: join(dir, "state"), HOST: "127.0.0.1", PORT: "0", OVIS_TELEMETRY: "off", DO_NOT_TRACK: "1",
    HERDR_SOCKET: join(dir, "none.sock"), HERDR_TEST_MODE: "unit", OVIS_FORK_TESTS_PRISTINE: "1" };
  const server = spawn(bun, ["--no-env-file", join(ovis!, "server", "index.ts")], { cwd: ovis!, env, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => { server.kill("SIGKILL"); });
  let log = "";
  server.stdout.on("data", (chunk) => (log += chunk.toString()));
  server.stderr.on("data", (chunk) => (log += chunk.toString()));
  let origin: string | undefined;
  for (const deadline = Date.now() + 30_000; !origin && Date.now() < deadline;) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    origin = /Ovis listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(log)?.[1];
  }
  assert.ok(origin, `the pristine server did not listen: ${log.slice(0, 400)}`);
  const id = "a".repeat(32);
  const shapes = ["/s", "/s/", `/s/${id}`, `/s/${id}/`, `/s/${id}/~render`, `/s/${id}/~api/fs/file?x=1`, `/s/${id}/api/health`, `/s/${id}/assets/index-x.js`, `/s/${id}/sw.js`,
    `/s/${id}/x/`, `/s/${id}//x`, "/s/%2F", `//s/${id}/x`];
  const measured: Record<string, [number, string]> = {};
  for (const method of ["GET", "HEAD", "POST", "OPTIONS"]) {
    for (const path of shapes) {
      const response = await fetch(`${origin}${path}`, { method, redirect: "manual", signal: AbortSignal.timeout(8_000), ...(method === "POST" ? { headers: J, body: "{}" } : {}) });
      const type = (response.headers.get("content-type") ?? "").split(";")[0];
      await response.arrayBuffer();
      measured[`${method} ${path}`] = [response.status, type];
      assert.deepEqual([response.status, type], [200, "text/html"], `pristine ${method} ${path}`);
    }
  }
  t.diagnostic(`pristine build: ${Object.keys(measured).length} hosted-shell shape/method pairs answered 200 text/html (the app shell)`);
  // and the same server's own entry, under the lane, refuses them: measured through the proxy by the integration test
});
