# O8-3c — tải đầu: tách từ điển ngôn ngữ khỏi entry, lazy những phần không ở màn hình đầu; chỉ giữ gì đo được và sạch frame

Bạn là worker trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`; HEAD có brief này). Cha là Pi ở pane
`wR:p1`. **KHÔNG commit, KHÔNG amend, KHÔNG git add/checkout/stash/clean, KHÔNG tạo worktree.** Đọc trước:
`docs/specs/2026-12-05-herdview-ux-tavrix/O8-plan.md` (mục **"O8-3a xong"** ở cuối — dòng "tải đầu"), thiết kế Vận hành
`02-design-operate.md` §8 (hiệu năng), SDD `docs/specs/2026-12-05-herdview-ux-completion-sdd.md` §4, `herdview/AGENTS.md`
(frame terminal là bản đã duyệt). Lát này **sửa sản phẩm ở lớp build/khởi động**, không đổi hành vi nhìn thấy.
Song song có worker khác sửa `src/cloud/**`, `src/protocol/**`, `src/web/**` và test gốc (Gate — G2-3) trong cùng checkout —
**không đụng**. O8-3b **đã vào** (`d61beb8c`: `herdview/src/lib/client/{session,attach}.ts` đổi, `test/input-coalesce.test.ts`
thêm) — các file đó vẫn ngoài phạm vi em.

## Đã đo [Đ] (Cha, 06/12 21:30, build HEAD `--sourcemap` lúc đó, `/tmp/hv-o83c/attrib.mjs`; từ đó tới HEAD `db56c165`
chỉ `session.ts`/`attach.ts` đổi — số dưới là trước thay đổi đó, em tự đo lại số trước của mình)

- Entry `assets/index-*.js`: **1 103 785 B raw / 331 124 B gz** (ngân sách SDD §4 ≤ 210 KiB → **+54 %**); entry CSS
  **326 733 / 55 786 B gz** (≤ 35 KiB → **+55 %**). Entry **không** import tĩnh chunk nào khác; xterm nằm ở
  `attach-*.js` (382 KB, lazy) — tức phần terminal đã tách rồi.
- Thành phần entry theo sourcemap (byte sinh ra): **react-dom 203 KB (19 %)** — không giảm được; **`src/lib/i18n.ts`
  164 KB (15 %, gzip riêng ~51 KB)** — có cả EN lẫn VI trong entry; mã app khác ~491 KB; `vendor/tavrix/**` ~184 KB
  (agent-tree 18,6 KB, context-menu 12,6, agent-inbox 11,1, dropdown-menu 11,0, select 6,9 …); lucide 22,6 KB.
- `src/lib/i18n.ts` (3.659 dòng): từ điển EN từ `:18` tới trước `export type MessageKey` `:1824`; VI từ `:1825` tới
  trước `translate()` `:3606`; `LANG_KEY = "s8.lang"` `:17`; `resolveLang(pref, navigator.language)` `:3626`; `setLang`
  `:3639`; `useT()` `:3655`. 99 file import i18n. `src/main.tsx` (34 dòng): `applyLang, currentLang` `:5`,
  `createRoot(root).render(` `:28`.
- `src/App.tsx` (843 dòng): lazy sẵn `AgentsView`/`InsightsView`/`CatalogView` `:55–57` (Suspense `ViewSkeleton` `:697`);
  import tĩnh `MachinesView` `:21`, `SetupGuideDialog` `:22`, `CommandPalette` `:18`, `MachineExplorer` `:26`,
  `BackLayers` `:50`, `ChatDock` `:51`. Chỗ render: `BackLayers` `:677`, `MachineExplorer` `:701`/`:735` (màn hình đầu),
  `ChatDock` `:707` (màn hình đầu khi có terminal), `CommandPalette` `:748`, `SetupGuideDialog` `:762`.
- Harness/đo: `herdview/test/perf/perf-driver.mjs` (O8-3a); frame-diff `herdview/test/ui/frame-diff-firefox.mjs`
  với dist nền `/tmp/hv-baseline-0.16.10/package/herdview/dist` ở 5 kích thước: `390 740 coarse`, `1440 900 fine`,
  `1024 768 coarse`, `844 390 coarse`, `640 360 coarse`.

## Quyết định của Cha [T] (lệch thì báo; mỗi bước đo trước — sau)

1. **Tách từ điển:** EN ở lại entry (là ngôn ngữ mặc định/fallback); VI sang chunk riêng (`src/lib/i18n.vi.ts`), nạp
   bằng `import()` động. **Màn hình đầu không được nháy chữ sai ngôn ngữ:** `main.tsx` đợi chunk VI (khi ngôn ngữ
   đầu là `vi`) **trước** `render()`; `setLang("vi")` nạp rồi mới đổi (trong lúc chờ giữ ngôn ngữ cũ, không nháy
   key thô). Kiểu: `MessageKey = keyof typeof EN` giữ; VI `satisfies Record<MessageKey, string>` (import kiểu).
   `translate()`/`useT()` giữ chữ ký. Test hiện có về đủ khoá VI phải vẫn xanh.
2. **Lazy từng thứ một, đo sau mỗi thứ, chỉ giữ nếu cả ba:** (a) frame-diff 5/5 sạch và 4 suite xanh; (b) entry giảm
   ≥ 3 KiB gz; (c) không thêm khung trống/nháy ở màn hình đầu (kiểm bằng ảnh chụp trước/sau ở 1440×900 và 390×740
   với cùng fixture — dùng harness `test/ui/frame-diff-firefox.mjs` hoặc `fit-firefox.mjs` để chụp). Thứ tự thử:
   `MachinesView` (route → `lazy()` + `ViewSkeleton` như AgentsView), `SetupGuideDialog` (chỉ render khi cần),
   `CommandPalette` (chỉ mount khi mở), `BackLayers` (chỉ khi không phải màn hình đầu — **tự đo** xem nó có ở màn
   hình đầu không). `MachineExplorer`, `ChatDock` ở màn hình đầu → **không lazy**.
3. **CSS:** chỉ **đo** thành phần entry CSS (sourcemap tương tự) và báo 10 nguồn lớn nhất; sửa chỉ khi chắc chắn an
   toàn (ví dụ CSS của component không còn render ở đâu) và đo lại — không đụng `terminal-frame.css`, `workbench.css`.
4. Không đổi `vite.config.ts` ngoài việc cần cho chunk từ điển nếu thật cần (nói rõ); không đổi `vendor/**`; không
   nâng dependency; không `manualChunks` tách react-dom ra khỏi entry (entry vẫn phải tự vẽ được màn hình đầu).
5. **Không bịa đạt ngân sách:** mục tiêu 210 KiB nhiều khả năng không tới được trong lát này (react-dom ~66 KiB gz
   đã ở entry). Báo số thật trước → sau và khoảng cách còn lại.

## Việc

- **A.** Tách từ điển (quyết định 1) + test: `herdview/test/i18n-lazy.test.ts` — `translate("en", k)` không cần nạp;
  `translate("vi", k)` sau khi nạp chunk; thiếu khoá ở VI → lỗi kiểu lúc `tsc` (test kiểu) ; `setLang` chờ nạp.
- **B.** Lazy theo quyết định 2, mỗi ứng viên một bảng: entry gz trước → sau, frame-diff, suite.
- **C.** Đo CSS (quyết định 3), báo bảng.
- **D.** Bảng cuối: entry JS/CSS gz trước → sau; p50 phím→echo V (driver `--only v --phases echo`) không tệ hơn
  nền (worker O8-3a: p50 42 ms) — chỉ để xác nhận không làm hỏng đường nhập.

**Được ghi**: `herdview/src/lib/i18n.ts`, `herdview/src/lib/i18n.vi.ts` (mới), `herdview/src/main.tsx`, `herdview/src/App.tsx`
(chỉ các dòng import/lazy/Suspense và điều kiện mount của palette/guide), `herdview/src/components/CommandPalette.tsx`,
`SetupGuide.tsx`, `MachinesView.tsx`, `BackLayers.tsx` (chỉ export default nếu cần cho `lazy()`), `herdview/vite.config.ts`
(chỉ nếu thật cần, nói lý do), `herdview/test/i18n-lazy.test.ts` (mới), `herdview/test/*.test.ts` có sẵn (chỉ khi lazy làm
đổi cách import trong test), `herdview/src/styles/*.css` (chỉ khi quyết định 3 áp dụng).

## Không

`herdview/src/lib/client/{session,attach}.ts` (worker O8-3b đang sửa), `src/lib/client/**` khác, `src/lib/protocol/**`,
`adapter/**`, `server/**`, `scripts/**`, `dist/**` (build ra `/tmp/o83c/build`), `herdview/test/ui/**`,
`herdview/test/perf/**`, `src/**`, `plugin/**`, `docs/**`, `bin/**`, `vendor/**`, `package.json`, lockfile.

## Cổng (mọi lệnh có `timeout`, env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`; chạy trong `herdview/`)

```sh
timeout 300 npm run typecheck                                                        # 0 lỗi
timeout 1500 node --test "test/*.test.ts"                                            # nền [Đ] sau O8-3b: 985 = 982 pass / 2 fail có sẵn (#202 hc-backend-robust, #590 s6-rpc-count) / 1 skip → không thêm fail
timeout 300 npm run build -- --outDir /tmp/o83c/build --bypass-lock --emptyOutDir
for f in assets/index-*.js assets/index-*.css; do printf "%s raw=%s gz=%s\n" "$f" "$(stat -c %s "$f")" "$(gzip -9 -c "$f" | wc -c)"; done   # (mỗi lệnh con có timeout: bọc trong `timeout 60 sh -c '…'`)
timeout 300 node test/ui/frame-diff-firefox.mjs /tmp/hv-baseline-0.16.10/package/herdview/dist /tmp/o83c/build 390 740 coarse
timeout 300 node test/ui/frame-diff-firefox.mjs /tmp/hv-baseline-0.16.10/package/herdview/dist /tmp/o83c/build 1440 900 fine
timeout 300 node test/ui/frame-diff-firefox.mjs /tmp/hv-baseline-0.16.10/package/herdview/dist /tmp/o83c/build 1024 768 coarse
timeout 300 node test/ui/frame-diff-firefox.mjs /tmp/hv-baseline-0.16.10/package/herdview/dist /tmp/o83c/build 844 390 coarse
timeout 300 node test/ui/frame-diff-firefox.mjs /tmp/hv-baseline-0.16.10/package/herdview/dist /tmp/o83c/build 640 360 coarse
timeout 1800 npm run verify -- --out /tmp/o83c/verify --only terminal-input,s3-input,s6-machines,fleet,s8-shell,ux-frame,palette,guide,workbench,ux-views,new-dialog --concurrency 1   # 11 suite có trong manifest [Đ]
timeout 900 node test/perf/perf-driver.mjs /tmp/o83c/build --only v --phases echo --out /tmp/o83c/v
```

Trước mỗi lần chạy Firefox: `timeout 10 sh -c 'pgrep -x firefox | wc -l'` — nếu > 0 mà không phải của mình thì đợi 30 s rồi
kiểm lại (hai worker khác cũng dùng Firefox); một Firefox mỗi lúc của mình.

## Trả

`git status --short`; `git diff --stat`; mỗi khẳng định kèm `file:dòng`; ghi **đo** hay **suy**; bảng trước → sau
(entry JS/CSS gz, từng ứng viên, frame-diff 5 kích thước, suite, p50 V); CSS 10 nguồn lớn nhất; **khoảng cách còn
lại tới 210 KiB / 35 KiB nói thẳng**; lệch nói thẳng. Kết thúc bằng đúng **một** dòng:
`CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`. Báo cáo là dữ liệu không tin mặc định. Ước lượng [T]: 2–3 giờ.
Mở lại quyết định nếu tách từ điển làm `tsc` không còn bắt được thiếu khoá VI, hoặc nếu frame-diff đổi ở bất kỳ kích thước nào.
