# O.9 — Hợp đồng lõi cho duyệt (DiffProof, ReviewSummary)

Thiết kế: `02-design-review.md` (§3.1 trung tâm duyệt, §3.3 diff). Quyết định: D11-C1/C2 (`04-decisions.md:502–503`),
chủ repo chọn (a) `:527`. Guard gộp (C3) đã có từ O.5a — không đụng. Số dòng là của HEAD `67bb20b5` [Đ].

## 0. Đã có [Đ] — kiểm lại trước khi làm

- `git.diff { path, file?, staged }` → `{ text, truncated }` (`herdview/src/lib/protocol/git.ts:145, 173`); `git.show
  { path, commit }` (`:147, 186`); `HASH = /^[0-9a-f]{4,64}$/` (`:53`, hàm `hash()` `:129`); `MAX_DIFF_BYTES = 256 KiB`
  (`:334`); bộ đọc kết quả cắt theo cap (`:365–369`). Adapter: `dispatch()` `herdview/adapter/git.ts:68`, `git.show`
  `:94–95` (`maxBytes: MAX_DIFF_BYTES`), `createGit` `:189`, đối chiếu inventory → `git_forbidden` `:216`, lỗi git →
  `git_failed` + thông điệp `:229`.
- Web **không có** đường dẫn cwd/worktree của worker: `toSubagent` giữ danh sách trắng để máy ghép đôi qua Gate không
  thấy thư mục nhà (`herdview/src/lib/protocol/subagents.ts:8–13`); có `branch`, `worktree: { branch, state }` (`:222–223`) và cây git của request `SubagentTree { branch, headAtStart, headAtEnd, dirtyAtEnd }` (`:150–155`, `:136`).
- VerifyProof (bản gọn): `headSha`, `headMatch`, `status`, `source` (`subagents.ts:166–176`). EvidencePanel hiện
  `proof.headSha` + khớp HEAD (`herdview/src/components/agents/evidence/EvidencePanel.tsx:64, 83`); chỗ gọi
  `SubagentDetail.tsx:343`.
- Inventory worktree của host: `RepoRef { path, label, branch, repoKey, repoName, isLinked }`
  (`herdview/src/lib/client/git.ts:12–19`), đọc qua `useGitRepos` (`components/git/useGit.ts:31`); một nhánh chỉ
  được một worktree giữ (Git) nhưng **nhiều repo** khác nhau có thể cùng tên nhánh.

## 1. Law ghim worktree của request (dùng chung cho DiffProof và xác nhận gộp)

`DiffProofTarget = { ok: true, path, baseSha, candidateSha } | { ok: false, reason }` với `reason` ∈
`"no_tree" | "no_candidate" | "no_worktree" | "ambiguous_worktree" | "offline"`.

- `baseSha = tree.headAtStart`, `candidateSha = verification.headSha ?? tree.headAtEnd` (bằng chứng trước, cây sau);
  thiếu một trong hai → `no_tree` / `no_candidate`. `tree.dirtyAtEnd === true` → vẫn xem được diff nhưng sheet ghi rõ
  "cây bẩn lúc kết thúc" — diff là giữa hai **commit**, không nói gì về phần chưa commit.
- `path` = hàng `RepoRef` **duy nhất** trong inventory có `branch === tree.branch`; 0 hàng → `no_worktree`; ≥ 2 →
  `ambiguous_worktree`. **Không** fallback về repo đầu, không đoán theo tên repo (thiết kế §3.2).
- Hàm thuần `diffProofTarget({ tree, verification, repos, online })` — test bảng đúng/từng lý do.

## 2. DiffProof (D11-C2) — `git.diffRange`

Yêu cầu (server → host): `{ method: "git.diffRange", path, baseSha, candidateSha }`.

- Biên server (`parseGitCall`, `protocol/git.ts`): `path` như mọi method (`repoPath` `:85`); `baseSha`, `candidateSha`
  phải khớp `HASH` (`:53`: 4–64 hex, không nhận tên nhánh/tag/ký tự khác) — lỗi `GitParamError("<key> must be a commit
  SHA")`. Thêm `"git.diffRange"` vào `GIT_METHODS`/danh sách đọc (`GIT_READ_METHODS` `:19–22`) — **không** vào `GIT_REMOTE_METHODS`.
- Adapter (`herdview/adapter/git.ts`, nhánh mới trong `dispatch`): **một** lệnh
  `git rev-parse <base>^{commit} <cand>^{commit}` (read, cap nhỏ) → hai SHA đầy đủ cùng cỡ (40 hoặc 64 hex), khác cỡ/
  thiếu → `git_failed`; rồi **một** lệnh
  `git -c core.fsmonitor=false diff --no-ext-diff --no-textconv --no-color --find-renames <baseFull> <candFull> --`
  với `maxBytes: MAX_DIFF_BYTES`. Không đọc file nào khác, không `--stat` riêng.
- Kết quả: `{ method, path, baseSha: <đầy đủ>, candidateSha: <đầy đủ>, text, truncated }` — `baseSha`/`candidateSha`
  trong kết quả là **SHA đã resolve**, để UI so với SHA đã ghim (khác → `ux.review.changed`, không vẽ diff như thể
  đúng cặp). `baseSha === candidateSha` (sau resolve) → `text: ""`, `truncated: false`. `truncated: true` nghĩa đã cắt
  ở 256 KiB: UI **không** được khẳng định "sạch"/"toàn bộ".
- Bộ đọc phía web (kiểu `readGitText` `:365–369`): SHA phải full hex (40/64), text lọc ký tự điều khiển như diff
  thường, cắt `MAX_DIFF_BYTES`.
- Quyền: method **đọc** — scope `read` xem được; không có RPC ghi nào trong lát này.

## 3. Sheet DiffProof (UI, tối thiểu theo `02-design-review.md` §3.3, §4, §7, §8)

- Mở từ EvidencePanel bằng nút `ux.review.inspect` ("Xem worktree đã kiểm"), chỉ **khi** `diffProofTarget(...).ok`;
  khi không ok: một dòng lý do (`ux.review.noWorktree`, `ux.review.ambiguousWorktree`), không RPC, không nút.
- Nội dung: một hàng đầu `repoName · label` + `base @<7 hex>` → `candidate @<7 hex>` với SHA đầy đủ đọc được
  (`<code>` + `title`), nhãn nguồn `ux.review.diffSource` `{source: "base → candidate"}`; patch qua `CodeBlock`
  (ngôn ngữ `diff`, `highlightLines={addedLines(text)}` như `ChangesTab.tsx:127`); `truncated` → `git.diffTruncated`
  + `ux.review.truncated` ("Bản đã cắt ở 256 KiB — không khẳng định đủ."); lỗi → `ErrorState` với mã
  (`git_failed`, `git_forbidden`, `git_unavailable`) + "đọc lại" một lần, không retry tự động.
- Lazy: chỉ gọi RPC khi sheet mở; đổi request đang chọn mà sheet còn mở → đóng sheet (không giữ patch của request
  cũ); offline → `offline` (không xếp hàng gọi lại khi có mạng). Không socket/poll mới.
- Phone 390: một cột, hai SHA không truncate (cho phép ngắt dòng), thân cuộn, nút Đóng 44×44, Esc đóng.
- Chuỗi mới qua `t()` ở **cả** `herdview/src/lib/i18n.ts` (en) và `herdview/src/lib/i18n.vi.ts` (vi).

**Sửa sau O9-1 (07/12 10:47):** khoá truncated là `git.diffTruncated` (có sẵn), không phải `ux.git.diffTruncated`. `diffProofTarget`
NHẬN thêm `requestId?`/`workerId?` — bằng chứng nêu request/worker khác thì candidate coi như thiếu (`no_candidate`); trả thêm
`repoLabel`/`repoName`. Dòng lý do chỉ hiện cho `no_worktree`/`ambiguous_worktree` (các lý do khác panel bằng chứng đã tự nói).
Sheet lồng trong sheet chi tiết (phone) cần giữ Esc ở capture và tự trả focus về nút mở (Firefox 152 bắn `cancel` cho cả hai dialog).

## 4. ReviewSummary (D11-C1) — chỉ mục đọc theo host, có con trỏ

Số đo [Đ] trên máy này (07/12 09:50): `reports/<workerId>/<requestId>.json` — **246** file trong 162 thư mục, tất cả đọc
được, 46 có `verdict`, lớn nhất 14 543 B, tổng 0,9 MB; `gc()` chỉ dọn worktree (`control.mjs:1897–1933`) — report không
bị xoá; worker retire bị gỡ khỏi registry (`state.mjs:7` `workers.sqlite`) nhưng report còn. `verdict()` ghi
`{ decision, note, at, requestId, by: "parent" }` (`control.mjs:1746`); request lịch sử chỉ còn `delivery: { phase }`
(`report.mjs:27`), request hiện tại có đủ `delivery`; `readReport` `report.mjs:62–78` (cap 512 KiB, `O_NOFOLLOW`);
`compactVerification` `verify-proof.mjs:155`; `history()` `control.mjs:1934–1978` là mẫu đọc report + registry.

**Plugin** — hàm đọc mới trong controller, `reviewIndex({ cursor, limit })`:
- Nguồn: mọi file report đọc được + request hiện tại của worker còn trong registry (`reportRecord`). File không đọc
  được bỏ qua và **đếm** vào `skipped` — không im lặng.
- Một hàng cho mỗi request: `requestRef { workflowId, workerId, requestId }`, `asOf` (epoch ms lúc đọc), `startedAt`,
  `endedAt | null` (`phaseAt` khi phase ∈ FINAL như `history()`), `outcome` (`result.status | null`), `mode`, `role`,
  `delivery { phase, outcome?, acceptedAt? }`, `verdict? { decision, note, at, by }`,
  `proof? { status, headSha, headMatch, reportHash, exit, source }` (bản gọn của `verification`; không `suites`),
  `candidateSha` = `verification.headSha ?? tree.headAtEnd ?? null`, `dirtyAtEnd`, `worktreeRef { branch } | null`
  (web ghim `repoKey` theo §1 — plugin **không** đưa đường dẫn), `retired` (từ report khi có).
- Thứ tự: **chưa có verdict trước**, rồi có verdict; trong mỗi nhóm `startedAt` giảm dần. Không suy rủi ro, không điểm.
- Con trỏ: chuỗi mờ `<startedAt>:<requestId>` của hàng cuối; `limit` 1..200 (mặc định 50); trả `{ rows, nextCursor:
  string | null, sourceState: { reports, skipped, live, since: "0.11.0" } }`. `nextCursor` null = hết. Không ghi gì.
- CLI: `herdgate agents review [--cursor …] [--limit N]` in bảng; web: RPC đọc `agents.review { cursor?, limit? }`
  thêm vào `SUBAGENT_READ_METHODS` (`herdview/src/lib/protocol/subagents.ts:18`), adapter `toReviewSummary` (danh sách
  trắng như `toSubagent`: không đường dẫn, `note` cắt 240, sha 40 hex hoặc null), nhánh `adapter/subagents.ts:117–119`.

**UI** — `ReviewQueue` (`herdview/src/components/agents/review/`), một mục trong view Agents, theo `02-design-review.md`
§3.1, §5, §6, §7: tiêu đề `ux.review.queue`; mỗi hàng: 8 hex của request + `role` + **ba dữ kiện độc lập** — delivery
(nhãn chữ), verify (`ux.evidence.*` có sẵn), verdict (`ux.review.parent` {decision} hoặc `ux.review.pending`). Chọn hàng
→ mở chi tiết request đó bằng `agents.report { id, requestId }` có sẵn (không fallback sang request khác). **Không** nút
phán quyết, không approve; Skip chỉ chuyển focus; lọc là cục bộ, không đổi verdict; `nextCursor` ≠ null → dòng
`ux.review.queuePartial` + nút "Thêm" đọc trang kế. `sourceState.skipped > 0` → dòng nói có `n` report không đọc được.

**Sửa sau O9-2 (`4d854704`).** (a) CLI `review` in **một dòng mỗi hàng** (`reviewLine`: giờ · 8 hex · role · delivery · verify · verdict),
không phải bảng. (b) `delivery` của hàng sống lấy từ registry (`{ phase, outcome?, acceptedAt? }`); file chỉ giữ `phase` — một request
hiện tại đè file của chính nó. (c) Verdict có `decision` lạ vẫn là "đã phán quyết" ở plugin (xếp nhóm dưới); web đưa `decision: null`,
không lấy làm "chưa phán". (d) `toReviewPage` cắt còn tối đa 200 hàng; hàng thiếu `requestId` bị bỏ. (e) Chi tiết hàng là một sheet
(`ReviewRequestSheet`) dùng lại `EvidencePanel` + DiffProof (O9-1), chỉ mount khi có hàng. (f) `server/review-index.mjs` phải vào
`install.mjs` assets — quên là bundle cài không import được. (g) Suite phải kiểm "không poll" bằng một khoảng đứng yên dài hơn nhịp
phím (5,5 s) — mutant poll 5 s sống với các assertion cũ.
