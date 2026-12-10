# 02 — Báo cáo UI/UX rebuild theo image TavrixUI (main 7a8b511)

Checkout `/home/bom/source/herdgate`, main. Khi bắt đầu HEAD `84f8807c` (code `8bdcfd87`). Trong lúc làm, HEAD thành
`271360ba` do **hai commit `docs(DEV-LOOP)` của chủ** (reflog 07:17 và 07:20, không phải của worker): `git diff --stat 84f8807c HEAD`
chỉ có `docs/DEV-LOOP.md` và `docs/DEV-LOOP/LOG-2026-12.md`, `herdview/src` và `herdview/test` không đổi → mọi số liệu dưới đây đo trên code đúng bằng `8bdcfd87`
+ thay đổi của đợt này (verify ghi `head 271360ba7a4a (dirty working tree)`). Worker **không commit** — mọi thay đổi nằm trong
working tree (mục 6). Học (W0) ở `01-learn.md`; bảng ánh xạ ở `01-learn.md §5`; ảnh before/after ở `shots/` (12 ảnh
tiêu biểu) và đủ bộ ở `/tmp/hv-ui-rebuild/shots`, `/tmp/hv-ui-rebuild/shots-slow` (ảnh bộ xương).

Mọi đường dẫn dưới đây tính từ `herdview/` trừ khi ghi khác. Ảnh trước (before) chụp từ build của tree sạch ở `84f8807c`
(`/tmp/hv-ui-rebuild/build-before`), ảnh sau (after) từ build của working tree (`/tmp/hv-ui-rebuild/build-w2`); cả hai dựng
bằng `vite build --outDir /tmp/...` với `HV_VITE_CACHE_DIR=/tmp/hv-ui-rebuild/vite-cache`, không đụng `herdview/dist/`.

## 0. Tóm tắt một trang

| Wave | Đã làm (cải thiện nhìn thấy được, item Tavrix) | Không làm / để dạng đề xuất |
|---|---|---|
| W0 Học | `01-learn.md` (240 dòng): tier 269 item, bài học 51 screen + 16 block, bảng ánh xạ, item loại | — |
| W1 Shell | **ViewSkeleton** (kit 22, `components/skeleton`): bộ xương theo đúng bố cục của từng view lazy (Agents/Machines/Insights/Catalog) thay cho một bộ xương chung sụp thành 3 vạch | Palette, Explorer: giữ (đã đúng chuẩn — đề xuất trong `01-learn.md §5`) |
| W2 Workbench | **CommitList** (kit 23, `button` + `badge`, học `commit-trail`): dựng lại danh sách commit của Git › History; **`Empty compact`** (kit 12, `empty-state`): khối phát hành rỗng thành một dòng; **Crumbs** (kit 24, `breadcrumb`): đường dẫn trong Files (sidebar + thanh editor) | Changes "+N −M" (`change-summary`), chat `response-stream`: đề xuất |
| W3 Agents | Bộ xương W1 là thay đổi nhìn thấy được của view này | Board: mọi dòng trong `01-learn.md §5` là "Đề xuất" (D05 ghim, suite `s4-agents`/`review-queue`) — không đụng |
| W4 Machines | Sửa cụm nút hành động của hàng bị xé dòng (⋯ ↑ ↓ thành một cụm, cột Trạng thái 26%) + bộ xương W1 | FleetHealth (D07 chữ-trước), biểu đồ: loại/đề xuất như `01-learn.md §5` |
| W5 Settings, Catalog, dialog | — (chưa làm, xem mục 2) | Catalog docs panel: đo `docs.json` 1 489 901 B thô / **347 206 B gz** → không giữ trong đợt này (mục 2) |

Số liệu (mục 3): `tsc` 0 lỗi; unit **1296 = 1295/0/1** (baseline 1280 = 1279/0/1; +16 test mới); i18n en = vi **1943 = 1943**
(baseline 1928; +15 key); entry JS gz 304 756 → **306 783** (+2,0 KB), CSS gz 55 699 → 56 751 (+1,05 KB); verify đầy đủ: mục 3.

## 1. Đã làm theo view

### 1.1 W1 — Mọi view lazy: bộ xương theo từng view (kit recipe 22 `ViewSkeleton`)

- **Trước**: `src/components/ViewSkeleton.tsx` (đã xoá) — một bộ xương chung `16rem_1fr`, chỉ `aria-busy`, không `role=status`;
  hai khối `h-full` sụp vì cha không phải flex → trên màn chỉ còn một vạch tiêu đề + hai vạch mỏng rồi trống trơn
  (`shots/skeleton-agents-before-1440x900.png`).
- **Sau**: `src/components/kit/ViewSkeleton.tsx` — `ViewSkeleton` (`:175`) bọc `Loading` của `@tavrix/components/skeleton`
  (role=status, aria-busy, aria-label = tên view; fade 150 ms nên chunk về ngay không chớp); mỗi view một hình:
  Agents = thanh lọc + chip + ba làn (`Agents()`), Machines = đầu + 3 thẻ + bảng (`Machines()`), Insights = tab + hàng số +
  hai cột (`Insights()`), Catalog = cột list + cột chi tiết (`Catalog()`), Workbench = hai pane (`Workbench()`).
  CSS `.hv-vsk*` ở `src/styles/kit.css:829` (cột Agents 80 rem theo `.hv-a4-inner`, `src/styles/agents4.css:7`; phone < 560 px
  gập một cột). Re-export `src/components/kit/index.ts:37`. Shell dùng ở `src/App.tsx:33` (import) và `:700`
  (`<Suspense fallback={<ViewSkeleton view={view} label=… />}>`, tên view lấy từ `viewItems`).
- **Ảnh**: `shots/skeleton-agents-{before,after}-1440x900.png` (đã mở ảnh so: trước 3 vạch, sau đúng khung board);
  `/tmp/hv-ui-rebuild/shots-slow/skeleton-{agents,machines,insights,catalog}-{before,after}-{1440x900,390x844}.png`.
- **Bundle**: không thêm import vendor nào vào entry (`skeleton` đã có qua kit `Loading`); chỉ CSS + code kit.
- **Test**: `test/kit-recipes-r5.test.ts:46` (mỗi view: một `role=status`, `aria-busy`, tên, mọi hình `aria-hidden`, không text,
  đúng số làn/thẻ/hàng/cột); `test/ui/kit/main.tsx:219` + `test/ui/kit-firefox.mjs:408` (trên trình duyệt: role/busy/tên,
  21 hình, 3 làn, không phần tử "nói" trong vùng, desktop lẫn phone).

### 1.2 W2 — Git › History: danh sách commit (kit recipe 23 `CommitList`)

- **Trước**: `TreeView` một cấp (`git/HistoryTab.tsx` bản `84f8807c:43–52`) — subject cắt ở ~17 ký tự, meta `hash · author · tuổi`
  bằng dấu "·" trái luật kit, không refs, không phân biệt người/agent (`shots/git-history-before-1440x900.png`).
- **Sau**: `src/components/kit/CommitList.tsx` — học bố cục `commit-trail` (**T3**, chỉ học — xem `01-learn.md §1`):
  dòng 1 = dấu tác giả 16 px màu băm từ tên (`authorHue` `:104`, chữ cái đầu `authorInitials` `:111`; tác giả là agent → dấu bot,
  `agent?: boolean` do shell nói, không đoán từ tên) + subject đầy đủ một dòng (`<bdi>`, `title`); dòng 2 = tác giả · tuổi (chữ của
  shell qua `age`) · hash 7 ký tự mono · chip refs (nhánh HEAD đang chỉ `info`, nhánh khác, tag có icon + `aria-label`) · pill loại
  đọc từ tiền tố quy ước (`commitKind` `:87`: `feat:` → Feature, `Merge …`, `Revert …`, `release 1.2.3`; tiền tố lạ như `herdview:`
  hiện nguyên văn neutral qua `commitScope` `:98`). Listbox, hàng là `<button role="option">`, chỉ commit đang mở `aria-selected`
  và `tabindex=0`; mũi tên/Home/End di chuyển (`CommitList` `:136`). Hàng 40 px fine / 48 px coarse (`src/styles/kit.css:960`).
  Dùng ở `src/components/git/HistoryTab.tsx:41–50`: `SectionHeader as="h3"` "Commits N" + `<CommitList … testId="git-history-list">`;
  `data-testid="git-history"` giữ nguyên (`HistoryTab.tsx:39`); chọn hàng → `git.show` như cũ.
- **Ảnh**: `shots/git-history-{before,after}-1440x900.png`, `shots/git-history-{before,after}-390x844.png` (đã mở so: trước 15 hàng
  chỉ có subject cắt + hash 0; sau 12 hàng desktop / 8 hàng phone, mỗi hàng đủ chủ đề, người (màu), loại, refs).
  **Đánh đổi** (đếm trên ảnh): desktop trước 14/14 commit vừa màn (31 px/hàng), sau 12/14 (40 px/hàng, cuộn 2 hàng); phone
  trước 13 hàng, sau 8 hàng — đổi lại mỗi hàng đọc đủ chủ đề, người, loại, refs.
- **Test**: `test/kit-recipes-r5.test.ts:93` (helper: kind/scope/hue/initials/refs) và `:143` (render: listbox, đúng 1 hàng chọn,
  1 tab stop, subject đủ, pill, chip, dấu bot, màu theo tên); `test/ui/kit-firefox.mjs:414` (desktop `[40,40,40]`, phone `[48,70,48]`
  — hàng dài chip gấp dòng dưới meta, không tràn ngang). Suite giữ hành vi: `release` (History mang khối phát hành, chữ empty
  state), `evidence` — xanh (mục 3).

### 1.3 W2 — Git › History: khối phát hành rỗng thành một dòng (kit 12 `Empty compact`)

- **Trước**: `ReleaseHistory` khi kho rỗng vẽ `Empty` thường (tiêu đề + 2 dòng chữ căn giữa) — trên phone chiếm ~200 px trên
  danh sách commit (`shots/git-history-before-390x844.png`).
- **Sau**: `Empty` nhận `compact` (`src/components/kit/Feedback.tsx:38–43`, CSS `.hv-empty[data-compact]` `src/styles/kit.css:689`:
  một hàng start-aligned, tiêu đề 600 + chú thích 12 px, cao đúng số dòng chữ + 16 px). `src/components/release/ReleaseHistory.tsx:83`
  dùng `<Empty compact … testId="release-history-empty">` — **nguyên văn** hai câu suite đo ("No release evidence on this host",
  "Nothing here creates a tag…"), nút "Read again" giữ chỗ cũ.
- **Test**: `test/ui/kit-firefox.mjs:423` (start 0, chú thích sau tiêu đề, desktop 56 px = 2 dòng chữ, phone 76 px = 3 dòng);
  suite `release` ("an empty store says there is no source") xanh.

### 1.4 W2 — Files: đường dẫn mở thành mảnh bánh mì (kit recipe 24 `Crumbs`)

- **Trước**: đầu sidebar chỉ có tên repo; thanh editor chỉ một `span` mono cắt phần đầu (`…Row.tsx`), không nhảy tới thư mục
  (`shots/files-open-before-1440x900.png`, `-390x844.png`).
- **Sau**: `src/components/kit/Crumbs.tsx` — bọc `@tavrix/components/breadcrumb` (**T1**, free; TerminalPane đã import trực tiếp
  trước đây): `Crumbs` (`:38`) nhận `root`, `folder[]`, `file?`, `onOpen(rel)`; mọi mẩu trừ cuối là nút mở thư mục đó
  (`pathOf` `:34`: `""` = gốc, else các tên nối `/`), mẩu cuối `aria-current="page"`; dấu ›; dài thì gấp giữa thành "…" có menu
  (của vendor). CSS `.hv-crumbs` `src/styles/kit.css:1082`; phone < 560 px (`:1097`) khi đã gấp hết: ẩn dòng "N dòng · LF",
  ẩn chữ của mẩu gốc (icon còn, tên vẫn đọc bởi AT), ẩn "…" → thanh editor còn "📁 › Row.tsx" (tên file luôn thấy).
  Dùng ở `src/components/files/FilesView.tsx:91` (sidebar: `root › thư mục đang đứng`, `data-testid="files-crumbs"`) và `:133`
  (thanh editor, `data-testid="files-path"` giữ, `maxItems={8}`); bấm mẩu → `openFolder` (`:80`): `setFolder` + mở sẵn tổ tiên
  trong cây (như bấm trong cây). CSS chết `.hv-files__root`, `.hv-files__path` xoá khỏi `src/styles/files.css`.
- **Ảnh**: `shots/files-open-{before,after}-1440x900.png` (sau: sidebar "herdgate › … › kit", thanh editor
  "herdgate › herdview › src › components › kit › Row.tsx"), `-390x844.png` (sau: "📁 › Row.tsx").
- **i18n**: `files.folderPath`, `files.filePath` ở cả `src/lib/i18n.ts:1125` và `src/lib/i18n.vi.ts:1102`.
- **Test**: `test/kit-recipes-r5.test.ts:206` (pathOf; nav có tên, title = đường dẫn đủ, nút/`aria-current`/chevron đếm đúng;
  không file → thư mục là nơi hiện tại; gấp theo `maxItems`); `test/ui/kit-firefox.mjs:434` (desktop & phone: 4 mẩu, 3 nút,
  1 "…", current "Row.tsx", tên đủ, không tràn). Không có suite UI nào cho Files từ trước (chỉ unit `s7b-files`, `files-model`).

### 1.5 W4 — Machines: cụm nút hành động của hàng không bị xé

- **Trước**: hàng "Local host" — "Open Workbench ⋯ ↑" một dòng, "↓" rơi xuống dòng dưới (ảnh `shots/machines-before-1440x900.png`,
  cột Trạng thái 22%).
- **Sau**: `src/components/machines/MachinesTable.tsx:303` bọc ⋯ ↑ ↓ trong `<span class="hv-s6-row-icons">` (một cụm không gấp,
  `src/styles/s6.css:231`); rộng cột Trạng thái 22% → 26%, Name 32% → 30%, Panes 46% → 44% (`src/styles/s6.css:161–163`).
  Ảnh `shots/machines-after-1440x900.png`: bốn nút một dòng. CSS thuần — không phải item Tavrix; thay đổi "dùng item Tavrix" của
  view Machines là bộ xương W1 (`/tmp/hv-ui-rebuild/shots-slow/skeleton-machines-after-1440x900.png`).
- Suite: `s6-machines`, `s6c-machines`, `herdr-machines`, `fleet` — mục 3.

## 2. Chưa làm và lý do

- **W3 Agents (board, Subagents)**: không có cải thiện rẻ và an toàn — board đã đạt pattern `agent-inbox`/D05 ở đợt UX trước
  (`shots/agents-before-1440x900.png` mở ra so: không còn điểm thô như danh sách commit); các ý tưởng `mission-control`
  (một radiogroup lọc có số), `run-inspector` (hàng facts 6 ô) ghi thành đề xuất ở `01-learn.md §5`, cần đo trước vì đụng
  `s4-agents`, `review-queue`, `evidence`.
- **W2 Changes "+N −M"** (`change-summary`, T1 Lab-only) và **chat `response-stream`**: đề xuất — hợp đồng backend không có
  luồng streaming, lợi ích thấy được nhỏ so với rủi ro đụng `TerminalComposer` (cấm).
- **W5 Settings / dialog / lượt đồng bộ cuối**: chưa kịp trong ngân sách; Settings đã đúng pattern `settings-layout`
  (`01-learn.md §2`), không có điểm thô rõ để sửa an toàn.
- **W5 Catalog docs panel** (`docs.json`): đo `vendor/tavrix/docs.json` = 1 489 901 B, **gzip -9 = 347 206 B** (so với entry
  JS 306 783 B gz) — một chunk riêng lớn bằng entry, lại phải `JSON.parse` 1,5 MB trên main thread khi mở item (rủi ro INP).
  Giải pháp đúng là chia `docs.json` theo item lúc build (sửa `scripts/` — ngoài phạm vi được sửa) → **đề xuất**, không làm.
  View Catalog vẫn có bộ xương W1.
- **Explorer / Command palette / Host menu / Notifications / Setup guide / Tips**: giữ — đã đúng chuẩn (đề xuất nhỏ ở `01-learn.md §5`).

## 3. Số liệu (môi trường `env -i`, xem brief)

| Kiểm | Lệnh | Kết quả |
|---|---|---|
| tsc | `npx tsc --noEmit -p .` | exit 0 |
| unit | `node --test "test/*.test.ts"` | **1296 = 1295 pass / 0 fail / 1 skipped** (`/tmp/hv-ui-rebuild/unit-final.log`; baseline 1280 = 1279/0/1) |
| i18n | đếm key | en **1943** = vi **1943** (baseline 1928; test `every label key exists in i18n` ok) |
| kit-conventions | `node --test test/kit-conventions.test.ts` | 5/5 — item `pro` chỉ trong kit; mọi recipe mới được barrel re-export; báo cáo 123 import primitive ngoài kit (chưa đo riêng baseline; đợt này không thêm import primitive nào ngoài kit — HistoryTab bỏ `tree-view`, không nằm trong danh mục đếm) |
| suite `kit` | `verify --only kit --builds kit` | pass (4 probe mới: ViewSkeleton, CommitList, Empty compact, Crumbs; desktop + phone) |
| suite đụng History | `verify --only release,evidence,ux-views,fit,s8-shell --builds web,preview,kit` | 5/5 pass (sau CommitList + Empty compact) |
| suite đụng Machines | (trong verify đầy đủ lần 2) | `s6-machines`, `s6c-machines` (1280×860), `herdr-machines`, `fleet` pass |
| entry | `gzip -9 -c build*/assets/index-*.{js,css}` | JS gz 304 756 → 306 783 (+2 027 B); CSS gz 55 699 → 56 751 (+1 052 B) |
| verify đầy đủ (lần 2) | `node scripts/verify.mjs --out /tmp/hv-ui-rebuild/verify-final2` | **43 pass / 0 fail / 0 timeout / 0 refused / 3 skipped**, 433 s (baseline 43/0/0/0/3) — report `sha256:5573…` xem `/tmp/hv-ui-rebuild/verify-final2/report.md` |
| verify đầy đủ (lần 1) | `… --out /tmp/hv-ui-rebuild/verify-final` | 42/1/0/0/3: `s6-explorer-move` fail ở bước phone "p1 is selected again" (`until` 6 s, `test/ui/s6-explorer-move-firefox.mjs:466`) khi các lane chạy song song; chạy riêng ngay sau đó **pass** (69 s, `/tmp/hv-ui-rebuild/verify-s6x`), lần 2 đầy đủ pass. Bước này chỉ đụng Explorer (không có thay đổi nào của đợt này trong đường đi đó) → đọc là nhịp thời gian dưới tải, không phải hồi quy; **chưa** chạy lần ba để xác nhận |

## 4. Harness chụp ảnh (`shots.mjs`) — một lỗi đã sửa, ảnh before đã chụp lại

Bản đầu của `shots.mjs` gửi `\uE001` để "đóng dialog": mã WebDriver của Escape là **`\uE00C`** (`\uE001` = Unidentified), nên
không dialog nào đóng được và mọi ảnh phone (before lẫn after đầu tiên) đều bị sheet "Switch pane" của palette che. Đã sửa
(4 chỗ), thêm ghi log dialog đang mở lúc chụp, và **chụp lại toàn bộ ảnh before** từ `build-before` (27 ảnh) — ảnh before
so sánh trong báo cáo này là bản sạch. `HV_SHOTS_SLOW_CHUNKS=<ms>` giữ bốn chunk lazy để chụp bộ xương; `HV_SHOTS_ONLY`
nhận tên ảnh hoặc tên flow; `files-open` mở `herdview › src › components › kit › Row.tsx` trước khi chụp.

## 5. Rủi ro còn lại

- **Mật độ Git › History** giảm (40 px/hàng hai dòng); nếu chủ muốn dày hơn: giảm `--hv-kit-cmt` về 36 px và bỏ dấu tác giả.
- **Dấu tác giả là agent** chưa được bật ở đâu (backend `git.log` chỉ trả tên) — prop `agent` đã có, chờ dữ liệu.
- **Cột Trạng thái Machines 26%** chỉ đo ở 1440 và 1280 (suite `s6c` chạy 1280×860, xanh); 768–900 px cụm ⋯ ↑ ↓ vẫn có thể
  xuống dòng thứ hai — nhưng là **cả cụm**, không xé (đó là mục đích của `.hv-s6-row-icons`).
- Chưa đo: gate INP/heap (`test/perf/*.mjs`) không nằm trong `verify`; entry tăng 2 KB gz là dưới mọi ngưỡng từng ghi trong
  AGENTS.md nhưng **không có số gate trong đợt này**.

## 6. Phạm vi ghi giữ lại — file tạo / đổi / chưa track (`git status --short -uall` tại `271360ba`)

Đổi (15 tracked): `herdview/src/App.tsx`, `herdview/src/components/ViewSkeleton.tsx` (**xoá**), `herdview/src/components/files/FilesView.tsx`,
`herdview/src/components/git/HistoryTab.tsx`, `herdview/src/components/kit/Feedback.tsx`, `herdview/src/components/kit/index.ts`,
`herdview/src/components/machines/MachinesTable.tsx`, `herdview/src/components/release/ReleaseHistory.tsx`, `herdview/src/lib/i18n.ts`,
`herdview/src/lib/i18n.vi.ts`, `herdview/src/styles/files.css`, `herdview/src/styles/kit.css`, `herdview/src/styles/s6.css`,
`herdview/test/ui/kit-firefox.mjs`, `herdview/test/ui/kit/main.tsx`.

Tạo (chưa track): `herdview/src/components/kit/{ViewSkeleton,CommitList,Crumbs}.tsx`, `herdview/test/kit-recipes-r5.test.ts`, và thư mục
`docs/specs/2026-12-10-herdview-ui-tavrix-rebuild/` (`01-learn.md`, `01-tiers.mjs`, `02-report.md`, `shots.mjs`, `shots/` 12 ảnh).

Không đụng: `vendor/**`, `package.json`/lockfile (không dependency mới), `server/**`, `adapter/**`, `src/lib/protocol/**`, `scripts/**`,
`docs/DEV-LOOP.md`, đường input terminal (`attach/ime-*/telex/input-queue/keys.ts`, `TuiTerminalView`, `XtermView`, `TerminalComposer`),
`herdview/dist/`. Không commit/push/nhánh/stash; không mở worker khác.
