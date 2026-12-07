# D1 — Hai test "fail cũ" của herdview: tìm nguyên nhân gốc, sửa đúng thứ, đưa về xanh

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ commit của brief này (cây sạch).
Hai test đỏ từ lâu trong `node --test "test/*.test.ts"` của `herdview/` (nền hiện tại 1075 = 1072 pass / **2 fail cũ** / 1 skip).
Cổng phát hành `herdgate release prove package --suites` (bước `herdview-unit`) đòi **0 fail** → hai test này làm cổng không
bao giờ đạt. Mục tiêu: hai test xanh vì **lỗi thật đã sửa** hoặc vì **khang định cũ đã sai** (nêu rõ căn cứ), không được
`skip`, không được nới lỏng thành luôn-đúng.

## Hiện tượng [Đ] (đo 08/12 01:50 trên clone sạch `48849dcf`, env sạch, Node 22.23.5)

1. `herdview/test/hc-backend-robust.test.ts:138` — "a failed reopen of the events stream tells every listener
   subscribe_failed instead of crashing": `error: 'herdr-core is down'`, `name: 'HcError'`, stack
   `HcConnection.onMessage (adapter/hc/connection.ts:428)` ← `onFrame (:363)` ← `(:325)` ← `(:106)`; duration 4,5 s.
   → lỗi bị **ném** từ trong `onMessage` thay vì tới từng listener dưới dạng `subscribe_failed`. Nếu ở sản phẩm cũng ném
   như vậy thì một frame `error` của herdr-core có thể làm bridge chết — cần đo, không suy.
2. `herdview/test/s6-rpc-count.test.ts:149` (assert ở `:181`) — "a real backend counts what it sent and returns exactly what
   it returned before": `status still reports the same shape`: kỳ vọng `{ online: true, detail: '/tmp/hv-rpc-…/herdr.sock' }`,
   thực tế `{ online: true }` — `detail` không còn khi online.

## Việc (một lượt một việc; viết file trước rồi kiểm; cuối mỗi bước một dòng `STATUS`)

1. **Đo trước khi sửa** — với mỗi test: đọc test + mã; chạy riêng file trong env sạch; trả lời: (a) test mô phỏng tình huống
   gì, (b) mã hiện tại làm gì (`file:dòng`), (c) hành vi **đúng** là gì theo thiết kế (dẫn: `herdview/AGENTS.md`, spec
   `docs/specs/2026-11-30-herdview-frontend.md`, `herdview/adapter/hc/VENDOR-MANIFEST.sha256` + `hc-api.generated.ts` cho
   frame lỗi của herdr-core; `docs/specs/2026-12-01-herdview-remaining-features-sdd.md` mục đếm RPC), (d) lỗi nằm trong mã
   hay trong khang định. Ghi vào `docs/specs/2026-12-08-herdview-old-fails/findings.md` trước khi sửa.
2. Sửa **một bên** (mã hoặc test) theo (d). Nếu sửa mã: giữ hành vi khác nguyên — 6 test còn lại của mỗi file phải xanh
   nguyên; nếu là lỗi ném từ `onMessage`: lỗi từ một frame phải được gói, không thoát ra ngoài `onMessage`; listener thấy
   `subscribe_failed` (hoặc tên sự kiện test mô tả), connection ở lại trạng thái có thể mở lại; **thêm test** chứng minh
   một frame `error` bất ngờ của herdr-core không làm tiến trình bridge chết (nếu kết luận là lỗi mã).
3. Nếu sửa test: nêu căn cứ `file:dòng` vì sao khang định cũ sai (commit nào đổi hành vi: `git log -S'<chuỗi>' --oneline --
   herdview/adapter`), và thay bằng khang định đúng hành vi hiện tại **và** có ý nghĩa (ví dụ `detail` chỉ khi offline →
   test cả hai trạng thái).
4. Chạy lại trong env sạch: hai file riêng + toàn bộ `node --test "test/*.test.ts"` — mong đợi **1075 = 1073 pass / 0 fail cũ /
   1 skip** (hoặc 1076 nếu thêm 1 test). Ghi số trước/sau.
5. Mutant ≥ 4 cho mã vừa sửa (nếu có sửa mã), mỗi mutant một `not ok`.

## Bằng chứng trong reply (FINDINGS)

`findings.md` (mục 1) + mỗi kết luận `file:dòng`; số test trước/sau; mutant; **chưa kiểm gì** nói thẳng (ví dụ: herdr-core
thật có gửi frame lỗi dạng này không — chưa đo trên máy thật thì nói). Một dòng `CANDIDATE commit <file>…` cuối.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree; không đụng `herdview/dist`; không sửa `herdview/src/cloud/**`, `plugin/**`,
`bin/**`; không mở cổng mới, không `systemctl`, không đụng Gate đang chạy, không chạy herdr-core/herdr thật (chỉ fixture/giả).
Thư mục tạm của test: `mkdtemp` ngoài repo (C40/C42). Mọi lệnh bash có `timeout`; env sạch:
`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb
timeout <N> <lệnh>`. Một lượt một việc; nếu lượt sắp hết chỗ, để lại `STATUS` cuối lượt: đã xong gì, đang làm gì, lệnh kế
tiếp. Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất đánh dấu [T].
