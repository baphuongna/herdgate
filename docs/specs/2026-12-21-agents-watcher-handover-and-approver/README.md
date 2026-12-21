# Watcher bàn giao khi cài bundle mới, lock nhận biết process chết, approver không hạn giờ

- **Ngày**: 2026-12-21. **Trạng thái**: wave 01 (H1–H5) merged `c4a25eff`, cài bundle `2b33254b`; wave 02 (H6, `approvals: auto`)
  merged ngay sau đó trên cùng nhánh và cài lại — xem ticket 04. Đã chạy: `npm run check` sạch; các file test đụng tới:
  team-cli 52/52, core/herd/approval-placement/memory/models/session-handoff 85/85, core-tables/approver/supervisor 40/40.
- **Nguồn**: lần chạy thật đầu tiên của `--inputs` trên pane (spec `2026-12-20-agents-brief-inputs-and-evidence`, workstream `inputs-test`, 22:37–23:27). Bốn tính năng chạy đúng; bốn điều vận hành lộ ra, ba trong số đó là của code. Lời chủ: *"làm luôn mấy phần còn lại"* và *"tạm bỏ qua vĩnh viễn chứ không chỉ 5 giờ"*.
- **Trích dẫn trong spec này** ghim ở `this@6e650d98` (`main` lúc lập nhánh); kiểm bằng `python3 -I docs/specs/tools/cite.py` từ gốc repo.

## Những gì lộ ra trên pane thật, và quyết định

| # | Hiện tượng | Nguyên nhân trong code | Quyết định | Ticket |
|---|---|---|---|---|
| **H1** | Sau `agents install` (0.13.3 → 0.23.2), watcher cũ (pid 11192, bundle cũ) vẫn giữ lock `watcher`; `ensureWatcher` của bundle mới không bao giờ sinh được watcher mới. Tôi phải kill nó bằng tay | Watcher tự tái lịch trong `while` của nó (`this@6e650d98:plugin/agents/server/watcher.mjs:77`) mà không bao giờ hỏi "Herdr còn chạy mình không"; `install` không đụng tới process đang chạy | **Watcher tự nhận ra mình bị thay**: mỗi vòng hỏi Herdr `plugin_root`; khác thư mục của mình → nhả lock, thoát `"bundle replaced"`; hook kế tiếp (`event`/`startup`) sinh watcher mới. Khi Herdr không trả lời được thì không suy diễn gì | [01](tickets/01-watcher-handover-lock-liveness.md) |
| **H2** | Kill watcher xong, lock "ma" giữ tới hết hạn 11 phút (`lockHolder` chỉ xét `expires`, `this@6e650d98:plugin/agents/server/tables.mjs:427`); watcher mới đúng env vẫn bị "another watcher" | Holder có dạng `kind:pid:…` mà không ai kiểm pid sống | **Lock của process đã chết là rỗng ngay**: `lockHolder`/`takeLock` nhận `alive` (mặc định `process.kill(pid, 0)`), xoá dòng của holder chết. Holder không ghi pid (ví dụ id của member) thì vẫn chỉ hết theo hạn — không suy diễn. Pid tái sử dụng chỉ làm chậm, không làm sai | [01](tickets/01-watcher-handover-lock-liveness.md) |
| **H3** | `lead --name inputs-test --kind pi` (không brief): Lead mở, nạp pack, rồi `idle` không turn nào | Đúng thiết kế — *"Its goal, if any, is its first prompt"* — nhưng help không nói | **Help + README nói rõ**: không brief thì Lead chờ prompt đầu (`send`). Không đổi hành vi | [03](tickets/03-docs-lead-and-pending-return.md) |
| **H4** | `decision` của tôi xếp hàng 20 phút: Lead không nhận tin nào trong khi kết quả BLOCKED cũ còn chờ trả về cha | `newRequestBlocked`: *"a result still queued for its parent may only be superseded explicitly"* — đúng 02 §6; nhưng chỉ đến khi kết quả về tới hội thoại cha (ranh giới turn của cha) thì Lead mới mở khoá | **README nói rõ** cho member của team (README đã có luật này cho worker). Không đổi hành vi | [03](tickets/03-docs-lead-and-pending-return.md) |
| **H6** | `--always` vẫn còn là "cho vay một process"; chủ nói rõ: *"tạm bỏ luôn cái gate này ấy, chứ không chỉ 1 lệnh"* | Gate là luồng chính; xé nó mất ghim, lịch sử, kênh chủ | **`teams.json` `approvals: "auto"`**: lệnh đặc quyền từ pane agent vẫn `pend` (ghim, ghi row) rồi được `confirmApproval(via: "auto")` ngay — cùng đường execute-as-owner. `/herd` và guard của Supervisor không đổi. `owner` để bật lại | [04](tickets/04-approvals-policy-auto.md) |
| **H5** | Chủ muốn cho tôi duyệt mãi mãi, không chỉ 5 giờ; grant chỉ nhận `--hours 1-24` (`this@6e650d98:plugin/agents/server/team-cli.mjs:317`) và bám theo pid | Giới hạn thời gian là mặc định an toàn, không phải luật | **`approver grant --pid <pid> --always`**: không giờ kết thúc, chỉ `revoke` chấm dứt; vẫn buộc pid + start time (identity.mjs: *"decided by process ancestry, never by the environment"*, `this@6e650d98:plugin/agents/server/identity.mjs:1`); chết theo process — phiên Pi mới cần grant mới. `--always` và `--hours` không đi cùng nhau; `list` ghi `until revoked` và đánh dấu `process gone` | [02](tickets/02-approver-always.md) |

## Vì sao không làm gì hơn

- **Không cho `install` kill watcher cũ**: `install` không mở registry và không cần Herdr server; ghép hai thứ đó vào chỉ để kill một process là thêm một chỗ có thể hỏng. Watcher tự nhận ra (H1) + lock nhận biết process chết (H2) đủ để bàn giao trong một `watch_minutes`, và tức thời nếu ai đó kill watcher cũ như tôi đã làm.
- **Không làm grant theo phiên/terminal**: định danh là cây tiến trình; một grant "cho mọi phiên của agent X" cần một định danh khác (session do Pi tự ghi) — đó là một spec riêng, không phải một cờ. `--always` là tối đa mà *cho vay* cho phép; cái chủ thật sự muốn — bỏ gate — làm ở tầng chính sách (H6), không ở tầng cho vay.
- **Không đổi hành vi H3/H4**: cả hai đều đúng thiết kế; cái thiếu là chữ.

## Không đổi

- Luật xác nhận: `approve`/`reject` vẫn chỉ của chủ, từ kênh của chủ, hoặc của process được cho vay. Một delegate không cho vay lại.
- Watcher vẫn chỉ ghi registry và xin Herdr một `inbox-scan`; giao tin vẫn do controller làm.
