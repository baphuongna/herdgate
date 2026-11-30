# Terminal perf harness v2 (W-PERF): **T** ttyd (chuẩn) vs **H** Herdview hc attach vs **V** pane TUI mirror.

## Chạy

```sh
cd herdview
npm run build -- --outDir /tmp/hv-perf.x/build --bypass-lock --emptyOutDir
node test/perf/terminal-perf.mjs /tmp/hv-perf.x/build /tmp/hv-real.mKeVB5   # T+H+V, 3 vòng, 30 mẫu/vòng
# tuỳ chọn: --out <dir> · --only t,h,v · --samples N · --phases echo,throughput,cpu · --public
```
- Kết quả: `<dir>/raw.json` (mẫu thô) + `summary.md` (bảng chính, chặng, sentinel/byte, bảng trước/sau);
  đường dẫn ghi vào `/tmp/hv-perf-last-path`.
- Cần fixture `/tmp/hv-real.*` (Herdr `hv-e2e` + hc fixture). Harness tái dùng hc đang chạy (để
  nguyên), tự dựng + dừng đúng PID mình sinh nếu hc đang dừng. Bridge chạy trong tiến trình harness,
  import `adapter/` từ source (sửa adapter có hiệu lực ngay; `--outDir` chỉ cho frontend).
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
  → bỏ qua, ghi lý do), hc fixture, herdr fixture (quét `/proc` chỉ đọc), bridge (chính harness).
- **longtask ms**: tổng entry `longtask` (PerformanceObserver) trong trang trong 10 s đó.

## Terminal hc (H) — tạo và tự đóng

Mỗi vòng tạo terminal hc từ UI, ghi `name` + `address` (`hc ls --json`) vào raw.json; cuối vòng
**đóng đúng terminal mình vừa tạo** (`hc kill` = method `terminal.kill` app gọi ở
`src/lib/client/session.ts`, rồi `hc rm`); cuối chạy so inventory live trước/sau — phải bằng nhau.
Không bao giờ đụng terminal không phải mình tạo.

## Bảng trước/sau

`summary.md` kèm bảng v1→v2 (p50/p95/max echo, yên tĩnh, CPU) với baseline v1 ghi cứng trong harness
(nguồn `/tmp/hv-perf.sNkhsj`, trước sửa `Pump.push` — sửa của controller trong `adapter/core.ts`,
harness chỉ đo). Phép đo không thực hiện được ghi `"skipped": "<lý do>"` — không bịa số.

## An toàn

Không `pkill`/`killall`/kill theo tên hay PID biến; chỉ dừng đúng PID hc mình sinh và đúng terminal
hc mình tạo. Không đụng ttyd 7681, bridge 7474, operator, herdr của người dùng; Firefox, bridge,
subscription, hc đều đóng trong `finally`. Watchdog 10 phút; mọi chờ đều có timeout.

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
