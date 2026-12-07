# O8-3f — đo nốt ngân sách §4: INP fleet 4 host/1 000 pane, heap/PSS, (tuỳ chọn) CPU renderer/GPU (chỉ harness)

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ `74bdd953` (cây sạch). Đọc trước:
`docs/specs/2026-12-05-herdview-ux-completion-sdd.md:108–116` (bảng ngân sách §4: dòng **Tương tác fleet**, **Bộ nhớ**,
**Vẽ terminal**) và `:190` (phép đo 5), `O8-plan.md` §"O8-3" (cột "Cách đo hôm nay" — vì sao chưa đo), §"O8-3a xong",
§"O8-3e xong"; `herdview/test/perf/README.md` (định nghĩa phép đo hiện có); bài học C25 (env sạch), C27 (`exit 0` không
phải bằng chứng), C35, C37 (quy tắc giữ phải nêu đúng hồ sơ phép đo), C38.

## Vì sao

O.8 còn hai dòng §4 chưa có số: **Tương tác fleet** — "INP p75 ≤ 200 ms; log ở pane không làm cả rail render lại khi
inventory không đổi; đo Event Timing với 1/4 host, 50/1 000 pane"; **Bộ nhớ** — "một pane: heap sau load ≤ 10 MiB, đỉnh
≤ 40 MiB; sau 20 lần mở/đóng về trong +5 MiB sau GC; server rảnh PSS ≤ 60 MiB". Harness (`terminal-perf.mjs`, O8-3a/e)
chỉ báo `longtask` và chạy Firefox; heap/PSS và CPU theo tiến trình cần Chrome qua CDP (máy có
`/usr/bin/google-chrome` 150.0.7871.46). `/tmp/hv-res/measure.mjs` (chưa vào repo) là mẫu CDP thô: client WebSocket
`:59–70`, `/json/version` `:72–75`. **Không sửa sản phẩm** — thấy lỗi sản phẩm thì một dòng `CANDIDATE` + số.

## Việc

1. **Lane Chrome** `herdview/test/perf/chrome.mjs` (mới, không phụ thuộc harness, chỉ module `node:` + `WebSocket`
   toàn cục của Node 22): mở `/usr/bin/google-chrome --headless=new --remote-debugging-port=0 --user-data-dir=<tmp>
   --no-first-run --no-default-browser-check --disable-extensions --window-size=1440,900 about:blank`, đọc
   `DevToolsActivePort`, lấy target trang từ `/json/list`, nối `webSocketDebuggerUrl`; lệnh tối thiểu: `Page.navigate`,
   `Runtime.evaluate` (awaitPromise), `Input.dispatchMouseEvent` (click, wheel), `Input.dispatchKeyEvent` (phím chữ,
   Enter, phím đặt tên), `Performance.enable/getMetrics`, `HeapProfiler.collectGarbage`, `Runtime.getHeapUsage`,
   `Memory.getDOMCounters`, `SystemInfo.getProcessInfo` (qua websocket của browser — `/json/version`). Đóng Chrome
   trong `finally` (đóng pid của mình, **không** `pkill`/`killall`). `--selftest`: mở `data:text/html` có một nút, bấm
   bằng CDP → trong 1 s phải có entry `PerformanceEventTiming` (`name: click`) — không có ⇒ FAIL (sự kiện không tin
   cậy); `Runtime.getHeapUsage.usedSize` là số hữu hạn > 0; `getProcessInfo` có ít nhất một tiến trình `renderer`.
2. **INP fleet** — fixture 4 host TUI tổng hợp, mỗi host 250 pane (1 000 pane) theo kiểu `coreOf` của
   `test/ui/fleet-firefox.mjs:28–46` (mỗi đọc trả từ một bảng; `pane.read` trả một dòng), cộng biến thể 1 host/50 pane
   để so. Tương tác, mỗi cái một loại mẫu, ≥ 30 mẫu mỗi loại mỗi phiên (3 phiên):
   (a) gõ 1 ký tự vào ô tìm kiếm của Explorer (mỗi phím một mẫu; xóa sau mỗi 10 phím);
   (b) click một hàng pane trong rail (mở preview/tab), rồi đóng;
   (c) click một host (mở/đóng cây của host đó);
   (d) click chuyển view Explorer ↔ Machines.
   **Mẫu** = `duration` (ms) của entry `PerformanceEventTiming` cùng loại sự kiện (`click` / `keyup`) sinh trong 1 s sau
   khi CDP gửi, quan sát bằng `PerformanceObserver({ type: "event", durationThreshold: 16, buffered: false })`; không có
   entry ⇒ ghi 16 (dưới ngưỡng) và đếm riêng. Báo p50 (n ≥ 5), p75, p95 (n ≥ 20) nearest-rank, max, số mẫu > 200 ms,
   tổng `longtask` trong phiên; **INP p75 ≤ 200 ms** đối chiếu từng loại, từng cỡ fleet. Thêm **rail không vẽ lại**:
   `MutationObserver` trên gốc rail trong 10 s fixture đẩy 5 sự kiện/giây cho một pane log (`pane.read` đổi chữ / nhãn),
   inventory không đổi — đếm mutation con/attribute ngoài ô thời gian của chính pane đó ⇒ phải 0.
3. **Heap/PSS** (fixture thật H — hc attach, như `terminal-perf.mjs`): sau `HeapProfiler.collectGarbage` +
   `Runtime.getHeapUsage`: (i) heap sau load với 1 pane; (ii) mở 4 pane → heap, delta/pane = (heap4 − heap1)/3, đỉnh
   heap quan sát được (poll 250 ms trong lúc mở); (iii) 20 lần mở/đóng một pane → heap sau GC, chênh với trước ≤ 5 MiB;
   (iv) `Memory.getDOMCounters` (nodes, listeners, jsEventListeners) trước/sau 20 lần; (v) **PSS server rảnh**:
   `/proc/<pid bridge>/smaps_rollup` → `Pss:` sau 10 s im với 1 pane ≤ 60 MiB; kèm PSS tiến trình renderer của Chrome
   (qua `SystemInfo.getProcessInfo` + pid) để tham khảo.
4. **Tuỳ chọn — CPU renderer/GPU** (chỉ nếu 1–3 xong trước 17:30; không thì ghi `"skipped": "hết giờ"`): trên H, từ
   `SystemInfo.getProcessInfo` (cpuTime tích luỹ theo pid, loại `renderer`/`gpu-process`/`browser`), % một lõi trong
   10 s: rảnh (không log) ≤ 3 %; log 200 dòng/s (`yes`): renderer ≤ 40 %, GPU ≤ 18 %; flood (màn 118×45 × 20/s, nếu
   fixture có — `terminal-perf.mjs` pha `throughput`): renderer ≤ 30 %, GPU ≤ 10 %. Ghi rõ headless dùng GL phần mềm
   (SwiftShader) [T] nên số GPU chỉ để tham khảo.
5. **Driver + báo cáo**: cờ `perf-driver.mjs <build> --browser chrome --only h --phases inp,heap[,render] --fleet
   4x250 --out <dir>` (phases cũ không đổi; chạy lại `--only h --phases echo` một lần để chứng minh harness cũ còn
   nguyên). `raw.json`: `profile.browser` (tên, version, cờ), `profile.fleet`, `loadavg` mỗi phiên; `targets.inp`,
   `targets.heap`, `targets.render`; `summary.md` dòng đối chiếu từng ngân sách (đạt/lệch bao nhiêu). README: mục "INP
   fleet", "Heap/PSS", cách chạy, định nghĩa mẫu, hồ sơ đo (C37). Mọi phép không làm được ghi `"skipped": "<lý do>"`.

## Phạm vi ghi

`herdview/test/perf/**` và **không gì khác**. Sản phẩm (`herdview/src/**`, `adapter/**`, `server/**`, `public/**`) không sửa.

## Chạy (env sạch — env của pane này là của publisher thật, C25; **mọi lệnh có `timeout`**)

`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
TERM=dumb timeout <s> <lệnh>` — một lệnh một lần, không `export`; biến môi trường của harness đưa thẳng vào `env -i`
(ví dụ `… TERM=dumb HV_HERDR_BIN=/home/bom/.local/bin/herdr HV_HC_BIN=/home/bom/.local/bin/herdr-core timeout 900 node …`).
- Build vào `/tmp`: `git archive 74bdd953 herdview src/protocol | tar -x -C /tmp/o83f/tree` (herdview một mình không
  build được — `src/lib/protocol/envelope.ts` re-export từ `src/protocol`), `ln -s /home/bom/source/herdgate/herdview/node_modules
  /tmp/o83f/tree/herdview/node_modules`, rồi trong `/tmp/o83f/tree/herdview`: `npx vite build --outDir /tmp/o83f/build
  --emptyOutDir` (timeout 600). **Không bao giờ** build vào `herdview/dist` của checkout.
- Harness chạy từ checkout để dùng file bạn vừa sửa; fixture Herdr `hv-e2e` + hc của `fixtureUp` (`perf-driver.mjs:52`).
- **Máy yên tĩnh**: trước mỗi phiên đo chờ `/proc/loadavg` 1 phút < 1,5 (tối đa 10 phút, quá thì chạy và ghi rõ); một
  trình duyệt mỗi lúc; ghi `loadavg` (`readLoadavg` `terminal-perf.mjs:60`) vào raw.json. Cha không gửi worker khác
  trong lúc này — nếu vẫn thấy tải (> 2) thì ghi lại và chạy lại phiên đó.

## Không

Không `--public`; không socket tới `gate.phuongnb.io.vn`; không `pkill`/`killall` (đóng pid mình mở); không đụng ttyd
7681, bridge 7474, operator, herdr của người dùng; không `systemctl`; không đọc `~/.config/herdgate`; không ghi vào repo
ngoài `herdview/test/perf/**`. Fixture, Chrome, relay đóng trong `finally`.

## Báo cáo (reply)

Dòng đầu `FINDINGS` (hoặc `CANDIDATE` kèm số, hoặc `BLOCKED`). Việc đã làm `file:dòng` trên cây cuối; **[Đ]** = đo,
**[T]** = suy; bảng số: selftest lane; INP theo 4 loại tương tác × {1 host/50 pane, 4 host/1 000 pane} (p50/p75/p95/
max/n, số mẫu > 200, longtask) và số mutation của rail; heap (1 pane, 4 pane, delta/pane, đỉnh, sau 20 lần, DOM
counters); PSS server; CPU renderer/GPU nếu làm; đối chiếu từng ngân sách; giờ bắt đầu/kết thúc, loadavg; file
`raw.json`/`summary.md` ở `/tmp/o83f/`; lệch brief + lý do; **chưa đo** gì (ví dụ: Chrome có GPU thật, Firefox, máy
khác). Cha đo lại trước khi nhận.
