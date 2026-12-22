# 02 · Thiết kế kỹ thuật

Tài liệu con của [README](README.md). Vai trò và giao thức trao đổi có ở [03](03-roles-exchange.md), bộ nhớ ở [04](04-memory.md), rủi ro ở [05](05-risks.md).

## 1. Thành phần

```
                 ┌──────────────────── Guard (code) ────────────────────┐
CLI herdgate ──┐ │                                                       │
Pi extension ──┼─► Lõi: Registry SQLite · Bus · Quyền · Cổng kiểm · Git ─► AgentDriver: pi | claude | codex
MCP server  ───┤ │      (lease/CAS, outbox, turns, approvals, events)    │  (khởi chạy, nhận diện, giao tin,
/herd, herdview┘ └───────────────────────────────────────────────────────┘   chứng minh, ngắt, gói bộ nhớ)
                          ▲ quét: mọi tiến trình herdgate đang sống + watcher (S5)
```

- **Registry** (`state.mjs`, đã có): thêm các bảng ở §2.
- **Bus**: ghi tin vào outbox trong lease, giao tin qua driver ở ranh giới lượt, chứng minh việc giao bằng transcript, và suy ra nhân quả và hop (03 §3.2).
- **Quyền**: kiểm vai × hành động × danh tính (§3). Mọi lệnh và mọi tin đều đi qua đây.
- **Cổng kiểm**: kiểm task và workstream (03 §4.3–4.4) trong worktree tạm.
- **Git**: worktree, snapshot, hook, merge do code làm, dọn rác (§7–8).
- **Guard**: các luật cứng (§5).
- **Cửa vào**:
  - CLI `herdgate agents …`;
  - extension Pi: mở rộng `pi-inbox.mjs` và thêm bộ tool herdgate, hiện đang "No tools" (`pi-inbox.mjs:1`);
  - MCP server của herdgate cho Claude và Codex;
  - `/herd` trong ô chat của agent;
  - herdview.
  
  Mọi cửa vào gọi chung một lõi. Không cửa nào có logic quyền riêng.

## 2. Mô hình dữ liệu

Nguyên tắc migrate: **chỉ thêm, không đổi**.
- **Không bao giờ tăng `user_version`**. `state.mjs:26-33` ném lỗi khi giá trị này khác 1, và plugin cũ cùng herdview đang đọc nó.
- Bảng mới dùng `CREATE TABLE IF NOT EXISTS`.
- Khoá mới thêm vào `workers.body`; khoá cũ giữ nguyên nghĩa.

| Bảng | Khoá chính | Nội dung chính | Ghi chú |
|---|---|---|---|
| `workers` (đã có) | `id` | mỗi dòng là một **thành viên**. Thêm vào `body`: `role` (`supervisor`/`lead`/`peer`), `variant` (`handoff`/`advisor`/`committee`/`verify`), `kind`, `team`, `owner` (id thành viên tạo ra, `null` là chủ dự án), `scope`, `charter`, `after`, `generation`, `session`, `tokenHash`, `quota`, `launch` (tool, cờ) | `id` cố định suốt đời thành viên. Phiên, pane và terminal chỉ là thuộc tính (M8). Pi cha được ghi thành một dòng `lead` ngầm khi extension khởi động. |
| `turns` | `id` | `member`, `seq`, `cause` (`assign`/`work`/`question`/`answer`/`owner`/`steer`/`retry`/`batch`), `cause_msgs[]` (một lượt gom nhiều tin thì có nhiều), `label` (03 §3.1), `proof` (file, dev, ino, offset), `reply_ref`, `gate`, `delivery`, `snapshot` | Thay cho ô `request` duy nhất (M2). Chỉ lượt `work`/`assign` có nhãn `CANDIDATE` mới qua cổng. |
| `messages` | `msg_id` | `chain`, `hop`, `from`, `to`, `kind`, `body_ref`, `state`, `deadline`, `cause_turn`, `priority` | Trạng thái ở §2.1 |
| `approvals` | `id` | `action` (JSON, được ghim hash), `requested_by`, `state`, `code_hash`, `decided_by`, `decided_via` | Lệnh đặc quyền (T12) |
| `events` | `id` | `kind`, `subject`, `epoch`, `payload`, `handled_at`; **khoá duy nhất** trên (`kind`, `subject`, `epoch`) | Nhiều tiến trình cùng quét thì mỗi việc vẫn chỉ được xử lý một lần (M7) |
| `artifacts` | `id` | `kind` (`worktree`/`branch`/`remote_branch`/`snap_ref`/`patch`/`cache`/`report`), `ref`, `member`, `retain_until`, `keep` | Dọn rác chỉ đụng những gì có trong bảng này (§8) |
| `locks` | `name` | `holder`, `expires` | `merge:<repo>`, `shared:<repo>:<path>`, `handoff:<member>` |
| `lessons`, `team_decisions`, `notes` | | xem [04](04-memory.md) | |

**Trần pane cả máy** (M6): registry hiện có một DB cho mỗi socket Herdr (`state.mjs:7,15`). Vì vậy đếm pane trên cả máy cần thêm một DB nhỏ cho cả máy, `~/.local/state/herdgate/machine.sqlite`, chứa bảng `placements`. Code đếm mọi thành viên, kể cả Lead và Supervisor, và giữ chỗ trong `BEGIN IMMEDIATE` trước khi mở pane.

### 2.1 Trạng thái

**Tin nhắn**: `queued → sent → proven → answered`. Ngoài ra có các trạng thái kết thúc khác:

| Trạng thái | Khi nào |
|---|---|
| `rejected` | Guard từ chối: vượt trần, sai quyền, hoặc tạo vòng chờ |
| `expired` | quá hạn, đã leo thang |
| `superseded` | câu trả lời tới sau khi đã leo thang |
| `cancelled` | người nhận bị retire hoặc chết |
| `delivered_unproven` | loại agent này không chứng minh được việc giao; không bao giờ tính là bằng chứng |

Một tin đã `sent` mà chưa rõ kết quả thì **không bao giờ gửi lại**. Đây là luật cũ: một lần giao không rõ kết quả thì không phát lại.

**Thành viên**:
```
planned → starting → idle ⇄ working → (blocked) → retiring → retired
                         ↘ paused ↗        ↘ handing_off → idle (cùng member_id, generation+1)
Peer: (Lead chết) → orphaned → (Lead dựng lại) → idle | retired
any → gone/exited (pane chết) → xử lý ở §6
```

**Lượt**: `open → settled | interrupted | provider_error | uncertain`. Lượt `settled` → `gated (passed | failed | skipped)` → `reported` → `accepted | rejected`. Lượt `uncertain` không bao giờ được thử lại (bất biến); lượt `interrupted`/`provider_error` vẫn được báo (T13).

## 3. Danh tính và quyền

- **Danh tính thành viên.**
  - Lõi xác định người gọi theo **cây tiến trình**: đi ngược `ppid` từ tiến trình gọi lệnh. Gặp tiến trình agent đã đăng ký (driver ghi pid lúc khởi chạy, đối chiếu với `herdr agent list`) thì người gọi là thành viên đó.
  - `HERDGATE_MEMBER` và `HERDGATE_TOKEN` (registry chỉ lưu hash) chỉ dùng để kiểm chéo. **Thiếu biến môi trường không bao giờ có nghĩa là chủ dự án.** Nếu không, một agent chạy `env -u HERDGATE_MEMBER herdgate …` là thành chủ dự án.
  - Không dựa vào `HERDR_PANE_ID`, vì terminal id được tạo lại mỗi khi Herdr khởi động lại (`plugin/agents/README.md:440`).
  - **Giới hạn đã biết và chấp nhận** (2026-12-22 tối, `docs/specs/2026-12-22-agents-risk-review/tickets/04-identity-detach.md`): một tiến trình do agent sinh ra rồi **tách khỏi cây** (`setsid`, `nohup … &`, double-fork, `systemd-run`) có cha là subreaper/init, phía trên không còn agent nào → kết luận là chủ dự án. Chấp nhận, vì (1) cùng uid thì agent đã có mọi quyền của chủ dự án — đọc/ghi chính registry của plugin, file, socket — nên lớp duyệt là guard chống nhầm, không phải OS sandbox; (2) ở tầng OS không có gì phân biệt nó với chủ dự án chạy không tương tác (ssh không tty, unit systemd, script, harness e2e): mọi luật "cây phải đi qua herdr-core hay một terminal đăng nhập" đều đánh trúng những luồng đó. Khe chỉ có nghĩa khi `approvals` về `owner`; máy này để `auto` cho tới khi chủ dự án báo mở lại (risk-review README §4.1). Nếu một ngày mở lại `owner`: làm trước biến thể dùng `HERDR_PANE_ID` còn trong env của tiến trình tách — pane của worker/Lead/Peer có ghi id, pane của Pi cha chưa — đóng được đường vô tình (`nohup … &`), không phải đường cố ý (`env -i`).
- **Pi cha.** Extension đăng ký Pi cha thành một dòng `lead` ngầm, gọi là **Lead cũ**. Lead cũ giữ đúng hành vi hiện nay: dựng worker, nhận callback, `verdict` theo nghĩa cũ. Nó **không** có hiến chương, nhánh tích hợp, merge tự động hay cổng kiểm (M9). Muốn dùng tính năng team thì chủ dự án tạo một Lead thật.
- **Chủ dự án là một danh tính, không phải một vị trí.** Lệnh chia ba loại:

  | Loại | Ví dụ | Từ shell hay herdview (cây tiến trình không có agent nào) | Từ `/herd` trong pane của agent |
  |---|---|---|---|
  | chỉ đọc | `team`, `status`, `recall`, `results` | chạy ngay | chạy ngay |
  | thay đổi | nhắn tin, `steer`, `control`, `decision` | chạy ngay | **cần xác nhận**, vì agent có thể gõ hộ bằng `herdr agent prompt` |
  | đặc quyền | nghiệm thu, tạo Supervisor hay Lead, nâng hạn mức, retire, duyệt yêu cầu, duyệt bài học, đổi cấu hình | **cần xác nhận** | **cần xác nhận** |

  - "Cần xác nhận" nghĩa là code tạo một dòng `approvals`, và dòng đó chỉ được thi hành khi chủ dự án xác nhận qua một kênh agent không chạm được. Có ba kênh:
    1. nút trên herdview, trong phiên đã đăng nhập;
    2. hành động bấm được trên thông báo Herdr `[CHƯA KIỂM]` (S4);
    3. mã 6 ký tự chỉ hiện trên herdview, gõ lại bằng `/herd confirm <mã>`.
  - **Trạng thái của một yêu cầu duyệt**: `pending → approved → executed`, hoặc `pending → rejected`, hoặc `pending → expired` (mặc định sau 24 giờ).
    - Hash của hành động được ghim lúc tạo. Hành động thay đổi thì lời xác nhận cũ không còn hiệu lực.
    - Trong lúc chờ, người yêu cầu tiếp tục việc khác: `ask` không chặn chờ duyệt, và Supervisor chờ hạn mức thì không tạo Lead đó.
- **`/herd`**: Pi dùng `pi.registerCommand`, Claude dùng hook `UserPromptSubmit`.
- **Bus vô hiệu `/` ở đầu dòng** trong mọi tin nó tự gõ vào pane.
- **Vượt độ sâu** (Lead tạo Lead, Supervisor tạo Supervisor, Peer tạo bất kỳ ai) thì **luôn bị từ chối**, không đưa vào chờ duyệt.
- **Hành động do code tự khởi xướng** (cổng kiểm, merge khi `accept`, leo thang, dọn rác) chạy dưới danh tính **hệ thống**. Danh tính này không phụ thuộc tiến trình nào tình cờ phát hiện ra sự kiện (§5).

## 4. `AgentDriver`

```ts
interface AgentDriver {
  kind: "pi" | "claude" | "codex";
  launch(spec: MemberSpec, pack: MemoryPack): { args: string[]; env: Record<string,string>; sessionId?: string };
  identifies(herdrAgent, member): boolean;
  locateTranscript(member): string | null;
  turns(transcript, since): Turn[];                 // tách lượt, nguyên nhân, nhãn, văn bản cuối
  deliver(member, envelope): Promise<"sent" | "busy" | "blocked" | "failed">; // chỉ ở ranh giới lượt
  proveDelivered(transcript, msgId): Proof | null;
  interrupt(member): Promise<void>;                 // phím ngắt đúng của loại đó
  classifyError(transcript | screen): ProviderError | null;
  contextUse(transcript): { used: number; window: number } | null;   // cho bàn giao
  safeWaitMs: number;                               // < timeout tool bash của loại đó (ask --wait)
  installHooks?(member): void;                      // /herd, nạp lại bộ nhớ sau compaction
  setModel?(member, model): Promise<void>;
}
```

| Loại | Chốt phiên | Giao tin | Chặn `/herd` | Nạp bộ nhớ | Transcript |
|---|---|---|---|---|---|
| Pi | `--session-id` | `pi.sendMessage(…, {triggerTurn, deliverAs:"followUp"})`; dự phòng `herdr agent prompt` | `pi.registerCommand` ✓ | `--append-system-prompt` ✓ | JSONL, đã có parser |
| Claude | `--session-id <uuid>` mới mỗi phiên | spike S1 | `UserPromptSubmit` (S4) | `--append-system-prompt`, `--add-dir` ✓ | JSONL `[CHƯA KIỂM]` vị trí |
| Codex | lấy từ `agent_session` | spike S2 | `[CHƯA KIỂM]` | `AGENTS.md` phủ lên, hoặc config `[CHƯA KIỂM]` | rollout JSONL, parser có version |

### 4.1 Khởi chạy theo vai

| Vai | Pi | Claude | Codex |
|---|---|---|---|
| Supervisor | `--no-mcp -ne -e <ext-herdgate> --no-skills -np --tools read,grep,find,ls,herdgate_*` | `--strict-mcp-config --mcp-config <herdgate>`, `--tools` chỉ đọc cùng tool MCP herdgate | sandbox chỉ đọc `[CHƯA KIỂM]` |
| Lead | đủ tool như hiện nay (T11, T16, T18) | allowlist rộng: sửa file, build/test, git kể cả `push`/`merge`, publish | `[CHƯA KIỂM]` |
| Peer `handoff` | đủ tool như hiện nay; giới hạn git bằng hook (§7.3) | allowlist: sửa file, build/test, `git commit`; không có `push` | `[CHƯA KIỂM]` |
| Peer `advisor`/`committee`/`verify` | `--no-mcp --tools read,grep,find,ls,herdgate_*` | chỉ đọc cùng tool MCP herdgate | sandbox chỉ đọc |

- `--tools` của Pi là danh sách cho phép, và nó cũng bỏ luôn tool của extension (`pi --help`). Vì vậy mọi vai chỉ đọc **phải** liệt kê `herdgate_*`. Nếu không, vai đó không `ask` được, không đề xuất bài học được, và không nộp được hiến chương.
- Supervisor nộp hiến chương **qua tool** (`herdgate_charter`): nội dung được lưu thẳng vào registry, không cần ghi file.
- **Claude, mọi vai** (S1 kiểm từng cờ):
  - `--permission-mode dontAsk`: lệnh ngoài allowlist bị từ chối ngay, thay vì treo ở hộp thoại xin quyền mà không ai trả lời;
  - `--setting-sources project,local` cộng `--settings <file của herdgate>`, để tắt auto-memory, plugin và skill của người dùng. Lý do: các skill kiểu "MUST … before ANY response" giành quyền với thẻ vai, và MEMORY.md của chủ dự án thành một kênh rò giữa các team;
  - worktree được đánh dấu tin cậy sẵn;
  - **không** dùng `--bare`, vì cờ này tắt luôn hook, mà hook cần cho `/herd`.
- **Pi Lead và Peer** giữ cách khởi chạy hiện nay (T11). Skill và extension của người dùng vẫn được nạp. Rủi ro chúng lấn thẻ vai được ghi ở 05 R20 và được đo ở bước 2.

**Bước 0 phải sửa**: advisor và committee hiện chạy `--tools read,grep,find,ls` mà **không** có `--no-mcp`. Pi giữ tool MCP trong trường hợp này, nên các vai "chỉ đọc" vẫn gọi được `hostinger-vps`, `hostinger-dns`, `hostinger-billing`… (B2, đã kiểm `~/.pi/agent/mcp.json`).

**Lệnh test** trong hiến chương và brief chỉ là **tên**. Lệnh thật lấy từ `test_commands` trong cấu hình của chủ dự án ở state dir (§10), **không bao giờ** lấy từ cây mã đang được kiểm. Nếu không, một Peer chỉ cần sửa file cấu hình là đổi được lệnh test thành `true`. Vì cùng lý do, `.herdgate/**` luôn nằm ngoài `scope` của mọi thành viên.

## 5. Guard

Các số dưới đây là mặc định. Chủ dự án đặt lại được; agent thì không (T2).

| Luật | Mặc định | Khi chạm |
|---|---|---|
| Độ sâu cây (T7) | cố định | từ chối |
| Hop tối đa của một chuỗi (Bus tự suy ra) | 3 | không chuyển tiếp; gửi về chủ của chuỗi |
| Tin chờ mỗi người nhận | 20 | `rejected`, báo người gửi. **Miễn trần**: kết quả lượt, `answer` do code tạo, `control`, tin của chủ dự án, tức những thứ T13 bắt buộc không được mất |
| Tần suất gửi mỗi thành viên | 6 tin/phút | hoãn; lặp lại thì `alert`. Miễn trần giống dòng trên |
| Tin `sent` không chứng minh được | 15 phút, hoặc ngay sau `interrupt` | `delivered_unproven` cùng `alert` cho người gửi; **không** gửi lại |
| Cổng kiểm trượt liên tiếp trên một task | 3 lần | dừng tự gửi lý do; báo Lead |
| Hỏi qua lại giữa hai thành viên trong một chuỗi | 8 lượt | dừng chuỗi; `alert` lên Lead |
| Hạn trả lời câu hỏi | 10 phút | `expired`; leo thang một bậc |
| Vòng chờ | — | từ chối ngay (`would_deadlock`) |
| Gom thức Supervisor | tối đa 1 lần mỗi 5 phút | gom sự kiện. **Thức ngay** với: `alert`; tin của chủ dự án; Lead `BLOCKED`, `DEPENDENCY_REQUEST` hoặc `REOPEN_REQUEST`; Lead không trả lời Peer quá hạn; thành viên chết hoặc mồ côi; tạm dừng vì ngân sách; yêu cầu duyệt bị từ chối hoặc hết hạn |
| `BLOCKED` quá lâu | 10 phút (đã có, `control.mjs:32`) | leo thang |
| Lượt không có nhãn | 3 lần liên tiếp | báo chủ |
| Pane cả máy | 12, đặt khi cài | từ chối `start`/`lead` |
| Bộ nhớ máy khả dụng | 512 MiB (đã có) | từ chối |
| Hạn mức Supervisor (T4) | chủ dự án đặt; không đặt thì chỉ còn trần pane | thành yêu cầu duyệt |
| Ngân sách token (bước 5) | theo hiến chương | `control pause` nhánh đó, `alert` |
| Sửa ngoài `scope` (phát hiện khi chụp snapshot) | — | `alert` lên Lead ngay; cổng kiểm đánh trượt |
| Lượt trả lời câu hỏi có sửa file | — | `alert` lên Lead, kèm danh sách file |

**Thang báo động**:
1. Ghi `events`.
2. Đánh thức chủ trực tiếp của thành viên (Lead hoặc Supervisor).
3. Nếu chủ trực tiếp chết, chạm ngân sách, hoặc không phản hồi trong 10 phút thì báo chủ dự án qua thông báo Herdr và herdview.

**Ai chạy Guard**:
- Mọi tiến trình herdgate đang sống đều quét: extension Pi, MCP server, hook `Stop` của Claude, `ask` đang chờ, mọi lệnh CLI.
- Có thêm một **watcher** mỗi máy, nếu spike S5 cho thấy Herdr chạy được tiến trình nền lâu dài. Nếu không, watcher là một tiến trình tách ra do `[[startup]]` của plugin khởi chạy, có khoá chỉ cho một bản chạy.
- Mọi xử lý đều qua bảng `events` idempotent, nên nhiều người quét cùng lúc cũng không làm một việc hai lần.
- **Người quét chỉ phát hiện, không làm việc nặng.** Cổng kiểm (merge thử, chạy test), merge, snapshot lớn và dọn rác đều do **bộ chạy hệ thống** làm:
  - đó là một tiến trình tách ra, nhận việc qua một dòng `events` có lease;
  - môi trường của nó đã được làm sạch: không `HERDGATE_TOKEN`, không socket Herdr, không biến của thành viên nào.
  
  Như vậy test của một Peer không thể mượn danh tính của người tình cờ phát hiện sự kiện, chẳng hạn MCP server của Supervisor. Một bộ test dài cũng không bị giết theo timeout của một tiến trình `ask` 90 giây.

## 6. Mồ côi và sập (M9)

| Sự cố | Code làm gì |
|---|---|
| Lead chết, pane đóng, hoặc bị retire khi Peer còn sống | Peer chuyển sang `orphaned`:<br>• làm nốt lượt hiện tại, rồi bị **đóng băng**: không nhận việc mới, không hỏi được;<br>• mọi tin đang chờ gửi tới Lead (kết quả `CANDIDATE`, câu hỏi) được **giữ lại**, không bị `cancelled`;<br>• **người giữ hộ** là chủ dự án, vì chủ dự án nghiệm thu được bất kỳ ai. Supervisor được báo ngay nhưng không nghiệm thu Peer.<br>Cách phục hồi chuẩn: Supervisor hoặc chủ dự án **dựng lại Lead cùng `member_id`**. Khi đó Peer về lại Lead, và các tin được giữ được giao tiếp. |
| Supervisor chết | Các Lead tiếp tục làm. Mọi việc cần Supervisor (nghiệm thu, leo thang) chuyển lên chủ dự án. |
| Supervisor sập giữa lúc tạo các Lead | Tạo Lead từ hiến chương là **idempotent** theo hash hiến chương. Supervisor chạy lại thì không tạo trùng. |
| Pane shell của chủ dự án bị đóng | Chủ dự án là một danh tính, không gắn với pane, nên không chuỗi nào bị dừng. Đây là thay đổi so với luật hiện tại "mất pane cha thì chuỗi dừng" (`plugin/agents/README.md:327`). Luật đó chỉ còn áp cho Pi cha ngầm. |
| Tiến trình herdgate chết giữa một thao tác | Lease hết hạn. Thao tác dở được thu hồi dựa trên `events` và trạng thái git: snapshot hoặc merge chưa ghi ref thì coi như chưa xảy ra. |
| Máy khởi động lại | Lúc `[[startup]]`, code đối chiếu registry với `herdr agent list` và transcript. Thành viên mất pane thì chuyển `gone`; con của nó được xử lý như các dòng trên. |
| Bàn giao phiên sập giữa chừng | Khoá `handoff:<member>`. Phiên cũ chỉ bị retire khi phiên mới đã xác nhận nhận gói (04 §5). Trước đó, mọi dòng vẫn trỏ phiên cũ. |

## 7. Git

### 7.1 Worktree và nhánh (T19)

- Mỗi Lead có ba loại nhánh. Không dùng `team/<lead>` trơn, vì git không cho tồn tại cùng lúc `team/x` và `team/x/…`.

  | Nhánh | Ai dùng | Checkout ở đâu |
  |---|---|---|
  | `team/<lead>/int`: **nhánh tích hợp** | code merge Peer vào; `merge-main` lấy từ đây | **không checkout ở đâu cả**, nên cập nhật ref không làm lệch thư mục của ai |
  | `team/<lead>/work` | Lead tự làm | worktree của Lead. Lead tự `git merge team/<lead>/int` khi cần thấy việc của Peer; khi muốn đưa việc của chính mình vào nhánh tích hợp thì gọi `herdgate agents integrate` (code merge vào `int` như với Peer) |
  | `team/<lead>/t/<task>` | Peer | worktree của Peer, dựng từ `int` **tại thời điểm `--after` được thoả** |
- Peer sửa code **không được** chạy trong checkout dùng chung. Code từ chối khởi chạy trong trường hợp đó (M12).
- Thư mục không phải repo git: không có worktree và không có snapshot. Code báo rõ điều này lúc khởi chạy.

### 7.2 Snapshot (T15)

- Có bốn thời điểm chụp:
  - mỗi lượt kết thúc;
  - trước `close`, `retire`, `forget`;
  - trước lệnh merge vào `main` do code làm;
  - lúc bàn giao.
- Cách chụp:
  1. **chép index thật** sang một index tạm;
  2. chạy `add -A` trên index tạm, nhờ đó git chỉ phải băm lại những file đã đổi, nhanh cả với repo lớn;
  3. `write-tree`, `commit-tree`;
  4. ghi vào `refs/herdgate/snap/<member>/<seq>`.
  
  Cách này không đổi HEAD, index hay nhánh của agent.
- **Chụp ngay trước lệnh git huỷ**: `reset --hard`, `checkout -- .`, `restore`, `clean`, `rebase`, `stash drop`, `branch -D`, `push --force`.
  - Claude: hook `PreToolUse` của Bash.
  - Pi: sự kiện tool call của extension herdgate `[CHƯA KIỂM]` (S6).
  
  Hook chỉ chụp rồi cho lệnh chạy tiếp, không chặn gì (T18). Nhờ vậy lượng việc có thể mất giảm từ "cả một lượt" xuống còn "không có gì".
- Không chụp:
  - file chưa track lớn hơn 50 MB;
  - file trông như secret (`.env*`, `*.pem`, `id_*`, `*.key`).
  
  Danh sách file bị bỏ qua được ghi vào bản snapshot.
- So snapshot với snapshot trước để tìm file sửa ngoài `scope` (Guard §5).
- **Lead viết lại lịch sử**: Lead không bị chặn (T18). Để không mất gì:
  - snapshot theo lượt;
  - reflog của các nhánh `team/*` không bao giờ hết hạn (`gc.reflogExpire=never` theo worktree);
  - hook `reference-transaction` ở worktree của Lead **chỉ ghi lại** chuyển đổi cũ→mới của các ref vào nhật ký, không chặn.

### 7.3 Hook giới hạn Peer (T18)

- Cài theo **từng worktree của Peer**: bật `extensions.worktreeConfig` rồi `git config --worktree core.hooksPath <herdgate-hooks>`. Như vậy không đụng tới hook của chủ dự án, của Lead, hay của checkout chính. Hook của herdgate gọi tiếp hook gốc của repo (husky…) sau khi kiểm xong.
- Hook từ chối:
  - `pre-push`: mọi lần push;
  - `reference-transaction`: ghi vào **`refs/heads/*` khác nhánh của chính Peer**, và vào `refs/tags/*`.
  
  Các ref git dùng nội bộ vẫn ghi được bình thường: `refs/stash`, `ORIG_HEAD`, `refs/rewritten/*`, `refs/remotes/*`, `refs/herdgate/*`. Nếu chặn cả những ref này, các thao tác git thông thường của Peer sẽ hỏng.
- Code **không bao giờ** chạy merge bên trong worktree của Peer.
- Đây là chốt chống **nhầm lẫn**. Một Peer cố tình lách vẫn có thể chạy `git -c core.hooksPath=` (xem mô hình đe doạ ở README §4).

### 7.4 Merge do code làm

- **Peer → nhánh tích hợp**: khi Lead `accept`, trong khoá `merge:<repo>`:
  1. merge thử (`git merge-tree --write-tree`);
  2. tạo commit merge (`commit-tree`);
  3. cập nhật ref có kiểm giá trị cũ (`update-ref <new> <old>`);
  4. chụp snapshot.
  
  Xung đột thì `accept` thất bại, và Lead nhận lý do.
- **Nhánh tích hợp → `main`**: Lead toàn quyền (T18), nên có hai đường:
  - `herdgate agents merge-main`: code làm như trên, kèm cổng kiểm workstream. Lệnh **từ chối** khi các workstream trong `after` của hiến chương chưa vào `main`, vì đó là thứ tự Supervisor đã đặt.
  - Lead tự merge bằng git. Hook `reference-transaction` ở worktree của Lead (chỉ ghi lại, không chặn) thấy `refs/heads/main` đổi. Khi đó code:
    - chụp snapshot ref cũ;
    - áp ngay chính sách của checkout production (§7.5);
    - báo chủ của Lead;
    - báo động nếu merge sai thứ tự.

### 7.5 Checkout chính đang chạy production

- Chủ dự án khai `live_checkouts` trong cấu hình, ví dụ `/home/bom/source/herdgate`.
- Với repo có checkout chính trong danh sách này, `main` đang được checkout ở đó. Vì vậy mọi cách đổi `main` từ worktree khác đều làm thư mục production lệch khỏi `main`.
- **Đề xuất, chờ chủ dự án xác nhận** (README §7, câu hỏi Q1): `merge-main` cập nhật luôn thư mục production theo kiểu fast-forward (`read-tree -m -u`) **chỉ khi** thư mục đó sạch, giống hệt việc chủ dự án tự merge tại chỗ. Thư mục bẩn thì từ chối và báo chủ dự án. Sau đó luôn báo "production đã đổi file, cần build hoặc reload".
- Code **không bao giờ** đổi nhánh hay chạy build trong checkout chính.

## 8. Dọn rác (T19)

**Luật an toàn**:
1. Chỉ dọn những gì có trong `artifacts`, tức là do herdgate tạo ra.
2. Không bao giờ làm mất commit. Một nhánh chỉ bị xoá khi đã nằm trọn trong một nhánh còn giữ, hoặc trong một snapshot còn hạn.
3. Thư mục có việc dở thì chụp snapshot trước rồi mới xoá. Hiện nay thư mục bẩn bị giữ mãi (`control.mjs:2114`).
4. Chủ dự án đặt `--keep` lên thứ nào thì không bao giờ dọn thứ đó.

| Thứ | Dọn lúc | Điều kiện |
|---|---|---|
| Worktree và nhánh của Peer đã `accept` | ngay sau khi merge vào nhánh tích hợp và retire | merge đã ghi ref |
| Worktree và nhánh của Peer bị `reject`, bỏ dở, hoặc mồ côi | lúc retire | snapshot trước; giữ snapshot 14 ngày |
| Worktree và nhánh local của Lead | khi nhánh đã nằm trọn trong `main`, hoặc chủ dự án đóng workstream | snapshot trước |
| Nhánh remote do herdgate push | cùng lúc | đã nằm trọn trong `main` |
| Ref snapshot | 14 ngày sau retire; Lead sống lâu thì giữ các snapshot của 14 ngày gần nhất, tối thiểu 20 bản | — |
| `wt-cache/` | vượt 5 GB | cái lâu không dùng nhất đi trước |
| Patch, tar, report, transcript | 30 ngày sau retire | — |
| Worktree mồ côi (không có trong registry) | chỉ báo | `git worktree prune` cho mục đã mất thư mục |

- gc chạy mỗi ngày một lần qua `events` (idempotent), và mỗi lần retire.
- `herdgate agents gc --dry-run` luôn cho xem trước sẽ xoá gì và vì sao.

## 9. Bề mặt lệnh

Mỗi lệnh có ba dạng: CLI `herdgate agents <lệnh>`, tool `herdgate_<lệnh>` (cho extension Pi và MCP), và `/herd <lệnh>`. Quyền được kiểm theo vai của người gọi (03 §3.2) và theo loại lệnh (§3).

| Nhóm | Lệnh | Ai dùng | Loại |
|---|---|---|---|
| Dựng | `supervisor`, `lead`, `start` / `advisor` / `committee` / `handoff` (thêm `--kind --scope --after --keep`), `charter` | chủ dự án; Supervisor (`lead`, `charter`); Lead (`start`…) | đặc quyền với `supervisor`; `lead` cần xác nhận khi vượt hạn mức hoặc `critical` |
| Trao đổi | `ask`, `answer`, `inform`, `alert`, `steer`, `control`, `decision`, `resolve <turn>` (gỡ đóng băng của `REOPEN_REQUEST`), `contradicts <lesson> --evidence` | theo ma trận 03 §3.2 | thay đổi |
| Kết quả | `team`, `status`, `results`, `recall`, `search`, `history`, `trace` | mọi vai, trong phạm vi được đọc | chỉ đọc |
| Nghiệm thu | `verdict <id> accept\|reject [--override]`, `integrate`, `merge-main`, `retire`, `forget`, `close` | chủ của thành viên; `merge-main` là Lead | `verdict`/`retire` của chủ dự án là đặc quyền |
| Bộ nhớ | `note`, `lessons [list\|show\|approve\|retire]`, `handoff-fill` (`next_steps`) | 04 | `lessons approve` là đặc quyền |
| Git | `snap [list\|restore]`, `gc [--dry-run\|--yes]`, `keep` | chủ của thành viên, chủ dự án | thay đổi |
| Duyệt | `approvals [list]`, `confirm <mã>`, `approve <n>`, `reject <n>` | chủ dự án | đặc quyền |
| Cấu hình | `config [get\|set]` | chủ dự án | đặc quyền |

## 10. Cấu hình

| Tệp | Chứa | Ai đổi |
|---|---|---|
| `<state>/agents.json` (đã có) | profile, model mặc định, `maxWorkerPanes` | chủ dự án |
| `<state>/teams.json` (mới) | `enabled`, `live_checkouts`, `critical_paths`, `test_commands` (tên → lệnh), ngưỡng Guard, hạn mức mặc định, trần bộ nhớ, mốc dọn rác | chủ dự án, chỉ qua `config set`, tức là đặc quyền |

- Agent chạy cùng uid với chủ dự án, nên về kỹ thuật vẫn ghi đè được file này. Code lưu hash của lần đổi hợp lệ cuối cùng. Mỗi lần đọc mà thấy hash khác thì code **không dùng bản mới**, giữ bản đã được duyệt, và `alert` chủ dự án (T2).
- Trong repo không có file cấu hình nào mà cổng kiểm phải tin.
- **Trần pane**: mỗi Lead mặc định 6 Peer (giữ `MAX_WORKER_PANES` hiện có, `control.mjs:26`, nay thành mặc định theo T16). Cả máy mặc định 12 (`maxWorkerPanes`).

## 11. Ai thực hiện chuyển trạng thái

| Chuyển | Thực hiện | Kích bởi |
|---|---|---|
| tin `queued → sent → proven` | Bus, trong tiến trình người quét | ranh giới lượt của người nhận |
| tin `sent → delivered_unproven`, `→ expired` | bộ hẹn giờ, qua `events` | hạn |
| lượt `settled` → định tuyến theo nhãn | người quét | transcript |
| lượt `settled → gated` | bộ chạy hệ thống | `events` |
| `accept` → merge → retire → dọn | bộ chạy hệ thống | lệnh `verdict` |
| leo thang | bộ hẹn giờ | hạn |
| mồ côi, người giữ hộ | người quét | `gone`/`retired` của Lead |
| bàn giao phiên | bộ chạy hệ thống, có khoá `handoff:<member>` | ngưỡng context |
| duyệt `pending → executed` | bộ chạy hệ thống | lời xác nhận của chủ dự án |
| dọn rác | bộ chạy hệ thống | lịch hằng ngày và lúc retire |

