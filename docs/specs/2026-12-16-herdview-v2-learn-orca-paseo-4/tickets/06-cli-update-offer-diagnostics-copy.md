# 06 — Agent CLI update offer once a day; "Copy diagnostics" in the dialog

**Status:** needs-triage. **Wave:** 3. **Blocked by:** O16. **Blocks:** –.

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
