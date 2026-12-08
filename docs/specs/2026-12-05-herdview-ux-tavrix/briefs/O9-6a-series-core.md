# O9-6a — Chuỗi số liệu: `metric.series` (đếm theo ngày từ chỉ mục mốc, một RPC đọc, không UI)

Một câu: **xu hướng và số đã đo** cần chuỗi theo ngày có `null` ≠ 0, nói được "≥ n" khi nguồn thiếu, theo đúng múi giờ người xem —
đếm từ **chính các dòng mốc của O9-5** (D13 `04-decisions.md:589`; `02-design-learn.md:57,75`: mẫu có `observedAt`, phạm vi,
`complete`; "verify đếm lần verify thực, release tính lần có probe khớp theo releaseId/env, không đếm tag"; "MetricSeries kiểu
nullable và bảng nguồn"). **Lát này không có UI, không đổi plugin** (UI + "Pane" trong phiên = O9-6b).

## Đo thật đã làm bởi Cha [Đ] (08/12 14:10–14:30, HEAD `4d18fab7`, code `c7e13d0c`)

- Nguồn = 356 dòng `milestone.list` trên máy này, `at` 27/11 01:55Z → 08/12 07:12Z. Theo **+07:00**: ngày 03/12 **không có dòng
  nào** (một ngày 0 thật giữa khoảng); `verify` 1 dòng `partial` (06/12); `verdict` 72 (`accept`/`reject`/`need evidence`/`defer`);
  `release.recorded` 1 (`failed`) và `release.deploy` 1 (`gate` · probe `pass`) cùng ngày 07/12.
- Từ vựng đã được ép ở nguồn: `verify.status` ∈ `verified|partial|failed|dry_run|unbound` (`plugin/agents/server/milestone-index.mjs:19`);
  `verdict` ∈ `accept|reject|need evidence|defer`, chữ thường (`control.mjs:259`).
- `source.agents.skipped = 12` trên máy này (request 26/11 không có `startedAt`) → mọi ngày của nguồn Agents là **cận dưới**;
  `source.release = { records: 1, skipped: 0, missing: 0 }`.
- Cổng/anchor: `herdview/src/lib/protocol/milestones.ts:26–29` (`MILESTONE_READ_METHODS`, `isMilestoneMethod`), `:92` (`MilestoneRow`),
  `:244` `mergeMilestones`, `:322` `parseMilestoneCall`, `:552` `toMilestonePage`; `adapter/milestones.ts:68–72` (`Milestones`,
  `createMilestones`), `:87` `agentsSource`, `:100` `call`; route `adapter/tui-backend.ts:249`; `src/lib/protocol/hv.ts:23,125`.
  Test mẫu: `test/milestones-adapter.test.ts:52` (`storeDir`), `:63` (`ENV`), `:66` (`make`); `test/bridge-server.test.ts:338–371`.
- Baseline: herdview unit **1161 = 1160/0/1**; gốc `--test-concurrency=1` **789 = 773/0/16**; plugin `0.13.0` (giữ nguyên).

## Luật (Cha ghi `O9-release-core.md` §12 sau khi xong)

1. **Chỉ đọc, một RPC:** `metric.series { from, to, zone }` → `{ ok: true, asOf, hostId, zone, from, to, metrics, units, days, source }`
   | `{ ok: false, error: "invalid" }`. Scope `read`; vào `TUI_READ_METHODS`; adapter trả lời **trước** mọi lời gọi Herdr, cùng đối tượng
   backend với `milestone.list` — **một lần gom nguồn, hai câu trả lời** (gom lại mỗi lần gọi, không cache).
2. **Tám số liệu cố định, thứ tự cố định, luôn trả cả tám** — mỗi số liệu đếm dòng mốc thoả điều kiện; một dòng tính một lần:

   | `metric` | đếm dòng | `unit` |
   |---|---|---|
   | `verify.verified` · `verify.failed` · `verify.partial` | kind `verify`, `status` đúng chuỗi. `dry_run`, `unbound` **không** là lần chạy | `runs` |
   | `verdict.accept` · `verdict.reject` | kind `verdict`, `status` đúng chuỗi | `verdicts` |
   | `verdict.open` | kind `verdict`, `status` là `need evidence` hoặc `defer` | `verdicts` |
   | `release.recorded` | kind `release.recorded` | `releases` |
   | `release.probed` | kind `release.deploy` **và** `status === "pass"` (không đếm tag, không đếm deploy probe fail/chưa probe) | `deploys` |

   Ngày của một dòng = ngày của `at` theo `zone`. Số liệu của nguồn Agents = `verify.*`, `verdict.*`; của nguồn phát hành = `release.*`.
3. **Ngày và múi:** `from`, `to` là `YYYY-MM-DD` ngày có thật; `zone` số nguyên −840..840 (phút so với UTC, **không DST**); `from ≤ to`;
   `to ≤ hôm nay` (theo `zone`, tại `now`); `to − from ≤ 91` (≤ 92 ngày). Sai → `invalid`, không kẹp. `days` = **mọi** ngày từ `from`
   tới `to`, kể cả ngày 0 — 0 là số đo được, không bỏ, không nội suy.
4. **`null` ≠ 0, và `complete` nói cận dưới.** Mỗi nguồn (Agents / phát hành) có `coveredFrom` = `at` của dòng cũ nhất của nguồn đó
   (`null` nếu không có dòng). Với ngày D:
   - nguồn không có dòng, hoặc kho `missing`, hoặc D **trước** ngày của `coveredFrom` → mọi số liệu của nguồn đó là `null`;
   - còn lại: giá trị đếm, và `complete = false` khi **bất kỳ** điều nào đúng: `skipped > 0` của nguồn đó · D là ngày của `coveredFrom`
     (nguồn có thể xuất hiện giữa ngày) · D là hôm nay (ngày chưa hết); ngược lại `complete = true`. `complete:false` kèm số = **≥ n**.
   `days[i] = { day, values: { <8 số liệu>: number | null }, complete: { agents, release } }` — đúng 3 khoá; `values` đúng 8 khoá.
5. **Không cursor** (khác D13, có chủ đích): cửa sổ tường minh, không trạng thái ẩn; lùi trang = phía gọi đổi `from/to`. Không nối hai
   nguồn bằng một khoảng "đủ" chung — `complete` là của từng nguồn.
6. **Không rò:** dây chỉ mang `hostId` (16 hex, cùng giống O9-5), giờ, số, tên số liệu; không id request/worker, không `sourceRef`, không
   đường dẫn, không tên host. `source = { agents: { rows, skipped, coveredFrom }, release: { rows, skipped, missing, coveredFrom } }`.
7. **Phía thiết bị đọc lại** bằng `toSeriesPage(raw)`: sai dạng (ngày không liên tiếp đúng `from..to`, thiếu/thừa khoá, số âm, `NaN`)
   → `{ ok: false, error: "invalid" }`, không vẽ nửa vời.
8. Lỗi bundle cũ (thiếu `milestoneIndex`) → `subagents_unavailable` đi qua `metric.series` như `milestone.list` (`adapter/milestones.ts:93`);
   nguồn Agents chết vì lý do khác → nguồn rỗng (`null`), dòng phát hành vẫn có.

## Việc (một lượt một việc; viết file trước rồi kiểm; cuối mỗi bước một dòng `STATUS`)

1. `herdview/src/lib/protocol/series.ts` (thuần) + `test/series-protocol.test.ts`: kiểu, `METRICS` (bảng trên), `parseSeriesCall`,
   `dayKey`/`dayStart` theo `zone`, `seriesOf(rows, call, now)` → `days`, `toSeriesPage`. Test **bắt buộc**: sự kiện 17:30Z thuộc ngày
   mai ở +420 nhưng còn ngày cũ ở 0; ngày 0 giữ lại; `null` trước `coveredFrom` và khi nguồn rỗng/`missing`; cận dưới khi `skipped > 0`,
   ngày `coveredFrom`, hôm nay; `dry_run`/`unbound` không đếm; `release.probed` chỉ nhận `pass`; từ chối `to` tương lai, 93 ngày,
   `2026-02-30`, `zone` 841; trang rác → `invalid`.
2. `adapter/milestones.ts`: gom một lần, trả lời `metric.series` (dùng `mergeMilestones` sẵn có — **không đổi** kết quả
   `milestone.list`: `test/milestones-*.test.ts` cũ phải nguyên trước khi sang bước 3); `+test` trong `milestones-adapter.test.ts`
   (`make()` sẵn: `agents: null`, kho `missing`, bundle cũ).
3. `tui-backend.ts` nối `metric.series` trước mọi lời gọi Herdr; `hv.ts` thêm vào `TUI_READ_METHODS`; `test/bridge-server.test.ts` +2:
   thiết bị scope `read` được trả lời khi không có socket Herdr; `metric.write/reset` → `unknown_method`.
4. Đo thật **chỉ đọc** trên máy này (script ngoài repo; registry chép sang state tạm như O9-5): `zone 420`, `2026-11-27..2026-12-08`
   → 12 ngày; kỳ vọng `verify.partial = 1` (06/12), `release.recorded = release.probed = 1` (07/12); 03/12: số liệu Agents = 0,
   số liệu phát hành = `null` (trước `coveredFrom.release` ngày 07/12); `complete.agents = false` mọi ngày (`skipped` 12); không `/home/`, `/tmp/`, hostname, id request; sha256 + mtime `workers.sqlite` + bản ghi không đổi.
5. Mutant (mục dưới), `tsc`, full `verify` một lần (C43), `AGENTS.md` (≤ 10 dòng).

## Bằng chứng trong reply (FINDINGS)

`file:dòng` mỗi mục; số test từng file trước/sau; herdview unit (baseline **1161 = 1160/0/1**), gốc `--test-concurrency=1`
(**789 = 773/0/16**); `tsc --noEmit` 0; `milestone.list` cũ nguyên; probe chỉ đọc bước 4; **mutant ≥ 12, mỗi mutant một `not ok`**
(ghi lệnh): bỏ ngày 0; `null` trước `coveredFrom` thành 0; `skipped > 0` vẫn `complete`; ngày theo UTC thay vì `zone`; nhận `to` tương
lai; bỏ trần 92 ngày; `release.probed` đếm mọi deploy; `dry_run` đếm vào verify; `verdict.open` gồm `accept`; `coveredFrom` lấy dòng mới
nhất; hôm nay `complete: true`; thiết bị đọc trang rác thành `ok`; route sau lời gọi Herdr; không nằm trong `TUI_READ_METHODS`; bundle cũ
trả trang rỗng. **Chưa kiểm** nói thẳng. Một dòng `CANDIDATE commit <file>…` cuối.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree **trong kho gốc** (kể cả `git checkout --` file của mình). Chỉ ghi trong:
`herdview/src/lib/protocol/series.ts` (mới), `herdview/src/lib/protocol/milestones.ts` (chỉ xuất thêm kiểu/hằng nếu bắt buộc — không đổi
hành vi), `herdview/src/lib/protocol/hv.ts`, `herdview/adapter/milestones.ts`, `herdview/adapter/tui-backend.ts`,
`herdview/test/series-protocol.test.ts` (mới), `herdview/test/milestones-adapter.test.ts`, `herdview/test/bridge-server.test.ts`,
`herdview/AGENTS.md`. **Không đụng:** `plugin/**` (bundle 0.13.0 giữ), `adapter/release-records.ts`, `src/lib/protocol/release.ts`,
`adapter/core.ts`, `adapter/subagents.ts`, `server/**`, `herdview/src/components/**` (UI là O9-6b), `bin/**`, `herdview/scripts/**`,
`herdview/vite.config.ts`, `test/verify-runner.test.ts`. Buộc phải đổi file ngoài danh sách → **dừng**, ghi `STATUS` nêu lý do. Không
build vào `herdview/dist`. Không `systemctl`, không `agents install`, không `approve`, không ghi vào `~/.local/state`. Thư mục tạm ngoài
repo. Mọi lệnh bash có `timeout`; env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom
LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb timeout <N> <lệnh>`. Một suite nặng một lúc. Một lượt một việc; nếu lượt sắp hết chỗ, để lại
`STATUS` cuối lượt: đã xong gì, đang làm gì, lệnh kế tiếp — vòng sau Cha `send` tiếp. Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất [T].

---
**Xong `eb2eb927`** (Cha nghiệm thu 08/12 15:55; worker `8fa33d8c`, workflow `a3ded68b`; gửi 14:20 thinking high → Cha đóng/resume
sang max ở phút 7 theo lời chủ repo → lượt cuối là chủ repo gõ tay "continue", reply lấy từ transcript). Worker giao 8 file; giả
định [T] "ngày `null` cũng `complete: false`" Cha giữ. Cha thêm: test "một đồng hồ cho cả lời gọi" (mutant `now()` hai lần sống),
sửa hai chú thích. Đo và luật: `O9-release-core.md` §12. **Chưa:** đường live socket Herdr thật, zone khác +420, UI (O9-6b).
