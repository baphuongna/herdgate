// v1's server.test.ts also tested static.ts (gzip/brotli, MIME, the three cache tiers, the SPA
// fallback, `/herdview/vendor/`). That file is replaced by Next's own serving (D9, ticket 02); its
// replacements are test/app-handler.test.ts (tiers, CSP) and test/bridge-app.test.ts (the real build).
// What is left here is the one test that never touched static files.
import assert from "node:assert/strict";
import { test } from "node:test";

test("The local bridge classifies every S5 layout method the operator allow-list names", async () => {
  // Rule 3 of slice S5: a method the UI can call must be classified by the core (read/write) and be
  // in a backend's method list. The operator's narrower allow-list is asserted in operator.test.ts.
  const { classify } = await import("../src/lib/protocol/hv.ts");
  const writes = ["workspace.rename", "workspace.move", "workspace.close", "tab.rename", "tab.move", "tab.close", "pane.move", "pane.swap", "pane.zoom", "pane.rename", "layout.set_split_ratio", "worktree.create", "worktree.open"];
  for (const method of writes) assert.equal(classify("tui", method), "write", method);
  for (const method of ["worktree.list", "pane.layout", "layout.export"]) assert.equal(classify("tui", method), "read", method);
  // herdr-core has no workspace/tab/layout surface at all: the same names are unknown there.
  for (const method of writes) assert.equal(classify("hc", method), "unknown", method);
});
