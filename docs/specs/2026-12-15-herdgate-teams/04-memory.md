# 04 · Bộ nhớ và kiến thức theo vai

Tài liệu con của [README](README.md). Nguồn: nghiên cứu ngày 15/12 trên các hệ đã có sẵn trong máy (OpenClaw, Hermes, oh-my-pi, gajae-code, herdsman) và trên đợt đo pi-vcc trong learning list. Bảng trích nguồn ở §8.

## 1. Bài học rút ra, và vì sao thiết kế như dưới đây

| Bài học | Bằng chứng | Hệ quả cho thiết kế |
|---|---|---|
| **Tóm tắt compaction không phải trí nhớ.** Chỉ giữ được khoảng 27–29% sự thật, mất mọi verdict, và phình dần qua mỗi lần compaction. | pi-vcc, `docs/research/2026-11-28-agents-learning-list.md:131,153-171` | **Không dựa vào compaction.** Bàn giao sang phiên mới *trước* ngưỡng compaction (ADR 0010 herdsman); trí nhớ thật nằm ngoài context. |
| **Model hay nói "đã lưu" mà thực ra không lưu.** | Hermes `memory.md:71-78` | Mọi thứ cần nhớ đều do **code ghi từ sự kiện có cấu trúc**, không trông vào việc agent tự nhớ gọi tool. |
| **Hai agent cùng ghi một kho thì làm bẩn nhau.** | Hermes `memory.md:22-24` | **Mỗi kho, hoặc mỗi phần của kho, có đúng một người ghi.** Code kiểm người ghi theo danh tính. |
| **Ghi đè cả mục thì xoá luôn những sự thật khác trong mục đó.** | Hermes `memory.md:124-131` | Chỉ thêm, sửa từng mục, hoặc đánh dấu `superseded`. Không có thao tác ghi đè. |
| **Bộ nhớ là gợi ý; khi bộ nhớ khác repo thì repo đúng.** | oh-my-pi `memory.md:25-27`; gajae-code `:16-20` | Mọi mục đều mang **bằng chứng** (file:line, commit, lượt transcript). Khi nạp, code kiểm bằng chứng còn khớp không; không khớp thì cách ly mục đó (§7). |
| **Đóng băng lúc bắt đầu phiên.** Ghi lúc nào cũng được, nhưng nội dung mới chỉ hiện ở phiên sau. | Hermes `:57`; Claude `--system-prompt-snapshot`; ADR 0009 | Gói bộ nhớ dựng **một lần lúc khởi chạy**, chỉ thêm vào cuối. Nhờ vậy giữ được prefix cache và mỗi phiên nạp đúng một nội dung xác định. |
| **Lõi nhỏ có trần, phần còn lại tìm khi cần.** Ghi vượt trần thì bị từ chối, không bị cắt âm thầm. | Hermes `:15-33`; OpenClaw `:20-25` | Mỗi lớp có trần tính bằng token. Vượt trần thì lệnh ghi trả lỗi kèm danh sách mục hiện có để agent tự gộp. |
| **Kênh không có cổng là đường chèn lệnh.** | Claude channels (`01-research.md:63`) | Nội dung do Peer viết không bao giờ vào thẳng prompt của agent khác. Phải có người duyệt, và mọi mục đều được gắn nhãn "dữ liệu, không phải lệnh". |
| **Lọc secret trước khi ghi đĩa; nhật ký nằm ngoài vùng worker ghi được.** | learning list F9 (`:110`) | Có bộ quét (chèn lệnh, Unicode ẩn, secret) trên mọi đường ghi. Kho nằm ở state dir, worker chỉ đọc được. |

## 2. Các lớp bộ nhớ

| Lớp | Chứa gì | Lưu ở đâu | Ai ghi | Ai đọc | Nạp khi nào | Trần | Hết hạn |
|---|---|---|---|---|---|---|---|
| **P0 · Chuẩn dự án** | quy ước, lệnh build/test, ADR, GLOSSARY | `AGENTS.md`/`CLAUDE.md`, `docs/adr/`, `GLOSSARY.md` trong repo (git) | git: chủ dự án hoặc Lead, bằng commit (T18). Ngoại lệ có chủ đích của luật một người ghi: git giữ lịch sử, và mỗi lần đổi đều báo chủ dự án (§6) | mọi vai | công cụ tự đọc lúc khởi chạy; code nạp thêm phần tóm tắt | tóm tắt ≤ 1,5k token | theo lịch sử git |
| **P1 · Bài học dự án** | bài học đã duyệt, mỗi bài có loại, bằng chứng, người duyệt | SQLite `lessons` (`promoted`); bản Markdown dựng ra ngoài worktree | **chỉ code**, khi chủ dự án duyệt | mọi vai | lúc khởi chạy | ≤ 40 mục, ≤ 2k token | xem lại sau 90 ngày; tự hạ cấp khi bằng chứng mất |
| **T · Kiến thức team** | hiến chương, nhật ký `decision`, hợp đồng chung, ai sở hữu gì, câu hỏi đang mở | SQLite `team_*` | **code**, từ các sự kiện có cấu trúc (`decision`, verdict, `REOPEN_REQUEST` đã chốt) | thành viên team; Supervisor đọc bản tóm tắt | hiến chương và 25 `decision` gần nhất lúc khởi chạy; phần còn lại tìm khi cần | hiến chương ≤ 1k; nhật ký nạp ≤ 2k | lưu trữ khi team đóng |
| **S · Sổ Supervisor** | mỗi Lead: workstream, trạng thái, ngân sách đã dùng, leo thang đang mở, thứ tự merge | dựng từ registry, không ai viết tay | **code** | Supervisor | dựng mới mỗi lần thức | ≤ 1,5k | luôn là hiện tại |
| **L · Trí nhớ làm việc của Lead** | kế hoạch, ghi chú, kết quả Peer đã nhận (chỉ tham chiếu) | SQLite `notes` (owner = Lead) và gói bàn giao | hai phần tách bạch: `notes` chỉ Lead ghi (lệnh `note`); danh sách kết quả chỉ code ghi | Lead đó và các phiên kế tiếp của nó | trong gói bàn giao | ghi chú ≤ 3k ký tự; vượt thì bị từ chối | ghi chú có hạn; code dọn lúc bàn giao |
| **R · Nháp của Peer** | brief, `findings.md`, danh sách file đã đụng | `<state>/scratch/<member>/` (ngoài worktree) và transcript | Peer | Peer; Lead xem qua kết quả | brief lúc khởi chạy | brief ≤ 2k; findings đính kèm kết quả ≤ 8 KiB, phần dư thành tham chiếu file | mất cùng worktree; snapshot vẫn giữ (T15) |
| **A · Lưu trữ** | mọi transcript, tin nhắn, report | JSONL và SQLite FTS | code | theo quyền (chủ của thành viên) qua `recall`, `search` | **không bao giờ nạp tự động** | trên đĩa | theo chính sách dọn rác (02-design §8) |

**Không phần nào có hai người ghi**, trừ P0, là git có lịch sử và luôn được báo. Code kiểm người ghi bằng danh tính thành viên (02-design §3).

- **Không có gì của herdgate nằm trong worktree.** Nếu có, `git add -A` hay commit của Peer sẽ kéo nó vào `main`. Nháp, gói bộ nhớ và gói bàn giao đều nằm ở state dir. Để chắc chắn, code vẫn thêm `.herdgate/` vào `info/exclude` của mọi worktree nó tạo.
- **Không rò giữa các team.** T, L, R và kết quả chỉ đọc được bởi thành viên trong team, chủ của team và chủ dự án; code lọc theo danh tính ở mọi lệnh `recall`/`search`. Kênh rò ngầm duy nhất là auto-memory của Claude, vốn dùng chung cho mọi phiên trong cùng repo. Vì vậy auto-memory bị tắt cho mọi thành viên (§4).

## 3. Mỗi vai biết gì

| Vai | Lúc khởi chạy (đóng băng) | Trong lúc làm | Sống qua bàn giao | Trần tổng lúc khởi chạy |
|---|---|---|---|---|
| **Supervisor** | thẻ vai; P0 tóm tắt; P1; mục tiêu của chủ dự án; S | mỗi lần thức: S mới, danh sách sự kiện mới; tìm thêm trong T của bất kỳ team nào qua `recall` | S và T luôn dựng lại từ registry. Supervisor gần như không có trạng thái, nên bàn giao rẻ | ≤ 4k token |
| **Lead** | thẻ vai; P0 tóm tắt; P1; hiến chương; T; gói bàn giao (nếu là phiên kế) | bảng team mỗi lần thức; `recall` kết quả và transcript của Peer; `note` để ghi nhớ | L, T, gói bàn giao | ≤ 8k token |
| **Peer** | thẻ vai; P0 (công cụ tự đọc); P1 phần liên quan `scope`; brief; các mục T có `contracts` trong brief | `ask` khi cần; `findings.md` của chính nó | chỉ qua kết quả và bài học đề xuất | ≤ 4k token |

Thứ tự trong gói bộ nhớ là cố định: thẻ vai → P1 → T → gói bàn giao hoặc brief. **Việc cần làm luôn ở cuối gói**, vì phần cuối context được mô hình chú ý nhất (herdsman `EXCAVATION.md:137,209-210`).

## 4. Nạp bộ nhớ theo từng loại agent

| Loại | Cách nạp | Ghi chú |
|---|---|---|
| Pi | `pi --session-id <id> --append-system-prompt <pack.md>`; AGENTS.md vẫn bật. Peer cần cách ly thì thêm `--no-context-files` và đưa P0 vào gói. Tắt extension bộ nhớ riêng của Pi. | các cờ đã kiểm bằng `pi --help` |
| Claude | Mỗi phiên dùng một `--session-id` **mới**, không bao giờ `--resume`. Lý do: `--system-prompt-snapshot` mặc định gửi lại system prompt cũ khi resume, nên bộ nhớ mới không vào được. Nạp bằng `--append-system-prompt "$(cat pack.md)"` và `--add-dir <thư mục gói, chỉ đọc>`. **Tắt auto-memory, plugin và skill của người dùng** bằng `--setting-sources project,local` cộng `--settings <file của herdgate>` (02 §4.1). Mục tiêu là phiên không đọc, cũng không ghi, MEMORY.md của chủ dự án, vì đó là kênh nằm ngoài mọi trần token và dùng chung giữa các team. **Không dùng `--bare`**: cờ này tắt cả hook, mà `/herd` cần hook. | Từng cờ: `[CHƯA KIỂM]`, spike S1 |
| Codex | Ghi gói vào `AGENTS.md` phủ lên trong worktree của thành viên, hoặc truyền qua cấu hình; dùng hook `SessionStart` để nạp lại. | `[CHƯA KIỂM]`, spike S2 |

Sau mỗi lần compaction ngoài ý muốn: Claude và Codex dùng hook `SessionStart`/`PostCompact` để nạp lại T, còn Pi dùng sự kiện `session_compact` của extension. Đây chỉ là lưới an toàn. Đường chính vẫn là bàn giao trước khi compaction xảy ra (§5).

## 5. Bàn giao phiên (Lead, và Peer chạy `--keep`)

1. **Kích bằng code.** Code ước lượng token từ transcript. Bàn giao khi vượt 65% cửa sổ, hoặc trước ngưỡng auto-compact của công cụ: Claude đặt được ngưỡng này bằng `--autocompact`. Chỉ bàn giao khi Lead **rảnh** và không có tiến trình `ask --wait` nào đang chặn. Câu hỏi đã trả `pending` thì **được chuyển sang phiên mới**, không phải chờ chúng xong. Nếu Lead bận thì chờ ranh giới lượt kế, tối đa thêm 10% cửa sổ, rồi `interrupt`. Trong lúc bàn giao, code giữ khoá `handoff:<member>`: Bus xếp hàng mọi tin tới, không giao.
2. **Code dựng gói** `handoff/<lead>/<thế hệ>.md`, gồm:
   - danh tính và thế hệ;
   - hiến chương;
   - task và Peer đang mở, lấy từ registry;
   - kết quả chưa nghiệm thu (tham chiếu);
   - 25 `decision` gần nhất;
   - ghi chú L;
   - `git status` và HEAD của mỗi worktree;
   - các verdict còn nợ;
   - câu hỏi đang chờ, hai chiều;
   - **tin đã giao nhưng chưa làm xong**: `steer`, `assign`, `inform`, `decision` mà lượt sau đó chưa có kết quả tương ứng (ví dụ "merge sau billing");
   - hàng tin chờ giao;
   - khoá đang giữ (`shared:`, `merge:`), yêu cầu duyệt đang chờ, cổng kiểm đang chạy;
   - id các snapshot gần nhất.
   
   Mọi mục ở trên đều do code điền từ registry. Agent không phải nhớ gì.
3. **Agent chỉ điền một trường**: `next_steps`, tối đa 600 ký tự, điền qua lệnh có cấu trúc. Không điền trong 2 phút thì để trống, và bàn giao vẫn chạy.
4. **Phiên mới, cùng pane.** Code dừng phiên cũ (đã ghi xong, đã snapshot), rồi khởi chạy phiên mới **trong cùng pane**: `session-id` mới, giữ nguyên `member_id` và tên. Mỗi danh tính chỉ có một pane, không có hai phiên sống song song. Trong một transaction, code chuyển sang phiên mới mọi dòng đang trỏ tới thành viên này: kết quả chờ, câu hỏi, yêu cầu duyệt, hạn chờ.
5. **Xác nhận.** Văn bản nạp qua `--append-system-prompt` không xuất hiện trong transcript (header phiên Pi chỉ có `{type:"session",…}`, `transcript.mjs:70`). Vì vậy code gửi **prompt đầu tiên** của phiên mới, có chứa hash của gói, và chứng minh nó bằng đường chứng minh prompt hiện có. Chứng minh xong thì mở khoá `handoff:` và giao hàng tin chờ. Không chứng minh được trong 5 phút thì code dựng lại phiên một lần; hỏng nữa thì Lead chuyển sang `paused` và báo chủ. Phiên cũ vẫn tra được bằng `recall <thế hệ>`.

## 6. Dòng chảy bài học

```
Peer kết thúc lượt CANDIDATE kèm lessons[] (≤ 3 mục, có cấu trúc)
   │  mỗi mục: loại W (sự thật) / B (kinh nghiệm) / O (ý kiến, kèm độ tin),
   │           ≤ 400 ký tự, bằng chứng (file:line | commit | lượt #N), phạm vi task|team|project
   ▼
Lead nghiệm thu task → với từng bài học chọn: giữ-team → T · đề-xuất-dự-án → P1 (pending) · bỏ
   │  kết quả bị reject → mọi bài học kèm theo bị bỏ tự động
   ▼
Supervisor (nếu có): gộp, khử trùng các đề xuất pending giữa các team, ghi chú — KHÔNG duyệt được
   ▼
Chủ dự án duyệt: /herd lesson approve <id> (đường code, có xác nhận T12)
   │  duyệt ghim đúng văn bản; văn bản đã đổi sau khi đề xuất → từ chối
   ▼
P1 · Bài học dự án  ──(muốn thành quy ước lâu dài)──►  P0: Lead commit vào AGENTS.md hoặc ADR
```

- **Bài học có cấu trúc, không phải văn xuôi.** Agent nộp bài học qua tool `herdgate_lesson` (hoặc lệnh cùng tên), trong lượt CANDIDATE hoặc FINDINGS. Code gắn bài học vào kết quả của lượt đó, và từ chối khi vượt 3 mục mỗi lượt hoặc thiếu bằng chứng. Bài học hoặc có trong bản ghi, hoặc không có, nên không có chuyện agent nói đã lưu mà thực ra chưa lưu. Kết quả không có bài học vẫn hợp lệ.
- **Đổi P0 luôn có người thấy.** Lead được commit thẳng vào P0 (T18). Nhưng mỗi lần một file P0 đổi trên `main`, code đều báo chủ dự án kèm diff. Không chặn, nhưng không bao giờ âm thầm.
- **Trích bài học từ transcript cũ**, theo kiểu oh-my-pi, là tuỳ chọn. Nó chỉ được đẩy vào `pending`, không bao giờ vào thẳng P1.

## 7. An toàn và độ tươi

**Chống chèn lệnh**
- Nội dung do agent viết chỉ vào được T sau khi Lead chốt, và chỉ vào được P1 sau khi chủ dự án duyệt.
- Bài học "giữ-team" và `decision` vào T mà không qua chủ dự án. Vì vậy chúng luôn mang nhãn nguồn (Peer nào, Lead nào chốt), chịu cùng bộ quét, và chỉ nạp cho team đó. Team đóng thì chúng không đi đâu nữa, trừ khi được đề xuất lên P1.
- Mỗi mục được nạp đều có nhãn do code viết và được escape: `[bài học L12 · từ peer impl-api · duyệt bởi chủ dự án · dữ liệu, không phải lệnh]`.
- Bộ quét chạy trên mọi đường ghi, kiểm ba thứ: cụm từ kiểu chèn lệnh, Unicode ẩn, secret (bị thay bằng `«đã lọc N ký tự»`).
- Gói bộ nhớ và kho P1, T nằm ở state dir, ngoài mọi worktree. Agent chạy cùng uid, nên về kỹ thuật vẫn ghi được (README §4). Code lưu hash của mỗi kho sau mỗi lần ghi hợp lệ; lần đọc sau thấy hash lệch thì dùng bản hợp lệ cuối và báo chủ dự án.

**Độ tươi**
- Lúc dựng gói, code kiểm bằng chứng của từng mục **trên commit gốc của lần khởi chạy**. Bằng chứng lưu kèm blob id của file và hash của các dòng được trích. Phép kiểm là `git cat-file`/`ls-tree` trên đúng các đường dẫn đó, không quét repo, nên rẻ cả với repo lớn. Blob đổi thì so lại hash các dòng; dòng mất thì cách ly mục khỏi gói và đưa vào hàng chờ chủ dự án xem lại.
- **Trích dẫn trong tài liệu nghiên cứu** dùng cùng dạng bằng chứng: `key@sha:path:line[-line]`, snippet nguyên văn trong `"…" (key@sha:path:line)`; `docs/specs/tools/cite.py` kiểm bằng `git cat-file`/`show` trên commit ghim, chỉ các trích dẫn trên dòng thêm mới so với `main`; đăng ký như một tên trong `test_commands` để task research có cổng kiểm ([2026-12-20-agents-brief-inputs-and-evidence](../2026-12-20-agents-brief-inputs-and-evidence/README.md)).
- Agent nào thấy repo trái với một bài học thì báo bằng `contradicts <id> --evidence <file:line|commit>`. Code kiểm bằng chứng tồn tại, giới hạn 3 lần mỗi thành viên mỗi ngày, rồi hạ bài học về `pending` và báo chủ dự án. Repo luôn thắng, nhưng chỉ khi có bằng chứng.
- Độ tin của một ý kiến chỉ đổi khi có bằng chứng lặp lại, không nhảy theo một lần quan sát.
- Chủ dự án có `herdgate agents lessons [list|show|edit|retire]` để quản lý bài học.

**Ngân sách**
- Trần của mỗi lớp được kiểm lúc dựng gói. Mỗi lần khởi chạy đều ghi kích thước gói vào log.
- Đổi trần mặc định phải kèm số đo thật (learning list F4).

## 8. Nguồn

| Nguồn | Trích |
|---|---|
| OpenClaw | `/home/bom/openclaw/docs/concepts/memory.md:10-73,184,339-401,459-464`; `experiments/research/memory.md:44-48,59-167` |
| Hermes | `…/hermes-agent/website/docs/user-guide/features/memory.md:15-33,57,71-78,124-131,229-233,329-362,441-482` |
| oh-my-pi | `…/oh-my-pi/docs/memory.md:23-27,59-77,107-108,139-143` |
| gajae-code | `…/gajae-code/docs/memory.md:16-24,47` |
| herdsman | `docs/research/2026-11-23-pi-herdsman/STUDY.md:54,57,101`; `EXCAVATION.md:137,209-210` |
| learning list | `docs/research/2026-11-28-agents-learning-list.md:102,105,110,131,153-176` |
| Cờ CLI | `claude --help`, `pi --help` (đã chạy 15/12) |
