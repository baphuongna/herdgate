# 02: Bridge WebSocket `/ws` sống trong custom server của Next

**What to build:** Terminal thật chạy trên herdview_v2. Một trang `/terminal` mở WebSocket tới `/ws`,
gửi `hv hello`, nhận `hello` trả lời, và in ra đúng nội dung một pane. Không có React, không có
CSS — chỉ để chứng minh đường ống. Đăng nhập bằng mật khẩu listener hoạt động y như herdview hiện tại.

**Blocked by:** 01.

**Status:** ready-for-agent

- [ ] `createBridge()` được dùng nguyên, `access.upgrade` không sửa một dòng
- [ ] `access.http` chuyển request không phải WebSocket cho Next, nhưng `/__operator/*` vẫn do code cũ xử lý
- [ ] Đăng nhập: `POST /__operator/login` → 303 + cookie `__Host-herdview_operator`; chưa đăng nhập thì `/` trả trang mật khẩu
- [ ] WS upgrade từ origin sai bị từ chối (400/close), từ origin đúng thì nhận `hello`
- [ ] Trang `/terminal` in được ít nhất 40 dòng nội dung một pane thật
- [ ] `test/operator.test.ts` và `test/bridge-server.test.ts` của herdview cũ chạy được trên bản copy, xanh
- [ ] Ghi vào commit: thời gian từ `hello` tới byte đầu tiên của pane

**Ghi chú:** đây là ticket rủi ro cao nhất về kiến trúc. Nếu Next và `ws` không sống chung được trên
cùng một socket server, dừng lại và ghi phát hiện — đừng tự chế đường vòng.
