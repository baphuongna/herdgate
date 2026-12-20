// The publisher's device-channel vocabulary: the ops it accepts from a device, and the replies it sends
// back. One list, three readers. index.mjs names the accepted ops when it refuses one;
// test/ops-contract.test.ts holds this list equal to the `if (op === …)` chain in index.mjs and checks
// the PWA (src/web/app.js) against it — a browser loads none of a plugin's modules, so between the two
// the contract is a test, not an import. The Gate leg's own names (`hello`, `key.*`, `pair.*`,
// `secret.drop`) are src/protocol's, which also knows the shapes of the attachment ops.

/** What a device may send; each has a branch in index.mjs. Those marked `act` are refused to a `read` device
 *  (`requires-act`, or `attachments need the act scope`). */
export const PUBLISHER_OPS = Object.freeze([
  "attachment.abort",
  "attachment.begin", // act
  "attachment.chunk", // act
  "attachment.commit", // act
  "attachment.list",
  "attachment.upload", // act
  "diff.get",
  "file.read",
  "file.tree",
  "fleet.detail",
  "pane.focus", // act
  "ping",
  "ports.list",
  "receipt.ack",
  "receipt.body",
  "receipt.enrich",
  "receipt.get",
  "receipt.search",
  "receipt.watch",
  "review.diff",
  "review.files",
  "review.send", // act
  "sysmon.snapshot",
  "tab.close", // act
  "tab.create", // act
  "term.keys", // act
  "term.list",
  "term.read",
  "term.send", // act
  "usage.rollup",
  "view",
  "worker.health",
  "worker.status",
  "worker.submit", // act
]);

/** What the publisher sends a device: an answer or a notice. `error` is sent too, and is not listed. */
export const PUBLISHER_REPLIES = Object.freeze([
  "attachment.begun",
  "attachment.list.result",
  "attachment.progress",
  "attachment.uploaded",
  "diff.result",
  "file.read.result",
  "file.tree.result",
  "fleet.detail.result",
  "pane.focused",
  "pong",
  "ports.list.result",
  "receipt.acked",
  "receipt.body.result",
  "receipt.enrich.result",
  "receipt.push",
  "receipt.result",
  "receipt.search.result",
  "receipt.watched",
  "review.diff.result",
  "review.files.result",
  "review.sent",
  "ssh.closed",
  "ssh.data",
  "ssh.denied",
  "ssh.error",
  "ssh.granted",
  "sysmon.snapshot.result",
  "tab.closed",
  "tab.created",
  "term.list",
  "term.read",
  "usage.rollup.result",
  "view",
  "worker.health.result",
  "worker.status.result",
  "worker.submitted",
]);

/** The ops a `read` device is refused: every one of them is in the list above. */
const ACT_ONLY = new Set(["attachment.begin", "attachment.chunk", "attachment.commit", "attachment.upload", "pane.focus", "review.send", "tab.close", "tab.create", "term.keys", "term.send", "worker.submit"]);
export const ACT_OPS = Object.freeze(PUBLISHER_OPS.filter((op) => ACT_ONLY.has(op)));

export const isPublisherOp = (op) => PUBLISHER_OPS.includes(op);
