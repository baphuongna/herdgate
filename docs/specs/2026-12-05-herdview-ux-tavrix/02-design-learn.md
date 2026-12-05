# Học — tìm lại lý do, không chỉ đếm việc đã xong

## 1. Mục tiêu và việc của người vận hành

Từ Insights biết điều gì thay đổi **so với lần xem có thể so sánh**, ghi bài học cá nhân, lần lại request → verify → verdict → release. Reload sau một accept và một reject vẫn mở được đúng hồ sơ theo ID, không đoán từ tên pane hay release gần nhất. Tách ghi chú thiết bị khỏi nguồn sự thật của tổ chức. Lỗi hạ tầng audit của loop không bao giờ hiện audit đạt.

## 2. Hôm nay

- Chẩn đoán: `P1-done`, `P1-máy`, `P0-đích`.
- `herdview/src/components/insights/InsightsView.tsx:28–35` có Overview/Activity/Notes/Lab; `herdview/src/components/insights/NotesTab.tsx:60–82` giữ notes trong pref thiết bị theo pane và cắt theo số tối đa. `herdview/src/lib/client/insights-map.ts:49–57` ánh xạ idle khác done; `herdview/src/lib/client/insights-map.ts:347–354` chỉ đếm done nếu backend báo done. Đây vẫn là số **pane**, không phải số request có verdict. `src/web/app.js:1828` và `plugin/server/index.mjs:960–962` nói về `loop.status` của **Gate PWA**, không chứng minh Herdview có quyền đọc loop.

## 3. Màn và bề mặt đích

### 3.1 Thay đổi và mốc quyết định
- Tavrix: `components/change-summary`, `components/badge`
- Kit: `MetricChanges`, `SectionHeader`, `Row`, `StatusPill`, `Sheet`, `Empty`
- Mới: `LoopStatus`

```
1440×900                                    390×844
[H · phạm vi · từ mốc T][loop · nguồn]      [H ▾][T → nay]
[thay đổi xác nhận][verify / verdict / rel] [thay đổi][mốc theo ID]
[mốc → request hoặc release chính xác]      [loop → lý do, mốc cuối]
```
Baseline gồm hostId, tập backend current, bộ lọc, thời điểm và counts có kiểu; chỉ so hai snapshot đủ và cùng phạm vi. Lần đầu/chưa thể so thì nói vậy, không delta 0. Hiển thị pane chờ/rảnh riêng với request có verdict và release đã probe. `herdview/vendor/tavrix/code/components/change-summary/index.tsx:14–30` nhận `changes` có label, change, tone; `herdview/vendor/tavrix/code/components/change-summary/index.tsx:50–68` vẽ dt/dd và text cạnh icon. Recipe Insights hiện có nhận changes/period nhưng giữ title tiếng Anh (`herdview/src/components/kit/insights/Everyday.tsx:74–78`); chuyển title qua từ điển khi triển khai hoặc trình bày dt/dd trong view. Dùng delta trung tính trừ khi có tiêu chí rõ, không coi ít pane chờ hơn là hiệu quả công việc.

Chỉ mục sự kiện đề xuất chứa ID mờ không credential: `{hostId,workflowId,workerId,requestId,kind,releaseId?,sourceRef,at}`. Ghim link đến nguồn chứ không sao chép tài liệu riêng; resolve lại đúng nguồn và quyền khi mở sau reload. Verdict của cha, verify của runner và release của owner được tra theo đúng ID; source hết retention → giữ lý do không truy xuất được, không tìm một release khác thế chỗ. Loop là ô **chỉ đọc**, chưa có hợp đồng Herdview thì hiện thiếu nguồn, không đem sample từ Lab sang.

### 3.2 Ghi chú cá nhân theo đích
- Tavrix: `components/comment-thread`
- Kit: `Row`, `Field`, `Composer`, `Sheet`
- Mới: —

```
1440×900                                    390×844
[Đích + ref đang xem][ghi chú thiết bị]      [Đích · Chỉ trên thiết bị này]
[danh sách mốc]        [nháp / lưu]         [ghi chú và link nguồn][nháp]
```
Mượn model `messages` có id, text, createdAt (`herdview/vendor/tavrix/code/components/comment-thread/index.tsx:15–37`), **không** mượn hành vi: source append message local trước callback (`herdview/vendor/tavrix/code/components/comment-thread/index.tsx:94–111`). Dùng danh sách text + Composer kit, không AI reply. Chọn đích tường minh `{hostId,paneKey,requestId?/releaseId?}`; không gắn note cho pane tiếp theo khi pane gốc biến mất. Trước lưu nói chỉ ở thiết bị này; opt-in, giới hạn đề xuất 200 note mỗi hồ sơ thiết bị, thông báo trước khi bỏ note cũ. Nếu cửa sổ chia sẻ chưa có namespace người dùng cách ly thì không đọc/ghi kho note bền của origin; chỉ dùng nháp trong RAM và nói sẽ mất khi đóng. Không tự lưu report/scrollback/credential. Note thiếu host từ bản cũ để riêng, chỉ gắn lại bằng tay; không nhập vào chỉ mục bằng chứng.

## 4. Bảng trạng thái

| Trạng thái | Thay đổi và mốc quyết định | Ghi chú cá nhân theo đích |
|---|---|---|
| loading | Giữ khung nguồn/mốc; cho tìm theo ID sẵn có, chưa vẽ delta khi chưa đủ snapshot. | Giữ đích, đợi kho thiết bị; không tạm hiển thị note của host trước. |
| empty | Lần xem đầu: chưa có mốc so. Không nguồn loop/release khác với nguồn trả không có sự kiện; mở hồ sơ theo ID nếu biết. | Chưa có note ở đích này: cho xem mốc thật; chỉ mở nháp khi phù hợp policy lưu cá nhân. |
| error | Audit/runner hỏng: nêu nguồn lỗi và thời điểm, đọc lại; ref không còn thì không chọn ref khác cùng tên. | Storage bị chặn/đầy: giữ nháp trong form, báo chưa lưu và cho chép có chủ ý; không đánh dấu đã lưu. |
| offline | Giữ mốc đã phép xem cùng last-confirmed; không tính delta mới hay suy loop đã dừng. | Chỉ xem note thiết bị tại đích đã xác nhận, không đồng bộ host hoặc lưu ngầm nháp đang gõ. |
| readAct | Hai scope chỉ xem timeline/loop đã lọc; không pause/resume/audit hay ra verdict ở đây. | read chỉ đọc, không nút lưu/sửa; act + opt-in mới hiện lưu thiết bị. Note không phải tác vụ, không thay verdict. |
| expiry | Che dữ liệu cửa sổ; sau đăng nhập phải resolve lại sourceRef, không phô hồ sơ qua history. | Khóa vùng note, bỏ nháp tạm; nơi nhớ trên thiết bị không được mặc định chia sẻ cho người mở phiên sau. |

## 5. Component viết mới

### LoopStatus
- Gốc: `components/badge` — `herdview/vendor/tavrix/code/components/badge/index.tsx:19–28` tách tone và live; `herdview/vendor/tavrix/code/components/badge/index.tsx:55–62` render chữ khi không dùng count. Mượn nhãn không nhấp nháy; không tạo state machine điều khiển loop.
- Props: `hostId: HostId`, `snapshot: LoopSnapshot | null`, `sourceState: SourceState`, `onInspect?: (ref: LoopRef) => void`. Không `?` là bắt buộc. Snapshot đã lọc gồm nguồn, observedAt, phase, pause reason nếu được phép, lần audit cuối và ref sự kiện; không log tail/transcript thô.
- Trạng thái: thiếu nguồn; đã đọc; tạm dừng; lỗi hạ tầng; chưa biết kết quả audit; bản cũ
- A11y: region có tên vòng cải tiến và host; status bằng chữ không chỉ màu; Enter mở mốc khi có ref, Esc trả focus, không control chạy hoặc tạm dừng
- i18n: `ux.learn.loop`, `ux.learn.noLoop`, `ux.learn.paused`, `ux.learn.running`, `ux.learn.auditError`, `ux.learn.auditUnknown`, `ux.learn.inspect`
- Cỡ và test: 50–85 dòng UI, fake snapshot paused/audit error/không nguồn, mốc cũ sau reconnect và host trùng tên. Từ chối nhầm response Gate PWA là dữ liệu Herdview.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.learn.loop | Vòng cải tiến · {host} | Development loop · {host} |
| ux.learn.noLoop | Host chưa cung cấp nguồn đọc cho vòng cải tiến. | This host provides no loop-status source. |
| ux.learn.paused | Vòng cải tiến đang tạm dừng | Development loop paused |
| ux.learn.running | Vòng cải tiến đang chạy | Development loop running |
| ux.learn.auditError | Nguồn audit báo lỗi: {reason} | Audit source failed: {reason} |
| ux.learn.auditUnknown | Chưa có kết quả audit đáng tin cậy. | No reliable audit result yet. |
| ux.learn.inspect | Xem mốc nguồn | Inspect source event |
| ux.learn.baseline | Chưa có lần xem cùng phạm vi để so sánh. | No previous view with the same scope to compare. |
| ux.learn.since | Thay đổi từ {time} | Changes since {time} |
| ux.learn.local | Ghi chú cá nhân · chỉ trên thiết bị này | Personal note · this device only |
| ux.learn.notSaved | Chưa lưu được ghi chú trên thiết bị. | Note not saved on this device. |
| ux.learn.temporary | Nháp chỉ ở cửa sổ này và sẽ mất khi đóng. | This draft stays in this window and is lost when it closes. |
| ux.learn.eviction | Nếu lưu, ghi chú cũ nhất trên thiết bị sẽ bị bỏ. | Saving discards the oldest note on this device. |
| ux.learn.gone | Nguồn của mốc {id} không còn truy xuất được. | The source for event {id} is no longer available. |

## 7. Phone 390 px

Hiện thay đổi/mốc trước chart, mốc mở Bằng chứng hoặc Release trong sheet. ID dài đọc/chép đầy đủ; note là luồng riêng dưới đích, không bắt hover. 44×44, Tab/Enter/Esc/Back giữ đúng ref và vị trí danh sách, IME không submit khi chốt chữ. Khi phóng 200%, bỏ cột so song song, vẫn có nguồn và thời gian trước chi tiết.

## 8. Hiệu năng

Lazy Insights/Notes/loop; chỉ mục phân trang 50 mốc/lần, dedupe theo ref nguồn và ID; render giới hạn, không lấy transcript. Không socket/poll mới, cập nhật khi mở/refresh và từ nguồn hiện có. `prefers-reduced-motion` bỏ stagger/auto-scroll. §4: đo INP p75 ≤200 ms ở 1 000 pane, 20 lần đổi tab ≤+5 MiB heap sau GC; Lab tách chunk.

## 9. Quyết định cần chủ repo chốt

- D13: Chốt retention/quyền đọc chỉ mục ID, consent/namespace note theo thiết bị và nguồn read-only LoopStatus riêng cho Herdview; không dựa vào Gate PWA hoặc phơi log. Chưa có nguồn thì không có bằng chứng bền qua reload.
- D05: Đơn vị delta phải thống nhất với Agents/Machines; pane done, verdict accept và release qua probe không cộng chung.
- D07: Căn cứ trực tiếp free, không thêm thư viện biểu đồ/lưu trữ hay dùng UI demo.

## 10. Cổng nghiệm thu UI

Firefox `fleet`, `ux-views`, `share`, `fit` trong `herdview/test/ui/manifest.json`; thêm fixture **mới** cho reload verdict/release bằng ID, note hai host trùng key, loop thiếu nguồn/audit lỗi. Cây accessibility luôn có đơn vị và nguồn, không lẫn nút write ở read; so vi/en, IME, chữ ≥4,5:1, focus ≥3:1. Ảnh fixture 1440×900, 390×844, landscape, 200%; frame-diff khi quay về đúng pane. Chưa có nguồn thật thì chỉ nghiệm thu được UX thiếu nguồn, không tuyên bố đạt cổng lưu vết.
