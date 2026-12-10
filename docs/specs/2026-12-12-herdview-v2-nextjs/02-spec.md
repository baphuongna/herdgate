# 02 — Spec herdview_v2 (mẫu `to-spec`)

## Problem Statement

Herdview là web terminal của herdgate: nó mở pane herdr, chạy agent, xem máy, xem git — trên điện
thoại và trên desktop, qua một listener có mật khẩu. Nó chạy tốt. Nhưng nó được dựng bằng Vite +
React và điều đó đặt ra ba giới hạn đo được:

1. **Catalog TavrixUI không dùng được đầy đủ.** 53/269 item không xem được demo, vì 51 screen
   import `next/navigation` — thứ không tồn tại ngoài Next. `vendor/tavrix/BROKEN.json` ghi đúng
   53 entry. Người dùng mở catalog thấy 53 ô "Live preview unavailable".
2. **Không có route thật.** Điều hướng bằng hash (`#/agents`, `#/machines/<id>`,
   `src/lib/client/route.ts:2`). Không prefetch, không back button đúng nghĩa trên mọi trình duyệt,
   chia sẻ link không ổn định qua các lần render.
3. **Mọi màn đều là client-side.** Kể cả màn chỉ đọc (Machines, Insights, Catalog): toàn bộ JS phải
   xuống máy rồi mới vẽ được một chữ.

Yêu cầu từ chủ dự án: dựng **herdview_v2** trên Next.js — không phải làm herdview trông giống
TavrixUI, mà **dùng chính Next.js** — tận dụng tối đa core FE đang có, phần không tận dụng được
thì viết mới.

## Solution

Một app Next.js 16.4.6 (App Router) mới, **chạy bên trong custom Node server hiện có** thay vì
thay thế nó. Toàn bộ `src/lib` (24 468 dòng, 69 file trong đó là mã thuần không React không DOM)
được bê nguyên. `server/` và `adapter/` (5 633 dòng) giữ nguyên vì chúng không phải thứ Next thay
được — chúng giữ WebSocket `/ws`, cổng xác thực, và spawn tiến trình.

Kết quả người dùng thấy: cùng một herdview, cùng URL, cùng 46 suite trình duyệt, nhưng có route
thật, catalog 269/269 item xem được, và màn chỉ đọc vẽ từ server.

## User Stories

1. Là người dùng herdview trên điện thoại, tôi muốn mở `https://…/agents` bằng một link dán từ chat, để người khác gửi link là vào đúng màn.
2. Là người dùng herdview, tôi muốn bấm back của trình duyệt và quay lại màn trước, để không bị kẹt khi đang trong một pane.
3. Là người dùng herdview, tôi muốn nạp lại trang giữa lúc đang attach một pane và vẫn về đúng pane đó, để không mất việc đang làm.
4. Là người xem catalog, tôi muốn mở bất kỳ item nào trong 269 và thấy nó chạy thật, để chọn được component theo cái mình thấy chứ không theo mô tả.
5. Là người xem catalog, tôi muốn 51 screen có demo chạy được như trên trang TavrixUI, để không phải mở site khác.
6. Là người dùng trên mạng chậm, tôi muốn màn Machines hiện chữ trước khi tải xong JS, để biết máy nào đang lên mà không phải chờ.
7. Là người dùng trên mạng chậm, tôi muốn màn Insights vẽ số liệu từ server, để trang không trắng 3 giây.
8. Là người dùng, tôi muốn mở `/machines/<id>` trực tiếp bằng URL và thấy đúng máy đó, để gửi link cho chính mình.
9. Là người dùng, tôi muốn terminal vẫn dùng được khi mất mạng rồi có lại, như hiện tại, để không mất phiên.
10. Là người dùng đã cài PWA, tôi muốn bản mới tự hiện ra sau khi deploy, để không bị nhìn bản cũ suốt một ngày.
11. Là người dùng, tôi muốn nút cập nhật vẫn còn khi có bản mới, để chủ động nạp lại.
12. Là người dùng tiếng Việt, tôi muốn trang tải từ điển tiếng Việt *song song* với app, để chữ không nhảy từ tiếng Anh sang tiếng Việt trước mắt tôi.
13. Là người dùng, tôi muốn mọi thứ tôi đang dùng hôm nay — pane, agent, git, files, machines, settings, command palette, telex — vẫn y như vậy sau khi đổi framework.
14. Là người dùng, tôi muốn bộ gõ telex hoạt động y như cũ, để không phải học lại cách gõ.
15. Là người dùng, tôi muốn phím tắt và key bar vẫn là những phím đó, để cơ tay không phải học lại.
16. Là người dùng, tôi muốn đăng nhập bằng mật khẩu listener như hiện tại, để không có thêm bước nào.
17. Là người dùng, tôi muốn phiên đăng nhập vẫn hết hạn đúng như hiện tại, để không phải tin vào một cơ chế mới.
18. Là người vận hành, tôi muốn deploy vẫn là một lệnh như hiện tại, để quy trình không đổi.
19. Là người vận hành, tôi muốn rollback về herdview cũ bằng một thao tác, để đổi framework không phải việc một chiều.
20. Là người vận hành, tôi muốn 46 suite trình duyệt vẫn chạy được trên herdview_v2 mà không sửa, để bằng chứng "không mất gì" là bằng chứng máy đo chứ không phải lời tôi.
21. Là người vận hành, tôi muốn `shell.json` và service worker vẫn hoạt động, để offline vẫn chạy.
22. Là người phát triển, tôi muốn sửa một file component và thấy HMR trong dưới một giây, để giữ được tốc độ làm việc hiện tại.
23. Là người phát triển, tôi muốn `tsc --noEmit` sạch, để type vẫn là lưới an toàn.
24. Là người phát triển, tôi muốn import `@tavrix/components/button` vẫn hoạt động, để 82 file hiện có không phải sửa.
25. Là người phát triển, tôi muốn thêm một item vào catalog chỉ bằng cách chạy script, để không phải sửa code.
26. Là người phát triển, tôi muốn chạy cả herdview cũ và v2 cạnh nhau trên hai cổng, để so sánh khi cần.
27. Là người dùng, tôi muốn không thấy màn hình trắng khi JS lỗi, để biết là app hỏng chứ không phải máy hỏng.
28. Là người dùng trên 4G, tôi muốn bundle ban đầu không phình so với hiện tại, để đổi framework không làm chậm app.
29. Là người dùng, tôi muốn terminal giữ nguyên hiệu năng gõ phím như hiện tại, để đổi framework không làm hỏng thứ quan trọng nhất.
30. Là người dùng, tôi muốn theme sáng/tối vẫn đúng như hiện tại, để không phải chỉnh lại.
31. Là người dùng, tôi muốn màn hình hẹp 390px vẫn bố cục đúng như hiện tại, để điện thoại không bị vỡ.
32. Là người dùng, tôi muốn mọi thứ hoạt động khi mất mạng (offline shell) như hiện tại.
33. Là người vận hành, tôi muốn biết chính xác cái gì đã đổi khi deploy, để không đoán.
34. Là người phát triển, tôi muốn core `src/lib` không bị fork, để sửa một chỗ là cả hai bên cùng đúng.
35. Là người phát triển, tôi muốn có một chỗ duy nhất định nghĩa route, để `#/agents` cũ và `/agents` mới không lệch nhau.

## Implementation Decisions

### D-shape: herdview_v2 là app mới trong cùng repo, không phải fork

`herdview_v2/` đứng cạnh `herdview/`. Không sửa `herdview/` trong suốt đợt này; nó là bản đang chạy
và là bản để so sánh. Khi v2 đạt ngang bằng, `herdview/` bị xoá trong một commit riêng.

### D-core: `src/lib` chia ba nhóm, hai nhóm bê nguyên

- **Thuần** (69 file, 12 757 dòng) — copy nguyên xi, không sửa một dòng. Đây là giao thức và state.
- **DOM, không React** (21 file, 6 857 dòng) — copy, giữ nguyên guard `typeof window` đã có.
- **Hook** (11 file, 4 854 dòng) — copy, thêm `"use client"` ở đầu file nơi cần.

Không được fork. Nếu buộc phải sửa một file thuần, sửa ở `herdview/src/lib` và copy lại — hoặc
tốt hơn, chuyển cả hai bên sang một package dùng chung. Quyết định package hay copy ở Q1.

### D-server: custom Node server, Next chạy bên trong

`createBridge()` giữ nguyên. `access.http` hiện đang là `serve(pathname)` cho dist tĩnh
(`server/operator.ts:186`); ở v2 nó là một hàm gọi `nextHandler(req, res)`. `access.upgrade` **không
đổi một dòng** — nó đã kiểm `host`/`url`/`origin`/`secure`/lease và Next không dính vào.

Lý do: WebSocket chưa có API first-class trong Next (RFC `vercel/next.js#95514` còn mở), còn `ws`
hiện tại đã chạy đúng và đã có test.

### D-tailwind: Tailwind 4 qua `@tailwindcss/turbopack`

Đúng cách `vendor/tavrix/next.config.ts:22-28` đang làm: `turbopack.rules["*.css"]` với condition
`not: path: /\.module\.css$/`, loader `@tailwindcss/turbopack`. CSS thường (32 file, 9 734 dòng) đi
qua `layout.tsx` như hiện tại `main.tsx` đang import.

### D-tavrix: codegen thay alias

Một script `prebuild` sinh `.tavrix/<section>/<id>.tsx` — mỗi file chỉ re-export từ `vendor/tavrix/code/`.
Đọc `BROKEN.json` (53 entry) để **không** sinh file cho item hỏng. Thư mục gitignore.
82 file `src/**` giữ nguyên import `@tavrix/components/button`.

Lý do chọn codegen thay `resolveAlias`: alias cần 269 khoá sinh động ở mỗi lần build, trong khi
file thật thì cả `tsc` và Turbopack đều hiểu mà không cần cấu hình.

### D-i18n: `lang-boot` phát như asset tĩnh

`lang-boot.ts` (40 dòng) giữ nguyên logic, phát ra `public/lang-boot.js`, nhúng bằng
`next/script` `strategy="beforeInteractive"`. **Không inline** — CSP `script-src 'self'` ở
`index.html:31-36` chặn inline script, và Gateway đang áp đúng policy đó.

### D-route: một bảng route duy nhất

Route thật: `/`, `/agents`, `/machines`, `/machines/[id]`, `/workbench/[pane]`. Hash cũ (`#/agents`)
được **redirect phía client** sang route thật để link cũ không chết. Một module định nghĩa bảng
route; `parseRoute`/`formatRoute` hiện có (`src/lib/client/route.ts`) trở thành adapter của nó.

### D-rsc: Server Component chỉ cho màn chỉ đọc

Chỉ ba màn đọc từ adapter server-side: Machines, Insights, Catalog. Chúng là Server Component gọi
thẳng `adapter/` — không qua WebSocket, không qua client. Mọi màn có tương tác terminal giữ nguyên
client component. **Không** chuyển Workbench, Terminal, Agents sang RSC: chúng sống bằng WebSocket.

Đây là quyết định lớn nhất về kiến trúc và cũng là chỗ dễ tự lừa mình nhất — xem Q2.

### D-shell: `shell.json` sinh ở `postbuild`

Script đọc `.next/` manifest, ghi `shell.json` cùng shape hiện tại (`{ version, files[] }`), đóng
dấu `/* shell <version> */` vào bản copy của `public/sw.js`. `sw.js` không đổi.

Kèm sửa lỗi đã đo: post `hv-skip-waiting` khi version chạy khác version trên đĩa, thay vì đợi
người dùng bấm nút.

### D-test: suite trình duyệt là seam, không phải unit test

46 suite điều khiển qua HTTP + `data-testid`. Miễn giữ URL và 331 testid, chúng chạy không sửa.
Đây là bằng chứng "không mất gì", và là lý do không viết lại test từ đầu.

## Testing Decisions

**Test tốt là gì:** chỉ đo hành vi ngoài — cái người dùng hoặc trình duyệt quan sát được. Không
assert vào tên module, số lần gọi hàm, hay cấu trúc cây component. Suite hiện có đã đúng hình dạng
này: chúng mở trang thật, bấm, gõ, đọc DOM, chụp ảnh.

**Seam:** một seam duy nhất — **HTTP + DOM của bản build thật**. Đây là seam cao nhất có thể và nó
đã tồn tại (46 suite, `test/ui/manifest.json`). Không thêm seam mới. Test đơn vị chỉ thêm cho
những thứ *mới* sinh ra trong đợt này (codegen `@tavrix`, `shell.json` postbuild, route adapter).

**Module được test:**

| Thứ | Cách test | Prior art |
|---|---|---|
| Toàn bộ hành vi UI | 46 suite hiện có, không sửa | `test/ui/*-firefox.mjs` |
| Codegen `@tavrix` | unit: sinh đủ N file, đúng 269 khoá, bỏ đúng 53 BROKEN | `test/catalog-imports.test.ts` |
| Route adapter (`/agents` ↔ `#/agents`) | unit, bảng route là hàm thuần | `test/**` hiện có cho `route.ts` |
| `shell.json` postbuild | unit: version đổi khi file đổi, danh sách khớp thư mục build | `test/sw.test.ts` |
| Server + WS + auth | giữ nguyên test hiện có | `test/operator.test.ts`, `test/bridge-server.test.ts` |
| `src/lib` bê nguyên | **không viết test mới** — dùng lại test hiện có, chạy trên v2 | 141 file test TS |

**Điều kiện để coi là "không mất gì":** chạy `verify` đầy đủ trên herdview_v2, kết quả phải bằng
hoặc tốt hơn baseline `43/0/0/0/3` tại `2f471ce5`. Không chấp nhận "suite này chưa port" trừ khi
nó đỏ vì lý do đã ghi trong commit.

## Out of Scope

- Sửa `herdview/` bản đang chạy. Nó được đóng băng trong suốt đợt này.
- Đổi giao thức `hv` trên đường dây. Nó là hợp đồng giữa app và adapter; v2 dùng đúng bản hiện tại.
- Đổi `server/` và `adapter/`. Chúng được tái dùng nguyên.
- Thêm dependency mới ngoài `next`. Không state library, không CSS-in-JS, không router thứ ba.
- Theme sáng/tối, bộ gõ telex, key bar: giữ y như hiện tại, không "nhân tiện cải tiến".
- Performance gate INP/heap: chạy để **không thoái hoá**, không đặt mục tiêu mới.
- Cloudflare Tunnel, Zero Trust, chứng chỉ, DNS: không đổi.
- Trang public `herdview.phuongnb.io.vn` vẫn do bản cũ phục vụ cho tới khi v2 được chấp nhận.

## Further Notes

**Rủi ro lớn nhất không phải kỹ thuật mà là thời gian.** `src/components` là 148 file / 23 946 dòng
phải chuyển sang hình dạng Next. Phần lớn là copy + thêm `"use client"`, nhưng 148 file không phải
một buổi. Ước lượng thô: nếu mỗi file trung bình 5 phút đọc-sửa-kiểm thì riêng việc này là ~12 giờ
làm việc tập trung, chưa tính 46 suite và 5 màn RSC.

**Rủi ro thứ hai là `script-src 'self'`.** Next chèn script inline để truyền dữ liệu hydrate. Nếu
policy hiện tại chặn, mọi thứ đỏ ngay ở ticket 01 và phải có nonce hoặc hash trước khi đi tiếp.
Đây là lý do Q3 phải trả lời trước.

**Rủi ro thứ ba là "tận dụng được càng tốt" dễ trượt thành fork.** Nếu bắt đầu sửa `src/lib` cho
vừa Next, hai bản sẽ lệch nhau trong vòng một tuần và không còn cách nào so sánh. Q1 quyết định
điều này.
