# 10 — gc: the branches of a member that is `gone`, and the rows of branches that are gone

**Status:** needs-triage
**Wave:** —
**Blocked by:** —
**Blocks:** —

Found on 2026-12-17, cleaning up after ticket 08. `teamGc` (`plugin/agents/server/team-flow.mjs`) collects "the branch
of a retired member" — `member.state === "retired"` — so the branches of a Lead that never launched and is `gone`
stay for good: `agents gc --yes` skipped `team/haiku-08/work` and `team/haiku-08/int`, and they went by
`git branch -d` instead. Seen in the same pass:

- `artifacts` keeps a `branch` row after its branch is deleted; only `snap_ref` rows past retention are deleted.
- A Peer whose launch fails after `recordArtifact` (`linked_worktree_source`) leaves rows for a branch that never
  existed: `…#refs/heads/team/adr-08/t/adr-0001` and `…/adr-0002`.

## Acceptance

- [ ] Red test first: a `gone` Lead's `work` and `int` — recorded, not kept, not checked out, contained in `main` —
  are deleted by `teamGc` under the rules a retired member's branches get; a live member's branch is still kept.
- [ ] A branch `teamGc` deletes takes its `branch` row with it; a row whose ref no longer exists goes too; a row the
  owner kept (`keep = 1`) stays.
- [ ] A launch that fails after `recordArtifact` leaves no row, or removes it on the way out.

## Out of scope

- The retention of snapshots (`gc.snapshot_days`), unchanged.
