# 12: Ngang bằng — ma trận hành vi, perf gate, deploy song song, quyết định xoá bản cũ

**What to build:** herdview_v2 chứng minh **không mất gì** so với bản đang chạy, rồi chạy song song
trên một cổng riêng để chủ dự án tự dùng thật trước khi quyết định.

**Blocked by:** 06, 07, 08, 09, 10, 11.

**Status:** ready-for-agent

## Ma trận hành vi là điều kiện nghiệm thu

Q4 đã bỏ toàn bộ UI cũ, nên **không có suite nào tự xanh**. Điều kiện thật là
[`07-behaviour-matrix.md`](../07-behaviour-matrix.md): 45/46 dòng phải ở trạng thái `ok` với ảnh
chụp + lệnh chạy lại, hoặc `bỏ: <lý do cụ thể>`.

- [ ] **45/45** dòng ma trận có trạng thái, không còn `todo`
- [ ] Mỗi dòng `ok` có ảnh chụp + lệnh chạy lại được, ghi trong commit tương ứng
- [ ] Dòng nào `bỏ` có lý do cụ thể, không phải "không cần thiết"
- [ ] 7 suite nhạy tải chạy **một mình**, kết quả ghi lại (không tin một lần đỏ dưới tải)
- [ ] 5 suite cần fixture thật (herdr/hc/Chrome IME) chạy trên máy thật, không dùng fake

## Các điều kiện khác

- [ ] `tsc --noEmit` 0 lỗi
- [ ] INP gate (`test/perf/fleet-inp.mjs`) và heap gate (`test/perf/heap.mjs`) chạy, so với bản cũ
- [ ] Bundle ban đầu không lớn hơn bản cũ quá 15 %; ghi số cả hai bên
- [ ] Không còn tham chiếu nào tới `--aui-*`, kit cũ, hay CSS cũ trong `herdview_v2/`
- [ ] Deploy v2 lên **một cổng riêng** (không phải 7847), systemd unit riêng, dùng đúng cách deploy hiện tại
- [ ] Chủ dự án dùng thử bằng thiết bị thật; ghi lại nhận xét
- [ ] Tài liệu: bảng "cái gì đổi" và cách rollback về bản cũ bằng một thao tác
- [ ] Quyết định (của chủ dự án): giữ song song, chuyển hẳn, hay bỏ v2

**Ghi chú:** không tự xoá `herdview/`. Việc đó là commit riêng, sau khi chủ dự án nói chuyển hẳn.
