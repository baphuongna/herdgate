# 07 — A Quick prompt for a worker (the Agents queue)

**Status:** needs-info. **Wave:** 3. **Blocked by:** 05. **Blocks:** –.

Spec: [03-spec §5](../03-spec.md) (amended 2026-12-18: the sentence that promised this points here).

## Why this exists

The spec and ticket 05 said an `agent-prompt` row "queues it in the Agents queue when the agent is a worker".
Nothing of it was built: a prompt names one of Claude, Codex or Pi and always opens a new pane. The owner
chooses: build it, or close this as `wontfix`.

## If it is built — what has to be decided first

- What a row names: a worker by id (it is closed and reopened on another conversation), by its agent name, or
  by the pane it runs in.
- What "queue" means here: the Agents plugin's own request — a brief, verified, with a reply — and not text
  typed into a pane. So the row's text is a brief, and the reply comes back through the Agents inbox.
- Who may: a row lives in prefs on one machine; a request through the gate is not the operator.
- Words (EN + VI), testids, a suite on a fake worker.

## Measured today (2026-12-18, at `77fa27a6`)

- `herdview_v2/src/ui/quick/quick-run.ts:12` — `QUICK_AGENTS = ["claude", "codex", "pi"]`; `:4` "There is no
  retry and no queue".
- `grep -rni queue herdview_v2/src/ui/quick herdview_v2/src/components/workbench/Quick*.tsx` → that one comment.
