# Runbook — Gate migration & backup (Pha A của docs/plans/vps-cutover.md)

> Áp dụng cho gate trên máy nhà (`herdgate.service`). Từ 24/11/2026 gate **không còn chạy từ source**: nó chạy bản
> release ghim (`~/apps/herdgate-gate/herdgate-cloud-<ver>/`); hai publisher máy nhà cũng ghim
> (`~/apps/herdgate-release/v<ver>/`). **Từ 22/12/2026 bản ghim nằm trong unit gốc**, không chỉ trong drop-in
> `pin.conf` (gate-deep-analysis ticket 03) — mất hay đổi tên một file drop-in không đưa working checkout trở lại
> production nữa. Mọi đường dẫn `~/source/herdgate/...` dưới đây là vị trí *của mã nguồn*, dùng để đọc/tra cứu —
> tiến trình đang chạy không đọc từ đó.
> Mọi lệnh chạy trên máy nhà. KHÔNG chạy cutover (Pha B) khi chưa có root key + deploy key + quyền DNS — đó là việc
> của chủ sở hữu.

## Hằng số (đúng bản đang chạy, cập nhật 2026-12-22)

| Unit | Chạy gì | Rollback 30 s |
|---|---|---|
| `herdgate.service` | node `v22.23.5` → `~/apps/herdgate-gate/herdgate-cloud-0.23.2/runtime/cloud/main.js` (tag `v0.23.2`, `c32c6820`); port 8833, bind 127.0.0.1, sau cloudflared `gate.phuongnb.io.vn`; drop-in `pin.conf` **và** unit gốc cùng đường dẫn | `cp ~/.config/systemd/user/herdgate.service.d/pin.conf.0-23-0.bak …/pin.conf` — nhưng từ nay phải sửa **cả dòng `ExecStart=`/`WorkingDirectory=` trong unit gốc** (xem quy tắc dưới) |
| `herdgate-home-tui.service` | `~/apps/herdgate-release/v0.23.2/plugin/server/index.mjs serve` (publisher cho Herdr TUI máy nhà) | `pin.conf.0-23-0.bak` trong `.d/` của unit, cùng quy tắc |
| `herdgate-mobile-tui-control.service` | `~/apps/herdgate-release/v0.23.2/dist/host-runtime/src/host/mobile-tui.js` (controller TUI cho điện thoại đã pair) | như trên |
| `herdgate-gate-backup.service` / `herdgate-gate-push.service` | `~/apps/herdgate-release/v0.21.0/scripts/gate-{backup,push}.mjs` (drop-in `zz-pinned-release.conf`); hai script **trùng byte** tới 0.23.2 nên pin cũ vô hại | — |

- Bản trước còn trên đĩa: `herdgate-cloud-0.23.0/`, `…-0.21.0/` (gate); `v0.23.0/`, `v0.21.0/` (publisher). Các bản
  `pin.conf.*.bak` cũ hơn nằm ở `~/.local/state/herdgate/unit-backups/0.23.2-base-pin-20261222-174957/old-pin-backups/`.
- `herdgate-publisher.service` (trỏ thẳng vào checkout) **đang tắt** (`disabled`, `inactive`) — di sản, không chạy;
  xoá khi dọn.
- State dir: `~/.local/state/herdgate/` — `state.json`, `ssh_host_ed25519.json` (host key — MẤT LÀ MẤT CẢ FLEET: mọi
  phone/laptop phải re-pair), `vapid.json` (push identity), `attachments/`, `pi-receipts/`, `tasks/`.
- Account token: nằm trong env của `herdgate.service` (`systemctl --user show herdgate.service -p Environment`). KHÔNG
  in ra log/shell history nếu tránh được.
- Đường SSH trực tiếp **đã tắt** (22/12/2026, ticket 03b): sshd leg bind `127.0.0.1`
  (`herdgate.service.d/30-ssh-loopback.conf`), `HERDGATE_SSH_HOST` không còn trong unit (có hiệu lực từ lần restart
  kế tiếp), `herdgate-ddns.timer` đã `disable --now` (nó không có token nên chưa từng cập nhật gì). Mọi thiết bị đi
  `/v1/ssh/ws`. Chủ dự án: xoá bản ghi AAAA `ssh.phuongnb.io.vn` nếu không còn gì dùng. Lùi: `systemctl --user
  enable --now herdgate-ddns.timer` + thêm lại dòng `Environment=HERDGATE_SSH_HOST=…` + `daemon-reload` + `restart`.
- `herdgate-tunnel-ab-expire.timer` đã `disable --now` (đã bấm 25/11, không còn gì để hết hạn); tunnel chạy QUIC
  mặc định — `~/.cloudflared/herdgate.yml` không có khoá `protocol:`. Lùi: `enable --now`.

### Quy tắc mỗi lần đổi ghim (từ 22/12/2026)

1. Đổi **cả hai nơi**: unit gốc (`~/.config/systemd/user/<unit>`: `ExecStart=`, `WorkingDirectory=`) **và** drop-in
   `pin.conf` (giữ nguyên để rollback 30 s còn nghĩa). Lưu `pin.conf.<ver-cũ>.bak` như trước.
2. `systemctl --user daemon-reload`.
3. Kiểm: `systemctl --user show <unit> -p ExecStart -p WorkingDirectory` in đúng bản mới; rồi giấu `pin.conf`
   (`mv pin.conf pin.conf.hidden && daemon-reload`) — ExecStart **vẫn** phải là bản mới; đặt lại, `daemon-reload`.
4. Chỉ khi cả ba xanh mới `restart`.
5. Backup unit gốc trước khi sửa: `cp -p ~/.config/systemd/user/<unit> ~/.local/state/herdgate/unit-backups/<ver>-base-pin-$(date +%Y%m%d-%H%M%S)/`.

## 1. Backup hằng ngày và bản rời máy

Cả hai timer **đã cài** (không còn là việc của chủ dự án):

| Timer | Lúc | Làm gì |
|---|---|---|
| `herdgate-gate-backup.timer` | 04:30 | `gate-backup.mjs`: chụp `state.json`, host key SSH, `vapid.json`, `attachments/`, `pi-receipts/`, `tasks/` vào `~/.local/state/herdgate/backups/gate-<iso>/` kèm `manifest.json` (sha256 từng mục); giữ 14 bản; `_latest` trỏ bản mới nhất |
| `herdgate-gate-push.timer` | 04:45 | `gate-push.mjs auto`: tar bản mới nhất → AES-256-GCM (`HGP1`) → ssh tới nơi chứa thứ hai → `sha256sum` đối chiếu → prune theo `keep`. **Không có `~/.config/herdgate/backup-remote.json` thì in `no remote configured (skip)`** và exit 0 |

Kiểm: `node ~/apps/herdgate-release/v0.21.0/scripts/gate-backup.mjs --verify ~/.local/state/herdgate/backups/$(cat ~/.local/state/herdgate/backups/_latest)`.

### Nơi chứa thứ hai (chưa có — chủ dự án chọn; gate-deep-analysis ticket 02)

Mọi bản hiện nằm trên **một đĩa**. Bật push:

```sh
# 1. nơi chứa: VPS, máy khác, ổ gắn ngoài — chỉ cần ssh + POSIX sh (mkdir/cat/sha256sum/ls/rm). Không dán key, token, mật khẩu vào ticket hay journal.
printf '%s\n' '{"host":"backup@vps","port":22,"path":"/srv/herdgate-backup","keep":14}' > ~/.config/herdgate/backup-remote.json && chmod 600 ~/.config/herdgate/backup-remote.json
# 2. khoá: ~/.config/herdgate/backup.key (0600) chỉ có trên máy này. Nếu chưa từng mang ra khỏi máy:
node ~/apps/herdgate-release/v0.21.0/scripts/gate-push.mjs export-key      # in base64 MỘT lần -> password manager
# 3. push tay lần đầu + kiểm
systemctl --user start herdgate-gate-push.service && journalctl --user -u herdgate-gate-push.service -n 5 --no-pager
node ~/apps/herdgate-release/v0.21.0/scripts/gate-push.mjs check           # liệt kê các bản .enc trên đích
```

Mất **cả** máy **và** `backup.key` là mất backup. Trên VPS chỉ có ciphertext — VPS là courier, không bao giờ giữ
plaintext (cùng luật với cutover). Diễn tập restore **từ bản trên đích**:

```sh
B=$(ssh backup@vps 'ls -1 /srv/herdgate-backup/*.enc | tail -1'); scp backup@vps:"$B" /tmp/ && mkdir -p /tmp/restore
node ~/apps/herdgate-release/v0.21.0/scripts/gate-push.mjs decrypt --in /tmp/$(basename "$B") --out /tmp/restore
node ~/apps/herdgate-release/v0.21.0/scripts/gate-backup.mjs --verify /tmp/restore          # manifest khớp
# rồi mục 2.3–2.5 bên dưới với /tmp/restore; xong: rm -rf /tmp/restore /tmp/*.enc
```

⚠️ Archive và thư mục giải mã chứa host key riêng tư (0600). KHÔNG đẩy `backups/` lên bất kỳ cloud công cộng nào.

## 2. Diễn tập restore (sandbox — không đụng gate thật)

**Lần gần nhất: 2026-12-22, trên bản phát hành 0.23.2, từ bản đã mã hoá** (gate-deep-analysis ticket 02; phần ssh còn
chờ đích). Bản `gate-2026-12-21T21-30-48-287Z` (1,2 MB; `verify OK: 5 entries`): `pushLatest` của chính
`gate-push.mjs` bản 0.21.0 (tar → AES-256-GCM → sha256 đối chiếu → prune; chỉ transport ssh được thay bằng thư mục
local) → `decryptArchive` → `verify OK` → gate 0.23.2 chạy từ thư mục giải mã trên 18833/12299: `gate started
(v0.23.2)` sau ~500 ms, `/healthz` 200 `ok` (Host đúng; Host sai → 421), trang chủ 200 7.921 B, host key sshd phục vụ
= `SHA256:OCMQlBohVZ/XnGDde8SiDlJcLrd3V6aQ3LbcsUuaqII` (trùng bản đang chạy và runbook cutover §3c), state 5 room /
17 device cùng id với bản sống, 0 dòng lỗi; SIGTERM → thoát, trả cổng; thư mục tạm xoá.

Các bước (để làm lại):

```bash
# 2.1 Backup + verify bản vừa tạo (mục 1).
# 2.2 Giải mã bản .enc vào thư mục tạm (mục "Nơi chứa thứ hai"), hoặc chép thẳng bản trong backups/ nếu chỉ tập gate.
# 2.3 Chạy gate từ runtime của bản phát hành, cổng khác, không push, token tạm:
#   cd ~/apps/herdgate-gate/herdgate-cloud-0.23.2 && HERDGATE_PORT=18833 HERDGATE_BIND=127.0.0.1 \
#   HERDGATE_SSH_PORT=12299 HERDGATE_SSH_BIND=127.0.0.1 HERDGATE_STATE=/tmp/restore/state.json \
#   HERDGATE_SSH_KEY=/tmp/restore/ssh_host_ed25519.json HERDGATE_PUBLIC_HOST=gate.phuongnb.io.vn \
#   HERDGATE_ACCOUNT_TOKEN_FILE=/tmp/owner-token HERDGATE_TRUSTED_PROXY=0 \
#   ~/.nvm/versions/node/v22.23.5/bin/node runtime/cloud/main.js 2>/tmp/gate.log &
#   (ghi $! ngay sau lệnh &, KHÔNG bọc trong `cd … && … &` — khi đó $! là subshell và gate diễn tập mồ côi: đã dính 22/12)
# 2.4 Verify: curl -s -H 'Host: gate.phuongnb.io.vn' http://127.0.0.1:18833/healthz (200);
#   ssh-keyscan -p 12299 -t ed25519 127.0.0.1 | ssh-keygen -lf -  (trùng fingerprint bản đang chạy);
#   đếm room/device trong /tmp/restore/state.json khớp gate thật.
# 2.5 Dọn: kill -TERM <pid gate>; rm -rf /tmp/restore /tmp/gate.log /tmp/owner-token; ss -ltn | grep -E ':(18833|12299)' phải rỗng.
```

Lịch sử: chứng minh sống 2026-11-23 (Cycle Log C11d) bằng gate từ source; cùng hôm với artifact đúng hình deploy
(compiled runtime + `npm ci --omit=dev` + `patch-ssh2.mjs`) trên state THẬT: 5/5 rooms khớp (C11e). Mỗi lần đổi ghim
từ 0.21.0 đều diễn tập tiếp trên bản sao state + khoá SSH host + vapid (ghi ở đầu `pin.conf` của từng unit).

## 3. Cutover thật (Pha B — CHỦ SỞ HỮU)

1. Hạ TTL DNS `gate.phuongnb.io.vn` trước ≥1h.
2. Backup + verify (mục 1), và **push off-site đã xanh** (điều kiện 0 của `vps-cutover.md`) — bản này là bản mang đi.
3. `systemctl --user stop herdgate.service` (publishers tự retry; **herdr remote client BỎ CUỘC sau 5 lần retry —
   upstream** — restart gate xong phải reconnect tay các client remote, plan ghi chú 2026-11-23).
4. Flush journal nếu cần giữ log: `journalctl --user -u herdgate.service`.
5. VPS: Node 22 + restore snapshot (giữ nguyên hostname, ssh host key, vapid) + systemd/Caddy theo templates/cloud.
6. Flip DNS → publishers tự reconnect về cùng hostname; phone không config lại (host key giữ nguyên).
7. Verify: `/healthz`, `/v1/devices` từng room, một publisher hello, một op view từ phone.
8. Gate nhà → cold standby: giữ code + snapshot cuối, stopped. Runbook flip-back: DNS về nhà +
   `systemctl --user start herdgate.service` (~5 phút).

## 4. Lệnh cần root chạy từ đâu — cloudflared (ticket 03 d/e, 2026-12-22)

**Mọi pane Herdr đều kế thừa `NoNewPrivileges=yes` của `herdgate-home-tui.service`** (Herdr server là con của
publisher; cờ `no new privileges` di truyền và không gỡ được ở con cháu). Vì thế `sudo` trong pane **không bao giờ**
chạy — với cả chủ dự án. User manager thì không bị (`systemctl show user@1000.service -p NoNewPrivileges` → `no`).
Đo 2026-12-22: `systemd-run --user --wait --pipe grep NoNewPrivs /proc/self/status` → `0`, và `sudo -n true` ở đó
đi tới bước hỏi mật khẩu. Hai lối:

1. Terminal **ngoài Herdr** (desktop qua Chrome Remote Desktop, hoặc VT):
   `sudo bash ~/.local/state/herdgate/cloudflared-root-steps.sh`
2. Từ trong pane: một transient **service** (không phải `--scope`) do user manager khởi chạy nên không kế thừa cờ;
   `--pty` để sudo hỏi mật khẩu đúng cách:
   `systemd-run --user --wait --pty sudo bash ~/.local/state/herdgate/cloudflared-root-steps.sh`

Nội dung file (mục này là bản gốc; file trên máy là bản chép) — idempotent, **không restart gì**:

```bash
#!/usr/bin/env bash
# herdgate — ticket 03 (d)(e) of docs/specs/2026-12-22-gate-deep-analysis. Needs root; run once; idempotent.
#   (d) QUIC receive/send buffers for cloudflared: /etc/sysctl.d/90-cloudflared.conf, applied now (no reboot)
#   (e) cloudflared 2026.11.2 -> the current build in pkg.cloudflare.com (>= 2026.12.1), same install method (apt)
# Restarts nothing: the two user units (herdgate-tunnel.service, cloudflared-bom.service) take the new binary and the
# new buffers at their next restart — that step needs no root and is printed at the end.
# Source of truth: docs/runbooks/gate-migration.md §4 (this file is the copy on the home machine).
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run as root: sudo bash $0" >&2; exit 1; }

echo "== (d) sysctl =="
printf '%s\n' 'net.core.rmem_max=7500000' 'net.core.wmem_max=7500000' > /etc/sysctl.d/90-cloudflared.conf
sysctl -q -w net.core.rmem_max=7500000 net.core.wmem_max=7500000
sysctl net.core.rmem_max net.core.wmem_max

echo "== (e) cloudflared =="
echo "before: $(cloudflared --version 2>&1 | head -1)"
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --only-upgrade cloudflared
after="$(cloudflared --version 2>&1 | head -1)"
echo "after:  $after"
grep -qE 'version (2026\.1[2-9]|202[7-9])' <<<"$after" || echo "WARNING: still older than 2026.12.1 — check: apt-cache policy cloudflared"

echo
echo "root part done. Now as your user (any shell, no sudo):"
echo "  systemctl --user restart herdgate-tunnel.service cloudflared-bom.service"
echo "  journalctl --user -u herdgate-tunnel.service -n 40 --no-pager | grep -iE 'protocol|buffer|version|Registered'"
echo "  curl -fsS -m 10 https://gate.phuongnb.io.vn/healthz; echo"
```

Rồi bằng user thường (shell nào cũng được, không cần sudo):

```bash
systemctl --user restart herdgate-tunnel.service cloudflared-bom.service
sleep 5
journalctl --user -u herdgate-tunnel.service -n 40 --no-pager > /tmp/tunnel.log
grep -iE 'protocol|buffer|version|Registered' /tmp/tunnel.log
curl -fsS -m 10 https://gate.phuongnb.io.vn/healthz; echo
```

Mỗi dòng đủ ngắn để dán vào một pane: một dòng dài hơn bề ngang pane bị ngắt khi dán (18:25, chủ dự án dán và grep
mất pattern) — ghi lệnh dài vào một file, hoặc tách dòng.

Kỳ vọng: `Initial protocol quic` và `Registered tunnel connection`; **không** còn "failed to sufficiently increase
receive buffer size"; `cloudflared --version` ≥ 2026.12.1; healthz in `ok`. `cloudflared-bom.service` (tunnel thứ hai,
`bom.phuongnb.io.vn`) chạy cùng binary cũ nên restart cả hai. Publisher máy nhà đi loopback nên không ảnh hưởng; laptop
và điện thoại tự nối lại. Gói deb không có postinst hay service hệ thống — nâng cấp không tự restart gì.

**Đã chạy 2026-12-22 18:24–18:25** (chủ dự án, lối `systemd-run --user --wait --pty sudo`): cloudflared
2026.12.2; `rmem_max`/`wmem_max` = 7500000; hai tunnel lên lại với binary mới, `Initial protocol quic`, 4 kết nối
đăng ký, **0** cảnh báo buffer; `gate.phuongnb.io.vn/healthz` → `ok`. Hai dòng `WRN … ping_group_range / ICMP proxy
feature is disabled` là precheck mới của 2026.12.x cho một tính năng không dùng — vô hại.

## Chưa phủ (nợ owner)

- Bản rời máy: chưa chọn đích, chưa push lần đầu, chưa diễn tập **qua ssh** (phần mã hoá/verify/giải mã/khởi động đã
  xanh 22/12 trên transport thay thế).
- Diễn tập với tarball phát hành thật (giải nén `herdgate-cloud-<ver>.tar.gz` thay vì dựng tay cloud stage) — C11d/C11e
  phủ source và compiled stage, tarball-packing được cloud-release.test canh.
- Pha C standby ấm — plan chốt cold standby đủ cho hệ 1 người dùng.
