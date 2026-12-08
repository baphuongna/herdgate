# O9-6b — Insights › Trends: bảng số + biểu đồ nhỏ từ `metric.series`, "Pane" từ snapshot trong phiên (không RPC)

Một câu: `metric.series` (O9-6a, `eb2eb927`) đã có nhưng chưa ai thấy — lát này thêm **tab "Trends"** trong Insights với ba đoạn
**Pane | Verify | Release**, kỳ **7/30/90 ngày**, theo múi giờ của trình duyệt: **bảng số là nguồn thật** (kể cả 0 đo được), "≥ n" khi
nguồn chưa đủ, "–" khi `null` (chưa có dữ liệu xác nhận), biểu đồ chỉ bổ trợ (`02-design-learn.md:57–72` §3.3, `:148–153`
`InsightTrends`, bảng trạng thái `:121–127`, copy `:172–186`; D13 `04-decisions.md:572`). Timeline mốc §3.1 (và sheet mở Evidence/Release
theo ID) là lát kế tiếp **O9-6c** — không làm ở đây.

## Đo thật đã làm bởi Cha [Đ] (08/12 16:30, HEAD `248a3d6d`, code `eb2eb927`)

- `metric.series {from,to,zone}` qua loader của adapter trên máy này: 69 ms, 12 ngày (27/11–08/12, `zone` 420), wire 3 474 B,
  `hostId 4107fb0e1a7c26d4`, `source = {agents:{rows 348, skipped 12, coveredFrom 2026-11-27T01:55:40.584Z},
  release:{rows 11, skipped 0, missing 0, coveredFrom 2026-12-07T00:32:51.000Z}}`. Theo +07:00:

  ```
  DAY        vV vF vP |  a  r  o | rec prb | ag rel
  11-30…12-04  0  0  0 |  0  0  0 | null null | 0  0     ← 0 thật của Agents; release chưa phủ → null
  12-05        0  0  0 |  4  1  2 | null null | 0  0
  12-06        0  0  1 | 19  0  0 | null null | 0  0
  12-07        0  0  0 |  9 13 11 |   1   1 | 0  0     ← release: ngày coveredFrom → ≥
  12-08        0  0  0 | 13  0  2 |   0   0 | 0  0     ← hôm nay → ≥
  ```
  `complete.agents = false` **mọi** ngày (skipped 12), `complete.release = false` ở 07/12 và 08/12 — chưa có ngày `true` nào của
  release. `zone` 0 và 420 khác nhau ở 3 ngày (ranh giới ngày dịch) → kỳ phải tính theo `zone`, không theo UTC.
- Cổng có sẵn: `herdview/src/lib/protocol/series.ts:39` `METRICS` (8), `:49` `MetricName`, `:77` `METRIC_UNITS`, `:86–87`
  `MIN_ZONE/MAX_ZONE`, `:102` `dayKey`, `:107` `dayStart`, `:123` `SeriesDay`, `:134` `SeriesResult`, `:319` `toSeriesPage(raw)`
  (thiết bị đọc lại, fail-closed). Mẫu hook một RPC: `src/components/release/use-releases.ts:30–64` (`useReleaseList`; `useHost().rpc("tui", …)`, `useSession().status === "online"`).
- Insights hôm nay: `src/components/insights/InsightsView.tsx:24–30` bốn tab nhãn tiếng Anh cứng (`overview|activity|notes|lab`),
  pref `insights.tab`; chú thích đầu file nói "Nothing here sends anything to a backend" — **sai** từ lát này (đọc RPC, không ghi).
  `useInsights.ts:27–42` `InsightsData` (`state.snapshotAt`, `counts: FleetCounts`, `sources[]` mỗi host một seat); đếm theo năm làn ở
  `src/lib/client/insights-map.ts:344–380` (`countFleet`, `FleetCounts`); baseline trong phiên đã có ở Overview (`:33`) — không làm lại. Kit: `SectionHeader`, `Segmented`, `Sheet`, `StatCard`, `Empty`, `ErrorState`,
  `Loading` (`src/components/kit/index.ts:10–31`). Tavrix `trend-chart` vẽ "emptyText" khi chuỗi toàn 0
  (`vendor/tavrix/code/components/trend-chart/index.tsx:50`) → **không dùng** (0 thật bị gọi là rỗng).
- i18n: en trong `src/lib/i18n.ts`, vi trong `src/lib/i18n.vi.ts` (thiếu khoá vi = lỗi `tsc`, `test/i18n-lazy.test.ts`); `useT()`.
- Firefox suite mẫu: `test/ui/insights-notes-firefox.mjs` (fake Herdr, `firefox()` từ `./firefox.mjs`), đăng ký một dòng trong
  `test/ui/manifest.json:48`; fixture TUI trả lời RPC như `test/ui/release-firefox.mjs:100–113`.
- Baseline tại HEAD: herdview unit **1191 = 1190/0/1**; `tsc` 0; `verify` đầy đủ **39/0/0/3** (suite mới → 40).

## Luật

1. **Một RPC mỗi lần đọc**: `metric.series {from, to, zone}` qua `useHost().rpc("tui", …)`; đọc khi tab mount, khi đổi kỳ/đoạn/host,
   và khi bấm "kiểm lại". Không poll, không timer. Ngoại tuyến: không gọi, giữ bản đã đọc, nói "đã quan
   sát lúc …". Lỗi bridge → `ErrorState` + "kiểm lại"; `ok:false` (`invalid`) → `ErrorState` nói "cửa sổ không hợp lệ", không kẹp.
2. **Kỳ và múi**: `zone = -new Date().getTimezoneOffset()` (phút; trình duyệt báo offset hiện tại — VN không có DST; khác ±840 hoặc
   NaN → `ErrorState` "không xác định được múi giờ", không gọi). `to = dayKey(now, zone)`, `from = to − (kỳ − 1) ngày` **theo `zone`**
   (dùng `dayStart`/`dayKey`, không `Date.getDate`). Kỳ 7/30/90 là `Segmented`; không có ô chọn ngày tự do ở lát này.
3. **Thiết bị đọc lại** bằng `toSeriesPage(raw)`; sai dạng → lỗi, không vẽ. `from/to/zone` của answer phải khớp cái đã hỏi — không khớp là lỗi.
4. **Bảng số là nguồn thật** (`<table>` thật, cột = số liệu + đơn vị, `<caption>` nêu kỳ, múi, "quan sát lúc"): **mỗi ngày một hàng, mới nhất trước**, cột = số liệu của đoạn: Verify = `verify.verified/failed/partial` rồi
   `verdict.accept/reject/open`; Release = `release.recorded/probed`. Ô: số nguyên (`0` là 0 đo được, vẫn in); `complete[source]`
   sai → **"≥ n"**; `null` → **"–"** với chữ đọc được "chưa có dữ liệu xác nhận" (không chỉ tooltip). Chân bảng: chú giải "≥" nêu
   `skipped` của nguồn và "ngày đầu nguồn"/"hôm nay"; "–" nêu "nguồn chưa phủ tới ngày này". Không nội suy, không bỏ ngày.
5. **Biểu đồ bổ trợ**: với mỗi số liệu một tóm tắt hàng (`StatCard`/`Row`): tổng trong kỳ (`≥` khi có ngày chưa đủ; `–` khi mọi ngày
   `null`; "n/N ngày có số") + cột thanh SVG inline vẽ tay (`aria-hidden`, ≤ 40 dòng, null → khoảng trống, 0 → vạch nền), cùng thứ tự ngày với bảng. Không thư viện biểu đồ, không `trend-chart` của Tavrix.
6. **Pane** (không RPC): `StatCard` cho năm làn `working/waiting/done/idle/unknown` từ `data.counts`, bảng theo host
   (`data.sources`: host → năm làn), và "quan sát trong phiên": mỗi lần `state.snapshotAt` đổi **và** tập host/seat không đổi thì
   thêm một mẫu `{observedAt, counts}`; **tối đa 60 mẫu** (bỏ cũ nhất), đổi tập host → xoá hết; ≥ 2 mẫu mới vẽ; không timer, không
   tăng clock, một mẫu → "Chưa có lần xem cùng phạm vi để so sánh." (từ điển `ux.learn.baseline`).
7. **Từ điển**: nhãn năm tab qua `t()` (sửa luôn bốn nhãn cũ: `insights.tab.overview/activity/notes/lab` + `insights.tab.trends`);
   mọi chuỗi mới có khoá en + vi; không chuỗi cứng trong JSX. Chỉnh chú thích đầu `InsightsView.tsx` cho đúng ("reads, never
   writes: … `metric.series`"). Copy theo `02-design-learn.md:172–186` khi khớp (`ux.learn.trends`, `ux.learn.period`,
   `ux.learn.missingPeriod`, `ux.learn.observed`, `ux.learn.sampleCount`), thêm khoá riêng cho "≥", "–", "kiểm lại", "không xác định
   được múi giờ", "cửa sổ không hợp lệ", tên 8 số liệu + đơn vị.
8. **Trạng thái §4**: loading (giữ bộ chọn kỳ/đoạn, `Loading`), empty (mọi ô `null` → bảng vẫn vẽ với "–" + câu "chưa có dữ liệu
   xác nhận"), error (nguồn/đơn vị không khớp → bỏ biểu đồ, giữ bảng nếu có), offline (giữ "đến {time}"), expiry (view bị khoá/tháo như mọi view — không giữ dữ liệu ngoài component). Không nút nào ghi gì.
9. Điện thoại 390: bảng ngày-hàng cuộn dọc trong khối (không cuộn ngang cả trang), đích chạm 44×44 cho `Segmented`, chữ ≥ 4,5:1.
   `prefers-reduced-motion`: không animation.

## Việc (một lượt một việc; viết file trước rồi kiểm; cuối mỗi bước một dòng `STATUS`)

1. `src/lib/client/insights-trends.ts` (thuần, không React): `zoneOf(date)`, `windowFor(period, nowMs, zone)`, `toTrendTable(page)`
   (hàng ngày + ô `{value, lowerBound, missing}`), `summarize(page, metric)`, reducer `paneSamples(state, event)`. Test
   `test/insights-trends.test.ts` (≥ 14 test: ranh giới ngày 17:00Z với zone 420 vs 0; 7/30/90 đếm đủ ngày kể cả hai đầu; 0 thật ≠
   null; "≥" theo `complete` từng nguồn; mọi ngày null; 61 mẫu → 60; đổi tập host → rỗng; `to` ở tương lai không xảy ra).
2. `TrendsTab.tsx` + hook đọc (`useMetricSeries(period, online)`: một RPC mỗi lần đọc — đếm được trong test) + `InsightsView.tsx`
   (tab, nhãn qua `t()`, chú thích) + `insights.css` + khoá en/vi. `npm run typecheck` 0; unit xanh.
3. Suite Firefox `test/ui/insights-trends-firefox.mjs` (+ một dòng `manifest.json`, `devices: ["desktop","phone"]`): fixture TUI trả
   lời `metric.series` **sao chép ngữ pháp thật** (C45: `from/to/zone` đúng như hỏi, ngày có `null` trước `coveredFrom`, một ngày 0
   thật, `complete` sai ở ngày `coveredFrom` và hôm nay) và **đếm số lời gọi**; assert: ô in "0", "≥ 1", "–"; chú giải có chữ; đổi kỳ
   7→30 → đúng **một** lời gọi mới với `from` lệch 23 ngày; ngoại tuyến → bảng giữ nguyên, 0 lời gọi; ảnh 1440×900 + 390×844.
4. `AGENTS.md` (≤ 12 dòng, mục Insights), `README.md` (≤ 6 dòng). Cuối: `verify.mjs --only insights-trends` rồi `--only
   ux-views,insights-notes,s8-shell` (các suite có vẽ Insights). Full `verify` Cha chạy trên clone sạch (C43).

## Bằng chứng trong reply (FINDINGS)

`file:dòng` mỗi mục; số test từng file trước/sau; unit herdview (**1191 + số test mới**); `tsc` 0; ba lệnh `verify --only` với
thời gian và đường dẫn ảnh; **số lời gọi `metric.series` trong suite** (trước/sau mỗi thao tác); **mutant ≥ 12, mỗi mutant một
`not ok`** (ghi lệnh): bỏ dấu trừ ở `zoneOf`; `from = to − kỳ` (lệch một ngày); cộng `null` như 0; bỏ "≥" khi `complete` sai; không
kiểm `from/to/zone` của answer; bỏ giới hạn 60; không xoá mẫu khi đổi host; nội suy ngày thiếu; `invalid` vẽ như rỗng; gọi RPC khi
ngoại tuyến; gọi RPC thứ hai lúc render lại không đổi gì; bỏ chú giải; nhãn tab cứng. **Chưa kiểm** nói thẳng (vd. DST thật, host
cloud, 200% zoom). Một dòng `CANDIDATE commit <file>…` cuối.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree trong kho. **Song song có worker A2 sửa `plugin/**`, `test/agents-*.test.ts`,
`plugin/agents/README.md`** trong cùng checkout — không đụng, không chạy `npm test` ở gốc kho. Chỉ ghi trong:
`herdview/src/components/insights/TrendsTab.tsx` (mới), `herdview/src/components/insights/InsightsView.tsx`,
`herdview/src/lib/client/insights-trends.ts` (mới), `herdview/src/styles/insights.css`, `herdview/src/lib/i18n.ts`,
`herdview/src/lib/i18n.vi.ts`, `herdview/test/insights-trends.test.ts` (mới),
`herdview/test/ui/insights-trends-firefox.mjs` (mới), `herdview/test/ui/manifest.json` (một dòng), `herdview/AGENTS.md`,
`herdview/README.md`. **Không đụng:** `herdview/src/lib/protocol/**`, `herdview/adapter/**`, `herdview/server/**`, `herdview/dist`,
`herdview/scripts/**`, `plugin/**`, `test/**` ở gốc kho, `src/lib/client/insights-map.ts`, `useInsights.ts`. Buộc phải đổi file ngoài
danh sách → **dừng**, ghi `STATUS` nêu lý do. Không `agents install`, không `systemctl`, không ghi vào `~/.local/state`; thư mục tạm
ngoài repo. Mọi lệnh bash có `timeout`; env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin
HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb timeout <N> <lệnh>` (chạy trong `herdview/`). Một suite nặng một lúc. Một lượt
một việc; nếu lượt sắp hết chỗ, để lại `STATUS` cuối lượt. Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất [T].

---
**Xong `159e4f10`** (Cha nghiệm thu 08/12 17:35; worker `4efa13c0`; lượt đầu `response_limit` → ba bước hẹp: thuần → UI → suite).
Ghi law/đo: `O9-plan.md` mục O9-6. Cha sửa sau khi xem ảnh: `.hv-sr-only` chuyển sang `styles.css` (toàn cục),
`.hv-ins-trends__scroll { position: relative }`, assertion hình học cho chữ chỉ-dành-trình-đọc, tóm tắt luôn ghi "n ngày có số",
copy `lowerToo`. File `use-metric-series.ts` do Cha đặt tên ở bước 2. **Chưa:** DST thật, host cloud, 200%, tương phản, 44×44 ở 390.
