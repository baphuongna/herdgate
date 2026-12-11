// O11 — the resident operator: the same login gate, a session that ends on idleness (12 h) or on
// age (30 d) instead of on a window deadline. The clock is injected, so nothing here waits.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import WebSocket from "ws";
import { HerdviewCore } from "../adapter/core.ts";
import { createOperator } from "../server/operator.ts";
import { readOperatorExpiry } from "../server/operator-window.ts";
import { FakeBackend, stubHandler } from "./helpers.ts";

const origin = "https://operator.example.test";
const password = "fixture-" + "r".repeat(32);
const host = new URL(origin).host;
const forwarded = { host, "cf-visitor": '{"scheme":"https"}', "x-forwarded-proto": "https" };
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const IDLE_MS = 12 * HOUR;
const ABSOLUTE_MS = 30 * DAY;

/** A resident operator on a clock the test owns. */
async function resident(t: { after: (fn: () => void) => void }) {
  const tui = new FakeBackend("tui");
  const dir = mkdtempSync(join(tmpdir(), "hv-resident-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<title>Private fixture</title>");
  writeFileSync(join(dir, "assets/index-abcdefgh.js"), "console.log('fixture');");
  const clock = { at: Date.parse("2026-12-07T09:00:00.000Z") };
  const operator = createOperator({ core: new HerdviewCore({ backends: [tui] }), handler: stubHandler, origin, password, expiresAt: null, now: () => clock.at });
  t.after(() => { operator.close(); rmSync(dir, { recursive: true, force: true }); });
  operator.server.listen(0, "127.0.0.1");
  await once(operator.server, "listening");
  const address = `127.0.0.1:${(operator.server.address() as AddressInfo).port}`;
  const call = (path: string, headers: Record<string, string> = {}, body?: string) => new Promise<{ status: number; cookie?: string; body: string }>((resolve, reject) => {
    const req = request(`http://${address}${path}`, { method: body === undefined ? "GET" : "POST", headers: { ...forwarded, ...headers, ...(body === undefined ? {} : { "content-type": "application/x-www-form-urlencoded" }) } }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => { text += chunk; });
      res.on("end", () => resolve({ status: res.statusCode!, cookie: res.headers["set-cookie"]?.[0], body: text }));
    });
    req.on("error", reject);
    req.end(body);
  });
  const login = async () => {
    const response = await call("/__operator/login", { origin }, new URLSearchParams({ password }).toString());
    assert.equal(response.status, 303, "the resident operator signs in like any other");
    return response.cookie!.split(";", 1)[0]!;
  };
  const get = (path: string, cookie?: string) => call(path, cookie ? { cookie } : {});
  return { clock, operator, call, login, get, tui };
}

test("resident: thirteen hours of silence end the session; a request every eleven hours keeps it for 29 days", { timeout: 20_000 }, async (t) => {
  const { clock, login, get } = await resident(t);
  // Idle: nothing for 13 h, and the next request is refused — no timer had to fire for that.
  const quiet = await login();
  assert.equal((await get("/index.html", quiet)).status, 200);
  clock.at += 13 * HOUR;
  assert.equal((await get("/index.html", quiet)).status, 401, "12 h without a request ends the session");
  assert.equal((await get("/__operator/session", quiet)).status, 401, "and the endpoint agrees");

  // Kept alive: a request every 11 h. The session ages, but it never sits idle for 12 h.
  const busy = await login();
  const loginAt = clock.at;
  for (let hour = 11; hour < 29 * 24; hour += 11) {
    clock.at = loginAt + hour * HOUR;
    assert.equal((await get("/index.html", busy)).status, 200, `still signed in at hour ${hour}`);
  }
  clock.at = loginAt + 29 * DAY;
  assert.equal((await get("/index.html", busy)).status, 200, "a live session passes day 29");
  // Absolute: 30 days after the login, no amount of activity saves it.
  clock.at += 11 * HOUR;
  assert.equal((await get("/index.html", busy)).status, 200);
  clock.at += 11 * HOUR;
  assert.equal((await get("/index.html", busy)).status, 200);
  clock.at = loginAt + ABSOLUTE_MS;
  assert.equal((await get("/index.html", busy)).status, 401, "30 days after signing in the session is over");
});

test("resident: the session endpoint describes the resident window instead of a deadline, and moves when a request lands", { timeout: 20_000 }, async (t) => {
  const { clock, login, get } = await resident(t);
  assert.equal((await get("/__operator/session")).status, 401, "no cookie, no session");
  const cookie = await login();
  const first = await get("/__operator/session", cookie);
  assert.equal(first.status, 200);
  assert.deepEqual(JSON.parse(first.body), {
    resident: true,
    expiresAt: null,
    idleMs: IDLE_MS,
    absoluteMs: ABSOLUTE_MS,
    lastSeenAt: new Date(clock.at).toISOString(),
  }, "the shape session-expiry.ts reads as 'off'");
  clock.at += 6 * HOUR;
  assert.equal((await get("/assets/index-abcdefgh.js", cookie)).status, 200, "a request inside the idle window");
  const second = JSON.parse((await get("/__operator/session", cookie)).body) as { lastSeenAt: string };
  assert.equal(second.lastSeenAt, new Date(clock.at).toISOString(), "every valid request moves lastSeen");
});

test("resident: the browser cookie lasts 30 days, and signing in again still lands on a fresh session", { timeout: 20_000 }, async (t) => {
  const { clock, call } = await resident(t);
  const response = await call("/__operator/login", { origin }, new URLSearchParams({ password }).toString());
  assert.match(response.cookie!, /^__Host-herdview_operator=[\w-]{43}; Path=\/; Max-Age=2592000; Secure; HttpOnly; SameSite=Strict$/,
    "Max-Age = the absolute limit, so the cookie never outlives the server's own rule twice over");
  assert.equal((await call("/__operator/logout", { origin, cookie: response.cookie!.split(";", 1)[0]! }, "")).status, 303);
  // The window's own cookie value carries no deadline: two signs in a day apart get the same shape.
  clock.at += DAY;
  const later = await call("/__operator/login", { origin }, new URLSearchParams({ password }).toString());
  assert.match(later.cookie!, /Max-Age=2592000;/, "a resident login never counts down to a deadline");
});

test("resident: a ninth login drops the least recently used session", { timeout: 20_000 }, async (t) => {
  const { login, get } = await resident(t);
  const cookies: string[] = [];
  for (let i = 0; i < 8; i += 1) {
    cookies.push(await login());
    assert.equal((await get("/index.html", cookies.at(-1))).status, 200, `session ${i + 1} is live`);
  }
  // Touch the oldest login, so insertion order alone would evict the wrong session.
  assert.equal((await get("/index.html", cookies[0])).status, 200);
  const ninth = await login();
  assert.equal((await get("/index.html", ninth)).status, 200, "the ninth session works");
  assert.equal((await get("/index.html", cookies[1])).status, 401, "the least recently used session went");
  assert.equal((await get("/index.html", cookies[0])).status, 200, "the one touched before the login stayed");
});

test("resident: the idle limit is 12 h to the millisecond", { timeout: 20_000 }, async (t) => {
  const { clock, login, get } = await resident(t);
  const cookie = await login();
  const seen = clock.at;
  clock.at = seen + IDLE_MS - 1;
  assert.equal((await get("/index.html", cookie)).status, 200, "one millisecond short of 12 h is still inside");
  clock.at += IDLE_MS;
  assert.equal((await get("/index.html", cookie)).status, 401, "12 h after the last request, to the millisecond, it is over");
});

test("resident: a WebSocket upgrade is a request — it keeps the session awake like any other", { timeout: 20_000 }, async (t) => {
  const { clock, call, login, operator } = await resident(t);
  const cookie = await login();
  const at = clock.at;
  clock.at = at + 11 * HOUR;
  const { port } = operator.server.address() as AddressInfo;
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { ...forwarded, origin, cookie } });
  t.after(() => ws.terminate());
  await Promise.race([once(ws, "open"), once(ws, "error").then(() => { throw new Error("the upgrade was refused"); })]);
  clock.at = at + 22.5 * HOUR; // 11.5 h after the upgrade, 22.5 h after the login
  assert.equal((await call("/index.html", { cookie })).status, 200, "the upgrade counted as activity");
});

test("resident: logout ends its own session and leaves the others alone", { timeout: 20_000 }, async (t) => {
  const { call, login, get } = await resident(t);
  const one = await login();
  const two = await login();
  assert.equal((await call("/__operator/logout", { origin, cookie: one }, "")).status, 303);
  assert.equal((await get("/index.html", one)).status, 401, "the logged-out cookie is dead");
  assert.equal((await get("/index.html", two)).status, 200, "the other session is untouched");
});

test("resident: the sweep timer does not hold the process open", { timeout: 20_000 }, () => {
  // Measured shape of the bug this guards: a ref'd interval keeps Node alive forever, so a resident
  // operator can never exit on its own. The child builds one and does nothing else: it must end.
  const dir = mkdtempSync(join(tmpdir(), "hv-resident-exit-"));
  writeFileSync(join(dir, "index.html"), "<title>Private fixture</title>");
  const program = `
    import { HerdviewCore } from ${JSON.stringify(new URL("../adapter/core.ts", import.meta.url).href)};
    import { createOperator } from ${JSON.stringify(new URL("../server/operator.ts", import.meta.url).href)};
    const operator = createOperator({ core: new HerdviewCore({ backends: [] }), handler: (_req, res) => res.end("x"), origin: ${JSON.stringify(origin)}, password: ${JSON.stringify(password)}, expiresAt: null });
    console.log("created");
  `;
  const child = spawnSync(process.execPath, ["--input-type=module", "-e", program], { encoding: "utf8", timeout: 3_000 });
  rmSync(dir, { recursive: true, force: true });
  assert.equal(child.stdout.trim(), "created", `the resident operator was built: ${child.stderr}`);
  assert.equal(child.status, 0, `the process ended once nothing else held it (exit ${child.status}, signal ${child.signal})`);
});

test("the window mode comes from the environment, and asking for both is an error, not a silent choice", () => {
  assert.equal(readOperatorExpiry({ HERDVIEW_OPERATOR_RESIDENT: "1" }), null, "resident needs no deadline");
  assert.equal(readOperatorExpiry({ HERDVIEW_OPERATOR_EXPIRES_AT: "2026-12-07T11:00:00.000Z" }), Date.parse("2026-12-07T11:00:00.000Z"));
  assert.throws(() => readOperatorExpiry({ HERDVIEW_OPERATOR_RESIDENT: "1", HERDVIEW_OPERATOR_EXPIRES_AT: "2026-12-07T11:00:00.000Z" }),
    /mutually exclusive/, "a resident operator with a deadline is a configuration error");
  assert.throws(() => readOperatorExpiry({}), /HERDVIEW_OPERATOR_RESIDENT=1 or HERDVIEW_OPERATOR_EXPIRES_AT/, "one of the two is required");
  assert.throws(() => readOperatorExpiry({ HERDVIEW_OPERATOR_RESIDENT: "0" }), /HERDVIEW_OPERATOR_RESIDENT=1/, "only exactly 1 is resident");
  // The bounded mode keeps its ceiling, resident or not.
  const dir = mkdtempSync(join(tmpdir(), "hv-resident-lifetime-"));
  assert.throws(() => createOperator({ core: new HerdviewCore({ backends: [] }), handler: stubHandler, origin, password, expiresAt: Date.now() + 3 * HOUR }),
    /Invalid operator lifetime/, "over 2 h is still refused");
  assert.throws(() => createOperator({ core: new HerdviewCore({ backends: [] }), handler: stubHandler, origin, password, expiresAt: Date.now() - 1_000 }),
    /Invalid operator lifetime/, "a deadline in the past is still refused");
  rmSync(dir, { recursive: true, force: true });
});
