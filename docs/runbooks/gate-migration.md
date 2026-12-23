# Runbook — Gate migration & backup (Pha A của docs/plans/vps-cutover.md)

> Áp dụng cho gate trên máy nhà (`herdgate.service`). Từ 24/11/2026 gate **không còn chạy từ source**: nó chạy bản
> release ghim (`~/apps/herdgate-gate/herdgate-cloud-<ver>/`); hai publisher máy nhà cũng ghim
> (`~/apps/herdgate-release/v<ver>/`). **Từ 22/12/2026 bản ghim nằm trong unit gốc**, không chỉ trong drop-in
> `pin.conf` (gate-deep-analysis ticket 03) — mất hay đổi tên một file drop-in không đưa working checkout trở lại
> production nữa. Mọi đường dẫn `~/source/herdgate/...` dưới đây là vị trí *của mã nguồn*, dùng để đọc/tra cứu —
> tiến trình đang chạy không đọc từ đó.
> Mọi lệnh chạy trên máy nhà. KHÔNG chạy cutover (Pha B) khi chưa có root key + deploy key + quyền DNS — đó là việc
> của chủ sở hữu.

## Hằng số (đúng bản đang chạy, cập nhật 2026-12-23 tối — 0.23.5)

| Unit | Chạy gì | Rollback 30 s |
|---|---|---|
| `herdgate.service` | node `v22.23.5` → `~/apps/herdgate-gate/herdgate-cloud-0.23.5/runtime/cloud/main.js` (tag `v0.23.5`, `98a11cc2` = bump trên `main` tại `30f86d43`, cắt thẳng từ `main` — gate-identity 01–04 + lượt soát 23/12, cách cắt ở §5); port 8833, bind 127.0.0.1, sau cloudflared `gate.phuongnb.io.vn`; drop-in `pin.conf` **và** unit gốc cùng đường dẫn | về 0.23.4 ≈30 s: mục 6 của quy tắc dưới (chép 3 unit + 3 `pin.conf` từ bản backup → `daemon-reload` → `restart`) |
| `herdgate-home-tui.service` | `~/apps/herdgate-release/v0.23.5/plugin/server/index.mjs serve` (publisher cho Herdr TUI máy nhà) | cùng lệnh ở trên (gộp ba unit) |
| `herdgate-mobile-tui-control.service` | `~/apps/herdgate-release/v0.23.5/dist/host-runtime/src/host/mobile-tui.js` (controller TUI cho điện thoại đã pair) | như trên |
| `herdgate-gate-backup.service` / `herdgate-gate-push.service` | `~/apps/herdgate-release/v0.21.0/scripts/gate-{backup,push}.mjs` (drop-in `zz-pinned-release.conf`); hai script **trùng byte** tới 0.23.5 nên pin cũ vô hại | — |

- Bản trước còn trên đĩa: `herdgate-cloud-0.23.4/`, `…-0.23.3/`, `…-0.23.2/`, `…-0.23.0/`, `…-0.21.0/` (gate); `v0.23.4/`, `v0.23.3/`,
  `v0.23.2/`, `v0.23.0/`, `v0.21.0/` (publisher). Các bản `pin.conf.*.bak` cũ hơn nằm ở
  `~/.local/state/herdgate/unit-backups/0.23.2-base-pin-20261222-174957/old-pin-backups/`.
- `herdgate-publisher.service` (trỏ thẳng vào checkout) **đang tắt** (`disabled`, `inactive`) — di sản, không chạy;
  xoá khi dọn.
- State dir: `~/.local/state/herdgate/` — `state.json`, `ssh_host_ed25519.json` (host key — MẤT LÀ MẤT CẢ FLEET: mọi
  phone/laptop phải re-pair), `vapid.json` (push identity), `attachments/`, `pi-receipts/`, `tasks/`.
- Account token: nằm trong env của `herdgate.service` (`systemctl --user show herdgate.service -p Environment`). KHÔNG
  in ra log/shell history nếu tránh được.
- Đường SSH trực tiếp **đã tắt** (22/12/2026, ticket 03b): sshd leg bind `127.0.0.1`
  (`herdgate.service.d/30-ssh-loopback.conf`), `HERDGATE_SSH_HOST` không còn trong unit **lẫn trong tiến trình gate**
  (từ 19:04 22/12, khi gate 0.23.3 khởi động; vẫn vậy sau 08:01 23/12 với gate 0.23.4 — đã đo lại ở unit **và** `/proc/<pid>/environ`), `herdgate-ddns.timer` đã `disable --now` (nó không có token nên chưa từng cập nhật gì). Mọi thiết bị đi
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
6. `pin.conf` mới **phải** có dòng `ExecStart=` rỗng trước `ExecStart=…` (xoá giá trị của unit gốc). Thiếu dòng đó
   systemd từ chừ cả unit ("more than one ExecStart=") — dính một lần lúc chuyển 0.23.3; `daemon-reload` chưa nạp cấu
   hình sai nên service không chết, nhưng `systemd-analyze --user verify` sẽ bắt.
7. Lùi cả pin (ví dụ 0.23.5 → 0.23.4, ≈30 s; state không đổi dạng giữa hai bản, `backup-pre-0.23.5/` chỉ để phòng;
   lùi 0.23.4 → 0.23.3 thì `B=…/0.23.4-switch-20261223-080027`; 0.23.3 → 0.23.2 thì `B=…/0.23.3-switch-20261222-190215`):

   ```sh
   B=~/.local/state/herdgate/unit-backups/0.23.5-switch-20261223-195500
   U=~/.config/systemd/user
   for u in herdgate herdgate-home-tui herdgate-mobile-tui-control; do
     cp -p $B/$u.service $U/ && cp -p $B/$u.service.d/pin.conf $U/$u.service.d/
   done
   systemctl --user daemon-reload
   systemctl --user restart herdgate.service herdgate-home-tui.service
   systemctl --user restart herdgate-mobile-tui-control.service
   ```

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
Cùng lúc trước khi chuyển ghim sang 0.23.3 (19:00), diễn tập lại **bản mới** trên cổng 18833/12299 từ bản sao
state/khoá (`backup-pre-0.23.3/`, không qua bản mã hoá): `gate started (v0.23.3)` ~500 ms, `/healthz` 200, `/admin`
có dòng chặn, host key trùng fingerprint trên, `trusted proxy header: CF-Connecting-IP (default)`, 0 dòng lỗi.
Trước khi chuyển ghim sang 0.23.4 (23/12 08:00) cũng vậy, từ bản sao `backup-pre-0.23.4/` (archive
`gate-2026-12-23T00-59-12-914Z`, `verify OK: 5 entries`): `gate started (v0.23.4)` sau ~235 ms, `/healthz` 200 `ok`
(Host sai → 421), trang chủ 200 7.921 B, `/admin` 200 5.563 B (thẻ "Đang chặn"), host key trùng fingerprint trên,
`trusted proxy header: off` (rehearsal đặt `HERDGATE_TRUSTED_PROXY=0`), 0 dòng lỗi, state 5 room / 17 device cùng id
với bản sống, TERM → `shutting down`, cổng trả lại.

Các bước (để làm lại):

```bash
# 2.1 Backup + verify bản vừa tạo (mục 1).
# 2.2 Giải mã bản .enc vào thư mục tạm (mục "Nơi chứa thứ hai"), hoặc chép thẳng bản trong backups/ nếu chỉ tập gate.
# 2.3 Chạy gate từ runtime của bản phát hành, cổng khác, không push, token tạm:
#   cd ~/apps/herdgate-gate/herdgate-cloud-0.23.4 && HERDGATE_PORT=18833 HERDGATE_BIND=127.0.0.1 \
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

## 5. Phát hành patch từ tag (tiền lệ 0.23.3, 2026-12-22)

Dùng khi `main` đã đi tiếp (có commit chưa tag, chưa publish) mà gate cần sửa gấp: cắt nhánh từ tag **đang ghim**,
cherry-pick các commit sửa gate, **không merge ngược** vào `main` (`main` đã có sẵn các commit đó). Tiền lệ 22/12:
`main` ở 0.24.0 chưa tag/publish, tag đang ghim 0.23.2; chủ dự án ra lệnh: "bump lên 0.23.3 thôi, publish rồi deploy lại".

1. Nhánh: `git worktree add ~/.cache/hg-rel-0.23.3 -b rel/0.23.3 v0.23.2` rồi `git cherry-pick` từng commit (10 commit,
   sạch; nhánh sau bump = commit release `861ccd1f`).
2. Bump `package.json`, `package-lock.json` (hai chỗ), manifest plugin qua `node scripts/sync-plugin-versions.mjs`;
   commit `chore(release): 0.23.3`; `git tag -a v0.23.3 -m "Herdgate 0.23.3"`.
3. Kiểm trên nhánh: `npm ci` (root + `plugin/herdview_v2`, `--ignore-scripts`), `npm run check`, bộ test root
   (`node --test test/*.test.ts`, ~13 phút, 1185 test / 1166 pass / 0 fail / 19 skipped).
4. Build: `npm run build:release` → `dist/0.23.3/` (`bom0792-herdgate-0.23.3.tgz`, `herdgate-cloud-0.23.3.tar.gz`,
   `herdgate-host-0.23.3.zip`); `sha256sum -c SHA256SUMS`; tarball 4129 file (như 0.23.2), không chứa khoá; byte
   `runtime/` trong cloud archive trùng tarball.
5. Publish tay (repo không có CI): `npm publish dist/0.23.3/bom0792-herdgate-0.23.3.tgz --access public` → tag
   `latest`. Lan mất vài phút (`npm view` có lúc `E404`) — `herdgate release record` chỉ xanh khi sha1 khớp.
6. Stage **hai nơi**: gate `~/apps/herdgate-gate/herdgate-cloud-0.23.3` (giải nén cloud archive → `npm ci --omit=dev
   --ignore-scripts` → `node scripts/patch-ssh2.mjs`); publisher `~/apps/herdgate-release/v0.23.3` (giải nén tarball npm,
   lấy lock của tag, cùng hai lệnh). **Không** thêm `--omit=optional` (stage thiếu module — phải cài lại). Đối chiếu
   `node_modules/ssh2` đã patch trùng byte bản trước.
7. Backup + diễn tập: `systemctl --user start herdgate-gate-backup.service`; chép `state.json`, `ssh_host_ed25519.json`,
   `vapid.json`, `pin.conf` vào `~/.local/state/herdgate/backup-pre-0.23.3/`; diễn tập mục 2 với bản mới trên
   18833/12299. Xanh hết mới đổi ghim.
8. Đổi ghim theo quy tắc "Hằng số" (unit gốc **và** `pin.conf`, có dòng `ExecStart=` rỗng; backup unit ở
   `unit-backups/0.23.3-switch-<ts>/`); `systemd-analyze --user verify` × 3, `daemon-reload`, giấu/đặt lại `pin.conf`.
9. Restart: `herdgate.service` trước (`/healthz` 200 sau ~0,5 s), rồi hai publisher — Herdr server và các pane sống
   nhờ `KillMode=process`. Kiểm journal gate: `gate started (v0.23.3)`, `trusted proxy header: CF-Connecting-IP (env)`,
   `agent … disconnected code=1001 reason="going away"` lúc tắt, publisher ghi `gate is restarting, retrying now`,
   agent quay lại ≤ 10 s, 0 dòng lỗi; `https://gate.phuongnb.io.vn/healthz` → `ok`.
10. Chứng từ: `herdgate release record … --suites` (một clone chia sẻ tại commit của tag, ba suite) →
    `herdgate release approve rel_861ccd1_0.23.3 --environment gate --note "<lời chủ dự án>"` → `prove deploy` phải
    `pass` (trước `approve` nó `pending` dù mọi thứ đã khớp). `root-unit` 855 s và `herdview-unit` 57 s xanh ngay;
    `verify-full` (~8 phút, 3 job trình duyệt song song) đỏ ở cổng `shell` do cuộc đua có sẵn trong test — đọc
    `docs/specs/2026-12-22-herdview-verify-flakes/` trước, không phải lỗi của bản patch; đừng chạy nó cạnh test
    Herdr thật của agent khác.
    - **Xong 22/12 22:15** (chủ dự án: "lên mỗi 0.23.3 thôi"): lần chạy thứ 6 của `verify-full` trên commit của tag
      xanh (57 pass / 0 fail / 4 skipped, 526 s, máy không có test Herdr thật của agent khác; năm lần trước đỏ
      `shell` ×3, `shell-contrast` ×1, `ime` ×1 — cùng một bản cây). `release approve … --environment gate` ghi
      lời chủ dự án; `prove deploy` → `pass`, `prove probe` → `pass` (17/17, healthz ok); `release show`: sáu bước
      `pass`, `serving: checked`, exit 0. Gate không restart, không đổi pin — chỉ chứng từ đi thêm.
11. Dọn: `git worktree remove ~/.cache/hg-rel-0.23.3`; nhánh `rel/0.23.3` giữ local, tag `v0.23.3` ở repo; push cả hai
    cùng `main` khi chủ dự án cho phép. — **Đã push 22/12 22:30** (`v0.23.3` → `861ccd1f`, `rel/0.23.3`), cùng
    `main` (`7d1fbc65`) theo lệnh của chủ dự án.

**Lần 2 — 0.23.4, 23/12 sáng (chủ dự án: "làm cả 2" = push `main` và phát hành).** Cắt **thẳng từ `main`**, không
cherry-pick: commit của tag `ba14e604` = `0cc569fc` (bump 0.23.4, `npm version` đồng bộ 27 file) + fix flake
`chat-sync` (herdview-verify-flakes 02) để chứng từ của bản này chạy trên cây đã đóng cả ba họ flake. Chủ dự án đã sửa
số hiệu trước đó ("bump 0.23.4 thôi chứ sao lại 0.24"): 0.24.0 chưa từng tag, publish hay deploy. Phần gate của `main`
(`src/cloud`, `src/protocol`, `src/web`, `templates/cloud`, `patch-ssh2`) **trùng byte v0.23.3** — gate 0.23.4 chỉ đổi
số hiệu; phần thêm nằm ở `plugin/agents` (`--owner` chỉ đọc, runner xin `inbox-scan`, pane `--json` + lý do lead fail),
`herdapp/` + `herdgate mods` (mod Herdgate Status), `src/host/cli-*` (fix Node/PATH).

1. Kiểm trên commit của tag: `npm ci --ignore-scripts` (root + `herdview_v2`), `npm run check` 0 lỗi.
2. Build trong worktree sạch `~/.cache/hg-rel-0.23.4`: `bom0792-herdgate-0.23.4.tgz` (sha1 `cd7396cbe8f2e93670b785186d1ff76405ee8c84`,
   4149 file — 0.23.3: 4129), `herdgate-cloud-0.23.4.tar.gz`, `herdgate-host-0.23.4.zip`; `SHA256SUMS` OK; không chứa
   khoá (quét tên lẫn nội dung); `runtime/cloud` + `runtime/protocol` của cloud archive trùng byte `dist/cloud-runtime`
   trong tarball; `package-lock.json` của archive trùng của tag.
3. Tag `v0.23.4` (annotated) push cùng `main` (`ba14e604`); publish `npm publish … --access public` →
   `+ @bom0792/herdgate@0.23.4`, `latest`, `npm view` ra sha1 ngay (lần này không `E404`).
4. Stage **hai nơi** như lần 1 (`herdgate-cloud-0.23.4`, `v0.23.4` + lock của tag): 19 gói mỗi nơi, `ssh2` vá trùng
   byte 0.23.3 ở cả hai nơi; `plugin/server/index.mjs` của publisher trùng byte v0.23.3.
5. Backup + diễn tập (mục 2, đoạn "0.23.4"): archive `gate-2026-12-23T00-59-12-914Z` `verify OK: 5 entries`;
   `backup-pre-0.23.4/` (state, host key, vapid, ba `pin.conf` 0.23.3, `SHA256SUMS`); gate 0.23.4 chạy từ runtime đã
   stage trên 18833/12299 xanh hết.
6. Đổi ghim 08:00 theo quy tắc "Hằng số": `unit-backups/0.23.4-base-pin-20261223-080027/` (3 unit gốc) và
   `0.23.4-switch-20261223-080027/` (cả cây unit + `*.service.d/`, để lùi 30 s); `pin.conf.0-23-3.bak` ở mỗi drop-in;
   unit gốc **và** `pin.conf` đều trỏ bản mới, `pin.conf` có dòng `ExecStart=` rỗng; `daemon-reload` → `show` in đúng
   `argv[]` ba unit; giấu `pin.conf` → vẫn đúng; đặt lại; `systemd-analyze --user verify` × 3 exit 0.
7. Restart 08:01: gate trước — `/healthz` 200 sau 440 ms, `gate started (v0.23.4)`, `trusted proxy header:
   CF-Connecting-IP (env)`, ba agent `disconnected code=1001 reason="going away"` lúc tắt rồi nối lại trong vài giây;
   publisher ghi `gate is restarting, retrying now` + đúng một dòng `ws error; retrying in 1415ms` (kỳ vị, lúc gate
   tắt), tự restart 08:01:29 (`KillMode=process` giữ herdr và mọi pane — journal ghi "remains running"), mobile
   08:01:50 (`cloud hello: room r_bd42913c`); 0 dòng lỗi khác; `https://gate.phuongnb.io.vn/healthz` → `ok`.
   `HERDGATE_SSH_HOST` không có trong unit lẫn `/proc/<pid>/environ` của gate mới.
8. Chứng từ `rel_ba14e60_0.23.4`: `record … --suites` xanh **ngay lần đầu** trên clone chia sẻ tại commit của tag —
   `root-unit` 1206 test / 1186 pass / 0 fail / 20 skip (777 s), `herdview-unit` 2052 / 2035 / 0 / 17 (55 s),
   `verify-full` 62 cổng 58 / 0 / 4 (466 s). `approve … --environment gate` ghi lời chủ dự án; `prove deploy` →
   `pass` (15 ms), `prove probe` → `pass` (17/17, healthz ok); `release show`: sáu bước `pass`, `serving: checked`,
   exit 0. 20 skip = 19 skip opt-in như mọi lần chạy trên `main` (test Pi/Herdr/Firefox thật cần `TEST_PI_BIN`,
   `TEST_HERDR_BIN`, `FIREFOX_BIN`) + 1 test chỉ chạy khi `herdview_v2` đã build ngay trong checkout
   (`view-command.test.ts` "view serves the real herdview_v2/ when it is built in this checkout") — clone chia sẻ của
   chứng từ không build view trong checkout; đã đối chiếu bằng hai lần chạy TAP cùng env (clone 20, `main` 19,
   23/12 08:47–09:14). Đường đi gói npm thì test `cloud-release.test.ts` "`view` serves Herdview v2 from it" pass.
   Bộ root chạy tay trên `main` cùng lúc: 1206 / 1187 pass / 0 fail / 19 skip.
9. Dọn: `git worktree remove ~/.cache/hg-rel-0.23.4` (không có nhánh `rel/` — bản này từ `main`).

**Lần 3 — 0.23.5, 23/12 tối (chủ dự án: "làm 1 với code commit hiện tại" + "nhớ push lên hết nhé").** Cắt **thẳng từ
`main`** tại `30f86d43` như lần 2, nhánh `rel/0.23.5` giữ commit bump `98a11cc2` (= tag `v0.23.5`). Phần gate **có đổi** lần
này: gate-identity 01–04 (`45295e65`, `6c76b55f`, `42e6bb29`, `66e1edce`) và lượt soát 23/12 (`6e9233eb`, `8cfb39e3`) —
`src/cloud` +30/−10, `src/web` +210 (Rule A, fingerprint, cap theo địa chỉ, khoá Noise không export, strike theo
device, `wake.note`). Phần còn lại của `main` từ `v0.23.4` là mods (`agent-usage`, Herdgate Status, sidebar, SQL pane
+ engine Go build sẵn), không chạm gate.

1. Worktree sạch `~/.cache/hg-rel-0.23.5` từ `main`; `npm ci` root + `herdview_v2`; `npm run check` 0 lỗi.
2. **Go 1.24+ giờ là yêu cầu của bản phát hành** (`30f86d43` build `herdr-db` 6 nền tảng vào `dist/database-explorer/`):
   máy nhà không có → tải `go1.24.11.linux-amd64.tar.gz` (sha256 khớp `go.dev/dl`) giải nén vào `/tmp/go`, `PATH=/tmp/go/bin:$PATH`.
   Không có Go thì `cloud-release`, `npm-pack-boot`, `windows-cli` "a staged release carries the bundled Herdr mods"
   đỏ — đúng, không phải flake.
3. Bump: `npm version 0.23.5 --no-git-tag-version` + `node scripts/sync-plugin-versions.mjs` (28 file); commit
   `chore(release): 0.23.5 …`; tag annotated `v0.23.5`.
4. Build: `bom0792-herdgate-0.23.5.tgz` (sha1 `46a95e5b9f15f4ae8c2132495912ece8decf864f`, 4194 file — 0.23.4: 4149),
   `herdgate-cloud-0.23.5.tar.gz`, `herdgate-host-0.23.5.zip`; `SHA256SUMS` OK; không chứa khoá; `runtime/cloud` +
   `runtime/protocol` của cloud archive trùng byte `dist/cloud-runtime` trong tarball; `package-lock.json` của archive trùng của tag.
5. Publish `npm publish … --access public` → `+ @bom0792/herdgate@0.23.5`; lan mất **~7 phút** lần này (`E404` × 8 lần
   tra trong ~5 phút đầu) — `npm view … dist.shasum` ra sha1 đúng, `dist-tags.latest` = 0.23.5.
6. Stage hai nơi như lần 2: gate `herdgate-cloud-0.23.5` (19 gói), publisher `v0.23.5` + lock của tag (20 gói); `ssh2` vá
   trùng byte 0.23.4 ở cả hai nơi; `mobile-tui-core.mjs` trùng byte; **`plugin/server/index.mjs` khác 0.23.4** — đúng,
   vì gate-identity 01/02 sửa publisher (Rule A `e2e-required`, `e2eFp` trong hello, thẻ danh tính).
7. Backup + diễn tập: archive `gate-2026-12-23T12-48-24-507Z` `verify OK: 5 entries`; `backup-pre-0.23.5/` (state, host
   key, vapid, ba `pin.conf` 0.23.4, `herdgate.service` gốc, `SHA256SUMS`); gate 0.23.5 chạy từ runtime đã stage trên
   18833/12299 từ bản sao state/khoá: `gate started (v0.23.5)`, `/healthz` 200 `ok` (cần `Host:` đúng — `hostOk`),
   `/admin` 200, `runtime/protocol/envelope.js` có `note: O(true)` (F5).
8. Đổi ghim 19:55 theo quy tắc "Hằng số": `unit-backups/0.23.5-switch-20261223-195500/` (3 unit gốc ở `root/` +
   `dropins/`, bản phẳng để lùi 30 s ở `$B/<unit>` + `$B/<unit>.d/pin.conf`); `pin.conf.0-23-4.bak` ở mỗi drop-in; unit gốc
   **và** `pin.conf` của cả ba unit đều trỏ 0.23.5 (`ExecStart=` + `WorkingDirectory=`); giấu `pin.conf` → vẫn 0.23.5;
   đặt lại; `systemd-analyze --user verify` × 3 exit 0.
9. Restart 19:50 (02:50Z): gate trước — `/healthz` 200 sau **541 ms**, `gate started (v0.23.5)`, `trusted proxy header:
   CF-Connecting-IP (env)`, hai agent `disconnected code=1001 reason="going away"` rồi nối lại trong vài giây, ba thiết bị
   SSH qua WSS xác thực lại ngay; publisher ghi `gate is restarting, retrying now` + đúng một dòng `ws error; retrying in
   1367ms`; restart hai publisher — `mobile-tui: cloud hello: room r_bd42913c`, home-tui `connected … (room r_8bf9e457,
   7 device(s), publish 5000ms adaptive→60000ms, binary ssh.data)`; **thẻ danh tính** ghi ở
   `~/.config/herdr-app/herdgate/state/identity.json`: `e2eFp` + `sshHostKeyFp` đúng dạng `SHA256:` 43 ký tự,
   `sshHostKeyFp` = `SHA256:OCMQlBohVZ/XnGDde8SiDlJcLrd3V6aQ3LbcsUuaqII` (host key của gate); 0 dòng lỗi gate/publisher
   sau restart; `https://gate.phuongnb.io.vn/healthz` → `ok`, `x-hg-build: 0.23.5`.
10. Chứng từ `rel_98a11cc_0.23.5` — **5 lần** `root-unit`: bốn lần đỏ, mỗi lần **một test khác nhau**, lần thứ năm xanh
    (1252 / 1232 / 0 fail / 20 skip). Hai nguyên nhân, không phải của bản phát hành:
    - **Thật, đã sửa** (`96109470`): `prepareTree` của `release-proof` không build `herdr-db` trong clone chia sẻ →
      `windows-cli` "a staged release carries…" `ENOENT dist/database-explorer` trên mọi cây sạch. Nay build engine
      (máy này, không `--release`) trước `npm ci` trong clone; build fail là lý do nêu tên. `release-proof.test` +1.
    - **Flake tải, đã biết** (`herdview-verify-flakes`): `agents-plugin` ×3 test khác nhau (`expected Pi inbox to process
      the saved callback` — `until()` 3,5 s; `spawnSync node ETIMEDOUT` — timeout 12 s), xanh khi chạy riêng, khi chạy cả
      họ `agents-*` song song, và xanh ngay lần đầu trên worktree sạch (`1252 / 1233 / 0 / 19`). Chờ agent sở hữu
      `plugin/agents/**` nới `until()`.
    `herdview-unit` 2052 / 2035 / 0 / 17 và `verify-full` 62 cổng 58 / 0 / 4 xanh **ngay lần đầu**. `approve …
    --environment gate` (note ≤ 200 ký tự — lần đầu bị từ chối vì dài hơn) ghi lời chủ dự án; `prove deploy` →
    `pass` (17 ms, `gate@1988057`), `prove probe` → `pass` (17/17, healthz ok); `release show`: sáu bước `pass`,
    `serving: checked`, exit 0.
11. Push (chủ dự án: "nhớ push lên hết nhé"): `main` (kèm `96109470` + runbook), tag `v0.23.5`, nhánh `rel/0.23.5`.
    Worktree `~/.cache/hg-rel-0.23.5` gỡ sau khi push; `/tmp/go` giữ cho lần phát hành sau (hoặc cài Go vào PATH lâu dài).

## Chưa phủ (nợ owner)

- Bản rời máy: chưa chọn đích, chưa push lần đầu, chưa diễn tập **qua ssh** (phần mã hoá/verify/giải mã/khởi động đã
  xanh 22/12 trên transport thay thế).
- ~~Diễn tập với tarball phát hành thật (giải nén `herdgate-cloud-<ver>.tar.gz` thay vì dựng tay cloud stage)~~ — đã phủ
  từ 0.23.3: stage gate **chính là** cloud archive giải nén (+ `npm ci --omit=dev` + `patch-ssh2`), và diễn tập chạy
  trên stage đó (0.23.3 22/12 19:00, 0.23.4 23/12 08:00). C11d/C11e phủ source và compiled stage,
  tarball-packing được cloud-release.test canh. Còn thiếu: diễn tập với **tarball npm** giải nén ra publisher
  (bước 2.3 chỉ bật gate).
- Pha C standby ấm — plan chốt cold standby đủ cho hệ 1 người dùng.
