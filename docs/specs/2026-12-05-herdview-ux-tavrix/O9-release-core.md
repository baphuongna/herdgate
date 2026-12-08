# O.9 — Hợp đồng lõi cho phát hành (StepProof, ReleaseRecord; O9-3 → O9-4)

Thiết kế: `02-design-release.md` (§1 mục tiêu, §3.1 checklist sáu bước, §3.2 lịch sử, §5, §9). Quyết định: D12
(`04-decisions.md:544–547`), chủ repo chọn (a) `:570`. Chính sách đi kèm: owner duyệt phát hành riêng; `accept` của cha
hoặc push thành công **không** chứng minh đã deploy; rollback phải có bản ghi và probe mới. Số dòng là của HEAD `3b18be7b` [Đ].

## 0. Đã có [Đ] — kiểm lại trước khi làm (đo 07/12 13:50–14:05 trên máy này)

- Phát hành 0.16.11 làm tay qua script ở `/tmp/hv-rel-0.16.11/` (`stage.sh`: `git archive <commit>` → `npm ci
  --ignore-scripts` (gốc + herdview) → `scripts/build-release.sh` → `sha256sum -c SHA256SUMS`; `evidence2.sh`: herdview
  unit + `verify` full trong clone + chạy riêng file flake; `switch.sh`: kiểm `pin.conf` cũ → backup → ghi pin mới →
  `daemon-reload` → `restart` → health → rollback nếu không khoẻ). Không script nào trong repo; chứng từ nằm ở `/tmp`.
- `scripts/build-release.sh`: `NAME=herdgate-cloud-$VERSION` `:19`, tar cloud `:41`, `npm pack --ignore-scripts` `:49`,
  danh sách file `npm-pack-files.txt` `:52` (xong_stage xoá), `SHA256SUMS` `:53`; npm tarball **không** có `test/`
  (`package.json` `files` 50 mục, `bin/*.mjs` có) → không chạy suite từ tarball.
- Kho mẫu: `herdview/server/device-store.ts` (`viewStateDir` `:44` dùng `XDG_STATE_HOME`/`~/.local/state/herdgate/view`;
  ghi atomic `:92–135`: `mkdir 0o700`, temp `wx 0o600`, `rename`); `plugin/agents/server/report.mjs:36–55` cùng một mẫu
  (`flush: true`).
- Tag `v0.16.11` annotated (`git cat-file -t` → `tag`), `^{commit}` = `7d98c58af547c84929e839db6a84f94d259520b8`;
  `package.json` và `package-lock.json` (`version`, `packages[""].version`) tại tag đều `0.16.11`.
- Registry: `npm view @bom0792/herdgate@0.16.11 dist.shasum` = `1ab93c6bf7f7a8cefeb2344e4f98af6a29b4fb8b`,
  `dist.integrity` = `sha512-YKQn0pw14Xo…+bug==`, `dist.tarball` = `https://registry.npmjs.org/@bom0792/herdgate/-/herdgate-0.16.11.tgz`,
  `dist-tags.latest` = `0.16.11`, `time["0.16.11"]` = `2026-12-07T00:32:26.333Z` (giờ của registry — không lấy từ prose).
- Gate đang chạy: `systemctl --user show herdgate.service -p MainPID -p WorkingDirectory -p ActiveEnterTimestamp
  -p NRestarts -p FragmentPath` → `MainPID=2574867`, `WorkingDirectory=/home/bom/apps/herdgate-gate/herdgate-cloud-0.16.11`,
  `ActiveEnterTimestamp=Mon 2026-12-07 07:32:51 +07`, `NRestarts=0`; `readlink /proc/<MainPID>/cwd` = cùng thư mục;
  `package.json` trong thư mục ghim = `0.16.11`; pin là drop-in `~/.config/systemd/user/herdgate.service.d/pin.conf`
  (`ExecStart=` trỏ `…/runtime/cloud/main.js`) — **không** đọc nội dung drop-in vào kho (C31: unit có thể mang `Environment=`).
- Byte đang phục vụ (cục bộ, `curl --noproxy '*' -H 'Host: gate.phuongnb.io.vn' http://127.0.0.1:8833/…`): `/healthz` 200
  thân `ok` (thiếu Host → `wrong host`), `/index.html` 200, `/app.js` 200; sha256 `runtime/web/index.html` của bản ghim
  = sha256 byte lấy về (`111eb10a…`). Herdview công cộng (cửa sổ `act`, 7847) **không** nằm trong bản ghim — operator phục vụ
  `herdview/dist` của checkout (bản dựng 05:03 của `299d3619`); quan sát cho chủ repo, không sửa ở O9-3.
- CLI: `bin/herdgate.mjs` nhận lệnh theo chuỗi `cmd` (`:560–633`), helper là `.mjs` cạnh nó (`cloud-config.mjs`,
  `pi-skills.mjs`) — `.mjs` đi thẳng vào gói npm (`bin/*.mjs`), TS chỉ `src/cloud/**`, `src/protocol/**` mới được dựng
  (`tsconfig.cloud.json`). Test gốc chạy `.mjs` trực tiếp (`test/agents-review-index.test.ts:12`).

## 1. Kho (host, cục bộ, chỉ một người đọc được)

- Thư mục `$XDG_STATE_HOME|~/.local/state` + `/herdgate/release-proof/records/` (0700), một file mỗi release:
  `<releaseId>.json` (0600, ghi atomic như `report.mjs:36–55`, cap 256 KiB/bản ghi). `releaseId = rel_<commit 7 hex>_<version>`
  (deterministic; cùng SHA deploy lại lần khác vẫn chung một file — thêm một mục `deploys[]`).
- **Kho không ghi:** đường dẫn tuyệt đối (chỉ tên file/thư mục basename), nội dung unit/drop-in, biến môi trường, token,
  log thô, văn bản trả lời của agent. Mọi lệnh con có `timeout`; stderr không chép vào kho, chỉ `exit` + dòng đầu ≤ 200 ký tự.
- Đọc: `list` (theo cursor = `recordedAt` giảm dần), `show <releaseId>`; bridge (O9-4) chỉ đọc, whitelist như §2.

## 2. Hình dạng (JSON, `schema: "herdgate.release-proof.v1"`)

```
ReleaseRecord { schema, releaseId, repo: { origin (không user/mật khẩu), commit (40 hex), tag, package, version },
  firstRecordedAt, updatedAt,
  steps: StepProof[] (mỗi lần chạy thêm một mục — lịch sử giữ nguyên, không ghi đè),
  deploys: DeployRecord[] }
StepProof { step: "bump"|"tag"|"package"|"registry"|"deploy"|"probe",
  status: "pass"|"fail"|"pending"|"skipped", at, durationMs,
  expected: string|null, observed: string|null,          // hai giá trị so khớp nhau, in được
  source: { kind: "git"|"npm"|"tarball"|"file"|"systemd"|"http"|"owner"|"suite", ref: string },  // ref: commit, tag, URL origin, tên unit — không đường dẫn
  note: string|null, facts: Record<string, string|number|boolean|null> (≤ 40 khoá, giá trị ≤ 240 ký tự) }
DeployRecord { deployId (= `<environment>@<MainPID>`), environment, at, unit, facts (WorkingDirectory basename, ActiveEnterTimestamp, NRestarts, mainSha256),
  ownerApproval: { by, at, note } | null, rollbackOf: releaseId|null, probe: "pass"|"fail"|"pending" }
```
`pending` = chưa có nguồn (chưa approve, registry chưa thấy, chưa probe); `skipped` phải có `note` lý do. Một record chỉ
được gọi **"đang phục vụ, đã kiểm"** khi có `deploy` có `ownerApproval`, `probe` pass sau thời điểm `deploy.at`, và các
bước 1–4 pass. Không có bước nào tự publish, deploy, restart hay ghi pin.

## 3. Sáu bước — lệnh, mong đợi, quan sát, quy tắc

| Bước | Lệnh con (mỗi lệnh `timeout`) | pass khi | ghi |
|---|---|---|---|
| 1 bump | `git show <commit>:package.json`, `git show <commit>:package-lock.json` (đọc `version`, `packages[""].version`) | cả hai = `version` | không đọc working copy |
| 2 tag | `git rev-parse --verify <tag>^{commit}`, `git cat-file -t <tag>` | SHA đầy đủ = `commit` | `facts.annotated` |
| 3 package | `sha1sum`, `sha256sum`, sha512 base64 (`openssl dgst -sha512 -binary \| base64`), `tar -tzf \| wc -l`, `tar -xzOf <tgz> package/package.json`; cài sạch: giải nén vào tmp, `npm install --ignore-scripts --omit=dev` (timeout 600), `node <tmp>/package/bin/herdgate.mjs --version`; suite bắt buộc: `git archive <commit>` → tmp → `npm ci --ignore-scripts` (gốc + herdview) → `node --test "test/*.test.ts"` (gốc), `node --test "test/*.test.ts"` (herdview), `node scripts/verify.mjs --out <tmp>` (full) | sha1 = `dist.shasum` của bước 4 khi có; `--version` in đúng `version`; ba suite exit 0 và **0 fail** (fail = fail; flake phải chạy lại bằng lệnh riêng, thêm mục mới) | mỗi suite một `StepProof` riêng (`source.kind = "suite"`, `facts: tests/pass/fail/skipped/durationMs`, tên test fail ≤ 200); log chỉ giữ hash sha256 |
| 4 registry | `npm view <pkg>@<version> dist.shasum dist.integrity dist.tarball`, `npm view <pkg> dist-tags.latest time --json` | shasum + integrity = bước 3; `pending` khi E404 (chưa lan truyền), `fail` khi E403/E401 (quyền) hoặc digest sai | `facts.latest`, `facts.publishedAt` (giờ registry) |
| 5 deploy | `systemctl --user show <unit> -p MainPID -p WorkingDirectory -p ActiveEnterTimestamp -p NRestarts -p ControlGroup` (chỉ đúng danh sách thuộc tính này), `readlink /proc/<MainPID>/cwd`, sha256 `<pinned>/runtime/cloud/main.js`, `node -p` version trong `<pinned>/package.json`, sha256 file pin | cwd = thư mục bản ghim (so `realpath`, chỉ lưu basename), version = `version`; **`pending`** khi chưa có `ownerApproval` của môi trường đó | không bao giờ `systemctl cat`/`show` không `-p`, không đọc drop-in |
| 6 probe | với mỗi file `runtime/web/**` của bản ghim: GET `http://127.0.0.1:8833/<rel>` + `Host: <host>` (host là tham số, regex tên miền), sha256 byte lấy về; `/healthz` thân phải là `ok` | 200 + sha khớp **toàn bộ**; HTTP 200 một mình không phải bằng chứng | `facts: files, matched, mismatched, missing`, tên ≤ 20 file lệch |

Rollback: `rollbackOf` của một deploy = releaseId có `probe` pass gần nhất cùng môi trường **trước** `deploy.at`; một
rollback cũng là một deploy mới (ghi record + probe mới), không sửa record gốc.

## 4. CLI (mới, `bin/release-proof.mjs`, nối ở `bin/herdgate.mjs` bằng một nhánh `cmd === "release"`)

```
herdgate release record  [--repo <dir>] --version X --tag T [--commit C] [--tgz <file>] [--pinned <dir>] [--unit <name>] [--host <domain>] [--suites]   # chạy mọi bước có đầu vào, ghi kho, in bảng
herdgate release prove   <bước> <releaseId> [--tgz …] [--unit …] [--host …] [--rerun <suite>]                                             # một bước, thêm một StepProof
herdgate release approve <releaseId> --environment <env> --note "<văn bản của owner>"                                                   # ghi ownerApproval (by = user hệ thống)
herdgate release show <releaseId> · herdgate release list [--cursor <iso>] [--limit n] · herdgate release --help
```
Mọi lệnh con qua một `run(cmd, args, { cwd, timeout })` injectable (test dùng bản giả); `--repo` mặc định thư mục chứa
`bin/` (không dùng `git` của working copy cho bước 1–2: bước 1–2 đọc **đối tượng** của `commit`, bất kể cây bẩn).
Exit code: 0 khi mọi bước đã chạy pass; 1 khi có fail; **2 lỗi nhập**; **3 khi chỉ còn `pending`/`skipped`** (sửa 08/12 khi O9-3 xong: bản đầu ghi ngược 2/3; `--help`, README và DEPLOY.md theo bản này). Không lệnh nào ghi ngoài
kho và thư mục tạm (dọn trong `finally`).

## 5. Cổng nghiệm thu O9-3

`node --test test/release-proof.test.ts` xanh với fixture trong tmp: repo `git init` có commit + tag annotated; runner giả
cho `npm view` (E404/E403/digest sai/khớp), `systemctl show` giả, HTTP server cục bộ phục vụ byte khớp/lệch cho probe;
kho 0600/0700, ghi atomic, hai lần ghi không mất lịch sử; không đường dẫn tuyệt đối/tOKEN trong file (test quét regex).
`npm test` gốc không thêm fail (nền 754 = 738/0/16 sau O9-2); `node bin/herdgate.mjs --version` còn chạy; không đụng
`herdview/**`. Chạy thật **chỉ đọc** trên máy này với 0.16.11: bước 1, 2, 4, 5 (không approve → `pending`), 6 cục bộ;
bước 3 với `--tgz /tmp/hv-rel-0.16.11/out/bom0792-herdgate-0.16.11.tgz` **không** `--suites` (đã chạy tay lúc phát hành;
`skipped` + note). Mutant ≥ 12 của worker + mutant của Cha; mỗi mutant chết bởi một `not ok`.

## 6. O9-4 (đã giao, xong — luật như triển khai xem §10)

Bridge đọc `records/*.json`, RPC đọc `release.read { releaseId } | release.list { cursor?, limit? }`, whitelist như §2
(bỏ `facts` khoá chứa đường dẫn nếu lỡ có), UI `ReleaseChecklist` + `ReleaseHistory` theo `02-design-release.md` §3,
thiếu chứng từ → "chưa có nguồn". O9-5 gộp registry Agents + ReleaseRecord thành chỉ mục mốc.

## §7. O9-3 xong (Cha nghiệm thu 08/12 00:33 — `101a7193`, worker `0a709d78`)

| Mục | Kết quả [Đ] |
|---|---|
| `bin/release-proof.mjs` | §1–§3 như thiết kế: store atomic 0600/0700, `O_NOFOLLOW`, cap 256 KiB, stop-rule đường dẫn/secret/newline; sáu bước; `serving()` đúng câu §2 (bước 1–4 pass, ba suite pass, deploy có `ownerApproval`, probe pass sau đó). |
| `bin/herdgate.mjs` | đúng một nhánh `cmd === "release"` + 3 dòng help. |
| Lệch so với chữ §3–§4 (đã ghi trong code/`--help`) | `--rerun <suite>` không đi kèm `--tgz` (một lần chạy = một đếm); `prove deploy` chỉ ghi `DeployRecord` khi có `--unit`; `prove probe` bind `deployId` bằng cách đọc lại user manager hai lần (bỏ kết quả nếu `MainPID`/hash đổi giữa hai lần); `record` idempotent theo id và từ chối khi tag khác bản đã ghi; `record` không nhận `--suites` (suite luôn `skipped` + lý do); origin `git@host:path` → `https://host/path`, remote cục bộ → `null`; `PKG` hardcode `@bom0792/herdgate`. |
| Cha đo (clone `d46b744b` + 5 file; clone sạch `101a7193` 22/22) | `release-proof` 17/17 (14 worker + 3 Cha) + `release-shape` 5/5; `npm test` gốc **772 = 756 / 0 / 16**; chạy thật chỉ đọc 0.16.11 với HOME thật + `XDG_STATE_HOME` tạm: `record` exit 3, bump/tag/package/registry/probe pass (sha1 `1ab93c6b…`, 17/17 khớp, healthz ok), deploy pending "Chưa có ownerApproval.", `DeployRecord gate@2574867` (MainPID 2574867, `ActiveEnterTimestamp` 2026-12-07T00:32:51Z, `NRestarts` 0, `mainSha256`/`pinSha256`), `prove probe` bind `deployId`, `show` → "serving: chưa đạt: package" (ba suite skipped), `list --json` exit 0; bản ghi 0 khớp `/home/`, `/tmp/`, `token`, `npm_`, `Environment=`; không còn scratch. Với HOME tạm: không thấy `pin.conf` → deploy "Thiếu … hash bản ghim/pin", không có `DeployRecord` (đúng thiết kế: `configHome` theo HOME). |
| Cha sửa/thêm | `boundedFile` xuất ra + test cap/thư mục/symlink/thiếu; test env sạch của runner; test timeout/`maxBuffer` (lệnh treo chết < 4 s; 9 MiB bị chặn); lỗi không phải `InputError` in thêm `error.message` + test CLI (records 0500 → exit 1, stderr `EACCES`). Mutant Cha **20/21** chết (sống: bỏ `maxBuffer` — Node mặc định 1 MiB vẫn có giới hạn); worker 25/25. |
| Chưa đo | `--suites`/`--rerun` chạy thật (git archive + `npm ci`); Windows/macOS; `--system`; `approve` trên bản ghi thật (cấm theo brief); hai collector song song thật. |

Bản ghi thật của 0.16.11 do worker ghi 23:53: `~/.local/state/herdgate/release-proof/records/rel_7d98c58_0.16.11.json` (0600). Việc nối tiếp: O9-4 (bridge đọc + UI), O9-5.

## §8. Chạy thật `--suites` cho 0.16.11 (Cha, 08/12 04:08–04:42, `XDG_STATE_HOME` tạm) — **chưa đạt** [Đ]

`release record --repo … --version 0.16.11 --tag v0.16.11 --tgz … --suites` → exit 1 sau 6,5 phút (bản ghi tạm
`/tmp/hv-o93-real/record.json`, không đụng kho thật): bump/tag/tarball/registry pass (sha1 `1ab93c6b…` như 07/12), ba suite
**đều fail**: `root-unit` 741 = 721 / 4 fail / 16 skip (357 s); `herdview-unit` 998 = 994 / 3 fail / 1 skip; `verify-full` exit 1
sau 67 ms, không có `report.json`. Làm lại tay trong `git archive` cùng commit (`/tmp/hv-o93-arch/`): `verify.mjs:143` gọi
`git rev-parse --show-toplevel` → crash vì bản xuất không có `.git`; `#180`, `#396` (`git ls-files`) và `kit-conventions` C1
cùng lý do; `#525` `plugin/server/index.mjs serve` → `Cannot read properties of undefined (reading 'replace')` và `#124`, `#496`
(15 s) chỉ đỏ dưới tải (5 worker cùng chạy test; `#525` đạt khi chạy riêng) — bản tay treo sau test 540 tới hết 1500 s.
`prove package --suites` → exit 2 "Unexpected or repeated option" (đúng help: suite chỉ đi với `record`). Kết luận: chuẩn bị
môi trường bằng `git archive` là sai đơn vị (C37) — lát **D2** (`docs/specs/2026-12-08-herdview-old-fails/D2-release-suites-clean-checkout.md`,
worker `a6fcf37d`): clone chia sẻ của commit thay cho archive, lỗi có chữ ở `serve`, đo flake; 2 fail cũ tại `7d98c58a` chỉ hết từ
bản phát hành kế (D1 sửa trên `main`). Ghi `approve` cho bản ghi thật: chưa làm (cần lời chủ repo cho từng bản).

## §9. D2 xong — `--suites` chạy trên clone chia sẻ của commit (Cha nghiệm thu 08/12 08:38 — `801db0c7`, worker `a6fcf37d`) [Đ]

`bin/release-proof.mjs` `prepareTree()` (:585): `git clone --quiet --shared --no-checkout` → `checkout --quiet --detach <commit>` → kiểm
`rev-parse HEAD` = commit (:595) và `status --porcelain` rỗng (:598) → `npm ci --ignore-scripts` ở gốc và `herdview/`; sai commit hoặc cây
bẩn → fail **trước** khi chạy suite, `facts.checkout: "shared-clone"` ở cả lối pass lẫn lối fail; không `worktree add`, không ghi `.git` của
kho gốc. Tên suite lỗi của `verify-full` đọc `j.suite` (trước đọc `j.name` → "(name omitted)"). `plugin/server/index.mjs:388`: publisher
thiếu `HERDGATE_URL`/`HERDGATE_ROOM_TOKEN` → lỗi nêu tên khoá + `pair` (trước: TypeError ở :385 = #525). Ba race trong **test gốc** (không
nới assert): `test/loop-status-op.test.ts:38,91` đợi hello thật của gate giả (socket mở ≠ handshake xong); `test/pi-wake.test.ts:464,475`
ack do helper con của `pane run` ghi (ack test tự ghi bị `rmSync` của `arm` ăn mất dưới tải); `test/plugin.test.ts:55` `envFor()` không rò
`HERDGATE_PUBLISHER_CHILD`/`_SUPERVISOR`. Cha sửa #124 (`test/agents-plugin.test.ts` "history tells the handoffs": đợi `accepted` rồi đọc,
hai cạnh đầu so bằng `slice(0, 2)`) và thêm assert `facts.checkout` ở lối pass (mutant M8 sống).

Clone sạch `218d758d` + 8 file (env sạch, loadavg 0,8–1,2): 4 file test 51/51; root `--test-concurrency=1` **779 = 763 / 0 fail / 16 skip**
(11 min 39 s — lần đầu 0 fail kể cả `uplift`, #124, #496, `loop.status`); mutant Cha trên `release-proof.mjs` **8/8** chết.

**Chạy thật lần 2** (Cha, 08:25:50–08:37:24, `XDG_STATE_HOME` tạm, commit `7d98c58a`, cây scratch HEAD đúng + sạch — đo giữa chừng): bump/
tag/tarball/registry pass; `root-unit` 741 = 723 / **2 fail** (#124, `loop.status` — đã sửa trên `main`) / 16 skip, 347 s; `herdview-unit`
998 = 995 / **2 fail** (hai assert cũ của D1) / 1 skip, 31 s; **`verify-full` 39 job = 36 pass / 0 fail / 3 skip, exit 0, 311 s**. Bốn fail
còn lại đều là test đã sửa trên `main`, không phải lỗi sản phẩm → tại `7d98c58a` cổng vẫn phải đỏ; bản ghi thật `rel_7d98c58_0.16.11` vẫn
"chưa đạt: package" là đúng. `git worktree list` và `.git/worktrees` của kho gốc không đổi trước/sau.

Cổng chạy được thì thấy ngay việc nó sinh ra để thấy: `verify-full` ở HEAD ra **2 fail** → `85ef006e` — `roster-firefox.mjs:101` (từ O9-2
board đọc một trang `agents.review` lúc mount; test cho phép 4 đọc, lần sửa cuối `070e78c8` trước O9-2; đỏ 2/2 cả khi chạy riêng ở
`8b7162ae`, `48849dcf`, `218d758d`) và `review-queue-firefox.mjs:251` (đọc chữ sheet trước khi reply vẽ — chỉ đỏ dưới tải). Sau sửa: hai
suite riêng 2/2 ×2; `verify-full` ở HEAD 39 job = **38 pass / 0 fail / 3 skip, exit 0** (5 min 32 s). Bài học C43.

**Hai collector `verify` song song — đã sửa `5c1a111b`** (08/12 09:45): Vite 8.4.0 giữ khoá lệnh theo project ở `<cacheDir>/lock`
(`vite/dist/node/cli.js:741`); hai cấu hình Vite nhận `cacheDir` từ `HV_VITE_CACHE_DIR`, `verify.mjs` đặt `<out>/vite-cache/<build>` cho
mọi `vite build` và `vite preview`. Đo: hai `vite build` song song không env → 2/2 vòng một bên exit 1; có env riêng 3/3 vòng pass; hai
`verify --only` đồng thời trong một checkout 4/4 exit 0. `verify-runner.test.ts` 17 → 19, mutant Cha 5/5.

**Chạy thật lần 3, ghi vào kho thật** (Cha, 09:19:00–09:30:41, không `XDG_STATE_HOME` tạm, theo lời chủ repo "chạy tiếp cả A"): bản ghi
`rel_7d98c58_0.16.11` nay 19 mục — ba suite thay `skipped` bằng kết quả thật: `root-unit` 723/2 (#124, `loop.status`), `herdview-unit`
995/2 (D1), `verify-full` 36/0/3 exit 0; exit 1 → "chưa đạt" là đúng. **Không `approve`:** `release approve`
(`bin/release-proof.mjs:866–878`) không kiểm điều kiện — chỉ thêm một mục `deploy` pass mang lời chủ repo; với bản ghi này nó ghi một sự
duyệt trái sự thật (ba suite không pass tại `7d98c58a`). Bản đầu tiên có thể duyệt = bản phát hành kế, khi `record --suites` xanh tại
commit của nó. **Đã làm A3 `289b7908` (08/12 20:05):** `approve` từ chối exit 2, nêu từng bước — proof mới nhất không-suite của bump/tag/package/registry phải pass; suite gom theo tên, mới nhất mỗi tên pass, ≥ 1 tên; từ chối trước `save`, không cờ bỏ qua. `test/release-proof.test.ts` 28/28, mutant 10/10; trên bản ghi thật (đọc chỉ-đọc qua `approveBlockers`) lý do = `suite root-unit: fail; suite herdview-unit: fail`. Chưa: Windows.

## §10. O9-4 xong — phát hành đọc được từ Herdview (Cha nghiệm thu 08/12 11:47 — `a67b6307`, worker `a2814f19`) [Đ]

Hai RPC đọc do **adapter** trả lời trên host (`adapter/tui-backend.ts:227` trả `#releases.call` trước mọi lời gọi Herdr;
`adapter/release-records.ts` đọc kho §1), hình dạng dây là protocol thuần `src/lib/protocol/release.ts` (517 dòng) vào
`TUI_READ_METHODS` (`hv.ts:22,121`). UI: khối `ReleaseHistory` **trong tab History** của panel Git (`components/release/`, tải lười
cùng `PaneGit` — không có tab thứ 6) + sheet `ReleaseChecklist` theo đúng `releaseId`; 49 khoá `ux.release.*` mỗi ngôn ngữ.

Luật như brief, cộng những gì đo ra thêm (từ đây là contract):
- `verified-serving` cần **cả hai**: bản ghi deploy có `ownerApproval` và `probe: "pass"`, **và** một bước `probe` pass sau
  `deploy.at` gắn `facts.deployId` (`release.ts:371–380`, đúng câu `bin/release-proof.mjs:353`). Mutant bỏ một trong hai đều chết.
- Chỉ **file thường** ≤ 256 KiB mới được mở: `statSync` → `isFile()` + size, rồi `open(O_RDONLY|O_NOFOLLOW)` (`release-records.ts:64–67`).
  Cha đo: một FIFO mang tên bản ghi làm `openSync` chờ mãi mãi; adapter chạy đồng bộ trên vòng sự kiện của bridge nên không timer nào
  trong tiến trình cứu được (mutant treo cả bộ test 900 s — C44; test nay đo ở tiến trình con, giết sau 5 s).
- Kho **tự** từ chối mọi method không phải hai lệnh đọc (`release-records.ts:154` → `invalid`): bridge đã chặn qua `classify`,
  nhưng probe của Cha gọi thẳng `store.call("release.approve")` nhận `ok: true` như một lệnh đọc trước khi có dòng này.
- File lạ/hỏng/quá khổ → bỏ và **đếm** `skipped` (list mang `skipped`, UI nói "mấy bản ghi không đọc được"), không trả chuỗi lỗi từng
  file — tên file là dữ liệu của kho. Tên file đúng regex **và** `releaseId` trùng tên: hai cổng; mutant nới regex sống vì cổng hai đã
  chặn — Cha ghim cổng một bằng test riêng.
- **Mất kết nối (đo trong trình duyệt):** host cục bộ đang tái nối thì shell **tháo cả workbench** ("Connecting… · Showing what this
  browser saw last") — khối không được vẽ, không nhãn nào còn nói "đang phục vụ"; bridge sống lại trên cùng cổng → panel Git + tab
  History được khôi phục, khối mount lại và đọc **đúng một** `release.list`, rồi im. Nhánh `offline ⇒ "Observed only"` trong khối dành
  cho host có pane còn được vẽ khi mất kết nối (host fleet, `HostContext`) — chỉ có unit test (`releaseStatusView`; hook không gọi khi
  offline), **chưa** có bằng chứng DOM.
- Mỗi `release.list` là một `readdir` + stat mới (≤ 200 file), không cache.

Đo (clone sạch `5dcf241e` + 17 file, env sạch): `tsc` 0; unit **1137 = 1136 / 0 fail / 1 skip** (1107 + 27 worker + 3 Cha);
`verify --only release,share,ux-views,ux-overlay,fit` 5/0; full `verify` **39 pass / 0 fail / 0 timeout / 3 skip** hai lần (334 s bản
worker, 339 s bản cuối); suite `release` bản có bước rớt/nối lại 25–27 s. Mutant Cha: unit **22/22** chết, suite **4/4** chết (timer
refill; sheet đọc bản khác; limit 50; nút Approve); worker tự đo 10/10. Kho thật: `list` 1 hàng `failed`
[`package/root-unit`, `package/herdview-unit`], `read` 19 bước; đầu ra không chứa `/home/`, `/tmp/`; sha256 + mtime + size + mode từng
file không đổi trước/sau. Số học trong reply của worker ("17 + 8 + 2 = 30") là 27; số đo 1134 vẫn đúng.

## §11. O9-5 xong — chỉ mục mốc của máy này (Cha nghiệm thu 08/12 14:15 — `c7e13d0c`, worker `259e9e3a`) [Đ]

Một RPC đọc `milestone.list` do **adapter** trả lời trên host (`tui-backend.ts:249` trả `#milestones.call` trước mọi `#connect()`
— test bridge: không socket Herdr vẫn có câu trả lời), **không có UI** (O9-6), không có RPC ghi. Hai nguồn đều ở máy này, gộp trên
host; hình dạng dây là protocol thuần `src/lib/protocol/milestones.ts` (572 dòng) trong `TUI_READ_METHODS` (`hv.ts`):
- **Agents**: nửa thuần `plugin/agents/server/milestone-index.mjs` (128 dòng, `milestonesOf({ reports, live })`), hàm có trạng thái
  `control.mjs:2136 milestoneIndex()` dùng chung `gatherReports()` (`:2097`) với `reviewIndex()` (`:2126`) — `review-index.mjs`
  và test cũ không đổi. Herdr không được hỏi, không ghi. `subagents.ts:198` `milestoneIndex()` đi qua hàng đợi như `agents.*`.
- **Phát hành**: adapter đọc kho §1 bằng reader chỉ-đọc của O9-4 (`adapter/milestones.ts`).

Luật như brief, cộng những gì đo ra thêm (từ đây là contract):
- 7 kind: `request` (`startedAt`, `milestone-index.mjs:54`), `verdict` (`verdict.at`, `:62`), `verify` (`verification.finishedAt`,
  `:71`), `release.recorded/proof/deploy/approval` (`protocol/milestones.ts:166`). `at` chỉ là thời khắc ai đó ghi: thiếu → không
  dòng, **đếm** `source.skipped` — máy này 12/187 request còn sống ngày 26/11 chưa có `startedAt`; không đoán bằng `phaseAt`/`Date.now()`.
- `hostId` = 16 hex đầu SHA-256 của giống theo thứ tự env `HERDGATE_HOST_ID` → `/etc/machine-id` → `os.hostname()`
  (`hostIdSource`); giống thô không rời host. Máy này [Đ] `4107fb0e1a7c26d4` = sha256(machine-id)[:16].
- Keyset `<at-ms>:<id>` mới nhất trước; **không** có lỗi "unknown cursor" (khác `review-index.mjs:98`: mốc chèn giữa hai trang
  không làm hỏng trang sau). `limit` 1..200 mặc định 50; trang > 200 dòng → `invalid` phía thiết bị (worker bắt bằng mutant: cắt
  im lặng 355 → 200 với `nextCursor: null`). Dòng 12 khoá whitelist; chi tiết = `agents.report`/`release.read` theo đúng id; nguồn
  mất → dòng mất.
- **Cha bắt thêm (test lẫn mutant của worker đều không thấy, reproduced trước khi sửa):** `deployId` thật của CLI là
  `<environment>@<MainPID>` (`gate@2574867`), đi vào `id` của dòng deploy/duyệt nên vào con trỏ; regex con trỏ cũ không nhận `@` →
  `toMilestonePage` đọc `nextCursor` thành `null` → phân trang **im lặng kết thúc** ở dòng deploy (10 mốc phát hành: trang kết
  thúc ở deploy trả `nextCursor: null`, chỉ thấy 9/10). Fixture của worker dùng `dep_1` (C45). Sửa: `CURSOR` nhận `@` (`:66`);
  chỉ deploy đúng ngữ pháp CLI mới thành dòng (`DEPLOY_ID` `:50`), cái khác **đếm** vào `release.skipped` qua `skippedDeploys()`
  (`:212`, `mergeMilestones` `:275`) — không im.
- `sourceRef` giống đường dẫn tuyệt đối (`/…`, `~/…`, `C:`, `..`) → `null` ở **cả hai phía** (`REF_NAME` `:52`, `sourceRefOf`;
  `fromAgentMoment` `:134`, `toMilestoneRow` `:492`); dòng vẫn giữ.
- Bundle cũ (không `milestoneIndex`) → `subagents_unavailable` "no milestone index yet: install the new bundle" đi **qua**
  `milestone.list` thành lỗi (`subagents.ts:200–201`, `adapter/milestones.ts:93` rethrow) — màn nói "cần cài bản mới", không
  phải "máy này không có mốc" (mutant Q16 bỏ dòng này sống: test của worker chỉ chứng minh `subagents.milestoneIndex()` từ chối —
  thêm assert nối hai nửa bằng module thật). Mọi lỗi Agents khác → nguồn rỗng + một dòng log máy, dòng phát hành vẫn đủ (`:95–96`).
- Nguồn Agents vắng (`agents: null`, backend không có socket Herdr) → nguồn rỗng, không lỗi; kho thiếu → đếm `missing`.
- Plugin 0.12.1 → **0.13.0**; `install.mjs:13` assets += `milestone-index.mjs` (tiền lệ O9-2 `4d854704`).

Đo (clone sạch `5bfa78c9` + 15 file, env sạch): `tsc` 0; herdview unit **1161 = 1160 / 0 fail / 1 skip** (1137 + 21 worker + 3
Cha); root `--test-concurrency=1` **789 = 773 / 0 / 16** (779 + 10) — một lần `web-pair-phone.test.ts:624` đỏ `no message in
time` (5,1 s) khi chạy song song với probe, chạy riêng 22/22 và lần cuối 789/0 → flake thời gian, ngoài file O9-5; full `verify`
**39 pass / 0 fail / 0 timeout / 3 skip** hai lần (337 s bản worker, 336 s bản cuối). Mutant Cha **20/20** chết, worker tự đo
10/10. Probe chỉ-đọc trên dữ liệu thật (registry chép sang state tạm vì `Store` mở DB bằng đường ghi; kho thật qua reader):
`milestoneIndex()` 57 ms; **355 dòng qua wire trong 2 trang** (200 + 155) = request 271 / verdict 72 / verify 1 / recorded 1 /
proof 9 / deploy 1 (approval 0 — kho thật chưa có); mới nhất trước; không `/home/`, `/tmp/`, hostname; lọc theo `requestId`;
tham số sai → `invalid`; 515 file state (sha256 + mtime + size) không đổi.
**Chưa:** `agents install` chưa chạy (bundle 0.13.0 chưa trên máy — adapter live chưa trả `milestone.list` cho tới khi chủ repo
cài); `hostId` mới chứng minh bằng test + một máy; chưa có UI (O9-6).

## §12. O9-6a xong — chuỗi số liệu theo ngày `metric.series` (Cha nghiệm thu 08/12 15:55 — `eb2eb927`, worker `8fa33d8c`) [Đ]

Một RPC đọc `metric.series { from, to, zone }` do adapter trả lời trên host — cùng đối tượng backend với `milestone.list`
(`adapter/tui-backend.ts:251` route trước mọi `#connect()`; `hv.ts:129` vào `TUI_READ_METHODS`), **đếm chính các dòng mốc của
O9-5** trong cùng một lần gom (`adapter/milestones.ts:107–143`: một `now` cho cả lời gọi, gom một lần, rẽ nhánh ở `:142`) — hai
câu trả lời không thể nói khác nhau về chuyện dòng nào tồn tại. Protocol thuần `src/lib/protocol/series.ts` (405 dòng). Không UI
(O9-6b), không đổi plugin (0.13.0 giữ).

Luật như brief, cộng những gì đo ra thêm (từ đây là contract):
- Tám số liệu cố định, thứ tự cố định (`METRICS` `:39`, bảng `RULES` `:60`): `verify.verified/failed/partial` (kind `verify`, đúng
  chuỗi; `dry_run`/`unbound` không là lần chạy), `verdict.accept/reject/open` (`need evidence` + `defer`), `release.recorded` (mọi
  trạng thái), `release.probed` (`release.deploy` **và** `status === "pass"`; không đếm tag, không đếm deploy chưa/quả probe).
- Ngày của dòng = ngày của `at` theo `zone` phút, không DST (`dayKey` `:102`); `from`/`to` là ngày có thật (`isDayKey` `:115` đi vòng
  qua `Date` để `2026-02-30` không tràn thành 02/03); `from ≤ to ≤ hôm nay(zone, now)` (`:182`); `to − from ≤ 91` (≤ 92 ngày);
  sai → `invalid`, không kẹp. `days` = **mọi** ngày, kể cả ngày 0.
- `null` ≠ 0 (`measured` `:251`): nguồn không có dòng, kho `missing`, hoặc ngày đứng trước `coveredFrom` (dòng cũ nhất của **từng**
  nguồn) → `null`. `complete` (`:258`) = `false` khi `skipped > 0` của nguồn đó · ngày `coveredFrom` · hôm nay · và cả ngày `null`
  (giả định [T] của worker, Cha giữ: "chưa biết" không thể là "đã đủ") → số kèm `complete:false` đọc là **≥ n**.
- Không cursor (khác D13, có chủ đích): cửa sổ tường minh, không trạng thái ẩn; lùi trang = phía gọi đổi `from`/`to`. Không cache.
- Thiết bị đọc lại `toSeriesPage` (`:319`): đúng 10 khoá gốc, `metrics`/`units` đúng bảng, `days` liên tiếp đúng `from..to`, mỗi
  ngày 3 khoá, `values` đúng 8 khoá `number | null` không âm, `source` đúng bộ khoá — sai chỗ nào → `invalid`, không vẽ nửa vời.
- Bundle cũ → `subagents_unavailable` đi qua `metric.series` như `milestone.list`; nguồn Agents chết vì lý do khác → Agents `null`,
  phát hành vẫn đếm; kho `missing` → phát hành `null`.

Đo (clone sạch `0c1930bc` + 8 file, env sạch): `tsc` 0; herdview unit **1191 = 1190 / 0 fail / 1 skip** (1161 + 29 worker + 1
Cha); root `--test-concurrency=1` **789 = 773 / 0 / 16** (không đổi); full `verify` **39 pass / 0 fail / 0 timeout / 3 skip** hai
lần (335 s bản worker, 335 s bản cuối). Mutant Cha **24/24** chết (26 áp dụng: "nguồn không có dòng vẫn coi là phủ" và "thiết bị
cho thừa khoá" là mutant tương đương — `"…" >= null` luôn false, thiếu khoá bị các kiểm trường sau bắt); con "adapter gọi `now()`
hai lần" sống lúc đầu (đồng hồ test cố định) → thêm test "một đồng hồ cho cả lời gọi"; worker tự đo 15/15. Probe thật chỉ đọc qua
**loader của adapter** (bundle 0.13.0 đã cài, registry chép sang state tạm, kho thật qua reader): 76 ms; 12 ngày 27/11–08/12
(+07), dây 3 474 B; **0 sai lệch** so với bucketing độc lập 358 dòng `milestone.list`; 03/12: Agents `0`, phát hành `null`;
`complete.agents = false` mọi ngày (`skipped` 12 — vĩnh viễn trên máy này tới khi registry gc), `complete.release = false` ở 07/12 (ngày `coveredFrom` của kho) và 08/12 (hôm nay) — chưa có ngày nào giữa hai cái đó nên chưa có ngày `true` của nguồn release (Cha sửa 16:40: dòng này từng ghi sai "từ 08/12");
`to` tương lai / 93 ngày / `zone` 841 → `invalid`; `zone` 0 ≠ +420 ở 06–08/12; không rò. Cha sửa thêm: hai chú thích.
**Chưa:** đường live qua `subagents.ts` + socket Herdr thật (adapter chứng minh bằng unit test); zone khác +420 chưa có client
thật; UI (O9-6b). **Quy trình:** lượt làm việc cuối của worker là lượt **chủ repo gõ tay** (sau khi Cha đóng/resume sang max) →
không có request/report/verdict; nghiệm thu từ transcript `…/pi/8fa33d8c-…/2026-12-08T07-20-01-497Z_….jsonl` (reply 6 345 ký tự,
`stop` 15:06:53) + cây làm việc — lý do viết brief A2 `docs/specs/2026-12-08-agents-queue/pane-turn.md`.
