/*
 * LoopSnapshot cho màn Insights (D13): đọc `loop.status` của một host và đổi câu trả lời thành "đang đọc
 * gì". Thuần ở `loopReadingOf`; hook chỉ gọi RPC và giữ kết quả. Không pause, không audit, không ghi.
 */
import { useEffect, useState } from "react";
import { LOOP_STATUS_METHOD, loopAudit, loopPhase, readLoopStatus, type LoopAudit, type LoopPhase, type LoopSnapshot } from "../protocol/loop.ts";
import type { HostSession } from "./hosts.ts";
import type { MessageKey } from "../i18n.ts";

/** Nguồn đọc: đang đọc được · bản cũ (host không còn trả lời, giữ những gì đã đọc) · lỗi · chưa có nguồn. */
export type LoopSourceState = "ok" | "stale" | "error" | "unknown";

export interface LoopReading {
  snapshot: LoopSnapshot | null;
  source: LoopSourceState;
  error: string | null;
}

export const LOOP_POLL_MS = 30_000;
const NO_READING: LoopReading = { snapshot: null, source: "unknown", error: null };

/** Một câu trả lời của RPC, dạng rút gọn để hàm thuần không biết về transport. */
export type LoopAnswer =
  | { ok: true; result: unknown }
  | { ok: false; code: string | undefined; message: string };

/**
 * Câu trả lời này nói gì bên cạnh lần đọc trước:
 * - đọc được → `ok`;
 * - state thiếu/không đọc được → giữ bản đã đọc và nói là bản cũ; chưa có gì → `unknown` (host không có
 *   nguồn đọc cho vòng lặp), không bịa;
 * - adapter không biết method (runtime cũ) hoặc không có backend tui → host không có nguồn: `unknown`,
 *   hoặc bản cũ nếu từng đọc được;
 * - lỗi khác (mạng, timeout) → `error`, hoặc bản cũ kèm lý do.
 */
export function loopReadingOf(answer: LoopAnswer, prev: LoopReading, now: number): LoopReading {
  const stale = (error: string | null): LoopReading =>
    prev.snapshot ? { snapshot: prev.snapshot, source: "stale", error } : { snapshot: null, source: "unknown", error };
  if (answer.ok) {
    const result = readLoopStatus(answer.result, now);
    if (result.ok) return { snapshot: result, source: "ok", error: null };
    return stale(null);
  }
  if (answer.code === "unknown_method" || answer.code === "backend_unavailable") return stale(answer.message);
  return prev.snapshot ? { snapshot: prev.snapshot, source: "stale", error: answer.message } : { snapshot: null, source: "error", error: answer.message };
}

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

const time = (ms: number): string => new Date(ms).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** Từ của pha hiển thị (chạy · tạm dừng · xong · đứt · chưa biết) — khoá i18n, màn tự dịch. */
export const LOOP_PHASE_WORD_KEY: Record<LoopPhase, MessageKey> = {
  running: "ux.learn.running", paused: "ux.learn.paused", done: "ux.learn.done", broken: "ux.learn.broken", unknown: "ux.learn.unknown",
};

/** Dòng về nguồn: đọc lúc nào, bản cũ đọc lúc nào, lỗi vì sao, hay host không có nguồn. */
export function loopSourceLine(t: Translate, reading: LoopReading): string {
  const readAt = reading.snapshot ? t("ux.learn.readAt", { time: time(reading.snapshot.observedAt) }) : null;
  switch (reading.source) {
    case "ok": return readAt ?? t("ux.learn.readAt", { time: "—" });
    case "stale": return readAt ? `${t("ux.learn.stale")} ${readAt}` : t("ux.learn.stale");
    case "error": return reading.error ? `${t("ux.learn.sourceError")} ${reading.error}` : t("ux.learn.sourceError");
    case "unknown": return t("ux.learn.noLoop");
  }
}

function auditWord(t: Translate, audit: LoopAudit): string {
  if (audit.kind === "hold") return t("ux.learn.auditHold", { rules: audit.rules.join(", ") || "—", time: audit.at !== null ? time(audit.at) : "—" });
  if (audit.kind === "confirmed") return t("ux.learn.auditConfirmed", { time: time(audit.at) });
  return t("ux.learn.auditUnknown");
}

/** Những dòng thẻ hiện — chỉ trường state.json thật có; null khi chưa có bản đọc nào. */
export function loopRows(t: Translate, snapshot: LoopSnapshot | null): [string, string][] {
  if (!snapshot) return [];
  const rows: [string, string][] = [[t("ux.learn.cycles"), String(snapshot.cycles)]];
  if (snapshot.paused && snapshot.pausedBy) rows.push([t("ux.learn.pausedByLabel"), t("ux.learn.pausedBy", { who: snapshot.pausedBy })]);
  rows.push([t("ux.learn.nextNudgeLabel"), snapshot.deferredUntil !== null ? t("ux.learn.nextNudge", { time: time(snapshot.deferredUntil) }) : t("ux.learn.noNudge")]);
  rows.push([t("ux.learn.lastAudit"), auditWord(t, loopAudit(snapshot))]);
  return rows;
}

/** Host có backend Herdr TUI đang online không — `loop.status` đi qua backend đó. */
export function loopSourceOnline(host: HostSession | null): boolean {
  return host !== null && host.state.status === "online" && !!host.state.hello?.backends.some((backend) => backend.backend === "tui" && backend.online);
}

/** Đọc trạng thái vòng lặp của một host mỗi LOOP_POLL_MS trong khi host online; ngừng khi host rời đi. */
export function useLoopStatus(host: HostSession | null): LoopReading {
  const online = loopSourceOnline(host);
  const [reading, setReading] = useState<LoopReading>(NO_READING);
  useEffect(() => {
    if (!host || !online) {
      setReading(NO_READING);
      return;
    }
    let alive = true;
    const read = async (): Promise<void> => {
      try {
        const result = await host.rpc("tui", LOOP_STATUS_METHOD, {});
        if (alive) setReading((prev) => loopReadingOf({ ok: true, result }, prev, Date.now()));
      } catch (error) {
        if (!alive) return;
        const code = (error as { code?: string }).code;
        setReading((prev) => loopReadingOf({ ok: false, code, message: error instanceof Error ? error.message : String(error) }, prev, Date.now()));
      }
    };
    void read();
    const every = window.setInterval(() => void read(), LOOP_POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(every);
    };
  }, [host, online]);
  return reading;
}
