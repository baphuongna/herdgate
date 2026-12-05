# Lấy bằng chứng — mỗi báo cáo thuộc một request

## 1. Mục tiêu và việc của người vận hành

Trả lời được ba câu riêng: worker đã nói gì, runner đã kiểm *cái gì*, còn thiếu gì trước khi đưa cho cha. Chọn R1 rồi R2 của cùng worker, cho R1 trả về muộn: không một dòng R1 xuất hiện dưới R2. Thiếu reportHash, khác HEAD, verify chưa chạy, suite bắt buộc bị bỏ qua hoặc exit không rõ → **không hiện đã xác minh**.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-done`.
- `herdview/src/components/agents/SubagentDetail.tsx:41–53` có key chứa request nhưng gọi report chỉ với `{id}`; `herdview/src/lib/protocol/subagents.ts:68–76` nhận cả `requestId`. `herdview/src/components/agents/SubagentDetail.tsx:67–84` đã tách reply, progress và cờ cắt. `herdview/src/lib/protocol/subagents.ts:155–164` chỉ đặt head/reportHash/exit ở evidence **của worker**; không chứng minh chúng thuộc report lịch sử đang xem. Đừng ghép “gần nhất” để tô xanh.

## 3. Màn và bề mặt đích

### 3.1 Hồ sơ bằng chứng theo request
- Tavrix: `components/code-block`, `components/badge`
- Kit: `SectionHeader`, `Row`, `StatusPill`, `Sheet`, `Segmented`, `ErrorState`
- Mới: `EvidencePanel`

```
1440×900                                      390×844
[H > workflow > worker > R ▾][trạng thái]     [H · worker · R ▾][trạng thái]
[reply / progress, cờ cắt] [nguồn / verify]   [Báo cáo | Kiểm chứng]
[diff theo SHA] [suite chạy / bỏ qua / lỗi]    [nguồn · giờ][xem diff theo phần]
```
Mở từ Giao, Duyệt hoặc ID trong Học; khóa truy vấn `(hostId,workflowId,workerId,requestId,generation)`. Xóa report *và* chi tiết verify cũ ngay khi đổi ref, gửi `{id,requestId}`; so returned requestId và generation trước render. Không có requestId dùng màn chọn, không fallback latest. Lịch sử worker là ngữ cảnh: không quy event cho R nếu record thiếu liên kết. Report bị cắt vẫn đọc phần nhận, không hash phần reply. `results --verify` đối chiếu nguồn và ID của **câu trả lời** (`plugin/agents/README.md:156–162`); `verify` giữa các request ghim bằng chứng của **sản phẩm** lên worker, request kế tiếp có thể mang nó sang (`plugin/agents/README.md:404–417`). Hai phép kiểm không thay cho nhau.

Cột kiểm chứng ghi nguồn plugin/runner/Git, thời điểm, base và candidate SHA, tình trạng dirty, reportHash, exit, suite chạy/skip + lý do và phạm vi diff. Cần bản ghi verify **được nguồn tin cậy ràng buộc vào tuple + SHA + hash của report runner**, so HEAD/worktree hiện hành. `reportHash` ở đây là SHA-256 của bytes `report.json` của runner, kể cả LF cuối, không phải hash reply hay transcript (`herdview/scripts/verify.mjs:402–417`). Chỉ báo đã xác minh khi phía tin cậy đã đối chiếu digest, đây là lần chạy thật (dry-run có thể exit 0), exit 0, sạch hoặc snapshot đúng chính sách đã duyệt và không thiếu suite bắt buộc; trạng thái này **không** phải verdict hay release. Chưa có hợp đồng read cho runner → ghi thiếu và chỉ điểm cho cha kiểm ngoài web; không yêu cầu log thô/token/path tuyệt đối. `herdview/vendor/tavrix/code/components/badge/index.tsx:17–28` tách tone/dot/live: dùng nhãn chữ độc lập, không pulse cho trạng thái chưa biết.

## 4. Bảng trạng thái

| Trạng thái | Hồ sơ bằng chứng theo request |
|---|---|
| loading | Giữ khung hai cột, hiển thị ref đang nạp; mở metadata ID được nhưng không giữ reply trước hay enable bước duyệt. |
| empty | Có progress nhưng chưa reply → “Tiến độ, chưa phải kết quả”; không có cả hai → chưa có báo cáo, quay về request. Thiếu verify → nêu mục thiếu. |
| error | Report lỗi khác runner lỗi: giữ phần đọc được, ghi nguồn lỗi, cho đọc lại đúng request; không coi suite không đọc được là pass. |
| offline | Hiện phần đã được phép xem + mốc cuối nếu còn phiên; đánh dấu chưa tái đối chiếu SHA, không cho ghi hoặc dùng trạng thái xanh cũ. |
| readAct | read và act cùng đọc hồ sơ đã lọc; read không có nút chạy; act không tự cấp quyền runner/cha. Chỉ chuyển sang màn Duyệt để đối chiếu. |
| expiry | Xóa phần private, bỏ kết quả async đến muộn; hết cửa sổ không làm mất báo cáo bên plugin. |

## 5. Component viết mới

### EvidencePanel
- Gốc: `components/code-block` — `herdview/vendor/tavrix/code/components/code-block/index.tsx:54–60` phân biệt source và phần hiển thị; `herdview/vendor/tavrix/code/components/code-block/index.tsx:128–141` chỉ đưa vùng cuộn overflow vào Tab. Mượn vùng text giới hạn, không giả làm verifier. Dùng text node cho reply/diff, không thực thi HTML/link do worker đưa vào.
- Props: `refKey: RequestRef`, `report: ReportLoad`, `verification: VerifyLoad`, `currentHead: string | null`, `onReload: (ref: RequestRef) => void`, `onOpenDiff?: (ref: DiffRef) => void`. Không `?` là bắt buộc. ReportLoad mang returnedId/phase/outcome/truncated; VerifyLoad phân biệt absent, unavailable và bản ghi đã ràng buộc nguồn.
- Trạng thái: đang đọc; chỉ có tiến độ; báo cáo bị cắt; chưa có verify; sai ref/hash/HEAD; kiểm thất bại; đã xác minh; bản cũ
- A11y: region có heading mang request ID; đổi request focus heading và aria-busy khi đọc; Tab tới diff cuộn được, Esc về hàng request; chỉ thông báo kết quả kiểm một lần
- i18n: `ux.evidence.title`, `ux.evidence.progress`, `ux.evidence.partial`, `ux.evidence.missing`, `ux.evidence.mismatch`, `ux.evidence.failed`, `ux.evidence.verified`, `ux.evidence.skipped`, `ux.evidence.source`
- Cỡ và test: 150–220 dòng UI, mapper verify thuần riêng. Fixture report R1 muộn sau R2, cùng requestId trên host khác, report bị cắt nhưng có/không có hash chuẩn, exit null/1/0, skipped bắt buộc, HEAD vừa đổi. So sánh hash đầy đủ, không chỉ tiền tố thấy trên chip.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.evidence.title | Bằng chứng · request {id} | Evidence · request {id} |
| ux.evidence.progress | Tiến độ, chưa phải kết quả | Progress, not a final reply |
| ux.evidence.partial | Báo cáo hiển thị bị cắt | Displayed report is truncated |
| ux.evidence.missing | Thiếu bằng chứng: {field} | Missing evidence: {field} |
| ux.evidence.mismatch | Không khớp {field}; cần kiểm lại. | {field} mismatch; verify again. |
| ux.evidence.failed | Lần kiểm không đạt | Verification failed |
| ux.evidence.verified | Đã xác minh tại {sha}; chưa phải phán quyết. | Verified at {sha}; not a verdict. |
| ux.evidence.skipped | Suite bỏ qua: {name} · {reason} | Skipped suite: {name} · {reason} |
| ux.evidence.source | Nguồn: {source} · {time} | Source: {source} · {time} |

Tên trường SHA/hash/exit và suite là dữ liệu kỹ thuật, giữ nguyên. Dùng `agents5.detail.reply`, `agents5.detail.history` và copy đọc lại/Đích của kit/Shell.

## 7. Phone 390 px

Status + request ID trước, rồi reply hoặc progress; verify/diff ở tab thứ hai, không giấu cờ cắt sau menu. Tên/SHA dài có ngắt hoặc vùng text cuộn độc lập; có cách chọn/copy đầy đủ có chủ ý. Tất cả control 44×44; Tab/Enter/Esc, Back giữ request và vị trí danh sách, không biến thao tác đọc thành mở PTY.

## 8. Hiệu năng

Lazy panel/diff; chỉ đọc report của request được chọn, history có giới hạn. Adapter giới hạn reply/progress 4 000/2 000 ký tự (`herdview/src/lib/protocol/subagents.ts:262–278`); đừng tải toàn transcript để “bù”. Không socket/poll mới; `prefers-reduced-motion` bỏ fade/pulse. §4 INP p75 ≤200 ms, đóng sheet 20 lần heap về ≤+5 MiB sau GC.

## 9. Quyết định cần chủ repo chốt

- D10: Chốt bản ghi verify tối thiểu ràng buộc request, full SHA/hash, dirty, exit, bộ suite và nguồn đọc đã lọc; thiếu hợp đồng thì giữ trạng thái chưa xác minh, chuyển bước kiểm cho cha/runner.
- D09: Report và delivery chỉ là bằng chứng đầu vào; quyền verdict vẫn của cha gốc.
- D07: Căn cứ trực tiếp free, không nhúng terminal/log viewer hay dependency mới.

## 10. Cổng nghiệm thu UI

Firefox `s4-agents`, `ux-overlay`, `fleet`, `fit` trong `herdview/test/ui/manifest.json` là nền; bổ sung fixture 2 request đáp ngược thứ tự và SKIP/HEAD mismatch. Cây accessibility phải phân biệt heading reply/progress, đọc nguyên nhân chưa verify và không có CTA ghi ở read. Ảnh fixture 1440×900, 390×844, 200%, landscape, hai theme, che dữ liệu; chữ ≥4,5:1/focus ≥3:1. Frame-diff khi đóng panel về pane; suite board không thay test binding request.
