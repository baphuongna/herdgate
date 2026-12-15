# 05 · Rủi ro, kiểm thử, triển khai

Tài liệu con của [README](README.md).

## 1. Sổ rủi ro

K = khả năng, Ả = ảnh hưởng; mỗi cột chấm C (cao), T (trung bình), Th (thấp). "Còn lại" là mức rủi ro sau khi đã giảm.

| # | Rủi ro | K | Ả | Giảm bằng | Còn lại |
|---|---|---|---|---|---|
| R1 | **Mất code**: xoá worktree, `reset`/`checkout` đè lên, rebase của Lead | C | C | snapshot mỗi lượt và trước mọi thao tác huỷ (02 §7.2); `close` chỉ xoá khi đã có snapshot; reflog `team/*` không hết hạn; dọn rác không bao giờ xoá commit chưa có chỗ khác giữ (02 §8) | Th |
| R2 | **Production đổi ngoài ý muốn** vì Lead merge vào `main` khi checkout chính đang chạy | T | C | `live_checkouts`; chỉ fast-forward khi thư mục sạch; báo "cần build/reload"; không bao giờ build hay đổi nhánh ở đó (02 §7.5) | T: Lead toàn quyền là quyết định của chủ dự án (T18) |
| R3 | **Agent giả quyền chủ dự án** (`herdr agent prompt "/herd …"`, pane shell giả) | T | C | lệnh đặc quyền luôn cần xác nhận qua kênh ngoài agent (02 §3); Bus vô hiệu `/` đầu dòng; hash hành động được ghim | Th |
| R4 | **Peer điều khiển Peer, hoặc chèn lệnh qua tin** | T | T | ma trận quyền; phong bì do code viết; câu trả lời chỉ do code tạo; snapshot trước và sau lượt trả lời (03 §3.3) | Th |
| R5 | **Deadlock** hỏi qua lại | T | T | đồ thị chờ trong `BEGIN IMMEDIATE`; `ask` có giới hạn thời gian và không giữ lease | Th |
| R6 | **Chatter và cháy token** | C | T | gom tin; ưu tiên; trần hop, tần suất, ping-pong; gom thức Supervisor; ngân sách ở bước 5 | T cho tới bước 5 |
| R7 | **Báo cáo mất hoặc trùng** (như lỗi 15/12) | T | C | bảng `turns`, mỗi lượt có nguyên nhân; khử trùng theo `msgId`; không phát lại khi kết quả chưa rõ; `events` idempotent | Th |
| R8 | **Không ai quét** khi không có Pi (Lead là Claude) | C | C | mọi tiến trình herdgate đều quét; watcher (S5) | T cho tới khi xong S5 |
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
