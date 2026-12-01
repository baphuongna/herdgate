/*
 * Slice S7a, fix round 2: the two DOM-touching invariants the review's findings asked for.
 *
 * F19/F34: a chip's insertion may read or move the caret of the composer field belonging to the pane
 * the dock is mounted beside — never another pane's, which a split view also draws. A03: the peek's
 * "Reading position kept/moved" note must compare against the position recorded when the peek
 * opened, not a position the pane reported later while the peek was open. Both checks pin the pure
 * helpers in `s7-prefs.ts`; the nodes are small fakes whose `querySelector` answers from a table, the
 * same trick the S3 suite uses to fake `closest`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { compareScroll, dockedComposerField, peekBaseline, scrollMark } from "../src/lib/client/s7-prefs.ts";

/** A node whose `querySelector` answers from a table, like the s3 fakes answer `closest`. */
const node = (answers: Record<string, unknown[]>) => ({
  querySelector: (selector: string) => answers[selector]?.[0] ?? null,
  querySelectorAll: (selector: string) => answers[selector] ?? [],
}) as unknown as ParentNode;

test("the dock's insertion targets the composer of the pane it is mounted beside", () => {
  const quietField = { pane: "tui:quiet" } as unknown as HTMLTextAreaElement;
  const startField = { pane: "tui:start" } as unknown as HTMLTextAreaElement;
  // The terminal panel the way `TerminalPane` draws a split: the docked pane's ("quiet") panel is
  // the first pane panel, the split pane's ("start") is drawn after it — both composers are in the
  // same document, which is what made a document-wide query pick the wrong one.
  const dockedPane = node({ ".hv-terminal-composer textarea": [quietField] });
  const splitPane = node({ ".hv-terminal-composer textarea": [startField] });
  const panel = node({ "[data-rszc-panel]": [dockedPane, splitPane] });
  const dock = { parentElement: panel } as unknown as HTMLElement;
  assert.equal(dockedComposerField(dock), quietField,
    "two composers in the DOM, and the docked pane's is the target, not the split pane's");
});

test("a closed bar means no field at all: the split pane's open composer is not borrowed", () => {
  const startField = { pane: "tui:start" } as unknown as HTMLTextAreaElement;
  // The docked pane's bar is closed, so its panel holds no composer; the split pane's composer is
  // still open in the same document — exactly the field the old document-wide query used to grab.
  const dockedPane = node({ ".hv-terminal-composer textarea": [] });
  const splitPane = node({ ".hv-terminal-composer textarea": [startField] });
  const panel = node({ "[data-rszc-panel]": [dockedPane, splitPane] });
  const dock = { parentElement: panel } as unknown as HTMLElement;
  assert.equal(dockedComposerField(dock), null,
    "no field for a closed bar: the insertion lands at the end of the draft instead of touching another pane's field");
  assert.equal(dockedComposerField(null), null, "no dock, no target");
  assert.equal(dockedComposerField({ parentElement: null }), null, "no terminal panel, no target");
});

test("the peek's baseline is the position at open: later movement never rewrites it", () => {
  // The overlay opens on a pane whose reported offset is 4.
  let session = peekBaseline(null, "tui:start", { herdrOffset: 4 });
  assert.equal(session.mark.offset, 4);
  // While the peek is open the pane reports a new offset twice — the pane scrolled underneath.
  session = peekBaseline(session, "tui:start", { herdrOffset: 9 });
  session = peekBaseline(session, "tui:start", { herdrOffset: 12 });
  assert.equal(session.mark.offset, 4, "still the offset at open, not a mid-peek one");
  assert.match(compareScroll(session.mark, scrollMark({ herdrOffset: 12 })).text,
    /Reading position moved: Herdr scroll offset 4 → 12\./, "the note compares against the offset at open");
  // Closing and opening again is a new session, and it records fresh.
  session = peekBaseline(null, "tui:start", { herdrOffset: 12 });
  assert.equal(session.mark.offset, 12);
  // A pane switch mid-session (the dock moved to another pane) re-records for that pane.
  session = peekBaseline(session, "tui:quiet", { herdrOffset: 0 });
  assert.deepEqual(session, { key: "tui:quiet", mark: { origin: "herdr", offset: 0 } });
  // The mirror's local position latches the same way.
  let local = peekBaseline(null, "hc:t1", { localOffset: 120 });
  local = peekBaseline(local, "hc:t1", { localOffset: 0 });
  assert.equal(local.mark.offset, 120);
  assert.equal(local.mark.origin, "local");
});
