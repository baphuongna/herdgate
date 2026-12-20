# 04 — The device-channel ops have one list, and the PWA is checked against it

**Status:** ready-for-agent
**Wave:** 1
**Blocked by:** —
**Blocks:** —

The PWA (`src/web/app.js`) spells 24 Gate-leg op names that `src/protocol` also defines, and about 27
publisher ops (`file.tree`, `diff.get`, `receipt.*`, `pane.focus`, …) that exist only as string literals
on both sides: in the PWA and in the `if (op === …)` chain of `plugin/server/index.mjs` (36 ops). A plugin
folder is copied whole into the Herdr home, so the list lives in the plugin.

- [ ] `plugin/server/ops.mjs` exports the ops the publisher accepts and the replies it sends, as frozen
      lists; `index.mjs` answers an unknown op by naming the accepted ones.
- [ ] A contract test: every op the chain in `index.mjs` handles is in the list, and every `op: "…"` the
      PWA sends to a publisher is in the list; every Gate-leg op the PWA sends is in `src/protocol`.
- [ ] Root suite 0 fail; `npm run check` 0 errors.
