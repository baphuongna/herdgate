// The panel: Jira's issues in the side panel, beside Files, Git, Search and Workers, in the
// grammar they share — a header with the title, the read and the settings, a row with the tabs and
// the search, the list, and a footer that says the keys. Enter or a click opens an issue's detail
// (fields, description, sub-tasks, comments); from there it opens in Jira, its key and its branch
// name can be copied, it can be watched, and an agent can be started on it in a new tab.
//
// It reads only while it is on screen and Herdr is the active window. Lists are kept in memory,
// for as long as the panel lives, and nowhere else: no issue text is written to the Herdr home.
// The one write to Jira is the watch list; an issue's status, assignee and comments stay in Jira.
//
// Until the settings say which Jira, the panel is its own setup form (data/jira/config.json, which
// the form writes). The token is never typed here: token.js reads it where the settings say.
import { div, svg } from "gpui-kit";
import { ScrollHandle, TextView, h_flex, v_flex, InputState } from "gpui-base";
import { mkdir } from "fs/promises";
import { appHome, checking, exec, home, nextCommand, notify, openOverlay, readTextFile, setShared, shared, theme, window as app, writeTextFile } from "herdr";
import * as cfg from "./config.js";
import * as core from "./core.js";
import { createJira, JiraError } from "./client.js";
import * as tokens from "./token.js";
import * as mcp from "./mcp.js";
import { sh } from "./sh.js";
import * as fieldKeys from "./fieldkeys.js";
import * as alias from "./alias.js";
import { ASK, fresh, MOD, open, place } from "./place.js";
import { CHROME, ICON, button, caption, dot, empty, entry, field, finder, formRow, heading, icon, mono, problem, segmented, working } from "./ui.js";

// The timer wakes often and reads rarely: whether Herdr is in front and whether the list is due
// are cheap checks, and the first wake with Herdr active again reads at once.
const CHECK = 2_000;
// The keyboard, asked for, is taken again at these moments after: a block shown a moment ago may
// not keep it (project-search does the same for its field).
const REFOCUS = [150, 450];
const dir = () => `${appHome()}/data/jira`;
const file = () => `${dir()}/config.json`;
const emptyList = () => ({ items: [], at: 0, error: null, loading: false, seq: 0, sel: 0, query: "", loaded: false });

export default class Panel {
  init(_given, cx) {
    this.handle = cx.focus_handle();
    this.scroll = ScrollHandle.new();
    this.detailScroll = ScrollHandle.new();
    this.loaded = false;        // the settings file was read
    this.config = null;         // cfg's, once the settings are usable
    this.saved = null;          // the settings file as read (its object), or null
    this.raw = null;            // its text, for writeTextFile's expected
    this.problems = [];         // what is wrong with the saved settings, as cfg says it
    this.sig = "";
    this.auth = null;           // null | { missing: true } | { refused: true, source, detail }
    this.me = null;             // who the token is (client.js myself)
    this.sprintField = undefined; // the Sprint field's id on this Jira; null when there is none
    this.tokenValue = null;     // { value, source }: in memory only, never drawn or logged
    this.tokenTask = null;
    this.rejected = new Set();  // token values Jira refused: tried last, so a stale one cannot mask a newer
    this.lists = Object.fromEntries(core.VIEWS.map((v) => [v.id, emptyList()]));
    this.tab = "mine";          // Sprint needs a home project; Mine works from the first day
    this.detail = null;
    this.detailSeq = 0;
    this.flash = null;          // "Copied", on a button for a moment
    this.flashOn = null;        // which button
    this.typing = false;        // the search field has the keyboard
    this.seen = 0;              // the last ask for the keyboard taken (place.js `open`)
    this.away = false;          // Herdr was not the active window at the last look
    this.onScreen = null;
    this.editing = false;       // the settings form is showing
    this.formBusy = false;
    this.formNote = null;       // what Test, Scan or Save said: { error, text }
    this.formMcp = null;        // { file, server }: the MCP config the form's settings came from
    this.formAllowInsecure = false;
    this.search = InputState.new({ placeholder: "Key, link, jql: … or words, then Enter" });
    this.search.on("change", (_e, cx) => cx.notify());
    this.search.on("submit", (_e, cx) => this.submitSearch(cx));
    this.search.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });
    this.search.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    const blank = (placeholder) => {
      const state = InputState.new({ placeholder });
      state.on("change", (_e, cx) => cx.notify());
      state.on("submit", (_e, cx) => this.save(cx));
      return state;
    };
    this.form = {
      site: blank("https://example.atlassian.net"),
      email: blank("you@example.com"),
      project: blank("ABC"),
      tokenEnv: blank("JIRA_API_TOKEN"),
      tokenCommand: blank("secret-tool lookup service jira"),
    };
    fieldKeys.bind(MOD, cx);
    if (checking()) return;
    // Not in a check: the loops would be left stranded, and the file read.
    cx.spawn(async (cx) => {
      await this.loadConfig();
      if (this.due()) this.refresh(cx);
      cx.notify();
    });
    // The search field's arrows arrive as commands (fieldkeys.js), since a field binds Up and Down
    // for itself and passes nothing on. `open` is `jira.open` too: it is for whichever copy of the
    // mod Herdr gives the key to (the copy that only takes a key, or this one); `toggle` is the
    // keys-only copy's alone (place.js). The cx is touched at every turn (cx.notify), so a reload
    // ends the loop at its next key, and a move made from the field is drawn.
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "up" || command === "down") this.move(command === "up" ? -1 : 1, cx);
        else if (command === "open") open();
        cx.notify();
      }
    });
    this.timer = cx.timer.every(CHECK, (cx) => this.tick(cx));
  }

  // ---- when to read ----

  // On screen, and Herdr is the active window.
  on() {
    return (place()?.shown ?? true) && app()?.active !== false;
  }

  // Whether what is showing is older than refreshSeconds. The settings are read again with it.
  due(now = Date.now()) {
    if (!this.config || !this.loaded || this.auth || this.editing || !this.on()) return false;
    const every = this.config.refreshSeconds * 1000;
    if (this.detail) return !this.detail.loading && now - (this.detail.at ?? 0) >= every;
    const l = this.lists[this.tab];
    if (l.loading || !this.jqlFor(this.tab)) return false;
    return now - l.at >= every;
  }

  tick(cx) {
    if (this.due()) this.refresh(cx);
  }

  // ---- settings ----

  async loadConfig() {
    let text = null;
    try {
      text = await readTextFile(file());
    } catch {
      text = null;
    }
    let saved = null;
    const problems = [];
    if (text !== null) {
      try {
        saved = JSON.parse(text);
      } catch (e) {
        problems.push(`The settings file isn't JSON: ${String(e?.message ?? e)}`);
      }
    }
    const read = cfg.parse(saved);
    const usable = text !== null && !problems.length && read.ready;
    const sig = usable ? cfg.configSig(read.config) : "";
    if (sig !== this.sig) {
      // Another account, site or project: what we hold is someone else's.
      this.sig = sig;
      this.tokenValue = null;
      this.tokenTask = null;
      this.rejected.clear();
      this.auth = null;
      this.me = null;
      this.sprintField = undefined;
      this.detail = null;
      this.lists = Object.fromEntries(core.VIEWS.map((v) => [v.id, emptyList()]));
    }
    this.raw = text;
    this.saved = saved;
    this.problems = problems.concat(read.problems);
    this.config = usable ? read.config : null;
    if (!this.editing) this.fillForm(read.config);
    this.loaded = true;
  }

  fillForm(c) {
    this.form.site.set_value(c?.site ?? "");
    this.form.email.set_value(c?.email ?? "");
    this.form.project.set_value(c?.project ?? "");
    this.form.tokenEnv.set_value(c?.tokenEnv ?? cfg.DEFAULTS.tokenEnv);
    this.form.tokenCommand.set_value((c?.tokenCommand ?? []).join(" "));
    this.formMcp = c?.mcp ?? null;
    this.formAllowInsecure = c?.allowInsecure === true;
  }

  // What the form holds, as cfg reads it: the saved file's other settings (allowInsecure,
  // refreshSeconds, branch, prompt) are kept under it.
  formConfig() {
    const base = this.saved && typeof this.saved === "object" && !Array.isArray(this.saved) ? this.saved : {};
    const words = this.form.tokenCommand.value().trim().split(/\s+/).filter(Boolean);
    const read = cfg.parse({ ...base, site: this.form.site.value(), email: this.form.email.value(), project: this.form.project.value(), tokenEnv: this.form.tokenEnv.value(), ...(this.formMcp ? { mcp: this.formMcp } : {}), ...(this.formAllowInsecure ? { allowInsecure: true } : {}), ...(words.length ? { tokenCommand: words } : {}) });
    return read;
  }

  edit(cx) {
    this.fillForm(this.config ?? cfg.parse(this.saved).config);
    this.editing = true;
    this.formNote = null;
    cx.notify();
  }

  cancelEdit(cx) {
    this.editing = false;
    this.formNote = null;
    cx.notify();
  }

  // What is wrong with the form, in a sentence: an empty site is named before any other problem.
  formProblem(problems) {
    if (!this.form.site.value().trim()) return "Fill in the site first";
    return problems.length ? `Fix the settings first: ${problems[0]}` : "Fill in the site first";
  }

  // Scan looks for a Jira MCP server in the MCP configs on this machine (mcp.js) and puts what it
  // says in the form: the site, the account, the token's variable, and the server to read a token
  // written in its env from. Nothing is saved until Save. In a task: the handler's cx is stale
  // after an await.
  scan(cx) {
    if (this.formBusy) return;
    this.formBusy = true;
    this.formNote = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const files = mcp.configFiles(home(), app()?.platform ?? "");
        const read = await Promise.all(files.map(async (path) => ({ path, text: await readTextFile(path).catch(() => null) })));
        const found = mcp.scan(read);
        if (!found.length) {
          this.formNote = { error: true, text: `No Jira MCP server in the ${files.length} MCP configs looked at (Pi, Claude, Cursor, VS Code, Windsurf, Codex, opencode, mya)` };
        } else {
          const hit = found[0];
          this.form.site.set_value(hit.site);
          if (hit.email) this.form.email.set_value(hit.email);
          this.form.tokenEnv.set_value(hit.tokenEnv);
          this.formMcp = { file: hit.path, server: hit.name };
          if (hit.allowInsecure) this.formAllowInsecure = true;
          this.formNote = { error: false, text: `Filled from ${hit.name} in ${mcp.shortPath(hit.path, home())}${found.length > 1 ? ` (${found.length - 1} more found)` : ""}` };
        }
      } catch (e) {
        this.formNote = { error: true, text: `The MCP configs could not be read: ${String(e?.message ?? e)}` };
      }
      this.formBusy = false;
      cx.notify();
    });
  }

  // Test asks Jira who the token is, with what the form holds and nothing saved. The work runs in
  // a task with the task's own cx: a handler's cx is valid only for the call that gave it, and
  // after an await Herdr reports a stale context (gpui-kit.d.ts, Context).
  test(cx) {
    if (this.formBusy) return;
    const { config, ready, problems } = this.formConfig();
    if (!ready) {
      this.formNote = { error: true, text: this.formProblem(problems) };
      cx.notify();
      return;
    }
    this.formBusy = true;
    this.formNote = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const found = await tokens.read(config, { exec, sh, readFile: readTextFile, platform: app()?.platform ?? "", skip: this.rejected });
        const client = createJira({ config, token: async () => found, fetch: (url, options) => fetch(url, options), race: this.race(cx) });
        const me = await client.myself();
        this.formNote = { error: false, text: `Connected as ${me.name}${me.email ? ` (${me.email})` : ""} · ${config.site}` };
      } catch (e) {
        this.formNote = { error: true, text: this.words(e, config) };
      }
      this.formBusy = false;
      cx.notify();
    });
  }

  // Save writes the file (only if it is still as it was read), reads it again, and reads Jira. In
  // a task, as Test: the handler's cx does not outlive the click.
  save(cx) {
    if (this.formBusy) return;
    const { config, ready, problems } = this.formConfig();
    if (!ready) {
      this.formNote = { error: true, text: this.formProblem(problems) };
      cx.notify();
      return;
    }
    this.formBusy = true;
    this.formNote = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await mkdir(dir(), { recursive: true });
        await writeTextFile(file(), cfg.serialize(config), this.raw);
        this.editing = false;
        await this.loadConfig();
        this.auth = null;
        this.tokenValue = null;
        this.lists = Object.fromEntries(core.VIEWS.map((v) => [v.id, emptyList()]));
        this.detail = null;
        this.refresh(cx, true);
      } catch (e) {
        this.formNote = { error: true, text: `The settings were not saved: ${String(e?.message ?? e)}` };
      }
      this.formBusy = false;
      cx.notify();
    });
  }

  // ---- the token and the client ----

  // fetch has no timeout of its own: raced against a timer, and a late answer is dropped.
  race(cx) {
    return (promise, ms) => new Promise((resolve, reject) => {
      let done = false;
      const timer = cx.timer.after(ms, () => {
        if (done) return;
        done = true;
        reject(new JiraError("timeout", `Jira didn't answer within ${Math.round(ms / 1000)} s`));
      });
      promise.then(
        (v) => { if (!done) { done = true; timer.cancel(); resolve(v); } },
        (e) => { if (!done) { done = true; timer.cancel(); reject(e); } },
      );
    });
  }

  client(cx, config = this.config) {
    return createJira({ config, token: () => this.ensureToken(), fetch: (url, options) => fetch(url, options), race: this.race(cx) });
  }

  // The token for the saved settings, read once and kept in memory; a read on its way is joined.
  async ensureToken() {
    if (this.tokenValue) return this.tokenValue;
    if (!this.tokenTask) {
      const task = tokens.read(this.config, { exec, sh, readFile: readTextFile, platform: app()?.platform ?? "", skip: this.rejected });
      this.tokenTask = task;
      const clear = () => { if (this.tokenTask === task) this.tokenTask = null; };
      task.then(clear, clear);
    }
    const sig = this.sig;
    const found = await this.tokenTask;
    if (found && sig === this.sig && !this.tokenValue) this.tokenValue = found; // not if the settings changed meanwhile
    return found;
  }

  // What an error means for the panel. Auth trouble puts the whole panel in its auth state (and
  // says nothing here: the auth box does); anything else is the sentence to show in place.
  handleError(e) {
    const text = this.words(e);
    if (e?.kind === "auth") {
      // A late refusal of a token already replaced (Retry found another) says nothing about this one.
      if (e.used && this.tokenValue && e.used !== this.tokenValue.value) return "The token changed meanwhile; try again";
      if (e.status === 401 && e.used) this.rejected.add(e.used); // Retry tries the other places first
      this.auth = { refused: true, source: this.tokenValue?.source ?? null, detail: e.status === 403 ? text : null };
      this.tokenValue = null; // looked for again on Retry: the shell profile may have changed
      return null;
    }
    if (e?.kind === "missing-token") {
      this.auth = { missing: true };
      return null;
    }
    return text;
  }

  // An error in words. The token is never in them: the message names the site, never a header.
  words(e, config = this.config) {
    if (e?.kind === "missing-token") return `No token: nothing in $${config?.tokenEnv ?? cfg.DEFAULTS.tokenEnv}, and the token command printed nothing`;
    if (e?.kind === "timeout") return String(e.message);
    if (e?.kind === "network") return String(e.message);
    return String(e?.message ?? e).slice(0, 400);
  }

  // r, Refresh and Retry: the settings read again, and after an auth problem the token looked for again.
  retry(cx) {
    if (this.detail?.watchBusy) return; // the toggle's answer would land on a reloaded issue
    if (this.auth) {
      this.auth = null;
      this.tokenValue = null; // the shell profile may have changed since
    }
    cx.spawn(async (cx) => {
      await this.loadConfig();
      if (this.detail) this.loadDetail(cx);
      else this.refresh(cx, true);
      cx.notify();
    });
  }

  async meOf(cx) {
    if (this.me) return this.me;
    const sig = this.sig;
    const me = await this.client(cx).myself();
    if (sig === this.sig) this.me = me;
    return me;
  }

  async sprintFieldOf(cx) {
    if (this.sprintField !== undefined) return this.sprintField;
    try {
      const id = await this.client(cx).sprintField();
      this.sprintField = id;
    } catch (e) {
      const text = this.handleError(e);
      if (text === null) throw e; // auth: said by the auth box
      this.sprintField = null;   // a Jira without the field list: no sprint is shown
    }
    return this.sprintField;
  }

  // ---- lists ----

  jqlFor(tab) {
    const c = this.config;
    if (tab === "sprint") return c.project ? core.JQL.sprint(c.project) : null;
    if (tab === "mine") return core.JQL.mine();
    if (tab === "watching") return core.JQL.watching();
    const q = core.parseQuery(this.lists.search.query, c.project);
    return q.kind === "jql" || q.kind === "text" ? q.jql : null;
  }

  // The status filter (a set of status names, none: all) and the sort are shared state
  // (`core.FILTER_KEY`, `core.SORT_KEY`), so the panel and its popups read and write the same choice.
  filterOf() {
    return core.filtersOf(shared(core.FILTER_KEY));
  }

  sortOf() {
    return core.sortOf(shared(core.SORT_KEY));
  }

  clearFilter(cx) {
    cx.stop_propagation();
    setShared(core.FILTER_KEY, null);
    const l = this.lists[this.tab];
    l.sel = 0;
  }

  // The statuses the connected Jira has (GET /status), read once per site and kept in shared state so
  // the filter's popup draws them, and fills in if the answer lands after it was opened. Asked for
  // when the filter is opened, not before: a panel whose filter is never touched costs no request.
  readStatuses(cx) {
    const keep = shared(core.STATUSES_KEY);
    if (keep?.sig === this.sig && keep.items !== undefined) return; // already read, or being read by this site
    setShared(core.STATUSES_KEY, { sig: this.sig, items: null });
    const sig = this.sig;
    cx.spawn(async (cx) => {
      // The client is made with the task's own cx: a handler's is stale by the time Jira answers
      // (its timer is refused), so the timeout would throw instead of the request.
      let items = null;
      try {
        const got = await this.client(cx).statuses();
        items = Array.isArray(got) ? got : null;
      } catch {
        items = null; // a Jira without the endpoint: the filter offers what the held lists show
      }
      if (sig === this.sig) setShared(core.STATUSES_KEY, { sig, items });
      cx.notify();
    });
  }

  // The statuses the filter may offer: Jira's own once they are read, else those the held lists show,
  // so the filter always names what the person can see.
  statusChoices() {
    const keep = shared(core.STATUSES_KEY);
    if (keep?.sig === this.sig && Array.isArray(keep.items) && keep.items.length) return keep.items;
    const seen = [];
    for (const tab of Object.values(this.lists)) for (const it of tab.items ?? []) {
      if (it?.status?.name) seen.push({ name: it.status.name, statusCategory: { key: it.status.cat } });
    }
    return core.statusesOf(seen);
  }

  // The filter popup: a multi-select list of Jira's statuses. The choice outlives the popup in shared
  // state (`jira.filter`), and the popup stays open while statuses are picked and unpicked.
  filterMenu(cx) {
    cx.stop_propagation();
    if (this.config) this.readStatuses(cx);
    const keep = shared(core.STATUSES_KEY);
    const reading = keep?.sig === this.sig && keep.items === null;
    openOverlay({ mod: MOD, kind: "popup", width: 264, props: { filter: { statuses: this.statusChoices(), asked: reading } } });
  }

  toggleDir(cx) {
    const sort = this.sortOf();
    if (!sort.field) return;
    setShared(core.SORT_KEY, { ...sort, dir: sort.dir === "asc" ? "desc" : "asc" });
    cx.stop_propagation();
  }

  sortMenu(cx) {
    cx.stop_propagation();
    openOverlay({ mod: MOD, kind: "popup", width: 236, props: { sort: true } });
  }

  // What the list draws: the status filter and the chosen order applied to what Jira sent.
  rows(tab, items) {
    return core.listRows(core.arrange(items, this.filterOf(), this.sortOf()), tab === "sprint");
  }

  // One request per list at a time; `force` starts a new one and the older answer is dropped.
  refresh(cx, force = false) {
    if (this.detail) return this.loadDetail(cx);
    if (!this.config || this.auth || this.editing) return;
    const tab = this.tab, l = this.lists[tab];
    if ((l.loading && !force) || !this.jqlFor(tab)) return;
    const seq = ++l.seq;
    const config = this.config;
    const jql = this.jqlFor(tab);
    const started = Date.now();
    l.loading = true;
    cx.spawn(async (cx) => {
      try {
        const items = await this.client(cx, config).search(jql);
        if (l !== this.lists[tab] || l.seq !== seq) return; // a newer ask, or another list, owns the answer
        const before = this.rows(tab, l.items).order[l.sel]?.key; // the selection follows the issue, not its place
        l.items = items;
        l.error = null;
        l.loaded = true;
        const order = this.rows(tab, items).order;
        const i = order.findIndex((it) => it.key === before);
        l.sel = i >= 0 ? i : Math.min(l.sel, Math.max(0, order.length - 1));
        l.at = (l.dirtyAt ?? 0) > started ? 0 : Date.now(); // changed while loading (a watch): due again
      } catch (e) {
        if (l !== this.lists[tab] || l.seq !== seq) return;
        l.error = this.handleError(e);
        l.at = Date.now(); // a period before trying again on its own; r and Retry go now
      } finally {
        if (l === this.lists[tab] && l.seq === seq) l.loading = false;
        cx.notify();
      }
    });
  }

  selectTab(id, cx) {
    // The Search tab is its field: picked, the keyboard is in it, whether by 4, by / or by a click.
    if (id === "search") this.search.focus();
    if (this.tab === id) return;
    this.tab = id;
    if (this.due()) this.refresh(cx);
    cx.notify();
  }

  // The Search list is the answer to the field's text as it stands: Enter in the field then opens
  // the selected issue, instead of asking the same thing again.
  answered() {
    const l = this.lists.search;
    return this.tab === "search" && !l.loading && l.items.length > 0 && l.query === this.search.value().trim();
  }

  submitSearch(cx) {
    if (!this.config) return;
    const text = this.search.value().trim();
    const q = core.parseQuery(text, this.config.project);
    if (q.kind === "key") return this.open(q.key, cx);
    if (q.kind !== "empty" && this.answered()) {
      const it = this.rows("search", this.lists.search.items).order[this.lists.search.sel];
      if (it) return this.open(it.key, cx);
    }
    const l = this.lists.search;
    l.query = text;
    l.seq++;
    l.loading = false;
    if (q.kind === "empty") {
      l.items = [];
      l.error = null;
      l.loaded = false;
      return cx.notify();
    }
    l.sel = 0;
    this.refresh(cx, true);
  }

  move(by, cx) {
    const l = this.lists[this.tab];
    const { rows, order } = this.rows(this.tab, l.items);
    if (!order.length) return;
    l.sel = Math.min(order.length - 1, Math.max(0, l.sel + by));
    const child = rows.findIndex((r) => r.kind === "issue" && r.index === l.sel);
    // The list's first child is the error box when there is one.
    if (child >= 0) this.scroll.scroll_to_item(child + (l.error ? 1 : 0));
  }

  // ---- detail ----

  open(key, cx, index) {
    if (!this.config || !core.isKey(key)) return;
    if (index !== undefined) this.lists[this.tab].sel = index;
    this.detail = { key, at: 0, issue: null, comments: null, commentsMore: false, commentsError: null, error: null, loading: false, seq: 0, watchBusy: false };
    this.search.blur();
    this.handle.focus();
    this.loadDetail(cx);
  }

  loadDetail(cx) {
    const d = this.detail;
    if (!d || !this.config || this.auth) return;
    const seq = d.seq = ++this.detailSeq;
    const current = () => this.detail === d && d.seq === seq;
    const config = this.config;
    d.loading = true;
    d.error = null;
    cx.spawn(async (cx) => {
      try {
        const client = this.client(cx, config);
        const sprintField = await this.sprintFieldOf(cx);
        if (!current()) return;
        // Both at once; comments failing doesn't hide the issue.
        const comments = client.comments(d.key).then((v) => ({ v }), (e) => ({ e }));
        const issue = await client.issue(d.key, sprintField);
        if (!current()) return;
        d.issue = issue;
        d.loading = false;
        d.at = Date.now();
        cx.notify();
        const c = await comments;
        if (!current()) return;
        if (c.e) d.commentsError = this.handleError(c.e) ?? "";
        else {
          d.comments = c.v.comments;
          d.commentsMore = c.v.total > c.v.comments.length;
        }
      } catch (e) {
        if (!current()) return;
        d.error = this.handleError(e);
      } finally {
        if (current()) {
          d.loading = false;
          cx.notify();
        }
      }
    });
  }

  back(cx) {
    this.detail = null;
    this.handle.focus();
    if (this.due()) this.refresh(cx);
    cx.notify();
  }

  browse(cx) {
    const key = this.detail?.issue?.key ?? this.detail?.key;
    if (key && this.config) cx.open_url(`${this.config.site}/browse/${key}`);
  }

  copy(text, cx) {
    if (!text) return;
    cx.write_to_clipboard(text);
    const flash = this.flash = "Copied";
    cx.timer.after(1500, (cx2) => { if (this.flash === flash) { this.flash = null; cx2.notify(); } });
  }

  // What an agent needs to start on an issue: the key, the branch name and the first message.
  handoff(it) {
    const vars = core.varsOf(it, this.config.branch);
    return { key: it.key, summary: it.summary, url: it.url, branch: vars.branch, task: core.fill(this.config.prompt, vars) };
  }

  // Jira's own watching: optimistic, rolled back with a toast if Jira says no.
  toggleWatch(cx) {
    const d = this.detail, it = d?.issue;
    if (!it || d.watchBusy || it.watching === null || !this.config || this.auth) return;
    const want = !it.watching;
    it.watching = want;
    if (it.watchers !== null) it.watchers += want ? 1 : -1;
    d.watchBusy = true;
    const config = this.config;
    cx.spawn(async (cx) => {
      try {
        const me = await this.meOf(cx);
        const client = this.client(cx, config);
        if (want) await client.watch(it.key, me.id);
        else await client.unwatch(it.key, me.id);
        this.lists.watching.at = 0; // the Watching list is out of date,
        this.lists.watching.dirtyAt = Date.now(); // and so is a load already under way
      } catch (e) {
        if (d.issue === it) {
          it.watching = !want;
          if (it.watchers !== null) it.watchers += want ? -1 : 1;
        }
        const text = this.handleError(e);
        if (text) notify({ title: `Couldn't ${want ? "watch" : "stop watching"} ${it.key}`, body: text, level: "error" });
      } finally {
        d.watchBusy = false;
        cx.notify();
      }
    });
  }

  // The agent picker (menu.js): the agents running now (the issue is sent to one) and the
  // installed ones (a new tab on the issue).
  startAgent(cx, issue = null) {
    const it = issue ?? (this.detail?.issue ? this.handoff(this.detail.issue) : null);
    if (!it) return;
    openOverlay({ mod: MOD, kind: "popup", width: 300, props: { agents: { issue: it } } });
  }

  // A row's right-click menu (menu.js). A list row has no watch state, so only Start from here.
  menu(it, cx) {
    if (!this.config) return;
    openOverlay({ mod: MOD, kind: "popup", width: 236, props: { menu: { issue: this.handoff(it) } } });
  }

  // ---- keys ----

  // The key asked for the keyboard (place.js `open` writes the ask): taken once, while it is fresh.
  // The focus itself moves in a task, after the draw: a focus handle cannot be focused while the
  // panel is being drawn (Herdr refuses it), as project-search does after its ask.
  asked(cx) {
    const a = shared(ASK);
    if (!a || a.at === this.seen) return;
    this.seen = a.at;
    if (!fresh(a)) return;
    cx.spawn(async (cx) => {
      await cx.sleep(0);
      if (place()?.shown !== false) this.takeKeyboard(cx);
    });
  }

  // The keyboard goes to the panel's root, where the list's keys are read (the arrows, Enter, 1-4,
  // r, s) and the detail's; the settings form keeps it, since its fields are what is typed in.
  takeKeyboard(cx) {
    if (this.editing) return;
    this.handle.focus();
    for (const after of REFOCUS) {
      cx.timer.after(after, () => { if (!this.editing && !this.typing && !this.handle.is_focused()) this.handle.focus(); });
    }
  }

  key(e, cx) {
    const k = e.key, m = e.modifiers ?? {};
    if (m.platform || m.control || m.alt) return;
    if (this.editing) return;
    if (this.typing) {
      if (k === "escape") { this.search.blur(); this.handle.focus(); }
      else if (k === "down" || k === "up") this.move(k === "down" ? 1 : -1, cx);
      else return;
      cx.stop_propagation();
      cx.notify();
      return;
    }
    const ch = e.key_char ?? k;
    let used = true;
    if (this.detail) {
      const d = this.detail;
      if (k === "escape" || k === "backspace") this.back(cx);
      else if (ch === "o") this.browse(cx);
      else if (ch === "c") this.copy(d.issue?.key ?? d.key, cx);
      else if (ch === "b") this.copy(d.issue ? this.handoff(d.issue).branch : "", cx);
      else if (ch === "w") this.toggleWatch(cx);
      else if (ch === "a") this.startAgent(cx);
      else if (ch === "r") this.retry(cx);
      else used = false;
    } else if (!this.config) used = false;
    else {
      const l = this.lists[this.tab];
      if (k === "down" || k === "up") this.move(k === "down" ? 1 : -1, cx);
      else if (k === "enter") {
        const it = this.rows(this.tab, l.items).order[l.sel];
        if (it) this.open(it.key, cx);
      } else if (ch === "/") this.selectTab("search", cx);
      else if (ch === "r") this.retry(cx);
      else if (ch === "s") this.edit(cx);
      else if (/^[1-4]$/.test(ch)) this.selectTab(core.VIEWS[Number(ch) - 1].id, cx);
      else used = false;
    }
    if (!used) return;
    cx.stop_propagation();
    cx.notify();
  }

  // In the search field, Escape leaves it; the arrows and Enter are read from the root and from
  // the field both, because a text field binds Up and Down for itself and passes nothing on.
  bind(el) {
    return el.on_key_down((e, cx) => {
      if (!this.typing) return;
      if (e.key === "escape" || e.key === "down" || e.key === "up") this.key(e, cx);
    });
  }

  // ---- the parts ----------------------------------------------------------

  statusColor(cat, t) {
    if (cat === "indeterminate") return t.working ?? t.accent;
    if (cat === "done") return t.done ?? t.ansi2;
    return t.muted;
  }

  priorityColor(p, t) {
    if (p?.level === "high") return t.blocked;
    if (p?.level === "raised") return t.ansi3 ?? t.muted;
    return t.dim;
  }

  typeMark(type, t) {
    return type ? dot(t[type.color] ?? t.dim) : div().size(7).flex_none();
  }

  // Hide Names (shared `names.hidden`, docs/hide-names.md): the site and the account are names
  // around the content, as a machine's name is, so they are made up while names are hidden. What
  // Jira holds (keys, summaries, people) is content, and stays, as the Git panel's commits do; so
  // do the settings form's fields, which are what it edits, as a rename dialog's does.
  hidden() {
    return shared("names.hidden") === true;
  }

  host() {
    const host = this.config.site.replace(/^https?:\/\//i, "");
    return this.hidden() ? alias.machine(host) : host;
  }

  // The account the token is for, as it is said in the auth box.
  account() {
    const email = this.config.email;
    if (!email) return this.host();
    return this.hidden() ? alias.project(email) : email;
  }

  head(t, right, busy) {
    return h_flex().id("jira-head").h(38).flex_none().px(12).gap(6).items_center().border_b(1).border_color(t.border)
      .on_mouse_down("left", (_e, cx) => { if (!this.typing) this.handle.focus(); })
      .child(svg(ICON("jira")).size(15).flex_none().text_color(t.muted))
      .child(div().flex_none().font_medium().child("Jira"))
      .child(div().flex_1().min_w(0).truncate().font_family(mono()).text_size(11).text_color(t.dim).child(right ?? ""))
      .when(Boolean(busy), (el) => el.child(svg(CHROME("spinner")).size(13).flex_none().text_color(t.dim).spin(900)))
      .child(icon("jira-settings", CHROME("settings"), "Jira settings (s)", (cx) => this.edit(cx), { glyph: 14 }))
      .child(icon("jira-refresh", ICON("refresh"), "Refresh (r)", (cx) => this.retry(cx), { glyph: 13 }));
  }

  // The filter chips and the sort controls are buttons: **All** clears the status filter, each
  // status category toggles on or off on its own (several at once), the sort field opens its
  // popup and the direction's own button flips it. No key is bound to them.
  arrangeBar(t, cx) {
    const filter = this.filterOf();
    const sort = this.sortOf();
    const field = core.SORTS.find((s) => s.id === sort.field) ?? core.SORTS[0];
    const dir = core.DIRECTIONS.find((d) => d.id === sort.dir) ?? core.DIRECTIONS[0];
    const filt = filter.length === 0 ? "All statuses" : filter.length === 1 ? filter[0] : `${filter.length} statuses`;
    return h_flex().id("jira-arrange").flex_none().px(12).pb(6).gap(4).items_center().flex_wrap()
      .child(button("jira-filter", `${filt} ▾`, (cx2) => this.filterMenu(cx2), { on: filter.length > 0, tip: filter.length ? `Filtered to ${filter.join(", ")} — click to change` : "Filter the list by status" }))
      .child(div().flex_1())
      .child(button("jira-sort", `${field.label}${field.id ? ` ${dir.glyph}` : ""}`, (cx2) => this.sortMenu(cx2), { tip: "Sort the list by a field, ascending or descending" }))
      .when(Boolean(field.id), (el) => el.child(button("jira-sort-dir", dir.glyph, (cx2) => this.toggleDir(cx2), { tip: sort.dir === "asc" ? "Ascending: click for descending" : "Descending: click for ascending" })));
  }

  bar(t, cx) {
    return v_flex().flex_none()
      .child(h_flex().h(32).flex_none().px(12).pb(6).items_center()
        .child(segmented("jira-tabs", core.VIEWS.map((v) => [v.id, v.label]), this.tab, (v, cx2) => this.selectTab(v, cx2))))
      .child(this.arrangeBar(t, cx))
      .when(this.tab === "search", (el) => el.child(h_flex().flex_none().px(12).pb(6).child(this.bind(finder("jira-search", this.search)))));
  }

  group(t, row) {
    return h_flex().h(24).flex_none().px(8).gap(6).items_center().text_size(11).font_medium().text_color(t.dim)
      .child(dot(this.statusColor(row.cat, t)))
      .child(row.label.toUpperCase())
      .child(div().text_color(t.dim).child(String(row.count)));
  }

  row(t, row, sel) {
    const it = row.item;
    const tip = [
      `${it.key}  ${it.summary}`,
      [it.status.name, it.priority?.name, it.type?.name].filter(Boolean).join(" · "),
      `${it.assignee ? `Assignee: ${it.assignee}` : "Unassigned"} · updated ${it.age}`,
    ].join("\n");
    return h_flex().id(`jira-issue-${it.key}`).h(28).flex_none().pl(8).pr(8).gap(7).items_center().rounded(6).cursor_pointer()
      .when(sel, (el) => el.bg(t.selected))
      .hover((s) => s.bg(t.hover))
      .tooltip(tip)
      .on_click((_e, cx) => this.open(it.key, cx, row.index))
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); this.menu(it, cx); })
      .child(div().w(10).flex_none().text_size(11).text_color(this.priorityColor(it.priority, t)).child(it.priority?.glyph ?? ""))
      .child(this.typeMark(it.type, t))
      .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(it.key))
      .child(div().flex_1().min_w(0).truncate().child(it.summary || "(no summary)"))
      .child(div().flex_none().max_w(96).truncate().text_size(11).text_color(this.statusColor(it.status.cat, t)).child(it.status.name));
  }

  // The auth box: what is wrong with the token and where it was looked for. Never the token.
  authBox(t, cx) {
    const a = this.auth;
    const c = this.config;
    if (a.missing) {
      return problem("No Jira API token", [
        `Nothing in $${c.tokenEnv} (Herdr's environment, then a login shell)${c.tokenCommand.length ? `, and ${c.tokenCommand[0]} printed nothing` : ""}${c.mcp ? `, and ${tokens.mcpSource(c.mcp)} has none` : ""}.`,
        `Export ${c.tokenEnv} where your login shell reads it, or set a token command in the settings: a keyring's program that prints the token.`,
      ], t, (cx2) => this.retry(cx2));
    }
    return problem(`Jira refused the token for ${this.account()}`, [
      a.source ? `Token from ${a.source}.` : null,
      a.detail,
      "Check the site and the email in the settings, and that the token is a current one for that account. Retry looks for the token again.",
    ], t, (cx2) => this.retry(cx2));
  }

  emptyText() {
    const c = this.config;
    return {
      sprint: c.project ? `No issues in ${c.project}'s open sprints` : "No home project",
      mine: "Nothing open is assigned to you",
      watching: "You aren't watching anything open",
      search: this.lists.search.query ? "No matches" : `Type an issue key (${c.project ? `${c.project}-123` : "ABC-123"}), paste a link, start with jql: for your own JQL, or search words${c.project ? ` in ${c.project}` : ""}, then press Enter`,
    }[this.tab];
  }

  list(t, cx) {
    const body = v_flex().id("jira-list").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll).p(6).gap(1)
      .on_mouse_down("left", () => { if (!this.typing) this.handle.focus(); });
    if (this.auth) return body.child(this.authBox(t, cx));
    const l = this.lists[this.tab];
    const { rows } = this.rows(this.tab, l.items);
    const children = [];
    if (l.error) children.push(problem("Couldn't load the list", [l.error], t, (cx2) => this.retry(cx2)));
    for (const row of rows) children.push(row.kind === "head" ? this.group(t, row) : this.row(t, row, row.index === l.sel));
    if (!rows.length && !l.error) {
      const noProject = this.tab === "sprint" && !this.config.project;
      const filter = this.filterOf();
      const hidden = filter.length > 0 && l.items.length > 0;
      const label = filter.join(" / ");
      children.push(empty(
        l.loading && !l.loaded ? "Loading…" : hidden ? `No ${label} issues` : this.emptyText(),
        l.loading && !l.loaded ? [] : hidden ? ["The filter hides the rest of the list."] : noProject ? ["Its active sprint is the Sprint list. Set the project key in the settings."] : [],
        { start: true, icon: CHROME(l.loading && !l.loaded ? "spinner" : "files"), actions: hidden ? [button("jira-clear-filter", "Show all", (cx2) => this.clearFilter(cx2), { still: false })] : noProject ? [button("jira-open-settings", "Open settings", (cx2) => this.edit(cx2))] : [] },
      ));
    }
    return body.children(children);
  }

  foot(t) {
    const d = this.detail;
    const hint = this.editing ? "Enter  Save    Esc  Cancel"
      : d ? (d.issue ? "o Open   c Key   b Branch   w Watch   a Agent   r Refresh   Esc Back" : "Esc  Back")
        : this.typing ? (this.answered() ? "Enter  Open    ↑↓  Move    Esc  Leave the field" : "Enter  Search    ↑↓  Move    Esc  Leave the field")
          : "↑↓  Move   ↵  Open   /  Search   1-4  Tabs   r  Refresh   s  Settings";    return h_flex().id("jira-foot").flex_none().h(28).px(12).items_center()
      .border_t(1).border_color(t.border).text_size(11).text_color(this.flash ? t.foreground : t.dim)
      .child(div().flex_1().min_w(0).truncate().child(this.flash ?? hint));
  }

  rich(id, text, t) {
    return TextView.markdown(id, text).raw_html(false).selectable(true).w_full().text_size(12.5).text_color(t.foreground)
      .on_link_click((url, cx) => { if (/^https?:\/\//i.test(url)) cx.open_url(url); });
  }

  section(t, label, extra) {
    return heading(label, null, extra);
  }

  comment(t, c, key) {
    return v_flex().flex_none().pt(6).pb(6).gap(3).border_t(1).border_color(t.border)
      .child(h_flex().gap(6).items_center().text_size(12)
        .child(div().font_medium().child(c.author))
        .child(div().text_size(11).text_color(t.dim).tooltip(c.created ?? "").child(`${core.relTime(c.created)}${c.edited ? " · edited" : ""}`)))
      .child(this.rich(`jira-comment-${key}-${c.id}`, c.text, t));
  }

  // An issue as a line: its sub-tasks under the detail. A click opens it.
  subtask(t, it) {
    return h_flex().id(`jira-sub-${it.key}`).h(26).flex_none().pl(4).pr(6).gap(6).items_center().rounded(6).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => this.open(it.key, cx))
      .child(svg(CHROME("chevron-right")).size(11).flex_none().text_color(t.dim))
      .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(it.key))
      .child(div().flex_1().min_w(0).truncate().child(it.summary || "(no summary)"))
      .child(div().flex_none().max_w(96).truncate().text_size(11).text_color(this.statusColor(it.status.cat, t)).child(it.status.name));
  }

  detailView(t, cx) {
    const d = this.detail;
    const it = d.issue;
    const scroll = v_flex().id("jira-detail").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.detailScroll)
      .on_mouse_down("left", () => { if (!this.typing) this.handle.focus(); });
    const column = v_flex().size_full().min_h(0).overflow_hidden().child(this.head(t, d.key, d.loading));
    if (this.auth) return column.child(scroll.child(this.authBox(t, cx)));
    if (!it) {
      return column.child(scroll.child(d.error
        ? problem(`Couldn't open ${d.key}`, [d.error], t, (cx2) => this.retry(cx2))
        : h_flex().p(12).child(working(`Loading ${d.key}…`))));
    }
    const sprint = it.sprint ? `${it.sprint.name}${it.sprint.state !== "active" ? ` (${it.sprint.state})` : ""}` : "—";
    const branch = this.handoff(it).branch;
    return column.child(scroll.px(12).py(10).gap(8)
      .child(h_flex().gap(6).items_center().text_size(11.5)
        .child(div().id("jira-key").font_family(mono()).text_color(t.accent).cursor_pointer().hover((s) => s.text_color(t.foreground))
          .tooltip("Open in Jira (o)").on_click((_e, cx2) => this.browse(cx2)).child(it.key))
        .when(Boolean(it.type), (el) => el.child(div().text_color(t.dim).child(`· ${it.type.name}`)))
        .when(Boolean(it.priority), (el) => el.child(div().text_color(this.priorityColor(it.priority, t)).child(`${it.priority.glyph} ${it.priority.name}`))))
      .child(div().text_size(13).font_medium().child(it.summary || "(no summary)"))
      .child(h_flex().gap(4).flex_wrap()
        .child(button("jira-open", "Open in Jira", (cx2) => this.browse(cx2), { icon: ICON("external"), tip: "Open in the browser (o)" }))
        .child(button("jira-copy", this.flash === "Copied" && this.flashOn === "key" ? "Copied" : "Copy Key", (cx2) => { this.flashOn = "key"; this.copy(it.key, cx2); }, { icon: ICON("copy"), tip: `${it.key} to the clipboard (c)` }))
        .child(button("jira-branch", this.flash === "Copied" && this.flashOn === "branch" ? "Copied" : "Copy Branch", (cx2) => { this.flashOn = "branch"; this.copy(branch, cx2); }, { icon: CHROME("git-branch"), tip: `${branch} to the clipboard (b)` }))
        .when(it.watching !== null, (el) => el.child(button("jira-watch", it.watching ? "Watching" : "Watch", (cx2) => this.toggleWatch(cx2), { icon: ICON("eye"), on: it.watching, still: d.watchBusy, tip: `${it.watching ? "Stop watching" : "Watch"} (w)${it.watchers !== null ? ` · ${it.watchers} watching` : ""}` })))
        .child(button("jira-agent", "An Agent…", (cx2) => this.startAgent(cx2), { icon: ICON("play"), kind: "primary", tip: `Send ${it.key} to an agent already running, or start one in a new tab (a)` })))
      .when(Boolean(d.error), (el) => el.child(problem("Couldn't refresh", [d.error], t, (cx2) => this.retry(cx2))))
      .child(v_flex().gap(3)
        .child(entry("Status", it.status.name, t, this.statusColor(it.status.cat, t)))
        .child(entry("Assignee", it.assignee ?? "Unassigned", t, it.assignee ? null : t.dim))
        .child(entry("Reporter", it.reporter ?? "—", t, it.reporter ? null : t.dim))
        .child(entry("Sprint", sprint, t, it.sprint ? null : t.dim))
        .when(Boolean(it.parent), (el) => el.child(h_flex().gap(8).items_start().min_h(20)
          .child(div().w(68).flex_none().text_size(12).text_color(t.dim).child("Parent"))
          .child(div().flex_1().min_w(0).text_size(12.5).child(h_flex().id("jira-parent").gap(6).items_center().cursor_pointer().rounded(4)
            .hover((s) => s.bg(t.hover)).tooltip(it.parent.summary).on_click((_e, cx2) => this.open(it.parent.key, cx2))
            .child(div().font_family(mono()).text_size(11.5).text_color(t.accent).child(it.parent.key))
            .child(div().min_w(0).truncate().child(it.parent.summary))))))
        .when(it.labels.length > 0, (el) => el.child(entry("Labels", it.labels.join(", "), t)))
        .child(entry("Updated", `${core.relTime(it.updated)}${it.created ? ` · created ${core.relTime(it.created)}` : ""}`, t, t.dim)))
      .child(this.section(t, "Description"))
      .child(it.description ? this.rich(`jira-desc-${it.key}`, it.description, t) : caption("No description", t))
      .when(it.subtasks.length > 0, (el) => el
        .child(this.section(t, "Sub-tasks", `${it.subtasks.filter((s) => s.status.cat === "done").length}/${it.subtasks.length} done`))
        .child(v_flex().flex_none().child(...it.subtasks.map((s) => this.subtask(t, s)))))
      .child(this.section(t, "Comments", d.comments ? `${d.comments.length}${d.commentsMore ? "+" : ""}` : null))
      .children(d.commentsError ? [caption(`Couldn't load comments: ${d.commentsError}`, t, t.blocked)]
        : !d.comments ? [caption("Loading comments…", t)]
          : !d.comments.length ? [caption("No comments", t)]
            : d.comments.map((c) => this.comment(t, c, it.key))));
  }

  // The setup form: the settings the panel cannot guess, and where the token may live.
  setup(t, cx) {
    const read = this.formConfig();
    const config = read.config;
    // What is wrong with the form, and whether the file itself could be read.
    const problems = this.problems.filter((p) => p.startsWith("The settings file")).concat(read.problems);
    const kind = cfg.kindOf(config);
    const path = file();
    const code = (text) => div().font_family(mono()).text_size(11.5).text_color(t.foreground).child(text);
    return v_flex().id("jira-setup").flex_1().min_h(0).overflow_y_scrollbar().p(12).gap(8)
      .child(h_flex().h(26).flex_none().gap(6).items_center()
        .child(svg(ICON("jira")).size(15).flex_none().text_color(t.muted))
        .child(div().font_medium().child(this.loaded ? (this.editing ? "Jira settings" : "Set up the Jira panel") : "Reading the settings…")))
      .when(this.loaded, (el) => el
        .child(caption("The panel talks to your Jira site itself. Nothing here holds the token: it is read from a variable, from your login shell, or by the token command, when a request needs it.", t))
        .child(v_flex().w_full().gap(6)
          .child(formRow("Site", field(this.form.site), "https://example.atlassian.net for Jira Cloud, or your server's own address. An http:// address needs allowInsecure in the file."))
          .child(formRow("Email", field(this.form.email), "The Atlassian account the token is for. Jira Cloud only."))
          .child(formRow("Project", field(this.form.project), "Your home project's key, such as ABC: its active sprint is the Sprint list, and words search it first. Optional."))
          .child(formRow("Token variable", field(this.form.tokenEnv), "The environment variable that holds the API token."))
          .child(formRow("Token command", field(this.form.tokenCommand), "A program that prints the token: a keyring's own CLI. Its words, separated by spaces.")))
        .child(h_flex().flex_none().gap(4)
          .child(button("jira-scan", "Scan MCP", (cx2) => this.scan(cx2), { still: this.formBusy, tip: "Fill the site, account and token variable from a Jira MCP server in this machine's MCP configs (Pi, Claude, Cursor, VS Code, Windsurf, Codex, opencode, mya)" }))
          .child(button("jira-test", "Test", (cx2) => this.test(cx2), { still: this.formBusy, tip: "Ask Jira who the token is, with what the form holds; nothing is saved" }))
          .child(button("jira-save", "Save", (cx2) => this.save(cx2), { kind: "primary", still: this.formBusy, tip: "Write the settings and read Jira" }))
          .when(this.editing, (el2) => el2.child(button("jira-cancel", "Cancel", (cx2) => this.cancelEdit(cx2), { still: this.formBusy, tip: "Keep the settings as they were (Esc)" }))))
        .when(Boolean(this.formNote), (el) => el.child(caption(this.formNote.text, t, this.formNote.error ? t.blocked : t.done ?? t.ansi2)))
        .when(problems.length > 0, (el) => el.child(v_flex().gap(2).children(problems.map((p) => caption(p, t, t.blocked))))
          .child(caption("Jira is read over https://. To allow an http:// address, put \"allowInsecure\": true in the file below.", t)))
        .child(v_flex().gap(3).pt(4)
          .child(caption("Where the token may be, in the order the panel looks:", t))
          .child(code(`$${config.tokenEnv} in Herdr's environment, or exported in a profile its login shell reads`))
          .when(config.tokenCommand.length > 0, (el2) => el2.child(code(config.tokenCommand.join(" "))))
          .when(Boolean(config.mcp), (el2) => el2.child(code(`${config.mcp.server} env ${config.tokenEnv} in ${mcp.shortPath(config.mcp.file, home())}`)))
          .child(code("secret-tool lookup service jira            # Linux, libsecret"))
          .child(code("security find-generic-password -s jira -w  # macOS Keychain"))
          .child(code("pass show jira                             # pass")))
        .child(caption(`${kind === "cloud" ? "Jira Cloud" : "Jira Server or Data Center"}, read from the address. More settings, in ${path}: allowInsecure, refreshSeconds, branch, prompt.`, t)));
  }

  render(cx) {
    fieldKeys.watch(MOD, cx);
    const t = theme();
    // On screen or not: a panel nobody can see is not read, and is read at once when it comes back
    // or Herdr is active again.
    const onScreen = place()?.shown ?? true;
    const came = onScreen && this.onScreen === false;
    const active = app()?.active !== false;
    const back = active && this.away;
    this.onScreen = onScreen;
    this.away = !active;
    if (!onScreen) return div().id(MOD).size_full();
    this.asked(cx);
    if ((came || back) && this.due()) this.refresh(cx);
    if (this.editing) {
      return v_flex().id(MOD).size_full().min_h(0).overflow_hidden().track_focus(this.handle).text_color(t.foreground).text_size(12.5)
        .on_key_down((e, cx2) => { if (e.key === "escape" && !this.formBusy) { this.cancelEdit(cx2); cx2.stop_propagation(); } })
        .child(this.setup(t, cx)).child(this.foot(t));
    }
    if (!this.config) {
      return v_flex().id(MOD).size_full().min_h(0).overflow_hidden().text_color(t.foreground).text_size(12.5)
        .child(this.setup(t, cx));
    }
    const root = v_flex().id(MOD).size_full().min_h(0).overflow_hidden().track_focus(this.handle)
      .text_color(t.foreground).text_size(12.5)
      .on_key_down((e, cx2) => this.key(e, cx2));
    if (this.detail) return root.child(this.detailView(t, cx)).child(this.foot(t));
    const l = this.lists[this.tab];
    const shown = this.rows(this.tab, l.items).order.length;
    const right = `${l.loaded ? `${shown} · ` : ""}${this.config.project ? `${this.config.project} · ` : ""}${this.host()}${l.at ? ` · ${core.ago(l.at)}` : ""}`;
    return root
      .child(this.head(t, right, l.loading))
      .child(this.bar(t, cx))
      .child(this.list(t, cx))
      .child(this.foot(t));
  }
}
