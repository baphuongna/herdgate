// The process table, on every platform herdgate runs on: `/proc` on Linux, `ps` on the other
// Unixes (macOS has no /proc), and the Win32 process list on Windows. Every record is
// `{ pid, ppid, start, comm }`, where `start` is an opaque per-process token compared as a
// string (Linux stat field 22, `ps` lstart, or the Windows creation time), so a reused pid never
// matches a record made for the process that had it before.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename } from "node:path";

/** The command name as the agent list spells it: `/usr/local/bin/pi` and `pi.exe` are both `pi`. */
export function normalizeComm(raw) {
  return basename(String(raw ?? "").trim().replaceAll("\\", "/")).replace(/\.exe$/i, "").toLowerCase();
}

function linuxStat(pid, root) {
  try {
    const text = readFileSync(`${root}/${pid}/stat`, "utf8");
    // The command name sits in parentheses and may itself contain spaces or parentheses.
    const open = text.indexOf("(");
    const close = text.lastIndexOf(")");
    if (open < 0 || close < open) return null;
    const fields = text.slice(close + 2).trim().split(/\s+/);
    const ppid = Number(fields[1]);
    const start = fields[19];
    if (!Number.isInteger(ppid) || !start) return null;
    return { pid: Number(pid), ppid, start, comm: text.slice(open + 1, close) };
  } catch { return null; }
}

/** `ps -Ao pid=,ppid=,lstart=,comm=`; `lstart` is `Mon Jan  5 10:00:00 2026`, kept verbatim. */
export function parsePs(text) {
  const table = new Map();
  for (const line of String(text ?? "").split("\n")) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\w{3}\s+\w{3}\s+\d+\s+\d+:\d+:\d+\s+\d{4})\s+(.+?)\s*$/.exec(line);
    if (m) table.set(Number(m[1]), { pid: Number(m[1]), ppid: Number(m[2]), start: m[3].replace(/\s+/g, " "), comm: m[4] });
  }
  return table;
}

/** `Get-CimInstance Win32_Process` as JSON: `{ ProcessId, ParentProcessId, CreationDate, Name }`. */
export function parseCim(text) {
  const table = new Map();
  let rows;
  try { rows = JSON.parse(String(text ?? "").trim() || "[]"); } catch { return table; }
  for (const row of Array.isArray(rows) ? rows : [rows]) {
    const pid = Number(row?.ProcessId), ppid = Number(row?.ParentProcessId);
    if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(ppid)) continue;
    table.set(pid, { pid, ppid, start: String(row?.CreationDate ?? ""), comm: String(row?.Name ?? "") });
  }
  return table;
}

// One listing serves a whole ancestry walk (up to a few dozen reads); a pid the listing does not
// know is looked up again at once, so a process started a moment ago is never missed.
const snapshots = new Map();
const SNAPSHOT_MS = 1_500;

function snapshot(platform) {
  const now = Date.now();
  const cached = snapshots.get(platform);
  if (cached && now - cached.at < SNAPSHOT_MS) return cached;
  let table = new Map();
  const run = (file, args) => spawnSync(file, args, { encoding: "utf8", timeout: 10_000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  const result = platform === "win32"
    ? run("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command",
      "Get-CimInstance Win32_Process | ForEach-Object { [pscustomobject]@{ ProcessId = [int]$_.ProcessId; " +
      "ParentProcessId = [int]$_.ParentProcessId; CreationDate = $(if ($_.CreationDate) { $_.CreationDate.ToString('o') } else { '' }); " +
      "Name = [string]$_.Name } } | ConvertTo-Json -Compress"])
    : run("ps", ["-Ao", "pid=,ppid=,lstart=,comm="]);
  if (result && result.status === 0) table = platform === "win32" ? parseCim(result.stdout) : parsePs(result.stdout);
  const fresh = { at: now, table };
  snapshots.set(platform, fresh);
  return fresh;
}

/** `{ pid, ppid, start, comm }` for `pid`, or `null` when there is no such process. */
export function procStat(pid, root = process.platform === "linux" ? "/proc" : null) {
  const id = Number(pid);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  if (process.platform === "linux" && root) return linuxStat(id, root);
  const first = snapshot(process.platform);
  const hit = first.table.get(id);
  if (hit || Date.now() - first.at < 50) return hit ?? null;
  return snapshot(process.platform).table.get(id) ?? null;
}

export const procStart = pid => procStat(pid)?.start ?? null;

/** Whether `pid` is `root` itself or descends from it; `start` pins the pid to one process. */
export function descendsFrom(pid, root, start) {
  if (!Number.isSafeInteger(root) || root <= 0) return false;
  let at = pid;
  for (let i = 0; i < 64 && at > 1; i++) {
    const st = procStat(at);
    if (!st) return false;
    if (i === 0 && start && st.start !== start) return false;
    if (at === root) return true;
    at = st.ppid;
  }
  return false;
}
