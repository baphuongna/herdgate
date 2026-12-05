# Handoff O5a-2 — Guard gộp theo SHA, Enter lúc đang gõ tiếng Việt, hết hạn (D11, D06)

Chủ repo (05/12): D11 = (a) (guard gộp làm trước), D06 = (a); D03 đã bỏ. Phân tích và số đo:
`docs/specs/2026-12-05-herdview-ux-tavrix/04-decisions.md` §D11, §D06. **Đọc `herdview/AGENTS.md` trước khi sửa.**
Mô tả dưới đây đã chốt: làm đúng mô tả; hỏi lại Cha (một câu, cuối câu trả lời) chỉ khi mô tả sai với code.

## 1. Guard gộp (D11-C3)
Hiện trạng [Đ]: nút Merge ở `herdview/src/components/git/BranchesTab.tsx:75` gọi thẳng
`git.merge { branch }` — một chạm, theo tên, không xác nhận, không ff-only, không SHA (nút Xoá ngay cạnh thì có
`ConfirmDialog`, `:81–97`). Adapter `herdview/adapter/git.ts:135–136` chạy
`git merge --no-edit [--ff-only] <tên nhánh>`: không kiểm HEAD đích, không kiểm nhánh nguồn đã dịch.
`GitBranch` đã có `head` (SHA) (`src/lib/protocol/git.ts:279–290`). Tham số `git.merge` hiện là
`{ path, branch, ffOnly }` (`protocol/git.ts:154`).

Làm:
a. `src/lib/protocol/git.ts`: `git.merge` nhận thêm `expectedTargetSha`, `expectedSourceSha` — 40 hex, **đủ cả
   hai**; thiếu hoặc sai định dạng → `GitParamError`. `ffOnly` mặc định **true** (chỉ false khi client gửi
   `false`). Người gọi duy nhất hiện nay là BranchesTab.
b. `adapter/git.ts` `git.merge`: kiểm rồi gộp **trong một lệnh shell** ở host — `HEAD` của `path` phải bằng
   `expectedTargetSha`; `rev-parse --verify <branch>^{commit}` phải bằng `expectedSourceSha`; rồi
   `git merge --no-edit [--ff-only] <expectedSourceSha>` (theo SHA nguồn, không theo tên). Sai SHA → không gộp,
   trả lỗi có kiểu (`targetMoved` / `sourceMoved`) kèm SHA thực tế. Sau khi gộp: nếu tạo merge commit thì
   `HEAD^` phải bằng `expectedTargetSha`; không đúng thì trả `guardFailedAfterMerge`, **không** tự rewind.
   Ghi rõ trong comment: còn một cửa sổ rất ngắn giữa kiểm và gộp; ff-only mặc định là lớp bảo vệ chính.
   `outcome(...)` và cách đọc output hiện có của file giữ nguyên.
c. `BranchesTab.tsx`: Merge → `ConfirmDialog` của kit (như nút Xoá): tiêu đề "Gộp `<nguồn>` vào `<đích>`",
   mô tả có hai SHA (7 ký tự, hiện đủ khi cần), ô tích "Cho phép merge commit (không ff-only)" mặc định tắt.
   Xác nhận → `git.merge { branch, expectedTargetSha: <nhánh current>.head, expectedSourceSha: <nhánh chọn>.head,
   ffOnly }`. Lỗi guard → câu chữ riêng (vi/en), gợi ý tải lại danh sách. Khi trang đang `read` thì như hôm nay.
d. Test: `test/git-protocol.test.ts` (mặc định ffOnly; thiếu/sai SHA bị từ chối); `test/git-adapter.test.ts`
   với repo tạm: khớp → gộp đúng theo SHA; đích đã dịch → từ chối, HEAD nguyên; nguồn đã dịch → từ chối; thiếu
   SHA → từ chối; ff-only không thể → lời git. Chưa có bước Git nào trong suite Firefox (đã kiểm) → chỉ test
   node; ghi lại, đừng dựng fixture lớn.

## 2. Enter lúc đang gõ tiếng Việt (New…)
Hiện trạng [Đ]: `enterCreates.onKeyDown` (`src/components/NewTerminalDialog.tsx:184–192`) tạo ngay khi Enter,
kể cả khi IME đang compose (`isComposing` / keyCode 229) → mở cửa sổ mới giữa chữ.
Làm: điều kiện tạo thành hàm thuần (`shouldEnterCreate(event)`): Enter, không `defaultPrevented`, không
`isComposing`, keyCode ≠ 229. Test node cho hàm. `test/ui/new-dialog-firefox.mjs` nếu giả lập được composition.

## 3. Hết hạn (D06)
Hiện trạng [Đ]: `readShareExpiry()` trả `null` cho cả "không có endpoint" lẫn "mạng/json hỏng"
(`src/lib/client/session-expiry.ts:44–51`); banner 10 phút cuối có nút "Gia hạn" chỉ điều hướng
`location.assign("/__operator/login")` (`src/App.tsx:633–641`, `src/components/feedback/ExpiryBanner.tsx:19`,
khóa `session.extend`). Server trả 410 khi hết hạn, cookie theo thời gian còn lại, trần 2 h; không có API gia hạn.
Làm:
a. `readShareExpiry()` trả kiểu có dấu: `{ kind: "none" } | { kind: "at", at } | { kind: "unreadable", why }`;
   sửa nơi gọi (`App.tsx:369`, `src/components/DiagnosticsDialog.tsx:79`). `unreadable` → banner nói không đọc
   được hạn, không nói "không hết hạn".
b. Bỏ nút "Gia hạn", prop `onExtend`, khóa `session.extend`. Thay bằng một câu: hết hạn thì xin chủ host mở
   cửa sổ mới.
c. Khi `at` đã qua, hoặc `/__operator/session` trả 410/401: **khoá cửa sổ** — lớp phủ toàn màn hình, không thao
   tác được phía sau, câu "Phiên đã hết hạn — xin chủ host mở cửa sổ mới", không nút gia hạn. Hết hạn **không**
   đụng kho pairing. Đo và ghi lại hôm nay UI hiện gì khi server đã đóng (đọc code, không chạy server thật).
d. Test: `test/session-expiry.test.ts` (kiểu trả về; khoá theo thời gian). Bước Firefox chỉ nếu
   `test/ui/share-firefox.mjs` đã có fixture hết hạn.

## Ràng buộc
- **Mọi lệnh bash phải có thời hạn** (chủ repo, 05/12 22:09): bọc bằng `timeout <giây>` — test ≤ 180 s,
  build ≤ 300 s, suite Firefox ≤ 900 s. Không dùng heredoc `<<EOF` cho script dài: ghi file `.mjs`/`.py` rồi chạy
  (21:22 một lệnh heredoc của worker O5a-1 treo 46 phút, chủ repo phải tự ngắt).
- Sửa trong `herdview/src`, `herdview/adapter/git.ts`, `herdview/test`. Không sửa file của frame terminal (danh
  sách trong AGENTS.md), `vendor/`, `server/`, adapter khác. **Không commit, không push, không bump** — Cha
  nghiệm thu rồi commit.
- Test và build chạy trong env sạch (shell kế thừa env bẩn của Herdr):
  `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
  TERM=dumb <cmd>`
- Build ra `/tmp`, **không** ghi `herdview/dist`. Không `npm run deploy`, `verify-public`, `herdgate view …`,
  `systemctl`; không đụng Herdr/pane thật; không chạy server operator thật; không mạng.
- Chuỗi mới qua `src/lib/i18n.ts` đủ vi/en, theo quy ước khóa 2 cấp của vùng đó. UI ghép recipe của
  `@/components/kit`; không viết primitive mới.
- Thứ tự làm: 1 → 2 → 3. Ước lượng 1–1,5 ngày. Sắp hết ngân sách thì trả `CANDIDATE` nêu phần đã xong và phần
  chưa — không để dở không lời.
- `npm run typecheck`, `npm test` (trong `herdview/`) và test gốc (`node --test test/*.test.ts` ở root) sạch;
  frame-diff không cần (không chạm frame) nhưng ghi rõ đã không chạm file nào của frame.

## Trả lời cuối (một tin nhắn, `CANDIDATE` ở dòng đầu)
Thay đổi đang có (file:dòng); kết quả test (số test, typecheck); câu chữ lỗi guard mới; hiện tượng hết hạn đo
được ở 3c; những gì chưa làm; phạm vi ghi: toàn bộ thay đổi chưa commit trong checkout này.
