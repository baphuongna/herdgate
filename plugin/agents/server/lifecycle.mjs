// When a finished workflow may be retired without its parent asking. Pure
// registry data: the controller verifies Herdr's live state again before any
// pane is closed, so an optimistic answer here only costs one recheck.
export const RETRY_MS = 60_000;

// `null`: nothing to decide (no accepted result yet, or already retired).
// `waiting`: a setting or a sibling holds the whole workflow.
// `dueAt`: the workflow is due once this time has passed; `stopped` or
//   `skipped` come from the last verification attempt.
export function groupDue(worker, siblings, autoRetireMs, now = Date.now()) {
  // A closed or lost worker is outside every group: it has no pane left to
  // protect, so it neither holds nor delays the members that remain.
  const live = sibling => sibling.status !== "closed" && sibling.status !== "gone";
  if (!live(worker)) return null;
  if (!autoRetireMs) return { waiting: "disabled" };
  if (worker.keep) return { waiting: "keep" };
  const request = worker.request;
  if (!request?.delivery || request.delivery.phase !== "accepted" || request.retirement) return null;
  // A restored worker without a request is neither retired nor a reason to wait.
  const group = siblings.filter(sibling => sibling.workflowId === worker.workflowId && live(sibling) && sibling.request);
  const held = group.find(sibling => sibling.keep || sibling.request.retirement?.phase === "uncertain" || sibling.request.delivery?.phase !== "accepted");
  if (held) return { waiting: held.keep ? "keep" : held.request.retirement ? "sibling_uncertain" : "sibling_pending" };
  const accepted = group.map(sibling => sibling.request.delivery.acceptedAt);
  if (!group.length || !accepted.every(at => Number.isFinite(at) && at > 0)) return { waiting: "unknown_accept_time" };
  // The deadline always follows the group as it is now, so a follow-up sent to
  // any member moves it. What the last attempt concluded only counts while
  // that deadline stands: a moved schedule starts a fresh decision.
  const dueAt = Math.max(...accepted) + autoRetireMs;
  const last = request.autoRetire;
  const { stopped, skipped } = last?.dueAt === dueAt ? last : {};
  return { dueAt, ...(stopped ? { stopped } : {}), ...(skipped ? { skipped } : {}) };
}

// Due, not given up on, and past the backoff of the last refused attempt.
export function dueNow(info, worker, now = Date.now()) {
  return Boolean(info?.dueAt) && !info.stopped && info.dueAt <= now
    && ((worker.request?.autoRetire?.checkedAt ?? 0) + RETRY_MS <= now);
}
