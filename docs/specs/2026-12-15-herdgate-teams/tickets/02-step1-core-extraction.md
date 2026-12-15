# 02 · step1-core-extraction

**Status:** ready-for-agent · **Wave:** 02 · **Blocked by:** 01 · **Blocks:** 03

Bước 1: tách lõi, chỉ có Pi; refactor thuần (02 §1–§3, §5, §11).

## Acceptance

- [ ] `AgentDriver` (02 §4) với driver Pi bọc logic hiện có.
- [ ] Bảng `turns`, `events` (unique kind,subject,epoch), `artifacts`, cộng các bảng còn lại của 02 §2, tất cả thêm vào không bump `user_version`.
- [ ] Danh tính thành viên theo cây tiến trình (02 §3); token chỉ lưu hash.
- [ ] Bộ chạy hệ thống tách riêng với môi trường sạch, nhận việc qua `events` có lease (02 §5).
- [ ] Bộ test hiện có giữ xanh; test mới cho mỗi bảng và cho danh tính.

## Comments
