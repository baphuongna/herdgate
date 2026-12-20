# libraries.dev — thư mục liên kết, không có gì để vendor

- Nguồn: https://libraries.dev (title: "Libraries.dev: Libraries and models for next-gen UI").
  Repo site: https://github.com/Jakubantalik/Libraries.dev (MIT) — site tĩnh do Jakub Antalik.
- Thời điểm kiểm: 2026-11-30T07:01:06.280Z (script `node herdview/vendor/tools/fetch-libraries-dev.mjs`,
  User-Agent `herdview-vendor-check (+https://github.com/bom0792/herdgate)`).

## Vì sao không vendor

Đây là **thư mục/showcase**, không phải thư viện component:

- Trang chủ HTTP 200 (132646 bytes): giới thiệu các "library" là
  micro-package phân phối qua **npm** — ví dụ trang /beam ghi `npm install border-beam`
  (React/SwiftUI/React Native), không có source code component nào đăng trực tiếp trên site.
- `https://libraries.dev/index.json` → HTTP 404 (không có JSON danh mục công khai).
- `https://libraries.dev/sitemap.xml` → HTTP 200, 22 URL — đều là trang
  giới thiệu/docs của từng library, không phải trang component.

Theo brief (#7): "Là thư mục liên kết, không phải component → không có gì để vendor".
Việc cài package (`npm install border-beam`…) là bước tích hợp app, không thuộc vendoring
(brief cũng cấm `npm install`). Nếu sau này muốn vendor source các package này, lấy tarball
từ registry npm công khai (`https://registry.npmjs.org/<package>`) — ngoài phạm vi hiện tại.

## Danh mục công khai (text, trích từ trang chủ + sitemap)

22 URL trong sitemap; các trang library:

- https://libraries.dev/beam
- https://libraries.dev/orbs
- https://libraries.dev/gooey
- https://libraries.dev/voice
- https://libraries.dev/voice-ring
- https://libraries.dev/waves
- https://libraries.dev/bots
- https://libraries.dev/metal
- https://libraries.dev/image
- https://libraries.dev/magnetic
- https://libraries.dev/voice-position
- https://libraries.dev/mood-recognition
- https://libraries.dev/skill

Tên hiển thị trên trang chủ (12 library):

- Border beam
- Thinking orbs
- Gooey
- Voice
- Voice ring
- Distortion waves
- Magnetic UI
- Voice position
- Mood recognition
- Bot avatars
- Liquid Metal
- Image generation

Site còn có "Skill" (dạy agent về các library), "Studio" và gói trả phí "Pro" (`/pro`) —
sản phẩm dịch vụ, không phải component code.
