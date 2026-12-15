# Herdgate Teams: Supervisor · Lead · Peer, nhiều loại agent, phối hợp như một team

- **Ngày**: 2026-12-15. **Trạng thái**: thiết kế hoàn chỉnh, đã qua builder check, hai lượt tự review và hai lượt review độc lập (05 §6–§7); chờ chủ dự án duyệt. Chưa có ticket.
- **Phạm vi**: plugin `dev.herdgate.agents` (`plugin/agents/`) và CLI `herdgate agents`. Herdview chỉ thêm phần xác nhận lệnh đặc quyền (T12); UI team để sau.

| Tài liệu | Nội dung |
|---|---|
| **README** (tệp này) | yêu cầu, quyết định, mục tiêu, ràng buộc, mô hình đe doạ, các bước xây, câu hỏi còn mở |
| [01-research](01-research.md) | nghiên cứu Claude agent teams, Codex, Pi, A2A, MAST |
| [02-design](02-design.md) | thành phần, mô hình dữ liệu, danh tính và quyền, driver, Guard, sự cố, git, dọn rác |
| [03-roles-exchange](03-roles-exchange.md) | thẻ vai, cơ chế trao đổi Peer↔Lead↔Supervisor, hợp đồng công việc, cổng kiểm, bảng team |
| [04-memory](04-memory.md) | bộ nhớ và kiến thức theo vai, bàn giao phiên, dòng chảy bài học |
| [05-risks](05-risks.md) | sổ rủi ro, MAST, kiểm thử, triển khai, spike, nhật ký review |

## 1. Yêu cầu của chủ dự án (14–15/12)

> "Tôi muốn nó rộng hơn, có thể tạo cả agent bình thường, chứ không chỉ các workers, và giữa các agent, hay team worker có thể nói chuyện được với nhau, trao đổi với nhau chứ không chỉ làm việc một cách mù quáng, phải đúng một team chuẩn."

Hiện tại hệ thống làm việc thế này: Pi cha giao một brief, worker làm một mình rồi trả về callback. Worker không hỏi lại được, không báo cho worker khác được, và chỉ chạy được bằng Pi. Chủ dự án muốn bốn điều:
1. **Tạo được agent "bình thường"**, tức là một **Lead**: sống lâu, chủ dự án chat thẳng với nó, và nó tự dựng team.
2. **Nhiều loại agent**: Pi, Claude Code, Codex.
3. **Một team chuẩn**: vai rõ ràng, nhiệm vụ chính xác, các thành viên hỏi nhau và báo nhau trong lúc làm, có giám sát, phối hợp nhịp nhàng.
4. **Rủi ro thấp nhất có thể**: code giữ luật, không mất code, mỗi vai có bộ nhớ và kiến thức phù hợp.

## 2. Các quyết định đã chốt

| # | Quyết định | Ai chốt |
|---|---|---|
| **T1** | Ba vai: **Supervisor**, **Lead**, **Peer**. Lead chính là "agent bình thường". | chủ dự án |
| **T2** | Giám sát có hai lớp. **Guard** là code, luôn bật, agent không tắt hay nới được; chỉ chủ dự án đặt lại được các ngưỡng. **Supervisor** là agent LLM, tuỳ chọn theo team, chỉ thức khi code đánh thức. Hai lớp mâu thuẫn thì Guard thắng. | chủ dự án |
| **T3** | Supervisor tạo được Lead. | chủ dự án |
| **T4** | Supervisor tự tạo Lead **trong hạn mức** chủ dự án đặt. Mỗi lần tạo đều báo chủ dự án; vượt hạn mức thì phải chờ duyệt. Không đặt hạn mức thì chỉ còn trần pane. | chủ dự án |
| **T5** | **Hướng xây 2**: tách lõi ngay trong plugin hiện tại, rồi xây team trên lõi đó. Các lệnh hiện có vẫn chạy suốt quá trình. | chủ dự án |
| T6 | **Ai tạo thì người đó nghiệm thu**, đệ quy: chủ dự án → Supervisor → Lead → Peer. | đề xuất, chủ dự án không phản đối |
| T7 | **Độ sâu cố định**: chủ dự án → Supervisor → Lead → Peer. Vượt độ sâu thì **luôn bị từ chối**. Chủ dự án tạo thẳng Lead cũng được. | đề xuất, chủ dự án không phản đối |
| T8 | **Trao đổi giữa các team đi qua chủ chung**: Supervisor, hoặc chủ dự án nếu không có Supervisor. Không có kênh Lead↔Lead. | đề xuất, chủ dự án không phản đối |
| T9 | **Lead sống lâu**, bàn giao sang phiên mới trước khi compaction (04 §5). **Peer dựng theo việc**; muốn giữ lâu thì `--keep`. | đề xuất |
| T10 | Lead và Peer dùng được **mọi loại agent có driver**. | đề xuất |
| **T11** | **Quyền theo loại agent**: Claude và Codex chạy với allowlist cài sẵn theo vai (02 §4.1). **Pi giữ như hiện tại**: không hỏi quyền, không chặn lệnh; chỉ có hai giới hạn là bớt tool lúc khởi chạy cho vai chỉ đọc, và git hook giới hạn Peer (T18). | chủ dự án |
| **T12** | **Chủ dự án ra lệnh được ở mọi nơi**: shell, herdview, và `/herd` trong ô chat của bất kỳ agent nào. Code chặn lệnh trước khi nó tới mô hình. Lệnh **đặc quyền** phải **xác nhận qua một kênh agent không chạm được**: nút trên herdview, thông báo Herdr, hoặc mã ngắn chỉ hiện trên herdview. Lý do: chữ gõ vào pane thì agent giả được. Chủ dự án là một danh tính, không phải một vị trí (02 §3). | chủ dự án ("ở mọi nơi"; "bằng code, không theo context"; B1 chọn a) |
| **T13** | **Mọi lượt đều có báo cáo**, không chỉ lượt đầu: lượt được giao, lượt người gõ tay (kể cả gõ lại đúng chữ cũ), lượt nối sau `interrupted` hay lỗi provider. Lỗi gốc đo ngày 15/12: lượt gõ tay trùng chữ bị bỏ, 24 worker mất 29 lượt. Đã sửa ở `fix/agents-repeated-pane-turn` (`edde49cf`, chưa merge). | chủ dự án |
| **T14** | **Code tối đa, prompt tối thiểu.** Mọi luật đều có chốt bằng code; brief chỉ để agent biết trước. Prompt chỉ dùng cho phán đoán thật sự. | chủ dự án |
| **T15** | **Không mất code**: snapshot bằng code ở mỗi lượt và trước mọi thao tác huỷ; `close` chỉ xoá khi đã có snapshot; agent có worktree được commit trên nhánh của mình (02 §7.2). | chủ dự án (chọn cả 3 lớp) |
| **T16** | **Không cố định loại agent, model hay số lượng theo vai.** Riêng **Supervisor không bao giờ sửa**: khởi chạy không có tool sửa, không shell, không MCP ngoài (02 §4.1). | chủ dự án |
| **T17** | **Hiến chương**: Supervisor tự đánh giá mức quan trọng. Cực kỳ quan trọng thì chờ chủ dự án duyệt; còn lại giao thẳng Lead và báo chủ dự án một dòng. Chốt thêm bằng code: hiến chương chạm `critical_paths` thì luôn chờ duyệt. | chủ dự án |
| **T18** | **Quyền git theo vai.** **Lead toàn quyền** quản lý project: commit, push, sửa lịch sử, merge vào `main`, publish. **Peer** chỉ commit trên nhánh riêng; không push, không ghi nhánh khác. Giữ bằng git hook cài theo từng worktree Peer, kể cả Peer là Pi. **Supervisor** không ghi gì. | chủ dự án ("lead được toàn quyền quản lý project") |
| **T19** | **Worktree là mặc định** cho mọi thành viên có sửa code; **dọn rác tự động** và an toàn (02 §8). | chủ dự án |

**Đảo một quyết định cũ.** Ngày 28/11, "ba vai Supervisor–Lead–Peer" từng bị xếp vào mục "Không học" (`docs/research/2026-11-28-agents-learning-list.md:232`). Luật A4 nay đổi thành: *"Peer không điều phối Peer khác, nhưng được hỏi và báo trong phạm vi việc của mình; đổi hợp đồng chung phải qua Lead."* Luật D2 giữ nguyên: Peer không `start` được agent nào.

## 3. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**
- Chủ dự án hoặc Supervisor tạo được Lead loại Pi, Claude hoặc Codex, và chat thẳng với Lead đó.
- Lead dựng Peer loại bất kỳ, giao việc theo brief có cấu trúc, nhận kết quả qua cổng kiểm, rồi nghiệm thu.
- Peer hỏi được Lead, và hỏi được Peer cùng team, ngay trong lúc làm.
- Supervisor điều phối nhiều Lead: ranh giới, thứ tự, phân xử.
- Mỗi vai có bộ nhớ và kiến thức đúng với việc của nó, và sống qua bàn giao phiên.
- Guard chặn các lỗi điển hình: vòng lặp, chatter, deadlock, vượt ngân sách, chèn lệnh, mất code.

**Không làm ở bản này**
- UI team trong herdview; bản này chỉ thêm phần xác nhận lệnh.
- Team liên máy qua SSH.
- Bảng việc chung kiểu Peer tự nhận việc.
- Broadcast tới mọi người.
- Driver ngoài Pi, Claude, Codex.

**Phản mục tiêu**: hệ chạy được vẫn tính là thất bại nếu…
- tin của agent được coi như lệnh của chủ dự án hay của Lead;
- Peer hoặc Supervisor push, publish, hoặc ghi vào nhánh không phải của mình;
- mất việc dở của bất kỳ agent nào;
- production đổi mà chủ dự án không được báo;
- chi phí bùng lên mà không ai thấy;
- luồng worker hiện có (`advisor`, `committee`, `handoff`, `verify`) hỏng hoặc đổi hành vi khi cờ `teams.enabled` tắt;
- "xong" chỉ dựa vào trạng thái idle hay lời agent tự khai, không có bằng chứng.

## 4. Ràng buộc và mô hình đe doạ

- **Bất biến**:
  - kết quả `uncertain` không bao giờ được thử lại;
  - nội dung agent là dữ liệu, không phải lệnh;
  - kết quả phải có chứng minh qua transcript;
  - chỉ chủ mới nghiệm thu và retire (T6);
  - quyền git theo T18.
- **Checkout chính đang chạy production**: code làm trong worktree riêng, trên nhánh tích hợp `herdgate-teams`, và chỉ merge vào `main` khi chủ dự án đồng ý.
- **Môi trường**:
  - Herdr 0.9.5: `agent start --kind` (24 loại), `agent prompt`, `agent list` (có `agent_session`), `agent wait`, `send-keys`;
  - `claude` 2.1.346, `pi` 1.9.0, git 2.43;
  - **`codex` chưa cài**.
- **Mô hình đe doạ.**
  - Guard chặn **nhầm lẫn** của agent: làm sai, hiểu sai, lặp, làm theo tin của agent khác.
  - Lệnh đặc quyền thì chặn cả **cố tình**, nhờ kênh xác nhận nằm ngoài agent.
  - Guard **không** cam kết chặn một agent cố tình lách luật git hay luật phạm vi: Pi không bị chặn lệnh, nên luôn có thể gọi `git -c core.hooksPath=` hoặc ghi thẳng vào SQLite. Với những trường hợp đó, lưới an toàn là snapshot, reflog và nhật ký.

## 5. Cách xây

| Hướng | Vì sao |
|---|---|
| 1. Mở rộng thẳng `control.mjs` (2235 dòng, 43 chỗ giả định Pi) | loại: một file vốn đã khó kiểm sẽ càng phình |
| **2. Tách lõi rồi xây trên lõi** | **chọn**: giữ được bất biến mà không phải viết lại; mỗi bước giao và kiểm được riêng |
| 3. Hệ mới song song | loại: registry và callback bị trùng; lỗi phải sửa hai nơi |

### Các bước

Bước nào xong cũng dùng được ngay. Từ bước 2 trở đi, phần mới nằm sau cờ `teams.enabled`.

0. **Sửa lỗi và chống mất code** (merge và cài riêng, không chờ phần team):
   - merge `edde49cf`: lượt gõ tay trùng chữ;
   - kết quả `interrupted`/`provider_error` kẹt `pending`;
   - **vai chỉ đọc vẫn có tool MCP** (thêm `--no-mcp`);
   - `close --yes` xoá checkout khi lưu patch lỗi (`control.mjs:421-442`);
   - retry `no_brief` (`control.mjs:1746`);
   - `backwardLines` bỏ sót dòng vắt qua chunk (`transcript.mjs:334`);
   - `log --base` không được kiểm (`worktree.mjs:223`);
   - `forget --dead` ghi đè (`control.mjs:1400`);
   - phân trang review queue (`review-index.mjs:92`);
   - **T15**: snapshot, `close` chỉ xoá khi đã có snapshot, lệnh `snap`;
   - gc chụp snapshot thay vì giữ mãi thư mục bẩn.
1. **Tách lõi, chỉ có Pi**: `AgentDriver`, bảng `turns` (thay ô `request` duy nhất), `events`, `artifacts`, danh tính thành viên theo cây tiến trình, bộ chạy hệ thống. Refactor thuần, bộ test hiện có phải giữ nguyên xanh.
2. **Team trên Pi**:
   - vai Lead và Peer;
   - Bus, kèm nhãn kết quả lượt và định tuyến;
   - `ask` có đồ thị chờ;
   - ma trận quyền;
   - Guard phần tin nhắn;
   - hiến chương và brief, `scope`, cổng kiểm, merge do code làm;
   - nhánh `work`/`int`/`t/<task>`, `integrate`, git hook cho Peer, snapshot trước lệnh git huỷ;
   - `<state>/teams.json` và bề mặt lệnh (02 §9–§10);
   - bảng team;
   - bộ nhớ lớp T, R, L.
3. **Spike S1, S4, S6, rồi driver Claude** và MCP server herdgate; `/herd` cùng kênh xác nhận đặc quyền trên herdview.
4. **`herdgate agents lead`** cho mọi loại có driver; bàn giao phiên; `live_checkouts` và `merge-main`.
5. **Supervisor**: khởi chạy chỉ đọc; hạn mức, `critical_paths`, gom thức; sổ S; ngân sách token; bài học P1 và quy trình duyệt; watcher (S5).
6. **Spike S2, rồi driver Codex**, chỉ làm nếu S2 đạt.

Mỗi bước có test theo luật, test transcript thật, test sự cố và một lần kiểm chứng thật (05 §3).

## 6. Phần để người xây quyết

- Tên module, cách chia file trong `plugin/agents/server/`, chi tiết cột của bảng.
- Định dạng file gói bộ nhớ và gói bàn giao, trong trần token đã đặt.
- Kênh báo chủ dự án (thông báo Herdr, herdview, callback), miễn là không có sự kiện nào bị im lặng.
- Thứ tự ticket trong mỗi bước.
- Vị trí mở pane: Lead do Supervisor tạo mở trong workspace Herdr riêng đặt theo tên team; Lead do chủ dự án tạo mở ở tab mới trong workspace hiện tại (đề xuất).

## 7. Câu hỏi còn mở

- **Q1 · Checkout production khi Lead merge `main`** (02 §7.5). Đề xuất: `merge-main` fast-forward luôn thư mục production khi thư mục đó sạch, giống hệt khi chủ dự án tự merge tại chỗ; thư mục bẩn thì từ chối và báo; sau đó luôn báo "cần build/reload". Phương án khác: không bao giờ đụng thư mục production, chỉ báo cho chủ dự án tự cập nhật. Chờ chủ dự án chọn.
