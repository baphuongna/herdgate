// One Jira site over its REST API: the calls the panel makes and the errors they can end in. It
// takes `fetch`, a way to time a request out (`race(promise, ms)`) and a way to the token
// (`token()` → { value, source }), so it imports nothing from herdr and node can test it with a
// fake fetch. The token is asked for when the first request needs it and kept in memory only.
//
// Everything here reads, but the two watcher calls. An issue's status, assignee, comments and
// fields are never written: that stays in Jira, where the workflow is.
import { kindOf } from "./config.js";
import { COMMENTS, DETAIL_FIELDS, LIST_FIELDS, MAX_ITEMS, MAX_PAGES, base64, commentsOf, errorText, issueOf, listOf, myselfOf, nextPage, searchRequest, sprintFieldOf, statusesOf } from "./core.js";

export class JiraError extends Error {
  // kind: auth (Jira refused the token) | missing-token | timeout | http | network | bad (an
  // answer that is not what it should be)
  constructor(kind, message, status = null) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

const origin = (url) => /^(https?:\/\/[^/?#]+)/i.exec(String(url))?.[1].toLowerCase() ?? null;
const msg = (e) => String(e?.message ?? e).slice(0, 300);
const enc = encodeURIComponent;

export function encodeQuery(query) {
  return Object.entries(query ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${enc(k)}=${enc(String(v))}`)
    .join("&");
}

// `config`: config.js's. `token()`: token.js's read, resolving { value, source } or null — here it
// is a function so the client never holds a token it was not asked for.
export function createJira({ config, token, fetch, race, timeout = 15000 }) {
  const kind = kindOf(config);
  const base = config.site;
  const api = `${base}/rest/api/${kind === "cloud" ? 3 : 2}`;
  const home = origin(base);
  let secret = null; // the token in use, until Jira refuses it

  // Herdr's fetch says the address twice ("fetching <url> failed: error sending request for url
  // (<url>)"): beside the site, the path is enough.
  function unreachable(text) {
    const m = /^fetching (\S+) failed: error sending request for url \(\S+\)$/.exec(String(text));
    return m ? `fetching ${m[1].replace(/^[a-z]+:\/\/[^/]+/i, "")} failed` : String(text);
  }
  // One request. A 401 means the token is wrong and it is forgotten; a 403 usually means the
  // token has no right to this one thing (`auth403` false), so it is left alone. `body` is sent
  // as JSON; `raw` is a body already encoded.
  async function send(method, path, { body, raw, query, auth403 = true } = {}) {
    if (!secret) {
      const found = await token();
      if (!found) throw new JiraError("missing-token", "No Jira API token");
      secret = found.value;
    }
    const headers = {
      Accept: "application/json",
      Authorization: kind === "cloud" ? `Basic ${base64(`${config.email}:${secret}`)}` : `Bearer ${secret}`,
    };
    const options = { method, headers };
    if (body !== undefined || raw !== undefined) {
      headers["Content-Type"] = "application/json";
      options.body = raw ?? JSON.stringify(body);
    }
    const url = api + path + (query ? `?${encodeQuery(query)}` : "");
    let res;
    try {
      // fetch has no timeout of its own: the caller's race rejects, and a late answer is dropped.
      res = await race(fetch(url, options).then(async (r) => ({ status: r.status, ok: r.ok, url: r.url, text: await r.text() })), timeout);
    } catch (e) {
      if (e instanceof JiraError) throw e;
      throw new JiraError("network", `Can't reach ${base}: ${unreachable(msg(e))}`);
    }
    // A reply from another host: a redirect carried the request somewhere else. It must not carry
    // the token, and its answer is not Jira's.
    if (res.url && origin(res.url) !== home) {
      secret = null;
      throw new JiraError("network", "Jira sent the request to another host; check the site's address");
    }
    if (res.status === 401 || (res.status === 403 && auth403)) {
      const used = secret;
      secret = null;
      throw Object.assign(new JiraError("auth", `Jira refused the token (HTTP ${res.status})`, res.status), { used });
    }
    if (!res.ok) throw new JiraError("http", errorText(res.status, res.text), res.status);
    if (!res.text) return null;
    try {
      return JSON.parse(res.text);
    } catch {
      throw new JiraError("bad", "Jira's answer wasn't JSON (a login page?)");
    }
  }

  const of = { kind, base };

  return {
    kind,
    base,
    browse: (key) => `${base}/browse/${key}`,
    forget: () => { secret = null; },

    // Who the token is. The setup form's Test, and the id the watcher calls need.
    async myself() {
      const me = myselfOf(await send("GET", "/myself"), kind);
      if (!me) throw new JiraError("bad", "Couldn't read your Jira account");
      return me;
    },

    // Every issue a JQL finds, a page at a time, at most MAX_ITEMS.
    async search(jql, fields = LIST_FIELDS) {
      const issues = [];
      let page = null;
      for (let n = 0; n < MAX_PAGES; n++) {
        const r = searchRequest(jql, kind, page, fields);
        const json = await send(r.body ? "POST" : "GET", r.body ? "/search/jql" : "/search", r);
        const got = listOf(json, of);
        if (!got) throw new JiraError("bad", "Jira's answer wasn't a search result");
        issues.push(...got);
        page = nextPage(json, kind, got.length);
        if (!page || !got.length || issues.length >= MAX_ITEMS) break; // an empty page ends it, whatever a token says
      }
      return issues.slice(0, MAX_ITEMS);
    },

    // The Sprint field's id on this Jira (customfield_NNNNN), or null.
    async sprintField() {
      return sprintFieldOf(await send("GET", "/field"));
    },

    // The statuses this Jira has, as its workflow names them: what the status filter offers.
    async statuses() {
      return statusesOf(await send("GET", "/status"));
    },

    // One issue with everything the detail shows. `sprintField`: what sprintField() found, or
    // null. A 404, or a 403 for this one issue, reads as "not here, or not yours to see".
    async issue(key, sprintField = null) {
      const fields = [...DETAIL_FIELDS, ...(sprintField ? [sprintField] : [])];
      let json;
      try {
        json = await send("GET", `/issue/${enc(key)}`, { query: { fields: fields.join(",") }, auth403: false });
      } catch (e) {
        if (e instanceof JiraError && e.kind === "http" && (e.status === 404 || e.status === 403)) throw new JiraError("http", `No issue ${key}, or you can't see it`, e.status);
        throw e;
      }
      const issue = issueOf(json, { ...of, sprintField });
      if (!issue) throw new JiraError("bad", "Jira's answer wasn't an issue");
      return issue;
    },

    // The newest COMMENTS comments, newest first. Jira lists them oldest first, so when there are
    // more than the panel shows the last page is asked for by its offset.
    async comments(key) {
      const first = commentsOf(await send("GET", `/issue/${enc(key)}/comment`, { query: { maxResults: COMMENTS }, auth403: false }), of);
      if (!first) throw new JiraError("bad", "Jira's answer wasn't a comment list");
      if (first.total <= first.comments.length) return first;
      const last = commentsOf(await send("GET", `/issue/${enc(key)}/comment`, { query: { maxResults: COMMENTS, startAt: first.total - COMMENTS }, auth403: false }), of);
      return last?.comments.length ? last : first;
    },

    // Watching, or not: the one write. The body is the user's id as a JSON string, on both Jiras.
    async watch(key, id) {
      await send("POST", `/issue/${enc(key)}/watchers`, { raw: JSON.stringify(id), auth403: false });
    },
    async unwatch(key, id) {
      await send("DELETE", `/issue/${enc(key)}/watchers`, { query: kind === "cloud" ? { accountId: id } : { username: id }, auth403: false });
    },
  };
}
