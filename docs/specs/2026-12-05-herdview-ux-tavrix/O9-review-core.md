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
  (ngôn ngữ `diff`, `highlightLines={addedLines(text)}` như `ChangesTab.tsx:127`); `truncated` → `ux.git.diffTruncated`
  + `ux.review.truncated` ("Bản đã cắt ở 256 KiB — không khẳng định đủ."); lỗi → `ErrorState` với mã
  (`git_failed`, `git_forbidden`, `git_unavailable`) + "đọc lại" một lần, không retry tự động.
- Lazy: chỉ gọi RPC khi sheet mở; đổi request đang chọn mà sheet còn mở → đóng sheet (không giữ patch của request
  cũ); offline → `offline` (không xếp hàng gọi lại khi có mạng). Không socket/poll mới.
- Phone 390: một cột, hai SHA không truncate (cho phép ngắt dòng), thân cuộn, nút Đóng 44×44, Esc đóng.
- Chuỗi mới qua `t()` ở **cả** `herdview/src/lib/i18n.ts` (en) và `herdview/src/lib/i18n.vi.ts` (vi).

## 4. ReviewSummary (D11-C1) — bản nháp, chốt khi viết brief O9-2

`ReviewSummary = { requestRef, asOf, delivery, verdict?, proofRef?, candidateSha?, worktreeRef?, sourceState }` theo
host + cursor; thứ tự sắp: chưa đủ chứng cứ → chờ → đã có verdict (không suy rủi ro/độ tin). `worktreeRef` ở đây là
**nhánh** + `repoKey` khi ghim được theo §1, không phải đường dẫn. Nguồn: report từng request (`plugin/agents/server/
report.mjs`), registry (`control.mjs` `history`), bằng chứng kiểm (`verify-proof.mjs`). Đọc — không ghi.
