# Terminal perf harness v2: **T** ttyd (chuẩn) vs **H** Herdview hc attach vs **V** pane TUI mirror vs **G** cùng pane đó qua Gate loopback.

## Chạy

```sh
cd herdview
npm run build -- --outDir /tmp/hv-perf.x/build --bypass-lock --emptyOutDir
# driver trong repo (O8-3a): fixture riêng + workspace seed + harness; đóng fixture trong finally
node test/perf/perf-driver.mjs /tmp/hv-perf.x/build --only h,v,g --phases burst --out /tmp/hv-perf.x/burst
node test/perf/perf-driver.mjs /tmp/hv-perf.x/build --only h --phases echo,throughput,cpu --out /tmp/hv-perf.x/h
node test/perf/perf-driver.mjs /tmp/hv-perf.x/build --only g --phases echo,throughput --out /tmp/hv-perf.x/g
# O8-3e: RTT thật tới Gate, relay RTT, G qua relay, H nhịp thưa + dán
node test/perf/gate-rtt.mjs --n 30 --gap-ms 500 --out /tmp/hv-perf.x/rtt.json   # chỉ GET /healthz
node test/perf/rtt-relay.mjs --selftest --ms 40                                  # 20 vòng ≈ 2×40 ± 10 ms
node test/perf/perf-driver.mjs /tmp/hv-perf.x/build --only g --phases echo,burst --samples 30 --relay-ms 81 --rtt-profile /tmp/hv-perf.x/rtt.json --out /tmp/hv-perf.x/g-81
node test/perf/perf-driver.mjs /tmp/hv-perf.x/build --only h --phases echo,sparse,paste --samples 30 --out /tmp/hv-perf.x/h-cadence
# chạy thẳng harness khi đã có fixture /tmp/hv-real.* (Herdr `hv-e2e` + hc của verify.mjs --real):
node test/perf/terminal-perf.mjs /tmp/hv-perf.x/build /tmp/hv-real.mKeVB5   # T+H+V, 3 vòng, 30 mẫu/vòng
# tuỳ chọn: --out <dir> · --only t,h,v,g · --samples N · --phases echo,throughput,cpu,burst,sparse,paste · --public
#           --relay-ms <x> (G) · --rtt-profile <file.json> (gate-rtt.mjs)
```
- Kết quả: `<dir>/raw.json` (mẫu thô) + `summary.md` (bảng chính, chặng, sentinel/byte, burst, bảng trước/sau);
  đường dẫn ghi vào `/tmp/hv-perf-last-path`. `meta.loadavg` trong raw.json là `/proc/loadavg` lúc bắt đầu và
  ngay trước từng đối tượng; `meta.driver` là sự kiện của driver (fixture, workspace seed, exit của harness).
  Phân vị nearest-rank với cổng mẫu: **p50 chỉ khi n ≥ 5, p95 chỉ khi n ≥ 20** — n nhỏ hơn in từng mẫu
  (`msText`); từ O8-3e (trước đó `stats` lấy rank `floor(0,5n)` nên p50 cũ có thể lệch một hạng).
  `node test/perf/terminal-perf.mjs --resummarize <dir>` dựng lại `summary.md` từ `raw.json` bằng luật hiện hành.
- **Mã thoát của harness và driver**: `0` = mọi đối tượng được yêu cầu đều có số; `1` = lỗi khởi tạo (như cũ);
  `2` = một đối tượng được yêu cầu bị `skipped` ở **cả** vòng — `summary.md` có dòng `KHÔNG CÓ SỐ (exit 2)`
  cho từng đối tượng như vậy (trước O8-3a H bỏ 3 vòng mà harness vẫn exit 0); `3` = watchdog 10 phút.
  Burst đã gửi nhưng không đủ (`incomplete`) vẫn là số: nó nằm ở cột đúng/lượt, không làm exit khác 0.
- Cần fixture `/tmp/hv-real.*` (Herdr `hv-e2e` + hc fixture) — driver dựng giúp. Harness tái dùng hc đang
  chạy (để nguyên), tự dựng + dừng đúng PID mình sinh nếu hc đang dừng. Bridge chạy trong tiến trình harness,
  import `adapter/` từ source; fixture Gate của G import `src/cloud/gateway.ts` + `src/agent/` từ source
  nữa (sửa các file đó có hiệu lực ngay cho G; `--outDir` chỉ cho frontend).
  `--public` như v1: T bỏ qua nếu Cloudflare Access (không đăng nhập); H/V cần mật khẩu từ biến
  môi trường `HERDVIEW_PERF_PASSWORD_FILE` (file; không in, không ghi mật khẩu).

## Định nghĩa phép đo

- **phím→echo — mốc chặng, mỗi mẫu**: `t0` = dispatch InputEvent vào `textarea.xterm-helper-textarea`
  (ký tự không có sẵn trong DOM/pane.read); `t1` (onWriteParsed) **không đo được** — app không export
  terminal xterm; `t2` = ký tự xuất hiện trong `.xterm-rows` (MutationObserver, `performance.now()`
  trong trang); `t3` = `requestAnimationFrame` ngay sau `t2`. V thêm `t_read` = ký tự xuất hiện trong
  `pane.read` (client riêng, poll 20 ms, đồng hồ trang; lượng tử hoá 20 ms + RTT nên `t2−t_read` có
  thể âm) và `t_scroll` nếu nhận `pane.scroll_changed` của đúng pane (mẫu 1 ký tự hiếm khi xuống
  dòng). Backspace dọn màn sau mỗi mẫu. Báo median: `t_read−t0`, `t2−t_read`, `t3−t2` (T/H: `t2−t0`,
  `t3−t2`).
- **thông lượng — sentinel + byte**: gõ `seq 1 20000; echo SENTINEL_<nonce>`; mốc chính = dòng
  sentinel hiện trong DOM (so khớp nguyên dòng nên dòng lệnh được echo không đếm nhầm); V thêm mốc
  sentinel trong `pane.read`. "Yên tĩnh 300 ms" (không mutation trong `.xterm-rows`, fallback text
  không đổi khi V repaint định kỳ; V thêm pane.read không đổi) giữ làm phụ. Byte: `contentBytes` =
  payload tính được (Σ(len dòng seq)+1 + dòng sentinel — mọi đối tượng nhận giống nhau); H đo thêm
  `dataBytes` (byte PTY thật đến trang: đếm frame `attach.data` bridge gửi trong tiến trình
  harness), `wireBytes`, số frame. byte/s = contentBytes / sentinelMs. Scrollback: T/H nhảy wheel
  lên đỉnh buffer đọc dòng `seq` nhỏ nhất (ký hiệu ~); V lấy offset cuộn của pane theo Herdr.
- **CPU server %**: `/proc/<pid>/stat` (utime+stime) trước/sau cửa sổ 10 s chạy `yes | head -c
  2000000` (lặp lại khi màn đã yên); % một nhân (100 tick/s = 100%). PID: ttyd từ `ss -ltnp` (root
  → bỏ qua, ghi lý do), hc fixture, herdr fixture (quét `/proc` chỉ đọc), bridge (chính harness);
  với G thì "gate" = chính tiến trình harness (gateway + agent + core của fixture đều trong đó).
- **longtask ms**: tổng entry `longtask` (PerformanceObserver) trong trang trong 10 s đó.
- **burst — đúng thứ tự + đầu→cuối** (`--phases burst`, SDD §4 "600/600 đúng thứ tự, không lặp, 10 lượt"):
  xoá màn bằng `clear`, **cổng màn sạch = đúng một hàng bằng đúng dòng prompt đọc trước khi gõ `clear`**
  (`clearToPrompt`) — dưới RTT, echo của `clear` về trước lúc lệnh chạy ~2X nên chỉ đếm "một hàng"
  nhận nhầm `host:~$ clear` làm mốc (O8-3e: 1/10 lượt ở X=100 đọc sai vì vậy trước khi sửa cổng); rồi gửi **600 ký tự chữ+số (không Enter) liền tay trong
  một task của trang** — mỗi ký tự một `InputEvent insertText`, không chờ echo. (1) *đúng thứ tự*: dòng trên
  màn tính từ sau mốc (hàng đầy nối tiếp hàng sau, cắt khoảng trắng cuối mỗi hàng) phải **bằng đúng** chuỗi
  đã gửi; V/G so thêm trong `pane.read` (hàng đã nối). Ghi `đúng/lượt gửi`, `600/600` khi mọi lượt đúng;
  lượt sai ghi tiền tố chung và chuỗi nhận được. (2) *ms đầu→cuối*: từ lúc ký tự đầu rời trang (`t0`)
  đến khi cả chuỗi hiện trên màn (dấu của MutationObserver trong trang, cùng đồng hồ với `t0`); V/G thêm
  mốc `pane.read` (poll 20 ms). **10 lượt/đối tượng** chia 4+3+3 theo ba vòng. Dọn bằng **một** Ctrl+U
  (keydown tổng hợp qua xterm) rồi chờ chuỗi biến mất và màn yên; V/G kiểm `pane.read` không còn dấu vết.
  Mọi sự kiện kết nối trong lúc burst (bridge đóng socket thiết bị, mã+lý do+ms sau ký tự đầu, thời điểm
  nối lại) được ghi vào burst đó làm bằng chứng — xem `socketCloses`, `rateLimited`, `reconnectMs` trong raw.json.

## Terminal hc (H) — tạo và tự đóng

Mỗi vòng tạo terminal hc từ UI qua hộp New… duy nhất (`src/components/NewTerminalDialog.tsx`):
`dialog[open][data-testid="hv-new-dialog"]` (:253) → radio "Terminal" của Segmented `hv-new-kind` (:272)
→ điền trường nhãn "Label" (:340) → nút "Create Terminal" (:264, `create.submit` = "Create {kind}").
**Mốc sẵn sàng gắn với terminal vừa tạo theo tên**: header của pane (`.hv-pane-header`, breadcrumb
`crumbs` của `TerminalPane.tsx:202–207` vẽ ở `:333–335`) chứa đúng tên đã điền **và** xterm trong pane đó
đã có chữ — byte đầu của shell chỉ tới qua attach stream (`XtermView.tsx:118–130`), nên terminal đang
tên trên màn là terminal sống. Ghi `name` + `address` (`hc ls --json`) vào raw.json; cuối vòng **đóng đúng
terminal mình vừa tạo** (`hc kill` = method `terminal.kill` app gọi ở `src/lib/client/session.ts`, rồi
`hc rm`); cuối chạy so inventory live trước/sau — phải bằng nhau. Không bao giờ đụng terminal không phải
mình tạo.

## RTT thật tới Gate + relay RTT (O8-3e)

- **`gate-rtt.mjs`** — RTT thật tới Gate đang chạy, không xác thực: 30 × `curl GET https://gate.phuongnb.io.vn/healthz`
  (mỗi lệnh `timeout 20`, cách 0,5 s). `time_connect` = TCP tới edge Cloudflare, `time_appconnect` = +TLS,
  **`gateRtt = time_starttransfer − time_pretransfer`** = request → byte đầu (edge → tunnel → Gate → về).
  Không mở socket thiết bị, không token, không `/v1/*`. Xuất JSON (`--out`) nạp vào harness bằng
  `--rtt-profile` (thành `profile.rtt` của raw.json). p50 chỉ khi n ≥ 5, p95 chỉ khi n ≥ 20 (nearest-rank).
- **`rtt-relay.mjs`** — TCP relay userland `127.0.0.1:<0> → <target>`: **mỗi hướng** giữ chunk X ms rồi ghi
  (gom chunk đến trong cửa sổ thành một lần ghi, `noDelay`), tùy chọn token bucket `--kbps`. Một vòng
  qua relay ≈ 2X — cách duy nhất thêm "mạng" không cần root (không `tc`/netem). `--selftest`: 20 vòng
  phải ≈ 2X ± 10 ms, có `--kbps` thì kèm kiểm băng thông. Chạy độc lập (`--target host:port`) hoặc
  được harness import. `HV_PERF_RELAY_LOG=1` ghi mỗi lần ghi của relay ra stderr (JSON từng dòng —
  đếm số lần băng qua WS của một phím).
- **G qua relay (`--relay-ms <x>`)**: relay đứng trước `cloud.base` — trang (HTTP) và WS thiết bị
  (upgrade) đều qua relay; chân host→gate vẫn loopback. Budget §4 "Phím qua Gate" đối chiếu ở
  `summary.md`: p95 phím→echo ≤ 2X + 80 ms và 600/600 × 10 lượt. **Đo được [Đ] (X=40):** một phím của G
  băng WS **4 lần một chiều** (input → sự kiện pane → `pane.read` poll → poll reply — view native vẽ
  từ poll, hành vi `current200` của TuiTerminalView), cộng 25 ms flush của hàng đợi nhập → echo ≈
  4X + 10…90 ms (X=0: p50 37 ≈ không relay; X=81: p50 333; X=126: p50 544). Nghĩa là ~2 RTT mỗi phím,
  gấp đôi mô hình "RTT + 80" của ngân sách — số liệu trong summary, quyết định thuộc sản phẩm.
  Lượt burst 600 ký tự chỉ cần 1 vòng (một frame vào, một frame vẽ) nên đầu→cuối ≈ 2X + ~200 ms.

## Định nghĩa phép đo (tiếp: nhịp thưa + dán)

- **nhịp thưa — pha `sparse` (O8-3e)**: phím theo nhịp thay vì dồn dập — 60 phím cách 400 ms, rồi 20
  phím cách 1 500 ms, rồi 1 phím sau 10 s im (mỗi vòng, 3 vòng). Mỗi mẫu là cặp mốc như pha echo
  (`t0` phát InputEvent → `t2` ký tự trên màn, `t3` khung sau), ký tự hiếm + Backspace dọn sau mỗi
  phím; nhịp giữ theo mốc tuyệt đối trên đồng hồ trang nên echo chậm không xê dịch lịch. Báo p50/p95
  theo nhịp (n ≥ 20 mỗi nhịp qua 3 vòng), "phím đầu sau im" in từng mẫu (n=3), so với pha echo dày.
- **dán — pha `paste` (O8-3e)**: `window.__hv.paste(text)` phát **một** `ClipboardEvent` vào textarea
  của xterm với 2 000 ký tự / 5 dòng (không Enter, ký tự ngẫu nhiên); Firefox 152 bỏ `clipboardData`
  trong init dict của ClipboardEvent (đã dò: thay bằng DataTransfer rỗng) nên payload gắn bằng
  `Object.defineProperty` trên sự kiện — xterm tự bọc bracketed paste khi ứng dụng bật `?2004`. Đo ms
  từ lúc phát sự kiện tới cả chuỗi hiện trên màn (MutationObserver trong trang); kiểm đúng (nối dòng
  sau prompt như burst) và không lặp; dọn bằng **một** Ctrl+U như burst. `bracketedPaste` mỗi vòng ghi
  shell của fixture có bật bracketed paste không (quét `\e[?2004h` trong byte `attach.data` tới trang,
  kèm đuôi cuộn 32 byte vì dấu hiệu có thể cắt giữa chunk; đo, không sửa fixture). 10 lượt/vòng.

## Đối tượng G — pane herdr thật qua Gate loopback (`--only g`)

Trình duyệt pair với **Gate loopback của fixture** `test/fixtures/cloud-local.ts` — gateway thật + agent
chạy trong tiến trình harness, `startHost(true, core, "Perf")` với `core = buildCore({hcSocketPath,
tuiSocketPath})` của fixture nên frame thiết bị đi thẳng vào `core.handle` → pane herdr thật. Các bước pair
như `test/ui/cloud-firefox.mjs:23–45`: trang `cloud.base + "/?offline"` (gateway phục vụ chính build) →
"Connect" → radio "Cloud Gate" → ô "Cloud Gate" = `cloud.endpoint` → owner token (chỉ vào ô mật khẩu,
không in, không ghi) → "Load hosts to pair" → phòng "Perf" → Pairing access **`act`** → "Pair device" →
"Adapter ready. Refreshing host state." → "Close". Đo như V: keyEcho + burst + throughput (`pane.read`,
sentinel). Fixture Gate mở ngay trước đối tượng G và đóng ngay sau nó (lẫn trong `finally`); **không**
có đường nào tới Gate thật (`gate.phuongnb.io.vn`) hay operator — không truyền `--public` cho lần chạy G.

## Bảng trước/sau

`summary.md` kèm bảng v1→v2 (p50/p95/max echo, yên tĩnh, CPU) với baseline v1 ghi cứng trong harness
(nguồn `/tmp/hv-perf.sNkhsj`, trước sửa `Pump.push` — sửa của controller trong `adapter/core.ts`,
harness chỉ đo). Phép đo không thực hiện được ghi `"skipped": "<lý do>"` — không bịa số.

## An toàn

Không `pkill`/`killall`/kill theo tên hay PID biến; chỉ dừng đúng PID hc mình sinh và đúng terminal
hc mình tạo. Không đụng ttyd 7681, bridge 7474, operator, herdr của người dùng; Firefox, bridge,
subscription, hc đều đóng trong `finally`. Watchdog 10 phút (exit 3); mọi chờ đều có timeout.

## Driver `test/perf/perf-driver.mjs`

`node test/perf/perf-driver.mjs <build-dir> [--out <dir>] [--only h,v,g] [--phases …] [--samples N]` —
dựng fixture riêng bằng `fixtureUp` của `scripts/verify.mjs` (Herdr `hv-e2e` + hc dưới `/tmp/hv-real.*`, chỉ
có PID mình sở hữu mới bị tín hiệu), seed một workspace `perf` để V/G có pane, chạy harness là tiến trình
con (mọi cờ khác chuyển thẳng), ghi `meta.driver` vào `raw.json`, rồi `fx.stop()` trong `finally`; exit
của driver = exit của harness. Bin qua `resolveFixtureBin` (`HV_HERDR_BIN`/`HV_HC_BIN`, mặc định PATH
`herdr`/`herdr-core`); harness nhận `HV_HC_BIN` để `hc ls|kill|rm` dùng đúng binary của fixture.

## Herdr TUI: `pane.scroll_changed` và nhịp đọc snapshot

```sh
cd herdview
out=$(mktemp -d /tmp/hv-scroll-results.XXXXXX)
timeout -k 10s 230s node test/perf/tui-scroll-invalidation.mjs /tmp/hv-real.mKeVB5 "$out/raw.json"
```

- Chỉ dùng Herdr fixture `hv-e2e`: tạo một tab không lấy focus, đóng đúng tab đó và so tập ID workspace/tab/pane trước–sau. Không đụng hc, ttyd hay public operator.
- Mốc đầu ngay trước `writeSync` vào PTY, theo đồng hồ monotonic cùng máy. Mốc cuối là `pane.read` đầu tiên chứa token. Đây là **độ trễ thấy snapshot**, không phải gõ phím→DOM/paint; đọc thẳng socket, không qua bridge/browser, không có poll quan sát thứ hai.
- So `poll200` (chỉ poll), `current200` (hành vi hiện tại khi focus: event gọi `invalidate` + poll 200 ms), `hint200` (gộp hint với khoảng cách tối thiểu 100 ms từ lần bắt đầu đọc gần nhất), `hint700` (cùng cách gộp + poll dự phòng 700 ms). Khoảng cách của hint không giới hạn số RPC toàn phiên. Bốn vòng đổi thứ tự, ba mẫu mỗi loại mỗi vòng. Đo thêm số RPC khi yên và khi ghi một dòng mỗi ~20 ms. Cuối test ngắt subscription và kiểm poll dự phòng vẫn thấy cập nhật tại chỗ.
- Kết quả, quyết định và giới hạn: [spec Ovis learning §5.2, §9](../../../docs/specs/2026-11-30-herdview-ovis-learning-sdd.md).
