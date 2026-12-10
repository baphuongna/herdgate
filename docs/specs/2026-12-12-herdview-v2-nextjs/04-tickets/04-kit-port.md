# 04: Kit 35 file chạy trên Next, không fork

**What to build:** `src/components/kit/` của herdview hiện tại (35 file, 3 374 dòng; 29 file bọc
vendor, 6 file tự viết) chạy được trên herdview_v2, và một trang `/kit` render **mọi** component
trong kit ở cả hai kích thước. Đây là bằng chứng tầng base dùng được trước khi bất kỳ màn thật nào
được dựng.

**Blocked by:** 03.

**Status:** ready-for-agent

- [ ] Kit được copy (hoặc import từ package chung nếu Q1 chọn Q1b), `tsc --noEmit` sạch
- [ ] Số dòng phải sửa được đếm và ghi vào commit — nếu vượt 10 % thì dừng và báo, vì nghĩa là base không dùng lại được
- [ ] Trang `/kit` render đủ 35 component, gồm cả 6 file tự viết (`Sheet`, `Stepper`, `WorthALook`, `Settings`, `SettingsSkeleton`, `AgentBoardSelect`)
- [ ] Mỗi component có ít nhất một trạng thái tương tác được (mở/đóng, chọn, focus)
- [ ] `test/kit-conventions.test.ts` chạy xanh trên bản copy
- [ ] Chụp ảnh `/kit` 1440×900 + 390×844
- [ ] Danh sách component nào **không** port được, kèm lý do cụ thể

**Ghi chú:** 6 file tự viết là chỗ dễ trượt nhất — chúng không dựa vào base nên không được base
nâng đỡ. Nếu một trong số đó hoá ra là thứ base đã có (ví dụ `Sheet` vs overlay của Tavrix), ghi
lại và đề xuất bỏ chứ không port.
