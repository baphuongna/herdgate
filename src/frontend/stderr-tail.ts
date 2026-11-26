import { stripVTControlCharacters } from "node:util";

const MAX_BYTES = 2048;
// Drop the whole line, including filesystem errors that quote a handoff path.
const SENSITIVE = /[a-f0-9]{64}|x-herdgate|\.proxy-handoff-|HERDGATE_PROXY_SECRET_FILE/i;

export function createStderrTail() {
  const lines: { text: string; bytes: number }[] = [];
  let size = 0;
  let pending = "";
  let oversize = false;

  function finishLine() {
    if (!oversize && !SENSITIVE.test(pending)) {
      const text = stripVTControlCharacters(pending).replace(/\p{C}|\p{Zl}|\p{Zp}/gu, "").trim();
      if (text && !SENSITIVE.test(text)) {
        const bytes = Buffer.byteLength(text) + 1;
        if (bytes <= MAX_BYTES) {
          while (size + bytes > MAX_BYTES) size -= lines.shift()!.bytes;
          lines.push({ text, bytes });
          size += bytes;
        }
      }
    }
    pending = "";
    oversize = false;
  }

  return {
    append(chunk: string) {
      for (let start = 0; start < chunk.length;) {
        const newline = chunk.indexOf("\n", start);
        if (!oversize) {
          pending += chunk.slice(start, newline === -1 ? undefined : newline);
          // Drop the entire oversized line: a truncated suffix might expose a fragment
          // of a credential or bypass the full-line filter when chunks are split.
          if (Buffer.byteLength(pending) > MAX_BYTES) { pending = ""; oversize = true; }
        }
        if (newline === -1) break;
        finishLine();
        start = newline + 1;
      }
    },
    finish() { finishLine(); return lines.map(({ text }) => text).join("\n"); },
  };
}
