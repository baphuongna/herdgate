# 03 — Báo cáo Catalog › Docs: tài liệu từng item của image TavrixUI (main 7a8b511)

Worktree `/home/bom/.herdr/worktrees/herdgate/hv-ui-catalog-docs`, nhánh `hv-ui-catalog-docs`, base `5bbd4cae`. Bốn nhiệm
vụ của handoff (01-learn.md §5, dòng **Catalog**), một commit cho mỗi nhiệm vụ, cộng hai commit sửa lỗi tìm ra khi đo:

| commit | nhiệm vụ |
|---|---|
| `c112a29a` | 1 — `docs.json` nạp từng item một: plugin chia 269 file, entry không đổi |
| `dc68b1b7` | 2 — khung chi tiết: `Empty` trước khi chọn; mục **Docs** cạnh Preview/Source |
| `6a31d708` | 3 — đọc dễ hơn: ghi chú đường dẫn của đoạn mã, cột giữ độ rộng đọc, mọi nhãn qua `t()` |
| `765c28db` | sửa — "Read again" với cả index (index thành asset, gọi bằng URL) |
| `82f76d56` | sửa — trang không cuộn vượt shell khi Docs về ("no layout jump") |
| commit cuối của báo cáo này | 4 — đo INP, index lấy trước khi rảnh, báo cáo + ảnh |

Mọi đường dẫn tính từ `herdview/` trừ khi ghi khác. Build dựng bằng `env -i PATH=… TERM=dumb npx vite build --outDir /tmp/hv-ui-catalog/build-*`,
không đụng `herdview/dist/`. Ảnh before từ `/tmp/hv-ui-rebuild/build-before` (`5bbd4cae`), after từ `/tmp/hv-ui-catalog/build-final`
(HEAD): năm ảnh before/after chụp bằng harness của spec (`shots.mjs`, bổ sung flow `catalog-docs`), năm ảnh chi tiết bằng
`/tmp/hv-ui-catalog/probe-ui.mjs` trên cùng bản. Đo INP bằng Chrome 150
(`test/perf/chrome.mjs`), kiểm bằng Firefox 152 headless (`test/ui/firefox.mjs`).

## 0. Tóm tắt một trang

| Nhiệm vụ | Đã làm | Số |
|---|---|---|
| 1. Nạp từng item | `tavrixDocsPlugin` (`scripts/catalog-vite.ts`): mỗi item một **asset** `assets/tavrix-doc-<section>-<id>-<hash>.js`; một index 269 khóa; app `import()` theo URL. Import tĩnh `docs.json` dưới `src/` bị test cấm | 269 file: 859 / 1 954 / 5 226 B gz (nhỏ nhất / trung vị / lớn nhất), tổng **536 622 B gz**; index 4 946 B gz; trước đây một file 347 206 B gz. Entry JS **không đổi** ở commit 1 |
| 2. Khung chi tiết | kit `Empty` trước khi chọn; **Docs** là công tắc (aria-pressed) cạnh Preview/Source/CSS; kit recipe 25 `ItemDocs` đọc tài liệu: when / when not / usage + Copy / props / accessibility / keyboard / responsive / motion / requirements / related; mục rỗng không vẽ; `Loading` giữ chỗ; `ErrorState` + "Read again"; liên kết mở item kia. ≥ 960 px inspector: cạnh preview; dưới đó: một cột | hai cột 563 + 451 px ở 1440; một cột 640 px ở 1280; một cột 360 px ở 390, không tràn ngang; từ lúc loading sang ready pane, list và cột Docs **không nhích** (sau 82f76d56) |
| 3. Chất lượng đọc | Dòng ghi chú dưới đoạn mã ("Đường dẫn trong đoạn mã là của TavrixUI…"); cột tối đa 40rem; `text-wrap: pretty`; 29 key `t()` (en + vi) | i18n en = vi **1972 = 1972** (base 1943) |
| 4. Đo INP | Preset phone (390×740, dpr 3, coarse), trang nguội, ba cú chạm thật; sample INP theo `test/perf/README.md`; thêm "chạm → khung hình có Docs". Từ số đo: lấy index trước khi rảnh (một round trip cho item đầu) | lần đầu mở item (n = 40): **INP cú chạm hàng p50 64 / p95 88 ms** (base 40 / 72); **chạm → Docs trên màn p50 89 / p95 138 ms**, dưới 200 ms ở 39/40 sample (không lấy index trước: 127 / 180); ở 4× CPU: p50 202 / p75 256 ms (mục 4) |

Số liệu kiểm (mục 6): `tsc` 0 lỗi; unit **1317 = 1316 / 0 / 1 skipped** (base 1296 = 1295/0/1; +21 test); verify đầy đủ: **43 pass / 0 fail / 0 timeout / 0 refused / 3 skipped** (522 s; lần một dưới tải 25–34 có 4 suite lỗi thời gian, chạy lại từng suite pass — mục 6).

## 1. Nạp từng item (nhiệm vụ 1 — `c112a29a`, hoàn tất ở `765c28db`)

`vendor/tavrix/docs.json` ở 7a8b511: 1 489 901 B thô, **347 206 B gz** — bằng cả entry JS; 269 khóa `section/id`, 269 item
đều có tài liệu. 02-report.md để dạng đề xuất vì phải parse 1,5 MB trên main thread khi mở item. Giờ build chia nó:

- **Plugin** `tavrixDocsPlugin` (`scripts/catalog-vite.ts`), đăng ký ở `vite.config.ts` (+2 dòng). `readTavrixDocs` đọc và
  kiểm file (mỗi khóa phải là `section/id` của catalog); `docModuleSource` in đúng dữ liệu của một item
  (`export default {…};`); `docChunkName` đặt tên file theo item để đọc được trong Network panel.
- **Build**: mỗi item một **asset** `assets/tavrix-doc-<section>-<id>-<hash>.js` — không phải chunk: chunk không ai import
  thì Rolldown tree-shake còn 20 B, và là entry nên `shellPlugin` đưa vào precache của service worker (shell.json 11 → 280
  mục; đo 10/12/2026). Asset nằm ở runtime cache only, đúng với "mở từng item một". 269 file: 859 / 1 954 / 5 226 B gz
  (nhỏ nhất / trung vị / lớn nhất — `screens/agent-thread`), tổng 536 622 B gz, 1 234 297 B thô.
- **Index**: `assets/tavrix-docs-index-<hash>.js` (4 946 B gz), `export const docs = { "<key>": "<file>", … }`, tên file
  tính **tương đối theo index** nên đi theo nhau dưới mọi base path. Emit khi chưa có tên file nào: digest 12 chữ số thập
  lục của text mỗi item đứng thay, `generateBundle` đổi digest thành tên; hash trong tên index tính trên bản digest đó, nên
  theo nội dung **mọi** item — index đã cache không thể trỏ về file của build cũ.
- **App gọi bằng URL**: `virtual:tavrix-docs-url` nói index ở đâu — build: `import.meta.ROLLUP_FILE_URL_…` (`/assets/…`,
  có base của nơi deploy); dev server: URL xây từ id của chính module (`/@id/__x00__virtual:tavrix-docs-index`); Vite SSR
  runner (test) không `import()` được URL thì nhận loader. `loadItemDoc` (`src/lib/catalog.ts`): index một lần, giữ; mỗi
  item một file, trả `null` nếu image không có tài liệu; lỗi không cache; `docFileUrl` ghép tên file với URL của trang
  (build nói index bằng *đường dẫn*, mà `new URL` không nhận đường dẫn làm base — mục 5).
- **Vì sao URL và `?retry=n`**: Firefox 152 và Chrome 150 không lấy lại một module khi `import()` của chính URL đó đã lỗi
  (lần hai reject ngay, không có request — đo 10/12/2026, `/tmp/hv-ui-catalog/import-retry.mjs`). "Read again" phải hỏi
  URL mới.
- Dev server: index giữ loader của từng item (`() => import("virtual:tavrix-doc/<key>")`), không có URL; đổi `docs.json`
  thì đọc lại và reload.
- `test/catalog-imports.test.ts` (7): cấm import tĩnh `docs.json` dưới `src/`, chặn cỡ từng file, và test hook của plugin ở
  ba dạng (dev, SSR, build) kể cả `generateBundle`.

Số (gzip -9): entry JS 1 008 213 → 1 015 929 B thô ở bản cuối (307 635 → 310 026 B gz; +2,4 KB — phần lớn là chuỗi tiếng
Anh của 29 key, recipe nằm trong entry như mọi recipe kit khác); `CatalogView-*.js` 238 757 → 242 525 B thô (45 179 → 46 511
B gz) và một `CatalogView-*.css` 409 B; entry CSS 330 945 → 334 504 B thô (56 848 → 57 440 B gz: khối recipe 25 trong
kit.css). `shell.json` vẫn 11 mục precache. Mở Catalog: 0 file tài liệu của item nào (chỉ index 5 KB, xem mục 4).

## 2. Khung chi tiết (nhiệm vụ 2 — `dc68b1b7`, `82f76d56`)

Trước (`CatalogView.tsx:238` ở base): một dòng chữ mờ "Browse TavrixUI / Select an item…". Sau:

- **Trước khi chọn**: kit `Empty` (`art="nothing"`, `data-testid="catalog-empty"`, `data-hv-preview="empty"`) — tiêu đề
  "Browse TavrixUI" (tên library) và câu dẫn theo library (có demo sống: "…inspect its source, read its documentation or
  try an available live demo" / chỉ mã nguồn), `t()` cả hai thứ tiếng.
- **"Docs"** cạnh Preview / Source / CSS: là **công tắc** (`aria-pressed`, `aria-controls`), bật sẵn, chỉ khi
  `library.docs`; tắt thì pane có cả bề rộng (1 026 px ở 1440), bật lại không tải lại lần hai. Ở thư viện khác, item nào
  có `homepage` vẫn có link "Docs" cũ trỏ trang chủ của item — không item nào của TavrixUI có `homepage`, nên không trùng
  tên; ghi ở mục 7.
- **Kit recipe 25 `ItemDocs`** (`src/components/kit/ItemDocs.tsx`, xuất qua barrel; CSS nối vào `styles/kit.css`): cột đọc,
  thứ tự cố định — When to use · When not to use · Usage (đoạn mã + Copy, trạng thái "Copied"/"Copy failed" qua
  `role=status`) · Props (bảng text: name / type / default / description; ở cột hẹp mỗi prop một khối, ô tự nêu tên mình) ·
  Accessibility · Keyboard · Responsive · Motion · Requirements · Notes for agents · Related. Mục rỗng không vẽ. Recipe
  không tải gì: nhận dữ liệu đã chuẩn hóa, `importPath`, `onOpen`. Base free: `separator` (qua `SectionHeader`) và `kbd`.
  Bàn phím: "Enter / Space: Activate the button" thành chip [Enter] [Space] rồi "Activate the button", có chữ "or" cho
  screen reader giữa hai phím thay thế; dòng không hẳn là phím ("Shift + arrows", "A–Z") giữ nguyên — trên 832 dòng
  keyboard của image: 1 389 run thành chip, 28 giữ nguyên.
- **`normalizeItemDoc`** (`src/lib/catalog.ts`): shape của docs.json theo cách recipe đọc — chỉ có gì vẽ nấy, không dòng
  trống; `whenNotToUse` dạng `{text, link}` thành liên kết tới item của catalog (237 liên kết, tất cả giải được; không
  giải được thì bỏ liên kết, giữ câu); `requirements` mất hai dấu ngăn upstream viết vào (`---`, `Related: …`), giữ
  "React 19".
- **Liên kết mở item** (`CatalogView.tsx` `openDocRef`): inspector đổi item, tiêu đề nhận focus, list theo — bộ lọc đang
  giấu item được xóa, trang của nó hiện, hàng của nó `aria-current`, cuộn tới hàng.
- **`Loading` / `ErrorState`** (`ItemDocsPane.tsx`): kit `Loading rows=12` giữ chỗ trong lúc tải; lỗi thì `ErrorState` +
  nút "Read again" (lần thử mới = URL mới, với cả index — mục 5); `[data-hv-docs=loading|error|ready]` và
  `data-testid=item-docs{,-loading,-error,-none}` để suite nhắm.
- **Bố cục** (`inspector.css`, đi theo chunk của CatalogView, không vào entry): khung inspector là query container; từ
  960 px hai cột `1.25fr / 1fr` (563 + 451 px ở 1440, đã trừ gutter của thanh cuộn), dưới đó một cột, cùng thứ tự đọc. 1280×800: pane 866 px, cột tài liệu 640 px dưới pane.
  390×844 coarse: cột 360 px dưới pane, dưới nếp gấp; `documentElement.scrollWidth` 390 = viewport với tài liệu lớn nhất
  của image (`screens/app-shell`, gần 4 000 px cao).
- **Không nhảy bố cục** (82f76d56): xem mục 5 — trước sửa, khi Docs về thì cả document thành cuộn được (900 → 1 989 px ở
  1440) và pane hẹp đi 7 px; sau sửa, đọc ở trạng thái `loading` (demo đã lên) và `ready`: pane, list, cột Docs (x, y, bề
  rộng) và `clientWidth` của document **giống hệt nhau** ở 1440 và 390; chỉ cột Docs cao lên (356 → 2 218 px; 524 → 2 298).

Firefox 152, `vite preview` của bản cuối (1440×900, 1280×800, 390×844 coarse): không lỗi trang; mười mục đúng thứ tự;
Related → Chat Composer (tiêu đề H2 nhận focus, list về "269 of 269 items", trang 1/9, hàng `chat-composer` current);
Docs tắt/bật như trên; tiếng Việt: "Tài liệu", "Khi nào dùng / Khi nào không dùng / Cách dùng / Props / Trợ năng / Bàn
phím / Thích ứng màn hình / Chuyển động / Yêu cầu / Liên quan", "Chép", cột "Tên / Kiểu / Mặc định / Mô tả".

## 3. Chất lượng đọc (nhiệm vụ 3 — `6a31d708`)

- Mọi đoạn mã upstream viết `import { Button } from "@/components/ui/button"` — đường dẫn của TavrixUI, Herdview không có
  (ở đây recipe trong kit import `@tavrix/<section>/<id>`, màn hình lấy recipe). Đọc như của mình thì người đọc đi tìm một
  thư mục không tồn tại. Dưới khối Usage một dòng nhỏ (12,5 px, muted): *"The paths in this snippet are TavrixUI's own. In
  Herdview a kit recipe imports `@tavrix/components/button` and a screen takes the recipe."* / *"Đường dẫn trong đoạn mã
  là của TavrixUI. Trong Herdview, recipe trong kit import … còn màn hình lấy recipe đó."* — đường dẫn là của item đang
  mở, đúng cái "Copy path" chép. Không đoạn mã thì không ghi chú.
- Cột đọc giữ độ rộng: `max-width: 40rem`. Cạnh nhau ở 1440 vốn 451 px; một cột (≤1280 mở list, mọi tablet, phone) trước
  đó chạy rộng bằng inspector (862 px ở 1280 — dòng 130 ký tự).
- `text-wrap: pretty` cho văn: không chữ mồ côi cuối đoạn, ở nơi trình duyệt biết làm.
- Nhãn: 23 key `kit.docs.*` (recipe gọi 22, `kit.docs.readAgain` ở pane), 6 key `catalog.*` quanh nó (`catalog.browse`,
  `browseHintLive`, `browseHintSource`, `docs.title`, `docs.none`, `docs.loadFailed`); en và vi thêm cùng lúc, chỉ thêm
  dòng vào hai file nhiều worker (`i18n.ts`, `i18n.vi.ts`: +29/+29, cuối đối tượng). `test/kit-recipes-r6.test.ts` đọc
  mã recipe: không chữ nào giữa hai thẻ không đến từ `t()` hoặc từ dữ liệu.

## 4. Đo INP của lần đầu mở item (nhiệm vụ 4)

**Phép đo** (`/tmp/hv-ui-catalog/inp.mjs`, theo `test/perf/README.md` "Định nghĩa mẫu INP"): Chrome 150.0.7871.46, preset
phone 390×740 dpr 3, touch → `(pointer: coarse)` đúng; **mỗi sample một trang nguội** (cache tắt, storage của origin xóa
— không service worker, không HTTP cache), rồi ba cú chạm thật qua CDP: menu Herdview → "Catalog" → hàng đầu (AI Answer),
cách nhau 150 ms và 300 ms sau khi status ghi "269 of 269 items" (300 ms là thời gian một người cần để nhắm). Hai số,
đều theo đồng hồ của trang:

- **INP cú chạm**: `duration` lớn nhất trong các entry `PerformanceEventTiming` cùng `interactionId` của cú chạm (entry
  mang max ghi kèm — luôn `click` của hàng), chờ họ entry xong rồi 900 ms lặng;
- **chạm → Docs trên màn**: `pointerup` của cú chạm hàng → `requestAnimationFrame` đầu tiên sau khi
  `[data-hv-docs="ready"] [data-testid="item-docs"]` đã trong DOM (= tải + parse + vẽ index và file item, những việc diễn
  ra ở task riêng sau handler của cú chạm, nên Event Timing không thấy), và → khung hình kế tiếp (chắc chắn đã vẽ).

Chuỗi theo cùng một đồng hồ: index về (`indexFetched`), file item về (`itemFetched`), evaluate + React render + commit
(`evaluateAndDraw`), → khung hình (`toFrame`). Phân vị nearest-rank; p95 cần n ≥ 20. **Chạy xen kẽ** — mỗi vòng một
sample của từng bản theo thứ tự base → không prefetch → HEAD — để tải của máy (loadavg 4 lõi, các agent khác chạy suite
Firefox suốt) rải đều lên cả ba. Số liệu và log: `/tmp/hv-ui-catalog-docs/inp-*/summary.json`.

Ba bản: **base** = `5bbd4cae` (không có Docs); **không prefetch** = `82f76d56` trừ lấy index trước (`6a31d708` + hai bản
sửa, tức HEAD khi chưa có thay đổi của nhiệm vụ 4); **HEAD** = bản cuối (index lấy khi view rảnh). "Index đã có" = index
về trước cú chạm (âm so với cú chạm).

### Không throttle, hai lần chạy xen kẽ (loadavg 10–17 lúc đo), n = 40 mỗi bản

Hai lần (n = 20 mỗi lần, `inp-calm-final` và `inp-calm2`), gộp:

| | INP cú chạm hàng p50 / p75 / p95 (max) | chạm → preview ok p50 / p95 | chạm → **Docs** p50 / p75 / p95 (max) | khung kế tiếp p50 / p95 (max) | chuỗi p50: index · item · evaluate+vẽ · khung |
|---|---|---|---|---|---|
| base (không Docs) | **40 / 48 / 72** (96) | 73 / 112 | — | — | — |
| không prefetch | 56 / 72 / 88 (152) | 101 / 144 | 127 / 144 / 180 (257) | 155 / 227 (340) | 68 · 100 · 22 · 0,3 ms |
| **HEAD** | **64 / 64 / 88** (160) | 126 / 184 | **89 / 111 / 138** (284) | **121 / 181** (292) | đã có (về trước cú chạm 310 ms) · 64 · 19 · 0,2 ms |

- **Đích "< 200 ms" cho tải + parse + vẽ Docs: p95 138 ms, dưới 200 ms ở 39/40 sample** (khung hình kế tiếp — chắc chắn
  đã vẽ — p95 181 ms, 39/40). Sample ngoài 200 ms của cả hai bảng là cùng một lúc tải nhảy (loadavg 17); không prefetch:
  p95 180 ms, 39/40, khung kế tiếp 36/40. Long task trong cửa sổ: base 1, không prefetch 4 (max 80 ms), HEAD 6 (max
  114 ms) trên 40 sample.
- **Lấy index trước đỡ một round trip**: Docs p50 127 → 89 ms (−38 ms), p95 180 → 138; chuỗi chỉ còn một lần đi-về (file
  item, 64 ms) rồi 19 ms vẽ. Với Gateway thật (RTT 50–300 ms) đây là một RTT của lần mở item đầu — không đo được ở đây,
  loopback.
- **INP của cú chạm** (phản ứng ngay của list + inspector): base p50 40 → 56–64 ms: inspector giờ vẽ thêm khung Docs
  (Loading) và nút Docs; p95 88 ms, xa ngưỡng 200.
- **Đánh đổi**: demo báo "ok" muộn hơn — p50 73 (base) → 101 (không prefetch) → 126 ms (HEAD): công việc vẽ Docs về sớm
  hơn nên xen vào lúc demo đang dựng lần đầu; thời điểm mọi thứ đã lên (muộn hơn trong hai cái) hai bản gần nhau (127 ↔
  126 ms ở p50). Đã thử `startTransition` cho state "ready" để nhường main thread cho demo (4× CPU, xen kẽ n = 10,
  loadavg 12–21): Docs **chậm hơn** (p50 272 → 380 ms) mà preview ok không sớm hơn (382 → 402 ms) → bỏ, không vào commit.
- Từng lần (n = 20): lần 1 — base 40/48/48, không prefetch 56/64/72 với Docs 126/144/151 (153), HEAD 56/64/80 với Docs
  76/103/126 (132); lần 2 — base 48/56/80 (96), không prefetch 64/80/96 (152) với Docs 127/143/197 (257), HEAD 64/64/112
  (160) với Docs 100/120/185 (284). Lần chạy trước đó khi máy yên hẳn (loadavg 4–7, n = 20, không xen kẽ, chỉ base và bản
  không prefetch): base 48/56/72; Docs 89/102/138 (184), khung kế tiếp 113/127/151 (222), chuỗi 52 · 72 · 13 · 2,6 ms, 0
  long task — HEAD ở tải 10–17 cho cùng con số.

### CPU throttle 4× (điện thoại chậm), loadavg 11–16, n = 10 mỗi bản, xen kẽ

| | INP cú chạm hàng p50 / p75 (max) | chạm → preview ok p50 | chạm → **Docs** p50 / p75 (max) | khung kế tiếp p50 / p75 (max) | chuỗi p50: index · item · evaluate+vẽ |
|---|---|---|---|---|---|
| base (không Docs) | 88 / 96 (104) | 157 | — | — | — |
| không prefetch | 120 / 136 (144) | 233 | 282 / 296 (442) | 396 / 419 (579) | 109 · 189 · 89 ms |
| **HEAD** | 120 / 128 (152) | 337 | **202 / 256** (361) | 311 / 388 (398) | đã có · 114 · 69 ms |

- 4× CPU: **không đạt 200 ms ở p50** (202 ms — sắp; p75 256 ms); không prefetch thì 282 ms. INP cú chạm 120 ms vẫn dưới
  200. Ở mức này đánh đổi rõ hơn: preview ok p50 337 ms (base 157) — Docs về sớm hơn 80 ms nhưng demo ok muộn hơn ~100 ms.
- Lần chạy trước (máy yên 4–7, không xen kẽ, n = 10): base 88, không prefetch 120 (INP cú chạm); Docs 253 / 328 (max
  432); preview ok 154 (base) → 237; chuỗi 103 · 152 · 95 ms — cùng dạng số.

### Máy bận (loadavg 25–34), không throttle, n = 20 mỗi bản, xen kẽ — để thấy mức nhiễu

base 64 / 80 / 104 (144); không prefetch 96 / 112 / 128, Docs 226 / 246 / 343 (433); HEAD 96 / 112 / 192 (216), Docs
154 / 205 / 297 (399), index đã có 20/20. Mọi số ~1,7× của lúc tải 10–17 — đọc là mức tải của máy, không phải của bản
build (ba bản cùng chịu).

Lỗi console duy nhất trong mọi sample, cả base: một 404 của `/favicon.ico` (trình duyệt xin khi trang nguội, cache tắt) —
không liên quan.

### Thay đổi đi kèm: index lấy khi view rảnh

`CatalogView` mount xong, `requestIdleCallback` (không timeout: trang bận thì không lấy, mở item sẽ lấy như cũ) gọi
`preloadItemDocIndex()` (`src/lib/catalog.ts`): `import()` index 5 KB gz một lần, không bao giờ ném. Mở Catalog **không**
tải file tài liệu của item nào (suite assert); index về trước cú chạm 316 ms (p50) ở preset phone. Lỗi lần lấy này không
tính: lần thử kế là URL mới (`docsIndexFailures`), nên một prefetch hỏng không làm lần mở đầu tiên mất lượt — đo qua
bridge, mục 5.

## 5. Hai lỗi tìm ra khi làm nhiệm vụ 4, đã sửa

**5.1 — "Read again" không với tới index (`765c28db`).** 269 file item là asset gọi bằng URL, nhưng index (bảng
`section/id` → file) vẫn là chunk qua `import("virtual:tavrix-docs-index")`: một lần fetch lỗi là module map giữ lỗi
mãi, mọi "Read again" sau đó reject ngay không request, với mọi item, cho tới khi reload. Sửa: index thành asset (mục 1),
`virtual:tavrix-docs-url` nói chỗ, lần thử mới = `?retry=n` với cả index. Trên app có build, qua bridge của sản phẩm, N
request đầu của một file trả 503 (Firefox 152, `/tmp/hv-ui-catalog/read-again.mjs`):

| kịch bản | sau khi view rảnh | mở button | "Read again" |
|---|---|---|---|
| index: 2 × 503 | 1 lỗi / 1 request | lỗi (2/2) | **ready**, 10 mục, request thứ ba 200 |
| index: chỉ prefetch lỗi | 1 lỗi / 1 request | **ready** ngay (1/2) — lần thử đầu của pane là URL mới | — |
| file của button: 1 × 503 | 0 | lỗi (1/1) | **ready**, 10 mục (1/2) |

Dev server cùng trình duyệt: `virtual:tavrix-docs-url` là `http://…/@id/__x00__virtual:tavrix-docs-index`; `import(where)`
và `import(where + "?retry=1")` cho hai instance khác nhau (269 khóa mỗi cái). Trong lúc sửa phát hiện thêm: build nói
index bằng đường dẫn `/assets/…`, `new URL(entry, "/assets/…")` ném `TypeError` trước mọi request — chỉ build lộ ra
(location của dev server là URL đầy đủ) → `docFileUrl(location, entry, document.baseURI)`, có test.

**5.2 — trang cuộn vượt shell khi Docs về; cột hẹp đi 6–12 px (`82f76d56`).** Đọc pane ở `loading` (demo đã lên, file item
giữ 2 s) và ở `ready`: `documentElement.scrollHeight` 900 → 1 989 (1440×900), 844 → 2 753 (390×844); trong suite là
5 472 px. Nguyên nhân: recipe dùng lại class `.ui-kbdc__sr` (chữ ẩn cho screen reader) của vendor **ngoài** `.ui-kbdc`
— chữ "or" giữa hai chip phím, `<caption>` của bảng props — và class đó là `position: absolute`; `.ui-kbdc` thì
`position: relative` qua `:has()`, còn gốc của recipe thì không (`container-type: inline-size` không phải containing
block trong Firefox: `offsetParent` = `body`). Containing block của chúng là trang: thoát khỏi vùng cắt của cột cuộn, đứng ở
vị trí vốn có của chúng trong dòng — sâu trong tài liệu — và kéo chiều cao cuộn được của viewport ra theo. Thanh cuộn trang xuất hiện
(hẹp 6 px) cùng thanh cuộn của cột (6 px nữa): pane 567 → 560 px ở 1440, 360 → 354 ở 390, đúng lúc Docs về. Sửa:
`.hv-docs { position: relative }` (kit.css, chỉ nối dòng) và `[scrollbar-gutter:stable]` cho vùng cuộn của inspector.
Sau sửa: pane, list, cột Docs (x, y, bề rộng), `clientWidth` không đổi từ loading sang ready ở cả hai kích thước;
`scrollHeight` giữ 900 / 844.

## 6. Số liệu (môi trường `env -i`, xem brief)

| Kiểm | Lệnh | Kết quả |
|---|---|---|
| tsc | `npx tsc --noEmit` | exit 0 |
| unit | `node --test "test/*.test.ts"` | **1317 = 1316 pass / 0 fail / 1 skipped** (base 1296 = 1295/0/1; `catalog-imports` 3 → 7, `catalog-docs` 7, `kit-recipes-r6` 10; `/tmp/hv-ui-catalog/unit-final2.log`) |
| i18n | đếm key | en **1972** = vi **1972** (base 1943; +29 mỗi file, chỉ thêm dòng) |
| kit | `kit-conventions` | 5/5; recipe 24 → 25, barrel re-export `ItemDocs` (test quét thư mục kit, không cần đăng ký) |
| suite `catalog` | `verify --only catalog` (build preview) | pass — thêm: Empty trước khi chọn, mười mục, một file mỗi item, Related mở item, Docs tắt/bật, **trang không cuộn, cột cuộn** (1440), Docs dưới pane ở 390×640 |
| suite `share`, `kit` | `verify --only share,kit` | pass (`share`: selector `main pre` → `[data-hv-pane="source"] pre`, vì Docs có `pre` riêng) |
| verify đầy đủ (lần 2) | `node scripts/verify.mjs --out /tmp/hv-ui-catalog/verify-final2` | **43 pass / 0 fail / 0 timeout / 0 refused / 3 skipped**, 522 s, head `82f76d56` + thay đổi của nhiệm vụ 4 (cây bẩn); report `sha256:d8e52dc2…`, `/tmp/hv-ui-catalog/verify-final2/report.md` |
| verify đầy đủ (lần 1) | `… --out /tmp/hv-ui-catalog/verify-final` | 39 / 4 / 0 / 0 / 3 dưới loadavg 20–34: `kit` ("the sheet docks to the bottom edge": 739 ≠ 740 px — một điểm ảnh của sheet đang anim), `s4-agents` ("Firefox BiDi did not start"), `s6c-machines` và `s6-explorer-move` (DOM timeout). Bốn suite chạy lại ngay sau đó, từng cái một: **pass** (`verify-rerun`, `verify-rerun3`); lần 2 đầy đủ pass. Không thay đổi nào của đợt này nằm trong đường đi của ba suite sau |
| entry | `gzip -9` build cuối (`/tmp/hv-ui-catalog/measure-final.txt`) | JS 307 635 → **310 026 B gz** (+2 391); CSS 56 848 → **57 440 B gz** (+592); `CatalogView` 45 179 → 46 511 B gz |
| docs | 269 file + index | 536 622 B gz + 4 946 B gz; không precache (shell.json 11) |

## 7. Rủi ro còn lại, đề xuất (chỉ đề xuất — D01–D13, O7–O11 không đổi)

- **Điện thoại chậm (4× CPU)**: Docs p50 202 / p75 256 ms sau lần đầu mở — trên đích 200. Phần còn lại là evaluate + vẽ
  (69 ms ở 4×) và một round trip của file item (114 ms). Nếu cần: giảm chi phí vẽ của recipe (chip `Kbd` của vendor cho
  từng phím, bảng props) hoặc lấy trước file của item được focus trong list — chưa làm, chưa đo.
- **Đánh đổi với demo**: Docs về sớm hơn → demo báo ok muộn hơn (p50 +25 ms máy vừa tải; ~+100 ms ở 4×). Tổng thời gian
  như nhau. `startTransition` đã thử, loại (mục 4).
- **Lấy index trước** tốn 5 KB gz khi vào Catalog (chỉ library có `docs: true`, nay là TavrixUI); trang đang bận thì
  không lấy.
- **`scrollbar-gutter: stable`** ở vùng cuộn của inspector: nơi scrollbar là overlay (phone, macOS) không chiếm chỗ;
  Linux/Windows scrollbar cổ điển thì dựi sẵn 6–17 px bên phải, cả khi không cuộn — đổi lấy không nhích khi cột bắt đầu
  cuộn.
- **Firefox** ghi lỗi console "A ServiceWorker intercepted the request and encountered an unexpected error" cho một
  module tải lỗi qua service worker (thực chất là 503) — chỉ là chữ, hành vi đúng.
- **Dev server**: "Read again" với *file item* lỗi vẫn không lấy lại được (loader có specifier cố định) — chỉ index; bản
  build thì cả hai. Người dùng chạy dev server reload được.
- **Library khác có `homepage`** (React Bits…): link "Docs" cũ trỏ trang chủ item vẫn ở thanh công cụ; nếu một library
  vừa có `homepage` vừa có `docs: true` sẽ có hai nút "Docs". Đề xuất đổi chữ link đó thành "Site" hoặc "Upstream" khi
  thêm docs cho library khác.
- **Chưa đo**: máy thật qua Gate (RTT), INP của các tương tác sau (cuộn trong Docs, bật/tắt Docs, Copy), heap. Chỉ đo
  trên máy phát triển, tải ghi kèm từng bảng.

## 8. Ảnh (`shots/`, 10 ảnh — năm before/after bằng `shots.mjs`, năm chi tiết bằng `probe-ui.mjs`, cùng bản build)

| ảnh | thấy gì |
|---|---|
| `catalog-docs-before-1440x900.png` | base, `button` mở: demo chiếm cả bề rộng, không có tài liệu |
| `catalog-docs-after-1440x900.png` | HEAD, `button` mở: nút **Docs** bật; cột tài liệu cạnh demo — When to use / When not to use / Usage (Copy) + ghi chú đường dẫn / Props |
| `catalog-docs-empty-after-1440x900.png` | kit `Empty` trước khi chọn (thay một dòng chữ mờ) |
| `catalog-docs-button-props-after-1440x900.png` | bảng Props cạnh demo |
| `catalog-docs-button-keyboard-after-1440x900.png` | mục Keyboard: chip phím, chữ "Activate the button" |
| `catalog-docs-related-after-1440x900.png` | liên kết Related mở Chat Composer: list theo, hàng current, tiêu đề nhận focus |
| `catalog-docs-button-vi-after-1440x900.png` | tiếng Việt: "Tài liệu", các mục, "Chép", ghi chú |
| `catalog-docs-before-390x844.png` | base, phone: `button` mở, demo |
| `catalog-docs-after-390x844.png` | HEAD, phone: `button` mở, Docs dưới nếp gấp |
| `catalog-docs-read-after-390x844.png` | HEAD, phone cuộn tới Docs: một cột 360 px, bảng props xếp khối, không tràn ngang |

Đủ bộ (kể cả `catalog-before-*`, `catalog-docs-off-*`, `catalog-docs-button-1280x800-*`) ở `/tmp/hv-ui-catalog/shots/`
và `/tmp/hv-ui-catalog/shots-spec/`.

## 9. Phạm vi ghi — file tạo / đổi từ `5bbd4cae`

Đổi (tracked): `herdview/scripts/catalog-vite.ts`, `herdview/vite.config.ts` (+2 dòng đăng ký plugin),
`herdview/src/lib/catalog.ts`, `herdview/src/components/catalog/{CatalogView,ItemPreview}.tsx`,
`herdview/src/components/kit/index.ts` (+1 dòng), `herdview/src/styles/kit.css` (+206 dòng, chỉ nối cuối file),
`herdview/src/lib/i18n.ts` và `i18n.vi.ts` (+29/+29, chỉ thêm dòng trước dấu kết thúc đối tượng, không đổi dòng có sẵn),
`herdview/test/catalog-imports.test.ts`, `herdview/test/ui/{catalog,share}-firefox.mjs`,
`docs/specs/2026-12-10-herdview-ui-tavrix-rebuild/shots.mjs` (flow `catalog-docs`).

Tạo: `herdview/src/components/catalog/{ItemDocsPane.tsx,inspector.css,tavrix-docs.d.ts}`, `herdview/src/components/kit/ItemDocs.tsx`,
`herdview/test/{catalog-docs,kit-recipes-r6}.test.ts`, báo cáo này, 10 ảnh trong `shots/`.

Không đụng: `vendor/**`, `package.json`/lockfile (không dependency mới), `server/**`, `adapter/**`, `src/lib/protocol/**`,
`docs/DEV-LOOP.md`, file của worker khác (Agents/Workbench/Fleet list, `App.tsx`), `test/kit-conventions.test.ts` (test
quét thư mục kit nên không cần đăng ký). Không deploy/restart/approve; không mở worker. Trạng thái cây ở commit cuối: sạch (`git status --short` không in dòng nào).
