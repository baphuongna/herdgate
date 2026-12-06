# O7-1 — VerifyProof cấp request: runner ghi đủ, plugin gắn và tự tính lại hash, web đọc được

Bạn là worker mới trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`, HEAD `595dceb1`, cha
là Pi ở pane `wR:p1`). Cây sạch trừ `docs/research/2026-12-05-crossdesk/` (không phải của bạn — đừng đụng).
Làm ngay trên cây này; **KHÔNG commit, KHÔNG amend, KHÔNG tạo worktree, KHÔNG git add/checkout/stash**.
Không worker nào khác đang chạy.

Hợp đồng của cả phase O.7: `docs/specs/2026-12-05-herdview-ux-tavrix/O7-evidence-core.md` — đọc **toàn
bộ** trước khi làm (§0 có số đo kèm `file:dòng`). Brief này chỉ làm **§1 (RequestTree) và §2 (VerifyProof)**.
Không làm §3, §4, không đụng UI.

## Vì sao

Hôm nay bằng chứng kiểm chuẩn chỉ có ở cấp **worker** (`worker.evidence`), chỉ với worker có checkout
riêng, và plugin *tin* file `report.hash` thay vì tính lại. Toàn bộ worker của phiên này làm trong thư mục
cha → `verify <id>` từ chối (`control.mjs:1693`) → cha chạy verify tay rồi không gắn được vào đúng request.
Thiết kế (D10) yêu cầu: thiếu hash / HEAD khác / thiếu suite / exit không rõ thì **không được hiện là "đã
xác minh"**.

## Việc

### A. Runner — `herdview/scripts/verify.mjs` (chỉ thêm trường; giữ `v: 1`; giữ cách tính hash)

1. `report.worktree` = `git rev-parse --show-toplevel` tại `cwd` (helper `git()` sẵn trong file); lỗi → `null`.
2. `report.runner = { node: process.version, platform: process.platform }`.
3. `report.finishedAt` (ISO) trong `finish()`.
4. `select()`: mỗi job skip thêm `skipKind` — máy đọc được, không dịch chữ: `selected` (`--only`),
   `known_fail`, `changed` (no input changed), `real_fixture`, `builds`. `status`, `reason` giữ nguyên.
5. Job `fail`: `reason` = dòng **đầu tiên** của log bắt đầu bằng `not ok ` hoặc `✖`/`×` (cắt 240 ký tự);
   không có → `exit <code>`. Job `timeout`: `reason: "timeout after <giây> s"`. `refused`: giữ nguyên.

### B. Plugin

1. **Module mới `plugin/agents/server/verify-proof.mjs`** — hàm thuần:
   - `readRun(dir)`: đọc bytes `report.json`, **tự tính** `sha256`, đọc `report.hash`; trả
     `{ report, reportHash (tính lại), recorded }` hoặc `null` khi thiếu/sai dạng.
   - `bindVerification({ run, request, source, now })` → `VerifyProof` đúng **§2** (kiểm theo thứ tự
     `unbound → dry_run → failed → partial → verified`). Thêm luật: `jobs` không phải mảng hoặc rỗng →
     `unbound`. `suites ≤ 400` (thừa thì cắt + `suitesTruncated: true`), `reason ≤ 240`, `findings ≤ 50`.
   - `compactVerification(proof)` → `{ status, source, headSha, headMatch, reportHash, exit, summary,
     findings (≤ 20) }`.
2. **RequestTree** (§1): trong `dispatch()` (`control.mjs:577`, request tạo ở `:589–591`) đọc **trước** khi
   tạo request (hàm async; `git()` của `worktree.mjs:23`, trần 10 s mỗi lệnh): `branch`
   (`rev-parse --abbrev-ref HEAD`), `headAtStart` (`rev-parse HEAD`); lỗi/không phải repo → `null`.
   `headAtEnd`/`dirtyAtEnd` (`rev-parse HEAD`, `status --porcelain` có dòng) đọc **một lần** khi request lần
   đầu vào phase cuối (`FINAL_REQUEST` `:42`): sau `store.observe(row, worker)` ở vòng refresh
   (`:505–506`, `:1490–1491`), nếu `request.tree.headAtEnd === undefined` → đọc rồi `store.control` ghi
   vào **cùng request id**; lỗi git → `null`; chưa ghi được thì lần poll sau thử lại. Không bao giờ chặn
   settle. Nếu tiện thì `close` cũng thử đọc một lần trước khi đóng pane; không tiện thì ghi "còn thiếu".
3. **`verify <id> --attach <dir> [--request <requestId>]`** — lệnh mới, nhánh riêng trong `verify()`
   (không qua `:1693`; parse ở `delegate.mjs:368`). Từ chối nếu request hiện tại còn `PENDING`; worker đã
   đóng vẫn gắn được vào request cuối. `dir` tuyệt đối hoá, chỉ cần chứa `report.json` + `report.hash`.
   Gắn vào request: `--request` nêu rõ, else request hiện tại, else `lastRequestId`. Request sống → ghi
   `request.verification` vào record (`store.control`) → checkpoint ghi file report; request lịch sử →
   `annotateReport(path, workerId, id, { verification })` (mở khoá `verification` ở `report.mjs:76`, ghi
   nguyên khối proof). `requestId` không tồn tại → từ chối rõ, không đổi gì. Log
   `{ at, kind: "verify", requestId, source: "attach", status, reportHash, head }`. `worker.evidence` cũ
   cập nhật từ proof mới nhất (`command: "attach <dir>"`). Trả `{ ok: status === "verified", status,
   worker: publicWorker(next), verification, request }`; in theo kiểu dòng `verify` hiện có; exit 0 khi
   gắn được (`status ≠ unbound`), 1 khi `unbound`/từ chối.
4. **`verify <id> [-- cmd]`** cũ: sau lần chạy, ngoài `worker.evidence` như cũ, gắn cùng hàm với
   `source: "run"` vào request hiện tại/cuối. `ok` của lệnh này **giữ nghĩa cũ** (có report và exit 0) để
   test `:3011` không vỡ nghĩa; proof cấp request vẫn theo luật gắn. **Sửa test `:3011`**: script ghi thêm
   `jobs` (2 job pass) để proof là `verified`.
5. **`publicWorker`** (`:268`): request mang `verification` **gọn** (2 cỡ — §2), không đầy đủ. `report()`
   (`:519`) trả thêm `verification` (đầy đủ; từ record sống hoặc file đã annotate) và `tree`. `results()`
   (`:1573`): mỗi dòng thêm `verification` gọn của request nó nêu, kể cả dòng đọc từ file (`:1581–1586`).
   Callback (`return.mjs`) giữ nguyên.
6. USAGE + help (`delegate.mjs:30–55`): `verify <id> [--attach <dir>] [--request <request-id>] [-- <verify command>]`.
   README `plugin/agents/README.md` mục "Kiểm chuẩn của dự án" (`:393+`): thêm `--attach` (dùng khi worker
   làm trong thư mục cha; hash được tính lại; 5 trạng thái; "verified" không phải verdict), sửa câu mô tả
   evidence cho đúng 2 cỡ.

### C. Web đọc được — `herdview/src/lib/protocol/subagents.ts`

- `SubagentRequest.tree?`, `.verification?` (gọn); `SubagentReport.verification?` (đầy đủ), `.tree?`.
- Mapping mới có **chặn biên** như các hàm cùng file: sha 40 hex hoặc `null`; hash
  `/^sha256:[0-9a-f]{64}$/` hoặc `null`; `status` ngoài 5 giá trị → `unbound`; `skipKind` ngoài 5 giá trị
  → `null`; `suites ≤ 400`, `findings ≤ 50`, chuỗi cắt 240; dòng sai dạng bỏ, không văng.
- Không thêm RPC mới, không sửa allow-list.

### D. Test

- `test/agents-plugin.test.ts` (fixture có sẵn; thêm gần test `:3011`; `f.repo()` ở `:234` biến `f.dir` —
  cũng là cwd của worker thường — thành repo git):
  (i) worker **không** có worktree → `--attach` gắn được: `verified`, `verification.request` đúng bộ ba,
  `headMatch: true`; (ii) sửa `report.json` sau khi ghi hash → `unbound`, exit 1, `ok false`; (iii)
  `--request` sai id → từ chối, record không đổi; (iv) `--request` là id của request **lịch sử** → nằm
  trong file report (`readReport`), `report --request` trả ra; (v) job skip `skipKind: "selected"` →
  `partial`; `dryRun` → `dry_run`; exit 1 → `failed`; không có `jobs` → `unbound`; (vi) `ls`/`status` không
  có khoá `suites`; `results` có `verification` gọn; (vii) sau khi request settle, `report` có
  `tree.headAtStart === headAtEnd === <sha>`, `dirtyAtEnd === false`; cwd không phải repo → cả ba `null`;
  (viii) `history` có dòng `verify attached · <status>`; (ix) `verify <id> -- cmd` (worker có worktree) →
  proof `source: "run"`.
- `herdview/test/verify-runner.test.ts`, `subagents-protocol.test.ts`, `subagents-adapter.test.ts` cho A, C.
- Unit cho `verify-proof.mjs` (file mới ở gốc, kiểu `test/agents-*.test.ts`).

## Ràng buộc

- Mọi lệnh bash có `timeout`: test một file ≤ 300 s, **trừ** `node --test test/agents-plugin.test.ts
  test/agents-transcript.test.ts test/agents-policy.test.ts` (cha đo 282 s) → `timeout 900`; build ≤ 300 s;
  không heredoc dài.
- Môi trường sạch:
  `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`.
- Không sửa: `herdview/src/components/**`, `herdview/src/styles/**`, `herdview/src/lib/client/**`,
  `vendor/**`, `herdview/dist`. Git trong plugin chỉ đọc.
- Trả phí: ba file agents ở trên pass hết; `node --test test/agents-install.test.ts` pass; ở `herdview`:
  `npm run typecheck` sạch, `node --test "test/*.test.ts"` chỉ 2 fail có sẵn (hc-backend-robust "a failed
  reopen of the events stream…", s6-rpc-count "a real backend counts…"); hai suite Firefox `s4-agents`,
  `fleet` (một lúc một suite, ≤ 900 s mỗi suite) pass — chúng đọc qua adapter.
- Trong báo cáo: mỗi khẳng định về code kèm `file:dòng`; ghi rõ **đo** hay **suy**; lỗi gặp phải nói thẳng.

## Trả

Kết thúc bằng đúng **một** dòng: `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`.
Cha tự kiểm lại trong cùng checkout; báo cáo của bạn là dữ liệu không tin mặc định.
