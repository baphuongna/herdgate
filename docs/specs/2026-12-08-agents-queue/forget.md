# A1 — `agents forget`: gỡ câu trả lời chết khỏi danh sách chờ của cha (queue hygiene)

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ commit của brief này (cây sạch).
Plugin `plugin/agents` v0.12.0. Đọc trước khi sửa: `plugin/agents/README.md` (mục CLI), `plugin/agents/server/control.mjs`
(`:1186` `retire`, `:1661` `results` — hàng chờ là request có `result` và chưa có `retirement`), `plugin/agents/server/delegate.mjs`
(`:337` `case "gc"` — mẫu một lệnh con), `plugin/agents/server/index.mjs` (`:19` `agentCommands` — lệnh thiếu ở đây thì CLI
không tới delegate, lỗi đã gặp ở 0.12.0 với `review`), `bin/herdgate.mjs` (dòng help), `test/agents-plugin.test.ts` (mẫu test có
controller/herdr giả), `plugin/agents/herdr-plugin.toml` (version).

## Bối cảnh [Đ]

`herdgate agents results` đang in "13 answers waiting": 13 request của worker đã đóng hoặc mất pane, không có reply; Cha đã ghi
`verdict reject` cho từng request. `retire` từ chối ("No verified completion eligible for retire"), `verdict` không gỡ hàng
(bài học C32). Cần một lệnh **của cha** để gỡ hàng chết mà không đòi "hoàn thành đã kiểm".

## Luật

1. `herdgate agents forget <worker> [--request <id>] [--reason "<chữ của cha>"] [--dry-run]` và
   `herdgate agents forget --dead [--reason …] [--dry-run]` (mọi hàng đang chờ mà worker không còn pane trong Herdr **hoặc**
   `retirement.phase === "closed"`).
2. Hiệu lực của một lần gỡ: ghi vào hồ sơ worker `request.retirement = { phase: "closed", by: "parent", reason: "forgotten",
   note, at, requestId }` (giữ nguyên `result`, `verdict`, report/transcript trên đĩa); sau đó `results` (không `-a`) không còn
   liệt kê hàng đó, `results -a` vẫn thấy.
3. Từ chối (exit ≠ 0, **không ghi gì**): id không có trong hồ sơ; request là request hiện tại của worker **còn pane sống** và
   chưa có `verdict` → thông báo "worker còn sống và chưa phán quyết: dùng verdict / close / retire"; không phải cha gốc
   (cùng điều kiện `ownedBy` + conversation như `retire`).
4. `history <worker>` có một dòng `forget` (ai, request, lý do). `--dry-run` chỉ liệt kê `(worker, request)` sẽ gỡ.
   Không bao giờ in nội dung reply/secret trong output.
5. `--dead` xử lý từng worker: in mỗi dòng `forget <worker> <request> <lý do ngắn>`; hàng nào bị từ chối thì in `keep …` và
   vẫn exit 0 nếu còn ít nhất một hàng được gỡ, exit 1 nếu không gỡ được hàng nào.
6. README: một mục `forget` (khi nào dùng, khác `verdict`/`retire` thế nào); help của `bin/herdgate.mjs` thêm một dòng.

## Việc (một lượt một việc; **viết file trước rồi kiểm**; cuối mỗi bước một dòng `STATUS`)

1. `control.mjs`: hàm `forget(...)` theo luật 2–3 + lịch sử. Viết test vào `test/agents-plugin.test.ts` (hoặc file mới
   `test/agents-forget.test.ts` nếu gọn hơn): (a) gỡ hàng chết → `results` rỗng, `results -a` còn 1; (b) worker sống +
   chưa verdict → từ chối, hồ sơ không đổi; (c) `--dead` chỉ gỡ worker không còn pane, giữ worker sống; (d) `--dry-run`
   không ghi; (e) `history` có dòng `forget`; (f) id lạ → từ chối.
2. `delegate.mjs` + `index.mjs` + `bin/herdgate.mjs` + README: lệnh, help, tài liệu.
3. Chạy `node --test test/agents-forget.test.ts test/agents-plugin.test.ts test/agents-install.test.ts test/agents-policy.test.ts`
   trong env sạch, so số với nền (chạy trên cây sạch trước khi sửa, ghi vào reply). Mutant ≥ 6, mỗi mutant một `not ok`:
   bỏ ghi `retirement`; bỏ điều kiện "còn pane sống"; `--dead` gỡ cả worker sống; `--dry-run` vẫn ghi; bỏ ghi history;
   bỏ check cha gốc.
4. Bump `plugin/agents/herdr-plugin.toml` → `0.12.1`; README ghi một dòng changelog.

## Bằng chứng trong reply (FINDINGS)

Mỗi mục `file:dòng`; số test trước/sau; mutant (tên, test bắt); **chưa kiểm gì** nói thẳng; lệch luật nêu rõ. Một dòng
`CANDIDATE` cuối: `CANDIDATE commit <file>…` (liệt kê đúng file đã sửa/thêm).

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree; không `agents install`, không build bundle; **không chạy `forget` thật** trên
`~/.local/state/herdr/**` (Cha chạy sau nghiệm thu) — test chỉ dùng thư mục tạm (`mkdtemp`) làm state; không đụng
`~/.config/herdr/**`, `herdview/**`, `src/**`, `bin/release-proof.mjs`. Mọi lệnh bash có `timeout`; env sạch:
`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb
timeout <N> <lệnh>`. Một lượt một việc; nếu lượt sắp hết chỗ, để lại `STATUS` cuối lượt: đã xong gì, đang làm gì, lệnh kế
tiếp. Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất đánh dấu [T].

## Xong (Cha nghiệm thu 08/12 06:21 — `7d45c9da`, plugin 0.12.1, bundle `c0bf0286a927a065ddc3961112da3b16`)

Lệch so với brief (đã nhận): test nằm trong `test/agents-plugin.test.ts` (3 test dùng lại fixture) thay vì file mới; `annotateReport` nhận thêm khoá `retirement` để gỡ được request cũ. Cha đo trên clone sạch: 106/106; mutant Cha 4/4 (M6 phải bỏ cả ba điều kiện `mayForget` mới chết — test "refuses a worker it does not own" bắt). Chạy thật sau khi cài bundle: `forget --dead` gỡ đúng 13 hàng chết, giữ 1 hàng của worker còn pane; `results` → 0 chờ; `history` có dòng `forget by parent`.
