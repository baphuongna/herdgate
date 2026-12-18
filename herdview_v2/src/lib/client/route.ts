/*
 * Top-level routes in the hash (blueprint §13.3): `#/w`, `#/agents`, `#/machines`, `#/machines/<id>`,
 * `#/insights`, `#/catalog`, `#/search`. Back, refresh and a shared link land on the same view.
 *
 * The older deep links stay with back-layers.ts and are not routes here: `#pane=<key>` (opens a
 * pane in the Workbench) and `#settings/<section>` (the Settings layer over whatever view is open).
 * `parseRoute` returns null for those, so the caller keeps its current view under them.
 *
 * Pure and DOM-free so node:test covers it.
 */

export type RouteView = "workspaces" | "agents" | "machines" | "insights" | "catalog" | "search";

export type Route = {
  view: RouteView;
  /** Only for `machines`: the machine whose detail page is open */
  machineId?: string;
};

const SEGMENT: Record<string, RouteView> = { w: "workspaces", agents: "agents", "needs-you": "agents", machines: "machines", insights: "insights", activity: "insights", settings: "insights", catalog: "catalog", search: "search" };
const SLUG: Record<RouteView, string> = { workspaces: "w", agents: "agents", machines: "machines", insights: "insights", catalog: "catalog", search: "search" };

/** A machine id becomes one URL segment; anything outside this set is encoded. */
function decodeSegment(value: string): string | null {
  try {
    const decoded = decodeURIComponent(value).trim();
    return decoded.length > 0 && decoded.length <= 200 ? decoded : null;
  } catch {
    // A malformed escape (e.g. "%E0") is not a route, never an exception for the caller.
    return null;
  }
}

/** `#/agents` → { view: "agents" }. Null for an empty hash, a legacy deep link or anything unknown. */
export function parseRoute(hash: string): Route | null {
  const body = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!body.startsWith("/")) return null;
  const [head, id, ...rest] = body.slice(1).split("/");
  const view = head === undefined ? undefined : SEGMENT[head];
  if (view === undefined || rest.length > 0) return null;
  if (id === undefined || id === "") return { view };
  if (view !== "machines") return null;
  const machineId = decodeSegment(id);
  return machineId === null ? null : { view, machineId };
}

/** The canonical hash for a route; `parseRoute(formatRoute(r))` gives `r` back. */
export function formatRoute(route: Route): string {
  const base = `#/${SLUG[route.view]}`;
  return route.view === "machines" && route.machineId ? `${base}/${encodeURIComponent(route.machineId)}` : base;
}

/** True when two routes point at the same place (ignores a machine id outside `machines`). */
export function sameRoute(a: Route | null, b: Route | null): boolean {
  if (a === null || b === null) return a === b;
  return a.view === b.view && (a.view !== "machines" || (a.machineId ?? "") === (b.machineId ?? ""));
}
