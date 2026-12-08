# O9-4 — Phát hành đọc được: `release.read`/`release.list` (bridge tự đọc kho) + `ReleaseChecklist` + `ReleaseHistory`

Hợp đồng: `docs/specs/2026-12-05-herdview-ux-tavrix/O9-release-core.md` §1–§2 (kho, hình dạng, luật "đang phục vụ, đã kiểm"), §6 (phác
O9-4); thiết kế: `02-design-release.md` §3.1–§3.2, §4 (bảng trạng thái), §5 (hai component), §6 (copy vi/en), §7 (390 px), §8 (hiệu năng),
§10 (cổng UI); quyết định D12 `04-decisions.md:545–546` ("RPC đọc: bridge đọc kho, trả theo `releaseId`/cursor; **không có RPC chạy**").

## Đo thật đã làm bởi Cha [Đ] (08/12, `herdview/` tại `9e5b3539`)

- Kho thật trên máy này: `~/.local/state/herdgate/release-proof/records/rel_7d98c58_0.16.11.json` (một file 0600; cách giải thư mục của
  CLI đọc ở `bin/release-proof.mjs` — tìm `release-proof` + `records`). Hình dạng đúng §2: `schema`, `releaseId`, `repo{origin, commit,
  tag, package, version}`, `firstRecordedAt`, `updatedAt`, `steps[]` (mỗi lần chạy **thêm** mục: ba suite là ba bước `step: "package"` với
  `source.kind: "suite"`, `source.ref: root-unit|herdview-unit|verify-full`, `facts.checkout: "shared-clone"`, `facts.failed1…`),
  `deploys[]`.
- Tiền lệ adapter tự trả lời trên host, không qua socket Herdr: `adapter/tui-backend.ts:216–217` (`HERDR_MACHINE_METHOD`,
  `LOOP_STATUS_METHOD` → `adapter/loop-status.ts`: đọc `state.json`, cap 64 KiB, thiếu → `{ ok:false, error:"unknown" }`, không ném).
- Whitelist phương thức đọc: `src/lib/protocol/hv.ts:84–116` `TUI_READ_METHODS` (cuối danh sách là `LOOP_STATUS_METHOD`), tập kiểm
  `:160–162`; `core.ts:373` gọi `backend.rpc(method, params, scope)`.
- Nơi đặt UI: `src/components/git/GitView.tsx:27–33` có 5 tab (`changes|history|branches|sync|worktrees`) trong một `Segmented`
  (`:88`) — **không thêm tab thứ 6** (390 px không đủ); tab `history` = `HistoryTab.tsx` (lazy cùng chunk với Git view).
- Kit có sẵn: `Sheet`, `SectionHeader`, `Row`, `StatusPill`, `Empty`, `ErrorState`, `Loading` (xem cách `src/components/agents/review/
  ReviewRequestSheet.tsx` làm sheet đọc-only — cùng kiểu, khác dữ liệu).

## Luật (đổi gì thì viết vào contract §6 sau khi xong — Cha ghi)

1. **Chỉ đọc.** Hai RPC `release.read { releaseId }` → `{ ok: true, record }` | `{ ok: false, error: "not_found"|"invalid" }`;
   `release.list { cursor?, limit? }` → `{ ok: true, records: [bản tóm tắt], nextCursor: string|null }`. Scope `read`. **Không có RPC
   nào chạy, approve, deploy, rollback, sửa file.**
2. **Nguồn:** thư mục kho giải đúng như CLI (`$XDG_STATE_HOME` | `~/.local/state` + `/herdgate/release-proof/records`); env
   `HERDGATE_RELEASE_RECORDS_DIR` ghi đè (cho test/probe). Thiếu thư mục → `records: []` (UI nói "chưa có nguồn"), không ném.
3. **Có giới hạn:** mỗi file ≤ 256 KiB (trên đó → bỏ, ghi `error`), quét ≤ 200 file `*.json`, tên file phải khớp `^rel_[0-9a-f]{7}_[A-Za-z0-9.+~-]+\.json$`
   và `releaseId` trong file phải trùng tên (không trùng → bỏ). File hỏng/không phải schema `herdgate.release-proof.v1` → bỏ, đếm vào
   `skipped`. `limit` mặc định 20, tối đa 50; sắp `firstRecordedAt` giảm dần; `cursor` = `firstRecordedAt` của hàng cuối (loại trừ).
4. **Whitelist (protocol thuần `src/lib/protocol/release.ts`).** Chỉ các trường §2. Với `facts`/`expected`/`observed`/`note`: chuỗi cắt
   ≤ 240 ký tự; **bỏ** cặp khoá-giá trị mà giá trị chứa token đường dẫn tuyệt đối (regex `/(^|[\s"'(=])(\/[^\s/]|~\/|[A-Za-z]:[\\/])/`
   — `https://`, `sha512-…`, base64 có `/` **không** bị bỏ; test phải chứng minh cả ba). `repo.origin` bỏ `user:pass@` nếu lỡ có.
5. **Trạng thái tính từ bản ghi, không từ đồng hồ** (`releaseStatusOf(record)` thuần): mỗi bước lấy mục **mới nhất** theo `at` (riêng ba
   suite là ba nhánh của bước `package`). Kết quả: `"verified-serving"` chỉ khi có `deploys[]` có `ownerApproval` **và** `probe: "pass"`
   ở bản ghi deploy đó, và bump/tag/package(tarball)/registry/ba suite đều `pass` mới nhất; ngược lại một trong `"failed"` (nêu đúng các
   bước fail + `failed1…`), `"approved-unprobed"`, `"unproven"` (thiếu/skipped/pending). Đồng hồ trôi không thể chuyển trạng thái.
6. **Bản tóm tắt** cho list: `releaseId`, `version`, `commit` (40 hex), `tag`, `firstRecordedAt`, `updatedAt`, `status`, `failed: string[]`
   (≤ 6), `deploys: number`. Bản đầy đủ cho read: bản ghi đã whitelist + `status`.

## Việc (một lượt một việc; viết file trước rồi kiểm; cuối mỗi bước một dòng `STATUS`)

1. `src/lib/protocol/release.ts` (thuần, không import node): kiểu, `RELEASE_READ_METHODS = ["release.read","release.list"]`, whitelist,
   `releaseStatusOf`, `summarizeRelease`, đọc `cursor/limit` (sai → `invalid`). Thêm vào `TUI_READ_METHODS` (`hv.ts`) và kiểu phương thức.
   Test `test/release-protocol.test.ts` ≥ 14: schema §2 thật (dùng bản ghi 0.16.11 đã giả lập có ba suite fail), whitelist (path bị bỏ;
   `https://`, sha512 base64 giữ), cursor trùng/garbage, trạng thái 5 nhánh + **đồng hồ** (hai lần gọi cách nhau 1 ngày cho cùng kết quả).
2. `adapter/release-records.ts` (+ nối ở `adapter/tui-backend.ts:216` như `LOOP_STATUS_METHOD`, **trước** mọi lời gọi Herdr — trả lời được
   cả khi herdr-core chết). Test `test/release-records.test.ts` ≥ 8: thư mục tạm; thiếu; file hỏng; quá 256 KiB; tên không khớp; sắp xếp +
   cursor + limit; env ghi đè; không ghi gì (so mtime/sha trước sau).
3. Bridge: một test trong `test/bridge-server.test.ts` (hoặc file test bridge sẵn có): thiết bị scope `read` gọi `release.list` nhận
   `{ok:true, records:[…]}`; thiết bị chưa hello thì không (luật như các test bên cạnh).
4. UI: `src/components/release/ReleaseHistory.tsx` (khối trong tab **History**, trên danh sách commit, lazy chunk, đọc một trang khi
   mount, "kiểm lại" = đọc lại một lần — **không poll, không timer**) và `src/components/release/ReleaseChecklist.tsx` (Sheet: 6 bước, ba
   suite nằm dưới bước Package; mỗi hàng: bước, trạng thái, `at`, nguồn, expected/observed, note; nút "kiểm lại" chỉ đọc lại). Không
   checkbox, không nút chạy/approve/rollback. A11y + copy + 390 px theo §5–§7 (khoá `ux.release.*` đúng bảng §6, thêm khoá cần thiết).
   Bảng trạng thái §4: `loading` giữ hàng; `empty` "chưa có nguồn"; `error` nêu bước; `offline` gỡ nhãn đang phục vụ (khi session mất,
   khối chỉ hiện dữ liệu đã có với nhãn "đã quan sát lúc …", không gọi là đang phục vụ).
5. Suite Firefox `test/ui/release-firefox.mjs` + mục `manifest.json`: fixture ≥ 3 bản ghi (đủ chứng từ; như 0.16.11 — ba suite fail;
   deploy rollback có record chưa probe) + kho trống; 1440×900 và 390×844; assert a11y: không `input[type=checkbox]`, nút chỉ
   "xem chứng từ"/"kiểm lại"; `failed1` đọc được không cần màu; không cuộn ngang ở 390. Chạy `verify --only release,share,ux-views,
   ux-overlay,fit` rồi **`verify.mjs` đủ bộ một lần** (C43) — ghi số.

## Bằng chứng trong reply (FINDINGS)

`file:dòng` mỗi mục; số test từng file trước/sau; `npm test` toàn bộ `herdview/` (baseline Cha tại `9e5b3539`: **1104 = 1103 / 0 fail /
1 skip**); `tsc --noEmit` 0; hai lần chạy suite `release` (số + ảnh 1440/390); **mutant ≥ 8, mỗi mutant một `not ok`** (do Cha hoặc cậu
chạy, ghi lệnh): bỏ whitelist đường dẫn; regex khớp `https://` (phải chết); sắp tăng dần; cursor inclusive; limit không trần; bỏ kiểm
256 KiB; `verified-serving` không cần `ownerApproval`; không cần probe pass; trạng thái phụ thuộc `Date.now()`. **Chưa kiểm** nói thẳng.
Một dòng `CANDIDATE commit <file>…` cuối.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree **trong kho gốc**. Chỉ ghi trong: `herdview/src/lib/protocol/release.ts`, `hv.ts`,
`herdview/adapter/release-records.ts`, `adapter/tui-backend.ts`, `herdview/src/components/release/**`, `src/components/git/HistoryTab.tsx`
(+ `GitView.tsx` nếu bắt buộc), `src/lib/i18n.ts`, `src/lib/i18n.vi.ts`, `src/styles.css` (hoặc css riêng trong `components/release/`),
`herdview/test/release-*.test.ts`, `test/bridge-server.test.ts`, `test/ui/release-firefox.mjs`, `test/ui/manifest.json`, `herdview/AGENTS.md`.
**Không đụng** (worker khác đang sửa / ngoài phạm vi): `adapter/hc-backend.ts`, `adapter/hc/**`, `adapter/core.ts` (buộc phải đổi → dừng,
ghi `STATUS` nêu lý do), `plugin/**`, `bin/**`, `src/**` ở gốc repo, `herdview/scripts/**`, `herdview/vite.config.ts`,
`test/verify-runner.test.ts`, `test/hc-backend-robust.test.ts`. Không build vào `herdview/dist`. Thư mục tạm ngoài repo. Mọi lệnh bash có
`timeout`; env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
TERM=dumb timeout <N> <lệnh>` (suite Firefox thêm `HV_HERDR_BIN=/home/bom/.local/bin/herdr HV_HC_BIN=/home/bom/.local/bin/herdr-core`).
Một suite nặng một lúc. Một lượt một việc; nếu lượt sắp hết chỗ, để lại `STATUS` cuối lượt: đã xong gì, đang làm gì, lệnh kế tiếp — vòng
sau Cha `send` tiếp. Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất [T].

## Xong (Cha nghiệm thu 08/12 11:47 — `a67b6307`; worker `a2814f19`, request `4cba3f69`)

Phạm vi giữ nguyên; `GitView.tsx` trả về HEAD (worker tự `git checkout --` file của chính nó — trái ràng buộc, không thiệt hại). Cha
sửa thêm trong các file của worker: `release-records.ts` (+ `isFile()` trước `open`: FIFO treo bridge; + kho tự từ chối lệnh lạ),
test (+ FIFO ở tiến trình con, + tên file, + kho từ chối, + assert `deploy.probe`), suite (+ bridge rớt → shell tháo workbench; nối lại
→ một lần đọc), `AGENTS.md`. Đo và luật: `O9-release-core.md` §10. Reply của worker ghi "17 + 8 + 2 = 30" (là 27) và "phiên không lật
sang `offline`" — đo đúng hơn: shell tháo workbench khi host cục bộ tái nối, nên nhánh `offline` của khối không tới được ở máy một host.
