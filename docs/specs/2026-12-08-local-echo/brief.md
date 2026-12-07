# O12-1 — Echo cục bộ ở view TUI (lane V): đo và thiết kế trước, làm sau (vòng 1 = kiểm điểm)

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ commit của brief này (cây sạch).
Quyết định chủ repo 07/12 22:50 (bảng O8-plan, việc 4): **(c) echo cục bộ cho phím thường ở view native** — "vẽ ký tự
gõ trước, hoà khi khung Herdr tới; đo trước/sau bằng `--relay-ms 81 --rtt-profile`". **Vòng 1 chỉ đo và thiết kế, không sửa
`src/**`**; Cha duyệt thiết kế rồi mới giao vòng 2.

## Đã biết [Đ] (O8-3e, `O8-plan.md:270–287`)

Một phím ở view TUI (lane **V**, `TuiTerminalView`, và **G** = cùng pane qua Gate loopback) đi **4 lần một chiều** qua WS:
input → · sự kiện pane ← · `pane.read` → · trả lời ←, rồi mới vẽ (`session.ts` invalidate khi nhận `pane.*`,
`workbench-reads.ts:82–109` đọc lại; quy tắc server `adapter/tui-backend.ts:4–6`), cộng 25 ms gom chữ của hàng đợi nhập
(`src/lib/client/input-queue.ts`) → echo ≈ **4X + 35 ms**. Gate thật p50 161–167 ms (X ≈ 80) → p50 ≈ 330–360 ms [T].
Lane **H** (hc attach, xterm) và **T** (ttyd) là chuẩn so sánh. Harness: `test/perf/terminal-perf.mjs` (`--relay-ms`,
`--rtt-profile`), `test/perf/perf-driver.mjs`, `test/perf/README.md`; profile RTT thật `/tmp/hv-o83e-accept/rtt.json`.

## Câu hỏi vòng 1 phải trả lời (mỗi câu một mục, `file:dòng`, [Đ]/[T])

1. **Đường đi hôm nay của một phím thường** ở V: từ `keydown` (`TuiTerminalView.tsx`, `TerminalComposer.tsx`,
   `input-queue.ts`) → RPC nào (`terminal.input`? qua `attach.ts`?) → sự kiện nào về → `pane.read` params gì
   (`workbench-reads.ts:120–140`, format `ansi` hay lines) → vẽ ở đâu. Trích `file:dòng` từng bước; đo lại bằng harness
   nếu cần. Trả lời rõ: **`pane.read` có trường để biết "bản này đã xử lý phím của tôi chưa" không** (seq/revision/
   timestamp nào của Herdr 0.9.5)? Nếu không có → echo cục bộ không có mốc để "hoà" → nêu cách mosh làm (so với khung
   trước phím) và rủi ro.
2. **API Herdr 0.9.5 có đẩy khung không** (hướng (b): khung/snapshot đi cùng sự kiện pane thay, 2 lần một chiều thay vì 4):
   đọc `herdr` CLI đã cài (`/home/bom/.local/bin/herdr`, `--help`, các lệnh liệt kê API/schema nếu có), `herdview/adapter/tui-backend.ts`,
   `src/lib/protocol/hv.ts`, tài liệu API trong repo (`docs/`, `herdview/AGENTS.md`). Trả lời: có/không, trích dẫn được;
   nếu có: tên method/sự kiện, tải trọng, và thay đổi nào ở bridge + client để dùng.
3. **An toàn của echo cục bộ** (bắt buộc trong thiết kế): mật khẩu/token gõ trong terminal **không được hiện ra** dù chỉ
   một nhịp. Đề xuất luật: chỉ dự đoán khi server đã echo **liên tiếp ≥ N phím** ở đúng vị trí dự đoán (adaptive như mosh),
   dừng ngay khi một khung về không khớp, **không** dự đoán với Enter/Tab/mũi tên/Ctrl-/Alt-/phím ≥ 2 ký tự/dán/IME
   (tiếng Việt `speech.ts`, compositionend), **không** dự đoán khi con trỏ ẩn hoặc pane ở chế độ không điều khiển; ký tự
   dự đoán vẽ kiểu mờ (class CSS riêng) và xoá khi khung thật tới; trần số ký tự dự đoán; tắt được bằng pref (mặc định
   tắt cho tới khi Cha đo xong và chủ repo bật). Nêu thêm mọi trường hợp con anh thấy.
4. **Số trước** (đo, không suy): chạy `perf-driver.mjs` hoặc `terminal-perf.mjs` lane V + G với `--relay-ms 81 --rtt-profile
   /tmp/hv-o83e-accept/rtt.json`, phase `echo`, ít nhất 30 mẫu; ghi p50/p95 (kèm lệnh đầy đủ, build ở `/tmp`, **không** build
   vào `herdview/dist`). Nếu chưa chạy được trong lượt này thì nói chưa đo và nêu lệnh.
5. **Bản thiết kế vòng 2** [T]: file sẽ sửa/thêm (tối thiểu: một module thuần `src/lib/client/local-echo.ts` test được
   không cần DOM; điểm cắm trong `TuiTerminalView`/grid), test đơn vị (≥ 8, có cả "dừng sau khung không khớp", "không dự
   đoán Enter/Tab/Ctrl", "IME/dán không dự đoán", "tối đa N ký tự"), suite Firefox (`test/ui/terminal-input-firefox.mjs`
   thêm pha), phép đo trước/sau và cổng (echo p95 giảm bao nhiêu % mới đáng bật; không tăng RPC).

## Kết quả vòng 1

Một file `docs/specs/2026-12-08-local-echo/O12-1-design.md` (mới) trả lời 1–5 + một dòng `CANDIDATE` cuối. **Không sửa mã
sản phẩm, không sửa harness** (chỉ chạy). Reply tiếng Việt, ngắn, số đo [Đ].

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree; không đụng `herdview/dist`; không mở cổng mới trừ cổng tạm của harness trong
`/tmp`; không `systemctl`; không đụng Gate đang chạy, `~/.local/state/herdgate/**`. Mọi lệnh bash có `timeout`; env sạch:
`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb
timeout <N> <lệnh>`; harness thêm `HV_HERDR_BIN=/home/bom/.local/bin/herdr HV_HC_BIN=/home/bom/.local/bin/herdr-core`.
Một suite/harness một lúc. Một lượt một việc; nếu lượt sắp hết chỗ, để lại `STATUS` cuối lượt: đã xong gì, đang làm gì,
lệnh kế tiếp.
