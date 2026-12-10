# 03 — Sổ quyết định (D1–D12) và ba câu chặn đường

Mỗi quyết định có bằng chứng ở cột cuối. Câu nào chưa có bằng chứng thì ghi `[Chưa]` và nêu cách đo.

## Đã quyết

| # | Quyết định | Lý do / bằng chứng |
|---|---|---|
| **D1** | herdview_v2 là **app mới** `herdview_v2/` trong cùng repo, không fork `herdview/` | `herdview/` đang phục vụ public; sửa tại chỗ là deploy rủi ro. Hai thư mục cho phép chạy song song hai cổng để so. Đổi lại: repo nặng thêm ~63 000 dòng trong thời gian chuyển |
| **D2** | `src/lib` **bê nguyên** theo ba nhóm (thuần 69 file / DOM 21 / hook 11); không sửa logic. **Chỉ `src/lib` sống — 148 file TSX, 35 file kit, 32 file CSS chết theo Q4** | **[Đ]** 12 757 dòng thuần 0 React 0 DOM. Đây là tài sản lớn nhất; viết lại là tự phá |
| **D3** | Giữ **custom Node server**, Next chạy bên trong qua `access.http`; `access.upgrade` không đổi | **[Đọc]** `server/operator.ts:186-196` đã có hai móc `access.http`/`access.upgrade`. WebSocket chưa có API first-class trong Next (RFC `vercel/next.js#95514`) |
| **D4** | `server/` + `adapter/` (5 633 dòng) giữ nguyên, không port | **[Đọc]** `server/main.ts:2`: bridge = WS `/ws` + app tĩnh. `adapter/*` spawn tiến trình con. Next không thay được, và chúng đã có test |
| **D5** | Tailwind 4 qua `@tailwindcss/turbopack`, không qua PostCSS plugin | **[Đọc]** `vendor/tavrix/next.config.ts:22-28` làm đúng vậy và chạy được với Next 16.4.6 |
| **D6** | `@tavrix/*` giải bằng **codegen** `.tavrix/<section>/<id>.tsx`, không `resolveAlias` | **[Đ]** 82 file import alias, 269 khoá sinh động. Codegen cho `tsc` + Turbopack cùng hiểu, không cấu hình thêm |
| **D13** | **TavrixUI là base UI chính**, chia ba tầng T1 token / T2 component / T3 screen, cộng `design-system` 10 trang làm chuẩn tra cứu | **[Đ]** `vendor/tavrix/` 537 file 208 663 dòng; kit 29/35 file đã bọc vendor = 86 % dòng. Chặn hiện tại chỉ là 53 item hỏng vì thiếu `next/navigation` |
| **D14** | **Không import screen Tavrix vào route của herdview** — chỉ mượn bố cục, dựng lại bằng kit | Screen của vendor giả định dữ liệu demo của nó; herdview có dữ liệu thật từ `adapter/`. Bọc screen nguyên xi là bọc cả dữ liệu giả |
| **D15** | **Không có bảng `--aui-*` trong v2.** Dùng thẳng tên token Tavrix (`--shell`, `--canvas`, `--surface`, `--raised`, `--stage`, `--line`, `--ink`, `--muted`, `--accent`, `--accent-ink`, `--primary`); không mã màu literal trong CSS app | Q4 chốt "làm mới hoàn toàn": 179 dòng token cũ và 9 257 dòng CSS đi theo UI cũ. Một bảng token duy nhất, không còn hai |
| **D16** | Kit mới **viết từ đầu** trên base Tavrix; **không port** 35 file kit cũ | Q4. Kit cũ là 3 374 dòng gắn với CSS cũ; kit mới chỉ chứa thứ base không có: adapter dữ liệu + quy ước herdview |
| **D7** | `lang-boot` phát ra `public/lang-boot.js`, nhúng `beforeInteractive`; **không inline** | **[Đọc]** `index.html:31-36`: CSP `script-src 'self'` chặn inline. Giữ nguyên hành vi "xin từ điển song song với entry" |
| **D8** | Route thật (`/agents`, `/machines/[id]`) + redirect hash cũ phía client | Yêu cầu user story 1, 2, 8. `src/lib/client/route.ts` thành adapter |
| **D9** | RSC **chỉ** cho Machines, Insights, Catalog; terminal/agents/workbench giữ client | Ba màn đó đọc từ adapter server-side, không cần WebSocket. Chuyển terminal sang RSC là tự bắn chân |
| **D10** | `shell.json` + dấu version `sw.js` sinh ở `postbuild` từ manifest của Next; `sw.js` không đổi | Giữ offline và giữ cơ chế cập nhật đã đo hôm 10/12 |
| **D11** | ~~46 suite trình duyệt chạy không sửa~~ **BỊ THAY bởi Q4** → ma trận hành vi: 45 suite dựng lại, mỗi cái khớp một hành vi cũ; 1 bỏ kèm lý do | **[Đ]** 284 `data-testid` + suite bám cả chữ, nên UI mới không thể giữ suite nguyên. Xem `07-behaviour-matrix.md` |
| **D12** | Ghim `next 16.4.6` + `react 19.3.0`, không nâng `react 19.3.1` | **[Đ]** `vendor/tavrix/package.json`: next 16.4.6, react 19.3.0. Khớp đúng bản vendor được đọc bằng |

## Bốn câu đã có câu trả lời (chủ dự án, 12/12)

| # | Câu | Chốt | Hệ quả |
|---|---|---|---|
| **Q1** | `src/lib` dùng chung thế nào | **copy (Q1a)** | v2 có bản `src/lib` riêng; hai bản sẽ lệch từ commit đầu; trả nợ bằng cách tách package khi ngang bằng |
| **Q2** | RSC đến mức nào | **Q2b — server vẽ khung, client lo dữ liệu sống** | một đường dữ liệu, ba màn (Machines, Insights, Catalog); ticket 09 đo, không nhanh hơn thì bỏ RSC |
| **Q3** | CSP có chặn Next không | **theo đề xuất** — ticket 01 trả lời trước mọi thứ khác; nếu chặn thì nonce ở `access.http`, không nới policy | ticket 01 là nhát cắt đầu tiên và có thể giết cả kế hoạch |
| **Q4** | token cũ vs token Tavrix | **làm mới hoàn toàn, không mang gì UI cũ qua, build full từ Tavrix-là-base** | **vứt 148 file TSX / 23 946 dòng, kit 3 374 dòng, 32 file CSS / 9 257 dòng, 179 dòng `--aui-*`**; viết lại 45 suite |

## Hệ quả của Q4 — đọc trước khi làm bất cứ gì

[`06-q4-ui-moi-hoan-toan.md`](06-q4-ui-moi-hoan-toan.md) ghi chi tiết. Ba dòng quan trọng:

1. **D11 chết.** "46 suite chạy không sửa" không còn đúng, vì UI đổi hoàn toàn và suite bám cả chữ
   lẫn `data-testid`. Thay bằng [`07-behaviour-matrix.md`](07-behaviour-matrix.md): 45 suite dựng
   lại, mỗi cái khớp một hành vi cũ, 1 cái bỏ kèm lý do.
2. **2 112 key i18n được giữ.** Đó là tài sản không tái tạo trong một buổi. UI mới đọc key cũ khi
   nghĩa không đổi.
3. **Theme sáng** có 11 token `.light` trong Tavrix nhưng **[Chưa]** ai kiểm 163 component dưới nó.
   Ticket 03 phải nói thật.

## Câu còn mở (không chặn ticket 01)

### Q4-a hay Q4-b — chữ và tiếng Việt

- **Q4-a** — giữ nguyên 2 112 key, UI mới đọc đúng key cũ. Rẻ, không mất tiếng Việt, nhưng UI mới
  bị ép theo cách đặt câu của UI cũ.
- **Q4-b** — viết lại chữ theo UI mới, giữ key ổn định ở nơi nghĩa không đổi, xoá key chết.

**[T]** đề xuất **Q4-a làm mặc định, Q4-b cho từng màn khi dựng**. Lý do: 2 112 key tiếng Việt
không tái tạo được trong một buổi.

### Có lấy `design-system` 10 trang của Tavrix không?

**[Đ]** `src/app/(catalog)/design-system/` có 10 trang (colors, typography, spacing, radius,
shadows, focus, iconography, layers, motion, design-system) — nhưng nó **không** nằm trong
`vendor/tavrix/` (vendor chỉ có `code/`, `catalog.json`, `docs.json`). D15 nói nó là "chuẩn tra cứu":
muốn vậy phải mở rộng `scripts/fetch-tavrix.mjs` để lấy thêm. **[T]** nên lấy — nó là thứ duy nhất
trả lời được "theo hệ thì phải thế nào" — nhưng đó là việc của ticket 03, không phải ticket 01.

## Ghi chú về `pi-skills`



Trong lúc chuẩn bị spec, `herdgate pi-skills` từ chối chạy: *"the installed skill pack is locally
modified; left untouched"*. Đó là hành vi đúng (không đè bản đã sửa tay), nhưng nghĩa là bộ skill
bundled của Pi trong repo **không** đồng bộ với `~/.pi/agent/skills/`. Không sửa trong đợt này;
ghi lại để không ai tưởng nó đã chạy.
