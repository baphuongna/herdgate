// D7: `lib/client/route.ts` defines the views; `src/app/**/page.tsx` are written by hand beside it. This proves they agree:
// every page reaches a RouteView through parseRoute, every RouteView has a page.
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { formatRoute, parseRoute, type Route, type RouteView } from "../src/lib/client/route.ts";
import { pathOfHash, pathOfRoute, routeOfPagePath } from "../src/ui/route/route-path.ts";

const appDir = fileURLToPath(new URL("../src/app", import.meta.url));

/** Exhaustive by construction: adding a member to `RouteView` makes this object a type error until the test names it. */
const VIEWS: Record<RouteView, true> = { workspaces: true, agents: true, machines: true, insights: true, catalog: true, search: true };

/** The reference gallery (tickets 03 and 04), not product routes: no RouteView and no hash alias. */
const GALLERY_DIRS = new Set(["base", "design-system", "kit"]);

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (dir === appDir && GALLERY_DIRS.has(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pages(path);
    return name === "page.tsx" ? [relative(appDir, path)] : [];
  });
}

test("every page.tsx under src/app reaches a RouteView through parseRoute", () => {
  const unreachable = pages(appDir).filter((page) => routeOfPagePath(page) === null);
  assert.deepEqual(unreachable, [], "a page that no RouteView names is a route route.ts does not know");
});

test("every RouteView has a page, and the set of views reached equals the RouteView union", () => {
  const reached = new Set(pages(appDir).map((page) => routeOfPagePath(page)?.view));
  assert.deepEqual([...reached].sort(), Object.keys(VIEWS).sort());
});

test("the route tree is exactly /, /w, /agents, /needs-you, /machines, /machines/[id], /insights, /activity, /settings, /catalog, /search", () => {
  const paths = pages(appDir).map((page) => "/" + page.replaceAll("\\", "/").replace(/(^|\/)page\.tsx$/, "")).sort();
  assert.deepEqual(paths, ["/", "/activity", "/agents", "/catalog", "/insights", "/machines", "/machines/[id]", "/needs-you", "/search", "/settings", "/w"]);
});

test("parseRoute and formatRoute round-trip (route.ts is unchanged)", () => {
  const routes: Route[] = [
    { view: "workspaces" }, { view: "agents" }, { view: "machines" }, { view: "insights" }, { view: "catalog" }, { view: "search" },
    { view: "machines", machineId: "host-1" }, { view: "machines", machineId: "a b/c" },
  ];
  for (const route of routes) assert.deepEqual(parseRoute(formatRoute(route)), route);
});

test("a legacy view hash becomes its path; the id is encoded exactly as formatRoute encodes it", () => {
  assert.equal(pathOfHash("#/agents"), "/agents");
  assert.equal(pathOfHash("#/w"), "/w");
  assert.equal(pathOfHash("#/machines/host-1"), "/machines/host-1");
  assert.equal(pathOfHash("#/machines/a%20b"), "/machines/a%20b");
  assert.equal(pathOfRoute({ view: "machines", machineId: "a b/c" }), "/machines/a%20b%2Fc");
});

test("#pane= and #settings/ are handed on untouched: no path", () => {
  for (const hash of ["", "#", "#pane=hc:1", "#settings", "#settings/general", "#/nope", "#/agents/extra", "#/machines/%E0"]) {
    assert.equal(pathOfHash(hash), null, hash);
  }
});

test("[id] stands for any machine id", () => {
  assert.deepEqual(routeOfPagePath("machines/[id]/page.tsx"), { view: "machines", machineId: "x" });
  assert.deepEqual(routeOfPagePath("page.tsx"), { view: "workspaces" });
});
