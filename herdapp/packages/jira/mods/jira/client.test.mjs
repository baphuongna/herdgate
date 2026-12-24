import test from "node:test";
import assert from "node:assert/strict";
import { COMMENTS, DETAIL_FIELDS, LIST_FIELDS, MAX_ITEMS, base64 } from "./core.js";
import { JiraError, createJira, encodeQuery } from "./client.js";

const CLOUD = { site: "https://example.atlassian.net", type: "cloud", email: "me@example.co", project: "WEB" };
const SERVER = { site: "https://jira.corp.example/jira", type: "server", email: "", project: "" };
const NOW = Date.parse("2026-12-20T12:00:00.000Z");

// A Jira that answers from a handler, remembering every request it had.
function fake(handler, { token = async () => ({ value: "tok-1", source: "env" }) } = {}) {
  const calls = [];
  const fetch = async (url, options) => {
    const u = new URL(url);
    calls.push({ path: u.pathname.replace(/^(?:.*?\/)?rest\/api\/[23]/, ""), query: Object.fromEntries(u.searchParams), method: options.method, headers: options.headers, body: options.body === undefined ? undefined : JSON.parse(options.body) });
    const r = await handler(calls[calls.length - 1], u);
    if (r instanceof Error) throw r;
    const status = r.status ?? 200;
    return { status, ok: status < 400, url: r.url ?? url, text: async () => (r.text !== undefined ? r.text : JSON.stringify(r.json ?? null)) };
  };
  const race = (promise) => promise;
  const jira = createJira({ config: CLOUD, token, fetch, race });
  return { jira, calls, fetch, race };
}

const cloudPage = (keys, nextPageToken, isLast) => ({ json: { issues: keys.map((key) => ({ key, fields: { summary: key } })), ...(nextPageToken ? { nextPageToken } : {}), isLast } });
const serverPage = (keys, startAt, total, maxResults = 100) => ({ json: { issues: keys.map((key) => ({ key, fields: { summary: key } })), startAt, total, maxResults } });
const keys = (n, from = 1) => Array.from({ length: n }, (_, i) => `WEB-${from + i}`);

test("Cloud is asked with Basic auth of email and token, Server with a Bearer token; the token is read once", async () => {
  const c = fake(({ path }) => (path === "/myself" ? { json: { accountId: "5b10a2", displayName: "Ada" } } : { json: { values: [] } }));
  assert.deepEqual(await c.jira.myself(), { id: "5b10a2", name: "Ada", email: null, active: true });
  await c.jira.sprintField();
  const h = c.calls[0];
  assert.equal(h.method, "GET");
  assert.equal(h.headers.Accept, "application/json");
  assert.equal(h.headers.Authorization, `Basic ${base64("me@example.co:tok-1")}`);
  assert.equal(h.headers["Content-Type"], undefined);
  assert.equal(c.calls[1].headers.Authorization, h.headers.Authorization);
  assert.equal(c.calls[0].path, "/myself");

  const s = fake(() => ({ json: { name: "ada", displayName: "Ada" } }));
  const serverJira = createJira({ config: SERVER, token: async () => ({ value: "pat-1" }), fetch: s.fetch, race: s.race });
  assert.deepEqual(await serverJira.myself(), { id: "ada", name: "Ada", email: null, active: true });
  assert.equal(s.calls[0].headers.Authorization, "Bearer pat-1");
  assert.equal(serverJira.kind, "server");
  assert.equal(serverJira.browse("WEB-1"), "https://jira.corp.example/jira/browse/WEB-1");
  assert.equal(c.jira.browse("WEB-1"), "https://example.atlassian.net/browse/WEB-1");
});

test("without a token nothing is asked, and the error says so", async () => {
  const c = fake(() => ({ json: {} }), { token: async () => null });
  await assert.rejects(c.jira.myself(), (e) => e instanceof JiraError && e.kind === "missing-token" && e.message === "No Jira API token");
  assert.equal(c.calls.length, 0);
});

test("a Cloud search pages by token until isLast, with the JQL in a POST body", async () => {
  const c = fake(({ body }) => (body.nextPageToken === "t2" ? cloudPage(keys(20, 121), null, true) : body.nextPageToken === "t1" ? cloudPage(keys(60, 61), "t2", false) : cloudPage(keys(60, 1), "t1", false)));
  const found = await c.jira.search("assignee = currentUser()");
  assert.deepEqual(found.map((i) => i.key).slice(0, 2), ["WEB-1", "WEB-2"]);
  assert.equal(found.length, 140);
  assert.deepEqual(c.calls.map((x) => [x.method, x.path, x.body.nextPageToken ?? null]), [["POST", "/search/jql", null], ["POST", "/search/jql", "t1"], ["POST", "/search/jql", "t2"]]);
  assert.deepEqual(c.calls[0].body, { jql: "assignee = currentUser()", fields: LIST_FIELDS, maxResults: 100 });
  assert.equal(c.calls[0].headers["Content-Type"], "application/json");
  assert.equal(c.calls[0].query.jql, undefined);
  assert.equal(found[0].url, "https://example.atlassian.net/browse/WEB-1");
});

test("a Server search pages by offset until total, with the JQL in the query", async () => {
  let n = 0;
  const c = fake(() => [serverPage(keys(100), 0, 130), serverPage(keys(30, 101), 100, 130)][n++]);
  const jira = createJira({ config: SERVER, token: async () => ({ value: "pat" }), fetch: c.fetch, race: c.race });
  const found = await jira.search("watcher = currentUser()", ["summary"]);
  assert.equal(found.length, 130);
  assert.deepEqual(c.calls.map((x) => [x.method, x.path, x.query.startAt ?? null, x.query.jql]), [["GET", "/search", null, "watcher = currentUser()"], ["GET", "/search", "100", "watcher = currentUser()"]]);
  assert.deepEqual([c.calls[0].query.fields, c.calls[0].query.maxResults, c.calls[0].body], ["summary", "100", undefined]);
  // Exactly full pages end at total: no request past the end.
  n = 0;
  const full = fake(() => [serverPage(keys(100), 0, 200), serverPage(keys(100, 101), 100, 200)][n++]);
  const j2 = createJira({ config: SERVER, token: async () => ({ value: "pat" }), fetch: full.fetch, race: full.race });
  assert.equal((await j2.search("x")).length, 200);
  assert.equal(full.calls.length, 2);
});

test("a search stops at MAX_ITEMS without asking for what it would drop, at an empty page, and at a page limit whatever the token says", async () => {
  const endless = fake(() => cloudPage(keys(100, 1), "again", false));
  assert.equal((await endless.jira.search("x")).length, MAX_ITEMS);
  assert.equal(endless.calls.length, 2);
  // A server that lies about its pages: one page of 100 at a time with one issue each.
  const lying = fake(({ body }) => (body.nextPageToken ? cloudPage([], "t3", false) : cloudPage(keys(5), "t3", false)));
  assert.equal((await lying.jira.search("x")).length, 5);
  assert.equal(lying.calls.length, 2);
  const empty = fake(() => cloudPage([], "again", false));
  assert.deepEqual(await empty.jira.search("x"), []);
  assert.equal(empty.calls.length, 1);
  // A page limit stops a Jira that never ends and sends one issue at a time.
  const sparse = fake(() => cloudPage(keys(1), "more", false));
  assert.equal((await sparse.jira.search("x")).length, 3);
  assert.equal(sparse.calls.length, 3);
});

test("an answer that is not a search result, or not JSON, is a bad answer", async () => {
  await assert.rejects(fake(() => ({ json: { errorMessages: ["nope"] } })).jira.search("x"), (e) => e.kind === "bad" && /search result/.test(e.message));
  await assert.rejects(fake(() => ({ json: null })).jira.search("x"), (e) => e.kind === "bad");
  await assert.rejects(fake(() => ({ text: "<html>Login</html>", status: 200 })).jira.myself(), (e) => e.kind === "bad" && /JSON/.test(e.message));
  await assert.rejects(fake(() => ({ json: { displayName: "no id" } })).jira.myself(), (e) => e.kind === "bad" && /account/.test(e.message));
  await assert.rejects(fake(() => ({ json: { fields: {} } })).jira.issue("WEB-1"), (e) => e.kind === "bad" && /an issue/.test(e.message));
  await assert.rejects(fake(() => ({ json: { comments: "x" } })).jira.comments("WEB-1"), (e) => e.kind === "bad" && /comment list/.test(e.message));
});

test("a refused token is an auth error naming the token it used, and is forgotten; the next call asks again", async () => {
  let reads = 0;
  const c = fake(({ path }) => (path === "/myself" && reads === 2 ? { json: { accountId: "5b10a2" } } : { status: 401, json: { message: "Basic Authentication Failure" } }), { token: async () => ({ value: `tok-${++reads}` }) });
  await assert.rejects(c.jira.myself(), (e) => e instanceof JiraError && e.kind === "auth" && e.status === 401 && e.used === "tok-1" && e.message === "Jira refused the token (HTTP 401)");
  assert.deepEqual(await c.jira.myself(), { id: "5b10a2", name: "5b10a2", email: null, active: true });
  assert.equal(c.calls[1].headers.Authorization.includes(base64("me@example.co:tok-2")), true);
  // A 403 on a search is read the same way: a token that may have expired.
  await assert.rejects(fake(() => ({ status: 403, json: {} })).jira.search("x"), (e) => e.kind === "auth" && e.status === 403);
  // And forget() drops it for the next call.
  const d = fake(() => ({ json: { accountId: "5b10a2" } }));
  await d.jira.myself();
  d.jira.forget();
  await d.jira.myself();
  assert.equal(d.calls.length, 2);
});

test("other failures: a timeout, a network error, a redirect to another host, and HTTP errors with Jira's words", async () => {
  const slow = fake(() => ({ json: {} }));
  const jira = createJira({ config: CLOUD, token: async () => ({ value: "t" }), fetch: slow.fetch, race: async () => { throw new JiraError("timeout", "Jira took too long"); } });
  await assert.rejects(jira.myself(), (e) => e.kind === "timeout");
  await assert.rejects(fake(() => new TypeError("fetch failed")).jira.myself(), (e) => e.kind === "network" && e.message === "Can't reach https://example.atlassian.net: fetch failed");
  // Herdr's fetch names the address twice: the path is kept, beside the site.
  await assert.rejects(fake(() => new TypeError("fetching https://example.atlassian.net/rest/api/3/myself failed: error sending request for url (https://example.atlassian.net/rest/api/3/myself)")).jira.myself(), (e) => e.kind === "network" && e.message === "Can't reach https://example.atlassian.net: fetching /rest/api/3/myself failed");
  const redirected = fake((_call, url) => ({ json: {}, url: url.href.replace("example.atlassian.net", "login.corp.example") }));
  await assert.rejects(redirected.jira.myself(), (e) => e.kind === "network" && /another host/.test(e.message));
  // Same host, different case: fine.
  const odd = fake((_call, url) => ({ json: { accountId: "a" }, url: url.href.toUpperCase().replace("/REST/", "/rest/") }));
  assert.deepEqual(await odd.jira.myself(), { id: "a", name: "a", email: null, active: true });
  await assert.rejects(fake(() => ({ status: 400, json: { errorMessages: ["The JQL is not valid"], errors: { jql: "Field \"lables\" does not exist." } } })).jira.search("lables = x"), (e) => e.kind === "http" && e.status === 400 && e.message === "The JQL is not valid Field \"lables\" does not exist.");
  await assert.rejects(fake(() => ({ status: 503, text: "<html>down</html>" })).jira.myself(), (e) => e.kind === "http" && e.status === 503 && e.message === "Jira had a problem (HTTP 503)");
  await assert.rejects(fake(() => ({ status: 429, text: "" })).jira.search("x"), (e) => e.kind === "http" && /rate limiting/.test(e.message));
});

test("an issue comes with its detail fields and the Sprint field; 404 and 403 mean not here or not yours", async () => {
  const c = fake(({ query }) => ({ json: { key: "WEB-12", fields: { summary: "Fix", watches: { isWatching: true, watchCount: 2 }, customfield_10020: [{ state: "active", name: "Sprint 14" }], updated: "2026-12-20T10:00:00.000+0000" } } }));
  const it = await c.jira.issue("WEB-12", "customfield_10020");
  assert.deepEqual([it.key, it.watching, it.watchers, it.sprint.name], ["WEB-12", true, 2, "Sprint 14"]);
  assert.equal(c.calls[0].query.fields, [...DETAIL_FIELDS, "customfield_10020"].join(","));
  await c.jira.issue("WEB-12");
  assert.equal(c.calls[1].query.fields, DETAIL_FIELDS.join(","));
  await c.jira.issue("a/b c");
  assert.equal(c.calls[2].path, "/issue/a%2Fb%20c");
  for (const status of [404, 403]) {
    await assert.rejects(fake(() => ({ status, json: { errorMessages: ["x"] } })).jira.issue("WEB-99"), (e) => e.kind === "http" && e.status === status && e.message === "No issue WEB-99, or you can't see it");
  }
  await assert.rejects(fake(() => ({ status: 500, json: {} })).jira.issue("WEB-1"), (e) => e.status === 500 && /HTTP 500/.test(e.message));
  await assert.rejects(fake(() => ({ status: 401, json: {} })).jira.issue("WEB-1"), (e) => e.kind === "auth");
});

test("comments: the newest fifty, asking for the last page when there are more", async () => {
  const adf = (text) => ({ type: "doc", version: 1, content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
  const few = fake(() => ({ json: { startAt: 0, total: 2, maxResults: 50, comments: [{ id: "1", author: { displayName: "Ada" }, created: "2026-12-01T10:00:00.000+0000", body: { type: "doc", content: [] } }, { id: "2", author: { displayName: "Grace" }, created: "2026-12-02T10:00:00.000+0000", body: adf("plain") }] } }));
  const r = await few.jira.comments("WEB-1");
  assert.deepEqual([r.total, r.comments.map((x) => [x.id, x.author]), r.comments[0].text, r.comments[1].text], [2, [["2", "Grace"], ["1", "Ada"]], "plain", ""]);
  assert.deepEqual([few.calls.length, few.calls[0].query.maxResults, few.calls[0].path], [1, "50", "/issue/WEB-1/comment"]);
  const many = fake(({ query }) => {
    const startAt = Number(query.startAt ?? 0);
    return { json: { startAt, total: 123, maxResults: 50, comments: Array.from({ length: 50 }, (_, i) => ({ id: String(startAt + i), created: new Date(Date.parse("2026-12-01T10:00:00.000Z") + (startAt + i) * 1000).toISOString(), body: "c" })) } };
  });
  const m = await many.jira.comments("WEB-1");
  assert.equal(m.total, 123);
  assert.equal(m.comments.length, 50);
  assert.deepEqual([m.comments[0].id, many.calls[1].query.startAt], ["122", "73"]);
  assert.equal(many.calls[0].query.startAt, undefined);
  // The last page unreadable: the first page is shown rather than nothing.
  const broken = fake(({ query }) => (query.startAt ? { status: 500, json: {} } : { json: { total: 99, comments: [{ id: "1", body: "first" }] } }));
  await assert.rejects(broken.jira.comments("WEB-1"), (e) => e.kind === "http");
  // The last page coming back empty: the first page is shown rather than nothing.
  const all = fake(({ query }) => (query.startAt ? { json: { total: 60, comments: [] } } : { json: { total: 60, comments: [{ id: "1", body: "first" }] } }));
  assert.deepEqual((await all.jira.comments("WEB-1")).comments.map((x) => x.id), ["1"]);
});

test("watching is the one write: the user's id as a JSON string on both Jiras, removed with each one's own parameter", async () => {
  const c = fake(() => ({ status: 204, text: "" }));
  await c.jira.watch("WEB-1", "5b10a2");
  await c.jira.unwatch("WEB-1", "5b10a2");
  assert.deepEqual(c.calls.map((x) => [x.method, x.path, x.body, x.query]), [["POST", "/issue/WEB-1/watchers", "5b10a2", {}], ["DELETE", "/issue/WEB-1/watchers", undefined, { accountId: "5b10a2" }]]);
  assert.equal(c.calls[0].headers["Content-Type"], "application/json");
  const s = fake(() => ({ status: 204, text: "" }));
  const server = createJira({ config: SERVER, token: async () => ({ value: "pat" }), fetch: s.fetch, race: s.race });
  await server.watch("WEB-1", "ada");
  await server.unwatch("WEB-1", "ada");
  assert.deepEqual(s.calls.map((x) => [x.method, x.query]), [["POST", {}], ["DELETE", { username: "ada" }]]);
  // A 403 here is not a refused token: the right to watch is the issue's to give.
  await assert.rejects(fake(() => ({ status: 403, json: { errorMessages: ["no"] } })).jira.watch("WEB-1", "a"), (e) => e.kind === "http" && e.message === "no");
  await assert.rejects(fake(() => ({ status: 401, json: {} })).jira.unwatch("WEB-1", "a"), (e) => e.kind === "auth");
});

test("the query string leaves out what was not set and encodes what was", () => {
  assert.equal(encodeQuery({ jql: "a = b & c", fields: "x,y", startAt: 0, empty: "", none: null, undef: undefined }), "jql=a%20%3D%20b%20%26%20c&fields=x%2Cy&startAt=0");
  assert.equal(encodeQuery({}), "");
  assert.equal(encodeQuery(null), "");
});
