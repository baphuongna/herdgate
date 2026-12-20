# Animate UI (vendored)

- Nguồn: https://animate-ui.com → repo https://github.com/imskyleen/animate-ui (GitHub API ghi license NOASSERTION — license custom).
- Ghim commit: `9873c628afdcdb030e74dc2930774a2aa473bd39` (main, 2026-11-15, "fix: release 2.4.6…"). Thời điểm lấy: 2026-11-30T07:06:33.206Z.
- Cách lấy: `node herdview/vendor/tools/fetch-animate-ui.mjs` — `git clone --depth 1`
  (User-Agent `herdview-vendor-check (+https://github.com/bom0792/herdgate)`), ghim SHA, copy byte-for-byte từ
  `apps/v1/apps/www/registry/<category>/<subpath>/` theo index `apps/v1/apps/www/public/r/registry.json`
  (580 item registry kiểu shadcn; endpoint sống `https://animate-ui.com/r/<name>.json` công khai,
  `https://animate-ui.com/registry.json` gốc trả 404 — index chỉ có trong repo).
- License: "MIT + Commons Clause License Condition" (Copyright 2025 Elliot Sutton) — nguyên văn
  trong LICENSE.txt. Được dùng trong app/website/sản phẩm; KHÔNG bán/redistribute component gốc
  (đơn lẻ hay bundle). Người dùng dùng cá nhân — phù hợp điều khoản.

## Số item (580)

- `components`: 73
- `demo`: 159
- `hooks`: 5
- `icons`: 260
- `lib`: 1
- `primitives`: 81
- `styles`: 1

(580 file vendored. Tên item = tên registry, ví dụ `components-animate-tabs`,
`primitives-base-accordion`, `demo-components-radix-button`, `icons-clock`.)

BUG UPSTREAM ĐÃ XỬ LÝ: item `primitives-headless-tabs` trong registry của Animate UI trỏ
nhầm sang file của switch (`registry/primitives/headless/switch/index.tsx`) — cả index
`public/r/registry.json` lẫn `registry/primitives/headless/tabs/registry-item.json` đều ghi
path switch. Bản vendor này dùng file ĐÚNG `registry/primitives/headless/tabs/index.tsx`
(nguyên văn, không sửa) cho item tabs; xem `sourceFiles` của item để đối chiếu.

## Bố cục

`code/<category>/<subpath>/<file-gốc>` mirror y nguyên cấu trúc repo sau `registry/`:
`code/components/animate/tabs/index.tsx`, `code/primitives/base/accordion/index.tsx`,
`code/demo/components/base/button/index.tsx`, `code/icons/accessibility/index.tsx`,
`code/hooks/use-data-state/index.tsx`.

## Ghi chú tích hợp (đề xuất, chưa làm)

- Components (`components-*`) wrap primitives: `registryDependencies` dạng
  `@animate-ui/v1/primitives-…`; primitives thường chỉ cần `motion` + `@radix-ui/react-*`.
- Icons: 260 item, mỗi icon 1 file — gộp khi dùng.
- Demo items (`demo-*`) import component theo đường dẫn registry — alias khi nối.
- Không có CSS riêng: Tailwind utilities + tokens `--animate-ui-*` qua tw-animate-css.
