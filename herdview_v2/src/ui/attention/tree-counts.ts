/*
 * learn-04 02: the tree row's "1 working · 2 waiting" from one source. Waiting is the attention store's decision
 * (`reasonFor`, the same one the mark and the Needs-you lane draw, so a wait survives mute and presence); working
 * has no store reason and stays the pane's own state (`paneToneOf`). Pure: no DOM, no React.
 */
import { reasonFor, type AttentionSnapshot } from "@/lib/client/attention-store";
import { paneToneOf } from "@/components/shell/shell-format";

export interface TreeLeaf {
  readonly key: string;
  readonly state: string | null;
  readonly waiting: boolean;
}

export interface TreeCounts {
  readonly running: number;
  readonly waiting: number;
}

export function treeCounts(snapshot: AttentionSnapshot, hostId: string, leaves: readonly TreeLeaf[]): TreeCounts {
  let running = 0;
  let waiting = 0;
  for (const leaf of leaves) {
    if (reasonFor(snapshot, hostId, leaf.key) === "waiting") waiting++;
    else if (paneToneOf(leaf.state, leaf.waiting) === "running") running++;
  }
  return { running, waiting };
}
