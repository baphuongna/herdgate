// The handoff edges of one worker (O.7 §4), joined from what the plugin already records: each request
// goes from the parent to the worker (`dispatched`), its answer comes back (`replied`), then its delivery
// to the parent's own Pi conversation (`delivery_waiting`, `delivery_uncertain`, `accepted`); the worker
// itself is taken over, resumed or closed. No field is added to any record, no RPC, and no time is
// invented: an edge whose moment was not recorded (a historical request's delivery, an `uncertain`
// outcome, a retirement without a stamp) carries `at: null` and sorts after the dated edges. Never any
// text: an edge names ids, a phase, a time and an origin, plus a short code or two (`waiting`, `outcome`,
// `note`, `reason`).
const FINAL = new Set(["settled", "response_observed", "unverified", "rejected"]);   // as history() reads a request's end
const WAITING = new Set(["parent_gone", "parent_session"]);

const iso = ms => Number.isFinite(ms) ? new Date(ms).toISOString() : null;
const code = (value, max = 40) => typeof value === "string" && value ? value.slice(0, max) : null;

/** `handoffsOf({ worker, requests, liveWaiting })`: `worker` is the registry record (its `parent.terminalId`,
 *  `log`, `handedOff` and the current request's `delivery` are read); `requests` is what `history()` gathers,
 *  `[{ report, current }]` (a report is `reportRecord`'s shape: `requestId`, `startedAt`, `phaseAt`, `phase`,
 *  `result`, `delivery { phase }` for an earlier request, `retirement`); `liveWaiting` is the `waiting` the
 *  worker is shown with (`publicWorker`), never recomputed here. Returns the edges oldest first, edges
 *  without a time last in a fixed order; the same data gives the same array. */
export function handoffsOf({ worker, requests = [], liveWaiting = null } = {}) {
  const workerId = typeof worker?.id === "string" ? worker.id : null;
  const workflowId = typeof worker?.workflowId === "string" ? worker.workflowId : null;
  const parent = `parent:${code(worker?.parent?.terminalId, 80) ?? "-"}`;
  const self = `worker:${workerId ?? "-"}`;
  const edge = (phase, { at, requestId = null, from, to, origin, ...extra }) => ({ eventId: `${phase}:${at ?? "-"}:${requestId ?? "-"}`, workflowId, workerId, requestId, fromId: from, toId: to, phase, at, origin, ...extra });
  const edges = [];

  // Requests in the order they were sent (an earlier request's file is named by a random id, not by time).
  const ordered = requests.map(({ report, current }) => ({ report: report ?? {}, current: current === true }))
    .sort((a, b) => (Number.isFinite(a.report.startedAt) ? a.report.startedAt : Infinity) - (Number.isFinite(b.report.startedAt) ? b.report.startedAt : Infinity)
      || String(a.report.requestId ?? "").localeCompare(String(b.report.requestId ?? "")));
  for (const { report, current } of ordered) {
    const requestId = typeof report.requestId === "string" ? report.requestId : null;
    // A request the parent sent was dispatched by the CLI; a request adopted from a turn typed in the
    // worker's pane was never dispatched by anyone — a person in that pane is what started it. One edge
    // per request either way, so the two are read side by side without a double count.
    if (report.source === "pane") edges.push(edge("adopted", { at: iso(report.startedAt), requestId, from: parent, to: self, origin: "pane" }));
    else edges.push(edge("dispatched", { at: iso(report.startedAt), requestId, from: parent, to: self, origin: "cli" }));
    // The answer was written: the end of the request's last phase, as the `request` event dates it.
    if (report.result && typeof report.result === "object") {
      const endedAt = FINAL.has(report.phase) && report.phaseAt !== report.startedAt ? iso(report.phaseAt) : null;
      const outcome = code(report.result.status);
      edges.push(edge("replied", { at: endedAt, requestId, from: self, to: parent, origin: "plugin", ...(outcome ? { outcome } : {}) }));
    }
    // Every request starts with its delivery `pending` (control.mjs, at dispatch); it waits only once a
    // result is written and has not reached the parent. `acceptedAt` is on the current record alone: an
    // earlier request's report keeps the phase only, so its acceptance has no time.
    const delivery = current ? worker?.request?.delivery ?? report.delivery : report.delivery;
    if (delivery?.phase === "pending" && report.result) {
      const waiting = current && WAITING.has(liveWaiting) ? liveWaiting : null;
      edges.push(edge("delivery_waiting", { at: null, requestId, from: self, to: parent, origin: "plugin", waiting }));
    } else if (delivery?.phase === "uncertain") edges.push(edge("delivery_uncertain", { at: null, requestId, from: self, to: parent, origin: "plugin" }));
    else if (delivery?.phase === "accepted") edges.push(edge("accepted", { at: iso(delivery.acceptedAt), requestId, from: self, to: parent, origin: "plugin" }));
    // A retired request: the pane went after its result was accepted (`retire`, auto-retire, or a pane Herdr lost).
    const retired = report.retirement;
    if (retired?.phase === "closed") {
      const reason = code(retired.reason);
      edges.push(edge("closed", { at: iso(retired.at), requestId, from: self, to: parent, origin: retired.by === "auto" ? "auto" : "cli", ...(reason ? { reason } : {}) }));
    }
  }

  // The worker's own edges, from what the parent did to it through this CLI.
  const log = Array.isArray(worker?.log) ? worker.log : [];
  const handed = worker?.handedOff;
  const takeover = handed && typeof handed.to === "string" ? { to: handed.to, at: handed.at }
    : log.find(entry => entry?.kind === "handoff" && typeof entry.to === "string");
  if (takeover) edges.push(edge("taken_over", { at: iso(takeover.at), from: self, to: `worker:${takeover.to}`, origin: "cli" }));
  for (const entry of log) {
    if (entry?.kind === "resume" || entry?.kind === "restore") {
      const note = code(entry.then);
      edges.push(edge("resumed", { at: iso(entry.at), from: parent, to: self, origin: "cli", ...(note ? { note } : {}) }));
    } else if (entry?.kind === "close") {
      // A close the parent asked for; one for a policy's retry relaunch is the plugin's own.
      edges.push(edge("closed", { at: iso(entry.at), from: self, to: parent, origin: entry.for === "retry" ? "auto" : "cli", ...(entry.forced === true ? { forced: true } : {}) }));
    }
  }
  // Oldest first; an edge without a time keeps its construction order after the dated ones.
  return edges.sort((a, b) => (a.at === null) - (b.at === null) || (a.at ?? "").localeCompare(b.at ?? ""));
}

/** The CLI's one line for an edge: `<time> <phase>[ request <8 hex>] · <from> → <to>[ · waiting: …][ · note] (origin)`. */
export function handoffLine(edge, clock) {
  const lane = id => typeof id === "string" && id.startsWith("parent:") ? "parent" : `worker ${String(id ?? "").slice(7, 15) || "?"}`;
  const self = `worker ${String(edge.workerId ?? "").slice(0, 8) || "?"}`;
  const from = edge.fromId === `worker:${edge.workerId}` ? self : lane(edge.fromId);
  const to = edge.toId === `worker:${edge.workerId}` ? self : lane(edge.toId);
  const detail = [edge.waiting ? `waiting: ${edge.waiting}` : "", edge.outcome ? `outcome: ${edge.outcome}` : "", edge.note ? `note: ${edge.note}` : "", edge.reason ? `reason: ${edge.reason}` : "", edge.forced === true ? "forced" : ""].filter(Boolean).join(" · ");
  return `   ${edge.at ? clock(Date.parse(edge.at)) : "??-?? ??:??:??"} ${edge.phase}${edge.requestId ? ` request ${edge.requestId.slice(0, 8)}` : ""} · ${from} → ${to}${detail ? ` · ${detail}` : ""} (${edge.origin})`;
}
