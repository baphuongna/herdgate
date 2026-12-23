# 05 — Bridge cũ và TCP edge về hưu (MEDIUM-4, G5)

**Status:** wontfix
**Wave:** 2
**Blocked by:** —
**Blocks:** —

## Câu hỏi cho chủ dự án (duy nhất)

Có app SSH **native** nào (điện thoại, laptop) đang nối thẳng cổng TCP của một edge, hoặc cổng 2299 của một gate ở đâu
đó, không? PWA, `herdgate-via --tunnel` và Herdr app đều đi `/v1/ssh/ws` hoặc hostname TCP của cloudflared
(`ssh-tun.phuongnb.io.vn`). Gate không ghi log mở tunnel (`src/cloud/legs/ssh-ws.ts` im lặng), nên từ journal không
thấy được một edge trên VPS khác. Trả lời **"không"** → retire theo danh sách dưới. Trả lời **"có"** → không retire
edge; mở ticket "củng cố" theo `../README.md` §4, ticket này thành `wontfix`.

## Hôm nay, đo 2026-12-22 (`../README.md` §2; gate-deep-analysis G5)

Bridge: hello bằng account token (`src/cloud/legs/bridge.ts:73-74`, `src/cloud/ssh-bridge.ts:16`), `advertise` tự khai
và thắng địa chỉ thật của mọi device (`legs/bridge.ts:83-90`, `src/cloud/legs/device.ts:177`), strike key chung
`"bridge"` (`legs/bridge.ts:104`). 0 lần nối trong 7 ngày journal. Edge: trần tổng 6 kìm bởi trần tunnel mỗi key
(`src/cloud/ssh-tcp-edge.ts:35-36`); không chạy ở đây.

## Việc — retire (khi câu trả lời là "không")

**Gate:** xoá `src/cloud/ssh-tcp-edge.ts`, `src/cloud/ssh-bridge.ts`, `src/cloud/legs/bridge.ts`; upgrade
`/v1/bridge/ws` (`src/cloud/gateway.ts:183`); `BridgeConn`/`ctx.bridges` (`src/cloud/context.ts:148`); vòng `advertise`
trong hello device (`legs/device.ts:177`); ba frame `bridge.*` trong bảng hình (`src/protocol/envelope.ts:93-95`) và
`encode/decodeBridgeBinary`; `sshPublicPort`/`HERDGATE_SSH_PUBLIC_PORT` (`src/cloud/main.ts:19,80`,
`gateway.ts:67`); các tunable edge/bridge (`src/cloud/tunables.ts`); edge simulator `src/dev/main.ts` (`npm run edge`)
cùng `HERDGATE_EDGE_*`, `HERDGATE_TCP_EDGE_*` (`docs/ENVIRONMENT.md:38-39,110,117-120`,
`scripts/env-descriptions.json`). `VirtualSshSocket` (`legs/virtual-socket.ts`) **giữ** — `/v1/ssh/ws` dùng.

**CLI, đóng gói:** `package.json` scripts `edge`, `ssh-bridge`, `ssh-tcp-edge` (`:16,22,23`) và `files` (`:77`);
`scripts/build-release.sh:26,34`; `templates/herdgate-tcp-edge.service`, `templates/cloud/herdgate-cloud-edge.service`,
`templates/cloud/compose.env.example`, `templates/cloud/README.md` (mục edge).

**Host:** `plugin/server/ssh.mjs:360` (xoá `HERDGATE_BRIDGE_TOKEN` khỏi env con) — vô hại nếu giữ; xoá cho hết dấu vết.

**Test, tool:** xoá `test/ssh-bridge.test.ts`, `test/ssh-bridge-binary.test.ts`,
`test/ssh-bridge-backpressure.test.ts`; gỡ phần edge/bridge khỏi `test/cloud-release.test.ts`, `test/frame-shapes.test.ts`,
`test/ssh-ws.test.ts`, `test/tunnel-slow-reader.test.ts`, `test/uplift.test.ts`, `test/tools/gate-data-bench.mjs` (giữ
mode ssh-ws), `scripts/bench-mobile-tui.mjs`.

**Tài liệu:** `README.md:18,114,383,427`, `DEPLOY.md` (mục "Deploy the tokenless TCP edge on a VPS"), `GLOSSARY.md`
("TCP edge"; "Bridge" chỉ còn nghĩa Herdr bridge), `DESIGN.md`, `docs/ENVIRONMENT.md`. Viết lại một đoạn: điện
thoại/laptop tới SSH bằng cách nào (PWA; `herdgate-via --tunnel`;
`cloudflared access ssh --hostname ssh-tun.phuongnb.io.vn --url localhost:2222`).

**Máy nhà:** không có gì để gỡ (không bridge/edge đang chạy). `HERDGATE_SSH_TUNNELS_PER_IP=24` trong
`~/.config/systemd/user/herdgate.service.d/20-ip-sharing.conf` nâng vì edge — để tới 06 rồi bỏ.

## Acceptance

- [x] câu trả lời của chủ dự án ghi ở Comments; "có" → `wontfix`; ticket củng cố **không mở** (23/12: VPS đã hết hạn, không còn gì chạy — chủ dự án: tạm đóng)
- [ ] `rg -n 'bridge\.open|/v1/bridge/ws|ssh-tcp-edge|startTcpEdge|HERDGATE_TCP_EDGE' src bin templates scripts test package.json` → 0 dòng
- [ ] archive cloud (`scripts/build-release.sh`) không còn `ssh-tcp-edge.js` và service edge; `test/cloud-release.test.ts` xanh
- [ ] README/DEPLOY/GLOSSARY/ENVIRONMENT không còn hứa edge
- [ ] `npm run check` sạch; suite xanh; số test giảm đúng bằng số file xoá

## Comments
- 2026-12-23 — **câu trả lời của chủ dự án: "có nhưng do VPS hết hạn rồi, bạn có thể tạm đóng phần đó".** Đã từng có app
  SSH native nối một edge trên VPS khác; VPS đó hết hạn, hiện không edge/bridge nào chạy. Trả lời "có" → ticket này
  `wontfix` theo luật ở trên, và theo lời "tạm đóng" thì **chưa retire**: ba ô còn lại (xoá code, archive, tài liệu)
  không thực thi, giữ nguyên tới khi chủ dự án mở lại. Nếu mở lại: vẫn retire theo danh sách ở "Việc" (code không
  đổi), hoặc củng cố theo `../README.md` §4 nếu có edge mới. Rủi ro còn lại trong lúc chờ: `/v1/bridge/ws` chỉ nhận
  hello bằng account token của chủ (`src/cloud/legs/bridge.ts:73`) — kẻ không có token không dùng được; TCP edge
  không chạy ở đây. `HERDGATE_SSH_TUNNELS_PER_IP=24` (nâng vì edge) vẫn để, gắn với 06.
- 2026-12-23 chiều — **gỡ nốt ingress `ssh-tun` khỏi máy nhà** (chủ dự án: "dọn nó luôn" sau khi soát thấy cửa TCP mồ côi):
  xoá rule `ssh-tun.phuongnb.io.vn → tcp://localhost:2299` khỏi `~/.cloudflared/herdgate.yml` (giữ backup
  `herdgate.yml.bak-before-ssh-tun-removal-20261223-144108`), `cloudflared tunnel ingress validate` → OK,
  `systemctl --user restart herdgate-tunnel.service` → active, 3 kết nối registered; `https://gate.phuongnb.io.vn/healthz`
  → 200, `x-hg-build: 0.23.4`; DNS `ssh-tun.phuongnb.io.vn` giờ NXDOMAIN (DoH Cloudflare Status 3); gate vẫn nghe
  `127.0.0.1:2299` (loopback) và `:8833`; `ss -tnp` không có peer nào tới 2299. Trước đó journal 1/11–23/12 có 450
  dòng SSH `from 127.0.0.1/::1` chỉ trong 18–20/11, từ 21/11 tới nay 0 — không client nào dùng cửa này.
  Ghi chú: sshd vẫn nghe `127.0.0.1:2299` (cùng process sshd với WS leg) nhưng không còn đường công khai;
  `/v1/ssh/ws` là đường SSH duy nhất từ ngoài. Đã sửa comment `herdgate.service.d/30-ssh-loopback.conf` và dòng
  "Đường đang dùng" ở `../README.md`.
