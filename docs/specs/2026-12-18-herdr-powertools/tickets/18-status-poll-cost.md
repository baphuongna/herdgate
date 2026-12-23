# 18 — `herdgate-status` không gọi CLI `herdgate agents ls` liên tục

**Status:** needs-triage (chủ máy chọn nhịp / cách nhanh hơn). **Wave:** 3. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md). Số đo: §9 của [evaluation](../../../research/2026-12-18-herdr-powertools/README.md),
ticket [17](17-mod-resource-budget.md).

## Vấn đề

Sau khi sửa rò rỉ panel ẩn (`fbd5fbab`), `herdgate-status` vẫn là mod tốn tài nguyên nhất:

- Status bar đọc `herdgate agents ls --owner --json` mỗi **15 s** (chỉ bỏ khi `window().visible === false`,
  không bỏ khi Herdr ở sau cửa sổ khác) — mỗi lần gọi 1,7–1,8 s CPU, ~150 MB RSS, 2,4–3,5 s wall, 2 node
  (`herdgate.mjs` bọc + `plugin/agents/server/index.mjs`) ⇒ **~13 % một lõi liên tục**.
- Panel Workers, khi hiện, đọc `… ls -a` mỗi **4 s** — 574 KB JSON parse vào QuickJS, RSS app +11 MB,
  5 lần gọi/20 s ⇒ **~48 % một lõi** cộng status bar.
- Nguyên nhân gốc: `herdgate agents ls` đọc toàn bộ 324 worker trong SQLite (1,8 MB `request`) và với
  worker đang mở còn quét transcript (`parseLine`/`indexOfString`/`slice` ≈ 1,5 s CPU trên 159 MB
  `~/.claude/projects`). Node khởi động chỉ ~0,17 s CPU khi chưa có worker.

## Đề xuất (chọn một hoặc kết hợp)

1. **Cổng theo active + giãn nhịp**: status bar chỉ đọc khi `window().active !== false` (như machine-stats,
   file-editor, git-panel), giãn 15 s → 60 s (hoặc 30 s), đọc lại ngay khi mở panel / nhận lệnh / cửa sổ
   active trở lại. Panel: 4 s → 15–30 s khi hiện.
2. **Một lần đọc dùng chung**: trạng thái + panel dùng chung promise in-flight và bản đọc mới nhất (TTL),
   thay vì hai timer độc lập mỗi cái spawn một CLI.
3. **Đường nhanh cho CLI**: `herdgate agents ls --owner --json --brief` (bỏ `sessionModel`/đọc transcript,
   chỉ đọc SQLite), hoặc cache `sessionModel` ra đĩa theo stamp file để lần sau không quét lại; đo lại
   phải còn ≤ 0,3 s CPU một lần gọi.

## Acceptance (gợi ý)

- [ ] Panel ẩn: **0** tiến trình con của `herdgate-status`.
- [ ] Khi Herdr không active: không spawn `herdgate agents ls`.
- [ ] Panel hiện: tối đa 1 lần đọc trong 15 s (hoặc nhịp chủ máy chọn); app + con idle ≤ 3 % một lõi.
- [ ] Đo lại trước/sau bằng `monitor3.py` + `/usr/bin/time -v`; ghi vào §9 (hoặc §10) và ticket này.
