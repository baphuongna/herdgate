# 02 — Fingerprint ở chỗ người so được (LOW-5, LOW-6; nền cho B2)

**Status:** ready-for-agent
**Wave:** 1
**Blocked by:** —
**Blocks:** 06

## Hôm nay, đo 2026-12-22

Host đã tính fingerprint khoá Noise lúc khởi động (`plugin/server/index.mjs:552`
`fingerprint((await e2eSelfKey()).pub)`) nhưng không in ra đâu; PWA chỉ học fp từ chính kênh chưa xác thực lúc bắt
tay (`src/web/app.js:3164` `acceptReply` → pin). SSH: mọi máy chung một host key của Gate
(`src/host/cli-connect.mjs:100` `HostKeyAlias herdgate-<cloudKey>`), không có gì để so ngoài TOFU `accept-new`.
Màn hình host là kênh ngoài băng thật; trang admin (owner token) là kênh thứ hai.

## Việc

- `herdgate status` (host) in `E2E host key: SHA256:…` của room mình.
- Host `hello.info` thêm `e2eFp` (qua `asHostInfo`: ≤4 khoá, ≤64 ký tự) → gate lưu vào `hostInfo` →
  `/v1/admin/overview` có `e2eFp` mỗi room; trang admin (`src/web/admin-model.js`, `admin.js`) hiển thị.
- Gate công bố fingerprint host key SSH của chính nó trong `/v1/admin/overview` (`gate.sshHostKeyFp`); `herdgate status`
  in `Gate SSH host key: SHA256:…` (lấy qua admin API bằng owner token) để so với `docs/runbooks/vps-cutover.md` §3c.
- PWA: lần bắt tay đầu của một room hiện modal "So sánh với `herdgate status` trên host" — chỉ pin sau khi người
  dùng xác nhận; `host-key-changed` giữ chặn cứng (`app.js:3601-3608`).
- `herdgate setup` ghi thêm một dòng comment vào khối `Host`: `# herdgate: gate host key SHA256:…`.

## Acceptance

- [ ] `herdgate status` in hai dòng fp; test so với fp tính từ `e2e-host.json` và `ssh_host_ed25519.json`
- [ ] overview có `e2eFp` mỗi room và `gate.sshHostKeyFp`; `test/admin-api.test.ts` thêm case; trang admin có chỗ hiển thị
- [ ] PWA: test modal lần đầu, không pin khi bỏ qua, pin khi xác nhận; `host-key-changed` vẫn chặn (test cũ xanh)
- [ ] chỉ fingerprint được in — không khoá riêng, không token
- [ ] `npm run check` sạch; suite xanh; test mới đỏ trên code cũ

## Comments
