/**
 * The admin page (/admin), client side (spec: docs/specs/2026-11-25-web-admin.md).
 *
 *   - static: the pretty URL is an alias to a real file and inherits every refusal rule;
 *   - the gateway serves /admin and its files under the PWA's CSP, never shadowing /v1;
 *   - client rules: text only, the token in exactly one header, every call same-origin /v1;
 *   - markup: every id the script looks up exists; every view has a section and a nav button;
 *     nothing inline (CSP allows none of it);
 *   - the service worker handles the shell ONLY — proven by running it against synthetic requests,
 *     so neither /admin nor a deploy of it can ever land in the PWA's offline cache;
 *   - admin-model.js: the reading and formatting rules, in plain Node;
 *   - G2 (sign-in keys on the phone, pairing by phone): the "Danh tính" column, the sign-in key panel and its
 *     "Quên" — the model in Node, the rules statically, and admin.js itself (verbatim) in a stand-in DOM built
 *     from admin.html, in front of a real loopback gate.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runInNewContext } from "node:vm";
import { setTimeout as delay } from "node:timers/promises";

import { resolveStatic, CSP } from "../src/cloud/static.ts";
import { startCloud } from "../src/cloud/gateway.ts";
import * as M from "../src/web/admin-model.js";
import { DeviceSock } from "./util2.ts";

const WEB = new URL("../src/web/", import.meta.url).pathname;
const read = (name: string) => readFileSync(join(WEB, name), "utf8");

function withRoot(fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-admin-web-"));
  try {
    writeFileSync(join(dir, "index.html"), "<!doctype html><title>shell</title>");
    writeFileSync(join(dir, "admin.html"), "<!doctype html><title>admin</title>");
    writeFileSync(join(dir, "admin.js"), "export {};\n");
    writeFileSync(join(dir, ".env"), "SECRET=1\n");
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The source with comments removed: prose about a rule is not a violation of it. */
function codeOnly(src: string): string {
  return src
    .replace(/(^|\n)[ \t]*\/\*[\s\S]*?\*\//g, "\n")
    .replace(/(^|\n)[ \t]*\/\/.*$/g, "\n");
}

test("static: /admin is served only through an explicit alias, with every refusal rule intact", () => {
  withRoot((dir) => {
    assert.equal(resolveStatic(dir, "/admin", { root: dir }), null, "no alias, no file: a 404, not a guess");
    const aliases = { "/admin": "/admin.html" };
    const hit = resolveStatic(dir, "/admin", { root: dir, aliases })!;
    assert.ok(hit, "/admin resolves through the alias");
    assert.match(hit.filePath!, /admin\.html$/);
    assert.equal(hit.headers["content-type"], "text/html; charset=utf-8");
    assert.equal(hit.headers["cache-control"], "no-store", "a deploy must win at once");
    assert.equal(hit.headers["content-security-policy"], CSP, "the admin page lives under the PWA's CSP");
    assert.match(resolveStatic(dir, "/admin?from=pwa", { root: dir, aliases })!.filePath!, /admin\.html$/, "the query is ignored");
    assert.match(resolveStatic(dir, "/admin", { root: dir, aliases: { "/admin": "admin.js" } })!.filePath!, /admin\.js$/, "a relative target is rooted at the web root");
    assert.equal(resolveStatic(dir, "/admin", { root: dir, aliases: { "/admin": "../secret" } }), null, "an alias cannot climb out");
    assert.equal(resolveStatic(dir, "/admin", { root: dir, aliases: { "/admin": "/.env" } }), null, "an alias cannot reach a dotfile");
    assert.equal(resolveStatic(dir, "/admin", { root: dir, aliases: { "/admin": "/nope.html" } }), null, "an alias to a missing file is a 404");
    assert.equal(resolveStatic(dir, "/admin/", { root: dir, aliases }), null, "a trailing slash is not the alias");
    assert.equal(resolveStatic(dir, "/ADMIN", { root: dir, aliases }), null, "aliases are exact");
  });
});

test("gateway: /admin and its files are served under the CSP; /v1 keeps precedence", async () => {
  const cloud = await startCloud({ accounts: [{ id: "a1", name: "owner", token: "tok" }], webRoot: WEB, log: () => {} });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    const page = await fetch(`${base}/admin`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type") ?? "", /text\/html/);
    assert.match(page.headers.get("content-security-policy") ?? "", /script-src 'self'/);
    assert.match(page.headers.get("content-security-policy") ?? "", /form-action 'none'/);
    assert.match(await page.text(), /id="signin"/);

    for (const [path, type] of [
      ["/admin.js", /text\/javascript/],
      ["/admin.css", /text\/css/],
      ["/admin-model.js", /text\/javascript/],
    ] as const) {
      const r = await fetch(base + path);
      assert.equal(r.status, 200, `${path} is served`);
      assert.match(r.headers.get("content-type") ?? "", type);
      assert.equal(r.headers.get("cache-control"), "no-store");
    }
    const head = await fetch(`${base}/admin`, { method: "HEAD" });
    assert.equal(head.status, 200, "HEAD works too");

    // An API-looking path is the API's, not a file's — and the admin API is the owner's.
    const api = await fetch(`${base}/v1/admin/overview`);
    assert.equal(api.status, 401, "/v1/admin/overview is a route, not a file, and needs the token");
    assert.equal((await fetch(`${base}/admin/nope`)).status, 404);
    assert.equal((await fetch(`${base}/`)).status, 200, "the PWA shell is still where it was");
  } finally {
    await cloud.close();
  }
});

test("client: renders text only; the token rides in one header and every call is same-origin /v1", () => {
  for (const file of ["admin.js", "admin-model.js"]) {
    const src = codeOnly(read(file));
    for (const banned of ["innerHTML", "insertAdjacentHTML", "outerHTML", "document.write", "eval(", "new Function("]) {
      assert.ok(!src.includes(banned), `${file}: no ${banned}`);
    }
  }
  const src = codeOnly(read("admin.js"));

  // One fetch site, and it takes the path as a value: no URL is ever spelled at the fetch itself.
  assert.equal([...src.matchAll(/\bfetch\(/g)].length, 1, "exactly one fetch call site (api())");
  assert.ok(!/fetch\(\s*["'`]/.test(src), "the fetch never names a URL literal");
  assert.match(src, /authorization: `Bearer \$\{state\.token\}`/, "the token goes in the Authorization header");
  // Every call into api() spells a same-origin /v1 path.
  const calls = [...src.matchAll(/\bapi\(\s*(["'`])([^"'`]+)/g)].map((m) => m[2]);
  assert.ok(calls.length >= 8, "the page talks to the gate through api()");
  for (const c of calls) assert.match(c, /^\/v1\//, `same-origin API only: ${c}`);
  assert.ok(!/https?:\/\//.test(src), "no absolute URL anywhere in the client");
  // The token is stored under the PWA's key and nowhere else, and never leaves as a query or a hash.
  assert.deepEqual([...src.matchAll(/localStorage\.(?:get|set|remove)Item\(([^)]*)\)/g)].map((m) => m[1].replace(/\s*=.*/, "").trim()), ["TOKEN_KEY", "TOKEN_KEY, token", "TOKEN_KEY"]);
  assert.ok(!/token=\$\{|[?&]token=/.test(src), "the token is never in a URL");

  // Destructive actions keep their confirmation; names go through the same rule as the gate.
  for (const guarded of ["window.confirm(M.removeRoomText(room))", "window.confirm(M.withdrawText(device))", "window.confirm(M.revokeText(device))", 'window.confirm("Xoá key SSH này']) {
    assert.ok(src.includes(guarded), `a confirmation guards: ${guarded}`);
  }
  assert.match(src, /M\.validateName\(raw\)/, "names are validated before being sent");
  assert.match(src, /scope: "read"/, "the page only ever asks for read");
  assert.ok(!/scope: "act"/.test(src), "the page never asks for act");
  assert.match(src, /document\.hidden/, "polling pauses with the tab");
  assert.match(src, /visibilitychange/, "and resumes when it is shown again");
});

test("markup: every id the script uses exists, every view has a section and a button, nothing is inline", () => {
  const html = read("admin.html");
  const js = read("admin.js");
  const ids = new Set([...js.matchAll(/\$\("([A-Za-z0-9_-]+)"\)/g)].map((m) => m[1]));
  for (const id of ids) assert.match(html, new RegExp(`id="${id}"`), `admin.html has #${id}`);
  const views = JSON.parse(js.match(/const VIEWS = (\[[^\]]*\])/)![1].replace(/'/g, '"')) as string[];
  assert.equal(views.length, 5);
  for (const v of views) {
    assert.match(html, new RegExp(`id="view-${v}"`), `section for ${v}`);
    assert.match(html, new RegExp(`data-view="${v}"`), `nav button for ${v}`);
  }
  assert.ok(!/<script(?![^>]*\ssrc=)/.test(html), "no inline script");
  assert.ok(!/<style\b/.test(html), "no inline style block");
  assert.ok(!/\son[a-z]+\s*=/i.test(html), "no inline event handlers");
  assert.ok(!/\sstyle\s*=/i.test(html), "no style attributes");
  assert.ok(!/javascript:/.test(html), "no javascript: URLs");
  assert.match(html, /<html lang="vi">/);
  assert.match(html, /<meta name="robots" content="noindex"/, "the console is not for search engines");
  assert.match(read("index.html"), /<a href="\/admin">/, "the PWA links to its console");
});

/** Run sw.js in a bare sandbox and return a driver: did the worker take the request or not? */
function runServiceWorker(): { takes: (url: string, o?: { mode?: string; method?: string }) => boolean; cacheKeys: () => string[] } {
  const listeners: Record<string, ((ev: unknown) => void)[]> = {};
  const cache = new Map<string, unknown>();
  const caches = {
    open: async () => ({ put: async (k: unknown, v: unknown) => void cache.set(String(k), v), addAll: async () => {} }),
    match: async (k: unknown) => cache.get(String(k)),
    keys: async () => [...cache.keys()],
    delete: async () => true,
  };
  const self = {
    location: { origin: "https://gate.test" },
    addEventListener: (type: string, fn: (ev: unknown) => void) => void ((listeners[type] ??= []).push(fn)),
    clients: { matchAll: async () => [], claim: async () => {}, openWindow: async () => {} },
    registration: {},
    skipWaiting() {},
    importScripts() {},
  };
  runInNewContext(read("sw.js"), { self, caches, URL, Response, fetch: () => new Promise<Response>(() => {}), console, setTimeout, importScripts() {} });
  assert.ok(listeners.fetch?.length === 1, "one fetch handler");
  return {
    takes: (url, o = {}) => {
      let took = false;
      for (const fn of listeners.fetch!) fn({ request: { method: o.method ?? "GET", url, mode: o.mode ?? "cors" }, respondWith: () => void (took = true) });
      return took;
    },
    cacheKeys: () => [...cache.keys()],
  };
}

test("service worker: handles the shell navigation and SHELL assets only — /admin* and the API go to the network", () => {
  const sw = runServiceWorker();
  const ORIGIN = "https://gate.test";
  assert.equal(sw.takes(`${ORIGIN}/`, { mode: "navigate" }), true, "the shell navigation is network-first");
  assert.equal(sw.takes(`${ORIGIN}/#room=r_1`, { mode: "navigate" }), true, "a hash route is still the shell");
  for (const asset of ["/app.js", "/app.css", "/e2e.js", "/devicekey.js", "/app.webmanifest", "/icons/icon.svg"]) {
    assert.equal(sw.takes(`${ORIGIN}${asset}?v=1`), true, `${asset} is a shell asset (query ignored by URL)`);
  }
  for (const path of ["/admin", "/admin?x=1", "/admin.html", "/admin.js", "/admin.css", "/admin-model.js"]) {
    for (const mode of ["navigate", "cors"]) {
      assert.equal(sw.takes(`${ORIGIN}${path}`, { mode }), false, `${path} (${mode}) is not the worker's business`);
    }
  }
  for (const path of ["/v1/admin/overview", "/v1/device/ws", "/healthz", "/pair?code=ABCD2345", "/icons/other.png"]) {
    assert.equal(sw.takes(`${ORIGIN}${path}`, { mode: path === "/pair" ? "navigate" : "cors" }), false, `${path} is never intercepted`);
  }
  assert.equal(sw.takes("https://evil.test/app.js"), false, "another origin is never touched");
  assert.equal(sw.takes(`${ORIGIN}/v1/device/push`, { method: "POST" }), false, "writes are never touched");
  sw.takes(`${ORIGIN}/admin`, { mode: "navigate" });
  sw.takes(`${ORIGIN}/admin.js`);
  assert.deepEqual(sw.cacheKeys(), [], "an admin request puts nothing in the PWA's cache (no shadow '/' entry, no stale admin.js)");
});

const pad = (n: number) => String(n).padStart(2, "0");

test("model: names follow the gate's rule, including combining marks and zero-width characters", () => {
  assert.equal(M.validateName("  Laptop khác  "), "Laptop khác");
  assert.equal(M.validateName("thế hệ mới"), "thế hệ mới", "precomposed Vietnamese is kept");
  assert.equal(M.validateName("e\u0301"), "e\u0301", "a combining accent is a letter, not a control character");
  assert.equal(M.validateName("tab\t"), "tab", "a trailing control character is trimmed away, exactly as the gate does");
  for (const bad of ["", "   ", "x".repeat(65), "bell\u0007", "zero\u200bwidth", "ta\tb", "a\nb", 42, null, undefined, {}]) {
    assert.equal(M.validateName(bad as string), null, `rejected: ${JSON.stringify(bad)}`);
  }
  assert.equal(M.validateName("x".repeat(64)), "x".repeat(64), "64 is allowed, 65 is not");
});

test("model: filtering ignores case and diacritics, and sorts by machine then name", () => {
  assert.equal(M.matches("laptop", "Laptop KHÁC"), true);
  assert.equal(M.matches("dien thoai", "điện thoại"), true, "the owner may type without diacritics");
  assert.equal(M.matches("điện", "dien"), true, "marks are dropped on both sides, so either spelling finds the other");
  assert.equal(M.matches("", "anything"), true);
  assert.equal(M.matches("xyz", "abc", "abd"), false);
  const devices = [
    { id: "d_2", name: "beta", roomName: "Zeta", scope: "act" },
    { id: "d_1", name: "alpha", roomName: "Álpha", scope: "read" },
    { id: "d_3", name: "gamma", roomName: "Álpha", scope: "read" },
  ];
  assert.deepEqual(M.filterDevices(devices, "").map((d) => d.id), ["d_1", "d_3", "d_2"]);
  assert.deepEqual(M.filterDevices(devices, "act").map((d) => d.id), ["d_2"], "scope is searchable");
  assert.deepEqual(M.filterDevices(devices, "alpha").map((d) => d.id), ["d_1", "d_3"], "name and machine both match, diacritics aside");
  assert.deepEqual(M.filterDevices(devices, "d_3").map((d) => d.id), ["d_3"], "ids are searchable");
  assert.deepEqual(M.filterDevices(undefined, ""), []);
  assert.deepEqual(M.filterRooms([{ id: "r_1", name: "b", host: { name: "HOST-B", version: "0.14.0" } }, { id: "r_2", name: "a", host: null }], "0.14").map((r) => r.id), ["r_1"], "rooms match on host version too");
});

test("model: durations, ages, legs and clocks read the way the owner expects", () => {
  assert.equal(M.fmtDuration(0), "0 giây");
  assert.equal(M.fmtDuration(59), "59 giây");
  assert.equal(M.fmtDuration(60), "1 ph 00 giây");
  assert.equal(M.fmtDuration(3723), "1 giờ 02 ph");
  assert.equal(M.fmtDuration(90_000), "1 ngày 1 giờ");
  assert.equal(M.fmtDuration(-5), "0 giây", "clock skew never shows a negative age");
  assert.equal(M.fmtDuration(NaN), "—");
  assert.equal(M.fmtDuration("x" as unknown as number), "—");

  const now = Date.parse("2026-11-24T16:05:07Z");
  const local = new Date(now);
  assert.equal(M.fmtClock("2026-11-24T16:05:07Z"), `${pad(local.getHours())}:${pad(local.getMinutes())}:${pad(local.getSeconds())}`, "local wall-clock time, no locale involved");
  assert.equal(M.fmtClock("garbage"), "—");
  assert.equal(M.fmtDateTime("2026-11-24T16:05:07Z"), `${pad(local.getDate())}/${pad(local.getMonth() + 1)} ${pad(local.getHours())}:${pad(local.getMinutes())}`);

  assert.equal(M.lastSeenText({ at: now - 65_000, leg: "ssh" }, now), "SSH · 1 ph 05 giây trước");
  assert.equal(M.lastSeenText({ at: now - 3_000, leg: "web" }, now), "web · 3 giây trước");
  assert.equal(M.lastSeenText(null, now), "chưa thấy");
  assert.equal(M.lastSeenText(undefined, now), "chưa thấy");
  assert.equal(M.legsText({ legs: ["web", "ssh"] }), "web + ssh");
  assert.equal(M.legsText({ legs: [] }), "—");
  assert.equal(M.legsText({}), "—");
});

test("model: the event tail merges by seq, never duplicates, and keeps the newest", () => {
  const e = (seq: number) => ({ seq, at: "2026-11-24T16:05:07Z", line: `line ${seq}`, kind: "other" });
  assert.deepEqual(M.mergeEvents([], [e(1), e(2)]).map((x) => x.seq), [1, 2]);
  assert.deepEqual(M.mergeEvents([e(1), e(2)], [e(2), e(3), e(4)]).map((x) => x.seq), [1, 2, 3, 4], "a re-delivered line is dropped");
  assert.deepEqual(M.mergeEvents([e(3)], [e(1), e(2)]).map((x) => x.seq), [1, 2, 3], "order is by seq, not arrival");
  assert.deepEqual(M.mergeEvents([e(1)], undefined).map((x) => x.seq), [1]);
  const many = M.mergeEvents([], Array.from({ length: 7 }, (_, i) => e(i + 1)), 5);
  assert.deepEqual(many.map((x) => x.seq), [3, 4, 5, 6, 7], "capped to the newest");
  assert.deepEqual(M.mergeEvents([e(1)], [{ no: "seq" }, null]).map((x) => x.seq), [1], "garbage is ignored, not thrown");
  assert.equal(M.isOwnerAction("room r_1 (a) removed by owner with 1 device(s)"), true);
  assert.equal(M.isOwnerAction("device d_1 (phone) withdrawn to read by owner"), true);
  assert.equal(M.isOwnerAction("agent r_1 (a) connected"), false);
  assert.equal(M.isOwnerAction(undefined), false);
});

test("model: the gate's answers are told apart for the owner, and polling only runs when it should", () => {
  assert.match(M.errorText(401, { error: "account token required" }), /Token/);
  assert.match(M.errorText(404, null), /Không tìm thấy/);
  assert.match(M.errorText(422, { error: "act is granted by the host at pairing" }), /granted by the host/, "the gate's own reason is kept");
  assert.match(M.errorText(429, {}), /Quá nhanh/);
  assert.match(M.errorText(400, { error: "name must be 1-64" }), /1-64/);
  assert.equal(M.errorText(500, null), "Lỗi 500");
  assert.equal(M.pollIntervalMs({ visible: true, signedIn: true }), M.POLL_MS);
  assert.equal(M.POLL_MS, 4000);
  assert.equal(M.pollIntervalMs({ visible: false, signedIn: true }), 0, "a hidden tab does not poll");
  assert.equal(M.pollIntervalMs({ visible: true, signedIn: false }), 0, "a signed-out page does not poll");

  const o = { counts: { rooms: 5, devices: 13, agentsOnline: 3, devicesLive: 4, pendingCodes: 2 }, gate: { version: "0.14.0", uptimeSec: 3723, startedAt: "2026-11-24T12:00:00Z", ssh: { enabled: true, publicPort: 2299 }, push: true, web: true } };
  assert.deepEqual(M.countCards(o), [
    { label: "Máy", value: 5, note: "3 publisher đang nối" },
    { label: "Thiết bị", value: 13, note: "4 đang nối" },
    { label: "Mã ghép chờ", value: 2, note: "cần duyệt" },
  ]);
  assert.equal(M.countCards({ counts: { pendingCodes: 0 } })[2].note, "không có");
  const facts = M.gateFacts(o.gate);
  assert.deepEqual(facts[0], ["Phiên bản", "0.14.0"]);
  assert.deepEqual(facts[3], ["SSH-leg", "bật · cổng công khai 2299"]);
  assert.deepEqual(M.gateFacts({ ssh: { enabled: false } })[3], ["SSH-leg", "tắt"]);
  // G1: a blocked key is an address, or a device scope; the card says which, and never a secret.
  assert.deepEqual(M.blockedText("203.0.113.9"), { kind: "địa chỉ", what: "203.0.113.9" });
  assert.deepEqual(M.blockedText("d_1a2b3c4d@203.0.113.9"), { kind: "thiết bị", what: "203.0.113.9", device: "d_1a2b3c4d" });
  assert.deepEqual(M.blockedText(""), { kind: "địa chỉ", what: "" });
  assert.deepEqual(M.blockedText(undefined), { kind: "địa chỉ", what: "?" });
  assert.equal(M.roomStateText({ connected: true, host: { version: "0.14.0" } }), "publisher online · bản 0.14.0");
  assert.equal(M.roomStateText({ connected: true, host: null }), "publisher online · chưa báo phiên bản");
  assert.equal(M.roomStateText({ connected: false }), "publisher offline");
  assert.match(M.removeRoomText({ name: "old", devices: { total: 3 } }), /«old» cùng 3 thiết bị\?/);
  assert.match(M.removeRoomText({ name: "old", devices: { total: 0 } }), /«old»\?/, "no device count when there are none");
  assert.match(M.withdrawText({ name: "tablet", roomName: "laptop" }), /«tablet» \(máy laptop\)/);
  assert.match(M.revokeText({ name: "tablet", roomName: "laptop" }), /vĩnh viễn/);
});

test("uplift: the gate's health reads in the owner's words, and the test ring is a guarded owner write", () => {
  assert.equal(M.refusalText(undefined), "—", "a gate older than 0.15.0 said nothing; that is shown, not invented");
  assert.equal(M.refusalText({ refused: { total: 12, blocked: 1, hello: 10, timeout: 0, rate: 1 } }), "12 (1 bị chặn, 10 sai token, 0 quá hạn, 1 quá nhanh)");
  const facts = M.gateFacts({ health: { refused: { total: 12, blocked: 1, hello: 10, timeout: 0, rate: 1 }, blockedNow: 1, node: "v22.23.5" } });
  assert.deepEqual(facts.slice(0, 4), M.gateFacts({ ssh: { enabled: false } }).slice(0, 3).concat([["SSH-leg", "tắt"]]).slice(0, 3).concat([facts[3]]).slice(0, 4), "the facts that were there keep their places");
  assert.deepEqual(facts.slice(7), [
    ["Từ chối từ lúc khởi động", "12 (1 bị chặn, 10 sai token, 0 quá hạn, 1 quá nhanh)"],
    ["Đang chặn", "1 địa chỉ"],
    ["Node", "v22.23.5"],
  ]);
  assert.deepEqual(M.gateFacts({}).slice(7), [["Từ chối từ lúc khởi động", "—"], ["Đang chặn", "0 địa chỉ"], ["Node", "?"]]);
  // gate-identity 02: the two fingerprints an owner compares, each where it belongs — the gate's own SSH
  // host key among the gate's facts, each host's E2E key under its name. Only in the one shape.
  const fp = "SHA256:" + "d".repeat(43);
  assert.deepEqual(M.gateFacts({ ssh: { enabled: true, publicPort: 2299, hostKeyFp: fp } }).slice(3, 5), [["SSH-leg", "bật · cổng công khai 2299"], ["Khoá SSH host của gate", fp]]);
  assert.equal(M.gateFacts({ ssh: { enabled: true } })[4][1], "—", "a gate that does not say");
  assert.equal(M.gateFacts({ ssh: { enabled: true, hostKeyFp: "md5:12:34" } })[4][1], "—", "or says it in another shape");
  assert.equal(M.hostKeyText(fp), `E2E key ${fp}`);
  assert.equal(M.hostKeyText(undefined), null, "a host that said nothing gets no line at all");
  assert.equal(M.hostKeyText("SHA256:short"), null);
  assert.match(codeOnly(read("admin.js")), /M\.hostKeyText\(r\.host\?\.e2eFp\)/, "the rooms table shows each host's E2E key under its name");
  const src = codeOnly(read("admin.js"));
  assert.match(src, /button\("Gửi thử", "push-test", d\.id/, "the ring sits on the rows that hold a subscription");
  assert.match(src, /api\("\/v1\/admin\/push-test", \{ method: "POST", body: \{ device: id \} \}\)/, "and is a POST owner write through the one fetch site");
});

// ---- G2: sign-in keys on the admin page ------------------------------------------------------------------

type Keyish = { extractable: boolean; usages: string[] };
type SignPub = { kty: "EC"; crv: "P-256"; x: string; y: string };
interface DeviceKeyModule {
  newSignInKey(): Promise<{ privateKey: Keyish; pub: SignPub; kid: string; at: string }>;
  prove(privateKey: Keyish, fields: readonly string[]): Promise<string>;
}
const web = (await import(new URL("../src/web/devicekey.js", import.meta.url).href)) as DeviceKeyModule;

test("model (G2): three identities, a key's lines, the words for forgetting one and for the gate's refusal", () => {
  const d = (over: Record<string, unknown>) => ({ name: "Laptop", roomName: "host", scope: "act", ...over });
  assert.equal(M.identityText(d({})), "mật khẩu", "a gate older than G2 says neither: a password device");
  assert.equal(M.identityText(d({ signKeys: [], keyOnly: false })), "mật khẩu");
  assert.equal(M.identityText(d({ signKeys: [{ kid: "k_1" }], keyOnly: false })), "mật khẩu + khoá");
  assert.equal(M.identityText(d({ signKeys: [{ kid: "k_1" }, { kid: "k_2" }], keyOnly: false })), "mật khẩu + khoá", "two keys read the same");
  assert.equal(M.identityText(d({ signKeys: [{ kid: "k_1" }], keyOnly: true })), "chỉ khoá");
  assert.match(M.identityText(d({ signKeys: [], keyOnly: true })), /^chỉ khoá · không còn khoá nào/, "said, not hidden");
  assert.equal(M.signKeyCount(undefined), 0);
  assert.equal(M.signKeyCount({ signKeys: "nope" as unknown as [] }), 0, "a malformed list is no key");

  const made = "2026-12-06T10:11:12Z", used = "2026-12-07T09:08:07Z";
  assert.deepEqual(M.signKeyLines(d({ signKeys: [{ kid: "k_abc", name: "iPhone", at: made, lastUsedAt: null }, { kid: "k_def", name: "", at: made, lastUsedAt: used }] })), [
    { kid: "k_abc", name: "iPhone", created: `tạo ${M.fmtDateTime(made)}`, lastUsed: "dùng lần cuối chưa dùng" },
    { kid: "k_def", name: "không tên", created: `tạo ${M.fmtDateTime(made)}`, lastUsed: `dùng lần cuối ${M.fmtDateTime(used)}` },
  ]);
  assert.deepEqual(M.signKeyLines(d({})), [], "no keys, no lines");

  const forget = M.forgetText({ kid: "k_abc", name: "iPhone", at: made }, d({ name: "Laptop", roomName: "host" }));
  assert.match(forget, /k_abc/);
  assert.match(forget, /«iPhone»/);
  assert.match(forget, /thiết bị «Laptop» \(máy host\)/);
  assert.match(forget, /Không hoàn tác/);
  assert.equal(M.lastCredentialText(d({ name: "Tablet" })), "«Tablet» chỉ còn cách vào này — thu hồi thiết bị thay vì quên khoá.");
  assert.equal(M.errorText(409, { error: "last credential: revoke the device instead" }), "last credential: revoke the device instead", "the gate's reason is kept");
  assert.match(M.errorText(409, null), /Xung đột/);
});

test("client (G2): the Danh tính column, the sign-in key panel and its one DELETE; both panels span the columns", () => {
  const src = codeOnly(read("admin.js"));
  const html = read("admin.html");
  assert.match(src, /const DEVICE_COLUMNS = \["Thiết bị", "Máy", "Scope", "Danh tính", "Đang nối", "Thấy lần cuối", ""\];/);
  assert.match(src, /td\("identity", M\.identityText\(d\)\)/, "the column shows the model's text");
  // Both panels under a row span the table: seven columns now, and nothing else is ever spanned.
  assert.deepEqual([...src.matchAll(/colspan: "(\d+)"/g)].map((m) => m[1]), ["7", "7"]);
  // One way to forget a key: the owner's DELETE through the one fetch site, behind the confirmation.
  assert.equal([...src.matchAll(/\/v1\/device\/signkey/g)].length, 1, "one mention of the route");
  assert.match(src, /api\("\/v1\/device\/signkey", \{ method: "DELETE", body: \{ device: id, kid: key\.kid \} \}\)/);
  assert.ok(src.includes("window.confirm(M.forgetText(key, device))"), "the confirmation names the key and the device");
  assert.match(src, /button\("Quên", "signkey-forget", d\.id, \{ class: "link danger", "data-kid": k\.kid/, "each listed key has its Quên");
  assert.match(src, /button\(signKeys \? `Khoá đăng nhập \(\$\{signKeys\}\)` : "Khoá đăng nhập", "signkeys-toggle", d\.id/, "the count is on the button");
  assert.ok(!src.includes('method: "POST"') || !/api\("\/v1\/device\/signkey"[^)]*POST/.test(src), "nothing here adds a key: the device attaches its own");
  assert.match(src, /e\.status !== 409/, "the gate's last-credential refusal is told apart");
  assert.match(src, /M\.lastCredentialText\(device\)/);
  // A kid is an id, not a secret, but it stays out of storage and URLs all the same.
  assert.ok(!/localStorage\.\w+Item\([^)]*kid/.test(src));
  assert.ok(!/[?&]kid=/.test(src));
  // The page explains the column, and "Key (n)" is still the SSH key count.
  assert.match(html, /id="devices-note"/);
  assert.match(html, /Danh tính — cách thiết bị vào/);
  assert.match(html, /«Khoá đăng nhập \(n\)» liệt kê các khoá để quên; «Key \(n\)» là khoá SSH/);
  assert.match(src, /button\(d\.keys \? `Key \(\$\{d\.keys\}\)` : "Key", "keys-toggle", d\.id/, "the SSH key button is as it was");
});

// ---- a stand-in DOM for admin.js, built from admin.html itself ----
// Enough of a DOM for what admin.js does: nodes built by `el()`, text set, listeners added, and delegation — a
// click on a button inside #devices bubbles to #devices' handler with `ev.target` the button. Built from the real
// admin.html, so every id, `data-view` and nav button the script looks for is the page's own.
abstract class SNode {
  parentNode: SElement | null = null;
  abstract get textContent(): string;
}
class SText extends SNode {
  data: string;
  constructor(data: string) {
    super();
    this.data = data;
  }
  get textContent() {
    return this.data;
  }
}
const VOID = new Set(["meta", "link", "input", "br", "img", "hr"]);
const dashToCamel = (k: string) => k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
class SElement extends SNode {
  tagName: string;
  attrs = new Map<string, string>();
  children: SNode[] = [];
  handlers = new Map<string, Array<(ev: Record<string, unknown>) => unknown>>();
  dataset: Record<string, string> = {};
  hidden = false;
  value = "";
  checked = false;
  disabled = false;
  scrollHeight = 0;
  scrollTop = 0;
  clientHeight = 0;
  constructor(tag: string) {
    super();
    this.tagName = tag.toUpperCase();
  }
  get id() {
    return this.attrs.get("id") ?? "";
  }
  get className() {
    return this.attrs.get("class") ?? "";
  }
  set className(v: string) {
    this.attrs.set("class", v);
  }
  get textContent() {
    return this.children.map((c) => c.textContent).join("");
  }
  set textContent(v: string) {
    this.replaceChildren(...(String(v) === "" ? [] : [new SText(String(v))]));
  }
  get classList() {
    const set = () => new Set(this.className.split(/\s+/).filter(Boolean));
    const write = (s: Set<string>) => void (this.className = [...s].join(" "));
    return {
      toggle: (c: string, force?: boolean) => {
        const s = set();
        const on = force === undefined ? !s.has(c) : force;
        if (on) s.add(c);
        else s.delete(c);
        write(s);
        return on;
      },
      add: (...cs: string[]) => void write(new Set([...set(), ...cs])),
      remove: (...cs: string[]) => void write(new Set([...set()].filter((c) => !cs.includes(c)))),
      contains: (c: string) => set().has(c),
    };
  }
  setAttribute(k: string, v: unknown) {
    this.attrs.set(k, String(v));
    if (k === "id") byId.set(String(v), this);
    if (k.startsWith("data-")) this.dataset[dashToCamel(k.slice(5))] = String(v);
  }
  getAttribute(k: string) {
    return this.attrs.get(k) ?? null;
  }
  append(...nodes: unknown[]) {
    for (const n of nodes.flat(Infinity) as SNode[]) {
      const c = typeof n === "string" ? new SText(n) : n;
      const parent = c.parentNode as SElement | null;
      if (parent) parent.children = parent.children.filter((x) => x !== c);
      c.parentNode = this;
      this.children.push(c);
    }
  }
  appendChild(c: SNode) {
    this.append(c);
    return c;
  }
  replaceChildren(...nodes: unknown[]) {
    for (const c of this.children) c.parentNode = null;
    this.children = [];
    this.append(...nodes);
  }
  addEventListener(type: string, fn: (ev: Record<string, unknown>) => unknown) {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), fn]);
  }
  /** An event here, bubbling up: what a click on a button inside #devices does. Resolves when every listener has. */
  dispatch(type: string, init: Record<string, unknown> = {}): Promise<unknown> {
    const ev: { type: string; target: SNode; currentTarget: unknown; defaultPrevented: boolean; preventDefault(): void; [k: string]: unknown } = { type, target: this, currentTarget: null, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...init };
    const done: unknown[] = [];
    for (let n: SNode | null = this; n; n = n.parentNode) {
      if (!(n instanceof SElement)) continue;
      ev.currentTarget = n;
      for (const fn of n.handlers.get(type) ?? []) done.push(fn(ev));
    }
    return Promise.all(done);
  }
  click() {
    return this.dispatch("click");
  }
  matches(compound: string): boolean {
    const m = /^([a-zA-Z0-9]*)((?:\[[^\]]+\])*)$/.exec(compound);
    if (!m) return false;
    if (m[1] && m[1].toUpperCase() !== this.tagName) return false;
    for (const a of m[2]!.matchAll(/\[([^\]=]+)(?:=['"]?([^'"\]]+)['"]?)?\]/g)) {
      if (!this.attrs.has(a[1]!)) return false;
      if (a[2] !== undefined && this.attrs.get(a[1]!) !== a[2]) return false;
    }
    return true;
  }
  closest(selector: string): SElement | null {
    const parts = selector.trim().split(/\s+/);
    for (let n: SNode | null = this; n; n = n.parentNode) {
      if (!(n instanceof SElement) || !n.matches(parts.at(-1)!)) continue;
      let ok = true;
      let p = n.parentNode;
      for (const part of parts.slice(0, -1).reverse()) {
        while (p && !(p instanceof SElement && p.matches(part))) p = p.parentNode;
        if (!p) {
          ok = false;
          break;
        }
        p = p.parentNode;
      }
      if (ok) return n;
    }
    return null;
  }
  *descendants(): Generator<SElement> {
    for (const c of this.children) {
      if (c instanceof SElement) {
        yield c;
        yield* c.descendants();
      }
    }
  }
  querySelectorAll(selector: string): SElement[] {
    return [...this.descendants()].filter((d) => d.closest(selector) === d);
  }
  querySelector(selector: string): SElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}
let byId = new Map<string, SElement>();

/** admin.html as a tree, plus the `document` admin.js talks to. */
function page(html: string) {
  byId = new Map();
  const root = new SElement("html");
  const stack: SElement[] = [root];
  const text = html.replace(/<!--[\s\S]*?-->/g, "");
  for (const tok of text.matchAll(/<\/?([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g)) {
    if (tok[3] !== undefined) {
      if (tok[3].trim()) stack.at(-1)!.append(new SText(tok[3]));
      continue;
    }
    if (tok[0]!.startsWith("</")) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const el = new SElement(tok[1]!);
    for (const a of tok[2]!.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*"([^"]*)")?/g)) el.setAttribute(a[1]!, a[2] ?? "");
    stack.at(-1)!.append(el);
    if (!VOID.has(tok[1]!.toLowerCase())) stack.push(el);
  }
  const document = {
    hidden: false,
    body: root.querySelector("body"),
    getElementById: (id: string) => byId.get(id) ?? null,
    createElement: (tag: string) => new SElement(tag),
    createTextNode: (s: string) => new SText(s),
    querySelectorAll: (selector: string) => root.querySelectorAll(selector),
    addEventListener: (type: string, fn: (ev: unknown) => unknown) => root.addEventListener(type, fn as (ev: Record<string, unknown>) => unknown),
  };
  return { root, document, byId };
}

/** admin.js, verbatim, in a fresh context in front of `base`, signed in with `token`. `answer` decides confirms. */
function launchAdmin(o: { base: string; token: string; answer: () => boolean; calls: { path: string; method: string; body: unknown }[]; confirms: string[] }) {
  const { document, byId: ids } = page(read("admin.html"));
  const rows = new Map<string, string>([["herdgate.token", o.token]]);
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let stopped = false;
  const setTimer = (fn: () => void, ms?: number) => {
    if (stopped) return 0;
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
    return t;
  };
  const localStorage = {
    getItem: (k: string) => rows.get(k) ?? null,
    setItem: (k: string, v: string) => void rows.set(k, String(v)),
    removeItem: (k: string) => void rows.delete(k),
    rows,
  };
  const fetchTap = (path: string, init: RequestInit = {}) => {
    o.calls.push({ path: String(path), method: String(init.method ?? "GET"), body: typeof init.body === "string" ? JSON.parse(init.body) : null });
    return fetch(o.base + path, init);
  };
  const window = {
    confirm: (message: string) => (o.confirms.push(message), o.answer()),
    prompt: () => null,
  };
  runInNewContext(read("admin.js").replace(/^import .*$/gm, ""), { M, Node: SNode, document, window, localStorage, fetch: fetchTap, setTimeout: setTimer, clearTimeout: (t: ReturnType<typeof setTimeout>) => (timers.delete(t), clearTimeout(t)), console });
  const devices = () => {
    const table = ids.get("devices")!.children[0] as SElement | undefined;
    const body = table?.children[1] as SElement | undefined;
    return (body?.children ?? []).filter((c): c is SElement => c instanceof SElement && c.tagName === "TR");
  };
  const cells = (row: SElement): SElement[] => row.children.filter((c): c is SElement => c instanceof SElement && c.tagName === "TD");
  const buttons = (row: SElement) => row.querySelectorAll("button[data-act]");
  return {
    ids, devices, cells, buttons, calls: o.calls, confirms: o.confirms, localStorage,
    /** No more polling, nothing left to wait for. */
    stop: () => {
      stopped = true;
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    },
  };
}
async function until(what: () => boolean | Promise<boolean>, because: string, ms = 10_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await what()) return;
    await delay(20);
  }
  assert.fail(`timed out waiting for ${because}`);
}
type Recv = Record<string, any>;
async function expect(sock: DeviceSock, t: string): Promise<Recv> {
  for (;;) {
    const m = await sock.next();
    if (m.t === t) return m;
    if (m.t === "_closed") throw new Error(`closed while waiting for ${t}`);
  }
}

test("admin (G2) against a loopback gate: the column reads the record, the panel lists the keys, Quên forgets one — and the gate's last-credential refusal stays on the panel", async (t) => {
  const ACCOUNT = "web-admin-g2-owner-token-not-for-production";
  const logs: string[] = [];
  const cloud = await startCloud({ accounts: [{ id: "acct", name: "owner", token: ACCOUNT }], log: (l) => logs.push(l) });
  const base = `http://127.0.0.1:${cloud.port}`;
  const wsUrl = base.replace("http", "ws");
  const json = { "content-type": "application/json", authorization: `Bearer ${ACCOUNT}` };
  const post = async (path: string, body: unknown) => {
    const r = await fetch(base + path, { method: "POST", headers: json, body: JSON.stringify(body) });
    assert.equal(r.status, 200, `${path}: ${await r.clone().text()}`);
    return r.json() as Promise<Record<string, any>>;
  };
  const sockets: DeviceSock[] = [];
  const sock = (url: string) => {
    const s = new DeviceSock(url);
    sockets.push(s);
    return s;
  };
  t.after(async () => {
    sockets.forEach((s) => s.close());
    await cloud.close();
  });
  // A room whose host says yes to act pairings.
  const { code } = await post("/v1/agent/code", { name: "host" });
  const { roomId } = await post("/v1/agent/approve", { code });
  const status = await (await fetch(`${base}/v1/agent/code/${code}/status`, { headers: { authorization: json.authorization } })).json() as { roomToken: string };
  const agent = sock(wsUrl + "/v1/agent/ws");
  await agent.send({ t: "hello", roomToken: status.roomToken, info: { name: "host", version: "test" } });
  assert.equal((await expect(agent, "hello")).t, "hello");
  void (async () => {
    for (;;) {
      const m = await agent.next(3_600_000);
      if (m.t === "_closed") return;
      if (m.t === "pair.request") await agent.send({ t: "pair.response", requestId: m.requestId, ok: true });
    }
  })();
  const pairAct = async (name: string) => {
    const owner = sock(wsUrl + "/v1/device/ws");
    await owner.hello({ accountToken: ACCOUNT, name: "owner" });
    await owner.send({ t: "pair.begin", roomId, name, scope: "act" });
    const granted = await expect(owner, "pair.granted");
    owner.close();
    return { id: String(granted.device.id), secret: String(granted.deviceSecret) };
  };
  /** A device online by password with a fresh sign-in key attached, the way a browser does it. */
  const withKey = async (name: string) => {
    const device = await pairAct(name);
    const key = await web.newSignInKey();
    const s = sock(wsUrl + "/v1/device/ws");
    assert.equal((await s.hello({ device: device.id, deviceSecret: device.secret, name })).t, "hello");
    await s.send({ t: "key.challenge", kid: key.kid });
    const c = await expect(s, "key.challenge");
    await s.send({ t: "key.add", key: { kid: key.kid, alg: "ES256", pub: key.pub }, name, challengeId: c.challengeId, sig: await web.prove(key.privateKey, ["key.add", device.id, key.kid, c.challengeId, c.challenge]) });
    assert.equal((await expect(s, "key.added")).t, "key.added");
    return { ...device, key, sock: s };
  };
  const a = await withKey("Laptop");
  // Key-only: on a NEW connection (the socket that added the key may not drop the password), in by the key itself.
  const b = await withKey("iPhone");
  await b.sock.close();
  const byKey = sock(wsUrl + "/v1/device/ws");
  await byKey.send({ t: "hello", device: b.id, kid: b.key.kid });
  const ch = await expect(byKey, "hello.challenge");
  await byKey.send({ t: "hello.prove", challengeId: ch.challengeId, sig: await web.prove(b.key.privateKey, ["device.hello", b.id, b.key.kid, ch.challengeId, ch.challenge]) });
  assert.equal((await expect(byKey, "hello")).device.id, b.id);
  await byKey.send({ t: "secret.drop" });
  assert.equal((await expect(byKey, "secret.dropped")).t, "secret.dropped");

  let answer = false;
  const calls: { path: string; method: string; body: unknown }[] = [];
  const confirms: string[] = [];
  const ui = launchAdmin({ base, token: ACCOUNT, answer: () => answer, calls, confirms });
  t.after(() => ui.stop());
  try {
    await until(() => ui.devices().length === 2, "the devices table with both devices");
    const head = (((ui.ids.get("devices")!.children[0] as SElement).children[0] as SElement).children[0] as SElement).children.map((c) => c.textContent); // div → table → thead → tr
    assert.deepEqual(head, ["Thiết bị", "Máy", "Scope", "Danh tính", "Đang nối", "Thấy lần cuối", ""]);
    const rowOf = (id: string) => ui.devices().find((r) => ui.cells(r)[0]!.textContent.includes(id))!;
    assert.equal(ui.cells(rowOf(a.id))[3]!.textContent, "mật khẩu + khoá");
    assert.equal(ui.cells(rowOf(b.id))[3]!.textContent, "chỉ khoá");
    assert.equal(ui.ids.get("devices-note")!.hidden, false, "the page explains the column");
    // The panel: the key, its name, when, "chưa dùng".
    const toggleA = ui.buttons(rowOf(a.id)).find((b) => b.dataset.act === "signkeys-toggle")!;
    assert.equal(toggleA.textContent, `Khoá đăng nhập (1)`);
    assert.equal(ui.buttons(rowOf(a.id)).find((x) => x.dataset.act === "keys-toggle")!.textContent, "Key", "the SSH key button is as it was");
    await toggleA.click();
    const afterA = () => ui.devices()[ui.devices().indexOf(rowOf(a.id)) + 1]!;
    assert.match(afterA().textContent, new RegExp(`^${a.key.kid}`.replace(/[+]/g, "\\+")), "the panel sits under the row, opening with the kid");
    assert.ok(afterA().textContent.includes("Laptop") && afterA().textContent.includes("chưa dùng"), afterA().textContent);
    // Declined: nothing is asked of the gate.
    const quên = afterA().querySelector("button[data-act=signkey-forget]")!;
    await quên.click();
    assert.equal(confirms.length, 1);
    assert.match(confirms[0]!, new RegExp(a.key.kid));
    assert.match(confirms[0]!, /thiết bị «Laptop»/);
    assert.equal(calls.filter((c) => c.method === "DELETE").length, 0, "declined: no request");
    assert.equal(ui.cells(rowOf(a.id))[3]!.textContent, "mật khẩu + khoá");
    // Agreed: the gate forgets it, the row reads "mật khẩu", the panel says there is none.
    answer = true;
    await quên.click();
    await until(() => ui.cells(rowOf(a.id))[3]!.textContent === "mật khẩu", "the row to read mật khẩu");
    const del = calls.filter((c) => c.method === "DELETE");
    assert.deepEqual(del.map((c) => [c.path, c.body]), [["/v1/device/signkey", { device: a.id, kid: a.key.kid }]], "the owner's DELETE, and nothing else");
    assert.ok(logs.includes(`device ${a.id} removed key ${a.key.kid} by owner`), logs.join("\n"));
    assert.ok(afterA().textContent.includes("chưa có khoá đăng nhập"), afterA().textContent);
    assert.equal(ui.buttons(rowOf(a.id)).find((x) => x.dataset.act === "signkeys-toggle")!.textContent, "Khoá đăng nhập", "the count is gone");
    assert.match(ui.ids.get("toast")!.textContent, /Quên khoá đăng nhập .* — xong/);
    assert.equal(ui.ids.get("toast")!.hidden, false);

    // The key-only device: the gate keeps its only way in, and the panel says so where the owner looks.
    const toggleB = ui.buttons(rowOf(b.id)).find((x) => x.dataset.act === "signkeys-toggle")!;
    await toggleB.click();
    const afterB = () => ui.devices()[ui.devices().indexOf(rowOf(b.id)) + 1]!;
    await afterB().querySelector("button[data-act=signkey-forget]")!.click();
    await until(() => afterB().textContent.includes("chỉ còn cách vào này"), "the gate's refusal on the panel");
    assert.ok(afterB().textContent.includes("«iPhone» chỉ còn cách vào này — thu hồi thiết bị thay vì quên khoá."), afterB().textContent);
    assert.equal(ui.cells(rowOf(b.id))[3]!.textContent, "chỉ khoá", "the row is as it was");
    assert.ok(!logs.includes(`device ${b.id} removed key`), "nothing was forgotten");
    const overview = await (await fetch(`${base}/v1/admin/overview`, { headers: { authorization: json.authorization } })).json() as { devices: { id: string; signKeys: unknown[]; keyOnly: boolean }[] };
    assert.deepEqual(overview.devices.filter((d) => d.id === b.id).map((d) => [d.keyOnly, d.signKeys.length]), [[true, 1]]);
    assert.doesNotMatch(ui.ids.get("toast")!.textContent, /thất bại|last credential/, "a refusal said on the panel is not also toasted");
    // ...and the device still gets in by that key.
    const again = sock(wsUrl + "/v1/device/ws");
    await again.send({ t: "hello", device: b.id, kid: b.key.kid });
    const c2 = await expect(again, "hello.challenge");
    await again.send({ t: "hello.prove", challengeId: c2.challengeId, sig: await web.prove(b.key.privateKey, ["device.hello", b.id, b.key.kid, c2.challengeId, c2.challenge]) });
    assert.equal((await expect(again, "hello")).device.id, b.id);
    // Any other refusal is a toast, never the panel's "only way in" note: a key forgotten elsewhere (here by the owner's
    // own API call) and still listed by this page's last overview.
    const c = await withKey("Tablet");
    await ui.ids.get("refresh")!.click();
    // (Rows with seven cells are devices; an open panel is one wide cell.)
    await until(() => ui.devices().filter((r) => ui.cells(r).length === 7).length === 3, "the third device");
    const gone = await fetch(`${base}/v1/device/signkey`, { method: "DELETE", headers: json, body: JSON.stringify({ device: c.id, kid: c.key.kid }) });
    assert.equal(gone.status, 200, await gone.text());
    await ui.buttons(rowOf(c.id)).find((x) => x.dataset.act === "signkeys-toggle")!.click();
    const afterC = () => ui.devices()[ui.devices().indexOf(rowOf(c.id)) + 1]!;
    await afterC().querySelector("button[data-act=signkey-forget]")!.click();
    await until(() => /thất bại/.test(ui.ids.get("toast")!.textContent!), "the refusal as a toast");
    assert.match(ui.ids.get("toast")!.textContent!, /Không tìm thấy/, ui.ids.get("toast")!.textContent!);
    assert.ok(!afterC().textContent.includes("chỉ còn cách vào này"), `a 404 is not the last-credential note: ${afterC().textContent}`);
    // The third DELETE this page asked for: Laptop's (forgotten), iPhone's (refused 409), now Tablet's (answered 404).
    assert.deepEqual(calls.filter((x) => x.method === "DELETE").map((x) => x.body), [{ device: a.id, kid: a.key.kid }, { device: b.id, kid: b.key.kid }, { device: c.id, kid: c.key.kid }]);
    assert.deepEqual([...ui.localStorage.rows.keys()], ["herdgate.token"], "the token is the only thing in storage");
  } finally {
    ui.stop();
  }
});
