import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

// The repo root: src/lib/protocol/* reaches ../../../../src/protocol/ (D6), outside the app.
const repoRoot = fileURLToPath(new URL("../", import.meta.url));

// Two static builds of the same pages: the Gateway's (O7, `HERDVIEW_V2_EXPORT`) and the npm package's
// (`HERDVIEW_V2_PACKAGE`), which `herdgate view` serves from an install with the bridge's own server and no `next`.
const exporting = process.env["HERDVIEW_V2_EXPORT"] === "1";
const packaging = process.env["HERDVIEW_V2_PACKAGE"] === "1";
const staticBuild = exporting || packaging;

const nextConfig: NextConfig = {
  ...(staticBuild ? { output: "export" as const, distDir: exporting ? "out-next" : "out-pkg" } : {}),
  // `*.live.ts` is a request-time route (the Catalog's vendor source, `force-dynamic`): the server build serves it, a
  // static build leaves it out, since `output: "export"` refuses a dynamic route and neither static host runs Next.
  pageExtensions: staticBuild ? ["tsx", "ts"] : ["tsx", "ts", "live.ts"],
  // The build version (v1: vite `define` __HV_VERSION__): inlined at build time, read by ticket 09's About.
  // `NEXT_PUBLIC_HV_GATEWAY` marks the Gateway build: it has no local bridge at `/ws`, so the page does not dial one
  // on its own (`fleet-boot.ts`).
  env: { NEXT_PUBLIC_HV_VERSION: process.env["HV_BUILD_VERSION"] ?? "0.0.1", NEXT_PUBLIC_HV_GATEWAY: exporting ? "1" : "" },
  // `/machines/<any id>` is served by the one prerendered `/machines/_` document (src/app/machines/[id]/page.tsx),
  // which reads the id from the URL: a refresh on a machine keeps its route and the page stays static (O9).
  // `output: "export"` has no rewrites: ticket 11 maps the same path in the Gateway's static handler.
  ...(staticBuild ? {} : { rewrites: async () => [{ source: "/machines/:id((?!_$)[^/]+)", destination: "/machines/_" }] }),
  turbopack: {
    root: repoRoot,
    // Tailwind 4 through @tailwindcss/turbopack, as TavrixUI's next.config.ts at PIN_SHA does it.
    rules: {
      "*.css": {
        condition: { not: { path: /\.module\.css$/ } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
