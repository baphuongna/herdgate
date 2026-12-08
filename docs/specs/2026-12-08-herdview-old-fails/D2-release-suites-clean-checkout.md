# D2 — Cổng phát hành chạy được trên một checkout sạch của commit (sửa `--suites` thật)

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ commit của brief này (cây sạch).
Mã: `bin/release-proof.mjs` (`:394` `SUITES`, `:578–614` `suite()` — chuẩn bị `git archive` + `npm ci --ignore-scripts` rồi
chạy `root-unit`, `herdview-unit`, `verify-full`; `:675` luật `--rerun`; `:737` gọi suite), `test/release-proof.test.ts` (17),
`plugin/server/index.mjs` (`:81`, `:385` hai chỗ `.replace` có thể gặp `undefined`; `:261`, `:298` "not paired"),
`test/plugin.test.ts` (`:172` test "serve is a no-op until paired"), `README.md` mục "Release evidence on the host".

## Đo thật đã làm bởi Cha [Đ] (08/12 04:08–04:42, env sạch, `XDG_STATE_HOME` tạm, 0.16.11 = `7d98c58a`)

`node bin/herdgate.mjs release record --repo … --version 0.16.11 --tag v0.16.11 --tgz … --suites` → **exit 1** sau 6,5 phút
(`record` tự chạy bump/tag/package(+3 suite)/registry). Ba suite **đều fail**:

| Suite | Số đo | Nguyên nhân Cha thấy khi làm lại tay trong `git archive` cùng commit (`/tmp/hv-o93-arch/`) |
|---|---|---|
| `root-unit` | 741 = 721 / **4 fail** / 16 skip, 357 s | `#180`, `#396` (`cloud-release`, `npm-pack-boot`): `git ls-files -co --exclude-standard -z` → **"not a git repository"** — bản xuất `git archive` không có `.git`. `#124` "history tells the handoffs", `#496` "arm waits for the child ack file" (15 s), `#525` "plugin: serve is a no-op until paired": `herdgate: Cannot read properties of undefined (reading 'replace')` — Cha chạy lại tay dưới tải (5 worker cùng chạy test): `#525` **đạt khi chạy riêng**, `#124` đạt, rồi suite **treo** tới hết 1500 s → nhạy tải/thời gian. |
| `herdview-unit` | 998 = 994 / **3 fail** / 1 skip | 2 fail cũ (`hc-backend-robust`, `s6-rpc-count` — lát D1 đang sửa, **không đụng**) + `kit-conventions` "C1: the `pro`-flagged directories are tracked by git and no longer ignored" (expected 0, actual 128) — phụ thuộc `.git`. |
| `verify-full` | exit 1 sau **67 ms**, không có `report.json` | `herdview/scripts/verify.mjs:143` gọi `git rev-parse --show-toplevel` → crash vì không có `.git`. |

Kết luận: công cụ chuẩn bị môi trường suite bằng `git archive` là **sai đơn vị** (C37): nhiều test của repo cần một checkout git
thật. Ghi chú: `record --suites` chạy mọi suite trong cùng một lệnh — `prove package --suites` bị từ chối ("Unexpected or
repeated option", exit 2) là đúng theo help.

## Việc (một lượt một việc; viết file trước rồi kiểm; cuối mỗi bước một dòng `STATUS`)

1. **`release-proof.mjs` `suite()`**: thay `git archive` + `tar` bằng **clone chia sẻ**: `git clone --quiet --shared
   --no-checkout <repo> <scratch>/tree` rồi `git -C <tree> checkout --quiet --detach <commit>`; sau đó kiểm
   `git -C <tree> rev-parse HEAD` đúng `commit` và `git -C <tree> status --porcelain` rỗng — lệch → `fail` có note, không chạy
   suite. Clone chia sẻ **không ghi gì** vào kho gốc (không `git worktree add`). Vẫn `npm ci --ignore-scripts` ở root + `herdview`.
   Trong `facts` của mỗi suite thêm `checkout: "shared-clone"`. Sửa câu note `:594` ("git archive" → "checkout"). Test trong
   `test/release-proof.test.ts`: kho git tạm (`git init` + 2 commit) → bước chuẩn bị cho cây có `HEAD` = commit, cây sạch, và
   không tạo `worktrees` trong kho gốc (`ls .git/worktrees` không tồn tại); commit lạ → fail có note.
2. **`plugin/server/index.mjs serve`**: tái hiện lỗi `.replace` trên `undefined` (gợi ý: tải — chạy `node --test test/*.test.ts`
   hai bản song song; hoặc gọi `serve` với config nửa vở: có `HERDGATE_ROOM_TOKEN` nhưng thiếu `HERDGATE_URL`, và trường hợp
   herdr giả không trả gì). Tìm đúng dòng, sửa thành lỗi **có chữ** (throw `Error` nêu trường thiếu) — không TypeError; thêm 1 test
   vào `test/plugin.test.ts`. Không đổi hành vi "not paired — exiting".
3. **Flake dưới tải** (`#124`, `#496`, treo sau `#540`): đo lại khi máy **rảnh** (chạy một lần sau khi các worker khác xong — hỏi Cha
   qua STATUS nếu cần; hoặc chạy với `--test-concurrency=1`) và khi tải (hai bản song song). Nếu chỉ là thời gian chờ: nêu con số,
   **không** nới assert; được phép nâng một ngân sách chờ có lý do (`file:dòng`, từ bao nhiêu lên bao nhiêu, vì sao) — không thì ghi
   "không chạy suite gốc song song với tải nặng" vào README.
4. **Chạy thật lần hai** (chỉ đọc với kho thật, `XDG_STATE_HOME` tạm, `HOME=/home/bom`): lệnh `record … --suites` như trên; ghi
   `facts` từng suite (tests/pass/fail/skipped/exit/duration) vào reply. Kỳ vọng [T]: `verify-full` chạy được (ghi kết quả
   typecheck/unit/suite Firefox ở `7d98c58a`); `herdview-unit` vẫn 2 fail cũ tại commit đó (D1 sửa ở `main`, chỉ hết từ bản
   phát hành kế); `root-unit` 0 fail nếu không flake. Nếu `verify-full` cần Firefox: dùng binary hệ thống như các lần trước.
5. `README.md` mục "Release evidence on the host": một câu "suite chạy trong clone chia sẻ của commit (không đụng kho gốc)".

## Bằng chứng trong reply (FINDINGS)

`file:dòng` mỗi mục; số test `release-proof`/`plugin` trước/sau; bảng ba suite của lần chạy thật (số + exit + thời gian);
mutant ≥ 6 (bỏ kiểm `HEAD` = commit; bỏ kiểm cây sạch; dùng `git archive` lại; `serve` vẫn TypeError; clone ghi vào kho gốc —
phải chết; `npm ci` bỏ `--ignore-scripts`), mỗi mutant một `not ok`. **Chưa kiểm** nói thẳng (Windows; hai collector song song).
Một dòng `CANDIDATE commit <file>…` cuối.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree **trong kho gốc**; không ghi vào kho gốc `.git/**` (kiểm bằng `git -C
/home/bom/source/herdgate worktree list` trước/sau); không đụng `herdview/**` (trừ khi đọc), `plugin/agents/**`, `src/**`;
`test/agents-plugin.test.ts` chỉ đọc. Thư mục tạm ngoài repo. Mọi lệnh bash có `timeout`; env sạch:
`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb
timeout <N> <lệnh>`; khi chạy thật thêm `XDG_STATE_HOME=/tmp/<tạm>/state`. Một suite nặng một lúc. Một lượt một việc; nếu lượt sắp
hết chỗ, để lại `STATUS` cuối lượt: đã xong gì, đang làm gì, lệnh kế tiếp. Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất [T].

## Xong (Cha nghiệm thu 08/12 08:38 — `801db0c7`; worker `a6fcf37d`, request `32ad502c`)

Clone sạch `218d758d` + 8 file: 4 file test 51/51; root `--test-concurrency=1` 779 = 763/0/16 (11 min 39 s); mutant Cha 8/8 (Cha thêm assert
`facts.checkout` ở lối pass — M8 sống). Chạy thật lần 2 trên `7d98c58a` (08:25:50–08:37:24): `verify-full` 39 = 36/0/3 exit 0 (311 s);
`root-unit` 723/2 (#124, `loop.status` — hai race đã sửa trên `main`); `herdview-unit` 995/2 (D1). Cha +`85ef006e`: `verify-full` ở HEAD lộ
`roster` (assert đọc thiếu `agents.review` từ O9-2) và `review-queue` (đọc trước khi reply vẽ) → 38/0/3 exit 0. Chi tiết:
`docs/specs/2026-12-05-herdview-ux-tavrix/O9-release-core.md` §9. Chưa: hai collector `verify` song song (khoá `.vite/lock`), Windows,
`approve` bản ghi thật.
