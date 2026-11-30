# motion-primitives (vendored)

- Nguồn: https://motion-primitives.com — registry kiểu shadcn, install qua `npx shadcn add`.
- Repo GitHub thật (từ footer site): https://github.com/ibelick/motion-primitives — MIT, ghim commit `120f64f6ca60348e251f929e9c81f11ccbe45eda` (2026-09-28, "fix: remove .vercelignore")
- Thời điểm lấy: 2026-11-30T06:42:44.113Z
- Cách lấy: `node herdview/vendor/tools/fetch-motion-primitives.mjs` —
  `git clone --depth 1` (User-Agent `herdview-vendor-check (+https://github.com/bom0792/herdgate)`) vào `/home/bom/.cache/herdview-vendor/motion-primitives/repo`,
  ghim SHA, rồi copy byte-for-byte `components/core/<name>.tsx` của 33 item
  từ index `public/c/registry.json` (33 item, đều `registry:ui`). Kèm nguyên văn
  `<name>.registry.json` (metadata + content) của từng item từ `public/c/`.
  Đã đối chiếu: index sống tại https://motion-primitives.com/c/registry.json trả HTTP 200
  (17 909 bytes, 2026-11-30) và khớp clone; `.json`/index ở /r/ trả 404 — chỉ /c/ là endpoint registry.
- License: MIT (LICENCE.md trong repo, xem LICENSE.txt). Không có item trả phí.

## Số item

- 33 item (toàn bộ `registry:ui`), 71 file vendored.
- Mỗi item là 1 component motion duy nhất: file `.tsx` gốc dùng `motion/react` (framer-motion)
  và `@/lib/utils` (`cn`); không có CSS riêng, không Radix.

## Bố cục

`code/components/<name>/<name>.tsx` (file gốc nguyên văn) +
`code/components/<name>/<name>.registry.json` (item registry nguyên văn, có `files[].content`).

## Ghi chú tích hợp (đề xuất, chưa làm)

- Dependency chung: `motion` (framer-motion v11+), `clsx` + `tailwind-merge` cho `cn`.
- Dùng Tailwind classes + `cn()` — khớp Tailwind v4 của herdview.
