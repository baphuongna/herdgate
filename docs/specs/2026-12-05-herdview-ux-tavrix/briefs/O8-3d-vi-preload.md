# O8-3d — chunk tiếng Việt được xin sớm (không inline script): module khởi động ngôn ngữ; chỉ giữ gì đo được

Bạn là worker trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`; HEAD có brief này). Cha là Pi ở pane
`wR:p1`. **KHÔNG commit, KHÔNG amend, KHÔNG git add/checkout/stash/clean, KHÔNG tạo worktree.** Đọc trước:
`docs/specs/2026-12-05-herdview-ux-tavrix/O8-plan.md` mục **"O8-3c xong"** ở cuối (lát bạn đã làm, `05f80000`: số đo,
giá của việc tách, và dòng "Kế tiếp [T]: O8-3d"), `herdview/AGENTS.md`. O8-3b, O8-3c **đã vào**. Song song có worker
khác sửa `src/web/**`, `src/cloud/main.ts`, `DEPLOY.md`, `README.md` gốc và test gốc (Gate — G2-4) trong cùng checkout
— **không đụng**, không chạy test gốc. **Mọi lệnh bash phải có `timeout`.** **Không bao giờ build vào `herdview/dist`**
của checkout (bài học C34): dựng trong bản sao cây — `git ls-files -co --exclude-standard -z | tar …` → thư mục tạm,
symlink hai `node_modules` (Cha dùng `/tmp/hv-o83c-accept/`, bạn dùng thư mục của mình dưới `/tmp/o83d/`).

## Vấn đề [Đ] (O8-3c)

Entry đã bỏ từ điển VI ra chunk `i18n.vi-*.js` (92 626 raw / 26 150 gz); `main.tsx` chỉ `loadLang("vi")` **sau khi**
entry chạy xong → VI lạnh FCP 381 → 404 ms (1440×900), 295 → 337 (390×740) (resource timing: `index` 58 → 120 ms,
`i18n.vi` 242 → 248 ms). Mục tiêu: trình duyệt xin chunk VI **song song với entry**, ngay từ HTML, khi — và chỉ khi —
ngôn ngữ yêu cầu là vi.

## Đề xuất của Cha sai một chỗ — sửa trước khi làm

O8-plan ghi "inline script trong `index.html`". **Không được**: Gateway và operator phục vụ document dưới CSP
`script-src 'self'` (`herdview/server/operator.ts:91`; chú thích ở `herdview/index.html:22–27`; `test/ui/cloud-firefox.mjs`
assert console im) → inline script bị chặn. Hướng đề xuất [T] thay thế, bạn có cách tốt hơn thì nói lí do:

- **`herdview/lang-boot.ts`** — module ngoài, ~15 dòng, **không import tĩnh gì** của app (kể cả `lib/i18n.ts`,
  `lib/client/prefs.ts` — nếu không sẽ kéo cả entry vào `lang-boot`): tự đọc `localStorage["herdview.pref.s8.lang"]` (JSON chuỗi
  `system|en|vi`; `prefs.ts:7,17–22`) + `navigator.language`, áp đúng luật `resolveLang` (`i18n.ts:1866–1870`: pref
  `en`/`vi` thắng; nếu không, `navigator.language` viết thường, cắt tại `-`/`_`, bằng `vi` → vi, còn lại en); nếu vi →
  `void import("./src/lib/i18n.vi.ts")` ngay (bắt lỗi im lặng — `loadLang` ở `main.tsx` vẫn là nơi quyết định và vẫn
  trả `false` được khi chunk hỏng). Đặt `<script type="module" src="/lang-boot.ts"></script>` **trước** script của
  `main.tsx` trong `index.html` (module chạy theo thứ tự tài liệu; fetch song song từ lúc parse). Rollup gộp: dynamic
  import cùng module với `loadLang` → **một** chunk `i18n.vi-*.js` (kiểm trong build manifest). EN **không** được tải
  chunk VI (quyết định xảy ra trước khi có request nào tới nó).
- Luật giữ nguyên: không polling, không socket mới, không inline, giữ tên file có hash. Người dùng EN không trả thêm
  gì ngoài một request nhỏ song song — **đo** cái giá đó (dưới).
- Hai bản của luật ngôn ngữ (`lang-boot` và `requestedLang()`) phải đi cùng nhau: thêm test pin chúng — bảng ca
  (pref × `navigator.language`) chạy hàm quyết định của `lang-boot` và `requestedLang()` cho **cùng kết quả** (load
  `lang-boot.ts` trong test bằng `runInNewContext`/`vm` với `localStorage`/`navigator` stand-in, hoặc tách hàm thuần
  không import). Sửa chú thích sai ở `main.tsx:11–12` ("index.html repeats a minimal version of this inline") và chú
  thích `index.html:22–27` cho đúng với `lang-boot` (script chính ở `index.html:36`).
- `shell.json` (`vite.config.ts:58–95`, `shellAssets(entryAssets(bundle))`): chunk của `lang-boot` là entry thứ hai —
  kiểm nó có trong danh sách precache không (khởi động offline); nếu không, sửa `shellAssets` + test (`herdview/test/
  sw.test.ts` hay test shape của build). `index.html` của dist: đúng hai `<script type="module">`, `lang-boot` trước,
  **không** `<script>` inline, **không** `modulepreload` chunk VI vô điều kiện.
- Nếu `loadLang("vi")` cần dùng lại promise đang bay của `lang-boot` (tránh xin hai lần): được sửa `i18n.ts` **tối
  thiểu**, API `loadLang`/`requestedLang`/`currentLang`/`setLang` không đổi; test cũ `test/i18n-lazy.test.ts` (7 test)
  vẫn xanh.

## Phạm vi ghi

`herdview/index.html`, `herdview/lang-boot.ts` (mới), `herdview/src/main.tsx`, `herdview/src/lib/i18n.ts` (tối thiểu),
`herdview/vite.config.ts`, `herdview/test/**` (test mới + các test đụng), `herdview/test/ui/cloud-firefox.mjs` (nếu
cần assert). Ngoài: mọi thứ khác, kể cả `herdview/public/sw.js` trừ khi bắt buộc (nói lí do).

## Đo [Đ] — Firefox 152 headless, profile mới, server tĩnh loopback phục vụ **dist đã dựng trong bản sao**, cache trống

- **VI lạnh FCP** 1440×900 + 390×740: trước (HEAD `b96bdacf`, dựng riêng) và sau, n ≥ 5 mỗi bên, median **và** từng mẫu;
  resource timing của `index`, `lang-boot`, `i18n.vi` (start/end tương đối navigationStart) một lần mỗi cỡ.
- **EN lạnh FCP** hai cỡ, trước/sau, n ≥ 5: không được tồi hơn quá nhiễu; nếu median EN chậm > 10 ms → ghi số, không giấu.
- Màn hình đầu (probe của bạn ở O8-3c, `/tmp/hv-o83c-accept/firstpaint.mjs` — MutationObserver trên `#root`, profile
  mới): **20/20** lần `html.lang` đúng ngôn ngữ trước khi `#root` có con; nhãn nút Cài đặt đúng ngôn ngữ ở frame đầu
  (VI "Mở cài đặt" / EN "Open settings") — chạy VI và EN.
- frame-diff so với `/tmp/hv-baseline-0.16.10/package/herdview/dist` ở 5 cỡ (`390 740 coarse`, `1440 900 fine`,
  `1024 768 coarse`, `844 390 coarse`, `640 360 coarse`) → **identical**.
- `npm run verify -- --only terminal-input,s3-input,s6-machines,fleet,s8-shell,ux-frame,palette,guide,workbench,ux-views,new-dialog,cloud --concurrency 1`
  (thêm `cloud` — CSP console im) → tất cả pass, trên cây cuối.
- Cỡ (gzip -9): entry JS trước/sau (không đổi là bình thường), chunk `lang-boot`, chunk VI (không đổi), số file dist.
- Unit herdview: nền **992 = 989 pass / 2 fail cũ (#202 hc-backend-robust, #604 s6-rpc-count) / 1 skip** + test của bạn;
  `npm run typecheck` 0.
- Offline lạnh + VI vẫn đọc EN, không khoá thô: suy từ code + một lần chạy Firefox offline nếu rẻ (SW không precache
  chunk lazy).

**Luật giữ lại:** chỉ giữ thay đổi nếu VI lạnh FCP tốt hơn ≥ 20 ms (median) ở **cả hai** cỡ, EN không tồi hơn > 10 ms
median, mọi suite xanh, frame identical. Không đạt → hoàn nguyên, nộp số và phân tích (như O8-3c đã hoàn nguyên
SetupGuide/CommandPalette). Không "đạt" giả.

## Cổng (env sạch — env của pane này là của publisher thật, bài học C25; một lệnh một file, ≤ 600 s)

`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
TERM=dumb timeout 600 <lệnh>` chạy trong **bản sao** cây: `npm --prefix herdview run typecheck`; `npm --prefix herdview
test` (hoặc từng file); `npm --prefix herdview run build` (vào bản sao); `verify --only …` như trên. Ghi giờ bắt đầu/
kết thúc mỗi cổng.

## Nộp

Báo cáo cuối (reply): **CANDIDATE** hoặc **BLOCKED/REVERTED**; việc đã làm `file:dòng` trên cây cuối; **[Đ]** = đo, **[T]**
= suy; bảng số trước/sau (từng mẫu FCP, resource timing, cỡ file, số test); lệch brief + lý do; **chưa đo** gì. Cha đo
lại trước khi nhận.
