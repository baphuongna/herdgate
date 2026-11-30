# React Bits (vendored)

- Nguồn: https://reactbits.dev → repo https://github.com/DavidHDev/react-bits (GitHub API ghi license NOASSERTION vì license custom).
- Ghim commit: `8252a56864a29d98e990b88e7c45bb0ddb81a124` (main, 2026-11-28, "remove message"). Thời điểm lấy: 2026-11-30T06:56:53.907Z.
- Cách lấy: `node herdview/vendor/tools/fetch-reactbits.mjs` — `git clone --depth 1`
  (User-Agent `herdview-vendor-check (+https://github.com/bom0792/herdgate)`) vào `/home/bom/.cache/herdview-vendor/react-bits/repo`, ghim SHA, copy byte-for-byte từng thư mục component
  của 4 variant; metadata (description, docsUrl, category, tags) parse từ
  `src/constants/Information.js`; dependencies suy ra từ import của file chính.
- License: "MIT + Commons Clause License Condition v1.0" (Copyright 2026 David Haz) — nguyên văn
  trong LICENSE.txt. Commons Clause: được dùng trong app/website/sản phẩm (kể cả thương mại),
  KHÔNG được bán/sub-license/redistribute chính các component (đơn lẻ, bundle, hay port).
  Người dùng dùng cá nhân — phù hợp điều khoản.

## Số liệu

- 221 component × 4 variant = 884 item, 1298 file vendored:
  - `ts-tw`: 221 component — TypeScript + Tailwind (repo: src/ts-tailwind)
  - `ts-css`: 221 component — TypeScript + CSS riêng (repo: src/ts-default)
  - `js-tw`: 221 component — JavaScript + Tailwind (repo: src/tailwind)
  - `js-css`: 221 component — JavaScript + CSS riêng (repo: src/content)
- Metadata đầy đủ cho 221 component (Information.js); 1 lệch tên thư mục
  (AsciiText/ASCIIText) đã đối chiếu không phân biệt hoa thường.

## Bố cục

`code/<variant>/<slug>/<file-gốc>` — slug theo docsUrl của React Bits
(ví dụ `code/ts-tw/animated-content/AnimatedContent.tsx`);
variant ts-css/js-css kèm file `.css` gốc (ghi cả vào `stylePath`).

## Ghi chú tích hợp (đề xuất, chưa làm)

- Dependencies hay gặp: `motion` (framer-motion), `three`, `@react-three/fiber`,
  `@react-three/drei`, `gsap`, `letter-composing`…: xem `dependencies` từng item
  (parse từ import — đã bỏ react/react-dom).
- 3D/shader component import `three` — cẩn thận bundle size khi nối.
- Không copy `sounds/`, `tools/`, asset demo của repo (ngoài phạm vi component code).
