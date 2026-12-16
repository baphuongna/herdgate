# 0002. A gate's test command runs with the node herdgate runs on

Status: accepted (commit 4484a593)

## Context

A workstream gate runs the owner's test command in a temporary worktree of the commit under test. The gate
runs in whichever process confirms its approval, and that process's PATH can differ from herdgate's.

## Incident

Confirmed from herdview, a user service whose PATH has only the system node (v18). The test command
`node --test-timeout=…` exited 9 with "bad option", and both real workstream gates were refused (commit
4484a593 message).

## Decision

`testEnv` puts the directory of `process.execPath` (herdgate's own node) first on PATH, ahead of the
inherited PATH entries, and `testOnCommit` runs the command with that environment:

- `plugin/agents/server/team-git.mjs:28-35`: `testEnv(env = process.env, execPath = process.execPath)`
  takes `dirname(execPath)` (herdgate's own node by default), puts it first in PATH, and removes any later
  copy of it.
- `plugin/agents/server/team-git.mjs:366`: `testOnCommit` runs `/bin/sh -c <command>` with `env: testEnv()`.

## Consequences

- A gate's test command resolves `node` to the same binary that runs herdgate, not to whichever node is on
  the confirming process's PATH.
- Only the directory of herdgate's node is pinned. Other tools in the command resolve from the remaining
  PATH.

## Alternatives considered

The code does not record alternatives, and the commit message gives none. Not verified: the reasons for
pinning the node directory instead of, for example, requiring a fixed node path in the team config.
