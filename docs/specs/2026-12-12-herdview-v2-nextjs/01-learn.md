# 01 — Đo herdview hiện tại trước khi dựng herdview_v2 trên Next.js (12/12/2026)

Mục đích: trả lời một câu duy nhất — **viết lại herdview trên Next.js thì bao nhiêu phần là bê nguyên,
bao nhiêu phải viết lại, và cái gì không được mất**. Không có câu trả lời nào ở đây là ước lượng:
mỗi con số đến từ một lệnh đã chạy trên checkout `5c9e97897a31`. Câu hỏi "có nên làm không" không
nằm trong file này; nó nằm ở `03-decisions.md`.

## 0. Ký hiệu và phương pháp

| Ký hiệu | Nghĩa |
|---|---|
| **[Đ]** | Số liệu do lệnh in ra trên checkout này, chạy lại được bằng lệnh ghi bên cạnh |
| **[Đọc]** | Tôi đọc đoạn nguồn được dẫn (`file:dòng`) |
| **[T]** | Đề xuất — chưa chạy |
| **[Chưa]** | Chưa kiểm, nêu rõ cách kiểm |

Mọi số đo dưới `herdview/` tại `5c9e97897a31b0200a524b2f84ac334ae73a6204`.

## 1. Quy mô

**[Đ]** `find … | wc -l` + `xargs wc -l`:

| Khu vực | File | Dòng | Ghi chú |
|---|---|---|---|
| `src/**` TS+TSX | 290 | 53 385 | trong đó |
| ├ `src/components/**/*.tsx` | 148 | 23 946 | toàn bộ là view/UI |
| ├ `src/lib/**/*.ts` | 101 | 24 468 | client core + protocol |
| └ phần còn lại (`App.tsx` 846, `main.tsx` 44, …) | 41 | 4 971 | shell + entry |
| `server/` + `adapter/` | 29 | 5 633 | Node thuần, không React |
| CSS (`src/**/*.css`) | 32 | 9 734 | Tailwind 4 + CSS thường |
| Test TS (`test/**/*.test.ts`) | 141 | — | `node --test` |
| Suite trình duyệt (`test/ui/*-firefox.mjs`) | 46 | — | trong `manifest.json` (15 647 B, `v:1`) |

Tổng bề mặt phải có sau khi port: **≈ 63 000 dòng TS/CSS + 5 633 dòng server**.

## 2. Thứ tận dụng được nguyên — không sửa một dòng

Đây là điểm quan trọng nhất của đợt này: **`src/lib` phần lớn là mã thuần**, không biết React,
không biết DOM. Port sang Next là **copy file**, không phải viết lại.

**[Đ]** phân loại 101 file trong `src/lib/**/*.ts` theo hai grep (`from 'react'`, và
`\b(document|window|localStorage|indexedDB|navigator)\b`):

| Loại | File | Dòng | Việc phải làm khi sang Next |
|---|---|---|---|
| Thuần (0 React, 0 DOM) | 69 | **12 757** | copy nguyên, `git mv` không sửa |
| DOM nhưng 0 React | 21 | 6 857 | copy, thay điểm chạm `window` bằng guard (`typeof window`) như hiện tại |
| Có React (hook) | 11 | 4 854 | đọc từng cái: hook vẫn chạy trong App Router nếu đánh dấu `"use client"` |

69 file thuần đó gồm đúng những thứ đắt nhất nếu phải viết lại: `session.ts` (1 360 dòng, state
machine của phiên), toàn bộ `src/lib/protocol/**` (`hv.ts` 473, `subagents.ts` 986, `release.ts` 517,
`git.ts` 488, `milestones.ts` 572, `series.ts` 405), `keys.ts`, `telex.ts` (bộ gõ tiếng Việt),
`local-echo.ts`, `input-queue.ts`, `explorer-model.ts` (509), `machines.ts` (573), `insights-*`.

Nói cách khác: **phần khó nhất của herdview — giao thức và state — không bị đụng tới.**

## 3. Thứ không tận dụng được

**[Đ]** `server/` + `adapter/` 29 file / 5 633 dòng. Đọc `server/main.ts:2` — *"Herdview's local bridge:
the adapter core behind a WebSocket at `/ws` and the built app beside it"*. Đây là một HTTP server
tự viết, không phải một thư viện React. Next.js **không thay thế** nó:

- `server/bridge.ts` giữ WebSocket `/ws` sống lâu, heartbeat, revoke lease.
- `server/operator.ts` là cổng xác thực: `POST /__operator/login`, `GET /__operator/session`,
  cookie `__Host-herdview_operator`, rate-limit, `serve(pathname)` cho dist tĩnh.
- Upgrade được kiểm rất chặt (**[Đọc]** `server/operator.ts:190-196`): `host` phải khớp,
  `req.url` phải đúng `/ws`, `origin` phải khớp, `secure(req)` phải đúng, rồi mới tới lease.
- `adapter/tui-terminal.ts`, `herdr-machines.ts`, `git-run.ts`, `subagents.ts` **spawn tiến trình con**.

Quyết định kéo theo: herdview_v2 **vẫn phải có một custom Node server**, và Next.js chạy *bên trong*
nó. Việc này Next hỗ trợ chính thức ([docs: custom server](https://nextjs.org/docs/pages/guides/custom-server));
WebSocket thì chưa có API first-class (RFC còn ở dạng thảo luận —
`vercel/next.js#95514`), nhưng custom server thì có sẵn `req.socket`/`upgrade`.

Tin tốt: `createBridge()` đã có sẵn hai móc `access.http(req,res,serve)` và
`access.upgrade(req)` (**[Đọc]** `server/operator.ts:186-196`). Nghĩa là chỗ nối Next vào bridge
là **một hàm `access.http` khác** — không phải xâu lại bridge.

## 4. Sáu plugin Vite phải viết lại

**[Đ]** `vite.config.ts` chuỗi plugin: `react()`, `tailwindcss()`, `catalogIndexPlugin(...)`,
`tavrixDocsPlugin(...)`, `vendorHoistedStylePlugin`, `langBootPlugin()`, `shellPlugin()`.

Từng cái và số phận dưới Next:

| Plugin | Làm gì | Dưới Next |
|---|---|---|
| `react()` | JSX + Fast Refresh | Next có sẵn |
| `tailwindcss()` | Tailwind 4 qua Vite | `@tailwindcss/turbopack` (đúng cách TavrixUI đang làm, **[Đọc]** `next.config.ts:22-28`) |
| `vendorHoistedStylePlugin` | map URL `/vendor/...` để catalog import được `react` từ đó | **bỏ** — Next tự resolve |
| `catalogIndexPlugin` | dựng catalog index từ `vendor/` | viết lại thành script codegen (mục 5) |
| `tavrixDocsPlugin` | tách `docs.json` (1 489 901 B) thành 269 asset | viết lại thành route/static emitter |
| `langBootPlugin` | trỏ `index.html` vào chunk `lang-boot` đã hash | **bỏ entry thứ hai**, xem mục 6 |
| `shellPlugin` | hash tên asset, ghi `shell.json`, đóng dấu version vào `sw.js` | viết lại thành `postbuild` (mục 7) |

## 5. `@tavrix/*` — 82 file, chặn lớn nhất

**[Đ]** `grep -rl "@tavrix/" src | wc -l` → **82**. Đây là alias ảo do `catalogIndexPlugin` sinh ra;
TypeScript nhìn thấy nó qua `paths`, Turbopack thì không.

Ba cách, chọn một ở `03-decisions.md`:
1. `turbopack.resolveAlias` sinh từ script — nhưng alias theo **269 khoá động**, không phải danh sách tĩnh.
2. Codegen ra file thật: `.tavrix/<section>/<id>.tsx` chỉ chứa `export * from "../../vendor/tavrix/code/…"`,
   thư mục gitignore. TS và Turbopack đều hiểu, không cần cấu hình gì thêm.
3. Đổi 82 file sang import tương đối — dài, và vỡ mỗi lần vendor đổi.

Đề xuất (2): một lần chạy trước `next build`, tái dùng chính logic `scripts/catalog-vite.ts:119-135`
đọc `BROKEN.json` (53 entry).

## 6. Entry, i18n boot, và cái CSP chặn

**[Đọc]** `index.html:31-36`: *"Nothing runs inline here: the Gateway and the operator build both serve
this document under `script-src 'self'`, which blocks inline script"*. Đây là ràng buộc thật, không
phải sở thích.

`lang-boot.ts` (40 dòng) tồn tại vì một lý do rất cụ thể (**[Đọc]** đầu file): trang quyết định
ngôn ngữ *trước khi* entry chạy, để bản tiếng Việt tải từ điển **song song** với entry thay vì sau.
Next không có entry thứ hai để chèn trước.

Phương án: giữ `lang-boot` nhưng phát nó như **asset tĩnh** (`public/lang-boot.js`), nhúng bằng
`<script type="module" src="/lang-boot.js">` qua `next/script` với `strategy="beforeInteractive"`.
Vẫn là `'self'`, không inline, giữ nguyên hành vi và giữ `src/lib/i18n.ts` không đổi.

## 7. App shell + service worker — thứ vừa làm bạn thấy "không đổi gì"

**[Đọc]** `vite.config.ts:126` `shellPlugin()` sinh `shell.json` = `{ version, files[] }` với tên asset
đã hash, rồi đóng dấu `/* shell <version> */` vào bản copy của `public/sw.js`. SW (189 dòng) precache
theo danh sách đó lúc `install`.

Next không phát manifest kiểu này. Nhưng **ý tưởng thì port được**, và nên port: một script
`postbuild` đọc `.next/build-manifest.json` + danh sách chunk tĩnh, ghi `shell.json` cùng shape,
đóng dấu version vào `sw.js`. Không đổi `sw.js` một dòng nào.

Nhân đây sửa luôn lỗi đã đo hôm 10/12: worker mới nằm ở `waiting` cho tới khi trang post
`hv-skip-waiting`, mà việc đó chỉ xảy ra khi người dùng bấm nút cập nhật
(`BackLayers.tsx:92` `reloadForUpdate()`). Đó là lý do deploy 17:47 không hiện ra.

## 8. Bộ test — tài sản lớn nhất, và nó đã đúng hình dạng cho Next

**[Đ]** 46 suite trình duyệt trong `test/ui/manifest.json`; 284 `data-testid` khác nhau được suite
dùng, 331 khai trong `src`. Harness `test/ui/firefox.mjs` 290 dòng + `presets.ts` 21.

Điểm quyết định: suite **điều khiển qua HTTP + testid**, không import module nội bộ. Nghĩa là
miễn herdview_v2 phục vụ **cùng URL và cùng testid**, 46 suite đó chạy được **không sửa**. Đây là
seam để port: không phải unit test, mà là 46 suite đã đo hành vi thật.

Yêu cầu kèm theo: giữ nguyên 331 `data-testid`, hoặc sửa cả hai phía trong cùng một commit.

`scripts/verify.mjs` (đọc `manifest.json`, `builds: { web, kit }`) chỉ cần thêm một build thứ ba.

## 9. Hạ tầng build/deploy hiện tại

**[Đ]** `package.json` gốc `@bom0792/herdgate` 0.16.11, `engines.node >= 22.20.0`,
`build:view` = `npm --prefix herdview run build` rồi `tsc -p tsconfig.view.json`.

`herdview/dist` = **8,6 MB**, gồm `index.html`, `assets/`, `shell.json`, `sw.js`, `offline.html`,
`manifest.webmanifest`, icon. `server/static.ts` (121 dòng) phục vụ nó với cache phân tầng:
`.html` → `no-cache`; asset đã hash (`VITE_HASHED`) → `immutable` 1 năm; còn lại 3600 s.

Next phát ra `.next/` + `public/` chứ không phải một `dist/` phẳng. Quyết định ở `03-decisions.md`:
hoặc `output: "standalone"` (một thư mục tự chứa), hoặc giữ custom server và trỏ Next vào `.next`.

## 10. Phiên bản phải khớp

**[Đ]** herdview: `vite ^8.4.0`, `react ^19.3.1`, `typescript ^7.0.2`, `tailwindcss ^4.3.5`, `@xterm/xterm 6.0.0`, `lucide-react ^1.84.0`, `ws ^8.23.1`. Không có `next`.

**[Đ]** TavrixUI (bản vendor đang ghim, `7a8b511`): `next 16.4.6`, `react 19.3.0`, `next.config.ts`
dùng `cacheComponents: true`, `partialPrefetching: true`, `turbopack.rules` cho CSS.

→ herdview_v2 nên lấy **đúng next 16.4.6 + react 19.3** (thấp hơn hiện tại 0.0.1 patch, không đáng kể,
và khớp chính xác thứ vendor được đọc bằng). Không nâng React lên 19.3.1 trong cùng đợt.

## 11. Cái được thêm, không chỉ là "đổi framework"

Khi herdview **là** Next:

- 51 screen trong `vendor/tavrix/code/screens/` import `next/navigation` **chạy được thật** — hết
  `BROKEN.json`, hết "Live preview unavailable" cho 53 item. Catalog thành 269/269.
- Route thật `/agents`, `/machines/<id>` thay cho hash `#/agents` — back button, deep link, prefetch.
- Server Component cho các màn chỉ đọc (Machines, Insights, Catalog) — bớt JS gửi xuống.

## 12. Chưa kiểm

| Việc | Cách kiểm |
|---|---|
| `next start` dưới systemd tốn bao nhiêu RAM so với server tĩnh hiện tại | dựng khung ở ticket 01, đo `PSS` bằng `test/perf/heap.mjs` sẵn có |
| Turbopack build 290 file TSX mất bao lâu (Vite hiện tại?) | đo `time npm run build` cả hai bên |
| Dev ergonomics: HMR của Turbopack với 82 file `@tavrix` qua codegen | ticket 01 chạy `next dev`, sửa 1 file, xem HMR |
| `sw.js` precache có còn đúng với chunk naming của Next | ticket 11, kiểm bằng `shell.json` vs `dist` thật |
| CSP `script-src 'self'` có chặn gì của Next runtime không (Next chèn script inline để hydrate) | **quan trọng**: phải thử trước khi cam kết — xem `03-decisions.md` Q3 |
