/*
 * Blueprint §14 A1 — DialogHost: Diagnostics, Connection and New terminal each exist once; a second
 * `open` replaces the first instead of stacking; the operator build has no connection dialog.
 * SSR, the kit-recipes way: the host is a plain store, the renderers are handed in, so the test
 * renders exactly what the provider would mount at each step.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("..", import.meta.url));
let vite: ViteDevServer;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the module is loaded through Vite SSR, untyped here
let mod: any;
before(async () => {
  vite = await createServer({ root: appRoot, configFile: false, plugins: [react()], logLevel: "error", server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true },
    resolve: { alias: [{ find: /^@confluence\//, replacement: `${appRoot}vendor/confluence/code/` }, { find: /^@\//, replacement: `${appRoot}src/` }] } });
  mod = await vite.ssrLoadModule("/src/components/DialogHost.tsx");
});
after(async () => { await vite?.close(); });
type GlobalDialog = any;

const renderers: { connection: (d: GlobalDialog, o: boolean) => ReactElement; diagnostics: (d: GlobalDialog, o: boolean) => ReactElement; newTerminal: (d: GlobalDialog, o: boolean) => ReactElement } = {
  connection: (dialog, open) => createElement("div", { "data-dialog": "connection", "data-open": String(open), "data-pair-first": String(dialog.pairFirst === true), role: "dialog" }),
  diagnostics: (_dialog, open) => createElement("div", { "data-dialog": "diagnostics", "data-open": String(open), role: "dialog" }),
  newTerminal: (dialog, open) => createElement("div", { "data-dialog": "newTerminal", "data-open": String(open), "data-kind": dialog.terminalKind?.kind ?? "", role: "dialog" }),
};
const render = (host: { snapshot(): unknown }, operator = false, onSwitchView?: (view: "workspaces" | "agents" | "machines" | "catalog") => void) =>
  renderToStaticMarkup(createElement(mod.DialogHostProvider, { host, renderers, swapMs: 0, operator, onSwitchView }, createElement("p", null, "screen")));
const mounted = (html: string) => [...html.matchAll(/data-dialog="([a-zA-Z]+)"/g)].map((m) => m[1]);
const tick = () => new Promise((done) => setTimeout(done, 5));

describe("DialogHost (blueprint §14 A1)", () => {
  test("nothing is open until a screen asks", () => {
    const host = mod.createDialogHost({ swapMs: 0 });
    assert.deepEqual(host.snapshot(), { current: null, pending: null });
    const html = render(host);
    assert.match(html, /<p>screen<\/p>/);
    assert.deepEqual(mounted(html), []);
  });

  test("the first open mounts its dialog; the same kind again keeps one", () => {
    const host = mod.createDialogHost({ swapMs: 0 });
    host.open({ kind: "diagnostics" });
    assert.deepEqual(mounted(render(host)), ["diagnostics"]);
    assert.match(render(host), /data-dialog="diagnostics" data-open="true"/);
    host.open({ kind: "diagnostics" });
    assert.deepEqual(host.snapshot(), { current: { kind: "diagnostics" }, pending: null }, "no swap for the same kind");
    assert.deepEqual(mounted(render(host)), ["diagnostics"]);
  });

  test("a second open while one is showing replaces it: the first closes, then only the latter renders", async () => {
    const host = mod.createDialogHost({ swapMs: 0 });
    host.open({ kind: "connection", pairFirst: true });
    assert.match(render(host), /data-dialog="connection" data-open="true" data-pair-first="true"/);
    host.open({ kind: "newTerminal", terminalKind: { kind: "tab" } as never });
    assert.deepEqual(host.snapshot(), { current: null, pending: { kind: "newTerminal", terminalKind: { kind: "tab" } } }, "the open one is closed and the new one waits for its exit");
    assert.deepEqual(mounted(render(host)), [], "never two at once: nothing is mounted between the two");
    await tick();
    assert.equal(host.snapshot().current?.kind, "newTerminal");
    assert.deepEqual(mounted(render(host)), ["newTerminal"], "only the latter renders");
    assert.equal((render(host).match(/role="dialog"/g) ?? []).length, 1, "one dialog in the DOM");
  });

  test("close empties the host; a third open during a swap wins over the waiting one", async () => {
    const host = mod.createDialogHost({ swapMs: 0 });
    host.open({ kind: "diagnostics" });
    host.open({ kind: "newTerminal" });
    host.open({ kind: "diagnostics" });
    assert.deepEqual(host.snapshot(), { current: null, pending: { kind: "diagnostics" } }, "the last ask replaces the pending one");
    await tick();
    assert.deepEqual(mounted(render(host)), ["diagnostics"]);
    host.close();
    assert.deepEqual(host.snapshot(), { current: null, pending: null });
    assert.deepEqual(mounted(render(host)), []);
  });

  test("subscribers hear every change", () => {
    const host = mod.createDialogHost({ swapMs: 0 });
    let heard = 0;
    const off = host.subscribe(() => { heard++; });
    host.open({ kind: "diagnostics" });
    host.close();
    off();
    host.open({ kind: "diagnostics" });
    assert.equal(heard, 2);
  });

  test("the operator build mounts no connection dialog", () => {
    const host = mod.createDialogHost({ swapMs: 0 });
    host.open({ kind: "connection" });
    assert.deepEqual(mounted(render(host, true)), [], "operator: the connection door is not a dialog");
    assert.deepEqual(mounted(render(host, false)), ["connection"], "the owner's build keeps it");
  });

  test("the host's open payload reaches its renderer", () => {
    const host = mod.createDialogHost({ swapMs: 0 });
    const dialog: GlobalDialog = { kind: "newTerminal", terminalKind: { kind: "space" } as never };
    host.open(dialog);
    assert.match(render(host), /data-dialog="newTerminal" data-open="true" data-kind="space"/);
  });
});
