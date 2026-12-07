# O8-3e — đo nốt ngân sách §4: RTT tới Gate, burst + phím qua Gate có RTT, H nhịp thưa, H dán (chỉ harness)

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ `67bb20b5` (sau đó chỉ thêm commit docs của Cha — mã không đổi; cây sạch trừ
`docs/research/2026-12-05-crossdesk/` untracked — không phải của bạn). **KHÔNG commit, KHÔNG git add/checkout/stash/
clean/worktree.** Đọc trước: `herdview/test/perf/README.md` (toàn bộ), `docs/specs/2026-12-05-herdview-ux-tavrix/
O8-plan.md` §"O8-3 — ngân sách §4" (bảng: dòng **Phím qua Gate**, **Tương tác fleet**), bài học C37 ở
`docs/DEV-LOOP.md` (thay đổi phụ thuộc mạng xét trên profil 40 ms/request + 20 Mbps; loopback chỉ là kiểm không hồi
quy). Một worker khác đang sửa `herdview/src/**`, `herdview/adapter/**`, `herdview/test/ui/evidence-firefox.mjs`,
`herdview/test/git-*.test.ts` — không đụng.

## Vì sao

O.8 còn bốn phép đo chưa có số; lát này làm hai: (1) **Phím qua Gate** — "600/600 đúng thứ tự, 10 lượt; p95 phím→echo
≤ RTT p95 + 80 ms"; (2) **H với nhịp thưa/dán**. Harness v2 (`herdview/test/perf/terminal-perf.mjs`, O8-3a) đã có burst
(`burstMeasure` `:570`, `BURST_LEN = 600` `:33`, `BURST_TOTAL = 10` `:34`) và đối tượng **G** = pane herdr thật qua
Gate **loopback** của fixture (`pairGate` `:737`, setup `:964–976`; `test/fixtures/cloud-local.ts:14`), driver
`perf-driver.mjs` (`fixtureUp` `:52`). Thiếu: RTT trên đường G (loopback = 0), nhịp gõ thưa, dán. Không sửa sản phẩm.

## Việc

1. **RTT thật tới Gate đang chạy, không xác thực** [Đ]: 30 × `curl -s -o /dev/null -w '%{time_connect} %{time_appconnect}
   %{time_pretransfer} %{time_starttransfer}\n' https://gate.phuongnb.io.vn/healthz` (mỗi lệnh `timeout 20`, cách
   0,5 s) → p50/p95 của `time_connect` (TCP tới edge Cloudflare), `time_appconnect` (TLS), và **`gateRtt` =
   `time_starttransfer − time_pretransfer`** (request → byte đầu: edge → tunnel → Gate → về; đây là RTT một máy ở
   cùng mạng nhà thấy). **Chỉ GET `/healthz`**; không mở socket
   thiết bị, không token, không `/v1/*`. Ghi vào `profile.rtt` của raw.json.
2. **Relay RTT** `herdview/test/perf/rtt-relay.mjs` (mới, không phụ thuộc harness): TCP relay userland
   `127.0.0.1:<0> → <target>`, **mỗi hướng** giữ chunk X ms rồi ghi (gom chunk đến trong cửa sổ thành một lần ghi,
   `noDelay`), tùy chọn token bucket `--kbps`. Tự kiểm (`--selftest`): 20 lần gửi qua relay phải ra ≈ 2X ± 10 ms.
   Không dùng `tc`/netem (không root).
3. **G qua relay**: trang của G tải qua relay đứng trước `cloud.base` (HTTP + `upgrade` WS đều qua relay), chạy
   `--only g --phases echo,burst --samples 30` với X ∈ {0, gateRttP50/2, gateRttP95/2, 100} ms (gateRtt của mục 1, làm
   tròn ms; relay cộng 2X mỗi vòng). Mỗi X: key→echo p50/p95 (n ≥ 30), burst `đúng/lượt` (10 lượt), ms đầu→cuối
   p50/p95, `socketCloses`/`rateLimited`/`reconnectMs`. Đối chiếu ngân sách: 600/600 × 10 lượt ở mọi X; p95 phím→echo
   ≤ 2X + 80 ms (RTT của chính relay; loopback ngoài relay ≈ 0). Thêm cờ `--relay-ms <x>` cho harness/driver.
4. **H nhịp thưa** — pha mới `sparse`: 60 phím cách 400 ms, rồi 20 phím cách 1 500 ms, rồi 1 phím sau 10 s im; mỗi mẫu
   `t2−t0` như pha echo (`keyEcho` `:377`); báo p50/p95 theo nhịp và "phím đầu sau im"; so với pha echo dày.
5. **H dán** — pha mới `paste`: `window.__hv.paste(text)` gửi sự kiện `paste` (ClipboardEvent) vào textarea của xterm
   với 2 000 ký tự có 5 dòng (không Enter) — xterm tự bọc bracketed paste khi ứng dụng bật `?2004`; đo ms từ phát sự
   kiện tới cả chuỗi hiện trên màn, kiểm đúng/không lặp (nối dòng sau prompt như burst); dọn bằng **một** Ctrl+U như
   burst. Ghi shell của fixture có bật bracketed paste hay không (đo: có `\e[?2004h` trong byte tới trang không — H đã
   đếm frame `attach.data`). Nếu fixture không bật → ghi rõ, vẫn đo, không sửa fixture sản phẩm.
6. **README** `herdview/test/perf/README.md`: mục "Relay RTT", pha `sparse`, pha `paste`, cách chạy; dòng `summary.md`
   mới. Mọi phép không làm được ghi `"skipped": "<lý do>"`, không bịa số.

## Phạm vi ghi

`herdview/test/perf/**` (harness, driver, relay mới, README) và **không gì khác**. Sản phẩm (`herdview/src/**`,
`herdview/adapter/**`, `herdview/server/**`, `herdview/public/**`) không sửa; nếu thấy lỗi sản phẩm → một dòng
`CANDIDATE` mô tả + số, không làm.

## Chạy (env sạch — env của pane này là của publisher thật, C25; **mọi lệnh có `timeout`**)

`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
TERM=dumb timeout <s> <lệnh>` — một lệnh một lần, không `export`:
- Build vào `/tmp`: `git archive 67bb20b5 herdview | tar -x -C /tmp/o83e/tree` rồi `npm ci --ignore-scripts` trong
  `/tmp/o83e/tree/herdview` (timeout 900) và `npx vite build --outDir /tmp/o83e/build --emptyOutDir` (timeout 600).
  **Không bao giờ** build vào `herdview/dist` của checkout.
- `node test/perf/perf-driver.mjs /tmp/o83e/build --only h,g --phases echo,burst,sparse,paste --samples 30 --out
  /tmp/o83e/run-<x>` (timeout 900 mỗi lần); chạy từ checkout để dùng harness bạn vừa sửa. Một Firefox mỗi lúc;
  `/proc/loadavg` > 3 thì chờ rồi chạy lại (harness đã ghi `loadavg` — `readLoadavg` `:45`).
- Relay: `node test/perf/rtt-relay.mjs --selftest` (timeout 60).
- p50 chỉ khi n ≥ 5, p95 chỉ khi n ≥ 20 (nearest-rank); n nhỏ hơn → in từng mẫu, không in phân vị.

## Không

Không `--public`; không socket tới `gate.phuongnb.io.vn` ngoài GET `/healthz` ở mục 1; không `pkill`/`killall`; không
đụng ttyd 7681, bridge 7474, operator, herdr của người dùng; không `systemctl`; không đọc `~/.config/herdgate`;
không ghi vào repo ngoài `herdview/test/perf/**`. Fixture, Firefox, relay đóng trong `finally`.

## Báo cáo (reply)

Dòng đầu `FINDINGS` (hoặc `CANDIDATE` nếu thấy lỗi sản phẩm kèm số, hoặc `BLOCKED`). Việc đã làm `file:dòng` trên cây
cuối; **[Đ]** = đo, **[T]** = suy; bảng số: RTT thật (p50/p95 từng loại), G theo từng X (echo p50/p95, burst đúng/lượt,
đầu→cuối, đóng socket), H sparse theo nhịp, H paste (ms, đúng/sai, bracketed có/không); đối chiếu từng ngân sách
(đạt/lệch bao nhiêu); giờ bắt đầu/kết thúc, loadavg; file raw.json/summary.md ở `/tmp/o83e/`; lệch brief + lý do;
**chưa đo** gì (ví dụ: Gate thật qua Cloudflare có xác thực, Chrome/Safari, upload chậm). Cha đo lại trước khi nhận.
