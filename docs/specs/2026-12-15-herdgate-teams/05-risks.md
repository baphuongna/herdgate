# 05 · Rủi ro, kiểm thử, triển khai

Tài liệu con của [README](README.md).

## 1. Sổ rủi ro

K = khả năng, Ả = ảnh hưởng; mỗi cột chấm C (cao), T (trung bình), Th (thấp). "Còn lại" là mức rủi ro sau khi đã giảm.

| # | Rủi ro | K | Ả | Giảm bằng | Còn lại |
|---|---|---|---|---|---|
| R1 | **Mất code**: xoá worktree, `reset`/`checkout` đè lên, rebase của Lead | C | C | snapshot mỗi lượt và trước mọi thao tác huỷ (02 §7.2); `close` chỉ xoá khi đã có snapshot; reflog `team/*` không hết hạn; dọn rác không bao giờ xoá commit chưa có chỗ khác giữ (02 §8) | Th |
| R2 | **Production đổi ngoài ý muốn** vì Lead merge vào `main` khi checkout chính đang chạy | T | C | `live_checkouts`; chỉ fast-forward khi thư mục sạch; báo "cần build/reload"; không bao giờ build hay đổi nhánh ở đó (02 §7.5) | T: Lead toàn quyền là quyết định của chủ dự án (T18) |
| R3 | **Agent giả quyền chủ dự án** (`herdr agent prompt "/herd …"`, pane shell giả) | T | C | lệnh đặc quyền luôn cần xác nhận qua kênh ngoài agent (02 §3); Bus vô hiệu `/` đầu dòng; hash hành động được ghim; tiến trình tách khỏi cây agent bị coi là chủ — khe đã đo, chấp nhận có lý do (02 §3, review 22/12 ticket 04) | Th |
| R4 | **Peer điều khiển Peer, hoặc chèn lệnh qua tin** | T | T | ma trận quyền; phong bì do code viết; câu trả lời chỉ do code tạo; snapshot trước và sau lượt trả lời (03 §3.3) | Th |
| R5 | **Deadlock** hỏi qua lại | T | T | đồ thị chờ trong `BEGIN IMMEDIATE`; `ask` có giới hạn thời gian và không giữ lease | Th |
| R6 | **Chatter và cháy token** | C | T | gom tin; ưu tiên; trần hop, tần suất, ping-pong; gom thức Supervisor; ngân sách ở bước 5 | T cho tới bước 5 |
| R7 | **Báo cáo mất hoặc trùng** (như lỗi 15/12) | T | C | bảng `turns`, mỗi lượt có nguyên nhân; khử trùng theo `msgId`; không phát lại khi kết quả chưa rõ; `events` idempotent | Th |
| R8 | **Không ai quét** khi không có Pi (Lead là Claude) | C | C | mọi tiến trình herdgate đều quét; watcher (S5, `watcher.mjs`) | T: watcher có, còn chờ kiểm trên Herdr thật (S5) |
| R9 | **Sai lệch giữa các driver**: định dạng transcript Claude hoặc Codex đổi | T | T | parser có version; kiểm thử bằng transcript mẫu thật; `delivered_unproven` không bao giờ là bằng chứng | T |
| R10 | **Vai chỉ đọc vẫn có tool nguy hiểm** (MCP hostinger) | **đang xảy ra** | C | `--no-mcp` ở bước 0; khởi chạy theo vai (02 §4.1) | Th |
| R11 | **Bộ nhớ bẩn hoặc cũ** dẫn agent sai | T | T | một người ghi cho mỗi kho; duyệt hai bậc; bằng chứng được kiểm lúc nạp; repo luôn thắng (04 §7) | Th |
| R12 | **Compaction xoá trí nhớ** của Lead | C | T | bàn giao trước ngưỡng (04 §5); lưới an toàn là nạp lại sau compaction | Th |
| R13 | **Hỏng luồng worker đang dùng hằng ngày** trong lúc refactor | T | C | bước 1 là refactor thuần, bộ test hiện có phải giữ nguyên xanh; cờ tính năng; nhánh `herdgate-teams` (§4) | Th |
| R14 | **Schema làm hỏng herdview hay plugin cũ** | T | C | chỉ thêm, không tăng `user_version`; test chạy plugin cũ trên DB mới (§3) | Th |
| R15 | **Vượt tài nguyên máy** (pane, RAM) | T | C | trần pane cả máy có khoá; kiểm RAM (đã có) | Th |
| R16 | **Xung đột merge giữa các team** | C | T | `scope` không chồng; file `shared` có khoá; merge thử trong cổng kiểm; khoá merge theo repo; Supervisor xếp thứ tự | Th |
| R17 | **Git hook làm vỡ hook sẵn có** (husky…) | T | T | hook theo từng worktree Peer, gọi tiếp hook gốc; không đụng checkout chính | Th |
| R18 | **Codex không chứng minh được việc giao tin** | C | Th | bước 6 chỉ làm nếu S2 đạt | Th |
| R19 | **Thiết kế quá lớn, không xong** | T | T | 7 bước, bước nào cũng dùng được ngay; bước 0–2 đã đem lại giá trị khi mới chỉ có Pi | T |
| R20 | **Skill hay extension của người dùng lấn thẻ vai** (Pi Lead/Peer giữ nguyên cách khởi chạy theo T11) | T | T | Claude: `--setting-sources project,local`; Pi: đo ở bước 2 xem thẻ vai có bị lấn không, nếu có thì đề xuất `--no-skills` cho Peer | T |
| R21 | **Agent mạo danh chủ dự án** (`env -u`, hoặc `herdr agent prompt … "/herd …"`) | T | C | Danh tính theo cây tiến trình; lệnh thay đổi gõ từ pane agent phải xác nhận ngoài kênh (02 §3) | T |
| R22 | **Cổng kiểm bị lách** (Peer sửa cấu hình test) | T | C | Lệnh test chỉ lấy từ state dir; `.herdgate/**` ngoài scope; bộ chạy hệ thống với môi trường sạch (02 §4.1, §5) | T |
| R23 | **Ref nhánh tích hợp đổi dưới chân Lead** (cập nhật ref của nhánh đang checkout làm lệch thư mục và index) | C | C | `int` không checkout ở đâu; Lead làm trên `work`; `main` đổi thì áp chính sách checkout production ngay (02 §7) | T |

## 2. Lỗi điển hình của hệ đa agent (MAST) và chốt tương ứng

| Lỗi MAST | Chốt trong thiết kế |
|---|---|
| FM-1.1 không tuân theo đặc tả | hiến chương và brief có trường bắt buộc; cổng kiểm theo `done_when` và `scope` |
| FM-1.3 lặp bước | Guard trần ping-pong, hop; khử trùng theo `msgId` |
| FM-1.4 mất lịch sử hội thoại | bàn giao trước compaction; trí nhớ nằm ngoài context (04) |
| FM-1.5 không biết khi nào dừng | nhãn kết quả lượt; `done_when`; ngân sách |
| FM-2.2 không hỏi lại khi mơ hồ | nhãn `QUESTION`; `ask`; thẻ vai Peer |
| FM-2.4 giấu thông tin | kết quả lượt luôn được báo (T13); bảng team |
| FM-2.6 lý luận và hành động lệch nhau | cổng kiểm dựa trên bằng chứng, không dựa trên lời khai |
| FM-3.2 kiểm tra không đủ hoặc sai | cổng kiểm chạy test trên kết quả merge thử; `verify` hiện có |
| FM-3.3 kết thúc sớm | `accept` chỉ được khi đã qua cổng; nghiệm thu đệ quy (T6) |

## 3. Chiến lược kiểm thử

- **Bộ test hiện có giữ nguyên xanh** sau từng bước, gồm `agents-plugin`, `agents-pane-turn` và 11 bộ khác.
- **Test theo luật.** Mỗi luật "code giữ" trong 02, 03, 04 có ít nhất một test chứng minh: làm sai thì bị chặn, làm đúng thì qua. Ví dụ:
  - Lead tạo Lead → `refused`;
  - Peer `git push` → hook từ chối;
  - Peer sửa ngoài `scope` → cổng trượt;
  - A hỏi B trong lúc B đang hỏi A → `would_deadlock`;
  - `herdr agent prompt "/herd approve"` → bị vô hiệu;
  - gc gặp worktree bẩn → chụp snapshot trước;
  - hai lượt quét chạy song song → mỗi sự kiện chỉ xử lý một lần.
- **Test transcript thật.** Mỗi driver có bộ JSONL mẫu ghi lại từ phiên thật: lượt bình thường, lượt bị ngắt, lỗi provider, lượt gõ tay, compaction. Đổi parser thì cả bộ phải xanh.
- **Test tương thích**: plugin bản trước (cài từ `main`) mở được DB do bản mới ghi, và herdview vẫn đọc được.
- **Test sự cố**: giết tiến trình giữa merge, giữa snapshot, giữa bàn giao; máy khởi động lại. Sau đó registry và git phải nhất quán.
- **Kiểm chứng thật (e2e)** cho mỗi bước có agent thật: một team Pi gồm 1 Lead và 2 Peer làm một việc thật nhỏ trong repo nháp. Sau đó là Claude Lead với Pi Peer, rồi Supervisor với 2 Lead.

## 4. Triển khai

- Code đi vào nhánh tích hợp `herdgate-teams`, làm trong worktree riêng. Chỉ merge vào `main` khi chủ dự án đồng ý.
- **Cờ tính năng** `teams.enabled`, mặc định tắt. Tắt thì luồng worker hiện nay chạy y như cũ.
- Mỗi bước có thể **quay lại** bằng cách tắt cờ. Bảng mới không ảnh hưởng gì đến code cũ.
- Thứ tự: bước 0 (sửa lỗi và chống mất code) được merge và cài riêng trước, không chờ phần team.

## 5. Spike

| # | Câu hỏi | Quyết định cái gì |
|---|---|---|
| S1 | Claude trong pane Herdr: giao tin vào phiên rảnh hoặc bận thế nào mà vẫn để dấu `msgId` trong transcript? Transcript nằm đâu, đọc được trong lúc ghi không? `--permission-mode dontAsk` cùng allowlist theo vai có từ chối mà không treo không? `--setting-sources project,local` cộng `--settings` có tắt được auto-memory, plugin, skill mà vẫn giữ hook `UserPromptSubmit`/`PreToolUse` không? Worktree mới có bật hộp thoại tin cậy không, và đánh dấu tin cậy sẵn bằng cách nào? | driver Claude (bước 3) |
| S2 | Codex (cài trước): `codex queue` có tới được TUI đang chạy không; rollout có đủ để gán câu trả lời; nạp bộ nhớ và chặn prompt bằng gì | có làm bước 6 không |
| S3 | `herdr agent prompt` gõ vào pane đang `working`: mỗi loại agent xử lý ra sao | đường dự phòng giao tin |
| S4 | Hook `UserPromptSubmit` có chặn hẳn prompt và in kết quả ra không; thông báo Herdr có hành động bấm được không | `/herd` cho Claude; kênh xác nhận |
| S5 | Herdr có chạy được tiến trình nền lâu dài của plugin không; nếu không, tiến trình tách ra từ `[[startup]]` có sống qua lúc pane đóng hoặc mở lại không | watcher |
| S6 | Git 2.43: `reference-transaction` theo `core.hooksPath` của từng worktree có chạy đúng không (chặn được, ghi nhật ký được); `gc.reflogExpire` theo worktree; extension Pi có bắt được tool call bash trước khi chạy để chụp snapshot không | hook Peer, an toàn cho Lead |

**Kết quả S6** (2026-12-15, git 2.43.0, Pi 1.9.0; ticket 03 phần (b); kiểm lại tự động trong `test/agents-team-git.test.ts`):
- `extensions.worktreeConfig=true` cộng `git config --worktree core.hooksPath <dir>` chỉ có hiệu lực trong worktree của Peer. Checkout chính và worktree của Lead không bị ảnh hưởng.
- `reference-transaction` nhận `prepared|committed|aborted` và các dòng `old new ref` trên stdin. Thoát khác 0 ở `prepared` thì huỷ cả giao dịch (`fatal: ref updates aborted by hook`). Kết quả: commit trên nhánh của chính Peer qua được; `git branch`, `git tag`, `update-ref refs/heads/main`, `checkout -b`, `branch -f` đều bị chặn. `refs/stash`, `ORIG_HEAD`, `refs/remotes/*`, `refs/herdgate/*` qua được.
- Một lỗ hổng tìm thấy: `git branch -m <nhánh-mình> <tên-khác>` tạo ref mới ngoài giao dịch có hook, chỉ việc xoá ref cũ đi qua hook. Cách chặn: hook từ chối xoá chính nhánh của Peer, nên đổi tên thất bại (rc 128).
- `pre-push` chặn push trước khi gửi gì đi. Hook gốc của repo (`.git/hooks` hoặc `core.hooksPath` kiểu husky) vẫn chạy, qua lời gọi nối tiếp; `reference-transaction` gốc nhận lại đúng stdin.
- `gc.reflogExpire` đặt theo worktree **không** bảo vệ khi `reflog expire` chạy từ checkout chính (còn 0 mục). Đặt trong config chung theo mẫu `gc.refs/heads/team/*.reflogExpire never` thì giữ được với mọi lần hết hạn mặc định. `--expire=now` tường minh vẫn thắng mọi cấu hình. Vì vậy code đặt mẫu này trong config chung (`prepareTeamRepo`).
- Pi 1.9.0 có sự kiện `tool_call` (`event.toolName === "bash"`, `event.input.command`), chạy trước lệnh và có thể chặn. `pi-inbox.mjs` dùng nó để chụp snapshot trước lệnh git có thể làm mất việc; không bao giờ chặn.
- Chưa làm: hook chỉ ghi nhật ký (không chặn) cho worktree của Lead.

**Kết quả S1** (2026-12-15, Claude Code 2.1.347, Herdr 0.9.5; ticket 04. Chạy `claude -p` trong thư mục tạm, `--max-budget-usd`, settings tạm qua `--settings`, không sửa `~/.claude`; tổng chi phí khoảng 0,007 USD. Định dạng hàng được kiểm lại tự động trên JSONL mẫu trong `test/agents-claude.test.ts`):
- **Transcript.** Nằm ở `<CLAUDE_CONFIG_DIR hoặc ~/.claude>/projects/<cwd, mọi ký tự ngoài [A-Za-z0-9] thành "-">/<session-id>.jsonl`. `--session-id <uuid>` được giữ đúng. File được ghi thêm từng dòng trong lúc phiên chạy, nên đọc được trong lúc ghi, giống của Pi: chỉ đọc dòng đủ, dòng cuối dở để lần sau. Payload của hook cũng mang `transcript_path`.
- **Các hàng.** Prompt là `{type:"user", message:{role:"user", content:"<chuỗi>"}, promptId, uuid, parentUuid}`. Mỗi khối của câu trả lời (thinking, text, tool_use) là một hàng `type:"assistant"` riêng; các khối của cùng một lần gọi API chung `message.id` và có `stop_reason` (`tool_use`, `end_turn`) cùng `usage`. Kết quả tool là hàng `type:"user"` chứa khối `tool_result`. Các hàng khác (attachment, trong đó có `prompt_snapshot` mang system prompt; queue-operation; api-request*; last-prompt; cost-state) bị bỏ qua. Hàng `isSidechain` thuộc sub-agent, cũng bỏ qua. `claude-transcript.mjs` đọc theo đúng cách này: bằng chứng trước prompt là kích thước, inode và hash của prompt đã chuẩn hoá (bỏ CR và khoảng trắng cuối dòng).
- **`dontAsk` với allowlist.** Lệnh Bash ngoài danh sách bị từ chối ngay, không treo: một `tool_result` lỗi "Permission to use Bash has been denied because Claude Code is running in don't ask mode", và một mục trong `permission_denials`. Lệnh chỉ đọc như `echo` được Claude tự cho qua. `permissions.allow` và `permissions.deny` đặt trong file `--settings` đều được tôn trọng: `Bash(touch …)` qua, `Bash(git push:*)` bị từ chối. Vì vậy allowlist của từng vai nằm trong file settings, không nằm trên dòng lệnh.
- **`--setting-sources project,local` cộng `--settings`.** Plugin của người dùng (superpowers, mattpocock) và hook `SessionStart` của người dùng không được nạp. Skill và plugin dựng sẵn vẫn còn, nhưng `--tools Read,Grep,Glob` bỏ tool `Skill`, nên vai chỉ đọc không gọi được skill. Không có `--strict-mcp-config` thì connector claude.ai vẫn nạp; có nó thì `mcp_servers` rỗng, chỉ còn server trong `--mcp-config`.
- **Auto-memory.** Với `autoMemoryEnabled:false` trong settings, system prompt không còn phần memory. Lần chạy đối chứng không có cờ này thì có dòng "You have a persistent file-based memory at …".
- **Hook.** Hook trong file `--settings` vẫn chạy. `UserPromptSubmit` nhận `session_id`, `transcript_path`, `cwd`, `prompt_id`, `permission_mode` và `prompt`. `PreToolUse` nhận `tool_name`, `tool_input.command`, `model` và `context_window.context_window_size` (1000000 với haiku-5-5); `contextUse` lấy cửa sổ ngữ cảnh từ đây. Chuỗi tiến trình là hook → sh → claude (comm `claude`), nên nhận diện theo tổ tiên tiến trình dùng được cho hook và server MCP. Env của hook có `CLAUDE_PID`, `CLAUDE_CODE_SESSION_ID` và các biến `HERDR_*` của pane.
- **Gói bộ nhớ.** `--append-system-prompt-file <file>` có (dù `--help` không liệt kê): cờ lạ thì báo lỗi, file thiếu thì báo "Append system prompt file not found". Nội dung gói xuất hiện trong system prompt.
- **Hộp thoại tin cậy.** Khởi động tương tác (qua pty của `script`, không phải pane Herdr) trong thư mục chưa tin cậy thì hiện "Quick safety check: Is this a project you created or one you trust?", kể cả với `--setting-sources project,local`. Trạng thái tin cậy nằm ở `~/.claude.json` (hoặc `$CLAUDE_CONFIG_DIR/.claude.json`), khoá `projects[<đường dẫn tuyệt đối>].hasTrustDialogAccepted: true`. Thư mục cha đã tin cậy thì phủ cả thư mục con (thử với `CLAUDE_CONFIG_DIR` tạm). `ensureTrusted` chỉ ghi khi không có thư mục cha nào được tin cậy, bằng đọc rồi đổi tên file, và không bao giờ ném lỗi.
- **Chặn bằng `UserPromptSubmit`** (một phần của S4). `{"decision":"block","reason":…}` dừng prompt, chi phí 0, model không thấy gì. Nhưng transcript ghi lại một hàng system "UserPromptSubmit operation blocked by hook:\n<reason>\n\nOriginal prompt: /herd …" và một queue-operation chứa nội dung gõ. Vậy **reason và lệnh `/herd` đã gõ đều nằm trong transcript mà agent đọc được**. Hệ quả: không bao giờ đưa mã xác nhận vào reason. Mã là thứ người gõ vào, nên chính nó cũng nằm trong transcript, nhưng chỉ dùng được một lần và đã bị xoá khi xác nhận. `--disable-slash-commands` không làm hook mất `/herd`.
- **Không dùng `--bare`.** Cờ này tắt hook, mà `/herd` cần hook (M7).
- `[CHƯA KIỂM]` (cần một pane Herdr thật; kiểm trong bước 3 lúc chạy thật, trước khi bật cho một đội):
  1. Prompt do `herdr agent prompt` gửi (nhiều dòng, bracketed paste) hiện trong hàng user thế nào. Bằng chứng so hash sau khi chuẩn hoá CR và khoảng trắng cuối dòng; nếu Claude đổi gì khác thì kết quả là `unverified_reply`, không bao giờ là trả lời giả. Cách kiểm: một Lead Claude, `herdgate agents ask` một Peer, rồi đọc `report`.
  2. `agent_session` mà Herdr báo cho pane Claude. `identifies` chấp nhận khi không có, `id` trùng phiên, hoặc `path` có tên file là phiên; sai thì từ chối. Cách kiểm: `herdr agent list --json` khi một Peer Claude đang chạy.
  3. Reason của hook có lọt vào ngữ cảnh model ở lượt sau không. Cách kiểm: `/herd team`, rồi hỏi agent nó thấy gì.
  4. Hàng ghi lại khi ngắt bằng Esc. Mẫu `[Request interrupted by user` lấy từ định dạng đã biết của Claude Code. Cách kiểm: `control <peer> interrupt` khi đang chạy tool.
  5. Tín hiệu "stopped" của Herdr cho pane Claude (để `sweepMembers` dùng). **Giả định của bước 4** (đọc help và schema của Herdr 0.9.5, chưa có pane thật): Herdr không có trạng thái "stopped"; `agent wait` chỉ biết idle, working, blocked, done, unknown, và `done` là xong một lượt, không phải agent đã dừng. Vì vậy `memberLive` (team-watch.mjs) coi phiên Claude đã dừng khi: pane còn mà `agent list` không còn agent trong đó (`exited`), pane mất (`gone`, `closed`), hoặc trong pane là agent khác hay một phiên Claude khác (`different_agent`: `agent_session` không phải phiên của thành viên). Không bao giờ coi là dừng khi chính handoff của thành viên đang khởi chạy lại nó (trạng thái launching/proving). Cách kiểm: một Peer Claude, gõ `/exit` trong pane, rồi `herdr agent list --json` phải không còn dòng của pane đó.
  6. Lệnh thoát phiên trong bàn giao (04 §5): Pi `/quit` (README của pi-coding-agent), Claude `/exit`, gửi bằng `herdr agent prompt`. Code chờ agent rời pane (tối đa 5 giây) rồi mới khởi chạy phiên mới; không rời thì bàn giao ghi lý do và thử lại ở lượt sau. Cách kiểm: `herdr agent prompt <tên> /exit` vào một pane Claude, rồi `herdr agent list`.

**Kết quả S4** (2026-12-15, Herdr 0.9.5; chỉ đọc help và schema API, không mở pane):
- `herdr notification show <title> [--body] [--position] [--sound none|done|request]`. Schema `NotificationShowParams` = `{title, body, position, sound}`. Kết quả là `shown`, `disabled`, `rate_limited`, `no_foreground_client` hoặc `busy`. **Không có hành động bấm được.** Vì vậy kênh xác nhận 2 (bấm trong thông báo Herdr) không làm được.
- Kênh còn lại là herdview: nút approve, hoặc mã một lần mà herdview chỉ cho chủ, gõ lại bằng `/herd confirm <mã>`. Shell của chủ vẫn dùng được (`herdgate agents approve <id>`).
- Phần hook của S4 xem ở kết quả S1 phía trên: chặn được, nhưng reason nằm trong transcript.

**Kết quả S5** (2026-12-16, Herdr 0.9.5; ticket 06. Theo manifest plugin `herdr-plugin.toml` (các khối Herdr cho phép); không mở pane):
- Herdr **không có kiểu service** hay timer cho plugin. Plugin chỉ có `[[actions]]`, `[[entrypoints]]` (pane), `[[startup]]` và `[[events]]` (sự kiện pane). Không tiến trình nào của plugin sống giữa hai lần hook.
- Vì vậy trigger của watcher là chính các hook: `[[startup]]` và các `[[events]]` của pane (`index.mjs`) gọi `ensureWatcher` sau `reconcile`, khi `teams.enabled`. `ensureWatcher` chỉ spawn khi không ai giữ khoá `watcher` trong registry. Tiến trình tách ra (`detached`, `stdio: ignore`, `unref`) và môi trường đã lọc như của runner, chỉ giữ thêm `HERDR_SOCKET_PATH` và `HERDR_BIN_PATH`.
- Watcher **tự hẹn giờ lại**: giữ khoá `watcher` (TTL bằng hai lần chu kỳ cộng 1 phút, gia hạn mỗi vòng), quét, rồi ngủ `guard.watch_minutes` (mặc định 5). Nếu tiến trình chết, khoá hết hạn và hook kế tiếp khởi động lại. Watcher dừng khi teams tắt (nhả khoá), khi registry mất, hoặc khi một watcher khác giữ khoá.
- Mỗi vòng (`watchOnce`) chạy cả khi không member nào đang hoạt động: hết hạn approval (Supervisor có approval bị từ chối hoặc hết hạn được báo ngay); `sweepTimers` (câu hỏi quá hạn, tin chưa chứng minh); `sweepPendingMain` (merge chờ chủ dự án); xoá khoá đã hết hạn; `checkBudgets`. Watcher chỉ ghi registry. Khi có lượt giao đến hạn cho member sống, nó gọi `herdr plugin action invoke dev.herdgate.agents.inbox-scan`, và controller giao tin như thường, có pane và có chứng minh.
- `[CHƯA KIỂM]`, cần Herdr thật: tiến trình tách ra từ hook có sống qua lúc pane của hook đóng không (Herdr có thể giết cả process group; `detached` tạo group mới nên dự kiến là sống), và `plugin action invoke` gọi từ ngoài pane có được chấp nhận không. Nếu watcher không sống được thì mọi tiến trình herdgate vẫn quét như trước (R8); watcher chỉ thêm việc quét khi không có ai.

## 6. Nhật ký review

| Lượt | Người review | Kết quả | Đã xử lý ở đâu |
|---|---|---|---|
| Builder check (14/12) | agent độc lập | 6 câu hỏi | README §2 (T11, T12), 03 §3.3 |
| Tự review lần 2 (15/12) | người thiết kế | 10 lỗ hổng | 02 §5–6, 03 §3.3–3.4 |
| Review độc lập (15/12) | agent độc lập | B1–B3, M1–M13, phần nhỏ | B1 → 02 §3; B2 → 02 §4.1; B3 → 02 §7.4, T18; M1 → 02 §3; M2 → 02 §2 `turns`; M3 → 03 §3.3; M4 → 03 §3.2; M5 → 02 §7.1; M6 → 02 §2; M7 → 02 §5, S5; M8 → 04 §5; M9 → 02 §6; M10 → 03 §4.4; M11 → 03 §3.5, §4.3; M12 → 03 §1, 02 §7.1; M13 → 03 §4.3 |
| Nghiên cứu bộ nhớ (15/12) | agent độc lập | 7 nguồn | 04 |
| Review độc lập lần 2 | agent độc lập | 4 blocker, 9 major, ~15 minor; tất cả đã xử lý | §7 |

## 7. Review độc lập lần 2

Người review đọc cả 6 tệp và kiểm lại với code (`plugin/agents`), `pi --help`, `claude --help`, `herdr`. Các cờ CLI được nêu đã được kiểm lại với `--help`: `--permission-mode dontAsk`, `--setting-sources`, `--bare` (tắt cả hook), `-ne`, `-np`.

| # | Mức | Phát hiện | Xử lý |
|---|---|---|---|
| B1 | blocker | `team/<lead>` và `team/<lead>/<task>` không cùng tồn tại được (ref file và thư mục) | nhánh `team/<lead>/work`, `/int`, `/t/<task>` (02 §7.1) |
| B2 | blocker | `update-ref` vào nhánh đang checkout làm lệch index; Lead commit `-a` sẽ hoàn tác việc của Peer; `main` đổi làm checkout production bẩn | `int` không checkout ở đâu; `integrate`; hook của Lead thấy `main` đổi thì áp Q1 ngay (02 §7.1, §7.4) |
| B3 | blocker | "thiếu `HERDGATE_MEMBER`" = chủ dự án; `/herd` gõ hộ qua `herdr agent prompt` | danh tính theo cây tiến trình; ba loại lệnh, lệnh thay đổi từ pane agent cần xác nhận (02 §3) |
| B4 | blocker | lệnh test lấy từ `.herdgate/team.json` trong cây đang kiểm | chỉ từ state dir; `.herdgate/**` ngoài scope (02 §4.1, §10) |
| M1 | major | leo thang và mồ côi trái ma trận tin; Supervisor không nghiệm thu được Peer | câu hỏi giữ người nhận, chỉ báo bậc trên; mồ côi đóng băng, chủ dự án giữ hộ, dựng lại Lead cùng `member_id` (03 §3.3, 02 §6) |
| M2 | major | lượt trả lời bị định tuyến hai lần; lượt gom tin mất hop; `sent` không lối ra; `REOPEN` không gỡ được; hai câu trả lời | trả lời chỉ đi như `answer`; `cause_msgs[]`, hop = max+1; `delivered_unproven`; `resolve`; bỏ bản sao (03 §3.1–3.3, 02 §5) |
| M3 | major | bỏ đói `steer` của chủ dự án; hạn tính từ lúc vào hàng; trần chặn kết quả lượt; gom thức trễ việc gấp | tin chủ dự án lên đầu, nâng bậc theo tuổi, xoay vòng người gửi; hạn từ lúc giao; miễn trần; danh sách thức ngay (03 §3.4, 02 §5) |
| M4 | major | bàn giao: rơi tin khi người nhận chết, chờ `ask` mở, gói thiếu trạng thái đang bay, hai phiên một pane, hash không thấy trong transcript | giữ tin cho người giữ hộ; chuyển `ask` pending; gói đủ mục; cùng pane, tuần tự; chứng minh bằng prompt đầu (04 §5) |
| M5 | major | `--tools` của Pi bỏ tool extension; Supervisor không có shell mà phải chạy lệnh và ghi file | `herdgate_*` trong mọi allowlist chỉ đọc; `herdgate_charter` (02 §4.1) |
| M6 | major | cổng kiểm chạy trong tiến trình tình cờ, thừa hưởng token | bộ chạy hệ thống tách riêng, môi trường sạch (02 §5) |
| M7 | major | Claude treo ở hộp thoại quyền; hộp thoại tin cậy; `--bare` tắt hook; auto-memory và skill người dùng | `dontAsk`, `--setting-sources`, tin cậy sẵn, không `--bare` (02 §4.1, 04 §4, S1) |
| M8 | major | không chụp được trước `reset --hard` của Lead; `add -A` chậm trên repo lớn | hook `PreToolUse`/tool call chụp trước lệnh huỷ; chép index thật trước khi `add -A` (02 §7.2) |
| M9 | major | Pi cha làm Lead ngầm trong checkout production, đích merge không rõ | "Lead cũ": giữ nghĩa cũ, không merge tự động (02 §3) |
| m | minor | ràng buộc pane theo `HERDR_PANE_ID`; một người ghi mỗi kho; `.herdgate/` bị commit; trích `lessons[]`; "giữ-team" không qua chủ dự án; `contradicts` tuỳ tiện; kiểm bằng chứng; đồ thị chờ quá chặt; hook Peer chặn ref nội bộ; vòng lặp cổng kiểm; tham chiếu chéo sai; trạng thái thiếu; hai trần pane; thứ tự merge, tóm tắt cho chủ dự án, Peer hỏi Peer bằng code | đã sửa lần lượt ở 02 §3, §4.1, §5, §7, §10; 03 §2, §3; 04 §2, §5–§7 |
| — | thiếu | bề mặt lệnh, máy trạng thái của yêu cầu duyệt, cấu hình, ai thực hiện chuyển trạng thái | 02 §3, §9, §10, §11 |

**Rủi ro còn lại sau lượt này**, đều đã có trong sổ rủi ro và spike:
- S1, S2, S4, S6 chưa kiểm. Mọi cờ và hành vi được đánh `[CHƯA KIỂM]` đều có phương án thay thế, hoặc làm bước tương ứng bị dừng chứ không gây hỏng ngầm.
- Agent cố tình lách luật vẫn làm được (README §4); lưới an toàn là snapshot, reflog và nhật ký.
- R20: skill người dùng lấn thẻ vai của Pi, chỉ đo được khi chạy thật.
