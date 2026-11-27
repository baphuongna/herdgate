# Herdgate Agents — plugin cho Herdr

**Agent cha giao việc trực tiếp từ pane Herdr của nó.** Plugin `dev.herdgate.agents`
tạo và quản lý các pane Pi trong chính session đó, không cần người dùng bấm phím,
mở panel hay chọn pane hộ. Ba cách giao việc:

| Workflow | Kết quả |
|---|---|
| `advisor` | Một Pi phân tích độc lập. |
| `committee` | Hai Pi trong cùng một tab: phân tích nguyên nhân và phản biện. |
| `handoff` | Một Pi mới nhận brief; chỉ tạo Git worktree khi được yêu cầu. |

Không cần Gate, plugin publisher, observer, MCP, marker hay agent tự gửi `SUMMARY`.
Plugin không bổ sung quyền SSH/PWA. Khi điều khiển Herdr từ xa, cài plugin trên
máy chạy **server Herdr**; dùng giao diện Herdr qua đường đã được cấp quyền điều khiển.

## Cài và mở

Cần Herdr TUI ≥ 0.9.5, Node.js ≥ 22.13 và Pi có `--session-id` trên máy đích,
với model đã cấu hình. Luồng trả tự động cần **Pi 1.6.1**, Herdr Pi integration
và extension inbox của Herdgate. Shell của pane Herdr mới phải chạy được `pi`.
Bộ cài ghim đường dẫn Node đang chạy lệnh cài; cài lại plugin nếu đổi bản Node đó.

Plugin có sẵn trong Herdgate **0.16.0**, nhưng không tự đăng ký khi cài hoặc
update Herdgate. `install` và `uninstall` không cần Herdr server đang chạy.

```sh
herdgate agents install --with-pi       # bật plugin và cài Pi inbox cho agent cha
herdgate agents install                 # chỉ cài plugin nếu chưa opt-in inbox
herdgate agents install --disabled      # chỉ đăng ký, chưa bật
herdgate agents uninstall               # gỡ đăng ký và loader inbox do Herdgate quản lý
```

Pi inbox là extension cục bộ chạy dưới quyền user của Pi. `--with-pi` thêm loader
vào profile `PI_CODING_AGENT_DIR` (mặc định `~/.pi/agent`), không sửa `settings.json`
hay extension khác. Loader có hiệu lực với **mọi** Pi trên máy đó: trong pane Herdr,
mỗi Pi (kể cả worker và Pi không dùng Agents) mở registry của session Herdr, theo dõi
thư mục và kiểm tra hàng đợi mỗi 2 giây; ngoài Herdr, extension thoát ngay. Dùng `/reload` **một lần** trong Pi đang mở sau khi cài hoặc
cập nhật inbox; sau đó không cần thao tác tay cho từng lần giao việc. Thiếu inbox
hoặc hội thoại không khớp thì `start`/`send` từ Pi từ chối trước khi tạo/gửi việc;
không rơi lại về dán phím vào Pi cha. Nếu inbox không khởi động được, lỗi nêu lý do
cụ thể (ví dụ Herdr không trả snapshot). Dùng cùng profile khi gỡ.

Nếu cài với `--disabled`, dùng `herdr plugin enable dev.herdgate.agents` khi server
đang chạy, trước khi nạp inbox. Với host ZIP chưa có lệnh `herdgate`, chạy
`node /absolute/path/to/plugin/agents/server/index.mjs install --with-pi` hoặc
`uninstall`; từ checkout dùng `node bin/herdgate.mjs agents install --with-pi`.

Bản cài được chép vào thư mục riêng do Herdgate quản lý trong thư mục config của
plugin, nên vẫn hoạt động khi npm cache bị xóa. Để cập nhật riêng plugin, chạy lại
`herdgate agents install` từ gói mới. Gỡ giữ lại cấu hình, registry, báo cáo,
hội thoại Pi và file code cũ để pane đang mở không mất file. Publisher và pairing không đổi.
Nếu từng `herdr plugin link` thủ công, wrapper không thay hoặc gỡ bản đó: dùng
`herdr plugin uninstall dev.herdgate.agents` để gỡ nó một cách có chủ đích.

## Agent cha giao việc

Agent chạy lệnh từ **chính pane của nó** và giữ nguyên môi trường Herdr được kế
thừa. Không cần mở panel lần đầu, không dựa vào pane đang focus, không tạo server
riêng. Lệnh chuyển yêu cầu đến bản plugin đang bật trong Herdr. Agent tự viết
brief vào file local, đường dẫn tuyệt đối, tối đa 12 KiB, không chứa bí mật.

```sh
herdgate agents start advisor --brief-file /absolute/path/brief.md --model zai/glm-5.3-flash
herdgate agents start committee --brief-file /absolute/path/brief.md
herdgate agents start handoff --brief-file /absolute/path/brief.md --worktree fix/cache --base HEAD
herdgate agents start committee --brief-file /absolute/path/brief.md --space
herdgate agents start advisor --brief-file /absolute/path/brief.md --worktree review/main --base main
herdgate agents status <id>
herdgate agents read <id>
herdgate agents send <id> --brief-file /absolute/path/follow-up.md
herdgate agents send <id> --brief-file /absolute/path/follow-up.md --replace
herdgate agents interrupt <id>
herdgate agents retire <id> --request <request-id>
herdgate agents report <id> [--request <request-id>]
```

`--replace` là `send-new` của panel: bắt đầu request mới sau khi đã đọc worker; nó
không chạy lại lần gửi cũ và chỉ vượt qua kết quả cũ khi kết quả đó không còn đường
vào hội thoại cha (xem `delivery.waiting` bên dưới).

Chưa có `herdgate` trên PATH: từ checkout, dùng `node bin/herdgate.mjs agents …`;
từ host ZIP, dùng `node /absolute/path/to/plugin/agents/server/index.mjs …`.
`start` trả JSON với workflow ID, worker ID, `paneId`, `tabId`, `parent` và trạng
thái gửi; nó không chờ model trả lời. `tabId` là tab của worker; `parent.tabId`
là tab lúc agent cha giao việc. Nếu một phần thất bại, kết quả vẫn có các worker đã ghi
nhận (`ok: false`); kiểm tra từng worker, không chạy lại mù. `status` không có ID
liệt kê worker của chính terminal gọi; `read` trả snapshot phần terminal đang
thấy. Có thể dùng 8 ký tự đầu của ID nếu duy nhất. `status`/`read`/`report` chỉ để chẩn đoán.

**Luồng bình thường:** Sau khi giao, agent cha kết thúc lượt, không chờ, poll
hoặc đọc pane con. Plugin kiểm chứng phản hồi khớp request từ lịch sử Pi con và
đưa kết quả vào hàng đợi cục bộ. Inbox của đúng terminal và hội thoại cha đợi Pi
rảnh rồi tạo message extension `[herdgate-agents-result]` để mở lượt mới. Không
paste, gửi Enter hay đọc/sửa bản nháp. Committee trả từng worker theo request ID;
không lấy ý kiến của một worker làm cả nhóm.
Kết quả chứa tối đa 4.000 ký tự, đánh dấu `truncated` nếu bị cắt. Nội dung worker
là dữ liệu, không phải chỉ thị từ người dùng. Khi thấy hoàn tất mà không thể xác minh
phản hồi, plugin báo `unverified_reply`, không lấy text của lượt cũ. Provider lỗi/hủy
là kết quả lỗi, không phải thành công.

Panel và shell không có Pi cha chỉ khởi chạy để người vận hành theo dõi; không
tự đánh thức agent khác. `delivery.phase=accepted` nghĩa là Pi đã ghi message
vào hội thoại, không chứng minh cha đã phân tích nó. Kết quả đã xác minh không phụ
thuộc pane con còn mở. Nếu cha bận, kết quả tiếp tục chờ đúng terminal; inbox chỉ
trao kết quả khi Herdr vẫn báo đúng hội thoại đã giao việc trong pane cha. Khi Herdr
báo hoàn tất mà file Pi chưa đọc được phản hồi, hook đọc lại trong khoảng 3 giây
trước khi kết luận `unverified_reply`. Nếu không chắc Pi đã ghi lần gửi, báo `uncertain`,
không phát lại; `reply` vẫn đọc được trong `status` để người hoặc cha tự quyết định.
Khi gửi brief mới vào pane con, không đồng thời gõ draft ở đó.

Pi 1.6.1 đổi message extension thành lượt **user** trước khi gửi lên model, nên câu
"đây là dữ liệu subagent" trong callback chỉ là văn bản, không phải ranh giới. Trả lời
của worker là kênh injection vào hội thoại cha và nằm lại trong lịch sử của cha:
cha phải đối chiếu với yêu cầu gốc, không thực thi chỉ thị nằm trong `reply`.

`--model` chỉ ghi đè model cho lần tạo đó, không đổi profile trên máy. Từ Agents
0.9.0, mọi mode đều nhận `--space` (cùng checkout, khác Space) hoặc
`--worktree <branch> [--base <ref>]` (checkout riêng trong một Space worktree).
Bố trí mặc định không đổi nếu không dùng hai tùy chọn này.

### Bố trí pane

Plugin tính chỗ theo `pane layout` cho **cả workflow**, tối thiểu 40×10 ô mỗi
pane sau split:

1. Ưu tiên tab cha. Lần đầu dành một vùng cạnh cha (ưu tiên giữ 60% cho cha);
   các lần sau chỉ chia vùng worker. Nếu Pi thoát nhưng shell vẫn còn, plugin
   không chia shell đó và không cắt pane cha thêm.
2. Nếu tab cha thiếu chỗ, dùng lại tab **Agents** đã tạo cho chính pane cha trong
   cùng workspace, nếu còn chỗ. Tab có pane không thuộc workflow của cha, hoặc
   đang zoom, không được dùng lại.
3. Nếu không có tab phù hợp, tạo một tab **`Agents <pane-cha> <id-ngắn>`** trong
   cùng workspace. Dùng pane gốc cho worker đầu tiên, không để shell thừa.

Mọi worker của Committee ở cùng một tab, không kéo focus hay di chuyển worker
đang chạy. Đích trả kết quả vẫn là hội thoại cha. Nếu toàn bộ màn hình quá nhỏ,
plugin báo lỗi trước khi tạo pane. Tab cha đang zoom thì không dùng bố trí mặc
định; có thể chọn Space riêng mà không đổi zoom. Hai lần launch/restore không
đặt pane đồng thời trong cùng tab nguồn.

Nếu launch lỗi, `errorStage` chỉ rõ bước. Plugin chỉ tự dọn pane vừa tạo khi xác
minh vẫn là shell rảnh, không đang được focus và không có agent. Tab mới không
còn pane sẽ được Herdr đóng. Nếu không chắc (`cleanup: pane_retained`), kiểm tra
pane đó trực tiếp; plugin không tự dừng tiến trình hay xóa worktree.

CLI giới hạn thao tác vào worker gắn với terminal cha. Đây là cách định tuyến và
chống thao tác nhầm, không phải ranh giới quyền giữa các tiến trình cùng user.

### Space và worktree

Herdr gọi workspace là **Space**. Tách Space là tách bố trí; tách worktree mới
là tách thư mục checkout. Cả hai vẫn chạy cùng quyền user, không phải sandbox.

| Nhu cầu | Chọn |
| --- | --- |
| Một ý kiến ngắn, cần nhìn cạnh cha | Mặc định: split, hoặc tab Agents nếu thiếu chỗ. |
| Xem thay đổi chưa commit, nhưng cần giữ nguyên tab cha | `--space`: cùng checkout, một tab riêng cho cả workflow. |
| Hai reviewer phải đọc cùng commit; Handoff sửa song song với cha | `--worktree`: checkout riêng tại commit đã chốt. Hai reviewer dùng chung checkout; mỗi Handoff viết song song nên có worktree và nhánh riêng. |

- `--space` không thay đổi Git. Plugin dùng lại Space `Agents <pane-cha>` nếu còn
  worker Pi đúng identity của terminal cha và cùng thư mục làm việc. Mỗi workflow
  có tab mới ngay cả khi Space được dùng lại; không chia pane của workflow cũ.
  Nếu đóng hết pane, Herdr đóng Space. `restore` từ cha mở phiên Pi cũ trong tab
  mới của Space đang dùng, hoặc tạo Space mới nếu không còn Space phù hợp.
- `--worktree` dùng Git local để chốt `--base` (mặc định `HEAD`) thành SHA trước khi
  tạo. Herdr mở checkout thành Space thuộc nhóm repo. Nếu nhánh đã tồn tại và HEAD
  khác SHA yêu cầu, plugin không gửi brief (`worktree_base_mismatch`). Nên dùng
  nhánh mới theo tên việc. Plugin kiểm tra thư mục của **từng** pane và ghi path,
  nhánh, SHA trong brief. Không tự mang qua file chưa commit/untracked, `.env`,
  `node_modules` hay cache ghi được của checkout cha. Khi cần chạy test, cài
  dependency theo lockfile riêng trong worktree; có thể dùng kho cache gói của
  package manager. Worktree vẫn dùng chung refs và cấu hình Git; tự chọn cổng và
  cache build riêng nếu chạy nhiều service.
- `restore` worker worktree mở lại checkout/nhánh đã ghi, không tạo checkout khác,
  không reset file hay phát lại prompt. Nếu Space đó còn mở thì chỉ thêm tab mới.
  Sau launch lỗi, giữ worktree và pane đã xác nhận để kiểm tra. Đóng Space chỉ đóng
  terminal, không xóa checkout. Chỉ sau khi kiểm tra diff/test và đã xử lý thay đổi,
  người vận hành mới quyết định merge/dọn worktree; plugin không thực hiện tự động.

`status` có `spaceId` là Space lúc bố trí; `workspaceId` là Space hiện tại của
pane. `worktree` ghi `path`, `branch`, `base` yêu cầu và SHA `commit` đã chốt (nếu
có). Lệnh `focus <id>` của panel tới pane thật, kể cả sau khi pane đổi Space.
CLI giữ nguyên focus và kết quả vẫn về đúng hội thoại cha. Nếu cần hỏi tiếp cùng
worker, dùng `send` để giữ ngữ cảnh thay vì mở thêm Pi (không dùng để retry một
lần gửi chưa rõ kết quả).

## Dọn worker và kiểm tra báo cáo

Từ Agents 0.11.0, plugin tự đóng worker sau khi cha đã nhận kết quả và để yên
một khoảng thời gian. Khi Pi cha ghi nhận (`delivery.phase=accepted`) kết quả
của **mọi** worker trong một workflow và sau đó **10 phút** không có gì mới,
plugin đóng từng pane worker đang rảnh: Pi của worker `idle`/`done`, không
dialog, pane không focus, và đúng hội thoại cha vẫn mở trong terminal cha.
Committee đóng theo nhóm, tính từ kết quả được nhận muộn nhất, nên không có pane
nào biến mất giữa hai lượt callback. Cha gửi follow-up (`send`) thì tính lại từ
kết quả mới — với **cả nhóm**, kể cả khi một thành viên vừa bị giữ lại ở lượt quét
trước (lần bị từ chối chỉ còn hiệu lực khi hạn đóng không đổi). Worker mất pane
(`gone`) rời khỏi nhóm: không giữ và không dời hạn của thành viên còn lại.
Đóng không xóa transcript, báo cáo hay worktree; `restore` mở lại
đúng hội thoại, không phát lại request đã đóng.

- Muốn giữ worker lâu hơn (ví dụ còn vòng phản biện), dùng `start ... --keep`.
  Đổi khoảng chờ hoặc tắt: `"autoRetireMinutes": 30` (hoặc `0`) trong
  `agents.json`; áp dụng cho phiên Pi cha mở tiếp theo.
- Nếu không xác minh được an toàn, pane được giữ và `status` ghi lý do:
  `autoRetire.skipped` (pane đang focus, Pi đang làm việc, cha không còn trong
  terminal; kiểm lại sau 1 phút) hoặc `autoRetire.stopped` (Pi trong pane đã
  thoát/bị thay, terminal cha đang mở hội thoại khác; để người vận hành xử lý).
  Một lần đóng mơ hồ báo `retirement.phase=uncertain` với `by=auto`; kiểm tra
  thủ công, không thử đóng lại.
- Timer chỉ yêu cầu quét; lệnh đóng vẫn đi qua cùng một kiểm tra như `retire`.
  Herdr 0.9.5 chưa có compare-and-close nguyên tử, nên còn cửa sổ rất ngắn giữa
  lần kiểm tra và lệnh đóng pane: không gõ draft vào pane worker nếu không muốn
  nó bị đóng; dùng `--keep` khi cần chắc chắn.
- Inbox Pi trong tiến trình cha là đồng hồ: cha thoát thì không có gì tự đóng.
  Herdr event, Herdr startup và lệnh `status` vẫn quét các workflow đã quá hạn.

- Mỗi terminal cha giữ tối đa **6 pane worker đã ghi nhận** trên toàn bộ Space
  (kể cả shell còn lại khi Pi thoát). Nếu không đủ chỗ cho cả Committee, `start`
  từ chối trước khi tạo pane. `restore` cũng tính vào giới hạn. Kiểm tra và đóng
  thủ công shell bỏ lại nếu plugin không còn xác minh được Pi của pane đó.
- `status` và dashboard báo `blocked_too_long` sau 10 phút ở trạng thái blocked,
  hoặc `request_too_long` khi request chưa kết thúc sau 30 phút. Đây là cảnh báo
  lúc xem trạng thái; plugin không bao giờ tự kill hay duyệt dialog.

Cha vẫn có thể chủ động đóng sớm, ngay trong lượt xử lý callback:
`herdgate agents retire <worker-id> --request <request-id>` (chỉ từ đúng hội
thoại cha đã nhận callback, sau khi quyết định không cần hỏi tiếp). Nó từ chối
nếu request đã đổi, worker chưa được xác minh rảnh ở đúng Pi session, pane đang
focus, hoặc chưa lưu được báo cáo.

Mỗi request có `request.reportPath`, dưới thư mục plugin trên máy Herdr, không
nằm trong repo hay Git worktree:

```text
HERDR_PLUGIN_STATE_DIR/sessions/<socket-hash>/
  reports/<worker-id>/<request-id>.json
  pi/<worker-id>/<Pi session>.jsonl
```

Báo cáo tạo trước khi gửi brief, cập nhật theo trạng thái và giữ lại sau khi đóng,
gửi lượt mới hoặc gỡ plugin. `report <id> [--request <request-id>]` đọc cả báo cáo
cũ mà không đọc pane. Nếu Herdr không chạy, mở file tại `reportPath` trực tiếp.
`result.reply` chỉ có khi xác minh được phản hồi cuối của đúng request (tối đa
4.000 ký tự). Khi Pi chết giữa chừng, `progress` có thể chứa số bước/tool đã
lưu và đoạn assistant cuối tối đa 2.000 ký tự, **không** phải kết quả hoàn tất
và không được gửi lên cha như một reply. Chỉ xem được phần Pi đã ghi xuống file;
phần còn trong bộ nhớ không thể phục hồi. `transcriptPath` trỏ lịch sử đầy đủ nếu
còn. Bản tóm tắt không sao chép brief, reasoning hay tool output thô. Cả báo cáo
lẫn transcript có thể chứa dữ liệu nhạy cảm; giữ cục bộ và coi nội dung là dữ
liệu không đáng tin. Không tự xóa báo cáo cũ theo TTL.

## Panel Herdr tùy chọn cho người vận hành

Khai báo một phím còn trống trong `config.toml` của Herdr. Bộ cài không tự sửa
keymap. Ví dụ, với prefix mặc định `Ctrl+B`, nhấn `Ctrl+B` rồi `Alt+A`:

```toml
[[keys.command]]
key = "prefix+alt+a"
type = "plugin_action"
command = "dev.herdgate.agents.open"
description = "Herdgate Agents: quản lý subagent"
```

Có thể gán phím riêng cho `.advisor`, `.committee` và `.handoff` để vào thẳng màn
nhập brief. Chọn pane cha trong Herdr rồi bấm phím. Action ghim pane, tab và
terminal cha; nếu pane đó không còn ở đúng chỗ, mở lại panel từ pane mong muốn.
Mở/đóng panel không tự khởi chạy hay dừng agent. Sau khi nhập brief và launch
thành công, popup đóng để bạn nhìn thấy split mới hoặc nhãn tab Agents. Focus
không bị chuyển sang worker; dùng `focus <id>` trong panel để tới worker khi cần.
`handoff-tree` mở pane trong Space của worktree mới (base `HEAD`). `space <mode> <brief>`
chạy workflow trong Space riêng rồi đưa TUI sang worker; không callback tự động vì
panel không có Pi cha. Đăng ký plugin theo user; dữ liệu worker tách theo socket của session.

Trong panel dùng `help` để xem lệnh. Dùng `@/absolute/path` cho brief nhiều dòng.
Ví dụ:

```text
advisor Đánh giá API cache, chỉ đọc
committee @/absolute/path/to/question.md
handoff-tree fix/cache @/absolute/path/to/brief.md
space committee @/absolute/path/to/question.md
read <id>
report <id> [request-id]
focus <id>
send <id> Làm rõ finding thứ hai
keys <id> down enter
interrupt <id>
close <id> yes
restore <id>
```

Các worker được nhóm theo workflow — một committee hiện thành một khối:

```text
Herdgate Agents — Herdr lifecycle (not task success)
 9b7d01c2 committee (2) ← w1:p1
   ↳ 3f2a91c1 rca      working         w1:p4 · submitted
   ↳ 7c2b44e0 critic   done            w1:p5 · settled
 c44e0a37 2a8f33d1 handoff  idle            w1:p7 ← w1:p1
```

`read` hiển thị phần terminal đang thấy. `focus` thoát panel và chuyển sang agent
để điều khiển tương tác. `keys` gửi phím có chủ đích (kể cả xử lý dialog blocked).
`interrupt` gửi Escape; nó không bảo đảm provider đã hủy. `close` có xác nhận, đóng
**chỉ pane của agent đó**, kể cả khi agent đang chạy. `restore` mở lại đúng hội thoại
Pi đã lưu trong terminal mới, không gửi lại công việc cũ; nếu không còn transcript
khớp hoặc terminal cũ còn hiện diện, plugin từ chối. Plugin không tự commit, merge, duyệt dialog, đóng worktree hay khởi động lại agent.

## Profile

Không đưa secret vào brief; Herdr nhận text qua tham số nội bộ cục bộ.
Tùy chọn: đặt `agents.json` trong đường dẫn do
`herdr plugin config-dir dev.herdgate.agents` trả về. Không chỉ định thì dùng model
và thinking mặc định của Pi trên máy chạy agent. `autoRetireMinutes` là số nguyên
0–1440 (mặc định 10; `0` tắt tự dọn). Giá trị lạ từ chối mọi lệnh `start`.

```json
{
  "v": 1,
  "autoRetireMinutes": 10,
  "profiles": {
    "advisor": { "thinking": "high" },
    "rca": { "thinking": "high" },
    "critic": { "model": "provider/model-id", "thinking": "high" },
    "handoff": { "thinking": "medium" }
  }
}
```

Advisor/Committee dùng bộ tool Pi `read,grep,find,ls` và brief chỉ đọc. Đây không
phải OS sandbox; Pi và các extension đã cài vẫn chạy với quyền của user đó.

## Ý nghĩa trạng thái

- `idle`, `working`, `blocked`, `done`, `unknown` là trạng thái từ Herdr. Plugin
  dùng event làm tín hiệu lấy snapshot mới, không tin tên trạng thái trong event cũ.
  Hook chạy cả khi panel đóng; panel và CLI cũng tự đọc lại snapshot khi cần.
- `gone`, `exited`, `different_agent`, `closed` là tình trạng binding do plugin
  quản lý. Terminal ID theo được pane khi nó chuyển workspace; plugin không lấy
  pane đang focus hoặc một occupant khác thay cho agent mất tích.
- Mỗi lần gửi có request ID riêng. `submitted` là Herdr xác nhận gửi input;
  `settled` là Herdr thấy một completion mới sau lần gửi, **không** phải kết
  quả nghiệp vụ thành công hay receipt theo turn. Input gõ tay/đường khác vào
  cùng Pi có thể làm cho completion không còn quy được cho một brief. Với lượt
  quá nhanh để Herdr thấy chuyển trạng thái, plugin đối chiếu phần mới nối thêm
  của đúng file Pi; nếu brief khớp và có reply trên cùng nhánh, báo
  `response_observed`. Không đọc lại reply cũ để suy ra lượt mới đã xong.
  Khi Herdr từ chối rõ ràng trước khi gửi, request là `rejected`, callback là
  `dispatch_rejected`. Timeout mơ hồ là `unverified`, không chạy lại tự động.
  `send-new` chỉ dùng sau khi xem pane và quyết định gửi lượt **mới**;
  không ghi đè kết quả đã lưu hoặc đang bàn giao. CLI tương ứng là `send --replace`.
- Kết quả đã xác minh nằm trong hàng đợi cho tới khi đúng hội thoại cha nhận được.
  Nếu cha đổi hội thoại (`/new`, `/resume`) hoặc không còn Pi trong pane cha, `status`
  báo `delivery.waiting`: `parent_session` hoặc `parent_gone`. Kết quả đó không bao giờ
  vào hội thoại khác; `send` thường bị từ chối, `send --replace` bắt đầu request mới.
- Chứng cứ đọc từ đúng file Pi của worker, tối đa 2 MiB sau prompt và 2 MiB cho một
  entry trước đó. Lượt lớn hơn, entry kiểu lạ, hoặc prompt xuất hiện hai lần trên cùng
  nhánh đều là `unverified_reply`; plugin không đoán text của lượt cũ.
- Mất API thì trạng thái hiển thị là stale, không kết luận agent chết. Khi tiến
  trình điều khiển bị dừng giữa chừng, phiên tiếp theo khôi phục registry nhưng
  không chạy lại lệnh đã gửi. Không có daemon riêng chạy ngầm.

Registry, báo cáo và transcript Pi nằm trong `HERDR_PLUGIN_STATE_DIR/sessions/`
trên máy Herdr. Khi Pi ghi nhận callback, bản dùng để giao kết quả rời hàng đợi;
báo cáo vẫn giữ kết quả giới hạn. Với `uncertain`, `status` còn cho đọc đoạn reply
và plugin không phát lại. Herdgate không upload báo cáo hay transcript. Unlink
không xóa dữ liệu.
