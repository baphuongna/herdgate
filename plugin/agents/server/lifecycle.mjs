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
  // A restored worker without a request is neither retired nor a reason to wait.
  const request = worker.request;
  if (!request || request.retirement) return null;
  const accepted = sibling => sibling.request.delivery?.phase === "accepted";
  if (!accepted(worker) && !orphaned) return null;
  const group = siblings.filter(sibling => sibling.workflowId === worker.workflowId && live(sibling) && sibling.request);
  const held = group.find(sibling => sibling.keep || sibling.request.retirement?.phase === "uncertain" || (!accepted(sibling) && !orphaned));
  if (held) return { waiting: held.keep ? "keep" : held.request.retirement ? "sibling_uncertain" : "sibling_pending" };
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
