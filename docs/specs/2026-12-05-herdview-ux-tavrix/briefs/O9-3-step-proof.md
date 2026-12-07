# O9-3 — StepProof: bộ thu chứng từ phát hành trên host + kho `ReleaseRecord`/`StepProof[]` (D12; không có RPC chạy release)

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ commit của brief này (cây sạch). Đọc trước,
đúng thứ tự: `docs/specs/2026-12-05-herdview-ux-tavrix/O9-release-core.md` (**hợp đồng —§0 số đo, §1 kho, §2 hình dạng, §3 sáu
bước, §4 CLI, §5 cổng**), `02-design-release.md` §1, §3.1, §9; D12 ở `04-decisions.md:540–547`; ba script phát hành làm tay
`/tmp/hv-rel-0.16.11/{stage.sh,evidence2.sh,switch.sh}` (chỉ để đọc — mẫu của luồng thật; **không chạy**); bài học C25 (env
sạch), C27, C31 (không bao giờ `systemctl cat` unit có `Environment=`), C34, C35.

## Vì sao

Phát hành 0.16.11 được chứng minh bằng script ở `/tmp` và văn xuôi trong commit; D12 yêu cầu bộ thu trên host ghi
`ReleaseRecord` + `StepProof[]` vào kho riêng để web (O9-4) chiếu ra `ReleaseChecklist`/`ReleaseHistory`. Luật: đọc và ghi
**bằng chứng**; không lệnh nào publish, deploy, restart hay đổi pin; `accept` của cha và push thành công không chứng minh đã
deploy; thiếu nguồn thì `pending`/`skipped` có lý do, không suy.

## Việc

1. **`bin/release-proof.mjs`** (mới, `.mjs` cạnh `cloud-config.mjs`; chỉ module `node:`; `export` hàm thuần + `run(args, env)`
   cho CLI). Phần thuần: hình dạng §2 + bộ kiểm (schema, 40 hex, tên môi trường/unit/host regex, cap 256 KiB, ≤ 40 khoá
   `facts`, giá trị ≤ 240); `evaluateStep(step, inputs)` trả `StepProof`; `store` ghi atomic 0600/0700 theo
   `plugin/agents/server/report.mjs:36–55` (thư mục `~/.local/state/herdgate/release-proof/records/`, mặc định theo
   `XDG_STATE_HOME` như `herdview/server/device-store.ts:44–49`); `list` theo cursor `recordedAt` giảm dần; `read(releaseId)`.
   **Không** đường dẫn tuyệt đối, nội đơn vị/drop-in, biến môi trường, token, log thô trong kho.
2. **Sáu bước (§3)** qua một `runner(cmd, args, { cwd, timeout })` injectable — mặc định `spawnSync` với `timeout`, `env` sạch
   (C25: `PATH`, `HOME`, `LANG=C.UTF-8`), `maxBuffer` 8 MiB. Bước 1–2 đọc **đối tượng git** của `commit` (`git show
   <commit>:…`), không đọc working copy. Bước 3: chìa khoá `--tgz` → sha1/sha256/sha512-base64, số file, `package.json`
   trong tarball; cài sạch vào thư mục tạm (`npm install --ignore-scripts --omit=dev` của chính tgz, timeout 600) rồi
   `node <tmp>/package/bin/herdgate.mjs --version` phải in đúng `version`; `--suites` → `git archive <commit>` vào tạm, `npm ci
   --ignore-scripts` (gốc + herdview), `node --test "test/*.test.ts"` (gốc), `node --test "test/*.test.ts"` (herdview), `node
   scripts/verify.mjs --out <tmp>` (full) — mỗi suite một `StepProof` (`source.kind = "suite"`), fail là fail, không tự
   chấp nhận flake (chạy lại bằng `prove package --rerun <suite>` → thêm mục). Bước 4: `npm view` — E404 → `pending`
   ("chưa lan truyền"), E401/E403 → `fail` ("quyền"), digest sai → `fail`. Bước 5: **chỉ**
   `systemctl --user show <unit> -p MainPID -p WorkingDirectory -p ActiveEnterTimestamp -p NRestarts -p ControlGroup`,
   `readlink /proc/<MainPID>/cwd`, sha256 `<pinned>/runtime/cloud/main.js` và file pin, version trong `<pinned>/package.json`;
   chưa có `ownerApproval` của môi trường → `pending`. Bước 6: GET cục bộ `http://127.0.0.1:8833/<rel>` với `Host: <host>`
   cho mọi file `runtime/web/**` của bản ghim + `/healthz` thân `ok`; so sha256 từng file.
3. **CLI** `herdgate release …` (§4): `record`, `prove <bước> <releaseId>`, `approve <releaseId> --environment <env> --note
   "…"`, `show`, `list`, `--help`; nối ở `bin/herdgate.mjs` bằng **một** nhánh `cmd === "release"` (≤ 6 dòng, kiểu dòng
   `view` `:613`); exit 0/1/2/3 như §4. `--json` cho `show`/`list`.
4. **Test** `test/release-proof.test.ts` (mới, `node --test`, import `.mjs` trực tiếp như `test/agents-review-index.test.ts:12`):
   fixture trong `mkdtemp`: repo `git init` + commit + tag annotated + tag lightweight; runner giả cho `npm view`
   (khớp / E404 / E403 / digest sai), `systemctl show` giả, `/proc` giả qua tham số; HTTP server cục bộ phục vụ byte khớp
   và lệch cho probe; kho: 0700/0600, ghi atomic (đọc giữa lúc ghi không thấy file nửa vời), ghi thêm StepProof không mất
   lịch sử, hai lần `record` idempotent về id; quét nội dung file: không đường dẫn tuyệt đối, không `token`/`Bearer`/`npm_`;
   `record` không có `--tgz` → bước 3 `skipped` có lý do; exit code 0/1/2/3.
5. **Chạy thật, chỉ đọc, trên máy này với 0.16.11**: `record --version 0.16.11 --tag v0.16.11 --commit 7d98c58af547c84929e
   839db6a84f94d259520b8 --tgz /tmp/hv-rel-0.16.11/out/bom0792-herdgate-0.16.11.tgz --pinned /home/bom/apps/herdgate-gate/
   herdgate-cloud-0.16.11 --unit herdgate.service --host gate.phuongnb.io.vn` **không** `--suites` (đã chạy tay lúc phát hành →
   `skipped` + note); **không** `approve` (bước 5 phải `pending`). Kết quả in nguyên văn vào reply (bảng sáu bước). Ghi thật
   chỉ một file dưới `~/.local/state/herdgate/release-proof/records/`.
6. **Tài liệu**: `README.md` (gốc) thêm lệnh `release` ở danh sách lệnh; `DEPLOY.md` thêm mục ngắn "Kiểm chứng từ trước và
   sau khi đổi pin" (lệnh, exit code, nghĩa của `pending`). Không sửa spec.

## Phạm vi ghi

`bin/release-proof.mjs` (mới), `bin/herdgate.mjs` (một nhánh), `test/release-proof.test.ts` (mới), `README.md`, `DEPLOY.md`.
**Không** `herdview/**`, `plugin/**`, `src/**`, `scripts/**`, `package.json`.

## Chạy (env sạch — env của pane này là của publisher thật, C25; **mọi lệnh có `timeout`**)

`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
TERM=dumb timeout <s> <lệnh>` — một lệnh một lần, không `export`. Test: `node --test test/release-proof.test.ts` (timeout
600); `npm test` gốc một lần cuối (timeout 2400; nền 754 = 738/0/16 sau O9-2; flake cũ `loop-status-op`, `agents-plugin`
chạy riêng để chứng minh); `node --test test/release-shape.test.ts` (gói npm vẫn đúng hình dạng); `node bin/herdgate.mjs
--version`. Không build, không đụng `herdview/dist`. Trong test **không** gọi `systemctl`, `npm view` hay Gate thật (toàn bộ
qua runner giả); chỉ mục 5 chạy thật.

## Không

Không `systemctl cat`/`show` không `-p`/`restart`/`daemon-reload`; không đọc gì dưới `~/.config/herdgate/`; không
`npm publish`, `git push`, `git tag`, đổi `pin.conf`; không `pkill`/`killall`; không socket tới `gate.phuongnb.io.vn` hay
`herdview.phuongnb.io.vn` (chỉ `127.0.0.1:8833` ở mục 5); không ghi ngoài kho và thư mục tạm (dọn trong `finally`).

## Báo cáo (reply)

Dòng đầu `FINDINGS` (hoặc `CANDIDATE` kèm số, hoặc `BLOCKED`). Việc đã làm `file:dòng`; **[Đ]** = chạy thật, **[T]** = suy;
bảng sáu bước của lần chạy thật (trạng thái, expected/observed, ms); kết quả test trước → sau (số), `npm test` gốc, exit
code `--version`; mutant của bạn (≥ 12, mỗi cái một `not ok`); giờ bắt đầu/kết thúc; lệch brief + lý do; **chưa đo** gì
(ví dụ: `--suites` không chạy thật; máy Windows/macOS; unit hệ thống `--system` không `--user`). Cha đo lại trước khi nhận.

Một lượt một việc, viết file trước rồi kiểm (lượt đầu của worker 0a709d78 bị cắt ở 16 384 token thinking vì nghĩ dàn ý quá lâu trước khi viết); lượt sắp hết chỗ thì để lại dòng `STATUS`: đã xong gì, đang làm gì, lệnh kế tiếp. Reply tiếng Việt, [Đ]/[T].
