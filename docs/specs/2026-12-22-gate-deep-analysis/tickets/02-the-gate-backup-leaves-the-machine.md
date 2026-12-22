# 02 — Backup của gate rời khỏi máy này (G2)

**Status:** ready-for-human
**Wave:** 1
**Blocked by:** —
**Blocks:** —

## Hôm nay, đo 2026-12-22 [Đ] (`../README.md` G2)

`herdgate-gate-backup.timer` 04:30 mỗi ngày chạy OK; `herdgate-gate-push.timer` 04:45 mỗi ngày in
`gate-push: no remote configured (skip)` — cả hai ngày. Push chỉ chạy khi có `~/.config/herdgate/backup-remote.json`
(`scripts/gate-push.mjs:22-36`; `auto` không tự ghi file này — `test/gate-push.test.ts:188`). Mọi bản nằm trên một đĩa:
`~/.local/state/herdgate/` (state.json 5 room/17 device, `ssh_host_ed25519.json`, `vapid.json`), `backup-pre-*`, và 12 file
`pin.conf.*.bak`. Mất đĩa = ghép đôi lại toàn bộ; host key đổi thì mọi client đã pin phải tin lại.

## Việc

Chủ dự án chọn **nơi chứa thứ hai** và bật push; rồi diễn tập restore **từ bản trên nơi đó**. Runbook đã chỉ VPS làm đích
(`docs/runbooks/vps-cutover.md:11`: `backup-remote.json` → `backup@vps`) nhưng chưa có gì xác nhận VPS đang ở đó — chọn
máy nào cũng được (VPS, máy khác, ổ gắn ngoài).

## Acceptance

- [ ] `~/.config/herdgate/backup-remote.json` đã ghi (`{host, port, path}`), key ssh tương ứng có sẵn; **không** dán key,
      token, mật khẩu vào ticket hay journal
- [ ] `systemctl --user start herdgate-gate-push.service` → journal không còn `no remote configured (skip)`; trên đích có
      bản mới nhất, SHA256 khớp
- [ ] lần push tự động 04:45 kế tiếp trên journal cũng thành công
- [ ] diễn tập restore **từ bản trên đích** (không phải từ `~/.local/state`): giải nén vào thư mục tạm, chạy gate trên cổng
      18833/12299 như lần diễn tập ghi ở đầu `pin.conf`, `/healthz` 200, fingerprint host key trùng bản đang chạy; xong xoá
      thư mục tạm
- [x] `docs/runbooks/gate-migration.md` ghi đúng đường dẫn bản đang chạy (hiện còn ghi 0.13.3) và đích push
- [x] dọn `pin.conf.*.bak`: giữ hai bản gần nhất (cơ chế rollback 30 s ghi ở đầu `pin.conf`), xoá phần còn lại

## Comments
- 2026-12-22 chiều — phần không cần quyết định đã làm (agent, trên máy nhà):
  - Diễn tập restore **từ bản đã mã hoá**: `pushLatest` + `decryptArchive` của chính `gate-push.mjs` (bản 0.21.0 mà
    timer chạy; tar → AES-256-GCM bằng `~/.config/herdgate/backup.key` → sha256 đối chiếu → prune), chỉ transport ssh
    được thay bằng thư mục local → `verify OK: 5 entries` → gate **0.23.2** chạy từ thư mục giải mã trên 18833/12299:
    `gate started (v0.23.2)` sau ~500 ms, `/healthz` 200 `ok` (Host sai → 421), trang chủ 200 7.921 B, host key sshd
    phục vụ `SHA256:OCMQlBohVZ/XnGDde8SiDlJcLrd3V6aQ3LbcsUuaqII` trùng bản đang chạy, state 5 room / 17 device cùng id,
    0 dòng lỗi; TERM → thoát, trả cổng; thư mục tạm xoá. Ghi vào `docs/runbooks/gate-migration.md` §2.
  - `docs/runbooks/gate-migration.md`: "Hằng số" đúng 0.23.2 (ba unit + hai script backup/push), mục "Nơi chứa thứ hai"
    với ba lệnh bật push, lệnh diễn tập **qua ssh**, quy tắc đổi ghim. `docs/runbooks/vps-cutover.md`: ghi chú thay
    `0.13.3` bằng bản hiện hành.
  - `pin.conf.*.bak`: giữ `0-21-0` và `0-23-0` ở cả ba `.d/`; 19 bản cũ **chuyển, không xoá**, tới
    `~/.local/state/herdgate/unit-backups/0.23.2-base-pin-20261222-174957/old-pin-backups/`.
  - Đo thêm: bản mới nhất 1,2 MB (`pi-receipts` 1,1 MB) — xa trần Buffer 64 MiB của gate-push; hai script backup/push
    trùng byte 0.21.0 ↔ 0.23.2 nên drop-in `zz-pinned-release.conf` trỏ 0.21.0 vô hại.
  - Bài học diễn tập: `cd … && ENV… node main.js 2>log &` cho `$!` là PID của **subshell** — SIGTERM giết nhầm subshell,
    gate diễn tập mồ côi cho tới khi tìm lại bằng `ss -ltnp` và tắt; cổng trả lại, production không bị đụng. Ghi vào
    runbook 2.3.
- **Còn lại là của chủ dự án** (chọn nơi chứa): (1) ghi `~/.config/herdgate/backup-remote.json` `{host, port, path}` +
  key ssh; (2) `systemctl --user start herdgate-gate-push.service` → journal không còn `no remote configured (skip)`,
  `gate-push.mjs check` thấy bản; (3) xác nhận `backup.key` đã nằm trong password manager (`export-key` in một lần
  24/11 theo cutover runbook — không kiểm được từ đây); (4) diễn tập từ bản **trên đích** theo runbook §1; (5) lần 04:45
  kế tiếp xanh. Có (1)–(5) thì đóng.
