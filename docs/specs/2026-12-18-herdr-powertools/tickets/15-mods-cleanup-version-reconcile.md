# 15 — Dọn code chết trong mods, legacy setup-host và đồng bộ version home/repo

**Status:** done. **Wave:** 3. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md). Báo cáo chủ máy (2026-12-23): review lại tính năng Agent Usage và
tìm "zombie" trong mods.

## Kết quả review

- `agent-usage` không có zombie nghiêm trọng: shared key, icon, docs và test đều khớp.
- Code chết thật: `pace.js` `PACE_SEGMENTS`, `usage-agents.js` `agentName`, `main.js` import
  `image` không dùng.
- Export chỉ dùng nội bộ trong file: `HALF_HOUR`, `KINDS`, `PACE_TIGHT_AT`, `sameWindow`,
  `REMOTE_CHUNK`, `fnv`, `ICON` (giữ `needsGit` exported vì `sh.js` là file dùng chung thể byte
  với 11 mod khác).
- Legacy còn trong home: `mods/herdgate`, `mods/tabs-herdgate`, `layouts/herdgate-main.json`,
  panel id `herdgate` trong shared `workspace.panels`.
- Version home lệch repo: home cài bản metadata `0.24.0` (bản bump đã rollback) trong khi
  package/bundle là `0.23.4` → mọi mod báo "new version" giả.

## Thay đổi

- Xóa 3 mẩu code chết và bỏ `export` các hằng/hàm chỉ dùng nội bộ; sync `usage-agents.js`,
  `model-rules.js`, `usage-icon.js`, `subscriptions.js` sang `herdgate-settings` bằng
  `python3 herdapp/docs/check-shared.py --sync-usage`.
- `bin/mods.mjs`:
  - `LEGACY_MODS`: thêm `herdgate`, `tabs-herdgate` → `herdgate-mods`;
  - `LEGACY_LAYOUTS`: thêm `herdgate-main` → `herdgate-mods`;
  - `cleanLegacy()` dọn layout cũ cả `.state/<layout>.json`, chỉ xóa mod của layout cũ khi layout
    mới đã có trong home và Herdr không còn hiển thị layout cũ; khi Herdr đóng thì xóa thêm panel
    id `herdgate` khỏi shared `workspace.panels` (app đang mở giữ shared.json trong bộ nhớ nên ghi
    đè lại — lần `update` sau khi đóng app sẽ dọn nốt);
  - `mods update` không kéo các legacy map phi-package vào danh sách cập nhật;
  - `mods.d.mts`: thêm `quota` vào `Step.what`.
- Home thật `~/.config/herdr-app`:
  - sync nội dung `agent-usage` và `herdgate-settings` theo repo (kể cả bản `0.23.4`);
  - đổi `mod.json` của 23 mod đã cài về `0.23.4`;
  - xóa `mods/herdgate`, `mods/tabs-herdgate`, `layouts/herdgate-main.json` (backup:
    `~/.local/state/herdgate/mods-zombie-backup-20261223.tgz`).

## Kiểm chứng

- `node --test test/mods.test.ts`: **29/29 pass** (thêm test dọn legacy setup-host, dry-run, giữ
  mod/layout khi Herdr đang hiển thị `herdgate-main`, và dọn panel id `herdgate`).
- `node --test herdapp/packages/agent-usage/mods/agent-usage/*.test.mjs
  herdapp/packages/herdgate-settings/mods/herdgate-settings/settings.test.mjs`: **361 pass, 8
  skipped, 0 fail**.
- `python3 herdapp/docs/check-shared.py` exit 0; `npm run check` pass;
  `herdr-app check` cho `agent-usage` và `herdgate-settings` pass.
- Home sau dọn: 23/23 mod đã cài, mọi `installedVersion` = `0.23.4`, chỉ
  `database-explorer` còn `differs` do WIP chưa cài.
