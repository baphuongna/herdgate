/*
 * The route adapter (D7, D8): `lib/client/route.ts` stays the one place a view is defined and still speaks in
 * hashes (`#/agents`). Next speaks in paths. This file is the whole translation, pure and DOM-free so node:test
 * covers it:
 *
 *   Route          →  path        (`pathOfRoute`)
 *   legacy hash    →  path        (`pathOfHash`: only `#/…` view links; `#pane=` and `#settings/` are handed on)
 *   page file path →  Route       (`routeOfPagePath`: what the route-coverage test uses)
 */
import { formatRoute, parseRoute, type Route } from "../../lib/client/route.ts";

/** `{ view: "machines", machineId: "a b" }` → `/machines/a%20b`. */
export function pathOfRoute(route: Route): string {
  // formatRoute is the canonical writer (`#/w`, `#/machines/<encoded id>`): the path is the same string without the `#`.
  return formatRoute(route).slice(1);
}

/**
 * `#/agents` → `/agents`. Null for an empty hash, `#pane=…`, `#settings/…` or anything that is not a view route:
 * those two layers stay in the hash, untouched (the pane is ticket 07's acceptance, Settings ticket 09's).
 */
export function pathOfHash(hash: string): string | null {
  const route = parseRoute(hash);
  return route === null ? null : pathOfRoute(route);
}

/**
 * The route a Next page file serves: `app/agents/page.tsx` → `/agents` → `#/agents` → parseRoute.
 * `[id]` stands for any machine id. `/` is the Workspaces alias of `/w` (the only two paths for one view).
 */
export function routeOfPagePath(pagePath: string): Route | null {
  const path = "/" + pagePath.replaceAll("\\", "/").replace(/(^|\/)page\.tsx$/, "").replace(/^\/+/, "");
  const concrete = path.replace(/\[[^\]/]+\]/g, "x");
  return parseRoute("#" + (concrete === "/" ? "/w" : concrete.replace(/\/$/, "")));
}
