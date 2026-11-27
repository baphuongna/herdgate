// Operator settings in the plugin config directory. Strict on purpose: an
// unknown or malformed value refuses delegation before any pane is created.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const ROLES = ["advisor", "rca", "critic", "handoff"];
// Quiet period after the parent Pi accepted the last result of a workflow
// before an idle worker may be retired without being asked.
export const DEFAULT_AUTO_RETIRE_MINUTES = 10;
export const MAX_AUTO_RETIRE_MINUTES = 24 * 60;
export const MODEL = /^[\w.-]+\/[\w./:-]{1,160}$/;
const THINKING = new Set(["off", "minimal", "low", "medium", "high", "xhigh", "max"]);
const object = x => x && typeof x === "object" && !Array.isArray(x);

/** `{ profiles, autoRetireMs }`; `autoRetireMs` is 0 when disabled. */
export function loadConfig(config) {
  let value;
  try { value = JSON.parse(readFileSync(join(config, "agents.json"), "utf8").replace(/^\uFEFF/, "")); }
  catch (error) {
    if (error.code === "ENOENT") return { profiles: {}, autoRetireMs: DEFAULT_AUTO_RETIRE_MINUTES * 60_000 };
    throw new Error("Invalid agents.json");
  }
  const minutes = object(value) ? value.autoRetireMinutes ?? DEFAULT_AUTO_RETIRE_MINUTES : NaN;
  if (!object(value) || value.v !== 1 || !object(value.profiles) || Object.keys(value).some(key => !["v", "profiles", "autoRetireMinutes"].includes(key))
    || !Number.isInteger(minutes) || minutes < 0 || minutes > MAX_AUTO_RETIRE_MINUTES) {
    throw new Error("agents.json requires v:1, a profiles object and an integer autoRetireMinutes from 0 to 1440 (0 disables automatic retire)");
  }
  for (const [role, profile] of Object.entries(value.profiles)) {
    if (!ROLES.includes(role) || !object(profile) || Object.keys(profile).some(key => !["model", "thinking"].includes(key))
      || (Object.hasOwn(profile, "model") && (typeof profile.model !== "string" || !MODEL.test(profile.model)))
      || (Object.hasOwn(profile, "thinking") && !THINKING.has(profile.thinking))) {
      throw new Error("agents.json: invalid role, model, or thinking level");
    }
  }
  return { profiles: value.profiles, autoRetireMs: minutes * 60_000 };
}
