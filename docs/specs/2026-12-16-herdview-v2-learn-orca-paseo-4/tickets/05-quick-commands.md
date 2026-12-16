# 05 — Quick commands: saved commands per machine, typed on tap

**Status:** needs-triage. **Wave:** 3. **Blocked by:** 01. **Blocks:** –.

Spec: [03-spec §5, §7–§8](../03-spec.md). Decisions: S8, O17.

## Today, measured at `975a9ce9`

- The key bar sends keys only (`herdview_v2/src/components/kit/KeyBar.tsx:28`); numbered choices are parsed
  from the screen (`src/lib/client/prompt-choices.ts:66, 172`). Quick replies are canned **answers** to an agent
  (`src/lib/client/s7-prefs.ts:17`); the key bar has a desktop visibility pref (`src/lib/client/settings-data.ts:54`);
  no saved **shell command** per machine exists (`grep -rn 'appendEnter\|terminal-command' src` → 0).

## Target

1. `src/lib/protocol/quick-commands.ts`: the model (`terminal-command | agent-prompt`, `appendEnter` default
   on, `agent?`, `hostId`), prefs `s9.quick.<hostId>` (≤ 24, text ≤ 2 000).
2. The key bar's "Quick" row: collapsed by default on the phone; a chip per command; "Edit…" sheet (add, rename,
   delete, reorder).
3. A tap sends the text through the pane's own input path (the terminal composer's guards; `\r` when
   `appendEnter`); an `agent-prompt` command opens a pane with that agent and sends the prompt when the agent is
   ready, or queues it for a worker. Nothing sends without the tap.

## Tests

See [03-spec §8](../03-spec.md#8-test-plan).

## Acceptance

On the owner's phone, one tap runs `npm test` in a pane and the Enter is the pane's [Đ].
