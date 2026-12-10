# 05: `src/lib` copy sang v2 + route thật

**What to build:** Core FE (101 file, 24 468 dòng) chạy trên herdview_v2 không sửa logic, và điều
hướng bằng URL thật thay cho hash. Mở `/agents` bằng link dán từ nơi khác vào đúng màn; `#/agents`
cũ vẫn hoạt động qua redirect phía client.

**Blocked by:** 02.

**Status:** ready-for-agent

**Q1a: copy, không tách package.** Chỉ copy `src/lib/**`. Không copy `src/components/**`,
`App.tsx`, `main.tsx`, `index.html`, hay CSS — Q4 đã bỏ chúng.

- [ ] Copy `src/lib/**` theo ba nhóm đã đo (thuần 69 / DOM 21 / hook 11); **ghi rõ số file sửa trong commit, mục tiêu là 0**
- [ ] `"use client"` chỉ thêm ở 11 file hook
- [ ] Bảng route một chỗ: `/`, `/agents`, `/machines`, `/machines/[id]`, `/workbench/[pane]`
- [ ] `parseRoute`/`formatRoute` cũ thành adapter của bảng mới, unit test cả hai chiều
- [ ] `#/agents`, `#/machines/<id>` redirect phía client sang route thật, không mất query
- [ ] 141 file test TS hiện có chạy trên bản copy: ghi tỉ lệ xanh/đỏ, mỗi test đỏ có lý do
- [ ] Back button đúng thứ tự; reload giữa lúc attach vẫn về đúng pane
- [ ] Ghi nợ vào commit: hai bản `src/lib` từ đây lệch nhau; trả nợ bằng tách package khi ngang bằng

**Ghi chú:** nếu một file thuần buộc phải sửa để chạy trên Next, đó là tín hiệu xấu — ghi thành danh
sách riêng trong commit, vì nó là nợ sẽ nổ khi hai bản lệch nhau.
