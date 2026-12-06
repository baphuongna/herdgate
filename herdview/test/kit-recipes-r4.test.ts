// Kit recipes 13–20 (blueprint §13): the pure helpers, and one static render per recipe through
// Vite's SSR transform (the app's aliases, the vendored MIT and `pro`-flagged sources), so each recipe's
// contract — names, values, the vendor it wraps — is checked without a browser.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("..", import.meta.url));
let vite: ViteDevServer;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- modules loaded through Vite SSR are untyped here
let kit: Record<string, any>;

before(async () => {
  vite = await createServer({
    root: appRoot,
    configFile: false,
    plugins: [react()],
    logLevel: "error",
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
    resolve: {
      alias: [
        { find: /^@tavrix\//, replacement: `${appRoot}vendor/tavrix/code/` },
        { find: /^@\//, replacement: `${appRoot}src/` },
      ],
    },
  });
  kit = await vite.ssrLoadModule("/src/components/kit/index.ts");
  // O8-3c: Vietnamese is its own chunk now — bring it in (through Vite, like the app) before the tests read it.
  await (await vite.ssrLoadModule("/src/lib/i18n.ts")).loadLang("vi");
});

after(async () => {
  await vite?.close();
});

const render = (element: ReactElement) => renderToStaticMarkup(element);

describe("pure helpers", () => {
  test("clampNumber keeps values inside the range and never returns NaN", () => {
    assert.equal(kit.clampNumber(5, 7, 22), 7);
    assert.equal(kit.clampNumber(30, 7, 22), 22);
    assert.equal(kit.clampNumber(12, 7, 22), 12);
    assert.equal(kit.clampNumber(Number.NaN, 7, 22), 7);
  });

  test("tagProblem rejects empty and duplicate tags", () => {
    assert.equal(kit.tagProblem("", ["yes"]), "empty");
    assert.equal(kit.tagProblem("yes", ["yes"]), "duplicate");
    assert.equal(kit.tagProblem("no", ["yes"]), null);
  });

  test("isFilterEmpty is true only when no group has a pick", () => {
    assert.equal(kit.isFilterEmpty({}), true);
    assert.equal(kit.isFilterEmpty({ state: [], machine: [] }), true);
    assert.equal(kit.isFilterEmpty({ state: ["waiting"] }), false);
  });

  test("toAgentTask maps herdview states to the inbox lanes and keeps the clock only while live", () => {
    const waiting = kit.toAgentTask({ id: "w1:p2", title: "pi-worker", detail: "Run migration?", where: "gate-01 › api", state: "waiting", since: 1000 });
    assert.deepEqual(
      { id: waiting.id, status: waiting.status, agent: waiting.agent, startedAt: waiting.startedAt },
      { id: "w1:p2", status: "waiting", agent: "gate-01 › api", startedAt: 1000 },
    );
    assert.equal(kit.toAgentTask({ id: "a", title: "a", state: "working", since: 5 }).status, "running");
    assert.equal(kit.toAgentTask({ id: "b", title: "b", state: "error" }).status, "failed");
    const idle = kit.toAgentTask({ id: "c", title: "c", state: "idle", since: 5 });
    assert.equal(idle.status, "done");
    assert.equal(idle.startedAt, undefined, "a finished task has no running clock");
  });

  test("a re-checking item takes the status of its last confirmed state; nothing confirmed is unknown, not guessed running (§14 A5, D05)", () => {
    assert.equal(kit.recheckingStatus("blocked"), "waiting");
    assert.equal(kit.recheckingStatus("working"), "running");
    assert.equal(kit.recheckingStatus("done"), "done");
    assert.equal(kit.recheckingStatus(null), "done");
    const keptItem = { id: "r1", title: "r1", state: "rechecking", knownState: "blocked", since: 50 };
    const kept = kit.toAgentTask(keptItem);
    assert.equal(kept.status, "waiting");
    assert.equal(kit.boardLane(keptItem), "waiting");
    assert.equal(kept.startedAt, 50, "a confirmed wait is still live on the clock");
    const freshItem = { id: "r2", title: "r2", state: "rechecking", knownState: null, since: 50 };
    const fresh = kit.toAgentTask(freshItem);
    assert.equal(fresh.status, "done", "settled in the vendor, in the unknown instance");
    assert.equal(kit.boardLane(freshItem), "unknown");
    assert.equal(fresh.startedAt, undefined, "no state is known to have begun, so no clock");
    assert.equal(kit.toAgentTask({ id: "r3", title: "r3", state: "rechecking", knownState: "done" }).status, "done");
    const errorItem = { id: "r4", title: "r4", state: "error", since: 5 };
    const error = kit.toAgentTask(errorItem);
    assert.equal(error.status, "failed");
    assert.equal(kit.boardLane(errorItem), "waiting", "an error asks for a person");
    assert.equal(error.startedAt, undefined, "a failure is not on the clock");
  });

  test("the five lanes are dealt to three vendor instances: the three that ask for a person, then idle and unknown (D05)", () => {
    const laneOf = (state: string, knownState?: string | null) => kit.boardLane({ id: "x", title: "x", state, knownState });
    assert.deepEqual(
      ["waiting", "error", "working", "done", "idle", "unknown"].map((state) => [state, laneOf(state), kit.groupOf(laneOf(state))]),
      [
        ["waiting", "waiting", "main"], ["error", "waiting", "main"], ["working", "running", "main"],
        ["done", "done", "main"], ["idle", "idle", "idle"], ["unknown", "unknown", "unknown"],
      ],
    );
    assert.equal(laneOf("rechecking", "idle"), "idle");
    assert.equal(laneOf("rechecking", "done"), "done");
    assert.equal(laneOf("rechecking", null), "unknown");
    // Idle and unknown cards are settled in the vendor (its one settled status), with no clock.
    for (const state of ["idle", "unknown"]) {
      const task = kit.toAgentTask({ id: "s", title: "s", state, since: 5 });
      assert.equal(task.status, "done");
      assert.equal(task.startedAt, undefined);
    }
  });
});

describe("AgentBoard words (blueprint §14 A3)", () => {
  test("boardWords names every vendor label the board replaces, in the screen's language", async () => {
    const { translate } = await vite.ssrLoadModule("/src/lib/i18n.ts");
    const words = (lang: "en" | "vi") => kit.boardWords((key: string, vars?: Record<string, string | number>) => translate(lang, key, vars));
    const en = words("en"), vi = words("vi");
    assert.deepEqual(Object.keys(en), [
      "--hv-aic-lane-waiting", "--hv-aic-lane-working", "--hv-aic-lane-done", "--hv-aic-lane-empty",
      "--hv-aic-word-waiting", "--hv-aic-word-working", "--hv-aic-word-done", "--hv-aic-word-error",
      "--hv-aic-view-board", "--hv-aic-view-list",
    ]);
    // Every value is a CSS string token — `content: var(--…)` takes nothing else — that parses back
    // to the plain word.
    const plain = (value: string) => { assert.match(value, /^".*"$/s, `${value} is a quoted CSS string`); return JSON.parse(value) as string; };
    for (const words of [en, vi]) for (const [key, value] of Object.entries(words) as [string, string][]) assert.equal(typeof plain(value), "string", `${key} parses back`);
    // The lane words are the shared pane-lane table's (D05): the same word the Explorer, the kit Row and
    // the tab show. "Finished" is not "Done": Herdr's `done` and an idle agent are two lanes.
    const { translate: tr } = await vite.ssrLoadModule("/src/lib/i18n.ts");
    const { LANE_WORD_KEY } = await vite.ssrLoadModule("/src/lib/client/pane-lane.ts");
    assert.equal(plain(en["--hv-aic-lane-waiting"]), "Needs you");
    assert.equal(plain(en["--hv-aic-lane-working"]), "Running");
    assert.equal(plain(en["--hv-aic-lane-done"]), "Finished");
    assert.equal(plain(en["--hv-aic-lane-empty"]), "Nothing here");
    for (const key of ["--hv-aic-lane-waiting", "--hv-aic-word-waiting"]) assert.equal(plain(en[key]), tr("en", LANE_WORD_KEY.waiting), `${key} is the waiting lane's word`);
    for (const key of ["--hv-aic-lane-working", "--hv-aic-word-working"]) assert.equal(plain(en[key]), tr("en", LANE_WORD_KEY.running), `${key} is the running lane's word`);
    for (const key of ["--hv-aic-lane-done", "--hv-aic-word-done"]) assert.equal(plain(en[key]), tr("en", LANE_WORD_KEY.done), `${key} is the done lane's word`);
    // … and Vietnamese reads Vietnamese on every one of them.
    for (const key of Object.keys(en)) assert.ok(vi[key as keyof typeof vi] && vi[key as keyof typeof vi] !== en[key as keyof typeof en], `${key} reads Vietnamese, got ${vi[key as keyof typeof vi]}`);
    assert.equal(plain(vi["--hv-aic-lane-waiting"]), "Cần bạn");
    assert.equal(plain(vi["--hv-aic-lane-working"]), "Đang chạy");
    assert.equal(plain(vi["--hv-aic-lane-done"]), "Xong việc");
  });

  test("the board's root carries the words as inline custom properties, the two tail instances their own, and the vendor markup underneath is untouched", () => {
    const html = render(createElement(kit.AgentBoard, { title: "Agents", items: [], onOpen: () => {} }));
    const root = /<div class="hv-agent-lanes"[^>]*>/.exec(html)?.[0] ?? "";
    assert.match(root, /data-answers="none"/);
    assert.match(root, /style="--hv-aic-lane-waiting:/);
    assert.match(html, /--hv-aic-view-list:/);
    // Three vendor instances (D05): the lanes that ask for a person, then "rảnh" and "chưa biết", each
    // overriding the vendor's one settled word with its own lane word.
    assert.equal((html.match(/class="hv-agent-board"/g) ?? []).length, 3);
    assert.match(html, /<div class="hv-agent-board" data-group="main">/);
    assert.match(html, /<div class="hv-agent-board" data-group="tail" data-lane="idle" style="--hv-aic-lane-done:&quot;Idle&quot;;--hv-aic-word-done:&quot;Idle&quot;">/);
    assert.match(html, /<div class="hv-agent-board" data-group="tail" data-lane="unknown" style="--hv-aic-lane-done:&quot;Unknown&quot;;--hv-aic-word-done:&quot;Unknown&quot;">/);
    assert.equal((html.match(/aria-label="Needs you"/g) ?? []).length, 1, "only the main instance draws the needs lane");
    assert.equal((html.match(/aria-label="Done"/g) ?? []).length, 3, "every instance draws the vendor's settled lane");
    // The vendor still renders its English (kit.css swaps it out visually); nothing in vendor/ is edited for this.
    assert.match(html, /<section class="ui-aic__lane" aria-label="Needs you">/);
    assert.match(html, /<span class="ui-aic__lane-name">Needs you<\/span>/);
    assert.match(html, /<li class="ui-aic__empty">Nothing here<\/li>/);
  });
});

describe("recipes render their contract", () => {
  test("SettingsSection + SettingRow: a labelled section, the label bound to its control", () => {
    const html = render(createElement(kit.SettingsSection, { title: "Terminal", description: "Font and scrollback" },
      createElement(kit.SettingRow, { label: "Font size", htmlFor: "font", hint: "Per screen" }, createElement("input", { id: "font" }))));
    assert.match(html, /<section[^>]*aria-labelledby="([^"]+)"/);
    const id = /aria-labelledby="([^"]+)"/.exec(html)![1];
    assert.match(html, new RegExp(`<h3 id="${id}"[^>]*>Terminal</h3>`));
    assert.match(html, /<label for="font"[^>]*>Font size<\/label>/);
    assert.match(html, /Per screen/);
  });

  test("Switch names itself and reflects its state", () => {
    const html = render(createElement(kit.Switch, { label: "Sound", checked: true, onChange: () => {} }));
    assert.match(html, /aria-label="Sound"/);
    assert.match(html, /checked=""/);
  });

  test("ToggleGroup marks the selected option pressed", () => {
    const html = render(createElement(kit.ToggleGroup, {
      label: "Theme",
      options: [{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }],
      value: "dark",
      onChange: () => {},
    }));
    assert.match(html, /aria-label="Theme"/);
    assert.match(html, /aria-pressed="true"[^>]*>(?:(?!<\/button>).)*Dark/s);
  });

  test("NumberField shows the value with its accessible name", () => {
    const html = render(createElement(kit.NumberField, { label: "Font size", value: 12, min: 7, max: 22, onChange: () => {} }));
    assert.match(html, /aria-label="Font size"/);
    assert.match(html, /value="12"/);
  });

  test("Empty with art draws the illustration hidden from assistive tech", () => {
    const html = render(createElement(kit.Empty, { message: "No connection", art: "offline" }));
    assert.match(html, /data-art="offline"/);
    assert.match(html, /class="hv-empty__art" aria-hidden="true"/);
    assert.match(html, /No connection/);
  });

  test("AgentBoard renders the `pro`-flagged inbox with herdview's rows", () => {
    const html = render(createElement(kit.AgentBoard, {
      title: "Agents",
      items: [
        { id: "w1:p2", title: "pi-worker", detail: "Run migration?", where: "gate-01 › api", state: "waiting", since: Date.now() },
        { id: "w1:p3", title: "builder", state: "working", since: Date.now() },
      ],
      onOpen: () => {},
    }));
    assert.match(html, /pi-worker/);
    assert.match(html, /Run migration\?/);
    assert.match(html, /builder/);
    assert.match(html, /ui-aic__/, "the vendor inbox markup is used, not a hand-made list");
  });

  test("HostMenu shows a named trigger with the connection tone, card closed", () => {
    const html = render(createElement(kit.HostMenu, {
      name: "gate-01", detail: "Connected", tone: "online", label: "Connection and app menu",
      items: [{ id: "settings", label: "Settings", onSelect: () => {} }],
    }));
    assert.match(html, /aria-label="Connection and app menu"/);
    assert.match(html, /aria-expanded="false"/);
    assert.match(html, /data-tone="online"/);
    assert.match(html, />gate-01</);
  });

  test("Notices renders nothing when there is nothing to say", () => {
    assert.equal(render(createElement(kit.Notices, { notices: [], onDismiss: () => {} })), "");
  });
});
