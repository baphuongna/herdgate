# 10: Catalog 269/269 — hết "Live preview unavailable"

**What to build:** Trang Catalog của herdview_v2 mở được **cả 269** item, gồm 51 screen từng hỏng
vì `next/navigation`. Đây là lợi ích trực tiếp của việc lên Next, và cũng là công cụ tra cứu của
đội dựng UI.

**Blocked by:** 03.

**Status:** ready-for-agent

- [ ] `BROKEN.json` không còn entry nào **cần** bị loại vì `next/navigation` — 51 screen dựng được
- [ ] Nếu còn item hỏng vì lý do khác, ghi rõ từng cái và lý do thật (không phải "không hỗ trợ")
- [ ] 269/269 id có trong bundle; đếm bằng lệnh, ghi số vào commit
- [ ] Preview / Source / Docs toggle như hiện tại; `docs.json` tách asset như hiện tại
- [ ] `test/ui/catalog-firefox.mjs` xanh
- [ ] Mở bằng tay 10 item ngẫu nhiên trong 51 screen cũ, chụp ảnh, xác nhận nội dung thật
- [ ] Số đo INP của trang catalog: ghi lại, so với baseline 89 ms p50 / 138 ms p95

**Ghi chú:** "dựng được" ≠ "xem được". 51 screen là screen mẫu; screen nào hiện khung trắng hoặc
loading vĩnh viễn thì **không** tính là đã sửa. Đếm bằng mắt trên ảnh, không bằng `tsc`.
