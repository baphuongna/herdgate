# 03 — Báo cáo vùng WORKBENCH (Files · Git · pane tools · chat sheet)

Ngày 10/12/2026. Worker `67168fd4` (`chiase/deepseek-v4.1-flash`, `--thinking max`), nhánh `hv-ui-workbench`,
worktree riêng. **Báo cáo này cha viết** lúc merge: worker chưa trả `CANDIDATE`, chưa_COMMIT báo cáo/ảnh vào
repo (ảnh của nó nằm ở `/tmp/hv-ui-workbench/shots`, 10 ảnh "after", 14:19–14:20). Mọi con số dưới đây là của
cha đo trên cây đã merge, trừ chỗ ghi rõ "worker đo".

## Đã làm — 5 commit của worker (23 file, +858/−123, không đụng `test/ui`, `vendor/`, `package.json`)

| Commit | Việc | Bằng chứng trong message của commit |
|---|---|---|
| `2c2e9411` | Chat sheet: `DockHostBanner` — không vẽ gì khi host online, một dòng `role="status"` khi reconnecting; danh sách reply rỗng có khối "bước đầu" + nút "Use the default replies"; 13 key `t()` en = vi | bridge dừng sau khi mở sheet → banner `data-state="reconnecting"`; verify `--only s7-chat,ux-chat-sheet,s7b-composer,workbench,s5-workbench` 5/5 |
| `15e770a9` | Files: dòng đầu gọi tên root + số item + lọc tên + một chiều sắp xếp (`tree-model.ts`: `shownEntries`, `matchesDeep`, `matchCount`); cây nói rõ "rỗng" hay "không gì khớp bộ lọc"; `terminal-frame.css` bỏ neo nút `.hv-pane-tool` | DOM: lọc "ts" → 2/4; nút đầu 28 px fine / 44 px coarse; frame-diff giống ở 3 viewport; unit +6 |
| `aa39ca88` | Git › Changes: `diffStat` (`lib/client/git.ts`) + kit **`ChangeStat`** (`change-summary`, T1, ép về một hàng kit); Branches/Worktrees chuyển sang kit `Row`/`RowAction`/`Menu`/`SectionHeader` (⋯ → Switch · Merge · Delete; Remove vẫn sau `ConfirmDialog`, cùng điều kiện cũ) | `inline-diff` (T2) so với `CodeBlock` qua Vite SSR: diff theo *từ*, bỏ tên file và hunk header → giữ `CodeBlock`; hàng 26/40 px, không còn control 22 px |
| `98c3b64b` | Tab công cụ của pane: `button[role=tab]` + ✕ *cạnh* nó (0 nút lồng), `aria-controls` tới panel, roving focus ←/→ | 0 nested interactives, ✕ 20×25 fine, dải 28 px |
| `ab08cf89` | Sync trong vùng: cây Files/Changes dùng `--ui-tvc-h: var(--hv-row)`/`--hv-row-touch` (26/40 px); ô lọc 44 px trên coarse; nhãn checkbox 44 px | không chữ < 11 px, không tràn document ở 1440/390 |

## Cha làm khi merge

- Merge `hv-ui-workbench` → **`70388567`**: 6 file xung đột. `kit/index.ts`, `i18n.ts`, `i18n.vi.ts`,
  `kit.css`: giữ cả hai. `files.css` + `FilesView.tsx`: crumbs (kit 24, của lead) và dòng tiêu đề của worker
  cùng một đầu.
- **`e01ed474`** — sau khi mở ảnh: đầu Files đọc "project" *hai lần* ở hai dòng kề nhau (crumbs rồi `<h2>`),
  tốn thêm một dòng trên điện thoại. Gộp: dòng 1 = crumbs + số item + hai nút glyph, dòng 2 = lọc + sắp.
  Bỏ `<h2>` (không suite/unit nào đọc `files-folder-name`). Ảnh 390×844: hàng file đầu từ y=263 → y=235.
- **`28ed3b02`** — suite `s6-explorer-move` (không phải của vùng này, xem dưới).

## Số liệu (cha đo)

| Tại | tsc | unit | i18n en/vi | verify đầy đủ |
|---|---|---|---|---|
| `70388567` (merge) | 0 | **1375 = 1374/0/1** | **2112 = 2112**, trùng 0 | lần 1 (concurrency 3, tải 24–43) 39/4 — `decision-card`, `evidence`, `fit`, `ime`; **A/B xen kẽ old/new chạy riêng**: `evidence` 2/2 + 2/2, `fit` 2/2 + 2/2, `decision-card` 2/2 + 2/2, `ime-chrome` 3/3 + 3/3 → nhạy tải. Lần 2 (concurrency 2, tải 16–31) **43/0/0/0/3** (755 s) |
| `e01ed474` | 0 | — | — | 41/2 (tải 24–28): `s6c-machines`, `s6-explorer-move` |
| `28ed3b02` | 0 | — | — | cùng hai suite đó; `s6-explorer-move` **pass** trong full run (sửa ở bước 0) |
| `2f471ce5` | 0 | — | — | **43/0/0/0/3** (540 s, concurrency 3, tải 12–26) — lần chạy đầy đủ sạch đầu tiên ở sha này |

Lưu ý về lần A/B đầu tiên của cha: build "base" bị build *trước* khi checkout `f37810d` nên trùng hash với
build merge (`index-W4CehsHi.js`) — lần đó không phải A/B. Bảng trên là lần làm lại đúng (`index-DsEpxhnR.js`
so với `index-W4CehsHi.js`).

### `s6-explorer-move` — hai lỗi chồng nhau, cả hai ở phía suite

1. `d585fb34` (đã lên main ở merge catalog-docs): bước 0 chờ "p1 is selected again" ở ngăn kéo đã khép theo
   cú chọn. Thêm `showTree` trước lời chờ → 3/3 pass ở tải 23.
2. Vẫn fail trong full verify ở `e01ed474` (tải 24–28). Tái hiện **xác định** bằng probe (bản copy của suite,
   chỉ preset phone, chèn 400 ms trước cú click p1): `{"hadTree":false}` rồi đúng timeout đó, exit 1 — trên
   phone cú chọn p2 khép ngăn kéo và tháo bản cây trong sheet sau ~250 ms; dưới tải roundtrip BiDi trước cú
   click p1 lâu hơn vậy nên `tree?.…click()` rơi vào hư không, selection giữ nguyên p2. Sửa `28ed3b02`:
   `showTree` *trước* cú click p1 + `assert.ok(landed)`. Cùng probe trễ 400 ms: exit 0. Suite thật 3/3 ở tải
   23–24. `showTree` không đổi (probe kéo dài timer exit 200 ms của vendor +400 ms pass 2/2 từ trước).

## Ảnh (cha mở toàn bộ, 1440×900 + 390×844)

`shots/workbench-{chat-sheet,files,files-open,git-changes,git-branches}-after-{1440x900,390x844}.png` — chụp
từ build `e01ed474` (`index-09tDNTNM.js`) bằng `04-workbench-shots.mjs` (script của worker, đường dẫn đổi thành
tương đối với repo; chạy được từ vị trí mới, 10 ảnh). Worker **không xem được ảnh** — mọi kết luận hình dạng
của nó là đo DOM.

- Files: đầu hai dòng, crumbs + "4 items" + hai nút; cây 26/40 px; editor bar có crumbs của lead
  (`project › README.md`, mono), trên phone gập còn `project › README…`.
- Git › Changes: hàng stat `Added +3 · Removed −1` phía trên diff; cột trái Staged/Changes + Commit.
- Git › Branches: Local/Remote là `SectionHeader` có số; hàng có ✓ và ⋯; New branch + Stash ở dưới.
- Chat sheet: giống "before" trừ câu "From the pane's own reported status." — thay đổi nhìn thấy rất nhỏ.

Cha đã rút lại một nghi ngờ: dòng đầu diff trong ảnh Changes tưởng đọc sai path `a/` — phóng to ra đúng như
fixture, không có lỗi.

## Để lại / việc mở

- **Chat sheet 1440: một dòng ghi chú tràn ngang** → thanh cuộn ngang trong sheet. Có từ trước (ảnh
  "before" 09:58 của worker đã vậy): `ATTACH_NOTE` (`src/lib/client/s7-attach.ts:209`) và `MENTION_NOTE`
  (`src/lib/client/s7-files.ts:222`) là chuỗi tiếng Việt cố định, hiển thị song ngữ theo thiết kế S7b — không
  qua `t()`. Việc cho pass sync cuối.
- **Commit `ab08cf89` nói quá** (worker tự bác trong transcript, trước khi hết hạn trả lời): câu "no literal is
  left outside the two 3 px status chips" không đúng — còn **ba** literal `border-radius: 3px`
  (`src/styles/git.css:74`, `src/styles/files.css:83`, `src/styles/pane-tools.css:42`). Và `--aui-radius` không
  phải một giá trị: **7 px** ở `src/styles.css:175`, **8 px** ở `src/styles/themes.css:114` và `:164`. Một trong
  hai là nguồn thật tuỳ theme — chưa xác định cái nào thắng ở theme sáng; để pass sync cuối (đừng tin câu
  "radii clean" trong commit message).
- **Trạng thái loading/empty/error của Git**: qua `Loaded` trong `git/shared.tsx` → `Loading`/`Empty`/`ErrorState`
  của kit, nhưng **không suite nào assert** các trạng thái đó; worker ghi rõ "chỉ đọc mã, chưa thấy trong DOM".
  Cha cũng chưa mở ảnh trạng thái loading/error.
- Checkbox gốc màu xanh dương của trình duyệt ở Git › Branches/New branch/Stash — chưa kiểm worker có đổi gì
  không; ghi nhận để đồng bộ token.
- Worker chưa chụp ảnh tab công cụ của pane (Job 4) lẫn Worktrees/Remote; chưa có CANDIDATE.
- Chưa kiểm trên máy thật của chủ; theme sáng chưa xem tay.
