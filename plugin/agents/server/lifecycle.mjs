// When a finished workflow may be retired without its parent asking. Pure
// registry data: the controller verifies Herdr's live state again before any
// pane is closed, so an optimistic answer here only costs one recheck.
export const RETRY_MS = 60_000;

// `null`: nothing to decide (no accepted result yet, or already retired).
// `waiting`: a setting or a sibling holds the whole workflow.
// `dueAt`: the workflow is due once this time has passed; `stopped` or
//   `skipped` come from the last verification attempt.
// `orphaned`: the parent terminal no longer exists, so nobody can read this
//   worker. Its result is kept on disk; the idle pane is then cleaned up like
//   an accepted one, measured from the last request phase change.
export function groupDue(worker, siblings, autoRetireMs, now = Date.now(), { orphaned = false } = {}) {
  // A closed or lost worker is outside every group: it has no pane left to
  // protect, so it neither holds nor delays the members that remain.
  const live = sibling => sibling.status !== "closed" && sibling.status !== "gone";
  if (!live(worker)) return null;
  if (!autoRetireMs) return { waiting: "disabled" };
  if (worker.keep) return { waiting: "keep" };
  // A hold is the parent's word to keep the pane; an expired deadline holds nothing.
  if (holding(worker, now)) return { waiting: "hold" };
  // A restored worker without a request is neither retired nor a reason to wait.
  const request = worker.request;
  if (!request || request.retirement) return null;
  const accepted = sibling => sibling.request.delivery?.phase === "accepted";
  if (!accepted(worker) && !orphaned) return null;
  const group = siblings.filter(sibling => sibling.workflowId === worker.workflowId && live(sibling) && sibling.request);
  const held = group.find(sibling => sibling.keep || holding(sibling, now) || sibling.request.retirement?.phase === "uncertain" || (!accepted(sibling) && !orphaned));
  if (held) return { waiting: held.keep ? "keep" : holding(held, now) ? "sibling_hold" : held.request.retirement ? "sibling_uncertain" : "sibling_pending" };
  const times = group.map(sibling => sibling.request.delivery?.acceptedAt ?? sibling.request.at);
  if (!group.length || !times.every(at => Number.isFinite(at) && at > 0)) return { waiting: "unknown_accept_time" };
  // The deadline always follows the group as it is now, so a follow-up sent to
  // any member moves it. What the last attempt concluded only counts while
  // that deadline stands: a moved schedule starts a fresh decision.
  const dueAt = Math.max(...times) + autoRetireMs;
  const last = request.autoRetire;
  const { stopped, skipped } = last?.dueAt === dueAt ? last : {};
  return { dueAt, ...(stopped ? { stopped } : {}), ...(skipped ? { skipped } : {}) };
}

// Due, not given up on, and past the backoff of the last refused attempt.
export function dueNow(info, worker, now = Date.now()) {
  return Boolean(info?.dueAt) && !info.stopped && info.dueAt <= now
    && ((worker.request?.autoRetire?.checkedAt ?? 0) + RETRY_MS <= now);
}

// `hold`: the parent keeps a worker's pane while it waits for the user, so
// no automatic retire may take it meanwhile. `manual` stands until `unhold`,
// `until` has a deadline, `next-result` ends when the worker's next result is
// recorded (the usual quiet period then starts from that result). An explicit
// `close` or `retire` by the parent is never blocked by a hold.
export const HOLD_MAX_MS = 7 * 24 * 60 * 60_000;
export const HOLD_MODES = ["manual", "until", "next-result"];

// `null` when the worker has no hold; `expired` when an `until` deadline
// passed (nothing prunes it yet, but it holds nothing).
export function holdState(worker, now = Date.now()) {
  const hold = worker?.hold;
  if (!hold || !HOLD_MODES.includes(hold.mode)) return null;
  if (hold.mode === "until" && !(hold.until > now)) return { ...hold, expired: true };
  return { ...hold, expired: false };
}

// The hold that still counts: a deadline that passed holds nothing.
export function holding(worker, now = Date.now()) {
  const hold = holdState(worker, now);
  return hold && !hold.expired ? hold : null;
}

// `<n>m|h|d` from now, `HH:MM` (today, or tomorrow when already past), or
// `YYYY-MM-DDTHH:MM[:SS]` / `YYYY-MM-DD HH:MM` in local time. Throws on
// anything else, on a past time, or beyond a week.
export function parseUntil(text, now = Date.now()) {
  const fail = why => { throw new Error(`hold until: ${why}; use +<n>m|h|d, HH:MM, or YYYY-MM-DD HH:MM`); };
  const raw = String(text ?? "").trim();
  const relative = /^\+(\d+)(m|h|d)$/.exec(raw);
  if (relative) {
    const [, n, unit] = relative;
    const ms = Number(n) * { m: 60_000, h: 3_600_000, d: 86_400_000 }[unit];
    if (!ms) fail("a zero wait holds nothing");
    if (ms > HOLD_MAX_MS) fail("more than a week ahead");
    return now + ms;
  }
  const clock = /^(\d{1,2}):(\d{2})$/.exec(raw);
  const stamp = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(raw);
  const at = clock ? new Date(now) : stamp ? new Date(2000, 0, 1) : null;
  if (!at) fail("not a time");
  const [h, m] = clock ? [Number(clock[1]), Number(clock[2])] : [Number(stamp[4]), Number(stamp[5])];
  if (h > 23 || m > 59 || Number(stamp?.[6] ?? 0) > 59) fail("not a time of day");
  if (clock) {
    at.setHours(h, m, 0, 0);
    if (at.getTime() <= now) at.setDate(at.getDate() + 1);
  } else {
    at.setFullYear(Number(stamp[1]), Number(stamp[2]) - 1, Number(stamp[3]));
    at.setHours(h, m, Number(stamp[6] ?? 0), 0);
    if (at.getMonth() !== Number(stamp[2]) - 1 || at.getDate() !== Number(stamp[3])) fail("no such date");
  }
  const until = at.getTime();
  if (!Number.isFinite(until) || until <= now) fail("that time is already past");
  if (until - now > HOLD_MAX_MS) fail("more than a week ahead");
  return until;
}

const pad = n => String(n).padStart(2, "0");
// Local wall-clock time with its offset, as the parent reads it: `03/12 18:00 +07`.
export function formatUntil(ms, now = Date.now()) {
  const at = new Date(ms);
  const offset = -at.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const rest = ms - now;
  const left = rest >= 3_600_000 ? `${Math.round(rest / 3_600_000)}h` : `${Math.max(1, Math.round(rest / 60_000))}m`;
  return `${pad(at.getDate())}/${pad(at.getMonth() + 1)} ${pad(at.getHours())}:${pad(at.getMinutes())} ${sign}${pad(Math.floor(Math.abs(offset) / 60))} (in ${left})`;
}

// The hold's state for `status`: mode, and for `until` the deadline and its
// readable form; `expired` holds no longer keep the pane.
export function holdView(worker, now = Date.now()) {
  const hold = holdState(worker, now);
  if (!hold) return null;
  const { until, ...rest } = hold;
  return { ...rest, ...(until ? { until, untilText: formatUntil(until, now) } : {}) };
}
