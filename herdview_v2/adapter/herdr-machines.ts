/*
 * Máy SSH của Herdr TUI trong adapter — trả lời `server.machines` (protocol/herdr-machines.ts).
 *
 * Nguồn duy nhất là Herdr: adapter chạy đúng hai lệnh read-only mà chính TUI dùng để hiển thị danh
 * sách máy — `herdr machine list --json` và `herdr machine status --json`. `status` kiểm kết nối SSH
 * nhưng KHÔNG hỏi mật khẩu (tài liệu `herdr machine status`: "Check saved machines without prompting
 * for authentication"), nên an toàn để chạy từ server. Không có lệnh ghi ở đây.
 *
 * Vì sao gọi CLI mà không đọc config của Herdr: Herdr chưa mở máy qua socket API (protocol 22, đo
 * 04/12), và format file lưu là việc của Herdr — đọc trộm sẽ lệch ngay khi nó đổi. CLI là hợp đồng.
 *
 * Luật an toàn (như adapter/git-run.ts): không shell, argv là mảng cố định; con không nhận TTY; giới
 * hạn thời gian và kích thước output; lỗi thô (đường dẫn, chuỗi kết nối ssh) chỉ vào log host, thiết
 * bị chỉ nhận câu đã lọc.
 *
 * Lỗi luôn là AdapterError có code:
 *   herdr_machines_unavailable (không có `herdr` / Herdr trả lời không phải JSON) · herdr_machines_timeout.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseHerdrMachines, type HerdrMachine } from "../src/lib/protocol/herdr-machines.ts";
import { AdapterError } from "./types.ts";

export type HerdrMachineRunner = (args: readonly string[]) => Promise<string>;

export interface HerdrMachinesOptions {
  /** Lệnh `herdr` (HERDVIEW_HERDR_BIN); mặc định tìm trên PATH. */
  herdrBin?: string;
  /** Môi trường gốc; mặc định process.env. */
  env?: NodeJS.ProcessEnv;
  /** Thay cách chạy lệnh (test). */
  run?: HerdrMachineRunner;
  now?: () => number;
  /** Thời gian giữ danh sách trước khi hỏi Herdr lại. */
  ttlMs?: number;
  log?: (line: string) => void;
}

const TIMEOUT_MS = 12_000;
const MAX_OUTPUT = 1024 * 1024;
const DEFAULT_TTL_MS = 10_000;
const MESSAGE_MAX = 300;

const exec = promisify(execFile);
const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error)).slice(0, MESSAGE_MAX);

/** Môi trường cho tiến trình con: giữ PATH/HOME/SSH_AUTH_SOCK, cấm mọi prompt tương tác. */
export function herdrEnv(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...base };
  delete env["HERDR_SESSION"];
  env["HERDR_NO_COLOR"] = "1";
  env["LC_ALL"] = "C";
  return env;
}

const defaultRunner = (bin: string, env: NodeJS.ProcessEnv | undefined, log: (line: string) => void): HerdrMachineRunner => async (args) => {
  try {
    // promisify(execFile) is the form that answers { stdout, stderr } as strings (as adapter/subagents.ts does).
    const { stdout } = await exec(bin, [...args], { env: herdrEnv(env ?? process.env), encoding: "utf8", timeout: TIMEOUT_MS, maxBuffer: MAX_OUTPUT, windowsHide: true });
    return stdout;
  } catch (error) {
    const code = (error as { killed?: boolean; signal?: string; killedBy?: string }).killed === true ? "herdr_machines_timeout" : "herdr_machines_unavailable";
    log(`herdr machines ${args.join(" ")}: ${errorText(error)}`);
    // execFile keeps what the child printed before it failed. `status` exits non-zero for a machine it
    // could not check, and that answer still says why — carry it, the caller decides what to do with it.
    const stdout = (error as { stdout?: unknown }).stdout;
    throw Object.assign(new AdapterError(code, code === "herdr_machines_timeout" ? "Herdr did not answer in time" : "Herdr did not list its machines"), { stdout: typeof stdout === "string" ? stdout : null });
  }
};

/** What a failed `status` still printed (execFile leaves it on the error); null when nothing readable came out. */
const printed = (error: unknown): string | null => {
  const stdout = (error as { stdout?: unknown } | null)?.stdout;
  return typeof stdout === "string" && stdout.trim() ? stdout : null;
};

interface Cache { at: number; machines: HerdrMachine[] }

export interface HerdrMachines {
  /** `server.machines {}` → `{ machines: HerdrMachine[] }`. */
  call(): Promise<{ machines: HerdrMachine[] }>;
}

export function createHerdrMachines(options: HerdrMachinesOptions = {}): HerdrMachines {
  const bin = options.herdrBin || options.env?.["HERDR_BIN_PATH"] || "herdr";
  const log = options.log ?? (() => {});
  const run = options.run ?? defaultRunner(bin, options.env, log);
  const now = options.now ?? (() => Date.now());
  const ttl = options.ttlMs ?? DEFAULT_TTL_MS;
  let cache: Cache | null = null;
  let inflight: Promise<{ machines: HerdrMachine[] }> | null = null;

  const read = async (): Promise<{ machines: HerdrMachine[] }> => {
    // `list` is the roster; `status` only adds reachability, so a failed status check must not hide the
    // machines. Herdr exits non-zero for a machine it could not check but still prints its answer — that
    // answer is kept (`error` in Herdr's words). Nothing printed: the machines are reported `unknown`.
    const [listRaw, statusRaw] = await Promise.all([
      run(["machine", "list", "--json"]),
      run(["machine", "status", "--json"]).catch((error: unknown) => { log(`herdr machines status: ${errorText(error)}`); return printed(error); }),
    ]);
    let list: unknown, status: unknown = null;
    try { list = JSON.parse(listRaw); } catch { throw new AdapterError("herdr_machines_unavailable", "Herdr did not list its machines"); }
    if (statusRaw !== null) { try { status = JSON.parse(statusRaw); } catch { status = null; } }
    const machines = parseHerdrMachines(list, status);
    cache = { at: now(), machines };
    return { machines };
  };

  return {
    async call() {
      if (cache && now() - cache.at < ttl) return { machines: cache.machines };
      if (inflight) return inflight;
      inflight = read().finally(() => { inflight = null; });
      return inflight;
    },
  };
}
