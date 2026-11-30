# Cult UI (vendored)

- Nguồn: https://www.cult-ui.com → repo GitHub thật (link từ footer site): https://github.com/nolly-studio/cult-ui — MIT.
  (Repo KHÔNG tồn tại dưới tên `nollystudio/cult-ui` — đúng là `nolly-studio/cult-ui`.)
- Ghim commit: `d71b1428b811c2779d46ea41b7ef8c9f9c9991c2` (main, 2026-10-28, "Merge pull request #41…"). Thời điểm lấy: 2026-11-30T06:58:39.337Z.
- Cách lấy: `node herdview/vendor/tools/fetch-cult-ui.mjs` — `git clone --depth 1`
  (User-Agent `herdview-vendor-check (+https://github.com/bom0792/herdgate)`), ghim SHA, copy byte-for-byte `apps/www/registry/default/{ui,example}/<file>`
  theo index `apps/www/public/r/registry.json` (307 item). Endpoint sống đã verify:
  `https://www.cult-ui.com/r/text-animate.json` → HTTP 200 (kiểu shadcn); `https://www.cult-ui.com/registry.json` gốc 404.
- License: MIT (LICENSE.md, "Copyright (c) 2023 Jordan-Gilliam" — xem LICENSE.txt). Không có item pro.

## Số item (307)

- `components`: 154
- `examples`: 153

- 273 file vendored.
- 34 item là ALIAS ĐÃ DEPRECATED không có file (description gốc: "Deprecated alias
  for <tên-mới>. Prefer npx shadcn add <tên-mới>") — ghi status `no-source`, không có code
  (registry của chúng cũng không có files).

## Bố cục

`code/components/<name>/<name>.tsx` và `code/examples/<name>-demo/<name>-demo.tsx`
(file gốc nguyên văn). Ví dụ: `code/components/text-animate/text-animate.tsx`.

## Ghi chú tích hợp (đề xuất, chưa làm)

- Dependencies hay gặp: `motion` (framer-motion), `clsx`, `tailwind-merge`, `lucide-react`,
  `@tsparticles/react`, `@react-three/fiber`…: xem `dependencies` từng item trong catalog.json.
- Component dùng Tailwind utilities + `cn()` (`@/lib/utils`) — khớp Tailwind v4.
- Registry cũng có `.json` riêng từng item tại `https://www.cult-ui.com/r/<name>.json` (công khai).
