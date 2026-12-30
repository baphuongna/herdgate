export interface WorkerRow {
  id: string;
  body: string;
  rev: number;
  token: string | null;
  holder: number | null;
  worker: any;
}

export declare function databasePath(state: string): string;

export declare class Store {
  db: import("node:sqlite").DatabaseSync;
  static snapshot(file: string): { readOnly: true; rows(): WorkerRow[]; get(id: string): WorkerRow };
  constructor(file: string, options?: { busyTimeout?: number });
  close(): void;
  syncTurn(id: string): void;
  add(workers: any[]): void;
  control<T>(id: string, fn: (worker: any, save: (value: any, options?: { requireReport?: boolean }) => unknown) => T | Promise<T>): Promise<T>;
  rows(): WorkerRow[];
  get(id: string): WorkerRow;
  inbox(terminal: string): WorkerRow[];
  observe(before: WorkerRow, worker: any, options?: { report?: boolean }): boolean | undefined;
  claimReturn(row: WorkerRow): boolean;
  finishReturn(id: string, requestId: string, phase: "accepted" | "uncertain"): boolean;
}
