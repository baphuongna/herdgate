"use client";

/*
 * Dòng của một request hỏng trong chi tiết (learn-usage 03, 03-spec §5): từ của lớp lỗi, rồi từ của mốc đặt
 * lại trong một <span> là nút duy nhất chạy đồng hồ (U5). `useClock` sống trong component con nên nhịp 30 s
 * chỉ vẽ lại span đó, không vẽ lại cả chi tiết — cùng hình với `Freshness` của UsageBlock. Lớp lỗi lạ giữ câu
 * chung `agents5.errorClass`; mốc không đọc được thì không có span.
 * K4 note: a plain inline line inside the `dd` of the facts `dl` — no kit item draws two words joined by a dot;
 * `badge` is a coloured pill (the class is a word, not a tone) and `alert` is a boxed notice.
 *
 * Read to understand, never copied: paseo/packages/app/src/usage/card.tsx:404-427 (the clock lives in its own
 * component so a tick re-renders one text node), orca/…/NativeChatUsageLimitCard.tsx:113-133 (the words change
 * by whether the reset is today — those words are `lib/client/reset-words.ts`).
 * Test: test/ui/usage-limit-firefox.mjs.
 */
import { TESTID } from "../../../scripts/testids.ts";
import { errorClassWord, resetLine } from "@/lib/client/reset-words";
import { useLang, useT } from "@/lib/i18n";
import { useClock } from "./evidence/use-clock.ts";

/** U5: the reset countdown ticks every 30 s and stops (a calm clock) once the reset is over a minute past. */
const TICK_MS = 30_000;
const CALM_AFTER_MS = 60_000;

function ResetWords({ resetAt, resetMs }: { resetAt: string; resetMs: number }) {
  const { t } = useT();
  const lang = useLang();
  const now = useClock(TICK_MS, Date.now() - resetMs <= CALM_AFTER_MS);
  const words = resetLine(t, resetAt, now, lang);
  return words === null ? null : <span data-testid={TESTID.agents.requestReset} className="tabular-nums">{words}</span>;
}

/** The class word, then (when `resetAt` parses) a separator and the one ticking span. */
export function RequestLine({ errorClass, resetAt }: { errorClass: string; resetAt: string | null }) {
  const { t } = useT();
  const resetMs = resetAt === null ? Number.NaN : Date.parse(resetAt);
  const reset = resetAt !== null && Number.isFinite(resetMs) ? { resetAt, resetMs } : null;
  return (
    <>
      {errorClassWord(t, errorClass)}
      {reset !== null && (
        <>
          {" · "}
          <ResetWords resetAt={reset.resetAt} resetMs={reset.resetMs} />
        </>
      )}
    </>
  );
}
