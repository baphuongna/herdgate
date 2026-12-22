# Phán quyết cho Advisor `9f787507` — phân tích rủi ro Agents/Teams

Advisor trả lời lúc 13:07 (workflow `be000be4`, request `beeeefd9`), `status: reply`, model
`chiase/deepseek-v4.1-flash` max, reply 26.180 byte (callback cắt ở 4.000).
Nguồn: `…/reports/9f787507-…/beeeefd9-….reply.md` (đầy đủ), `.json` (report), `…/pi/9f787507-…/*.jsonl` (transcript).

Kết luận: **accept cho phần phát hiện, need-evidence cho 3 chỗ, defer cho phần khuyến nghị chính sách**
(chủ dự án đã quyết giữ `approvals: auto`, nên M1/M4 không phải việc phải sửa).

## Đối chiếu tại nguồn (cha tự kiểm, 22/12 chiều)

| Claim của Advisor | Cha kiểm | Kết quả |
|---|---|---|
| M5: 0 test Teams trong e2e (`agents-plugin-e2e`) | `grep -ciE "team\|charter\|lead\|peer\|supervisor" test/agents-plugin-e2e.test.ts` | **0 khớp — ĐÚNG**. Advisor tự nêu rủi ro grep hụt. Đây là phát hiện mạnh nhất: đường tích hợp **của Teams** không có test e2e nào. |
| M7/R3: khe detach (`ppid==1` → owner) | `identity.mjs:71,90` | **ĐÚNG** (mã đúng như trích); hệ quả `setsid` được suy ra, không được chạy thử — `unverified` phần khai thác. |
| M1: `auto` chạy as owner | `team-cli.mjs:132-138`, `team.mjs:62-63`, `test/agents-team-cli.test.ts:535-552` | **ĐÚNG**. Riêng trích "team-cli.mjs:59-60" là **sai chỗ** (ở đó là text help); phát biểu đúng nằm ở `team.mjs:62-63`. Chấp nhận vì có trích dẫn đúng thay thế. |
| M3: Lead không nhận tin khi kết quả cũ còn chờ | `plugin/agents/README.md:1498`, `docs/specs/2026-12-21-…/README.md:16` (H4) | **ĐÚNG**, và H4 ghi "không đổi hành vi — đúng thiết kế": là rủi ro vận hành được biết, không phải bug. |
| M6: `install` không gọi `ensureWatcher` | `grep -c ensureWatcher plugin/agents/server/install.mjs` → 0; `index.mjs:132-133` | **ĐÚNG**. |
| M8: `control.mjs` 3.247 dòng | `wc -l` → 3247 | **ĐÚNG**. |
| A2: `REPLY_CONTRACT` là "convention, not authorization" | `control.mjs:137-142` | **ĐÚNG** (trích nguyên văn). |
| R10/R22/A5 (chỉ đọc, scope, test_commands) | `driver.mjs:20-36,124-130`; `team-flow.mjs:381-395` | **ĐÚNG hướng**, đọc một phần (không đọc cả `team-flow`). |
| M2: stub `~/.local/bin/herdgate` | — | **ĐÃ HẾT HIỆU LỰC**: file đã bị agent mods xoá lúc 12:44:58; Advisor chỉ đọc evidence của cha nên không thể biết. Giữ lại làm bài học (grep evidence cũ phải kèm `ls` lại). |
| M9 (bonus): `teams.json` xoá → fail-closed | `teams-config.mjs:189-201` (Advisor trích) | `unverified` — cha chưa đọc hàm đó. |

Ba chỗ Advisor tự khai là ngoài tầm: không đọc được registry/live state (không có shell), không chạy test, đọc
~1.000/3.247 dòng `control.mjs`. Ghi nhận đúng như nó khai — không có chỗ nào nó nhận "verified" mà cha kiểm ra sai,
trừ một trích dẫn phụ bị lệch chỗ (M1).

## Việc đáng làm sau báo cáo này (không phải sửa ngay)

Đã thành ticket riêng ngay trong đợt này:
- **M5** → `tickets/02-e2e-teams.md` (`ready-for-agent`).
- **M7** → `tickets/04-identity-detach.md` (`needs-info`, chờ quyết định).
- **`/tmp/hg-*` + ticket 11** → `tickets/03-tmp-leftovers.md` (`needs-info`).

Không thành ticket (ghi nhận là đã quyết định):
- **M1/M4** khuyến nghị bật `approvals: owner` — chủ dự án **giữ `auto`** (`README.md` §4.1). Nếu muốn chặn riêng
  đường tự tắt gate thì đó là thay đổi code cần ticket riêng: `config set approvals auto` từ agent pane → `refuse`
  thay vì `confirm`. Chưa mở vì trái quyết định hiện tại.

## Giới hạn của lần review này

Cha **chưa** kiểm: toàn bộ `R13–R19` (Advisor cũng bỏ qua), `memory.mjs`/`transcript.mjs`/`budget.mjs`/
`supervisor.mjs`/`session-handoff.mjs`, `02-design.md`/`03`/`04`, hai dòng `decided_via` còn lại của bảng
`approvals`, và chưa chạy thử `setsid` (claim M7 ở mức suy luận).
