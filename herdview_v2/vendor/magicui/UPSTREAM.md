# Magic UI — phần free (vendored)

- Nguồn free: repo https://github.com/magicuidesign/magicui (MIT), ghim commit `1278d872938a718a27fd026da314f3c0f48d85e6` (main, 2026-11-28, "fix(tweet-card)…").
  Registry free: `registry.json` ở gốc repo (index) — đã đối chiếu endpoint sống
  `https://magicui.design/r/registry.json` (HTTP 200, 2026-11-30) và từng item
  `https://magicui.design/r/<name>.json` (HTTP 200) — nhưng bản vendored lấy từ clone
  tại SHA ghim để có provenance cố định.
- Nguồn PRO (KHÔNG lấy): https://pro.magicui.design — trả phí $199, license riêng; xem NOT-OBTAINED.md.
- Thời điểm lấy: 2026-11-30T06:44:04.250Z
- Cách lấy: `node herdview/vendor/tools/fetch-magicui.mjs` — `git clone --depth 1`
  (User-Agent `herdview-vendor-check (+https://github.com/bom0792/herdgate)`) vào `/home/bom/.cache/herdview-vendor/magicui/repo`, ghim SHA, copy byte-for-byte
  `apps/www/registry/{magicui,example,lib}/<file>` theo index `registry.json`
  (258 item), kèm `<name>.registry.json` (metadata item nguyên văn).
- License: MIT (LICENSE.md trong repo, xem LICENSE.txt) — áp dụng cho phần free đã vendor.

## Số item (258)

- `components`: 79
- `examples`: 177
- `lib`: 1
- `styles`: 1

(516 file vendored, gồm code + metadata JSON từng item.)

## Bố cục

`code/<section>/<name>/<file-gốc>` + `<name>.registry.json`.
Ví dụ: `code/components/magic-card/magic-card.tsx`, `code/examples/magic-card-demo/magic-card-demo.tsx`.

## Ghi chú tích hợp (đề xuất, chưa làm)

- Dependencies phổ biến: `motion` (framer-motion), `lucide-react`, `clsx`, `tailwind-merge`,
  `next-themes` (một số demo), `canvas-confetti`…: xem `dependencies` từng item.
- Component dùng Tailwind utilities + `cn()` (`@/lib/utils`) — khớp Tailwind v4.
- `.registry.json` có `cssVars`/`css` (keyframes) cho một số item (line-shadow-text, aurora-text…):
  cần gộp vào CSS global khi dùng item đó.
