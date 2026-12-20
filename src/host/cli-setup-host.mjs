// `herdgate setup-host --cloud <url>`: the herdr-app mod and the publisher into the app's home, the
// panel's settings prefilled, then the skills (best-effort).
import { cpSync, mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { hostname } from "node:os";
import { spawnSync } from "node:child_process";
import { resolveCloud } from "../../bin/cloud-config.mjs";
import { trySyncPiSkills } from "./pi-skills.mjs";
import { trySyncAgentSkills } from "./skills.mjs";
import { ROOT, arg, appHome, checkCloud } from "./cli-context.mjs";

export function setupHost() {
  const cloud = resolveCloud(arg("cloud"));
  checkCloud(cloud);
  const home = appHome();
  const name = arg("name") ?? hostname();

  const modSrc = join(ROOT, "app-mod", "herdgate");
  const pluginSrc = join(ROOT, "plugin");
  if (!existsSync(modSrc) || !existsSync(pluginSrc)) {
    console.error("herdgate: package assets missing (app-mod/, plugin/) — install the package, not a checkout");
    process.exit(1);
  }

  mkdirSync(join(home, "mods"), { recursive: true });
  cpSync(modSrc, join(home, "mods", "herdgate"), { recursive: true });
  const base = join(home, "herdgate");
  mkdirSync(base, { recursive: true });
  cpSync(pluginSrc, join(base, "plugin"), { recursive: true });
  // The --via transport for `hc machine add` when the SSH leg's TCP host is
  // unreachable from THIS machine (e.g. IPv4-only network vs an AAAA record):
  // it pipes the system ssh through wss on port 443. One stable path for --via.
  const viaSrc = join(ROOT, "templates", "herdgate-via.mjs");
  if (existsSync(viaSrc)) {
    mkdirSync(join(base, "bin"), { recursive: true });
    cpSync(viaSrc, join(base, "bin", "herdgate-via.mjs"));
  }

  // Prefill what the panel would otherwise ask for. The publisher is spawned from
  // <root>/plugin/server/index.mjs — keep root pinned to where we just put it.
  const settingsPath = join(base, "settings.json");
  let settings = {};
  try {
    settings = JSON.parse(readFileSync(settingsPath, "utf8"));
  } catch {
    /* first install */
  }
  settings.cloud = cloud;
  settings.root = base;
  settings.name = name;
  writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + "\n");

  console.log(`herdgate: installed for herdr-app at ${home}
  mod       → ${join(home, "mods", "herdgate")}
  publisher → ${join(base, "plugin", "server", "index.mjs")}
  via       → ${join(base, "bin", "herdgate-via.mjs")}
  settings  → ${settingsPath} (cloud: ${cloud}, name: ${name})

Next: open (or restart) herdr-app → herdgate panel → Pair, then approve the
code in the PWA (${cloud}) and click Publish. Requires node >= 22 on PATH
for the publisher (node -v).`);
  if (!arg("no-integrate")) integrate(home);
  // The other direction — THIS machine controlling one that is already paired —
  // is one command:
  const viaPath = join(base, "bin", "herdgate-via.mjs");
  if (existsSync(viaPath)) {
    console.log(`
To connect FROM this machine to another machine in the herd (no admin,
works on IPv4-only networks — ssh over wss/443), run instead:
  herdgate connect --room <name> --scope act
It pairs the device, keeps one SSH key per cloud and writes the
~/.ssh/config blocks; the owner token is asked on a hidden prompt and never
stored. (Add --cloud <name> when more than one cloud is configured.)`);
  }
}

// ---- first-class panel: clone the main layout + tabs mod, add herdgate to both ----
//
// Shipped Herdr is read-only: the right-sidebar stack (panel-body) holds files and
// changes, and the tab-bar buttons for them are hardcoded in the shipped `tabs` mod.
// Herdr's own sanctioned escape hatch (see its AGENTS.md — and how the community
// gallery shares layouts) is cloning: `mod.clone` + `layout.clone` are yours and
// never overwritten. We clone `tabs` (one extra button) and `main` (herdgate joins
// panel-body), then switch to the clone. Everything is idempotent; if the anchors
// drift in a future Herdr, we warn and leave the app untouched — the panel still
// opens with `pane.split`.
function do_(args) {
  const r = spawnSync("herdr-app", ["do", ...args], { encoding: "utf8", windowsHide: true });
  return { ok: r.status === 0, out: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() };
}

/** A clone the app rejects (version drift, a broken older patch) must never stay:
 *  verify, and on failure rebuild from the shipped mod and re-patch once. */
function verifyTabs(home, live) {
  const dir = join(home, "mods", "tabs-herdgate");
  const main = join(dir, "main.js");
  if (!existsSync(main)) return false;
  if (live) {
    const r = spawnSync("herdr-app", ["check", dir], { encoding: "utf8", windowsHide: true });
    return r.status === 0 && !/failed|error/i.test(`${r.stdout}${r.stderr}`);
  }
  const r = spawnSync(process.execPath, ["--check", main], { encoding: "utf8", windowsHide: true });
  return r.status === 0;
}

function integrate(home) {
  const probe = spawnSync("herdr-app", ["status"], { encoding: "utf8", windowsHide: true });
  const live = probe.status === 0;
  // 1. clone the tabs mod and add our button. Live: the app's own command (it also
  // registers the clone). Offline: shipped mods are plain files — copy them; a
  // closed app reads the folder at start.
  let tabs = join(home, "mods", "tabs-herdgate", "main.js");
  if (existsSync(tabs) && !verifyTabs(home, live)) {
    console.log("herdgate: the existing tabs-herdgate does not load — rebuilding it from the shipped tabs mod");
    cpSync(join(home, "mods", "tabs"), join(home, "mods", "tabs-herdgate"), { recursive: true });
  }
  if (!existsSync(tabs)) {
    let ok = false;
    if (live) ok = do_(["mod.clone", JSON.stringify({ name: "tabs", as: "tabs-herdgate" })]).ok;
    if (!ok) cpSync(join(home, "mods", "tabs"), join(home, "mods", "tabs-herdgate"), { recursive: true });
    if (!existsSync(tabs)) return console.log("herdgate: could not clone the tabs mod — panel stays reachable via pane.split");
  }
  let src = readFileSync(tabs, "utf8");
  const anchor = `.when(enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))`;
  // The exact line we insert — the idempotency marker. (An earlier build checked
  // for a different .when(…) string and never matched, so every re-install added
  // one more button — this marker is the inserted text itself.)
  const inserted = `.child(panelButton("herdgate", "herdgate", "mods/herdgate/herdgate.svg"))`;
  const marker = 'panelButton("herdgate"';
  // Repair old duplicates first: drop every inserted line, re-add exactly one.
  const dupes = src.split("\n").filter((l) => l.trim().startsWith(inserted)).length;
  let dropped = false;
  if (dupes > 1 || (dupes === 1 && src.includes(anchor))) {
    if (dupes > 1) console.log(`herdgate: removing ${dupes - 1} duplicate button(s) from earlier installs`);
    src = src.split("\n").filter((l) => !l.trim().startsWith(inserted)).join("\n");
    dropped = true;
  }
  let changed = false;
  if (src.includes(anchor) && !src.includes(marker)) {
    // Unconditional .child — no shared("workspace.panels") gate, no new imports:
    // the button exists on every Herdr version (older apps may lack setShared).
    src = src.replace(anchor, `${anchor}\n      ${inserted}`);
    src = src.replace(
      `const enabled = shared("workspace.panels") ?? ["files", "changes"];`,
      `const enabled = shared("workspace.panels") ?? ["files", "changes", "herdgate"];`,
    );
    changed = true;
  } else if (!src.includes(marker)) {
    console.log("herdgate: tabs mod anchors not found (Herdr version drift?) — button not added, pane.split still works");
  }
  if (dropped || changed) writeFileSync(tabs, src);
  if (changed && !verifyTabs(home, live)) {
    console.log("herdgate: the patched tabs clone does not load — retrying from a fresh copy");
    cpSync(join(home, "mods", "tabs"), join(home, "mods", "tabs-herdgate"), { recursive: true });
    const fresh = readFileSync(tabs, "utf8");
    if (fresh.includes(anchor)) {
      writeFileSync(tabs, fresh.replace(anchor, `${anchor}\n      ${inserted}`));
    }
    if (!verifyTabs(home, live)) {
      console.log("herdgate: still no — restoring the shipped tabs mod untouched (button not added; pane.split still works)");
      cpSync(join(home, "mods", "tabs"), join(home, "mods", "tabs-herdgate"), { recursive: true });
    }
  }

  // 2. clone the main layout, seat herdgate in panel-body, point the tab bar at the clone.
  const layoutPath = join(home, "layouts", "herdgate-main.json");
  if (!existsSync(layoutPath)) {
    let ok = false;
    if (live) ok = do_(["layout.clone", JSON.stringify({ name: "main", as: "herdgate-main" })]).ok;
    if (!ok) cpSync(join(home, "layouts", "main.json"), layoutPath);
    if (!existsSync(layoutPath)) return console.log("herdgate: could not create the herdgate-main layout");
  }
  const tree = JSON.parse(readFileSync(layoutPath, "utf8"));
  const find = (n, id) => {
    if (!n || typeof n !== "object") return null;
    if (n.id === id) return n;
    for (const c of n.children ?? []) { const hit = find(c, id); if (hit) return hit; }
    return null;
  };
  const body = find(tree, "panel-body");
  if (body) {
    body.children ??= [];
    if (!body.children.some((c) => c.id === "herdgate"))
      body.children.push({ id: "herdgate", type: "block", content: { mod: "herdgate" } });
  }
  const tabsBlock = find(tree, "tabs");
  if (tabsBlock?.content?.mod === "tabs") tabsBlock.content.mod = "tabs-herdgate";
  if (live) {
    const set = do_(["layout.set", JSON.stringify({ layout: tree })]);
    if (!set.ok) return console.log(`herdgate: layout.set failed (${set.out.slice(0, 120)})`);
    do_(["layout.switch", JSON.stringify({ name: "herdgate-main" })]);
  } else {
    // App closed: the files are ours to write. Switch the layout and join the panel
    // list directly (the tab-bar clone re-checks at load, this just makes it immediate).
    writeFileSync(layoutPath, JSON.stringify(tree, null, 1) + "\n");
    const sharedPath = join(home, "shared.json");
    let sh = {};
    try { sh = JSON.parse(readFileSync(sharedPath, "utf8")); } catch { /* none yet */ }
    sh.layout = "herdgate-main";
    const panels = Array.isArray(sh["workspace.panels"]) ? sh["workspace.panels"] : ["files", "changes"];
    if (!panels.includes("herdgate")) panels.push("herdgate");
    sh["workspace.panels"] = panels;
    writeFileSync(sharedPath, JSON.stringify(sh, null, 2) + "\n");
  }
  console.log("herdgate: panel button added to the tab bar (layout herdgate-main) — press it any time;");
  console.log("           the shipped layout `main` stays untouched (layout.switch main goes back).");
}


export async function run() {
  setupHost();
  trySyncPiSkills();
  await trySyncAgentSkills();
}
