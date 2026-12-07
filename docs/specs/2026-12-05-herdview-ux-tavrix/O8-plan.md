# O.8 — Kế hoạch lát: O8-1 core, O8-2 web, O8-3 ngân sách hiệu năng

Worker viết theo O8-0 (06/12 16:40) trên HEAD `654d3c01`; hợp đồng ở `O8-health-core.md` (đọc trước).
**[Đ]** đo trong lượt này, **[T]** đề xuất. Không lát nào mở polling/socket mới; không lát nào đụng frame
terminal (`herdview/AGENTS.md`, "The terminal frame is the signed-off build").

## O8-1 — core: thu thập + RPC + mô hình thuần (S · 1–2 ngày [T])

**Mục tiêu:** adapter trả được `HealthSample[]` cho đúng device hỏi, và trình duyệt tự đo được mẫu của
mình; chưa có UI. Hợp đồng: `O8-health-core.md` §1, §3 (ii + mảnh `hello.health`), §4.

File dự kiến [T]:

| File | Việc | Ghi chú |
|---|---|---|
| `herdview/adapter/health.ts` (mới) | `SampleRing` (64 mẫu/khoá, giữ 2 phút), `record(key, ms, at)`, `dropDevice`, `sampleOf({source, subject, probeKind, ring, now})` → `HealthSample` thuần (nearest-rank, ngưỡng 5/20, `failed`, `n`); `familyOf(method)` | thuần, node:test; không import `core.ts` |
| `herdview/adapter/core.ts` | hai mốc `performance.now()` quanh `backend.rpc` (`:350`) và `backend.status()` (`:220`); ring theo `${device}\0${backend}\0${family}`; `health.ask` (rẽ như `hello.ask` `:239–241`) → `{kind:"health", samples}` qua `state.send`; `hello.health?`; xoá ring trong `dropDevice` (`:268–278`) | **file đã duyệt của frame** — chỉ thêm mốc + kinds, không đổi hành vi; cổng §O8-1 |
| `herdview/src/lib/protocol/hv.ts` | `HealthSample`, `ProbeKind`, `health.ask` vào `DevicePayload` (`:327`) và `DEVICE_KINDS` (`:331…`), `health` vào `AdapterPayload` (`:328`), `Hello.health?` (`:268–277`) | tiền lệ: `hv.ts` đã đổi 6 commit sau 02/12 |
| `herdview/src/lib/protocol/health.ts` (mới) | `readHealthSample(s)` chặn biên (§1.1 luật 7) | web chỉ nhận qua đây |
| `herdview/src/lib/client/session.ts` | ring phía trình duyệt cho `device.rpc` (hai mốc quanh `#send` `:527`/resolve `:465–470`) và `gate.hello` (`gateRoster.ts:96–131`); `health()` gọi `health.ask` | **file đã duyệt của frame** — như trên |
| `herdview/test/health-model.test.ts` (mới) | §5 của hợp đồng: ring, percentile, ngưỡng, mẫu cũ, junk | ≤ 300 s |
| `herdview/test/health-core.test.ts` (mới) | bridge + `FakeBackend` trả chậm: mẫu đúng backend/họ, `n`, `failed`; `busy`/`act_required` không vào mẫu; `dropDevice`; `hello.health`; gói ≤ 4 KiB | ≤ 300 s |

Cổng [T]: `npm run typecheck` sạch; `node --test "test/*.test.ts"` chỉ 2 fail có sẵn (`hc-backend-robust`,
`s6-rpc-count`); vì `core.ts`/`session.ts` thuộc bộ frame: `npm run verify -- --only terminal-input,s3-input,s6-machines,fleet`
và `node test/ui/frame-diff-firefox.mjs <dist 0.16.10> <dist>` sạch ở 5 kích thước (Cha cấp dist nền).
Không đụng `src/components/terminal/**`, không đổi `Pump`, không đổi `pacer.ts`.

## O8-2 — web: `FleetHealth` + nhúng Machines (M · 2 ngày [T])

- `herdview/src/components/machines/FleetHealth.tsx` (100–170 dòng, thiết kế Vận hành §5): props
  `target`, `layers: readonly LayerObservation[]`, `samples: readonly HealthSample[] | null`,
  `availability`, `onCheck?(host)`; trạng thái đang đối chiếu / từng lớp current / một phần lỗi / không
  nguồn đo / mốc cũ / đang đọc lại; bảng chữ trước, không biểu đồ nếu thiếu n; p95 chỉ khi có, không thay
  bằng p50; `quota: null` → "Chưa có nguồn quota" (không "vô hạn"), `queue` nói loại.
- `herdview/src/components/machines/useHostHealth.ts` (mới): `health.ask` khi mở Vận hành và khi bấm
  "Kiểm tra lại" (`MachinesView.tsx:128–150` đã có `checkAgain` cho từng host — móc ở đó), giữ mẫu cũ với
  `observedAt`; sample `browser` từ `Session`; không poll.
- `LayerObservation` [T] từ dữ liệu có: Gate presence (`GateProbe.at`, `gateRoster.ts:139–148`), adapter
  (`host.state`, `hosts.ts`), backend (`hello.backends[].online/detail`, `inventory`, `snapshotAt`,
  `session.ts:73–102`), mỗi lớp một mốc — không suy lớp này từ lớp kia.
- Nhúng: `MachineDetail.tsx` (desktop) một section "Sức khoẻ của {host} theo từng nguồn"; phone: Row →
  sheet. i18n `ux.ops.*` vi/en đúng bảng §6 (13 khoá) + từ probe/family/trạng thái (`ux.ops.probe.*`,
  `ux.ops.family.*`, `ux.ops.state.*`), không dịch id. CSS mới `src/styles/health.css` (token, không pulse).
- Test: `test/ui/fleet-health-firefox.mjs` + manifest (`fleet-health`): fixture A rớt/B còn, p50 thiếu/p95
  có, `quota: null`, queue hai loại, mẫu từ host trước không vẽ dưới host sau; 44×44, ≥ 4,5:1 hai theme,
  không tràn ngang, `page.err()` rỗng, không ghi. Cổng: `--only fleet-health,s6-machines,herdr-machines,fleet`.

## O8-3 — ngân sách §4 của SDD: đo được gì hôm nay, còn thiếu gì

Điều kiện đo [Đ]: máy này, Firefox 152 headless (kết xuất phần mềm), fixture riêng (`fixtureUp` của
`scripts/verify.mjs:200–258`, Herdr `hv-e2e` + hc), build `vite` ra `/tmp/o80/build` (06/12 16:20),
harness chạy 06/12 16:22–16:23 (55 s, 3 vòng × 30 mẫu, H+V). Lệnh:

```sh
cd herdview
env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb timeout 300 npx vite build --outDir /tmp/o80/build --emptyOutDir
env -i PATH=… timeout 900 node /tmp/o80/perf-driver.mjs      # fixtureUp + workspace.create + terminal-perf.mjs <build> <fixture> --out /tmp/o80/perf --only h,v
```
(driver `/tmp/o80/perf-driver.mjs` không nằm trong repo; kết quả thô `/tmp/o80/perf/{raw.json,summary.md}` — /tmp, không giữ).

| Đường nóng (SDD §4) | Cách đo hôm nay | Đã đo [Đ] | Lệch ngân sách | Ứng viên tối ưu [T] |
|---|---|---|---|---|
| **Tải đầu** — shell ≤300 KiB nén (JS ≤210, CSS ≤35); pane đầu p75 ≤2,5 s | `vite build` + `gzip -9` từng file entry (tĩnh, không cần trình duyệt); thời gian tải cần `measure.mjs` (DCL/FCP) | entry `index-*.js` 1 084 045 B raw / **324 692 B gz**; entry CSS 323 460 B / **55 356 B gz**; font 82 412 B; toàn build 338 file JS 4 902 173 B, 612 file 8,6 MB. So với nền 05/12 (1 005 KiB/300 gz, CSS 310/53): +8 %/+3 KiB sau O.5–O.7 | JS entry **+~107 KiB gz (+51 %)**, CSS **+~19 KiB gz (+55 %)** so với ngân sách; p75 chưa đo | `src/App.tsx:17–51` nhập tĩnh `MachinesView` (`:21`), `MachineExplorer` (`:26`), `BackLayers` (`:50`), `ChatDock` (`:51`), `SetupGuideDialog` (`:22`), `CommandPalette` (`:18`) → `lazy()` như `:55–57` (Agents/Insights/Catalog); đo lại cùng lệnh |
| **Tương tác fleet** — INP p75 ≤200 ms ở 4 host/1 000 pane; log pane không render lại rail | không có harness tự chạy; SDD: Event Timing + React Profiler; `terminal-perf.mjs` chỉ báo `longtask ms` của trang | longtask **0 ms** trong 3 cửa sổ 10 s log (V) — một chỉ thị phụ, không phải INP | INP **chưa đo** | `useFleetStates` (`src/components/explorer/useMachineSources.ts:70–78`) nghe mọi host, một đổi là đổi cả danh sách; `useGateRoster` (`src/components/machines/useGateRoster.ts:94–101`) `setInterval` 60 s tạo mảng `probes` mới dù không đổi; selector theo host/pane cho bảng |
| **Vẽ terminal** — rảnh ≤3 % một lõi; log renderer ≤40 %, GPU ≤18 %; flood ≤30 %/10 % | `test/perf/terminal-perf.mjs` (README "Định nghĩa phép đo"); renderer/GPU % chỉ với `measure.mjs` Chrome/CDP (cần sandbox `herdgate view` :7947 + Herdr session riêng + `/tmp/hv-res/mode`, dựng tay — `measure.mjs:1–13`) | **V (TUI mirror, local)**: phím→echo `t2−t0` **p50 40 / p95 78 / max 151 ms** (n=90), `t_read−t0` p50 99 ms, `t3−t2` p50 15 ms; sentinel 65 ms, 1 675 569 B/s; CPU server (một lõi, 10 s `yes`): **herdr 37,5 %, bridge 2,8 %**; longtask 0. **H (hc attach) chưa đo** — bỏ qua 3 vòng: selector `dialog[open] select` của harness (`terminal-perf.mjs:526`) không còn khớp hộp New… (TypeError `s is null`) | renderer/GPU % và "rảnh" **chưa đo**; bridge 2,8 % (không có ngân sách riêng); herdr 37,5 % là của Herdr, không phải Herdview | `src/components/terminal/XtermView.tsx` không có cổng hiển thị (grep `visibilitychange\|IntersectionObserver\|pause` không ra) → dừng vẽ pane không thấy được; `TuiTerminalView.tsx:309` đã có `isVisible()` cho nhịp poll; A/B addon WebGL theo SDD (quyết định frame); `Pump.push` flush ngay khi rảnh đã có (`adapter/core.ts:106`) |
| **Bộ nhớ** — heap ≤10 MiB/pane, đỉnh ≤40; +≤5 MiB sau 20 lần mở/đóng; server PSS ≤60 MiB | `measure.mjs` (PSS qua `/proc`, heap qua CDP) — không tự chạy được | **chưa đo** (`terminal-perf.mjs` không báo heap/PSS) | chưa đo | đếm observer/listener/context khi mở/đóng 20 lần (công cụ chưa có) |
| **Phím qua Gate** — 600/600 đúng thứ tự, 10 lượt; p95 phím→echo ≤ RTT p95 + 80 ms | `terminal-perf.mjs` 30 phím đơn/vòng, **chỉ local**; burst 600 ký tự và đường Gate không có trong harness (`cloud-firefox.mjs` có Gate loopback + fake TUI nhưng chỉ kiểm chức năng) | local V p95 78 ms (trên); **burst và Gate chưa đo**; RTT chưa có số → O8-1 cho `gate.hello`/`device.rpc` | chưa đo | thêm pha burst + fixture Gate vào harness (sửa harness, không sửa sản phẩm); so p95 echo với RTT p95 của cùng host khi O8-1 có |

**Sửa harness là một việc riêng [T]** (O8-3a, nửa ngày): `terminal-perf.mjs:526` chọn theo `data-testid`
của hộp New… thay vì `dialog[open] select`; thêm pha burst 600 ký tự; tái dùng fixture Gate của
`cloud-firefox.mjs`. Không đụng sản phẩm; chạy lại H để có số hc attach.

## Thiếu gì của thiết kế Vận hành §3.1/§3.2 so với mã (đo, không làm)

Có rồi [Đ]: một hàng mỗi host + hàng Gate chưa pair (`MachinesTable.tsx:267–290`, `row.kind === "gate"`
`:115, :169, :225, :288`); ba `StatCard` với mẫu số "n/N hoặc mở" khi chưa xác nhận (`MachinesView.tsx:157–199`,
`fleet.hostsConnectedOpen`); badge chữ, không màu đơn độc (`:287–290` "Nhớ tạm", "chưa pair", "đang chờ");
menu theo hàng: thử lại/ngắt/kết nối ngay/đổi tên/chép địa chỉ/xoá có xác nhận đúng máy (`:169–212`,
`MachineDialog.tsx`); inventory hc theo host, đổi host là xoá (`MachineDetail.tsx:36–50`); SSH của Herdr
chỉ liệt kê + chép lệnh (`HerdrMachinesSection.tsx`); "Kiểm tra lại" đúng host (`MachinesView.tsx:128–150`);
hạn cửa sổ theo D06 (O5a/O5b, `ConnectionLine.tsx`, `session-expiry.ts` — không đo lại ở lượt này).

Chưa có / chưa kiểm [Đ]: (1) §3.1 "hiện nguồn và thời điểm cho cả hai" — cache có `at`
(`useMachineSources.ts:139–144`) nhưng chưa thấy dòng "lần xác nhận cuối" của cả presence Gate **và**
adapter trên mỗi hàng (chưa kiểm hết `MachinesTable.tsx`); (2) §3.1 chỗ giữ theo từng nguồn khi host trả
muộn (skeleton riêng) — chưa thấy; (3) §3.3 toàn bộ: 0 khoá `ux.ops.*`, không `FleetHealth`, giờ yên mới ở
Settings (`notifier.ts:35–37, :85`), chưa có ở Vận hành; (4) §3.2 phân biệt local/401/410 ở bộ đọc — thiết
kế nói `session-expiry.ts:44–51` trả null nhiều loại, O5b-3 đã sửa gì **chưa đo lại** ở đây.

## Thứ tự và cổng chung

O8-1 → O8-2 → O8-3a (harness) → O8-3 (đo lại, chỉ giữ phương án đạt ngân sách trên máy thật). Mỗi lát:
mọi lệnh có `timeout`, env sạch, không build vào `herdview/dist`, một suite Firefox một lúc; báo cáo
`file:dòng`, đo/suy, lệch nói thẳng, một dòng `CANDIDATE` cuối.

## O8-3a xong (Cha nghiệm thu 06/12 21:25 — `6732738a`) — số đo hôm nay

Driver trong repo: `herdview/test/perf/perf-driver.mjs` (fixtureUp + harness). H đo được lại sau khi sửa hai chỗ
cũ của harness (selector `dialog[open] select`, chữ "Live · interactive"). **Số của Cha** (env sạch, build riêng,
loadavg 2,2 lúc bắt đầu, Firefox 152 headless kết xuất phần mềm, fixture Herdr `hv-e2e` + hc):

| Đường nóng (SDD §4) | H · hc attach | V · pane TUI mirror | G · qua Gate loopback (`act`) |
|---|---|---|---|
| phím→echo t2−t0 p50 / p95 / max (n=90) | **11 / 24 / 26** ms | 42 / 149 / 244 ms (worker) | 37 / 71 / 239 ms (worker) |
| sentinel seq 20 000 | 405 ms | 118 ms | 120 ms (`pane.read` 208) |
| burst 600 ký tự (một task): đúng/lượt · đầu→cuối p50 / p95 | **0/10** · 10/10 bị bridge đóng 1008 "rate" ở t+55…143 ms, nối lại sau ~1005 ms, chỉ ~123/600 ký tự hiện | **10/10** · 187 / 275 ms | **10/10** · 191 ms (worker) |
| CPU server % (10 s `yes`, một lõi) | hc **45,3**, bridge **10,6** | herdr 37,4, bridge 3,0 (worker) | không đo |
| longtask ms | 0 | 0 | — |
| tải đầu (build HEAD) | JS entry 1 103 785 B raw / **331 124 B gz** (ngân sách ≤ 210 KiB → **+54 %**); CSS 326 733 / **55 786 B gz** (≤ 35 KiB → **+55 %**); 337 file JS 4,91 MB raw | | |

**Phát hiện [Đ] — H không đạt "600/600 đúng thứ tự, không lặp":** đường hc-live gửi mỗi `onData` một frame
`attach.input` (`herdview/src/lib/client/session.ts:843–846`, `attach.ts:792`); bridge đặt `Pacer(RATE_MSG_PER_S
60, RATE_BURST 120)` cho mỗi socket thiết bị (`herdview/server/bridge.ts:254`, hằng ở `src/protocol/envelope.ts:21–22`)
và vượt là `disconnect(1008, "rate")` (`:285`) → phần nhập còn lại mất, app tự nối lại sau ~1 s. Đường TUI đi qua
`TerminalInputQueue` (`TuiTerminalView.tsx:141–158`) nên qua. **Phạm vi thực [T]:** 600 sự kiện trong một task là
tình huống tổng hợp — dán thật là một sự kiện, gõ tay ≤ ~30 phím/s; rủi ro thật ở bàn phím ảo/IME/công cụ trợ năng
đưa nhiều sự kiện nhỏ trong một giây. Ứng viên cho O8-3: gom byte nhập liền kề ở `session.input` (file của frame →
cổng frame-diff + 4 suite).

**Vẫn chưa đo:** INP (không có harness tự chạy), bộ nhớ heap/PSS (`measure.mjs` Chrome/CDP), burst qua Gate thật,
## O8-3b xong (Cha nghiệm thu 06/12 21:45 — `d61beb8c`) — gom `attach.input` theo microtask

Sửa đúng lỗi đo được ở O8-3a, không đụng bridge/Pacer/`TerminalInputQueue`/`TuiTerminalView`/CSS.
`herdview/src/lib/client/session.ts` (+94/−1): `input()` giữ `{bytes, chars}` theo Stream trong `#input`, một
`queueMicrotask` flush (không timer); `#send()` xả byte nhập trước mọi khung khác (ack/resize/scroll/focus/close/
rpc/subscribe/health.ask) nên thứ tự trên dây tuyệt đối; chia khung ≤ 64 KiB (`INPUT_FRAME_BYTES`), một lần gọi
lớn hơn trả `false` ngay; stream không còn sống lúc flush (không act, controller đã thay, chưa ready) → bỏ và báo
`onInputDropped(code points)`; transport từ chối khung → báo phần còn lại, không thử lại; `close()` xóa buffer của
stream đó trước `attach.close`. `attach.ts` (+8): `onInputDropped` → `options.onInputError("N character(s) not
sent: the live stream closed before they could be sent.")` khi view chưa dispose.

**Số của Cha** (env sạch, tree làm việc, loadavg 1,0 → 1,9, Firefox 152 headless, fixture `hv-e2e` + hc):

| Cổng | Kết quả |
|---|---|
| typecheck · node | 0 · **985 = 982 pass / 2 fail cũ (#202, #597) / 1 skip** (trước lát: 978) |
| frame-diff so với dist 0.16.10 | **5/5 identical** (390×740, 1440×900, 1024×768, 844×390, 640×360) |
| `verify --only terminal-input,s3-input,s6-machines,fleet` | **4/4 pass** |
| harness H · burst 600 ký tự một task | **đúng 10/10 lượt** (trước lát 0/10, bridge đóng 1008 "rate"), đầu→cuối p50 53 / p95 70 ms, dọn 10/10 |
| harness H · phím→echo | p50 11 / p95 22 / max 49 ms (n=90) — không đổi so với O8-3a; hc live 0/0 |
| mutant `session.ts` | 8 mutant: **7 bị giết**, 1 sống (bỏ dedupe microtask — cùng đầu ra, chỉ khác số microtask) |

Lệch: Cha thêm một trường hợp vào `test/input-coalesce.test.ts` (controller bị thay trong cùng task trên link đang
mở → không gửi, báo 3 ký tự) vì mutant "flush không kiểm tra stream còn sống" sống qua ca gốc (transport đóng che
khuyết)); lần viết đầu bắt `onEnd` nhầm controller mới — đỏ → sửa → xanh. `test/session.test.ts:423` thêm một
`await tick()` trước khi đọc dây (đúng luật "byte rời cuối task").

**Vẫn chưa đo (O8-3 còn lại):** INP, heap/PSS, burst qua Gate thật, H với nhịp thưa/dán, tải đầu (O8-3c — brief
`1a763db8`, chưa gửi, chờ chủ repo: worker thứ ba hay xếp sau lát này).

## O8-3c xong (Cha nghiệm thu 07/12 01:40 — `05f80000`) — từ điển tiếng Việt ra chunk, lazy `MachinesView`

**Mục tiêu 210 KiB (JS) / 35 KiB (CSS) KHÔNG đạt trong lát này:** entry JS **331 609 → 291 357 B gz** (−40 252, −12,1 %;
còn 76 317 B), entry CSS 55 786 → 55 220 (còn 19 380 B). Ghi thẳng, không "đạt" giả.

- **A · Từ điển** (`herdview/src/lib/i18n.ts`, `i18n.vi.ts` mới 1 786 dòng): EN ở lại entry; 1 731 khoá VI sang chunk
  `i18n.vi-*.js` (92 626 raw / 26 150 gz) với `satisfies Record<MessageKey, string>` → `tsc` vẫn bắt thiếu/thừa khoá
  (test sinh dictionary lỗi rồi chạy `tsc`). Cha kiểm bằng parser riêng: khoá VI cùng thứ tự EN, giá trị khớp HEAD
  100 %, placeholder khớp. API: `loadLang(lang)` (một `import()`, resolve `false` khi chunk không tải được, gọi lại
  được), `requestedLang()`, `currentLang()` = ngôn ngữ **đang có hiệu lực**, `setLang()` nạp trước rồi đổi pref sau.
  `main.tsx`: `render()` chỉ chạy sau `loadLang("vi")` khi ngôn ngữ yêu cầu là vi.
- **B · Lazy** đúng `MachinesView` (`App.tsx`): −14 288 B gz JS, −566 B gz CSS (`s6c.css`, `health.css` theo chunk);
  lần mở Machines đầu có `ViewSkeleton` như Agents/Insights/Catalog. `SetupGuide` (+98 B), `CommandPalette` (−2 684,
  cắt animation đóng) đo rớt → hoàn nguyên; `BackLayers`/`MachineExplorer`/`ChatDock` ở màn hình đầu → không lazy.
- **C · CSS chỉ đo:** vendor/tavrix ≈ 58 %, CSS app ≈ 38 %, Tailwind utilities 4 %; không nguồn đơn ≥ 6 %; selector chết
  ≈ 1,4 KB gz (dưới ngưỡng 3 KiB) — danh sách ở báo cáo worker, không áp dụng.

**Số của Cha** (env sạch; build tự dựng từ bản sao tree làm việc → `git archive 05f80000` cho cùng sha):

| Cổng | Kết quả |
|---|---|
| typecheck · unit herdview | 0 · **992 = 989 pass / 2 fail cũ (#202, #604 s6-rpc-count) / 1 skip** (trước lát 985; +5 test worker, +2 Cha) |
| entry JS / CSS (gzip -9) | 957 184 / **291 357** · 321 423 / 55 220 (trước 1 104 901 / 331 609 · 326 733 / 55 786) |
| frame-diff so với dist 0.16.10 | **5/5 identical** (390×740, 1440×900, 1024×768, 844×390, 640×360) |
| `verify --only` 11 suite của brief | **11/11 pass** (143 s, tree cuối có cả sửa của Cha) |
| màn hình đầu (probe riêng: MutationObserver trên #root, profile mới, Firefox 152) | **20/20** lần `html.lang` đúng ngôn ngữ trước khi #root có con; nhãn nút Cài đặt đúng ngôn ngữ ở frame đầu (VI "Mở cài đặt"); mutant `main.tsx` "render ngay" → probe bắt 3/3 (frame đầu tiếng Anh) |
| V · phím→echo (driver, loadavg 3–3,7) | p50 **40 → 40 ms** (n=90); p95 54 → 127 = nhiễu tải (worker Gate đang chạy), không so được |
| mutant `i18n.ts` + `lang-switch.ts` | 12 mutant: **11 bị giết**; 1 sống tương đương (bỏ notify sau `loadLang` — mọi luồng thật đều đổi pref nên `subscribePrefs` đã kích hoạt render; `s8-shell` Firefox vẫn xanh trên mutant) |

**Cha sửa 1 (lệch 3 của worker, đỏ → xanh):** nút đổi ngôn ngữ gọi `setLang(next)` và bỏ qua `Promise<boolean>` →
chunk VI không tải được thì bấm "Tiếng Việt" không xảy ra gì. Thêm `components/settings/lang-switch.ts`
(`switchLang(pref, t, say)`): bị từ chối → toast `lang.loadFailed` (EN + VI) trong ngôn ngữ đang có hiệu lực; đổi
được → im lặng. Thêm 2 test: "yêu cầu VI nhưng chưa nạp → currentLang en, không fetch chỉ vì hỏi" (mutant tương ứng
sống trước đó) và "toggle nói lên khi bị từ chối".

**Giá của việc tách (worker đo, median n=5, loopback):** VI lạnh FCP 381 → 404 ms (1440×900), 295 → 337 (390×740)
vì chunk VI chỉ được xin **sau khi** entry chạy xong (Cha thấy trong resource timing: `index` 58→120 ms, `i18n.vi`
242→248 ms); EN không đổi (FCP 356 → 350 / 332 → 322). Tổng byte VI tới màn hình đầu vẫn giảm (331 609 → 317 507).
Service worker không precache chunk lazy → lạnh + offline + VI = đọc EN (không khoá thô) — suy từ code.

**Kế tiếp [T]:** **O8-3d** — `modulepreload` chunk VI khi `localStorage`/`navigator.language` yêu cầu vi (inline script
trong `index.html`, URL chunk hash đưa vào lúc build qua `vite.config.ts`; đo FCP VI trên Firefox). Ngoài ra: INP,
heap/PSS, burst qua Gate thật, H nhịp thưa/dán; phần lớn khoảng cách còn lại là react-dom (~67 KB gz) + CSS vendor.

**Gửi 07/12 03:42:57** (brief `briefs/O8-3d-vi-preload.md`, request `93efcec9`, worker `38a47b0c`) — **Cha sửa đề xuất của chính mình:** "inline script" trong `index.html` không làm được vì CSP `script-src 'self'` (`herdview/server/operator.ts:91`, `herdview/index.html:22–27`) → `herdview/lang-boot.ts`, một module ngoài không import gì của app, đặt trước script chính (`:36`); luật giữ: VI lạnh FCP −≥20 ms median ở cả hai cỡ, EN ≤ +10 ms, frame identical với baseline 0.16.10; không đạt thì hoàn nguyên.

## O8-3d xong (Cha nghiệm thu 07/12 05:03 — `299d3619`) — `lang-boot`: xin chunk tiếng Việt từ HTML, song song entry

- **Request `93efcec9`** (worker `38a47b0c`, gửi 03:42:57 → trả 04:43). Worker làm xong cơ chế, đo, thấy **không đạt luật giữ của
  brief trên loopback** (VI −3/−7 ms < 20) → hoàn nguyên đúng brief, lưu bản vá `/tmp/o83d/keep/o83d-keep.patch` + bằng chứng.
- **Luật của Cha sai đối tượng** [Đ]: thay đổi này chuyển một request từ tuần tự sang song song; trên loopback chunk VI tải trong
  ~6 ms nên không cách nào đạt 20 ms ở đó. Luật mới ở dưới.
- **Bản vá giữ** (5 file, giống hệt bản worker đã đo — sha256 từng file của dist "sau" trùng khít): `herdview/lang-boot.ts` (40 dòng,
  không import tĩnh gì của app; `bootLang()` = luật của `resolveLang()`; vi → `import("./src/lib/i18n.vi.ts")` ngay; `loadLang("vi")`
  gia nhập fetch đang bay), `index.html` (`<script type="module" src="/lang-boot.ts" vite-ignore>` trước entry — không inline vì CSP),
  `vite.config.ts` (input đặt tên + `langBootPlugin` trỏ thẻ vào chunk có hash, **lỗi build** khi thiếu thẻ/chunk; `entryAssets` precache
  cả import tĩnh — helper preload bị tách chunk khi có hai entry, thiếu nó thì tải lại offline hỏng), `main.tsx` (chú thích),
  `test/lang-boot.test.ts` (6 test: `bootLang` ≡ `requestedLang()` trên 180 ca; chỉ vi mới xin; chunk hỏng thì nuốt; precache; hình dạng).
- **Đo của Cha** (bản sao cây `7eacadf7` + bản vá; dist "trước" == dist đang cài của `05f80000`, IDENTICAL; Firefox 152.0.3 headless,
  profile + bridge mới mỗi lần chạy, trước/sau xen kẽ, n=11 cặp, probe `fcp.mjs` của worker):

| Profil | VI 1440×900 | VI 390×740 | EN 1440×900 | EN 390×740 |
|---|---|---|---|---|
| Loopback | 262 → 260 (median cặp −7; 8/3 tốt/xấu) | 248 → 246 (0; 5/5) | 253 → 251 (−2; 7/4) | 237 → 236 (−8; 8/3) |
| **40 ms/yêu cầu + 20 Mbps** | **527 → 462 (−82; 11/0)** | **517 → 447 (−66; 11/0)** | 455 → 461 (+8; mean +1,8; 5/6) | 444 → 451 (+3; mean +5,8; 5/6) |

  Moment xin chunk VI trên profil: 399 → 188 ms (1440), 402 → 186 ms (390); xin đúng 1 lần; `html.lang` + nhãn đúng 44/44 lần chạy;
  lỗi console 0.
- **Luật giữ (sửa):** thay đổi phụ thuộc mạng được xét trên **profil 40 ms/yêu cầu + 20 Mbps** (điện thoại; `proxy.mjs`: cộng độ trễ
  mỗi request + nhịp băng thông): VI −≥20 ms median cặp ở cả hai cỡ, EN ≤ +10 ms; loopback chỉ là kiểm không hồi quy. Kết quả: đạt
  (−82/−66; EN +8/+3 — giá có thật của EN, ghi cả hai số; worker đo EN −2 ở 1440).
- **Cổng:** typecheck 0; unit 998 = 995 / 2 cũ (#202, #610) / 1 skip (= nền 992 + 6); verify 12/12 (142 s, kèm `cloud` — CSP console
  im); frame-diff so với baseline 0.16.10: 5/5 identical; màn hình đầu (probe O8-3c) 20/20 (2 cỡ × en/vi). **Mutant 8: 7 chết** bằng
  `not ok` nêu tên test; guard build-time sống ở unit → kiểm ở mức build: bỏ input `lang-boot` → `vite build` exit 1 với đúng thông
  điệp "index.html references /lang-boot.ts but the build produced no lang-boot chunk".
- **Cỡ (gzip -9):** entry JS 291 357 → **290 527**; `lang-boot` 350; `preload-helper` 914 (chunk mới, chung hai entry); VI 26 150
  (không đổi); dist 616 → 618 file. EN trả +1,9 KB lần truy cập lạnh đầu (byte tài sản, số của worker) + 3–8 ms median trên profil.
- **Phát hiện của worker, đã ghi trong code:** Firefox 152 nhớ một module script lỗi suốt vòng đời trang → chunk VI hỏng thì
  `loadLang` trả `false`, vẽ EN — như trước; "yêu cầu lại" không tồn tại.
- **`herdview/dist`** cài lại 05:03:33 = build từ `git archive 299d3619` (618 file; sha `/tmp/hv-rel-299d3619/sha1.txt`), IDENTICAL với
  dist đã thử; bản cũ (`05f80000`) ở `/tmp/hv-dist-backup-05f80000/dist.tgz`. Không cửa sổ công khai nào đang chạy trên dist cũ.
- **Chưa đo:** WAN thật qua Cloudflare (lợi tỉ lệ thuận với RTT — suy [T]); Chrome/Safari; SW offline lạnh + VI với bản vá (lập luận:
  VI không precache → boot nhận 504 của SW, im lặng, EN như trước); máy chủ dev trong trình duyệt (chỉ curl); đường `vi-tag` (không
  pref, `navigator.language` vi) chỉ n=3+3 của worker.
- **Kế tiếp:** O8-3 còn INP, heap/PSS, burst qua Gate thật, H nhịp thưa/dán; O.8 chưa đóng. Bài học C37 ở DEV-LOOP.

## O8-3e (gửi 07/12 09:25) — RTT thật, burst + phím qua Gate có RTT, H nhịp thưa, H dán (chỉ harness)

Chủ repo: "làm tiếp 0.8 và 0.9" (07/12 09:0x). Brief `briefs/O8-3e-gate-rtt-cadence.md`; phạm vi ghi chỉ
`herdview/test/perf/**`. [Đ] hai worker cũ (`643e15f3`, `38a47b0c`) đã bị plugin tự retire lúc hết hold 08:43 → handoff
worker mới. Cách đo: (1) `gateRtt = time_starttransfer − time_pretransfer` của 30 GET `/healthz` tới Gate đang chạy
qua Cloudflare (không xác thực); (2) relay RTT userland trước `cloud.base` của đối tượng G, X ∈ {0, p50/2, p95/2, 100} ms;
(3) pha `sparse` (400 ms, 1 500 ms, sau 10 s im) và pha `paste` (2 000 ký tự, 5 dòng) trên H. Ngân sách: 600/600 × 10 lượt
ở mọi X; p95 phím→echo ≤ 2X + 80 ms. Không mở socket thiết bị tới Gate đang chạy; không `--public`.
**Còn O8-3f [T]:** INP (4 host/1 000 pane) + heap/PSS — máy có `/usr/bin/google-chrome`; `measure.mjs` chưa vào repo
(`/tmp/hv-res/measure.mjs`). Brief sau khi nghiệm thu O8-3e: hai phép đo chạy song song làm nhiễu nhau.

## O8-3e xong (Cha nghiệm thu 07/12 11:08 — `b471d1cc`) — số đo + quan sát sản phẩm

Mã `b471d1cc` (5 file `herdview/test/perf/`): `gate-rtt.mjs` (30 GET `/healthz`, `gateRtt = time_starttransfer −
time_pretransfer`), `rtt-relay.mjs` (relay TCP userland, mỗi hướng giữ X ms, `--kbps`, `--selftest`), harness
`--relay-ms`/`--rtt-profile`, pha `sparse`, pha `paste`, cổng màn sạch `clearToPrompt`, phân vị nearest-rank
(p50 n ≥ 5, p95 n ≥ 20), `--resummarize`. Sản phẩm không sửa.

| Phép đo (build từ `git archive 67bb20b5`) | Kết quả [Đ] | Ngân sách §4 |
|---|---|---|
| RTT thật tới Gate đang chạy (30 × GET `/healthz`) | TCP 51/60, TLS 64/73 ms, **gateRtt p50 161 / p95 251 / max 255 ms** (Cha lần 2: 167/275/311) | đầu vào, không có ngân sách |
| G qua relay X=0 · echo n=90 | p50 37 / p95 138 / max 154 ms (Cha: 37/53/143) | burst 10/10 ĐẠT · p95 ≤ 80: worker LỆCH +58, Cha ĐẠT |
| G X=81 (p50/2) | 333 / 466 / 551 · burst 10/10 (đầu→cuối 404/485) | p95 ≤ 242: LỆCH +224 |
| G X=100 | 492 / 541 / 559 · burst 10/10 (377/554) | p95 ≤ 280: LỆCH +261 |
| G X=126 (p95/2) | 544 / 646 / 654 · burst 10/10 (403/676) | p95 ≤ 332: LỆCH +314 |
| H nhịp 400 ms / 1 500 ms / sau 10 s im | 15/23 (n=180) · 13/22 (n=60) · 8, 11, 15 ms (n=3); Cha: 14/22 · 14/23 · 7, 9, 22 | không chậm hơn echo dày (12/24): ĐẠT |
| H paste 2 000 ký tự / 5 dòng | 30/30 đúng, 0 lặp, p50 40 / p95 58 ms, dọn 30/30; Cha: 30/30, 39/47; bracketed paste có (`\x1b[?2004h`) | ĐẠT |

Không socket đóng, không rate-limit, không reconnect ở mọi X; loadavg lúc bắt đầu chạy 0.7–2.9. Cha đo lại trên clone
`75e6679a` + 5 file (cmp): selftest relay X=0 và X=40 PASS; build từ `git archive 67bb20b5 herdview src/protocol`
trùng build của worker (618 file, sha256 từng file); G X=0 và H sparse+paste chạy lại (bảng trên).

**Quan sát sản phẩm (chưa xử lý — cần chủ repo quyết):** một phím của view native (G, V) đi **4 lần một chiều** qua
WS: input → · sự kiện pane ← · `pane.read` → · trả lời ←, rồi mới vẽ — `session.ts:557` invalidate khi nhận `pane.*`,
`workbench-reads.ts:82–109` đọc lại, quy tắc của server ở `tui-backend.ts:4–6`; cộng 25 ms gom chữ của hàng đợi nhập
(`input-queue.ts:55`) → echo ≈ **4X + 35 ms** (mẫu điển hình; một mode ngoại lai ≈ +140 ms chiếm 4–11% mẫu, chi phối p95
ở X=0: worker 10/90 → 138, Cha 4/90 → 53). Với gateRtt thật p50 161–167 (X ≈ 80): phím G qua Gate thật ước [T] p50
≈ 330–360 ms, p95 ≈ 470 ms. Ngân sách "p95 ≤ RTT p95 + 80" viết cho **một** vòng; sản phẩm cần **hai** vòng nên lệch
về cấu trúc khi X > 22 ms. Hướng có thể, mỗi hướng một lát riêng và đo trước: (a) nhận — Gate để dùng thưa, không gõ
dài; (b) Herdr đẩy khung/snapshot cùng sự kiện pane thay vì bắt trang đọc (kiểm API Herdr trước [T]); (c) echo cục bộ
cho phím thường ở view native. Burst 600 ký tự chỉ cần một vòng nên đầu→cuối ≈ 2X + 200 ms (ĐẠT ở mọi X). Số liệu:
`/tmp/o83e/run-g-x{0,81,100,126}`, `/tmp/o83e/run-h`, `/tmp/hv-o83e-accept/{rtt.json,g0,h}`.

Lệch brief đã nhận: build phải kèm `src/protocol` (`src/lib/protocol/envelope.ts` re-export từ đó); `HV_HERDR_BIN`/
`HV_HC_BIN` trỏ `/home/bom/.local/bin/{herdr,herdr-core}`; H và G chạy hai driver riêng (watchdog 600 s); sửa harness
ngoài brief: cổng màn sạch, nearest-rank, `PASTE_PER_ROUND = 10`, Firefox 152 bỏ `clipboardData` trong init dict của
ClipboardEvent → gắn bằng `defineProperty`. Chưa đo: socket thiết bị thật qua Cloudflare (có xác thực), Gate↔agent
qua WAN, Chrome/Safari, upload chậm (`--kbps` chỉ selftest), sparse/paste trên V và G; X ∈ {81, 100, 126} không chạy
lần hai (Cha đọc `raw.json` của worker). **O8-3f [T]** (INP + heap/PSS): brief sau, không chạy song song phép đo khác.

## O8-3f (gửi 07/12 13:50) — INP fleet 4 host/1 000 pane, heap/PSS, CPU renderer/GPU (tuỳ chọn; chỉ harness)

Brief `briefs/O8-3f-inp-heap.md`. Ngân sách (`2026-12-05-herdview-ux-completion-sdd.md:108–116, 190`): INP p75 ≤ 200 ms
và rail không vẽ lại khi inventory không đổi (1/4 host, 50/1 000 pane); một pane heap sau load ≤ 10 MiB, đỉnh ≤ 40 MiB,
sau 20 lần mở/đóng về trong +5 MiB sau GC, server rảnh PSS ≤ 60 MiB; rảnh ≤ 3 % một lõi, log renderer ≤ 40 %/GPU ≤ 18 %,
flood ≤ 30 %/10 %. Cách: lane Chrome qua CDP (`test/perf/chrome.mjs`, `/usr/bin/google-chrome` 150.0.7871.46, có
`--selftest` bắt sự kiện không tin cậy), INP = `duration` của `PerformanceEventTiming` của sự kiện CDP, heap qua
`Runtime.getHeapUsage` sau GC, PSS qua `smaps_rollup` của bridge, CPU theo tiến trình qua `SystemInfo.getProcessInfo`.
Máy yên tĩnh: loadavg 1 phút < 1,5 trước mỗi phiên; Cha không gửi worker khác lúc này.


## O8-3f xong (Cha nghiệm thu 07/12 21:45 — `2ffca677`) — INP fleet, heap/PSS, CPU renderer + cổng xác thực

Mã `2ffca677` (9 file, chỉ `herdview/test/perf/`): `chrome.mjs` (385 dòng; Chrome headless qua CDP, `press` gửi `keyDown`+`keyUp` `:196–197`, handler `SIGTERM`/`SIGINT`/`SIGHUP` + `exit` giết đúng pid con `:253–262`, `--selftest`), `fleet-inp.mjs` (726; observer `durationThreshold: 16` `:140`, mẫu = max `duration` trong các entry cùng `interactionId` của họ sự kiện `take()` `:232`, `railLog` `:401` với `settleDots` `:496` và đo lại cửa sổ một lần `:431–455`, cổng `inpChecks` `:669`), `heap.mjs` (500; `pssOf` `:70` đọc PSS + cmdline cùng một pid, `heapChecks` `:425`), `render.mjs` (517; tải do lane tự đẩy qua bridge `drive()` `:324`, `SECONDS_TOLERANCE` `:438`, `RATE_FLOOR` `:439`, `renderChecks` `:482`), `serve-build.mjs` (76; bridge của sản phẩm (`createBridge` + `buildCore`) phục vụ `<build-dir>` ở pid riêng, in `sha256 <hex> index.html`; hook `HV_SERVE_INSTEAD` `:27` chỉ cho mutant), `gates.mjs` (65; `gate()` gom mọi kiểm tra, ném `GateFailure` SAU khi raw/báo cáo đã ghi; `GATE_EXIT = 3` `:44`), `gate-mutants.mjs` (171; 23 mutant mức hàm + 3 record lành + 1 ca mức tiến trình, không đường dẫn máy nào trong file), `perf-driver.mjs` (lane Chrome `--phases inp,heap,render`, exit 3 khi cổng trượt `:161–167`; lane Firefox nguyên vẹn), `README.md` (mục "Cổng xác thực", định nghĩa mẫu INP). Sản phẩm không sửa. Worker `abfcab7e` (deepseek-v4.1-flash max — zai hết hạn mức 00:06 08/12), 4 request: `18457710` (16:52, need evidence: mẫu `keyup` + heap/render phục vụ `herdview/dist` của checkout), `752808be` (18:50, tái lập, 6/7 mutant sống), `249ed3f4` (20:05, cổng), rồi Cha sửa 4 chỗ (dưới).

| Phép đo (Cha, clone `14a70b58` + 9 file, build `git archive` == build của worker 619 file, `index.html` `6b12c253…` phục vụ đúng — sha qua HTTP == đĩa == server in) | Kết quả [Đ] | Ngân sách §4 |
|---|---|---|
| INP fleet 4 host × 250 pane (1 004 treeitem), gõ 1 ký tự vào lọc Explorer, n=30 × 5 lần | p50 72 / **p75 72** / p95 176–192 / max 192–208 (0–1 mẫu > 200); entry mang max: `keydown` 30/30 | p75 ≤ 200: **ĐẠT** |
| click hàng pane (mở/đóng khung), n=30 × 5 | p50 176–184 / **p75 176–184** / p95 192–208 / max 192–240 (0–2 > 200) | **ĐẠT** |
| click hàng host (thu/mở cây), n=30 × 5 | **p75 160** (max 168–200) | **ĐẠT** |
| Workbench → Machines, n=15 × 5 | **p75 128** (max 168–208) | **ĐẠT** |
| **Machines → Workbench**, n=15 × 5 | p50 584 / **p75 584–616** / p95 640–680 / max 640–720 — **15/15 mẫu > 200** | **LỆCH +400 ms** (xem quan sát) |
| rail khi log của một pane đổi 5 lần/s trong 10 s, inventory không đổi | 0 mutation ngoài hàng pane (5/5 phiên), đối chứng dương thu/mở host 10, `windowAttempt: 1` | không vẽ lại: **ĐẠT** |
| fleet 1 host × 50 pane (5 loại, n=30/15) | gõ p75 48–64 · pane 64–80 · host 48 · W→M 48–56 · M→W 80–88; max 112 | **ĐẠT** |
| heap Chrome sau load 1 pane (sau GC) | **5,8 MiB** | ≤ 10: ĐẠT |
| đỉnh heap khi mở thêm 3 terminal | 8,8–10,1 MiB | ≤ 40: ĐẠT |
| 20 lần mở/đóng terminal, sau GC | Δ **1,5 MiB**, DOM Δ nodes 0 / listener 0 / document 0; 20/20 đóng + gỡ (sau khi sửa cách đếm `opened` và dò nhãn) | +5 MiB: ĐẠT |
| PSS server (`serve-build` = `createBridge`+`buildCore`) rảnh 10 s | **60,5 / 64,4 / 66,9 / 71,0 MiB** (pid lane để đối chứng 52,8–59,2) | ≤ 60: **LỆCH +0,5 … +11** |
| CPU renderer, pane TUI mirror (DOM renderer), 10 s/pha, 3–4 lần | rảnh **6,3–7,5 %** (0 mutation) · log **13,8–17,3 %** @ 180–181 dòng/s · flood **14,9–22,4 %** @ 812–815 dòng/s; 200/200 pass, 0 lỗi; GPU 1,9–5,3 % (SwiftShader — không kết luận); 60–62 fps | rảnh ≤ 3: **LỆCH +3,3…+4,5** · log ≤ 40: ĐẠT · flood ≤ 30: ĐẠT |
| lane Firefox cũ `--phases echo` | H 12 / 14 / 25 ms (n=90) | nguyên vẹn |

Định nghĩa mẫu INP (sửa sau vòng 1 — brief của Cha sai): một mẫu = duration **lớn nhất** trong các entry `PerformanceEventTiming` **cùng `interactionId`** của sự kiện vừa gửi (phím: `keydown`/`keypress`/`beforeinput`/`input`/`keyup`; click: `pointerdown`/`pointerup`/`click`), chờ entry cuối của họ rồi lắng 120 ms; `received` và `counts` per tên đếm trên trang. Vòng 1 lấy `keyup` → gõ chỉ 40/48 ms trong khi `keydown` của cùng phím 72/72/200 (Cha đo bằng instrumentation trên clone). "Chuyển view" là **hai** tương tác (W→M mount giao diện fleet 128 ms; M→W mount lại Workbench ~600 ms), bảng in một dòng mỗi chiều. Số cũ của heap/render (68–69 MiB, log 37 %, flood 40 %) đo trên `herdview/dist` của checkout (bản 05:03 của `299d3619`, sha `58759a44…`) nên không dùng được.

**Cổng xác thực** (exit 0 = đo được, 3 = cổng trượt, 1 = lỗi, 124 = bị `timeout` giết; raw vẫn ghi trước khi ném): INP 19 kiểm tra (mỗi loại: sự kiện tới trang, họ sự kiện đủ `keydown+keyup`/`pointerdown+pointerup`, không mẫu dưới ngưỡng 16 ms, đủ mẫu cho p75; mỗi phiên rail: log tới pane, đối chứng dương, cửa sổ sạch, 0 mutation ngoài hàng + đã lắng), heap 4 (build khớp, đủ chu kỳ theo `record.cycles`, đóng + gỡ hết theo dò nhãn `frameStillPresent`, PSS + cmdline cùng một pid `serverReading.pid === serverPid`), render 5 (build khớp, tải được xác nhận, cửa sổ ±15 %, nhịp ≥ 85 % danh nghĩa, idle không vẽ). Luật cửa sổ rail sạch: chờ mọi `.hv-x4-dot[data-state="connecting"]` lắng ≤ 30 s; hàng đổi trạng thái trong cửa sổ → "không kết luận", đo lại một lần, lần hai vẫn đổi → trượt (Cha gặp 1×50: hàng "Local host" connecting→offline + banner Disconnected, 16 mutation, 1/3 lần). Chrome không mồ côi: lane bị `timeout -s TERM` → 0 tiến trình chrome, 0 profile (Cha kiểm); Cha đã kill 3 Chrome mồ côi từ probe ad-hoc của worker (17:07–17:08, RSS 260 MB mỗi cái).

**Cha sửa sau vòng 3** (worker idle, Cha sửa trực tiếp): (1) `heap.mjs` PSS + cmdline qua một `pssOf(pid)` — gate cũ đọc cmdline của `serverPid` nhưng PSS có thể lấy ở pid khác (mutant M6 sống); (2) `gate-mutants.mjs` bỏ mọi đường dẫn máy worker (`/tmp/o83f/…`, `/tmp/hv-o83e-accept/…`): build là tham số bắt buộc, build sai tự dựng (bản sao + một dòng chú thích trong `index.html`, xoá sau), thêm 3 record lành; (3) cổng "họ sự kiện đủ" để mutant "mẫu chỉ `keyup`" chết ở mức tiến trình (M7); (4) README: ví dụ dùng `/tmp/hv-perf.x/…`.

Mutant (Cha, mức tiến trình — sửa mã lane rồi chạy lane thật, đòi exit 3 kèm tên cổng): M1 heap + M2 render phục vụ build khác → `servedBuild.matches`; M3 `push` không tới bridge → "tải được xác nhận"; M4 cửa sổ 1 s → "cửa sổ đo đúng thời lượng"; M5 0 chu kỳ → "cycles đủ số"; M6 PSS pid lane → "PSS đo đúng pid server"; M7 `KEY_EVENTS = ["keyup"]` → "họ sự kiện đủ" (sau sửa 3); F6 lane bị SIGTERM → 0 chrome. `gate-mutants.mjs` 27/27 (23 mutant + 3 record lành + F1c chạy thật `heap.mjs` với `HV_SERVE_INSTEAD`). Vòng 2: 6/7 mutant sống với exit 0 — công cụ đo không tự chặn là trang trí.

**Quan sát sản phẩm (chưa xử lý — cần chủ repo quyết):** (a) **Machines → Workbench p75 ≈ 600 ms ở 4×250** (15/15 > 200): mount lại Workbench với 1 000 pane; cùng lúc mount lúc load là long task 1,07–1,10 s với 1 004 treeitem (TTI, không phải INP). Hướng: giữ Workbench mounted khi chuyển view (CSS), chia mount (danh sách pane không thấy → sau), hoặc ảo hoá cây rail — mỗi hướng một lát riêng, đo trước. (b) PSS server 60,5–71 MiB so ngân sách 60: sát ngưỡng, phụ thuộc chia sẻ trang với tiến trình node khác (PSS chia đều) và ở đây là `createBridge`+`buildCore` qua `serve-build`, chưa phải `herdgate view` đóng gói → đo trên bản đóng gói trước khi mở lại ngân sách. (c) renderer rảnh 6,3–7,5 % so ≤ 3 %: headless Chrome + SwiftShader, mirror poll `pane.read` ~8 lần/s; SDD cũng ghi 6,5 % cho Firefox → cần đo headful/GPU trước khi sửa ngân sách hay sản phẩm. (d) log/flood đạt dễ (14–22 % so 40/30) — số cũ 37–40 % là của dist cũ.

Giới hạn của công cụ [T]: `RATE_FLOOR` 85 % và `SECONDS_TOLERANCE` 15 % là hằng (máy chậm hơn có thể trượt dù đo đúng: thực tế đạt 90–91 % nhịp); mẫu < 16 ms bị coi là không đo được → máy nhanh hơn với fleet nhỏ sẽ trượt (dùng fleet chuẩn); fleet INP tổng hợp (không PTY thật, CPU server không nằm trong số INP); GPU không kết luận; chưa đo heap Firefox, PSS `herdgate view` đóng gói, Windows/macOS. Số liệu: `/tmp/hv-o83f-accept{,2,3,5}` (Cha), `/tmp/o83f/{REPORT.md,REPORT2.md,REPORT3.md,MUTANTS2.log,INP-final2-*,HEAP2-*,RENDER4-*}` (worker). Tiếp: O9-3 StepProof (brief sẵn, gửi khi máy yên tĩnh hoặc ngay nếu chủ repo muốn).

## Quyết định chủ repo 07/12 22:50 (sau bảng "cần quyết" của O8-3f) — và việc Cha làm

| Việc | Chủ repo quyết | Cha làm |
|---|---|---|
| A1 Machines→Workbench ≈ 600 ms | sắp Space theo hoạt động agent gần nhất; mỗi máy 10 Space; phần khác sau nút More (lazy) | hợp đồng `O10-explorer-activity-core.md` + brief `O10-1`; **xong `48849dcf` (08/12 01:37, 2 vòng)** — xem hợp đồng §4; worker `63fe4807` (deepseek) gửi 22:47. Khóa hoạt động = max `state_change_seq` trong một máy [Đ: snapshot không có mốc thời gian, hai snapshot cách 45 s trong lúc agent working không đổi trường nào]. ảo hoá cây (hướng c) để sau. |
| A2 PSS server 60,5–71 | theo khuyến nghị: đo bản đóng gói trước | [Đ 23:10] `herdgate view` 0.16.11 từ tgz npm + `npm install --omit=dev` (11 gói), env sạch, HOME tạm (Herdr không thấy → không backend): PSS rảnh không client 26,7 → 23,4 MiB; 1 client (khung đã vẽ, chưa pane) 39,6 → 35,0 MiB → **ngân sách ≤ 60 đạt trên bản đóng gói**; số 60–71 của harness là `serve-build` chạy **mã TS qua strip-types** + fixture + 1 pane + Chrome cùng máy. Sửa sau: lane heap nên đo runtime đã biên dịch của gói. **Xong O8-3g `8132a027` (08/12 05:20):** `heap.mjs --package <tgz>` đo trên gói đã cài — packaged 36,6–41,4 MiB (Cha 38,4) so với source 60,9–68,0 trên cùng build/fixture; `pssBudget()` áp ngân sách ≤ 60 cho `packaged`, `source` = "không kết luận" (C37). |
| A3 renderer rảnh 6,3–7,5 % | theo khuyến nghị: đo headful có GPU trước | **không đo được trên máy này [Đ 23:05]**: không có phiên desktop có GPU (seat `:0` là lightdm; các display `:127/:138…` là màn hình ảo chrome-remote-desktop) → cần đo trên máy tính của chủ repo (lane gắn vào Chrome đang mở qua `--remote-debugging-port` — việc nhỏ chưa làm) hoặc ghi chú ngân sách "không kết luận trên headless". **Lane (ii) xong O8-3g `8132a027`:** `render.mjs --attach <port|endpoint>` nối CDP vào Chrome có sẵn (đóng đúng trang, không đóng browser), đọc GL thật, cột GPU chỉ tính khi không phải phần mềm; endpoint chết → `refused: attach-unreachable` exit 3. **Số GPU đầu tiên vẫn phải từ máy chủ repo** (máy này SwiftShader kể cả khi attach). |
| 4 phím gõ qua Gate | **(c) echo cục bộ** cho phím thường ở view native | lát riêng (chưa soạn hợp đồng): vẽ ký tự gõ trước, hoà khi khung Herdr tới; đo trước/sau bằng `--relay-ms 81 --rtt-profile`. |
| 5 model cho O9-3 | chạy ngay trên `chiase/deepseek-v4.1-flash` | gửi 22:39: worker `0a709d78`, pane `wR:p4G`, policy `rate_limit:retry 6 in 5-10m; usage_limit:stop; billing:stop; *:stop`, hold 04:40 08/12. |
| 6 "restart" để plugin nạp mã mới | restart | **không cần restart Herdr**: mọi lệnh CLI/hook là tiến trình mới nạp từ bundle; chỉ cần `agents install` (bundle theo digest + `plugin link`). Đã làm: bump 0.12.0 (`9a697771`), sửa lỗi CLI `review` không tới delegate (`ab6f4a52`, thiếu `"review"` trong `agentCommands` — phát hiện khi chạy thật), cài lại bundle `0a8a99b4…`, `agents review --limit 5` chạy thật: 253 report, 163 live, 12 không đọc được. Pi cha cần `/reload` một lần cho inbox loader mới (`piReloadRequired: true`). |
| 7 cửa sổ public 7847 | chạy dạng service vĩnh viễn | luật ≤ 2 h ở `operator.ts:47–48` là luật sản phẩm → lát **O11-1** (resident: phiên idle 12 h / absolute 30 d, `deploy.mjs --resident`, `Restart=always`, checkout ghim ngoài `/tmp`): hợp đồng `O11-resident-operator-core.md`, worker `847e3625` gửi 22:52. Bật dịch vụ thật sau nghiệm thu. Lưu ý [Đ]: `share/checkout` đang trỏ `/tmp/hv-baseline-0.16.10/tree/herdview`. |
| 8 G2 kiểm tay | "vào trang gate.phuongnb.io.vn đúng k" | đúng — Gate đang chạy 0.16.11; bước theo `DEPLOY.md:246–300` (tạo khoá ở Settings, ghép bằng điện thoại, Quên ở `/admin`, công tắc `HERDGATE_DEVICE_KEYS=0`). |
| 9 dọn | dọn | thiết bị Gate: `state.json` có **17 thiết bị** trên 5 room [Đ]; không đọc được `lastSeen` không có token chủ → chủ repo bấm "Thu hồi thiết bị" trong `/admin` (danh sách Cha gửi trong chat); bump version plugin xong (0.12.0); cạnh handoff trùng: lát riêng. |
| 10 C39 | đồng ý | bài học C39 vào DEV-LOOP (`9a697771`). |
