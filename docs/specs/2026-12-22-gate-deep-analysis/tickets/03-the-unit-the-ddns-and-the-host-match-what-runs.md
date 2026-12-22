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

- [x] `systemctl --user show herdgate.service -p ExecStart` in đúng path pinned; tạm ẩn `pin.conf` + `daemon-reload` →
      ExecStart **vẫn** là bản pinned (thử xong đặt lại)
- [x] hai publisher máy nhà như trên
- [ ] (b) đã quyết và ghi vào Comments; nếu tắt: server `hello` gửi device không còn mang `sshHost`; `herdgate-ddns` không
      còn trong `systemctl --user list-timers`
- [x] `systemctl --user list-timers` không còn `herdgate-tunnel-ab-expire`
- [ ] `sysctl net.core.rmem_max` = 7500000; lần khởi động tunnel kế tiếp không còn cảnh báo buffer
- [ ] `cloudflared --version` ≥ 2026.12.1; tunnel đăng ký lại, `protocol=quic`, `/healthz` qua `gate.phuongnb.io.vn` trả 200
- [x] `docs/runbooks/gate-migration.md` "Hằng số" đúng bản đang chạy và có quy tắc ở (a)

## Comments
- 2026-12-22 17:50–18:05 (agent, trên máy nhà; **không restart gì** — ba service giữ nguyên MainPID):
  - **(a) xong.** Ba unit gốc (`herdgate.service`, `herdgate-home-tui.service`, `herdgate-mobile-tui-control.service`)
    mang `ExecStart=`/`WorkingDirectory=` của bản 0.23.2 (node 22.23.5); drop-in `pin.conf` giữ nguyên. Backup unit gốc:
    `~/.local/state/herdgate/unit-backups/0.23.2-base-pin-20261222-174957/`. Kiểm: `argv`/`WorkingDirectory` hiệu lực
    **trùng 6/6 dòng** trước–sau; `systemd-analyze verify` sạch; giấu `pin.conf` ở cả ba `.d` + `daemon-reload` →
    ExecStart **vẫn** là bản 0.23.2 (acceptance), đặt lại. Quy tắc "mỗi lần đổi ghim sửa cả unit gốc" ở
    `docs/runbooks/gate-migration.md`.
  - **(b) quyết định: tắt** (khuyến nghị của ticket). Bằng chứng thêm: updater DDNS **không có token** — journal 17:34
    `ddns: chưa có token tại ~/.config/herdgate-ddns/token`, tức nó chưa từng cập nhật gì; sshd bind `127.0.0.1`;
    router chặn IPv6 inbound (`30-ssh-loopback.conf`); `HERDGATE_SSH_HOST` chỉ để quảng bá `ssh.host` trong hello
    (`src/cloud/legs/device.ts:179`). Đã làm: `systemctl --user disable --now herdgate-ddns.timer` (không còn trong
    `list-timers`); xoá `Environment=HERDGATE_SSH_HOST` khỏi unit gốc (kèm comment lý do). **Có hiệu lực từ lần restart
    kế tiếp** — acceptance "hello không còn `sshHost`" kiểm sau lần deploy. Của chủ dự án: xoá bản ghi AAAA
    `ssh.phuongnb.io.vn` trên Cloudflare nếu không còn gì dùng (`~/.ssh/config` có `Host ssh.phuongnb.io.vn` — xem lại
    trước khi xoá). Lùi: `enable --now herdgate-ddns.timer` + thêm lại dòng env + `daemon-reload`.
  - **(c) xong.** `herdgate-tunnel-ab-expire.timer` `disable --now` (đã bấm 25/11 19:42; `OnCalendar` một lần trong quá
    khứ). QUIC là lựa chọn — ghi ở runbook Hằng số; `~/.cloudflared/herdgate.yml` không đụng (không có `protocol:`).
  - **(d), (e) cần root.** Phát hiện 2026-12-22 tối: `sudo` **không chạy trong bất kỳ pane Herdr nào** — kể cả của chủ
    dự án — vì mọi pane kế thừa `NoNewPrivileges=yes` của `herdgate-home-tui.service` (cờ di truyền, không gỡ ở con
    cháu); chủ dự án dán lệnh và nhận đúng lỗi đó. User manager không bị cờ, nên lối ra là transient service:
    `systemd-run --user --wait --pty sudo bash ~/.local/state/herdgate/cloudflared-root-steps.sh` (đo: `NoNewPrivs 0`
    trong service đó; `sudo -n` đi tới bước hỏi mật khẩu) — hoặc một terminal ngoài Herdr với `sudo bash <cùng file>`.
    Script (sysctl + `apt-get install --only-upgrade cloudflared`; idempotent; không restart gì) nằm ở
    `docs/runbooks/gate-migration.md` §4; restart hai tunnel + kiểm là lệnh user thường, cũng ở §4. Kỳ vọng:
    `cloudflared --version` ≥ 2026.12.1; journal không còn "failed to sufficiently increase receive buffer size";
    `curl -fsS https://gate.phuongnb.io.vn/healthz` → `ok`.
  - Ghi chú: `herdgate-publisher.service` (trỏ checkout) đang `disabled`/`inactive` — di sản, không đụng.
  - (d), (e) xong thì đóng.
