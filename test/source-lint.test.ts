// Source lints: assertions on the text of this package's own code and pages, kept apart from the tests
// that drive behaviour. A lint is the right tool for two kinds of fact — a forbidden API that must not
// appear anywhere (innerHTML in the PWA, a raw `execFile("git"` in the publisher), and a property of
// code this suite cannot run (a Herdr mod's runtime, a browser page's DOM, a Windows installer). Where a
// behavioural test of the same fact exists, the textual one was deleted rather than moved here; where one
// could be written by calling a function, it was (plugin/agents/server/render.mjs, test/agents-pane-turn).
//
// The count of assertions on source text is measured by docs/specs/2026-12-20-architecture-review/
// evidence/test-on-source.mjs; this file is meant to be the only one it reports for src/ and plugin/.
// A new assertion here is a last resort: write the behaviour test first.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import test from "node:test";
import { execFile } from "node:child_process";
import { TEAM_COMMANDS } from "../plugin/agents/server/team-cli.mjs";

const root = join(import.meta.dirname, "..");
const WEB = new URL("../src/web/", import.meta.url).pathname;
const PLUGIN = new URL("../plugin/", import.meta.url).pathname;
const INDEX = join(PLUGIN, "server/index.mjs");
const MOD = new URL("../app-mod/herdgate/", import.meta.url).pathname;
const run = promisify(execFile);
const controlModule = "../plugin/agents/server/control.mjs";

/** The source with comments removed: prose about a rule is not a violation of it.
 *  Block comments are stripped only at line starts — a string may legally
 *  contain "image/*" (found live: the old rule swallowed half the file). */
function codeOnly(src: string): string {
  return src
    .replace(/(^|\n)[ \t]*\/\*[\s\S]*?\*\//g, "\n") // /* block */ at line start
    .replace(/(^|[^:])\/\/.*$/gm, "$1"); // // line (leaving "https://" intact)
}


// ────────────────────────────────── 1. src/web — the PWA ──────────────────────────────────
// The PWA is plain JavaScript for the browser. The root suite runs parts of it in a bare VM with a stub
// DOM (test/web-pwa3.test.ts, test/web-enrich.test.ts), which covers the units it can reach; the roster
// rows, the review chips, the pairing refusals and the push settings are rendered into a real DOM only
// a browser has. Until a browser harness drives them (a decision for the owner, ticket 10), what these
// lines say is checked on the text. The forbidden-API lines are lints by nature.

test("client: renders text only, and sends nothing but view", () => {
  const src = codeOnly(readFileSync(join(WEB, "app.js"), "utf8"));
  assert.ok(!src.includes("innerHTML"), "no innerHTML: every string from the wire is untrusted");
  assert.ok(!src.includes("insertAdjacentHTML"), "no HTML injection helpers");
  assert.ok(!src.includes("document.write"), "no document.write");

  // Every op this client may send, dot-names included — an explicit allowlist,
  // not a shape accident. tab.*/term.send/term.keys run only when the device
  // holds an act grant; the host refuses the rest.
  const ops = [...src.matchAll(/op:\s*"([a-z][a-z.]*)"/g)].map((m) => m[1]);
  // attachment.abort / attachment.chunk are the upload's block lane (gate-data-plane #03): a photo crosses in
  // 64 KiB blocks, and a cancelled or failed one is told to the host.
  const allowed = ["attachment.abort", "attachment.chunk", "receipt.ack", "receipt.get", "receipt.watch", "review.send", "tab.close", "tab.create", "term.list", "term.read", "term.send", "view", "worker.health", "worker.submit"];
  assert.deepEqual([...new Set(ops)].sort(), allowed, "the client sends exactly the allowlisted ops");
  // The typing lane and the phone-tab chips exist only behind the act check.
  assert.match(src, /state\.deviceScope === "act"/, "typing and tab creation are act-gated in the UI");
  assert.match(src, /hg-phone-tabs:/, "phone-opened tabs are tracked session-side");

  // The token goes to the cloud's WS endpoint only: no fetch/beacon to anywhere else.
  assert.ok(!/fetch\([^)]*token/i.test(src), "the token is never put in a URL");
  assert.ok(!src.includes("navigator.sendBeacon"), "no beacon exfiltration");
});
test("client: the roster shows the publisher build when the room reports it", () => {
  const src = codeOnly(readFileSync(join(WEB, "app.js"), "utf8"));
  // The devices block fetches /v1/devices (account lane, no new op); when the
  // gate answers with host info, one muted line names the running build.
  // Driven in a real browser by test/web-browser.test.ts (step 5): the line reads "publisher <version> · host connected".
  assert.match(src, /host\.version/, "the roster line renders host.version");
  assert.match(src, /v1\/devices/, "still the same roster fetch — no new wire surface");
});

test("client: the roster separates host-alive from device liveness", () => {
  const src = codeOnly(readFileSync(join(WEB, "app.js"), "utf8"));
  // Room rows name whose presence they report: the publisher's, not a bare
  // "online" an operator can read as "the machine is connected" (2026-11-23:
  // 0/6 live was read as "laptop disconnected" while the publisher was up).
  // The rows, the publisher line and "last seen" are read from a real browser in test/web-browser.test.ts (steps 2 and 5).
  assert.match(src, /host online/, "room rows say 'host online'");
  // The devices block shows the host's own aliveness where the owner looks.
  assert.match(src, /host\.connected/, "the roster line renders host.connected");
  // Device liveness names its leg(s): web and ssh are different lanes, and an
  // ssh-only device (the machine lane) is live too.
  assert.match(src, /d\.legs/, "device lines render the legs they are live on");
});

test("client: a device that was just here says so — lastSeen names the leg and the age", () => {
  const src = codeOnly(readFileSync(join(WEB, "app.js"), "utf8"));
  // The mobile native app authenticates in 1–2s bursts every ~17s: `connected`
  // sampled at a random moment misses it (caught live 2026-11-23 — the roster
  // read `offline, legs []` while the owner was inside the app). Between
  // bursts the row must say when the device was last seen, not bare silence.
  assert.match(src, /d\.lastSeen/, "device rows read d.lastSeen");
  assert.match(src, /lastSeen\.at/, "the age renders from lastSeen.at");
  assert.match(src, /last seen /, "the wording says what it is");
});

test("client: review.send closes the loop — the phone learns when the agent is done", () => {
  const src = codeOnly(readFileSync(join(WEB, "app.js"), "utf8"));
  // The reply handler subscribes the review job like a typed one.
  assert.match(src, /payload\.op === "review\.sent"[\s\S]{0,900}receipt\.watch/, "review.sent registers a receipt.watch");
  assert.match(src, /r\.linkedJob = \{ id: payload\.id, status: "queued" \}/, "the Review tab links to its job");
  assert.match(src, /linked\.id === id && fields\.status/, "workerJobTouched mirrors the status into the Review tab");
  // The chip renders the lifecycle, not a static "sent".
  assert.match(src, /agent đang xử lý/, "a pending chip names the wait");
  assert.match(src, /agent đã xử lý/, "a done chip names the outcome");
});

test("client: handles the refusal paths honestly", () => {
  const src = readFileSync(join(WEB, "app.js"), "utf8");
  // Each of the three is driven in a real browser by test/web-browser.test.ts (steps 1, 7 and 10).
  assert.match(src, /4001/, "a refused token signs the device out instead of retrying");
  assert.match(src, /pair\.denied/, "a denied pair is shown, not swallowed");
  assert.match(src, /host offline|host is not connected/, "an offline host is stated plainly");
});

test("uplift: notifications are asked for on a tap, and used only once granted", () => {
  // 2026-11-25: a week in production, 0 of 13 devices subscribed — the app subscribed without
  // ever asking, the browser refused, and the catch swallowed it.
  const html = readFileSync(join(WEB, "index.html"), "utf8");
  const src = codeOnly(readFileSync(join(WEB, "app.js"), "utf8"));
  assert.match(html, /<p[^>]*id="push-status"[^>]*role="status"/, "Settings states where notifications stand");
  assert.match(html, /<button[^>]*id="push-enable"[^>]*hidden/, "and offers the one tap, hidden until it can work");
  assert.match(src, /\$\("push-enable"\)\.addEventListener\("click", \(\) => \{ void enablePush\(\); \}\);/, "the tap is wired");
  const enable = src.slice(src.indexOf("async function enablePush()"), src.indexOf("async function enablePush()") + 420);
  // The tap itself is driven with a real pointer in test/web-browser.test.ts (step 6); the grant needs a browser that answers.
  assert.match(enable, /await Notification\.requestPermission\(\)/, "the tap asks the browser");
  assert.match(enable, /if \(answer === "granted"\) await subscribePush\(\);/, "and subscribes only on a yes");
  const subscribe = src.slice(src.indexOf("async function subscribePush()"), src.indexOf("function renderPushStatus()"));
  const guard = subscribe.indexOf('if (pushSupport() !== "granted") return;');
  assert.ok(guard > 0, "the automatic calls (after pairing, on open) no longer subscribe against a refusal");
  assert.ok(guard < subscribe.indexOf("pushManager.subscribe"), "the guard stands before the subscribe");
  assert.ok(!src.includes("innerHTML"), "still text only");
});

// ── the PWA asset contract (marker test, web-pwa2 style) ──

test('web assets: the 📎 composer exists and talks attachment.upload', () => {
  const src = readFileSync(join(root, 'src/web/app.js'), 'utf8');
  for (const marker of ['attachment.upload', 'attachment.uploaded', '📎', 'image/*', 'Please open and inspect this image']) {
    assert.ok(src.includes(marker), `app.js must contain ${marker}`);
  }
  // gate-data-plane #08: the 📎 is offered to an act device only (the host refuses a read one with the
  // message the clip's own tooltip explains), and the refusals reach the composer as they arrive.
  assert.match(src, /function syncAttachScope\(\) \{[\s\S]*?state\.deviceScope === "act"[\s\S]*?clip\.hidden = !may/, 'the clip is hidden for a read device');
  assert.ok(src.includes('cần quyền act'), 'the tooltip says why');
  const css = readFileSync(join(root, 'src/web/app.css'), 'utf8');
  assert.ok(css.includes('.toast'), 'app.css styles the refusal toast');
});

test('web assets: pwa2 markers in app.js', () => {
  const src = readFileSync(join(root, 'src/web/app.js'), 'utf8');
  for (const marker of ['◉', '◐', '●', '✓', 'usage.rollup', 'diff.get', '#pair=']) {
    assert.ok(src.includes(marker), `app.js must contain ${marker}`);
  }
});

test("web assets: pwa3 markers — chat fold, subagent card, goto line, generation, fresh, stale banner", () => {
  const js = readFileSync(join(root, "src/web/app.js"), "utf8");
  const css = readFileSync(join(root, "src/web/app.css"), "utf8");
  const jsMarkers = [
    "tool-run",        // chat: the folded one-liner under a thread
    "fold",            // chat: the fold element itself
    "subagent",        // chat: Delegation cards for background spawns
    "spawn:",          // chat: the principal shape that becomes a card
    "parseLineSuffix", // diff: the path:line / #Lline parser (filev open_target)
    "#L",              // diff: the #L42 spelling
    "flash",           // diff: the 3s reveal highlight
    "newGeneration",   // fetch discipline: uuid per view-mount
    "generationCurrent", // fetch discipline: the stale-answer guard
    "fresh",           // fetch discipline: reads that must postdate writes
    "fetch-timeout",   // fetch discipline: the transport fault class
    "chatError",       // stale-fallback: the banner state
    "giữ dữ liệu gần nhất", // stale-fallback: snapshots are kept, never blanked
    "usage.rollup",    // still the host op behind the chat (pwa2 marker)
  ];
  for (const marker of jsMarkers) {
    assert.ok(js.includes(marker), `app.js must contain ${marker}`);
  }
  const cssMarkers = [".thread", ".msg.user", ".msg.assistant", ".fold", ".subagent", ".spawn-thread", ".pathline", ".flash"];
  for (const marker of cssMarkers) {
    assert.ok(css.includes(marker), `app.css must contain ${marker}`);
  }
});

test("web lint: w4 enrich — the op the PWA asks for, its loading line, the panel's styles", () => {
  const js = readFileSync(join(root, "src/web/app.js"), "utf8");
  const css = readFileSync(join(root, "src/web/app.css"), "utf8");
  for (const marker of [
    "receipt.enrich",         // the op this surface asks for
    "đang tải chi tiết phiên", // loading line (a spinner of words)
  ]) {
    assert.ok(js.includes(marker), `app.js must contain ${marker}`);
  }
  assert.ok(css.includes(".receipt-detail"), "app.css must style .receipt-detail"); // the element itself is driven in the fence test below
  assert.ok(css.includes("grid-template-columns: max-content 1fr"), "the panel is a two-column grid: label left, value right");
});

// ───────────────────────── 2. app-mod/herdgate — a Herdr mod's runtime ─────────────────────────
// A mod runs inside Herdr; nothing here loads it. Its imports, its lack of Node globals, where it writes
// the token and how it calls the shell are read from main.js.
const source = readFileSync(join(MOD, "main.js"), "utf8");

test("main.js: uses only documented mod surfaces", () => {
  // Imports must come from the three modules Herdr provides.
  const imports = [...source.matchAll(/import \{([^}]+)\} from "([^"]+)"/g)].map((m) => ({
    names: m[1].split(",").map((s) => s.trim()).filter(Boolean),
    from: m[2],
  }));
  for (const i of imports) {
    assert.ok(["gpui-kit", "gpui-base", "herdr"].includes(i.from), `unexpected import from "${i.from}"`);
  }
  const fromHerdr = imports.find((i) => i.from === "herdr")?.names ?? [];
  for (const name of fromHerdr) {
    assert.ok(
      ["exec", "appHome", "readTextFile", "notify", "theme", "props", "closeOverlay", "run", "shared", "setShared", "window"].includes(name),
      `"${name}" is not a documented export of the herdr module`,
    );
  }

  // The runtime has no Node globals: a mod that reaches for them dies at load.
  for (const banned of ["process.", "require(", "setTimeout(", "__dirname"]) {
    assert.ok(!source.includes(banned), `"${banned}" does not exist in the mod runtime`);
  }
  // Timers must come from the app's clock, never a global.
  assert.match(source, /cx\.timer\.(after|every)\(/);

  // Secrets are written 0600 through sh; writeTextFile cannot set a mode.
  assert.match(source, /umask 077/);
  // Nothing is interpolated into a shell script: argv is passed positionally.
  assert.ok(!/exec\("sh", \["-c", `/.test(source), "no template-built shell scripts");
});

test("main.js: the token never leaves the config dir, and never in the plugin root", () => {
  assert.match(source, /config\/herdgate\.env/, "the token goes to the plugin config dir");
  assert.match(source, /HERDGATE_ROOM_TOKEN=/, "written in the format the publisher reads");
  assert.ok(!source.includes("localStorage.setItem"), "the token is not kept in localStorage");
});

// ───────────────────────── 3. plugin — the publisher's source ─────────────────────────

test("plugin lint: no hard-coded version in the publisher hello (the hello itself is driven in test/plugin.test.ts)", () => {
  assert.ok(!readFileSync(INDEX, "utf8").includes('version: "0.9.38"'), "no hard-coded version in the publisher hello");
});

test("plugin lint: attachment.list caps its reply — the cap constant and the slice (the op layer needs a device channel; listAttachments itself is driven in test/plugin.test.ts)", () => {
  const src = readFileSync(INDEX, "utf8");
  assert.match(src, /MAX_ATTACHMENTS\b/, "the cap constant exists");
  assert.match(src, /all\.slice\(0, MAX_ATTACHMENTS\)/, "attachment.list slices when over the cap");
});

// Source tripwire: the tick and the single-flight snapshot must both be guarded — one bare `await publish()`
// is exactly how 85 minutes of silence happened. withTimeout itself is driven in test/plugin.test.ts.
test("plugin lint: the tick's publish and the shared snapshot are both wrapped in withTimeout", () => {
  const src = readFileSync(INDEX, "utf8");
  assert.match(src, /withTimeout\(publish\(wsRef\)/, "the tick's publish is guarded");
  assert.match(src, /withTimeout\(snapshotPayload\(\)/, "the shared snapshot is guarded");
});


test('git lint: pipeline and publisher go through the hardened reader', async () => {
  for (const file of ['plugin/server/git-safe.mjs', 'plugin/server/index.mjs', 'experiments/pi-spawn/pipeline.mjs']) {
    await run(process.execPath, ['--check', join(root, file)]);
  }
  const pipeline = readFileSync(join(root, 'experiments/pi-spawn/pipeline.mjs'), 'utf8');
  assert.ok(pipeline.includes("gitRead(['-C', worktree, 'diff', '--stat'])"), 'the reviewer diff read goes through gitRead');
  assert.ok(pipeline.includes('env: scrubEnv()'), 'git writes run with the scrubbed env');
  const index = readFileSync(join(root, 'plugin/server/index.mjs'), 'utf8');
  assert.ok(index.includes('gitRead(["show", "--no-color", "--stat", "--patch", ref]'), 'diff.get reads through gitRead');
  assert.ok(!index.includes('execFile("git"'), 'no raw git execFile call remains in the publisher');
});

// ───────────────────────── 4. two copies that must not drift ─────────────────────────
// The PWA carries its own copy of the end-to-end crypto module (a browser classic script, no imports);
// the only fact to check is that the two agree byte for byte.

const PLUGIN_E2E = new URL("../plugin/server/e2e.mjs", import.meta.url).pathname;
const WEB_E2E = new URL("../src/web/e2e.js", import.meta.url).pathname;

const stripHeader = (s: string): string => s.slice(s.indexOf("*/") + 2);

test("e2e: the PWA copy of the crypto module is byte-identical to the plugin's", () => {
  const a = readFileSync(PLUGIN_E2E, "utf8");
  const b = readFileSync(WEB_E2E, "utf8");
  assert.equal(stripHeader(a), stripHeader(b), "plugin/server/e2e.mjs and src/web/e2e.js drifted");
});

// ───────────────────────── 5. plugin/agents — the dispatch lists and control.mjs ─────────────────────────
// index.mjs's allow-list is the public CLI surface; the renderer's `case "…":` labels (render.mjs) are the
// commands it can print. The two agree or a command is unreachable — read, because both are literals.

// The public CLI dispatch in `server/index.mjs` has an allow-list (`agentCommands`); a `case` added to
// `delegate.mjs` but not to that list is unreachable from `herdgate agents <cmd>` — the CLI `review` of
// O9-2 shipped that way and only a run against the real plugin showed it ("The dashboard opens from a
// Herdgate Agents keybinding…"). Every case label of the delegate's switch must be a public command.
test("CLI lint: every command the renderer has a case for is a public agent command in index.mjs", () => {
  const root = join(import.meta.dirname, "..");
  const index = readFileSync(join(root, "plugin/agents/server/index.mjs"), "utf8");
  const delegate = readFileSync(join(root, "plugin/agents/server/render.mjs"), "utf8");
  const listed = new Set([...index.match(/const agentCommands = new Set\(\[([^\]]*)\]\)/)![1].matchAll(/"([a-z-]+)"/g)].map((m) => m[1]));
  const cases = new Set([...delegate.matchAll(/^\s+case "([a-z-]+)":/gm)].map((m) => m[1]));
  assert.ok(cases.size >= 10, `parse found only ${cases.size} cases`);
  assert.deepEqual([...cases].filter((name) => !listed.has(name)), [], "renderer cases missing from index.mjs agentCommands");
});

test("approver CLI lint: index.mjs lists every team command (the commands themselves are driven in test/agents-team-approver.test.ts)", () => {
  const indexText = readFileSync(join(root, "plugin/agents/server/index.mjs"), "utf8");
  for (const cmd of TEAM_COMMANDS) assert.match(indexText, new RegExp(`"${cmd}"`), `index.mjs agentCommands must include ${cmd}`);
});


test("CLI lint: the dispatch knows nothing about milestones — the index is an adapter call, not a herdgate agents subcommand", () => {
  const root = join(import.meta.dirname, "..");
  const index = readFileSync(join(root, "plugin/agents/server/index.mjs"), "utf8");
  assert.equal(/milestone/i.test(index), false, "the plugin's CLI surface is unchanged by O9-5");
});

test("control.mjs lint: every place that sets the code sets the reason, and every place that clears the code clears the reason", async () => {
  // The pair is written and cleared together or it drifts: a worker that failed once and was then
  // launched cleanly would keep showing a `why:` for an error that is over. `control.mjs` ships no
  // declaration file, so the sites are read, not driven: a successful re-dispatch needs a whole
  // Herdr (the CLI fixture), which this file does not build.
  const source = readFileSync(new URL(controlModule, import.meta.url), "utf8");
  const sets = source.split("worker.errorDetail = errorDetailOf(error)").length - 1;
  assert.equal(sets, 2, "the two places that assign `worker.error` (the prompt, the launch) carry their reason");
  assert.equal(source.split("error: diagnostic(error), errorDetail: errorDetailOf(error)").length - 1, 1,
    "and `retire` carries it on the worker it returns");
  assert.equal(source.split("worker.error = diagnostic(error)").length - 1, 2, "two assignments, two reasons: the counts move together");
  assert.ok(source.includes("error: undefined, errorStage: undefined, errorDetail: undefined"),
    "a dispatch that goes out clears the code and the reason together");
  assert.ok(source.includes('for (const field of ["error", "errorDetail", "errorStage", "cleanup"]) delete worker[field]'),
    "a fresh launch clears them too");
  assert.ok(source.includes("delete worker.errorDetail"), "and an observation that sees the prompt land does the same");
});

