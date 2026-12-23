# 06 — sshd chạy trên host, Gate chỉ relay; danh tính có chữ ký (HIGH-2, MEDIUM-5, B2, B3)

**Status:** ready-for-agent
**Wave:** 3
**Blocked by:** 07
**Blocks:** —

## Hôm nay, đo 2026-12-22 (`../README.md` §2)

SSH chấm dứt ở Gate (`src/cloud/sshd.ts`), byte sang host là `ssh.open`/`ssh.data` plaintext, mọi client pin một host
key của Gate (`src/host/cli-connect.mjs:100`). Đây là đường **duy nhất** của Herdr TUI/app tới máy khác. Thiết kế dưới
là của review 19/12 (bài 05 §4.2–4.3, §4.6–4.7) đọc lại trên cây hôm nay; chưa gì được dựng. Quyết định có làm hay không
là của chủ dự án: 1–2 tuần, đổi wire trên agent leg, rollout theo room.

## Việc

1. **Wire:** `ssh.raw.open{sid}`, `ssh.raw{sid, b64}` (frame binary sau data-plane #06), `ssh.raw.close{sid}` trên agent
   leg; host trả `ssh.raw.ready{sid}` sau KEX. Vào bảng hình (`src/protocol/envelope.ts`) và `test/frame-shapes.test.ts`.
2. **Host:** ssh2 `Server` + `injectSocket(duplex)`, **không** mở cổng (Windows cũng qua duplex); host key per host
   `ssh_host_ed25519.json` (0600) cạnh `e2e-host.json`; sau auth host gọi đúng
   `ssh.handle(device, {op:"ssh.open", ch, cmd})` — bridge T1 dùng lại 100% (allowlist `hc`, `READ_METHODS`, pacer).
3. **Device auth tại host:** roster trong `room.update` mang nửa public `sshKeys`; đề nghị leg relay chỉ nhận
   publickey (bỏ password trên leg này, để không đưa `secretHash` về host). Gate ký roster (`rosterSig`) để host không
   tin mù `device` trong frame.
4. **Gate:** `HERDGATE_SSH_MODE=terminate|relay`. Relay = admission (trần tunnel mỗi key/tổng, supersede, revoke) rồi
   pipe byte. `sshd.ts` giữ đường cũ cho host không có capability `ssh-host-sshd`.
5. **Danh tính (B2):** Gate Key `gate_ed25519.json` (0600 cạnh state, `HERDGATE_GATE_KEY_FILE`); host `hello.info` mang
   `identity{roomId, hostName, sshHostPub, e2ePub, caps, issuedAt}` + `selfSig` (host ký bằng khoá e2e của mình — neo
   1); Gate ký `certSig` (neo 2) và trả qua `GET /v1/room/:id/identity` (device auth); đổi `sshHostPub`/`e2ePub` →
   `pending` tới khi owner duyệt (`/v1/admin/identity/approve`); `herdgate setup/status` in `Gate key:`;
   `herdgate-via` ghi `HostKeyAlias herdgate-<roomId>` + known_hosts từ bản đã ký → hết TOFU trên TUI. Device kiểm cả
   hai chữ ký: `certSig` bắt định tuyến sai, `selfSig` chống Gate bị lấy khoá.
6. **Compat:** host cũ + Gate mới → không có identity, device thấy "chưa chứng nhận" (cảnh báo, chạy); Gate cũ + host
   mới → bỏ qua; relay chỉ khi cả hai mới. `scripts/gate-backup.mjs` `ENTRIES` thêm `gate_ed25519.json` nếu tách khỏi
   state dir.
7. **Docs:** `DESIGN.md` §5, `DEPLOY.md`, `docs/runbooks/gate-migration.md` viết đúng mô hình mới; runbook ghi lệnh lùi.

## Acceptance

- [x] quyết định của chủ dự án ở Comments: làm / không làm / làm sau (và vì sao) — **làm**, đợt riêng, sau [07]
- [ ] test: sshd-on-host qua duplex (như `test/ssh.test.ts`, auth tại host); fixture MITM (Gate thay host key) → client
      báo mismatch; fixture "Gate có `gateSK`, không có `hostSK`" → device từ chối; pacer/rate test của data-plane giữ
      nguyên
- [ ] compat matrix host cũ/mới × Gate cũ/mới — mỗi ô một test
- [ ] máy này: một room chạy relay (journal thấy `ssh.raw`), Herdr TUI + điện thoại nối qua, journal gate không còn
      `ssh.data` plaintext trên room đó; `/healthz` 200; lùi = `HERDGATE_SSH_MODE=terminate` + restart
- [ ] docs ở mục 7 xong; `npm run check` sạch; suite xanh

## Comments
- 2026-12-23 — **quyết định của chủ dự án: làm** (theo đề nghị của agent sau khi ticket được mô tả lại). Điều
  kèm theo: **một đợt riêng**, không trộn với việc khác, và bắt đầu **sau khi** bản phát hành mang gate-identity
  01–04 đã chạy ổn trên máy nhà — cổng đó là [07](07-ship-gate-identity-and-let-it-run.md) (`Blocked by: 07`;
  01 và 02 đã `done` nên không còn chặn). Vì sao: đây là sửa thật cho leg SSH — đường duy nhất của Herdr TUI/app
  tới máy khác; 1–2 tuần, đổi wire trên agent leg, rollout theo room. Trong lúc chờ, rủi ro còn lại không đổi:
  Gate chấm dứt SSH nên đọc được byte SSH của mọi room, và mọi client pin một host key của Gate. Đã giảm một
  phần từ 01 + 02: host từ chối payload trong sáng khi device đã có session, và người dùng có chỗ so mã khoá.
