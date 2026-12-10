/*
 * Bộ lọc làn của bảng Agents (học `blocks/mission-control` :135–146): một radiogroup "Tất cả · Cần bạn ·
 * Đang chạy · Xong việc · Rảnh · Chưa biết" có SỐ bên cạnh mỗi từ, roving ←/→, và **một** trạng thái lọc
 * chi phối cả bảng, dòng tóm tắt và các chip — không phải ba chỗ tự lọc lấy.
 *
 * Số đọc từ đúng những hàng bảng sẽ vẽ (`laneCounts` của `lib/client/agents-board.ts`), nên bộ lọc và bảng
 * không thể nói khác nhau. Nó ghi vào cùng ô lọc mà `FilterMenu` đang dùng (`state`), nên hai điều khiển
 * luôn cùng một sự thật: chọn làn ở đây thì ô "State" của menu cũng đổi, và ngược lại.
 *
 * Chỉ một làn một lúc (radio): một bảng "cần bạn HOẶC đang chạy" đọc được bằng cách bấm "Tất cả" rồi nhìn
 * hai làn — không cần một trạng thái thứ hai để diễn đạt điều đó.
 */
import { useT } from "@/lib/i18n";
import { LANE_WORD_KEY, PANE_LANES, type PaneLane } from "@/lib/client/pane-lane";
import type { LaneId } from "@/lib/client/agents-board";
import { Segmented, type SegmentOption } from "@/components/kit";

/** "all", or one lane. The counting shape `laneCounts` returns, narrowed to what the control draws. */
export type LanePick = "all" | PaneLane;

export interface LaneFilterProps {
  value: LanePick;
  counts: Record<LaneId, number> & { total: number };
  onChange: (next: LanePick) => void;
}

export function LaneFilter({ value, counts, onChange }: LaneFilterProps) {
  const { t } = useT();
  // Every lane is offered, empty ones included: "Finished 0" is a fact about the fleet, not a missing row.
  const options: SegmentOption<LanePick>[] = [
    { value: "all", label: t("agents4.lanes.all"), count: counts.total },
    ...PANE_LANES.map((lane) => ({ value: lane, label: t(LANE_WORD_KEY[lane]), count: counts[lane] })),
  ];
  return (
    <div className="hv-a4-lanes" data-testid="agents4-lanes">
      <Segmented<LanePick> label={t("agents4.lanes")} options={options} value={value} onChange={onChange} kind="radio" />
    </div>
  );
}
