# 11: Shell + service worker — offline và cập nhật tự động

**What to build:** PWA của herdview_v2 hoạt động như hiện tại: cài được, mở offline, và **bản mới
tự hiện ra sau deploy** (lỗi đã đo hôm 10/12: worker mới nằm `waiting` tới khi người dùng bấm nút).

**Blocked by:** 01.

**Status:** ready-for-agent

- [ ] `postbuild` đọc manifest của Next, ghi `shell.json` cùng shape `{ version, files[] }`
- [ ] Đóng dấu `/* shell <version> */` vào bản copy `public/sw.js`; `sw.js` **không** đổi một dòng
- [ ] Version đổi khi và chỉ khi có file trong danh sách đổi — unit test cho cả hai chiều
- [ ] Precache đúng: build, cài PWA, ngắt mạng, mở lại → app vẫn lên
- [ ] **Sửa lỗi cập nhật**: post `hv-skip-waiting` khi version đang chạy khác version trên đĩa, không đợi người dùng bấm nút
- [ ] Kiểm bằng tay: deploy một build mới, mở tab cũ, **không bấm gì**, bản mới lên — chụp ảnh trước/sau
- [ ] Nút cập nhật vẫn còn và vẫn dùng được khi có bản mới
- [ ] `test/sw.test.ts` xanh trên bản copy

**Ghi chú:** đây là lỗi đã làm chủ dự án tưởng deploy không có tác dụng. Sửa xong phải chứng minh
bằng ảnh chụp hai trạng thái, không bằng lời.
