/*
 * StepDetail (agent-run-detail's step panel, §3.2): một mốc của dòng thời gian mở ra thành chỗ riêng —
 * ngay dưới dòng vừa bấm trên mọi bề rộng (§7: không lồng hai lớp modal) — và nói đúng những gì
 * `agents.timeline` mang.
 *
 * `agent-run-detail` mở bước ra "input/output + Copy" vì run của nó có chữ của từng lời gọi. Sự kiện của
 * Herdview thì không: biên của `agents.timeline` là id, giờ, tên tool, trạng thái, tên model/thinking, số
 * token trước nén và `detailRef` — không bao giờ là chữ, args, kết quả (src/lib/protocol/subagents.ts).
 * Nên phần "input/output" ở đây là bảng trường của chính sự kiện (đọc được, chép được), và `detailRef` là
 * một chỗ để đọc lại trong transcript, không phải nội dung được parse ra. Copy chép đúng những gì đang
 * hiện: bảng trường và chỗ đọc lại, mỗi dòng `field: value`.
 */
import { useEffect, useRef } from "react";
import { Copy } from "lucide-react";
import { useT, type MessageKey } from "@/lib/i18n";
import { toast } from "@/components/kit";
import type { SubagentRunEvent } from "@/lib/protocol/subagents";
import { durationText, storyOf, storyText, type StoryField } from "./timeline-model";

/** Giá trị rỗng khi nguồn không có gì: một gạch, không phải 0. */
const EMPTY = "—";

/** Giờ địa phương, cùng dạng với cột giờ của dòng. */
const clock = (iso: string | null): string => (iso == null ? EMPTY : new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));

/** Mốc đang mở: `null` là không mở gì. */
export interface StepSelection {
  event: SubagentRunEvent;
  /** Nhãn đang hiện trên dòng — để panel và dòng gọi cùng một tên. */
  label: string;
  depth: number;
}

const VALUE: Partial<Record<StoryField, (event: SubagentRunEvent, text: string) => string>> = {
  // Giờ hiện theo đồng hồ địa phương, cùng dạng với cột giờ của dòng; `durationMs` bằng thời lượng đọc được.
  startAt: (event) => clock(event.startAt),
  endAt: (event) => clock(event.endAt),
  durationMs: (event) => durationText(event.durationMs, event.startAt, event.endAt) ?? EMPTY,
};

function Body({ step, onClose }: { step: StepSelection; onClose: () => void }) {
  const { t } = useT();
  const { event } = step;
  const story = storyOf(event);
  const copy = async (text: string): Promise<void> => {
    // Chỉ báo "đã chép" khi clipboard nhận thật; lỗi thì để chọn chữ thủ công.
    try { await navigator.clipboard.writeText(text); toast({ tone: "ok", message: t("ux.timeline.step.copied") }); }
    catch { toast({ tone: "danger", message: t("ux.timeline.step.copyFailed") }); }
  };
  const source = event.detailRef === "" ? null : event.detailRef;
  return (
    <div className="hv-step" data-testid="timeline-step" data-kind={event.kind} data-status={event.status}>
      <p className="hv-step__head">
        <span className="hv-step__name">{step.label}</span>
        <span className="hv-a4-muted hv-step__time">{clock(event.startAt)}</span>
      </p>
      <section className="hv-step__section" aria-label={t("ux.timeline.step.story")}>
        <h4 className="hv-step__label">
          {t("ux.timeline.step.story")}
          <button type="button" className="hv-step__copy" onClick={() => void copy(storyText(event))} aria-label={t("ux.timeline.step.copy")}>
            <Copy size={12} aria-hidden="true" />
            <span>{t("ux.timeline.step.copy")}</span>
          </button>
        </h4>
        <dl className="hv-step__story" data-testid="timeline-step-story">
          {story.map((line) => (
            <div key={line.field} data-field={line.field}>
              <dt>{t(`ux.timeline.step.field.${line.field}` as MessageKey)}</dt>
              <dd>{VALUE[line.field]?.(event, String(line.value)) ?? String(line.value)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="hv-step__section" aria-label={t("ux.timeline.step.source")}>
        <h4 className="hv-step__label">
          {t("ux.timeline.step.source")}
          {source != null && (
            <button type="button" className="hv-step__copy" onClick={() => void copy(source)} aria-label={t("ux.timeline.step.copy")}>
              <Copy size={12} aria-hidden="true" />
              <span>{t("ux.timeline.step.copy")}</span>
            </button>
          )}
        </h4>
        {source == null
          ? <p className="hv-a4-muted">{t("ux.timeline.step.noSource")}</p>
          : <code className="hv-step__ref" data-testid="timeline-step-ref">{source}</code>}
      </section>
      <div className="hv-step__foot">
        <button type="button" className="hv-a4-btn" onClick={onClose}>{t("ux.timeline.step.close")}</button>
      </div>
    </div>
  );
}

export interface StepDetailProps {
  step: StepSelection | null;
  onClose: () => void;
}

/**
 * Panel bước, đặt NGAY DƯỚI dòng thời gian ở mọi bề rộng. Không lồng `Sheet` vào `Sheet`: sheet chi tiết
 * trên phone đã là một `<dialog>` modal, và hai `<dialog>` modal lồng nhau thì một lần Esc đóng cả hai (đo
 * được: `cancel`/`close` nổi qua mọi tổ tiên, bất kể portal). Nên trên phone bước mở ngay dưới dòng vừa
 * bấm — trong cùng sheet, cùng luồng cuộn, không có lớp thứ hai để đóng nhầm.
 */
export function StepDetail({ step, onClose }: StepDetailProps) {
  const { t } = useT();
  const heading = useRef<HTMLHeadingElement>(null);
  // Đổi bước khi panel đang mở: focus về tiêu đề của bước mới, đúng một lần mỗi lần đổi.
  const key = step?.event.eventId ?? null;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (key != null) heading.current?.focus();
  }, [key]);
  if (step == null) return null;
  return (
    <aside className="hv-step-panel" role="region" aria-label={t("ux.timeline.step")} data-testid="timeline-step-panel">
      <h3 className="hv-a4-label" tabIndex={-1} ref={heading}>{t("ux.timeline.step")}</h3>
      <Body step={step} onClose={onClose} />
    </aside>
  );
}
