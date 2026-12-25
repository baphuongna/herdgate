import test from "node:test";
import assert from "node:assert/strict";
import { usageView as view } from "../../../../docs/tests/usage-host.mjs";
import { levelColor } from "./limits.js";
const chain = new Proxy(function () {}, { get: (_t, k) => (k === "then" ? undefined : () => chain) });
import { events, functionsFrom } from "../../../../docs/tests/mod-view.mjs";
import * as mode from "./usage-mode.js";
import * as registry from "./usage-agents.js";
import * as subscriptions from "./subscriptions.js";
import * as limits from "./limits.js";
import * as reduce from "./reduce.js";
import * as rules from "./model-rules.js";
import { prepareRemote } from "./remote-run.js";
import { HOUR_MS, WEEK_MS } from "./pace.js";

const { PI_QUOTA_NETWORK } = registry;
const { PI_SOURCES, quotaId, quotaPrefs, quotaFlags, beginPiCheck, HIDDEN_QUOTAS, QUOTA_LINKS, collectionKey, subscriptionReadings, subscriptionName } = subscriptions;
const now = Date.parse("2026-12-24T06:00:00Z");
const day = 86_400_000;

function zai(extra = {}) {
  return { provider: "zai", source: "pi", at: now, plan: "pro",
    fiveHour: { pct: 19, resets: now + 2 * HOUR_MS },
    month: { pct: 17, resets: now + 15 * day, start: now - 15 * day }, ...extra };
}

test("Pi online preferences require both the switch and the Pi agent, and order sources by host", () => {
  const state = { [PI_QUOTA_NETWORK]: true };
  const get = k => state[k];
  let prefs = quotaPrefs(get);
  assert.equal(prefs.piOnline, true);
  assert.deepEqual(prefs.piSources, []);
  assert.deepEqual(quotaFlags(["pi", "claude"], prefs), ["--pi-quota-network"]);
  assert.deepEqual(quotaFlags(["claude"], prefs), []);
  assert.notEqual(collectionKey(["pi"], prefs), collectionKey(["pi"], { ...prefs, piOnline: false }));
  state[PI_SOURCES] = [{ ...zai(), machine: "box-b" }, { ...zai(), machine: "box-a" }, { ...zai(), machine: null }];
  assert.deepEqual(quotaPrefs(get).piSources.map(r => r.machine), [null, "box-a", "box-b"]);
  state["agent-usage.pi"] = false;
  assert.equal(quotaPrefs(get).piOnline, false);
  assert.deepEqual(quotaPrefs(get).piSources, []);
  state["agent-usage.pi"] = true;
  state[PI_QUOTA_NETWORK] = false;
  assert.equal(quotaPrefs(get).piOnline, false);
});

test("beginPiCheck publishes only quota fields, keeps rows per host, keeps old rows on failure and clears on no logins", () => {
  const state = { [PI_QUOTA_NETWORK]: true };
  const shared = k => state[k], setShared = (k, v) => { state[k] = v; };
  const finish = beginPiCheck(shared, setShared);
  finish({ at: now, readings: [
    { ...zai(), token: "private-token", account: "private-account" },
    { provider: "codex", source: "pi", at: now, week: { pct: 34, resets: now + 3 * day }, fiveHour: { pct: 12, resets: now + 3 * HOUR_MS } },
    { provider: "Bad!", source: "pi", at: now, week: { pct: 1, resets: now + day } },
    { provider: "zai", source: "pi", at: now, week: { pct: 150, resets: now + WEEK_MS } },
    { provider: "zai", source: "pi", at: now, month: { pct: 10, resets: now + 5 * day, start: now - 25 * day } },
  ] });
  assert.equal(state[PI_SOURCES].length, 3);
  assert.deepEqual(state[PI_SOURCES].map(r => r.provider), ["zai", "codex", "zai"]);
  assert.deepEqual(state[PI_SOURCES][0], { provider: "zai", source: "pi", at: now, machine: null, plan: "pro",
    fiveHour: { pct: 19, resets: now + 2 * HOUR_MS }, month: { pct: 17, resets: now + 15 * day, start: now - 15 * day } });
  assert.doesNotMatch(JSON.stringify(state), /private-/);
  // A failed check is not a new observation: old rows stay.
  finish(null);
  assert.equal(state[PI_SOURCES].length, 3);
  // Another machine's rows have a host-specific identity and do not collide with this computer's.
  const remote = beginPiCheck(shared, setShared, "box-a");
  remote({ at: now, readings: [{ provider: "codex", source: "pi", at: now, week: { pct: 20, resets: now + 4 * day } }] });
  assert.equal(state[PI_SOURCES].length, 4);
  const remoteId = quotaId(state[PI_SOURCES][0]);
  assert.equal(remoteId, "pi:codex::box-a");
  assert.equal(subscriptionName(remoteId), "Codex · Pi · box-a");
  assert.equal(quotaId(zai()), "q:zai:pi:");
  assert.equal(subscriptionName("q:zai:pi:"), "Zai · Pi");
  // A successful answer with no signed-in accounts clears that host's old rows only.
  const again = beginPiCheck(shared, setShared);
  again({ at: now + 60_000, readings: [] });
  assert.deepEqual(state[PI_SOURCES].map(r => quotaId(r)), [remoteId]);
  // A stale completion cannot replace a newer check.
  const first = beginPiCheck(shared, setShared);
  const second = beginPiCheck(shared, setShared);
  second({ at: now + 2 * 60_000, readings: [{ provider: "zai", source: "pi", at: now + 2 * 60_000,
    month: { pct: 22, resets: now + 16 * day, start: now - 14 * day } }] });
  first({ at: now + 3 * 60_000, readings: [] });
  assert.deepEqual(state[PI_SOURCES].map(r => r.provider), ["zai", "codex"]);
  assert.equal(state[PI_SOURCES][0].month.pct, 22);
});

test("a monthly Pi quota flows through readings, imported views and the sidebar widget", () => {
  const q = zai();
  const [row] = subscriptionReadings({}, [q], {}, now);
  assert.equal(row.id, "q:zai:pi:");
  assert.equal(row.name, "Zai · Pi");
  assert.equal(row.source, "Pi");
  assert.deepEqual(row.month, q.month);
  assert.deepEqual(row.fiveHour, q.fiveHour);
  assert.equal(row.week, undefined);
  const views = reduce.importedViews({ rows: [] }, [q], {}, now);
  const v = views[row.id];
  assert.equal(v.month, true);
  assert.equal(v.agent, "q:zai:pi:");
  assert.equal(v.pct, 17);
  assert.equal(v.start, q.month.start);
  assert.equal(v.end, q.month.resets);
  assert.equal(v.fiveHour.pct, 19);
  // The compact dialog keeps every window; the sidebar picks the most urgent one.
  const all = limits.limitRows(null, null, now, null, null, [q], {});
  assert.equal(all.length, 2);
  const month = all.find(r => r.month);
  assert.deepEqual([month.agent, month.label, month.pct, month.weekly], ["q:zai:pi:", "Zai · Pi", 17, false]);
  const short = all.find(r => !r.month);
  assert.deepEqual([short.label, short.pct, short.weekly], ["Zai · Pi 5h", 19, false]);
  const urgent = limits.widgetRows(null, null, now, null, null, [{ ...q, month: { ...q.month, pct: 90 } }], {});
  assert.equal(urgent.length, 1);
  assert.deepEqual([urgent[0].label, urgent[0].month, urgent[0].pct], ["Zai · Pi", true, 90]);
});

test("a Pi Codex reading links to the built-in Codex row like another Codex source", () => {
  const q = { provider: "codex", source: "pi", at: now, week: { pct: 34, resets: now + 3 * day }, fiveHour: { pct: 12, resets: now + 3 * HOUR_MS } };
  const native = { at: now - HOUR_MS, week: { pct: 20, resets: now + 3 * day }, weeks: [{ resets: now - 4 * day, peak: 90 }] };
  const alone = subscriptionReadings({ codex: native }, [q], {}, now).find(r => r.id === "q:codex:pi:");
  assert.equal(alone.source, "Pi");
  assert.equal(alone.week.pct, 34);
  const links = { [quotaId(q)]: "codex" };
  const combined = subscriptionReadings({ codex: native }, [q], { links }, now).find(r => r.id === "codex");
  assert.equal(combined.id, "codex");
  assert.equal(combined.week.pct, 34);
  assert.equal(combined.source, "Pi");
  assert.equal(combined.shortSource, "Pi");
  const view = reduce.importedViews({ rows: [], codex: native }, [q], { links }, now).codex;
  assert.equal(view.split, true);
  assert.equal(view.source, "Pi");
  assert.equal(view.pct, 34);
});

test("Pi online polls are opt-in, local, active-only, respect the five-minute cadence and refresh on demand", async () => {
  let now = Date.now(), active = false;
  const state = { "agent-usage.claude": false, "agent-usage.codex": false, "agent-usage.copilot": false };
  const calls = [];
  const { cx, settle } = events();
  const mod = view(new URL("glance.js", import.meta.url), {
    layoutOptions: () => ({}), mergeAgy: subscriptions.mergeAgy, codexFiveHour: subscriptions.codexFiveHour,
    settingsSources: subscriptions.settingsSources, beginCheck: subscriptions.beginCheck,
    beginCodexCheck: subscriptions.beginCodexCheck, beginPiCheck: subscriptions.beginPiCheck, POLL_SOURCES: subscriptions.POLL_SOURCES,
    setShared: (key, value) => { state[key] = value; }, AGENTS: registry.AGENTS, quotaAgentsOn: registry.quotaAgentsOn, quotaPrefs,
    widgetRows: limits.widgetRows, dur: limits.dur, shared: key => state[key], appHome: () => "/fixture",
    checking: () => true, app: () => ({ active }), theme: () => ({}), layout: () => null, div: () => chain, svg: () => chain, v_flex: () => chain, h_flex: () => chain, levelColor, agents: () => [],
    Date: class extends Date { static now() { return now; } },
    exec: async (_cmd, args) => {
      calls.push(args.slice(1).join(" "));
      const piOnline = { at: now, readings: [{ provider: "zai", source: "pi", at: now,
        month: { pct: 17, resets: now + 15 * day, start: now - 15 * day },
        fiveHour: { pct: 19, resets: now + 2 * HOUR_MS } }] };
      return { code: 0, stdout: JSON.stringify({ limits: args.includes("--pi-quota-network") ? { piOnline } : {} }) };
    },
  });
  mod.init(cx, "foot");
  mod.foot = (_t, rows) => rows;
  const local = "--limits --no-claude --no-copilot";
  await mod.look(cx, true);
  assert.deepEqual(calls.splice(0), [local]);
  state[PI_QUOTA_NETWORK] = true;
  mod.render(cx);
  await settle();
  assert.deepEqual(calls.splice(0), [local], "inactive app never contacts the provider");
  active = true;
  await mod.look(cx, false);
  assert.deepEqual(calls.splice(0), [local + " --pi-quota-network"]);
  assert.equal(state[PI_SOURCES].length, 1);
  assert.equal(state[PI_SOURCES][0].month.pct, 17);
  assert.equal(mod.render(cx).length, 1);
  now += 60_000;
  await mod.look(cx, false);
  now += 240_000;
  await mod.look(cx, false);
  await mod.look(cx, true, true);
  assert.deepEqual(calls.splice(0), [local, local + " --pi-quota-network", local + " --pi-quota-network"]);
  state[PI_QUOTA_NETWORK] = false;
  assert.deepEqual(mod.render(cx), []);
  await settle();
  assert.deepEqual(calls, [local]);
});

test("the dashboard collection passes the Pi online flag, stores its readings and hides them when Pi is off", async () => {
  const at = Date.now();
  const state = { [PI_QUOTA_NETWORK]: true }, calls = [];
  const mod = view(new URL("main.js", import.meta.url), {
    ...mode, prepareRemote, layoutOptions: () => ({}), ...registry, ...subscriptions, ...limits, ...reduce, ...rules,
    seenList: rules.seen, HOUR_MS, WEEK_MS, AGENT_LIST: registry.AGENTS, shared: key => state[key],
    appHome: () => "/fixture", setShared: (key, value) => { state[key] = value; }, machines: () => [],
    publishLimits() {}, exec: async (_cmd, args) => {
      calls.push(Array.from(args).slice(1));
      return { code: 0, stdout: JSON.stringify({ rows: [], limits: { piOnline: { at, readings: [{
        provider: "zai", source: "pi", at,
        month: { pct: 17, resets: at + 15 * day, start: at - 15 * day },
        fiveHour: { pct: 19, resets: at + 2 * HOUR_MS },
      }] } } }) };
    },
  });
  Object.assign(mod, { version: 1, pending: new Set(), shapes: new Map(), save: async () => {} });
  await mod.collect(events().cx);
  assert.equal(mod.failed, null);
  assert.ok(calls[0].includes("--pi-quota-network"), calls[0].join(" "));
  assert.equal(state[PI_SOURCES].length, 1);
  assert.equal(state[PI_SOURCES][0].month.pct, 17);
  const w = mod.reading().weeks["q:zai:pi:"];
  assert.equal(w.month, true);
  assert.equal(w.pct, 17);
  assert.ok(mod.weekly().includes("q:zai:pi:"));
  state["agent-usage.pi"] = false;
  await mod.collect(events().cx);
  assert.ok(calls[1].includes("--no-pi"), calls[1].join(" "));
  assert.ok(!calls[1].includes("--pi-quota-network"));
  assert.equal(mod.reading().weeks["q:zai:pi:"], undefined);
});

test("Subscriptions shows a Pi online switch with its own check status and toggles the shared key", () => {
  const state = {}, details = new Map(), clicks = new Map();
  const node = new Proxy({}, { get: () => () => node });
  const el = () => node;
  const { subscriptionSettings } = functionsFrom(new URL("settings-subscriptions.js", import.meta.url),
    { ...mode, ...subscriptions, ...registry, h_flex: el, v_flex: el, section: el, pathRow: el, caption: el,
      row: (_t, name, detail) => { details.set(name, detail); return node; },
      toggle: (_t, id, _label, _on, click) => { clicks.set(id, click); return node; },
      button: (_t, id, _label, click) => { clicks.set(id, click); return node; },
      shared: key => state[key], setShared: (key, value) => { state[key] = value; },
      home: () => "/demo", appHome: () => "/demo", app: () => null },
    ["subscriptionSettings"]);
  const view = {};
  subscriptionSettings(view, {});
  assert.match(details.get("Pi online quotas"), /z\.ai and OpenAI Codex limits[\s\S]*Online checks off\./);
  assert.equal(clicks.has("online-pi"), true);
  clicks.get("online-pi")();
  assert.equal(state[PI_QUOTA_NETWORK], true);
  state["agent-usage.pi"] = false;
  subscriptionSettings(view, {});
  assert.match(details.get("Pi online quotas"), /Pi is off in Collection[\s\S]*Online checks are paused/);
  clicks.get("online-pi")();
  assert.equal(state[PI_QUOTA_NETWORK], false);
});
