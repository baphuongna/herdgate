// learn-orca-paseo-4 ticket 05 — the Quick row's React pieces with the app's own React (its development build) in
// a real Firefox, and no build of its own: the few sources the pieces import are transformed on the way to the
// browser. It proves what the quick-commands suite cannot: that one is a production build, where React never
// runs an effect twice.
// - useQuickCommand: under <StrictMode> (how Next mounts every page in development) a tap still runs. A run
//   waiting on machine A is stopped by a switch to machine B, nothing goes to A afterwards, the view starts
//   clean on B, and a tap there runs on B.
// - useMachineFlag: opened for A, it closes on the very render that shows B, so no frame shows it over B; a
//   render that shows A again leaves it open.
// Listed under the `web` lane only because the manifest needs a lane; it reads no build.
//   FIREFOX_BIN=... node test/ui/quick-hook-firefox.mjs (about ten seconds)
import assert from "node:assert/strict";
import { createRequire } from "node:module";
// Sources go to the browser as text, transformed on the way (see forBrowser below).
import { readFileSync } from "node:fs";
// Serves the page and its modules from the app's folder: nothing is built and nothing is written.
import { createServer } from "node:http";
import { firefox } from "./firefox.mjs";

// Paths below are relative to the app, the folder that holds package.json.
const APP = new URL("../..", import.meta.url);
// Next ships its TypeScript compiler as CommonJS; this is how Node loads one from here.
const require = createRequire(import.meta.url);
const swc = await require("next/dist/build/swc").loadBindings();
const read = (relative) => readFileSync(new URL(relative, APP), "utf8");
/** React's development build is the one that mounts twice under StrictMode; it ships as CommonJS. */
const CJS = {
  react: read("node_modules/react/cjs/react.development.js"),
  scheduler: read("node_modules/scheduler/cjs/scheduler.development.js"),
  "react-dom": read("node_modules/react-dom/cjs/react-dom.development.js"),
  "react-dom/client": read("node_modules/react-dom/cjs/react-dom-client.development.js"),
};
const forBrowser = (source, name) =>
  swc.transform(source, { jsc: { parser: { syntax: "typescript" }, target: "es2022" }, module: { type: "es6" }, sourceMaps: false, filename: name });

const PAGE = `
import { createElement, StrictMode, useEffect, useState } from "react";
import { createRoot } from "/shims/react-dom-client.mjs";
import { REAL_HOST } from "/src/lib/client/host-identity.ts";
import { useMachineFlag } from "/src/ui/quick/use-machine-flag.ts";
import { useQuickCommand } from "/src/ui/quick/use-quick-command.ts";
import { FakeHost, prompt, shell } from "/test/fixtures/quick-fake-host.ts";

const hosts = { strict: new FakeHost(), plain: new FakeHost() };
hosts.strict.id = "strict";
hosts.plain.id = "plain";
const a = new FakeHost();
const b = new FakeHost();
a.id = "a";
b.id = "b";
// What the composer hands the row: a handle whose machine is whichever is on screen.
const active = { current: a };
const facade = new Proxy({}, { get: (_target, property) => (property === REAL_HOST ? active.current : undefined) });
// A row belongs to one machine, by its hostId: the runner refuses another machine's row.
const on = (machine, row) => ({ ...row, hostId: machine.id });
const latest = {};
// What was committed for the flag, one entry per committed render (a render React throws away, as the one
// that adjusts state, reaches no effect).
const committed = [];
// The run's view per committed frame, to see the one frame between a machine switch and its effect.
const committedRun = [];
function Run({ name }) {
  const controls = useQuickCommand({ host: hosts[name], terminal: hosts[name].terminals[0], workspaceId: "w1" });
  latest[name] = controls;
  latest[name + "Row"] = on(hosts[name], shell);
  return null;
}
function Switched() {
  const controls = useQuickCommand({ host: facade, terminal: active.current.terminals[0], workspaceId: "w1" });
  const { busy, error } = controls;
  useEffect(() => { committedRun.push({ machine: active.current.id, busy, error }); });
  latest.switched = controls;
  latest.switchedRow = on(active.current, prompt);
  return null;
}
function Flag() {
  const machine = active.current.id;
  const flag = useMachineFlag(machine);
  const open = flag.open;
  useEffect(() => { committed.push({ machine, open }); });
  latest.flag = flag;
  return null;
}
function App() {
  const [, redraw] = useState(0);
  window.redraw = () => redraw((count) => count + 1);
  return createElement("div", null, createElement(Run, { name: "strict" }), createElement(Switched), createElement(Flag));
}
// StrictMode is the root's own child, as Next mounts every page in development (client/app-index.js, the element
// given to hydrateRoot). Measured on React 19.3.1: there and under a Fragment at that level an effect's setup,
// cleanup and setup run on mount; inside a function component they do not, and a suite built that way proves nothing.
createRoot(document.getElementById("strict")).render(createElement(StrictMode, null, createElement(App)));
createRoot(document.getElementById("plain")).render(createElement(Run, { name: "plain" }));
window.probe = { hosts, a, b, latest, committed, committedRun, switchTo: (host) => { active.current = host; window.redraw(); } };
`;
const LOADER = `
import { sources } from "/vendor.mjs";
const cache = new Map();
globalThis.process ??= { env: { NODE_ENV: "development" } };
export function load(name) {
  const hit = cache.get(name);
  if (hit) return hit.exports;
  const module = { exports: {} };
  cache.set(name, module);
  new Function("module", "exports", "require", sources[name])(module, module.exports, load);
  return module.exports;
}
`;
const SHIM_REACT = `
import { load } from "/cjs.mjs";
const React = load("react");
export const createElement = React.createElement, StrictMode = React.StrictMode;
export const useState = React.useState, useCallback = React.useCallback, useEffect = React.useEffect, useMemo = React.useMemo, useRef = React.useRef;
`;
const SHIM_DOM = `
import { load } from "/cjs.mjs";
export const createRoot = load("react-dom/client").createRoot;
`;
const DOCUMENT = `<!doctype html>
<html lang="en"><head><title>quick-hook</title><meta charset="utf-8">
<script type="importmap">{"imports":{"react":"/shims/react.mjs"}}</script></head>
<body><div id="strict"></div><div id="plain"></div><script type="module" src="/page.mjs"></script></body></html>`;

/** One way out: a status, a content type, a body. */
const reply = (res, status, type, body) => {
  res.writeHead(status, { "content-type": type });
  res.end(body);
};
const javascript = (res, body) => reply(res, 200, "text/javascript; charset=utf-8", body);
const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname === "/") {
    return reply(res, 200, "text/html; charset=utf-8", DOCUMENT);
  }
  if (pathname === "/page.mjs") return javascript(res, PAGE);
  if (pathname === "/cjs.mjs") return javascript(res, LOADER);
  if (pathname === "/shims/react.mjs") return javascript(res, SHIM_REACT);
  if (pathname === "/shims/react-dom-client.mjs") return javascript(res, SHIM_DOM);
  if (pathname === "/vendor.mjs") return javascript(res, `export const sources = ${JSON.stringify(CJS)};`);
  if (/^\/(src|test|scripts)\//.test(pathname)) {
    const name = pathname.slice(1);
    return forBrowser(read(name), name).then((out) => javascript(res, out.code), (error) => {
      reply(res, 500, "text/plain", String(error));
    });
  }
  reply(res, 404, "text/plain", "not found");
});
// Port 0 lets the system pick a free one, on this loopback address only.
await new Promise((up) => server.listen({ host: "127.0.0.1", port: 0 }, up));
const { port } = server.address();
const browser = await firefox();
let p = null;
let out = null;
try {
  p = await browser.page(`http://127.0.0.1:${port}/`, { width: 640, height: 480 }, { firstRun: true });
  await p.until(() => !!window.probe, "the hooks mounted", 15000);
  out = await p.eval(async () => {
    const { hosts, a, b, latest, committed, committedRun, switchTo } = window.probe;
    const tick = (ms) => new Promise((done) => setTimeout(done, ms));
    // Looks every 10 ms until a value is as wanted, for up to a bound, and hands back the value it last saw: one
    // never as wanted reaches the assertion, which says so by name. A page under load may commit a frame late; a
    // fixed wait would read the frame before it.
    const settle = async (read, wanted, bound = 2000) => {
      for (let waited = 0; ; waited += 10) {
        const value = read();
        if (wanted(value) || waited >= bound) return value;
        await tick(10);
      }
    };
    // For what must not happen: a while with nothing, longer than a look takes
    const quiet = () => tick(300);
    const out = {};
    for (const name of ["strict", "plain"]) {
      const controls = latest[name];
      const accepted = controls.run(latest[name + "Row"]);
      // seen going, then seen done: everything the run sent is in by then
      if (accepted) await settle(() => latest[name].busy, Boolean);
      await settle(() => latest[name].busy, (busy) => !busy);
      out[name] = { accepted, sent: hosts[name].sent.map((entry) => [entry.text, entry.options.submit]) };
    }
    out.started = latest.switched.run(latest.switchedRow);
    await settle(() => latest.switched.busy, Boolean);
    out.waitingOnA = { busy: latest.switched.busy, error: latest.switched.error };
    latest.flag.show();
    await settle(() => latest.flag.open, Boolean);
    out.flagOnA = latest.flag.open;
    const framesBefore = committedRun.length;
    window.redraw();
    await settle(() => committedRun.length, (count) => count > framesBefore);
    out.flagAfterRedraw = latest.flag.open;
    committed.length = 0;
    committedRun.length = 0;
    switchTo(b);
    await settle(() => committed.length, (count) => count >= 1);
    await tick(80); // the while a second frame would arrive in (there is none to arrive)
    out.flagOnB = { open: latest.flag.open, framesOpenOverB: committed.filter((frame) => frame.machine === "b" && frame.open).length, framesCommitted: committed.length };
    out.viewOnB = { busy: latest.switched.busy, error: latest.switched.error };
    out.firstRunFrameOnB = committedRun.find((frame) => frame.machine === "b") ?? null;
    a.ready("tui:p9", "pi");
    a.emit();
    await quiet();
    out.sentToA = a.sent.length;
    out.tapOnB = latest.switched.run(latest.switchedRow);
    if (out.tapOnB) await settle(() => latest.switched.busy, Boolean);
    await settle(() => b.creates.length, (count) => count >= 1);
    out.bOpens = b.creates.length;
    b.ready("tui:p9", "pi");
    b.emit();
    await settle(() => latest.switched.busy, (busy) => !busy);
    out.sentOnB = b.sent.map((entry) => [entry.key, entry.text]);
    return out;
  });
  assert.deepEqual(out.strict, { accepted: true, sent: [["npm test", true]] }, "under StrictMode a tap runs, once");
  assert.deepEqual(out.plain, { accepted: true, sent: [["npm test", true]] }, "without StrictMode a tap runs, once");
  assert.deepEqual(out.started, true, "a tap on machine A starts a run");
  assert.deepEqual(out.waitingOnA, { busy: true, error: null }, "the run waits on A");
  assert.deepEqual([out.flagOnA, out.flagAfterRedraw], [true, true], "the flag opens for A and stays open on a redraw");
  assert.deepEqual(out.flagOnB, { open: false, framesOpenOverB: 0, framesCommitted: 1 }, "the flag closes on the render that shows B: one frame committed for B, none with it open");
  assert.deepEqual(out.viewOnB, { busy: false, error: null }, "the view on B is clean");
  assert.deepEqual(out.firstRunFrameOnB, { machine: "b", busy: false, error: null }, "from its first committed frame on, the view on B is not A's");
  assert.equal(out.sentToA, 0, "nothing goes to A once the screen moved to B");
  assert.deepEqual([out.tapOnB, out.bOpens, out.sentOnB], [true, 1, [["tui:p9", "summarize the change"]]], "a tap on B runs on B, once");
  assert.deepEqual(p.err(), [], "no page errors");
  console.log(`quick-hook: ${JSON.stringify(out)}`);
  console.log("PASS quick-hook");
  await p.close();
} catch (error) {
  // what the page said when it failed, for the log
  console.log(`FAIL quick-hook: ${p ? JSON.stringify({ mounted: await p.eval(() => Boolean(window.probe)).catch(() => "gone"), errors: p.err(), reason: String(error?.message ?? error).slice(0, 300), out }) : "no page"}`);
  throw error;
} finally {
  await browser.close();
  server.close();
}
