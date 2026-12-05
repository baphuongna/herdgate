# Handoff O5b-1 — Đúng đích hết chỗ còn sót, xác nhận nhớ pairing, chip chèn nháp (D01, D08, D09-P3)

Chủ repo (05/12 22:58): "viết brief O.5b rồi giao tiếp ngay; xong O.5b rồi mới bump." Quyết định và số đo:
`docs/specs/2026-12-05-herdview-ux-tavrix/04-decisions.md` §D01, §D08, §D09, §O.5a. **Đọc `herdview/AGENTS.md` trước.**
Mô tả dưới đây đã chốt: làm đúng; điều sai với code thì hỏi Cha **một câu ở cuối**, vẫn làm phần không phụ thuộc.
O.5a đã có ở HEAD (`915eb038`, `7249d590`): `PaneRef`, vân tay host (`lib/client/host-fingerprint.ts`), bộ tra link.

## 1. Tab công cụ Git/Files mang host (D01)
Hiện trạng [Đ]: `src/components/pane-tools/paneTools.tsx:34` một biến module `tabs`; `openPaneTab(tabs, workspaceId,
tool, terminal.key, { cwd, title })` (`:71–76`) và `paneTabShown(state, workspaceId, paneKey)` (`:62–63, 106`) chỉ theo
`(workspaceId, key)`. Hai host trùng key `w8:p1`/workspace `w8` (đo 05/12) → pane ở host B hiện tab đã mở cho pane host A
cùng key, **kèm `cwd` của host A** → lệnh Git chạy ở đường dẫn của máy khác.
Làm: khóa mọi trạng thái tab theo `(host, workspaceId)`; host lấy từ `useHost()` **trong `paneTools.tsx`** (hook, menu,
`PaneToolTabs`, `usePaneToolShown`) — **không sửa `TerminalPane.tsx`** (file của frame). `filesMemory.forget` theo host.

## 2. Nháp Files mang host (D01)
Hiện trạng [Đ]: `src/components/files/filesMemory.ts:19–31` khóa `${workspaceId}\n${cwd}`; dùng ở `components/files/FilesView.tsx`
và `paneTools.tsx` (`hasUnsaved`, `forget` theo `workspaceId`).
Làm: khóa theo `(host, workspaceId, cwd)`; `hasUnsaved(host, workspaceId)`, `forget(host, workspaceId)`.

## 3. New… kiểm lại đích trước khi gửi (D01)
Hiện trạng [Đ]: `src/components/NewTerminalDialog.tsx` dùng `session` = host trên màn hình; xem trước `[space, tab, pane]`
(`:193–209`) không ghi host.
Làm: ghi `hostId` lúc mở dialog; **ngay trước khi gửi** kiểm host đó vẫn là host kết nối và còn `act`; khác đi thì không
gửi, bỏ lệnh chưa gửi, báo một câu (vi/en), không mang dữ liệu nhập sang host khác. Dòng đầu của xem trước ghi tên host
(`hostLabelOf`). Lỗi sau tạo: giữ chi tiết trong dialog như hiện nay, thêm nút mở Explorer của **host đó**; không nút Thử lại.

## 4. Thẻ thông báo dùng vân tay
`notificationTag` (`src/lib/client/notifier.ts:93`) đang dùng id host thô (chứa chuỗi Gate). Đổi sang
`hostFingerprint(hostId)` (`lib/client/host-fingerprint.ts`); cập nhật test.

## 5. Xác nhận khi nhớ pairing trên máy phục vụ (D08)
Hiện trạng [Đ]: `src/components/ConnectionDialog.tsx:86` `remember` mặc định false; `rememberDevice` (`:241`) lưu vào kho
của máy phục vụ trang — **một kho chung** cho `herdgate view` cục bộ lẫn cửa sổ công khai (`server/device-store.ts`);
Forget: `forgetDevice` (`:207`).
Làm: (a) giữ mặc định không nhớ; (b) khi tích "nhớ trên máy phục vụ": hiện cảnh báo đủ nghĩa + `ConfirmDialog` **riêng**:
"mọi trình duyệt mở trang này, kể cả cửa sổ công khai, đều dùng được pairing này, kể cả quyền act"; (c) Forget: xác nhận
nêu rõ quên trên máy ảnh hưởng mọi trình duyệt mở trang và **không** thu hồi tại Gate; (d) không đổi quy tắc cấp quyền.
Dùng `ConfirmDialog` của kit.

## 6. Chip trả lời nhanh ở Agents chèn nháp (D09-P3)
Hiện trạng [Đ]: `src/components/AgentsView.tsx` ~`:376–390` `onReply: (text) => void reply.send(...)` — chip gửi thẳng vào
pane. `components/chat/QuickReplies.tsx:39–41,55` chèn vào nháp, không gửi.
Làm: chip ở Agents chèn text vào nháp của composer của pane đó (cùng cơ chế QuickReplies) rồi đưa người dùng tới màn trả
lời của pane để bấm Gửi; không gửi thẳng. `scope=read` vẫn chèn được nháp.

## 7. Nhỏ: `/__operator/session` trả HTML (dev server) không phải "không đọc được"
`src/lib/client/session-expiry.ts:52–62`: phản ứng `content-type: text/html` (SPA fallback của `npm run dev`) → `{kind:"none"}`.

## Test
- node: `paneTools`/`filesMemory` theo host (hai host trùng `workspaceId`+`key`, `cwd` riêng); hàm kiểm đích của New…
(đổi host giữa chừng → từ chối); `notificationTag`; consent ghi chú không thuộc brief này.
- Firefox (cập nhật suite sẵn có, không dựng fixture lớn): suite `deeplink` đã có hai host trùng key — thêm bước: mở Git
trên pane host A, xem pane cùng key ở host B → tab và `cwd` của B; `credentials`/`cloud`: bước nhớ pairing có xác nhận;
`s4-agents`: chip chèn nháp, không gửi.
- `npm run typecheck`, `npm test` sạch (2 test fail có sẵn: `hc-backend-robust`, `s6-rpc-count` — không xử lý);
  frame-diff không cần (không chạm frame) — ghi rõ đã không chạm file nào của frame.

## Ràng buộc
- Sửa trong `herdview/src`, `herdview/test`. Không sửa file của frame terminal (danh sách trong AGENTS.md, gồm
  `TerminalPane.tsx`), `vendor/`, `server/`, `adapter/`, `plugin/`. **Không commit, không push, không bump.**
- **Mọi lệnh bash phải có thời hạn**: bọc `timeout <giây>` — test ≤ 300 s, build ≤ 300 s, một suite Firefox ≤ 900 s.
  Không dùng heredoc `<<EOF` cho script dài: ghi file rồi chạy.
- Test/build trong env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8
  SHELL=/bin/bash TERM=dumb <cmd>`. Build ra `/tmp`, không ghi `herdview/dist`. Không deploy, không `systemctl`,
  không đụng Herdr/pane thật, không mạng.
- Chuỗi mới qua `i18n.ts` đủ vi/en. UI ghép recipe của `@/components/kit`. Thứ tự 1 → 2 → 3 → 4 → 5 → 6 → 7. Ước lượng 1 ngày.
  Sắp hết ngân sách: trả `CANDIDATE` nêu phần đã xong và phần chưa.

## Trả lời cuối (một tin nhắn, `CANDIDATE` ở dòng đầu)
Thay đổi đang có (file:dòng); kết quả test (số test, typecheck, suite Firefox đã chạy); chuỗi i18n mới; câu hỏi cho Cha
(nếu có); `git status --short`.
