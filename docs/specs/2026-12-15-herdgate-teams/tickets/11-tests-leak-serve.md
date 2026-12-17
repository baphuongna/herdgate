# 11 — Tests leak `serve` publisher processes, and temp directories

**Status:** needs-triage
**Wave:** —
**Blocked by:** —
**Blocks:** —

Found on 2026-12-17: four `node …/plugin/server/index.mjs serve` processes, started on 2026-12-16 at 09:09:54, 09:10:12,
09:25:25 and 09:26:34, alive for a day until killed by hand. Each carried `HERDGATE_PUBLISHER_CHILD=1` and a state
directory under a test's temp directory: one `/tmp/hg-watchdog-R9NqZ9` (`test/publisher-watchdog.test.ts`), three
`/tmp/hg-selfpath-*/with space x/state` (`test/self-path.test.ts`). Re-parented to `systemd --user`, no socket, no
open file — idle, but alive, and in the cgroup of `herdgate-home-tui.service` because every Herdr pane is in it. Not
every run leaks: the full suite of 2026-12-17 left none. Both tests kill by the pids in `publisher.pid` and
`publisher.supervisor.pid` in `finally`; which process escapes is not yet known.

Temp directories: 189 `/tmp/hg-*` directories from the last two days, none referenced by a process. The tests that
leave theirs are not yet named.

## Acceptance

- [ ] Red test first: a guard in each test's teardown that fails the test when a process with `HERDR_PLUGIN_STATE_DIR`
  under its temp directory survives; the leak reproduced, or the race named, before the fix.
- [ ] The teardown stops what the test started whatever the pid files say (the stop file, then the supervisor, then
  its process group) and waits for the exits.
- [ ] After the whole root suite, `pgrep -f "server/index.mjs serve"` names only the service's own processes, and
  the two tests leave no `/tmp/hg-*` behind. For triage: whether the other 187 directories are worth a ticket of
  their own.
