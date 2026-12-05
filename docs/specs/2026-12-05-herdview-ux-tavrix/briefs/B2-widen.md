# Handoff B2 — Mở rộng thiết kế cho đủ "full TavrixUI" (v2, cùng phiên, trên 12 file đã có)

Chủ repo (05/12): "dùng **full TavrixUI 268 component** đó để thiết kế các tính năng UI và UX, nếu trong đó
không có thì **base trên chúng để viết ra** UI/UX các tính năng 1 cách hoàn thiện nhất, **không được kiểm qua
loa cho có**"; và "hãy cho agent đó chạy tiếp session đó".

## Nghiệm thu B v1 của Cha (16:50, tại `57f056d4`)
- **Đạt:** `02-check.mjs` PASS; 12/12 file đúng 10 mục; 115 citation `file:dòng` đều trong giới hạn; 10 citation
  đọc thử đúng mã (ví dụ `SubagentDetail.tsx:41–53` gọi report chỉ với `{id}` trong khi `subagents.ts:68–76`
  nhận `requestId`); bảng trạng thái, copy vi/en, phone, quyết định D01–D13 đều có; `01-catalog-audit.findings.md`
  tốt. Giữ nguyên phần đúng.
- **Chưa đạt so với lời chủ repo — độ phủ catalog quá mỏng:** toàn thiết kế chỉ dùng **17 id TavrixUI**
  (14 `dùng`, 3 `có thể`) trong khi bản kiểm kê của chính bạn có 44 `dùng` + 116 `có thể`. Theo `fit` của bản
  kiểm kê, mỗi vùng có ứng viên riêng mà thiết kế không xét: Lấy bằng chứng có 8 mục `dùng`, 7 mục chưa dùng
  (`agent-findings`, `tool-call-card`…); Giao có 29 mục `có thể`, 0 được đánh giá; Duyệt 15, Vận hành 18, Học 21,
  Hành động 9, Tìm 3, Đọc 8, Kết nối 7, Phát hành 7. 21 bề mặt cho 12 vùng là quá ít cho "hoàn thiện nhất".
  Năm component mới chỉ dựa trên `badge`, `code-block`, `progress-tracker`, `breadcrumb` thay vì các mục
  chuyên biệt. Mỗi bề mặt chỉ liệt kê 1–2 id, không đủ thành phần để hiện thực.
- Kết luận: **cần bằng chứng thêm** — làm v2 trong lượt này.

## Việc của lượt này (sửa 12 file hiện có, `02-design-map.json`, `02-check.mjs`; không xoá phần đúng)
1. **Duệt catalog theo từng vùng.** Ứng viên của một vùng = mọi mục `dùng`/`có thể` trong `01-catalog-audit.json`
   mà `fit` nhắc vùng đó + các khối nền (`button`, `icon-button`, `tooltip`, `kbd`, `separator`, `skeleton`,
   `spinner`, `empty-state`, `card`, `badge`, `dialog`, `popover`, `dropdown-menu`, `context-menu`, `switch`,
   `checkbox`, `avatar`). Từ khoá vùng: Kết nối | Tìm | Đọc | Hành động | Tạo | Giao | (Lấy) bằng chứng | Duyệt
   (gộp) | Phát hành | Vận hành | Học | Shell/phone. Ghi từng ứng viên vào `areas[].catalogReview`:
   `{ id, verdictA, decision: "dùng" | "điều chỉnh" | "không", surface, reason, adaptation }`. Quy tắc:
   - `dùng`: phải xuất hiện trong một bề mặt của vùng đó, hoặc có lý do **riêng cho vùng** (dữ liệu, quyền,
     frame) — không lý do chung chung.
   - `có thể`: đối chiếu điều kiện ghi ở `fit`; có nguồn dữ liệu thật (nêu protocol/RPC/file) → dùng; thiết kế
     nêu được adapter/contract (ghi thành quyết định "cần core") → `điều chỉnh` kèm phác thảo; không thì `không`
     kèm lý do. Không dữ liệu mẫu trong bề mặt thật.
2. **Thiết kế sâu các vùng của factory bằng các mục chuyên biệt** — số bề mặt tối thiểu:
   - Giao (3): Brief cho cha · Cây workflow/request · Bàn giao theo làn (ai đang giữ việc gì).
   - Bằng chứng (3): Hồ sơ theo request · Dòng thời gian lượt chạy (tool, diff, commit) · Chỉ số (ngữ cảnh, chi phí).
   - Duyệt/gộp (3): Xác nhận · Trung tâm duyệt (theo request, verdict, SHA) · Diff và xung đột.
   - Phát hành (2): Checklist · Lịch sử phát hành. Học (3): Thay đổi và mốc · Xu hướng/số liệu · Ghi chú.
   - Vận hành (3): Machines/fleet · Sức khoẻ fleet · Hết hạn và phiên.
   - Hành động (3): Trả lời · Quyết định có cấu trúc · Trả lời nhanh.
   - Tìm (3), Đọc (2), Kết nối (2), Tạo (2), Shell (3). (Đã có giữ nguyên và bổ sung.)
   Ứng viên để xét (từ bản kiểm kê, không phải bắt buộc): `handoff-swimlanes`, `delegate-board`, `agent-lanes`,
   `agent-queue`, `agent-workbench`, `agent-crew`, `agent-handoff`, `approval-gates`, `permission-request`,
   `autonomy-dial`; `agent-findings`, `tool-call-card`, `trace-waterfall`, `tool-activity`, `run-transit`,
   `diff-timeline`, `commit-trail`, `context-window`, `token-budget`, `cost-waterfall`; `review-center`,
   `decision-table`, `decision-inbox`, `inline-diff`, `conflict-radar`, `root-cause-tree`; `progress-tracker`,
   `run-window`, `plan-vs-actual`, `scheduled-runs`; `trend-chart`, `stat-card`, `kpi-chart`, `agent-ledger`,
   `agent-recap`, `agent-loop`, `comment-thread`; `usage-meter`, `model-usage`, `running-now`, `latency-range`,
   `away-summary`, `notification-stack`; `approval-card`, `decision-card`, `parallel-attempts`,
   `message-actions`, `response-stream`, `cited-answer`; `command-menu`, `filter-menu`, `toggle-group`,
   `pagination`, `date-picker`, `hover-card`; `repo-map`, `code-block`, `scroll-area`, `reasoning-summary`;
   `stepper-form`, `project-card`, `prompt-library`; `setup-guide`, `tips-panel`, `resizable`, `kbd`.
3. **Thành phần đầy đủ của mỗi bề mặt** trong map: sáu lớp — bố cục, điều hướng, hiển thị dữ liệu, nhập liệu,
   trạng thái/phản hồi (tải, rỗng, lỗi, offline), xác nhận — mỗi lớp trỏ tới id catalog, recipe kit hoặc component
   mới; lớp nào không cần thì ghi `"không cần: <lý do>"`.
4. **Component mới dựa trên mục gần nhất**: dẫn lại `basedOn` cho 5 component đang có và component mới bổ sung:
   mục chuyên biệt gần nhất (có thể nhiều mục) + `file:dòng` phần mượn + vì sao không dùng thẳng mục đó.
   Ví dụ để xét: EvidencePanel ← `agent-findings` + `tool-call-card` + `card`; LoopStatus ← `agent-loop`;
   InputReceipt ← `thinking-loader`; TargetLabel ← `breadcrumb` + `profile-menu`.
5. **Cổng** — mở rộng `02-check.mjs` rồi chạy: (a) mỗi vùng `catalogReview` phủ **100%** ứng viên; (b) mọi
   ứng viên `dùng` được dùng hoặc có lý do riêng; (c) mỗi bề mặt đủ 6 lớp; (d) số bề mặt ≥ mức trên; (e) id
   `không`/`rỗng`/`gãy` chỉ qua `decisions`; (f) `basedOn` có citation trong giới hạn; (g) in **bảng phủ** theo
   vùng (ứng viên / đã xét / dùng / điều chỉnh / không) và tổng id duy nhất được dùng (theo verdict, theo
   section). Thêm 10 bản đồ lỗi qua stdin như lượt trước.

## Ràng buộc
- Như B: chỉ ghi trong `docs/specs/2026-12-05-herdview-ux-tavrix/`; không commit; không sửa code/kit/`vendor/`;
  không build/install; không đụng server/Herdr/pane; không mạng. Không đổi ba file A đã nghiệm thu.
- Mục `pro` vẫn chỉ là đề xuất kèm D07. Frame terminal: mọi đề cập tới file của frame đều vào `decisions`.
- Ước lượng 2–3 giờ. Mở lại nếu catalog hoặc bản kiểm kê bị cải chính.

## Trả lời cuối (một tin nhắn, `FINDINGS` ở dòng đầu)
Bảng phủ theo vùng; tổng id duy nhất được dùng (và so với 17 của v1); số bề mặt, số component mới; danh sách
quyết định (D01–D13 cập nhật, gộp); kết quả `02-check.mjs`; những gì vẫn "cần core"; phạm vi ghi đã trả lại.
