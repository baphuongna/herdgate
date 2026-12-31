// Small, private files shared by the Codex and agy drivers: JSON state written atomically (0600),
// and a streaming reader for the JSONL transcripts those agents append to while they run.
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const MAX_SCAN = 64 * 1024 * 1024;
const CHUNK = 1024 * 1024;
const EDGE = 64;

export function writeJson(path, value, { mode = 0o600 } = {}) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const tmp = `${path}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
  try {
    writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { mode });
    renameSync(tmp, path);
  } catch (error) { rmSync(tmp, { force: true }); throw error; }
  return path;
}

export function readJson(path, fallback = null) {
  try {
    const value = JSON.parse(readFileSync(path, "utf8"));
    return value && typeof value === "object" ? value : fallback;
  } catch { return fallback; }
}

export function removeFile(path) { rmSync(path, { force: true }); }

/** SHA-256 of the up-to-64 bytes just before `offset` (of the empty string at 0). */
export function edgeHash(path, offset = 0) {
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fstatSync(fd);
    const end = Math.min(Number.isFinite(offset) ? offset : stat.size, stat.size);
    const start = Math.max(0, end - EDGE);
    const buffer = Buffer.alloc(end - start);
    let got = 0;
    while (got < buffer.length) {
      const n = readSync(fd, buffer, got, buffer.length - got, start + got);
      if (!n) break;
      got += n;
    }
    return createHash("sha256").update(buffer.subarray(0, got)).digest("hex");
  } finally { closeSync(fd); }
}

/**
 * Complete JSONL rows from byte `offset` onward, chunk by chunk; a torn last line is not delivered.
 * `visit({ value, start, end })` returns truthy to stop. Returns `{ stat, torn, limit }` (`stat` is the
 * descriptor's stat at open). Invalid JSON lines are skipped like a corrupt row is elsewhere.
 */
export function forEachRow(path, { offset = 0, maxScan = MAX_SCAN } = {}, visit) {
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fstatSync(fd);
    if (stat.size <= offset) return { stat, torn: false, limit: false };
    let carry = Buffer.alloc(0);
    let carryAt = offset;
    let read = 0;
    for (let at = offset; at < stat.size;) {
      const count = Math.min(CHUNK, stat.size - at);
      if (read + count > maxScan) return { stat, torn: carry.length > 0, limit: true };
      read += count;
      const chunk = Buffer.alloc(count);
      let got = 0;
      while (got < count) {
        const n = readSync(fd, chunk, got, count - got, at + got);
        if (!n) break;
        got += n;
      }
      const data = carry.length ? Buffer.concat([carry, chunk.subarray(0, got)]) : chunk.subarray(0, got);
      let from = 0;
      for (let nl = data.indexOf(10); nl >= 0; nl = data.indexOf(10, from)) {
        const start = carryAt + from;
        const end = carryAt + nl + 1;
        from = nl + 1;
        let value;
        try { value = JSON.parse(data.subarray(start - carryAt, nl).toString("utf8")); } catch { value = undefined; }
        if (value !== undefined && visit({ value, start, end })) return { stat, torn: false, limit: false };
      }
      carryAt += from;
      carry = from < data.length ? Buffer.from(data.subarray(from)) : Buffer.alloc(0);
      at += got;
      if (!got) break;
    }
    return { stat, torn: carry.length > 0, limit: false };
  } finally { closeSync(fd); }
}

/** Normalize a prompt the way TUIs do (CRLF, trailing spaces per line, outer whitespace). */
export const normalPrompt = text => String(text ?? "").replace(/\r\n?/g, "\n").split("\n")
  .map(line => line.replace(/[ \t]+$/, "")).join("\n").trim();

export function hashText(text) { return createHash("sha256").update(String(text)).digest("hex"); }
