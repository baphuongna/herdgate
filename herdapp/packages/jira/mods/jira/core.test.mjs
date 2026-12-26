import test from "node:test";
import assert from "node:assert/strict";
import {
  DIRECTIONS, FILTER_KEY, JQL, LIST_FIELDS, PAGE, SORTS, SORT_KEY, ago, arrange, base64, commentsOf, defaultDir,
  errorText, fill, filteredBy, filtersOf, groupsOf, isKey, issueOf, jqlString, listOf, listRows, myselfOf, nextPage, parseQuery,
  parseTime, priorityOf, relTime, searchRequest, slug, sortItems, sortOf, sprintDays, sprintFieldOf, sprintOf, statusesOf,
  statusGroups, statusOf, textTerm, typeOf, varsOf,
} from "./core.js";

const NOW = Date.parse("2026-12-20T12:00:00.000Z");
const BASE = "https://example.atlassian.net";
const CLOUD = { kind: "cloud", base: BASE, now: NOW };
const SERVER = { kind: "server", base: "https://jira.corp.example", now: NOW };

const paragraph = (text) => ({ type: "doc", version: 1, content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const status = (name, cat) => ({ name, statusCategory: { key: cat } });

// An issue as Cloud sends it; Server's differs only in its text fields, which a test sets itself.
function cloudIssue(key, o = {}) {
  return {
    id: `1000${key.split("-")[1]}`, key,
    fields: {
      summary: o.summary ?? `Summary of ${key}`,
      issuetype: { name: o.type ?? "Bug", subtask: false },
      status: status(o.status ?? "In Progress", o.cat ?? "indeterminate"),
      priority: o.priority === null ? null : { name: o.priority ?? "High" },
      assignee: o.assignee === undefined ? { displayName: "Ada Lovelace", accountId: "5b10a2" } : o.assignee,
      reporter: { displayName: "Grace Hopper" },
      labels: o.labels ?? ["auth", "login"],
      created: "2026-11-02T09:00:00.000+0000",
      updated: o.updated ?? "2026-12-20T10:20:30.123+0100",
      description: o.description ?? paragraph("Body"),
      watches: { watchCount: 3, isWatching: o.watching ?? true },
      ...(o.parent ? { parent: { key: o.parent, fields: { summary: "The epic", status: status("Open", "new") } } } : {}),
      subtasks: o.subtasks ?? [],
      ...(o.sprint ? { customfield_10020: o.sprint } : {}),
    },
  };
}

test("the search box reads a key, an issue's address, jql:, or free text", () => {
  assert.deepEqual(parseQuery("  web-12 "), { kind: "key", key: "WEB-12" });
  assert.deepEqual(parseQuery("https://example.atlassian.net/browse/WEB-12?focusedCommentId=1#comment-1"), { kind: "key", key: "WEB-12" });
  assert.deepEqual(parseQuery("jql: labels = auth ORDER BY key"), { kind: "jql", jql: "labels = auth ORDER BY key" });
  assert.deepEqual(parseQuery("JQL:"), { kind: "empty" });
  assert.deepEqual(parseQuery("  "), { kind: "empty" });
  // Punctuation alone is still text to Jira, escaped.
  assert.deepEqual(parseQuery("!!!"), { kind: "text", jql: 'text ~ "\\\\!\\\\!\\\\!" ORDER BY updated DESC' });
  assert.deepEqual(parseQuery("login fails", "WEB"), { kind: "text", jql: 'project = "WEB" AND text ~ "login fails" ORDER BY updated DESC' });
  assert.deepEqual(parseQuery("login fails", ""), { kind: "text", jql: 'text ~ "login fails" ORDER BY updated DESC' });
  // Not keys: lowercase project names resolve as keys, but a lowercase x is still a key by Jira's rule.
  assert.equal(isKey("WEB-12"), true);
  assert.equal(isKey("web-12"), false);
  assert.equal(isKey("WEB-0"), false);
  assert.equal(isKey("WEB"), false);
  assert.equal(isKey(12), false);
});

test("what goes into JQL is quoted and escaped, and free text cannot become operators", () => {
  assert.equal(jqlString('a "b" \\c\n'), "a \\\"b\\\" \\\\c ");
  // The JQL source carries two backslashes: Jira's string literal unwraps one, Lucene reads the other.
  assert.equal(textTerm("foo-bar"), "foo\\\\-bar");
  assert.equal(textTerm("a + b & (c) [d] {e} ^f ~g !h |i :j"), "a \\\\+ b \\\\& \\\\(c\\\\) \\\\[d\\\\] \\\\{e\\\\} \\\\^f \\\\~g \\\\!h \\\\|i \\\\:j");
  // Wildcards stay; quotes and backslashes go.
  assert.equal(textTerm('say "hi" at a\\b and c/d'), "say hi at a b and c d");
  assert.equal(textTerm("  a*?  "), "a*?");
  assert.equal(JQL.sprint('WEB" AND x'), 'project = "WEB\\" AND x" AND sprint in openSprints() ORDER BY status, rank');
  assert.equal(JQL.sprint("WEB"), 'project = "WEB" AND sprint in openSprints() ORDER BY status, rank');
  assert.equal(JQL.mine(), "assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC");
  assert.equal(JQL.watching(), "watcher = currentUser() AND statusCategory != Done ORDER BY updated DESC");
});

test("an issue as Cloud sends it becomes what the panel shows", () => {
  const sub = { key: "WEB-13", fields: { summary: "Part one", status: status("Done", "done"), issuetype: { name: "Sub-task", subtask: true } } };
  const it = issueOf(cloudIssue("WEB-12", {
    parent: "WEB-1",
    subtasks: [sub, { key: "bad", fields: {} }],
    sprint: [{ id: 3, state: "active", name: "Sprint 14", goal: "Ship it", startDate: "2026-12-15T08:00:00.000+0100", endDate: "2026-12-29T08:00:00.000+0100" }],
  }), { ...CLOUD, sprintField: "customfield_10020" });
  assert.deepEqual(it, {
    key: "WEB-12", url: `${BASE}/browse/WEB-12`, summary: "Summary of WEB-12",
    type: { name: "Bug", color: "ansi1", mark: "BU", subtask: false },
    status: { name: "In Progress", cat: "indeterminate", label: "In Progress" },
    priority: { name: "High", level: "raised", glyph: "↑" },
    assignee: "Ada Lovelace", reporter: "Grace Hopper", labels: ["auth", "login"],
    created: "2026-11-02T09:00:00.000+0000", updated: "2026-12-20T10:20:30.123+0100", age: "3h ago",
    description: "Body", body: "Body",
    parent: { key: "WEB-1", summary: "The epic", status: { name: "Open", cat: "new", label: "To Do" } },
    subtasks: [issueOf(sub, CLOUD)],
    sprint: { name: "Sprint 14", state: "active", goal: "Ship it", start: "2026-12-15T08:00:00.000+0100", end: "2026-12-29T08:00:00.000+0100", more: 0 },
    watching: true, watchers: 3,
  });
  assert.deepEqual([it.subtasks[0].type, it.subtasks[0].status.name, it.subtasks[0].assignee], [{ name: "Sub-task", color: "ansi6", mark: "SB", subtask: true }, "Done", null]);
});

test("an issue as Server sends it: wiki markup, usernames, a Sprint string, and no watch state", () => {
  const raw = cloudIssue("OPS-7", { assignee: { name: "ada", displayName: "Ada Lovelace" } });
  raw.fields.description = "h2. Cause\nThe *token* expires. See [WEB-12|https://example.atlassian.net/browse/WEB-12].";
  raw.fields.customfield_10020 = "com.atlassian.greenhopper.service.sprint.Sprint@1a2b[rapidViewId=2,state=ACTIVE,name=Sprint 14,goal=Ship it,startDate=2026-12-15T08:00:00.000+01:00,endDate=2026-12-29T08:00:00.000+01:00,completeDate=<null>,activatedDate=2026-12-15T08:00:00.000+01:00,id=3,sequence=3]";
  delete raw.fields.watches;
  const it = issueOf(raw, { ...SERVER, sprintField: "customfield_10020" });
  assert.equal(it.assignee, "Ada Lovelace");
  assert.equal(it.url, "https://jira.corp.example/browse/OPS-7");
  assert.equal(it.description, "## Cause\nThe **token** expires. See [WEB-12](https://example.atlassian.net/browse/WEB-12).");
  assert.equal(it.body, "Cause\nThe token expires. See WEB-12 (https://example.atlassian.net/browse/WEB-12).");
  assert.equal(it.watching, null);
  assert.equal(it.watchers, null);
  assert.deepEqual([it.sprint.name, it.sprint.state, it.sprint.goal], ["Sprint 14", "active", "Ship it"]);
});

test("what is missing gets a neutral value; what is broken is dropped", () => {
  const it = issueOf({ key: "WEB-3", fields: {} }, CLOUD);
  assert.deepEqual([it.summary, it.type, it.priority, it.assignee, it.reporter, it.labels, it.description, it.body, it.parent, it.subtasks, it.sprint, it.watching, it.watchers, it.age],
    ["", null, null, null, null, [], null, "", null, [], null, null, null, ""]);
  assert.deepEqual(it.status, { name: "—", cat: "other", label: "Other" });
  assert.equal(issueOf({ key: "nope", fields: {} }, CLOUD), null);
  assert.equal(issueOf(null, CLOUD), null);
  assert.equal(issueOf({ fields: {} }, CLOUD), null);
  assert.equal(issueOf(cloudIssue("WEB-3"), {}).url, "undefined/browse/WEB-3");
});

test("status, priority and type read Jira's names, with its colors and marks", () => {
  assert.deepEqual(statusOf(status("Reopened", "new")), { name: "Reopened", cat: "new", label: "To Do" });
  assert.deepEqual(statusOf(status("Waiting", "weird")), { name: "Waiting", cat: "other", label: "Other" });
  assert.deepEqual(statusOf("Open"), { name: "—", cat: "other", label: "Other" });
  assert.deepEqual(statusOf({ name: "", statusCategory: { key: "done" } }), { name: "—", cat: "done", label: "Done" });
  const p = (name) => { const r = priorityOf({ name }); return `${r.level} ${r.glyph}`; };
  assert.deepEqual(["Highest", "Blocker", "High", "Major", "Medium", "Low", "Minor", "Lowest", "Trivial", "Custom"].map(p),
    ["high ⇈", "high ⇈", "raised ↑", "raised ↑", "normal =", "low ↓", "low ↓", "lowest ⇊", "lowest ⇊", "normal ·"]);
  assert.equal(priorityOf(null), null);
  assert.equal(priorityOf({}), null);
  const t = (name, subtask = false) => { const r = typeOf({ name }, subtask); return `${r.color} ${r.mark} ${r.subtask}`; };
  assert.deepEqual(["Epic", "Story", "Bug", "Sub-task", "Task", "Spike", "Change Request"].map((n) => t(n)),
    ["ansi5 EP false", "ansi2 ST false", "ansi1 BU false", "ansi6 SB false", "ansi4 TA false", "ansi3 SP false", "dim CH false"]);
  assert.equal(t("Improvement", true), "ansi6 SB true");
  assert.equal(t("Improvement"), "dim IM false");
  assert.equal(typeOf({ name: "Task", subtask: true }).subtask, true);
  assert.equal(typeOf(null), null);
  assert.equal(typeOf(null, true).name, "Sub-task");
});

test("a search page gives its issues; anything else is not a search page", () => {
  const page = { issues: [cloudIssue("WEB-1"), { key: "broken" }, cloudIssue("WEB-2")], isLast: true };
  assert.deepEqual(listOf(page, CLOUD).map((i) => i.key), ["WEB-1", "WEB-2"]);
  assert.equal(listOf({ errorMessages: ["Nope"] }, CLOUD), null);
  assert.equal(listOf(null, CLOUD), null);
  assert.equal(listOf({ issues: "x" }, CLOUD), null);
});

test("the next page: Cloud by token until isLast, Server by offset until total", () => {
  assert.deepEqual(nextPage({ nextPageToken: "t1", isLast: false }, "cloud", 100), { token: "t1" });
  assert.equal(nextPage({ nextPageToken: "t1", isLast: true }, "cloud", 100), null);
  assert.equal(nextPage({ isLast: false }, "cloud", 100), null);
  assert.deepEqual(nextPage({ startAt: 0, total: 250 }, "server", 100), { startAt: 100 });
  assert.deepEqual(nextPage({ startAt: 100, total: 160 }, "server", 50), { startAt: 150 });
  assert.equal(nextPage({ startAt: 100, total: 150 }, "server", 100), null);
  assert.equal(nextPage({ startAt: 100, total: 100 }, "server", 0), null);
  assert.equal(nextPage({ startAt: "0" }, "server", 10), null);
  assert.equal(nextPage({}, "server", 10), null);
  assert.equal(nextPage(null, "cloud", 10), null);
});

test("a search asks each Jira the way it pages", () => {
  assert.deepEqual(searchRequest("x", "cloud"), { body: { jql: "x", fields: LIST_FIELDS, maxResults: PAGE } });
  assert.deepEqual(searchRequest("x", "cloud", { token: "t" }), { body: { jql: "x", fields: LIST_FIELDS, maxResults: PAGE, nextPageToken: "t" } });
  assert.deepEqual(searchRequest("x", "server"), { query: { jql: "x", fields: LIST_FIELDS.join(","), maxResults: PAGE } });
  assert.deepEqual(searchRequest("x", "server", { startAt: 100 }), { query: { jql: "x", fields: LIST_FIELDS.join(","), maxResults: PAGE, startAt: 100 } });
});

test("the Sprint field is found among all fields by either of its ids", () => {
  const field = (id, custom) => ({ id, name: "Sprint", schema: { custom } });
  const fields = [field("customfield_10001", "com.atlassian.jira.plugin.system.customfieldtypes:textfield"), field("customfield_10020", "com.pyxis.greenhopper.jira:gh-sprint")];
  assert.equal(sprintFieldOf(fields), "customfield_10020");
  assert.equal(sprintFieldOf([field("customfield_20000", "com.atlassian.teams:rm-teams-sprint-field")]), "customfield_20000");
  assert.equal(sprintFieldOf([{ id: "customfield_1", schema: { custom: "other" } }]), null);
  assert.equal(sprintFieldOf({ values: [] }), null);
  assert.equal(sprintFieldOf(null), null);
});

test("a sprint is read from Cloud's objects or Server's strings: the active one, else the last", () => {
  const closed = { state: "closed", name: "Sprint 13", endDate: "2026-12-08T08:00:00.000+0100" };
  const active = { state: "ACTIVE", name: "Sprint 14", goal: "Ship it", endDate: "2026-12-29T08:00:00.000+0100" };
  const future = { state: "future", name: "Sprint 15" };
  assert.deepEqual(sprintOf([closed, active, future]), { name: "Sprint 14", state: "active", goal: "Ship it", start: null, end: "2026-12-29T08:00:00.000+0100", more: 2 });
  assert.deepEqual(sprintOf([closed, future]), { name: "Sprint 15", state: "future", goal: null, start: null, end: null, more: 1 });
  assert.equal(sprintOf([closed]).name, "Sprint 13");
  assert.equal(sprintOf(active).more, 0);
  assert.equal(sprintOf([]), null);
  assert.equal(sprintOf(null), null);
  assert.equal(sprintOf("nothing"), null);
  assert.equal(sprintOf([{ id: 5 }]), null);
  const s = sprintOf("com.atlassian.greenhopper.service.sprint.Sprint@1a2b[rapidViewId=2,state=ACTIVE,name=Sprint, the second,goal=<null>,startDate=2026-12-15T08:00:00.000+01:00,endDate=2026-12-29T08:00:00.000+01:00,completeDate=<null>,id=3]");
  // Server's string cannot hold a comma in a name: the name ends at the first one.
  assert.deepEqual([s.name, s.state, s.goal, s.start, s.end], ["Sprint", "active", null, "2026-12-15T08:00:00.000+01:00", "2026-12-29T08:00:00.000+01:00"]);
  assert.equal(sprintOf("com.atlassian.greenhopper.service.sprint.Sprint@1a2b[id=9,state=CLOSED,name=Sprint 1]").state, "closed");
});

test("a sprint's remaining days count up to its end, negative once past, and nothing without an end", () => {
  const end = "2026-12-29T08:00:00.000+0100";
  assert.equal(sprintDays({ end }, NOW), 9);
  assert.equal(sprintDays({ end: "2026-12-20T11:00:00.000Z" }, NOW), 0);
  assert.equal(sprintDays({ end: "2026-12-18T11:00:00.000Z" }, NOW), -2);
  assert.equal(sprintDays({ end: null }, NOW), null);
  assert.equal(sprintDays(null, NOW), null);
});

test("myself is an accountId on Cloud and a username on Server", () => {
  assert.deepEqual(myselfOf({ accountId: "5b10a2", displayName: "Ada", emailAddress: "ada@example.co", active: true }, "cloud"), { id: "5b10a2", name: "Ada", email: "ada@example.co", active: true });
  assert.deepEqual(myselfOf({ name: "ada", displayName: "Ada", active: false }, "server"), { id: "ada", name: "Ada", email: null, active: false });
  assert.equal(myselfOf({ displayName: "No id" }, "cloud"), null);
  assert.equal(myselfOf({ accountId: "5b10a2", active: false }, "server"), null);
  assert.equal(myselfOf(null, "cloud"), null);
});

test("comments come newest first, marked when edited, with each Jira's markup read", () => {
  const cloud = {
    total: 3, startAt: 0, maxResults: 50,
    comments: [
      { id: "10001", author: { displayName: "Ada" }, created: "2026-12-18T10:00:00.000+0000", updated: "2026-12-18T10:00:00.000+0000", body: paragraph("First") },
      { id: "10003", author: { displayName: "Grace" }, created: "2026-12-19T10:00:00.000+0000", updated: "2026-12-19T11:00:00.000+0000", body: paragraph("Edited *later*") },
      { id: "10002", created: "2026-12-18T11:00:00.000+0000", updated: "2026-12-18T11:00:00.000+0000", body: paragraph("Second") },
      "junk", null,
    ],
  };
  const r = commentsOf(cloud, CLOUD);
  assert.equal(r.total, 3);
  assert.deepEqual(r.comments.map((c) => [c.id, c.author, c.edited, c.text]), [["10003", "Grace", true, "Edited *later*"], ["10002", "Someone", false, "Second"], ["10001", "Ada", false, "First"]]);
  const server = commentsOf({ comments: [{ id: 7, author: { name: "ada", displayName: "Ada" }, created: "2026-12-19T10:00:00.000+0100", updated: "2026-12-19T10:00:00.000+0100", body: "- one\n- two" }] }, SERVER);
  assert.deepEqual([server.total, server.comments[0].text, server.comments[0].edited], [1, "- one\n- two", false]);
  assert.equal(commentsOf({ comments: "x" }, CLOUD), null);
  assert.equal(commentsOf(null, CLOUD), null);
});

test("Jira's error body is read when it is one, and named when it is not", () => {
  assert.equal(errorText(400, JSON.stringify({ errorMessages: ["The JQL is not valid: "], errors: { jql: "Field \"lables\" does not exist." } })), "The JQL is not valid: Field \"lables\" does not exist.");
  assert.equal(errorText(401, JSON.stringify({ message: "Basic Authentication Failure" })), "Basic Authentication Failure");
  assert.equal(errorText(403, "<html><body>Oops</body></html>"), "HTTP 403");
  assert.equal(errorText(404, ""), "Not found");
  assert.equal(errorText(429, ""), "Jira is rate limiting; try again in a minute");
  assert.equal(errorText(503, "{not json"), "Jira had a problem (HTTP 503)");
  assert.equal(errorText(500, JSON.stringify({ errorMessages: [] })), "Jira had a problem (HTTP 500)");
  assert.equal(errorText(200, JSON.stringify({ errorMessages: ["x".repeat(500)] })).length, 400);
  assert.equal(errorText(302, null), "HTTP 302");
});

test("the Sprint list groups by status category in Jira's order, and the arrows walk what is drawn", () => {
  const items = [
    { key: "A", status: statusOf(status("Done", "done")) },
    { key: "B", status: statusOf(status("Review", "indeterminate")) },
    { key: "C", status: statusOf(status("Open", "new")) },
    { key: "D", status: statusOf(status("Reopened", "indeterminate")) },
    { key: "E", status: statusOf(status("Paused", "weird")) },
  ];
  assert.deepEqual(groupsOf(items).map((g) => [g.label, g.count, g.items.map((i) => i.key)]),
    [["To Do", 1, ["C"]], ["In Progress", 2, ["B", "D"]], ["Done", 1, ["A"]], ["Other", 1, ["E"]]]);
  assert.deepEqual(groupsOf([]), []);
  const { rows, order } = listRows(items, true);
  assert.deepEqual(rows.filter((r) => r.kind === "head").map((r) => r.label), ["To Do", "In Progress", "Done", "Other"]);
  assert.deepEqual(order.map((i) => i.key), ["C", "B", "D", "A", "E"]);
  assert.deepEqual(rows.filter((r) => r.kind === "issue").map((r) => r.index), [0, 1, 2, 3, 4]);
  const flat = listRows(items, false);
  assert.deepEqual(flat.order.map((i) => i.key), ["A", "B", "C", "D", "E"]);
  assert.equal(flat.rows.some((r) => r.kind === "head"), false);
  assert.deepEqual(listRows(null, false).rows, []);
});

// A list as the panel filters and sorts it: the four status categories and every field the order
// can use, with the missing ones (no priority, unassigned, no dates) among them.
const sorting = () => [
  issueOf(cloudIssue("WEB-10", { status: "Open", cat: "new", priority: "Highest" }), CLOUD),
  issueOf(cloudIssue("WEB-2", { status: "In Progress", cat: "indeterminate", priority: "Low", assignee: null }), CLOUD),
  issueOf(cloudIssue("WEB-1", { status: "Done", cat: "done", priority: null }), CLOUD),
  issueOf(cloudIssue("WEB-21", { status: "Open", cat: "new", summary: "apple", assignee: { displayName: "Zoe" } }), CLOUD),
];
const keys = (list) => list.map((i) => i.key);

test("the statuses come from the Jira connected: its own names, deduplicated, in its category order", () => {
  // GET /status. An unnamed entry is dropped, a repeated name is kept once, and a category Jira does
  // not know is "other", which sorts last.
  const read = statusesOf([
    { name: "Done", statusCategory: { key: "done" } },
    { name: "In Progress", statusCategory: { key: "indeterminate" } },
    { name: "Open", statusCategory: { key: "new" } },
    { name: "Open", statusCategory: { key: "new" } },
    { name: "Review", statusCategory: { key: "indeterminate" } },
    { name: "", statusCategory: { key: "new" } },
    { name: "Blocked", statusCategory: { key: "unknown" } },
    { name: 42, statusCategory: { key: "new" } },
  ]);
  assert.deepEqual(read, [
    { name: "Open", cat: "new" },
    { name: "In Progress", cat: "indeterminate" },
    { name: "Review", cat: "indeterminate" },
    { name: "Done", cat: "done" },
    { name: "Blocked", cat: "other" },
  ], "To Do, then In Progress in Jira's order, then Done, then the rest");
  assert.deepEqual(statusesOf(null), []);
  assert.deepEqual(statusesOf({}), []);
  assert.deepEqual(statusesOf([]), []);
  // The popup's headings: a category, the statuses under it.
  assert.deepEqual(statusGroups(read).map((g) => [g.label, g.items.map((s) => s.name)]), [
    ["To Do", ["Open"]],
    ["In Progress", ["In Progress", "Review"]],
    ["Done", ["Done"]],
    ["Other", ["Blocked"]],
  ]);
});

test("the status filter keeps the status names chosen, several at once, and none is all of them", () => {
  const items = sorting();
  assert.deepEqual(filtersOf(null), []);
  assert.deepEqual(filtersOf([]), []);
  assert.deepEqual(filtersOf("Open"), ["Open"], "one value as a string reads the same");
  assert.deepEqual(filtersOf(["Done", " Open ", "Done", "", null, 7]), ["Done", "Open"], "trimmed, without duplicates or blanks");
  assert.deepEqual(filtersOf({}), []);
  // Nothing chosen: everything.
  assert.deepEqual(keys(filteredBy(items, [])), ["WEB-10", "WEB-2", "WEB-1", "WEB-21"]);
  assert.deepEqual(keys(filteredBy(items, null)), keys(items));
  // By the status's name, in any case: this Jira's own names, not a fixed list.
  assert.deepEqual(keys(filteredBy(items, ["Open"])), ["WEB-10", "WEB-21"]);
  assert.deepEqual(keys(filteredBy(items, ["open"])), ["WEB-10", "WEB-21"], "a name is matched in any case");
  assert.deepEqual(keys(filteredBy(items, ["In Progress"])), ["WEB-2"]);
  assert.deepEqual(keys(filteredBy(items, ["Done", "Open"])), ["WEB-10", "WEB-1", "WEB-21"], "Jira's order is kept");
  assert.deepEqual(keys(filteredBy(items, ["Open", "Done", "In Progress"])), keys(items));
  assert.deepEqual(keys(filteredBy(items, ["Closed", "Reopened"])), [], "a status no issue has shows nothing");
  // A category id still reads, so a filter saved by an earlier version is not lost.
  assert.deepEqual(keys(filteredBy(items, ["new"])), ["WEB-10", "WEB-21"]);
  assert.deepEqual(keys(filteredBy(items, ["done", "new"])), ["WEB-10", "WEB-1", "WEB-21"]);
  assert.deepEqual(filteredBy(null, ["Done"]), []);
  assert.deepEqual(filteredBy([null, { key: "A-1" }], ["Done"]), [], "an item with no status is not Done");
  assert.equal(FILTER_KEY, "jira.filter");
  assert.equal(SORT_KEY, "jira.sort");
});

test("the order: by a field, ascending or descending, with the missing values last either way", () => {
  const items = sorting();
  assert.deepEqual(SORTS.map((s) => s.id), ["", "key", "type", "status", "priority", "summary", "assignee", "updated", "created"]);
  assert.deepEqual(DIRECTIONS.map((d) => d.id), ["asc", "desc"]);
  // No field: Jira's own order, untouched, and a new array.
  assert.deepEqual(keys(sortItems(items, null)), keys(items));
  assert.deepEqual(keys(sortItems(items, { field: "", dir: "desc" })), keys(items));
  assert.notEqual(sortItems(items, null), items);
  // Key: the project, then the number by value (WEB-2 before WEB-10, not after).
  assert.deepEqual(keys(sortItems(items, { field: "key", dir: "asc" })), ["WEB-1", "WEB-2", "WEB-10", "WEB-21"]);
  assert.deepEqual(keys(sortItems(items, { field: "key", dir: "desc" })), ["WEB-21", "WEB-10", "WEB-2", "WEB-1"]);
  // Status in Jira's order: To Do, In Progress, Done; equal ones keep Jira's own order.
  assert.deepEqual(keys(sortItems(items, { field: "status", dir: "asc" })), ["WEB-10", "WEB-21", "WEB-2", "WEB-1"]);
  assert.deepEqual(keys(sortItems(items, { field: "status", dir: "desc" })), ["WEB-1", "WEB-2", "WEB-10", "WEB-21"]);
  // Priority, most important first: Highest, High, Low, then the one with none.
  assert.deepEqual(keys(sortItems(items, { field: "priority", dir: "asc" })), ["WEB-10", "WEB-21", "WEB-2", "WEB-1"]);
  // Descending never carries the empty ones to the top.
  assert.deepEqual(keys(sortItems(items, { field: "priority", dir: "desc" })), ["WEB-2", "WEB-21", "WEB-10", "WEB-1"]);
  // Text: A to Z, in any case, unassigned last.
  assert.deepEqual(keys(sortItems(items, { field: "summary", dir: "asc" })), ["WEB-21", "WEB-1", "WEB-2", "WEB-10"], "numbers inside a title in their own order");
  assert.deepEqual(keys(sortItems(items, { field: "assignee", dir: "asc" })), ["WEB-10", "WEB-1", "WEB-21", "WEB-2"], "A to Z, unassigned last");
  assert.deepEqual(keys(sortItems(items, { field: "assignee", dir: "desc" })), ["WEB-21", "WEB-10", "WEB-1", "WEB-2"], "Z to A, unassigned still last");
  // Dates read newest first when picked, and a missing stamp is last.
  assert.deepEqual(keys(sortItems(items, { field: "updated", dir: "desc" })), ["WEB-10", "WEB-2", "WEB-1", "WEB-21"]);
  assert.deepEqual(sortItems(null, { field: "key", dir: "asc" }), []);
});

test("what the shared order says is made safe, and filter-then-sort is what the list draws", () => {
  assert.deepEqual(sortOf(null), { field: "", dir: "asc" });
  assert.deepEqual(sortOf("key"), { field: "", dir: "asc" });
  assert.deepEqual(sortOf({ field: "nope", dir: "sideways" }), { field: "", dir: "asc" });
  assert.deepEqual(sortOf({ field: "key" }), { field: "key", dir: "asc" });
  assert.deepEqual(sortOf({ field: "updated" }), { field: "updated", dir: "desc" }, "a date reads newest first");
  assert.deepEqual(sortOf({ field: "key", dir: "desc" }), { field: "key", dir: "desc" });
  assert.equal(defaultDir("updated"), "desc");
  assert.equal(defaultDir("created"), "desc");
  assert.equal(defaultDir("key"), "asc");
  assert.equal(defaultDir(""), "asc");
  const items = sorting();
  assert.deepEqual(keys(arrange(items, ["new"], { field: "summary", dir: "asc" })), ["WEB-21", "WEB-10"]);
  assert.deepEqual(keys(arrange(items, [], { field: "key", dir: "desc" })), ["WEB-21", "WEB-10", "WEB-2", "WEB-1"]);
  // And the rows the panel draws are that order, grouped or not.
  const arranged = arrange(items, ["new"], { field: "summary", dir: "asc" });
  assert.deepEqual(keys(listRows(arranged, false).order), ["WEB-21", "WEB-10"]);
  assert.deepEqual(listRows(arranged, true).order.length, 2);
  assert.deepEqual(listRows(arranged, true).rows.filter((r) => r.kind === "head").map((r) => r.label), ["To Do"]);
});

test("a branch name's slug is a title made safe, short and lowercase", () => {
  assert.equal(slug("[Auth] Fix login: can't log in with SSO — at all!"), "auth-fix-login-cant-log-in");
  assert.equal(slug("Fix login"), "fix-login");
  assert.equal(slug("WIP-123: refactor `fetch_user()` (quick)…"), "wip-123-refactor-fetch-user-quick");
  assert.equal(slug("Đăng nhập bị lỗi khi dùng mật khẩu có dấu tiếng Việt"), "đăng-nhập-bị-lỗi-khi-dùng");
  assert.equal(slug("a".repeat(60)), "a".repeat(40));
  assert.equal(slug("one two three four five six seven eight"), "one-two-three-four-five-six");
  assert.equal(slug("!!! ???"), "");
  assert.equal(slug(""), "");
  assert.equal(slug(null), "");
  assert.equal(slug("trailing dash -"), "trailing-dash");
});

test("the branch and the prompt are filled from an issue", () => {
  const it = issueOf(cloudIssue("WEB-12", { summary: "[Auth] Fix login" }), CLOUD);
  assert.equal(fill("feature/{key}-{slug}", varsOf(it)), "feature/WEB-12-auth-fix-login");
  assert.equal(fill("{key} {title} {url} {branch} {body} {nope}", varsOf(it, "{key}-{slug}")), `WEB-12 [Auth] Fix login ${BASE}/browse/WEB-12 WEB-12-auth-fix-login Body {nope}`);
  assert.equal(fill(null, {}), "");
  assert.equal(varsOf({ key: "A-1", summary: "Hi -", url: "u", body: "" }, "{slug}-{key}").branch, "hi-A-1");
  assert.equal(varsOf(it).branch, "WEB-12");
  assert.equal(fill("x", null), "x");
});

test("Jira's dates are read with or without the colon in their offset, and said in round terms", () => {
  // 10:20:30.123 +0100 is 09:20:30.123Z: 2h 39m 29.877s before NOW.
  const at = NOW - (2 * 3600 + 39 * 60 + 29) * 1000 - 877;
  assert.equal(parseTime("2026-12-20T10:20:30.123+0100"), at);
  assert.equal(parseTime("2026-12-20T10:20:30.123+01:00"), at);
  assert.equal(parseTime("2026-12-20T12:00:00.000Z"), NOW);
  assert.equal(parseTime("yesterday"), null);
  assert.equal(parseTime(12), null);
  assert.equal(parseTime(null), null);
  const t = (iso) => relTime(iso, NOW);
  assert.equal(t("2026-12-20T11:59:40.000Z"), "just now");
  assert.equal(t("2026-12-20T11:58:00.000Z"), "2m ago");
  assert.equal(t("2026-12-20T11:59:00.000Z"), "1m ago");
  assert.equal(t("2026-12-20T09:30:00.000Z"), "3h ago");
  assert.equal(t("2026-12-17T12:00:00.000Z"), "3d ago");
  assert.equal(t("2026-12-13T12:00:00.000Z"), "7d ago");
  assert.equal(t("2026-12-13T00:30:00.000Z"), "7d ago");
  // Mid-day timestamps, so the date is the same in every time zone.
  assert.equal(t("2026-12-12T12:00:00.000Z"), "12 Dec");
  assert.equal(t("2026-12-20T10:30:00.000Z"), "2h ago");
  assert.equal(t("2026-12-20T12:30:00.000Z"), "just now");
  assert.equal(t("2026-12-01T12:00:00.000Z"), "1 Dec");
  assert.equal(t("2025-12-24T12:00:00.000Z"), "24 Dec 2025");
  assert.equal(t("nope"), "");
  assert.equal(ago(NOW - 12000, NOW), "12s");
  assert.equal(ago(NOW - 185000, NOW), "3m");
  assert.equal(ago(NOW + 5000, NOW), "0s");
});

test("base64 of a string's UTF-8 bytes, as Jira's Basic auth needs it", () => {
  assert.equal(base64("me@example.co:AbCdEfGh"), "bWVAZXhhbXBsZS5jbzpBYkNkRWZHaA==");
  assert.equal(base64("a"), "YQ==");
  assert.equal(base64("ab"), "YWI=");
  assert.equal(base64("abc"), "YWJj");
  assert.equal(base64(""), "");
  assert.equal(base64("é"), "w6k=");
  assert.equal(base64("Đăng"), "xJDEg25n");
  assert.equal(base64("😀"), "8J+YgA==");
  assert.equal(base64(42), "NDI=");
});
