// A read of /proc: the process tree under a root, and the share of the machine it used since the last read.
export interface ProcStat { pid: number; ppid: number; comm: string; utime: number; stime: number; cutime: number; cstime: number; jiffies: number }
/** One line of /proc/<pid>/stat, or null when it does not parse. */
export declare function parseStat(text: string): ProcStat | null;
export type ProcScan = Map<number, ProcStat>;
/** Every numeric entry of `procDir`, torn-safe: a pid that vanishes mid-read is skipped. */
export declare function scanProc(procDir: string): ProcScan;
/** ppid → the pids it has. */
export declare function childrenMap(scan: ProcScan): Map<number, number[]>;
/** The root and every descendant, visited-set guarded against cycles. */
export declare function subtreeOf(rootPid: number, children: Map<number, number[]>): Set<number>;
/** The jiffies the subtree used between two scans: the living, those born in the window, and the dead through a living ancestor. */
export declare function deltaJiffies(before: ProcScan, after: ProcScan, subBefore: Set<number>, subAfter: Set<number>): number;
export interface SysSample { key: string; cpuPct: number; ramBytes: number; procs: number }
/** One sample per root (`pid`, or `{ pid, key }`): [] where there is no /proc, never a throw. CPU needs two reads. */
export declare function sysSnapshot(roots: readonly (number | { pid: number; key: string })[], procDir?: string, opts?: { clock?: () => number; clkTck?: number; nproc?: number; pageSize?: number }): SysSample[];
