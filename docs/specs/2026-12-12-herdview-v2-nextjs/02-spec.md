# 02 — Spec herdview_v2 (mẫu `to-spec`)

## Problem Statement

Herdview là web terminal của herdgate: nó mở pane herdr, chạy agent, xem máy, xem git — trên điện
thoại và trên desktop, qua một listener có mật khẩu. Nó chạy tốt. Nhưng nó được dựng bằng Vite +
React và điều đó đặt ra ba giới hạn đo được:

1. **Catalog TavrixUI không dùng được đầy đủ.** 53/269 item không xem được demo, vì 51 screen
   import `next/navigation` — thứ không tồn tại ngoài Next. `vendor/tavrix/BROKEN.json` ghi đúng
   53 entry.
2. **Không có route thật.** Điều hướng bằng hash (`#/agents`, `#/machines/<id>`,
   `src/lib/client/route.ts:2`). Không prefetch, không back button đúng nghĩa.
3. **Giao diện được dựng nửa vời trên base.** **[Đ]** kit 35 file: 29 file / 2 833 dòng bọc vendor,
   6 file / 350 dòng tự viết; nhưng còn **148 file TSX / 23 946 dòng** và **32 file CSS / 9 257
   dòng** dựng tay, cộng 179 dòng token `--aui-*` sống song song với token Tavrix. Hai bảng màu,
   hai hệ bo góc, hai cách đặt khoảng cách.

Yêu cầu từ chủ dự án (12/12), đã chốt:

- Dựng **herdview_v2** trên Next.js — *dùng chính* Next.js, không phải làm herdview trông giống
  TavrixUI.
- **TavrixUI là base UI chính**, và **UI làm mới hoàn toàn: không mang gì từ UI cũ qua**, build full
  từ base (Q4).
- Core xử lý FE tận dụng được càng tốt; không tận dụng được thì viết mới (Q1 = copy).

## Solution

Một app Next.js 16.4.6 (App Router) mới, **chạy bên trong custom Node server hiện có** thay vì
thay thế nó.

- **Giữ nguyên, không sửa:** `src/lib/**` (101 file, 24 468 dòng — copy sang v2 theo Q1a),
  `server/` + `adapter/` (29 file, 5 633 dòng), `vendor/tavrix/` (537 file, 208 663 dòng + 64 495
  dòng CSS).
- **Vứt và dựng lại:** toàn bộ `src/components/**` (148 file, 23 946 dòng), `kit/` (35 file,
  3 374 dòng), `src/**/*.css` (32 file, 9 257 dòng), và 179 dòng token `--aui-*`.
- **Viết lại:** 45/46 suite trình duyệt, mỗi cái khớp một hành vi cũ theo ma trận
  [`07-behaviour-matrix.md`](07-behaviour-matrix.md).

Kết quả người dùng thấy: cùng một herdview, cùng URL, cùng hành vi, nhưng giao diện dựng hoàn toàn
trên base Tavrix, có route thật, và catalog 269/269 item xem được.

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
13. Là người dùng, tôi muốn mọi thứ tôi đang dùng hôm nay — pane, agent, git, files, machines, settings, command palette, telex — vẫn làm đúng những việc đó sau khi dựng lại giao diện.
14. Là người dùng, tôi muốn bộ gõ telex hoạt động y như cũ, để không phải học lại cách gõ.
15. Là người dùng, tôi muốn phím tắt và key bar vẫn là những phím đó, để cơ tay không phải học lại.
16. Là người dùng, tôi muốn đăng nhập bằng mật khẩu listener như hiện tại, để không có thêm bước nào.
17. Là người dùng, tôi muốn phiên đăng nhập vẫn hết hạn đúng như hiện tại, để không phải tin vào một cơ chế mới.
18. Là người vận hành, tôi muốn deploy vẫn là một lệnh như hiện tại, để quy trình không đổi.
19. Là người vận hành, tôi muốn rollback về herdview cũ bằng một thao tác, để đổi framework không phải việc một chiều.
20. Là người vận hành, tôi muốn mỗi hành vi cũ có một suite mới đo lại đúng hành vi đó, để bằng chứng "không mất gì" là ma trận đo được chứ không phải lời tôi.
21. Là người vận hành, tôi muốn `shell.json` và service worker vẫn hoạt động, để offline vẫn chạy.
22. Là người phát triển, tôi muốn sửa một file component và thấy HMR trong dưới một giây, để giữ được tốc độ làm việc hiện tại.
23. Là người phát triển, tôi muốn `tsc --noEmit` sạch, để type vẫn là lưới an toàn.
24. Là người phát triển, tôi muốn import `@tavrix/components/button` hoạt động, để dùng base không phải nghĩ.
25. Là người phát triển, tôi muốn thêm một item vào catalog chỉ bằng cách chạy script, để không phải sửa code.
26. Là người phát triển, tôi muốn chạy cả herdview cũ và v2 cạnh nhau trên hai cổng, để so sánh khi cần.
27. Là người dùng, tôi muốn không thấy màn hình trắng khi JS lỗi, để biết là app hỏng chứ không phải máy hỏng.
28. Là người dùng trên 4G, tôi muốn bundle ban đầu không phình so với hiện tại, để đổi framework không làm chậm app.
29. Là người dùng, tôi muốn terminal giữ nguyên hiệu năng gõ phím như hiện tại, để đổi framework không làm hỏng thứ quan trọng nhất.
30. Là người dùng, tôi muốn theme sáng/tối vẫn đúng, để không phải chỉnh lại.
31. Là người dùng, tôi muốn màn hình hẹp 390px vẫn bố cục đúng, để điện thoại không bị vỡ.
32. Là người dùng, tôi muốn mọi thứ hoạt động khi mất mạng (offline shell) như hiện tại.
33. Là người vận hành, tôi muốn biết chính xác cái gì đã đổi khi deploy, để không đoán.
34. Là người phát triển, tôi muốn core `src/lib` không bị fork lâu dài, để sửa một chỗ là đúng.
35. Là người phát triển, tôi muốn có một chỗ duy nhất định nghĩa route, để `#/agents` cũ và `/agents` mới không lệch nhau.
36. Là người dựng UI, tôi muốn mọi màu/bo góc/bóng/khoảng cách đến từ một bảng token duy nhất, để không phải đoán "cái này lấy ở đâu".
37. Là người dựng UI, tôi muốn tra `design-system` 10 trang của base trước khi tự quyết một chi tiết, để giao diện không lệch khỏi hệ.
38. Là người review, tôi muốn thấy được một màn dùng base nào (component nào, token nào), để bắt được chỗ tự chế.
39. Là người dùng, tôi muốn bấm vào ảnh chụp màn hình trong tài liệu và thấy đúng cái tôi đang thấy, để tài liệu không nói dối.

## Implementation Decisions

### D-shape: herdview_v2 là app mới trong cùng repo

`herdview_v2/` đứng cạnh `herdview/`. Không sửa `herdview/` trong suốt đợt này; nó là bản đang chạy
và là bản để so sánh trên cổng riêng. Khi v2 ngang bằng, `herdview/` bị xoá trong một commit riêng.

### D-core (Q1a = copy): `src/lib` copy sang, UI vứt hết

- Copy **chỉ** `src/lib/**` (101 file, 24 468 dòng): 69 file thuần bê nguyên, 21 file DOM bê
  nguyên, 11 file hook thêm `"use client"`.
- **Không** copy `src/components/**`, `src/components/kit/**`, `src/**/*.css`, `App.tsx`,
  `main.tsx`, `index.html`. Chúng chết theo Q4.
- Nợ kỹ thuật ghi rõ: hai bản `src/lib` sẽ lệch nhau từ commit đầu tiên. Khi v2 ngang bằng thì tách
  package một lần. Không sửa `src/lib` ở v2 nếu bản cũ cũng cần sửa — sửa cả hai hoặc không sửa.

### D-base (Q4): TavrixUI là base, ba tầng, không ngoại lệ

- **T1 token** — dùng thẳng tên token Tavrix (`--shell`, `--canvas`, `--surface`, `--raised`,
  `--stage`, `--line`, `--ink`, `--muted`, `--accent`, `--accent-ink`, `--primary`). Không có bảng
  `--aui-*` nào trong v2. Không có mã màu literal trong CSS của app.
- **T2 component** — mọi thứ trình bày đến từ `@tavrix/components/*`, `blocks/*`, `motion/*`. Kit
  mới chỉ chứa thứ base **không** có: adapter dữ liệu và quy ước herdview.
- **T3 screen** — screen của vendor là **mẫu bố cục**, không import vào route. Mượn khối, dựng lại
  bằng T2 + dữ liệu thật từ `adapter/`.
- **Ratchet** — `design-system` 10 trang (colors, typography, spacing, radius, shadows, focus,
  iconography, layers, motion, design-system) là nguồn duy nhất trả lời "theo hệ thì phải thế nào".
  Không có trong vendor hiện tại → phải fetch cùng lúc với code khi dựng ticket 03.

### D-server: custom Node server, Next chạy bên trong

`createBridge()` giữ nguyên. `access.http` hiện là `serve(pathname)` cho dist tĩnh
(`server/operator.ts:186`); ở v2 nó gọi `nextHandler(req, res)`. `access.upgrade` **không đổi một
dòng** — nó đã kiểm `host`/`url`/`origin`/`secure`/lease và Next không dính vào.

Lý do: WebSocket chưa có API first-class trong Next (RFC `vercel/next.js#95514` còn mở), còn `ws`
hiện tại đã chạy đúng và đã có test.

### D-tailwind: Tailwind 4 qua `@tailwindcss/turbopack`

Đúng cách `vendor/tavrix/next.config.ts:22-28` đang làm. Không dùng PostCSS plugin.

### D-tavrix: codegen thay alias

Script `prebuild` sinh `.tavrix/<section>/<id>.tsx` (re-export từ `vendor/tavrix/code/`), thư mục
gitignore. Đọc `BROKEN.json` để không sinh file cho item hỏng. `import … from "@tavrix/…"` giữ
nguyên hình dạng.

### D-i18n: `lang-boot` phát như asset tĩnh

`lang-boot.ts` (40 dòng) giữ nguyên logic, phát ra `public/lang-boot.js`, nhúng bằng `next/script`
`strategy="beforeInteractive"`. **Không inline** — CSP `script-src 'self'` (`index.html:31-36`)
chặn inline script, Gateway đang áp đúng policy đó.

Chữ: giữ 2 112 key của `i18n.ts` + `i18n.vi.ts` làm **mặc định**; UI mới đọc key cũ khi nghĩa không
đổi, thêm key mới khi cần, xoá key chết sau khi màn tương ứng dựng xong. Không viết lại bản dịch
tiếng Việt từ đầu.

### D-route: một bảng route duy nhất

Route thật: `/`, `/agents`, `/machines`, `/machines/[id]`, `/workbench/[pane]`. Hash cũ
(`#/agents`) **redirect phía client** sang route thật để link cũ không chết. Một module định nghĩa
bảng route; `parseRoute`/`formatRoute` hiện có (`src/lib/client/route.ts`) thành adapter của nó.

### D-rsc (Q2b): server vẽ khung, client lo dữ liệu sống

Chỉ ba màn: Machines, Insights, Catalog. Server Component render layout + skeleton từ adapter
server-side; **một** đường dữ liệu sống vẫn là client qua WebSocket. Terminal, Agents, Workbench
giữ nguyên client — chúng sống bằng WebSocket, chuyển sang RSC là tự bắn chân.

Nếu đo được rằng khung RSC không nhanh hơn (ticket 09 yêu cầu số), **bỏ RSC** và ghi lại.

### D-shell: `shell.json` sinh ở `postbuild`

Script đọc manifest của Next, ghi `shell.json` cùng shape hiện tại (`{ version, files[] }`), đóng
dấu `/* shell <version> */` vào bản copy `public/sw.js`. `sw.js` không đổi. Kèm sửa lỗi đã đo
10/12: post `hv-skip-waiting` khi version chạy khác version trên đĩa, thay vì đợi người dùng bấm nút.

### D-test (thay D11): ma trận hành vi, không phải "suite chạy không sửa"

Q4 làm mất khả năng giữ 46 suite nguyên. Thay bằng [`07-behaviour-matrix.md`](07-behaviour-matrix.md):
45 suite dựng lại, mỗi cái khớp **cùng một hành vi** đã đo trước đó; 1 suite (`s0-quick-wins`) bỏ
kèm lý do. Ma trận là danh sách nghiệm thu; một dòng chỉ được `ok` khi có ảnh chụp + lệnh chạy lại.

## Testing Decisions

**Test tốt là gì:** chỉ đo hành vi ngoài — cái người dùng hoặc trình duyệt quan sát được. Không
assert vào tên module, số lần gọi hàm, hay cấu trúc cây component. Suite hiện có đã đúng hình dạng
này: mở trang thật, bấm, gõ, đọc DOM, chụp ảnh.

**Seam:** một seam duy nhất — **HTTP + DOM của bản build thật**. Seam này đã tồn tại và được giữ
nguyên hình dạng; cái đổi là **nội dung** của 45 suite, không phải seam.

**Đơn vị chỉ thêm cho thứ *mới* sinh ra trong đợt này:** codegen `@tavrix`, `shell.json` postbuild,
route adapter. Không viết unit test mới cho `src/lib` — nó đã có 141 file test và code không đổi.

| Thứ | Cách test | Prior art |
|---|---|---|
| 45 hành vi UI | suite mới, theo ma trận §07 | `test/ui/*-firefox.mjs` |
| Codegen `@tavrix` | unit: đủ 269 khoá, bỏ đúng 53 BROKEN | `test/catalog-imports.test.ts` |
| Route adapter | unit, bảng route là hàm thuần, hai chiều | test hiện có cho `route.ts` |
| `shell.json` postbuild | unit: version đổi khi và chỉ khi file đổi | `test/sw.test.ts` |
| Server + WS + auth | giữ nguyên test hiện có | `test/operator.test.ts`, `test/bridge-server.test.ts` |
| `src/lib` | **không viết mới** — chạy 141 test hiện có trên bản copy | 141 file test TS |

**Điều kiện "không mất gì":** 45/45 dòng ma trận ở trạng thái `ok` hoặc `bỏ: <lý do cụ thể>`, cộng
kết quả `verify` bằng hoặc tốt hơn baseline `43/0/0/0/3` tại `2f471ce5`.

## Out of Scope

- Sửa `herdview/` bản đang chạy. Nó được đóng băng suốt đợt này.
- Đổi giao thức `hv` trên đường dây. Nó là hợp đồng giữa app và adapter; v2 dùng đúng bản hiện tại.
- Đổi `server/` và `adapter/`. Tái dùng nguyên.
- Giữ bất kỳ component, CSS, hay token nào của UI cũ. Q4 chốt: không mang gì qua.
- Thêm dependency ngoài `next` (+ `@tailwindcss/turbopack`). Không state library, không CSS-in-JS,
  không router thứ ba.
- Bộ gõ telex và key bar: **logic** giữ nguyên (`src/lib`), phần hiển thị dựng lại.
- Performance gate INP/heap: chạy để **không thoái hoá**, không đặt mục tiêu mới.
- Cloudflare Tunnel, Zero Trust, chứng chỉ, DNS: không đổi.
- Trang public `herdview.phuongnb.io.vn` vẫn do bản cũ phục vụ cho tới khi v2 được chấp nhận.
- Bản dịch tiếng Việt: **không** viết lại từ đầu. 2 112 key được giữ.

## Further Notes

**Rủi ro lớn nhất là bằng chứng, không phải code.** Vứt 33 203 dòng UI và dựng lại nghĩa là không có
gì bảo đảm màn mới làm đủ việc màn cũ làm. Ma trận §07 là hàng rào duy nhất, và nó phải lập trước
khi dựng màn đầu tiên — không phải sau.

**Rủi ro thứ hai là `script-src 'self'`.** Next chèn script inline để truyền payload hydrate. Nếu
policy hiện tại chặn, mọi thứ đỏ ngay ở ticket 01. Ticket 01 trả lời câu đó trước mọi thứ khác.

**Rủi ro thứ ba là `src/lib` lệch bản.** Q1a là copy, nên từ commit đầu tiên đã có hai bản. Không
có cơ chế nào bắt lệch. Ghi nhận và trả nợ một lần khi v2 ngang bằng.

**Rủi ro thứ tư là theme sáng.** **[Đ]** Tavrix có 11 token `.light`, nhưng đó là token của trang
catalog, chưa ai kiểm 163 component dưới theme sáng. Ticket 03 phải nói thật, không được lặng lẽ bỏ
theme sáng.
