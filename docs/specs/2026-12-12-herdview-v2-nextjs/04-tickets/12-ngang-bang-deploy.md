# 12: Ngang bằng — full verify, perf gate, deploy song song, quyết định xoá bản cũ

**What to build:** herdview_v2 chứng minh **không mất gì** so với bản đang chạy, rồi chạy song song
trên một cổng riêng để chủ dự án tự dùng thật trước khi quyết định.

**Blocked by:** 06, 07, 08, 09, 10, 11.

**Status:** ready-for-agent

- [ ] Toàn bộ 46 suite trình duyệt xanh trên v2 — **ghi tỉ lệ**, mỗi suite đỏ phải có lý do cụ thể
- [ ] Kết quả `verify` phải bằng hoặc tốt hơn baseline `43/0/0/0/3` tại `2f471ce5`
- [ ] `tsc --noEmit` 0 lỗi
- [ ] INP gate (`test/perf/fleet-inp.mjs`) và heap gate (`test/perf/heap.mjs`) chạy, so với bản cũ
- [ ] Bundle ban đầu không lớn hơn bản cũ quá 15 %; ghi số cả hai bên
- [ ] Deploy v2 lên **một cổng riêng** (không phải 7847), chạy dưới systemd unit riêng, dùng đúng cách deploy hiện tại
- [ ] Chủ dự án dùng thử bằng thiết bị thật; ghi lại nhận xét
- [ ] Tài liệu: bảng "cái gì đổi" và cách rollback về bản cũ bằng một thao tác
- [ ] Quyết định (của chủ dự án, không phải của agent): giữ song song, hay chuyển hẳn, hay bỏ v2

**Ghi chú:** không tự xoá `herdview/`. Việc đó là một commit riêng, sau khi chủ dự án nói chuyển hẳn.
