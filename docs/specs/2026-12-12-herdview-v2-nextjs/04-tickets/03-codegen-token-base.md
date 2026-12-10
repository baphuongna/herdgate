# 03: Codegen `@tavrix/*` + map token Tavrix là tầng base duy nhất

**What to build:** Toàn bộ 269 item TavrixUI import được bằng `@tavrix/<section>/<id>` trên
herdview_v2, và mọi màu/bo góc/đổ bóng/khoảng cách của app đến từ token Tavrix chứ không từ bảng
màu riêng. Kết thúc ticket này: một trang `/base` liệt kê 269 item, bấm vào item nào cũng thấy nó
chạy; và một trang so sánh hai bảng token (Tavrix ↔ `--aui-*` của herdview) để chứng minh không
còn giá trị nào lạc.

**Blocked by:** 01.

**Status:** ready-for-agent

- [ ] Script `prebuild` sinh `.tavrix/<section>/<id>.tsx` (re-export từ `vendor/tavrix/code/`), thư mục gitignore
- [ ] Sinh **đúng** 269 khoá hiện có, **bỏ đúng** 53 khoá trong `vendor/tavrix/BROKEN.json`
- [ ] `import { Button } from "@tavrix/components/button"` biên dịch được, không cần cấu hình per-file
- [ ] Unit test cho codegen: số file sinh ra, danh sách khớp `catalog.json`, BROKEN bị loại
- [ ] Trang `/base`: 269 item, mỗi item render được; đo tỉ lệ render thành công, ghi vào commit
- [ ] Token: bảng `--shell/--canvas/--surface/--raised/--line/--ink/--muted/--accent/--primary` của Tavrix được map vào `--aui-*`; không thêm giá trị màu mới ngoài hai bảng
- [ ] Trang `/base/tokens` đặt hai bảng cạnh nhau; chụp ảnh 1440×900 + 390×844
- [ ] So sha CSS đầu ra giữa build Turbopack và bản Vite để chứng minh `@apply` của vendor compile đúng
- [ ] Ghi lại `--aui-radius` hiện là 7 px hay 8 px sau khi map, và nói rõ có khớp Tavrix không

**Ghi chú:** đây là ticket quyết định "TavrixUI là base" có thật hay chỉ trên giấy. Nếu tỉ lệ render
của `/base` dưới 269/269 thì dừng và ghi rõ item nào hỏng, vì sao — đừng tự sửa vendor.
