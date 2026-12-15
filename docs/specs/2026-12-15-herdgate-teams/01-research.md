# Nghiên cứu: đội agent nhiều loại CLI, sống lâu, nói chuyện với nhau — cho herdgate agents

Ngày: 2026-12-14. Chỉ đọc repo; mọi khẳng định có URL hoặc lệnh. `[CHƯA KIỂM]` = chưa xác minh từ nguồn gốc.

## 1. Tóm tắt (10 dòng)

1. **Kênh duy nhất chạy cho mọi loại agent là `herdr agent prompt`** (gõ text + Enter vào terminal, 24 kind kể cả pi/claude/codex/opencode); nó tự đánh thức agent idle, nhưng không mang danh tính người gửi và không có ack ngoài đổi trạng thái (`herdr agent prompt --help`; herdr docs agent-automation).
2. Mỗi CLI có kênh "native" tốt hơn: Pi `pi.sendMessage(..., {triggerTurn, deliverAs})` (herdgate đang dùng), Claude Code inbox socket / `asyncRewake` hook / channels, Codex `codex queue --thread --message`, OpenCode HTTP `POST /api/session/{id}/prompt`.
3. Claude Code agent teams = lead + teammates + task list có file lock + mailbox JSON mỗi agent; tin tới agent bận được đọc giữa các tool call, agent idle được mở turn mới; vẫn experimental, nhiều giới hạn (không resume, task status trễ, lead cố định).
4. Claude Code coi tin từ session khác là **không phải người dùng**: không duyệt permission, không chạy slash command, có rate-limit/dedupe/trần 50 tin và tự dừng chuỗi trả lời dài — đây là mẫu chống loop/injection nên chép.
5. Codex: subagent bật mặc định nhưng chỉ cha–con (không thấy agent-to-agent trong docs); `codex mcp-server` đã bị bỏ, thay bằng `codex app-server` (JSON-RPC, `turn/start`, `turn/steer`); **không pin được session id lúc launch**.
6. Pin session id lúc launch: Claude `--session-id <uuid>` và Pi `--session-id <id>` có (help cục bộ); Codex không (source `tui/src/cli.rs`); Herdr integration hook báo session id cho cả ba.
7. A2A 1.0 là giao thức HTTP giữa agent có Agent Card/Task/contextId và trạng thái `INPUT_REQUIRED`; nặng cho agent TUI cục bộ, nhưng mô hình Task-state đáng mượn.
8. Lỗi phổ biến (MAST, Anthropic): lặp bước, bỏ qua input agent khác, kết thúc sớm, verify sai, ủy quyền mơ hồ → trùng việc, ~15× token so với chat.
9. Đề xuất: mailbox trong SQLite của herdgate (đã là outbox), phong bì có `from/to/msgId/hop`, giao qua adapter theo kind (native nếu có, fallback `herdr agent prompt`), **bằng chứng = msgId xuất hiện trong transcript người nhận**.
10. Giữ D2/A4: peer chỉ được gửi *thông tin/câu hỏi*, không giao việc, không `start`, không `verdict/retire`; chỉ chủ (cha đã dispatch hoặc người) nghiệm thu.

## 2. Kiểm tra cục bộ (lệnh chỉ đọc, 2026-12-14)

| Mục | Kết quả | Lệnh |
|---|---|---|
| Herdr | 0.9.5; `agent` có `list,get,read,send-keys,prompt,rename,focus,wait,attach,start,explain` | `herdr --version`, `herdr agent --help` |
| `agent prompt` | `<TARGET> <TEXT> [--wait] [--until idle\|working\|blocked\|done\|unknown] [--timeout MS]`; agent đang `blocked` → `agent_blocked`, không gửi gì; không theo dõi từng turn | `herdr agent prompt --help` |
| `agent start` | `<NAME> --kind <KIND> --pane <ID> [--timeout] [-- AGENT_ARG...]`; kind: `pi, claude, codex, gemini, cursor, devin, agy, cline, omp, mastracode, opencode, copilot, kimi, kiro, droid, amp, grok, hermes, kilo, qodercli, qwen, letta, maki, muse`; pane phải ở shell prompt | `herdr agent start --help` |
| `agent list` | JSON mỗi agent có `agent`, `agent_session` (`kind: "path"` cho pi = file `.jsonl`; `kind: "id"` cho claude = UUID), `agent_status`, `state_change_seq`, `pane_id` | `herdr agent list` |
| Binaries | `claude` 2.1.346 có; `pi` 1.9.0 có (package `@earendil-works/pi-coding-agent` 0.80.3, repo `github.com/earendil-works/pi`); **`codex` và `opencode` không có** | `command -v ...`, `claude --version`, `pi --version` |
| claude flags | `--session-id <uuid>`, `-r/--resume [id\|name]`, `-c/--continue`, `--fork-session`, `--model`, `--fallback-model`, `-n/--name`, `--bg/--background`, `--agent`, `--agents`, `--input-format stream-json` (chỉ `-p`), `--mcp-config`, `--plugin-dir`, `--remote-control`; `--channels`, `--teammate-mode` không hiện trong help (docs nói vậy) | `claude --help` |
| pi flags | `--session <path\|id>`, `--session-id <id>` ("Use the current directory's existing session with the ID, creating it otherwise"), `--fork`, `-c`, `-r`, `--model provider/id[:thinking]`, `--mode text\|json\|rpc`, `-e/--extension`, `--session-dir` | `pi --help` |
| codex | Không cài → flag lấy từ docs/source (mục 4) | — |

Herdgate hiện tại: callback về cha qua extension Pi đọc SQLite (outbox) bằng `fs.watch` + heartbeat 2 s, rồi kiểm "đã nhận" bằng cách tìm `custom_message` có `requestId/workerId` trong branch session (`plugin/agents/server/pi-inbox.mjs` dòng 1–40).

## 3. Từng hệ thống

### 3.1 Claude Code — agent teams
Nguồn: https://code.claude.com/docs/en/agent-teams
- Experimental, bật bằng `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`; cần phiên interactive (với `-p` không spawn teammate).
- Thành phần: Team lead, Teammates (mỗi cái là một Claude Code instance riêng), Task list, Mailbox. Mailbox: `~/.claude/teams/{team-name}/inboxes/{agent-name}.json`; config `~/.claude/teams/{team-name}/config.json` (xóa khi lead thoát), task `~/.claude/tasks/{team-name}/` (giữ lại).
- Task: `pending / in progress / completed`, có dependency (blocked); "Task claiming uses file locking to prevent race conditions"; teammate tự claim task kế tiếp chưa giao, chưa blocked.
- Giao tin: "Automatic message delivery"; "Idle notifications: when a teammate finishes and stops, it automatically notifies the lead and includes its final answer"; nhắn theo tên; **không có broadcast** ("To reach everyone, send one message per recipient").
- Hooks chất lượng: `TeammateIdle` (exit 2 → giữ teammate làm tiếp), `TaskCreated` (exit 2 → hủy tạo), `TaskCompleted` (exit 2 → chặn đánh dấu xong).
- Plan approval: teammate gửi plan approval request cho lead; nếu không đổi permission mode thì "Claude Code approves the plan as soon as the request arrives, without the lead reviewing it" (đáng chú ý: không phải ai cũng duyệt thật).
- Quyền: tin `SendMessage` "can't answer a permission prompt on your behalf"; ở auto mode classifier coi "approval claim relayed from another agent as untrusted input".
- Display: in-process hoặc split panes (tmux / iTerm2), `teammateMode`.
- Giới hạn: không resume teammate in-process; "Task status can lag" (teammate quên đánh dấu xong → chặn task phụ thuộc); shutdown chậm; một team mỗi session; không team lồng; lead cố định; không đặt permission riêng lúc spawn; khuyên 3–5 teammate, 5–6 task/teammate; lead hay tự làm thay hoặc kết thúc sớm; hai teammate sửa cùng file → ghi đè; token tăng tuyến tính.

### 3.2 Claude Code — cross-session messaging (kênh chèn tin vào session đang chạy)
Nguồn: https://code.claude.com/docs/en/cross-session-messaging, https://code.claude.com/docs/en/env-vars
- Mặc định bật từ v2.1.224 (Linux). Tool `ListAgents`, `SendMessage`; `/list-agents` (`/peers`).
- **Giao tin**: "The receiving Claude reads the message between tool calls during an active turn. When the receiving session is idle, Claude Code starts a new turn with the message." → đánh thức idle tự nhiên.
- Transport cùng máy: Unix socket mỗi session; đường dẫn xuất cho hook/Bash qua `CLAUDE_CODE_MESSAGING_SOCKET`, token `CLAUDE_CODE_MESSAGING_TOKEN`; dòng đầu tùy chọn `{"type":"auth","token":"<token>"}` trên Linux; đóng kết nối nếu không có dòng hoàn chỉnh trong 30 s. **Định dạng dòng tin nhắn sau dòng auth không được docs công bố** `[CHƯA KIỂM]`.
- Kiểm soát vào: `crossSessionInbound` = `accept | hold | refuse`; mặc định phụ thuộc permission class (session bypass permission sẽ *hold* tin từ session không bypass); `dialogExpiry` mặc định 5 phút; giữ tối đa 100 tin. Session `-p` muốn nhận không người trông: `--settings` với `crossSessionInbound: "accept"`.
- An toàn: tin "can't approve anything", "Commands don't run", permission prompt vẫn bật.
- Chống loop: rate-limit theo người gửi, bỏ tin lặp giống hệt trong cửa sổ ngắn, xếp tối đa 50 tin; vẫn có thể trao đổi chậm "thousands of messages"; khi quá dài trả `Not delivered: this session keeps answering other sessions` và cần người gõ prompt.
- `notify_when_idle`: đăng ký một thông báo khi session kia idle/thoát, hết hạn 12 h.

### 3.3 Claude Code — hooks và channels
Nguồn: https://code.claude.com/docs/en/hooks, https://code.claude.com/docs/en/channels, https://code.claude.com/docs/en/channels-reference
- 35 hook event, gồm `SessionStart`, `UserPromptSubmit`, `Stop`, `SubagentStop`, `TeammateIdle`, `TaskCreated`, `TaskCompleted`, `FileChanged`, `SessionEnd`…
- `additionalContext` chèn được ở `SessionStart`, `UserPromptSubmit`, `PreToolUse/PostToolUse`, `Stop`, `SubagentStop`… (bọc thành system reminder, không phải chat message).
- `Stop` chặn dừng bằng `decision: "block"` + `reason` hoặc exit 2.
- **`asyncRewake: true`**: hook chạy nền, "Exit code 2 wakes Claude", stderr/stdout hiện cho Claude như system reminder → cơ chế có tài liệu để *đánh thức* session idle từ ngoài (ví dụ watcher chờ outbox herdgate). Cách nó được ghi vào transcript `.jsonl` `[CHƯA KIỂM]`.
- Channels (research preview): MCP server khai `capabilities.experimental['claude/channel']`, đẩy `notifications/claude/channel` `{content, meta}` → Claude thấy `<channel source=... ...>`; bận thì gom vào turn sau; không ack ("resolves when the message is written to the transport"); server tự viết phải chạy với `--dangerously-load-development-channels server:<name>` và **xác nhận dialog interactive**, bị bỏ qua ở `-p`; cần đăng nhập Anthropic (không Bedrock/Vertex/Foundry). Docs: "An ungated channel is a prompt injection vector."
- Session id: `--session-id <uuid>` pin lúc launch (`claude --help`); transcript ở `~/.claude/projects/<cwd-slug>/<id>.jsonl` `[CHƯA KIỂM trong nguồn chính thức lần này; quan sát quen thuộc]`.

### 3.4 OpenAI Codex CLI
- Subagents: "Current Codex releases enable subagent workflows by default"; `[agents]` `enabled`, `max_concurrent_threads_per_session` (alias `max_threads`), `default_subagent_model`, `default_subagent_reasoning_effort`, `interrupt_message`; role `default/worker/explorer`, custom TOML ở `~/.codex/agents/`; subagent kế thừa sandbox/approval; docs không mô tả agent-to-agent, chỉ trả tóm tắt về thread chính — https://learn.chatgpt.com/docs/agent-configuration/subagents (redirect từ developers.openai.com/codex/multi-agent). Tên tool spawn/wait `[CHƯA KIỂM]`.
- MCP server mode: "`codex mcp-server` and the `codex-mcp-server` binary have been removed", thay bằng `codex app-server` (experimental, `--listen stdio://|ws://|unix://`) — https://learn.chatgpt.com/docs/developer-commands?surface=cli. App-server: JSON-RPC (không header `jsonrpc`), JSONL qua stdio; `thread/start`, `thread/resume`, `turn/start`, `turn/steer` ("append user input to the currently in-flight turn") — https://developers.openai.com/codex/app-server.
- **`codex queue`**: "Queue a message for an existing session"; `--thread <UUID|name>` (bắt buộc), `--message <TEXT>`, `--resume` ("try to resume the thread on the local daemon or selected --remote server"); không nhận `--model`, ảnh, prompt positional — source `codex-rs/cli/src/queue_cmd.rs`, `main.rs` (repo openai/codex, release mới nhất rust-v0.177.4, 2026-12-12; `gh api repos/openai/codex/...`). Liệu tin queue có tới được TUI đang chạy trong pane Herdr (không qua daemon) hay chỉ tới khi resume `[CHƯA KIỂM]`.
- Resume/fork: `codex resume [SESSION_ID|name] [--last] [--all]`, `codex exec resume`, `codex fork`, `codex exec fork <ID>`; `-m/--model`; `exec --json` (JSONL events) — trang developer-commands.
- **Pin session id lúc launch: không có**; `resume_session_id` là "Internal ... not exposed as a public flag" (`codex-rs/tui/src/cli.rs`). Đặt tên chỉ bằng `/rename` trong TUI.
- Hooks: `hooks.json` ở `~/.codex/`, `.codex/`, `/etc/codex/`; event `PreToolUse, PermissionRequest, PostToolUse, PreCompact, PostCompact, UserPromptSubmit, SubagentStop, Stop, PreModelRequest, PostModelRequest, Interrupt, SessionStart, SubagentStart, SessionEnd`; `Stop` + `decision: "block"` tạo continuation prompt; **không có cơ chế đánh thức idle** ("doesn't start a new turn"); transcript format "isn't a stable interface" — https://learn.chatgpt.com/docs/hooks. Rollout ở `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` `[CHƯA KIỂM]`.
- Herdr: `herdr integration install codex` ghi hook báo session identity; state từ screen detection — herdr integrations.mdx (v0.9.5).

### 3.5 Pi coding agent
Nguồn: docs cài cục bộ `.../@earendil-works/pi-coding-agent/docs/extensions.md`, `rpc.md` (repo https://github.com/earendil-works/pi, package 0.80.3; tên cũ badlogic/pi-mono `[CHƯA KIỂM quan hệ đổi tên]`).
- `pi.sendMessage(message, {triggerTurn, deliverAs})`: `deliverAs` = `"steer"` (mặc định; giao sau khi turn hiện tại chạy xong tool call, trước LLM call kế), `"followUp"` (chờ agent xong), `"nextTurn"`; `triggerTurn: true` → agent idle được kích turn ngay (extensions.md ~dòng 1353–1374).
- `pi.sendUserMessage(content, {deliverAs})`: tin như người gõ, luôn kích turn; khi đang stream bắt buộc `deliverAs`.
- `input` event có `event.source` = `"interactive" | "rpc" | "extension"` → phân biệt được tin gõ tay với tin do extension chèn (extensions.md ~dòng 866).
- RPC mode (`--mode rpc`): lệnh `prompt`, `steer`, `follow_up`, `abort` (rpc.md).
- Có ví dụ `file-trigger.ts` (file watcher → `sendMessage`).
- Session: JSONL, `--session-id` pin lúc launch (help cục bộ).

### 3.6 OpenCode
- Server API: `POST /api/session` (có `parentID`), `POST /api/session/{sessionID}/prompt` (xếp hàng, trả về ngay), `POST /api/session/{sessionID}/interrupt`, `GET /api/experimental/session/{sessionID}/log?follow=true` — https://opencode.ai/docs/server/. Đây có vẻ là API V2; TUI có lộ server/port không, cờ `--session`/`--port` `[CHƯA KIỂM]` (trang CLI không liệt kê).
- Herdr integration OpenCode báo cả state lẫn session (integrations.mdx).

### 3.7 Herdr (lớp terminal)
Nguồn: https://raw.githubusercontent.com/herdrdev/herdr/v0.9.5/docs/next/website/src/content/docs/agent-automation.mdx, agents.mdx, integrations.mdx
- `agent prompt` "submits text plus encoded Enter and honors the terminal's live bracketed-paste mode. It can prompt an agent that is already working."
- Trạng thái `working/blocked/done/idle/unknown`; `completion_seq` đánh dấu transition idle là việc hoàn thành; "A timeout or `agent_prompt_stalled` does not prove that no input was sent. Read the agent before retrying".
- Cảnh báo: blocked phát hiện chặt; dialog lạ có thể hiện `idle` → "automation that trusts a mistaken idle state can type into an approval dialog".
- Integration: Pi/OMP/Kimi/OpenCode/Kilo/MastraCode báo state; Claude/Codex/Copilot… chỉ báo session identity, state từ màn hình.
- Herdr tự định vị là "one agent can create work for other agents, inspect their state, and collect their results" — không có messaging giữa agent.

### 3.8 Giao thức và công cụ khác
- **A2A** 1.0.0 (Agentic AI Foundation): Agent Card, Task, Message, Part, Artifact, `contextId`; trạng thái `TASK_STATE_SUBMITTED/WORKING/INPUT_REQUIRED/AUTH_REQUIRED/COMPLETED/FAILED/CANCELED/REJECTED`; method `SendMessage`, `SendStreamingMessage`, `GetTask`, `ListTasks`, `CancelTask`, `SubscribeToTask`; binding JSON-RPC/gRPC/HTTP+JSON; push notification qua webhook; client không tự tạo `taskId` — https://a2a-protocol.org/latest/specification/.
- **MCP làm bus**: MCP Agent Mail — danh tính bền ("GreenCastle"), inbox/outbox Markdown lưu Git + SQLite FTS5, `send_message`/`fetch_inbox`/`acknowledge_message`, file reservation lease *advisory*, `thread_id`; **chỉ polling**; bản Python maintenance, khuyên bản Rust — https://github.com/Dicklesworthstone/mcp_agent_mail. Bản chất MCP là pull: Claude docs: "Standard MCP server: Claude queries it during a task; nothing is pushed to the session" (channels.md).
- **claude-squad**: tmux session + git worktree mỗi agent, hỗ trợ claude/codex/aider/gemini (repo nêu thêm opencode/amp), `-y/--autoyes` experimental; không có messaging giữa agent — https://github.com/smtg-ai/claude-squad.
- **openbot side threads**: không tìm được nguồn công khai `[CHƯA KIỂM]`; repo đã học openbot ở `docs/research/2026-11-28-agents-learning-list.md` mục B/D.

## 4. Mẫu phối hợp và lỗi thường gặp

| Mẫu | Ví dụ | Ưu | Lỗi thường gặp |
|---|---|---|---|
| Lead-only routing (hub) | herdgate hiện tại; Codex subagents; Anthropic research | Một chủ, dễ kiểm, ít chatter | Lead nghẽn đồng bộ ("entire system can be blocked while waiting for a single subagent"); lead tự làm thay/kết thúc sớm (agent-teams Troubleshooting) |
| Shared task board + claim | Claude agent teams (file lock), Agent Mail lease | Song song, tự cân tải | Status trễ chặn task phụ thuộc; claim mà không làm; lease advisory nên vẫn xung đột; hai agent sửa cùng file ghi đè |
| Direct message (DM) | Claude `SendMessage`, Agent Mail | Chia sẻ phát hiện giữa chừng | Loop/chatter; injection; "Ignored other agent's input" (MAST FM-2.5); Information withholding (FM-2.4) |
| Broadcast | Claude không hỗ trợ (gửi từng người) | Thông báo hợp đồng chung | Bùng token N×, nhiễu |
| Blackboard (tài liệu chung) | "Update the findings doc" (agent-teams ví dụ) | Tranh luận/hội tụ giả thuyết | Ghi đè, ai là nguồn đúng không rõ |
| Pub/sub thông báo idle | Claude `notify_when_idle`, idle notification | Không polling | Hết hạn (12 h) im lặng |

Lỗi theo nguồn:
- MAST (arXiv 2503.13657, Cemri et al.): FM-1.1 disobey task spec, 1.2 disobey role, 1.3 step repetition, 1.4 loss of conversation history, 1.5 unaware of termination; FM-2.1 conversation reset, 2.2 fail to ask clarification, 2.3 task derailment, 2.4 information withholding, 2.5 ignored other agent's input, 2.6 reasoning-action mismatch; FM-3.1 premature termination, 3.2 no/incomplete verification, 3.3 incorrect verification — https://arxiv.org/html/2503.13657v3.
- Chi phí: "multi-agent systems use about 15× more tokens than chats"; spawn "50 subagents for simple queries"; ủy quyền mơ hồ → trùng việc; brief cần "an objective, an output format, guidance on the tools and sources to use, and clear task boundaries" — https://www.anthropic.com/engineering/multi-agent-research-system.
- Loop: Claude cross-session docs thừa nhận vòng chậm có thể "exchange thousands of messages"; biện pháp = rate-limit, dedupe, trần queue, dừng chuỗi dài chờ người.
- Deadlock: A chờ B, B chờ A (task dependency + "Task status can lag"); A2A giải bằng trạng thái tường minh `INPUT_REQUIRED`.
- Injection giữa agent: tin peer chạy trong context như prompt; Claude chặn bằng "can't approve anything", classifier coi approval relay là untrusted; channels yêu cầu sender allowlist.
- Ai có quyền nghiệm thu: Claude plan approval tự duyệt nếu không đổi mode (rủi ro); `TaskCompleted` hook là cổng nghiệm thu bằng máy; Codex subagent không thể tự nâng sandbox/approval.

## 5. Hàm ý cho herdgate (cụ thể)

### 5.1 Kênh chạy cho mọi loại agent
- **Đáy chung = `herdr agent prompt <target> <text>`**: có cho 24 kind, đánh thức idle, nhận cả khi `working` (agent tự xếp hàng hoặc steer — hành vi khác nhau theo CLI `[CHƯA KIỂM từng kind]`), từ chối khi `blocked`. Nhược: text đến như *người dùng gõ* → agent không phân biệt được với chủ; không ack; retry có thể gửi đôi.
- **Adapter native theo kind (ưu tiên khi có)**:
  - Pi: mở rộng extension inbox hiện có: `pi.sendMessage({customType: "herdgate.peer", details: {msgId, from}}, {triggerTurn: true, deliverAs: "followUp"})` — tin là `custom_message` có `details`, khác user row, và đã có mẫu kiểm "đã nhận" trong branch.
  - Claude Code: (a) hook `asyncRewake` cài qua plugin herdgate: watcher chờ SQLite outbox cho session id này, exit 2 với phong bì ở stderr → Claude thức dậy; (b) hoặc ghi vào inbox socket (`CLAUDE_CODE_MESSAGING_SOCKET`, đường dẫn do hook `SessionStart` báo về registry) — nhưng wire format chưa công bố và session bypass-permission sẽ *hold* tin → chỉ thử nghiệm. Channels không hợp (cần xác nhận dialog dev flag, preview).
  - Codex: `codex queue --thread <id> --message <text>` khi xác minh được nó giao tới TUI đang chạy; không thì `herdr agent prompt`. Không có wake bằng hook.
  - OpenCode: `POST /api/session/{id}/prompt` nếu TUI lộ server `[CHƯA KIỂM]`; không thì `herdr agent prompt`.
- Launch: pin id khi có (`claude --session-id <uuid>`, `pi --session-id <id>`); Codex/OpenCode đọc id từ `herdr agent list` → `agent_session` sau khi Herdr integration báo (cần `herdr integration install codex|opencode`).

### 5.2 Đánh thức agent idle
- Pi: `triggerTurn: true` (đã dùng). Claude: `asyncRewake` exit 2, hoặc cross-session socket ("starts a new turn"). Codex/OpenCode/khác: `herdr agent prompt` (chỉ khi `idle/done`, không `blocked`; sau timeout phải `agent read` trước khi gửi lại — herdr docs).
- Không polling dài: dùng `herdr agent wait --until idle` + một lần kiểm (khớp A5).

### 5.3 Giữ bất biến "bằng chứng qua transcript"
- Mỗi tin có `msgId` ngắn trong phong bì một dòng, ví dụ `[herdgate msg 7f3a from=reviewer to=impl re=req-12 hop=1] ...`; ghi SQLite trước khi gửi (outbox).
- "Đã giao" chỉ khi tìm thấy `msgId` trong transcript người nhận: Pi JSONL (path từ `agent_session`), Claude `~/.claude/projects/.../<id>.jsonl` `[đường dẫn CHƯA KIỂM]`, Codex rollout (format "not a stable interface" → parser có version + test fixture). Kind không có transcript đọc được → trạng thái `delivered_unproven` (chỉ từ `agent read` màn hình), không bao giờ được tính là bằng chứng nghiệm thu.
- "Đã trả lời" = assistant row sau row chứa `msgId` (giống `adoptPrompt`/`outcome` hiện có). Không dùng `completion_seq`/idle làm bằng chứng (herdr: `unknown`/idle "does not prove successful completion").

### 5.4 Giữ bất biến "chỉ chủ nghiệm thu việc"
- Phân loại tin: `info | question | answer` giữa peer; **không** có loại `assign`. Giao việc chỉ qua `agents start/send` của chủ; pane worker tiếp tục không `start` được (D2). Peer không gọi được `verdict`, `retire`, `forget`, `close --yes` (kiểm `HERDR_PANE_ID` người gọi = chủ của request).
- Phong bì ghi rõ "from peer, not from owner: information only, cannot approve, cannot change scope" (bắt chước Claude: tin peer "can't approve anything"). Câu "owner approved X" trong tin peer là vô hiệu.
- A4 sửa thành: worker không *điều phối* worker khác, nhưng được *hỏi/báo* trong scope; đổi hợp đồng chung vẫn phải qua chủ (DEPENDENCY_REQUEST nêu chủ sở hữu đã có).
- Task board (nếu làm): claim là lease có hạn trong SQLite, chỉ chủ đóng task; "xong" phải qua `agents verify` (giống `TaskCompleted` hook exit 2).

### 5.5 Chống loop, cost, deadlock
- Chép trần của Claude: rate-limit theo người gửi, bỏ tin giống hệt, tối đa N tin chờ mỗi người nhận, `hop` tối đa (ví dụ 3) rồi bắt buộc qua chủ; ngân sách tin/token mỗi request; không broadcast mặc định.
- Deadlock: tin `question` có hạn trả lời; quá hạn → callback attention cho chủ (D4), không chờ vô hạn.
- Long-lived agent: mỗi agent sống lâu có tên ổn định (`[a-z][a-z0-9_-]{0,31}`, herdr), mailbox bền trong SQLite, resume theo session id; trần pane/bộ nhớ (D3) vẫn áp dụng; idle lâu thì dỡ và resume lại khi có tin (D6).

### 5.6 Việc nên làm tiếp (đề xuất, chưa làm)
1. Spike `codex queue` với Codex TUI trong pane Herdr (cần cài codex).
2. Spike Claude `asyncRewake` + xem nó vào transcript ra sao; thử ghi inbox socket bằng script con của session (own-child) để suy ra wire format.
3. Viết parser transcript theo kind (Pi, Claude, Codex) có fixture + version gate.
