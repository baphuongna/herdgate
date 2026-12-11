// Ticket 11, the manifest CSP bug: Chrome refused /manifest.webmanifest under the app CSP (default-src 'none', no manifest-src),
// so the app could not be installed. A real Chrome asks DevTools for the page's manifest and must get it, with no errors.
//   CHROME_BIN="C:/Program Files/Google/Chrome/Application/chrome.exe" node test/ui/manifest-chrome.mjs
// (test/ui/chrome.mjs reads CHROME_BIN, not HV_CHROME_BIN; unset it falls back to "google-chrome", which is the "did not
// announce a DevTools endpoint" failure on a Windows host.)
import assert from "node:assert/strict";
import { chrome } from "./chrome.mjs";
import { startApp } from "../helpers.ts";

const app = await startApp({ fixture: "fake" });
const session = await chrome({ mobile: false, width: 1280, height: 800 });
let failed = false;
try {
  const { page } = session;
  await page.send("Network.enable");
  await page.goto(`${app.url}/agents`);
  await page.until(() => document.readyState === "complete" && !!document.querySelector('link[rel="manifest"]'), "page with a manifest link", 20000);
  await page.sleep(1000);
  const manifest = await page.send("Page.getAppManifest");
  console.log(`manifest url: ${manifest.url}`);
  console.log(`errors: ${JSON.stringify(manifest.errors)}`);
  assert.ok(manifest.url.endsWith("/manifest.webmanifest"), "the manifest link was found");
  assert.deepEqual(manifest.errors.filter((e) => e.critical), [], "no critical manifest error");
  const data = JSON.parse(manifest.data || "{}");
  assert.ok(data.name || data.short_name, "the manifest was fetched and parsed (it has a name)");
  console.log("ok   Chrome loads /manifest.webmanifest under the app CSP");
} catch (error) {
  failed = true;
  console.log(`FAIL ${error.message}`);
} finally {
  await session.close();
  await app.close?.();
}
process.exit(failed ? 1 : 0);
