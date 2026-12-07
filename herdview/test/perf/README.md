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

## Cổng xác thực — khi nào lane exit ≠ 0

Một con số không thể sai thì không phải phép đo. Vì vậy mỗi lane, sau khi đã ghi `raw.json` và báo cáo
(bằng chứng của lần chạy hỏng còn nguyên trên đĩa), chạy một bộ cổng và **thoát `3`** nếu bất kỳ cổng nào
trượt, in ra từng lý do. `0` = số đo dùng được; `3` = số trong file là số của một lần chạy không dùng được;
`1` = lỗi không lường trước; `124` = bị `timeout` giết.

| Cổng | Lane | Trượt khi |
|---|---|---|
| `servedBuild.matches` | heap, render | sha256 `index.html` trên đĩa ≠ tải qua HTTP ≠ server tự in — tức là build được phục vụ không phải build đưa vào |
| `cycles đủ số` | heap | ghi ít chu kỳ hơn `--cycles` yêu cầu (một mảng rỗng làm "tất cả đóng" đúng một cách vô nghĩa) |
| `cycles đóng và gỡ hết` | heap | có chu kỳ terminal không chết, hoặc pane còn mang nhãn của nó sau khi kill (đỉnh `frameStillPresent`) |
| `PSS đo đúng pid server` | heap | số PSS và `cmdline` không lấy từ cùng một pid (`serverReading.pid ≠ serverPid`), `cmdline` không chứa `serve-build.mjs`, pid đó chính là lane, hoặc PSS null |
| `pha có tải được xác nhận` | render | `loadVerified === false` ở pha `log`/`flood` — tức là không có pass nào tới pane, con số CPU là của một pane rảnh |
| `cửa sổ đo đúng thời lượng` | render | thời lượng thực của pha lệch > 15 % khỏi `--seconds` |
| `nhịp đạt ≥85% danh nghĩa` | render | `linesPerSecond` < 85 % `linesPerSecondAsked` (đo được 90 % ở log, 91 % ở flood — 85 % là sàn) |
| `pha idle không vẽ gì` | render | pha rảnh có mutation — số "rảnh" đang đo đuôi của pha trước |
| `sự kiện tới trang` | inp | có mẫu `received === 0` — họ sự kiện không tới trang, 16 ms là im lặng chứ không phải nhanh |
| `họ sự kiện đủ` | inp | một mẫu phím không thấy cả `keydown` lẫn `keyup` (đếm trên trang, không phụ thuộc ngưỡng 16 ms), một mẫu click thiếu `pointerdown`/`pointerup` — tức là lấy mẫu sai họ, như định nghĩa đầu tiên của O8-3f (chỉ `keyup`) |
| `không mẫu dưới ngưỡng` | inp | có mẫu `belowThreshold` — giá trị 16 ms là chỗ giữ chỗ, không phải số đo |
| `log tới pane` | inp | log không tới mirror đang hiển thị — số 0 mutation của rail là của fixture, không phải của app |
| `đối chứng dương` | inp | thu/mở hàng host không làm observer nhúc nhích — bộ đếm không thể chạy thì số 0 vô nghĩa |
| `cửa sổ sạch` | inp | có hàng host đổi `data-state` trong cửa sổ (hàng connecting→offline, banner, animation SVG tự vẽ lại rail) |
| `0 mutation ngoài hàng pane` | inp | có mutation ngoài hàng pane, hoặc rail chưa lắng (`settled === false`) trước khi arm |
| `đủ mẫu cho p75` | inp | `n < 4` — p75 nearest-rank với n nhỏ chỉ là max |

Trước khi arm cửa sổ rail, lane chờ mọi `.hv-x4-dot[data-state="connecting"]` lắng (≤ 30 s); nếu không
lắng thì cửa sổ đó "không kết luận" chứ không phải đạt. Trong cửa sổ, hàng nào đổi `data-state` thì verdict
là "không kết luận" và lane **đo lại cửa sổ một lần** (chờ lắng rồi lặp lại 50 nhịp); lần thứ hai vẫn đổi
thì ghi `windowAttempt: 2` và cổng `cửa sổ sạch` trượt — không có lần thứ ba, và không lấy cửa sổ sạch hơn
làm số. Cả 4 lần chạy nghiệm thu đều `windowAttempt: 1`.

Kiểm chứng các cổng (không cần browser):

```sh
node test/perf/gate-mutants.mjs /tmp/hv-perf.x/build                 # 33 mutant + 5 record lành, exit 0 = bắt hết
HV_GATE_UNIT_ONLY=1 node test/perf/gate-mutants.mjs             # chỉ 32 mutant mức hàm, không dựng fixture
```

`gate-mutants.mjs` dựng một record hỏng cho từng cổng và đòi đúng thông báo, rồi dựng bốn record lành
(heap source, heap packaged, render, inp) và đòi cổng đạt — cổng từ chối cả chạy tốt cũng là lỗi. Record
lành `source` còn là đối chứng ngược: nếu cổng dành cho `packaged` rò sang `source`, nó đỏ ngay. Ca `F1c` chạy thật `heap.mjs`
với `HV_SERVE_INSTEAD` trỏ sang một bản sao của build có `index.html` sửa một dòng (tự dựng trong tmpdir,
tự xoá), để chứng minh cổng `servedBuild` bắt được ở mức tiến trình chứ không chỉ ở mức hàm. Biến
`HV_SERVE_INSTEAD` chỉ dành cho ca này; lane nào thấy `servedBuild.matches` false là exit 3.

## Lane Chrome: INP fleet · heap/PSS · CPU renderer (O8-3f)

Đo hai hàng cuối của ngân sách §4 (INP p75 ≤ 200 ms; heap 1 pane ≤ 10 MiB, đỉnh ≤ 40 MiB, +5 MiB sau 20
lần mở/đóng, PSS server rảnh ≤ 60 MiB) và hàng tuỳ chọn CPU renderer/GPU. **Chỉ harness** — không sửa sản phẩm.

```sh
cd herdview
npm run build -- --outDir /tmp/hv-perf.x/build --emptyOutDir      # KHÔNG build vào herdview/dist
# cả ba pha, một raw.json + một summary.md:
node test/perf/perf-driver.mjs /tmp/hv-perf.x/build --only h --phases inp,heap,render \
  --fleet 4x250 --sessions 3 --samples 30 --seconds 10 --out /tmp/hv-perf.x/final-4x250
# lẻ từng pha (mỗi file tự dựng + tự dọn fixture, browser, server của nó):
node test/perf/fleet-inp.mjs /tmp/hv-perf.x/build --fleet 1x50 --out /tmp/hv-perf.x/inp-1x50
node test/perf/heap.mjs      /tmp/hv-perf.x/build --cycles 20 --out /tmp/hv-perf.x/heap
node test/perf/render.mjs    /tmp/hv-perf.x/build --seconds 10 --out /tmp/hv-perf.x/render
node test/perf/chrome.mjs --selftest                          # kiểm CDP + Event Timing trên máy này
node test/perf/gate-mutants.mjs /tmp/hv-perf.x/build                # chứng minh cổng bắt được mutant
# O8-3g: PSS trên runtime ĐÃ ĐÓNG GÓI (đơn vị của ngân sách) và CPU renderer trên Chrome của chủ repo
node test/perf/heap.mjs --package /tmp/hv-rel-0.16.11/out/bom0792-herdgate-0.16.11.tgz --out /tmp/hv-perf.x/heap-pkg
node test/perf/render.mjs /tmp/hv-perf.x/build --attach 127.0.0.1:9222 --out /tmp/hv-perf.x/render-attached
```

Lane bị `timeout` giết vẫn phải dọn Chrome của nó: `chrome.mjs` cài handler cho `SIGTERM`/`SIGINT`/`SIGHUP`
và `exit`, giết đúng pid con bằng `SIGKILL` rồi xoá profile tạm, nên không để lại Chrome mồ côi ~260 MB.

Chín file, không phụ thuộc Firefox (chỉ `node:` + `WebSocket` global của Node 22):

| File | Việc |
|---|---|
| `chrome.mjs` | khởi động Chrome headless (`--remote-debugging-port=0`, profile tạm), CDP client, `clickAt`/`press`/`type`, `gc`/`heap`/`domCounters`/`processInfo`, đóng bằng SIGTERM→SIGKILL đúng PID mình sinh; `attach()`/`probeAttach()`/`glInfo()` cho `--attach` |
| `fleet-inp.mjs` | fleet tổng hợp qua Gate loopback + `FakeBackend("tui")`, đo Event Timing cho 4 tương tác, kiểm rail không vẽ lại |
| `heap.mjs` | fixture Herdr `hv-e2e` + hc thật, heap/peak/20 chu kỳ/PSS qua `/proc/<pid>/smaps_rollup`; `--package <tgz>` đo trên bản đóng gói (unit `packaged`) thay vì cây TS |
| `render.mjs` | terminal TUI mirror (`--target hc` để đo pane hc), CPU luỹ kế renderer/GPU từ `SystemInfo.getProcessInfo`; `--attach <endpoint>` đo trên Chrome có sẵn của chủ repo và chỉ tính cột GPU khi GL không phải phần mềm |
| `serve-build.mjs` | bridge của sản phẩm phục vụ `<build-dir>` ở pid riêng (vì `server/main.ts` luôn phục vụ `herdview/dist`), in `listening on`, thư mục và sha256 `index.html` |
| `gates.mjs` | `gate()`/`finish()` — mọi cổng xác thực của cả bốn lane, exit `3` khi một cổng trượt; `pssBudget()` là chỗ duy nhất quyết định ngân sách ≤ 60 MiB áp cho unit nào |
| `packaged.mjs` | `heap.mjs --package`: cài tarball vào prefix ngoài repo (`mkdtemp`), đọc `installedCount` từ lockfile npm, tìm entry `bin.herdgate` + `dist/view-runtime`, khởi `herdgate view --foreground --port 0`, và `Refusal` khi bất kỳ bước nào không đứng được |
| `refusal.mjs` | `Refusal`/`REFUSED_EXIT`: lane tự chặn (C40) — lý do có mã, exit 3, **không số**; dùng bởi `heap.mjs --package` và `render.mjs --attach` |
| `gate-mutants.mjs` | chứng minh các cổng thật sự bắt được: 33 mutant (32 ở mức hàm + 1 ở mức tiến trình) + 5 record lành, mỗi mutant một thông báo |

**Định nghĩa mẫu INP.** Một mẫu = **duration LỚN NHẤT** trong các entry `PerformanceEventTiming` **cùng
`interactionId`** của gesture vừa gửi — không phải một entry được chọn theo tên. Một phím sinh
`keydown/keypress/beforeinput/input/keyup` với cùng `interactionId`; chi phí thật (input handler + vẽ lại
1 000 hàng) nằm ở `keydown`/`input`, còn `keyup` là entry rẻ nhất của cùng gesture. Đo trên 4×250:
`keyup` p75 40–48 ms nhưng mẫu-max p75 72 ms, và cột "entry mang max" ghi `keydown×90` — lấy `keyup`
làm mẫu sẽ báo thấp hơn thực tế gần một nửa. Một cú click tương tự: `pointerdown/pointerup/click`.

`PerformanceObserver({ type: "event", durationThreshold: 16, buffered: false })`; entry giữ `name`,
`duration`, `startTime`, `interactionId`. `interactionId === 0` là "không phải tương tác" và không bao
giờ được gộp. Mẫu chờ **entry cuối của họ sự kiện** (`keyup` cho phím, `click` cho click) **rồi** một
khoảng lặng 120 ms — đọc ngay khi entry đầu tiên tới sẽ chẻ một gesture thành hai mẫu (pointerdown một
mẫu, pointerup/click mẫu sau), biểu hiện là các mẫu xen kẽ nhanh/chậm trên cùng một tương tác. Mẫu ghi
`entries` (số `interactionId` trong cửa sổ) và `slowest` (entry mang max), để con số đọc được cùng entry
đã sinh ra nó. `duration` là `processingEnd - startTime`, không trừ idle. Mẫu **dưới ngưỡng** (không có
entry, hoặc `duration < 16`) vẫn được đếm và ghi `16` kèm cột "dưới ngưỡng" — không lặng lẽ bỏ; `received`
là số sự kiện trong họ mà trang thật sự nhận, để phân biệt "nhanh" với "không có gì xảy ra". Bảng phụ
"Mẫu cũ (một entry)" in lại cách đọc cũ (`keyup`/`click` đơn lẻ) từ **cùng** bộ mẫu, để so mà không phải
chạy lại mã cũ. Phân vị nearest-rank; p50 cần n ≥ 5, p95 cần n ≥ 20. Longtask
(`PerformanceObserver({ type: "longtask" })`) tách riêng khỏi cửa sổ tương tác và được báo là
`mountLongtaskMs` — thời gian dựng 1004 hàng không được tính là chi phí một cú click.

**Chuyển view là hai tương tác, không phải một.** Workbench → Machines mount giao diện fleet; Machines →
Workbench mount lại workbench. Gộp chúng thành một ô sẽ báo trung bình của hai thứ khác nhau (đo được
p75 128 ms một chiều và 600 ms chiều kia trên 4×250), nên `summary.md` in **một dòng mỗi chiều** và mỗi
mẫu mang `to`.

**Fleet dựng thế nào.** Mỗi host là một `FakeBackend("tui")` trả `session.snapshot` / `pane.read` /
`terminal.list`; ghép thiết bị qua websocket Gate loopback bằng token owner của fixture
(`deviceSecret` không in, không trả về), rồi seed `herdview.cloud.device.v1:…` vào localStorage trước khi
boot `/` (không dùng `?offline` — cờ đó tắt luôn cửa cloud và rail rỗng).

**Rail không vẽ lại.** `MutationObserver` trên `.hv-pane .xterm-rows` của pane được chọn + trên rail:
trong 10 s, một host đẩy 5 sự kiện `pane.read` đổi nội dung mỗi giây. Điều kiện đạt: mutation **ra ngoài**
ô thời gian của chính pane đó = 0, mutation **trong** pane > 0 (`logReachedPane`), và có **đối chứng dương**
(thu/mở hàng host phải sinh mutation) — nếu không, "0 mutation" chỉ là bằng chứng rail không có gì chạy.
Lưu ý `RAIL_TERMINAL_LIMIT = 12` (`explorer/MachineBody.tsx`): host 250 pane chỉ vẽ 12 hàng, nên phép đo
được giới hạn trong các hàng thật sự được vẽ.

**Build được phục vụ — không phải `herdview/dist`.** `server/main.ts:24` phục vụ `../dist` của **cây đang
chạy harness**, không phải `<build-dir>` truyền vào dòng lệnh. Trước O8-3f hai lane này spawn
`server/main.ts` và vì thế đo trên bản dựng cũ trong checkout — trên một cây clone không có `dist` thì
chết ngay `DOM timeout: app shell`. Hai lane giờ spawn `test/perf/serve-build.mjs <build-dir>`: cùng
`createBridge` + `buildCore` của sản phẩm, cùng biến môi trường `HERDVIEW_*` như `server/main.ts:5-22`,
chỉ khác `dist` = `<build-dir>` và `HERDVIEW_PORT` mặc định `0` (port ngẫu nhiên — lane không được đụng
cổng 7474 của operator).

Lane ghi `servedBuild` vào `raw.json` và in một dòng trong `*.md`: thư mục, sha256 `index.html` **tải qua
HTTP từ server thật sự đang chạy**, sha256 trên đĩa, và sha256 server tự in lúc khởi động — ba cái phải
khớp (`matches: true`) thì con số mới là của build đó. Đây là thứ khiến "đo nhầm build" không thể xảy ra
mà không bị nhìn thấy.

**Heap/PSS.** Heap đọc bằng `Runtime.getHeapUsage` sau `HeapProfiler.collectGarbage`; PSS của server đọc
`/proc/<pid>/smaps_rollup` của tiến trình `serve-build.mjs` **do lane này spawn** (không phải PSS của tiến
trình harness). PSS Chrome renderer/GPU lấy từ `SystemInfo.getProcessInfo` — trường là `id`, không phải
`pid`. Giá trị đó chỉ để tham khảo, không so với ngân sách.

**CPU.** Đối tượng là **pane TUI mirror** (xterm DOM renderer), vì hàng CPU của §4 được lấy trên chính
nó (`view 6,2%` … `renderer ~55%`). `--target hc` đo pane hc để tham khảo, không so ngân sách.

Hai ảnh chụp `cpuTime` luỹ kế (giây CPU) từ `SystemInfo.getProcessInfo`, chia cho độ dài cửa sổ. Vòng
`requestAnimationFrame` đếm fps chạy **sau** cửa sổ, không chạy trong cửa sổ — chính nó ép composite và
sẽ thổi phồng con số "rảnh" (đo được 6,3 → 6,8 % chỉ vì vòng đó).

Tải do lane tự đẩy và tự đếm, qua **một socket bridge** với id pipeline: mỗi pass là một lệnh
`clear; printf "%s\n" …` chứa đủ số dòng, gửi theo nhịp cố định **không chờ** kết quả RPC. Chờ từng pass
sẽ chặn nhịp ở một round trip (~80 ms) và không bao giờ đạt 20 pass/s. Nhịp **thật** in cạnh số CPU:
`linesPerSecond`, `passesPerSecond`, `sent` (đã gửi) so với `passes`/`acknowledged` (bridge đã nhận),
`linesPerSecondAsked` (định nghĩa ngân sách). Đo trên 10 s: `log` 180–181 dòng/s (yêu cầu 200),
`flood` 812–814 dòng/s (yêu cầu 900 = 45 dòng × 20 fps). Đừng đọc nhịp từ màn hình: mirror vẽ lại theo
nhịp poll (120 ms khi focus), nên `terminalMutations` chỉ là bằng chứng *có vẽ*, không phải *đủ tải*; và
đừng nhận diện "vòng lặp đã chạy xong" bằng một chuỗi trên màn hình — dòng lệnh shell echo lại chứa đúng
chuỗi đó, nên mọi dấu hiệu phải là dạng **đã bung** (`DONE-<nonce>.<số>`, không phải `$n`), hoặc tốt hơn
là không dùng dấu hiệu trên màn hình nữa.

`raw.json` của lane Chrome: `{ meta: { lane, phases, fleet, loadavgStart, loadavgEnd }, inp, heap, render }`,
mỗi mục mang `profile.browser` (tên/version/flags), `loadavg` từng phiên và `skipped`/`note` khi không đo
được; `heap`/`render` mang thêm `servedBuild` (`dir`, `announced`, `sha256OnDisk`, `sha256OverHttp`,
`sha256FromLog`, `matches`). `summary.md`: một dòng mỗi ngân sách §4, `ĐẠT`/`LỆCH +x`, kèm câu `[Đ]`/`[T]` về hồ sơ đo (C37).


## O8-3g · `heap.mjs --package`: PSS trên runtime đã đóng gói

Hàng "server rảnh PSS ≤ 60 MiB" của §4 là về **chương trình được phát hành**, không phải cây làm việc
(O8-plan A2). Lane cũ spawn `serve-build.mjs`, tức là `herdview/adapter/*.ts` + `server/bridge.ts` chạy
qua strip-types của Node — một chương trình khác, và PSS của nó (60,5–71 MiB trong các lần trước) không so
được với ngân sách. `--package <tgz>` cài đúng tarball phát hành vào một prefix ngoài repo rồi khởi bridge
bằng chính lệnh mà gói đó chạy.

```sh
cd herdview
node test/perf/heap.mjs --package /tmp/hv-rel-0.16.11/out/bom0792-herdgate-0.16.11.tgz \
  --cycles 20 --out /tmp/hv-perf.x/heap-packaged     # unit = packaged: ngân sách ≤ 60 MiB ĐƯỢC ÁP
node test/perf/heap.mjs /tmp/hv-perf.x/build --cycles 20 --out /tmp/hv-perf.x/heap-source
                                                      # unit = source: cùng phép đo, PSS chỉ tham khảo
```

- **Cài thế nào.** `mkdtemp()` dưới `/tmp` (không bao giờ trong repo), copy tgz vào, `npm install --omit=dev
  --ignore-scripts --no-audit --no-fund <tgz>` với `HOME` và `npm_config_cache` trỏ vào chính prefix đó.
  `--ignore-scripts` vì `postinstall` của gói vá ssh2 và cài Pi skills — không phần nào của việc đó nằm
  trong PSS của bridge, và một lane không chạy script của gói. Prefix bị xoá trong `finally`; một lần chạy
  bị `timeout` giết để lại `/tmp/hv-pkg-*` (nói thẳng, không phải rò rỉ mà lane chặn được).
- **Khởi bridge thế nào.** `bin/herdgate.mjs view --foreground --no-open --port 0`, `cwd` = gói đã cài,
  env = `HOME`/`XDG_*` của fixture + `HC_SOCKET`/`HERDR_SOCKET_PATH` trỏ vào fixture. Đây đúng là lệnh của
  người dùng, nên cái được đo là `dist/view-runtime/herdview/**/*.js` — runtime đã biên dịch — chứ không
  phải `.ts` của checkout. `--port 0` để lane không đụng 7474 của operator.
- **Đọc gì trong `heap.json`.** `profile.unit` = `packaged` | `source`; `profile.package` =
  `{ tgz, sha256, expectedSha256, name, version, installedCount, dependencies[], entry, compiled, installDir }`
  (sha và số gói đọc từ `node_modules/.package-lock.json` npm vừa ghi, không phải từ trí nhớ);
  `servedBuild.distFromPackage: true` và `servedBuild.matches` = ba sha256 khớp (đĩa = qua HTTP = tarball);
  `phases.idlePss.serverReading` = một lần đọc `/proc/<pid>/smaps_rollup` kèm `cmdline` của **cùng pid**.
- **Tự chặn (exit 3, không in số).** Thiếu tgz → `refused: tgz-missing`; sha không khớp dòng của nó trong
  `SHA256SUMS` bên cạnh (nếu tệp đó có) → `tgz-sha-mismatch`; `npm install` hỏng/không sinh lockfile →
  `install-failed` / `install-no-lock`; gói không có `bin.herdgate` hay `dist/view-runtime/.../bridge.js` →
  `no-bin` / `no-compiled-runtime`; gói thiếu `index.html|manifest|shell.json|sw.js|offline.html` →
  `no-view-build`; bridge không in cổng trong 40 s hoặc thoát trước đó → `entry-timeout` / `entry-exit`.
  Lý do ghi vào `heap.json` + `heap.md` của thư mục `--out`, exit `3`, **không có `pssMiB` nào trong tệp**.
  `--package` và `<build-dir>` cùng lúc là lỗi dùng (exit 2): hai câu trả lời mâu thuẫn cho "phục vụ cái gì".
- **Không kết luận gì.** `unit = source` **không** được chấm theo ≤ 60 MiB — báo cáo ghi "không kết luận"
  và cổng `pssBudget` (trong `gates.mjs`, dùng chung cho cả báo cáo lẫn cổng) trả về đúng một câu. Ngân sách
  chỉ áp cho `packaged`, và một lần `packaged` không đọc được PSS là **trượt cổng**, không phải "bỏ qua":
  số của một lane đo hụt không phải số. Số PSS là của bridge + backend trong tiến trình đó; Chrome,
  fixture Herdr và hc chạy ngoài nó và không nằm trong số.

## O8-3g · `render.mjs --attach`: cột GPU trên Chrome của chủ repo

Headless Chrome vẽ bằng SwiftShader, nên cột GPU của lane render là số của GL phần mềm; máy này không có
desktop GPU nào (seat `:0` là lightdm), nên ở đây **không đo được** hàng GPU (O8-plan A3). `--attach` đo
trên Chrome mà chủ repo đang mở.

```sh
# 1. CHỦ REPO tự bật cờ này trên Chrome của mình rồi khởi động lại nó. KHÔNG có script nào trong repo
#    bật giúp, và không nên có: đó là cổng điều khiển toàn bộ trình duyệt của người dùng.
#    (Đóng Chrome trước; cờ chỉ có hiệu lực từ lúc khởi động.)
google-chrome --remote-debugging-port=9222

# 2. Lane tự mở một trang trong browser đó, đo, rồi đóng đúng trang ấy. Không đóng browser.
cd herdview
node test/perf/render.mjs /tmp/hv-perf.x/build --attach 127.0.0.1:9222 --seconds 10 --out /tmp/hv-perf.x/render-attached
```

- **Attach làm gì.** `GET http://<endpoint>/json/version` → `webSocketDebuggerUrl` → `SystemInfo.getProcessInfo`
  (cần `cpuTime` theo từng tiến trình; browser không trả lời được thì **từ chối**, vì không có cột renderer/GPU).
  Mở target riêng qua `/json/new`, navigate vào trang do `serve-build.mjs` phục vụ trên loopback, đo ba pha
  như cũ, rồi `Page.close` **đúng target đó**. `profile.browser.flags = "attached"`, `endpoint`, và
  `profile.gl` = `{ source, renderer, vendor, software, devices[], note? }`.
- **GL đọc từ đâu.** `chrome://gpu` không đọc được qua CDP từ một target khác (nội dung nội bộ không
  scriptable). Nguồn thật: `WEBGL_debug_renderer_info` → `UNMASKED_RENDERER_WEBGL` của chính trang
  (`gl.source = "WEBGL_debug_renderer_info"`), dự phòng `SystemInfo.getInfo.gpu.devices[]`
  (`gl.source = "SystemInfo.getInfo.gpu.devices"`; Chrome 119+ thường không trả lời `getInfo`, nên thường
  chỉ có nguồn thứ nhất). `gl.renderer = null` nghĩa là **không nguồn nào trả lời** — không được đọc là "có GPU".
- **Khi nào cột GPU được tính.** Chỉ khi `gl.renderer != null` **và** `gl.software === false`. Chuỗi khớp
  `swiftshader|llvmpipe|softwarerasterizer|software` → `gl.software = true` → mọi ô GPU trong `render.md`
  ghi "GPU không kết luận" dù con số vẫn in. Cột renderer thì luôn là số đo thật (nó là CPU của tiến trình
  renderer trong browser đang chạy, không phụ thuộc GL).
- **Tự chặn (exit 3, không in số).** Endpoint chết/không phải DevTools → `refused: attach-unreachable`,
  và việc kiểm endpoint xảy ra **trước** khi dựng Herdr/hc/bridge nên một attach sai không kéo theo fixture
  nào; browser không trả lời `SystemInfo.getProcessInfo` → `refused: attach-unreachable` (không có
  per-process `cpuTime` thì không có cột nào để đo).
- **Không kết luận gì.** Lane này **không** chứng minh được gì về GPU trên máy không có GPU: chạy nó ở đây
  chỉ kiểm được đường attach và đường tự chặn. Một lần `--attach` trên máy có GPU là số của **máy đó**
  (driver, compositor, cửa sổ khác đang vẽ cùng lúc) — không so được với baseline headless 6,3–7,5 % của
  lane cũ, và không so được giữa hai máy. Ngoài ra `Emulation.setDeviceMetricsOverride` **không** được áp
  khi attach không có `width/height`: đổi cỡ tab của operator là tác dụng phụ trên browser không phải của lane.

## O8-3g · Số đo trên máy này (08/12)

```sh
# build: npm run build -- --outDir /tmp/hv-perf.o8g/build → sha256 index.html c958b36d…
# env -i PATH=…node22 HOME=/home/bom LANG=C.UTF-8 TERM=dumb, HV_HERDR_BIN/HV_HC_BIN của fixture
node test/perf/heap.mjs --package /tmp/hv-rel-0.16.11/out/bom0792-herdgate-0.16.11.tgz --out /tmp/hv-perf.o8g/heap-pkg-last
node test/perf/heap.mjs /tmp/hv-perf.o8g/build --out /tmp/hv-perf.o8g/heap-source
```

| Lane | unit | PSS server rảnh (10 s → 30 s) | Kết luận |
|---|---|---|---|
| `heap.mjs --package …0.16.11.tgz` | packaged (11 gói, sha `e4f18359…`) | **36,6–41,4 MiB** (năm lần: 39,5 / 38,4 / 39,2 / 36,6 / 41,4) | ĐẠT ≤ 60, 6/6 cổng mỗi lần |
| `heap.mjs <build>` | source (`serve-build.mjs`) | **60,9 / 68,0 MiB** (hai lần) | không kết luận, 6/6 cổng |

Heap của trang không phụ thuộc unit: 1 pane **5,8 MiB**, đỉnh **9,5–10,9 MiB**, 20 lần mở/đóng
**6,8 → 8,3–8,4 MiB (Δ 1,5)**, node 465 → 465, listener 408–410 → 408–410. Chênh **~20–31 MiB** giữa hai
unit là chênh của **runtime**, không phải của app: cùng trang, cùng fixture, cùng 20 chu kỳ, cùng máy.

`render.mjs --attach`: **không đo được GPU trên máy này** — Chrome ở đây (kể cả attach) trả
`WEBGL_debug_renderer_info` = `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)`,
tức vẫn là GL phần mềm, và `gl.software = true` nên mọi ô GPU ghi "không kết luận". Đường attach thì đã
kiểm: mở đúng một target, đóng đúng target đó, browser của "chủ repo" (do harness bật) vẫn sống sau khi
lane xong.
