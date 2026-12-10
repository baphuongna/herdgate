import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

// The repo root: src/lib/protocol/* reaches ../../../../src/protocol/ (D6), outside the app.
const repoRoot = fileURLToPath(new URL("../", import.meta.url));

const nextConfig: NextConfig = {
  // The Gateway build (O7) is a second, static build of the same pages.
  ...(process.env["HERDVIEW_V2_EXPORT"] === "1" ? { output: "export" as const, distDir: "out-next" } : {}),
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
