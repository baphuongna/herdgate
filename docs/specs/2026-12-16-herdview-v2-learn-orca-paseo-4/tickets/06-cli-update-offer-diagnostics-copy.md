# 06 — Agent CLI update offer once a day; "Copy diagnostics" in the dialog

**Status:** ready-for-human — accepted at `1d0e1dcd`, merged into `herdview-v2-learn-3` (`5ddf8d5c`), deployed with checkpoint 1 (`10466fa9`).
**Wave:** 3. **Blocked by:** –. **Blocks:** –.

Spec: [03-spec §6–§8](../03-spec.md). Decision: S9.

## Today, measured at `975a9ce9`

- The machine page shows the backends' versions (`herdview_v2/src/components/machines/MachineDetailParts.tsx:56-58`)
  and facts (`:31-45`); the agents' CLIs have no version shown and no update word.
- `DiagnosticsDialog` has no copy (`grep -n 'copy\|clipboard' src/components/settings/DiagnosticsDialog.tsx` → 0).

## Target

1. Per machine and agent of `claude | codex | pi`: `<cli> --version` beside the facts; `npm view <pkg> version`
   under `timeout 15`, ≤ 1 call per agent per day; the offer when `latest !== installed` and not dismissed for
   that version, at most once per 24 h (Orca's memory keyed by host + agent + latest version).
2. "Update" opens a pane on that machine with the agent's own updater **typed** — the exact line per agent is a
   measured table (`claude update`; `npm i -g @openai/codex@latest`; `pi sync`); "Not now" remembers the version.
3. `DiagnosticsDialog`: a Copy button; "Copied" / "Could not copy — select the text instead".

## Tests

See [03-spec §8](../03-spec.md#8-test-plan).

## Acceptance

The machine page shows three CLI versions measured [Đ] against `--version` run by hand; the offer appears once.

## Built, measured (2026-12-17, round 5 — the worker; accepted by the lead)

**`hv-s6-cli`, 12 commits over `c213eba9`, accepted at `1d0e1dcd`** (the last of the lead's six briefs for it):
`agent.cli` / `agent.cliLatest` — the versions, a 24 h registry slot, semver order; the offer rules apart from
React (once in 24 h, dismissed per version, no downgrade; a cached offer also stamps its agent's day); the CLIs
section on the machine page with the guarded Update tap (the updater's send is authorised only for a new pane in
the requested workspace); "Copy" in the Diagnostics dialog, with its toasts ("Copied" / "Could not copy — select
the text instead"); the `machine-cli` suite at both widths and its manifest row. Versions read on this machine
at accept: claude `2.1.348` (the latest then `2.1.351`), codex `0.178.0`, pi `1.10.0`.

**Merged** into `herdview-v2-learn-3` (`5ddf8d5c`, `--no-ff`, no conflict) and **deployed with checkpoint 1**
(`10466fa9`). Shingles, not measured at accept, measured before the merge: 0 on the 11 new files, no changed
file above its base's count (137 where the base has 137). The whole verify on the merged tree caught what the
ticket's own gate (`--only machine-cli`) could not: the `ime` suite still looked for the dialog's button by the
word "Copy report" — fixed in `16d1bbaa` (it presses the button by its id) before the deploy.

**Not verified**: the real hc path; the real registry, updater and device; the owner's eye on the section
(plan §5). Against the target the lead found nothing unbuilt at accept.
