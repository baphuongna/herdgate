# 03 — `/tmp` sau mỗi lần chạy suite: 152 thư mục, và những cái mới sinh ra trong lúc review

**Status:** done
**Wave:** —
**Blocked by:** —
**Blocks:** —

Từ `docs/specs/2026-12-15-herdgate-teams/tickets/11-tests-leak-serve.md` (vẫn `needs-triage`), mở rộng bằng đo
mới ngày 22/12 chiều.

## Đo

- `/tmp/hg-*`: **152 thư mục** (đếm `ls -d /tmp/hg-*/`), cộng thêm vài file `.log` (`hg-app*.log`). Ticket 11
  đếm 189 hồi 17/12 — con số này trôi theo lần chạy suite, không phải rác cố định.
- Sinh ra **trong** phiên review này, không phải từ code herdgate: `/tmp/hg-scope-*` (13:42 → 14:08, chín cái) do
  `test/strike-scope.test.ts:31` — `mkdtempSync(join(tmpdir(), "hg-scope-"))` trong helper `twoDevices()`, và file
  test **không có** `after`/`afterEach`/`rmSync`/`cleanup` nào (`grep -E "after|rmSync|cleanup"` → 0 khớp). Mỗi
  lần file test chạy là một thư mục ở lại, mãi mãi.
- `hg-restart-line-*` (13:39) cùng kiểu.
- **Chưa thấy** process `serve` mồ côi lúc 22/12 14:30: `pgrep -af "server/index.mjs serve"` chỉ ra
  `/home/bom/apps/herdgate-release/v0.23.2/…` (MainPID của `herdgate-home-tui.service`, đúng chủ). Triệu chứng
  của ticket 11 (bốn `serve` re-parented sang `systemd --user`, `HERDGATE_PUBLISHER_CHILD=1`, state trong
  `/tmp/hg-*`) **không tái hiện** trong lần chạy 32 test tích hợp 22/12 (dù các test đó là Herdr/Pi, không phải
  publisher).

## Cần phân loại trước khi sửa

1. **Test nào** để lại `/tmp/hg-*`: `strike-scope` đã xác định; quét toàn bộ `mkdtempSync(join(tmpdir(), "hg-…` để
   lập danh sách (ước lượng nhanh: `grep -rn 'mkdtempSync' test/*.ts | wc -l`).
2. **Có phải lỗi không**: thư mục rỗng vài chục KB trong `/tmp` (tmpfs, mất khi reboot) khác với process sống một
   ngày như ticket 11. Cần quyết: dọn bằng `after()` trong từng test, hay một helper dùng chung
   (`makeTempDir(t)` đăng ký cleanup)?
3. **`serve` mồ côi** (phần nặng của ticket 11): tái hiện được không; nếu không tái hiện trong 3 lần chạy suite,
   đóng phần đó với ghi chú "không tái hiện, giữ guard" hoặc tự động thêm guard `pgrep` vào teardown.

## Acceptance (đề xuất, chốt sau khi phân loại)

- [x] Danh sách test để lại `/tmp/hg-*`, kèm cách sửa cho từng cái (hoặc một helper chung). → 5 file, xem Comments.
- [ ] Sau một lần chạy root suite: `ls -d /tmp/hg-*/` không tăng (đo trước/sau bằng số). → 331 → 331, xem Comments.
- [ ] Phần `serve` mồ côi của ticket 11: hoặc tái hiện + guard, hoặc đóng với bằng chứng "không tái hiện". → 1 lần chạy: không tái hiện; ticket tự yêu cầu 3 lần → **còn 2 lần**, giữ ở ticket 11.
- [x] Cập nhật `docs/specs/2026-12-15-herdgate-teams/tickets/11-tests-leak-serve.md` (trạng thái + số đo mới)
      thay vì để hai ticket nói cùng một chuyện.

## Comments

- Không phải rủi ro bảo mật: `strike-scope` chỉ tạo thư mục rỗng chứa `state.json` của test.
- Liên quan: ticket 11 (`docs/specs/2026-12-15-herdgate-teams/tickets/11-tests-leak-serve.md`),
  `../advisor-report.md` §"Việc đáng làm" mục 4.

- 2026-12-22 chiều — phân loại xong, bằng số đo trên máy này (305 thư mục lúc bắt đầu, 1,8 GB; `hg-quota-state` chiếm 152):
  - `test/quota.test.ts:73` (`hg-quota-state `, 152 thư mục — mỗi lần gọi `urls()` một cái) → `t.after(rmSync)`, cùng kiểu `home()` ở dòng 20 đã làm.
  - `test/strike-scope.test.ts:31` (`hg-scope-*`, ~40) → `rmSync(rig.dir)` trong ba khối `finally` cạnh `cloud.close()`.
  - `test/trusted-proxy-default.test.ts:29` (`hg-main-*`, ~30) → `rmSync(dir)` trên `child.on('exit')` (HOME của tiến trình con).
  - `test/publisher-restart-line.test.ts:32` (`hg-restart-line-*`) và `test/ssh-bridge.test.ts:75` (`herdgate-sb-*`, 26 — không phải tiền tố `hg-` nhưng cùng lỗi) → `t.after(rmSync)`.
  - `hg-race-*`, `hg-tasklog-*`, `hg-c-*` (~20): không còn trong repo (`grep` toàn cây → 0) — rác của test cũ đã xoá, dọn tay.
  - Không cần helper chung: 114 file dùng `mkdtemp`, 109 đã dọn đúng; chỉ 5 file sót, mỗi file một dòng.
  - Đo: 5 file đó chạy riêng → 17/17 pass, 0 thư mục mới. **Toàn bộ root suite** (`node --test test/*.test.ts`, 1194 test, 1176 pass, 0 fail, 18 skip, ~13 phút) → `/tmp/hg-*` + `herdgate-sb-*` **331 → 331**; `pgrep -f "server/index.mjs serve"` chỉ còn `serve` của service (pid 1570565, release tree). Serve mồ côi: 1/3 lần chạy không tái hiện.
  - Dọn tay 319 thư mục rác không tham chiếu bởi process nào (~400 MB; `/tmp/hg-live` 1,4 GB có 108 process cwd — là môi trường sống, không đụng; `hg-demo-*`, `hg-e`, `hg-f`, `hg-probe`, `hg-review`, `hg-r`, `hg-agents-*` là scratch của phiên khác trong ngày — để nguyên). Ổ đĩa sau khi dọn: 96%, còn 11 GB.
