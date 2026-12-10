# 01 — Học image TavrixUI `main 7a8b511` (W0 của đợt rebuild UI/UX Herdview, 10/12/2026)

Mục đích: đọc image vừa lấy lại (`herdview/vendor/tavrix/`, 269 item, item nào cũng có source) để trả lời ba câu hỏi
trước khi sửa giao diện: (a) mỗi screen dạy bố cục/thành phần gì, (b) view nào của Herdview nên lấy item nào để cải
thiện gì, (c) item nào phải loại và vì sao. Kết quả của wave này là file này; wave sau (W1–W5) lấy bảng §5 làm kế
hoạch và ghi kết quả vào `02-report.md`.

## 0. Phương pháp và độ tin cậy

| Ký hiệu | Nghĩa |
|---|---|
| **[Đọc]** | Tôi đọc đoạn nguồn được dẫn (`file:dòng` dưới `herdview/vendor/tavrix/code/`) |
| **[Tự-tả]** | Dòng mô tả đầu file của chính upstream (đã đối chiếu đúng dòng) — chưa đọc hết thân file |
| **[Đo]** | Số liệu do lệnh in ra (script ghi bên cạnh) |
| **[Chưa]** | Chưa kiểm — nêu rõ |

Công cụ (không sửa `vendor/**`, không thêm dependency):

- `01-tiers.mjs` (thư mục này): phân tầng 218 item ngoài `screens` theo export của `index.tsx` — chạy
  `node docs/specs/2026-12-10-herdview-ui-tavrix-rebuild/01-tiers.mjs`.
- Cấu trúc mỗi screen (số dòng, import `@/components/*` nó ghép, component nó vẽ, hook, số thuộc tính `aria-*`):
  trích bằng regex qua `node -e` (không lưu script); bảng thô ở `/tmp/hv-ui-rebuild/screens-structure.txt`
  (không vào repo). **[Đo]**
- `vendor/tavrix/docs.json` (1 489 901 B, 269 khoá `section/id`): `whenToUse`/`whenNotToUse`/`props`/`accessibility`/
  `keyboard`/`responsive` của từng item — chỉ có cho `components`, không có cho `screens`/`blocks` (**[Đo]**: 0 khoá
  docs cho 10 block thử).
- 27 ảnh "before" của app hiện tại (1440×900, 390×844 coarse, 844×390 coarse) qua `shots.mjs` với fake backend của
  suite (`/tmp/hv-ui-rebuild/shots/*-before-*.png`) — để biết chỗ nào "còn thô" thật, không đoán. **[Đọc ảnh]**

Giới hạn: tôi đọc sâu ~25 file (các module "bộ xương" dùng chung và các item ứng viên cho W1–W5), phần còn lại
đọc theo [Tự-tả] + cấu trúc trích xuất. Không chạy demo nào trong trình duyệt ở wave này (ảnh after của W1–W5 mới
là bằng chứng chạy được).

## 1. Bức tranh: "269 item có source" không nghĩa là 269 item dùng được

`UPSTREAM.md:3` nói đúng: mọi thư mục có file. Nhưng **cái gì được export** mới quyết định dùng được hay không
(**[Đo]**, `01-tiers.mjs`):

| Tầng | Số | Nghĩa | Ví dụ |
|---|---|---|---|
| **T1 — source có kiểu, export đúng tên** | 156 | bọc trong kit là dùng được với dữ liệu thật | `stat-card`, `breadcrumb`, `latency-range`, `review-center`, `response-stream`, `change-summary`, `skeleton`(+`Loading`), `agent-branches` (mới ở pin này), `tips-panel`, `setup-guide`, `empty-state`, `tree-view`, `kpi/trend/metering-chart`, `usage-meter`, `permission-request`, `agent-checkpoints` |
| **T2 — bundle nén `@ts-nocheck`, có default export** | 27 | chạy được, không có kiểu; phải bọc trong kit với API của Herdview; nhãn cứng tiếng Anh | `command-menu`, `data-table`, `inline-diff`, `breakdown-chart`, `thinking-state`, `handoff-swimlanes`, `agent-recap`, `agent-monitor`, `agent-tree`, `agent-lanes`, `agent-queue`, `agent-handoff`, `context-window`, `agent-time-split`, `blocks/app-directory`, `blocks/client-context` |
| **T3 — chỉ export `*Demo`** | 35 | component thật nằm trong bundle demo với dữ liệu mẫu, không nhận prop; chỉ xem và **dựng lại bằng kit** | `commit-trail` (`components/commit-trail/index.tsx:1292–1293` chỉ export `CommitTrailDemo` **[Đọc]**), `diff-timeline`, `agent-trail`, `agent-workbench`, `approval-gates`, `approval-card`, `autonomy-dial`, `decision-card`, `cost-waterfall`, `decision-table/tree`, `agent-timing`, `away-summary`, `ai-answer`, `combobox`, `dropzone`, `flow-builder`, `billing-schedule`… |
| **T4 — screen (source-only, Next.js)** | 51 | `BROKEN.json` liệt kê cả 51: import `next/navigation` hoặc phụ thuộc `screens/app-shell` → không preview, không import được vào app | xem §2 |

Hệ quả cho kế hoạch: brief ghi "chat (response-stream, message-actions…)", "git (commit-trail, change-summary,
inline-diff, diff-timeline)", "agents (lanes/inbox/queue/handoff/workbench/monitor/trail/recap/checkpoints/
approval-gates/tool-activity/review-center)". Đối chiếu tầng: `commit-trail`, `diff-timeline`, `agent-trail`,
`approval-gates` là **T3** → chỉ học rồi tự dựng; `inline-diff`, `agent-queue`, `agent-lanes`, `agent-handoff` là
**T2** → bọc được nhưng không có kiểu; `response-stream`, `review-center`, `tool-activity`, `agent-checkpoints`,
`agent-branches` là **T1**.

Mặt khác app đã dùng nhiều hơn brief giả định (**[Đo]**, quét import `@tavrix/…` dưới `src/`): **66 item dùng trong
sản phẩm** (51 free + 15 `pro` qua kit), **119 item chỉ ở Lab** (Catalog › Lab, dữ liệu mẫu, `kit/insights/shelf.ts`),
**84 item chưa từng import** (51 screen, 14 block, 13 illustration, 4 motion, `agent-branches`, `billing-schedule`).
"Mới dùng" trong đợt này = item thuộc 119 + 84 đó được đưa vào một bề mặt thật với dữ liệu thật.

## 2. Bài học theo screen (51) — học bố cục, không import được

Mọi screen ghép `AppShell` + `Loading`/`Skeleton`/`EmptyState` của `screens/app-shell/index.tsx`. Ba file chia sẻ
đáng học nhất:

- **`screens/app-shell/index.tsx`** (API có kiểu của shell; thân là port nén 9 892 dòng ở `shell.tsx`) **[Đọc]**:
  sidebar co giãn được (menu workspace, tìm ⌘K, projects/chats, thẻ "What's new"/"Getting started", menu tài khoản),
  trang là panel bo góc (`layout: "inset"`) hoặc sát mép (`"flat"` :148), **work area bên phải có tab** (artifact:
  doc/sheet/code/image/folder) co lại như sidebar (`workArea`, `panel`, `panelTitle` :128–132); `back: {title}`
  (:136) — hàng "← Settings" trên đầu sidebar cho màn hình kiểu settings, ẩn các thẻ bên; `header?: {title, actions} | false`
  (:143); `rail` (:150) — thanh app trái của sidebar. `Loading` (:166, chú thích :165): *"role=status, aria-busy, fades in after
  150ms"*; `EmptyState {title, text, action, icon, bare}` (:160); `rovingKey` (:213) — ←/→/Home/End trên tab/radio.
- **`screens/settings-general/settings-layout.tsx`** **[Đọc]**: `SettingsShell` = `AppShell nav={[]} groups={Personal/
  Workspace} back={{title:"Settings"}}` (:75); hệ skeleton **giữ nguyên nhãn** — *"labels don't load, so they
  stay"* (:108), control là bóng ma của control thật (`SettingsSkeletonGhost` :198: control thật `inert` dưới một
  hình xám đúng kích thước) → không gì nhảy khi dữ liệu về.
- **`screens/settings-security/focus.ts`** **[Đọc]**: `focusAfterRemove(button, selector)` (:12–35) — gỡ một hàng
  rồi focuses nút cùng vị trí (hoặc cái cuối, hoặc chính danh sách); `useReturnFocus(open)` (:37–50) — form inline
  đóng thì trả focus cho nút đã mở nó.

Từng screen (dòng = header [Tự-tả] trừ khi ghi [Đọc]):

### Shell & assistant
| screen | Bố cục / thành phần | Dùng được cho Herdview |
|---|---|---|
| `app-shell` `index.tsx:12–20` | khung chung: sidebar + trang inset/flat + work area có tab | Workbench của Herdview đã là biến thể "flat + explorer trái + pane phải"; bài học: tab công cụ (Git/Files) là *work area tabs* — mỗi tab có `title/label/icon/count`, nút `+` mở trang "New" (`WorkspacePanel` :171) → khớp `TabStrip` + `paneTools` hiện có |
| `app-shell-flat` `:9–14` | cùng shell, `layout="flat"`, header mặc định: tên trang + Share + More | header một hàng của Herdview (D04) đã theo hướng này |
| `assistant-home` `:24–29` | lời chào theo giờ + composer + chip gợi ý; gửi thì composer trượt xuống đáy | ChatDock: trạng thái "chưa có hội thoại" nên là *composer + 2–3 việc gợi ý*, không phải bảng trống |
| `assistant-overview` `:14–19` | heatmap 40 tuần, chat gần đây, số tháng này vs trước; `empty` tập trung composer | Insights › Overview đã có `Counter`/`RevealHeading` (kit) — không thêm |

### Chat / AI-chat
| screen | Bố cục / thành phần | Dùng được |
|---|---|---|
| `agent-chat-rail` `:11–19` | thread + **rail**: banner offline/reconnecting, "jump to latest", vạch chưa đọc, thẻ "while you were away", artifact ở work area | ChatDock đã có `AwaySummary`, `CommandOutcome`; bài học rail = cột việc đang chạy cạnh thread (chưa có dữ liệu) |
| `agent-chat-progress` `:34–41` | panel Tiến độ bên phải, 3 phần gập: bước đã làm (2 cái cuối, "N earlier steps"), output, thứ đã dùng; <720px tràn qua chat | mẫu cho panel tool của pane trên phone (sheet) — đã có `Sheet` |
| `agent-chat` `:58–63`, `ai-chat-revenue` `:19–24`, `ai-chat-spend` `:22–28` | câu trả lời là **các thẻ**: KPI, chart, follow-up; kéo trên chart để hỏi tiếp | không có dữ liệu tài chính ở Herdview → không dùng |
| `ai-chat-agents` `:48–54` | chat trái, canvas đội agent phải; khi cần người, thẻ rơi xuống dưới card và nút same xuất hiện trong chat | Agents: "Needs you" ở board và ở chat phải là cùng một dữ kiện — Herdview đã vậy (một `roster`) |
| `agent-thread` `:12–21` | stylesheet của thread | — |

### Agent /*
| screen | Bố cục / thành phần | Dùng được |
|---|---|---|
| `agents` `:39–45` **[Đọc]** :47–100, :462–520 | lưới card (hoặc list) agent: dấu, việc, trạng thái, app, model, run tuần; tab lọc All/Working/Idle/Paused (←/→), J/K; chọn agent → **work area phải**: status, model, 14-day chart, instructions, skills, tasks; `loading` → `CardSkeleton`/`RowSkeleton`/`PanelSkeleton`; `empty` | Agents › Board/List của Herdview dùng `agent-inbox`; chi tiết là panel nổi (`AgentDetail`). Bài học: detail nên là *work area có tiêu đề* thay vì popover; chưa đổi (nhiều suite ghim panel hiện tại) |
| `agent-activity/agent-layout.tsx` **[Đọc]** :36, :73 | `AgentShell`: nav Thread/Inbox(count)/Tasks/Memory + nhóm Workspace Schedules/Activity/Usage/Permissions/Settings | nhóm hóa thanh điều hướng con của Agents (Board · List · Subagents) đã có `Segmented` |
| `agent-inbox-board` `:40–47` | 3 làn Needs you · Running · Done; đổi làn chờ 900 ms rồi card trượt; J/K | `AgentBoard` (kit) đã bọc `agent-inbox` |
| `inbox` `:59–66` | danh sách bên trái, trả lời bên phải; `j/k`, `1–9` chọn, `l` later; <640px luân phiên (Back) | reply surface của Herdview: `DecisionCard` + chip; giữ |
| `agent-tasks` `:30–37` | cây project → task (vòng tiến độ, "Needs you", bước, artifact); roving-tabindex tree | `SubagentTree` đã bọc `agent-tree` |
| `agent-run` `:59–65`, `agent-run-detail` `:34–41` | một run: header (ai, tiến độ, bước, tool calls, thời gian), plan, feed; **waterfall bước** trên trục thời gian, click bước → work area (input/output + Copy) | `RunTimeline` của Herdview đã có thanh thời lượng mỗi sự kiện (timeline.css) — cùng ý |
| `agent-permissions` `:53–60` | 3 preset Careful/Balanced/Hands-off (radio, mũi tên), bar đếm rule; app → Reads/Changes/Needs care; "Red lines" | không có mô hình quyền theo app → không dùng |
| `agent-usage` `:33–39` | tổng tháng (số lăn), ngân sách, chart tích lũy + dự báo nét đứt, 4 stat; "Where it went"; "Worth a look" | không có chi phí theo ngày → không dùng |
| `agent-schedules` `:24–31` | "Around now": trục 4 h trước → 8 h sau, mỗi run một dấu | không có lịch chạy trong hợp đồng web → không dùng |
| `agent-memory` `:38–45`, `agent-skills` `:64–73` | cây memory/skill, roving tree, Undo 5 s | — |
| `agent-handoffs` `:58–65` | `handoff-swimlanes` (T2) | `HandoffLanes` của Herdview tự vẽ — giữ |
| `agent-orchestration` `:10–20`, `agent-tool-calls` `:10–19` | canvas cây agent / bảng tool calls, pan-zoom | tốn CPU, không có dữ liệu call → không |
| `agent-analytics` `:29–35` | 4 số + chart từng model, bảng; click hàng lọc | Insights › Trends: bảng là nguồn sự thật (AGENTS.md) — giữ |
| `agent-chat-rail`, xem Chat | | |

### Settings (9) — một pattern chung
`settings-profile/settings-rows.tsx` **[Đọc]**: `<SettingsCard label><SettingsRow title note as="label">control</SettingsRow>`
(:44, :66), hàng xếp dọc dưới 600 px (:65); `SettingsHead` h2+p giữa các card (:107). Settings của Herdview đã theo
đúng pattern này (`kit/Settings.tsx`, `settings4.css`; ảnh before: cột mục trái + nội dung phải + ô tìm "theme, font,
device…"). Bài học còn thiếu: **skeleton giữ nhãn + bóng ma control** (ở trên) cho lúc preference/trong chunk ngôn
ngữ chưa về; và `focusAfterRemove` cho Quick replies / Key bindings khi gỡ một hàng (`settings/KeyBindingsSection`,
`QuickRepliesSection` — chưa đo xem đã trả focus chưa **[Chưa]**).

| screen | Điểm đáng nhớ |
|---|---|
| `settings-general` `:23–27` [Đọc] | lưu on blur, URL slugify, danger zone phải gõ tên; mỗi lưu một toast |
| `settings-profile` `:29–33` | email read-only + "Change" gửi link; ảnh <10 MB |
| `settings-preferences` `:45–50` | model mặc định + "Auto explains itself"; tool dạng tile; instruction mở rộng lưu on blur |
| `settings-notifications` `:27–31` | kênh + giờ morning/evening |
| `settings-privacy` `:39–45` | thiết bị, scope chia sẻ, cookie |
| `settings-security` `:35–40` [Đọc focus.ts] | domain + DNS TXT, SSO, 2FA, độ dài phiên, IP allowlist, "Sign out everyone" xác nhận inline |
| `settings-members` `:43–49` | bulk bar khi tick hàng; không xoá chính mình; role/plan menu mỗi hàng |
| `settings-models` `:42–47` | provider nhóm theo nơi host; tắt model mặc định thì fallback |
| `settings-subscription` `:40–46` | 4 usage meter, bảng so sánh, huỷ hỏi trong popover |

### Onboarding (4)
`onboarding-website/onboarding-flow.tsx` **[Đọc]**: `OnboardingLayout` (:102) — logo, Back, "Logged in as",
Log out; bước ở nửa trái, preview trang trí phải (`aria-hidden`); `autoFocus` vào `[data-autofocus]` (:118);
`OnboardingSteps` `role="img"` + `"Step n of m"` (:161). `onboarding` (`:39–43`): 4 bước trong app shell, **checklist
bên trái** nhảy tới bước nào cũng được, xong có panel "next steps". → `SetupGuideDialog` + `TipsPanel` của Herdview
đã là cặp này (`progress-tracker`, `tips-panel` qua kit).

### Còn lại
| screen | Bố cục | Dùng được |
|---|---|---|
| `files` `:29–33`, `folder` `:25–29` | card thư mục (sort, grid/list, search); trang thư mục: **breadcrumb** (Files / name), back link, đầu trang (dấu, tên, More: Rename/Copy link/Delete, Share, Upload), file dạng template card | Files của Herdview: cây `tree-view` + editor, **chưa có breadcrumb đường dẫn file đang mở** và chưa có hàng đầu (tên thư mục + việc) → ứng viên W2 (xem §5) |
| `integrations` `:29–36` | tab All/Connected/Available, search tên/nhà cung cấp/mô tả, Request popover; hàng 2 cột, nút + → ✓ | Machines › Pair/Connect: `ConnectionDialog` đã có stepper |
| `kanban` `:57–64` | kéo thả, lọc cột, sort, Board/List, scope; card mở tại chỗ, ↑↓ qua issue, Esc về | Agents board đã có lane; không kéo thả (không có RPC đổi lane) |
| `crm` `:42–47` | path "Sales / role ▾" + tab các view + Data Table trong card; `loading` skeleton đúng cột | — |
| `analytics` `:34–39` | 4 số + bar chart nhỏ, chart theo kênh cạnh breakdown (sparkline), bảng sản phẩm; `loading` skeleton đúng bố cục, `empty` "No revenue yet" | pattern "skeleton đúng bố cục" → W1 `ViewSkeleton` |
| `evals` `:42–47` | 4 số, KPI chart theo version, inline diff prompt, bảng case; chạy từng case có thanh tiến trình | EvidencePanel đã có `DiffProofSheet` (code-block) |
| `prompt-explorer` `:23–29`, `brand-regions` `:37–44` | hero prompt + combobox gợi ý; world map + bảng xếp hạng | — |
| `workflow-builder` `:10–22` | canvas node: palette trái, toolbar, panel node phải, run panel dưới; bàn phím đầy đủ | — |

## 3. Bài học theo block (16)

| block | Ghép từ | Bài học / tính khả dụng |
|---|---|---|
| `mission-control` **[Đọc]** `:64–175` | `agent-recap` ("Since you looked") + `agent-fleet` + `agent-inbox`, **một bộ lọc radiogroup** All/Running/Needs you/Failed có số, roving ←/→ (:135–146), lọc chi phối cả fleet lẫn inbox + recap | Composition đáng học cho Agents: *một bộ lọc cho cả recap, fleet, inbox*. Herdview đang lọc ở toolbar (Filter + search). Khả dụng: T1 nhưng mặc định tiếng Anh cứng (`"Mission control"`, aria-label) → phải bọc |
| `mission-timeline` `:34–70` **[Đọc]** | recap + `agent-lanes` (30 phút) + inbox "needs" | cần start/end mỗi task — pane của Herdview chỉ có `createdAt`/mốc chờ → không đủ dữ liệu |
| `run-inspector` `:60–85` **[Đọc]** | `agent-tree` + **hàng facts `<dl>`** (Duration/Cost/Tokens/Model calls/Tool calls/Errors :85) + trace bar mỗi call (left/width trên track, "+N more") | `RunMetrics` + `RunTimeline` của Herdview đã có số và thanh; facts `<dl>` 6 ô là dạng gọn hơn bảng 10 hàng → đề xuất, không làm trong đợt này (O7 ghim "bảng tên cột + đơn vị") |
| `live-session` `index.tsx` (header) | hội thoại giữa, plan tick bên, context dưới; chọn agent hẹp luồng | mẫu cho ChatDock khi có sub-agent — chưa dữ liệu |
| `kpi-board`, `metrics-dashboard` | sales sample, range/segment picker, số "ease" | dữ liệu bán hàng mẫu → Lab; **học**: một picker đổi cả hàng card lẫn chart |
| `task-board` | dialog tạo task, cột | — |
| `agent-overview`, `app-directory` | có shim (`BROKEN.json`) → source-only | — |
| `agent-gallery`, `client-context`, `revenue-chat`, `pricing-plans`, `invoice-credit`, `logo-marquee`, `testimonial-wall` | marketing/hoá đơn | loại (§6) |

## 4. Nhóm `agent-*` và primitive — cái gì thật, cái gì demo

- **Thật, T1, đã dùng**: `agent-fleet`, `agent-findings`, `agent-ledger`, `agent-inbox`, `tool-call-card`,
  `decision-inbox` (kit `AgentPanels`, `AgentBoard`); `agent-tree` (`SubagentTree`).
- **Thật, T2 (nén)**: `agent-recap`, `agent-monitor`, `agent-time-split` (đã dùng trong Insights), `agent-lanes`,
  `agent-queue`, `agent-handoff`, `agent-steering`, `context-window`, `handoff-swimlanes` — dùng được nhưng API
  không kiểu, nhãn tiếng Anh cứng (phải `labels`/bọc).
- **Demo (T3)**: `agent-trail`, `agent-workbench`, `approval-gates`, `approval-card`, `autonomy-dial`,
  `decision-card`, `cost-waterfall`, `decision-table/tree`, `agent-timing`, `agent-router`, `agent-loop`,
  `delegate-board`, `fan-out-grid`, `critical-path`, `away-summary`… → chỉ học.
- **Mới ở pin này**: `agent-branches` (T1, 41 KB) — cần `startAt`/`duration` mỗi nhánh; `Subagent` chỉ có
  `createdAt` (`src/lib/protocol/subagents.ts`, interface `Subagent`) → không đủ dữ liệu thật.
- **Primitive đáng dùng mà chưa/đủ** [Đọc docs.json]: `breadcrumb` (T1: gập giữa thành "…" khi hẹp, `aria-current`),
  `command-menu` (T2), `pagination` (T1, đã ở Lab), `scroll-area` (đang dùng ở WorkspaceTree), `empty-state` (T1 —
  docs: *"While the data is still loading – show skeletons… then the empty state only if it stays empty"*),
  `skeleton`+`Loading` (T1), `notification-stack` (đã dùng qua `Notices`), `tooltip`/`popover`/`hover-card` (đã dùng),
  `data-table` (T2), `latency-range`/`stat-card`/`usage-meter`/`kpi-chart`/`trend-chart`/`metering-chart`/`breakdown-chart`
  (T1/T2 nhưng dữ liệu chuỗi ngày của Herdview chỉ có ở Insights › Trends — nơi bảng chữ là nguồn sự thật theo AGENTS.md).

## 5. Bảng ánh xạ Herdview → item → cải thiện → rủi ro → suite

"Đợt này" = làm trong W1–W5 của handoff này; "Đề xuất" = ghi lại, chưa làm. Ảnh before: `shots.mjs` (§0).

| View / vùng (file) | Item (codePath) | Cải thiện cụ thể | Rủi ro (bundle/CSP/phone/a11y) | Suite giữ hành vi | |
|---|---|---|---|---|---|
| **Mọi view lazy** — `ViewSkeleton.tsx:5–14`: một bộ xương chung lưới `16rem_1fr`, chỉ `aria-busy`, không `role=status` | `components/skeleton` (`Loading`: role=status, aria-busy, fade 150 ms — `screens/app-shell/index.tsx:165`); học `analytics`/`agents`/`crm` (skeleton đúng bố cục) | bộ xương **theo từng view** (Agents: thanh lọc + làn; Machines: 3 thẻ + bảng; Insights: tab + hàng số; Catalog: list + chi tiết), `role="status"`, fade-in để chunk nhanh không chớp | thấp: chỉ SSR-none, không bundle mới (skeleton đã trong entry) | `ux-views` (f) đo `Loading` trong view, không đo fallback | Đợt này (W1) |
| **Command palette** `CommandPalette.tsx` | `components/command-menu` (T2) | học: hàng chân chú phím, nhóm có tiêu đề, "vừa chạy" đọc bằng live region | T2 không kiểu; palette có suite riêng | `palette` | Đề xuất — palette hiện đã là combobox/listbox đúng chuẩn, lợi ích thấy được nhỏ |
| **Explorer** `WorkspaceTree.tsx` | `screens/files`, `tree-view` (đang dùng) | giữ; chỉ bộ xương khi chunk | — | `explorer-activity`, `s6-explorer-move` | — |
| **Git › History** `git/HistoryTab.tsx:43–52`: `TreeView` một cấp, meta `hash · author · age` (dấu "·" trái luật kit), subject cắt, không phân biệt người/agent | `components/commit-trail` (**T3**, chỉ học): dấu tác giả có màu, `agent?` trên tác giả, kind từ tiền tố subject, `refs` chip, hàng cố định 32/40 px; `code-block` (đang dùng) | **dựng lại danh sách bằng kit**: hàng = dấu tác giả (người ≠ agent, màu theo tên) + subject đầy đủ + pill loại (feat/fix/docs/release/merge) + chip refs + tuổi; chọn hàng → `git.show` như cũ | thấp; không import item mới; phải giữ `data-testid="git-history"` | `release` (History mang khối phát hành, 3 bản ghi), `evidence` | Đợt này (W2) |
| **Git › History — khối phát hành rỗng** `release/ReleaseHistory.tsx`: empty state cao (trên phone đẩy danh sách commit ra khỏi màn đầu, ảnh before 390×844) | `empty-state` `bare` (đang dùng qua kit `Empty`) | store rỗng → **một hàng gọn** ("Chưa có nguồn phát hành trên host này · Đọc lại") thay cho thẻ cao; giữ nguyên chữ suite đo | chữ đổi vị trí, không đổi nghĩa | `release` ("an empty store says there is no source") | Đợt này (W2) |
| **Git › Changes** `git/ChangesTab.tsx` | `components/change-summary` (T1, Lab-only) | dòng "+N −M" cho file đang xem (từ text diff đã có) | nhỏ | `release` (không đụng), `evidence` | Đề xuất nếu còn giờ |
| **Files** `files/FilesView.tsx:77–114`: đầu trang chỉ có tên repo (`files.pick` là `Empty` bare, `:114`), **không có đường dẫn thư mục/file đang mở** | `components/breadcrumb` (T1; TerminalPane đã import trực tiếp, chưa qua kit) | recipe `Breadcrumb` trong kit: `herdgate › src › components › kit › Row.tsx`, mỗi mẩu là nút mở thư mục đó; kết thúc bằng file đang mở (`aria-current`) | `breadcrumb` free; CSP không đổi; 390 px gập giữa thành "…" | không có suite UI cho Files (chỉ unit `s7b-files`, `files-model`) → thêm được testid | Đợt này (W2) |
| **Chat** `chat/ChatDock.tsx` | `response-stream` (T1), `chat-composer` (T1, 55 KB) | học: trạng thái streaming/stopped/failed đọc một lần bằng live region | composer là frame đã duyệt (`TerminalComposer` không đụng) | `s7-chat`, `ux-chat-sheet`, `s7b-composer` | Đề xuất — không có luồng trả lời streaming trong hợp đồng |
| **Agents board** `kit/AgentBoard.tsx` (`agent-inbox`) | `blocks/mission-control` (T1) | học: một bộ lọc radiogroup có số cho cả recap/fleet/inbox | — | `s4-agents`, `review-queue` | Đề xuất |
| **Agents › Subagents** `agents/evidence/*` | `blocks/run-inspector` (T1) | học: hàng facts `<dl>` 6 ô trên timeline | O7 ghim bảng chữ | `evidence` | Đề xuất |
| **Machines** `MachinesView.tsx:189–199` 3 `StatCard`; bảng `MachinesTable.tsx` | `screens/analytics` (4 số + chart nhỏ), `stat-card` (T1, Lab-only) | giữ 3 thẻ (không có chuỗi ngày để vẽ trend); sửa nhóm nút hành động của hàng "Local host" bị gãy dòng (ảnh before 1440: `↑` rồi `↓` xuống dòng) | CSS thuần | `s6-machines`, `s6c-machines`, `herdr-machines`, `fleet` | Đột xuất (W4, nhỏ) |
| **Machines › machine page** `machines/FleetHealth.tsx` (text-first, D07) | `latency-range` (T1) | **không** vẽ chart: D07 ghim "chữ trước, không chart"; đề xuất sau khi thiết bị có chuỗi mẫu | — | `fleet-health` | Loại (đề xuất dài hạn) |
| **Insights › Trends** `insights/TrendsTab.tsx` | `trend-chart`, `kpi-chart` | **không** thay: AGENTS.md ghi trend-chart coi chuỗi all-zero là rỗng, bảng là nguồn sự thật | — | `insights-trends` | Loại |
| **Insights › Overview/Activity/Milestones/Notes** | đã dùng `agent-fleet`, `agent-monitor`, `agent-recap`, `decision-inbox`, `number-ticker`, `text-reveal`, `pagination`… | giữ; chỉ bộ xương (W1) | — | `insights-*` | — |
| **Settings** `components/settings/*`, `kit/Settings.tsx` | `screens/settings-*` (pattern), `setup-guide` | đã đúng pattern; học `focusAfterRemove` cho gỡ Quick reply / Key binding | cần đo trước | `keybindings`, `s8-shell` | Đề xuất |
| **Catalog** `catalog/CatalogView.tsx:238`: chi tiết trống là một dòng chữ `text-(--aui-muted)`; `docs.json` chưa được dùng ở đâu | `empty-state` (kit `Empty`); `docs.json` (khi nào dùng/không dùng/props/a11y/bàn phím/responsive của 163 item) + header mô tả của 51 screen | khung phải trước khi chọn = `Empty`; khi chọn một item: mục **"Docs"** (when/not/props/a11y/keyboard/responsive) nạp **lazy** (`import()` của `docs.json` → chunk riêng, chỉ khi mở item đầu tiên); screen thì hiện đoạn tự-tả bố cục | bundle: `docs.json` 1,49 MB thô — **không** vào entry, chunk riêng của Catalog (đo gz trước khi giữ) | `catalog` (269 mục, trạng thái, preview), `catalog-imports.test.ts` | Đợt này (W5) nếu gz chấp nhận được; không thì đề xuất |
| **Setup guide / Tips / Notifications / HostMenu / New… / Connection / Diagnostics** | `setup-guide`, `tips-panel`, `notification-stack`, `profile-menu`, `dialog` (đang dùng) | giữ; đối chiếu khoảng cách/bán kính/focus ring ở W5 | — | `guide`, `feedback`, `new-dialog`, `credentials`, `ux-overlay` | Đồng bộ (W5) |

## 6. Item loại và lý do

- **51 screen (T4)**: Next.js → không import được; mỗi cái đã có dòng học ở §2.
- **35 item T3 (chỉ Demo)**: không nhận prop → không đưa dữ liệu thật vào được; học bố cục rồi dựng bằng kit
  (đã áp dụng cho History ở §5).
- **14 block**: `mission-control`/`run-inspector`/`live-session`/`mission-timeline` là composition có thể học;
  `kpi-board`, `metrics-dashboard`, `task-board`, `pricing-plans`, `invoice-credit`, `revenue-chat`,
  `agent-gallery`, `client-context`, `logo-marquee`, `testimonial-wall` là dữ liệu bán hàng/marketing mẫu → Lab.
- **13 illustration chưa dùng** (`glow-keyboard`, `inspect-agent-card`, `inspect-composer`, `integration-flow`,
  `model-menu`, `progress-pill`, `voice-capture`, `voice-orb`, `world-map`, `outreach-branches`, `glass-folder`,
  `project-flow`, `agent-mode`): trang trí cho bối cảnh không có ở Herdview (model, voice, website onboarding);
  kit `Empty` đã có 4 ảnh đúng nghĩa (offline/quiet/nothing/crowded).
- **4 motion chưa dùng** (`blur-crossfade`, `gradient-floor`, `gradient-text`, `tilt-card`): landing-page motion;
  blueprint §6.4 không kéo hiệu ứng marketing vào Workbench.
- **Chart (`kpi`, `trend`, `metering`, `breakdown`, `latency-range`, `usage-meter`, `tool-activity`, `stat-card`)**:
  dữ liệu chuỗi ngày chỉ có ở Insights › Trends/Verify/Release, nơi chủ repo đã quyết định bảng chữ là nguồn sự thật;
  FleetHealth ghim text-first (D07). Không có chuỗi mẫu latency phía thiết bị (chỉ p50/p95 đã tính của 60 s).
- **`billing-schedule`** (T3), `agent-branches` (T1 nhưng không có start/duration thật cho nhánh con).

## 7. Kết luận đưa vào W1–W5

1. Image mới **không** mang một kho component "bọc là dùng" cho Git/Agents: item được brief nêu tên phần lớn là
   T3/T4. Cái mới thật sự dùng được ngay: `breadcrumb` (Files), `docs.json` (Catalog), `skeleton`+`Loading` (bộ
   xương theo view), `change-summary`, `latency-range`/`stat-card`/`review-center`/`agent-checkpoints`/
   `permission-request`/`response-stream` (T1) — nhưng mỗi cái cần đúng dữ liệu thật; hôm nay chỉ `breadcrumb`,
   `docs.json`, `skeleton` có dữ liệu sẵn.
2. Herdview đã đi qua 8 vòng thiết kế có ghim (blueprint §14, D01–D13, O7–O11): nhiều chỗ brief ghi "còn thô"
   (health, trends, composer, palette) là **quyết định có chủ**, không phải thiếu. Đợt này sửa chỗ **không ghim**:
   History (list), Release history rỗng, Files (breadcrumb + Empty), Catalog (docs + Empty), bộ xương view, nhóm nút
   Machines; chỗ ghim được ghi thành đề xuất kèm điều kiện mở lại (dữ liệu nào cần có).
3. Đo đạc: trước khi giữ W5-Catalog phải đo chunk `docs.json` (gz) và INP/entry budget (`test/perf/`).
