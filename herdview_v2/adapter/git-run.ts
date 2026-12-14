/*
 * Chạy `git` (và `gh`) cho adapter git (blueprint §13.9, đợt 6) — một chỗ duy nhất spawn tiến trình.
 *
 * Vì sao tự spawn thay vì `execFile`: commit message và thân PR đi qua stdin (không bao giờ thành
 * argv), và output dài bị CẮT chứ không làm lệnh thất bại (diff 50 MB vẫn trả về 256 KiB đầu).
 *
 * Luật an toàn (học từ plugin/server/git-safe.mjs):
 *   - không shell: argv là mảng, mọi đối số đã được protocol/git.ts kiểm; file luôn đi sau `--`.
 *   - env: bỏ mọi GIT_* của tiến trình cha (GIT_DIR, GIT_WORK_TREE, GIT_CONFIG_* không thể đổi repo
 *     bị đọc), thêm GIT_TERMINAL_PROMPT=0 và GCM_INTERACTIVE=never — không bao giờ chờ người gõ mật
 *     khẩu trên host; LC_ALL=C để output ổn định cho bộ phân tích.
 *   - lệnh đọc: `-c core.fsmonitor=false -c core.hooksPath=` và GIT_OPTIONAL_LOCKS=0 — repo lạ không
 *     chạy được hook/daemon qua một lần đọc, và đọc không giành index.lock. Lệnh ghi giữ hook của repo
 *     (commit chạy pre-commit như khi người dùng tự gõ).
 */
import { spawn } from "node:child_process";
import { AdapterError } from "./types.ts";

export interface RunOptions {
  cwd: string;
  /** Lệnh đọc: thêm cờ chặn hook/fsmonitor và không giành khóa. */
  read: boolean;
  timeoutMs: number;
  /** Byte stdout tối đa giữ lại; phần sau bị bỏ và `truncated` = true. */
  maxBytes: number;
  input?: string;
  /** Mã thoát được coi là thành công (mặc định chỉ 0). `diff --no-index` trả 1 khi có khác biệt. */
  okCodes?: readonly number[];
}

export interface RunResult {
  stdout: string;
  stderr: string;
  code: number;
  truncated: boolean;
}

export type Runner = (bin: "git" | "gh", args: readonly string[], options: RunOptions) => Promise<RunResult>;

const STDERR_MAX = 16 * 1024;
const READ_CONFIG = ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=", "-c", "color.ui=false", "-c", "core.quotepath=false"];
const WRITE_CONFIG = ["-c", "color.ui=false", "-c", "core.quotepath=false"];

/** Môi trường của tiến trình con: giữ PATH/HOME/agent SSH…, bỏ GIT_*, cấm hỏi mật khẩu. */
export function gitEnv(base: NodeJS.ProcessEnv, read: boolean): NodeJS.ProcessEnv {
  const env = {} as NodeJS.ProcessEnv; // v2: Next types make NODE_ENV required
  for (const [key, value] of Object.entries(base)) {
    if (!/^GIT_/i.test(key)) env[key] = value;
  }
  env["GIT_TERMINAL_PROMPT"] = "0";
  env["GCM_INTERACTIVE"] = "never";
  env["GH_PROMPT_DISABLED"] = "1";
  env["GH_NO_UPDATE_NOTIFIER"] = "1";
  env["LC_ALL"] = "C";
  if (read) env["GIT_OPTIONAL_LOCKS"] = "0";
  return env;
}

/** argv đầy đủ cho git: cấu hình an toàn trước lệnh con. `gh` nhận nguyên args. */
export function gitArgv(args: readonly string[], read: boolean): string[] {
  return [...(read ? READ_CONFIG : WRITE_CONFIG), ...args];
}

/** Bỏ chuỗi byte UTF-8 dở dang ở cuối Buffer khi `stdout` bị cắt ở `maxBytes` (tránh `\uFFFD`). */
export function trimIncompleteUtf8(buf: Buffer): Buffer {
  if (buf.length === 0) return buf;
  let i = buf.length - 1;
  const floor = Math.max(0, buf.length - 4);
  while (i > floor && (buf[i]! & 0xc0) === 0x80) i -= 1;
  const lead = buf[i]!;
  const rem = buf.length - i;
  const expected =
    (lead & 0x80) === 0 ? 1
      : (lead & 0xe0) === 0xc0 ? 2
        : (lead & 0xf0) === 0xe0 ? 3
          : (lead & 0xf8) === 0xf0 ? 4
            : 0;
  return expected === 0 || rem < expected ? buf.subarray(0, i) : buf;
}

export function createRunner(base: NodeJS.ProcessEnv = process.env): Runner {
  return (bin, args, options) => new Promise<RunResult>((resolve, reject) => {
    const argv = bin === "git" ? gitArgv(args, options.read) : [...args];
    let child;
    try {
      child = spawn(bin, argv, { cwd: options.cwd, env: gitEnv(base, options.read), windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    } catch {
      reject(new AdapterError("git_unavailable", `${bin} could not be started on this host`));
      return;
    }
    const out: Buffer[] = [];
    let outBytes = 0;
    let truncated = false;
    let err = "";
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, options.timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      if (outBytes >= options.maxBytes) { truncated = true; return; }
      const room = options.maxBytes - outBytes;
      if (chunk.length > room) truncated = true;
      out.push(chunk.subarray(0, room));
      outBytes += Math.min(chunk.length, room);
    });
    child.stderr.on("data", (chunk: Buffer) => { if (err.length < STDERR_MAX) err += chunk.toString("utf8"); });
    child.on("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(error.code === "ENOENT"
        ? new AdapterError(bin === "gh" ? "git_tool_missing" : "git_unavailable", `${bin} is not installed on this host`)
        : new AdapterError("git_unavailable", `${bin} could not run`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) { reject(new AdapterError("git_timeout", `${bin} took longer than ${Math.round(options.timeoutMs / 1000)}s`)); return; }
      const raw = Buffer.concat(out);
      const stdout = (truncated ? trimIncompleteUtf8(raw) : raw).toString("utf8");
      resolve({ stdout, stderr: err.slice(0, STDERR_MAX), code: code ?? -1, truncated });
    });
    child.stdin.on("error", () => { /* tiến trình đóng stdin sớm: lỗi thật sẽ đến qua mã thoát */ });
    child.stdin.end(options.input ?? "");
  });
}
