# 0001. A Lead or Supervisor picks models only within the owner's `models`

Status: accepted (ticket 08, commit 787781c1)

## Context

A Supervisor or Lead can start team members with `--model` and `--thinking`. The owner sets the bounds in
`teams.json` under `models`: `allowed` (a list of model ids) and `max_thinking` (a level).

## Decision

`pickModel` checks a Supervisor's or Lead's choice against those bounds, in code:

- `plugin/agents/server/teams-config.mjs:31-35`: `allowed` bounds `--model` (empty means any model);
  `max_thinking` caps `--thinking` (default `"max"`). The owner is bound by neither.
- `plugin/agents/server/teams-config.mjs:155-158`: when the chooser is not the owner, a `--model` not in a
  non-empty `allowed` list throws, and a `--thinking` above `max_thinking` throws.
- `plugin/agents/server/teams-config.mjs:151-160`: `pickModel` returns the chosen model and thinking. If nothing
  was typed, it falls back to the role's default in `teams.json` (`supervisor` / `lead` / `peer`, per kind).

The check is in `pickModel`, not in the Lead's or Supervisor's prompt, so the bound holds whatever the prompt says.

## Consequences

- A Lead or Supervisor cannot start a member on a model the owner has not allowed.
- An empty `allowed` list permits any model for a Lead or Supervisor (`teams-config.mjs:31-32`).
- The owner's own `--model` is checked only against the kind (`teams-config.mjs:154`), not against `allowed`.

## Alternatives considered

The code does not record alternatives. The commit message (787781c1) gives the rule but no alternatives. The
code shows two shapes that were not chosen: no bound at all (the owner's default applies to every chooser),
and a bound on the owner too (`chooser !== OWNER` at `teams-config.mjs:155` exempts the owner). The reasons
for the alternatives are unverified.
