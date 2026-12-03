// Operator settings in the plugin config directory. Strict on purpose: an
// unknown or malformed value refuses delegation before any pane is created.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const ROLES = ["advisor", "rca", "critic", "handoff"];
// Quiet period after the parent Pi accepted the last result of a workflow
// before an idle worker may be retired without being asked.
export const DEFAULT_AUTO_RETIRE_MINUTES = 3;
export const MAX_AUTO_RETIRE_MINUTES = 24 * 60;
// Worker panes that may be open in the whole Herdr, all parents together.
// Each worker is a Pi process with its tools; the Herdr server itself was
// once restarted by the OOM killer while six worker Spaces stayed open.
export const DEFAULT_MAX_WORKER_PANES = 12;
export const MAX_MAX_WORKER_PANES = 64;
export const MODEL = /^[\w.-]+\/[\w./:-]{1,160}$/;
const THINKING = new Set(["off", "minimal", "low", "medium", "high", "xhigh", "max"]);
const object = x => x && typeof x === "object" && !Array.isArray(x);

/** `{ profiles, autoRetireMs, maxWorkerPanes, defaultPolicy }`; `autoRetireMs` is 0 when
 * disabled, `defaultPolicy` is the `policies.default` text or null. */
export function loadConfig(config) {
  let value;
  try { value = JSON.parse(readFileSync(join(config, "agents.json"), "utf8").replace(/^\uFEFF/, "")); }
  catch (error) {
    if (error.code === "ENOENT") return { profiles: {}, autoRetireMs: DEFAULT_AUTO_RETIRE_MINUTES * 60_000, maxWorkerPanes: DEFAULT_MAX_WORKER_PANES, defaultPolicy: null };
    throw new Error("Invalid agents.json");
  }
  const minutes = object(value) ? value.autoRetireMinutes ?? DEFAULT_AUTO_RETIRE_MINUTES : NaN;
  const panes = object(value) ? value.maxWorkerPanes ?? DEFAULT_MAX_WORKER_PANES : NaN;
  const policies = object(value) ? value.policies : undefined;
  if (!object(value) || value.v !== 1 || !object(value.profiles) || Object.keys(value).some(key => !["v", "profiles", "autoRetireMinutes", "maxWorkerPanes", "policies"].includes(key))
    || !Number.isInteger(minutes) || minutes < 0 || minutes > MAX_AUTO_RETIRE_MINUTES
    || !Number.isInteger(panes) || panes < 1 || panes > MAX_MAX_WORKER_PANES) {
    throw new Error("agents.json requires v:1, a profiles object, an integer autoRetireMinutes from 0 to 1440 (0 disables automatic retire) and an integer maxWorkerPanes from 1 to 64");
  }
  // The default retry policy of this machine, as the text `--on-error` takes;
  // its grammar is checked when a request is about to use it.
  if (policies !== undefined && (!object(policies) || Object.keys(policies).some(key => key !== "default")
    || (policies.default !== undefined && (typeof policies.default !== "string" || policies.default.length > 500)))) {
    throw new Error("agents.json: policies must be an object with at most a default policy text (max 500 characters)");
  }
  for (const [role, profile] of Object.entries(value.profiles)) {
    if (!ROLES.includes(role) || !object(profile) || Object.keys(profile).some(key => !["model", "thinking"].includes(key))
      || (Object.hasOwn(profile, "model") && (typeof profile.model !== "string" || !MODEL.test(profile.model)))
      || (Object.hasOwn(profile, "thinking") && !THINKING.has(profile.thinking))) {
      throw new Error("agents.json: invalid role, model, or thinking level");
    }
  }
  return { profiles: value.profiles, autoRetireMs: minutes * 60_000, maxWorkerPanes: panes, defaultPolicy: policies?.default ?? null };
}
