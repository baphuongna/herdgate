# 05: `src/lib` bê nguyên + route thật `/agents`, `/machines/[id]`

**What to build:** Core FE (101 file, 24 468 dòng) chạy trên herdview_v2 không sửa logic, và điều
hướng bằng URL thật thay cho hash. Mở `/agents` bằng link dán từ nơi khác vào đúng màn Agents;
`#/agents` cũ vẫn hoạt động qua redirect phía client.

**Blocked by:** 02.

**Status:** ready-for-agent

- [ ] Copy `src/lib/**` theo ba nhóm đã đo (thuần 69 / DOM 21 / hook 11); **ghi rõ số file sửa trong commit**
- [ ] `"use client"` chỉ thêm ở 11 file hook, không rải khắp nơi
- [ ] Bảng route một chỗ: `/`, `/agents`, `/machines`, `/machines/[id]`, `/workbench/[pane]`
- [ ] `parseRoute`/`formatRoute` cũ thành adapter của bảng mới, unit test cả hai chiều
- [ ] `#/agents`, `#/machines/<id>` redirect phía client sang route thật, không mất query
- [ ] Back button trình duyệt đi đúng thứ tự đã đi
- [ ] Reload giữa lúc attach pane vẫn về đúng pane
- [ ] 141 file test TS hiện có chạy trên bản copy: ghi tỉ lệ xanh/đỏ, mỗi test đỏ phải có lý do

**Ghi chú:** nếu một file thuần buộc phải sửa để chạy trên Next, đó là tín hiệu xấu — ghi lại thành
danh sách riêng trong commit, vì nó là nợ sẽ nổ khi hai bản lệch nhau.
