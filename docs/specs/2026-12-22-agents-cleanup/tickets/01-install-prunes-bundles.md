# 01 — `install` giữ bản mới, bản vừa thay, bản trong 24 giờ; bỏ bản cũ hơn

**Status:** done
**Wave:** 01
**Blocked by:** —
**Blocks:** —

`install.mjs` cố ý không xoá bundle cũ: "Older releases remain in place for already-running panes and
hooks" (this@bc3f7935:plugin/agents/server/install.mjs:211). Không có hạn: 22/12/2026 có 26 bản, 25 MB,
một bản đang dùng.

## Acceptance

- [x] `pruneBundles(root, keep, { now, graceMs = 24h, list, stat, remove })`: mọi thư mục khớp
  `releaseName` không nằm trong `keep` và được nạp quá `graceMs` thì xoá; trả tên đã xoá
  (this@bc3f7935:plugin/agents/server/install.mjs:233). `list` lỗi (không có `root`) → không có gì.
- [x] `install` gọi sau khi link và ghi loader/shim: `keep = [path, current?.plugin_root]`
  (this@bc3f7935:plugin/agents/server/install.mjs:220); kết quả có `pruned` khi không rỗng.
- [x] Test: `agents-install.test.ts` "install prunes the bundles it no longer needs…" — ba bản cũ, một
  bản vừa thay, một bản 2 giây, một `staging` và một `bundle-short` không khớp `releaseName`: chỉ bản
  cũ đi; `graceMs` trong vòng ngày thì không gọi `remove`.

## Out of scope

- Dọn bundle khi **không** cài (không có lúc nào khác biết pane nào còn giữ bundle nào).
