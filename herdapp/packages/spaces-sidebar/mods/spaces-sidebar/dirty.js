// Dirty status (uncommitted changes) for Spaces rows, off unless the person turns it on in
// Herdgate Settings (`herdgate.features.space_dirty`). Running `git status` reads the worktree,
// unlike the ref-only reads the sidebar makes for branch and ahead/behind, so it is opt-in and
// looked at only once per DIRTY_EVERY.
export const DIRTY_EVERY = 60000;

export const enabled = (features) => features?.space_dirty === true;

// `git status --porcelain` prints one line per changed or untracked entry (renames: two lines).
export function count(stdout) {
  return String(stdout ?? "").split(/\r?\n/).filter((line) => line.length > 0).length;
}

export function label(n) {
  return n > 0 ? `${n} uncommitted ${n === 1 ? "file" : "files"}` : "";
}
