/*
 * Insights › LoopStatus (D13, 02-design-learn.md §5): trạng thái vòng lặp của MỘT host, chỉ đọc — nhận
 * `LoopSnapshot | null` và tình trạng nguồn, vẽ chữ không chỉ màu; không nút pause/audit (Loop pause là
 * trạng thái host, không toggle từ client). Chỉ hiện trường `state.json` thật có: số chu kỳ luôn có;
 * "tạm dừng bởi" chỉ khi đang tạm dừng và plugin ghi ai; "lần nhắc kế tiếp" chỉ khi có `deferredUntil`;
 * audit: một vi phạm được giữ ≠ một lần xác nhận ≠ chưa có gì đáng tin (`auditUnknown`) — lỗi hạ tầng
 * audit không nằm trong state.json nên không bao giờ bị bịa thành "audit đạt" hay "lỗi".
 */
import { SectionHeader, StatusPill, type StatusPillProps } from "@/components/kit";
import { loopPhase } from "@/lib/protocol/loop";
import { LOOP_PHASE_WORD_KEY, loopRows, loopSourceLine } from "@/lib/client/loop-status";
import type { LoopReading } from "@/lib/client/loop-status";
import { useT } from "@/lib/i18n";

type Tone = NonNullable<StatusPillProps["tone"]>;

/** Nhãn không nhấp nháy (02 §5): chỉ vòng đang chạy có `live`; tạm dừng, xong, đứt, chưa biết là chữ đứng yên. */
const LIVE: Record<string, boolean> = { running: true };
const TONE: Record<string, Tone> = { running: "info", paused: "warning", done: "success", broken: "danger", unknown: "neutral" };

export type LoopStatusProps = {
  /** Tên host để tiêu đề mang đích (D01). */
  host: string;
  reading: LoopReading;
  testId?: string;
};

export function LoopStatus({ host, reading, testId }: LoopStatusProps) {
  const { t } = useT();
  const phase = loopPhase(reading.snapshot);
  return (
    <section className="hv-ins-section" aria-label={t("ux.learn.loop", { host })} data-testid={testId} data-phase={phase} data-source={reading.source}>
      <SectionHeader as="h3" label={t("ux.learn.loop", { host })} />
      <div className="hv-ins-toolbar">
        <StatusPill tone={TONE[phase]} label={t(LOOP_PHASE_WORD_KEY[phase])} live={LIVE[phase] ?? false} testId={testId ? `${testId}-phase` : undefined} />
        <span className="hv-ins-note" role="status" data-testid={testId ? `${testId}-source` : undefined}>{loopSourceLine(t, reading)}</span>
      </div>
      <dl className="hv-ins-facts">
        {loopRows(t, reading.snapshot).map(([label, value]) => (
          <div key={label} className="hv-ins-fact"><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
    </section>
  );
}
