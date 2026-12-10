/*
 * Insights › Milestones (O9-6c, Luật 2–5): dây mốc của host, mới nhất trước, 50 dòng mỗi lần đọc. Mỗi dòng
 * là một nút mở sheet ĐÚNG ID của dòng đó; lọc theo nhóm chỉ chạy trên các dòng đã tải (không RPC); ngoại
 * tuyến giữ dây và nói "đã quan sát lúc …"; `source.skipped` được nói ra chứ không giấu.
 *
 * Luật 4 — sheet đúng ID: dòng phát hành mở `ReleaseChecklist` của chính `releaseId`; dòng
 * request/verdict/verify mở `ReviewRequestSheet` với ĐÚNG `{ workerId, requestId }` (sheet tự đọc
 * `agents.report` bằng hai id đó); dòng thiếu id thì nói "nguồn không truy xuất được" — không mở sheet
 * khác, không lấy mốc gần nhất thay thế. Đích do `sheetTargetOf` quyết, và nó chỉ đọc trường của dòng.
 */
import { useMemo, useState } from "react";
import { Copy } from "lucide-react";
import { Empty, ErrorState, Loading, Row, RowAction, SectionHeader, Segmented, Sheet, toast, WorthALook } from "@/components/kit";
import { useT } from "@/lib/i18n";
import {
  MILESTONE_GROUPS, sheetTargetOf, type MilestoneGroup, type MilestoneLine,
} from "@/lib/client/insights-milestones";
import { compareWorth, milestoneFinding } from "@/lib/client/insights-worth";
import { ReleaseChecklist } from "@/components/release/ReleaseChecklist";
import { ReviewRequestSheet } from "@/components/agents/review/ReviewRequestSheet";
import { reviewSummaryOf } from "@/components/agents/review/review-summary";
import { useMilestones } from "./use-milestones";
import type { MilestoneKind } from "@/lib/protocol/milestones";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Tên bảy loại mốc (Luật 6). */
const KIND_KEY = {
  request: "insights.milestones.kind.request",
  verdict: "insights.milestones.kind.verdict",
  verify: "insights.milestones.kind.verify",
  "release.recorded": "insights.milestones.kind.recorded",
  "release.proof": "insights.milestones.kind.proof",
  "release.deploy": "insights.milestones.kind.deploy",
  "release.approval": "insights.milestones.kind.approval",
} as const satisfies Record<MilestoneKind, string>;

/** Năm nhóm lọc (Luật 3). */
const GROUP_KEY = {
  all: "insights.milestones.group.all",
  request: "insights.milestones.group.request",
  verdict: "insights.milestones.group.verdict",
  verify: "insights.milestones.group.verify",
  release: "insights.milestones.group.release",
} as const satisfies Record<MilestoneGroup, string>;

/** Giờ đọc được của TRÌNH DUYỆT; ISO đầy đủ nằm ở `title` (§Luật 2). Không năm, không giây: một dây mốc
 * liền mạch không cần năm, và giây làm nhãn nhảy theo từng mốc mà không thêm gì đọc được. */
const dayWords = (ms: number): string =>
  new Date(ms).toLocaleString(undefined, {
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });

const clockWords = (ms: number): string => new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

/** Một dòng dây: nút mở sheet, `meta` là phần đọc được thứ hai, `actions` là chép id đầy đủ (Luật 2). */
function MilestoneItem({ line, hostName, tr, onPick }: {
  line: MilestoneLine;
  hostName: string | null;
  tr: Translate;
  onPick: () => void;
}) {
  const { t } = useT();
  const status = line.status ?? line.label ?? null;
  // Chỉ báo "đã chép" khi clipboard nhận thật; lỗi thì để người dùng chọn chữ thủ công.
  const copy = async (): Promise<void> => {
    try { await navigator.clipboard.writeText(line.copyId); toast({ tone: "ok", message: t("ux.evidence.copied") }); }
    catch { toast({ tone: "danger", message: t("ux.evidence.copyFailed") }); }
  };
  // Loại + trạng thái là câu đọc được; nhãn dòng vẫn là thời điểm để dây đọc như một chuỗi mốc.
  const meta = [
    tr(KIND_KEY[line.kind]),
    status,
    line.environment,
    hostName,
    line.shortId,
  ].filter((part): part is string => typeof part === "string" && part !== "").join(" · ");
  return (
    <li className="hv-ins-milestones__item" data-kind={line.kind} data-group={line.group} title={line.at}>
      <Row
        // Nhãn dòng là giờ đọc được của trình duyệt; `title` của `li` là ISO, rê/chạm đọc được mốc chính xác
        // thay vì một giờ đã làm tròn.
        label={dayWords(line.atMs)}
        meta={meta}
        actions={
          // `RowAction`, không phải `CopyAction`: đây là hành động của dòng, ở khay `.hv-row__actions` —
          // khay đó co theo nội dung. `CopyAction` là widget bong bóng chat: `.ui-mac` mang
          // `container-type: inline-size` nên góp 0 px intrinsic, khay co về 0 và nút rơi ra ngoài khối.
          <RowAction
            label={t("insights.milestones.copy", { id: line.copyId })}
            icon={<Copy size={13} aria-hidden="true" />}
            onSelect={() => void copy()}
            testId="ins-milestones-copy"
          />
        }
        onPick={onPick}
        testId="ins-milestones-row"
        data-id={line.id}
        data-copy-id={line.copyId}
      />
    </li>
  );
}

export function MilestonesTab({ online }: { online: boolean }) {
  const { t } = useT();
  const tr = t as unknown as Translate;
  const milestones = useMilestones(online);
  const load = milestones.load;
  const stream = load.phase === "ready" ? load.stream : null;
  // Dòng đang chọn, KHÔNG phải id của nó: sheet cần đủ trường để biết nó là release hay request. Đóng sheet
  // là `null`, nên lần đọc sau không mở lại gì (route theo ID là lát khác).
  const [picked, setPicked] = useState<MilestoneLine | null>(null);
  const target = picked === null ? null : sheetTargetOf(picked);
  // Host chỉ được nêu khi đang xem nhiều host (Luật 2): một host thì tên host là nhiễu.
  const hosts = useMemo(() => {
    const seen = new Set<string>();
    for (const line of stream?.lines ?? []) seen.add(line.hostId);
    return seen;
  }, [stream]);
  const manyHosts = hosts.size > 1;
  // Nút "Tải thêm" chỉ có khi trang cuối đọc được và còn con trỏ, và không khi dây đang lỗi (`invalid`):
  // `canLoadMore` là nguồn duy nhất của câu "còn trang sau", không phải một `nextCursor` còn sót.
  const more = milestones.more && stream !== null && stream.error === null;
  // The findings of the wire that has been READ — the same rows under it, so the block never claims a row the
  // list is not showing. A milestone's own status word decides its kind (`milestoneFinding`), and a row that
  // did not end badly is not listed: a page that lists everything is not a filter.
  const worth = useMemo(() => (stream?.lines ?? []).flatMap((line) => {
    const kind = milestoneFinding(line.status ?? line.label);
    if (kind === null) return [];
    return [{
      id: `ms-${line.hostId}-${line.id}`,
      kind,
      // The line says what the milestone ended as; the second line says which milestone and where it is.
      line: line.status ?? line.label ?? "",
      detail: [tr(KIND_KEY[line.kind]), line.environment, manyHosts ? line.hostId : null, line.shortId]
        .filter((part): part is string => typeof part === "string" && part !== "").join(" · "),
      onOpen: () => setPicked(line),
      openLabel: t("kit.worth.openMilestone", { id: line.copyId }),
      // The wire is newest-first; this block ranks by what costs most to ignore, inside a kind by time —
      // the same rule Overview and Activity use, from the same function.
      at: line.atMs,
    }];
  }).sort(compareWorth).map(({ at: _at, ...row }) => row), [stream, manyHosts, tr, t]);
  const skipped = stream === null ? 0 : stream.skipped;
  const observed = milestones.observedAt;
  return (
    <div className="hv-ins-milestones" data-testid="ins-milestones">
      <header className="hv-ins-toolbar">
        <Segmented<MilestoneGroup>
          label={tr("insights.milestones.groupLabel")}
          options={MILESTONE_GROUPS.map((value) => ({ value, label: tr(GROUP_KEY[value]) }))}
          value={milestones.group}
          onChange={(next) => milestones.setGroup(next)}
          testId="ins-milestones-group"
        />
        {stream !== null && (
          <p className="hv-ins-note" data-testid="ins-milestones-loaded">
            {tr("insights.milestones.inLoaded", { n: milestones.loaded })}
          </p>
        )}
      </header>

      {load.phase === "offline" && (
        <Empty
          message={tr("insights.milestones.offlineNever")}
          text={tr("insights.milestones.offlineWhy")}
          art="offline"
          testId="ins-milestones-offline"
        />
      )}
      {load.phase === "loading" && <Loading rows={4} testId="ins-milestones-loading" />}
      {load.phase === "error" && (
        <ErrorState
          what={tr("insights.milestones.bridgeError")}
          why={load.message === "invalid" ? tr("insights.milestones.invalidWhy") : load.message}
          next={{ label: tr("insights.milestones.reread"), onSelect: milestones.reread }}
          testId="ins-milestones-error"
        />
      )}
      {stream !== null && stream.lines.length === 0 && (
        <Empty
          message={tr("insights.milestones.empty")}
          text={tr("insights.milestones.emptyWhy")}
          art="quiet"
          action={<button type="button" className="hv-ins-milestones__act" onClick={milestones.reread}>{tr("insights.milestones.reread")}</button>}
          testId="ins-milestones-empty"
        />
      )}
      {stream !== null && stream.lines.length > 0 && milestones.lines.length === 0 && (
        <p className="hv-ins-note" data-testid="ins-milestones-filtered">{tr("insights.milestones.filtered", { n: milestones.loaded })}</p>
      )}
      {/* Only when something actually ended badly: this tab's body is the stream itself, and an empty block
          above it would be a second heading saying nothing. */}
      {worth.length > 0 && (
        <WorthALook
          rows={worth}
          title={t("kit.worth.title")}
          emptyMessage={t("kit.worth.empty")}
          emptyText={t("kit.worth.emptyWhy")}
          testId="ins-worth-milestones"
        />
      )}
      {stream !== null && milestones.lines.length > 0 && (
        <section className="hv-ins-section" aria-label={tr("insights.milestones.tab")}>
          <SectionHeader as="h3" label={tr("insights.milestones.tab")} />
          <ol className="hv-ins-milestones__list" data-testid="ins-milestones-list">
            {milestones.lines.map((line) => (
              <MilestoneItem
                key={`${line.hostId}\u0000${line.id}`}
                line={line}
                hostName={manyHosts ? line.hostId : null}
                tr={tr}
                onPick={() => setPicked(line)}
              />
            ))}
          </ol>
        </section>
      )}
      {skipped > 0 && (
        <p className="hv-ins-note" data-testid="ins-milestones-skipped">{tr("insights.milestones.skipped", { n: skipped })}</p>
      )}
      {stream !== null && stream.error === null && stream.lines.length > 0 && (
        <div className="hv-ins-milestones__foot">
          {more && (
            <button type="button" className="hv-ins-milestones__act" onClick={milestones.loadMore} disabled={milestones.busy} data-testid="ins-milestones-more">
              {tr("insights.milestones.more")}
            </button>
          )}
          <button type="button" className="hv-ins-milestones__act" onClick={milestones.reread} disabled={milestones.busy} data-testid="ins-milestones-reread">
            {tr("insights.milestones.reread")}
          </button>
        </div>
      )}
      {stream !== null && stream.lines.length > 0 && !online && (
        <p className="hv-ins-note" data-testid="ins-milestones-stale">
          {/* Không có mốc đọc được thì không có câu "quan sát lúc": nói đúng cái đang biết. */}
          {observed === null ? tr("insights.milestones.offlineNever") : tr("insights.milestones.stale", { time: clockWords(observed) })}
        </p>
      )}
      <MilestoneSheet picked={picked} target={target} onClose={() => setPicked(null)} />
    </div>
  );
}

/**
 * Sheet của dòng đang chọn. Ba nhánh, không nhánh nào đoán: `release` → `ReleaseChecklist` của đúng
 * `releaseId`; `review` → `ReviewRequestSheet` với đúng hai id (nó tự đọc `agents.report`); `null` (dòng
 * thiếu id) → một sheet nói nguồn không truy xuất được, và KHÔNG mở hộ sheet nào khác.
 */
function MilestoneSheet({ picked, target, onClose }: {
  picked: MilestoneLine | null;
  target: ReturnType<typeof sheetTargetOf>;
  onClose: () => void;
}) {
  const { t } = useT();
  if (target === null) {
    return (
      <Sheet open={picked !== null} onOpenChange={(next) => { if (!next) onClose(); }} title={t("insights.milestones.gone")} testId="ins-milestones-gone">
        {picked !== null && (
          <div className="hv-ins-milestones__gone" data-testid="ins-milestones-gone-body" data-id={picked.id} tabIndex={-1} data-autofocus>
            <p className="hv-ins-note">{t("insights.milestones.goneWhy")}</p>
          </div>
        )}
      </Sheet>
    );
  }
  if (target.kind === "release") {
    // `key`: mỗi dòng một lần mount, nên hồ sơ của dòng trước không nằm lại sau khi mở dòng khác.
    return <ReleaseChecklist key={`${picked?.hostId ?? ""}\u0000${picked?.id ?? ""}`} releaseId={target.releaseId} onClose={onClose} />;
  }
  return (
    <ReviewRequestSheet
      key={`${picked?.hostId ?? ""}\u0000${picked?.id ?? ""}`}
      row={reviewSummaryOf(
        { workflowId: picked?.workflowId ?? null, workerId: target.workerId, requestId: target.requestId },
        picked?.at ?? null,
      )}
      note={t("insights.milestones.sheetNote")}
      onClose={onClose}
    />
  );
}
