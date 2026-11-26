import { createHash } from "node:crypto";

/**
 * Vite names every file under assets/ after its
 * contents, so two builds that serve the same files share it and any changed file moves it.
 *
 * `workerSource`, when given, is the service worker's own bytes as served (public/sw.js after the build's rewrites,
 * its stamped lines left as the source holds them): a worker-only change moves the id too, so a page of the new build
 * never vouches for a worker of the old one (Herdgate's fork build, scripts/fork-build.ts; the app build passes nothing).
 */
export function buildId(fileNames: Iterable<string>, workerSource?: string): string {
  const hash = createHash("sha256");
  for (const name of [...fileNames].filter((name) => name.startsWith("assets/")).sort()) hash.update(`${name}\0`);
  if (workerSource !== undefined) hash.update(`\0${workerSource}`);
  return hash.digest("hex").slice(0, 12);
}
