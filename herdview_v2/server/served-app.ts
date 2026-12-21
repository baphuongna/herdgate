/*
 * What serves the pages — one choice, made by the bridge (server/main.ts) and the operator (server/operator-main.ts)
 * alike:
 *   HERDVIEW_V2_STATIC   a static build's directory (the npm package's herdview_v2/out-pkg/): the pages are served
 *                        from it by server/static-app.ts and next is not loaded. `herdgate view` sets it from an
 *                        install; an operator unit sets it to serve the same install.
 *   otherwise            Next's production build of a checkout (server/app-handler.ts): the checkout has a `next`.
 * One of the two is loaded, never both: the packaged build's server runs where there is no `next` to import.
 */
import type { App } from "./app-policy.ts";

export interface ServedApp {
  env: NodeJS.ProcessEnv;
  /** The herdview_v2/ of a checkout: where its Next build is read (`root` for `createApp`). */
  root: string;
  dev: boolean;
  hostname: string;
  port: number;
}

export async function serveApp({ env, root, dev, hostname, port }: ServedApp): Promise<App> {
  const staticDir = env["HERDVIEW_V2_STATIC"] ?? "";
  return staticDir
    ? (await import("./static-app.ts")).createStaticApp({ webRoot: staticDir })
    : await (await import("./app-handler.ts")).createApp({ dir: root, dev, hostname, port });
}
