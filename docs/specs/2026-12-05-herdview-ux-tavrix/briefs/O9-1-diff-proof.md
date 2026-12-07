# O9-1 — DiffProof: `git.diffRange` giữa hai commit + sheet mở từ EvidencePanel (D11-C2)

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ `67bb20b5` (sau đó chỉ thêm commit docs của Cha — mã không đổi; cây sạch trừ
`docs/research/2026-12-05-crossdesk/` untracked — không phải của bạn). **KHÔNG commit, KHÔNG git add/checkout/stash/
clean/worktree.** Đọc trước, theo thứ tự: `docs/specs/2026-12-05-herdview-ux-tavrix/O9-review-core.md` (hợp đồng —
§0 số đo của Cha, kiểm lại; §1 luật ghim worktree; §2 DiffProof; §3 sheet), rồi `02-design-review.md` §3.3, §4, §6
(copy), §7, §8 cùng thư mục. Một worker khác đang sửa `herdview/test/perf/**` trong cùng checkout — không đụng.

## Vì sao

Duyệt một request cần xem **đúng** khác biệt giữa commit lúc request bắt đầu và commit đã kiểm. Hôm nay web chỉ có
diff làm việc/staged theo file (`git.diff`) và patch **một** commit (`git.show`) — mô tả patch của một commit không
phải so sánh candidate. Thiết kế §3.3: chỉ đối chiếu base→candidate khi có `DiffProof{repo, baseSha, candidateSha,
kind, patchRef, truncated}`; `truncated` thì không khẳng định sạch. Lát này làm phần nhỏ nhất đóng được: một method
đọc + một sheet; **không** đụng guard gộp (đã có, O.5a), **không** làm ReviewQueue (O9-2).

## Việc (mỗi mục có test đỏ trước khi viết code)

1. **Protocol** `herdview/src/lib/protocol/git.ts`: thêm `"git.diffRange"` vào `GIT_READ_METHODS` (`:19–22`; `hv.ts:113`
   đã spread danh sách này), union `{ method: "git.diffRange"; path; baseSha; candidateSha }`, nhánh `parseGitCall`:
   `path` qua `repoPath` (`:85`), hai SHA qua `HASH` (`:53`, 4–64 hex — hàm `hash()` `:129`) với thông điệp
   `baseSha must be a commit SHA` / `candidateSha must be a commit SHA`. **Không** vào `GIT_REMOTE_METHODS`.
   Bộ đọc kết quả `readDiffRange(raw)`: `baseSha`/`candidateSha` phải **đầy đủ** (40 hoặc 64 hex, cùng cỡ), `text`
   lọc như `readGitText` (`:365–369`), cắt `MAX_DIFF_BYTES`.
2. **Adapter** `herdview/adapter/git.ts` — nhánh `dispatch` mới: một lệnh
   `rev-parse <base>^{commit} <cand>^{commit}` (read, cap nhỏ) → hai SHA đầy đủ; thiếu/cỡ lệch → `git_failed`; rồi một
   lệnh `diff --no-ext-diff --no-textconv --no-color --find-renames <baseFull> <candFull> --` với `maxBytes:
   MAX_DIFF_BYTES` (mẫu `git.show` `:93–95`). Hai SHA bằng nhau sau resolve → `text: ""`, `truncated: false`. Kết quả
   echo **SHA đã resolve**. Không `--stat` riêng, không đọc file khác.
3. **Model thuần** `herdview/src/components/agents/evidence/diff-proof.ts`: `diffProofTarget({ tree, verification,
   repos, online })` → `{ ok: true, path, baseSha, candidateSha, repoLabel } | { ok: false, reason }` đúng §1
   (duy nhất theo `branch`; không fallback repo đầu).
4. **Sheet** `herdview/src/components/agents/evidence/DiffProofSheet.tsx` + nút `ux.review.inspect` trong
   `EvidencePanel.tsx` (chỉ khi `ok`; không ok → một dòng lý do, không RPC). Nội dung, lazy, offline, lỗi, phone 390,
   đóng khi đổi request — đúng §3. Dùng lại `CodeBlock` (như `ChangesTab.tsx:127`), kit có sẵn; không component mới
   của vendor. Chuỗi mới qua `t()` ở **cả** `src/lib/i18n.ts` (en) và `src/lib/i18n.vi.ts` (vi), khóa `ux.review.*`
   theo §6 của thiết kế + `ux.review.noWorktree`, `ux.review.ambiguousWorktree`, `ux.review.truncated`.
5. **Suite Firefox** `herdview/test/ui/evidence-firefox.mjs`: fixture `tui` của suite đã trả `agents.*` và ghi
   `rpcCalls` (`:153–171`, `:222`) — thêm `worktree.list` (có `branch`; `useGitRepos` đọc qua `session.listWorktrees()`
   `components/git/useGit.ts:31–50`) và `git.diffRange` vào cùng chỗ; adapter bị bypass trong fixture này. Kịch bản: chọn request
   đã verified → nút "Xem worktree đã kiểm" → sheet hiện `base @xxxxxxx → candidate @xxxxxxx`, patch; một kịch bản
   `truncated` ghi "không khẳng định đủ"; một kịch bản không có worktree khớp → dòng lý do, **0 RPC `git.diffRange`**
   (đếm trên backend giả). Desktop + phone 390 (không cuộn ngang, nút 44×44). Chưa có suite UI nào gọi Git RPC
   [Đ: `grep -l 'git\.' test/ui/*.mjs` rỗng] — bạn là người đầu tiên; giữ fixture thêm vào không đổi các suite khác.

## Phạm vi ghi

`herdview/src/lib/protocol/git.ts`, `herdview/adapter/git.ts`, `herdview/src/components/agents/evidence/**`,
`herdview/src/lib/i18n.ts`, `herdview/src/lib/i18n.vi.ts`, `herdview/test/git-protocol.test.ts`,
`herdview/test/git-adapter.test.ts`, `herdview/test/diff-proof.test.ts` (mới), `herdview/test/ui/evidence-firefox.mjs`,
fixture giả của suite nếu cần. Ngoài: mọi thứ khác — kể cả `herdview/test/perf/**`, `plugin/**`, `src/web/**`,
`herdview/dist` (không bao giờ build vào đó; `verify` tự dựng vào `--out`).

## Cổng (env sạch — env của pane này là của publisher thật, bài học C25; **mọi lệnh có `timeout`**)

`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
TERM=dumb timeout <s> <lệnh>` — một lệnh một lần, không `export`:
- `cd herdview && … timeout 300 npm run typecheck` → 0 lỗi.
- `cd herdview && … timeout 900 node --test test/git-protocol.test.ts test/git-adapter.test.ts test/diff-proof.test.ts`
  → xanh; rồi `… timeout 900 npm test` → không thêm fail (nền: 998 test, 995 pass, 2 fail cũ #202 `hc-backend-robust`
  và #610 `s6-rpc-count`, 1 skip).
- `cd herdview && … timeout 900 npm run verify -- --out /tmp/o91-verify --only evidence,ux-frame,fit --concurrency 1`
  → tất cả pass (`ux-frame` = frame-diff với nền 0.16.10, phải 5/5 identical; `fit` gồm phone/landscape/tablet).
  Một suite Firefox một lúc; `/proc/loadavg` > 3 thì chờ, ghi loadavg lúc chạy.
- Mutant: với mỗi test mới, bẻ đúng dòng nó bảo vệ (một bản sao file trong `/tmp`, không sửa cây) → test phải đỏ; ghi
  `not ok` từng cái.

## Không

Không đổi method Git khác; không thêm RPC ghi; không socket/poll mới; không suy "sạch" khi `truncated`; không format
diff ở shell; không `git` thật trên repo này để thử (chỉ fixture giả + repo tạm trong `/tmp` nếu cần git thật cho
`git-adapter.test.ts`); không `systemctl`, không đụng `~/.config/herdgate`, Gate, `herdview/dist`.

## Báo cáo (reply)

Dòng đầu `CANDIDATE` (hoặc `BLOCKED`/`QUESTION`). Việc đã làm `file:dòng` trên cây cuối; **[Đ]** = đo/đọc được, **[T]** =
suy; bảng test trước/sau (mỗi file số test, pass/fail), giờ bắt đầu/kết thúc từng cổng, danh sách mutant đã giết;
lệch brief + lý do; **chưa đo** gì (ví dụ: Chrome/Safari, worktree thật của Herdr). Cha nghiệm thu trong một clone
riêng trước khi nhận.
