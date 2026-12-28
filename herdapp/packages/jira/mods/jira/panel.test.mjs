import test from "node:test";
import assert from "node:assert/strict";
import { events, functionsFrom, view } from "../../../../docs/tests/mod-view.mjs";
import { readFileSync } from "node:fs";
import * as cfg from "./config.js";
import * as core from "./core.js";
import { createJira, JiraError } from "./client.js";
import * as tokens from "./token.js";
import * as mcp from "./mcp.js";
import * as alias from "./alias.js";

const source = (name) => new URL(`./${name}.js`, import.meta.url);
const plain = (x) => JSON.parse(JSON.stringify(x));
const HOME = "/home/test";
const FILE = `${HOME}/data/jira/config.json`;
const SITE = "https://example.atlassian.net";
const API = `${SITE}/rest/api/3`;
const LAYOUT = JSON.parse(readFileSync(new URL("../../../../layouts/herdgate-mods.json", import.meta.url), "utf8"));
// place.js as the panel uses it, over the shared state `open` writes and `asked` reads.
const placeOf = (store, tree = null, runs = []) => functionsFrom(source("place"), { layout: () => tree, run: (name, args) => runs.push([name, args]), checking: () => false, shared: (k) => store[k], setShared: (k, v) => { store[k] = v; } }, ["place", "show", "open", "ask", "fresh", "MOD", "ASK"]);
const ASK = "jira.ask";
const MOD = "jira";
const T = Object.fromEntries(["muted", "dim", "accent", "border", "foreground", "background", "working", "done", "blocked", "error", "selected", "hover", "input", "solid", "solid_foreground", "ansi1", "ansi2", "ansi3", "ansi4", "ansi5", "ansi6"].map((k) => [k, k]));

const status = (name, cat) => ({ name, statusCategory: { key: cat } });
const adf = (text) => ({ type: "doc", version: 1, content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const issue = (key, o = {}) => ({
  id: `1000${key.split("-")[1]}`, key,
  fields: {
    summary: o.summary ?? `Summary of ${key}`, issuetype: { name: o.type ?? "Bug" }, status: status(o.status ?? "In Progress", o.cat ?? "indeterminate"),
    priority: { name: "High" }, assignee: o.assignee === null ? null : { displayName: "Ada Lovelace" }, reporter: { displayName: "Grace Hopper" },
    labels: ["auth"], created: "2026-11-02T09:00:00.000+0000", updated: "2026-12-20T10:20:30.123+0100",
    description: o.description ?? adf(`Body of ${key}`), watches: { watchCount: 2, isWatching: o.watching ?? false },
    subtasks: o.subtasks ?? [],
  },
});
// GET /status, as a Jira whose workflow names its own statuses (not just the three categories).
const STD_STATUSES = [
  { name: "Open", statusCategory: { key: "new" } },
  { name: "In Progress", statusCategory: { key: "indeterminate" } },
  { name: "In Review", statusCategory: { key: "indeterminate" } },
  { name: "Done", statusCategory: { key: "done" } },
];
const LIST = {
  mine: [issue("WEB-1"), issue("WEB-2", { summary: "[Auth] Fix login: can't log in" }), issue("WEB-3", { status: "Open", cat: "new" })],
  watching: [issue("WEB-5", { watching: true })],
  sprint: [issue("WEB-7", { status: "Done", cat: "done" }), issue("WEB-8", { status: "Open", cat: "new" })],
  text: [issue("WEB-9")],
};

// A Jira answering as Cloud does, remembering every request.
function jiraServer(overrides = {}) {
  const calls = [];
  const respond = async (url, options) => {
    const path = new URL(url).pathname.replace(/^\/rest\/api\/[23]/, "");
    const body = options.body === undefined ? undefined : JSON.parse(options.body);
    const query = Object.fromEntries(new URL(url).searchParams);
    calls.push({ method: options.method, path, body, query, auth: options.headers.Authorization });
    if (overrides[path]) return overrides[path](body, query, calls.length);
    if (path === "/myself") return { json: { accountId: "5b10a2", displayName: "Ada Lovelace", emailAddress: "ada@example.co" } };
    if (path === "/search/jql") {
      const jql = body.jql;
      const list = /assignee = currentUser/.test(jql) ? LIST.mine : /watcher = currentUser/.test(jql) ? LIST.watching : /sprint in openSprints/.test(jql) ? LIST.sprint : LIST.text;
      return { json: { issues: list, isLast: true } };
    }
    if (path === "/field") return { json: [{ id: "customfield_10001", name: "Other", schema: { custom: "x" } }, { id: "customfield_10020", name: "Sprint", schema: { custom: "com.pyxis.greenhopper.jira:gh-sprint" } }] };
    if (path === "/status") return { json: STD_STATUSES };
    if (path.endsWith("/comment")) return { json: { startAt: 0, total: 2, maxResults: 50, comments: [{ id: "1", author: { displayName: "Ada" }, created: "2026-12-18T10:00:00.000+0000", updated: "2026-12-18T10:00:00.000+0000", body: adf("First") }, { id: "2", author: { displayName: "Grace" }, created: "2026-12-19T10:00:00.000+0000", updated: "2026-12-19T11:00:00.000+0000", body: adf("Edited later") }] } };
    if (path.endsWith("/watchers")) return { status: 204, text: "" };
    const key = decodeURIComponent(path.split("/").pop());
    if (!/^WEB-[1-9]$/.test(key)) return { status: 404, json: { errorMessages: [] } };
    const base = Object.values(LIST).flat().find((i) => i.key === key) ?? issue(key);
    return { json: { ...base, fields: { ...base.fields, customfield_10020: [{ state: "active", name: "Sprint 14", goal: "Ship it" }] } } };
  };
  return { calls, respond };
}

// The panel as Herdr would host it: elements that remember what was drawn and what a click does.
// `shown`: whether the panel's block is on screen; null: place.js's own answer, for the layout tree.
function mount(t, { configText = null, server = jiraServer(), token = "tok-1", shown = true, active = true, features, ask = undefined, tree = LAYOUT, names = false, mcpFiles = {}, platform = "linux" } = {}) {
  const { cx } = events();
  const elements = [], writes = [], overlays = [], clipboard = [], urls = [], toasts = [], scrolls = [], execs = [], focused = [], timers = [], runs = [], opened = [], glyphs = [];
  const store = { "herdgate.features": features, [ASK]: ask, "names.hidden": names || undefined };
  const where = placeOf(store, tree, runs);
  let stopped = 0;
  let release = null; // what the loop reading commands waits on, when it does
  const commands = [];
  // `el` is div, svg, h_flex and v_flex both: called with an icon, it is svg(CHROME(...)), and the
  // icon's markup is kept in `glyphs` (compare with CHROME(name)).
  const el = (name) => {
    if (typeof name === "string") glyphs.push(name);
    const node = { id: null, text: [], children: [], props: {}, clicks: {}, downs: {}, keydown: null, tip: null };
    const proxy = new Proxy(node, { get: (target, method) => (...a) => {
      switch (method) {
        case "id": node.id = a[0]; return proxy;
        case "child": (typeof a[0] === "string" ? node.text : node.children).push(a[0]); return proxy;
        case "children": node.children.push(...a[0]); return proxy;
        case "when": if (a[0]) a[1](proxy); return proxy;
        case "on_click": node.clicks.left = a[0]; return proxy;
        case "on_mouse_down": node.downs[a[0]] = a[1]; return proxy;
        case "on_key_down": node.keydown = a[0]; return proxy;
        case "tooltip": node.tip = a[0]; return proxy;
        case "node": return node;
        case "track_focus": node.focus = a[0]; return proxy;
        case "then": return undefined;
        default: node.props[method] = a[0]; return proxy;
      }
    } });
    elements.push(node);
    return proxy;
  };
  const input = (options) => {
    const handlers = {};
    let value = "";
    return { placeholder: options?.placeholder, handlers, value: () => value, set_value: (v) => { value = String(v ?? ""); }, focus() { act((own) => handlers.focus?.({}, own)); }, blur() { act((own) => handlers.blur?.({}, own)); }, emit: (name) => act((own) => handlers[name]?.({}, own)), on: (name, fn) => { handlers[name] = fn; } };
  };
  const files = { ...mcpFiles, [FILE]: configText };
  const state = { active, shown, writeFails: false, configText: null, drawing: false };
  const ui = functionsFrom(source("ui"), { div: el, svg: el, h_flex: el, v_flex: el, Input: { new: () => el() }, settings: () => ({}), theme: () => T },
    ["CHROME", "ICON", "button", "caption", "dot", "empty", "entry", "field", "finder", "formRow", "heading", "icon", "mono", "problem", "segmented", "working"]);
  const host = {
    ...ui, cfg, core, createJira, JiraError, tokens, mcp, alias, MOD: where.MOD, ASK: where.ASK, fresh: where.fresh,
    open: (...a) => { opened.push(a); return where.open(...a); },
    div: el, svg: el, image: el, h_flex: el, v_flex: el, InputState: { new: input }, ScrollHandle: { new: () => ({ scroll_to_item: (i) => scrolls.push(i) }) }, TextView: { markdown: (id, text) => el().id(id).child(text) },
    mkdir: async () => {}, fetch: async (url, options) => { const r = await server.respond(url, options); const status = r.status ?? 200; return { status, ok: status < 400, url, text: async () => (r.text !== undefined ? r.text : JSON.stringify(r.json ?? null)) }; },
    appHome: () => HOME, home: () => HOME, checking: () => false,
    exec: async (cmd, args, options) => { execs.push({ cmd, args, options }); return cmd === "printenv" && args[0] === "JIRA_API_TOKEN" && token ? { code: 0, stdout: token + "\n", stderr: "" } : { code: 1, stdout: "", stderr: "" }; },
    sh: async () => ({ code: 1, stdout: "", stderr: "" }),
    nextCommand: () => (commands.length ? Promise.resolve(commands.shift()) : new Promise((resolve) => { release = resolve; })),
    // A key command for the panel's own loop (usually the copy that only takes a key gets `open`).
    send: (command) => { if (release) { const r = release; release = null; r(command); } else commands.push(command); },
    notify: (n) => toasts.push(plain(n)), openOverlay: (o) => overlays.push(plain(o)), readTextFile: async (path) => { const text = state.configText ?? files[path]; if (text === undefined || text === null) throw new Error("ENOENT"); return text; },
    writeTextFile: async (path, text, expected) => { if (state.writeFails) throw new Error("EACCES"); writes.push({ path, text, expected }); files[path] = text; },
    theme: () => T, app: () => ({ active: state.active, platform }), place: shown === null ? where.place : () => ({ shown: state.shown }), shared: (k) => store[k], setShared: (k, v) => { store[k] = v; },
  };
  const isFocused = () => focused.at(-1) === "panel";
  let notified = 0;
  Object.assign(cx, { notify() { if (state.drawing) throw new TypeError("cx.notify() cannot run during render: notifying a view while rendering is a loop"); notified++; }, focus_handle: () => ({ focus: () => { if (state.drawing) throw new TypeError("FocusHandle.focus() cannot run during render or layout"); focused.push("panel"); }, is_focused: isFocused }), timer: { ...cx.timer, every: (ms) => { host.every = ms; return { cancel() {} }; }, after: (ms, fn) => { timers.push({ ms, fn }); return { cancel() {} }; } },
    open_url: (u) => urls.push(u), write_to_clipboard: (s) => clipboard.push(s), stop_propagation: () => { stopped++; } });
  // A handler's cx, as Herdr's (gpui-kit.d.ts, Context): valid for the call that produced it, and
  // after an `await` it reports a stale context. `act` runs a handler with its own cx and marks it
  // stale once the handler has returned, which for an async function is its first await.
  const STALE = "cx is no longer valid: it was captured during an earlier call and used later. Use cx.spawn or take cx from the callback arguments instead.";
  const act = (fn) => {
    let live = true;
    const guard = (f) => (...a) => { if (!live) throw new TypeError(STALE); return f(...a); };
    const own = new Proxy(cx, { get: (target, k) => {
      if (k === "timer") return { after: guard(target.timer.after), every: guard(target.timer.every) };
      const v = target[k];
      return typeof v === "function" && k !== "then" ? guard(v) : v;
    } });
    try { return fn(own); } finally { live = false; }
  };
  const p = view(source("panel"), host);
  // Herdr's nextCommand() answers when a key is pressed: the loop reading it never ends, so settle
  // waits for every job but that one.
  const jobs = [];
  cx.spawn = (fn) => { const job = fn(cx); jobs.push(job); return job; };
  p.init({}, cx);
  const loop = jobs[1];
  const settle = async () => { while (jobs.length) await Promise.all(jobs.splice(0).filter((j) => j !== loop)); };
  // What a click starts (Test, Save) is not a spawned job: give it a few turns, and settle what it spawns.
  const done = async () => { for (let i = 0; i < 4; i++) { await new Promise((r) => setTimeout(r, 2)); await settle(); } };
  // As Herdr draws: a focus handle refused while the panel is being drawn, a notify too.
  const render = () => { elements.length = 0; glyphs.length = 0; state.drawing = true; try { return act((own) => p.render(own)).node(); } finally { state.drawing = false; } };
  const find = (id) => elements.filter((n) => n.id === id).pop();
  const raw = (n) => (typeof n?.node === "function" ? n.node() : n);
  const texts = (node) => { node = raw(node); return typeof node === "string" ? [node] : Array.isArray(node) ? node.map(texts).flat() : node ? node.text.concat(node.children.map(texts)).flat() : []; };
  const click = (id) => { if (!find(id)) render(); const n = find(id); assert.ok(n?.clicks.left, `no clickable ${id}`); act((own) => n.clicks.left({}, own)); };
  const key = (e) => act((own) => p.key(typeof e === "string" ? { key: e } : e, own));
  // A key read by an element's own handler (the form's root reads Esc): as Herdr calls one.
  const keydown = (node, e) => act((own) => node.keydown(e, own));
  // What cx.timer.after was given, run at once (Herdr's wait for the keyboard to settle is short),
  // each with a cx of its own.
  const later = async () => { while (timers.length) timers.splice(0).forEach((timer) => timer.fn(cx)); await settle(); };
  // The panel's popups (menu.js), as Herdr hosts them: a copy with the props the panel opened it
  // with. A popup that goes, however it went, gets Herdr's final close(), as an overlay's does.
  // `agents`: what knownAgents() answers; `running`: what agents() lists, for the picker's sends;
  // `sends`: every `hc send` the popup ran, with what it answered.
  const sends = [];
  let hcAnswer = { code: 0, stdout: "", stderr: "" };
  const menu = (props, agents = [], running = []) => {
    const closed = [];
    let m;
    const gone = (id) => { closed.push(id); m.close(); };
    m = view(source("menu"), { ...host, checking: () => false, props: () => null, closeOverlay: gone, knownAgents: async () => agents, agents: () => running, shared: (k) => store[k], hc: async (args) => { sends.push(args); return hcAnswer; }, openOverlay: (o) => overlays.push(plain(o)), run: (name, args) => runs.push([name, args]), ask: where.ask, CHROME: ui.CHROME, ICON: ui.ICON });
    act((own) => m.init({ overlay: "o1", ...props }, own));
    return { m, closed, draw: () => act(() => m.render()).node(), key: (e) => act((own) => find("jira-menu").keydown(e, own)) };
  };
  return { p, cx, act, host, state, store, settle, done, later, render, find, texts, click, key, keydown, menu, sends, setHc: (answer) => { hcAnswer = answer; }, send: host.send, writes, overlays, clipboard, urls, toasts, scrolls, execs, focused, timers, runs, opened, glyphs, CHROME: ui.CHROME, calls: server.calls, get notified() { return notified; }, get stopped() { return stopped; } };
}

const settings = (o = {}) => JSON.stringify({ site: "example.atlassian.net", email: "ada@example.co", project: "WEB", ...o }, null, 2);
const findBlock = (node, id) => {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const match = findBlock(child, id);
    if (match) return match;
  }
};

test("with no settings the panel is its own setup form, which tests what it holds and saves it", async (t) => {
  const h = mount(t);
  await h.settle();
  assert.equal(h.p.loaded, true);
  assert.equal(h.p.config, null);
  const root = h.render();
  assert.ok(h.texts(h.find("jira-setup")).includes("Set up the Jira panel"));
  assert.equal(typeof h.find("jira-save").clicks.left, "function");
  assert.equal(h.find("jira-foot"), undefined);
  // Test with nothing: said, and nothing asked.
  h.click("jira-test");
  await h.settle();
  assert.deepEqual(plain(h.p.formNote), { error: true, text: "Fill in the site first" });
  assert.equal(h.calls.length, 0);
  // The form filled: Test asks Jira who the token is, and saves nothing.
  h.p.form.site.set_value("example.atlassian.net");
  h.p.form.email.set_value("ada@example.co");
  h.click("jira-test");
  await h.done();
  assert.deepEqual(plain(h.p.formNote), { error: false, text: "Connected as Ada Lovelace (ada@example.co) · https://example.atlassian.net" });
  assert.equal(h.calls[0].path, "/myself");
  assert.equal(h.writes.length, 0);
  // Save writes the file, reads it again and reads Jira.
  h.p.form.project.set_value("web");
  h.p.form.tokenCommand.set_value("pass show jira");
  h.p.form.tokenCommand.emit("submit");
  await h.done();
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].path, FILE);
  assert.equal(h.writes[0].expected, null);
  assert.equal(JSON.parse(h.writes[0].text).project, "WEB");
  assert.deepEqual(JSON.parse(h.writes[0].text).tokenCommand, ["pass", "show", "jira"]);
  assert.equal(h.p.editing, false);
  assert.equal(h.p.config.project, "WEB");
  assert.deepEqual(h.p.lists.mine.items.map((i) => i.key), ["WEB-1", "WEB-2", "WEB-3"]);
  const list = h.render();
  assert.deepEqual(["jira-issue-WEB-1", "jira-issue-WEB-2", "jira-issue-WEB-3"].map((id) => Boolean(h.find(id))), [true, true, true]);
  assert.ok(h.texts(h.find("jira-head")).some((s) => s.includes("3 · WEB · example.atlassian.net")));
});

test("Scan MCP fills the setup form from a Jira MCP server, and Save points the token at its file", async (t) => {
  const MCP = `${HOME}/.pi/agent/mcp.json`;
  const mcpFiles = { [MCP]: JSON.stringify({ mcpServers: { "mcp-atlassian": { command: "uvx", args: ["mcp-atlassian"], env: { JIRA_URL: "https://tasks.vetc.com.vn", JIRA_PERSONAL_TOKEN: "mcp-tok-9", CONFLUENCE_URL: "https://docs.vetc.com.vn", CONFLUENCE_PERSONAL_TOKEN: "" } } } }) };
  const server = jiraServer({
    "/myself": () => ({ json: { name: "ada", displayName: "Ada Lovelace", emailAddress: "ada@example.co" } }),
    "/search": () => ({ json: { issues: LIST.mine, total: LIST.mine.length, startAt: 0, maxResults: 50 } }),
  });
  const h = mount(t, { token: null, mcpFiles, server });
  await h.settle();
  h.render();
  assert.equal(typeof h.find("jira-scan").clicks.left, "function");
  h.click("jira-scan");
  await h.done();
  assert.deepEqual(plain(h.p.formNote), { error: false, text: "Filled from mcp-atlassian in ~/.pi/agent/mcp.json" });
  assert.equal(h.p.form.site.value(), "https://tasks.vetc.com.vn");
  assert.equal(h.p.form.tokenEnv.value(), "JIRA_PERSONAL_TOKEN");
  assert.equal(h.p.form.email.value(), "");
  assert.deepEqual(plain(h.p.formMcp), { file: MCP, server: "mcp-atlassian" });
  // Test uses the token written in the MCP server's env: no environment variable needed.
  h.click("jira-test");
  await h.done();
  assert.deepEqual(plain(h.p.formNote), { error: false, text: "Connected as Ada Lovelace (ada@example.co) · https://tasks.vetc.com.vn" });
  assert.equal(h.calls.at(-1).auth, "Bearer mcp-tok-9");
  assert.equal(h.writes.length, 0);
  // Save writes the settings and the MCP pointer, and reads Jira with that token.
  h.click("jira-save");
  await h.done();
  const saved = JSON.parse(h.writes[0].text);
  assert.deepEqual(saved.mcp, { file: MCP, server: "mcp-atlassian" });
  assert.equal(saved.site, "https://tasks.vetc.com.vn");
  assert.equal(saved.type, "");
  assert.equal(saved.tokenEnv, "JIRA_PERSONAL_TOKEN");
  assert.equal(h.p.config.site, "https://tasks.vetc.com.vn");
  assert.equal(h.calls.at(-1).auth, "Bearer mcp-tok-9");
  assert.equal(h.p.lists.mine.loaded, true);
  assert.deepEqual(h.p.lists.mine.items.map((i) => i.key), ["WEB-1", "WEB-2", "WEB-3"]);
});

test("Scan MCP with no Jira server says so and leaves the form alone", async (t) => {
  const h = mount(t, { mcpFiles: { [`${HOME}/.claude.json`]: JSON.stringify({ mcpServers: { other: { command: "npx", args: ["firecrawl-mcp"] } } }) } });
  await h.settle();
  h.render();
  h.click("jira-scan");
  await h.done();
  assert.equal(h.p.formNote.error, true);
  assert.match(h.p.formNote.text, /^No Jira MCP server in the 11 MCP configs looked at/);
  assert.equal(h.p.form.site.value(), "");
  assert.equal(h.p.formMcp, null);
});

test("a bad address is refused in place, and a failed save says so", async (t) => {
  const h = mount(t);
  await h.settle();
  h.p.form.site.set_value("https://me:secret@jira.example");
  h.p.form.email.set_value("ada@example.co");
  h.click("jira-test");
  await h.settle();
  assert.match(h.p.formNote.text, /^Fix the settings first: site: /);
  // A save that cannot write, from the setup form: said on the form, which stays (the settings
  // are still not usable), and nothing is read.
  h.p.form.site.set_value("x.atlassian.net");
  h.state.writeFails = true;
  h.click("jira-save");
  await h.done();
  assert.equal(h.p.formNote.error, true);
  assert.equal(h.p.formNote.text, "The settings were not saved: EACCES");
  assert.equal(h.p.config, null);
  assert.equal(h.p.formBusy, false);
  assert.equal(h.calls.length, 0);
});

test("over saved settings, a save that cannot write says so and the settings form stays; what was read is still shown", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  assert.equal(h.p.lists.mine.items.length, 3);
  h.click("jira-settings");
  assert.equal(h.p.editing, true);
  h.p.form.project.set_value("OTHER");
  h.state.writeFails = true;
  h.click("jira-save");
  await h.done();
  assert.equal(h.p.editing, true, "the form stays");
  assert.equal(h.p.formBusy, false);
  assert.deepEqual(plain(h.p.formNote), { error: true, text: "The settings were not saved: EACCES" });
  assert.equal(h.p.config.project, "WEB", "the settings in use are the saved ones");
  assert.equal(h.p.form.project.value(), "OTHER", "what was typed is kept");
  h.render();
  assert.ok(h.texts(h.find("jira-setup")).includes("The settings were not saved: EACCES"));
  // Esc leaves the form; the list is what it was.
  h.keydown(h.find(MOD), { key: "escape" });
  assert.equal(h.p.editing, false);
  assert.equal(h.p.lists.mine.items.length, 3);
  // Esc keeps the settings as they were, so the form opens with them again. Enter in a field
  // saves the same way (the field's submit).
  h.state.writeFails = false;
  h.click("jira-settings");
  assert.equal(h.p.form.project.value(), "WEB");
  h.p.form.project.set_value("OTHER");
  h.p.form.project.emit("submit");
  await h.done();
  assert.equal(h.p.editing, false);
  assert.equal(h.writes.length, 1);
  assert.equal(JSON.parse(h.writes[0].text).project, "OTHER");
  assert.equal(h.p.config.project, "OTHER");
});

test("the harness keeps Herdr's rule for a handler's cx: after an await it is stale, and a notify during a draw throws", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  let seen = null;
  h.act((own) => (async () => { await Promise.resolve(); try { own.notify(); } catch (e) { seen = e; } })());
  await new Promise((r) => setTimeout(r, 2));
  assert.match(String(seen), /^TypeError: cx is no longer valid/);
  // The task's own cx is good for as long as the task runs.
  let after = null;
  h.act((own) => own.spawn(async (task) => { await task.sleep(0); after = task.notify(); }));
  await h.settle();
  assert.equal(after, undefined);
  // A notify while the panel is drawn is refused (the panel's own draws never do it).
  assert.throws(() => { h.state.drawing = true; h.cx.notify(); }, /during render/);
  h.state.drawing = false;
  h.render();
});

test("with settings the list is read once the panel is on screen and Herdr is active; hidden or away, not", async (t) => {
  const hidden = mount(t, { configText: settings(), shown: false });
  await hidden.settle();
  assert.equal(hidden.calls.length, 0);
  assert.equal(hidden.render().children.length, 0);
  const away = mount(t, { configText: settings(), active: false });
  await away.settle();
  assert.equal(away.calls.length, 0);
  // Coming back: read at once.
  away.render();
  assert.equal(away.calls.length, 0);
  away.state.active = true;
  away.render();
  await away.settle();
  assert.equal(away.calls.length, 1);
  const shown = mount(t, { configText: settings() });
  await shown.settle();
  assert.deepEqual(shown.calls.map((c) => [c.method, c.path]), [["POST", "/search/jql"]]);
  assert.equal(shown.calls[0].auth, `Basic ${core.base64("ada@example.co:tok-1")}`);
  assert.equal(shown.host.every, 2000);
  assert.equal(shown.p.tab, "mine");
  // A settings file that cannot be used: the form, with what is wrong.
  const bad = mount(t, { configText: "{not json" });
  await bad.settle();
  assert.equal(bad.p.config, null);
  assert.equal(bad.p.problems.length, 2);
  assert.match(bad.p.problems[0], /^The settings file isn't JSON/);
  bad.render();
  assert.ok(bad.texts(bad.find("jira-setup")).some((s) => s.startsWith("The settings file isn't JSON")));
});

test("the list: the arrows walk the rows and Enter opens, as any list's do; the tabs are buttons, and no letter or digit is a command", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  h.render();
  assert.equal(h.p.lists.mine.sel, 0);
  h.key("down"); h.key("down"); h.key("down");
  assert.equal(h.p.lists.mine.sel, 2);
  assert.equal(h.stopped, 3);
  assert.deepEqual(h.scrolls, [1, 2, 2]);
  h.key("up");
  assert.equal(h.p.lists.mine.sel, 1);
  // Nothing else is a command: every action has its button, and the keys that were commands
  // (1-4 the tabs, / the search, r refresh, s settings) do nothing now.
  for (const k of ["x", "1", "3", "4", "/", "r", "s"]) h.key(k);
  assert.equal(h.stopped, 4);
  assert.equal(h.p.tab, "mine");
  assert.equal(h.p.editing, false);
  assert.equal(h.calls.filter((c) => c.path === "/search/jql").length, 1, "r read nothing again");
  h.click("jira-tabs-sprint");
  assert.equal(h.p.tab, "sprint");
  await h.settle();
  assert.deepEqual(h.p.lists.sprint.items.map((i) => i.key), ["WEB-7", "WEB-8"]); // as Jira sent it
  h.render();
  assert.deepEqual(h.find("jira-list").children.map((c) => c.node().id).filter((id) => /^jira-issue-/.test(id)), ["jira-issue-WEB-8", "jira-issue-WEB-7"]); // To Do before Done
  assert.deepEqual(h.texts(h.find("jira-list")).filter((s) => s === "TO DO" || s === "DONE"), ["TO DO", "DONE"]);
  h.click("jira-tabs-watching");
  await h.settle();
  assert.deepEqual(h.p.lists.watching.items.map((i) => i.key), ["WEB-5"]);
  h.click("jira-tabs-mine");
  assert.equal(h.p.tab, "mine");
  // A click on a row opens that issue.
  h.render();
  h.find("jira-issue-WEB-3").clicks.left({}, h.cx);
  assert.equal(h.p.detail.key, "WEB-3");
  assert.equal(h.p.lists.mine.sel, 2);
  await h.settle();
  assert.equal(h.p.detail.issue.summary, "Summary of WEB-3");
  // In the detail, Esc goes back; Enter opens the selected issue again.
  h.key("escape");
  assert.equal(h.p.detail, null);
  h.key("enter");
  assert.equal(h.p.detail.key, "WEB-3");
});

test("the status filter is a multi-select of the statuses the connected Jira has, several at once, and the order is a field and a direction", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  h.render();
  // Nothing filtered, in Jira's order, and no status has been asked for yet: the panel reads nothing
  // it does not show.
  const drawn = () => { h.render(); return h.find("jira-list").children.map((c) => c.node().id).filter((id) => /^jira-issue-/.test(id)); };
  assert.deepEqual(drawn(), ["jira-issue-WEB-1", "jira-issue-WEB-2", "jira-issue-WEB-3"]);
  assert.deepEqual(plain(h.p.filterOf()), []);
  assert.deepEqual(h.calls.map((c) => c.path), ["/search/jql"], "the statuses wait until the filter is opened");
  h.render();
  assert.ok(h.texts(h.find("jira-filter")).includes("All statuses ▾"), "the button says nothing is filtered");
  // The button opens the popup, and the statuses are read from this Jira: the ones its workflow names.
  h.click("jira-filter");
  await h.settle();
  assert.deepEqual(h.calls.map((c) => c.path), ["/search/jql", "/status"]);
  const read = plain(h.store[core.STATUSES_KEY]);
  assert.deepEqual(read.items, STD_STATUSES.map((x) => ({ name: x.name, cat: x.statusCategory.key })));
  assert.deepEqual(h.overlays.map((o) => [o.mod, o.kind, o.width]), [[MOD, "popup", 264]]);
  // The popup draws the statuses from shared state as it stands, so a popup opened before Jira
  // answers says it is reading and fills in when the answer lands (shared re-renders every copy).
  const keep = h.store[core.STATUSES_KEY];
  h.store[core.STATUSES_KEY] = { sig: keep.sig, items: null };
  const early = h.menu({ filter: { statuses: [], asked: true } });
  assert.equal(h.texts(early.draw()).includes("Reading the statuses from Jira…"), true, "says it is reading, not that there are none");
  h.store[core.STATUSES_KEY] = keep;
  const late = h.menu({ filter: { statuses: [], asked: true } });
  assert.ok(h.texts(late.draw()).includes("Done"), "the answer filled it in");
  // In the popup: Every status first, then a heading a category and the statuses under it.
  const pop = h.menu({ filter: { statuses: read.items } });
  const rows = h.texts(pop.draw());
  for (const s of ["Show only these statuses", "Every status", "To Do", "Open", "In Progress", "In Review", "Done"]) assert.ok(rows.includes(s), s);
  // Enter on the highlighted row picks that status, puts a check by it, writes shared state, and the
  // popup stays open for the next: several are picked one after the other.
  const pick = (menu, id) => {
    menu.draw();
    const row = menu.m.rows().find((r) => r.id === id);
    assert.ok(row, id);
    menu.m.choose(row, null);
  };
  pick(pop, "status-open");
  assert.deepEqual(plain(h.store[core.FILTER_KEY]), ["Open"]);
  assert.deepEqual(pop.closed, [], "the popup stays open: several are picked in a row");
  assert.deepEqual(drawn(), ["jira-issue-WEB-3"]);
  assert.ok(h.texts(h.find("jira-filter")).includes("Open ▾"), "the button names the one status");
  assert.equal(pop.m.rows().find((r) => r.id === "status-open").checked, true, "its row is checked");
  // Another status joins it (several at once: Open and In Progress).
  pick(pop, "status-in-progress");
  assert.deepEqual(plain(h.store[core.FILTER_KEY]), ["Open", "In Progress"]);
  assert.deepEqual(drawn(), ["jira-issue-WEB-1", "jira-issue-WEB-2", "jira-issue-WEB-3"]);
  h.render();
  assert.ok(h.texts(h.find("jira-filter")).includes("2 statuses ▾"), "the button counts them when there are several");
  // Picked again, a status leaves the filter on its own.
  pick(pop, "status-open");
  assert.deepEqual(plain(h.store[core.FILTER_KEY]), ["In Progress"]);
  assert.deepEqual(drawn(), ["jira-issue-WEB-1", "jira-issue-WEB-2"]);
  // Every status clears them all.
  pick(pop, "status-all");
  assert.deepEqual(plain(h.store[core.FILTER_KEY]), null);
  assert.deepEqual(drawn(), ["jira-issue-WEB-1", "jira-issue-WEB-2", "jira-issue-WEB-3"]);
  // Esc leaves the popup with the keyboard back to the panel, the choice kept.
  h.click("jira-filter");
  const esc = h.menu({ filter: { statuses: read.items } });
  esc.draw();
  esc.key({ key: "down" });
  esc.key({ key: "enter" });
  esc.key({ key: "escape" });
  assert.deepEqual(esc.closed, ["o1"]);
  assert.equal(Number.isInteger(h.store[ASK]?.at), true);
  // The header counts what the filter leaves.
  h.render();
  assert.ok(h.texts(h.find("jira-head")).some((s) => s.startsWith("1 · WEB")));
  // A filter nothing matches: said, with a way back.
  h.store[core.FILTER_KEY] = null;
  h.click("jira-filter");
  const none = h.menu({ filter: { statuses: read.items } });
  none.draw();
  none.m.choose(none.m.rows().find((r) => r.id === "status-open"), null);
  none.m.choose(none.m.rows().find((r) => r.id === "status-done"), null);
  assert.deepEqual(plain(h.store[core.FILTER_KEY]), ["Open", "Done"]);
  const held = h.p.lists.mine.items;
  h.p.lists.mine.items = held.filter((i) => i.status.name !== "Done" && i.status.name !== "Open");
  assert.deepEqual(drawn(), []);
  assert.ok(h.texts(h.find("jira-list")).includes("No Open / Done issues"));
  h.click("jira-clear-filter");
  assert.deepEqual(plain(h.p.filterOf()), []);
  h.p.lists.mine.items = held;
  // The order: Jira's own until a field is picked; Key A to Z, then the arrow flips it.
  assert.deepEqual(plain(h.p.sortOf()), { field: "", dir: "asc" });
  h.store[core.SORT_KEY] = { field: "key" };
  assert.deepEqual(drawn(), ["jira-issue-WEB-1", "jira-issue-WEB-2", "jira-issue-WEB-3"]);
  h.click("jira-sort-dir");
  assert.deepEqual(plain(h.store[core.SORT_KEY]), { field: "key", dir: "desc" });
  assert.deepEqual(drawn(), ["jira-issue-WEB-3", "jira-issue-WEB-2", "jira-issue-WEB-1"]);
  // The sort's own button says the field and its direction, and opens the popup.
  h.render();
  assert.ok(h.texts(h.find("jira-sort")).includes("Key ↓"));
  h.click("jira-sort");
  assert.deepEqual(h.overlays.map((o) => [o.mod, o.kind, o.props]).at(-1), [MOD, "popup", { sort: true }]);
});

test("the order popup: a field row writes it, both directions are rows, and the popup closes with the keyboard back to the panel", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  h.store[core.SORT_KEY] = { field: "summary", dir: "asc" };
  const sort = h.menu({ sort: true });
  const rows = h.texts(sort.draw());
  for (const s of ["Sort the list", "Sort by", "Jira order", "Key", "Summary", "Updated", "Direction", "Ascending", "Descending"]) assert.ok(rows.includes(s), s);
  // Enter on the field in use keeps its direction; on another field it takes that field's default.
  h.store[core.SORT_KEY] = { field: "summary", dir: "desc" };
  const again = h.menu({ sort: true });
  again.draw();
  // Jira order is first, Key second, Type third, Status, Priority, Summary sixth.
  for (let i = 0; i < 5; i++) again.key({ key: "down" });
  again.key({ key: "enter" });
  assert.deepEqual(plain(h.store[core.SORT_KEY]), { field: "summary", dir: "desc" }, "the field in use keeps its direction");
  assert.deepEqual(again.closed, ["o1"]);
  assert.equal(Number.isInteger(h.store[ASK]?.at), true, "the panel is asked back: it is still open under the popup");
  // A date picked for the first time reads newest first.
  h.store[core.SORT_KEY] = { field: "key", dir: "asc" };
  const picked = h.menu({ sort: true });
  picked.draw();
  for (let i = 0; i < 7; i++) picked.key({ key: "down" }); // Jira order, Key, Type, Status, Priority, Summary, Assignee, Updated
  picked.key({ key: "enter" });
  assert.deepEqual(plain(h.store[core.SORT_KEY]), { field: "updated", dir: "desc" });
  // On Jira's own order the direction rows cannot be reached at all: the keyboard walks the
  // fields only, and going round comes back to them.
  h.store[core.SORT_KEY] = { field: "", dir: "asc" };
  const bare = h.menu({ sort: true });
  const seen = [];
  bare.draw();
  for (let i = 0; i < 9; i++) { bare.key({ key: "down" }); seen.push(bare.m.rows().filter((r) => r.act && !r.disabled)[Math.min(bare.m.at, 8)]?.label); }
  assert.deepEqual(seen.filter(Boolean).every((l) => l !== "Ascending" && l !== "Descending"), true, "no direction is a choice without a field");
  bare.key({ key: "enter" });
  assert.deepEqual(plain(h.store[core.SORT_KEY]), { field: "", dir: "asc" }, "Jira's own order, unchanged");
  // With a field, the direction rows set it.
  h.store[core.SORT_KEY] = { field: "key", dir: "asc" };
  const dir = h.menu({ sort: true });
  dir.draw();
  for (let i = 0; i < 10; i++) dir.key({ key: "down" }); // Descending: 9 fields, then the two directions
  dir.key({ key: "enter" });
  assert.deepEqual(plain(h.store[core.SORT_KEY]), { field: "key", dir: "desc" });
});

test("the detail: what it shows, and its buttons — Back, Open in Jira, Copy Key, Copy Branch, Watch, An Agent…; no key but Esc", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  h.key("down");
  h.key("enter");
  await h.settle();
  const d = h.p.detail;
  assert.equal(d.key, "WEB-2");
  assert.deepEqual([d.issue.summary, d.issue.sprint.name, d.issue.watching, d.loading, d.error, d.commentsError], ["[Auth] Fix login: can't log in", "Sprint 14", false, false, null, null]);
  assert.deepEqual(d.comments.map((c) => [c.author, c.edited, c.text]), [["Grace", true, "Edited later"], ["Ada", false, "First"]]);
  assert.equal(d.commentsMore, false);
  const root = h.render();
  assert.equal(root.id, MOD);
  for (const id of ["jira-back", "jira-key", "jira-open", "jira-copy", "jira-branch", "jira-watch", "jira-agent", "jira-desc-WEB-2", "jira-comment-WEB-2-2", "jira-comment-WEB-2-1"]) assert.ok(h.find(id), id);
  const text = h.texts(h.find("jira-detail"));
  for (const s of ["· Bug", "↑ High", "[Auth] Fix login: can't log in", "Status", "In Progress", "Assignee", "Ada Lovelace", "Reporter", "Grace Hopper", "Sprint", "Sprint 14", "Labels", "auth", "DESCRIPTION", "Body of WEB-2", "COMMENTS", "2", "Edited later"]) assert.ok(text.includes(s), s);
  assert.ok(text.some((s) => s.endsWith(" · edited")), "a comment marked edited");
  assert.equal(h.texts(h.find("jira-watch")).join("|"), "Watch");
  assert.equal(h.find("jira-detail").id, "jira-detail");
  // The footer is a status line: what is open, whole where the row truncated it. It names no key.
  assert.equal(h.texts(h.find("jira-foot")).join(""), "WEB-2  [Auth] Fix login: can't log in");
  // The buttons: copy the key, copy the branch, open in Jira.
  h.click("jira-copy");
  assert.deepEqual(h.clipboard, ["WEB-2"]);
  h.click("jira-branch");
  assert.equal(h.clipboard[1], "feature/WEB-2-auth-fix-login-cant-log-in");
  h.click("jira-open");
  assert.deepEqual(h.urls, [`${SITE}/browse/WEB-2`]);
  assert.equal(h.p.flash, "Copied");
  h.render();
  assert.equal(h.texts(h.find("jira-branch")).join(""), "Copied", "the button that copied says so");
  assert.ok(h.texts(h.find("jira-foot")).includes("Copied"));
  h.click("jira-open");
  assert.equal(h.urls.length, 2);
  // An Agent: the picker popup, with what an agent needs.
  h.click("jira-agent");
  assert.equal(h.overlays.length, 1);
  assert.deepEqual([h.overlays[0].mod, h.overlays[0].kind, h.overlays[0].width], [MOD, "popup", 300]);
  assert.deepEqual(plain({ ...h.overlays[0].props.agents.issue, task: null }), { key: "WEB-2", summary: "[Auth] Fix login: can't log in", url: `${SITE}/browse/WEB-2`, branch: "feature/WEB-2-auth-fix-login-cant-log-in", task: null });
  assert.match(h.overlays[0].props.agents.issue.task, /^Work on WEB-2: \[Auth\] Fix login: can't log in \(https:\/\/example\.atlassian\.net\/browse\/WEB-2\)\.\n/);
  assert.ok(h.overlays[0].props.agents.issue.task.includes("Body of WEB-2"));
  assert.ok(h.overlays[0].props.agents.issue.task.endsWith("on the branch `feature/WEB-2-auth-fix-login-cant-log-in`."));
  // The letters that were commands (o, c, b, w, a, r) and Backspace do nothing now; Esc goes back.
  const calls = h.calls.length;
  for (const k of ["o", "c", "b", "w", "a", "r", "backspace"]) h.key(k);
  assert.equal(h.clipboard.length, 2);
  assert.equal(h.urls.length, 2);
  assert.equal(h.overlays.length, 1);
  assert.equal(h.calls.length, calls, "r read nothing again");
  assert.equal(h.p.detail?.key, "WEB-2");
  // A modified key is not ours.
  h.key({ key: "c", modifiers: { control: true } });
  assert.equal(h.clipboard.length, 2);
  h.key("escape");
  assert.equal(h.p.detail, null);
  // Back is a button too: it goes back to the list, with the list's selection kept.
  h.key("enter");
  assert.equal(h.p.detail.key, "WEB-2");
  await h.settle();
  h.render();
  assert.equal(h.find("jira-head").children[0].node().id, "jira-back");
  h.click("jira-back");
  assert.equal(h.p.detail, null);
  h.render();
  assert.equal(h.find("jira-back"), undefined, "the list's header has no Back");
});

test("watching: optimistic, written to Jira with the user's id, rolled back with a toast when Jira says no", async (t) => {
  const server = jiraServer({ "/issue/WEB-5/watchers": () => (++watchCalls % 2 ? { status: 403, json: { errorMessages: ["You can't watch this"] } } : { status: 204, text: "" }) });
  let watchCalls = 0;
  const h = mount(t, { configText: settings(), server });
  await h.settle();
  h.click("jira-tabs-watching");
  await h.settle();
  h.key("enter");
  await h.settle();
  const it = h.p.detail.issue;
  assert.deepEqual([it.watching, it.watchers], [true, 2]);
  // Stop watching: refused by Jira.
  h.click("jira-watch");
  assert.deepEqual([it.watching, it.watchers, h.p.detail.watchBusy], [false, 1, true]);
  await h.settle();
  assert.deepEqual([it.watching, it.watchers, h.p.detail.watchBusy], [true, 2, false]);
  assert.deepEqual(h.toasts, [{ title: "Couldn't stop watching WEB-5", body: "You can't watch this", level: "error" }]);
  assert.deepEqual(h.calls.filter((c) => c.path.endsWith("/watchers")).map((c) => [c.method, c.query.accountId]), [["DELETE", "5b10a2"]]);
  assert.equal(h.calls.find((c) => c.path === "/myself").path, "/myself");
  // Watch again: the request goes through, and the Watching list is stale now.
  h.click("jira-watch");
  await h.settle();
  assert.deepEqual([it.watching, it.watchers], [false, 1]);
  assert.equal(h.p.lists.watching.at, 0);
  assert.equal(h.toasts.length, 1);
});

test("the search box: a key, a link, jql:, or words; the Search button and the field's own submit search, and a result is opened by clicking its row", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  // The Search tab is its button, and its button puts the caret in the field.
  h.click("jira-tabs-search");
  assert.equal(h.p.tab, "search");
  assert.equal(h.p.typing, true);
  assert.equal(h.p.search.placeholder, "Key, link, jql: … or words", "the field names no key either");
  h.p.search.set_value("  web-9 ");
  h.p.search.emit("submit");
  assert.equal(h.p.detail.key, "WEB-9");
  assert.equal(h.p.typing, false);
  await h.settle();
  h.key("escape");
  h.p.search.set_value(`${SITE}/browse/WEB-1?focusedCommentId=1`);
  h.p.search.emit("submit");
  assert.equal(h.p.detail.key, "WEB-1");
  h.key("escape");
  // The button does what the field's submit does.
  h.p.search.set_value("jql: labels = auth ORDER BY key");
  h.render();
  h.click("jira-search-button");
  await h.settle();
  assert.equal(h.p.detail, null);
  assert.equal(h.p.lists.search.query, "jql: labels = auth ORDER BY key");
  assert.equal(h.calls.at(-1).body.jql, "labels = auth ORDER BY key");
  assert.deepEqual(h.p.lists.search.items.map((i) => i.key), ["WEB-9"]);
  h.p.search.set_value("login fails");
  h.click("jira-search-button");
  await h.settle();
  assert.equal(h.calls.at(-1).body.jql, 'project = "WEB" AND text ~ "login fails" ORDER BY updated DESC');
  // A result is opened by its row, which leaves the field; the issue is read, not the search again.
  h.render();
  const before = h.calls.length;
  h.find("jira-issue-WEB-9").clicks.left({}, h.cx);
  await h.settle();
  assert.equal(h.p.detail?.key, "WEB-9");
  assert.equal(h.p.typing, false);
  assert.equal(h.calls.slice(before).some((c) => c.path === "/search/jql"), false);
  h.key("escape");
  assert.equal(h.p.detail, null);
  // The text changed: the button asks again. The same text: it asks again too, as a Search button does.
  h.p.search.set_value("login fails again");
  h.click("jira-search-button");
  await h.settle();
  assert.equal(h.p.detail, null);
  assert.equal(h.calls.at(-1).body.jql, 'project = "WEB" AND text ~ "login fails again" ORDER BY updated DESC');
  h.p.search.set_value("   ");
  const asked = h.calls.length;
  h.click("jira-search-button");
  assert.deepEqual(plain(h.p.lists.search.items), []);
  assert.equal(h.p.lists.search.loaded, false);
  assert.equal(h.calls.length, asked);
  // In the field no key is the panel's but Esc, which leaves it; the arrows are the field's own.
  h.render();
  assert.equal(typeof h.find("jira-search").keydown, "function");
  h.p.search.focus();
  assert.equal(h.p.typing, true);
  h.find("jira-search").keydown({ key: "down" }, h.cx);
  assert.equal(h.p.typing, true);
  assert.equal(h.p.lists.search.sel, 0);
  h.find("jira-search").keydown({ key: "escape" }, h.cx);
  assert.equal(h.p.typing, false);
});

test("the Search tab is its field (its button puts the caret in it), and its empty state turns only while reading", async (t) => {
  let release = null; // the search's own read (words), held until let go; the lists answer at once
  const held = jiraServer({ "/search/jql": (body) => /text ~/.test(body.jql) ? new Promise((r) => { release = () => r({ json: { issues: [issue("WEB-5")], isLast: true } }); }) : { json: { issues: LIST.mine, isLast: true } } });
  const h = mount(t, { configText: settings(), server: held });
  await h.settle();
  assert.equal(h.p.tab, "mine");
  // The tab's button: the tab, and the caret in its field.
  h.click("jira-tabs-search");
  assert.equal(h.p.tab, "search");
  assert.equal(h.p.typing, true);
  // Again while on it: the caret still goes to the field.
  h.key("escape");
  assert.equal(h.p.typing, false);
  h.click("jira-tabs-search");
  assert.equal(h.p.typing, true);
  h.key("escape");
  // From another tab too.
  h.click("jira-tabs-mine");
  assert.equal(h.p.tab, "mine");
  h.click("jira-tabs-search");
  assert.equal(h.p.tab, "search");
  assert.equal(h.p.typing, true);
  h.key("escape");
  // Not read and not reading: the empty state stands still (no spinner) while it asks for a query.
  const l = h.p.lists.search;
  assert.equal(l.loaded, false);
  assert.equal(l.loading, false);
  h.render();
  assert.ok(h.glyphs.includes(h.CHROME("files")), "the still glyph");
  assert.ok(!h.glyphs.includes(h.CHROME("spinner")), "nothing is being read");
  // Reading: the spinner, in the list and in the header.
  h.p.search.set_value("login");
  h.p.search.emit("submit");
  for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 2));
  assert.equal(l.loading, true);
  h.render();
  assert.ok(h.glyphs.includes(h.CHROME("spinner")));
  release();
  await h.settle();
  assert.equal(l.loading, false);
  h.render();
  assert.ok(!h.glyphs.includes(h.CHROME("spinner")));
  assert.deepEqual(l.items.map((i) => i.key), ["WEB-5"]);
  assert.ok(h.find("jira-issue-WEB-5"), "the answer is the list now, not the empty state");
});

test("a refused token puts the panel in its auth state; Retry looks for the token again", async (t) => {
  let refused = true;
  const server = jiraServer({ "/search/jql": (body, _query, n) => (refused ? { status: 401, json: { message: "Basic Authentication Failure" } } : jiraServer().respond(`${API}/search/jql`, { method: "POST", headers: {}, body: JSON.stringify(body) })) });
  const h = mount(t, { configText: settings(), server });
  await h.settle();
  assert.deepEqual(plain(h.p.auth), { refused: true, source: "$JIRA_API_TOKEN", detail: null });
  assert.equal(h.p.tokenValue, null);
  assert.ok(h.p.rejected.has("tok-1"));
  assert.equal(h.p.lists.mine.error, null);
  assert.equal(h.p.lists.mine.items.length, 0);
  h.render();
  const box = h.texts(h.find("jira-list"));
  assert.ok(box.includes("Jira refused the token for ada@example.co"));
  assert.ok(box.includes("Token from $JIRA_API_TOKEN."));
  assert.equal(h.find("jira-issue-WEB-1"), undefined);
  // The panel does not retry on its own while refused, nor read.
  h.p.tick(h.cx);
  assert.equal(h.calls.length, 1);
  // Retry: the token is looked for again (it may have changed), and the list loads.
  refused = false;
  h.click("jira-refresh");
  await h.settle();
  assert.equal(h.p.auth, null);
  assert.equal(h.execs.filter((e) => e.cmd === "printenv").length, 2);
  assert.deepEqual(h.p.lists.mine.items.map((i) => i.key), ["WEB-1", "WEB-2", "WEB-3"]);
});

test("no token anywhere: the auth box says where it looked and how to give one", async (t) => {
  const h = mount(t, { configText: settings({ tokenCommand: ["pass", "show", "jira"] }), token: null });
  await h.settle();
  assert.deepEqual(plain(h.p.auth), { missing: true });
  h.render();
  const box = h.texts(h.find("jira-list"));
  assert.ok(box.includes("No Jira API token"));
  assert.ok(box.some((s) => s.startsWith("Nothing in $JIRA_API_TOKEN (Herdr's environment, then a login shell), and pass printed nothing.")));
  assert.equal(h.calls.length, 0);
});

test("a list that fails says so in place, and Retry loads it again", async (t) => {
  let down = true;
  const server = jiraServer({ "/search/jql": (body) => (down ? { status: 503, text: "<html>down</html>" } : jiraServer().respond(`${API}/search/jql`, { method: "POST", headers: {}, body: JSON.stringify(body) })) });
  const h = mount(t, { configText: settings(), server });
  await h.settle();
  assert.equal(h.p.lists.mine.error, "Jira had a problem (HTTP 503)");
  assert.equal(h.p.auth, null);
  h.render();
  const list = h.texts(h.find("jira-list"));
  assert.ok(list.includes("Couldn't load the list"));
  assert.ok(list.includes("Jira had a problem (HTTP 503)"));
  down = false;
  h.click("jira-refresh");
  await h.settle();
  assert.equal(h.p.lists.mine.error, null);
  assert.equal(h.p.lists.mine.items.length, 3);
  // An issue that isn't there.
  h.p.search.set_value("WEB-99");
  h.p.search.emit("submit");
  await h.settle();
  assert.equal(h.p.detail.error, "No issue WEB-99, or you can't see it");
  h.render();
  assert.ok(h.texts(h.find("jira-detail")).includes("Couldn't open WEB-99"));
});

test("a row's menu and the settings form", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  h.render();
  const row = h.find("jira-issue-WEB-1");
  assert.match(row.tip, /^WEB-1  Summary of WEB-1\nIn Progress · High · Bug\nAssignee: Ada Lovelace · updated /);
  row.downs.right({}, h.cx);
  assert.equal(h.overlays[0].props.menu.issue.key, "WEB-1");
  assert.equal(h.stopped, 1);
  h.click("jira-settings");
  assert.equal(h.p.editing, true);
  h.render();
  assert.ok(h.texts(h.find("jira-setup")).includes("Jira settings"));
  assert.equal(h.p.form.site.value(), "https://example.atlassian.net");
  assert.ok(h.find("jira-cancel"));
  assert.equal(h.find("jira-foot"), undefined, "no footer of keys: the form's buttons are its way");
  // Escape in the form is read by the form's own root, not by the panel's keys.
  h.key("escape");
  assert.equal(h.p.editing, true);
  h.find(MOD).keydown({ key: "escape" }, h.cx);
  assert.equal(h.p.editing, false);
  // Editing keeps the saved settings the form does not show.
  h.click("jira-settings");
  h.p.form.project.set_value("");
  h.click("jira-save");
  await h.done();
  assert.equal(JSON.parse(h.writes[0].text).project, "");
});

test("the selection follows its issue across a refresh, and a stale answer is dropped", async (t) => {
  let order = ["WEB-1", "WEB-2", "WEB-3"];
  const server = jiraServer({ "/search/jql": (body) => ({ json: { issues: order.map((k) => issue(k)), isLast: true } }) });
  const h = mount(t, { configText: settings(), server });
  await h.settle();
  h.key("down");
  assert.equal(h.p.lists.mine.sel, 1);
  order = ["WEB-3", "WEB-2", "WEB-1"];
  h.p.refresh(h.cx, true);
  await h.settle();
  assert.equal(h.p.lists.mine.sel, 1);
  assert.equal(h.p.lists.mine.items[1].key, "WEB-2");
  // The timer reads again only when due.
  const before = h.calls.length;
  h.p.tick(h.cx);
  assert.equal(h.calls.length, before);
  h.p.lists.mine.at = 0;
  h.p.tick(h.cx);
  await h.settle();
  assert.equal(h.calls.length, before + 1);
});

test("the settings file changing underneath resets what was held", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  assert.equal(h.p.me, null);
  h.key("down"); h.key("enter");
  await h.settle();
  h.click("jira-watch"); // who the token is, for the watcher call
  await h.settle();
  assert.deepEqual(plain(h.p.me), { id: "5b10a2", name: "Ada Lovelace", email: "ada@example.co", active: true });
  h.state.configText = settings({ email: "grace@example.co" });
  h.click("jira-refresh");
  await h.settle();
  assert.equal(h.p.sig, `${SITE}|cloud|grace@example.co|WEB`);
  assert.equal(h.p.me, null);
  assert.equal(h.p.detail, null);
  assert.deepEqual(h.p.lists.mine.items.map((i) => i.key), ["WEB-1", "WEB-2", "WEB-3"]);
  assert.ok(h.calls.at(-1).auth.includes(core.base64("grace@example.co:tok-1")));
});

test("the copy in main.js: the panel, a popup, or the keys-only copy that opens the panel", async (t) => {
  class Copy { constructor(kind) { this.kind = kind; } init(p) { this.given = p; } render() { return this.kind; } }
  const commands = [];
  let opened = 0;
  const host = { View: class {}, div: () => el0(), checking: () => false, nextCommand: () => new Promise((r) => commands.push(r)), props: () => undefined,
    open: () => { opened++; },
    Panel: class extends Copy { constructor() { super("panel"); } }, Menu: class extends Copy { constructor() { super("menu"); } } };
  const el0 = () => { const n = { value: null }; const p = new Proxy(n, { get: (_t, m) => (m === "node" ? () => n : (...a) => { if (m === "id") n.value = a[0]; return p; }) }); return p; };
  const { cx } = events();
  const turn = () => new Promise((r) => setTimeout(r, 0));
  const mod = view(source("main"), host);
  mod.init({}, cx);
  assert.equal(mod.render(cx), "panel");
  mod.init({ keys: true }, cx);
  assert.equal(mod.render(cx).node().value, "jira-keys");
  await turn();
  commands.shift()("open");
  await turn();
  assert.equal(opened, 1);
  // Any other command is not the key: nothing. (Whether the feature is on is place.js's, tried in
  // place.test.mjs.)
  commands.shift()("other");
  await turn();
  assert.equal(commands.length, 1, "the loop reads on");
  commands.shift()("open");
  await turn();
  assert.equal(opened, 2);
  // In a check, the loop is not left waiting on a command that never comes.
  commands.length = 0;
  const checked = view(source("main"), { ...host, checking: () => true });
  checked.init({ keys: true }, cx);
  await turn();
  assert.equal(commands.length, 0);
  mod.init({ menu: { issue: { key: "WEB-1" } } }, cx);
  assert.equal(mod.render(cx), "menu");
  assert.deepEqual(mod.copy.given, { menu: { issue: { key: "WEB-1" } } });
  mod.init({ agents: { issue: { key: "WEB-1" } } }, cx);
  assert.equal(mod.render(cx), "menu");
  await mod.close(cx);
});

test("the key asks for the keyboard: the panel takes it once, takes it again if it lost it, never from the settings form, and not when the ask is old", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  // A draw, then what it started (the keyboard moves in a task after the draw, never during it:
  // Herdr refuses a focus while the panel is being drawn, and the harness refuses it the same way).
  const draw = async () => { h.render(); await h.settle(); };
  assert.equal(h.focused.length, 0, "nothing asked, nothing taken");
  // jira.open wrote the ask (place.js `open`): the next draw takes it, and says to take it again
  // shortly after, since a block shown a moment ago may not keep it.
  h.store[ASK] = { at: Date.now() };
  await draw();
  assert.deepEqual(h.focused, ["panel"]);
  // (What was asked of the timer before is the read's own 15 s limit.)
  assert.deepEqual(h.timers.slice(-2).map((x) => x.ms), [150, 450]);
  h.timers.splice(0, h.timers.length - 2); // the read's timer is not the keyboard's
  // The same ask is not taken twice, however often the panel is drawn.
  await draw();
  assert.equal(h.focused.length, 1);
  assert.equal(h.timers.length, 2);
  // Lost to a terminal in between: both moments look, the first takes it, the second sees it kept.
  h.focused.push("terminal");
  await h.later();
  assert.deepEqual(h.focused, ["panel", "terminal", "panel"]);
  assert.equal(h.timers.length, 0);
  // Kept: neither moment touches it.
  h.store[ASK] = { at: Date.now() + 1 };
  await draw();
  await h.later();
  assert.equal(h.focused.length, 4);
  // While the settings form is up, its fields keep the keyboard.
  h.click("jira-settings");
  assert.equal(h.p.editing, true);
  h.store[ASK] = { at: Date.now() + 2 };
  await draw();
  await h.later();
  assert.equal(h.focused.length, 4);
  assert.equal(h.timers.length, 0);
  h.p.cancelEdit(h.cx);
  // An ask from long before (the key pressed, the panel shown much later by the tab bar) is not
  // taken: by then the keyboard is elsewhere on purpose.
  h.store[ASK] = { at: Date.now() - 20_000 };
  await draw();
  await h.later();
  assert.equal(h.focused.length, 4);
  // Off screen, nothing is taken: the ask waits for the draw that puts the panel on screen.
  h.state.shown = false;
  h.store[ASK] = { at: Date.now() + 3 };
  await draw();
  assert.equal(h.focused.length, 4);
  h.state.shown = true;
  await draw();
  assert.equal(h.focused.length, 5);
  await h.later();
});

test("`open` given to the panel's own copy opens the panel too, and the keyboard follows once the block is on screen", async (t) => {
  const tree = JSON.parse(JSON.stringify(LAYOUT));
  const h = mount(t, { configText: settings(), shown: null, tree });
  await h.settle();
  const turn = () => new Promise((r) => setTimeout(r, 2));
  // Hidden, as the layout ships it: an ask is not taken off screen.
  h.store[ASK] = { at: Date.now() };
  h.render();
  await h.settle();
  assert.equal(h.focused.length, 0);
  assert.equal(h.calls.length, 0, "and nothing is read");
  const askedAt = h.store[ASK].at;
  // The key, to this copy of the mod (the copy that only takes a key usually has it): the layout
  // commands run, as the tab bar's buttons run them, and the ask is kept (it is fresh).
  h.send("open");
  await turn();
  assert.deepEqual(plain(h.runs), [["layout.select", { stack: "panel-body", child: "jira" }], ["layout.show", { id: "panel" }], ["layout.show", { id: "jira" }]]);
  assert.equal(h.store[ASK].at, askedAt, "the ask is kept: it is fresh");
  assert.equal(h.opened.length, 1);
  // The layout as those commands leave it: on screen. The panel is drawn there, reads Jira, and
  // takes the keyboard.
  const body = findBlock(tree, "panel-body");
  body.active = "jira";
  delete body.children.at(-1).hidden;
  delete findBlock(tree, "panel").hidden;
  h.render();
  await h.settle();
  assert.deepEqual(h.focused, ["panel"]);
  assert.deepEqual(h.p.lists.mine.items.map((i) => i.key), ["WEB-1", "WEB-2", "WEB-3"]);
  // The panel binds no key of its own now (the search field's arrows once were commands): a
  // command it does not know is left alone.
  h.send("down");
  await turn();
  assert.equal(h.p.lists.mine.sel, 0);
});

test("a command the panel does not know (a home may still hold the search field's old arrows) moves nothing, and the loop still ends its turn with a notify, touching its cx", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  assert.equal(h.p.lists.mine.sel, 0);
  const before = h.notified;
  h.send("down");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(h.p.lists.mine.sel, 0, "the arrows are the list's, read when it has the keyboard: not a command");
  assert.ok(h.notified > before, "the turn ends with a notify");
  const again = h.notified;
  h.send("up");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(h.p.lists.mine.sel, 0);
  assert.ok(h.notified > again);
});

test("a list that fails says it once, in the list, with Retry; the header keeps what it says of the list", async (t) => {
  const server = jiraServer({ "/search/jql": () => ({ status: 503, text: "<html>down</html>" }) });
  const h = mount(t, { configText: settings(), server });
  await h.settle();
  assert.equal(h.p.lists.mine.error, "Jira had a problem (HTTP 503)");
  const root = h.render();
  const texts = h.texts(root);
  assert.equal(texts.filter((s) => s === "Jira had a problem (HTTP 503)").length, 1, "said once");
  assert.ok(h.texts(h.find("jira-list")).includes("Couldn't load the list"));
  assert.ok(h.texts(h.find("jira-head")).some((s) => /example\.atlassian\.net/.test(s)), "the header still names the site");
  // The detail's footer says what is open, in a line that fits the panel: no keys.
  h.p.lists.mine.error = null;
  h.p.lists.mine.items = [issue("WEB-1")];
  h.key("down");
  h.key("up");
  h.key("enter");
  await h.settle();
  h.render();
  assert.equal(h.texts(h.find("jira-foot")).join(""), "WEB-1  Summary of WEB-1");
});

test("Hide Names: the site in the header and the account in the auth box are made up while names are hidden; the issues are content and stay", async (t) => {
  const plainHost = "example.atlassian.net";
  const real = mount(t, { configText: settings() });
  await real.settle();
  real.render();
  assert.ok(real.texts(real.find("jira-head")).some((s) => s.includes(plainHost)));
  const hidden = mount(t, { configText: settings(), names: true });
  await hidden.settle();
  assert.equal(hidden.p.hidden(), true);
  assert.equal(hidden.p.host(), alias.machine(plainHost));
  assert.notEqual(hidden.p.host(), plainHost);
  assert.equal(hidden.p.account(), alias.project("ada@example.co"));
  hidden.render();
  const head = hidden.texts(hidden.find("jira-head")).join(" ");
  assert.ok(head.includes(alias.machine(plainHost)));
  assert.ok(!head.includes(plainHost));
  assert.ok(hidden.texts(hidden.find("jira-list")).some((s) => s === "Summary of WEB-1"), "the issues stay");
  // The auth box names the account by its made-up name.
  hidden.p.auth = { refused: true, source: "$JIRA_API_TOKEN", detail: null };
  hidden.render();
  const box = hidden.texts(hidden.find("jira-list")).join(" ");
  assert.ok(box.includes(`Jira refused the token for ${alias.project("ada@example.co")}`));
  assert.ok(!box.includes("ada@example.co"));
  // Names shown again: the real ones.
  hidden.store["names.hidden"] = false;
  assert.equal(hidden.p.host(), plainHost);
  assert.equal(hidden.p.account(), "ada@example.co");
});

const HANDOFF = { key: "WEB-1", summary: "Summary of WEB-1", url: `${SITE}/browse/WEB-1`, branch: "feature/WEB-1-summary-of", task: "Work on WEB-1" };
const AGENTS = [{ name: "Claude Code", installed: true, run: ["claude"], icon: "mods/x/claude.svg", tint: "#d97757" }, { name: "Codex", installed: true, run: ["codex"], icon: "mods/x/codex.svg" }, { name: "Not installed", installed: false, run: ["nope"] }];

test("a row's menu: Esc gives the keyboard back to the panel (a new ask); Copy does too; Give It to an Agent… opens the picker without asking", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  assert.equal(h.store[ASK], undefined);
  // Esc on the menu: closed, and the panel asked to take the keyboard.
  const menu = h.menu({ menu: { issue: HANDOFF } });
  const drawn = menu.draw();
  assert.deepEqual(h.texts(drawn).filter((s) => /Open in Jira|Copy Key|Copy Branch Name|Give It to an Agent…/.test(s)), ["Open in Jira", "Copy Key", "Copy Branch Name", "Give It to an Agent…"]);
  menu.key({ key: "escape" });
  assert.deepEqual(menu.closed, ["o1"]);
  assert.equal(Number.isInteger(h.store[ASK]?.at), true);
  // Copy Key: closed, copied, and asked.
  h.store[ASK] = undefined;
  const copy = h.menu({ menu: { issue: HANDOFF } });
  copy.draw();
  copy.key({ key: "down" });
  copy.key({ key: "enter" });
  assert.deepEqual(copy.closed, ["o1"]);
  assert.deepEqual(h.clipboard, ["WEB-1"]);
  assert.equal(Number.isInteger(h.store[ASK]?.at), true);
  // Give It to an Agent…: the menu closes, the picker opens over the panel, and the panel is not
  // asked: the picker has the keyboard.
  h.store[ASK] = undefined;
  h.overlays.length = 0;
  const start = h.menu({ menu: { issue: HANDOFF } });
  start.draw();
  start.key({ key: "down" });
  start.key({ key: "down" });
  start.key({ key: "down" });
  start.key({ key: "enter" });
  assert.deepEqual(start.closed, ["o1"]);
  assert.deepEqual(h.overlays.map((o) => [o.mod, o.kind, o.width, o.props]), [["jira", "popup", 300, { agents: { issue: HANDOFF } }]]);
  assert.equal(h.store[ASK], undefined);
});

const RUNNING = [
  { address: "t3", name: "pi", space_name: "herdgate", tab_name: "fix-login", status: "idle", program: { key: "pi", name: "Pi", agent: true, shell: false } },
  { address: "t7", name: "pi", space_name: "herdgate", tab_name: "review", status: "working", program: { key: "pi", name: "Pi", agent: true, shell: false } },
  { address: "t9", name: "zsh", tab_name: "shell", status: "idle", program: { key: "shell", name: "zsh", agent: false, shell: true } },
];

test("the agent picker lists the agents running now, and a choice sends the issue to that terminal", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  const picker = h.menu({ agents: { issue: HANDOFF } }, AGENTS, RUNNING);
  picker.draw();
  await new Promise((r) => setTimeout(r, 2));
  const rows = h.texts(picker.draw());
  // The running ones first, each named for its agent with where it is and what it is doing; the
  // plain shell is not offered, and neither is an agent that is not installed.
  assert.deepEqual(rows.filter((s) => s === "Send it to an agent running" || s === "Or start a new one"), ["Send it to an agent running", "Or start a new one"]);
  assert.ok(rows.includes("Pi") && rows.includes("herdgate · fix-login") && rows.includes("working · herdgate · review"));
  assert.ok(!rows.includes("zsh"), "a plain shell is not an agent");
  assert.ok(h.texts(picker.draw()).includes("An agent on WEB-1"));
  // Enter on the first row: the issue goes to t3, which is closed, and the panel is asked back.
  picker.key({ key: "enter" });
  assert.deepEqual(picker.closed, ["o1"]);
  assert.deepEqual(plain(h.sends), [["send", "t3", "Work on WEB-1"]]);
  await new Promise((r) => setTimeout(r, 2));
  assert.deepEqual(h.toasts.map((x) => x.title), ["Sent WEB-1 to Pi"]);
  assert.equal(Number.isInteger(h.store[ASK]?.at), true, "the panel keeps the issue's keys");
  assert.deepEqual(h.runs, [], "no tab is started");
  // A send hc refuses: said, and nothing else.
  h.setHc({ code: 1, stdout: "", stderr: "no such terminal" });
  const refused = h.menu({ agents: { issue: HANDOFF } }, AGENTS, RUNNING);
  refused.draw();
  await new Promise((r) => setTimeout(r, 2));
  refused.key({ key: "down" });
  refused.key({ key: "enter" });
  await new Promise((r) => setTimeout(r, 2));
  assert.deepEqual(h.toasts.at(-1), { title: "Couldn't send WEB-1 to Pi", body: "no such terminal", level: "error" });
});

test("the agent picker lists the installed agents too; a choice starts one in a new tab and asks nothing; Esc asks the panel", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  const picker = h.menu({ agents: { issue: HANDOFF } }, AGENTS);
  const drawn = picker.draw();
  assert.equal(h.texts(drawn).includes("Reading the agents…"), true, "knownAgents is awaited");
  await new Promise((r) => setTimeout(r, 2));
  assert.equal(picker.m.agents.length, 2, "the installed ones only");
  const rows = h.texts(picker.draw());
  assert.ok(rows.includes("Claude Code") && rows.includes("Codex") && !rows.includes("Not installed"));
  assert.ok(rows.includes("Start an agent"));
  picker.key({ key: "down" });
  picker.key({ key: "enter" });
  assert.deepEqual(plain(h.runs.filter((r) => r[0] === "tab.new")), [["tab.new", { name: "WEB-1", argv: ["codex"], task: "Work on WEB-1" }]]);
  assert.deepEqual(picker.closed, ["o1"]);
  assert.equal(h.store[ASK], undefined, "the new tab has the keyboard");
  // Esc on the picker: the panel is asked to take the keyboard back.
  const again = h.menu({ agents: { issue: HANDOFF } }, AGENTS);
  again.draw();
  again.key({ key: "escape" });
  assert.deepEqual(again.closed, ["o1"]);
  assert.equal(Number.isInteger(h.store[ASK]?.at), true);
  // No agent to give it to: said, and Enter or Esc closes it the same way.
  h.store[ASK] = undefined;
  const none = h.menu({ agents: { issue: HANDOFF } }, []);
  none.draw();
  await new Promise((r) => setTimeout(r, 2));
  assert.ok(h.texts(none.draw()).includes("No agent is running or installed on this machine"));
  none.key({ key: "enter" });
  assert.deepEqual(none.closed, ["o1"]);
  assert.equal(Number.isInteger(h.store[ASK]?.at), true);
});

test("every action is a button, and nothing the panel draws names a key: no tooltip, footer, placeholder, empty state or popup; keys.json binds only the key that opens the panel", async (t) => {
  const h = mount(t, { configText: settings() });
  await h.settle();
  // A key named: a capitalized key's word, the return sign, or a letter in brackets as a shortcut.
  // (The priority's marks use ↑ and ↓, and an issue has a "key" of its own: neither is one.)
  const named = (s) => /\b(?:Esc|Enter|Shift|Cmd|Ctrl|Super)\b|↵|\([a-z0-9]\)/.test(s);
  const walk = function* (n) {
    n = typeof n?.node === "function" ? n.node() : n;
    if (!n || typeof n !== "object") return;
    yield n;
    for (const c of n.children ?? []) yield* walk(c);
  };
  const sweep = (label) => {
    const root = h.render();
    const nodes = [...walk(root)];
    const tips = nodes.map((n) => n.tip).filter(Boolean);
    const texts = h.texts(root).filter((s) => typeof s === "string");
    const words = [...tips, ...texts, h.p.search.placeholder];
    for (const s of words) assert.ok(!named(s), `${label}: names a key: ${JSON.stringify(s)}`);
    return new Set(nodes.filter((n) => n.clicks.left).map((n) => n.id));
  };
  // The list: every action has its button.
  let buttons = sweep("the list");
  for (const id of ["jira-tabs-sprint", "jira-tabs-mine", "jira-tabs-watching", "jira-tabs-search", "jira-filter", "jira-sort", "jira-settings", "jira-refresh", "jira-issue-WEB-1"]) assert.ok(buttons.has(id), id);
  // The Search tab: a Search button beside the field.
  h.click("jira-tabs-search");
  buttons = sweep("the search tab");
  assert.ok(buttons.has("jira-search-button"));
  h.click("jira-tabs-mine");
  // The detail: Back, and what it does with the issue.
  h.render();
  h.find("jira-issue-WEB-1").clicks.left({}, h.cx);
  await h.settle();
  buttons = sweep("the detail");
  for (const id of ["jira-back", "jira-open", "jira-copy", "jira-branch", "jira-watch", "jira-agent", "jira-settings", "jira-refresh"]) assert.ok(buttons.has(id), id);
  // The settings form: its four buttons, and no footer at all.
  h.click("jira-settings");
  buttons = sweep("the settings form");
  for (const id of ["jira-scan", "jira-test", "jira-save", "jira-cancel"]) assert.ok(buttons.has(id), id);
  assert.equal(h.find("jira-foot"), undefined);
  h.p.cancelEdit(h.cx);
  // The popups, as Herdr draws them.
  const issue = { key: "WEB-1", summary: "Summary of WEB-1", url: `${SITE}/browse/WEB-1`, branch: "feature/WEB-1-summary", task: "Work on WEB-1" };
  for (const [label, m] of [
    ["the row's menu", h.menu({ menu: { issue } })],
    ["the agent picker", h.menu({ agents: { issue } })],
    ["the order", h.menu({ sort: true })],
    ["the status filter", h.menu({ filter: { statuses: [], asked: false } })],
  ]) {
    for (const s of h.texts(m.draw())) assert.ok(!named(s), `${label}: names a key: ${JSON.stringify(s)}`);
    m.closed.length = 0; // not opened through the panel: nothing to ask
  }
  // keys.json: the key that opens the panel, and nothing inside it.
  const keys = JSON.parse(readFileSync(new URL("../../keys.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(keys), ["global"]);
  assert.deepEqual(Object.keys(keys.global), ["cmd-shift-j"]);
  assert.equal(keys.global["cmd-shift-j"], "jira.toggle");
});
