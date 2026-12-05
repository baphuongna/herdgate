# Handoff O5a-1 — Đúng đích: link mang host, bộ tra, URL và thông báo (D01, phần O.5a)

Chủ repo (05/12): D01 = (a) "mọi đích đều mang host"; link dùng **vân tay 12 hex** thay chuỗi Gate (20:52).
Làm O.5a (phần này) rồi O.5b (khoá tool/nháp/New… theo host). Phân tích, số đo, lựa chọn:
`docs/specs/2026-12-05-herdview-ux-tavrix/04-decisions.md` §D01. **Đọc `herdview/AGENTS.md` trước khi sửa.**

## Hiện trạng [Đ] (đo trong code 05/12)
- `parseDeepLink` chỉ biết `#pane=<key|id>` và `#settings…` (`herdview/src/lib/client/back-layers.ts:436–461`);
  `paneLink(key)` trả `#pane=` (`:463–465`). `applyPaneDeepLink` duyệt `hosts.list` và mở ở **host đầu tiên**
  online có key đó và inventory current (`:479–491`). Sau khi chọn pane, URL bị viết lại thành `#pane=<key>`
  (`src/components/BackLayers.tsx:263–268`) → chép URL là mất host. Hai cửa vào: `src/main.tsx:26`,
  `BackLayers.tsx:221–224`.
- Thực tế: máy này và laptop **trùng key** `w8:p1`, `wR:p1` (đo 18:58) → "host đầu tiên" mở nhầm máy.
- **Đã mang host sẵn, không cần đổi:** `PaneRef {host, key}` + `samePane` (`src/lib/client/hosts.ts:45–50`),
  `cloudHostId(gate, deviceId)` (`:53`), `Hosts.get/byIdentity` (`:329–336`), `openPaneAt(host, key)`
  (`src/App.tsx:476`), thông báo hệ điều hành mở đúng host (`src/components/useNotifier.ts:46–83`), các danh sách
  `s5.*` (pin, mute, lock) đã lưu theo namespace của host (`hosts.ts:71–72,128–135`).
- **Còn sót ở thông báo:** `Notification.tag` chỉ theo key (`useNotifier.ts:93`) → hai host cùng key gộp làm một.

## Việc của lượt này
1. **Vân tay host** — hàm thuần `hostFingerprint(hostId) → 12 hex`: tất định giữa trình duyệt/thiết bị, không
   đọc ra được Gate hay device id. Host cloud: đầu vào `cloudHostId(gate, deviceId)`. Host `local`: đầu vào
   `local` + `installId` sinh một lần và lưu trong prefs (`src/lib/client/prefs.ts`) — link `local` mở ở bản cài
   khác phải **không** tra được (máy đó không ở trong fleet của người mở). Có hàm đổi ngược trong phạm vi fleet:
   `fingerprintOfHost(host)` / `hostByFingerprint(fp)`.
2. **Link mới** `#host=<fp>&pane=<key>`: mỗi giá trị encode riêng, parse một lần. Thiếu trường, trùng trường, fp
   không phải 12 hex → không phải deep link (như hôm nay: không ném, không mở gì). Giữ nguyên `#settings…`.
3. **Bộ tra thuần** `resolveDeepLink(link, fleet) → { kind: "open", host, key } | { kind: "ask", candidates,
   reason } | { kind: "reject", reason }` — không DOM, không giờ hệ thống, test được bằng node:
   - link mới, fp khớp đúng 1 host trong `hosts.list`: online + inventory current + có key → `open`; online
     nhưng chưa current → chờ (giữ thời hạn 10 s như hôm nay) rồi `ask` "chưa xong inventory"; offline → `ask`
     "host offline"; không khớp host nào → `ask` "chưa có host này trong fleet"; khớp ≥ 2 host → `ask`.
     Không bao giờ tự pair hay tự kết nối.
   - link cũ `#pane=`: `open` chỉ khi **chắc chắn một host** — đúng 1 host có key và mọi host khác đã loại
     trừ được (online + current + không có key). Còn lại `ask`. Không bao giờ "host đầu tiên".
4. **Hai cửa vào** đi qua cùng bộ tra. `ask` → trình chọn: một Dialog/sheet của `@/components/kit`, mỗi ứng viên
   một dòng (tên host, trạng thái), một chạm để mở; không tự chọn. Sau khi mở, URL ghi
   `#host=<fp>&pane=<key>` (`BackLayers.tsx:263–268`); `paneLink` nhận `PaneRef`.
5. **`Notification.tag`** thêm id host để hai host cùng key không gộp thông báo.
6. **Không làm** (thuộc O.5b): khoá tab Git/Files (`src/components/pane-tools/paneTools.tsx:34,62–76`, đang theo
   `(workspaceId, key)`), nháp Files (`src/components/files/filesMemory.ts:19–31`, đang theo
   `(workspaceId, cwd)`), xem trước của New… (`src/components/NewTerminalDialog.tsx:193–209`). Chỉ liệt kê lại
   trong câu trả lời.
7. **Test**
   - node: vân tay (vector tất định); bộ tra (bảng: 1 host / 2 host trùng key / 1 host offline / host chưa
     current / fp lạ / `local` của bản cài khác / link hỏng, thiếu-trùng trường / link cũ chắc một host / link
     cũ không chắc); `Notification.tag` hai host cùng key.
   - Firefox: suite mới, khai trong `test/ui/manifest.json`, fixture hai host trùng cùng key `w8:p1` (xem cách
     dựng host cloud bản địa ở `test/ui/fleet-firefox.mjs` + `test/fixtures/cloud-local.ts`): (a) mở
     `#host=<fp B>&pane=w8:p1` → pane của B được chọn; (b) mở `#pane=w8:p1` → trình chọn hiện, chưa pane nào
     được chọn; (c) sau khi chọn pane của B, `location.hash` có `host=` của B; (d) tải lại trang với hash đó →
     vẫn pane của B.
   - Frame không đổi: `node test/ui/frame-diff-firefox.mjs /tmp/hv-baseline/package/herdview/dist <build>` sạch
     ở các cỡ nêu trong AGENTS.md (baseline = dist 0.16.5, đã tải sẵn).
   - `npm run typecheck`, `npm test` (trong `herdview/`) sạch; không suite hiện có nào hỏng vì thay đổi này.

## Ràng buộc
- Sửa trong `herdview/src` và `herdview/test`. Không sửa file của frame terminal (danh sách trong AGENTS.md),
  `vendor/`, `adapter/`, `server/`. **Không commit, không push, không bump** — Cha nghiệm thu rồi commit.
- Test và build chạy trong env sạch (shell kế thừa env bẩn của Herdr):
  `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
  TERM=dumb <cmd>`
- Build ra `/tmp` (`./node_modules/.bin/vite build --outDir "$out/build"`), **không** ghi `herdview/dist`.
  Không `npm run deploy`, `verify-public`, `herdgate view …`, `systemctl`; không đụng Herdr/pane thật; không mạng.
- Chuỗi mới qua `src/lib/i18n.ts` đủ vi/en, theo quy ước khóa 2 cấp đang dùng cho vùng đó. UI ghép recipe của
  `@/components/kit`; thiếu recipe thì dùng Dialog sẵn có và ghi lại, không viết primitive mới.
- Thứ tự làm: 1 → 3 → 7 (node) trước; rồi 2, 4, 5, 7 (Firefox). Ước lượng 1 ngày. Sắp hết ngân sách thì trả
  `CANDIDATE` nêu phần đã xong và phần chưa — không để dở không lời.
- Mở lại quyết định (hỏi Cha, đừng tự mở rộng) nếu: `hosts.list` không cho biết host offline có key hay không;
  trình chọn không có recipe phù hợp; hoặc muốn thêm nút "Chép link" (hôm nay chưa có; ngoài phạm vi).

## Trả lời cuối (một tin nhắn, `CANDIDATE` ở dòng đầu)
Thay đổi đang có (file:dòng); kết quả từng mục test (số test, suite Firefox mới, frame-diff, typecheck); chuỗi
i18n mới; danh sách nơi còn nhớ key trần (cho O.5b); những gì chưa làm; phạm vi ghi: toàn bộ thay đổi chưa commit
trong checkout này.
