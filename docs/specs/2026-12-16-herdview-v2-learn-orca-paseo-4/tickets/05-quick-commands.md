# 05 — Quick commands: saved commands per machine, typed on tap

**Status:** ready-for-human — built on `hv-s5-lead` (`77fa27a6`: the worker's `ef0179e3`, then 14 commits by the lead); gates green there; not merged, not deployed; an independent review of the lead's last three commits is in flight.
**Wave:** 3. **Blocked by:** –. **Blocks:** –.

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
   ready. Nothing sends without the tap. (Queueing it for a worker was written here and is not built: ticket 07.)

## Tests

See [03-spec §8](../03-spec.md#8-test-plan).

## Acceptance

On the owner's phone, one tap runs `npm test` in a pane and the Enter is the pane's [Đ].

## Built, measured (2026-12-17 to 18, round 5 — the worker, then the lead)

**`hv-s5-lead` at `77fa27a6`**: the worker's `ef0179e3` (on `hv-s5-quick`), then 14 commits by the lead. Gates
on a clean detached checkout: typecheck 0; `npm test` 1800 tests — 1799 pass / 0 fail / 1 skipped; `verify --only
quick-hook,quick-commands --builds web` PASS (report sha256 `bf617ef3…`), `PASS phone`, `PASS desktop`, `PASS
quick-hook`; shingles 0 on every new file and no changed file above `main`'s own count (three import lines and
the hook suite's header had to be reordered or reworded to get there); kit-usage Workbench 9054 under 9500 — the
ceiling went 8700 → 9500 in `6ea7bf57`, by the script's convention (measured, + 5 %, rounded up to 50). **Not
merged, not deployed**: a trial merge into `herdview-v2-learn-3` conflicts in `i18n.ts` and `i18n.vi.ts` only
(both sides add keys at one place).

**What is built.** The Quick row under the key bar, on its own line on the phone: a chip per saved row; an edit
sheet (add, rename, move, delete; EN + VI); a shell command sends its text with Enter, or without it when the row
says so; a prompt opens one tab, starts the agent there once and sends the prompt once the pane says it takes
input (the agent's name matched without case or spaces, idle, and on Herdr `interactiveReady`; a pane that is
hc: name and idle — not verified against a real hc); Stop; a reason said once under the key bar, with the chips
collapsed, until it is dismissed. One run and one sheet belong to one machine (`realHost(host)`).

**Nine review rounds** (requests 1–9; each answer checked at source by the lead before any fix; the lead's own
commits get their own review: 7 → 8 → 9 → 10). Found and fixed, each with a red test first: a wait that fed
itself (its listener refreshed; measured through the real bridge: 49 refreshes × 3 RPCs in 0.6 s, then the
socket closed for rate); a carriage return saved in a row sent an Enter; the sheet left open over another
machine; and in round 9 the tracker was made above the effect that disposed it — under StrictMode (how Next
mounts every page in development) every tap was refused. Reproduced with the app's own React in a browser
(accepted false, nothing sent), fixed by making the tracker where it is disposed. `useMachineFlag` closes the
sheet on the render that shows another machine.

**Suites.** `quick-commands` (phone and desktop, through the real bridge over a fake Herdr) and `quick-hook`
(the React pieces under the app's development React; StrictMode is the root's own child there, as in Next —
measured on React 19.3.1: inside a function component no cleanup runs on mount). Mutants, every one killed by
a named assertion and none by a hang: 12 in the runner and the edit rules, 2 in the tracker, 5 on the hook
and the flag (R1–R5, round 9's fix), 6 on a row's name, 13 run again from review 9, 1 in the built app.

**Not built, not verified.** The "queues it in the Agents queue when the agent is a worker" sentence — now
[ticket 07](07-quick-prompt-for-a-worker.md). A machine switch under an open sheet or a waiting run in a
browser (proved with the hook suite and a one-way UI mutant, not the two-host fleet suite); real Herdr
`interactive_ready`; StrictMode on a real `next dev` (the app's React in a harness, not Next's server); the
owner's phone (plan §5: add `npm test`, tap it).
