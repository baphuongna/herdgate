export interface ProcRow { pid: number; ppid: number; start: string; comm: string }
/** The command name as the agent list spells it: `/usr/local/bin/pi` and `pi.exe` are both `pi`. */
export declare function normalizeComm(raw: unknown): string;
/** `ps -Ao pid=,ppid=,lstart=,comm=` output as a pid table. */
export declare function parsePs(text: string): Map<number, ProcRow>;
/** `Get-CimInstance Win32_Process | ConvertTo-Json` output as a pid table. */
export declare function parseCim(text: string): Map<number, ProcRow>;
/** `{ pid, ppid, start, comm }` for the process, or null when there is none (`/proc` on Linux, `ps` or Win32 elsewhere). */
export declare function procStat(pid: number, root?: string | null): ProcRow | null;
export declare const procStart: (pid: number) => string | null;
/** Whether `pid` is `root` itself or descends from it; `start` pins the pid to one process. */
export declare function descendsFrom(pid: number, root: number, start?: string | null): boolean;
