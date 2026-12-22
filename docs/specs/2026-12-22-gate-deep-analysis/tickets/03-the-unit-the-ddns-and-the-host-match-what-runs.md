# 03 — Unit, DDNS và host khớp với cái đang chạy (G7)

**Status:** ready-for-human
**Wave:** 1
**Blocked by:** —
**Blocks:** —

## Hôm nay, đo 2026-12-22 [Đ] (`../README.md` G4, G7)

- Unit gốc `~/.config/systemd/user/herdgate.service` dòng 7: `ExecStart=… ~/source/herdgate/src/cloud/main.ts` (checkout,
  TypeScript). Chỉ drop-in `pin.conf` đè sang `~/apps/herdgate-gate/herdgate-cloud-0.23.2/runtime/cloud/main.js`. Đổi tên
  hay mất một file drop-in là production chạy lại working checkout. Hai publisher máy nhà cùng kiểu (runbook
  `docs/runbooks/gate-migration.md:5-7`); `bin/home-tui.mjs:116` khi cài vẫn ghi ExecStart vào checkout.
- `Environment=HERDGATE_SSH_HOST=ssh.phuongnb.io.vn` (dòng 15) → hello của mọi device quảng bá `:2299` IPv6 nhà, trong khi
  `30-ssh-loopback.conf` bind sshd vào `127.0.0.1`; `herdgate-ddns.timer` chạy 5 phút/lần chỉ để phục vụ địa chỉ đó.
- `herdgate-tunnel-ab-expire.timer`: đã bấm 25/11 19:42, không chạy, không có gì để hết hạn (`herdgate.yml` không có
  `protocol:`, tunnel chạy QUIC baseline).
- `net.core.rmem_max`/`wmem_max` = 212992; cloudflared (2026.11.2, tự ghi "outdated… 2026.12.1" ngày 17/12) cảnh báo
  "failed to sufficiently increase receive buffer size" mỗi lần khởi động.

## Việc

Việc của chủ dự án trên máy nhà; mục (d) cần root, mục (b) cần một quyết định.

- (a) Đưa bản ghim vào unit gốc: chép `ExecStart=` / `ExecStart=…0.23.2…` và `WorkingDirectory=` từ `pin.conf` vào unit gốc
  (gate và hai publisher), `daemon-reload`. Từ nay mỗi lần đổi ghim cũng sửa unit gốc; ghi quy tắc vào runbook.
- (b) Quyết định về đường SSH trực tiếp. **Khuyến nghị tắt**: `systemctl --user disable --now herdgate-ddns.timer`, bỏ
  `HERDGATE_SSH_HOST` (và cổng công cộng nếu có) khỏi unit, xoá bản ghi DNS nếu chỉ gate dùng. Phone thực tế đã đi
  `/v1/ssh/ws`. Phương án kia là mở lại đường trực tiếp: bind `::` + firewall — chỉ khi muốn bỏ tunnel.
- (c) `systemctl --user disable --now herdgate-tunnel-ab-expire.timer`; ghi vào runbook (hoặc comment trong
  `~/.cloudflared/herdgate.yml`) rằng QUIC là lựa chọn.
- (d) `/etc/sysctl.d/90-cloudflared.conf`: `net.core.rmem_max=7500000`, `net.core.wmem_max=7500000`.
- (e) Cập nhật cloudflared lên bản hiện hành (≥ 2026.12.1) theo cách nó đã được cài; giữ `--no-autoupdate`.

## Acceptance

- [ ] `systemctl --user show herdgate.service -p ExecStart` in đúng path pinned; tạm ẩn `pin.conf` + `daemon-reload` →
      ExecStart **vẫn** là bản pinned (thử xong đặt lại)
- [ ] hai publisher máy nhà như trên
- [ ] (b) đã quyết và ghi vào Comments; nếu tắt: server `hello` gửi device không còn mang `sshHost`; `herdgate-ddns` không
      còn trong `systemctl --user list-timers`
- [ ] `systemctl --user list-timers` không còn `herdgate-tunnel-ab-expire`
- [ ] `sysctl net.core.rmem_max` = 7500000; lần khởi động tunnel kế tiếp không còn cảnh báo buffer
- [ ] `cloudflared --version` ≥ 2026.12.1; tunnel đăng ký lại, `protocol=quic`, `/healthz` qua `gate.phuongnb.io.vn` trả 200
- [ ] `docs/runbooks/gate-migration.md` "Hằng số" đúng bản đang chạy và có quy tắc ở (a)

## Comments
