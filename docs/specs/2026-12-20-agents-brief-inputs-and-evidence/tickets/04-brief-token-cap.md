# 04 — Brief quá 2k token bị từ chối lúc giao, không cắt (04 §2 nay đúng trong code)

**Status:** done
**Wave:** 04
**Blocked by:** 03 (cùng đường `taskFor`)
**Blocks:** —

04 §2 viết brief của Peer ≤ 2k token, và 04 §1 viết "ghi vượt trần thì bị từ chối, không bị cắt âm thầm". Trong code,
`SECTION_CAP.brief = 2_000` được khai báo ở `this@5d495468:plugin/agents/server/memory.mjs:349` nhưng `buildPack` chỉ áp cap cho
`charter`, `decisions`, `p1`; `MAX_BRIEF = 12 KiB` ở `this@5d495468:plugin/agents/server/control.mjs:46` chỉ là chặn input thô (~3k token). Vậy một brief 2,5k token
đi thẳng vào gói của Peer.

**Số đo trước khi đổi** (learning list F4), đọc chỉ đọc từ registry trên máy (`sessions/<hash>/workers.sqlite`, 21/12):
13 lần dựng pack — Lead 360–1.166 token, Peer ~785; **4 brief thật 258–374 ký tự ≈ 65–94 token**. Trần 2k rộng gấp ~20 lần thực tế,
nên thực thi nó không đụng tới workstream nào đã chạy.

## Acceptance

- [x] Brief do code dựng (`briefFor`: dòng task, scope, contracts, inputs, test, after, decisions, text của Lead) ước lượng bằng
  `tokens()` của chính pack (`this@5d495468:plugin/agents/server/memory.mjs:352`, `ceil(chars/4)`); vượt `SECTION_CAP.brief` → `handoff` ném lỗi nêu số token, trần, và
  cách sửa ("shorten it, or name the detail as a file the Peer reads first with --inputs"); **không cắt**.
- [x] Từ chối **trước khi ghi** `team_tasks` hay tạo nhánh/worktree — kể cả task bị `--after` giữ; và cả khi release lại một task
  đang chờ (đường `team.release`).
- [x] Không đổi `MAX_BRIEF` 12 KiB (chặn input thô vẫn hữu ích cho @file/stdin).
- [x] Test (`test/agents-team-cli.test.ts`): brief 8.100 ký tự bị từ chối, không có row; brief 7.000 ký tự + dòng của code (~1.850
  token) chạy; task `--after` quá cỡ cũng bị từ chối trước khi có row.
- [x] `npm run check` sạch; file test xanh.

## Out of scope

- Áp `SECTION_CAP` cho các mục khác của gói ngoài ba mục đã có; ước lượng chính xác hơn `chars/4` cho tiếng Việt (diacritics).

## Comments

**2026-12-21 — làm trên nhánh `agents-brief-inputs-and-evidence`.** Closing commit ghi ở README của spec.
