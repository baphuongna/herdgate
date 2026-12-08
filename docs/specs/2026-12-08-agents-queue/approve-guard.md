# A3 — `release approve` từ chối khi record chưa xanh (bước bump/tag/package/registry + suites)

Một câu: `bin/release-proof.mjs:866–878` `approve` chỉ kiểm `--environment` và `--note` rồi thêm một proof `deploy`/`owner`/`pass`
vào **bất kỳ** record nào — kể cả record đỏ (0.16.11 `rel_7d98c58_0.16.11.json` có suite fail). Lát này: `approve` **từ chối** khi
record chưa đủ điều kiện, nói rõ step nào đỏ/thiếu; không có cờ "bỏ qua" (owner muốn duyệt một record đỏ thì phải chạy lại
`record`/`prove` cho đúng, không phải gõ cờ).

## Đo thật đã làm bởi Cha [Đ] (08/12 19:10, HEAD `463ad942`)

- `bin/release-proof.mjs:21` `STEPS = ["bump", "tag", "package", "registry", "deploy", "probe"]`; `:293` "Add proofs to a record,
  appending: an earlier run's evidence is never replaced by a later one" → `record.steps` là **danh sách nối thêm**, mỗi proof
  `{ step, status: pass|fail|pending|skipped, source: { kind, ref }, at, note, facts }`; suite là proof riêng với `source.kind === "suite"`
  (`:762` đẩy vào sau bước `package`). `:360` `evaluateStep`; `:522` `approval(c.record, c.environment)` là hàm đọc approval cho
  bước `deploy`; `:652` dòng USAGE của `approve`; `test/release-proof.test.ts` **20 test**.
- Record thật trên máy này: 1 record `failed` (suite đỏ ở `7d98c58a`) — **không bao giờ** `approve` nó (luật từ D2).

## Luật

1. `approve <id>` chỉ ghi khi: với **mỗi** step trong `["bump", "tag", "package", "registry"]`, proof **mới nhất** của step đó trong
   record có `status === "pass"` (proof sau đè proof trước của cùng step; thiếu step = chưa); **và** record có **ít nhất một** proof
   suite (`source.kind === "suite"`) và **mọi** proof suite đều `pass`.
2. Không đủ → `fail(...)` với một dòng liệt kê lý do: `bump: fail (2026-12-07T…)`, `tag: missing`, `suite verify-full: fail` …;
   exit code như các `fail()` khác; **không ghi gì** vào record (kiểm bằng test: file không đổi sau lệnh từ chối).
3. `--environment`, `--note` giữ nguyên luật cũ (kiểm trước). Record đã có approval rồi vẫn được duyệt lại như trước (không đổi).
4. Dòng USAGE (`:652`) và `DEPLOY.md` (≤ 6 dòng) nói luật mới. Không đổi `record`/`prove`/`show`.

## Việc — từng bước hẹp (một lượt một việc; viết test trước rồi chạy; cuối mỗi bước một dòng `STATUS`)

0. (lượt đầu) Chỉ viết **test đỏ** vào `test/release-proof.test.ts` (dùng mẫu fixture sẵn có trong file): (a) record với 4 step
   pass mới nhất + 2 suite pass → `approve` ghi, exit 0; (b) `package` fail mới nhất (sau một pass cũ) → từ chối, nêu `package: fail`,
   file không đổi; (c) thiếu `registry` → `package… registry: missing`; (d) có 1 suite fail trong 2 → từ chối, nêu tên suite;
   (e) record không có proof suite nào → từ chối "no suite"; (f) record đã có approval → duyệt lại vẫn ghi (Luật 3). Chạy file
   này: đúng (a)…(f) **đỏ** (trừ (f) nếu đã xanh) — ghi số.
1. Sửa `bin/release-proof.mjs` (≤ 35 dòng: một hàm thuần `approveBlockers(record)` trả mảng lý do, gọi trong `approve` sau khi đọc
   record, **trước** `save`), USAGE + `DEPLOY.md`. Chạy `test/release-proof.test.ts` (20 + số test mới, tất cả xanh), rồi
   `timeout 600 node --test --test-concurrency=1 test/release-*.test.ts test/loop-status-op.test.ts`.
2. Mutant ≥ 8, mỗi con một `not ok` (ghi lệnh): bỏ "mới nhất" (đếm pass cũ); bỏ điều kiện suite ≥ 1; bỏ "mọi suite pass"; thiếu step
   vẫn ghi; ghi record trước khi kiểm; `deploy`/`probe` bị đòi (sai — approval đến TRƯỚC deploy); bỏ tên step trong lời từ chối;
   (f) bị từ chối.

## Bằng chứng trong reply (FINDINGS)

`file:dòng` mỗi mục; số test trước/sau từng file; `node --test test/release-proof.test.ts` và `release-*` + `loop-status-op`
(pass/fail/skip); mutant từng con; **không chạy** `npm test` đầy đủ ở gốc (Cha chạy trên clone sạch). **Chưa kiểm** nói thẳng.
Một dòng `CANDIDATE commit <file>…` cuối.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree trong kho. **Song song có worker O9-6c sửa `herdview/**`** — không đụng, không chạy
test herdview. Chỉ ghi trong: `bin/release-proof.mjs`, `test/release-proof.test.ts`, `DEPLOY.md` (≤ 6 dòng). **Không đụng** file
khác, đặc biệt `herdview/**`, `plugin/**`; **không** chạy `release approve`/`record`/`prove` trên record thật, không đụng
`~/.local/state` ngoài thư mục tạm của test. Mọi lệnh bash có `timeout`; env sạch: `env -i
PATH=/home/bom/.local/bin:/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
TERM=dumb timeout <N> <lệnh>` (gốc kho). Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất [T].
