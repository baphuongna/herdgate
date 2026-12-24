# 14 — Cài `agent-usage` thì tự thêm phần đọc quota

**Status:** done. **Wave:** 3. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md). Báo cáo chủ máy (2026-12-23): app Herdr không hiện limit vì thiếu
helper Claude statusLine, Pi extension và các công tắc online check.

## Thay đổi — `bin/mods.mjs`

Khi `herdgate mods install` / `update` chứa gói `agent-usage` (kể cả trong live list), sau khi
copy mod thì `setupQuota()` tự thêm những phần mod cần để đọc quota:

- **Claude Code:** thêm `statusLine` vào `~/.claude/settings.json` (hoặc `CLAUDE_CONFIG_DIR`) nếu
  chưa có, trỏ tới `mods/agent-usage/claude-statusline.mjs`. Không ghi đè statusLine của người
  dùng; command đã bọc bằng `--` giữ nguyên. Lần sửa đầu tiên giữ bản cũ
  `settings.json.bak-herdgate`; file không hợp lệ JSON thì để nguyên, không ghi.
- **Pi:** copy `pi-quotas.js` vào `PI_CODING_AGENT_DIR/extensions/` (mặc định
  `~/.pi/agent/extensions/`), không copy nếu đã giống hệt; bản khác được thay và giữ bản cũ
  `pi-quotas.js.bak-herdgate`.
- **Online checks:** bật `agent-usage.codexQuotaNetwork`, `agent-usage.agyQuotaNetwork`,
  `agent-usage.copilotQuotaNetwork`, `agent-usage.piQuotaNetwork` trong `shared.json` nếu chưa
  đặt; khoá đang `false` (người dùng đã tắt) giữ nguyên.
- `--dry-run` chỉ in "would …", không ghi file nào; `--json` thêm `report.quota`; env
  `CLAUDE_CONFIG_DIR` / `PI_CODING_AGENT_DIR` được tôn trọng (hỗ trợ `~`). Output thêm các dòng
  `quota: …` (lần chạy lại in "nothing to change").
- Test dùng HOME tạm riêng nên không chạm cấu hình thật.

Tài liệu: `README.md`, `herdapp/README.md`, `herdapp/docs/usage.md`,
`herdapp/docs/agents/usage.md`, `src/host/cli-help.mjs`.

## Đồng bộ UI

- `settings-subscriptions.js` (bản trong `agent-usage`, đồng bộ sang `herdgate-settings` bằng
  `python3 herdapp/docs/check-shared.py --sync-usage`, và đã chép vào hai mod đã cài trong
  `~/.config/herdr-app/mods/`) ghi rõ `herdgate mods install` / `update` tự thêm Claude
  statusLine, tự copy Pi extension và tự refresh bản copy; captions nhắc `CLAUDE_CONFIG_DIR` /
  `PI_CODING_AGENT_DIR` khi hai biến này được đặt, giữ nguyên hướng dẫn thủ công và Copy buttons
  cho cấu hình riêng.
- Live list `herdgate mods`: bước `quota helpers` được thêm vào progress steps (bar, dòng
  `next:`, trạng thái done/skipped) để UI không bỏ sót phần việc auto-setup.

## Kiểm chứng

- `node --test test/mods.test.ts`: **28/28 pass** (thêm 3 test cho auto-setup: tạo file backup,
  giữ statusLine riêng/tắt online, dry-run + env override, lỗi file JSON; test live list kiểm tra
  thêm step `quota`).
- `herdapp`: `node --test packages/agent-usage/mods/agent-usage/{subscriptions,settings}.test.mjs
  packages/herdgate-settings/mods/herdgate-settings/settings.test.mjs` — **52/52 pass**;
  `python3 herdapp/docs/check-shared.py` — exit 0.
- `npm run check` (tsc): pass.
- Trên home thật (`~/.config/herdr-app`, app đang đóng): đã chạy `setupQuota` — thêm `statusLine`
  (backup `~/.claude/settings.json.bak-herdgate`), copy `~/.pi/agent/extensions/pi-quotas.js`, bật
  3 khoá online trong `shared.json`. Collector `--limits --codex-quota-network` đọc được Codex
  (0% / 99%); `--agy-limits --agy-quota-network` đọc được Agy (0% / 12.78%). Claude chờ phiên
  Claude Code gửi message (token đã hết hạn 21/12) mới có cache.
- `herdr-app` chưa chạy lại nên widget/dashboard sẽ thấy limit ở lần mở kế tiếp; Pi cần `/reload`.

## Bổ sung — Pi online quota (z.ai / OpenAI Codex)

Sau khi đối chiếu với `herdgate usage --json` (herdview), app bổ sung kênh đọc quota Pi để phủ
ngang các nguồn đang có: z.ai (5 giờ + tháng tools) và Pi OpenAI Codex (5 giờ + tuần). Cờ
`--pi-quota-network` (khoá `agent-usage.piQuotaNetwork`, bật sẵn khi cài/update như 3 khoá trên)
đọc `auth.json` của Pi, gọi endpoint chính thức, chỉ lưu `provider/source/at/plan/fiveHour/week/month`
vào `agent-usage.piSources`; token và account ID không rời bộ nhớ. Dashboard, sidebar và remote
đều dùng chung `beginPiCheck`; `subscriptionReadings`/`weekView`/`subscriptionRows` hiển thị
cửa sổ tháng của z.ai; **Subscriptions → Pi online quotas** có công tắc và trạng thái kiểm tra
riêng. Test: `pi-network.test.mjs`, `pi-quota.test.mjs`; đọc thử endpoint thật trả
z.ai (5h/tháng) và Codex (5h/tuần) như herdview.
