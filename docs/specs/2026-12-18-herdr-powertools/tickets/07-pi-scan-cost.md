# 07 — Pi scan cost: a cache, or off by default

**Status:** needs-triage. **Wave:** 3. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md) Q4. Proposal: report §7.3.

## The question

With Pi on, the Agent Usage collector reads 3.15 GB in 9.8 s (wall) on this machine, 84 % of it unchanged for a day.
Claude Code alone is 1.0 s / 77 MB. The owner picks one:

- **A. Cache** `(path, size, mtime)` per file under `~/.local/state/herdr-usage/` (~20 MB): rescan only what
  changed → about 1 s. Changes the collector's "rescan everything" contract (Q3), so it needs the owner's word.
- **B. Off by default** when installed through herdgate (`agent-usage.pi: false`): zero cost until turned on.
- **C. Leave as is.**

## Acceptance (once decided)

- [ ] The choice is written here and in the report's §5, and the code (A or B) or nothing (C) follows.
