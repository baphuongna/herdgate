// Vòng 4 (§13.3): một lần render tĩnh qua SSR của Vite cho rail Explorer và trang chi tiết máy,
// để bắt lỗi runtime (import, hook, i18n) mà không cần trình duyệt. Session ở trạng thái idle.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("..", import.meta.url));
let vite: ViteDevServer;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- modules loaded through Vite SSR are untyped here
let explorer: Record<string, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as above
let machines: Record<string, any>;
let dialogHost: Record<string, any>;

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
        { find: /^@confluence\//, replacement: `${appRoot}vendor/confluence/code/` },
        { find: /^@\//, replacement: `${appRoot}src/` },
      ],
    },
  });
  explorer = await vite.ssrLoadModule("/src/components/explorer/MachineExplorer.tsx");
  machines = await vite.ssrLoadModule("/src/components/MachinesView.tsx");
  dialogHost = await vite.ssrLoadModule("/src/components/DialogHost.tsx");
});

after(async () => {
  await vite?.close();
});

test("with no connection and no saved host the rail shows the empty state and the Add machine footer", () => {
  const html = renderToStaticMarkup(createElement(explorer.MachineExplorer, { waitingKeys: new Set(), onAddMachine: () => {} }));
  assert.match(html, /data-testid="x4-explorer"/);
  assert.match(html, /data-testid="x4-empty"/);
  assert.match(html, /data-testid="x4-add-machine"/);
  assert.doesNotMatch(html, /x4-add-machine"[^>]*disabled/);
});

test("without onAddMachine the footer button is disabled rather than a dead click", () => {
  const html = renderToStaticMarkup(createElement(explorer.MachineExplorer, { waitingKeys: new Set() }));
  assert.match(html, /<button[^>]*disabled=""[^>]*data-testid="x4-add-machine"/);
});

// The view's pairing entries open the one connection dialog (blueprint §14 A1), so it renders below the host.
const inHost = (props: Record<string, unknown>) => renderToStaticMarkup(createElement(dialogHost.DialogHostProvider,
  { host: dialogHost.createDialogHost() }, createElement(machines.MachinesView, props)));

test("MachinesView with an unknown machineId renders the detail page's not-found state and a back link", () => {
  const html = inHost({
    view: "machines", onSwitchView: () => {}, onOpenPane: () => {}, machineId: "host:missing", onBack: () => {},
  });
  assert.match(html, /data-testid="x4-detail"/);
  assert.match(html, /data-testid="x4-detail-missing"/);
  assert.match(html, /data-testid="x4-detail-back"/);
});

test("MachinesView without machineId keeps the list", () => {
  const html = inHost({
    view: "machines", onSwitchView: () => {}, onOpenPane: () => {}, onOpenMachine: () => {},
  });
  assert.match(html, /data-testid="s6-stat-connected"/);
  assert.doesNotMatch(html, /data-testid="x4-detail"/);
});
