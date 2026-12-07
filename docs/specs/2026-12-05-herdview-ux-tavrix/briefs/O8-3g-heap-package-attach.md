# O8-3g — Dọn hai lane đo: heap trên runtime đã đóng gói, render gắn vào Chrome có GPU của chủ repo

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ commit của brief này (cây sạch).
Chỉ đụng `herdview/test/perf/**` (+ `README.md` ở đó). Đọc `test/perf/README.md`, bài học C40/C41 trong `docs/DEV-LOOP.md`,
mục A2/A3 của bảng "Quyết định chủ repo 07/12 22:50" ở `docs/specs/2026-12-05-herdview-ux-tavrix/O8-plan.md`.

## Bối cảnh [Đ]

- **A2**: lane `heap.mjs` (mục (v) "server's idle PSS") đo bridge chạy **mã TS qua strip-types** của cây làm việc + fixture
  → PSS 60,5–71 MiB, lệch ngân sách ≤ 60. Cha đo tay **bản đóng gói** 0.16.11 (tgz npm + `npm install --omit=dev --ignore-scripts`,
  11 gói, HOME tạm): rảnh 23,4 MiB, 1 client 35,0 MiB → **đạt**. Lane hiện tại đo sai đơn vị (C37: xét mỗi thay đổi trên đúng
  đơn vị nó thay đổi). Cần: `heap.mjs` (ít nhất mục PSS của server) chạy trên **gói đã cài từ tgz** thay vì cây TS.
- **A3**: lane `render.mjs` chạy `chrome.mjs` headless=new → GL phần mềm (SwiftShader) → cột GPU vô nghĩa, renderer rảnh
  6,3–7,5 % không kết luận được. Máy này không có desktop GPU (seat `:0` là lightdm). Chủ repo có máy có GPU → cần lane
  **gắn vào Chrome đang mở** của người đó (`--remote-debugging-port`) thay vì tự khởi Chrome.

## Việc (một lượt một việc; viết file trước rồi kiểm; cuối mỗi bước một dòng `STATUS`)

1. **`heap.mjs --package <tgz>`** (tuỳ chọn mới; mặc định giữ nguyên lane cũ để so sánh): giải nén + cài gói vào
   `mkdtemp` ngoài repo (`npm install --ignore-scripts --omit=dev --no-audit --no-fund <tgz>`), khởi bridge **từ gói đã cài**
   (entry đóng gói của `herdgate view`/bridge — tìm trong `package.json` của gói và `src/host/view.mjs`; nếu gói không có
   bridge chạy được không cần Herdr thì ghi rõ và dừng), fixture Herdr như cũ, đo lại mục (i), (iii), (v). Trong `raw.json`
   ghi `package: { tgz, sha256, installedCount, entry }` và `profile.unit = "packaged" | "source"`; `gates.mjs`: ngân sách
   PSS ≤ 60 chỉ áp cho `unit = "packaged"` (source chỉ tham khảo, ghi "không kết luận"). Tự chặn (C40): thiếu tgz, tgz sha
   không khớp `SHA256SUMS` bên cạnh (nếu có), entry không chạy → `refused` + lý do, không in số. Tgz để thử:
   `/tmp/hv-rel-0.16.11/out/bom0792-herdgate-0.16.11.tgz` (+ `SHA256SUMS` cùng thư mục).
2. **`render.mjs --attach <port|endpoint>`**: không khởi Chrome mới; nối CDP tới endpoint có sẵn (mở trang mới trên browser
   đó, đóng trang khi xong, **không** đóng browser), ghi `profile.browser.flags = "attached"`, lấy `gl` qua
   `chrome://gpu`/`SystemInfo.getInfo` (ghi `gl.renderer` thật nếu đọc được), cột GPU chỉ tính khi `gl` không phải
   SwiftShader. Khi attach: vẫn mở trang từ `serve-build.mjs` (loopback) — ghi rõ trong README rằng Chrome đó phải chạy
   với `--remote-debugging-port` do **chủ repo** bật (không có script nào trong repo bật giúp). Không đo được trên máy này
   → viết `--attach` + test tự chặn (attach tới endpoint chết → `refused`), và **không** chạy phép đo GPU ở đây.
3. README của `test/perf/`: hai đoạn ngắn (cách chạy, đọc gì, không kết luận gì).
4. Chạy thật: (1) `heap.mjs <build> --package <tgz>` trên build ở `/tmp` (build bằng `perf-driver`/README), env sạch, ghi
   p50 của PSS server idle so với lane cũ; (2) `render.mjs --attach 127.0.0.1:1` → `refused` (chứng minh tự chặn); (3)
   `gate-mutants.mjs <build>` vẫn 27/27 nếu có đụng `gates.mjs` (nếu không đụng thì nói).

## Bằng chứng trong reply (FINDINGS)

`file:dòng` mỗi mục; số đo trước/sau của PSS (packaged vs source) [Đ]; lệnh đầy đủ; **chưa đo** nói thẳng (GPU thật: không
đo được trên máy này). Một dòng `CANDIDATE commit <file>…` cuối.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree; không build vào `herdview/dist`; không sửa `herdview/src/**`,
`herdview/server/**`, `herdview/scripts/**`, `herdview/adapter/**`, `plugin/**`, `bin/**`, `src/**`; không `systemctl`;
không đụng Gate đang chạy, `~/.local/share/herdview-operator/**`; thư mục tạm ngoài repo; đóng mọi tiến trình/fixtures
trong `finally` (C27/C30: chỉ tin khi có file log). Mọi lệnh bash có `timeout`; env sạch:
`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb
timeout <N> <lệnh>`; harness thêm `HV_HERDR_BIN=/home/bom/.local/bin/herdr HV_HC_BIN=/home/bom/.local/bin/herdr-core`.
Một lane/perf một lúc. Một lượt một việc; nếu lượt sắp hết chỗ, để lại `STATUS` cuối lượt: đã xong gì, đang làm gì,
lệnh kế tiếp. Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất đánh dấu [T].
