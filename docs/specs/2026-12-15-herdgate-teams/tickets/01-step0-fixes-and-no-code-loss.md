# 01 · step0-fixes-and-no-code-loss

**Status:** ready-for-agent · **Wave:** 01 · **Blocked by:** — · **Blocks:** 02, 03

Bước 0 (README §5): sửa lỗi và chống mất code, giữ nguyên hành vi hiện có.

## Acceptance

- [ ] Kết quả `interrupted`/`provider_error` không còn kẹt `pending`: được báo về cha (T13).
- [ ] Vai chỉ đọc (`advisor`, `committee`, `verify`) khởi chạy với `--no-mcp` (05 R, MCP leak).
- [ ] `close --yes` không xoá checkout khi lưu patch lỗi (`control.mjs:421-442`).
- [ ] retry `no_brief` (`control.mjs:1746`), `backwardLines` vắt chunk (`transcript.mjs:334`), `log --base` được kiểm (`worktree.mjs:223`), `forget --dead` không ghi đè (`control.mjs:1400`), phân trang review queue (`review-index.mjs:92`).
- [ ] Snapshot (02 §7.2): `refs/herdgate/snap/<member>/<seq>` bằng index tạm chép từ index thật; bỏ file >50MB và file giống secret; chụp mỗi lượt kết thúc và trước `close`/gc; lệnh `snap [list|restore]`.
- [ ] `close` chỉ xoá worktree khi đã có snapshot của trạng thái hiện tại; gc chụp snapshot rồi mới dọn thư mục bẩn.
- [ ] Mỗi mục có test hồi quy; bộ test agents hiện có vẫn xanh.

## Comments
