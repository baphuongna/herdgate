/*
 * LoopSnapshot trong adapter (D13, protocol/loop.ts): trả lời `loop.status` bằng cách đọc `state.json`
 * của plugin `dev.herdgate.loop` trên MÁY NÀY — đúng cách plugin và op Gate PWA đọc (plugin/loop/server/
 * index.mjs:26–64, plugin/server/index.mjs:960–998): cùng quy tắc thư mục, bỏ BOM, JSON object.
 *
 * Chỉ đọc, không ghi, không gọi Herdr, không đụng `plugin/**`. KHÔNG đọc `loop.log` (đuôi log có thể
 * chứa dữ liệu riêng; Herdview không cần). Thiếu hoặc không đọc được → `{ ok: false, error: "unknown" }`,
 * không ném, không bịa số. Host không có plugin vòng lặp → unknown → màn hiện "chưa biết".
 */
import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import type { LoopStatusResult } from "../src/lib/protocol/loop.ts";

export interface LoopStatusOptions {
  env?: NodeJS.ProcessEnv;
  /** `os.homedir()` mặc định. */
  home?: string;
  now?: () => number;
  log?: (line: string) => void;
}

/** Một file state lớn hơn thế không phải state của plugin (249 B đo 05/12); không đọc vô cớ. */
const MAX_STATE_BYTES = 64 * 1024;
const TEXT_MAX = 200;

/**
 * Các thư mục state có thể có, theo thứ tự ưu tiên — mỗi cách một quy tắc có thật:
 *   1–2. env dành riêng cho probe/test (HERDGATE_LOOP_STATE_DIR, HERDR_LOOP_STATE_DIR — op Gate PWA dùng);
 *   3.   HERDR_PLUGIN_STATE_DIR trỏ thẳng vào dir của plugin vòng lặp (quy tắc của plugin khi Herdr chạy nó);
 *   4.   anh em `dev.herdgate.loop` của HERDR_PLUGIN_STATE_DIR (quy tắc của publisher, chạy với dir plugin khác);
 *   5.   mặc định của plugin: ~/.local/state/herdgate-loop;
 *   6.   bố cục Herdr đo trên máy chủ 05/12: ~/.local/state/herdr/plugins/dev.herdgate.loop.
 * File `state.json` đầu tiên tồn tại thắng.
 */
export function loopStateCandidates(env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string[] {
  const out: string[] = [];
  const push = (dir: string | undefined): void => {
    if (!dir) return;
    const file = join(dir, "state.json");
    if (!out.includes(file)) out.push(file);
  };
  push(env["HERDGATE_LOOP_STATE_DIR"]);
  push(env["HERDR_LOOP_STATE_DIR"]);
  const pluginDir = env["HERDR_PLUGIN_STATE_DIR"];
  push(pluginDir);
  if (pluginDir) push(join(dirname(pluginDir), "dev.herdgate.loop"));
  push(join(home, ".local", "state", "herdgate-loop"));
  push(join(home, ".local", "state", "herdr", "plugins", "dev.herdgate.loop"));
  return out;
}

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() !== "" ? value.slice(0, TEXT_MAX) : null);
const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** Đọc một file state đã cho (thay được trong test); BOM bị bỏ như plugin vẫn làm từ C12. */
export function readLoopStateFile(path: string, now: number): LoopStatusResult {
  let raw: string;
  try {
    if (statSync(path).size > MAX_STATE_BYTES) return { ok: false, error: "unknown" };
    raw = readFileSync(path, "utf8");
  } catch {
    return { ok: false, error: "unknown" };
  }
  try {
    const st = JSON.parse(raw.replace(/^\uFEFF/, ""));
    if (!st || typeof st !== "object" || Array.isArray(st)) return { ok: false, error: "unknown" };
    const hold = typeof st["auditHold"] === "object" && st["auditHold"] !== null ? (st["auditHold"] as Record<string, unknown>) : null;
    return {
      ok: true,
      paneId: text(st["paneId"]),
      workspaceId: text(st["workspaceId"]),
      status: text(st["status"]) ?? "unknown",
      paused: st["paused"] === true,
      pausedBy: text(st["pausedBy"]),
      pausedAt: num(st["pausedAt"]),
      cycles: num(st["cycles"]) ?? 0,
      lastNudgeAt: num(st["lastNudgeAt"]),
      deferredUntil: num(st["deferredUntil"]),
      lastAuditAt: num(st["lastAuditAt"]),
      auditHold: hold
        ? { rules: Array.isArray(hold["rules"]) ? hold["rules"].filter((rule): rule is string => typeof rule === "string").map((rule) => rule.slice(0, TEXT_MAX)) : [], at: num(hold["at"]) }
        : null,
      observedAt: now,
    };
  } catch {
    return { ok: false, error: "unknown" };
  }
}

export interface LoopStatus {
  call(): LoopStatusResult;
}

export function createLoopStatus(options: LoopStatusOptions = {}): LoopStatus {
  const env = options.env ?? process.env;
  const home = options.home ?? homedir();
  const now = options.now ?? (() => Date.now());
  const log = options.log ?? (() => {});
  return {
    call() {
      for (const file of loopStateCandidates(env, home)) {
        const result = readLoopStateFile(file, now());
        if (result.ok) {
          log(`loop: state read from ${file}`);
          return result;
        }
      }
      log("loop: no plugin state found — unknown");
      return { ok: false, error: "unknown" };
    },
  };
}
