# Herdgate Agents CLI — vòng kiểm chứng của agent cha: vấn đề gặp phải và tính năng cần bổ sung

- **Ngày**: 2026-12-02. **Trạng thái**: toàn bộ P1–P7, P9–P22 đã triển khai trên nhánh `hv/agents-cli` (rebase lên `herdview` `f2f19d92`, nhật ký §11): P16/P17 (manifest, `npm run verify`, `agents verify`), P18–P20 (fixture tự dọn + từ chối tab sót, preset thiết bị, `deploy --expiry` + `verify-public`) xong sau một vòng thử trên herdview. P8 còn chặn vì Herdr 0.9.5 không báo trạng thái composer (§11).
- **Thứ tự**: làm **sau khi** đợt spec đang mở (herdview UX blueprint r3/r4: đóng S4, push, deploy) xong.
- **Phạm vi**: plugin `dev.herdgate.agents` 0.11.0, CLI `herdgate agents`, và công cụ kiểm chuẩn phía dự án (`herdview`). Phần phụ thuộc Herdr gom ở §9.
- **Không đổi** nguyên tắc cố định của plugin: không tự commit/merge/publish, `uncertain` không thử lại, chỉ Pi cha gốc `retire`, nội dung worker là dữ liệu. Mục nào cần ngoại lệ sẽ nêu rõ.
- **Nguồn**: 2 ngày vận hành (01–02/12), ~20 worker cho các lát S1b→S4, 2–5 lượt gửi mỗi worker; số đo ở §1–2, ledger vận hành cục bộ `/tmp/hv-workers.md`.

## 1. Vì sao chậm

Cha không được tin kết quả worker theo trạng thái vòng đời, nên mỗi callback phải **tái lập bằng chứng**. Phần lớn thời gian không nằm ở đánh giá kết quả mà ở việc tự ghép công cụ: parse JSONL bằng script tay, dựng checkout, chạy 8–10 gate với quy ước riêng, điều tra lỗi provider, khôi phục worker.

| Callback | Việc thực tế của cha | Chi phí | Thiếu tính năng |
|---|---|---|---|
| 02/12 15:07 — S4 `unverified_reply` | Đối chiếu ID tay; script Python đọc JSONL để lấy câu trả lời cuối (2.537.222 byte, 12 ảnh > giới hạn 2 MiB); `git worktree add --detach` + symlink `node_modules`; typecheck, unit, 3 build, kit, `fit` ×2, `ux-frame`, `s8-shell` ×2, `terminal-real`, `terminal-native`, dọn tab fixture 3 lần; đọc 2 ảnh; ghi ledger tay | ~30 lệnh, ước 15–25 phút | P1, P2, P3, P4, P16, P17, P18 |
| 02/12 15:15 — S4 `provider_error` | Script đọc JSONL lấy `errorMessage`; tìm ai đổi model (đọc `control.mjs`, grep `setModel` trong repo và extension); `send` lại | 8 lệnh, ~3 phút | P6, P7, P8, P9 |
| 02/12 13:45 — S4 `rate_limit` | WIP-commit 14 file dơ tay; `restore` (Space mới); `send` | 4 lệnh | P11, P12, P13 |

Một lỗi nhỏ (hết quota) tốn một lượt cha đầy đủ; một candidate tốn một vòng kiểm đầy đủ dù chỉ 9 file đổi.

## 2. Vấn đề

Mỗi mục: hiện tượng — bằng chứng — hệ quả. Mã vấn đề (P) được §4 dùng lại.

### A. Lấy kết quả và bằng chứng

| P | Hiện tượng | Bằng chứng | Hệ quả |
|---|---|---|---|
| P1 | Lượt có ảnh hoặc > 2 MiB thì plugin trả `unverified_reply`, không có `reply` | `transcript.mjs:8` `MAX_SUFFIX = 2 MiB`, `:93`, `:130`; lượt S4 2.537.222 byte, 12 ảnh | Cha phải tự parse transcript; `results` không có nội dung |
| P2 | Không có lệnh lấy "câu trả lời cuối của request" khi chưa xác minh | `results`/`report` chỉ có `reply` khi đã xác minh; `recall` cần biết `#N` | Script tay mỗi lần |
| P3 | Đối chiếu `workflowId/workerId/requestId` với việc đã giao làm tay | Mỗi callback một lần | Dễ nhầm khi nhiều worker cùng trả |
| P4 | Không có chỗ ghi phán quyết và lịch sử của cha | Ledger là `/tmp/hv-workers.md` viết tay; số lần retry, đổi model, `restore` rải rác | Mất khi context cha bị compact; không truy vấn được |
| P5 | Brief không đính kèm file; ảnh chụp đi qua đường mô tả của cha | `MAX_BRIEF = 12 KiB`, `@file` đọc đường dẫn máy cục bộ (`control.mjs:17,79`) | Worker máy SSH không đọc được `/tmp`; cha phải mô tả ảnh |

### B. Lỗi provider và model

| P | Hiện tượng | Bằng chứng | Hệ quả |
|---|---|---|---|
| P6 | `status`/callback không phân lớp lỗi provider, không có mốc reset | Callback chỉ có `provider_error`; phải đọc JSONL mới biết "usage limit" ≠ "rate limit" | Cha áp sai luật (retry ≥ 3 chỉ dành cho rate limit) |
| P7 | Không có chính sách retry/backoff/đổi model; mỗi lần lỗi là một callback + một lượt cha | 06:40Z `rate_limit`; 08:15Z "usage limit"; 09:50 429/1308 "5 hour" | Mỗi lỗi tốn một lượt cha |
| P8 | `model <id>` từ chối khi pane còn mở; `resume --model` đòi `close` trước | `control.mjs:981`; README bước 0 "phải đóng trước khi resume" | Trái luật "không close/kill để lách lỗi" |
| P9 | `status` chỉ hiện model của profile, không hiện model phiên đang dùng; đổi model trong pane không để lại vết | 08:15:46Z `model_change → zai/glm-5.3-flash`, 08:15:50Z thinking max; profile vẫn gpt-6.1-terra | Cha điều tra 10 phút để biết ai đổi |
| P10 | Phiên worker phình tới 103%/300k rồi auto-compact giữa chừng; không có cách bàn giao sạch | Footer worker 02/12 15:17 `103.0%/300k (auto)` | Worker đọc lại brief, cài lại dependency |

### C. Vòng đời worker và worktree

| P | Hiện tượng | Bằng chứng | Hệ quả |
|---|---|---|---|
| P11 | Tự đóng sau 3 phút đua với quyết định của cha; `send` sau khi đóng đòi `restore` rồi `send`, mỗi lần một Space mới | `config.mjs:9`; S4: w2V → w2W | 2 lệnh, Space rác |
| P12 | `restore` tái tạo checkout từ nhánh → mất `node_modules` và cache | Worker chạy `npm ci` ngay lượt đầu (08:15:24Z) | Mất một lượt model và phút cài |
| P13 | Worktree dơ phải WIP-commit tay trước khi `restore`; `ls` chỉ báo `kept (dirty)`; worktree cũ không có lệnh dọn | `c8caa303`; `hv-fix-p1`, `hv-s2c-picker`, `hv-s3c-feedback` còn `kept (dirty)` | Rủi ro mất việc dở; rác disk |
| P14 | Không giữ worker được khi cha đang chờ người dùng quyết | Chỉ `--keep` lúc `start` | Worker biến mất giữa lúc hỏi ý kiến |
| P15 | Không xem được diff/log của worktree từ CLI | Phải `git -C <path>` tay | Kiểm scope chậm |

### D. Kiểm chuẩn phía dự án

| P | Hiện tượng | Bằng chứng | Hệ quả |
|---|---|---|---|
| P16 | Không có một lệnh kiểm chuẩn; mỗi bên tự ghép build/URL/port và phải thuộc lòng quirk | `catalog` cần `vite preview` :7931; `kit` cần build riêng; `s5-workbench` flake khi 4 Firefox song song; `s8-shell` một lần đỏ vì SW (`icon-192.png`, `attach-*.js`) rồi chạy lại xanh; operator `cloud`/`s8-shell` đỏ theo thiết kế; operator `ux-views`, `s6c-machines` đỏ cũ | Cha và worker kiểm khác nhau; mỗi candidate 8–12 lệnh |
| P17 | Checkout kiểm chứng dựng tay mỗi candidate | `git worktree add --detach` + symlink `node_modules`, gỡ tay | Lặp lại, quên dọn |
| P18 | Suite fixture thật phụ thuộc trạng thái Herdr thật | `/tmp/hv-tabs-cleanup.mjs` trước và sau mỗi suite ("tabs before: 5 closed: 4") | Đỏ giả do tab sót |
| P19 | Mô phỏng coarse phải ghi `user.js` vào profile Firefox; `data-touch=1` chỉ đổi token | `f5fc7511` | Không có preset thiết bị trong runner |
| P20 | Deploy và kiểm public là 4–5 bước tay mỗi đợt | `run.sh`, `smoke-public.mjs`, byte-match, tính hạn review | Quên một bước là thiếu bằng chứng |

### E. Khám phá CLI

| P | Hiện tượng | Bằng chứng | Hệ quả |
|---|---|---|---|
| P21 | `herdgate` không có trên PATH trong shell không tương tác; phải nhớ `node bin/herdgate.mjs` | "command not found" 02/12 15:12 | Mất một lệnh mỗi phiên |
| P22 | Muốn một trường từ `--json` phải tự jq/python | Mỗi lượt 2–3 lần `status --json` + python | Nhiễu |

## 3. Mục tiêu đo được

- Callback có reply hợp lệ: cha xử lý ≤ 5 phút, ≤ 3 lệnh CLI, 0 script parse tay.
- Callback lỗi provider: ≤ 1 phút, ≤ 2 lệnh; bằng 0 khi chính sách retry tự xử lý.
- Một candidate: một lệnh kiểm chuẩn, chạy song song, có báo cáo JSON + Markdown, tự chạy lại đúng quirk đã khai báo.
- Cha chỉ tái chạy gate thiếu bằng chứng hoặc không khớp hash, không chạy lại toàn bộ.
- Không thêm daemon, không đổi nguyên tắc cố định.

## 4. Thiết kế đề xuất

### 4.1 Lấy kết quả không phụ thuộc 2 MiB (P1, P2, P3, P4, P22)

- **Đọc ngược transcript theo khối** tới `message` assistant cuối cùng trước entry user/model_change kế tiếp; base64 ảnh không tính vào ngân sách; quên giới hạn 2 MiB, đặt trần thời gian (≤ 2 s) và quét (≤ 64 MiB). Prompt khớp request và có text cuối → `reply`; chỉ `unverified` khi không tìm prompt hoặc nhánh mơ hồ. Dòng ghi dở (Pi đang ghi) được bỏ qua an toàn.
- `results --verify`: tự đối chiếu `workflowId/workerId/requestId` với registry của cha, in `match` và nội dung reply, kể cả khi chưa xác minh (có cờ `unverified: true`).
- `agents reply <id> [--request <id>]`: in câu trả lời cuối của request, `--full` bỏ giới hạn 4000 ký tự.
- `agents verdict <id> "<accept|reject|need evidence|defer> — <ghi chú>"`: ghi phán quyết của cha vào report request; chỉ cha gốc, không gửi cho worker.
- `agents history <id>`: dòng thời gian ghép từ report + transcript — spawn, mỗi request (model/thinking thực tế, bắt đầu/kết thúc, outcome, lớp lỗi, `retry n/m`, `restore`, đổi model kèm nguồn), phán quyết của cha. `history --since <time>` thay ledger tay.
- `status --json` ổn định mọi trường; `--jq <path>` in một trường.

### 4.2 Lỗi provider và model (P6–P10)

- **Phân lớp lỗi** trong `outcome()`: `rate_limit` (429, 1302, "rate limit"), `usage_limit` ("usage limit", "5 hour", kèm `resetAt` nếu có mốc), `context_overflow`, `auth`, `billing`, `unknown`. Callback và `status` mang `error: { class, message ≤ 200 ký tự, resetAt? }`.
- `status` hiện **model phiên đang dùng** (entry `model_change`/`thinking_level_change` cuối) cạnh `profile.model`, kèm `modelChangedAt` và `modelSource: launch | cli | pane` (khác profile mà không qua CLI → `pane`).
- **Chính sách theo request**: `send <id> @brief --on-error "rate_limit:retry 3 in 3-5m; usage_limit:model <p/m> <level>; *:stop"` hoặc trong `agents.json → policies`. Plugin tự `restore` nếu đã đóng, gửi lại **cùng brief**, ghi `retry.n`, và chỉ gọi cha một lần khi worker trả lời hoặc hết chính sách. Giữ nguyên: `uncertain` không thử lại; không đổi model cho lượt đã trả lời.
- `model <id>` và `resume --model` chấp nhận worker **đang mở, idle sau provider_error**: gửi `/model` trên cùng đường kiểm chứng đang dùng cho `send`, từ chối khi có draft.
- `status` báo `contextPercent`, `compactions`, cảnh báo `context_near_limit` (> 85%).
- `handoff --from <id>`: worker mới với brief tự sinh — nhánh, HEAD, candidate gần nhất, checklist còn lại lấy từ report và `recall touched` — rồi retire worker cũ. Dùng thay cho resume khi phiên đã compact ≥ 1 lần.

### 4.3 Vòng đời (P5, P11–P15)

- `send` trên worker đã đóng → tự `restore` (một lệnh), dùng lại Space Agents còn phù hợp.
- `hold <id> [until <giờ> | next-result]`: tạm dừng auto-retire khi cha chờ người dùng quyết; `unhold`.
- **Giữ cache ignore khi gỡ checkout sạch**: `node_modules`, `dist` theo tên đã ghi trong `worktree.ignored` được chuyển vào `<state>/wt-cache/<repo>/<branch-hash>/`; `restore` symlink trở lại. Thiếu cache thì chạy `--setup "<cmd>"` một lần (ví dụ `npm ci`) và ghi kết quả vào report.
- **Lưu việc dở không bằng commit**: trước khi gỡ/restore, worktree dơ được ghi thành `git diff --binary HEAD` + tarball untracked vào report (`worktree.patch`, `worktree.untracked`); `restore` áp lại bằng `git apply --3way`, xung đột thì giữ patch và báo. Đáp ứng nguyên tắc "không tự commit".
- `diff <id> [--stat]`, `log <id> [n]`: đọc worktree của worker, kể cả đã đóng.
- `gc [--dry-run | --yes]`: liệt kê worktree của worker đã đóng; sạch → gỡ, dơ → giữ và in patch; không đụng worktree không phải của plugin.
- `send <id> @brief --attach <file>…`: chép vào `<worktree>/.agents/attach/<request-id>/` và thêm đường dẫn tương đối vào cuối brief.

### 4.4 Kiểm chuẩn là của dự án; CLI gọi và gắn báo cáo (P16–P20)

- **Manifest suite** trong repo dự án (`herdview/test/ui/manifest.json`): mỗi suite khai `build` (web/operator/kit), `server` (`dev | preview | static`, cổng), `parallel`, `fixture` (thật/giả), `knownFail` kèm lý do và hạn, `quirk` (`rerun-on: "ServiceWorker …"`).
- **Runner** `npm run verify -- [--changed <base>] [--at <sha>] --out <dir>`: tạo checkout detached khi có `--at`, liên kết `node_modules` theo khai báo, chọn suite theo file đổi, chạy song song theo `parallel`, tự chạy lại một lần đúng quirk, in `report.json` + `report.md` (exit, thời lượng, phép đo, ảnh, hash build). `knownFail` hết hạn thì đỏ.
- `herdgate agents verify <id> [-- <lệnh verify>]`: chạy trong worktree worker khi idle, gắn `evidence { head, reportHash, path }` vào report và callback.
- **Cha tái kiểm theo rủi ro**: chạy `verify --at <sha>` nhưng chỉ các suite có `reportHash` thiếu, hoặc có đầu vào đổi so với báo cáo của worker. Toàn bộ pin ở vòng cuối trước push.
- Fixture thật: suite dùng workspace một lần và tự đóng tab qua `herdr` ở teardown; runner từ chối chạy khi còn tab sót thay vì chạy script dọn tay.
- Preset thiết bị trong helper `firefox()`: `{ pointer, viewport, dpr }`; manifest gọi preset theo tên, không ghi profile tay.
- `herdview deploy --expiry 2h` và `herdview verify-public`: gộp `run.sh`, smoke, byte-match tài sản public với dist, in hạn review.

## 5. Ưu tiên

| Lần | Nội dung | Cắt được |
|---|---|---|
| **P0** | P1, P2 (đọc ngược, `results --verify`, `reply`), P6 (lớp lỗi), P9 (model phiên), P8 (`model` trên pane mở), P11 (`send` tự restore), P3/P4 (`verdict`, `history`), P22 | ~70% thời gian mỗi callback; bỏ script tay và ledger tay |
| **P1** | P7 (chính sách retry), P12 (cache ignore), P13 (patch, `diff`, `gc`), P16/P17 (manifest, runner, `agents verify`) | Bỏ lượt cha cho lỗi provider; một lệnh kiểm chuẩn |
| **P2** | P5 (`--attach`), P10 (`handoff --from`), P14 (`hold`), P18, P19, P20, P21 | Vệ sinh, bớt quirk tay |

P0 làm trong plugin, không đụng Herdr; ước 1–2 ngày. P1 cần một vòng thử trên `herdview` rồi mới gồm template cho repo khác.

## 6. Nghiệm thu

- Transcript 3 MiB có ảnh, prompt khớp → `results` in `reply`, không `unverified_reply`; transcript 40 MiB → vẫn ≤ 2 s.
- Worker chết "usage limit" → callback có `error.class = usage_limit`; với chính sách, plugin tự đổi model và gửi lại, cha nhận đúng một callback.
- `send` trên worker đã đóng → một lệnh; worktree có `node_modules`, worker không chạy `npm ci`.
- Worktree dơ + auto-retire → report có `worktree.patch`; `restore` áp lại sạch; không có commit mới do plugin tạo.
- `agents verify` → callback có `evidence`; cha tái kiểm candidate bằng một lệnh, chỉ suite liên quan.
- `history` tái tạo đủ 3 ngày vận hành 30/11–02/12 so với ledger tay.
- Đo lại trên 10 callback kế tiếp: trung bình ≤ 5 phút, ≤ 3 lệnh cho callback hợp lệ.

## 7. Ngoài phạm vi

Tự merge/push, daemon nền, đổi cách Herdr vẽ panel, sandbox quyền, tự duyệt dialog, đổi giới hạn 6/12 pane.

## 8. Câu hỏi mở

- Đổi model trong pane worker có nên chặn (extension trong phiên worker) hay chỉ ghi `modelSource: pane` và báo cha? Vụ 02/12 15:15 là người vận hành chuyển tay, chưa xác nhận bằng lời.
- Chính sách mặc định theo luật hiện tại (terra ≥ 3 lần → deepseek max) nên nằm ở `agents.json` từng máy hay trong từng request?
- Worker có đọc được ảnh không? Transcript S4 có 12 ảnh (worker gọi `read` trên screenshot) — nếu đọc được thì bỏ luật "cha xem ảnh hộ" và chỉ cần `--attach`.
- `verify` cần một template chung để `frontend/ovis` dùng được, không chỉ `herdview`.
- Đọc ngược file Pi đang ghi: có chắc bỏ dòng dở là đủ, hay cần chờ `turn_end`?

## 9. Phụ thuộc Herdr

- Đóng pane nguyên tử (compare-and-close) — README đã ghi Herdr 0.9.5 chưa có; `hold`/auto-retire vẫn có cửa sổ chạy đua.
- `herdr agents …` làm alias của `herdgate agents`, hoặc `install --shim` đặt `~/.local/bin/herdgate` (P21).
- API lấy model/thinking của phiên Pi từ phía agent, thay vì plugin đọc file transcript.

## 10. Điểm bắt đầu P0

**Kiểm tra 02/12, 15:34 +07:** `git ls-remote origin refs/heads/herdview` trả `1fe820b7`; nhánh tích hợp local `hv/ship-r4` là `f5fc7511`, chưa có checkpoint S4 `710a2c7a`. Ledger S4 15:07 ghi gate B (kích thước mục tiêu chạm) chưa đạt; lượt 15:18 chưa có kết quả mới. Chưa có bằng chứng r4 đã đóng S4, push và deploy; giữ nguyên thứ tự ở đầu spec.

**Baseline P1 đã tái lập:** tạo Pi JSONL v3 trong thư mục tạm, lấy `beforePrompt()`, rồi nối chuỗi đúng `parentId`: user khớp prompt → assistant gọi `read` → `toolResult` có ảnh → assistant `stop` có text. Phần nối 685 byte cho `reply`; cùng chuỗi với ảnh lớn (phần nối 3.146.381 byte) cho `unverified_reply` (`transcript.mjs`: `MAX_SUFFIX`). Không đọc hay thay đổi phiên sống.

Khi đủ điều kiện, triển khai theo lát có test độc lập:

1. **P1/P2/P3:** đưa fixture trên vào test, rồi thêm ca 40 MiB, nhánh rẽ, prompt sai và dòng cuối ghi dở. Quét theo khối có trần byte/thời gian; bỏ payload ảnh khỏi phần phải giữ trong bộ nhớ, không bỏ qua kiểm tra lineage. Dòng dở không được biến một prefix thành reply đã xác minh. `results --verify` tách khớp định danh request khỏi xác minh reply; `reply` không gán một lượt sau cho request cũ và không phát lại callback.
2. **P6/P9/P4/P22:** hiển thị lớp lỗi và model quan sát được, ghi phán quyết theo request của cha gốc, dựng `history` từ bằng chứng hiện có. Thiếu mốc reset/nguồn đổi model thì ghi chưa biết; không chuyển nguyên văn lỗi provider có thể chứa bí mật. `--jq` chỉ tra trường, không chạy shell.
3. **P8/P11:** kiểm thử Herdr/Pi cô lập trước khi cho ghi vào pane mở. Chỉ đổi model khi xác minh cùng phiên, worker rảnh sau lỗi và không có draft; nếu không chứng minh được thì từ chối. `send` tự restore chỉ cho yêu cầu mới của cha trên worker đã đóng đủ điều kiện, không replay lượt `uncertain`, không đổi chính sách checkout hay tự chọn model.

## 11. Nhật ký triển khai (02/12, nhánh `hv/agents-cli`)

Mỗi lát một commit, test độc lập, không đụng Herdr; suite plugin + transcript 87/87, `npm-pack-boot` xanh lại (assertion help cũ đã sửa theo usage hiện tại).

| Lát | Commit | Nội dung | Đo / bằng chứng |
|---|---|---|---|
| 1 — P1/P2/P3 | `eab81c9a` | Đọc ngược theo khối 1 MiB, trần 64 MiB / 2 s, ảnh base64 đọc qua không giữ; `unverified_reply` có `reason`; `results --verify` (`match` theo `workflowId/workerId/requestId`, đọc lại bằng chứng, `source: registry\|transcript`, `inconclusive` khi đọc lại không kết luận); `reply <id> [--request] [--full]` | transcript 3,1 MiB có ảnh và 40 MiB (14 ảnh) ra `reply` trong ~150 ms; reply > 2 MiB đọc trọn; dòng ghi dở không biến prefix thành reply; callback không phát lại, registry không bị đọc lại sửa |
| 2 — P6/P9/P4/P22 | `57d8c1eb` | `error: { class, message, resetAt? }` (rate_limit, usage_limit, context_overflow, auth, billing, unknown) trong callback/status/report/history; `model` của đúng lượt; `sessionModel` đọc ngược (launch/cli/pane) + log hành động của cha trong registry; `verdict <id> "accept\|reject\|need evidence\|defer — ghi chú"`; `history <id> [--since]`; `--jq <path>` | Bảng phân lớp 12 ca (khóa `sk-live-…` không lọt vào message); `sessionModel` 25–31 ms và `transcriptEvents` 0,46 s trên phiên thật 55 MiB (đọc cấu trúc, không đọc nội dung); verdict ghi vào report, không gửi gì, không đánh thức ai; `--jq` từ chối đường dẫn tiêm |
| 3 — P11 (+P8) | `5ef3bb81` | `send` trên worker đã đóng: kiểm tra quy tắc lượt mới trước khi mở gì, rồi `restore` (các kiểm tra như lệnh `restore`) và gửi brief mới, một lệnh, `reopened: true`, `history: restore → send`; không tự chọn model, không replay, không đổi chính sách checkout | Fixture: đóng → `send` mở lại đúng `--session`, `prompt` thứ hai là brief mới, không `--model`; kết quả còn xếp cho cha đã rời terminal → từ chối, `--replace` mới qua và không giao kết quả cũ; worker mất giữa lượt (`unverified`) → từ chối |
| 4 — P7 | `af044d04` | Chính sách retry `--on-error "<lớp>:<hành động>; …"` (hoặc `policies.default` trong `agents.json`): `stop`, `retry <n> [in <a>-<b>s\\|m\\|h]` (tối đa 10 lần, chờ ≤ 24 h, tôn trọng `resetAt` của provider), `model <provider/model> [thinking]` (một lần). Kết quả trong chính sách được giữ lại không giao (`hold`), gửi lại trên cùng phiên Pi mở (hoặc mở lại theo `restore` khi cần đổi model); cha nhận **một** callback kèm `retries`/`retriedFor`; report mang `policy` và `retry`, không mang brief. Retry đáo hạn chạy trong sweep (không daemon); `close` của cha dừng chuỗi (`stopped: "closed"`); `uncertain` không bao giờ retry | `agents-policy.test.ts` 5 test (ngữ pháp, giới hạn, `resetAt`); plugin: chuỗi rate-limit một callback, đổi model mở lại phiên, kết quả chưa xác minh không đụng, chính sách sai từ chối trước khi mở pane, đóng dừng chuỗi, `agents.json` mặc định |
| 5 — P12/P13/P15 | `2020ebf4` | Đóng worker worktree: thư mục ignore (`node_modules`, `dist`…) cất vào `<state>/wt-cache/<repo>/<nhánh>` và nối lại khi mở lại (thư mục thật, con là symlink nên ignore theo tên vẫn khớp); việc dở lưu thành `worktree.patch` (`git diff --binary HEAD`) + `worktree.untracked` (tarball) cạnh report — đóng thường thì checkout dơ **được giữ**, `close --yes` gỡ sau khi đã lưu; `restore` thêm lại checkout từ nhánh, `git apply --3way`, giải nén untracked, nối cache, chạy `--setup "<cmd>"` một lần (`worktree.setup`), xung đột → `restored.reason: "conflict"`, patch giữ nguyên; `diff <id> [--stat] [--base <ref>]`, `log <id> [--base <ref>]` (mặc định so với `worktree.commit`), `gc [--dry-run \\| --yes]` chỉ liệt kê/gỡ checkout của worker đã đóng, không đụng của cha | Suite 103/103 (plugin + policy + transcript + install + npm-pack-boot); test: vòng lặp cache + `--setup` một lần; checkout dơ → patch + tarball → restore áp lại / xung đột giữ patch; `gc` dry-run gọi tên việc đã lưu; `--base` có `;`, `\\|` bị từ chối |
| 6 — P14 | `9205423a` | `hold <id> [until +<n>m\\|h\\|d \\| HH:MM \\| YYYY-MM-DD HH:MM \\| next-result]`, `unhold <id>`: giữ pane khỏi auto-retire khi cha chờ người dùng; hold chặn cả workflow như `--keep` (`waiting: hold`/`sibling_hold`), hạn đã qua không giữ gì, `next-result` nhả khi kết quả tới (khoảng chờ tính lại từ kết quả đó), sweep dọn hold hết hạn; chỉ worker đang mở, không chặn `close`/`retire` của cha | Plugin: manual/until (+5m)/hết hạn/next-result/unhold/đóng khi hold/hold worker đã đóng bị từ chối; `parseUntil` từ chối quá khứ, > 7 ngày, giờ/ngày không có |
| 7 — P5 | `c9836a93` | `send --attach <file>…` (≤ 8 file, ≤ 5 MiB mỗi file, ≤ 12 MiB tổng, file thường đọc được trên máy này, tên duy nhất): chép vào `<checkout>/.agents/attach/<request-id>/` trước khi prompt rời đi, brief nêu đường dẫn tương đối, request ghi `attachments`; từ chối trước khi mở pane; checkout không trên máy này thì từ chối | Plugin: từ chối (thiếu, thư mục, trùng tên, quá lớn, > 8) không gửi không chép; byte giống hệt, untracked, tên trong prompt; request sau có thư mục riêng |
| 8 — P10 | `1cc3493a` | `handoff --from <id>`: worker **mới** (phiên Pi mới) trên việc của worker đã đóng — kiểm tra trước khi mở gì (còn mở → `Close … first`; kết quả chưa `retire` → `Retire … first`; nhánh khác nhánh cũ → từ chối); mở lại đúng checkout cũ (cache + patch theo lát 5), brief thêm phần take-over nêu brief gốc, transcript (đọc phần cuối), report, nhánh, patch; `takesOver`/`handedOff` hai chiều; `retire` trên worker đã đóng có kết quả đã nhận chỉ ghi `retirement.closed` | Plugin: 4 lời từ chối trước pane/prompt/checkout; nhánh và checkout dùng lại; prompt mang phần take-over; status/history hai chiều |
| 9 — P21 | `ba0faf22` | `agents install --shim [--shim-dir <dir>]` viết `<dir>/herdgate` (mặc định `~/.local/bin`): `sh` exec đúng Node và đúng `bin/herdgate.mjs` đã chạy cài (CLI truyền `HERDGATE_ENTRY` cho plugin); entry mất → thông báo + exit 127; file lạ không đè không xóa; `uninstall --shim` chỉ gỡ shim có dấu | install test: mode 0755 bất kể umask, chạy CLI qua shim, entry mất → 127, file lạ giữ nguyên, shim tự gỡ qua chính nó |

| 10 — P16/P17 (runner) | `e8816400` | `herdview/test/ui/manifest.json` v1 (30 suite: `builds`/`serves`, `fixture`, `inputs`, `devices`, `proves`, `exclusive`, `quirk.rerunOn`, `knownFail`, `timeoutSec`) và `scripts/verify.mjs`: `npm run verify -- --out <dir> [--changed <base>] [--at <sha>] [--only] [--builds] [--real] [--concurrency n] [--include-known-fail] [--dry-run]` — build từng lane vào `<dir>/build`, `vite preview` cho catalog, fixture Herdr + hc một lần mỗi vòng `--real` (từ chối khi còn tab sót), song song theo `parallel`, exclusive chạy một mình, tự chạy lại một lần đúng quirk, timeout mỗi suite, `report.json` + `report.md` + `report.hash` (sha256 của đúng file đã lưu); `--at` checkout detached có `node_modules` liên kết rồi gỡ. Vòng thử: `--only roster,terminal-find,kit` 23 s (kit, roster pass; `terminal-find` đỏ y hệt trên `herdview` `f2f19d92` qua `--at` — lỗi có sẵn, không phải của nhánh này). `test/verify-runner.test.ts` (12) |
| 11 — P18/P19 | `4e5033a3` | `terminal-real` tự đóng tab mình mở qua `herdr` ở teardown (tabFixture giữ nguyên); runner từ chối suite thật khi suite trước để lại tab. `test/ui/presets.ts`: `PRESETS { desktop, phone, landscape, tablet }` = `{ pointer, viewport, dpr }`, `firefox({ preset })` và `page(url, size, { dpr })`; manifest gọi preset theo tên, test runner đối chiếu bảng; `frame-diff` nhận tên preset thay `W H pointer`. `scripts/verify.d.mts` kiểu hóa API runner cho test (không `any` ngầm) |
| 12 — P17 (`agents verify`) | `c8a0205a` | `herdgate agents verify <id> [-- <lệnh verify>]`: chỉ chạy khi worker rảnh (đang có request → từ chối `verify runs between requests`), trong checkout của worker, mặc định `npm run verify -- --out <dir>`, lệnh tùy chọn của cha qua shell đúng như viết, `{out}`/`$HV_VERIFY_OUT` là thư mục báo cáo, trần 30 phút. Runner ghi `report.json` + `report.hash` → `evidence { head, dirty, reportHash, path, exit, summary }` ghim vào worker (`history`: `verify <exit> · <hash> @ <head>`, `status`: `verified …`), **request kế tiếp** mang `evidence` vào report, `results` và callback. Không có báo cáo = chạy thất bại (CLI exit 1). README "Kiểm chuẩn của dự án". Test: worker không checkout, mặc định fail (npm 254, không evidence), lệnh tùy chọn → hash ghim, `status`/`history`, đang bận bị từ chối, callback mang `evidence` |
| 13 — P20 | `504442dd` | `npm run deploy -- --expiry 2h`: build operator vào staging, đổi chỗ bằng hai rename, ghi `window`/`checkout`, cài `scripts/operator-run.sh` (về repo) làm run script của unit, `systemctl --user restart herdview-operator.service`, rồi `npm run verify-public`: cổng đăng nhập, cookie `__Host-`, hello `act` + native terminal, method bị từ chối, hạn từ `/__operator/session`, **byte-match** mọi asset public với `<share>/dist` (lệch → fail nêu path + hai hash); cửa sổ đóng (530) báo là đóng. `test/deploy.test.ts` (5) |

**P8 (`model` trên pane đang mở) — chưa mở, có lý do:** Herdr 0.9.5 không có trường trạng thái composer/draft trong `herdr agent list|get`, và `agent prompt` chỉ ghi text rồi Enter (`enqueue_submission_write`, không kiểm tra composer). Gõ `/model …` sau một draft sẽ gửi draft lên provider, nên "không có draft" không chứng minh được → theo §10.3 từ chối, thông báo nêu lý do và cách làm (close → model → resume). Mở khi: Herdr có trạng thái composer, hoặc có extension phía phiên worker (câu hỏi mở §8).

**Còn lại theo §5:** không còn mục nào của §5 chưa làm; P8 chặn ở Herdr (§ trên). Việc tiếp theo là vận hành: chạy `verify --real` đủ ba suite thật một vòng trên máy này, rồi dùng `agents verify` cho các worker herdview (lệnh `-- npm --prefix herdview run verify -- --out {out}`), và `npm run deploy -- --expiry 2h` mỗi lần mở cửa sổ operator (unit systemd giữ nguyên, run.sh giờ đọc `window`/`checkout` từ `deploy`).

