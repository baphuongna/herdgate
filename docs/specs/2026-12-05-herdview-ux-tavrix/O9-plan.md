# O.9 — Duyệt, phát hành, học (D11 còn lại, D12, D13 còn lại, D09 còn lại)

Bắt đầu 07/12 2026 (chủ repo: "làm tiếp 0.8 và 0.9", sau khi 0.16.11 lên Gate 07:32). Chủ repo đã chọn **(a)** cho cả
D09, D11, D12, D13 (`04-decisions.md:440, 527, 570, 612`). Thiết kế: `02-design-review.md`, `02-design-release.md`,
`02-design-learn.md`, `02-design-delegate.md`. Hợp đồng lõi: `O9-review-core.md` (O9-1, O9-2); mỗi nhóm sau có hợp
đồng riêng trước khi giao.

## Đã có [Đ] — không làm lại

- D11-C3 guard gộp (O.5a): `git.merge` nhận `expectedTargetSha` + `expectedSourceSha`, adapter kiểm trong một lệnh
  (`herdview/src/lib/protocol/git.ts:154, 202–208`), ConfirmDialog ở BranchesTab.
- D09-C2 HandoffEvent (O.7-3 `b3fec557`), D09-P3 chip chèn nháp (O.5b).
- D13 LoopSnapshot + ghi chú (O.5b-2b `27c29094`).
- D10 VerifyProof/RunUsage/RunEvent (O.7 `711a1cb3`) — nguồn của MetricSeries.

## Thiếu [Đ] — các lát

| Lát | Nội dung | Nguồn thiết kế | Files chính (ghi) | Công [T] |
|---|---|---|---|---|
| **O9-1 DiffProof** | `git.diffRange {path, baseSha, candidateSha}` → `{baseSha, candidateSha, text, truncated}` (SHA đầy đủ đã resolve, hai SHA trong **một** lệnh `rev-parse`, cap `MAX_DIFF_BYTES`); sheet mở từ EvidencePanel, worktree ghim theo **nhánh của request** khớp duy nhất trong inventory, không fallback repo đầu | D11-C2 `04-decisions.md:503`; `02-design-review.md` §3.3, §4, §8 | `herdview/src/lib/protocol/git.ts`, `herdview/adapter/git.ts`, `herdview/src/components/agents/evidence/**`, i18n, test | 1–2 ngày |
| **O9-2 ReviewSummary** | RPC đọc theo host + cursor: `requestRef, asOf, delivery, verdict?, proofRef?, candidateSha?, worktreeRef?, sourceState`; sắp chưa đủ/chờ/đã có verdict; `ReviewQueue` (§3.1): ba hàng độc lập delivery · verify · verdict, không nút phán quyết, Skip chỉ chuyển focus | D11-C1 `04-decisions.md:502`; `02-design-review.md` §3.1, §5 | `plugin/agents/server/**`, `herdview/adapter/subagents.ts`, `herdview/src/lib/protocol/subagents.ts`, `herdview/src/components/agents/review/**` | 2–3 ngày |
| **O9-3 StepProof** | bộ thu trên host ghi `ReleaseRecord` + `StepProof[]` vào kho riêng (kiểu `device-store`, 0600): version tại commit · tag→commit · `npm view` integrity + tarball sạch + suite bắt buộc · registry lan truyền · artifact/nhóm tiến trình + duyệt owner · hash bytes đang phục vụ so manifest. **Không có RPC chạy release** | D12 `04-decisions.md:544` | `scripts/release-proof.mjs` (mới), `src/lib/release-proof*`, test | 2–3 ngày |
| **O9-4 Release đọc + UI** | bridge đọc kho, trả theo `releaseId`/cursor; `ReleaseChecklist` + `ReleaseHistory`; thiếu chứng từ → "chưa có nguồn" | D12 `:545–546`; `02-design-release.md` | `herdview/src/lib/protocol/release.ts`, adapter, `herdview/src/components/release/**` | 2–3 ngày |
| **O9-5 Chỉ mục mốc** | RPC đọc gộp registry Agents (+ ReleaseRecord): `{hostId, workflowId, workerId, requestId, kind, releaseId?, sourceRef, at}` theo cursor | D13 `04-decisions.md:588` | `plugin/agents/server/**`, protocol, adapter | 2–3 ngày |
| **O9-6 MetricSeries** | mẫu `observedAt`, phạm vi, `complete`; lấy từ VerifyProof (D10) + StepProof (D12); retention/cursor | D13 `:589` | sau O9-5 | 2–3 ngày |
| **O9-7 DecisionRecord** | `{decisionId, revision, paneRef, issuer, permittedActor, consequences, options, expiresAt}`; tool cho agent hỏi + registry + RPC + UI; chọn là ghi có revision, không phải verdict | D09-C1 `04-decisions.md:415`; `02-design-delegate.md` | sau O9-2 | 3–5 ngày |

## Thứ tự và cổng chung

O9-1 → O9-2 (duyệt); O9-3 → O9-4 (phát hành) chạy song song được với duyệt (files rời); O9-5 → O9-6 (học); O9-7 cuối.
O.8 còn O8-3e/3f chạy song song ở `herdview/test/perf/**` (đo — xem `O8-plan.md`).

Mỗi lát: mọi lệnh có `timeout`, env sạch (C25), không build vào `herdview/dist`, một suite Firefox một lúc; báo cáo
`file:dòng`, [Đ]/[T], **chưa đo** nói thẳng, một dòng `CANDIDATE` cuối. Cổng herdview: typecheck 0, unit không thêm fail
(nền 995 / 2 cũ / 1 skip trước lát), `verify` các suite đụng + `ux-frame` (frame-diff 5/5 với 0.16.10), chuỗi qua `t()`
vi + en (chunk VI lazy — O8-3c), p50 chỉ khi n ≥ 5, p95 khi n ≥ 20. **Worker `chiase/deepseek-v4.1-flash`: `--thinking max` mặc định** (chủ repo, 08/12 14:25 — trước đó Cha mặc định high). Luật thiết kế: không socket/poll mới; màn `read`
không có RPC ghi; không tự push/publish; thiếu nguồn thì hiện "chưa có nguồn", không suy.

## O9-1 xong (Cha nghiệm thu 07/12 10:47 — `b6e21568`)

Worker `e5bc3373` (request `6d455227`; hai lần 429 của zai lúc 09:32/09:39, resume cùng phiên, chạy trên `zai/glm-5.3` max).
Nhận toàn bộ. Lệch đã nhận: `SubagentDetail.tsx` +3 dòng đưa `tree`/`diffTarget` vào EvidencePanel (additive, ngoài danh sách
brief); `manifest.json` sửa chuỗi `proves` của `evidence`; `diffProofTarget` thêm `requestId?`/`workerId?` (proof nêu id khác →
`no_candidate`) và `repoName`/`repoLabel`; `DialogGuards` bắt Esc ở capture khi sheet lồng trong sheet chi tiết (đo Firefox 152:
một Esc bắn `cancel` cho cả hai dialog) và trả focus về nút mở; khoá có sẵn `git.diffTruncated` thay cho `ux.git.diffTruncated`
viết nhầm trong hợp đồng (đã sửa §3).
[Đ] clone tại `880df085` + 15 tệp (cmp trùng checkout), env sạch 10:42–10:45: typecheck 0; ba tệp 59/59; unit 1024 = 1021 / 2 fail
cũ (#204, #612) / 1 skip; `verify --only evidence,ux-frame,fit` 3/3 (135 s); mutant của Cha **6/6 chết** (bỏ `^{commit}`, bỏ kiểm
cùng cỡ, không bắt ambiguous, fallback repo đầu, không tự nói truncated, nhận SHA hoa). Worker tự báo 29/29 mutant và frame-diff
5/5 với nền 0.16.10 — không chạy lại riêng (`ux-frame` trong verify đã là frame-diff).
**Chưa đo:** Chrome/Safari (bẫy Esc chỉ đo Firefox 152.0.3); `worktree.list` thật của Herdr trên đường UI → bridge → TuiBackend
(UI chỉ qua FakeBackend, adapter qua `createGit.call` + git thật trong `/tmp`); chữ VI trong trình duyệt; patch 256 KiB.

## O9-2 xong (Cha nghiệm thu 07/12 13:35 — `4d854704`) — hàng chờ phán quyết, D11-C1

Worker `e5bc3373` (request `cffff851`, `zai/glm-5.3` max). Nhận toàn bộ theo hợp đồng §4: `plugin/agents/server/review-index.mjs`
(`reviewIndexOf` thuần: whitelist hàng, con trỏ `<startedAt>:<requestId>`, `limit` 1..200, `skipped` không im lặng, request hiện tại
của registry đè file cùng requestId), `control.mjs` `reviewIndex()` (đọc mọi `reports/<worker>/<request>.json` + registry; không gọi
Herdr, không ghi), CLI `agents review`, RPC đọc `agents.review { cursor?, limit? }` + `toReviewPage` (cắt 240, sha 40 hex, 4 quyết
định, tối đa 200 hàng), `components/agents/review/*` (mục dưới bảng view Agents, lazy theo mount/host, 50 hàng/trang, More theo con
trỏ, lọc cục bộ; chọn hàng → sheet request đó bằng đúng hai id, report sai ref → không vẽ chữ, EvidencePanel + DiffProof của O9-1
dùng lại; không nút phán quyết), 16 khoá `ux.review.*` en + vi.
Lệch đã nhận: `plugin/agents/server/install.mjs` thêm `server/review-index.mjs` vào bundle (bắt buộc — cổng `npm test` bắt bundle
thiếu file); `s4-agents-firefox.mjs` thêm `agents.review` vào `permitted`; `AgentsView.tsx` một dòng import ngoài "mount point".
[Đ] clone tại `aea70160` + 23 tệp (cmp trùng checkout), env sạch 13:19–13:34: herdview typecheck 0; unit **1037 = 1034 / 2 fail cũ
(#204 `hc-backend-robust`, #615 `s6-rpc-count`) / 1 skip** (+13 test); gốc `agents-review-index` + `agents-handoffs` +
`agents-install` + `agents-plugin` 121 = 120/1 — fail #108 "history tells the handoffs…" là flake tải (chạy riêng 1/1);
`verify --only review-queue,evidence,s4-agents,ux-frame,fit` **5/5** (134 s). Mutant của Cha **16: 15 chết** (lộ khoá ngoài
whitelist; bỏ thứ tự chưa phán quyết trước; con trỏ lặp hàng; live không đè file; nhận con trỏ tuỳ ý; note không cắt 240; không
giới hạn 200 hàng; bỏ guard bundle cũ; lọc phân biệt hoa thường; sheet RPC bỏ `requestId`; poll 1 s; More bỏ con trỏ; bundle thiếu
`review-index.mjs`; `s4-agents` không cho `agents.review` → suite báo 3 lần đọc). Sống: **M5** CLI `--limit ≤ 500` — tương đương,
`reviewIndexOf` vẫn từ chối > 200 (đã có test). **Mutant poll 5 s sống** với suite của worker → Cha thêm một assertion
`review-queue-firefox.mjs` (đứng im 5,5 s sau lần đọc cuối, không có lần đọc mới) → chết. Worker tự báo 44/44 mutant — không chạy lại.
Ảnh điện thoại (FakeBackend): `/tmp/hv-o92-accept/shots/`.
**Chưa đo:** Chrome/Safari; chỉ mục với ~10k report (mỗi trang đọc lại mọi file — bộ đệm con trỏ khi chỉ mục đổi); CLI `review` trên
state thật (plugin đang chạy giữ mã cũ tới khi khởi động lại Herdr — quyết định của chủ repo); nhiều host cùng lúc; chữ VI trong
trình duyệt (suite chạy en). Tiếp: O9-3 StepProof (O9-3 → O9-4), song song được với O9-5 → O9-6; O9-7 cuối.

## O9-3 (soạn 07/12 14:05 — chưa gửi: cả hai nhà cung cấp model đều hết hạn mức)

**→ Đã gửi 07/12 22:39:59 trên deepseek (worker `0a709d78`; `max` gap 2 lần `response_limit`, `high` mới viết được), xong `101a7193` (08/12 00:33) — xem `O9-release-core.md` §7.**

Hợp đồng `O9-release-core.md` (§0 số đo trên máy này lúc 13:50–14:05: tag annotated, sha1/sha512 của tarball trên registry, giờ
`time` của registry, `MainPID`/`WorkingDirectory`/`ActiveEnterTimestamp` của `herdgate.service`, sha256 `runtime/web/index.html`
bản ghim = byte `127.0.0.1:8833` phục vụ; §1 kho 0600 dưới `~/.local/state/herdgate/release-proof/records/`, không đường dẫn
tuyệt đối/token/nội dung unit; §2 `ReleaseRecord`/`StepProof`/`DeployRecord`; §3 sáu bước với lệnh con và quy tắc
pass/fail/pending; §4 CLI `herdgate release …`; §5 cổng; §6 phác O9-4). Brief `briefs/O9-3-step-proof.md` (7,8 KiB): viết
`bin/release-proof.mjs` + một nhánh trong `bin/herdgate.mjs`, test với runner giả, chạy thật **chỉ đọc** với 0.16.11.
**Chưa gửi** [Đ]: `abfcab7e` (O8-3f) chết `billing` 429 của zai lúc 13:52 (hết hạn mức, mở lại 00:06:15 +07 08/12), đổi sang
`openai-codex/gpt-6.2-sol` xhigh theo chính sách chủ repo (09:47) thì `usage_limit: usage cap reached` ngay 13:59:47; hai
request `08858b29`, `95e0923d` ghi `defer`. Chờ chủ repo chọn model cho O8-3f và O9-3 (một worker mỗi nhà cung cấp; O8-3f đo
INP cần máy yên tĩnh → O9-3 gửi sau khi O8-3f đo xong, hoặc làm O9-3 trước nếu O8-3f phải chờ zai).

## O9-4 xong (Cha nghiệm thu 08/12 11:47 — `a67b6307`, worker `a2814f19`)

`release.read`/`release.list` do adapter trả lời trên host (`adapter/release-records.ts`, protocol thuần `src/lib/protocol/release.ts`),
`ReleaseHistory` trong tab History + sheet `ReleaseChecklist`, 49 khoá i18n × 2, suite `release-firefox.mjs`. Cha thêm: cổng file thường
trước `open` (FIFO treo bridge — C44), kho tự từ chối lệnh lạ, +3 test, + bước rớt/nối lại trong suite. Clone: unit 1137 = 1136/0/1,
`tsc` 0, full `verify` 39/0/3 (hai lần); mutant Cha unit 22/22, suite 4/4. Law và số đo đầy đủ: `O9-release-core.md` §10.
**Chưa:** bằng chứng DOM cho "Observed only" ở host fleet; kho lớn không cache.

## O9-5 xong (Cha nghiệm thu 08/12 14:15 — `c7e13d0c`, worker `259e9e3a`)

`milestone.list` do adapter trả lời trên host, không UI: Agents (`milestone-index.mjs` thuần, `control.mjs:2136` chung
`gatherReports()` với `reviewIndex`) + kho phát hành, 7 kind, `hostId` = sha256(seed)[:16], keyset không "unknown cursor", plugin
0.13.0. Cha bắt lỗi thật mà test + 10 mutant của worker không thấy: con trỏ thiếu `@` của `deployId` CLI (`gate@2574867`) → phân
trang dừng im lặng ở dòng deploy (C45); + `DEPLOY_ID` (deploy lạ được đếm), `sourceRef` đường dẫn → `null`, bundle cũ là lỗi của
`milestone.list` (mutant Q16 sống). Clone: unit **1161 = 1160/0/1**, root **789 = 773/0/16**, `tsc` 0, full `verify` 39/0/3 (hai
lần); mutant Cha 20/20; probe thật 355 dòng / 2 trang, state không đổi. Law và số đo: `O9-release-core.md` §11.
**Chưa:** `agents install` (bundle 0.13.0 chưa trên máy — việc của chủ repo), máy thứ hai.

## O9-6 (gửi 08/12 14:20 — tách hai)

- **O9-6a lõi** `metric.series`: brief `briefs/O9-6a-series-core.md` (`608150da`); worker `8fa33d8c` (workflow `a3ded68b`), gửi 14:20 với
  thinking high; **14:27 Cha đóng pane ở phút 7 → `resume --thinking max`** theo lời chủ repo ("sub deepseek-4.1-flash mặc định max"),
  phiên Pi cũ mở lại ở `wR:t2B/wR:p4Z`, profile `max`; lần gửi prompt kế tiếp bị chặn vì kết quả "bị ngắt" còn chờ vào phiên Pi của Cha
  (`send`: "Previous result is still queued for its parent session") — gửi lại ở lượt kế tiếp khi callback tới; nếu không tới:
  `close --yes` + `handoff --from 8fa33d8c`. Ba file worker đã viết còn nguyên trong kho. Hold 20:20.
  Quan sát [Đ]: `resume` mở pane + đổi profile xong nhưng etapa prompt ghi `control_failed` (không có nguyên nhân) — [T] plugin ghi
  message vào lỗi để cha đọc.
- **`agents install` đã chạy 14:28** (lời chủ repo "tự chạy luôn", lúc worker đóng): bundle `bundle-b1512f05bcb583c6dcaaf26c8499a5d4`
  0.13.0, enabled; đo qua chính loader của adapter (`herdr plugin list` → nạp module trong bundle) trên bản chép registry:
  `milestoneIndex()` 347 dòng / 62 ms, `reviewIndex()` vẫn trả lời, `milestone.list` qua adapter OK; 5 file chính sha trùng repo.
  **Cửa sổ operator công khai vẫn ghim `9e5b3539`** (code trước O9-4/O9-4) → chưa trả `release.*`/`milestone.list` cho tới khi deploy
  lại (việc của chủ repo). Tám số liệu cố định (`verify.verified/failed/partial`,
  `verdict.accept/reject/open`, `release.recorded/probed`) đếm từ dòng mốc O9-5 theo ngày + `zone` (phút, không DST); `null` ≠ 0;
  `complete` theo từng nguồn (cận dưới khi `skipped > 0`, ngày `coveredFrom`, hôm nay); ≤ 92 ngày; **không cursor** [T khác D13: cửa sổ
  tường minh, không trạng thái ẩn]; không UI, không đổi plugin (0.13.0).
- **O9-6a XONG — code `eb2eb927`** (Cha nghiệm thu 15:55): 8 file của worker + 1 test của Cha (một đồng hồ cho cả lời gọi — mutant
  R26 sống) + hai chú thích. Clone `0c1930bc`+8: `tsc` 0; unit **1191 = 1190/0/1** (1161 + 29 + 1); root **789 = 773/0/16**; full
  `verify` 39/0/3 ×2 (335 s, 335 s); mutant Cha 24/24 (+2 tương đương), worker 15/15; probe thật qua loader adapter: 12 ngày, 0
  sai lệch so với bucketing độc lập 358 dòng. Law: `O9-release-core.md` §12. **Chưa:** đường live socket Herdr thật, zone khác
  +420, UI. Lượt cuối của worker là lượt chủ repo gõ tay → không callback/report (brief A2 `2026-12-08-agents-queue/pane-turn.md`).
- **O9-6b UI** (chưa viết brief — tiếp theo): §3.1 mốc (timeline `milestone.list` 50 dòng/lần, mở Evidence/Release theo đúng ID) +
  §3.3 xu hướng (`InsightTrends`: Pane | Verify | Release, kỳ 7/30/90 ngày, `zone` = độ lệch của trình duyệt, bảng số kể cả 0, "≥ n"
  khi `complete: false`, "chưa có dữ liệu xác nhận" khi `null`) + "Pane" = snapshot trong phiên (client, không RPC, không tăng clock
  để tạo điểm). Trước đó: A2 (lượt gõ tay được theo dõi — `2026-12-08-agents-queue/pane-turn.md`) để callback không mất nữa.
- **A2 gửi 15:58** (sau khi chủ repo chốt "A2 trước, O9-6b sau hoặc song song nếu không conflict"): worker `c4d7f28d` (workflow `1a7e2ca6`), max,
  hold 21:58; file của nó: `plugin/agents/server/{transcript,control}.mjs`, `herdr-plugin.toml`, `plugin/agents/README.md`,
  `test/agents-pane-turn.test.ts` — rời với herdview.
- **A2 XONG — code `a69c1bcf`** (Cha nghiệm thu 18:25): plugin 0.13.1 nhận nuôi lượt gõ tay thành request `source: "pane"`
  (`adoptPrompt` + `paneTurn` trong `observe`, checkpoint request cũ, `warning: "pane_turn_untracked"`, nhãn CLI). Lượt đầu của
  worker trên cả brief chết `response_limit` → bốn bước hẹp. Clone sạch `bfb2c713`+7: `pane-turn` 28/28, `agents-*` 204 = 202/0/2,
  bộ gốc **817 = 801/0/16** (711 s); mutant Cha 20/27, worker 19. Chi tiết + "chưa" ở footer `pane-turn.md`. **Đã cài 18:40**
  (bundle `fe4502b5…` 0.13.1) và **đã kiểm thật 18:50**: lượt gõ tay bằng `herdr agent prompt` → 6 s sau có request `(typed in the pane)`,
  reply, callback (footer brief).
- **Cửa sổ operator công khai đã deploy lại 18:53 tại `93acc3ed`** (lời "làm theo khuyến nghị"): checkout ghim
  `~/.local/share/herdview-operator/checkout-93acc3ed/tree/herdview` (clone shared, `node_modules` symlink), `pinned` = `93acc3ed`,
  unit `herdview-operator.service` active 18:53:29 (MainPID 3433585), "ready on 127.0.0.1:7847; resident"; dist mới có
  `insights.trends` (3 asset) và `metric.series` (2 asset); public `GET /` → 302 Access (như trước). Lỗi của Cha: lần deploy đầu
  chạy dưới `env -i` → `systemctl --user daemon-reload` không nối được bus (exit 2) sau khi dist đã đổi → ~1 phút tiến trình cũ
  phục vụ dist mới; chạy lại dưới env thường → xong. `verify-public` exit 2 = Access chặn (cần service token — vẫn tồn đọng).
- **O9-6c + A3 gửi 19:15** (lời "làm theo khuyến nghị"): hai worker chạy song song, file rời. **O9-6c** = tab Insights ›
  Milestones (`milestone.list` 50 dòng/lần, tải thêm đúng một RPC, sheet đúng ID: release → `ReleaseChecklist`, request →
  `ReviewRequestSheet`/`agents.report`) — brief `briefs/O9-6c-milestones.md`. **A3** = `release approve` từ chối khi bump/tag/
  package/registry mới nhất chưa pass hoặc thiếu suite / suite đỏ — brief `2026-12-08-agents-queue/approve-guard.md`. Lượt đầu của cả
  hai là **bước 0 hẹp** (C42).
- **A3 XONG — code `289b7908`** (Cha nghiệm thu 08/12 20:05): worker `1372dcb4` (wf `70d10c14`), hai bước hẹp (test đỏ →
  `approveBlockers`). `approve` từ chối exit 2 trước `save`: proof **mới nhất không-suite** của bump/tag/package/registry phải pass
  (thiếu = nêu `missing`); suite gom theo tên, **mới nhất mỗi tên** pass, ≥ 1 tên — luật "mọi proof suite pass" của Cha bị lộ lỗ
  hổng khi đối chiếu code (`prove` không `--suites` đẩy proof `skipped`, record chỉ nối thêm → khóa vĩnh viễn). Test cũ từng duyệt
  một record đỏ; giờ đòi từ chối. Clone sạch: `release-proof` 28/28, `release-*`+`loop-status-op` 39/39, mutant Cha 10/10; record
  thật đọc chỉ-đọc: `suite root-unit: fail; suite herdview-unit: fail`. **Chưa:** full root suite với thay đổi này, không chạy
  `approve` thật.
- **O9-6c XONG — code `c19ee714`** (Cha nghiệm thu 08/12 22:00): worker `212f7ec9` (wf `7e225ac2`), 8 lượt hẹp (thuần → hook+tab →
  sheet → 3 chết `response_limit` → 3b suite → 3c-1 → 3c-2 → 4; **C48**). 14 file (+1766/−6): `lib/client/insights-milestones.ts`
  (39 test; khử trùng `hostId + id`, trang invalid giữ con trỏ của trang tốt), hook `useMilestones` (một RPC mỗi thao tác, `load`
  theo key host, offline giữ dây), `MilestonesTab` (Segmented 5 nhóm "trong N dòng đã tải", `<ol>` mới nhất trước, nút `RowAction`
  chép id đầy đủ), sheet đúng ID (`sheetTargetOf` chỉ đọc trường của dòng; `review-summary.ts` dựng hàng với `null`, không bịa;
  `ReviewRequestSheet` +prop `note`), 30 khoá en/vi, suite Firefox `insights-milestones`. **Cha bắt qua ảnh + probe:** nút chép
  `CopyAction` (widget bong bóng chat, `container-type: inline-size`) làm khay hành động rộng 0 ở **cả hai khổ** → đổi sang
  `RowAction`; ba dữ kiện "chưa có bản ghi/chưa kiểm/chưa phán quyết" dưới một mốc *verdict* nói ngược → ẩn khi có `note`. **Hai
  tiền đề sai trong brief của Cha** worker bắt trước khi viết (id release không hợp lệ với `RELEASE_ID`; `requestId: null` bị
  decoder bỏ). Đo: `tsc` 0; unit **1253 = 1252/0/1**; full `verify` **41/0/0/0/3** (372 s); mutant Cha lib 16/17 (1 tương đương) +
  UI 6/7 (1 không với tới: nút đã ẩn). **Chưa:** socket Herdr thật + store release thật qua tab; mặt dòng 40 px ở coarse
  (kit-wide, [T] lát riêng).
- **O9-6b tách thêm [T] (Cha, 16:45): 6b = tab Trends** (§3.3: Pane | Verify | Release, kỳ 7/30/90, `zone` của trình duyệt, bảng số
  là nguồn thật, "≥ n", "–"; **song song với A2** vì file rời — worker không chạy test gốc, A2 không chạy test herdview): brief
  `briefs/O9-6b-trends.md`. **6c = timeline mốc §3.1** (`milestone.list` 50 dòng/lần + sheet Evidence/Release theo đúng ID, tái dùng
  component O9-2/O9-4) — sau khi A2 đổ bộ (dòng `source: "pane"` sẽ hiện ở đó).
- **O9-6b XONG — code `159e4f10`** (Cha nghiệm thu 08/12 17:35): worker `4efa13c0` (workflow `71ddbd8b`), lượt đầu trên cả
  brief chết `response_limit` (60 lệnh chỉ đọc, khối thinking ~49k chữ — C42) → Cha gửi lại **ba bước hẹp** (thuần → UI →
  suite), mỗi bước một nghiệm thu trên clone sạch. 14 file (+1529/−24): `protocol`-thuần `insights-trends.ts` (23 test), hook
  `useMetricSeries` (một RPC mỗi lần đọc, `load` theo key), `TrendsTab`, tab qua `t()`, 44 khoá en/vi, CSS, suite Firefox
  `insights-trends` (fixture bằng chính `parseSeriesCall` + `seriesOf`, đếm RPC, `MutationObserver`). **Cha bắt hai lỗi qua ảnh**
  (worker không xem được): `.hv-sr-only` chỉ ở `evidence.css` → in "≥ 0at least 0"; khối cuộn không `position: relative` → hộp
  1 px tuyệt đối thoát ra, trang cuộn ngang 311 px ở 390. Đo: `tsc` 0; unit **1214 = 1213/0/1**; full `verify` **40/0/0/3**
  (365 s); mutant Cha 12/15 (3 tương đương) + UI 5/5 + hook 1/1. Ảnh: `/tmp/hv-a2-accept/shots6b/`. **Chưa:** DST thật, host
  cloud, 200%, tương phản hai theme, 44×44 của `Segmented` ở 390; **O9-6c** = timeline mốc §3.1 + sheet theo ID (chưa viết brief).
