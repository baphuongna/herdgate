# Agents tự dọn: gc chạy mình, giữ đúng `files_days`/`cache_gb`, đóng charter workstream đã kết thúc, `install` bỏ bundle cũ

Ngày 22/12/2026, sau khi chủ dự án hỏi *"các subagent có cơ chế tự dọn dẹp không"* và chốt: *"bổ sung thêm
cơ chế này, agent cũ cũng có rồi, thì mới cũng phải có để không tạo rác."*

## Hiện trạng (đo trên máy này, state dir của session `a5c35a27…`)

| Thứ | Thấy | Vì sao |
|---|---|---|
| `wt-cache/` | 758 MB | `gc.cache_gb: 5` ghi trong `teams.json` nhưng **không dòng code nào đọc** |
| `pi/` (transcript) | 321 MB | `gc.files_days: 30` cũng vậy |
| Charter | `hc-haiku-08-…` vẫn `active` dù Lead `05f9bb97` đã `gone` từ 21/12 | không đâu đặt state `closed` |
| Bundle | 26 bản, 25 MB, một bản đang dùng | `install.mjs` cố ý giữ bản cũ "cho pane chưa nạp lại" — mà không có hạn |
| `gc` | chỉ chạy khi gõ tay | README (mục "Dọn rác") hứa "code chạy mỗi ngày qua `events` và mỗi lần retire" — không có `events` nào làm |

Nguyên tắc giữ nguyên từ thiết kế cũ: **chỉ tự xoá thứ không còn là bản sao duy nhất của thông tin**
(snapshot quá hạn, nhánh đã nằm trọn trong nhánh còn giữ, file của người đã đi quá hạn, cache, bundle cũ);
**việc chưa xong** (commit trong `team/<t>/int` chưa vào `main`) chỉ được nêu tên, không bao giờ bị xoá.

## Hẹn ước

- **H1 — `install` giữ bản mới, bản vừa thay, mọi bản nạp trong 24 giờ; cũ hơn thì xoá.** Ý cũ ("cho pane
  chưa nạp lại") vẫn đúng cho một lần cài; ba lần cài trước thì không ai còn giữ. Kết quả `install` có
  `pruned: [tên]` khi có gì bị bỏ. (ticket 01)
- **H2 — `teamGc` giữ đúng ba núm đã hứa.** `files_days`: report/pack/transcript của worker đã đóng hoặc
  member đã retire, quá hạn thì đi; id sống, id mới, id không nằm trong registry đều ở lại. `cache_gb`:
  `wt-cache` trên mức thì bỏ cache **lâu không ghi nhất** trước (mtime mới nhất trong cache = lần worktree
  của nhánh ấy được gập vào cache). Nhánh `work`/`int` của workstream **đã đóng**: nằm trọn trong `main`
  thì xoá, còn commit nào chưa vào `main` thì báo `keep` kèm số commit và tên nhánh. (ticket 02)
- **H3 — Watcher tự chạy gc.** Vòng đầu của watcher, rồi tối đa mỗi giờ một lần (gc đi bộ qua file và ref);
  `gc.auto: false` để tắt, khi ấy chỉ `gc` tay. Mỗi `retire` cũng chạy một lần ngay. Lỗi trong gc không làm
  hỏng vòng quét. (ticket 02)
- **H4 — Charter đóng khi workstream kết thúc.** Lead bị **chủ dự án kết thúc** (`close`, `retire`, verdict —
  worker `closed` có log `close`, không phải auto-retire) và không còn Peer (kể cả `orphaned`) hay task chưa
  chốt → charter `closed`. Lead **chết** (pane sập, Pi thoát) hoặc bị auto-retire → charter giữ, vì
  `lead --name <team>` là đường relaunch đã thiết kế. Charter cùng nội dung chạy lại thì **mở lại** (ghi
  ngày mới), không nhân bản; charter làm/mở **sau** khi Lead đi là lượt chạy mới, không bao giờ bị đóng
  theo dấu vết của Lead cũ. Đóng ở hai nơi: `sweepMembers` của pump (khi có tin nhắn) và `teamGc` (watcher,
  mỗi giờ; `gc --dry-run` báo `would close`) — vì máy đang yên tĩnh không chạy pump, mà lệnh `charter` kế
  tiếp bị từ chối trước khi kịp. (ticket 03)
- **H5 — Không đổi hành vi an toàn hiện có**: nhánh chỉ xoá khi có `artifacts` của herdgate, không `keep`,
  không checkout, nằm trọn trong nhánh còn giữ hoặc snapshot còn hạn. `gc --dry-run` vẫn chỉ báo. (không
  ticket; được test cũ của `teamGc` giữ.)

## Vì sao không làm gì hơn

- **Không kill watcher cũ trong `install`**, không đổi — xem spec 2026-12-21 (H1 đã làm theo chiều
  watcher tự nhận).
- **Không dọn `wt-cache` theo thời gian**: cache chỉ tốn chỗ khi *quá mức*, dưới mức thì càng nhiều
  càng đỡ copy `node_modules`. Hết mức thì LRU là đúng.
- **Không xoá nhánh `int`/`work` có commit chưa vào `main` dù charter đã đóng**: đóng charter là nói
  "không ai làm tiếp", không phải "phừng bỏ commit". Chủ dự án quyết bằng tay (`git branch -D`), sau khi
  đọc dòng `keep` của `gc --dry-run`.

## Việc còn lại

- Đo lại sau một tháng: `du -sh` state dir; `gc --dry-run` không còn dòng `wt-cache is … over`.
- `cite.py` với path ngoài repo in traceback thay vì usage (đã ghi ở spec 2026-12-20, chưa sửa).
