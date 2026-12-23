import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

function setup() {
  const calls = [], state = {};
  const host = {
    names: { space: (n) => `S:${n}`, machine: (n) => n ?? "This computer", hidden: () => false },
    run: (cmd, args) => calls.push([cmd, args]),
    openOverlay: (o) => calls.push(["open", o]),
    closeOverlay: () => {},
    setShared: (k, v) => { state[k] = v; },
    shared: (k) => state[k],
    keys: () => [],
    formatShortcut: () => "",
    window: () => null,
    spaces: () => [],
    model: { load: () => ({}), machineOf: () => null, folders: () => [] },
    sortOf: () => ({ id: "manual" }),
  };
  const { rows } = functionsFrom(new URL("./menu.js", import.meta.url), host, ["rows"]);
  return { rows, calls, state };
}

const plain = (rows) => JSON.parse(JSON.stringify(rows.map((r) => ({ label: r.label, section: r.section, hint: r.hint, key: r.key, disabled: r.disabled, icon: r.icon }))));

test("New conversation lists installed agents first and starts one in the space's folder", () => {
  const { rows, calls } = setup();
  const target = { id: "s1", name: "api", on: null, folder: "/work/api" };
  const loading = rows({ menu: "conversation", target }, null, null, { agents: null });
  assert.equal(loading[0].section, "New conversation in S:api");
  assert.deepEqual(plain(loading.slice(1)), [{ label: "Checking installed agents…", icon: "terminal" }]);

  const agents = [
    { key: "claude", name: "Claude Code", icon: "icons/claude.svg", tint: true, run: ["claude"], installed: true },
    { key: "codex", name: "Codex", icon: "icons/codex.svg", tint: false, run: ["codex"], installed: false },
    { key: "pi", name: "Pi", icon: "icons/pi.svg", tint: true, run: ["pi"], installed: false },
    { key: "extra", name: "Extra", icon: "icons/x.svg", tint: true, run: ["x"], installed: false },
  ];
  const list = rows({ menu: "conversation", target }, null, null, { agents });
  const choice = list.find((r) => r.label === "Claude Code");
  assert.equal(choice.agent.key, "claude");
  choice.act();
  assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))), ["tab.new", { space: "s1", folder: "/work/api", argv: ["claude"] }]);
  // Not-installed agents show but have no action; only two are offered after the installed ones.
  assert.equal(list.filter((r) => r.act).length, 1);
  assert.equal(list.filter((r) => r.disabled).length, 2);
  assert.equal(list.find((r) => r.label === "Codex").disabled, true);

  const failed = rows({ menu: "conversation", target }, null, null, { agents: [agents[0]], failed: true });
  assert.deepEqual(plain(failed.slice(1)).map((r) => r.label), [
    "Could not check installed agents",
    "Claude Code",
  ]);
  const none = rows({ menu: "conversation", target }, null, null, { agents: [] });
  assert.equal(none[1].label, "No agents installed");
});

test("machine Disconnect and Forget ask for a second click before asking the sidebar", () => {
  const { rows, state } = setup();
  const target = { name: "box", action: "forget", info: { target: "u@box" } };
  const list = rows({ menu: "confirm", target }, null, null, {});
  assert.equal(list[0].section, "Forget box?");
  const shape = (rows) => JSON.parse(JSON.stringify(rows.map((r) => ({ label: r.label, hint: r.hint }))));
  assert.deepEqual(shape(list.slice(1)), [
    { label: "Forget", hint: "leaves the sidebar" },
    { label: "Cancel" },
  ]);
  list[1].act();
  assert.equal(state["spaces-sidebar.machine-ask"].name, "box");
  assert.equal(state["spaces-sidebar.machine-ask"].action, "forget");
  assert.deepEqual(JSON.parse(JSON.stringify(state["spaces-sidebar.machine-ask"].info)), { target: "u@box" });
  list[2].act();
  assert.equal(state["spaces-sidebar.machine-ask"].action, "forget"); // Cancel changes nothing.
});

test("machine header menu offers connect/remove for a disconnected machine and guarded connection actions", () => {
  const { rows, calls, state } = setup();
  const labels = (list) => Array.from(list, (r) => r.label ?? `#${r.section}`);
  const away = rows({ menu: "root", target: { machine: "box", info: { disconnected: true, target: "u@box" } } }, null, null, {});
  assert.ok(labels(away).includes("Connect"));
  assert.ok(labels(away).includes("Remove from the sidebar"));
  const drop = away.find((r) => r.label === "Remove from the sidebar");
  drop.act();
  assert.equal(state["spaces-sidebar.machine-ask"].action, "drop");
  const live = rows({ menu: "root", target: { machine: "box", info: { target: "u@box", session: "s1" } } }, null, null, {});
  assert.deepEqual(labels(live).filter((x) => ["Reconnect", "Disconnect…", "Update hc there", "Forget…"].includes(x)),
    ["Reconnect", "Disconnect…", "Update hc there", "Forget…"]);
  // A --via machine cannot be disconnected from here; rebuilt machines offer Connect.
  const via = rows({ menu: "root", target: { machine: "box", info: { target: "u@box", via: "ssh -j bastion", rebuilt: true } } }, null, null, {});
  assert.ok(labels(via).includes("Connect"));
  assert.ok(!labels(via).includes("Reconnect"));
  assert.ok(!labels(via).includes("Disconnect…"));
  delete state["spaces-sidebar.machine-ask"];
  const forget = live.find((r) => r.label === "Forget…");
  forget.act();
  assert.equal(state["spaces-sidebar.machine-ask"], undefined); // opens confirm, not the ask.
  assert.equal(calls.at(-1)[0], "open");
});

function setupSelect() {
  const calls = [];
  let spaces = [
    { id: "s1", name: "api", machine: null },
    { id: "s2", name: "web", machine: null },
    { id: "s3", name: "vps", machine: "box" },
  ];
  const folders = [
    { id: "f1", name: "Work", on: null, spaces: [] },
    { id: "f2", name: "Ops", on: "box", spaces: [] },
  ];
  const filed = [];
  const styles = [];
  const host = {
    names: { space: (n) => `S:${n}`, machine: (n) => n ?? "This computer", hidden: () => false },
    run: (cmd, args) => calls.push([cmd, args]),
    openOverlay: (o) => calls.push(["open", o]),
    closeOverlay: () => {},
    setShared: () => {},
    shared: () => null,
    keys: () => [],
    formatShortcut: () => "",
    window: () => null,
    spaces: () => spaces,
    SYMBOLS: ["folder", "layers", "terminal"],
    quickChoices: (field) => field === "color" ? ["red", "blue"] : ["folder", "layers"],
    applyStyle: (target, patch) => styles.push([target.id, patch]),
    model: {
      load: () => ({ root: [] }),
      folders: () => folders,
      folderOf: (m, id) => folders.find((f) => f.spaces.includes(id)) ?? null,
      path: (m, id) => folders.find((f) => f.id === id)?.name ?? "",
      file: (m, id, dest, opts) => filed.push([id, dest, opts]),
      save: () => {},
    },
  };
  const { rows } = functionsFrom(new URL("./menu.js", import.meta.url), host, ["rows"]);
  return { rows, calls, filed, styles, spaces, folders };
}

test("a multi-space selection moves only compatible spaces, recolors all, and closes after confirm", () => {
  const { rows, calls, filed, styles } = setupSelect();
  const all = rows({ menu: "selection", target: { ids: ["s1", "s2", "s3"] } }, null, null, {});
  assert.equal(all[0].section, "3 spaces selected");
  const folderRows = all.filter((r) => r.icon === "folder" && r.act);
  assert.deepEqual(Array.from(folderRows, (r) => r.label).sort(), ["Ops · box", "Work"]);
  const work = folderRows.find((r) => r.label === "Work");
  work.act();
  assert.deepEqual(filed.map(([id]) => id), ["s1", "s2"]);
  assert.ok(filed.every(([, dest]) => dest.folder === "f1"));
  const color = all.find((r) => r.quick === "color");
  color.act("blue");
  assert.deepEqual(styles.filter(([, p]) => p.color === "blue").map(([id]) => id), ["s1", "s2", "s3"]);
  const close = all.find((r) => (r.label ?? "").startsWith("Close 3 spaces"));
  close.act();
  const opened = calls.at(-1);
  assert.equal(opened[0], "open");
  assert.equal(opened[1].props.menu, "confirm");
  assert.deepEqual(JSON.parse(JSON.stringify(opened[1].props.target)), { kind: "close-spaces", ids: ["s1", "s2", "s3"] });
  const yes = rows({ menu: "confirm", target: opened[1].props.target }, null, null, {});
  assert.equal(yes[0].section, "Close 3 spaces?");
  yes[1].act();
  assert.deepEqual(calls.filter(([c]) => c === "space.close").map(([, a]) => a.id), ["s1", "s2", "s3"]);
});

test("a single-machine selection only offers that machine's folders, without a machine suffix", () => {
  const { rows } = setupSelect();
  const list = rows({ menu: "selection", target: { ids: ["s1", "s2"] } }, null, null, {});
  assert.deepEqual(Array.from(list.filter((r) => r.icon === "folder" && r.act), (r) => r.label), ["Work"]);
  // Move to top level only shows when something is in a folder.
  assert.ok(!list.some((r) => r.label === "Move to top level"));
});
