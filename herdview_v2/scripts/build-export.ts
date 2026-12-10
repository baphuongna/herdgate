// O7: the static build served by the Gateway (`output: "export"` into out/). Skeleton only; ticket 11 owns the rest.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const next = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const result = spawnSync(process.execPath, [next, "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, HERDVIEW_V2_EXPORT: "1" },
});
if (result.status !== 0) throw new Error(`export build failed (exit ${result.status})`);
