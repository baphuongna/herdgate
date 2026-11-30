# shadcn/ui — registry new-york-v4 (vendored)

- Nguồn: https://ui.shadcn.com (style [new-york-v4](https://ui.shadcn.com/r/styles/new-york-v4/registry.json))
- Repo & license: https://github.com/shadcn-ui/ui — MIT, ghim commit `0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4` (main, 2026-11-27)
- Thời điểm lấy: 2026-11-30T07:01:40.367Z
- Cách lấy: `node herdview/vendor/tools/fetch-shadcn.mjs` — đọc index
  `https://ui.shadcn.com/r/styles/new-york-v4/registry.json` (471 item), rồi fetch từng
  `https://ui.shadcn.com/r/styles/new-york-v4/<name>.json` (mỗi item có `files[].content`,
  `dependencies`, `registryDependencies`), nghỉ ~300 ms giữa các request với
  User-Agent `herdview-vendor-check (+https://github.com/bom0792/herdgate)`. LICENSE.txt tải từ raw.githubusercontent.com tại commit ghim trên.
- License: MIT (xem LICENSE.txt). Không có item trả phí.

## Số item (471)

- `registry:block`: 97
- `registry:example`: 239
- `registry:font`: 52
- `registry:hook`: 1
- `registry:internal`: 13
- `registry:lib`: 1
- `registry:style`: 2
- `registry:theme`: 5
- `registry:ui`: 61

Toàn bộ 471 item đều được lấy (status `done`); item không có file mã
(fonts/themes/styles) lưu nguyên văn JSON registry của item đó trong `code/`.
Số file vendored: 547. Mỗi item trong `catalog.json` ghi đủ
`dependencies`/`registryDependencies` để bước nối app cài đúng gói.

## Bố cục

`code/<section>/<item>/<file-gốc>` — giữ nguyên tên file gốc; item nhiều file
(blocks) giữ cấu trúc con (`page.tsx`, `data.json`, `components/*.tsx`).
Section map từ `type` của registry: `registry:ui`→components, `registry:block`→blocks,
`registry:example`→examples, `registry:hook`→hooks, `registry:lib`→lib,
`registry:internal`→internal, `registry:font`→fonts, `registry:theme`→themes,
`registry:style`→styles.

## Ghi chú tích hợp (đề xuất, chưa làm)

- Dùng Tailwind v4 như herdview: khớp sẵn (registry này sinh cho Tailwind v4).
- Imports: `.tsx` mới nhất import từ gói `.pnpm` gộp (`radix-ui`, `cn` từ shadcn CLI);
  bản cũ dùng `@/components/ui/*`, `@/lib/utils` — cần alias khi nối.
- 110 item có dependencies ngoài: motion, lucide-react, recharts (chart),
  @dnd-kit, @tanstack/react-table, sonner, vaul, zod, cmdk…: xem `dependencies` từng item.
