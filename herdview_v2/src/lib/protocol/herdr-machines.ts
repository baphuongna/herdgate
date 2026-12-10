/*
 * Máy SSH của Herdr TUI (`herdr machine …`) trên giao thức hv — phần dùng chung server ↔ client.
 *
 * Vì sao tồn tại: Herdr TUI tự quản một danh sách máy SSH (`herdr machine list`, lưu trong config của
 * Herdr), KHÁC với fleet của herdr-core (`machine.list` của hc). Socket API của Herdr (protocol 22,
 * 102 method, đo 04/12) không mở danh sách này — chỉ có lệnh CLI. Nên adapter chạy đúng lệnh read-only
 * mà TUI dùng (`herdr machine list --json` + `herdr machine status --json`), và trả về đây. Herdview
 * không tự lưu máy: nguồn duy nhất là Herdr.
 *
 * Chỉ đọc và chỉ liệt kê. Herdr chưa mở `machine reconnect/add/…` qua socket, nên thiết bị không thể
 * dial máy từ đây — UI chỉ cho biết máy có tới được không và lệnh để mở nó trong Herdr TUI.
 *
 * Ví dụ: device gửi rpc tui `server.machines {}`
 *   → adapter chạy `herdr machine list --json` → parseHerdrMachines → ghém `status --json`
 *   → { machines: [{ id, label, target, session, enabled, selected, reachable, error }] }.
 */

/** One read: the Herdr TUI's own saved SSH machines. `server.*` is the adapter's namespace (see hv.ts). */
export const HERDR_MACHINE_METHOD = "server.machines" as const;

/** What `herdr machine list --json` says about one saved machine (herdr 0.9.5, measured 04/12). */
export interface HerdrMachine {
  /** Herdr's permanent id for the machine (24 hex chars). */
  id: string;
  /** What the user calls it: `laptop`. */
  label: string;
  /** The ssh target: `herdgate-laptop`. */
  target: string;
  /** The Herdr session to open there (`default`). */
  session: string;
  /** Saved as enabled. */
  enabled: boolean;
  /** Marked as the one Herdr picks by default. */
  selected: boolean;
  /** From `status --json`: `reachable` | `unreachable` | `error` | `unknown` (null: status not read).
   * `error` is Herdr's own word for a check it could not finish (measured: no ssh-agent in a
   * systemd unit → "remote platform detection failed: Connection closed by UNKNOWN port 65535"). */
  status: "reachable" | "unreachable" | "error" | "unknown" | null;
  /** Why it is not reachable, in Herdr's words. */
  error: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null);

/** One row of `machine list --json`; null when Herdr did not name the fields the UI relies on. */
export function parseHerdrMachineListRow(value: unknown): Omit<HerdrMachine, "status" | "error"> | null {
  if (!isRecord(value)) return null;
  const id = text(value["id"]);
  const label = text(value["label"]);
  const target = text(value["target"]);
  if (!id || !label || !target) return null;
  return {
    id,
    label,
    target,
    session: text(value["session"]) ?? "default",
    enabled: value["enabled"] !== false,
    selected: value["selected"] === true,
  };
}

/** The words `machine status --json` uses; anything else is `unknown`, never guessed. */
function statusWord(value: unknown): HerdrMachine["status"] {
  return value === "reachable" || value === "unreachable" || value === "error" ? value : "unknown";
}

/**
 * Both answers as one list. `list` is the source of truth for which machines exist; `status` only
 * adds reachability for an id it names. Anything malformed is dropped, never repaired.
 */
export function parseHerdrMachines(list: unknown, status: unknown): HerdrMachine[] {
  const rows = Array.isArray(list) ? list : [];
  const states = new Map<string, { status: HerdrMachine["status"]; error: string | null }>();
  for (const row of Array.isArray(status) ? status : []) {
    if (!isRecord(row)) continue;
    const id = text(row["id"]);
    if (!id) continue;
    states.set(id, { status: statusWord(row["status"]), error: text(row["error"]) });
  }
  const out: HerdrMachine[] = [];
  for (const row of rows) {
    const machine = parseHerdrMachineListRow(row);
    if (!machine) continue;
    const state = states.get(machine.id);
    out.push({ ...machine, status: state?.status ?? "unknown", error: state?.error ?? null });
  }
  return out;
}

/**
 * The flat answer the adapter sends, read back on the device: the same rows, already merged and
 * filtered. Re-parsing them against an empty status would erase reachability, so rows are kept as
 * they are and only shape-checked.
 */
export function readHerdrMachines(result: unknown): HerdrMachine[] {
  if (!isRecord(result) || !Array.isArray(result["machines"])) return [];
  const out: HerdrMachine[] = [];
  for (const row of result["machines"]) {
    const base = parseHerdrMachineListRow(row);
    if (!base || !isRecord(row)) continue;
    out.push({ ...base, status: statusWord(row["status"]), error: text(row["error"]) });
  }
  return out;
}

/** True when `params` is empty or absent — `server.machines` takes no argument. */
export function isHerdrMachinesParams(params: unknown): boolean {
  return params === undefined || (isRecord(params) && Object.keys(params).length === 0);
}
