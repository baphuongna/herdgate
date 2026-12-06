# O8-3a — harness hiệu năng: đo được H (hc attach), pha burst, đường Gate loopback, driver trong repo

Lát **chỉ sửa harness**: `herdview/test/perf/**` (+ fixture Gate nếu cần). **Không đụng sản phẩm.** Làm trên
HEAD `fe1bbd29`. Đọc trước: `docs/specs/2026-12-05-herdview-ux-tavrix/O8-plan.md` (mục "O8-3", bảng "Đường
nóng"), `herdview/test/perf/README.md`, SDD `docs/specs/2026-12-05-herdview-ux-completion-sdd.md` §4.
**Song song có một worker khác sửa Gate trong cùng checkout** (`src/cloud/**`, `src/web/**`,
`docs/specs/2026-12-06-gate-device-key/**`) — không đụng các đường đó, không `git stash|checkout --|clean|add -A`.

**[Đ]** Cha đo 06/12 18:40; **[T]** đề xuất — tự đo lại trước khi dùng.

## Đã đo [Đ]

- `herdview/test/perf/terminal-perf.mjs` (831 dòng): `ROUNDS = 3` `:25`; `parseArgs :62–80` (`--only t,h,v`;
  `--samples N` 1..200, mặc định 30; `--phases echo,throughput,cpu` `:73`); thư viện trong trang `:129–235`
  (`__hv.type`, `sendChar` `:183` = `InputEvent insertText` vào `textarea.xterm-helper-textarea` `:139`,
  `backspace`, `watchLine/waitLine`); `keyEcho :303–352` (mỗi mẫu MỘT ký tự); `throughput :355`;
  `cpuWindow :440`; `measureRound :511–572`; `main :600`.
- **H bị bỏ qua 3 vòng** từ O8-0: `:525` `document.querySelector("dialog[open] select")` → `null`
  (`TypeError: s is null`, `/tmp/o80/perf.log`), và **harness vẫn exit 0** (C27).
- Hộp New… giờ là `src/components/NewTerminalDialog.tsx` (369 dòng): `testId="hv-new-dialog"` `:253`; bốn loại
  (Space/Tab/Pane/Terminal) trên Segmented `testId="hv-new-kind"` `:272`, `role="radio"`; **không còn select chọn
  backend**; loại Terminal gọi `session.createHcTerminal` `:183`; nút chính "Create {kind}"
  (`src/lib/i18n.ts:1804`; vi "Tạo {kind}" `:3583`), nhãn loại "Terminal" (`:1808`, `:3587`); trường tên
  `TextField data-autofocus` nhãn "Label" (`:803`). Loại mặc định: `src/lib/client/new-defaults.ts:27–32`.
  Tiền lệ sống: `test/ui/terminal-real-firefox.mjs:62–70` (`textClick("Tab", 'dialog[open] [role="radio"]')` →
  đợi `aria-checked="true"` → `fill(p, 'dialog[open] input', label)` → `textClick("Create Tab")`).
- **Mốc chờ `:528` cũng cũ**: chữ "Live · interactive" đã bị gỡ khỏi `src/` ở `b79f0c1c` (03/12; 0 hit). Sau
  `terminal.run` app gọi `select("hc:<address>")` (`src/lib/client/session.ts:961–983`); pane picker
  `data-testid="hv-pane-picker"` (`src/App.tsx:601`).
- Driver O8-0 `/tmp/o80/perf-driver.mjs` (21 dòng, **không trong repo**): `fixtureUp({herdr, hc})` →
  `workspace.create` → spawn harness → `fx.stop()` trong `finally`. `fixtureUp` `herdview/scripts/verify.mjs:200–258`
  trả `{scratch, herdrSocket, baseline, pids, stop}` (chỉ Linux; chỉ kill pid sở hữu `:190–198`);
  `resolveFixtureBin` `:165–173` (`HV_HERDR_BIN`/`HV_HC_BIN` hoặc PATH).
- Gate fixture: `herdview/test/fixtures/cloud-local.ts` `localCloud(webRoot?)` `:14` = `startCloud` thật +
  `HerdGateAgent`; **`startHost(allowAct, core?, room)` `:58` nhận một `HerdviewCore` thật** (`:62–70`, frame
  đi thẳng vào `core.handle`). Trình duyệt pair: `test/ui/cloud-firefox.mjs:23–45` (trang `cloud.base + "/?offline"`
  → "Connect" → radio "Cloud Gate" → ô "Cloud Gate" = `cloud.endpoint` → "Load hosts to pair" với owner token qua
  `cloud.loadOwner` → `select` `act`/`read` `:38` → "Pair device" → "Adapter ready. Refreshing host state." `:22`).
- Máy này: 4 nhân, loadavg 1,1 (18:33).

## Việc

- **A. Tạo H lại cho đúng** (`:520–535`): mở hộp, chọn radio "Terminal", điền tên, bấm "Create terminal"; tự tìm
  **mốc sẵn sàng** của terminal hc mới (gợi ý [T] ở trên — ghi `file:dòng` mốc đó, mốc phải gắn với terminal
  vừa tạo theo tên). Chạy `--only h`: 3 vòng × 30 mẫu, `hcInventory` trước/sau bằng nhau.
- **B. Thoát trung thực**: đối tượng được yêu cầu mà cả 3 vòng `skipped` → một dòng trong `summary.md` + **exit 2**
  (0 khi còn số; 1 như cũ cho lỗi khởi động).
- **C. Pha `burst`** (`--phases echo,throughput,cpu,burst`): gửi 600 ký tự (chữ + số, không Enter) liền tay,
  không chờ; đo (1) **đúng thứ tự**: dòng trên màn (V/G thêm `pane.read`) bằng đúng chuỗi đã gửi → ghi
  `đúng/lượt`, tổng `600/600`; (2) ms từ ký tự đầu đến khi ký tự cuối hiện. **10 lượt/đối tượng.** Dọn bằng một
  lần xóa dòng (Ctrl+U) và đợi yên; không để lại gì trên pane.
- **D. Đối tượng G** (`--only g`): trình duyệt → **Gate loopback của `localCloud`** (`startHost(true, core, "Perf")`,
  `core = buildCore({hcSocketPath, tuiSocketPath})` của fixture `fixtureUp`) → pane herdr thật. Đo như V:
  keyEcho + burst + throughput (+ `pane.read`, sentinel). Pair với **`act`**.
- **E. Driver trong repo**: `herdview/test/perf/perf-driver.mjs <build-dir> [--only h,v,g] [--phases …] [--out <dir>]`
  — chuyển `/tmp/o80/perf-driver.mjs` vào, bin qua `resolveFixtureBin`, seed một workspace, chạy harness,
  `fx.stop()` trong `finally`; ghi `meta.loadavg` (`/proc/loadavg`) vào `raw.json` trước mỗi đối tượng.
- **F.** Cập nhật `test/perf/README.md`: burst, G, exit 2, driver.

**Được ghi**: `herdview/test/perf/terminal-perf.mjs`, `herdview/test/perf/perf-driver.mjs` (mới),
`herdview/test/perf/README.md`; `herdview/test/fixtures/cloud-local.ts` chỉ khi cần thêm tham số **tuỳ chọn**
(không đổi nghĩa tham số cũ).

## Không

`herdview/src/**`, `adapter/**`, `server/**`, `scripts/**`, `public/**`, `dist/**` (build ra `/tmp/o83a/build`),
`src/**`, `plugin/**`, `docs/**`, `herdview/test/ui/**`. Không commit/push/`agents install`/`systemctl`. Không đụng
herdr, hc, ttyd 7681, bridge 7474, operator, **Gate thật** (`gate.phuongnb.io.vn`), Herdr của người dùng; fixture
chỉ qua `fixtureUp` + `localCloud`, đóng trong `finally`. Không đọc `~/.config/herdgate/**`.

## Chạy (mọi lệnh có `timeout`, env sạch, một Firefox mỗi lúc; loadavg > 4 thì chờ rồi chạy lại)

```sh
cd /home/bom/source/herdgate/herdview
E="env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb"
timeout 300 $E npm run build -- --outDir /tmp/o83a/build --bypass-lock --emptyOutDir
timeout 900 $E node test/perf/perf-driver.mjs /tmp/o83a/build --only h --phases echo,throughput,cpu --out /tmp/o83a/h
timeout 900 $E node test/perf/perf-driver.mjs /tmp/o83a/build --only h,v,g --phases burst --out /tmp/o83a/burst
timeout 900 $E node test/perf/perf-driver.mjs /tmp/o83a/build --only g --phases echo,throughput --out /tmp/o83a/g
timeout 300 $E npm run typecheck
```

## Báo cáo (reply)

Dòng đầu `CANDIDATE` (hoặc `BLOCKED`/`DEPENDENCY_REQUEST` nếu A hoặc D không làm được — vẫn nộp phần còn lại).
Bảng số: H, V, G × {phím→echo p50/p95/max + n, sentinel ms, burst đúng/lượt + ms p50/p95, CPU server %, longtask};
điều kiện đo (máy, Firefox headless kết xuất phần mềm, fixture, loadavg); `file:dòng` cho mỗi mốc/selector mới;
đường dẫn `raw.json`/`summary.md` dưới `/tmp/o83a/`; **lệch so với brief nói thẳng**; không suy thay đo.

## Cha chốt

1. Không bịa số: phép đo không làm được ghi `skipped: "<lý do>"`; H bỏ 3 vòng mà exit 0 là lỗi harness (việc B).
2. p50/p95 nearest-rank, không thay p95 bằng p50; mỗi số ghi kèm n.
3. G là fixture Gate riêng trong tiến trình harness — tuyệt đối không mở kết nối tới Gate thật hay operator.
4. Đóng đúng thứ mình tạo (terminal hc, workspace seed, fixture herdr/hc, Gate fixture); inventory trước/sau.
5. Nếu G buộc phải sửa sản phẩm: dừng, báo `DEPENDENCY_REQUEST` với lý do chính xác.
6. ước lượng [T]: 90–120 phút, ~$8–12. Mở lại quyết định nếu hộp New… không tạo được hc trong fixture.
