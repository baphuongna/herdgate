# Herdview và ảnh qua Gate — ghi chú sau hotfix 0.15.3 (2026-12-01)

Ghi cho ai làm **A09/A10/A11** (ảnh Kitty / iTerm / Sixel + glyph trong terminal Herdview,
SDD `2026-12-01-herdview-remaining-features-sdd.md` §S2b). Không phải đặc tả mới — chỉ là
những gì đã đo và đã sửa ở tầng dưới, để không làm lại.

## Sự cố và cái đã sửa ở tầng dưới

Một ảnh ~10 MiB vẽ trên pane Herdr (Kitty graphics) làm **gate đóng socket publisher**
(`1008 rate`, journal 01/12 11:00:17) → mọi phiên remote trên host rớt, kể cả phiên
`remote-client-bridge` mà Herdr client đang xem. Nguyên nhân: gate tính mỗi frame `ssh.data`
một token trong budget 120/60 của `view` reply; publisher gửi mỗi chunk 64 KiB ngay lập tức.

Đã sửa và **release 0.15.3** (tag `v0.15.3`, spec `docs/specs/2026-12-01-ssh-stream-rate.md`):

- gate budget frame `ssh.*` **theo byte** (16 MiB/s, 64 MiB burst) và công bố budget trong
  agent `hello` (`limits.ssh`); publisher pacer theo budget đó (2 lane, giữ thứ tự từng kênh);
- device chậm hơn host: gate gửi `ssh.flow` để publisher **giữ đúng kênh đó**, trần 64 MiB thì
  đóng kênh (exit 111) thay vì phình bộ nhớ gate; các kênh khác vẫn chạy.

Hệ quả cho Herdview: **bytes của ảnh đi qua gate nguyên vẹn** (rehearsal trên binary đã deploy:
10 MiB × 1, 6 MiB × 2 — đủ, ~0.8 s, không `rate`). Phần còn lại của A09 là **render**, không
phải vận chuyển.

## Đường bytes của ảnh trong Herdview

- Chỉ surface **live attach** (`attach.open`, `adapter/core.ts` → `backend.openAttach` →
  `pump.push(bytes)`) mang bytes thô của PTY, kể cả APC Kitty (`\x1b_G…\x1b\\`). Các view đọc
  qua `pane.read`/snapshot là **văn bản** — không có bytes ảnh, A09 không áp dụng.
- xterm.js (6.0.0) hiện **bỏ qua** APC không biết → không lỗi, không ảnh. Thêm
  `@xterm/addon-image` (bản chính thức, MIT) là đủ để Kitty hiện; **0.9.0 đã được dùng ở
  `frontend/ovis`** (`@xterm/addon-image@0.9.0`, có trong registry staged của console toolchain)
  — Herdview chỉ cần thêm vào `herdview/package.json` + lock, cùng version.
- Frame qua gate vẫn ≤ 256 KiB (`MAX_FRAME_BYTES`); một ảnh 10 MiB ≈ 40+ frame, Pump của
  Herdview ghép đúng vì parser của xterm là streaming — không cần thay đổi protocol.
- Chiều gate→device **không** có rate bucket (chỉ device→gate có), nên không cần chỉnh gate
  cho Herdview; `view` reply vẫn nằm trong budget 60/s như trước.

## Cái SDD đã yêu cầu và vẫn còn nguyên

- **Đo trên máy thật trước khi bật** (dòng S2b): `addon-image` giữ ảnh đã decode trong bộ nhớ
  của tab; trên điện thoại một scrollback nhiều ảnh là tens of MB — đo trên chiếc máy thật của
  bạn (iPhone Safari + Android Chrome) với 1 ảnh, 4 ảnh, 1 ảnh 10 MiB, rồi mới quyết định mặc
  định bật/tắt và giới hạn số ảnh.
- A10 (iTerm/Sixel) đi theo A09 — cùng addon, cùng phép đo.
- A11 (glyph) độc lập, vẫn "tùy chọn".

## Việc của ai

- Gate/publisher: xong (0.15.3 trên npm; host này chạy bản hotfix tương đương, xem
  `pin.conf` của `herdgate*.service`). Không việc gì thêm cho Herdview.
- Herdview: A09 = thêm addon-image vào `herdview/package.json` + nạp vào terminal live attach
  + phép đo máy thật ở trên; sau đó cập nhật checklist/SDD.
