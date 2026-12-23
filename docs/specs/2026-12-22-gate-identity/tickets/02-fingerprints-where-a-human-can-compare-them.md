# 02 — Fingerprint ở chỗ người so được (LOW-5, LOW-6; nền cho B2)

**Status:** done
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

- [x] `herdgate status` in hai dòng fp; test so với fp tính từ `e2e-host.json` và `ssh_host_ed25519.json`
- [x] overview có `e2eFp` mỗi room và `gate.sshHostKeyFp`; `test/admin-api.test.ts` thêm case; trang admin có chỗ hiển thị
      — trường đặt tên `gate.ssh.hostKeyFp` (cạnh `enabled`/`publicPort` của leg ssh), không phải `gate.sshHostKeyFp`
- [x] PWA: test modal lần đầu, không pin khi bỏ qua, pin khi xác nhận; `host-key-changed` vẫn chặn (test cũ xanh)
- [x] chỉ fingerprint được in — không khoá riêng, không token
- [x] `npm run check` sạch; suite xanh; test mới đỏ trên code cũ

## Comments
- 2026-12-23 — đóng. `42e6bb29` (trước rebase `c6f0c8d3`; đã vào `main` bằng fast-forward).
  - Host: hello mang `info.e2eFp` (SHA-256 của khoá công khai E2E của chính máy); mỗi hello gate trả lời, publisher
    ghi `identity.json` cạnh khoá (`e2eFp`, `sshHostKeyFp` như gate nói, URL gate, room, thời gian — chỉ dữ liệu công,
    ghi bằng rename).
  - `herdgate status` (Linux): sau `systemctl status` in hai dòng `E2E host key:` và `Gate SSH host key:` từ thẻ đó
    (`src/host/identity-card.mjs`); thẻ rách/giả/từ gate cũ → dòng trống có lý do, không bao giờ in dạng khác.
  - `herdgate connect`: ghi `# herdgate: gate host key SHA256:…` ngay dưới dòng `Host …` mà nó quản lý, lấy từ hello
    của gate.
  - Gate: cả hai hello gate trả lời (agent, device) mang `sshHostKeyFp`; roster mang `e2eFp` của host; overview có
    `rooms[].host.e2eFp` và `gate.ssh.hostKeyFp` (`/v1/devices` cũng có). `e2eFp` chỉ giữ đúng một dạng `SHA256:` +
    43 ký tự base64, dạng khác bỏ cả info (như tên sai).
  - PWA: lần bắt tay đầu của một room hiện hộp thoại "So sánh mã khoá của máy này" — **Khớp — ghim** thì ghim, **Để
    sau** không ghim gì và lần nạp lại hỏi lại, **Không khớp** chặn room như khoá đổi; Esc = Để sau. Dòng trạng thái
    ghi "chưa ghim" tới khi được ghim. Thêm một điều không có trong ticket: khoá của lần bắt tay được đối chiếu với
    `e2eFp` trong roster — khác thì dừng ngay sau `e2e.reply`, **trước** `e2e.finish`, không hỏi; relay đứng giữa gate
    và tab không thể đưa ra khoá của host.
  - Trang quản trị: mã khoá E2E của từng host ngay dưới tên host; "Khoá SSH host của gate" trong bảng sự kiện gate.
  - Test: `test/host-fingerprints.test.ts` (mới, 2 case — fp tính lại từ JWK trong `e2e-host.json` bằng WebCrypto của
    Node, không dùng code publisher; thẻ chỉ có 5 trường công; restart giữ fp), `test/admin-api.test.ts` (+1 case, fp
    SSH tính từ khoá công khai gate lưu; case overview cũ mở rộng), `test/cli-connect.test.ts` (dòng comment, gate bật
    leg ssh), `test/home-tui-cli.test.ts` (+1 case, gồm thẻ rách/giả), `test/web-admin.test.ts` (+model), `test/
    web-e2e-policy.test.ts` (6 → 8 case). Tất cả đỏ trên code cũ. `npm run check` sạch.
