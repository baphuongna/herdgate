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
vi + en (chunk VI lazy — O8-3c), p50 chỉ khi n ≥ 5, p95 khi n ≥ 20. Luật thiết kế: không socket/poll mới; màn `read`
không có RPC ghi; không tự push/publish; thiếu nguồn thì hiện "chưa có nguồn", không suy.
