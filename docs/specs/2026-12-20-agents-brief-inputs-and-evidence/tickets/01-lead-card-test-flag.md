# 01 — Role card của Lead nói rõ `--test`: task có test riêng

**Status:** done
**Wave:** 01
**Blocked by:** —
**Blocks:** 02 (một Lead chỉ dùng được checker của 02 nếu biết `--test` tồn tại)

Cơ chế có từ step 2: `task.test ?? charter.test` (`this@5d495468:plugin/agents/server/team-flow.mjs:95`), cờ `--test <name>` trong CLI
(`this@5d495468:plugin/agents/server/team-cli.mjs:33`, `this@5d495468:plugin/agents/server/delegate.mjs:125`, cột `test` của `team_tasks`). Nhưng cả hai role card của Lead — `instructions.lead`
(`this@5d495468:plugin/agents/server/control.mjs:107`, vào prompt đầu) và `PACK_CARDS.lead` (`this@5d495468:plugin/agents/server/control.mjs:114`, vào memory pack) — chỉ nói "the charter's test".
Một Lead không đọc `--help` thì không bao giờ đặt test cho một task.

Học từ ICM: *mỗi bước kết ở một kiểm, và kiểm là một cái tên* — ở herdgate tên đó phải hiện trong hợp đồng Lead đọc.

## Acceptance

- [x] Cả hai role card của Lead ghi `handoff … [--inputs <path>] [--after <task>] [--test <name>]`, và nói `--test` là tên trong
  `teams.json test_commands`, mặc định là test của hiến chương.
- [x] Card trong prompt đầu và card trong pack đều được test (`test/agents-team-cli.test.ts`, "a Lead is told about --test and --inputs").
- [x] Không đổi hành vi cổng kiểm; chỉ text.

## Comments

**2026-12-20 — làm trên nhánh `agents-brief-inputs-and-evidence`, closing commit `2e9319b0`.** Lệnh đã chạy: `npm run check` sạch; `node --test test/agents-team-cli.test.ts` → 49/49 pass (45 cũ + 4 mới); `npm test` toàn suite → xem README. Xem `02` cho phần checker; closing commit ghi ở README của spec.
