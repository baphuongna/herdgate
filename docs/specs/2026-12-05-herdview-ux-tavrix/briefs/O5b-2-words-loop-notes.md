# Handoff O5b-2 — Từ vựng trạng thái, số có mẫu số, trạng thái vòng lặp, ghi chú (D05, D13)

Chủ repo (05/12 22:58): "viết brief O.5b rồi giao tiếp ngay; xong O.5b rồi mới bump." Quyết định và số đo:
`docs/specs/2026-12-05-herdview-ux-tavrix/04-decisions.md` §D05, §D13; thiết kế: `02-design-learn.md` (cùng thư mục specs). **Đọc `herdview/AGENTS.md` trước.** Đây là việc nặng (chọn từ, thiết kế thẻ): em được quyền quyết định chi tiết
trong phạm vi dưới, và phải nêu lý do + số đo cho mỗi lựa chọn.

## 1. Từ vựng (D05)
Quy tắc đã chốt: trạng thái pane có **5 làn**: đang chạy · cần bạn · xong việc (Herdr báo `done`) · rảnh (`idle`) · chưa biết.
"Xong việc" và "rảnh" là hai làn riêng; không gọi cả hai là "Xong". Không có dữ liệu → "chưa biết", không suy.
Hiện trạng [Đ] (`src/lib/i18n.ts`): `pane.state.running/done/idle` = "Đang chạy / Xong / Rảnh" (`:2385–2387`); nhưng
`agents4.lane.idle` và `agents4.word.idle` = "Xong" (`:2885, 2889`) — gộp hai làn; `agents5.status.done` "Ready" (`:1337`);
`tab.running`, `kit.idle`, `agents.tab.*` rải rác.
Làm:
a. Một bảng thuần (file mới ở `src/lib/client/`, test được bằng node) ánh xạ tín hiệu → làn: `running`, `waiting`
   (`status.state === "blocked"`, `src/lib/client/roster.ts:79`), `done`, `idle`, `unknown`. Một làn = một từ vi + một từ en.
b. Đưa mọi bề mặt dùng trạng thái pane (Explorer, Agents board/list, `kit/Row`, tab, `pane.state.*`) về cùng bảng và cùng từ.
   Từ là nhãn trạng thái thì dịch; chữ trên **nút hành động** ("Xong" để đóng, `keybar.done`, `setup.done`, `machines.pair.step3`)
   giữ nguyên — đó là hành động, không phải trạng thái.
c. **Kết quả request của worker** (Subagents, `agents5.*`) là bộ từ khác, không phải trạng thái pane: đang chạy · chờ nhận ·
   đã giao tin · đã kiểm · phán quyết (chấp nhận / từ chối / cần bằng chứng / hoãn). "Đã giao tin" ≠ "đã duyệt". Chỉ hiện làn
   mà nguồn dữ liệu xác nhận; thiếu → "chưa biết".
d. **Số có mẫu số** (Machines, fleet, Agents "all"): "host kết nối n/N", "máy herdr-core n", "máy SSH do Herdr lưu n"
   (`machines.stat.connected`, `fleet.*`). Thiếu mẫu số → "chưa xác nhận", không ghi 0; không cộng các đơn vị khác loại.

## 2. LoopSnapshot — trạng thái vòng lặp cho Herdview (D13)
Hiện trạng [Đ]: op `loop.status` đã có ở plugin (`plugin/server/index.mjs:960–998`): đọc `state.json` của plugin vòng lặp
(`plugin/loop/server/index.mjs`), trả `{ ok, pane, status, paused, pausedBy, cycles, lastNudgeAt, deferredUntil, logTail }`.
Herdview chưa gọi; RPC đọc của Herdview khai ở `src/lib/protocol/hv.ts:68–98`, adapter TUI gọi qua `this.rpc(...)`
(`adapter/tui-backend.ts:155`).
Làm: RPC đọc `loop.status` cho Herdview, **không lấy `logTail`**; kết quả có kiểu (`ok` → các trường trên; không → `unknown`).
Ưu tiên: đi qua đường RPC hiện có tới publisher (op đã có). Nếu đường đó không tới được mà phải sửa `plugin/**` thì **dừng**,
chỉ làm bước fallback: bridge cục bộ đọc `state.json` đúng cách của plugin (cùng quy tắc thư mục, bỏ BOM), host xa → "chưa biết";
ghi rõ trong trả lời. **Không sửa `plugin/**`** (đang chạy trên server thật).
UI: thẻ `LoopStatus` ở Insights theo thiết kế (`02-design-learn.md`): trạng thái, số chu kỳ, tạm dừng bởi ai, lần nhắc kế tiếp,
lần xác nhận cuối — **chỉ hiện trường `state.json` thật có**; không bịa số; `auditError` ≠ `auditUnknown`.

## 3. Ghi chú (D13)
Hiện trạng [Đ]: `src/components/insights/NotesTab.tsx:26` `MAX_NOTES = 200`; ghi chú lưu prefs thiết bị, chưa có sự đồng ý.
Làm: công tắc "Lưu ghi chú trên thiết bị này" **mặc định tắt** → khi tắt ghi chú chỉ là nháp trong RAM (tải lại là mất, có
câu báo); khi bật mới lưu prefs. Đủ 200 mà thêm ghi chú mới → `ConfirmDialog` hỏi đẩy bớt cũ nhất. Ở **cửa sổ chia sẻ**
(`readShareExpiry()` ≠ `{kind:"none"}`, `src/lib/client/session-expiry.ts`) luôn chỉ RAM — chưa có namespace người dùng.
Tests: node (hàm thuần: consent, trần 200, cửa sổ chia sẻ); Firefox: suite Insights có bước ghi chú thì cập nhật.

## Test chung
- `npm run typecheck`, `npm test` sạch (2 fail có sẵn: `hc-backend-robust`, `s6-rpc-count` — không xử lý).
- Suite Firefox có chữ trạng thái sẽ đổi: cập nhật assertion, không nới. Không chạm file của frame terminal → không cần
  frame-diff (ghi rõ).

## Ràng buộc
- Trong checkout có thể có thư mục chưa commit không phải của em (ví dụ `docs/research/…`, `docs/` của Cha) — không đọc, không sửa, không xóa, không `git add`/`stash`/`checkout` gì.
- Sửa trong `herdview/src`, `herdview/test`; được thêm tên RPC đọc vào `src/lib/protocol/hv.ts` và chỗ gọi ở adapter TUI
  (không đổi attach frames). Không sửa file frame terminal (danh sách trong AGENTS.md), `vendor/`, `server/operator*.ts`,
  `plugin/`. **Không commit, không push, không bump.**
- **Mọi lệnh bash phải có thời hạn**: bọc `timeout <giây>` — test ≤ 300 s, build ≤ 300 s, một suite Firefox ≤ 900 s.
  Không dùng heredoc `<<EOF` cho script dài: ghi file rồi chạy.
- Env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
  TERM=dumb <cmd>`. Build ra `/tmp`. Không deploy, không `systemctl`, không đụng Herdr/pane thật, không mạng.
- Chuỗi qua `i18n.ts` đủ vi/en. UI ghép recipe của `@/components/kit`. Thứ tự 1 → 3 → 2. Ước lượng 1,5–2 ngày.
  Sắp hết ngân sách: trả `CANDIDATE` nêu phần đã xong và phần chưa.

## Trả lời cuối (một tin nhắn, `CANDIDATE` ở dòng đầu)
Bảng từ (tín hiệu → làn → vi/en); danh sách khóa i18n đã đổi; kết quả `loop.status` (đường nào dùng được, trường nào có);
quyết định thiết kế kèm số đo; kết quả test; câu hỏi cho Cha (nếu có); `git status --short`.
