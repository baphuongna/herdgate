/**
 * The page's first script: a classic, blocking one in <head> (scripts/theme-bootstrap-build.ts puts
 * it there), so it runs before the stylesheet or the app can paint. It draws the saved theme's row
 * on the document the way the app will (lib/themeBoot.ts), so a cold launch shows that row from its
 * first frame instead of the stylesheet's default until React applies the settings.
 * Same-origin and external, never inline: the app's policy allows `script-src 'self'` only.
 */
// first: this script runs before main.tsx, so it moves the settings saved under the old key itself
import "./lib/legacyStorage.ts";
import { applyThemeEntry, savedThemeEntry } from "./lib/themeBoot.ts";

// a pairing link for a regional relay opens on the app's copy beside it: src/theme-regional.ts, which the fork's
// boot script does not take (scripts/theme-bootstrap-build.ts)
import "./theme-regional.ts";

const root = document.documentElement;
const entry = savedThemeEntry(() => window.localStorage);
applyThemeEntry(root, entry);
root.style.backgroundColor = entry.bg;
