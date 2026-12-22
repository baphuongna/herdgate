// What `herdgate agents` answers, turned into rows: a pure function over the JSON the CLI prints.
// Nothing here runs a program, reads a file or knows about Herdr, so the whole of it is tested by
// calling it (shape.test.mjs). The view draws what this gives it and nothing else.
//
// The wire shapes it reads are the ones the CLI prints (`herdgate agents <cmd> --json`), which are
// the plugin's own records: `{ online, workers: [...] }` for `ls` and `results`, and a worker's
// `status`, `role`, `createdAt`, `request.phase`, `request.result.status` and the request's usage.

// A worker's status, in the four words the panel uses. `blocked` is what needs a person: a pane
// reporting blocked, or a finished request whose answer nobody has looked at.
const NEEDS = new Set(["blocked", "launch_failed", "launch_uncertain"]);
const DONE = new Set(["done", "exited", "closed", "gone"]);
const RUNNING = new Set(["working", "starting", "planned", "running"]);

export function band(worker) {
  const status = worker?.status ?? "unknown";
  if (NEEDS.has(status)) return "blocked";
  if (status === "different_agent") return "other";
  if (RUNNING.has(status)) return "working";
  if (DONE.has(status)) return worker?.request?.result ? "done" : "closed";
  return "other";
}

// The row's own word, short enough for a 66 px column: what it is doing, not what it was before.
export function word(worker) {
  switch (band(worker)) {
    case "blocked": return worker?.status === "blocked" ? "needs you" : "failed";
    case "working": return worker?.status === "planned" ? "starting" : "working";
    case "done": return "done";
    case "closed": return worker?.status === "gone" ? "gone" : "closed";
    default: return worker?.status === "parent_gone" ? "parent gone" : "other";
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
  return Boolean(worker?.request?.result || worker?.request?.id);
}

// The panels, in the order the rows are drawn: Needs you, Working, Done, then what is closed.
export const SECTIONS = [
  { name: "blocked", label: "Needs you" },
  { name: "working", label: "Working" },
  { name: "done", label: "Done" },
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
    const hay = [label(w), w?.id, w?.role, w?.mode, w?.status, w?.request?.phase, w?.request?.result?.status]
      .filter(Boolean).join(" ").toLowerCase();
    return words.every((word) => hay.includes(word));
  };
  const rows = (workers ?? []).filter((w) => w && match(w));
  const out = [];
  for (const section of SECTIONS) {
    const mine = rows.filter((w) => band(w) === section.name)
      .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    if (!mine.length) continue;
    out.push({
      ...section,
      total: mine.length,
      open: !fold.has(section.name),
      rows: mine.map((w) => ({
        id: w.id, worker: w, band: section.name, word: word(w), label: label(w),
        age: age(w.createdAt, now), answer: hasAnswer(w),
        request: w.request?.phase ?? null,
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

// What the sidebar's footer says about the whole herd, in one line: the counts that matter and
// the one that needs a person first. A herd's closed and gone workers are counted, so the line
// adds up to what the list holds, and they come last.
export function summary(workers) {
  const all = (workers ?? []).filter(Boolean);
  const waiting = all.filter((w) => band(w) === "blocked").length;
  const working = all.filter((w) => band(w) === "working").length;
  const done = all.filter((w) => band(w) === "done").length;
  const closed = all.filter((w) => band(w) === "closed").length;
  const other = all.filter((w) => band(w) === "other").length;
  // Everything is named, so the line adds up to what the list holds: a herd with one odd worker
  // says so rather than saying "nothing".
  const words = [];
  if (waiting) words.push(`${waiting} need${waiting === 1 ? "s" : ""} you`);
  if (working) words.push(`${working} working`);
  if (done) words.push(`${done} done`);
  if (closed) words.push(`${closed} closed`);
  if (other) words.push(`${other} other`);
  if (!words.length) words.push("no workers yet");
  // The same line for a 62 px card, which cannot hold four counts: what needs a person, then
  // what is running. History (done, closed, other) is said only when there is nothing else.
  const live = [waiting && `${waiting} need${waiting === 1 ? "s" : ""} you`, working && `${working} working`]
    .filter(Boolean).join(" · ") || words[words.length - 1];
  return { waiting, working, done, closed, other, total: all.length, words: words.join(" · "), live };
}

// The widget's rows: one per section that has workers, with the count and a share of the whole,
// so the sidebar draws meter bars the way Agent Usage draws its limits. `total` is what a full
// bar means: the most of any one section, so one worker in a small herd still fills its bar.
export function meter(workers) {
  const s = summary(workers);
  const rows = [
    { id: "blocked", label: "Need you", count: s.waiting },
    { id: "working", label: "Working", count: s.working },
    { id: "done", label: "Done", count: s.done },
  ].filter((row) => row.count > 0);
  const most = Math.max(1, ...rows.map((row) => row.count));
  return rows.map((row) => ({ ...row, pct: Math.round((row.count / most) * 100), of: s.total }));
}

// The bar's color for a count, in the theme's own words: what needs a person first, then what is
// working, then the calm one. Read off `summary` rather than a worker, so the widget has one
// rule for both its rows and its rail.
export function level(id, t) {
  return id === "blocked" ? t.blocked : id === "working" ? t.working : t.dim;
}
