/*
 * Pure helpers for the Sketch-A shell and right Agent panel (ticket 01): no DOM, no React,
 * directly tested by `test/shell-model.test.ts`.
 */
import type { MessageKey } from "../../lib/i18n.ts";

export type MarkTone = "waiting" | "running" | "done" | "idle";

export function paneToneOf(state: string | null | undefined, waiting = false): MarkTone {
  if (waiting || state === "blocked" || state === "waiting") return "waiting";
  if (state === "working" || state === "running") return "running";
  if (state === "done" || state === "finished") return "done";
  return "idle";
}

/** Expected-answer hint for a waiting agent row in the sidebar ("Needs you"), from the agent's own message. */
export function answerHintKeyOf(msg: string | undefined): MessageKey {
  if (!msg) return "shell.hintReply";
  const text = msg.toLowerCase();
  if (/\b(y\/n|yes\/no|proceed\??|allow\b|confirm\b|approve\b|continue\??)\b/.test(text)) return "shell.hintYesNo";
  if (/\b(choose|select|pick|option|1\.|\[1\])\b/.test(text)) return "shell.hintChoose";
  return "shell.hintReply";
}

/** Compact age like "38s", "2m", "14m", "2h", "3d"; null when the timestamp is missing or in the future. */
export function compactAge(sinceMs: number | null | undefined, now = Date.now()): string | null {
  if (sinceMs == null || !Number.isFinite(sinceMs)) return null;
  const deltaSec = Math.floor((now - sinceMs) / 1000);
  if (deltaSec < 0) return null;
  if (deltaSec < 60) return `${Math.max(1, deltaSec)}s`;
  const min = Math.floor(deltaSec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  return `${Math.floor(hr / 24)}d`;
}
