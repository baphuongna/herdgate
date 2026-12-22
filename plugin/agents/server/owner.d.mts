// The owner's channel reads (owner.mjs): the fleet on this machine for a caller with no Herdr pane.
import type { Store } from "./state.mjs";
import type { HerdrClient } from "./herdr.d.mts";

/** The reads that make sense without a pane: `ls`, `status`, `report`, `trace`, `results`. */
export declare const OWNER_READS: Set<string>;

/** Whether a record is one `ls` names without `-a`: open, or closed with a kept checkout. */
export declare function open(worker: any): boolean;

/** What a read asks the controller for, and the flags `render.mjs` draws it with. */
export interface ReadPlan {
  at: "status" | "results" | "report" | "trace";
  args: any[];
  render: { all: boolean; verify?: boolean; worker?: string; request?: string };
}

/** The plan for one read. Pure; a value it refuses throws the sentence the operator sees. */
export declare function read(command: string, values: Record<string, any>, target: string | undefined): ReadPlan;

/** Run one of `OWNER_READS` and answer as `delegate()` does: `--json` the record, else `{ ok, output }`. */
export declare function ownerRead(command: string, argv: string[], env?: Record<string, string | undefined>): Promise<any>;
