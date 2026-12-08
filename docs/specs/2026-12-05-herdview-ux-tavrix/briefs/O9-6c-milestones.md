# O9-6c — Insights › Milestones: dây mốc từ `milestone.list` (50 dòng/lần) + sheet đúng ID

Một câu: O9-5 đã có chỉ mục mốc (`milestone.list`, 7 loại, con trỏ keyset) nhưng chưa ai thấy — lát này thêm **tab
"Milestones"** trong Insights: dây mốc **mới nhất trước**, 50 dòng mỗi lần đọc, "tải thêm" = đúng một RPC với con trỏ; bấm một dòng
mở **sheet đúng ID của dòng đó**: mốc `release.*` → `ReleaseChecklist` của đúng `releaseId` (component Git › History đang dùng),
mốc `request`/`verdict`/`verify` → hồ sơ bằng chứng của đúng `{workerId, requestId}` (`agents.report`, component O9-2 đang dùng).
Không suy, không tìm "mốc gần nhất thay thế" (`02-design-learn.md:14–33` §3.1: "Verdict của cha, verify của runner và release của
owner được tra theo đúng ID; source hết retention → giữ lý do không truy xuất được"; `:124–127` bảng trạng thái; D13
`04-decisions.md:572`). "Thay đổi so với lần xem" đã có ở Overview — không làm lại.

## Đo thật đã làm bởi Cha [Đ] (08/12 19:05, HEAD `463ad942`)

- `milestone.list` qua loader của adapter (bundle 0.13.1 đã cài 18:40): `milestoneIndex()` **363 dòng / 60 ms**; trên máy này trang
  200 + 163 dòng; `source.agents.skipped = 12` (request 26/11 không `startedAt` — vĩnh viễn tới khi registry gc), `release` 11 dòng.
  Loại gặp: `request` (status `reply`/`response_limit`/…), `verdict` (`accept`/`reject`/`need evidence`/`defer`), `verify`
  (`verified`/`partial`/…), `release.recorded`/`proof`/`deploy` (id deploy dạng CLI `gate@2574867` — **C45**)/`approval`.
- Cổng có sẵn: `herdview/src/lib/protocol/milestones.ts:26–32` (`MILESTONE_READ_METHODS`, `MILESTONE_KINDS`), `:76–92`
  `MilestoneMoment`/`MilestoneRow` (`at` ISO, `kind`, `id` bền `${kind}:${requestId|releaseId}[:suffix]`, `workflowId`,
  `workerId`, `requestId`, `releaseId`, `sourceRef`, `status`, `label`, `environment?`), `:96` `MilestoneSource`, `:101`
  `MilestoneListResult`, `:298–308` `MilestoneCall` (`kind?`, `cursor?`, `limit ≤ 200`), `:552` `toMilestonePage(raw)` (thiết bị đọc
  lại, fail-closed). Con trỏ là chuỗi mờ — chỉ gửi lại nguyên văn, không phân tích.
- Sheet tái dùng: `src/components/release/ReleaseChecklist.tsx:139` `{ releaseId, onClose }` (tự đọc `release.read` đúng id, có
  `missing`); `src/components/agents/review/ReviewRequestSheet.tsx:114` `{ row: ReviewSummary, onClose }` — `SheetBody` (`:67`)
  đọc `agents.report {id: workerId, requestId}` đúng hai id và vẽ `EvidencePanel` + `RunMetrics`; `ReviewSummary` ở
  `src/lib/protocol/subagents.ts:781–800` (`requestRef {workflowId, workerId, requestId}`, `asOf`, `startedAt`, `endedAt`,
  `outcome`, `mode`, `role`, `delivery`, `verdict`, `proof`, …). Nhãn: `review/review-model.ts` (`shortId`, `verdictLabel`…).
- Mẫu hook một RPC/lần đọc + "kiểm lại": `src/components/insights/use-metric-series.ts` (O9-6b, `load` theo key, offline giữ bản);
  mẫu phân trang: `src/components/agents/review/use-review-queue.ts` (`nextCursor`). Kit: `Sheet`, `Segmented`, `Empty`,
  `ErrorState`, `Loading`, `SectionHeader`; `CopyAction` ở `components/kit/insights/Everyday.tsx:123`.
- `.hv-sr-only` đã là tiện ích toàn cục (`styles.css`); khối cuộn có phần tử tuyệt đối phải `position: relative` (C47).
- Baseline: herdview unit **1214 = 1213/0/1**; `verify` đầy đủ **40/0/0/3**; suite Insights mẫu `test/ui/insights-trends-firefox.mjs`
  (fixture TUI bằng chính hàm protocol, đếm RPC, `MutationObserver`).

## Luật

1. **Một RPC mỗi thao tác**: `milestone.list { limit: 50, cursor? }` khi mount, khi bấm "tải thêm" (con trỏ của trang trước, còn
   `nextCursor === null` thì không gọi nữa), khi "kiểm lại" (về trang đầu). Không poll. Ngoại tuyến: không gọi, giữ dây đã có, nói
   "đã quan sát lúc …". Thiết bị đọc lại bằng `toMilestonePage`; `ok:false` → `ErrorState`.
2. **Dây**: mới nhất trước, **ghép trang theo `at` rồi `id`** (keyset) và **không trùng `id`** (hai trang góc ranh); một dòng = giờ
   đọc được của trình duyệt (`title` = ISO), loại (từ điển), `status`/`label`, id ngắn 8 ký tự của `workerId`/`requestId`/
   `releaseId` kèm **id đầy đủ để chép** (`CopyAction`), `environment` khi có, host khi đang xem nhiều host. `source.skipped` >
   0 → một dòng nói "n dòng không định ngày được nên không có ở đây" (không giấu).
3. **Lọc cục bộ** (Segmented: Tất cả | Request | Verdict | Verify | Phát hành) chỉ lọc trong số dòng đã tải, nhãn nêu "trong N
   dòng đã tải" — không gọi RPC khi lọc.
4. **Sheet đúng ID**: dòng `release.recorded`/`proof`/`deploy`/`approval` → `<ReleaseChecklist releaseId=row.releaseId />`; dòng
   `request`/`verdict`/`verify` có đủ `workerId` **và** `requestId` → `ReviewRequestSheet` với `ReviewSummary` dựng từ dòng mốc
   (`requestRef` đúng hai id; `startedAt`/`endedAt` = `at`; `delivery`/`verdict`/`proof`/… `null` trừ khi dạng type của O9-2 khớp
   thật — không bịa giá trị); thiếu một trong hai id → sheet nói "nguồn không truy xuất được" (`ux.learn.gone`), không mở cái khác.
   Esc/đóng trả focus về dòng đã chọn. Reload: dây đọc lại từ đầu, sheet không tự mở lại (ghi "chưa": route theo ID là lát khác).
5. **Trạng thái §4**: loading (`Loading`, giữ bộ lọc), empty (không có dòng → `Empty` + "kiểm lại"), error (bridge/`invalid` →
   `ErrorState` + "kiểm lại"), offline (giữ dây, dòng "đã quan sát lúc …"). Không nút nào ghi gì lên host.
6. **Từ điển**: mọi chuỗi qua `t()`, đủ en + vi (tên 7 loại, 5 nhóm lọc, "tải thêm", "kiểm lại", "trong N dòng đã tải", "không định
   ngày được", "nguồn không truy xuất được", nhãn tab). Điện thoại 390: dây cuộn dọc, id đầy đủ chép được không cần hover, đích chạm
   44×44, không cuộn ngang cả trang (đo trong suite). `prefers-reduced-motion`: không animation.

## Việc — Cha giao từng bước hẹp (một lượt một việc; nghĩ ngắn, viết file trước rồi kiểm; cuối mỗi bước một dòng `STATUS`)

0. (lượt đầu) Chỉ `src/lib/client/insights-milestones.ts` (thuần) + `test/insights-milestones.test.ts` ≥ 14 test: ghép trang theo
   keyset + khử trùng `id`; ngắt ngang trang ở cùng mili-giây; mô hình dòng (id ngắn 8, đầy đủ, giờ ISO, nhóm lọc); lọc theo nhóm
   trong N dòng đã tải; `canLoadMore`. Fixture đúng dạng `MilestoneListResult` với id deploy `gate@2574867` (C45).
1. `use-milestones.ts` (hook: trang, `loadMore`, `reread`, `load` theo key, đếm được số RPC) + `MilestonesTab.tsx` + tab trong
   `InsightsView.tsx` + CSS + khoá en/vi. `tsc` 0, unit xanh.
2. Sheet đúng ID (Luật 4) — nếu `ReviewRequestSheet` cần một biến thể nhận `{ requestRef, hints }` thì sửa file đó **≤ 15 dòng**
   (export thêm, không đổi hành vi cũ).
3. Suite Firefox `test/ui/insights-milestones-firefox.mjs` + một dòng `manifest.json` (desktop + phone): fixture TUI trả `milestone.list`
   2 trang bằng **chính `milestonesOf*`/`toMilestonePage`** của protocol (không tự bịa dạng), đếm RPC: mount = 1, "tải thêm" = +1,
   lọc = +0, "kiểm lại" = +1 (về trang đầu); bấm dòng release → sheet có đúng `releaseId`; bấm dòng request → fixture nhận
   `agents.report` đúng hai id; 390 px `scrollWidth − clientWidth ≤ 1`; mọi `.hv-sr-only` ≤ 1 px. Ảnh 1440×900 + 390×844.
4. `AGENTS.md` (≤ 12 dòng, mục Insights), `README.md` (≤ 6 dòng); `verify.mjs --only insights-milestones` rồi `--only
   ux-views,insights-trends,insights-notes`.

## Bằng chứng trong reply (FINDINGS)

`file:dòng` mỗi mục; số test từng file trước/sau; unit herdview (1214 + số test mới); `tsc` 0; `verify --only` (thời gian, ảnh);
**số RPC trước/sau từng thao tác**; **mutant ≥ 12, mỗi mutant một `not ok`** (ghi lệnh): bỏ khử trùng `id`; sắp theo `id` trước
`at`; "tải thêm" khi `nextCursor` null; "tải thêm" không mang con trỏ; lọc gọi RPC; offline vẫn gọi; sheet mở release khác khi
thiếu `releaseId`; sheet mở request khi thiếu `workerId`; bỏ dòng `skipped`; `load` không theo key; `invalid` vẽ như rỗng.
**Chưa kiểm** nói thẳng. Một dòng `CANDIDATE commit <file>…` cuối.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree trong kho. **Song song có worker A3 sửa `bin/release-proof.mjs`,
`test/release-proof.test.ts`** — không đụng, không chạy `npm test` ở gốc kho. Chỉ ghi trong: `herdview/src/lib/client/insights-milestones.ts`
(mới), `herdview/src/components/insights/MilestonesTab.tsx` (mới), `herdview/src/components/insights/use-milestones.ts` (mới),
`herdview/src/components/insights/InsightsView.tsx`, `herdview/src/components/agents/review/ReviewRequestSheet.tsx` (≤ 15 dòng),
`herdview/src/styles/insights.css`, `herdview/src/lib/i18n.ts`, `herdview/src/lib/i18n.vi.ts`, `herdview/test/insights-milestones.test.ts`
(mới), `herdview/test/ui/insights-milestones-firefox.mjs` (mới), `herdview/test/ui/manifest.json` (một dòng), `herdview/AGENTS.md`,
`herdview/README.md`. **Không đụng:** `herdview/src/lib/protocol/**`, `adapter/**`, `server/**`, `dist`, `scripts/**`, `TrendsTab.tsx`,
`use-metric-series.ts`, `plugin/**`, `test/**` ở gốc kho, `src/lib/client/insights-map.ts`, `useInsights.ts`. Buộc phải đổi file
ngoài danh sách → **dừng**, ghi `STATUS` nêu lý do. Không `agents install`, không `systemctl`, không ghi vào `~/.local/state`; thư
mục tạm ngoài repo. Mọi lệnh bash có `timeout`; env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin
HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb timeout <N> <lệnh>` (chạy trong `herdview/`). Một suite nặng một lúc.
Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất [T].
