// A retry policy is the parent's standing order for a request that a provider
// error ends early: which error classes are worth another attempt, how many,
// after what wait, and which class means "another model". It is data kept on
// the request and executed by the plugin; the parent hears once, when the
// chain ends. Nothing here evaluates code, and `uncertain` is never retried:
// a policy only ever applies to a classified provider error.
import { MODEL } from "./config.mjs";

export const CLASSES = ["rate_limit", "usage_limit", "context_overflow", "auth", "billing", "unknown", "*"];
export const MAX_RETRIES = 10;
// One retry never waits longer than this, however far a provider's reset time is.
export const MAX_WAIT_MS = 24 * 3_600_000;
const THINKING = new Set(["off", "minimal", "low", "medium", "high", "xhigh", "max"]);
const UNIT_MS = { s: 1_000, sec: 1_000, secs: 1_000, second: 1_000, seconds: 1_000, m: 60_000, min: 60_000, minute: 60_000, minutes: 60_000,
  h: 3_600_000, hr: 3_600_000, hour: 3_600_000, hours: 3_600_000 };
const WAIT = /^(\d+)(?:-(\d+))?(s|secs?|seconds?|m|min|minutes?|h|hrs?|hours?)$/i;

/** `{ text, rules }` for `"<class>:<action>; …"`, `null` for `none`. An action is
 * `stop`, `retry <n> [in <wait>]` (the wait grows from `<a>` to `<a>-<b>` over the
 * retries) or `model <provider/model-id> [<thinking>]`. */
export function parsePolicy(text) {
  const source = typeof text === "string" ? text.trim() : "";
  if (!source || source.length > 500) throw new Error('Give the policy as "<class>:<action>; <class>:<action>" (max 500 characters) or "none"');
  if (/^none$/i.test(source)) return null;
  const rules = {};
  const parts = source.split(";").map(part => part.trim()).filter(Boolean);
  for (const part of parts) {
    const match = part.match(/^([a-z_]+|\*)\s*:\s*(.+)$/i);
    if (!match) throw new Error(`Policy: expected <class>:<action> in "${part}"`);
    const name = match[1].toLowerCase();
    if (!CLASSES.includes(name)) throw new Error(`Policy: unknown error class "${name}" (rate_limit, usage_limit, context_overflow, auth, billing, unknown or *)`);
    if (Object.hasOwn(rules, name)) throw new Error(`Policy: ${name} is given twice`);
    rules[name] = parseAction(match[2].trim(), name);
  }
  if (!parts.length) throw new Error("Policy: no rule given");
  return { text: source, rules };
}

function parseAction(action, name) {
  if (/^stop$/i.test(action)) return { action: "stop" };
  const retry = action.match(/^retry\s+(\d+)(?:\s+in\s+(.+))?$/i);
  if (retry) {
    const count = Number(retry[1]);
    if (count < 1 || count > MAX_RETRIES) throw new Error(`Policy: the retry count for ${name} must be 1 to ${MAX_RETRIES}`);
    const [minMs, maxMs] = parseWait(retry[2] ?? "1m", name);
    return { action: "retry", count, minMs, maxMs };
  }
  const model = action.match(/^model\s+(\S+)(?:\s+(\S+))?$/i);
  if (model) {
    if (!MODEL.test(model[1])) throw new Error(`Policy: the model for ${name} must be provider/model-id`);
    if (model[2] && !THINKING.has(model[2].toLowerCase())) throw new Error(`Policy: the thinking level for ${name} must be off, minimal, low, medium, high, xhigh or max`);
    return { action: "model", model: model[1], ...(model[2] ? { thinking: model[2].toLowerCase() } : {}) };
  }
  throw new Error(`Policy: the action for ${name} must be stop, retry <n> [in <wait>] or model <provider/model-id> [<thinking>]`);
}

function parseWait(text, name) {
  const match = WAIT.exec(text.replace(/\s+/g, ""));
  if (!match) throw new Error(`Policy: the wait for ${name} must be like 30s, 3-5m or 1-2h`);
  const unit = UNIT_MS[match[3].toLowerCase()];
  const minMs = Number(match[1]) * unit;
  const maxMs = Number(match[2] ?? match[1]) * unit;
  if (maxMs < minMs) throw new Error(`Policy: the wait for ${name} ends before it starts`);
  if (maxMs > MAX_WAIT_MS) throw new Error(`Policy: a wait for ${name} may be at most 24h`);
  return [minMs, maxMs];
}

/** The rule that applies to an error class: its own, else `*`, else stop. */
export function ruleFor(policy, className) {
  if (!policy?.rules) return { action: "stop" };
  return policy.rules[className] ?? policy.rules["*"] ?? { action: "stop" };
}

/** The next step of a chain after a classified provider error, or `null` when
 * the policy says stop or the rule has fired as often as allowed. `fired` is
 * how many times this class's rule already fired in the chain. A retry never
 * goes before a reset time the provider stated; one further than a day ends
 * the chain instead of waiting for it. */
export function nextAttempt(rule, fired, error, now = Date.now()) {
  if (rule.action === "stop") return null;
  if (rule.action === "model") return fired >= 1 ? null : { kind: "model", waitMs: 0, dueAt: now, forReset: false };
  if (fired >= rule.count) return null;
  const share = rule.count > 1 ? fired / (rule.count - 1) : 1;
  const waitMs = Math.round(rule.minMs + (rule.maxMs - rule.minMs) * share);
  const reset = error?.resetAt ? Date.parse(error.resetAt) : NaN;
  const forReset = Number.isFinite(reset) && reset > now + waitMs;
  const dueAt = forReset ? reset : now + waitMs;
  if (dueAt - now > MAX_WAIT_MS) return null;
  return { kind: "retry", waitMs, dueAt, forReset };
}

/** One line for `status` and `history`: what is scheduled or running. */
export function describeRetry(retry) {
  if (!retry) return "";
  if (retry.phase === "attempt") return `retry ${retry.n}${Number.isSafeInteger(retry.limit) ? `/${retry.limit}` : ""} (${retry.class})`;
  const wait = retry.forReset ? "at the provider's reset time" : retry.waitMs < 120_000 ? `after ${Math.max(1, Math.round(retry.waitMs / 1_000))}s` : `after ${Math.round(retry.waitMs / 60_000)}m`;
  return `retry ${retry.n}${Number.isSafeInteger(retry.limit) ? `/${retry.limit}` : ""} scheduled ${wait} (${retry.class}${retry.kind === "model" ? `, on ${retry.model}` : ""})`;
}
