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
- [ ] `docs/runbooks/gate-migration.md` ghi đúng đường dẫn bản đang chạy (hiện còn ghi 0.13.3) và đích push
- [ ] dọn `pin.conf.*.bak`: giữ hai bản gần nhất (cơ chế rollback 30 s ghi ở đầu `pin.conf`), xoá phần còn lại

## Comments
