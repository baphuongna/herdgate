# 04: Kit mới dựng trên base Tavrix — không port kit cũ

**What to build:** Một kit mới, viết từ đầu trên `@tavrix/*`, chỉ chứa thứ base **không** có: adapter
dữ liệu herdview và quy ước riêng. Trang `/kit` render toàn bộ kit ở hai kích thước. Mục đích kết
thúc ticket: có đủ mảnh để dựng lại 8 màn ở các ticket sau mà không phải quay lại base.

**Blocked by:** 03.

**Status:** ready-for-agent

**Q4: kit cũ (35 file, 3 374 dòng) bị bỏ, không port.** Đọc `herdview/src/components/kit/` để biết
*cần những khái niệm gì* — không copy dòng nào.

- [ ] Lập danh sách **khái niệm** kit cũ đang cung cấp (dialog, sheet, menu, picker, row, stat card, toast, skeleton, stepper, keys…) và với mỗi cái trả lời: base đã có → dùng base; base không có → viết mới và nói vì sao
- [ ] Kit mới không chứa component thuần trình bày mà base đã có
- [ ] Trang `/kit` render mọi component của kit mới, cả trạng thái tương tác
- [ ] Không có mã màu / bo góc / bóng literal — chỉ token
- [ ] Mỗi component kit ghi rõ nó dựa trên base nào (`@tavrix/components/x`) ở comment đầu file
- [ ] Chụp ảnh `/kit` 1440×900 + 390×844
- [ ] Bảng: khái niệm kit cũ → base nào / viết mới / bỏ vì không cần nữa

**Ghi chú:** cám dỗ lớn nhất ở đây là port kit cũ vì "nó chạy rồi". Q4 nói không. Kit cũ gắn với
9 257 dòng CSS sắp chết; port nó là bê theo cả bảng màu cũ.
