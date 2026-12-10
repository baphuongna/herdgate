// O7: serve a static build through the real Gateway under its own CSP, for csp-probe.mjs.
//   node scripts/gateway-serve.ts out-next
// `localCloud(webRoot)` (herdview/test/fixtures/cloud-local.ts) wraps this same `startCloud` call but also
// binds a unix socket for a fake herdr backend, which fails with EACCES on this Windows host; the static
// path under test is `startCloud({ webRoot })` either way.
import { resolve } from "node:path";
import { startCloud } from "../../src/cloud/gateway.ts";

const webRoot = resolve(process.argv[2] ?? "out-next");
const cloud = await startCloud({ accounts: [{ id: "a", name: "Probe", token: "local-probe-token-not-for-production" }], webRoot });
console.log(`gateway-serve: http://127.0.0.1:${cloud.port}/`);
process.on("SIGTERM", () => process.exit(0));
process.on("SIGINT", () => process.exit(0));
setInterval(() => {}, 1 << 30);
