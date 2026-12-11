// Matrix rows `s8-shell` (service worker half) and the update bug (ticket 11): a real worker in Firefox against the real
// build, behind a small proxy that can serve a "next deploy" (a changed /sw.js and /shell.json) on command.
//   FIREFOX_BIN=... node test/ui/sw-firefox.mjs
// Checks, in order:
//   1. the worker installs, controls the page after a reload, and caches the shell under herdview-shell-<version>;
//   2. client-side navigation / -> /agents -> /machines -> /agents puts NO RSC payload (text/x-component, ?_rsc=) in any
//      herdview-shell-* cache;
//   3. THE UPDATE BUG: a tab open before the deploy gets the new worker without anyone pressing a button — the old cache is
//      swept, the new one exists — and the page reloads onto it at the next safe moment (a route change). The old wire
//      (waiting worker only skipped by a button) fails this step: the old cache is still there and the page never reloads;
//   4. offline: with the server gone, /agents and /machines/<id> still open and read (shots in tickets/11-shots/).
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { connect } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { startApp } from "../helpers.ts";

const app = await startApp({ fixture: "fake", seed: (hc) => { hc.rpcResult = { terminals: [{ address: "t1" }] }; } });
const upstream = new URL(app.url);
let deployed = false;
let deployVersion = "next-deploy-0001";

/** The proxy: everything goes to the app; after `deployed`, /sw.js and /shell.json are the "next deploy". */
const proxy = createServer((req, res) => {
  const path = (req.url ?? "/").split("?")[0];
  const forward = request({ host: upstream.hostname, port: upstream.port, path: req.url, method: req.method, headers: req.headers }, (answer) => {
    if (!deployed || (path !== "/sw.js" && path !== "/shell.json")) { res.writeHead(answer.statusCode ?? 502, answer.headers); answer.pipe(res); return; }
    const chunks = [];
    answer.on("data", (chunk) => chunks.push(chunk));
    answer.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      const body = path === "/sw.js" ? `${text}\n// ${deployVersion}\n` : JSON.stringify({ ...JSON.parse(text), version: deployVersion });
      const headers = { ...answer.headers, "content-length": Buffer.byteLength(body) };
      delete headers["content-encoding"];
      res.writeHead(answer.statusCode ?? 200, headers);
      res.end(body);
    });
  });
  forward.on("error", () => { res.writeHead(502); res.end(); });
  req.pipe(forward);
});
proxy.on("upgrade", (req, socket, head) => {
  const back = connect(Number(upstream.port), upstream.hostname, () => {
    back.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n")}\r\n\r\n`);
    if (head.length) back.write(head);
    socket.pipe(back).pipe(socket);
  });
  back.on("error", () => socket.destroy());
  socket.on("error", () => back.destroy());
});
await new Promise((ok) => proxy.listen(0, "127.0.0.1", ok));
const origin = `http://127.0.0.1:${proxy.address().port}`;

const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/11-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const browser = await firefox();
let failures = 0;
const step = async (name, fn) => {
  try { await fn(); console.log(`ok   ${name}`); } catch (error) { failures += 1; console.log(`FAIL ${name}\n     ${error.message.split("\n")[0]}`); }
};
const cacheNames = (page) => page.eval(() => caches.keys());
const navLink = (page, path) => page.eval((p) => document.querySelector(`[data-testid="shell-nav-link"][href="${p}"]`).click(), path);
try {
  let page = await browser.page(`${origin}/agents`, { width: 1440, height: 900 }, { firstRun: true });

  await step("the worker installs, takes control after a reload, and fills herdview-shell-<version>", async () => {
    await page.until(() => navigator.serviceWorker?.controller !== undefined || true, "api", 2000);
    await page.eval(async () => { await navigator.serviceWorker.ready; });
    await page.until(async () => (await caches.keys()).some((name) => name.startsWith("herdview-shell-")), "shell cache created", 20000);
    await page.navigate(`${origin}/agents`);
    await page.until(() => !!navigator.serviceWorker.controller, "controlled by the worker", 15000);
    const names = await cacheNames(page);
    assert.equal(names.filter((name) => name.startsWith("herdview-shell-")).length, 1, `one shell cache (${names})`);
  });

  await step("client-side navigation caches no RSC payload and the cache only holds shell files", async () => {
    await page.until(() => !!document.querySelector('[data-testid="shell-nav-link"]'), "bar", 15000);
    for (const path of ["/", "/agents", "/machines", "/agents"]) {
      if (path === "/") continue;
      await navLink(page, path);
      await page.until((p) => location.pathname.replace(/\/$/, "") === p, `at ${path}`, 8000, path);
      await delay(500);
    }
    const bad = await page.eval(async () => {
      const found = [];
      for (const name of (await caches.keys()).filter((n) => n.startsWith("herdview-shell-"))) {
        const cache = await caches.open(name);
        for (const req of await cache.keys()) {
          const res = await cache.match(req);
          const type = res?.headers.get("content-type") ?? "";
          if (/_rsc=/.test(req.url) || /x-component/.test(type)) found.push(`${req.url} ${type}`);
        }
      }
      return found;
    });
    assert.deepEqual(bad, [], "an RSC payload was cached");
  });

  await step("THE UPDATE BUG: a tab open before the deploy gets the new worker with no button, and reloads onto it", async () => {
    const before = await cacheNames(page);
    await page.eval(() => { window.__alive = true; });
    deployed = true;
    await page.eval(async () => { const reg = await navigator.serviceWorker.getRegistration(); await reg.update(); });
    // No press anywhere: the old cache is swept and the new one exists.
    await page.until(async () => { const names = await caches.keys(); return names.includes("herdview-shell-next-deploy-0001") && !names.some((n) => n.startsWith("herdview-shell-") && n !== "herdview-shell-next-deploy-0001"); }, `new worker active and old cache swept (was ${before})`, 20000);
    // The page keeps running until a safe moment: a route change is one, and it reloads onto the new worker.
    await navLink(page, "/machines");
    await page.until(() => window.__alive !== true, "the page reloaded by itself at the route change", 20000);
    await page.until(() => !!document.querySelector('[data-testid="shell-nav"]'), "shell back after reload", 20000);
    assert.ok(await page.eval(() => !!navigator.serviceWorker.controller), "still controlled");
  });

  const swapped = (version) => page.until(async (v) => { const names = await caches.keys(); return names.includes(`herdview-shell-${v}`) && !names.some((n) => n.startsWith("herdview-shell-") && n !== `herdview-shell-${v}`); }, `shell ${version} active, older caches swept`, 20000, version);
  const checkNow = () => page.eval(async () => { const reg = await navigator.serviceWorker.getRegistration(); await reg.update(); });
  const openMenu = async () => { await page.eval(() => document.querySelector('[data-testid="shell-menu-open"]').click()); await page.until(() => !!document.querySelector('[data-testid="shell-menu"]'), "menu", 5000); };
  await page.close();

  await step("UPDATE PROOF 2: a tab opened AFTER the deploy picks up the waiting worker with no press and no manual check", async () => {
    deployVersion = "next-deploy-0002";
    deployed = true;
    page = await browser.page(`${origin}/agents`, { width: 1440, height: 900 });
    await page.until(() => !!document.querySelector('[data-testid="shell-nav"]'), "old shell rendered", 20000);
    await page.eval(() => { window.__alive = true; });
    await swapped("next-deploy-0002");
    await navLink(page, "/machines");
    await page.until(() => window.__alive !== true, "reloaded at the route change", 20000);
    await page.until(() => !!document.querySelector('[data-testid="shell-nav"]'), "shell back", 20000);
  });

  await step("an unsent draft survives the update: the reload waits, the draft is still there", async () => {
    deployVersion = "next-deploy-0003";
    await page.eval(() => {
      const area = document.createElement("textarea");
      area.setAttribute("data-testid", "workbench-composer-draft");
      area.value = "words nobody has sent";
      document.body.appendChild(area);
      window.__alive = true;
    });
    await checkNow();
    await swapped("next-deploy-0003");
    await navLink(page, "/agents");
    await delay(2500);
    assert.ok(await page.eval(() => window.__alive === true), "the page did not reload over a draft");
    assert.equal(await page.eval(() => document.querySelector('[data-testid="workbench-composer-draft"]').value), "words nobody has sent");
    await openMenu();
    assert.ok(await page.eval(() => !!document.querySelector('[data-testid="shell-update"]')), "the menu offers the update");
    writeFileSync(new URL("update-waiting-draft.png", SHOTS), await page.screenshot());
    await page.key("");
    await page.until(() => !document.querySelector('[data-testid="shell-menu"]'), "menu closed", 5000);
    await page.eval(() => { document.querySelector('[data-testid="workbench-composer-draft"]').value = ""; });
    await navLink(page, "/machines");
    await page.until(() => window.__alive !== true, "reloaded once the draft was gone", 20000);
    await page.until(() => !!document.querySelector('[data-testid="shell-nav"]'), "shell back", 20000);
  });

  await step("the update button takes the new shell at once when one is present", async () => {
    deployVersion = "next-deploy-0004";
    await page.eval(() => { window.__alive = true; });
    await checkNow();
    await swapped("next-deploy-0004");
    await page.until(async () => { await document.querySelector('[data-testid="shell-menu-open"]').click(); return !!document.querySelector('[data-testid="shell-update-now"]'); }, "update button in the menu", 10000);
    await page.eval(() => document.querySelector('[data-testid="shell-update-now"]').click());
    await page.until(() => window.__alive !== true, "reloaded by the button", 20000);
    await page.until(() => !!document.querySelector('[data-testid="shell-nav"]'), "shell back", 20000);
  });

  await step("offline: /agents and /machines/<id> open and read with the server gone", async () => {
    await page.navigate(`${origin}/agents`);
    await page.until(() => !!document.querySelector('[data-testid="shell-nav"]'), "warm", 15000);
    await delay(800);
    proxy.close();
    proxy.closeAllConnections?.();
    await app.close?.();
    assert.ok(await page.eval(() => !!navigator.serviceWorker.controller), "the page is controlled by the worker");
    // The page itself is navigated with `location`, not BiDi `navigate(wait: "complete")`: that command never settles for a
    // same-URL load answered by a worker in Firefox, though the page is up in well under a second (measured). A marker on
    // the old document proves the new one really replaced it, so the text check below cannot pass on the old page.
    const goOffline = async (to, ready, what) => {
      await page.eval(() => { window.__old = true; });
      await page.eval((target) => { location.href = target; }, to);
      await page.until(() => window.__old !== true && document.readyState === "complete", `${what}: the new document replaced the old`, 20000);
      await page.until(ready, what, 20000);
    };
    await goOffline(`${origin}/agents`, () => /Agents/.test(document.body.innerText), "agents readable offline");
    writeFileSync(new URL("offline-agents.png", SHOTS), await page.screenshot());
    await goOffline(`${origin}/machines/some-host`, () => document.body.innerText.trim().length > 20, "machine page readable offline");
    writeFileSync(new URL("offline-machine.png", SHOTS), await page.screenshot());
    const text = await page.eval(() => document.body.innerText);
    assert.doesNotMatch(text, /This site can.t be reached|Unable to connect|Problem loading page/i, "the browser's own error page");
  });
} catch (error) {
  failures += 1;
  console.log(`FAIL ${error.stack}`);
} finally {
  await browser.close();
  try { proxy.close(); } catch { /* already closed */ }
  await app.close?.().catch(() => {});
}
process.exit(failures ? 1 : 0);
