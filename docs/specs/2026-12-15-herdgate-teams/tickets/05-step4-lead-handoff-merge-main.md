# 05 · step4-lead-handoff-merge-main

**Status:** ready-for-agent · **Wave:** 05 · **Blocked by:** 04 · **Blocks:** 06

Bước 4: `herdgate agents lead` mọi loại có driver; bàn giao phiên (04 §5); `merge-main` và chính sách checkout production (02 §7.4–7.5).

## Acceptance

- [ ] Bàn giao: kích 65%, khoá `handoff:`, gói do code dựng đủ mục, cùng pane, chứng minh bằng prompt đầu.
- [ ] `merge-main`: kiểm thứ tự `after`, snapshot, merge; hook Lead thấy `main` đổi.
- [ ] Q1 chưa được chủ dự án chọn: mặc định **chỉ báo** (không đụng checkout production), có cấu hình `live_checkouts.<path>.policy = notify|ff-if-clean`.

## Comments
