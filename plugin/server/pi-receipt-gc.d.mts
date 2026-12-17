// Garbage collection of the Pi receipt journals: entries past their days, counted first and deleted only when applied.
export interface GcReport {
  scopes: number;
  /** `{ id, scope, ts, status, bytes }` — bytes = journal line + body archive. */
  candidates: Record<string, any>[];
  orphanCursors: { device: string; requestId: string }[];
  bytesReclaimable: number;
  /** Old entries kept because their status is unknown. */
  keptUnknown: number;
  errors: { scope: string | null; code: string }[];
  applied?: boolean;
  deleted?: number;
  bytesFreed?: number;
}
/** What a collection would reclaim; with `apply`, what it did. */
export declare function gcJournal(options?: { base: string; days?: number; now?: number; apply?: boolean }): GcReport;
