# 02 — Một e2e Teams: Lead + 1 Peer, CANDIDATE → cổng kiểm → accept

**Status:** ready-for-agent
**Wave:** 1
**Blocked by:** —
**Blocks:** —

Từ `../advisor-report.md` M5 (Advisor `9f787507`, đối chiếu tại nguồn 22/12): **không có test e2e nào cho Teams**.
`grep -ciE "team|charter|lead|peer|supervisor" test/agents-plugin-e2e.test.ts` → **0 khớp**. Mọi test Teams hiện
chạy in-process với Herdr giả (`test/agents-team-*.test.ts`, 8 file) hoặc chạm git thật nhưng không chạm pane
thật. 32 test tích hợp chạy xanh ngày 22/12 (`../evidence/C-integration-tests.txt`) nhưng **không cái nào chạm
Teams**.

Hệ quả: con đường đắt giá nhất của tính năng — `charter` → `lead` → Peer commit trên nhánh riêng → `verdict
accept` → cổng kiểm trên `int` merge với `main` → `merge-main` — chưa từng chạy trên Herdr 0.9.5 + Pi thật.
`docs/specs/2026-12-15-herdgate-teams/05-risks.md` §5 (S1–S6) đã ghi nhiều `[CHƯA KIỂM]` cùng lý do.

## Việc

Thêm **một** test vào `test/agents-plugin-e2e.test.ts` (đúng chỗ: đã có sẵn khung cô lập — `HOME`/XDG/
`HERDR_SOCKET_PATH`/`PI_CODING_AGENT_DIR` riêng và provider fixture, dòng 72-74), đi hết một vòng Teams thu nhỏ
trong repo tạm:

1. `charter` (một scope hẹp trong repo tạm, `test` là một lệnh tầm thường) → `lead` → chờ Lead sẵn sàng.
2. Lead nhận `handoff` cho **một** Peer, Peer sửa một file trong scope, commit, trả `CANDIDATE`.
3. `verdict <peer> accept` → task merge vào `int`; Lead `integrate`.
4. Lead trả `CANDIDATE`; cha accept → cổng kiểm chạy (charter's `test` trên `int` + `main`) → `merge-main`.
5. Assert: `team/…/work` và `team/…/int` có commit; `main` chỉ có commit sau bước 4 nếu cổng xanh; report của
   từng thành viên có mặt; `agents ls -a` không còn pane mở sau khi retire.

Yêu cầu: chạy được với `TEST_HERDR_BIN`/`TEST_PI_BIN` như 6 file hiện có, **không tốn quota** (fixture provider),
thời gian ≤ 3 phút, và **không** phụ thuộc model cụ thể (chọn model qua biến, mặc định lấy `pi --list-models` đầu
tiên như các test khác).

## Acceptance

- [ ] Test mới chạy cùng lệnh trong `../evidence/C-integration-tests.txt` và **pass**; khi thiếu
      `TEST_HERDR_BIN`/`TEST_PI_BIN` thì `skip` như các test khác (không skip lặng lẽ).
- [ ] Test **hỏng** nếu bước 4 bị bỏ: chạy lại với `merge-main` bị chặn (`charter` chưa `accepted`) → assert
      `main` không đổi, để chứng minh cổng kiểm có tác dụng chứ không phải pass may mắn.
- [ ] Không để lại `/tmp/hg-*` hay process `serve` nào (liên quan ticket 11); teardown dọn theo pid đã ghi.
- [ ] Ghi vào `docs/specs/2026-12-22-agents-risk-review/evidence/C-integration-tests.txt` số test mới và thời gian.

## Comments

- 2026-12-22 tối — probe trên Herdr 0.9.5 + Pi 1.11.0 (fixture offline), ghi ở `../evidence/teams-probe.txt`,
  **trước khi viết test** vì có một ràng buộc thiết kế mà acceptance chưa tính:
  1. **Danh tính**: `config set` (bật Teams) là lệnh đặc quyền → chỉ tạo `approvals`; `approve` phải từ ngoài mọi
     pane và lấy danh tính theo cây tiến trình. Test chạy **trong cây của agent** (như lần chạy 32 test tích hợp)
     → `approve` bị `Refused: only the owner confirms, from a shell no agent runs in`; không ai trong cây đó là
     chủ dự án, kể cả `herdr server` giả → **không thể bật Teams**, đúng thiết kế. Harness của test phải khởi chạy
     `herdr server` **detached** (`setsid`) — đúng topology thật (server là systemd unit, không dưới agent) — hoặc
     test chỉ chạy ngoài pane agent và `skip` có lý do khi ở trong. Quan hệ với ticket 04: detach một tiến trình
     để thành chủ chính là khe `setsid`; nếu 04 chọn chặn theo dấu hiệu "cha là subreaper" thì harness phải detach
     **server** và chạy `approve` từ con của server đó. **Cần quyết** trước khi viết test.
  2. `teams.json` viết tay không được nhận (hash chưa duyệt → "changed outside config set", giữ bản cuối, báo
     chủ). Bật Teams phải đi qua `config set` + `approve`.
  3. Vòng đầu chạy thật: `config set enabled true` (trong pane) → `approve` (ngoài pane) → `config set
     test_commands …` → `charter --name t1 @charter.md` → `hc-t1-d5410558` → `lead --name t1 "<brief>"` → Lead
     `9bd6a184` mở trong worktree `…/.herdr/worktrees/workspace/team-t1-work`, `team/t1/int` + `team/t1/work` có,
     lượt đầu `settled`/`reply`, board: charter `active`, lead `active`. ~50 s. `lead … --json` vẫn in văn bản
     (`Lead t1 started (9bd6a184)`), id lấy từ đó; `tasks` từ pane cần tên Lead (`tasks t1`).
  Acceptance dòng 1 ("chạy cùng lệnh trong `C-integration-tests.txt`") cần sửa theo mục 1 trước khi claim.
- Liên quan: `advisor-report.md` M5; `docs/specs/2026-12-15-herdgate-teams/05-risks.md` §5 S1–S6;
  `plugin/agents/README.md` §"Chưa có, hoặc chưa kiểm trên Herdr thật".
- Không phải test hiệu năng: nếu vòng này mất > 3 phút vì mỗi lượt Pi thật chậm, ghi lại thời gian thật thay vì
  nới timeout mặc định.
