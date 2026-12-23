// What `herdgate agents` answers, turned into rows: a pure function over the JSON the CLI prints.
// Nothing here runs a program, reads a file or knows about Herdr, so the whole of it is tested by
// calling it (shape.test.mjs). The view draws what this gives it and nothing else.
//
// The wire shapes are the ones `herdgate agents ls --json` prints, which are the plugin's own
// records after `publicWorker()` (plugin/agents/server/control.mjs): `{ online, workers: [...] }`,
// and a worker's `status`, `role`, `createdAt` and `request`. Two things about that record are not
// obvious and are the reason this file reads what it reads:
//
//   - `request.result` is **not** in `ls`. `publicWorker()` takes `result` (and `progress`, `brief`,
//     `verification`) out of the request and keeps only its verdict as `request.outcome` — the
//     `status` of the result, e.g. `"reply"`, `"provider_error"`, `"unverified_reply"`. So whether a
//     request was answered is `request.outcome`, and `results --json` is the command that has the
//     whole `result`.
//   - `status` is Herdr's own word for the pane, read off the agent (`READY`, `STATES` in
//     control.mjs): `idle`, `done`, `working`, `blocked`, `unknown`, or one of the plugin's own
//     `starting`, `different_agent`, `exited`, `gone`, `closed`, `launch_failed`, `launch_uncertain`.
//     A worker that answered goes back to `idle` or `done`, so the answer is what separates "done"
//     from a pane that never answered.
//
// A need has a day. A worker whose only need is a parent that is gone — an answer nobody will read,
// or a start that failed with nobody left to tell — is "needs you" for a day after it came to rest,
// and "missed" from then on: history that waited, drawn in its own section and counted nowhere
// urgent. Without that rule a machine that has run Herdgate for a month says "need you 28" forever,
// and the one worker that needs a person today is the twenty-ninth row.

// A status that needs a person. `launch_failed`/`launch_uncertain` are the plugin's own: the pane
// never opened, or it opened and could not be proven to hold the worker.
const NEEDS = new Set(["blocked", "launch_failed", "launch_uncertain"]);
// The pane is over, one way or another. `closed` is the plugin's word for a pane it closed itself.
const STOPPED = new Set(["closed", "exited", "gone"]);
// Herdr is running the turn now. `planned`/`starting` are a worker that has not been prompted yet.
const RUNNING = new Set(["working", "starting", "planned", "running"]);
// Herdr's two words for a pane that is not busy: `done` after a turn it saw finish, `idle` ready
// for the next one. Both are "it is not working right now"; what separates them from a worker that
// answered is the request, not the pane.
const READY = new Set(["idle", "done"]);
// The CLI's own verdicts on a worker: `blocked_too_long`, `request_too_long`, `parent_gone`. A
// `different_agent` and a `pane_turn_untracked` warning are facts about the pane, not calls for one.
const ATTENTION = new Set(["blocked_too_long", "request_too_long", "parent_gone"]);

// The four outcomes a request can have that are an answer or the end of one, as `outcome` spells
// them. Anything else (`unverified_reply`, no outcome at all) is not a reply a person can read.
const ANSWERED = new Set(["reply"]);

// A hold keeps a worker's pane open at its parent's request; an `until` deadline that passed holds
// nothing (`holdView()` in lifecycle.mjs marks it `expired`).
const holding = (worker) => Boolean(worker?.hold && !worker.hold.expired);
// A verified result that cannot reach its parent's Pi conversation (`delivery.waiting` in
// `publicWorker()`): the parent pane is gone (`parent_gone`), or its Pi is on another conversation
// (`parent_session`). Nobody will read the answer until a person acts.
const undelivered = (worker) => worker?.request?.delivery?.waiting ?? null;
// A checkout the plugin kept because it still held work (`removeWorktree()` in control.mjs).
const kept = (worker) => worker?.worktree?.state === "kept";

// How long a need that is only a lost parent's counts as one: a day after the worker came to rest
// (`statusSince`, the CLI's own time for when its status was last set; `createdAt` before that).
export const FRESH_FOR = 24 * 60 * 60_000;
// Whether the worker's need is a lost parent's and old. Not when the pane is still open and asking:
// a person can answer it at any time. Not for a checkout with work in it on its own: the files
// wait as long as they are there.
const missed = (worker, now) => {
  if (worker?.status === "blocked") return false;
  const stranded = undelivered(worker) !== null;
  if (worker?.attention !== "parent_gone" && !stranded) return false;
  const at = worker?.statusSince ?? worker?.createdAt;
  return Number.isFinite(at) && now - at > FRESH_FOR;
};

// Whether the request came back with something to read. `outcome` is the verdict `ls` keeps; a
// `results --json` record has the whole `result` and is read from its `status`.
export function answered(worker) {
  const request = worker?.request;
  if (!request) return false;
  const verdict = request.outcome ?? request.result?.status;
  return ANSWERED.has(verdict);
}

export function band(worker, now = Date.now()) {
  const status = worker?.status ?? "unknown";
  // A need that is only a lost parent's is a call for a day, then history (see `missed`).
  const passes = missed(worker, now);
  if (NEEDS.has(status)) return passes ? "missed" : "blocked";
  // The CLI says what needs a person and the panel does not have to guess: `attention` is set when a
  // worker is blocked for over ten minutes, runs a request for over thirty, or lost its parent pane
  // (`attention()` in control.mjs). A waiting return is the same fact from the other side.
  if (ATTENTION.has(worker?.attention)) return passes ? "missed" : "blocked";
  // An answer with nowhere to go, and a checkout left on disk with work in it, both wait for a
  // person: the parent will not read the result, and nobody will commit or discard the files.
  if (undelivered(worker) || kept(worker)) return passes ? "missed" : "blocked";
  if (status === "different_agent") return "other";
  if (RUNNING.has(status)) return "working";
  // A pane that is ready (`idle`, `done`) or over (`closed`, `exited`, `gone`) is history either
  // way; what it did is in its request. Without one it never had a turn.
  if (READY.has(status) || STOPPED.has(status)) {
    if (!worker?.request) return "closed";
    return answered(worker) ? "done" : "closed";
  }
  return "other";
}

// The row's own word, short enough for a 70 px column: what it is doing, not what it was before.
export function word(worker, now = Date.now()) {
  const status = worker?.status ?? "unknown";
  switch (band(worker, now)) {
    case "blocked":
      if (status === "blocked") return "needs you";
      // Attention without a blocked pane: a long turn or a lost parent. Both want a person, and the
      // row says which, so a list of "needs you" is not a list of guesses.
      if (worker?.attention === "parent_gone") return "parent gone";
      if (worker?.attention) return "long";
      if (undelivered(worker)) return "undelivered";
      if (kept(worker)) return "worktree kept";
      return status === "launch_uncertain" ? "unknown" : "failed";
    case "missed": return "missed";
    case "working": return status === "planned" ? "starting" : "working";
    // A worker whose pane is still open answered and is ready for the next turn; one whose pane is
    // over is done and gone. Both are "done" in the list's own word.
    case "done": return "done";
    case "closed":
      if (status === "gone") return "gone";
      if (status === "exited") return "exited";
      return "closed";
    default: return status === "parent_gone" ? "parent gone" : "other";
  }
}

// How long it has been alive, in the two characters the column holds: "now", "3m", "2h", "4d".
export function age(createdAt, now) {
  if (!Number.isFinite(createdAt)) return "";
  const mins = Math.floor((now - createdAt) / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h`;
  return `${Math.floor(mins / 1440)}d`;
}

// A worker's label: its role, then the short id the CLI prints, since the name it was given
// (`hg-advisor-1a2b3c4d`) is longer than the column has room for and says less.
const short = (id) => String(id ?? "").slice(0, 8);
export function label(worker) {
  return [worker?.role ?? worker?.mode ?? "worker", short(worker?.id)].filter(Boolean).join(" ");
}

// Whether it is a request that could still be read: one that has an answer, or one still running.
export function hasAnswer(worker) {
  return Boolean(answered(worker) || worker?.request?.id);
}

// The sections, in the order the rows are drawn: Needs you, Working, Done, then what waited for
// nobody (Missed), then the rest.
export const SECTIONS = [
  { name: "blocked", label: "Needs you" },
  { name: "working", label: "Working" },
  { name: "done", label: "Done" },
  { name: "missed", label: "Missed" },
  { name: "other", label: "Other" },
  { name: "closed", label: "Closed" },
];

// Every worker, grouped as the sections are, newest first inside a section, and the empty
// sections left out. `query` filters by label, id, role, status and the request's phase; an
// empty query keeps everything. `fold` is the set of folded section names.
export function sections(workers, { query = "", fold = new Set(), now = Date.now() } = {}) {
  const words = String(query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const match = (w) => {
    if (!words.length) return true;
    const hay = [label(w), w?.id, w?.role, w?.mode, w?.status, w?.request?.phase, w?.request?.outcome,
      w?.request?.result?.status, w?.request?.delivery?.waiting, w?.attention, w?.worktree?.state,
      w?.worktree?.reason, w?.hold?.mode, word(w, now)].filter(Boolean).join(" ").toLowerCase();
    return words.every((word) => hay.includes(word));
  };
  const rows = (workers ?? []).filter((w) => w && match(w));
  const out = [];
  for (const section of SECTIONS) {
    const mine = rows.filter((w) => band(w, now) === section.name)
      .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    if (!mine.length) continue;
    out.push({
      ...section,
      total: mine.length,
      open: !fold.has(section.name),
      rows: mine.map((w) => ({
        id: w.id, worker: w, band: section.name, word: word(w, now), label: label(w),
        age: age(w.createdAt, now), answer: hasAnswer(w),
        request: w.request?.phase ?? null,
        model: w.sessionModel?.model ?? w.profile?.model ?? null,
        held: holding(w),
        waiting: undelivered(w),
        kept: kept(w),
        keptReason: kept(w) ? w.worktree?.reason ?? null : null,
      })),
    });
  }
  return out;
}

// The flat list the arrow keys walk: a section header, then its rows while it is open.
export function flat(sections_) {
  const out = [];
  for (const section of sections_) {
    out.push({ header: true, name: section.name, label: section.label, total: section.total, open: section.open });
    if (section.open) out.push(...section.rows.map((row) => ({ ...row, header: false })));
  }
  return out;
}

// Where the pointer goes from `selected`, skipping the headers that cannot be picked, and
// wrapping at both ends. Null when there is nothing to pick.
export function move(list, selected, step) {
  const pickable = list.map((r, i) => (r.header ? -1 : i)).filter((i) => i >= 0);
  if (!pickable.length) return null;
  const at = pickable.indexOf(list.findIndex((r) => !r.header && r.id === selected));
  const from = at < 0 ? (step > 0 ? -1 : 0) : at;
  const next = (from + step + pickable.length) % pickable.length;
  return list[pickable[next]];
}

// What the panel's footer and the status bar say about the whole herd, in one line: the counts
// that matter and the one that needs a person first. A herd's missed, closed and gone workers are
// counted, so the line adds up to what the list holds, and they come last.
export function summary(workers, now = Date.now()) {
  const all = (workers ?? []).filter(Boolean);
  const count = (name) => all.filter((w) => band(w, now) === name).length;
  const waiting = count("blocked"), working = count("working"), done = count("done");
  const missed = count("missed"), closed = count("closed"), other = count("other");
  // Everything is named, so the line adds up to what the list holds: a herd with one odd worker
  // says so rather than saying "nothing".
  const words = [];
  if (waiting) words.push(`${waiting} need${waiting === 1 ? "s" : ""} you`);
  if (working) words.push(`${working} working`);
  if (done) words.push(`${done} done`);
  if (missed) words.push(`${missed} missed`);
  if (closed) words.push(`${closed} closed`);
  if (other) words.push(`${other} other`);
  if (!words.length) words.push("no workers yet");
  return { waiting, working, done, missed, closed, other, total: all.length, words: words.join(" · ") };
}
