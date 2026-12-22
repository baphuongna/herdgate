# 02 — Một e2e Teams: Lead + 1 Peer, CANDIDATE → cổng kiểm → accept

**Status:** done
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

- [x] Test mới chạy cùng lệnh trong `../evidence/C-integration-tests.txt` và **pass** (33/33, 145,5 s; test
      mới 20,4 s); khi thiếu `TEST_HERDR_BIN`/`TEST_PI_BIN` thì `skip` như các test khác; khi chạy **trong**
      cây agent thì `skip` kèm lý do (danh tính theo cây tiến trình) — không skip lặng lẽ.
- [x] Test **hỏng nếu cổng bị bỏ**: `merge-main` gọi khi chưa có gì qua cổng → `merge-main refused: gate` +
      `main` không đổi; `merge-main` sau accept → `refs/herdgate/pending-main/t1` = `int`, main cũ giữ ở
      `refs/herdgate/premerge/t1/<at>`, `main` chỉ dời khi chủ dự án lấy merge đó (`git merge --ff-only`),
      rồi `merge-main` ghi nhận (charter `merged`). *Sửa* giả định "charter chưa `accepted` thì merge-main bị
      chặn": cơ chế thật không kiểm trạng thái charter — `merge-main` tự chạy cổng workstream (mục 2 dưới).
- [x] Không để lại `/tmp/hg-*` hay process nào: teardown quét `/proc` theo `root`, kết thúc hook/watcher/runner
      còn sót (trước khi có bước này: 1 watcher sống sót mỗi lần chạy).
- [x] Ghi vào `../evidence/C-integration-tests.txt` (lần 2) số test và thời gian.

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
- 2026-12-22 tối — **nửa sau, xong** (đo đầy đủ ở `../evidence/teams-probe.txt` "Nửa sau"): test
  `a Lead and one Peer take a task through the gate into main…` trong `test/agents-plugin-e2e.test.ts`, fixture
  `test/fixtures/agents-teams-provider.mjs` (kịch bản thuần ở `agents-teams-script.mjs`, test riêng
  `test/agents-teams-fixture.test.ts`). Vòng: `config set` + `approve` → `charter` → `lead` (Lead tự
  `handoff`) → Peer commit + `CANDIDATE` → cổng → Lead `verdict <peer> accept` (`ff into int`, Peer retired) →
  `integrate` (noop) → Lead `CANDIDATE` → `verdict <lead> accept --evidence src/auth/ok.txt` → `merge-main`.
  1. **Harness (chốt mục 1 ở comment trước):** detach `herdr server` không giải được gì — `approve` lấy danh
     tính theo cây tiến trình của *người gọi*. Test nhận diện bằng `resolveCaller` (`identity.mjs`) ngay đầu và
     `skip` có lý do trong cây agent (`unknown (unrecorded_agent)`); chạy từ CI/shell của chủ dự án là đủ. Không
     đụng ticket 04.
  2. **`merge-main` không kiểm charter `accepted`** — chỉ cổng workstream (peer, evidence, merge thử + test).
     `verdict <lead> accept` chạy cùng cổng rồi ghi `accepted`; bỏ nó thì `merge-main` vẫn merge (chờ chính sách
     `notify`). *Đối chiếu thiết kế:* đúng theo 02 §7.4 ("Lead toàn quyền (T18)… `merge-main`: code làm… kèm cổng
     kiểm workstream. Lệnh từ chối khi `after` chưa vào main") và 03 §2 ("Nếu không có Supervisor thì Lead tự
     quyết (T18)"; bảng vai: `merge-main` là Lead). `accepted` là nghiệm thu của chủ dự án, không phải điều kiện
     của `merge-main`; mô tả tool `herdgate_merge_main` ("after the owner accepts") nói thứ tự mong đợi. Không
     đổi ở đây; ép thành điều kiện sẽ là thay đổi thiết kế.
  3. **Lỗi thật tìm được, đã sửa** (`plugin/agents/server/runner.mjs`): tin nhắn do runner xếp hàng (cổng qua →
     inform Lead; cổng từ chối → steer Peer) chờ sự kiện pane kế tiếp hoặc watcher (≤ 5 phút) vì người nhận
     vừa kết thúc lượt. Tái hiện 2/2 với test command chậm; sau sửa runner xin một `inbox-scan` như watcher.
  4. Chính sách `notify` (mặc định): `merge-main` để merge chờ ở `refs/herdgate/pending-main/<team>` và báo
     chủ dự án một lệnh; test đi đúng đường đó rồi `merge-main` lần nữa để ghi nhận.
  5. `--json` bị bỏ qua trong pane với `lead`/`verdict`/`integrate`/`merge-main` (in văn bản); `lead` thất bại
     in `did not start` không lý do. **Đã sửa ngay sau đó** (`index.mjs` giữ bản ghi khi có `--json`, test
     `test/agents-pane-json.test.ts`; `lead`/`supervisor` thất bại nói worker, stage và lý do, test trong
     `test/agents-team-cli.test.ts`); e2e đọc bản ghi thay vì văn bản.
  6. Mỗi server bật Teams để lại một `watcher.mjs` tách (sống tới vòng quét kế tiếp, ≤ 5 phút) — với test thì
     teardown phải tự kết thúc (đã làm); với máy thật là thiết kế của watcher (05-risks S5), không đổi ở đây.
- Liên quan: `advisor-report.md` M5; `docs/specs/2026-12-15-herdgate-teams/05-risks.md` §5 S1–S6;
  `plugin/agents/README.md` §"Chưa có, hoặc chưa kiểm trên Herdr thật".
- Không phải test hiệu năng: nếu vòng này mất > 3 phút vì mỗi lượt Pi thật chậm, ghi lại thời gian thật thay vì
  nới timeout mặc định.
