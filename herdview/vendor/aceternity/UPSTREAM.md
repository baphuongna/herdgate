# Aceternity UI — phần free (vendored)

- Nguồn: https://ui.aceternity.com — KHÔNG có repo GitHub công khai cho components.
- Thời điểm lấy: 2026-11-30T06:52:42.139Z
- Cách lấy: `node herdview/vendor/tools/fetch-aceternity.mjs` — đọc
  `https://ui.aceternity.com/sitemap.xml` (HTTP 200); với mỗi trang `/components/<slug>`
  fetch HTML SSR, trích TÊN REGISTRY thật từ gợi ý `npx shadcn@latest add @aceternity/<name>`
  (slug trang ≠ tên registry — ví dụ trang `3d-card-effect` → item `3d-card`; trang
  `shooting-stars-and-stars-background` → 2 item `shooting-stars` + `stars-background`),
  rồi fetch `https://ui.aceternity.com/registry/<name>.json` (kiểu shadcn, `files[].content`, công khai,
  không auth) lấy code; description từ meta của trang, dependencies từ dòng `npm i …`,
  demo từ `__rawString__` chứa `@/components/ui/`. User-Agent `herdview-vendor-check (+https://github.com/bom0792/herdgate)`, nghỉ ~300 ms.
- License: KHÔNG mở. Theo Terms: "Unless otherwise stated, Aceternity Solutions Private Limited
  and/or its licensors own the intellectual property rights for all material on
  ui.aceternity.com. All intellectual property rights are reserved. You may access this from
  ui.aceternity.com for your own personal use…" — xem LICENSE.txt (trích nguyên văn).
  Vendor chỉ phục vụ mục đích cá nhân của người dùng, KHÔNG phân phối lại.
  Item Pro có license riêng (https://ui.aceternity.com/licence).

## Số liệu

- Sitemap: 118 trang components, 19 interactions (Pro),
  184 blocks (Pro), 17 templates (Pro).
- Lấy được: 112 trang components với code (186 file, trong đó 59 demo;
  112 item có dependencies; 119 tên registry duy nhất).
- 6 trang components là trang docs/cài đặt không có item registry (không có gì để vendor):
  add-utilities, cli, grid-and-dot-backgrounds, install-nextjs, install-tailwindcss, tailwindcss-buttons.
- Bỏ: 220 — chi tiết trong NOT-OBTAINED.md.


## Bố cục

`code/components/<slug-trang>/<file-gốc>` (nguyên văn từ registry; trang nhiều item lưu hết
các file) + `demo.tsx` (code usage trích nguyên văn từ trang docs).

## Ghi chú tích hợp (đề xuất, chưa làm)

- Dependencies phổ biến: `motion` (framer-motion), `clsx`, `tailwind-merge`; một số dùng
  `three` + `@react-three/fiber` + `@react-three/drei`, `gsap`, `@tsparticles/*`, `react-icons`,
  `next-themes`: xem `dependencies` từng item trong catalog.json.
- Imports dùng `@/lib/utils` (cn) và `@/components/ui/<name>` — cần alias khi nối vào herdview.
