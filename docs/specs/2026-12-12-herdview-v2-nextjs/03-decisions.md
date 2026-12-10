# 03 — Sổ quyết định (D1–D12) và ba câu chặn đường

Mỗi quyết định có bằng chứng ở cột cuối. Câu nào chưa có bằng chứng thì ghi `[Chưa]` và nêu cách đo.

## Đã quyết

| # | Quyết định | Lý do / bằng chứng |
|---|---|---|
| **D1** | herdview_v2 là **app mới** `herdview_v2/` trong cùng repo, không fork `herdview/` | `herdview/` đang phục vụ public; sửa tại chỗ là deploy rủi ro. Hai thư mục cho phép chạy song song hai cổng để so. Đổi lại: repo nặng thêm ~63 000 dòng trong thời gian chuyển |
| **D2** | `src/lib` **bê nguyên** theo ba nhóm (thuần 69 file / DOM 21 / hook 11); không sửa logic | **[Đ]** 12 757 dòng thuần 0 React 0 DOM. Đây là tài sản lớn nhất; viết lại là tự phá |
| **D3** | Giữ **custom Node server**, Next chạy bên trong qua `access.http`; `access.upgrade` không đổi | **[Đọc]** `server/operator.ts:186-196` đã có hai móc `access.http`/`access.upgrade`. WebSocket chưa có API first-class trong Next (RFC `vercel/next.js#95514`) |
| **D4** | `server/` + `adapter/` (5 633 dòng) giữ nguyên, không port | **[Đọc]** `server/main.ts:2`: bridge = WS `/ws` + app tĩnh. `adapter/*` spawn tiến trình con. Next không thay được, và chúng đã có test |
| **D5** | Tailwind 4 qua `@tailwindcss/turbopack`, không qua PostCSS plugin | **[Đọc]** `vendor/tavrix/next.config.ts:22-28` làm đúng vậy và chạy được với Next 16.4.6 |
| **D6** | `@tavrix/*` giải bằng **codegen** `.tavrix/<section>/<id>.tsx`, không `resolveAlias` | **[Đ]** 82 file import alias, 269 khoá sinh động. Codegen cho `tsc` + Turbopack cùng hiểu, không cấu hình thêm |
| **D13** | **TavrixUI là base UI chính**, chia ba tầng T1 token / T2 component / T3 screen, cộng `design-system` 10 trang làm chuẩn tra cứu | **[Đ]** `vendor/tavrix/` 537 file 208 663 dòng; kit 29/35 file đã bọc vendor = 86 % dòng. Chặn hiện tại chỉ là 53 item hỏng vì thiếu `next/navigation` |
| **D14** | **Không import screen Tavrix vào route của herdview** — chỉ mượn bố cục, dựng lại bằng kit | Screen của vendor giả định dữ liệu demo của nó; herdview có dữ liệu thật từ `adapter/`. Bọc screen nguyên xi là bọc cả dữ liệu giả |
| **D15** | Mọi giá trị thị giác (màu, bo góc, bóng, khoảng cách, chuyển động) đến từ token Tavrix; `--aui-*` của herdview là **adapter** trên token đó, không phải bảng song song | **[Đ]** `vendor/tavrix/src/app/globals.css` 42 token; herdview có 76 + 103 dòng token riêng — phải map, không được để hai bảng cùng sống |
| **D16** | Kit chỉ chứa thứ **base không có**: adapter dữ liệu và quy ước của herdview. Component thuần trình bày mà Tavrix đã có thì **không** viết lại | **[Đ]** 6 file kit tự viết / 350 dòng — kiểm lại từng cái ở ticket 04, cái nào base đã có thì bỏ |
| **D7** | `lang-boot` phát ra `public/lang-boot.js`, nhúng `beforeInteractive`; **không inline** | **[Đọc]** `index.html:31-36`: CSP `script-src 'self'` chặn inline. Giữ nguyên hành vi "xin từ điển song song với entry" |
| **D8** | Route thật (`/agents`, `/machines/[id]`) + redirect hash cũ phía client | Yêu cầu user story 1, 2, 8. `src/lib/client/route.ts` thành adapter |
| **D9** | RSC **chỉ** cho Machines, Insights, Catalog; terminal/agents/workbench giữ client | Ba màn đó đọc từ adapter server-side, không cần WebSocket. Chuyển terminal sang RSC là tự bắn chân |
| **D10** | `shell.json` + dấu version `sw.js` sinh ở `postbuild` từ manifest của Next; `sw.js` không đổi | Giữ offline và giữ cơ chế cập nhật đã đo hôm 10/12 |
| **D11** | 46 suite trình duyệt là seam chính; giữ URL + 331 `data-testid` hoặc sửa hai phía cùng commit | **[Đ]** 284 testid được suite dùng. Đây là bằng chứng "không mất gì" đo được bằng máy |
| **D12** | Ghim `next 16.4.6` + `react 19.3.0`, không nâng `react 19.3.1` | **[Đ]** `vendor/tavrix/package.json`: next 16.4.6, react 19.3.0. Khớp đúng bản vendor được đọc bằng |

## Bốn câu chưa trả lời — chặn đường

### Q1 — `src/lib` dùng chung thế nào: package, hay copy hai chỗ?

Hai lựa chọn, không có lựa chọn thứ ba tử tế:

- **Q1a — copy.** `herdview_v2/src/lib` là bản copy. Đơn giản, không đổi repo shape, không đụng
  `herdview/` (đang chạy). Nhược: sửa bug ở core phải sửa hai chỗ, hoặc copy lại.
- **Q1b — package workspace.** Tách `src/lib` ra `packages/hv-core`, cả hai app import. Đúng về lâu
  dài. Nhược: đụng vào `herdview/` (thứ D1 nói là đóng băng), và phải sửa import ở 290 file.

Ảnh hưởng: nếu Q1a thì D1 giữ nguyên. Nếu Q1b thì phải thêm một ticket "tách core" **trước** ticket 01,
và "đóng băng herdview/" chỉ còn nghĩa "không đổi hành vi", không phải "không đổi file".

**[T]** đề xuất **Q1a** cho đợt này, và ghi nợ kỹ thuật rõ ràng: khi v2 ngang bằng thì tách package
một lần, lúc đó chỉ còn một bản phải sửa.

### Q2 — RSC đến mức nào?

D9 nói ba màn. Nhưng "Machines là RSC" có ba nghĩa rất khác nhau:

- **Q2a — RSC thật.** Server Component `await` thẳng `adapter/herdr-machines.ts`, render HTML có dữ
  liệu. Nhanh nhất, nhưng dữ liệu đó **không tự cập nhật** — phải có client component bọc ngoài để
  subscribe tiếp. Tức là hai đường dữ liệu cho cùng một màn.
- **Q2b — RSC chỉ để vẽ khung.** Server Component render layout + skeleton, client component lo dữ
  liệu như hiện tại. Ít lợi ích hơn nhưng **một** đường dữ liệu.
- **Q2c — không RSC.** Mọi thứ là client component trong App Router. Chỉ được route thật và
  code-splitting, không được SSR dữ liệu.

Đây là câu phải trả lời trước ticket 05, và nó quyết định cả kiến trúc dữ liệu. **[T]** đề xuất
**Q2b**: giữ một đường dữ liệu, chỉ lấy phần "vẽ khung từ server" — an toàn và vẫn đạt user story 6, 7.

### Q3 — CSP `script-src 'self'` có chặn Next không?

Next chèn script inline để truyền payload hydrate. Policy hiện tại (`index.html:31-36`) chặn inline.
Nếu chặn thật thì **mọi thứ đỏ ở ticket 01** và phải có nonce/hash trước khi đi tiếp.

Đây là câu **duy nhất** có thể giết cả kế hoạch, và nó rẻ để kiểm: dựng Next "hello world", phục vụ
dưới đúng policy đó, xem console. Ticket 01 làm đúng việc này trước mọi thứ khác.

Ba đường nếu bị chặn:
- Nonce qua middleware Next (cần sửa `access.http` để chuyển header).
- Hash cho script inline (Next đổi hash mỗi build — phải sinh ở `postbuild`, khớp D10).
- Nới policy cho `'unsafe-inline'` — **không** đề xuất: nó làm yếu đúng thứ đang bảo vệ listener.

### Q4 — token Tavrix thay `--aui-*`, hay hai bảng cùng sống?

D15 nói `--aui-*` là adapter trên token Tavrix. Nhưng có hai cách hiểu:

- **Q4a — thay hẳn.** Xoá 179 dòng token riêng của herdview (`styles.css` + `themes.css`), dùng
  thẳng tên Tavrix (`--shell`, `--canvas`, `--accent`…) trong toàn bộ 32 file CSS. Sạch nhất, nhưng
  chạm mọi file, và làm mất chỗ herdview đã cố ý khác base (ví dụ `--aui-danger` có hai sắc
  `-soft` mà Tavrix không có).
- **Q4b — adapter một chiều.** Giữ `--aui-*`, nhưng **mỗi** giá trị của nó phải là `var(--tavrix-…)`
  hoặc một phép tính trên token Tavrix. Không có mã màu literal trong `src/styles/**`.

**[T]** đề xuất **Q4b**: nó đạt cùng mục tiêu (một nguồn sự thật) mà không phải sửa 32 file CSS và
không mất các sắc riêng herdview cần. Kiểm bằng một test: grep `src/styles/**` không được có
`#rrggbb` nào trừ trong file định nghĩa adapter.

## Ghi chú về `pi-skills`

Trong lúc chuẩn bị spec, `herdgate pi-skills` từ chối chạy: *"the installed skill pack is locally
modified; left untouched"*. Đó là hành vi đúng (không đè bản đã sửa tay), nhưng nghĩa là bộ skill
bundled của Pi trong repo **không** đồng bộ với `~/.pi/agent/skills/`. Không sửa trong đợt này;
ghi lại để không ai tưởng nó đã chạy.
