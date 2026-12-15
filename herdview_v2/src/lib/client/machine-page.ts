/*
 * learn-10: the one decision a machine link needs from the fleet — which machine, if any, this id is.
 *
 * `parseDeepLink` cannot answer it (it has no fleet) and the section should not invent a second answer, so the rule is
 * here, pure and testable: an id draws that machine; an id the fleet does not carry draws the list, with no error. An old
 * link, a device this browser has forgotten, and a typo all land on the list, which is where the reader can pick again.
 */
import type { MachineNode } from "./explorer-model.ts";

export const machineNodeOf = (nodes: readonly MachineNode[], id: string | null): MachineNode | null =>
  id === null ? null : nodes.find((node) => node.id === id) ?? null;
