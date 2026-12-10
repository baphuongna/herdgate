# 06: Mượn bố cục từ 51 screen TavrixUI — màn Machines dựng lại

**What to build:** Màn Machines của herdview_v2 dựng lại theo bố cục của screen TavrixUI tương ứng,
dùng kit **mới** dựng trên base ở ticket 04 (kit cũ đã bị bỏ theo Q4), dữ liệu thật từ adapter. Kèm một bản ghi đối chiếu: screen nào được
mượn, mượn khối nào, bỏ khối nào và vì sao. Đây là nhát cắt chứng minh "TavrixUI là base UI" đi
được tới một màn thật, không chỉ tới trang demo.

**Blocked by:** 04, 05.

**Status:** ready-for-agent

- [ ] Mở **cả 51** screen trên herdview_v2, chụp ảnh từng cái; ghi tỉ lệ chạy được thật (không tin `tsc`)
- [ ] Chọn screen mẫu cho Machines, ghi rõ tiêu chí chọn
- [ ] Màn Machines dựng lại: dùng kit, **không** import screen, **không** sửa vendor
- [ ] Dữ liệu thật từ adapter; cùng 331 `data-testid` cũ còn nguyên ở màn này
- [ ] `test/ui/s6-machines-firefox.mjs` chạy xanh trên màn mới
- [ ] Bảng đối chiếu: khối nào giữ, khối nào bỏ, khối nào base không có mà phải tự dựng
- [ ] Chụp ảnh 1440×900 + 390×844, đặt cạnh screen mẫu để so

**Ghi chú:** tiêu chí "chạy được thật" là mở ra thấy nội dung, không có lỗi console, không có khung
trắng. 51 screen là screen mẫu với dữ liệu giả của TavrixUI — chỗ nào hiện "loading" mãi mãi thì
tính là hỏng, đừng tính là chạy.
