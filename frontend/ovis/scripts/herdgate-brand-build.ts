import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { HERDGATE_APP_NAME, HERDGATE_APP_MARK } from "../src/lib/fork.ts";

const DESCRIPTION = "Herdgate web client for Herdr. Use live terminals and chat with your coding agents.";
const art = [{ size: 192, src: HERDGATE_APP_MARK }, { size: 512, src: "/icons/herdgate-512.png" }];
const icons = art.map(({ size, src }) => ({ src, sizes: `${size}x${size}`, type: "image/png" }));

/** Only the Herdgate lane replaces the public identity; the Ovis source templates remain the reference. */
export function herdgateBrandBuild(): Plugin {
  let publicDir: string;
  let root: string;
  return {
    name: "herdgate-brand-build",
    apply: "build",
    configResolved(config) { publicDir = config.publicDir; root = config.root; },
    buildStart() {
      // The same artwork as Herdgate Gate's own web client (src/web/icons).
      for (const { size, src } of art) {
        this.emitFile({ type: "asset", fileName: src.slice(1), source: readFileSync(join(root, `scripts/herdgate-brand/icon-${size}.png`)) });
      }
      this.emitFile({ type: "asset", fileName: "OVIS-LICENSE.txt", source: readFileSync(join(root, "LICENSE"), "utf8") });
    },
    transformIndexHtml(html) {
      return html
        .replace(/(<meta name="description" content=")[^"]*/, `$1${DESCRIPTION}`)
        .replace(/(<meta property="og:title" content=")[^"]*/, `$1${HERDGATE_APP_NAME}`)
        .replace(/\n[^\S\n]*<meta property="og:image(?::[^"\n]+)?"[^\n]*\/>/g, "")
        .replace('content="summary_large_image"', 'content="summary"')
        .replace(/\n[^\S\n]*<link rel="icon" href="\/favicon\.ico[^\n]*\/>/, "")
        .replace('<link rel="icon" type="image/png" href="/favicon.png?v=sheep1" sizes="64x64" />', `<link rel="icon" type="image/png" href="${HERDGATE_APP_MARK}" sizes="192x192" />`)
        .replace('/apple-touch-icon.png?v=sheep1', HERDGATE_APP_MARK)
        .replace(/(<meta name="apple-mobile-web-app-title" content=")[^"]*/, `$1${HERDGATE_APP_NAME}`)
        .replace("<title>Ovis</title>", `<title>${HERDGATE_APP_NAME}</title>`)
        .replace("Loading Ovis", `Loading ${HERDGATE_APP_NAME}`);
    },
    writeBundle(options) {
      if (!options.dir) throw new Error("Herdgate's PWA manifest requires an output directory");
      const original = JSON.parse(readFileSync(join(publicDir, "manifest.webmanifest"), "utf8"));
      const manifest = { ...original, name: HERDGATE_APP_NAME, short_name: HERDGATE_APP_NAME, description: DESCRIPTION, icons };
      writeFileSync(join(options.dir, "manifest.webmanifest"), `${JSON.stringify(manifest, null, 2)}\n`);
    },
  };
}
