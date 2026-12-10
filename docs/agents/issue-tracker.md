# Issue tracker: Local Markdown (under `docs/specs/`)

Issues and specs for this repo live as markdown files in the repo, under `docs/specs/`. This is the
`setup-matt-pocock-skills` local tracker, adapted to the layout this repo already uses instead of
`.scratch/`.

## Conventions

- One feature per directory: `docs/specs/<YYYY-MM-DD>-<feature-slug>/`
- The spec's entry point is `docs/specs/<feature>/README.md`; it links the numbered documents beside
  it (`00-decisions.md`, `02-spec.md`, …). Read the README first.
- Implementation issues are one file per ticket at `docs/specs/<feature>/tickets/<NN>-<slug>.md`,
  numbered from `01`, never a single combined tickets file
- Each ticket's header line carries `**Status:**`, `**Wave:**`, `**Blocked by:**` and `**Blocks:**`.
  `Status` uses the role strings in `triage-labels.md`, plus `claimed` and `done`
- Comments and conversation history append to the bottom of the file under a `## Comments` heading
- Single-file specs directly under `docs/specs/*.md` are older work, kept as history; do not reopen them

## Blocking and the frontier

- A ticket is unblocked when every ticket in its `Blocked by:` is `done`. A qualifier such as
  `05 (first commit)` means only that named commit of 05 must have landed.
- **Frontier**: tickets with `Status: ready-for-agent`, unblocked and unclaimed; lowest number first.
- **Claim**: set `**Status:** claimed` and commit before any work.
- **Close**: set `**Status:** done`, and append under `## Comments` the closing commit, the commands
  run and their result. A ticket's acceptance list is its definition of done: every box ticked or a
  written reason why not.

## Branches

- Spec and ticket edits are committed to `main`.
- Code from `/implement-spec` goes to one integration branch per feature (default
  `<feature-slug>`, e.g. `herdview-v2-nextjs`), merged into `main` only when the owner says so.
  Never push without the owner's word.

## When a skill says "publish to the issue tracker"

Create a new file under `docs/specs/<feature>/` (creating the directory if needed), or a new
`tickets/<NN>-<slug>.md` numbered after the last one.

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user will normally pass the path or the ticket number
directly; a bare number means `tickets/<NN>-*.md` of the feature being worked on.

## Wayfinding operations

Used by `/wayfinder`. The **map** is `docs/specs/<effort>/map.md`; each child ticket is
`docs/specs/<effort>/tickets/NN-<slug>.md` with a `Type:` line (`research`/`prototype`/`grilling`/`task`),
a `Status:` line (`claimed`/`resolved`) and a `Blocked by:` line. Resolve by appending `## Answer`,
setting `Status: resolved`, and adding a pointer to `map.md`'s Decisions-so-far.
