# Học — tìm lại lý do, không chỉ đếm việc đã xong

## 1. Mục tiêu và việc của người vận hành

Từ Insights biết điều gì thay đổi **so với lần xem có thể so sánh**, ghi bài học cá nhân, lần lại request → verify → verdict → release. Reload sau một accept và một reject vẫn mở được đúng hồ sơ theo ID, không đoán từ tên pane hay release gần nhất. Tách ghi chú thiết bị khỏi nguồn sự thật của tổ chức. Lỗi hạ tầng audit của loop không bao giờ hiện audit đạt.

## 2. Hôm nay

- Chẩn đoán: `P1-done`, `P1-máy`, `P0-đích`.
- `herdview/src/components/insights/InsightsView.tsx:28–35` có Overview/Activity/Notes/Lab; `herdview/src/components/insights/NotesTab.tsx:60–82` giữ notes trong pref thiết bị theo pane và cắt theo số tối đa. `herdview/src/lib/client/insights-map.ts:49–57` ánh xạ idle khác done; `herdview/src/lib/client/insights-map.ts:347–354` chỉ đếm done nếu backend báo done. Đây vẫn là số **pane**, không phải số request có verdict. `src/web/app.js:1828` và `plugin/server/index.mjs:960–962` nói về `loop.status` của **Gate PWA**, không chứng minh Herdview có quyền đọc loop.

## 3. Màn và bề mặt đích

### 3.1 Thay đổi và mốc quyết định
- Tavrix: `components/change-summary`, `components/badge`, `components/agent-loop`, `components/agent-recap`, `components/away-summary`, `components/tips-panel`, `components/kbd`, `components/empty-state`
- Kit: `MetricChanges`, `RecapPanel`, `ShortcutTips`, `SectionHeader`, `Row`, `StatusPill`, `Sheet`, `Loading`, `Empty`, `ErrorState`
- Mới: `LoopStatus`
- Nguồn: `herdview/src/components/insights/useInsights.ts:77–105`, `herdview/src/lib/client/away-summary.ts:23–40,53–86`, `herdview/src/components/TipsPanel.tsx:33–41`, `plugin/server/index.mjs:960–998` (PWA, không phải Herdview).
- Bố cục: `SectionHeader`, `Sheet`
- Điều hướng: `Row`, `ShortcutTips`, `components/tips-panel`, `components/kbd`
- Hiển thị: `MetricChanges`, `components/change-summary`, `LoopStatus`, `components/agent-loop`, `RecapPanel`, `components/agent-recap`, `components/away-summary`
- Nhập liệu: không cần: trang mốc từ snapshot, chọn ref để mở chứ không sửa mốc so sánh.
- Phản hồi: `Loading`, `Empty`, `components/empty-state`, `ErrorState`, `StatusPill`, `components/badge`
- Xác nhận: không cần: đọc thay đổi/mốc không resume loop hay ghi verdict.

```
1440×900                                    390×844
[H · phạm vi · từ mốc T][loop · nguồn]      [H ▾][T → nay]
[thay đổi xác nhận][verify / verdict / rel] [thay đổi][mốc theo ID]
[mốc → request hoặc release chính xác]      [loop → lý do, mốc cuối]
```
Baseline gồm hostId, tập backend current, bộ lọc, thời điểm và counts có kiểu; chỉ so hai snapshot đủ và cùng phạm vi. Lần đầu/chưa thể so thì nói vậy, không delta 0. Hiển thị pane chờ/rảnh riêng với request có verdict và release đã probe. `herdview/vendor/tavrix/code/components/change-summary/index.tsx:14–30` nhận `changes` có label, change, tone; `herdview/vendor/tavrix/code/components/change-summary/index.tsx:50–68` vẽ dt/dd và text cạnh icon. Recipe Insights hiện có nhận changes/period nhưng giữ title tiếng Anh (`herdview/src/components/kit/insights/Everyday.tsx:74–78`); chuyển title qua từ điển khi triển khai hoặc trình bày dt/dd trong view. Dùng delta trung tính trừ khi có tiêu chí rõ, không coi ít pane chờ hơn là hiệu quả công việc.

Chỉ mục sự kiện đề xuất chứa ID mờ không credential: `{hostId,workflowId,workerId,requestId,kind,releaseId?,sourceRef,at}`. Ghim link đến nguồn chứ không sao chép tài liệu riêng; resolve lại đúng nguồn và quyền khi mở sau reload. Verdict của cha, verify của runner và release của owner được tra theo đúng ID; source hết retention → giữ lý do không truy xuất được, không tìm một release khác thế chỗ. Loop là ô **chỉ đọc**, chưa có hợp đồng Herdview thì hiện thiếu nguồn, không đem sample từ Lab sang. Tóm tắt lúc quay lại mượn giới hạn/hàm lọc theo `since` trong `herdview/vendor/tavrix/code/components/agent-recap/index.tsx:61–106`, không replay/undo. Recipe RecapPanel chưa nhận `replay` (`herdview/src/components/kit/insights/AgentPanels.tsx:69–90`); cần đưa cờ tắt vào recipe hoặc dùng Row không animation, không mount thẳng mặc định. “Mới” là sau snapshot cùng phạm vi; pane đóng không thành verdict.

### 3.2 Ghi chú cá nhân theo đích
- Tavrix: `components/comment-thread`, `components/color-picker`, `components/text-area`, `components/button`, `components/checkbox`, `components/dialog`
- Kit: `Row`, `Field`, `Composer`, `ColorField`, `Checkbox`, `Sheet`, `RowAction`, `ConfirmDialog`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/components/insights/NotesTab.tsx:60–83,92–101`, `herdview/src/components/kit/insights/Everyday.tsx:110–112`.
- Bố cục: `Sheet`, `Field`
- Điều hướng: `Row`
- Hiển thị: `components/comment-thread`
- Nhập liệu: `Composer`, `components/text-area`, `ColorField`, `components/color-picker`, `Checkbox`, `components/checkbox`
- Phản hồi: `Loading`, `Empty`, `ErrorState`
- Xác nhận: `ConfirmDialog`, `components/dialog`, `RowAction`, `components/button`

```
1440×900                                    390×844
[Đích + ref đang xem][ghi chú thiết bị]      [Đích · Chỉ trên thiết bị này]
[danh sách mốc]        [nháp / lưu]         [ghi chú và link nguồn][nháp]
```
Mượn model `messages` có id, text, createdAt (`herdview/vendor/tavrix/code/components/comment-thread/index.tsx:15–37`), **không** mượn hành vi: source append message local trước callback (`herdview/vendor/tavrix/code/components/comment-thread/index.tsx:94–111`). Dùng danh sách text + Composer kit, không AI reply. Chọn đích tường minh `{hostId,paneKey,requestId?/releaseId?}`; không gắn note cho pane tiếp theo khi pane gốc biến mất. Trước lưu nói chỉ ở thiết bị này; opt-in, giới hạn đề xuất 200 note mỗi hồ sơ thiết bị, thông báo trước khi bỏ note cũ. Nếu cửa sổ chia sẻ chưa có namespace người dùng cách ly thì không đọc/ghi kho note bền của origin; chỉ dùng nháp trong RAM và nói sẽ mất khi đóng. Không tự lưu report/scrollback/credential. Note thiếu host từ bản cũ để riêng, chỉ gắn lại bằng tay; không nhập vào chỉ mục bằng chứng.

Chọn màu là accent cục bộ như `NotesTab`, không sửa màu scope/audit. Checkbox đồng ý lưu thiết bị là riêng tư, không phải đánh dấu mốc đạt. Khi đạt cap, ConfirmDialog nêu sẽ bỏ note nào; Hủy giữ nháp. Note chỉ gắn ref bằng thao tác tường minh.

### 3.3 Xu hướng và số liệu đã đo
- Tavrix: `components/trend-chart`, `components/stat-card`, `components/breakdown-chart`, `components/date-range-picker`, `components/skeleton`, `components/card`
- Kit: `SectionHeader`, `StatCard`, `Sheet`, `Segmented`, `Row`, `Field`, `DayField`, `Loading`, `Empty`, `ErrorState`
- Mới: `InsightTrends`
- Nguồn: `herdview/src/components/insights/useInsights.ts:77–105`, `herdview/src/lib/client/insights-map.ts:339–380`, `herdview/src/lib/client/agent-clock.ts:106–161`.
- Bố cục: `SectionHeader`, `Sheet`, `components/card`
- Điều hướng: `Segmented`, `Row`
- Hiển thị: `InsightTrends`, `StatCard`, `components/stat-card`, `components/trend-chart`, `components/breakdown-chart`
- Nhập liệu: `Field`, `DayField`, `components/date-range-picker`
- Phản hồi: `Loading`, `components/skeleton`, `Empty`, `ErrorState`
- Xác nhận: không cần: lọc thời gian và so mẫu chỉ đọc, không tác động lưu vết nguồn.

```
1440×900                                   390×844
[host/phạm vi][Pane | Verify | Release]   [host][Chỉ số ▾]
[đơn vị · mẫu số · khoảng] [biểu đồ]      [đơn vị][Bảng số theo ngày]
[bảng số + khoảng thiếu dữ liệu]          [chọn kỳ → sheet]
```
Lát đầu: StatCard đếm snapshot đã xác nhận, phân tổ working/blocked/idle/done theo host/backend; so baseline trong phiên nếu cùng phạm vi, không lấy trạng thái merged key làm khóa bền. Mỗi mẫu ghi `observedAt` và phạm vi, vẽ điểm nếu có ≥2 quan sát xác nhận trong phiên; mẫu không liên tục không nội suy, bảng số luôn có cả dãy số 0 hợp lệ. Xóa cache khi đổi scope, limit 60 điểm/series tại client; không tăng clock để tạo điểm. D13 cho `MetricSeries{metric,unit,scopeKey,periodStart,periodEnd,zone,samples[{at,value?,complete,sourceRef?}],cursor?}` do nguồn đọc cấp. Với verify, mẫu số là lần verify thực đủ policy, có pass/fail/skip riêng; với release, tính lần có probe khớp theo releaseId/env, không đếm tag. Kỳ local tường minh và không nối khoảng retention thiếu; formula và n nói bằng chữ. Window không cung cấp series thì không tự sinh lịch sử từ client. Chỉ xem chi phí model nếu D10 có bill thật, không thuê chart thứ hai chỉ để có số tiền.

### Rà catalog

| ID Tavrix | Quyết định | Màn | Lý do của vùng | Cách dùng / thay thế |
|---|---|---|---|---|
| button | dùng | 2 | Lưu note cá nhân cần phân biệt với ra verdict. | CTA nói lưu thiết bị, confirm cap riêng. |
| icon-button | không | 2 | Không xóa hoặc lưu note bằng glyph không tên. | Nút có chữ, không action trong khu vực đọc. |
| tooltip | không | 3 | Chuỗi/null/mẫu số phải đọc bằng SR và phone. | Bảng số thay tooltip đơn độc. |
| kbd | dùng | 1 | Tips có phím và tuyến dẫn thật, không thúc đẩy PTY input. | Hiện kèm tên tác vụ. |
| separator | không | 1 | Phân biệt mốc bằng nguồn và heading, không dùng chỉ vạch. | Tiêu đề theo request/verdict/release. |
| skeleton | dùng | 3 | Số chưa nhận không phải 0; giữ chỗ chart/table. | Loading và mốc nếu còn cache. |
| spinner | không | 3 | Chờ contract series không phải đợi load vô hạn. | Trạng thái chưa có nguồn, chỉ refresh có chủ ý. |
| empty-state | dùng | 1 | Chưa có baseline tương thích thì không suy delta 0. | Lý do trước, lối xem mốc nguồn hoặc Tips. |
| card | dùng | 3 | Biểu đồ và bảng chung một đơn vị cần cùng heading. | Card tĩnh, chart không khóa focus. |
| badge | dùng | 1 | Loop pause/audit error cần chữ, không báo pass theo tone. | Pill tĩnh có source và last-confirmed. |
| dialog | dùng | 2 | Lưu thêm sẽ bỏ note cũ ở cap 200, cần hỏi. | Confirm Hủy giữ nguyên nội dung và đích. |
| popover | không | 3 | Đơn vị, nguồn và offscreen không đọc qua hover-only. | Bảng số và sheet lọc. |
| dropdown-menu | không | 1 | View timeline không có menu phát lệnh pause/resume. | Link xem mốc trực tiếp. |
| context-menu | không | 2 | Quyền sửa note phải rõ, không ẩn action write dưới chuột phải. | App flow opt-in. |
| switch | không | 1 | Loop pause là trạng thái host, không toggle từ client. | LoopStatus chỉ đọc. |
| checkbox | dùng | 2 | Lưu bền trên thiết bị cần opt-in trước khi write local. | Read/no namespace chia sẻ không hiện checkbox lưu. |
| avatar | không | 2 | Note chỉ lưu trong hồ sơ người xem, không minh hoạ người dùng giả. | Text “chỉ trên thiết bị này”. |
| color-picker | dùng | 2 | Đã có accent note trên thiết bị. | ColorField có tên, không đổi ý nghĩa màu quyền/verify. |
| rating | không | 2 | Lấy điểm sao bên cạnh verdict dễ biến ý kiến thành kết quả. | Note bằng chữ, không tổng hợp sao. |
| date-range-picker | điều chỉnh | 3 | Không có series bền theo ngày ở Insights; date range client không truy xuất lịch sử. | D13: MetricSeries(scopeKey,from,to,zone,cursor); form controlled, không chọn demo. |
| agent-loop | điều chỉnh | 1 | Loop PWA không phải nguồn Herdview đã cho phép. | D13: LoopSnapshot{hostId,observedAt,phase,lastAudit,sourceRef}, không gọi pause/audit. |
| agent-recap | dùng | 1 | Có event và mốc mở Insights hoặc away thật. | Lọc by scopeKey/since, replay=0 và không Undo. |
| agent-time-split | không | 3 | Clock quan sát được chỉ một phiên; không suy thành thời lượng từng worker lịch sử. | Có thể hiện số hiện tại, không chart workload dài hạn. |
| away-summary | dùng | 1 | Có recap hidden/current từ `away-summary.ts`. | Mượn bố cục tin khi quay lại, không timer demo. |
| kpi-chart | không | 3 | Chồng thêm chart KPI mặc định Mar 3–9 không giúp cùng công việc. | StatCard + TrendChart có formatter thật. |
| memory-panel | không | 2 | Undo UI không phải khôi phục note private đã rời namespace. | Tách opt-in và confirm bỏ note, không memory agent. |
| metering-chart | không | 3 | Chưa có chuỗi usage, mặc định đô la không phải đơn vị. | Không vẽ nếu chưa có RunUsage/MetricSeries. |
| model-usage | không | 3 | Model name hiện có không kèm bill/usage, không ước lượng. | Nếu có nguồn thật, xem RunMetrics ở Bằng chứng. |
| plan-vs-actual | không | 3 | Lát Học không giở kế hoạch release thiếu mốc. | Lịch sử Release chịu trách nhiệm plan vs actual. |
| stat-card | dùng | 3 | Có số pane hiện hành khi inventory đã đủ. | Hiện đơn vị/count; không tổng fleet từ subset. |
| tips-panel | dùng | 1 | Herdview đã có tip Picker/Find/Agents đúng tuyến. | Tip được xem không tính là đã verify. |
| token-budget | không | 3 | Không thể tổng token từ trạng thái pane; dễ lấy limit mẫu. | Chỉ xem aggregate tin cậy ở Bằng chứng. |
| tool-activity | không | 3 | Event backend hiện tại không phải danh sách tool đã gọi. | Đợi RunEvent đúng request và retention trước heatmap. |
| trend-chart | dùng | 3 | Snapshot counts có thực trong phiên khi đã đối chiếu. | Series controlled nullable, bảng cho toàn số 0; verify/release đợi D13. |
| breakdown-chart | dùng | 3 | Có trạng thái pane theo từng backend snapshot hiện hành. | Chỉ mượn cặp measure/dimension theo keys thật; không fallback sang bộ lọc sai. |
| change-summary | dùng | 1 | Baseline hiện tại có nguồn `useInsights`, cần giới hạn phạm vi. | Giữ dt/dd và label có ngữ nghĩa, tone trung tính. |
| agent-activity | không | 1 | Preset tự Undo và sample activity không phải lịch sử verdict. | Chỉ mục stable theo ID đã lọc. |
| metrics-dashboard | không | 3 | Doanh thu ngẫu nhiên không phải số vận hành. | Không nhập dashboard bán hàng vào Insights. |
| kpi-board | không | 3 | Ép thiếu về 0 làm sai xu hướng verify/release. | MetricSeries kiểu nullable và bảng nguồn. |
| tab-overload | không | 1 | Tranh tab không giúp tìm lại quyết định/release đã chọn. | Lối mốc theo ID và Tips có nút. |
| agent-team | không | 1 | Hiệu ứng gõ prompt không chứng minh có workflow thật. | Link Giao và role thật nếu nguồn có. |
| number-ticker | không | 3 | Giá trị đo và hạn phải hiện ngay, tần suất cập nhật không cần rolling. | Con số tĩnh, địa phương hóa. |
| comment-thread | dùng | 2 | Notes đã có id/text/at cục bộ; cần record theo host. | Mượn mô hình list, không append giả/trả lời AI. |
| text-area | dùng | 2 | Nháp note nhiều dòng, không submit trong tiếng Việt đang compose. | Composer chỉ lưu với quyền/consent, không send. |

## 4. Bảng trạng thái

| Trạng thái | Thay đổi và mốc quyết định | Ghi chú cá nhân theo đích | Xu hướng và số liệu đã đo |
|---|---|---|---|
| loading | Giữ khung nguồn/mốc; chưa vẽ delta nếu chưa đủ snapshot. | Giữ đích, đợi kho thiết bị; không hiển thị note host trước. | Giữ filter/time zone, không truyền 0 khi chưa có snapshot. |
| empty | Lần xem đầu khác mất nguồn; mở hồ sơ bằng ID nếu biết. | Chưa có note ở đích: xem mốc thật, mở nháp nếu policy cho. | Thiếu chuỗi/khoảng thời gian thì nêu rõ; bảng mẫu 0 thật vẫn có. |
| error | Audit/runner hỏng: nêu nguồn và giờ, không chọn ref cùng tên thay thế. | Storage chặn/đầy: giữ nháp, báo chưa lưu, cho chép có chủ ý. | Nguồn hoặc unit không khớp: bỏ chart, giữ bảng các snapshot đúng. |
| offline | Giữ mốc đã phép xem, không tính delta mới hoặc suy loop đã dừng. | Chỉ xem note đúng đích được phép, không đồng bộ hay lưu ngầm. | Giữ “đến {time}” cho dữ liệu cũ, không nội suy lấp khoảng trống. |
| readAct | Hai scope chỉ xem timeline/loop; không pause/audit/verdict. | read chỉ xem; act + opt-in mới lưu cục bộ, không sửa verdict. | Cả hai xem/lọc số, không reset counter hay chạy lại verify. |
| expiry | Che dữ liệu cửa sổ; resolve lại sourceRef ở lần login. | Khóa note, bỏ nháp tạm; không chia sẻ với phiên sau. | Xóa series và scopeKey riêng của cửa sổ, không gọi expired host. |

## 5. Component viết mới

### LoopStatus
- Gốc: `components/agent-loop` — `herdview/vendor/tavrix/code/components/agent-loop/index.tsx:290–327` tách steps/loops/artifacts, chọn mốc theo ID. `herdview/vendor/tavrix/code/components/agent-loop/index.tsx:115–136` còn có spark ngẫu nhiên dù có guard reduced. Chỉ lấy quan hệ mốc đã xác nhận, không nhập animation hoặc suy vòng đang chạy từ hình.
- Gốc: `components/badge` — `herdview/vendor/tavrix/code/components/badge/index.tsx:19–28` tách tone và live; `herdview/vendor/tavrix/code/components/badge/index.tsx:55–62` render chữ khi không dùng count. Mượn nhãn không nhấp nháy; không tạo state machine điều khiển loop.
- Props: `hostId: HostId`, `snapshot: LoopSnapshot | null`, `sourceState: SourceState`, `onInspect?: (ref: LoopRef) => void`. Không `?` là bắt buộc. Snapshot đã lọc gồm nguồn, observedAt, phase, pause reason nếu được phép, lần audit cuối và ref sự kiện; không log tail/transcript thô.
- Trạng thái: thiếu nguồn; đã đọc; tạm dừng; lỗi hạ tầng; chưa biết kết quả audit; bản cũ
- A11y: region có tên vòng cải tiến và host; status bằng chữ không chỉ màu; Enter mở mốc khi có ref, Esc trả focus, không control chạy hoặc tạm dừng
- i18n: `ux.learn.loop`, `ux.learn.noLoop`, `ux.learn.paused`, `ux.learn.running`, `ux.learn.auditError`, `ux.learn.auditUnknown`, `ux.learn.inspect`
- Cỡ và test: 50–85 dòng UI, fake snapshot paused/audit error/không nguồn, mốc cũ sau reconnect và host trùng tên. Từ chối nhầm response Gate PWA là dữ liệu Herdview.

### InsightTrends
- Gốc: `components/trend-chart` — `herdview/vendor/tavrix/code/components/trend-chart/index.tsx:13–39,60–81,108–114` nhận series có null nhưng defaults tiền/ngày, coi chuỗi toàn 0 không có data. Không bỏ quan sát 0 thật; không truyền defaults và chart chỉ là bổ trợ.
- Gốc: `components/breakdown-chart` — `herdview/vendor/tavrix/code/components/breakdown-chart/index.tsx:32–58` có measure/dimension với fallback phần tử đầu. Không dùng fallback đổi phạm vi; chọn không tồn tại thì giải thích/đặt lại có chủ ý.
- Props: `scope: MetricScope`, `series: readonly MetricSeries[]`, `availability: SourceState`, `period: MetricPeriod`, `onPeriodChange?: (range: MetricPeriod) => void`. Required nếu không `?`. MetricScope chứa host, backend, định nghĩa đơn vị, không mang tên user/secret.
- Trạng thái: mới chưa đủ mẫu; có zero đã đo; có khoảng thiếu; thiếu nguồn lịch sử; nguồn sai đơn vị; stale
- A11y: bảng giá trị tương đương, nêu đơn vị/số mẫu có nguồn; phím mũi tên nếu chart focus được, Tab tới kỳ/ngày; không đổi kỳ khi hover hay focus
- i18n: `ux.learn.trends`, `ux.learn.period`, `ux.learn.missingPeriod`, `ux.learn.observed`, `ux.learn.sampleCount`
- Cỡ và test: 110–175 dòng UI; giống scope khác múi giờ, giữa hai lần quan sát thiếu bucket, chuỗi toàn 0, đổi host/filter sau reload, không cộng các đơn vị.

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
| ux.learn.noteConsent | Lưu ghi chú cá nhân trên thiết bị này | Keep personal notes on this device |
| ux.learn.noteAccent | Màu điểm nhấn của ghi chú | Note accent color |
| ux.learn.gone | Nguồn của mốc {id} không còn truy xuất được. | The source for event {id} is no longer available. |
| ux.learn.trends | Xu hướng và số đã đo | Trends and measured values |
| ux.learn.period | Khoảng {start}–{end} tại {zone} | {start}–{end} in {zone} |
| ux.learn.missingPeriod | Khoảng này chưa có dữ liệu xác nhận. | No confirmed data for this period. |
| ux.learn.observed | Quan sát tại {time} | Observed at {time} |
| ux.learn.sampleCount | {n} mẫu · đơn vị {unit} | {n} samples · unit: {unit} |

## 7. Phone 390 px

Hiện thay đổi/mốc trước chart, mốc mở Bằng chứng hoặc Release trong sheet. ID dài đọc/chép đầy đủ; note là luồng riêng dưới đích, không bắt hover. 44×44, Tab/Enter/Esc/Back giữ đúng ref và vị trí danh sách, IME không submit khi chốt chữ. Khi phóng 200%, bỏ cột so song song, vẫn có nguồn và thời gian trước chi tiết.

## 8. Hiệu năng

Lazy Insights/Notes/loop; chỉ mục phân trang 50 mốc/lần, dedupe theo ref nguồn và ID; render giới hạn, không lấy transcript. Không socket/poll mới, cập nhật khi mở/refresh và từ nguồn hiện có. `prefers-reduced-motion` bỏ stagger/auto-scroll. §4: đo INP p75 ≤200 ms ở 1 000 pane, 20 lần đổi tab ≤+5 MiB heap sau GC; Lab tách chunk.

## 9. Quyết định cần chủ repo chốt

- D13: Cần core cho chỉ mục mốc, LoopSnapshot đọc riêng của Herdview và MetricSeries verify/release có scope/retention/cursor; không dựa vào Gate PWA hoặc phơi log. Chốt namespace/consent note; thiếu nguồn thì chỉ snapshot cục bộ, chưa có bằng chứng bền qua reload.
- D05: Đơn vị delta phải thống nhất với Agents/Machines; pane done, verdict accept và release qua probe không cộng chung.
- D07: `components/agent-loop`, `components/agent-recap`, `components/away-summary`, `components/trend-chart`, `components/stat-card`, `components/breakdown-chart`, `components/date-range-picker` pro chỉ làm căn cứ nếu đủ quyền; giữ bảng/Row/bố cục độc lập, không dùng demo. Không thêm thư viện biểu đồ/lưu trữ.

## 10. Cổng nghiệm thu UI

Firefox `fleet`, `ux-views`, `share`, `fit` trong `herdview/test/ui/manifest.json`; thêm fixture **mới** cho reload verdict/release bằng ID, note hai host trùng key, loop thiếu nguồn/audit lỗi. Cây accessibility luôn có đơn vị và nguồn, không lẫn nút write ở read; so vi/en, IME, chữ ≥4,5:1, focus ≥3:1. Ảnh fixture 1440×900, 390×844, landscape, 200%; frame-diff khi quay về đúng pane. Chưa có nguồn thật thì chỉ nghiệm thu được UX thiếu nguồn, không tuyên bố đạt cổng lưu vết.
