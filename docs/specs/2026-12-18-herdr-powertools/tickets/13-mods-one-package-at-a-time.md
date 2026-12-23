# 13 — `herdgate mods`: cài riêng một gói, gỡ riêng một gói

**Status:** done. **Wave:** 3. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md), Q7 (bổ sung 2026-12-23).

## Báo cáo lỗi (chủ máy, 2026-12-23)

> *"tiếp tục check lỗi mods, đang lỗi cái 1 cái thì được tất cả, xóa 1 cái thì xóa tất cả luôn, không cài
> riêng lẻ được"*

## Nguyên nhân — tái hiện trên home thử + Herdr 0.1.21 headless (Xvfb `:99`)

1. **Cài 1 → tất cả.** Khi home đã có layout `herdgate-mods`, mọi lệnh `install` có tên vẫn tính thêm
   `layoutAdds` (mọi gói còn thiếu trong layout) → kéo theo 13 gói khác và một `layout.switch`.
2. **Gỡ 1 → mất tất cả.** 13/18 gói là block của layout. Khi một block đang **hiện** gọi tên một mod mà
   home không có, Herdr gác cả layout lại → lần khởi động sau về `main`, mọi panel biến mất. Block đang
   **ẩn**, hoặc block trỏ về panel của chính Herdr (`sheet-side`, `sheet-tabs`, `files`, `changes`,
   `sheet-pane`), thì layout vẫn nạp được: đã kiểm trên app thật — sửa file nạp lại ngay, cú click của
   người dùng còn nguyên.

## Cách sửa — `bin/mods.mjs`

- Gói là đơn vị; layout trong home đi theo những gì đã cài (`deriveLayout`, tại chỗ, từng node):
  - block của gói đã cài hiện lại như trong bundle;
  - gói thiếu thì block về panel của Herdr (bảng `layoutFallback` trong `mods.manifest.json`, theo id
    node; lấy từ `layouts/main.json` của home khi Herdr đã ghi, không thì theo manifest) hoặc ẩn khi
    Herdr không có gì thay thế;
  - container rỗng bị ẩn (trừ spacer như `sheet-right-margin`);
  - `toast` / `terminal_menu` / `link_handlers` bỏ gói đã gỡ, handler của người dùng giữ nguyên.
- Layout được tạo khi gói có block trong layout được cài lần đầu; Herdr chuyển sang nó chỉ khi đang ở
  `main` mặc định (`activate: "default"`; `"force"` chỉ khi cài không tên). `update` không bao giờ tự
  chuyển layout. Gỡ không tên → gỡ cả layout. `list --json` thêm `layoutCurrent`, `layoutInstalled`.
- Herdr gác layout mới lại → khôi phục file cũ và ghi lý do (`layoutRejected`, hỏi `herdr-app status`).

## Kiểm chứng

- `test/mods.test.ts`: **25 test** (trước 17) — cài từng gói một, sửa bản release trước, giữ chỉnh sửa
  của người dùng, quy tắc kích hoạt, dry-run, rollback khi bị gác, fallback từ `main.json`, tham chiếu
  lồng nhau + link handler, block bundle gửi ẩn.
- Trên Herdr thật (probe home, headless): cài `git-panel` một mình vào home trống → layout nạp và sống
  qua restart; cài đủ → chuyển live; gỡ/cài lại theo đúng; ảnh chụp so sánh trước/sau.
- `windows-cli`, `package-shape`, `database-explorer-install`: pass.

## Ghi chú

- Block mà bundle gửi kèm ở trạng thái ẩn (`usage-side`, `machine-stats`, `database`) do người dùng
  bật trong Settings → Features (mod Sửa `hidden` trong file layout). Khi gỡ gói, block bị ẩn lại
  (nếu còn hiện thì Herdr gác layout); khi cài lại, block về trạng thái của bundle (ẩn) và lệnh in
  một dòng nhắc "Settings → Features shows it" — lựa chọn "đã bật" trước đó không được giữ (không
  có nơi lưu state; `machine-stats` vẽ 0 px nên không nhắc). Block đó không có option set nào trong
  layout hiện tại để thay thế.
- Bảng fallback là bản chép `main` 0.1.21 — khi Herdr đổi `main` thì cập nhật theo.
- Chưa thử với gói thứ ba ngoài manifest (gói không có trong `herdapp/`).
