// Jira: what to ask and how to read the answers. Pure — no herdr, no gpui — so node can test it
// against sample responses.
//
// Jira Cloud speaks REST v3 and writes its text fields as Atlassian Document Format (ADF); Jira
// Server and Data Center speak REST v2 and write wiki markup. One JQL serves both, and the list
// of an issue means the same on either:
//
//   GET  /myself                          who the token is
//   GET  /field                           the Sprint field's id
//   POST /search/jql  (Cloud)             a list, one page per nextPageToken
//   GET  /search      (Server)            a list, one page per startAt
//   GET  /issue/{key}                     one issue, with its fields
//   GET  /issue/{key}/comment             its comments
//   POST | DELETE /issue/{key}/watchers   the one write: watching, or not

import { kindOf } from "./config.js";

export const VIEWS = [
  { id: "sprint", label: "Sprint" },
  { id: "mine", label: "Mine" },
  { id: "watching", label: "Watching" },
  { id: "search", label: "Search" },
];

export const LIST_FIELDS = ["summary", "issuetype", "status", "priority", "assignee", "updated"];
export const DETAIL_FIELDS = [...LIST_FIELDS, "reporter", "description", "labels", "created", "parent", "subtasks", "watches"];
export const PAGE = 100;          // issues per request
export const MAX_ITEMS = 200;     // per list, over pages: a sprint or a watch list can pass one page
export const MAX_PAGES = Math.ceil(MAX_ITEMS / PAGE) + 1; // and a token that never ends stops here
export const COMMENTS = 50;

// ---- JQL and the search box ----

// The inside of a JQL string literal: backslash and double quote escaped, control characters gone.
export function jqlString(s) {
  return String(s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

// Free text for `text ~ "…"`. Lucene reads + - & | ! ( ) { } [ ] ^ ~ : as operators, so "foo-bar"
// would mean foo NOT bar: each gets a backslash, which the JQL string then doubles. * and ? stay
// wildcards. Quotes and backslashes in the text are dropped, as nothing can escape them twice over.
export function textTerm(s) {
  const plain = String(s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/[\\"/]/g, " ").replace(/\s+/g, " ").trim();
  return jqlString(plain).replace(/[+\-&|!(){}[\]^~:]/g, "\\\\$&");
}

export const JQL = {
  sprint: (project) => `project = "${jqlString(project)}" AND sprint in openSprints() ORDER BY status, rank`,
  mine: () => "assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC",
  watching: () => "watcher = currentUser() AND statusCategory != Done ORDER BY updated DESC",
  text: (project, text) => `${project ? `project = "${jqlString(project)}" AND ` : ""}text ~ "${textTerm(text)}" ORDER BY updated DESC`,
};

const KEY = /^[A-Z][A-Z0-9_]*-[1-9][0-9]*$/;
export const isKey = (s) => typeof s === "string" && KEY.test(s);

// What the search box asks for: an issue key in any case or an issue's URL opens that issue;
// `jql:` runs the rest as JQL; anything else is a text search, in the home project when there is one.
export function parseQuery(input, project) {
  const s = String(input ?? "").trim();
  if (!s) return { kind: "empty" };
  const raw = /^jql:\s*([\s\S]*)$/i.exec(s);
  if (raw) return raw[1].trim() ? { kind: "jql", jql: raw[1].trim() } : { kind: "empty" };
  const url = /\/browse\/([A-Za-z][A-Za-z0-9_]*-[1-9][0-9]*)(?:[/?#]|\s|$)/.exec(s);
  if (url) return { kind: "key", key: url[1].toUpperCase() };
  if (isKey(s.toUpperCase())) return { kind: "key", key: s.toUpperCase() };
  const term = textTerm(s);
  if (!term) return { kind: "empty" };
  return { kind: "text", jql: JQL.text(project, s) };
}

// ---- reading answers ----

const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
const str = (v) => (typeof v === "string" && v ? v : null);
const list = (v) => (Array.isArray(v) ? v : []);

// statusCategory: new (To Do), indeterminate (In Progress), done. Anything else is "other".
export const CATEGORIES = ["new", "indeterminate", "done"];
export const CATEGORY_LABEL = { new: "To Do", indeterminate: "In Progress", done: "Done", other: "Other" };

export function statusOf(v) {
  const s = obj(v);
  if (!s) return { name: "—", cat: "other", label: CATEGORY_LABEL.other };
  const key = str(obj(s.statusCategory)?.key);
  const cat = CATEGORIES.includes(key) ? key : "other";
  return { name: str(s.name) ?? "—", cat, label: CATEGORY_LABEL[cat] };
}

// Jira's default priorities (Highest … Lowest) and the older Blocker / Critical / Major / Minor /
// Trivial. A priority of another name gets the middle mark.
const PRIORITY = [
  [/highest|blocker|critical|urgent/i, "high", "⇈"],
  [/high|major/i, "raised", "↑"],
  [/lowest|trivial/i, "lowest", "⇊"],
  [/low|minor/i, "low", "↓"],
  [/medium|normal/i, "normal", "="],
];
export function priorityOf(v) {
  const name = str(obj(v)?.name);
  if (!name) return null;
  for (const [re, level, glyph] of PRIORITY) if (re.test(name)) return { name, level, glyph };
  return { name, level: "normal", glyph: "·" };
}

const person = (v) => str(obj(v)?.displayName);

// Jira's own colors for its issue types, as theme ANSI colors: Epic magenta, Story green, Bug red,
// Task blue, a sub-task cyan; anything else is muted. `mark`: the initials a row draws.
const TYPES = [
  [/epic/i, "ansi5", "EP"],
  [/story/i, "ansi2", "ST"],
  [/bug|defect|incident/i, "ansi1", "BU"],
  [/sub-?task|subtask/i, "ansi6", "SB"],
  [/task|todo|work item/i, "ansi4", "TA"],
  [/spike|research|investigation/i, "ansi3", "SP"],
];
export function typeOf(v, subtask = false) {
  const name = str(obj(v)?.name) ?? (subtask ? "Sub-task" : "");
  if (!name) return null;
  const hit = TYPES.find(([re]) => re.test(name)) ?? (subtask ? TYPES[3] : null);
  const [color, mark] = hit ? [hit[1], hit[2]] : ["dim", name.slice(0, 2).toUpperCase()];
  return { name, color, mark, subtask: subtask || Boolean(obj(v)?.subtask) };
}

// One issue as the panel shows it. `kind` says which Jira it came from: Cloud's description is a
// document, Server's is wiki markup.
export function issueOf(raw, { kind, base, sprintField = null, now = Date.now() } = {}) {
  const j = obj(raw);
  const key = str(j?.key);
  if (!j || !isKey(key)) return null;
  const f = obj(j.fields) ?? {};
  const sprint = sprintField ? sprintOf(f[sprintField]) : null;
  const markdown = kind === "cloud" ? adfToMarkdown(f.description) : wikiToMarkdown(f.description);
  const watches = obj(f.watches);
  const parent = obj(f.parent);
  return {
    key,
    url: `${base}/browse/${key}`,
    summary: str(f.summary) ?? "",
    type: typeOf(f.issuetype),
    status: statusOf(f.status),
    priority: priorityOf(f.priority),
    assignee: person(f.assignee),
    reporter: person(f.reporter),
    labels: list(f.labels).filter((l) => typeof l === "string"),
    created: str(f.created),
    updated: str(f.updated),
    age: relTime(str(f.updated), now),
    description: markdown || null,
    body: plainOf(markdown),
    parent: parent && isKey(str(parent.key)) ? { key: parent.key, summary: str(obj(parent.fields)?.summary) ?? "", status: statusOf(parent.fields?.status) } : null,
    subtasks: list(f.subtasks).map((s) => issueOf(s, { kind, base, now })).filter(Boolean),
    sprint,
    watching: typeof watches?.isWatching === "boolean" ? watches.isWatching : null,
    watchers: Number.isFinite(watches?.watchCount) ? watches.watchCount : null,
  };
}

// A search page -> its issues, or null when the answer is not a search result.
export function listOf(json, o) {
  const j = obj(json);
  if (!j || !Array.isArray(j.issues)) return null;
  return j.issues.map((it) => issueOf(it, o)).filter(Boolean);
}

// How to ask for the page after this one: Cloud pages with a token, Server with an offset. Null
// at the end (isLast, no token, or the last issue of total).
export function nextPage(json, kind, got) {
  const j = obj(json);
  if (!j) return null;
  if (kind === "cloud") {
    return j.isLast !== true && str(j.nextPageToken) ? { token: j.nextPageToken } : null;
  }
  const startAt = Number(j.startAt), total = Number(j.total);
  if (!Number.isFinite(startAt) || !Number.isFinite(total)) return null;
  return startAt + got < total ? { startAt: startAt + got } : null;
}

// The body of a Cloud search (POST /search/jql), and the query of a Server one (GET /search).
export const searchRequest = (jql, kind, page = null, fields = LIST_FIELDS) =>
  kind === "cloud"
    ? { body: { jql, fields, maxResults: PAGE, ...(page?.token ? { nextPageToken: page.token } : {}) } }
    : { query: { jql, fields: fields.join(","), maxResults: PAGE, ...(page ? { startAt: page.startAt } : {}) } };

// GET /field -> the Sprint field's id (customfield_NNNNN), or null.
export function sprintFieldOf(json) {
  const f = list(json).find((x) => obj(x) && (obj(x.schema)?.custom === "com.pyxis.greenhopper.jira:gh-sprint" || obj(x.schema)?.custom === "com.atlassian.teams:rm-teams-sprint-field") && str(x.id));
  return f ? f.id : null;
}

// The Sprint field's value: the active sprint, else the last one. Cloud gives objects; Server
// gives "com.atlassian.greenhopper.service.sprint.Sprint@…[id=1,state=ACTIVE,name=…]" strings.
export function sprintOf(value) {
  const all = (Array.isArray(value) ? value : value == null ? [] : [value]).map((v) => {
    if (obj(v)) return { name: str(v.name), state: str(v.state)?.toLowerCase() ?? null, end: str(v.endDate), start: str(v.startDate), goal: str(v.goal) };
    if (typeof v === "string") {
      const field = (k) => {
        const x = new RegExp(`[[,]${k}=([^,\\]]*)`).exec(v)?.[1];
        return x && x !== "<null>" ? x : null;
      };
      return { name: field("name"), state: field("state")?.toLowerCase() ?? null, end: field("endDate"), start: field("startDate"), goal: field("goal") };
    }
    return null;
  }).filter((s) => s?.name);
  if (!all.length) return null;
  const s = all.find((x) => x.state === "active") ?? all[all.length - 1];
  return { name: s.name, state: s.state ?? "closed", goal: s.goal, start: s.start, end: s.end, more: all.length - 1 };
}

// How long a sprint has: whole days to its end (negative once it is past), or null without an end.
export function sprintDays(sprint, now = Date.now()) {
  const end = parseTime(sprint?.end);
  return end === null ? null : Math.ceil((end - now) / 86400000) || 0; // not -0
}

// GET /myself -> { id, name, email, active }, or null. Cloud ids are accountIds, Server's are
// usernames: each is what the watchers endpoint of that Jira takes.
export function myselfOf(json, kind) {
  const j = obj(json);
  if (!j) return null;
  const id = kind === "cloud" ? str(j.accountId) : str(j.name);
  return id ? { id, name: str(j.displayName) ?? id, email: str(j.emailAddress), active: j.active !== false } : null;
}

// GET /issue/{key}/comment -> the comments, newest first. Cloud bodies are documents, Server's
// wiki markup; `renderedBody` (with expand=renderedBody) is HTML on both and is not used.
export function commentsOf(json, o) {
  const j = obj(json);
  if (!j || !Array.isArray(j.comments)) return null;
  const out = [];
  for (const c of j.comments) {
    if (!obj(c)) continue;
    const created = str(c.created);
    const markdown = o.kind === "cloud" ? adfToMarkdown(c.body) : wikiToMarkdown(c.body);
    out.push({
      id: String(c.id ?? out.length),
      author: person(c.author) ?? "Someone",
      created,
      edited: Boolean(str(c.updated) && created && c.updated !== created),
      text: markdown,
    });
  }
  const t = (c) => parseTime(c.created) ?? 0;
  out.sort((a, b) => t(b) - t(a));
  return { comments: out, total: Number.isFinite(j.total) ? j.total : out.length };
}

// Jira's error body: { errorMessages: [...], errors: { field: message } }.
export function errorText(status, body) {
  let msgs = [];
  try {
    const j = obj(JSON.parse(body));
    if (j) {
      if (Array.isArray(j.errorMessages)) msgs.push(...j.errorMessages.filter((m) => typeof m === "string"));
      if (obj(j.errors)) msgs.push(...Object.values(j.errors).filter((m) => typeof m === "string"));
      if (!msgs.length && typeof j.message === "string") msgs.push(j.message);
    }
  } catch { /* not JSON: an HTML login page, a proxy's text */ }
  msgs = msgs.map((m) => m.trim()).filter(Boolean);
  if (msgs.length) return msgs.join(" ").slice(0, 400);
  if (status === 404) return "Not found";
  if (status === 429) return "Jira is rate limiting; try again in a minute";
  if (status >= 500) return `Jira had a problem (HTTP ${status})`;
  return `HTTP ${status}`;
}

// ---- the list ----

// Rows of the Sprint list: grouped by status category — To Do, then In Progress, then Done, then
// anything else — each group in the order Jira sent it (its rank).
export function groupsOf(items) {
  const rank = (cat) => { const i = CATEGORIES.indexOf(cat); return i < 0 ? CATEGORIES.length : i; };
  const by = new Map();
  for (const it of items ?? []) {
    const cat = it.status?.cat ?? "other";
    if (!by.has(cat)) by.set(cat, []);
    by.get(cat).push(it);
  }
  return [...by.entries()].sort((a, b) => rank(a[0]) - rank(b[0])).map(([cat, list]) => ({ cat, label: CATEGORY_LABEL[cat], count: list.length, items: list }));
}

// ---- filter and sort ----

// Shared state: the status filter (`jira.filter`, the names of the statuses chosen — none is all of
// them) and the sort (`jira.sort`), kept by shared so the panel reads and writes the same choice.
export const FILTER_KEY = "jira.filter";
export const SORT_KEY = "jira.sort";
// The statuses the connected Jira has ({ sig, items: [{ name, cat }] | null }), read once per site so
// the filter's popup draws them and fills in when the answer lands.
export const STATUSES_KEY = "jira.statuses";


// GET /status: the statuses this Jira has, in the order its own workflow lists them, a category at a
// time. An issue's `status.name` is what the filter holds, since that is all a list row carries.
export function statusesOf(json) {
  const seen = new Set();
  const out = [];
  for (const s of list(json)) {
    const name = str(obj(s)?.name);
    if (!name || seen.has(name)) continue;
    const key = str(obj(s.statusCategory)?.key) ?? str(obj(s).cat);
    seen.add(name);
    out.push({ name, cat: CATEGORIES.includes(key) ? key : "other" });
  }
  const rank = (cat) => { const i = CATEGORIES.indexOf(cat); return i < 0 ? CATEGORIES.length : i; };
  return out
    .map((s, i) => ({ s, i }))
    .sort((a, b) => rank(a.s.cat) - rank(b.s.cat) || a.i - b.i) // Jira's own order within a category
    .map((x) => x.s);
}

// Those statuses as the filter draws them: a heading a category, its statuses under it.
export function statusGroups(statuses) {
  return groupsOf(statuses.map((s) => ({ status: s }))).map((g) => ({ cat: g.cat, label: g.label, items: g.items.map((x) => x.status) }));
}

// What the shared filter says, made safe: the names chosen, trimmed, without duplicates or blanks.
// None (or nothing usable) means every status.
export function filtersOf(value) {
  const names = Array.isArray(value) ? value : typeof value === "string" && value ? [value] : [];
  return [...new Set(names.filter((n) => typeof n === "string" && n.trim()).map((n) => n.trim()))];
}

// The issues whose status is one of those chosen (none: all of them). A name is matched against the
// issue's own status name, in any case; a category id ("new", "done") against its category, which is
// what an earlier version of the panel kept.
export function filteredBy(items, chosen) {
  const picked = filtersOf(chosen);
  const all = items ?? [];
  if (!picked.length) return all;
  const names = new Set(picked.filter((n) => !CATEGORIES.includes(n)).map((n) => n.toLowerCase()));
  const cats = new Set(picked.filter((n) => CATEGORIES.includes(n)));
  return all.filter((it) => names.has(String(it?.status?.name ?? "").toLowerCase()) || cats.has(it?.status?.cat));
}

// The fields a list can be sorted by. "" keeps Jira's own order (rank, or the order a search
// answered in), which is the default; the others sort the issues the panel already holds.
export const SORTS = [
  { id: "", label: "Jira order" },
  { id: "key", label: "Key" },
  { id: "type", label: "Type" },
  { id: "status", label: "Status" },
  { id: "priority", label: "Priority" },
  { id: "summary", label: "Summary" },
  { id: "assignee", label: "Assignee" },
  { id: "updated", label: "Updated" },
  { id: "created", label: "Created" },
];

export const DIRECTIONS = [
  { id: "asc", label: "Ascending", glyph: "↑" },
  { id: "desc", label: "Descending", glyph: "↓" },
];

const SORT_IDS = new Set(SORTS.map((s) => s.id));

// A field with dates reads newest first when picked; the rest read A to Z, 0 to 9.
export const defaultDir = (field) => (field === "updated" || field === "created" ? "desc" : "asc");

// What the shared sort state says, made safe: a known field (or none) and a known direction.
export function sortOf(value) {
  const v = value && typeof value === "object" ? value : {};
  const field = SORT_IDS.has(v.field) ? v.field : "";
  const dir = v.dir === "asc" || v.dir === "desc" ? v.dir : defaultDir(field);
  return { field, dir };
}

const KEY_PARTS = /^([A-Z][A-Z0-9_]*)-(\d+)$/;
// How each field compares: text A-Z, numbers by value, dates by time. A missing value (no
// priority, unassigned, no updated stamp) is null and stays last whichever direction.
function sortValue(item, field) {
  switch (field) {
    case "key": {
      const m = KEY_PARTS.exec(item?.key ?? "");
      return m ? [m[1], Number(m[2])] : [String(item?.key ?? ""), 0];
    }
    case "type": return item?.type?.name ?? null;
    case "status": return [CATEGORIES.indexOf(item?.status?.cat ?? "other") < 0 ? CATEGORIES.length : CATEGORIES.indexOf(item?.status?.cat ?? "other"), item?.status?.name ?? ""];
    case "priority": {
      const level = item?.priority?.level;
      return level === undefined ? null : [PRIORITY_RANK[level] ?? 9, item?.priority?.name ?? ""];
    }
    case "summary": return item?.summary ?? null;
    case "assignee": return item?.assignee ?? null;
    case "updated": return parseTime(item?.updated);
    case "created": return parseTime(item?.created);
    default: return null;
  }
}
const PRIORITY_RANK = { high: 0, raised: 1, normal: 2, low: 3, lowest: 4 };

function compareValues(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const c = compareValues(a[i], b[i]);
      if (c) return c;
    }
    return 0;
  }
  if (typeof a === "number" && typeof b === "number") return a > b ? 1 : a < b ? -1 : 0;
  return String(a ?? "").localeCompare(String(b ?? ""), undefined, { sensitivity: "base", numeric: true });
}

// The issues in the chosen order, as a new array; equal keys keep the order Jira sent them in
// (and missing values stay last both ways). No field: the same order.
export function sortItems(items, sort) {
  const { field, dir } = sortOf(sort);
  const list = [...(items ?? [])];
  if (!field) return list;
  const keyed = list.map((it, i) => ({ it, i, v: sortValue(it, field) }));
  keyed.sort((a, b) => {
    const an = a.v === null || a.v === undefined, bn = b.v === null || b.v === undefined;
    if (an !== bn) return an ? 1 : -1;
    if (an && bn) return a.i - b.i;
    const c = compareValues(a.v, b.v);
    if (c) return dir === "asc" ? c : -c;
    return a.i - b.i;
  });
  return keyed.map((x) => x.it);
}

// Filter first, then sort: what the list draws, before it is grouped.
export function arrange(items, filter, sort) {
  return sortItems(filteredBy(items, filter), sort);
}

// What a list draws, top to bottom: { kind: "head", cat, label, count } and { kind: "issue",
// index, item }. `order` is the issues in drawn order, which is what the arrows walk.
export function listRows(items, grouped) {
  const rows = [], order = [];
  const push = (item) => { rows.push({ kind: "issue", index: order.length, item }); order.push(item); };
  if (grouped) for (const g of groupsOf(items)) {
    rows.push({ kind: "head", cat: g.cat, label: g.label, count: g.count });
    g.items.forEach(push);
  } else (items ?? []).forEach(push);
  return { rows, order };
}

// The slug of a title for a branch name: apostrophes dropped (can't -> cant), punctuation and symbols
// of any script turned into separators, the first six words joined by dashes, lowercase, at most 40
// characters.
export function slug(summary) {
  const words = String(summary ?? "").replace(/['’]/g, "").replace(/[\p{P}\p{S}\u00a0]+/gu, " ").trim().split(/\s+/).slice(0, 6);
  return words.join("-").toLowerCase().slice(0, 40).replace(/-+$/, "");
}

// A template's {key} {title} {url} {slug} {body} and {branch}, which the branch template makes from
// the first four.
export function fill(template, vars) {
  return String(template ?? "").replace(/\{(key|title|url|slug|body|branch)\}/g, (_m, name) => vars[name] ?? "");
}

export function varsOf(issue, branchTemplate = "{key}") {
  const base = { key: issue.key, title: issue.summary, url: issue.url, slug: slug(issue.summary), body: issue.body ?? "" };
  return { ...base, branch: fill(branchTemplate, base).replace(/[-\s]+$/, "") };
}

// ---- time ----

// Jira writes "2026-12-17T10:20:30.123+0100": the offset gets its colon for Date.parse.
export function parseTime(iso) {
  if (typeof iso !== "string") return null;
  const t = Date.parse(iso.replace(/([+-]\d\d)(\d\d)$/, "$1:$2"));
  return Number.isFinite(t) ? t : null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function relTime(iso, now = Date.now()) {
  const t = parseTime(iso);
  if (t === null) return "";
  const s = Math.round((now - t) / 1000);
  // Each unit up to half a step past its last whole number: never "60m", "24h" or "8d".
  if (s < 45) return "just now";
  if (s < 59.5 * 60) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 23.5 * 3600) return `${Math.round(s / 3600)}h ago`;
  if (s < 7.5 * 86400) return `${Math.round(s / 86400)}d ago`;
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== new Date(now).getFullYear() ? ` ${d.getFullYear()}` : ""}`;
}

// How long ago a read was, for the header: "12s", "3m".
export function ago(ms, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  return s < 60 ? `${s}s` : `${Math.round(s / 60)}m`;
}

// ---- base64, of a string's UTF-8 bytes (no btoa or TextEncoder in a mod) ----

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function base64(text) {
  const b = [];
  for (const ch of String(text)) {
    const c = ch.codePointAt(0);
    if (c < 0x80) b.push(c);
    else if (c < 0x800) b.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) b.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else b.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  let out = "";
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < b.length ? B64[n & 63] : "=");
  }
  return out;
}

// ---- text: ADF and wiki markup to Markdown ----

const MAX_TEXT = 40000;
// An invisible break. It works anywhere, so nothing depends on agreeing with the Markdown reader
// about where a code span starts: `<` and `![` are harmless beside it, in code or out.
const BREAK = "\u200b";
const CONTROL = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ue000\ue001]/g;
const WEB = /^https?:\/\/[^\s<>"'`\\]+$/i;
const kids = (node) => (Array.isArray(node?.content) ? node.content : []);

// Text from Jira can hold Markdown and HTML of its own — an image, a link, a tag. Break the four
// spellings a renderer would act on; nothing else changes.
export function inert(text) {
  return String(text ?? "")
    .replace(/!\[/g, `!${BREAK}[`)
    .replace(/\]\(/g, `]${BREAK}(`)
    .replace(/\]:/g, `]${BREAK}:`)
    .replace(/<(?=[a-zA-Z/!?])/g, `<${BREAK}`);
}

// The link a converter makes itself: only http(s), with a label that is inert text. Any other
// scheme (mailto:, a custom app's) is written out, not linked: the panel opens http(s) only.
function link(label, href) {
  const text = inert(String(label ?? "")).replace(/[\[\]]/g, "");
  const url = String(href ?? "").trim();
  if (WEB.test(url)) return /\s/.test(url) ? `${text} (${url})` : `[${text}](${url})`;
  return url ? `${text} (${inert(url)})` : text;
}

function codeSpan(text) {
  const runs = String(text).match(/`+/g) ?? [];
  const mark = "`".repeat(Math.max(0, ...runs.map((r) => r.length)) + 1);
  const pad = /^`| `$/.test(String(text)) ? " " : "";
  return `${mark}${pad}${text}${pad}${mark}`;
}

// A fence longer than any run of backticks inside it, so the reader ends code where this does.
function fence(lang, lines) {
  const runs = lines.join("\n").match(/`+/g) ?? [];
  const mark = "`".repeat(Math.max(2, ...runs.map((r) => r.length)) + 1);
  return [`${mark}${/^[\w+#.-]+$/.test(lang ?? "") ? lang : ""}`, ...lines, mark].join("\n");
}

const tableRow = (cells) => `| ${cells.join(" | ")} |`;

function adfText(node) {
  let text = inert(String(node.text ?? ""));
  const marks = Array.isArray(node.marks) ? node.marks : [];
  const has = (type) => marks.some((m) => m?.type === type);
  // A fixed order, so the same marks always nest the same way wherever Jira puts them. Whitespace
  // stays outside the marks: `**Hello **` would not close, by Markdown's own rule.
  const wrap = (t, mark) => {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t);
    return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : t;
  };
  if (has("code")) text = codeSpan(text);
  if (has("strike")) text = wrap(text, "~~");
  if (has("em")) text = wrap(text, "*");
  if (has("strong")) text = wrap(text, "**");
  const href = marks.find((m) => m?.type === "link")?.attrs?.href;
  return href ? link(text, href) : text;
}

function adfInline(node, depth) {
  if (!obj(node) || depth > 40) return "";
  const attrs = obj(node.attrs) ?? {};
  switch (node.type) {
    case "text": return adfText(node);
    case "hardBreak": return "\n";
    case "mention": return `@${inert(String(attrs.text ?? "")).replace(/^@/, "")}`;
    case "emoji": return inert(String(attrs.text ?? attrs.shortName ?? ""));
    case "inlineCard": return link(attrs.url, attrs.url);
    case "media":
    case "mediaInline": return `_${inert(String(attrs.alt ?? attrs.altText ?? "attachment"))}_`;
    case "status": return `**[${inert(String(attrs.text ?? ""))}]**`;
    case "date": {
      const t = Number(attrs.timestamp);
      if (!Number.isFinite(t)) return "";
      const d = new Date(t);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    default: return kids(node).map((child) => adfInline(child, depth + 1)).join("");
  }
}

const adfInlineAll = (node, depth) => kids(node).map((child) => adfInline(child, depth + 1)).join("");

function adfList(node, depth) {
  const bullet = node.type === "bulletList";
  return kids(node).map((item, i) => {
    const prefix = bullet ? "- " : `${i + 1}. `;
    const text = kids(item).map((child) => (child?.type === "bulletList" || child?.type === "orderedList" ? adfList(child, depth + 1) : adfBlock(child, depth + 1))).filter((s) => s !== "").join("\n");
    return text.split("\n").map((line, n) => (n === 0 ? prefix : " ".repeat(prefix.length)) + line).join("\n");
  }).join("\n");
}

function adfTable(node, depth) {
  const rows = kids(node).map((row) => tableRow(kids(row).map((cell) => adfBlocks(kids(cell), depth + 1).replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|").trim() || " ")));
  if (!rows.length) return "";
  return [rows[0], tableRow(Array(Math.max(1, kids(kids(node)[0]).length)).fill("---")), ...rows.slice(1)].join("\n");
}

const quoted = (text) => text.split("\n").map((line) => `> ${line}`.trimEnd()).join("\n");

function adfBlock(node, depth) {
  if (!obj(node) || depth > 40) return "";
  const attrs = obj(node.attrs) ?? {};
  switch (node.type) {
    case "heading": return `${"#".repeat(Math.min(6, Math.max(1, Number(attrs.level) || 1)))} ${adfInlineAll(node, depth)}`;
    case "paragraph": return adfInlineAll(node, depth);
    case "bulletList":
    case "orderedList": return adfList(node, depth);
    case "codeBlock": return fence(attrs.language, kids(node).map((c) => String(c?.text ?? "")).join("").split("\n"));
    case "blockquote": return quoted(adfBlocks(kids(node), depth + 1));
    case "rule": return "---";
    case "table": return adfTable(node, depth);
    case "panel": {
      const kind = String(attrs.panelType ?? "info");
      const title = attrs.title ? inert(String(attrs.title)) : kind[0]?.toUpperCase() + kind.slice(1);
      return quoted(`**${title}**\n\n${adfBlocks(kids(node), depth + 1)}`);
    }
    case "expand": return `${attrs.title ? `**${inert(String(attrs.title))}**\n\n` : ""}${adfBlocks(kids(node), depth + 1)}`;
    case "mediaSingle":
    case "mediaGroup": return kids(node).map((child) => adfInline(child, depth + 1)).filter(Boolean).join("\n\n");
    case "taskList": return kids(node).map((item) => `- [${item?.attrs?.state === "DONE" ? "x" : " "}] ${adfInlineAll(item, depth + 1)}`).join("\n");
    case "decisionList": return kids(node).map((item) => adfBlocks(kids(item), depth + 1)).filter(Boolean).join("\n\n");
    default: return kids(node).some((child) => child?.type !== "text") ? adfBlocks(kids(node), depth + 1) : adfInlineAll(node, depth);
  }
}

const adfBlocks = (nodes, depth) => nodes.map((node) => adfBlock(node, depth)).filter((s) => s !== "").join("\n\n");

// An Atlassian Document -> Markdown. Nothing in it can make the panel load an image or open a
// link that is not http(s): every text run goes through inert(), every link through link().
export function adfToMarkdown(doc) {
  if (!obj(doc)) return "";
  return finish(adfBlock(doc, 0).trim());
}

// ---- wiki markup ----

const AROUND = "(^|[\\s(])";
const AFTER = "(?=$|[\\s.,;:!?)])";
const span = (mark) => new RegExp(`${AROUND}${mark}(\\S(?:[^\\n]*?\\S)?)${mark}${AFTER}`, "gm");
const W_BOLD = span("\\*"), W_ITALIC = span("_"), W_STRIKE = span("-"), W_INSERT = span("\\+"), W_SUP = span("\\^"), W_SUB = span("~");
const PICTURE = /(^|[^\w!])!([^\s!|][^!|\n]*)(?:\|([^!\n]*))?!/gm;
const ENTITY = { "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };

function pictureName(src, params) {
  const alt = /(?:^|,)\s*alt=("?)([^,"]+)\1/.exec(params ?? "")?.[2];
  return alt ?? src.split("/").pop() ?? "image";
}

function wikiInline(text) {
  return text
    .replace(/\[~([^\]\n]+)\]/g, (_m, user) => `@${inert(user)}`)
    .replace(/\[([^\[\]|\n]+)\|([^\[\]\s|]+)(?:\|[^\[\]]*)?\]/g, (_m, label, url) => link(label, url))
    .replace(/\[(https?:\/\/[^\[\]\s|]+)\]/gi, (_m, url) => link(url, url))
    .replace(W_BOLD, "$1**$2**")
    .replace(W_ITALIC, "$1*$2*")
    .replace(W_STRIKE, "$1~~$2~~")
    .replace(W_INSERT, "$1$2")
    .replace(W_SUP, "$1^$2^")
    .replace(W_SUB, "$1~$2~")
    // Pictures last: their `_name_` must not be read back as italics.
    .replace(PICTURE, (_m, before, src, params) => `${before}_${inert(pictureName(src, params))}_`);
}

const cells = (line, mark) => line.trim().replace(new RegExp(`^${mark}|${mark}$`, "g"), "").split(new RegExp(mark)).map((c) => c.trim());

function wikiLine(line) {
  const heading = /^h([1-6])\.\s+(.*)$/.exec(line);
  if (heading) return `${"#".repeat(Number(heading[1]))} ${heading[2]}`;
  const item = /^(\*+|#+)\s+(.*)$/.exec(line);
  if (item) {
    const pad = " ".repeat((item[1].length - 1) * (item[1][0] === "*" ? 2 : 3));
    return item[1][0] === "*" ? `${pad}- ${item[2]}` : `${pad}1. ${item[2]}`;
  }
  if (/^bq\.\s/.test(line)) return `> ${line.replace(/^bq\.\s+/, "")}`;
  if (/^\|\|.*\|\|\s*$/.test(line)) {
    const head = cells(line, "\\|\\|");
    return `${tableRow(head)}\n${tableRow(head.map(() => "---"))}`;
  }
  if (/^\|.*\|\s*$/.test(line)) return tableRow(cells(line, "\\|"));
  return line;
}

// Jira wiki markup -> Markdown, with the same guarantees as adfToMarkdown().
export function wikiToMarkdown(text) {
  if (typeof text !== "string") return "";
  const kept = []; // code keeps its stars and brackets while the rest is converted
  const keep = (value) => `\ue000${kept.push(value) - 1}\ue001`;
  const source = text
    .replace(/\r\n?/g, "\n")
    .replace(/[\ue000\ue001]/g, "")
    .replace(/\{code(?::([^}\n]*))?\}\n?([\s\S]*?)\n?\{code\}/gi, (_m, lang, code) => keep(fence(lang, code.split("\n"))))
    .replace(/\{noformat\}\n?([\s\S]*?)\n?\{noformat\}/gi, (_m, code) => keep(fence("", code.split("\n"))))
    .replace(/\{\{([^{}\n]+)\}\}/g, (_m, code) => keep(codeSpan(inert(code))))
    .replace(/\{quote\}\n?([\s\S]*?)\n?\{quote\}/gi, (_m, body) => keep(quoted(body)))
    .replace(/\{\s*(?:color|bgcolor|panel|span|section|column)[^}\n]*\}/gi, "");
  const lines = source.split("\n").map((raw) => {
    const line = /^-{4,}\s*$/.test(raw) ? "---" : raw;
    if (line === "---") return line;
    const plain = line.replace(/<br\s*\/?>|<\/?(?:p|div)\b[^>]*>/gi, "\n").replace(/&(?:nbsp|amp|lt|gt|quot|#39);/g, (e) => ENTITY[e] ?? e);
    return wikiLine(wikiInline(inert(plain)));
  });
  return finish(lines.join("\n").replace(/\ue000(\d+)\ue001/g, (_m, i) => kept[i]).trim());
}

// Over everything, code included: the output holds no image and no HTML tag a reader would draw.
function finish(text) {
  const clean = String(text).replace(CONTROL, "");
  const out = clean.length > MAX_TEXT ? `${clean.slice(0, MAX_TEXT)}\n\n…` : clean;
  return out.replace(/!\[/g, `!${BREAK}[`);
}

// Markdown as plain text, for an agent's first message: links keep their address, the emphasis
// marks and inline code go, headings and quotes lose their signs. Code blocks stay fenced.
export function plainOf(markdown) {
  return String(markdown ?? "")
    .replace(/\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g, (_m, label, url) => (label === url ? url : `${label} (${url})`))
    .replace(/(``|`)((?:(?!\1)[^\n])+?)\1/g, "$2")
    .replace(/(\*\*|~~)/g, "")
    .replace(/(^|[\s(])\*([^\s*][^*\n]*?)\*(?=$|[\s.,;:!?)])/g, "$1$2")
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, "")
    .replace(/^[ \t]*> ?/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
