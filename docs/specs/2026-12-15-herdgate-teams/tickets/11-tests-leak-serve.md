# 11 — Tests leak `serve` publisher processes, and temp directories

**Status:** done — guard + teardown theo môi trường tiến trình (`test/serve-lineage.helper.ts`), cuộc đua được đặt tên; xem Comments 22/12 tối.
**Wave:** —
**Blocked by:** —
**Blocks:** —

Found on 2026-12-17: four `node …/plugin/server/index.mjs serve` processes, started on 2026-12-16 at 09:09:54, 09:10:12,
09:25:25 and 09:26:34, alive for a day until killed by hand. Each carried `HERDGATE_PUBLISHER_CHILD=1` and a state
directory under a test's temp directory: one `/tmp/hg-watchdog-R9NqZ9` (`test/publisher-watchdog.test.ts`), three
`/tmp/hg-selfpath-*/with space x/state` (`test/self-path.test.ts`). Re-parented to `systemd --user`, no socket, no
open file — idle, but alive, and in the cgroup of `herdgate-home-tui.service` because every Herdr pane is in it. Not
every run leaks: the full suite of 2026-12-17 left none. Both tests kill by the pids in `publisher.pid` and
`publisher.supervisor.pid` in `finally`; which process escapes is not yet known.

Temp directories: 189 `/tmp/hg-*` directories from the last two days, none referenced by a process. The tests that
leave theirs are not yet named.

## Acceptance

- [x] Red test first: a guard in each test's teardown that fails the test when a process with `HERDR_PLUGIN_STATE_DIR`
  under its temp directory survives; the leak reproduced, or the race named, before the fix.
      → cuộc đua đặt tên ở Comments 22/12 tối; trạng thái rò rỉ dựng **tất định** trong `test/serve-lineage.test.ts`
      (bài 1: publisher không file nào tên → teardown cũ để nó sống) trước khi đổi teardown của hai test.
- [x] The teardown stops what the test started whatever the pid files say (the stop file, then the supervisor, then
  its process group) and waits for the exits.
      → `stopServeLineage`: file stop → chờ supervisor tự dừng → tín hiệu cho phần còn lại (supervisor trước,
      publisher sau; nhóm tiến trình khi nó là trưởng nhóm), mỗi bước quét lại theo môi trường trong
      `/proc/*/environ` → chờ exit → xoá marker. `assertServeLineageEnded(dir, failure)` trong `finally` của cả
      bốn test (`publisher-watchdog` ×3, `self-path` T2): còn ai sống thì fail, kèm pid.
- [x] After the whole root suite, `pgrep -f "server/index.mjs serve"` names only the service's own processes, and
  the two tests leave no `/tmp/hg-*` behind. For triage: whether the other 187 directories are worth a ticket of
  their own.
      → 22/12 22:31–22:43, root suite trên `main` với guard (1206 test): chỉ pid 3411196 của
      `herdgate-home-tui.service`; 0 thư mục `/tmp/hg-*` mới (51 → 51; mục mới duy nhất là file log của chính lần
      chạy). 187 thư mục cũ đã đóng ở ticket 03 của agents-risk-review (331 → 331).

## Comments

- 2026-12-22 chiều — đo lại, và phần thư mục đã đóng ở `docs/specs/2026-12-22-agents-risk-review/tickets/03-tmp-leftovers.md` (done): năm test sót cleanup đã sửa (`quota`, `strike-scope`, `trusted-proxy-default`, `publisher-restart-line`, `ssh-bridge`); sau một lần chạy **toàn bộ** root suite (1194 test, 0 fail) `/tmp/hg-*` không tăng (331 → 331). Hai test này (`publisher-watchdog`, `self-path`) không để lại thư mục trong lần đó. Phần `serve` mồ côi **còn mở**: trong 2 lần chạy suite ngày 22/12 (32 test tích hợp buổi trưa, full suite buổi chiều) `pgrep -f "server/index.mjs serve"` chỉnamed process của service; chưa đủ 3 lần để đóng theo điều kiện của ticket 03, và guard/teardown theo Acceptance chưa viết. Trạng thái giữ `needs-triage` để người triage quyết: viết guard hay đóng sau lần chạy thứ ba.
- 2026-12-22 tối — **cuộc đua, đặt tên trước khi sửa** (đọc `plugin/server/index.mjs` `supervisorLoop`): supervisor
  `spawn` publisher (dòng ~364) **rồi mới** `writeFileSync(pidPath)` (dòng ~384); giữa hai thời điểm đó publisher mới
  không có file nào tên nó. Teardown cũ (`forceStop` ở `publisher-watchdog`, khối `finally` ở `self-path`) đọc file →
  SIGKILL pid trong file → SIGKILL supervisor → 200 ms → xoá marker. Rơi đúng vào khoảng đó: nó giết pid *chết*
  (file còn tên publisher cũ) và giết supervisor, còn publisher mới — không file nào tên, và bản thân nó không bao
  giờ đọc marker stop — sống tiếp, mồ côi về `systemd --user`, mang `HERDGATE_PUBLISHER_CHILD=1`. Đó là đúng hình
  dạng bốn tiến trình tìm thấy 17/12. Lần chạy sạch thì teardown không rơi vào khoảng đó — nên "không phải lần nào
  cũng rò".
  - Dựng tất định (`test/serve-lineage.test.ts`): một publisher mang state dir của test, **không** có file pid
    (`HERDGATE_PUBLISHER_CHILD=1`, `detached` như supervisor làm) → `serveLineage(dir)` thấy nó, file thì không →
    teardown cũ (`killByTheFiles`, nguyên văn) để nó sống → `stopServeLineage` kết thúc nó. Bài khác: supervisor +
    publisher thật, giết publisher rồi dừng ngay khi respawn đang trên đường; dừng lúc đứng yên (supervisor tự dừng,
    xoá cả hai file pid); dừng khi supervisor chưa kịp thấy marker (tín hiệu: supervisor trước, publisher sau);
    publisher giữ thêm một con trong cùng nhóm tiến trình (tín hiệu nhóm chạm tới con).
  - Vì sao teardown cũ không thấy: nó tin file pid. Teardown mới tin môi trường tiến trình — thứ không thể thiếu
    ở một tiến trình do `serve` sinh ra (`HERDR_PLUGIN_STATE_DIR` truyền cho mọi đứa con), không phụ thuộc thời điểm
    supervisor ghi file.
  - Trong `finally`, một throw sẽ **thay** lỗi của thân test, và node:test chỉ hiện một lỗi cho một test (đo: lỗi
    `after` hook bị nuốt khi thân test cũng fail) → `assertServeLineageEnded(dir, failure)` gộp hai lỗi vào một
    thông điệp khi cả hai cùng hỏng; khi rò thì giữ nguyên thư mục (publisher.log là chứng cứ).
  - Lần chạy root suite 22:31 còn **2 test đỏ không liên quan** (`mods.test.ts`: hai bài ghim cứng `0\.23\.2` trong
    bảng — vỡ từ lúc bump 0.24.0 (số sau đó đổi thành 0.23.4), nay dùng `PKG_VERSION`); đã sửa, lần chạy lại ở ngay dưới.
  - **23:43–23:58, root suite lần hai trên `main`** (sau khi sửa `mods.test.ts`): **1206 test / 1187 pass / 0 fail /
    19 skipped**, 876 s. `pgrep -f "server/index.mjs serve"` chỉ còn pid 3411196 của `herdgate-home-tui.service`;
    `/tmp/hg-*` 64 → 64 (mục mới duy nhất là file log của chính lần chạy); không còn `watcher.mjs`/`runner.mjs` nào
    của registry test. Đóng theo đủ ba ô Acceptance.
