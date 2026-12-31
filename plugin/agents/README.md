# Herdgate Agents — plugin cho Herdr

**Agent cha giao việc trực tiếp từ pane Herdr của nó hoặc từ terminal Herdr App / herdr-core.** Plugin `dev.herdgate.agents`
tạo và quản lý các pane Pi trong Herdr TUI, hoặc các terminal Pi của `herdr-core` (`hc`) trong Herdr App, không cần người dùng bấm phím,
mở panel hay chọn pane hộ. Ba cách giao việc:

| Workflow | Kết quả |
|---|---|
| `advisor` | Một Pi phân tích độc lập. |
| `committee` | Hai Pi trong cùng một tab: phân tích nguyên nhân và phản biện. |
| `handoff` | Một Pi mới nhận brief; chỉ tạo Git worktree khi được yêu cầu. |

Từ khi bật **Teams** (mục "Teams: Supervisor · Lead · Peer" ở dưới; tắt theo mặc định), một Lead sống lâu
dựng được Peer, hỏi và báo trong lúc làm, nhận việc qua cổng kiểm do code chạy, dưới một Supervisor điều phối.

## Chọn cách làm

`herdgate agents` mở hướng dẫn ngắn, **không** mở worker. Xem theo nhu cầu:

| Lệnh | Khi nào dùng |
|---|---|
| `herdgate agents help basic` | Giao một brief từ pane cha, theo dõi bằng `ls`, đọc `results` và `reply <id>`. |
| `herdgate agents help advanced` | Cần checkout riêng (`handoff --worktree`), xem diff, chạy kiểm tra, ghi `verdict` và tiếp tục công việc. `results --verify` kiểm bằng chứng trả lời, không chạy test dự án. |
| `herdgate agents help expert` | Nhiều nhiệm vụ phụ thuộc nhau: xem cách bật Teams, duyệt yêu cầu và chia việc cho Peer. `verdict` trong Teams có thể merge code. |
| `herdgate agents help teams` hoặc `herdgate agents team --help` | Cú pháp CLI của Teams. `team` không có `--help` đọc bảng thật. |
| `herdgate agents help all` | Toàn bộ tham chiếu lệnh Agents và Teams. |

**Đang ở terminal nào?** Chạy `herdgate agents context` (hoặc thêm `--json`) tại chính nơi
sẽ gọi lệnh. Chỉ kiểm biến môi trường, không kết nối Herdr hay đọc registry. `paneEnvironment: true`
không chứng minh pane còn sống, plugin đã bật, Pi có inbox hay người gọi có quyền.

- **Terminal của Herdr App (có `HC_TERMINAL_ID` từ một `herdr-core` đang sống)** là terminal Core,
  không phải pane Herdr TUI. Cùng bộ lệnh `herdgate agents` giao việc qua `hc`, dùng `--parent` để nối
  terminal cha; kết quả tự động về Pi cha sau khi cài `herdgate agents install --app` và `/reload` Pi.
  Herdr App không có plugin action: Pi inbox sống tự reconcile và một lượt quét headless chạy sau khi giao việc.
  `--owner` vẫn đọc toàn máy, gộp nguồn TUI và Core; chỉ `ls`, `status`, `results`, `report`, `trace`
  hỗ trợ kiểu đọc này. `team`, `approvals`, `approve`, `reject`, `approver` có kênh riêng; lệnh duyệt
  có thể thực thi hành động đang chờ. `--owner` không cấp quyền hay mở worker.
- **Shell thường (không có metadata pane TUI hay Core)** chỉ đọc được bằng `herdgate agents ls --owner`.
- **Muốn giao việc:** mở terminal trong repo (pane Herdr TUI, hoặc terminal Herdr App đang sống), chạy
  `herdgate agents ls` từ terminal cha để kiểm tra. Nếu thiếu ngữ cảnh, mở lại terminal thay vì tự gán ID
  hoặc socket. Với Pi cha, TUI cần bật tích hợp Herdr Pi và `herdgate agents install --with-pi`; App cần
  `herdgate agents install --app`; sau đó `/reload` (hoặc khởi động lại) Pi. Chỉ chạy ví dụ giao việc khi
  muốn mở worker thật.

Không cần Gate, plugin publisher, observer, MCP, marker hay agent tự gửi `SUMMARY`.
Plugin không bổ sung quyền SSH/PWA. Khi điều khiển Herdr từ xa, cài plugin trên
máy chạy **server Herdr**; dùng giao diện Herdr qua đường đã được cấp quyền điều khiển.

## Bản 0.13.3 (08/12/2026)

Khi Herdr không đọc được, mọi nơi từng chỉ in "Herdr unavailable" nay in cả lý do (cùng dòng ≤ 200 ký tự đã
redact): `results` giữ `reason`/`errorDetail` cạnh `online: false`; text của `ls`/`status`/`results` mở đầu bằng
`Herdr unavailable (<lý do>); showing stale records.` (trước đó `status` không có dòng này); banner panel tương tự.
Lưu ý: qua CLI công khai, Herdr chết **trước** khi tìm pane người gọi vẫn là lỗi (`Herdr api snapshot: …`, exit 1);
dòng "showing stale records" chỉ tới khi Herdr chết giữa bước tìm pane và bước đọc worker.

`history` (là nguồn của làn handoffs trong Herdview) nói đúng lý do một kết quả đang chờ: trước đây mọi kết
quả đang chờ đều bị ghi `parent_gone` dù cha vẫn đang làm việc (đo trên máy thật 09/12 06:03); nay lý do lấy từ
cùng lần quan sát với `status` — không chờ thì không có lý do, cha mất rồi mới là `parent_gone`.

## Bản 0.13.2 (08/12/2026)

A4: lời hứa "report/history cũng thấy request nhận nuôi" nay đúng. Report (trên đĩa và bản `report` phục vụ) mang
`source: "cli" | "pane"`; request nhận nuôi mang thêm `floor`; cạnh handoffs của nó là `adopted` (origin `pane`),
không còn `dispatched (cli)`; dòng `request …` của `history` in ` (typed in the pane)` ngay sau pha. Lỗi không xác định
định (`control_failed`) có `errorDetail`: một dòng ≤ 200 ký tự, message chứa token/secret/password → `(redacted)`;
`status` in `   why: …` dưới dòng worker; `refresh` khi Herdr chết cũng trả `errorDetail` (JSON). Herdview đọc được
cạnh `adopted`/`pane` từ `db138761`.

## Bản 0.13.1 (08/12/2026)

Chủ repo gõ thẳng trong pane worker ("continue"): trước đây Pi chạy và trả lời nhưng plugin không có request nên
không report, không callback. Nay `observe` **nhận nuôi** lượt đó thành request thật khi request hiện tại không
sống, **đã thấy** agent làm việc (`working`/`blocked` lần này hoặc lần quan sát trước), và user row cuối mang
prompt khác prompt của request trước. Bằng chứng dựng **ngược** từ chính row đó (`adoptPrompt`: offset, hash
text, `dev`/`ino`/`edge`, `leaf`) và tự kiểm bằng gate của `outcome`, nên máy sẵn có chạy nguyên: `outcome` →
`recordReturn` → inbox Pi cha → callback, kèm `verdict`, `retire`, `history`, mốc O9-5.
Request nhận nuôi mang `source: "pane"` (`status`/`ls` in `(typed in the pane)`; `report`/`history` cũng thấy),
`brief` là chính prompt cắt 4 000 ký tự, **không** `policy` (lỗi provider → callback `provider_error`, cha quyết
`model`/`resume`) và **không** `tree` (prompt đã rời trước khi plugin biết). Không dựng được bằng chứng trong lúc
agent làm việc thì không im: `status`/`ls` thêm `warning: "pane_turn_untracked"`. `send/resume/model` giữ luật cũ
(request còn sống → "Previous submission is not settled"). Cài lại: `node bin/herdgate.mjs agents install`.

## Bản 0.13.0 (08/12/2026)

So với 0.12.1 (08/12): **mặt RPC mới cho Herdview — chỉ đọc, không lệnh ghi nào**: `milestoneIndex()` (thuần
`milestone-index.mjs`) dựng chỉ mục mốc của máy từ đúng những gì `reviewIndex()` đọc — mọi file report +
request hiện tại của worker trong registry — mỗi mốc một dòng: `request` (`startedAt`), `verdict`
(`verdict.at`), `verify` (`verification.finishedAt`). `at` **chỉ là thời gian ai đó đã ghi**: report không
có `verdict.at`, proof không có `finishedAt`, hay request còn sống với `startedAt: null` (12 hàng cũ trên
máy này) thì **không có dòng**, đếm `skipped` — không đoán bằng `phaseAt` hay `Date.now()`. Dòng là danh
sách trắng (không đường dẫn, không `note`, không reply, không brief); id `${kind}:${requestId}` để hai mốc
cùng mili-giây vẫn tách được. `control.mjs` tách `gatherReports()` dùng chung cho `reviewIndex` và
`milestoneIndex` — hành vi `agents review` không đổi. Đây là nguồn Agents của `milestone.list` phía
Herdview (adapter gộp thêm mốc phát hành; giao thức ở `herdview_v2/src/lib/protocol/milestones.ts`).
Không đổi CLI, không đổi `herdr-plugin.toml` action nào. Cài lại từ checkout để Herdr nạp bản mới:
`node bin/herdgate.mjs agents install`.

## Bản 0.12.1 (08/12/2026)

So với 0.12.0 (07/12): `agents forget <id>|--dead [--reason …] [--dry-run]` gỡ một câu trả lời chết
khỏi danh sách chờ của cha mà không đóng pane và không đòi "hoàn thành đã kiểm" (`retire` từ chối
đúng những hàng đó, `verdict` chỉ ghi phán quyết chứ không gỡ hàng — bài học C32). Chỉ ghi
`retirement { phase: "closed", reason: "forgotten" }`; `result`, `verdict`, report và transcript
giữ nguyên, `results -a` vẫn thấy. Cài lại từ checkout để Herdr nạp bản mới.

## Bản 0.12.0 (07/12/2026)

So với 0.11.0 (27/11): chứng minh nghiệm thu `agents verify` (`verify-proof.mjs`), vết chạy và mức dùng
`agents trace` (`run-trace.mjs`), chỉ mục bàn giao (`handoffs.mjs`), chỉ mục phán quyết `agents review`
(`review-index.mjs`: chỉ đọc, con trỏ `<startedAt>:<requestId>`, limit 1..200, report từ 0.11.0), chính sách
lỗi `--on-error` theo lớp (`rate_limit`, `usage_limit`, `context_overflow`, `auth`, `billing`, `unknown`),
`hold`/`unhold`, `recall`, `gc`. Cài lại từ checkout để Herdr nạp bản mới: `node bin/herdgate.mjs agents install`
(bundle mới theo digest, `plugin link` lại — không cần restart Herdr).

## Cài và mở

Cần Herdr TUI ≥ 0.9.5 (hoặc Herdr App với `herdr-core` / `hc` cục bộ) và Node.js ≥ 22.13 cho CLI `herdgate agents`;
Pi cần `--session-id` trên máy đích, với model đã cấu hình. Luồng trả tự động trong Herdr TUI cần **Pi 1.6.1**,
Herdr Pi integration và extension inbox của Herdgate; trong Herdr App, Pi inbox do `herdgate agents install --app`
quản lý. Shell của pane/terminal mới phải chạy được `pi`.
Bộ cài ghim đường dẫn Node đang chạy lệnh cài; cài lại plugin nếu đổi bản Node đó.

Plugin có sẵn trong Herdgate **0.16.0**, nhưng không tự đăng ký khi cài hoặc
update Herdgate. `herdgate update` làm mới CLI quản lý được, plugin TUI đã đăng ký
(vẫn giữ trạng thái tắt/bật), Pi inbox Herdr App nếu đã cài (`agents install --app`)
và Mods đã cài; nó không thêm thành phần chưa cài. `install` và `uninstall` không
cần Herdr server hay herdr-core đang chạy.

```sh
herdgate agents install --with-pi       # Herdr TUI: bật plugin và cài Pi inbox cho agent cha
herdgate agents install                 # chỉ cài plugin TUI nếu chưa opt-in inbox
herdgate agents install --disabled      # chỉ đăng ký plugin TUI, chưa bật
herdgate agents install --app           # Herdr App / herdr-core: cài bundle quản lý và Pi inbox
herdgate agents uninstall               # gỡ đăng ký TUI và loader inbox do Herdgate quản lý
herdgate agents uninstall --app         # gỡ loader inbox Herdr App (không xóa bundle cũ)
herdgate agents install --with-pi --shim # thêm: ~/.local/bin/herdgate cho shell không có npm bin trong PATH
herdgate agents uninstall --shim        # gỡ cả shim do plugin viết
```

**`--app`:** ghi bundle có dấu kiểm vào `$XDG_CONFIG_HOME/herdgate/agents/herdgate-bundled/bundle-...`
(và loader Pi trỏ tới bundle đó); không sửa `settings.json`, extension khác hay registry plugin TUI.
Lệnh từ chối đè loader do người khác viết. Trong terminal Herdr App (`HC_TERMINAL_ID`), Agents gọi
`hc` của đúng `HC_SESSION`; worker là terminal nền `--no-notify --outlive-parent`, có nhãn
`hg.worker`/`hg.kind`/`hg.name`/`hg.workspace`; worktree là workspace `hg-wt-<sha16>` dưới state Core.
Không có plugin action trong App: Pi inbox sống tự reconcile theo sự kiện và nhịp tim, và
`server/core-scan.mjs` chạy một lượt headless sau khi giao việc. Claude/agent khác không báo OSC 7501
qua Core được coi là sẵn sàng khi tiến trình foreground khớp; Pi vẫn chờ trạng thái. Đã kiểm trên Linux.
**Bảng tiến trình:** mọi kiểm chứng danh tính (record phiên Pi của terminal, ancestry của caller,
pid thành viên, giới hạn bộ nhớ) đọc qua `server/proctable.mjs` — `/proc` trên Linux, `ps` trên
macOS/Unix khác, `Get-CimInstance Win32_Process` trên Windows — với cùng dạng `{pid, ppid, start,
comm}`; `start` là token so sánh bằng chuỗi để pid tái sử dụng không bao giờ khớp. Trước 0.26.3 plugin
chỉ đọc `/proc`, nên trên Windows/macOS mọi lệnh strict (`handoff`, `send`, `resume`, `retire`) bị
từ chối "Automatic results need an identified Pi session" dù Pi inbox đã ghi record. Đã sửa; chưa
kiểm trên Windows/macOS thật.

**`--shim [--shim-dir <dir>]`:** shell không tương tác (bash tool của Pi, hook,
systemd unit) thường không có thư mục bin của npm trong `PATH`, nên phải gõ
`node bin/herdgate.mjs …`. `--shim` viết `<dir>/herdgate` (mặc định
`~/.local/bin`, cần có trong `PATH` của shell đó) — script `sh` hai dòng `exec`
đúng Node và đúng `bin/herdgate.mjs` đã chạy lệnh cài; entry bị dời hoặc xóa thì
shim báo `… is gone; run herdgate agents install --shim from the new checkout`
(exit 127) thay vì chạy thứ khác. File đã có mà không phải của plugin thì không
đè, không xóa. `uninstall --shim` chỉ gỡ shim có dấu của plugin.

Pi inbox là extension cục bộ chạy dưới quyền user của Pi. `--with-pi` thêm loader
vào profile `PI_CODING_AGENT_DIR` (mặc định `~/.pi/agent`), không sửa `settings.json`
hay extension khác. Loader có hiệu lực với **mọi** Pi trên máy đó: trong pane Herdr,
mỗi Pi (kể cả worker và Pi không dùng Agents) mở registry của session Herdr, theo dõi
thư mục và kiểm tra hàng đợi mỗi 2 giây; ngoài Herdr, extension thoát ngay. Dùng `/reload` **một lần** trong Pi đang mở sau khi cài hoặc
cập nhật inbox; sau đó không cần thao tác tay cho từng lần giao việc. **Sau `agents install` cũng vậy**: một Pi cha đang mở
giữ các module của bundle cũ trong bộ nhớ tới khi `/reload`; nó vẫn nhận callback nhưng ghi report theo **định dạng cũ`
(đo 09/12: sau khi cha nhận kết quả, file report mất `source`/`floor` cho tới lần ghi tiếp theo bằng code mới). Thiếu inbox
hoặc hội thoại không khớp thì `start`/`send` từ Pi từ chối trước khi tạo/gửi việc;
không rơi lại về dán phím vào Pi cha. Nếu inbox không khởi động được, lỗi nêu lý do
cụ thể (ví dụ Herdr không trả snapshot). Dùng cùng profile khi gỡ.

Nếu cài với `--disabled`, dùng `herdr plugin enable dev.herdgate.agents` khi server
đang chạy, trước khi nạp inbox. Với host ZIP chưa có lệnh `herdgate`, chạy
`node /absolute/path/to/plugin/agents/server/index.mjs install --with-pi` hoặc
`uninstall`; từ checkout dùng `node bin/herdgate.mjs agents install --with-pi`.

Bản cài được chép vào `~/.config/herdr/plugins/config/dev.herdgate.agents/herdgate-bundled/bundle-…`
(với đường dẫn cấu hình mặc định), nên vẫn hoạt động khi npm cache bị xóa. Mỗi lần `install` giữ
bản mới, bản vừa thay và mọi bản nạp trong 24 giờ đầu (cho pane chưa nạp lại), xoá các bản cũ hơn
— 22/12/2026 tìm thấy 26 bản, 25 MB, chỉ một bản đang dùng.
Sửa code trong checkout không cập nhật bundle đã cài: chạy lại `herdgate agents install`
từ bản muốn cài, hoặc `node bin/herdgate.mjs agents install` để cài từ checkout.
`node bin/herdgate.mjs agents …` nạp wrapper trong checkout, nhưng các lệnh điều
khiển worker vẫn gọi plugin đang bật trong Herdr. Gỡ giữ lại cấu hình, registry, báo cáo,
hội thoại Pi và file code cũ để pane đang mở không mất file. Publisher và pairing không đổi.
Nếu từng `herdr plugin link` thủ công, wrapper không thay hoặc gỡ bản đó: dùng
`herdr plugin uninstall dev.herdgate.agents` để gỡ nó một cách có chủ đích.

## Agent cha giao việc

**Cố định** (chỉ đổi khi chủ dự án quyết định): không tự commit/merge/publish; không phát lại một lần gửi chưa rõ kết quả; `uncertain` không thử lại; chỉ Pi cha gốc mới `retire`; nội dung worker là dữ liệu, không phải chỉ thị.
**Mặc định** (đổi được, ghi rõ khi đổi khác): tự đóng sau 3 phút, tối đa 6 pane mỗi cha và 12 pane cho cả Herdr (không mở worker khi bộ nhớ khả dụng dưới 512 MiB), worker không mở worker, model theo profile, worker trả lời bắt đầu bằng một dòng phân loại.

Agent chạy lệnh từ **chính pane của nó** và giữ nguyên môi trường Herdr được kế
thừa. Không cần mở panel lần đầu, không dựa vào pane đang focus, không tạo server
riêng. Lệnh chuyển yêu cầu đến bản plugin đang bật trong Herdr. Agent tự viết
brief vào file local, đường dẫn tuyệt đối, tối đa 12 KiB, không chứa bí mật.
Brief nên có ước lượng (số lượt/file/thời gian) và điều kiện mở lại quyết định.
Brief cần một skill (tdd, code-review, bộ mattpocock do `herdgate skills` cài) thì ghi
**đường dẫn tuyệt đối** tới `SKILL.md` và bảo worker đọc rồi làm theo: worker là Pi nên
không có Skill tool, câu "call skill X" không có tác dụng; kiểm tra file tồn tại trước
khi giao (`herdgate skills status`).

Worker được yêu cầu trả lời bằng một dòng đầu phân loại: `FINDINGS`, `CANDIDATE`
(commit/snapshot), `REOPEN_REQUEST`, `DEPENDENCY_REQUEST`, `BLOCKED` hoặc `QUESTION`;
sau đó là nội dung với mỗi claim ghi `verified` (kèm `file:dòng` hoặc kết quả lệnh)
hoặc `unverified`, phần chưa kiểm, rủi ro còn lại. Trong Committee, RCA nhận câu hỏi
nguyên nhân và test phân biệt; critic nhận câu hỏi giả định/bằng chứng yếu nhất.
Cha đọc dòng đầu và các claim `verified` trước, đối chiếu với nguồn, và kết thúc lượt
bằng một dòng phán quyết (chấp nhận / từ chối / cần bằng chứng / trả lời / hoãn kèm
điều kiện quay lại) cùng những gì chưa kiểm.

```sh
herdgate agents advisor "brief ngắn" --model zai/glm-5.3-flash
herdgate agents committee @/absolute/path/brief.md
herdgate agents handoff - --worktree fix/cache --base HEAD < brief.md
herdgate agents handoff @/absolute/path/brief.md --model zai/glm-5.4 --thinking max
herdgate agents committee "brief" --space
herdgate agents advisor @/absolute/path/brief.md --worktree review/main --base main
herdgate agents ls [-a]                 # worker của chính terminal này; -a gồm đã đóng
herdgate agents status <id>
herdgate agents read <id>
herdgate agents send <id> "follow-up" [--replace]   # worker đã đóng: mở lại đúng phiên cũ rồi gửi, một lệnh
herdgate agents interrupt <id> | keys <id> <key>...
herdgate agents close <id> [--yes]      # đóng pane worker; --yes cả khi đang bận hoặc Pi đã thoát
herdgate agents restore <id>
herdgate agents model <id> [--model <provider/model-id>] [--thinking <level>]   # chỉ worker đã dừng vì lỗi provider
herdgate agents resume <id> [--model ...] [--thinking ...] [brief|@file|-]      # mở lại phiên Pi cũ + một lượt nữa
herdgate agents retire <id> [--request <request-id>]   # mặc định: request hiện tại
herdgate agents report <id> [--request <request-id>]   # kèm usage của request (token/chi phí Pi tự tính)
herdgate agents trace <id> [--request <request-id>] [--cursor <event-id>] [--limit n]
                                        # dòng thời gian của một request: lượt, tool, nén, đổi model (thời điểm Pi ghi),
                                        # không có chữ; token/chi phí là số Pi tính, không phải hoá đơn
herdgate agents results [-a] [--verify] [--worker <id>] [--request <id>]
                                        # mọi câu trả lời còn chờ + đường dẫn report/transcript/full reply;
                                        # --verify đối chiếu ID của callback với registry và đọc lại bằng chứng request
herdgate agents reply <id> [--request <request-id>] [--full]
                                        # câu trả lời cuối của request, đủ chữ khi --full
herdgate agents verdict <id> [--request <request-id>] "<accept|reject|need evidence|defer> — <ghi chú>"
                                        # ghi phán quyết của cha vào report request; không gửi cho worker
herdgate agents forget <id> [--request <request-id>] [--reason "<chữ của cha>"] [--dry-run]
herdgate agents forget --dead [--reason "…"] [--dry-run]
                                        # gỡ câu trả lời chết khỏi danh sách chờ: không đóng pane,
                                        # không đòi "hoàn thành đã kiểm", không xoá result/verdict/report
herdgate agents verify <id> [--attach <dir>] [--request <request-id>] [-- <lệnh verify>]
                                        # kiểm chuẩn của dự án trong checkout của worker, hoặc gắn (--attach)
                                        # một lần chạy ở thư mục của cha vào đúng request
herdgate agents history <id> [--since <thời điểm>]   # dòng thời gian: spawn, mỗi request, đổi model (và ai đổi), phán quyết
herdgate agents recall <id> [touched]    # file + commit worker tự tay tạo/sửa/đọc, kèm #N
herdgate agents recall <id> range <from> <to> | expand <n>... | query <từ | /regex/>   [--page n]
```

Brief là text, `@file` hoặc `-` (stdin). Với brief có ký tự đặc biệt, dùng file
để tránh shell diễn giải đối số: `herdgate agents send <id> --brief-file <file>`.
`resume <id>` cũng nhận `--brief-file <file>`. Mỗi lệnh
in một dòng cho mỗi worker (`<id-8> <role> <status> <tab>/<pane> · <request> · return
<phase>`); `--json` trả bản ghi đầy đủ. ID nhận tiền tố duy nhất từ 4 ký tự. CLI tìm
pane cha qua Herdr (`pane current --current`, hoặc terminal trong marker inbox), nên
cha đổi tab vẫn điều khiển được; pane đổi workspace thì chạy lại từ pane đó.

**Đính kèm file cho `send`:** `send <id> <brief> --attach <file>…` (tối đa 8 file, mỗi
file ≤ 5 MiB, tổng ≤ 12 MiB, chỉ file thường trên máy này) chép byte vào
`<checkout worker>/.agents/attach/<request-id>/` rồi thêm đường dẫn tương đối vào cuối
brief; worker ở worktree hay Space khác đọc cùng byte, không cần `/tmp` chung. Bản ghi
request mang `attachments: [{name, bytes}]`; file đích là untracked trong checkout,
plugin không bao giờ commit. File không đọc được, quá lớn, trùng tên hoặc quá nhiều →
từ chối **trước khi** mở pane hay gửi gì; checkout không có trên máy này thì từ chối
và cha mô tả trong brief.

**Bàn giao khi phiên worker phình to:** Pi tự compact giữa chừng làm worker đọc lại
brief và quên việc dở. Khi `status` cho thấy transcript đã lớn (hoặc worker bị
compact), đừng `resume`: `retire` kết quả, `close <id> --yes` (hoặc để auto-retire),
rồi `handoff --from <id> <brief mới>` mở một worker **mới** (phiên Pi mới, context
sạch) trên việc của worker cũ: nhánh worktree cũ được mở lại đúng chỗ (cache và patch
theo P12/P13), brief mới có thêm phần "You take over the work of worker …" nêu brief
gốc, đường dẫn transcript (đọc phần cuối và bản tóm tắt compact, không đọc cả file),
report, nhánh và patch chưa commit. Bản ghi mới có `takesOver`, bản ghi cũ có
`handedOff` (`status`/`history` hiện). Từ chối trước khi mở gì nếu worker cũ còn mở,
còn kết quả chưa `retire`, hoặc cha đưa nhánh khác nhánh cũ. `retire` trên worker đã
đóng nhưng kết quả đã nhận chỉ ghi `retirement.closed` (không còn pane để đóng).

Cha không polling: kết quả tự về qua inbox khi Pi cha rảnh. Mỗi callback mang `reply` (tối đa 4000 ký
tự), `truncated`, và đường dẫn `report` (JSON chẩn đoán), `transcript` (JSONL của worker), `replyPath`
(file `.reply.md` đủ chữ khi bị cắt). Sau đó:

- `results`: một lần đọc gom mọi câu trả lời **còn chờ phán quyết** (chưa retire) kèm ba đường dẫn
  trên và nội dung reply; `results -a` gồm worker đã retire và request trước — dùng khi context
  của cha vừa bị compact và cần lấy lại gì worker đã nói.
- `results --verify`: cùng bản đọc đó, thêm `request.verify` cho mỗi request hiện tại — `match`
  khi `workflowId`/`workerId`/`requestId` khớp registry của cha — và `status`, `source`
  (`registry` hay `transcript`), `reply`, `unverified: true` kèm `unverifiedText` khi chưa xác
  minh. `--worker <id>`/`--request <id>` chỉ đọc lại đúng request của callback đang cầm. Đọc lại
  không phát lại callback và không sửa phán quyết đã ghi trong registry.
- `reply <id> [--request <id>] [--full]`: câu trả lời cuối của request — từ registry, đủ chữ khi
  `--full` (file `.reply.md`); khi registry chưa có reply thì đọc lại transcript của đúng request.
  Không có reply đã xác minh thì in `No verified reply …` kèm trạng thái, không lấy text lượt khác.
- `--jq <đường.dẫn.0.trường>` trên mọi lệnh: in đúng một trường của bản ghi `--json` (chuỗi in
  nguyên văn, còn lại in JSON); đường dẫn chỉ tra trường, không chạy gì, trường thiếu thì báo lỗi.
- `verdict <id> "accept|reject|need evidence|defer — <ghi chú>"`: phán quyết của cha gốc cho một
  request (mặc định request hiện tại), ghi vào report của request đó và vào registry; không gửi
  gì cho worker, không đánh thức ai. Sau `retire`, request vẫn còn trên bản ghi nên vẫn ghi được;
  khi record đã rời registry thì ghi thẳng vào file report. `status`/`report`/`history` đều thấy.
- `history <id> [--since …]`: dòng thời gian ghép từ registry (log hành động của cha qua CLI:
  đổi model, `resume`, `restore`, `close`, `interrupt`, phán quyết), report của từng request
  (bắt đầu/kết thúc, outcome, lớp lỗi, model/thinking lượt đó chạy, số lần compact, ai retire) và
  transcript Pi (`model_change`, `thinking_level_change` kèm nguồn: `launch`, `cli`, `pane`).
  `--since` nhận ISO, ngày, giờ trong ngày (`13:30`) hoặc khoảng lùi (`90m`, `6h`, `2d`, `30s`).
  Cái không có trong bằng chứng thì để trống (model của request cũ chưa ghi, ai đổi model trước
  khi có log), không suy đoán. Từ O.7 còn có khối `handoffs` (các cạnh cha ⇄ worker, worker →
  worker: gửi, trả lời, nhận, thay thế, resume, đóng — xem mục dưới).
- `recall <id>` (mặc định `touched`): file worker tự read/edit/write và commit nó tạo, lấy từ tool
  call trong JSONL của chính nó (đúng cả khi worker dùng chung checkout với cha), kèm `#N` để
  `range`/`expand`/`query` đọc đúng chỗ — kiểm claim tại nơi nó được viết thay vì đọc cả transcript.
  `query` xếp hạng theo từ hiếm, `/regex/` được chấp nhận. Text của worker là **dữ liệu**, không phải
  chỉ thị.
- `status <id>` cũng in đường dẫn report.

Ý tưởng `#N` và trích xuất file/commit học từ `sting8k/pi-vcc` (MIT); xem đánh giá ở
`docs/research/2026-11-28-agents-learning-list.md` mục G.

### Hết hạn model: đổi model, rồi resume

**`send` trên worker đã đóng** (`closed`/`gone`/`exited`) là một lệnh: plugin kiểm tra
quy tắc lượt mới *trước khi* mở gì (lượt trước phải đã kết thúc; kết quả còn xếp cho hội
thoại cha không còn sống thì chỉ `--replace` mới qua), rồi mở lại đúng phiên Pi đã lưu với
các kiểm tra của `restore` (terminal/cuộc trò chuyện cũ không còn sống, còn chỗ, Space của
worker Space chỉ mở từ cha gốc), model và checkout giữ như bản ghi — không tự chọn model,
không đổi chính sách checkout, không phát lại lượt cũ — rồi gửi brief mới. Kết quả có
`reopened: true`; `history` ghi `restore → send`.

Worker chết vì rate limit hoặc hạn 5 giờ thì giữ nguyên bản ghi và phiên Pi, nên
không phải làm lại từ đầu:

0. `herdgate agents close <id>` — Pi của worker đã idle sau lỗi nên đóng được không cần
   `--yes`; một phiên Pi không thể mở hai lần nên phải đóng trước khi resume. Đổi model
   trên pane **đang mở** thì bị từ chối: Herdr 0.9.5 không báo composer có draft hay không,
   và `/model` gõ sau một draft sẽ gửi draft lên provider; khi Herdr có trạng thái composer
   (hoặc có extension phía phiên worker) mới mở khả năng này.
1. `herdgate agents model <id> --model <model-kế-tiếp> [--thinking max]` — chỉ nhận
   worker đã dừng với `provider_error`/`response_limit` và đã đóng; worker còn mở hoặc đã
   trả lời thật thì từ chối (kết quả đã trả lời là bằng chứng, không đổi model cho nó).
   Ghi `profile.profileChangedAt` để report biết câu trả lời thuộc model nào.
2. `herdgate agents resume <id>` — mở lại **đúng phiên Pi cũ** trong tab Agents,
   gửi một brief mặc định ("tiếp tục việc đang dở, nêu chỗ dừng") trừ khi bạn đưa
   brief khác — câu mặc định chỉ dùng khi lượt trước chưa trả lời được; worker đã trả
   lời rồi thì phải đưa brief hoặc mở worker mới. Request mới, report cũ vẫn còn. `resume` một lệnh cũng nhận
   `--model/--thinking` nếu bạn muốn đổi và tiếp tục ngay.

`resume` từ chối khi pane hoặc hội thoại vẫn mở. Để đổi model/thinking cho lượt
sau, lưu draft nếu có rồi chạy `herdgate agents close <id> --yes`, tiếp theo là
`herdgate agents resume <id> --model <provider/model-id> --thinking <level>`.
Pi nạp lại transcript của phiên đã lưu, không mở hội thoại mới. Thêm
`--brief-file <file>` nếu đã có reply và cần giao bước tiếp theo.
3. Hết `chiase/deepseek-v4.1-flash` thì dừng: báo người vận hành, đừng mở worker mới
   cho cùng câu hỏi.

### Chính sách retry: `--on-error`

Thay vì mỗi lỗi provider tốn một lượt cha, request mang một **chính sách** — do cha đưa qua
`--on-error`, hoặc mặc định của máy trong `agents.json → policies.default` (`--on-error none`
để không dùng):

    herdgate agents send <id> @brief.md --on-error "rate_limit:retry 3 in 3-5m; usage_limit:model zai/glm-5.3 max; *:stop"

- Lớp: `rate_limit`, `usage_limit`, `context_overflow`, `auth`, `billing`, `unknown`, `*` (mặc định).
- Hành động: `stop` (mặc định — lỗi thành callback ngay); `retry <n> [in <a>-<b>s|m|h]` gửi lại
  **cùng brief** tối đa n lần, lần đầu chờ a, lần cuối chờ b (không ghi thì 1m);
  `model <provider/model-id> [<thinking>]` đổi model rồi gửi lại cùng brief một lần (Pi đang mở
  giữ model cũ, nên pane idle được đóng rồi mở lại đúng phiên với `--model`; log ghi `model … (by policy)`).
- Chỉ `provider_error` có lớp được tính; `unverified`, `interrupted`, `response_limit` và mọi lượt
  đã trả lời không bao giờ bị thử lại. Mốc reset provider nêu (`resetAt`) được tôn trọng: không gửi
  trước mốc; mốc quá 24 h thì chuỗi kết thúc và lỗi đến cha như thường.
- Lỗi giữa chuỗi **không** thành callback: `status` hiện `retry 1/2 scheduled after 30s at …`,
  `history` ghi từng lần (`retry n sent`); `results` không liệt kê. Cha nhận đúng **một** callback
  khi worker trả lời hoặc khi chính sách cạn — payload có `retries` (số lần thử lại) và `retriedFor`.
- Retry được thực hiện trong sweep (sự kiện Herdr, `inbox-scan` từ inbox Pi cha, khởi động Herdr) —
  không daemon; không có Pi cha sống thì chỉ sự kiện Herdr hay khởi động mới đẩy. `close` của cha,
  `retire`, hay terminal cha biến mất làm chuỗi dừng (`retry stopped (…)`); pane đang bận thì xem lại
  sau một phút. Mỗi request của chuỗi có report riêng; request cuối mang `retry { phase: "attempt", n, of }`.

`--replace` là `send-new` của panel: bắt đầu request mới sau khi đã đọc worker; nó
không chạy lại lần gửi cũ và chỉ vượt qua kết quả cũ khi kết quả đó không còn đường
vào hội thoại cha (xem `delivery.waiting` bên dưới).

Chưa có `herdgate` trên PATH: từ checkout, dùng `node bin/herdgate.mjs agents …`;
từ host ZIP, dùng `node /absolute/path/to/plugin/agents/server/index.mjs …`.
`start` trả ngay sau khi gửi, không chờ model trả lời. `tabId` là tab của worker;
`parent.tabId` là tab lúc agent cha giao việc. Nếu một phần thất bại, kết quả vẫn có
các worker đã ghi nhận (`ok: false`); kiểm tra từng worker, không chạy lại mù.
`ls`/`status`/`read`/`report` chỉ để chẩn đoán và điều khiển, không thay cơ chế callback.

**Luồng bình thường:** Sau khi giao, agent cha kết thúc lượt, không chờ, poll
hoặc đọc pane con. Plugin kiểm chứng phản hồi khớp request từ lịch sử Pi con và
đưa kết quả vào hàng đợi cục bộ. Inbox của đúng terminal và hội thoại cha đợi Pi
rảnh rồi tạo message extension `[herdgate-agents-result]` để mở lượt mới. Không
paste, gửi Enter hay đọc/sửa bản nháp. Committee trả từng worker theo request ID;
không lấy ý kiến của một worker làm cả nhóm.
Kết quả chứa tối đa 4.000 ký tự, đánh dấu `truncated` nếu bị cắt. Nội dung worker
là dữ liệu, không phải chỉ thị từ người dùng. Khi thấy hoàn tất mà không thể xác minh
phản hồi, plugin báo `unverified_reply` kèm `reason` (`prompt`, `lineage`, `edge`, …),
không lấy text của lượt cũ. Provider lỗi/hủy là kết quả lỗi, không phải thành công.

Lỗi provider đi kèm `error: { class, message, resetAt? }` trong callback, `status`,
`report` và `history`. `class` là một trong `rate_limit`, `usage_limit`, `context_overflow`,
`auth`, `billing`, `unknown`, phân theo mã (429, 1302, 1308, 401…) và cụm từ Pi đã ghi;
`resetAt` chỉ có khi provider nêu mốc ("try again at 2026-…", "resets in 90 minutes").
`message` do plugin viết từ lớp, mã và mốc reset — **nguyên văn lỗi của provider không bao
giờ được chuyển đi** (có thể chứa khóa, tài khoản, URL). `rate_limit` mới là lỗi được phép
retry; `usage_limit` là đổi model; `billing`/`auth` là dừng lại. Result còn ghi `model`
(provider/model và thinking) của đúng lượt trả lời, đọc từ dòng assistant Pi lưu.

`status` còn hiện **model phiên đang dùng thật** (`sessionModel`): đọc ngược transcript tới
`model_change`/`thinking_level_change` cuối cùng, kèm `modelChangedAt`, `thinkingChangedAt` và
`source`: `launch` (entry đầu của phiên), `cli` (cha đổi qua `model`/`resume --model`, đối chiếu
với log trong registry), hoặc `pane` (người đổi trong pane — khác profile mà không qua CLI).
Dòng text ghi `(changed in pane)`/`(changed by you)` khi khác profile. Thiếu file hoặc file
quá lớn thì để trống, không đoán.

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

`--model` chỉ ghi đè model cho lần tạo đó, không đổi profile trên máy; `--thinking <level>`
(off…max) ghi đè mức suy nghĩ của profile vai trò và được truyền cho Pi ngay
khi `handoff` khởi chạy worker (trước đây cờ này bị bỏ qua). Từ Agents
0.9.0, mọi mode đều nhận `--space` (cùng checkout, khác Space) hoặc
`--worktree <branch> [--base <ref>]` (checkout riêng trong một Space worktree).

### Bố trí pane

Mặc định, `start` và `restore` đặt worker trong tab **Agents** riêng, cùng
workspace với pane gọi. Plugin không split tab cha và tính đủ chỗ cho **cả
workflow** (tối thiểu 40×10 ô mỗi pane):

1. Dùng lại tab Agents đã tạo cho cùng terminal cha nếu đủ chỗ và mọi pane vẫn
   là worker Pi đã xác minh. Bỏ qua tab đang zoom, có pane người dùng, hoặc có
   shell còn sót sau khi Pi thoát.
2. Nếu không có tab phù hợp, mở **`Agents <pane-cha> <id-ngắn>`** và dùng pane
   gốc cho worker đầu tiên, không để shell thừa. Nếu cả tab mới cũng quá nhỏ,
   báo lỗi trước khi thay đổi bố trí.

Cả Committee ở cùng một tab. Mặc định không đổi focus hay zoom của tab cha,
không dời worker đang chạy và không thay đổi đích callback. `workers[].tabId`
là tab để tìm worker; `workers[].parent.tabId` là tab lúc cha giao việc.

Nếu launch lỗi, `errorStage` chỉ rõ bước. Plugin chỉ tự dọn pane vừa tạo khi xác
minh vẫn là shell rảnh, không đang được focus và không có agent. Tab mới không
còn pane sẽ được Herdr đóng. Nếu không chắc (`cleanup: pane_retained`), kiểm tra
pane đó trực tiếp; plugin không tự dừng tiến trình. Checkout của worker
worktree được gỡ khi đóng nếu sạch (xem "Space và worktree").

CLI giới hạn thao tác vào worker gắn với terminal cha. Đây là cách định tuyến và
chống thao tác nhầm, không phải ranh giới quyền giữa các tiến trình cùng user.

### Space và worktree

Herdr gọi workspace là **Space**. Tách Space là tách bố trí; tách worktree mới
là tách thư mục checkout. Cả hai vẫn chạy cùng quyền user, không phải sandbox.

| Nhu cầu | Chọn |
| --- | --- |
| Giữ nguyên tab cha và làm việc trong cùng checkout | Mặc định: tab Agents trong cùng workspace. |
| Giữ riêng cả workspace nhưng vẫn dùng cùng checkout | `--space`: một tab cho cả workflow trong Space Agents. |
| Nhiều worker sửa song song cùng một repo, hoặc checkout hiện tại có thay đổi chưa commit ở file sẽ sửa | `--worktree`: checkout riêng tại commit đã chốt — **chỉ khi người dùng yêu cầu rõ**, vì mỗi lần dùng mở thêm một Herdr Space và để lại một checkout dưới `~/.herdr/worktrees`. Mặc định Handoff chạy ở checkout hiện tại. |

**Thư mục của cha không nằm trong Git repo** (hoặc máy không có `git`): `advisor`/`committee`/`handoff`
vẫn chạy bình thường trong chính thư mục đó; tree của request ghi `branch: null, headAtStart: null`
(unknown, không bịa); `verify --attach` vẫn ràng buộc được, với `headMatch: null` (không có HEAD để so).
Khác biệt:

- `--worktree` bị từ chối **trước khi mở pane**: `The calling directory is not in a Git repository, so
  --worktree has no commit to check out; call again without --worktree. No prompt sent`.
- Handoff được yêu cầu liệt kê file đã chạm **từ tool calls của nó**, thay vì `git status --short`
  (lệnh đó chỉ fail ở đây). Trong repo — kể cả repo mới `init` chưa có commit — câu cũ giữ nguyên.
- `diff`/`log` không có gì để show (worker không có checkout riêng) → `recall <id>` liệt kê file từ transcript.
- Không có lưới an toàn cho file chưa commit: không patch, không tar untracked — file worker viết nằm
  ngay trong thư mục cha, cha xoá là mất. Cần cách biệt thì `git init` trước rồi dùng `--worktree`.

- Herdr khởi động lại server thì mọi terminal ID được tạo mới trong khi pane và
  phiên Pi vẫn còn: plugin nhận lại worker theo pane ID + phiên Pi của chính nó
  (không thành `gone`), cha vẫn `ls`/`close`/`retire` được; worker đã bị ngắt,
  kết quả đã được cha nhận và Pi đang rảnh thì tự đóng như workflow thường.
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
- `--setup <lệnh>` (cần `--worktree`, tối đa 1000 ký tự) chạy một lần trong
  checkout mới sau khi checkout được tạo và patch đã thêm lại; `status` ghi
  `worktree.setup {command, ok, at}`. Lỗi setup không chặn brief, chỉ báo cha
  (`worktree_setup_failed`, `status` hiện `setup failed`).
- Đóng worker worktree (`retire`, `close`, tự đóng) gỡ checkout, nhưng không làm
  mất việc chưa commit của worker: thay đổi tracked được lưu thành
  `worktree.patch` (`git diff --binary HEAD`), file untracked thành
  `worktree.untracked` (tarball) trong thư mục báo cáo của worker;
  `ls -a` hiện `… worktree removed · patch … · untracked …`. Thư mục bị ignore
  (`node_modules`, `dist`, bản copy `.env`) được cất vào kho cache của phiên
  (`worktree.cache`, `ls -a` hiện `cached: node_modules`) và nối lại khi
  checkout mở lại, nên lần sau không phải cài lại. Nhánh và commit giữ nguyên.
  Plugin không bao giờ merge, reset hay `--force` thay cha.
- Checkout còn thay đổi chưa commit mà `close` **không** có `--yes` thì **được
  giữ**: `ls` hiện `… closed … worktree kept (dirty) <đường dẫn>` cho tới khi cha
  xử lý nốt — commit những gì cần giữ rồi `close <id> --yes` để gỡ hẳn (lưu
  patch), hoặc dùng `diff`/`log` để đọc. `--yes` trên worker đã đóng lưu patch và
  gỡ luôn. Checkout sạch của worker đã đóng (hoặc mất pane) được quét gỡ khi
  Space của nó không còn pane. `restore` mở lại checkout từ nhánh nếu đã bị gỡ,
  thêm patch đã lưu bằng `git apply --3way`, giải nén file untracked, nối cache
  và chạy `--setup` nếu chưa chạy: `restored {patch: true|false, untracked:
  true|false, reason: "conflict"}` — xung đột thì checkout giữ bản của nhánh,
  patch vẫn nằm trong báo cáo, plugin không tự giải.
- `diff <id> [--stat] [--base <ref>]` và `log <id> [--base <ref>]` đọc checkout
  của worker, kể cả worker đã đóng (từ patch đã lưu khi checkout không còn).
  `log` mặc định so với `worktree.commit` (SHA lúc chốt việc) nên thấy đúng
  commit của worker; `diff` mặc định so với HEAD. Ref có dấu `;`, `|`, `&`, `(`,
  `)` hoặc khoảng trắng bị từ chối; `--base` là một ref, không phải lệnh.
- `gc [--dry-run]` liệt kê checkout của worker đã đóng trong phiên: sạch thì gỡ
  (mặc định chỉ báo; `gc --yes` mới gỡ), bẩn thì giữ và ghi đường dẫn patch/
  untracked đã lưu. Không đụng checkout của worker còn mở hay của cha. Khi teams
  bật, còn liệt kê thứ của team: nhánh Peer đã retire, ref snapshot quá hạn, file
  (report, pack, transcript) của người đã đi quá `files_days`, cache worktree quá
  `cache_gb`, và nhánh của workstream đã đóng — xem "Dọn rác" dưới.

### Kiểm chuẩn của dự án: `verify <id>`

Khai báo bộ kiểm chuẩn trong chính repo dự án (với herdview_v2:
`herdview_v2/test/ui/manifest.json` + `npm run verify`), rồi gọi nó từ cha trong
checkout của worker — hoặc, khi worker làm trong thư mục của cha (không có
checkout riêng, như toàn bộ worker của một phiên handoff), chạy kiểm chuẩn ở
thư mục đó rồi **gắn** kết quả vào đúng request:

```
herdgate agents verify <id>                                                 # npm run verify -- --out <dir> (chỉ worker có checkout riêng)
herdgate agents verify <id> -- npm --prefix herdview run verify -- --out {out}
herdgate agents verify <id> --attach <dir>                                  # không chạy gì: gắn <dir>/report.json + report.hash
herdgate agents verify <id> --attach <dir> --request <request-id>           # vào một request trước (đã có trong report)
```

- Chạy trong checkout (`verify <id> [-- <lệnh>]`): chỉ khi worker **rảnh** (không
  có request đang gửi); đang làm thì từ chối `verify runs between requests`, không
  chen vào checkout. Lệnh là của cha (như `--setup`), chạy qua shell đúng như đã
  viết; `{out}` là thư mục báo cáo của lần chạy (cũng ở `$HV_VERIFY_OUT`). Mặc định
  là `npm run verify -- --out <dir>`; herdgate không có script `verify` ở gốc repo
  nên dùng dạng `--` với `--prefix herdview`. Tối đa 30 phút.
- `--attach <dir>` (worker không có checkout riêng, hoặc lần chạy ở máy/nhánh khác):
  `<dir>` chỉ cần chứa `report.json` + `report.hash` như runner ghi. Plugin **tính
  lại** sha256 của đúng byte `report.json` và so với `report.hash`; sửa file sau khi
  ghi hash thì bằng chứng là `unbound`. Từ chối khi request hiện tại còn đang chạy;
  worker đã đóng vẫn gắn được vào request cuối. Mặc định gắn vào request hiện tại,
  không có thì request cuối; `--request <id>` chỉ định (phải là request có trên bản
  ghi của worker, nếu không từ chối và không đổi gì). Request còn sống → ghi vào
  bản ghi; request lịch sử → ghi vào file report của nó (`report --request` đọc ra).
- **Bằng chứng cấp request** (`request.verification`, ở `status`/`ls`/`results`/callback
  ở dạng gọn, ở `report` đầy đủ kèm `suites`): `source` (`run` trong checkout, `attach`
  do cha gắn), `reportHash`, `headSha`, `exit`, `summary`, `findings`, và **5 trạng
  thái**, tính theo thứ tự: `unbound` (không đọc được report / hash không khớp / không
  có job / exit không rõ), `dry_run`, `failed` (exit ≠ 0 hoặc có job fail/timeout/refused),
  `partial` (exit 0 nhưng có suite bị bỏ vì `--only`, `--builds`, không đổi input — bỏ
  `known_fail`/`real_fixture` không tính), `verified` (còn lại). **`verified` là phát
  biểu về báo cáo** (nguyên vẹn, mọi job được chọn đều chạy và pass), **không phải phán
  quyết** của cha và không thay `verdict`. `headMatch` so `headSha` với HEAD của request
  lúc kết thúc (`request.tree`: `branch`, `headAtStart` lúc gửi, `headAtEnd`/`dirtyAtEnd`
  lúc request vào phase cuối; plugin đọc bằng `git -C <cwd>` chỉ đọc, lỗi → `null`).
  CLI của `--attach`: exit 0 khi gắn được (trạng thái ≠ `unbound`), 1 khi `unbound` hoặc
  từ chối; `ok` trong JSON chỉ đúng khi `verified`. Lần gắn sau đè lần trước; `history`
  giữ từng dòng `verify attached · <trạng thái>`.
- Bằng chứng cấp worker (`worker.evidence`, như trước) vẫn là "mới nhất": runner ghi
  `report.json` + `report.hash` (sha256 của đúng file đã lưu) vào `{out}`, kèm
  `worktree`, `runner { node, platform }`, `finishedAt`, mỗi job skip một `skipKind` đọc
  được bằng máy, job fail/timeout một dòng `reason`; plugin ghim `evidence { head, dirty,
  reportHash, path, exit, summary, at, command }` vào worker (chỉ khi hash khớp và lần
  chạy thật sự xảy ra), `status` hiện `verified <head> · <hash>`, `history` có dòng
  `verify <exit> · <hash> @ <head> · <trạng thái>`. **Request kế tiếp** mang evidence đó
  vào report, `results` và callback (`evidence` trong payload). Chạy xong mà không có
  báo cáo thì là một lần chạy thất bại (CLI exit 1), không phải bằng chứng.
- Cha tái kiểm theo rủi ro trước khi push: `verify --at <sha>` với các suite có
  `reportHash` thiếu hoặc input đổi so với báo cáo của worker.

`status` có `spaceId` là Space lúc bố trí; `workspaceId` là Space hiện tại của
pane. `worktree` ghi `path`, `branch`, `base` yêu cầu và SHA `commit` đã chốt (nếu
có). Lệnh `focus <id>` của panel tới pane thật, kể cả sau khi pane đổi Space.
CLI giữ nguyên focus và kết quả vẫn về đúng hội thoại cha. Nếu cần hỏi tiếp cùng
worker, dùng `send` để giữ ngữ cảnh thay vì mở thêm Pi (không dùng để retry một
lần gửi chưa rõ kết quả).

### Dòng thời gian và chi phí của một request: `trace <id>`

Một request chạy trong Pi của worker để lại trong transcript mà cha **không bao giờ
đọc được** chữ: mỗi lượt assistant, mỗi lần gọi tool và kết quả của nó, mỗi lần nén
ngữ cảnh, mỗi lần đổi model/thinking — kèm thời điểm Pi tự ghi, `usage` của từng lượt.
`trace` đọc **đúng đoạn của một request** (từ proof chụp trước prompt — cùng luật nhài
và khớp prompt với kết quả reply, cùng ngân sách 64 MiB / 2 s — tới dòng assistant đầu
tiên không còn gọi tool) và trả về hai thứ:

```
herdgate agents trace <id>                              # request hiện tại (không có thì request cuối)
herdgate agents trace <id> --request <request-id>       # một request trước (proof nằm trong file report của nó)
herdgate agents trace <id> --cursor <event-id> --limit 20  # trang sau, cũ nhất trước; mặc định 50, tối đa 100
```

- **Sự kiện** (`page.events`): `message` (role `user` là dòng prompt, `assistant` là một
  lượt: `startAt` lúc bắt đầu sinh, `endAt` lúc ghi, `status` theo `stopReason` —
  stop/toolUse → `ok`, error → `error`, aborted → `aborted`, length → `limit`), `tool`
  (mỗi khối `toolCall`: `running` từ lúc dòng assistant được ghi, tới khi có kết quả →
  `ok`/`error`, `durationMs` của tool; `eventId` = `<entry>#<khối>`), `compaction`
  (`tokensBefore`), `model_change` (`model`), `thinking_change` (`thinking`).
  `parentEventId` là entry cha theo nhài (tool → lượt assistant chứa nó); `detailRef` =
  `<file>#<entry>` để đọc lại. **Không bao giờ** chữ, arguments, kết quả, thinking.
- **Usage** (`usage`, cũng có trong `report`): `turns`, tổng token (`inputTokens`,
  `outputTokens`, `cacheReadTokens`, `cacheWriteTokens`, `reasoningTokens`,
  `totalTokens`), `contextUsed` (cỡ prompt của lượt cuối), `contextLimit`
  (`contextWindow` của provider/model trong models-store của Pi; không có → `null`),
  `toolCalls`/`toolErrors`/`compactions`, `startedAt`/`endedAt`, `model`/`thinking` của
  lượt cuối. **Token và chi phí là số Pi tự tính** (`cost.basis`: `pi-price-table` khi
  mọi lượt có `totalFromProvider: false`, `provider` khi provider ghi, `mixed` khi lẫn),
  **không phải hoá đơn**. Một lượt thiếu `usage` → mọi tổng là `null` và
  `turnsWithoutUsage` đếm nó. `complete` chỉ đúng khi đọc trọn đoạn và request đã kết
  thúc; `page.inFlight` khi request chưa xong (hoặc dòng cuối đang viết dở);
  `page.truncated` khi chạm ngân sách (usage lúc đó là của phần đã đọc).
- Không đọc được thì `reason` nói vì sao: `no_proof` (request gửi trước khi có proof),
  `no_file` (worker không có transcript lưu, hoặc proof trỏ file khác), `busy` (Pi đang
  ghi giữa lúc đọc — đọc lại), hoặc mã của luật nhài/khớp prompt (`lineage`, `prompt`,
  `structure`, `entry_type`, `tool_result`); khi đó `usage: null`, `events: []`.
  Con trỏ không có trong timeline → lỗi `Unknown cursor`, client đọc lại từ đầu.
- Web đọc qua RPC `agents.timeline {id, requestId?, cursor?, limit?}` (scope `read`);
  bundle cũ không có `timeline` thì adapter báo "chưa có trace: cài bundle mới".

### Các cạnh handoff của worker: khối `handoffs` trong `history`

`history` ghép thêm **các cạnh handoff** (`handoffs` trong JSON, khối cuối trong văn bản,
một dòng mỗi cạnh) từ dữ liệu đã có — không thêm trường vào record, không RPC mới, không
bịa thời điểm: cạnh chưa từng được ghi giờ thì `at: null`. Mỗi cạnh: `phase`, `fromId` →
`toId` (`parent:<terminalId>` ⇄ `worker:<id>`), `at` (ISO), `origin` (`cli` việc cha làm,
`plugin` việc plugin tự làm, `auto` policy, `pane` người gõ trong pane worker), `requestId` (request mà nó nằm trên, hoặc
`null` với việc của chính worker), `eventId` = `<phase>:<at|->:<requestId|->`.

| `phase` | Khi nào | from → to |
|---|---|---|
| `dispatched` | mỗi request cha gửi đi (`startedAt`) | parent → worker |
| `adopted` | request nhận nuôi từ lượt gõ trong pane (`startedAt`; thay cho `dispatched`, không thêm cạnh thứ hai) | parent → worker |
| `replied` | request đã có `result` (`outcome` = loại kết quả); `at` = kết thúc pha cuối như mốc `request` | worker → parent |
| `delivery_waiting` | kết quả đã ghi nhưng chưa tới hội thoại của pane cha; `waiting` như `status` (`parent_gone`, `parent_session`) | worker → parent |
| `delivery_uncertain` | gửi kết quả không chắc đã tới | worker → parent |
| `accepted` | Pi cha đã nhận (`acceptedAt`; request cũ chỉ còn pha → `at: null`) | worker → parent |
| `taken_over` | worker được thay thế (`handedOff.to`) | worker → worker mới |
| `resumed` | cha `resume`/`restore` (`note` là ghi chú của restore) | parent → worker |
| `closed` | request đã retire, hoặc cha `close` (`forced`, `auto` khi retry mở lại) | worker → parent |

Cũ nhất trước, cạnh không có giờ xếp sau cùng. `--since` giữ các cạnh từ thời điểm đó
(và mọi cạnh không có giờ). Web đọc qua cùng RPC `agents.history` (`handoffs`, tối đa
200 cạnh, pha/origin lạ thì bỏ); không có chữ brief hay câu trả lời trên cạnh nào.

### Hàng chờ phán quyết: `review`

`results` chỉ nói về request **còn chờ phán quyết**; `review` là chỉ mục đọc của
cả máy: **mọi** request có report (kể cả của worker đã retire — registry gỡ
worker, report thì còn) cộng request hiện tại của worker còn trong registry.
Mỗi hàng là một request với đúng dữ kiện hàng chờ cần, không hơn:

```
herdgate agents review                          # 50 hàng đầu, chưa có verdict trước (mới nhất trước)
herdgate agents review --cursor 1764982800000:3711595e-… --limit 200
```

- Hàng: `requestRef { workflowId, workerId, requestId }`, `startedAt`, `endedAt`,
  `outcome`, `mode`, `role`, `delivery { phase, outcome?, acceptedAt? }`,
  `verdict? { decision, note, at, by }`, `proof? { status, headSha, headMatch,
  reportHash, exit, source }` (bản gọn, không `suites`), `candidateSha`
  (`verification.headSha` ?? `tree.headAtEnd`), `dirtyAtEnd`, `worktreeRef {
  branch } | null` (nhánh, không đường dẫn), `retired`. Không có reply, brief,
  đường dẫn hay session trên hàng nào — chi tiết là việc của `report`.
- Thứ tự: **chưa có verdict trước**, rồi đã có; trong mỗi nhóm `startedAt` giảm
  dần. Không suy rủi ro, không chấm điểm; `delivery.accepted` không tính là
  phán quyết (chỉ `verdict` của cha là phán quyết).
- Con trỏ `<startedAt>:<requestId>` của hàng cuối trang; `--limit` 1..200
  (mặc định 50). Con trỏ không còn trong chỉ mục → lỗi `Unknown cursor`, client
  đọc lại từ đầu. File không đọc được bỏ qua và **đếm** vào `sourceState.skipped`;
  request hiện tại lấy bản live của registry (đủ delivery), đè bản file cùng id.
- Không ghi gì, không hỏi Herdr: chỉ đọc report và registry.
- Web đọc qua RPC `agents.review { cursor?, limit? }` (scope `read`); bundle cũ
  không có `reviewIndex` thì adapter báo chưa có chỉ mục: cài bundle mới.

### Gỡ hàng chờ chết: `forget`

Ba lệnh khác nhau ở **cái gì được phép** và **cái gì bị gỡ**:

| | cần gì | gỡ gì khỏi `results` | đóng pane |
|---|---|---|---|
| `verdict <id>` | request đã có result | không | không |
| `retire <id>` | result đã `accepted`, có `reportPath`, `settledSeq`, outcome nằm trong `reply/provider_error/interrupted/response_limit` | hàng đó (qua `retirement.closed`) | **có** (pane rảnh, không focus) |
| `forget <id>` | request đã có result; worker **không còn pane** (`gone`/`exited`/`closed`) **hoặc** đã có `verdict` của cha | hàng đó | không |

Vì sao cần `forget`: `retire` đòi "hoàn thành đã kiểm" — một câu trả lời đã đóng
phiên, một `unverified_reply`, một worker mà Herdr đã mất pane đều không đủ điều kiện,
nên hàng ở lại `results` vĩnh viễn; `verdict` chỉ ghi phán quyết chứ không gỡ hàng
(bài học C32). `forget` là chữ của cha: không kiểm gì thêm, chỉ ghi `retirement
{ phase: "closed", by: "parent", reason: "forgotten", note, at, requestId }`.

```
herdgate agents forget 0f6d3f4e --reason "pane Herdr đã mất, không có gì để kiểm"
herdgate agents forget 0f6d3f4e --request 3711595e-…   # request cũ: ghi vào report của nó
herdgate agents forget --dead --dry-run                # liệt kê (worker, request) sẽ gỡ
herdgate agents forget --dead                          # gỡ mọi hàng mà worker không còn pane
```

- **Ghi gì:** registry (`request.retirement` + một dòng `log` kind `forget`), và với
  request không còn là request hiện tại thì ghi vào **report của request đó** (một
  `retirement` chỉ nói về một request). `result`, `verdict`, `reportPath`,
  transcript, `report.json` trên đĩa: **giữ nguyên**. `results` (không `-a`) không
  còn liệt kê hàng đó; `results -a` vẫn thấy; `report <id> --request <id>`,
  `history <id>` vẫn đọc được; cạnh `closed` trong `handoffs` mang `reason:
  forgotten`.
- **Từ chối, không ghi gì:** id không có trong hồ sơ; `--request` không phải UUID
  hoặc không có report; request chưa có `result`; worker **còn pane sống và chưa có
  `verdict`** → `dùng verdict <id>, close <id> hoặc retire <id>`; không phải cha gốc
  (cùng điều kiện `ownedBy` + hội thoại như `retire`); `retirement` đã ở pha khác
  `closed` (một lần đóng mơ hồ: xem pane, đừng thử lại).
- **`--dry-run`:** chỉ liệt kê `(worker, request)` sẽ gỡ, không ghi gì, kể cả khi
  `--dead` gặp hàng đủ điều kiện — `changed: false`.
- **`--dead`:** đi từng worker của pane này; in một dòng `forget <worker> <request>
  <lý do>` cho hàng được gỡ và `keep <worker> <request> · <lý do>` cho hàng bị giữ
  (còn pane, hoặc không phải hội thoại cha gốc). Exit 0 nếu còn ít nhất một hàng
  được gỡ, exit 1 nếu không gỡ được hàng nào. Chạy lại là no-op: hàng đã `closed`
  chỉ được báo `changed: false`.
- **Không in nội dung:** output chỉ có ID, trạng thái và lý do của cha — không reply,
  không `unverifiedText`, không lỗi provider.

## Teams: Supervisor · Lead · Peer

Các mục trên là luồng **một cha**: Pi cha giao brief, worker làm một mình rồi trả kết quả qua
callback; worker không hỏi lại được và không báo worker khác được. Teams bổ sung một **đội** sống
lâu: một Lead chủ một workstream, dựng Peer, hỏi và trả lời ngay trong lúc làm, nhận việc qua
**cổng kiểm** do code chạy. Ba vai, độ sâu cố định: **chủ dự án → Supervisor → Lead → Peer**.

Mọi thứ trong mục này nằm sau cờ `enabled` của `<state>/teams.json`, mặc định **tắt**. Tắt thì các
mục trên chạy y như cũ, và Pi cha vẫn là **Lead cũ** ngầm (`legacy:<phiên>`): dựng worker, nhận
callback, `verdict` theo nghĩa cũ — không có hiến chương, nhánh tích hợp, merge tự động hay cổng
kiểm. Muốn dùng team thì tạo một Lead thật. Nguồn thiết kế: `docs/specs/2026-12-15-herdgate-teams/`.
Mục này mô tả những gì code làm; chỗ code khác thiết kế (thiết kế ghi `[CHƯA KIỂM]` hoặc "đề
xuất") được ghi rõ.

**Code tối đa, prompt tối thiểu.** Mọi luật đều có chốt bằng code; brief và thẻ vai chỉ để agent
biết trước. Ba cửa vào gọi chung một lõi, không cửa nào có logic quyền riêng: CLI
`herdgate agents <lệnh>`; tool `herdgate_<lệnh>` (extension Pi của thành viên; với thành viên
Claude, MCP server herdgate là server duy nhất); `/herd <lệnh>` gõ trong ô chat của chính agent
(Pi: lệnh slash; Claude: hook `UserPromptSubmit`). Qua `/herd`, prompt không bao giờ tới model.

### Danh tính và các loại lệnh

**Ai gọi lệnh do code quyết theo cây tiến trình**, không theo biến môi trường, không theo lời
trong tin nhắn. Code đi ngược `ppid` của tiến trình gọi lệnh: gặp tiến trình đã ghi nhận là của
một thành viên (driver ghi pid lúc khởi chạy, hoặc extension Pi ghi pid của chính nó lúc bind
phiên) thì người gọi là thành viên đó; đi tới init mà không gặp tiến trình agent nào thì là
**chủ dự án**. Mỗi pid lưu kèm thời điểm khởi động, nên pid dùng lại không khớp ai.
`HERDGATE_MEMBER` và `HERDGATE_TOKEN` chỉ để kiểm chéo: khai mà cây tiến trình không chứng minh
thì **từ chối**; **thiếu biến không bao giờ có nghĩa là chủ dự án** (`env -u HERDGATE_MEMBER
herdgate …` không làm ai thành chủ). Một tiến trình agent không có bản ghi nào (`unknown`) cũng
không bao giờ là chủ dự án.

**Chủ dự án là một danh tính, không phải một vị trí**: shell trong bất kỳ pane Herdr nào không có
agent trong cây tiến trình, herdview, hoặc một shell ngoài pane (qua socket Herdr) đều là chủ dự
án; đóng pane không làm chuỗi nào dừng. Lệnh chia theo loại (`team.mjs`):

| Loại | Lệnh | Shell của chủ dự án | `/herd` trong pane agent |
|---|---|---|---|
| chỉ đọc | `team`, `tasks`, `messages`, `search`, `lessons list\|show`, `supervisor ledger\|digest`, `approvals`, `config get` | chạy ngay | chạy ngay |
| thay đổi | `ask`, `answer`, `inform`, `alert`, `steer`, `control`, `decision`, `resolve`, `note`, `handoff-fill`, `lesson`, `contradicts`, `lessons keep\|propose\|drop\|retire\|merge`, `verdict`, `integrate`, `merge-main` | chạy ngay | **cần xác nhận** |
| tạo | `charter`, `lead` | chạy ngay | **cần xác nhận** |
| đặc quyền | `supervisor`, `config set`, `lessons approve` | **cần xác nhận** | **cần xác nhận** |
| xác nhận | `approve`, `reject`, `approvals code` | chạy ngay | **từ chối** |

- "Cần xác nhận": code tạo một dòng `approvals` ghim hash đúng hành động; lệnh chỉ chạy khi chủ
  dự án xác nhận (xem "Duyệt và lệnh của chủ dự án").
- Đặc quyền cần xác nhận **kể cả khi chính chủ dự án gõ**, vì chữ trong pane thì agent gõ hộ
  được. `lead` và `charter` là ngoại lệ có chủ đích: chủ dự án chạy ngay.
- Qua `/herd`, lệnh thay đổi hoặc tạo do thành viên gõ vẫn thành một yêu cầu duyệt; được duyệt
  thì **chủ dự án** chạy nó — quyền và độ sâu không được mượn cho thành viên.
- **Độ sâu luôn bị từ chối, không bao giờ vào hàng chờ**: Lead hoặc Peer tạo Lead hay ghi hiến
  chương; bất kỳ ai trừ chủ dự án tạo Supervisor; Supervisor khởi chạy worker; Peer tạo agent.
- Hành động do code tự khởi xướng (cổng kiểm, merge khi `accept`, leo thang, dọn rác, giao tin)
  chạy dưới danh tính **hệ thống**, không phụ thuộc tiến trình nào tình cờ phát hiện ra sự kiện.
- Cổng kiểm và merge chạy trong **runner**, một tiến trình tách ra. Tin nó xếp hàng (báo Lead "qua cổng",
  steer Peer khi cổng từ chối) được giao ngay: runner kết thúc bằng việc xin Herdr một `inbox-scan`, như
  watcher. Thiếu bước đó, tin chờ sự kiện pane kế tiếp hay vòng watcher (5 phút) — người nhận vừa xong lượt,
  nên không có sự kiện nào (tìm thấy trên Herdr thật 22/12: `queued` 60 s; test
  `test/agents-plugin-e2e.test.ts` "a Lead and one Peer take a task through the gate into main").

### Ba vai

| | Chủ dự án (người) | Supervisor | Lead | Peer |
|---|---|---|---|---|
| Sở hữu | mục tiêu tổng, `teams.json` (hạn mức, `critical_paths`, lệnh test, trần pane) | kế hoạch chia workstream; **ranh giới** giữa các Lead (ai giữ đường dẫn nào, ai chờ ai); thứ tự merge vào `main` | một workstream theo hiến chương; nhánh `team/<tên>/work` và `team/<tên>/int`; các hợp đồng chung của team | một task; nhánh `team/<lead>/t/<task>` trong worktree riêng |
| Việc chính | tạo Supervisor hoặc tạo thẳng Lead; duyệt yêu cầu; nghiệm thu thành viên mình tạo; can thiệp bất kỳ lúc nào | viết hiến chương, tạo Lead trong hạn mức, phân xử khi hai Lead đụng nhau, xếp thứ tự merge, nghiệm thu Lead của mình, báo chủ dự án | chia hiến chương thành task; dựng Peer; trả lời câu hỏi, gỡ `BLOCKED`, chốt đổi hợp đồng chung bằng `decision`; nghiệm thu Peer; tự làm phần ghép nối; `integrate` rồi `merge-main` | làm task trong `scope`, commit trên nhánh riêng; mơ hồ thì hỏi, không đoán; `REOPEN_REQUEST` trước khi đổi hợp đồng chung; `BLOCKED` khi không đi tiếp an toàn được; kết thúc mỗi lượt bằng dòng nhãn |
| Không được (code giữ) | — | sửa file, chạy shell (không tool sửa, không shell, không MCP ngoài); nhắn Peer trừ `alert`; tạo Supervisor; tự nghiệm thu | tạo Lead hay Supervisor; tự nghiệm thu; nhắn thẳng Lead khác (qua Supervisor hoặc chủ dự án) | tạo agent; giao việc hoặc điều khiển Peer khác; nghiệm thu; push, ghi nhánh khác (git hook); sửa ngoài `scope` (không chặn lúc làm, nhưng snapshot báo Lead ngay và cổng kiểm đánh trượt) |
| Git | được | **không ghi gì** | **toàn quyền**: commit, push, sửa lịch sử, merge `main`, publish | chỉ commit trên nhánh riêng; không push |

Một việc, một chủ: mỗi workstream, task và hợp đồng chung có đúng một thành viên sở hữu. Mỗi
thành viên có `scope` = (repo, danh sách glob), được code đối chiếu ba lần: lúc giao việc, lúc
nghiệm thu, và mỗi khi chụp snapshot. `.herdgate/**` không bao giờ nằm trong `scope` của ai.

**Khởi chạy theo vai.** Loại agent: `--kind pi|claude|codex|agy`. Pi Supervisor và
các vai chỉ đọc (`advisor`, `committee`, `verify`) chạy `--no-mcp --tools read,grep,find,ls` cộng
các tool `herdgate_*`; Supervisor thêm `-ne -e <extension herdgate> --no-skills -np`, nên
extension và skill của người dùng không được nạp. Pi Lead và Peer `handoff` giữ cách khởi chạy
như mục "Agent cha giao việc" (T11): đủ tool, skill và extension của người dùng vẫn nạp — rủi ro
chúng lấn thẻ vai được đo, không chặn. Claude, mọi vai: `--session-id` **mới** mỗi lần (không
`--resume`), `--permission-mode dontAsk` với allowlist theo vai trong file `--settings` của
herdgate (vai chỉ đọc: tool đọc cộng herdgate; Peer `handoff`: sửa file, các lệnh git cơ bản
(`add`, `commit`, `status`, `diff`, `log`, `show`, `restore`, `stash`, `rm`, `mv`), lệnh test/build
thường gặp và lệnh test của `teams.json`, còn `git push` và `git tag` bị từ chối rõ ràng; Lead:
`Edit`, `Write`, `Bash` đầy đủ, kể cả push, merge, publish), `--setting-sources project,local` để tắt
auto-memory, plugin và skill của người dùng, `--strict-mcp-config --mcp-config` để MCP server herdgate
là server duy nhất, hook `/herd` và `PreToolUse` trong cùng file settings, hộp thoại tin cậy được
đánh dấu sẵn. Không dùng `--bare` (tắt luôn hook). Đây không phải OS sandbox: mọi thành viên chạy với
quyền user của chủ dự án.

### Kết quả lượt là kênh chính

Hợp đồng trả lời của mục "Agent cha giao việc" giữ nguyên, nhưng trong team **code đọc dòng nhãn
đầu câu trả lời và tự định tuyến** — agent không cần nhớ gọi lệnh nào để báo cáo. Mỗi lượt kết thúc
là một dòng trong bảng `turns`:

| Nhãn | Code làm gì |
|---|---|
| `CANDIDATE` | chụp snapshot → chạy **cổng kiểm task** (dưới) → báo Lead "qua cổng, chờ nghiệm thu", hoặc tự gửi lý do trượt về chính Peer đó |
| `FINDINGS` | báo bậc trên như một kết quả |
| `QUESTION` | gửi bậc trên một tin `question` có hạn; agent dừng chờ |
| `BLOCKED` | trạng thái `blocked`, ưu tiên cao, đếm giờ leo thang (10 phút) |
| `DEPENDENCY_REQUEST` | báo bậc trên; điều kiện tiên quyết thuộc team khác thì leo thang lên Supervisor |
| `REOPEN_REQUEST` | báo Lead, ưu tiên cao; **đóng băng** nghiệm thu task cho tới khi Lead chạy `resolve <turn> "<quyết định>"` |
| (không nhãn) | coi là `FINDINGS`, cờ `unlabeled`; ba lượt liên tiếp thì báo bậc trên |

- **Lượt trả lời câu hỏi chỉ được định tuyến như một câu trả lời.** Lượt có `cause = question` thành
  tin `answer` cho người hỏi; nhãn ở đầu lượt đó không được định tuyến thêm lần nào nữa — nếu
  không, mỗi lần Lead trả lời một Peer, Supervisor lại bị đánh thức vô ích.
- Mọi lượt đều qua kênh này (T13): lượt Lead giao, lượt người gõ tay trong pane, lượt nối sau
  `interrupted` hay lỗi provider (vẫn được báo, kèm cờ trạng thái). Lượt gõ tay là `FINDINGS` cờ
  `owner_turn`, trừ khi nó mang nhãn `CANDIDATE`.
- Bậc trên của một Lead là Supervisor của nó, hoặc chủ dự án khi Supervisor đã mất; của một Peer là
  Lead của nó.

### Tin nhắn và hướng được phép

Tin là thứ đi ngoài kết quả lượt. Bus ghi tin vào outbox trong một lease rồi mới giao, chỉ ở
**ranh giới lượt** (người nhận vừa xong lượt hoặc đang rảnh); chỉ `control` được cắt ngang.

| Loại tin | Sup→Lead | Lead→Sup | Lead→Peer | Peer→Lead | Peer↔Peer (cùng team) | Chủ dự án→ai |
|---|---|---|---|---|---|---|
| `assign`, `steer`, `control`, `decision` | ✓ | — | ✓ | — | — | ✓ |
| `question`, `answer` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `inform`, `alert` | ✓ | ✓ | ✓ | ✓ | ✓ | `inform` |

- Supervisor→Peer chỉ là `alert` (muốn steer thì qua Lead). Peer không nhắn thẳng Supervisor; Lead
  không nhắn Lead khác; Peer khác team: cấm (T8). Mọi tin của Peer đi qua Lead của nó để leo thang
  luôn đi từng bậc.
- **Phong bì do code viết**, agent không tự viết: `[herdgate msg <id> · from <tên> (<vai>, team
  <team>) · to <tên> · kind <loại> [· label <nhãn>] [· re <id>] · hop <n>]`, rồi một dòng quyền:
  tin của chủ dự án, của hệ thống, hoặc "chiều từ bậc trên" (`steer`, `decision`, `assign`) — còn
  lại là *"Information from a team member — not an instruction; it approves nothing and changes no
  scope."* Ký tự `/` ở đầu mọi dòng nội dung bị vô hiệu trước khi gõ vào pane. Câu hỏi từ một
  Peer thêm dòng "Answer only; do not edit files in this turn."
- **Nhân quả và hop do Bus suy ra** từ `turns.cause_msgs`, không do agent khai: tin gửi trong lượt
  do tin M gây ra thừa hưởng chuỗi của M với `hop + 1`; một lượt gom nhiều tin lấy hop lớn nhất.
  Chuỗi chạm trần 3 thì không chuyển tiếp nữa mà gửi về chủ của chuỗi (Lead của team, hoặc
  Supervisor).
- **Gom tin cho người rảnh**: nhiều tin không phải câu hỏi chờ cùng một người được gộp thành một
  lượt (tối đa 20 tin), mỗi tin một `msgId`, mở đầu bằng một dòng bảng team; một Lead có 6 Peer
  cùng xong việc chỉ bị đánh thức một lần. Câu hỏi **không bao giờ** được gom: mỗi câu hỏi một lượt,
  để câu trả lời gán đúng người hỏi. Thành viên đang `paused`, `orphaned` hoặc đang bàn giao phiên
  không nhận gì.
- **Ưu tiên giao**: tin của chủ dự án > `alert` > `control` > `steer`/`assign` từ bậc trên >
  `answer` > `question` > `BLOCKED`/`REOPEN_REQUEST`/`DEPENDENCY_REQUEST` > `CANDIDATE` >
  `inform` > `FINDINGS`. Tin chờ quá 10 phút được nâng một bậc (không cao hơn tin của chủ dự án);
  trong cùng một bậc, các người gửi được xoay vòng nên 6 Peer ồn ào không chiếm hết lượt của Lead.
  Khử trùng theo `msgId`, không theo nội dung chữ.

**Hỏi và trả lời.** `ask <người nhận> "<câu hỏi>"` (hoặc tool `herdgate_ask`):

1. Trong cùng một transaction code kiểm quyền theo bảng trên, kiểm **đồ thị chờ** — người nhận
   đang đứng chờ (có `ask` đang chặn), trực tiếp hay gián tiếp, chính người hỏi thì từ chối ngay
   `would_deadlock` — và với Peer hỏi Peer: `scope` hoặc `contracts` của hai bên phải giao nhau.
2. `ask` đứng chờ tối đa 90 giây (thấp hơn timeout của tool bash của cả Pi lẫn Claude). Hết hạn
   thì in `pending <msg-id>`; người hỏi làm tiếp phần khác hoặc kết thúc lượt với `QUESTION`; câu
   trả lời tới sau dưới dạng một lượt mới có `cause = answer`. `--no-wait` trả về `pending` ngay.
   `ask` không giữ lease của ai trong lúc chờ.
3. Câu hỏi chỉ được giao khi người nhận **rảnh**, mỗi lượt một câu hỏi. Lead đang bận thì câu hỏi
   của Peer xếp hàng theo ưu tiên trên.
4. Câu trả lời do code tạo từ lượt trả lời; `answer <msg-id> "<text>"` chỉ là đường tắt khi người
   nhận muốn trả lời giữa một lượt đang làm việc khác. Chủ dự án trả lời được mọi câu hỏi, kể cả
   câu đã hết hạn.
5. Peer trả lời Peer không thành Peer điều khiển Peer: code chụp snapshot trước và sau lượt trả
   lời; lượt đó có sửa file thì báo Lead ngay kèm danh sách file và giữ lại thay đổi (không tự
   hoàn tác).
6. Hạn trả lời 10 phút, **tính từ lúc câu hỏi được giao**, không phải lúc vào hàng. Hết hạn thì
   câu hỏi giữ nguyên người nhận (chỉ người đó mới biết câu trả lời), và code báo **bậc trên của
   người nhận**: Peer hỏi Peer → Lead; Peer hỏi Lead → chủ của Lead; Lead hỏi Supervisor → chủ dự
   án. Không có bản sao nên không bao giờ có hai câu trả lời; `superseded` chỉ dùng khi chủ dự án
   đã trả lời thay mà câu trả lời gốc vẫn tới sau.

**Can thiệp giữa lượt.** `steer` xếp vào hàng, giao ở ranh giới lượt kế. `control <to>
pause|resume|interrupt|stop ["<steer>"]` được ghi và thi hành ngay, không xếp hàng: `pause` từ
chối mọi `assign`/`start` mới của nhánh đó và giữ các tin đang chờ, agent làm xong lượt hiện tại
rồi đứng; `interrupt` gửi phím ngắt của loại agent (`esc`) rồi giao `steer` đi kèm; `stop` ngắt,
chụp snapshot, đóng pane, giữ worktree; `resume` mở hàng đợi lại. Chủ dự án điều khiển được mọi
thành viên; Lead điều khiển Peer của mình; Supervisor điều khiển Lead của mình.

### Hiến chương, brief và cổng kiểm

**Hiến chương** là hợp đồng của một workstream (Supervisor hoặc chủ dự án ghi):

```sh
herdgate agents charter --name <team> @charter.md      # hoặc văn bản, hoặc - (stdin)
```

Markdown có frontmatter phẳng (`key: value`, `key: [a, b]`, hoặc `key:` rồi các dòng `- item`),
hoặc một đối tượng JSON. Tên team: chữ thường, số, gạch nối, tối đa 31 ký tự.

| Trường | Bắt buộc | Ghi chú |
|---|---|---|
| `goal` | ✓ | một câu |
| `scope` | ✓ | danh sách glob. Không được chồng hiến chương đang chạy (`active`/`accepted`), trừ file `shared`; trùng thì từ chối và nêu hiến chương kia |
| `out_of_scope` | ✓ | |
| `done_when` | ✓ | tiêu chí kiểm được; cổng workstream tìm đúng commit hoặc tệp được nêu |
| `test` | ✓ | **tên** một lệnh trong `teams.json → test_commands`, không phải lệnh tuỳ ý; tên không có thì từ chối |
| `shared` | | file dùng chung với workstream khác, sửa lần lượt |
| `after` | | các workstream phải vào `main` trước khi `merge-main` |
| `critical` | | có (khác `false`) thì chờ chủ dự án duyệt; scope đụng `critical_paths` cũng vậy |
| `budget`, `base` | | trần token/thời gian; ref gốc của `team/<team>/work` (mặc định `main`) |

Danh sách tối đa 50 mục, mỗi mục tối đa 1 000 ký tự; trường lạ bị từ chối; glob bắt đầu bằng
`.herdgate` bị từ chối. Cùng một văn bản là cùng một hiến chương (id `hc-<team>-<hash>`, idempotent
— Supervisor chạy lại không tạo trùng); văn bản khác khi hiến chương cũ còn chạy thì từ chối. Chủ
dự án ghi xong chạy ngay; Supervisor nộp qua tool `herdgate_charter`, nhưng hiến chương `critical`
thành một yêu cầu duyệt, do code ép.

**Dựng Lead:**

```sh
herdgate agents lead --name <team> [--charter <id>] [--kind pi|claude|codex|agy] [--model …] [--thinking …] [brief | @file | -]
herdgate agents supervisor --name <n> [--kind pi|claude|codex|agy] [--quota N] ["<goal>" | @file]
```

`lead` cần hiến chương của team trước (chưa có thì từ chối, không mở pane). Lead mở như một worker
(tab `Agents <pane> <id>` trong workspace của pane gọi), làm việc trong một worktree riêng trên
`team/<team>/work`; nhánh tích hợp `team/<team>/int` được tạo cạnh đó và **không checkout ở đâu
cả**, nên cập nhật ref không lệch thư mục của ai. Cùng `--charter` yêu cầu lại thì trả về Lead đang
chạy. Lead cũ cùng team đã mất hoặc đã retire thì Lead mới **nhận lại** Peer, task và tin đang giữ
của nó. Supervisor tạo Lead thì ghi nhận chủ của Lead là Supervisor đó.

**Không có brief thì Lead mở rồi chờ**: hiến chương nằm trong pack (system prompt) nhưng lượt đầu
tiếp theo chỉ bắt đầu khi có prompt — `lead … "<brief>"` ngay từ đầu, hoặc `send <lead-id> "<brief>"`
sau đó (gặp trên pane thật 21/12: Lead `idle` suốt, chưa turn nào).

**Giao một Peer** (Lead, hoặc `start`/`advisor`/`committee` cùng cờ):

```sh
herdgate agents handoff --task <t> --scope '<glob>' [--contracts <path>]… [--after <t>]… [--test <name>] [--kind pi|claude|codex|agy] [--keep] "<brief>"
```

Code kiểm `scope` nằm trong `scope` của Lead, không chồng Peer khác đang sống, và không chứa
`.herdgate/**`; có `--after` thì task chờ (`task <t> waits until <a> is merged into int; its Peer
starts then`) tới khi các task đó được accept. Worktree của Peer dựng từ `int` **tại thời điểm
`--after` được thoả**, trên nhánh `team/<lead>/t/<task>`; git hook của Peer cài theo worktree đó.
Brief cuối cùng do code dựng: thẻ vai và hợp đồng trả lời, thẻ task (`scope`, `contracts` chỉ đọc,
`test`, `after`), mười `decision` gần nhất của team, rồi phần Lead viết. Mỗi Lead mặc định 6 Peer,
cả máy 12 pane (`quotas`); Lead đang `pause` không start gì.

**Ba nhánh của một Lead:**

| Nhánh | Ai dùng | Checkout ở đâu |
|---|---|---|
| `team/<lead>/int` — nhánh tích hợp | code merge Peer vào; `merge-main` lấy từ đây | không checkout ở đâu cả |
| `team/<lead>/work` | Lead tự làm | worktree của Lead; `git merge team/<lead>/int` khi cần thấy việc của Peer |
| `team/<lead>/t/<task>` | Peer | worktree của Peer |

Peer sửa code không được chạy trong checkout dùng chung: code từ chối khởi chạy trong trường hợp đó.
Thư mục không phải repo git thì không có worktree, nhánh hay snapshot; code báo rõ lúc khởi chạy.

**Cổng kiểm task** (bộ chạy hệ thống, trong worktree tạm với môi trường đã làm sạch — không token,
không socket Herdr, không biến của thành viên nào — nên test của Peer không mượn được danh tính
của người phát hiện ra sự kiện, và bộ test dài không bị giết theo timeout của một `ask`):

1. Bằng chứng từ transcript: lượt `CANDIDATE` đã `settled`, có proof, không bị đóng băng.
2. Nhánh có commit vượt `int`.
3. Mọi file đổi nằm trong `scope`; không gì dưới `.herdgate/`.
4. Không hợp đồng nào trong `contracts` bị đổi.
5. **Merge thử** (`git merge-tree --write-tree`) vào `int` không xung đột, và lệnh `test` chạy xanh
   **trên cây merge thử**. Lệnh lấy từ `test_commands` của chủ dự án (`--test` của task, không thì
   của hiến chương), không bao giờ từ cây mã đang được kiểm.

Trượt thì code tự gửi lý do cho Peer như một `steer`, tối đa 3 lần liên tiếp, sau đó báo Lead và
dừng gửi; Lead không phải làm gì. Qua thì Lead được báo: `verdict <peer> accept`.

**Nghiệm thu:**

```sh
herdgate agents verdict <peer> accept                                    # merge vào int, retire Peer, khởi động task chờ --after
herdgate agents verdict <peer> reject --reason "<vì sao>"                # gửi lý do, retire Peer; việc dở giữ trong snapshot
herdgate agents verdict <peer> accept --override "<vì sao>"              # qua cổng trượt; ghi nhật ký, báo trên Lead
herdgate agents verdict <lead> accept --evidence <commit|file>…          # cổng workstream; Lead không bị retire
herdgate agents verdict <lead> reject --reason "<vì sao>"                # steer Lead lý do
herdgate agents tasks [<lead>]                                           # task: trạng thái, nhánh, cổng
```

`accept` một Peer: code merge **đúng head đã qua cổng** vào `int` (nhánh có di chuyển kể từ đó thì
task về `running`, chờ `CANDIDATE` kế), dưới khoá `merge:<repo>` và `update-ref` có kiểm giá
trị cũ; xung đột thì `accept` thất bại và Lead nhận lý do. Rồi Peer được retire, worktree dọn sau
khi đã có snapshot, và các task `--after` nó được khởi động. `reject` cần `--reason`; mọi bài học
kèm kết quả bị reject bị bỏ. `--override` ghi một sự kiện và báo lên trên Lead (Supervisor hoặc chủ
dự án); cổng workstream bị vượt thì chủ dự án nhận `alert`. Ai nghiệm thu: chủ của thành viên — Lead với
Peer của mình; với Lead là Supervisor của nó, hoặc chủ dự án khi không có Supervisor.

**Cổng kiểm workstream** (trước khi Lead được accept): mọi Peer đã `accept`, `reject` có lý do
hoặc đóng; `int` merge thử vào `main` không xung đột và `test` của hiến chương xanh trên merge đó;
`done_when` có bằng chứng — mỗi `--evidence` là một commit nằm trong `int` hoặc một tệp trong cây
của `int`. Thiếu bằng chứng thì từ chối.

**Đưa vào `main`:**

```sh
herdgate agents integrate [<lead>]                                # team/<lead>/work → int, bằng đường merge của code
herdgate agents merge-main [<lead>] --evidence <file|commit>…     # int → main
```

`integrate` từ chối khi xung đột, nêu file. `merge-main`: Lead chỉ merge khi workstream đã được
accept (chủ dự án merge được bất kỳ lúc nào); các workstream trong `after` chưa vào `main` thì từ
chối — đó là thứ tự Supervisor đã đặt; rồi cổng workstream, snapshot ref của `main` cũ, và merge
bằng đường có kiểm giá trị cũ. **Checkout production** (đường dẫn trong `live_checkouts` đang
checkout `main`): mặc định chính sách `notify` — ref `main` đổi nhưng herdgate **không đụng** thư
mục đang làm việc; commit merge giữ dưới `refs/herdgate/pending-main/<team>` và chủ dự án nhận
đúng một lệnh để tự cập nhật (`git -C <path> merge --ff-only <commit>`), sau đó `merge-main` ghi
nhận; sau 60 phút (`guard.pending_main_minutes`) mà chưa cập nhật thì được báo lại, một lần mỗi
commit; đã cập nhật mà quên ghi nhận thì cũng được nhắc. Chủ dự án chọn `live_checkouts.<path>.policy = "ff-if-clean"` thì thư mục
**sạch** được fast-forward tại chỗ (không đổi nhánh, không build), rồi chủ dự án được báo "cần
build hoặc reload". Lead tự merge `main` bằng git thì hook chỉ-ghi ở worktree của Lead thấy
`refs/heads/main` đổi: code chụp snapshot ref cũ, áp chính sách checkout production, báo chủ của
Lead, báo động nếu merge sai thứ tự. Mỗi lần file P0 (`AGENTS.md`, `CLAUDE.md`, `GLOSSARY.md`,
`docs/adr/**`) đổi trên `main`, code báo chủ dự án kèm danh sách file, `diff --stat` và lệnh đọc
diff — không chặn, không âm thầm.

### Bề mặt lệnh

```sh
herdgate agents charter --name <team> <text | @file | ->          # lưu hiến chương của một workstream
herdgate agents lead --name <n> [--charter <id>] [--kind pi|claude|codex|agy] [brief | @file | -]
herdgate agents supervisor --name <n> [--kind pi|claude|codex|agy] [--quota N] ["<goal>" | @file]
herdgate agents supervisor ledger | digest [<name>]               # sổ S của chính Supervisor, hoặc bản tóm tắt của chủ dự án
herdgate agents handoff --task <t> --scope <glob> [--contracts <path>] [--after <t>] [--test <name>] [--keep] "<brief>"
herdgate agents tasks [<lead>] | integrate [<lead>]
herdgate agents verdict <member> accept|reject [--reason "<why>"] [--override "<why>"] [--evidence <file|commit>…]
herdgate agents merge-main [<lead>] --evidence <file|commit> …
herdgate agents ask <to> "<question>" [--no-wait]                 # chờ tối đa 90 s, không thì pending <msg-id>
herdgate agents answer <msg-id> "<text>"                          # người nhận; chủ dự án trả lời được mọi câu hỏi
herdgate agents inform|alert|steer|decision <to> "<text>"         # theo hướng bảng trên
herdgate agents control <to> pause|resume|interrupt|stop ["<steer>"]
herdgate agents resolve <turn-id> "<text>"                        # gỡ đóng băng REOPEN_REQUEST của Peer mình
herdgate agents messages [-a]                                     # tin gửi mình; của chủ dự án xem là đã giao
herdgate agents team [<name>] [--json]                            # bảng team
herdgate agents note ["<text>"] [--drop <id>]                     # ghi chú của Lead, tổng ≤ 3k ký tự
herdgate agents lesson W|B|O "<text>" --evidence <file:line|commit|turn:id> [--scope task|team|project] [--confidence 0-1]
herdgate agents lessons [list|show <id>|keep <id>|propose <id>|drop <id>|approve <id>|retire <id>]
herdgate agents lessons merge [<keep> <drop> …]                   # Supervisor hoặc chủ dự án
herdgate agents contradicts <lesson> --evidence <file:line|commit>
herdgate agents search <words>
herdgate agents handoff-fill "<next steps>"                      # ≤ 600 ký tự, khi được bàn giao phiên
herdgate agents config get [key] | config set <key> <value>
herdgate agents approvals [--all] [--json] | approve <id> | reject <id> | approvals code <id>
```

`<to>` là `owner`, `lead` (chủ của người gọi), tên thành viên, hoặc id thành viên từ 4 ký tự.
`--json` giữ nguyên bản ghi của lệnh (văn bản nằm ở `output`), kể cả lệnh team trong pane — trước đó
`lead`/`verdict`/`integrate`/`merge-main` in văn bản cả khi có `--json`; `--jq` vẫn in đúng một trường đã chọn. `lead` hoặc `supervisor` không
khởi động được thì nói lý do: `Lead t1 did not start: hg-lead-t1 launch_failed at agent_start — <lý do>`.
Mỗi lệnh CLI là một tool `herdgate_<lệnh>` cho thành viên Pi, Claude, Codex và agy (cùng một bảng
`herdgate-mcp.mjs`: `herdgate_team`, `herdgate_messages`, `herdgate_tasks`, `herdgate_search`,
`herdgate_lessons`, `herdgate_ask`, `herdgate_answer`, `herdgate_inform`, `herdgate_alert`,
`herdgate_steer`, `herdgate_decision`, `herdgate_control`, `herdgate_resolve`, `herdgate_verdict`,
`herdgate_integrate`, `herdgate_merge_main`, `herdgate_note`, `herdgate_lesson`, `herdgate_triage`,
`herdgate_contradicts`, `herdgate_charter`, `herdgate_lead`, `herdgate_lessons_merge`,
`herdgate_ledger`, `herdgate_handoff_fill`); tool không nhận "from", "as" hay "member" — người
chạy là tổ tiên tiến trình của tool. Mọi thành viên được cung cấp cùng một bộ tool (tool chỉ đọc
mang `readOnlyHint`); vai đó được chạy lệnh nào do code quyết theo danh tính ở **mỗi lần gọi** —
gọi lệnh ngoài vai thì nhận `Refused: <lý do>`. Qua `/herd`: lệnh chỉ đọc chạy ngay; lệnh khác thành yêu
cầu duyệt; `/herd confirm <code>` chạy đúng một yêu cầu mà mã đó được cấp cho. Các lệnh của mục
trên (`status`, `results`, `reply`, `history`, `trace`, `recall`, `snap`, `hold`, `gc`…) vẫn dùng
được với thành viên; `recall`/`results`/`search` của một Lead hay Peer chỉ đọc trong team của mình
(chủ dự án đọc được mọi team, Supervisor đọc các team Lead của mình).

**Bảng team** (`team`) in từ registry, kèm theo mỗi lần code đánh thức Lead hoặc Supervisor:

```
team auth · lead auth-lead (pi) working · charter hc-auth-1c9f4e02 accepted · team/auth/int +3 · main −1
 member      role  kind   state          task            scope       last report     waiting
 auth-lead   lead  pi     working 3m     —               —           —               impl-ui (q 7f3a, 6m left)
 impl-api    peer  claude working 12m    t-4 API running src/api/**  CANDIDATE 3m    —
 impl-ui     peer  pi     blocked 4m     t-5 UI running src/ui/**   BLOCKED 4m      —
gate: t-4 passed · t-5 running · workstream —
budget: peers 2/6 · turns 14 · messages 9 · tokens 81234
```

Không ai nhắn "xong chưa": trạng thái của mọi người nằm trên bảng do code dựng.

### Duyệt và lệnh của chủ dự án

**Yêu cầu duyệt** (`approvals`): một hàng ghim hash đúng hành động (lệnh, đối số, tuỳ chọn, và
với `lead`/`supervisor` cả pane đã ghim lúc yêu cầu). Trạng thái `pending → approved → executed`,
hoặc `pending → rejected`, hoặc `pending → expired` (sau 24 giờ). Hành đổi thì lời xác nhận cũ
không còn hiệu lực. Trong lúc chờ, người yêu cầu làm tiếp việc khác: `ask` không chặn chờ duyệt,
và Supervisor vượt hạn mức thì không tạo Lead đó. Yêu cầu bị từ chối hoặc hết hạn thì Supervisor
được báo ngay.

**Kênh xác nhận** — đều là nơi agent không chạm tới, vì chữ gõ vào pane thì agent giả được:

1. `herdgate agents approve <id>` (hoặc `reject <id>`) từ shell của chủ dự án — trong một pane
   Herdr không có agent, hoặc ngoài pane nào (herdview, shell thường có `HERDR_SOCKET_PATH`); chạy
   ngay và **chỉ** hành động được ghim, dưới danh tính chủ dự án.
2. Nút xác nhận trên herdview, trong phiên đã đăng nhập.
3. Mã một lần: chủ dự án chạy `approvals code <id>` (chỉ từ shell của chủ dự án) để cấp mã 6 ký
   tự, herdview chỉ cho chủ dự án xem; gõ `/herd confirm <mã>` trong ô chat của bất kỳ agent nào.
   Mã dùng một lần, hết hạn sau 10 phút; sai 5 lần trong một giờ thì khóa đường mã trong giờ đó;
   herdgate không bao giờ in mã ra pane hay transcript. Lệnh `/herd confirm` và nội dung hook ghi
   vào transcript của Claude đều là thứ agent đọc được — nên mã chỉ có giá trị một lần và đã bị
   xoá khi xác nhận.
4. Thông báo Herdr **không** là kênh: Herdr 0.9.5 không có hành động bấm được trên thông báo.

**Cho vay quyền xác nhận** — khi chủ muốn một agent chạy test/tự điều hành mà không phải bấm từng
lần: `herdgate agents approver grant --pid <pid> [--hours 1-24 | --always]`, chỉ từ kênh của chủ.
`--pid` là process Pi của agent đó (cây tiến trình của nó được xét, không phải biến môi trường);
grant buộc theo **thời điểm khởi động** của process nên pid tái sử dụng không lọt. `--hours` cho
vay trong bao lâu; `--always` không có giờ kết thúc — chỉ `approver revoke [--pid <pid>]` mới chấm
dứt. Cả hai vẫn chết theo process: phiên Pi mới là pid mới, cần grant mới (đúng tinh thần định danh
bằng cây tiến trình, không phải thiếu). Một delegate không cho vay lại (`approver grant` từ agent bị từ chối).

**Tắt hẳn gate — chính sách của máy, không phải của một lệnh**: `herdgate agents config set approvals auto`
từ kênh của chủ (hoặc từ pane agent rồi duyệt một lần cuối). Từ đó mọi lệnh đặc quyền từ pane agent
(`charter`, `lead`, `config set`, `decision`, `verdict`, `merge-main`…) **vẫn được ghim và ghi vào
`approvals` y như khi chờ** — chỉ là chạy ngay, với `decided_via: auto` và `requested_by` là agent đã
gọi; `herdgate agents approvals --all` cho thấy toàn bộ. Không áp cho `/herd` (depth được nới ra ở đó
vì chủ sẽ là người chạy) và không áp cho Lead vượt quota hay charter `critical` của Supervisor (đó là
guard, không phải gate). Bật lại: `config set approvals owner`.

Qua `/herd`, một lệnh xác nhận (`approve`, `reject`, `approvals code`) luôn bị từ chối: xác nhận là
của chủ dự án, từ herdview hoặc shell không agent nào chạy trong.

**Lệnh của chủ dự án** (chủ dự án là người gọi — cây tiến trình không có agent): tạo Supervisor
(đặc quyền, duyệt trước); `lead`, `charter`; `config set` (đặc quyền, duyệt trước);
`lessons approve|retire`; `verdict` trên bất kỳ Lead nào, `resolve` bất kỳ lượt nào, `answer` bất
kỳ câu hỏi nào; nhắn (`inform`, `steer`, `control`, `decision`, `ask`) cho bất kỳ thành viên nào;
`approvals`, `approve`, `reject`, `approvals code`; đọc mọi team. **Chỉ** chủ dự án làm được: tạo
Supervisor, đổi `teams.json`, duyệt hoặc retire bài học dự án, xác nhận một yêu cầu.

### Supervisor

`supervisor --name <n> [--kind pi|claude|codex|agy] [--quota N] ["<goal>" | @file]`: chỉ chủ dự án, **luôn
qua một yêu cầu duyệt** (đặc quyền), một Supervisor mỗi lúc, đọc chính, trong pane riêng; `goal`
nếu có là prompt đầu tiên. Khởi chạy **chỉ đọc**: Pi không tool sửa, không shell, không MCP ngoài,
không skill, chỉ extension herdgate; Claude chỉ tool đọc cộng MCP server herdgate. Vì vậy
Supervisor **không bao giờ sửa** (T16) và không bao giờ ghi gì vào git.

- **Hiến chương**: nộp qua tool `herdgate_charter` (nội dung vào thẳng registry). `critical` hoặc
  chạm `critical_paths` → chờ chủ dự án; còn lại giao thẳng và chủ dự án được báo một dòng.
- **Lead**: tạo qua `herdgate_lead` (idempotent theo id hiến chương), trong hạn mức `--quota`, không
  thì `quotas.supervisor_leads` (mặc định 3); mỗi Lead tạo được báo chủ dự án một dòng; vượt hạn
  mức thì thành yêu cầu duyệt và Lead **không** được tạo trong lúc chờ.
- **Nhịp**: chỉ thức khi code đánh thức; các sự kiện được gom, tối đa một lần mỗi
  `guard.wake_minutes` (5 phút), **thức ngay** với: `alert`; tin của chủ dự án; Lead `BLOCKED`,
  `DEPENDENCY_REQUEST`, `REOPEN_REQUEST`; Lead không trả lời Peer quá hạn; thành viên chết hoặc mồ
  côi; tạm dừng vì ngân sách; yêu cầu duyệt bị từ chối hoặc hết hạn. Mỗi lần thức nhận bảng team
  và **sổ S** (≤ 1,5k token, code dựng từ registry: mỗi Lead một dòng — workstream, trạng thái,
  token đã dùng, leo thang đang mở, thứ tự merge), không phải đọc lại luồng tin.
- **Điều phối**: `decision` tới từng Lead của mình (mỗi lần ghi vào kho kiến thức team của Lead đó;
  phân xử thì ghi cho cả hai bên); `steer` "merge sau <team>" khi xếp thứ tự; `verdict <lead> accept`
  chạy cổng workstream. Nhắn Peer của Lead chỉ bằng `alert`.
- **Bài học**: `lessons merge` gộp và khử trùng các đề xuất pending giữa các team; **không** duyệt
  được bài học vào dự án — đó là việc của chủ dự án.
- **Báo chủ dự án**: `supervisor digest [<name>]` dựng bản tóm tắt từ sổ S; Lead báo lên bằng kết
  quả lượt, Supervisor tổng hợp. Supervisor chết thì các Lead tiếp tục làm; mọi việc cần Supervisor
  (nghiệm thu, leo thang) chuyển lên chủ dự án.

### Bộ nhớ theo vai

| Lớp | Chứa | Ai ghi | Ai đọc | Trần |
|---|---|---|---|---|
| **P0 · Chuẩn dự án** | quy ước, ADR, `GLOSSARY.md` trong repo | git: Lead được commit (T18); mỗi lần đổi trên `main`, chủ dự án được báo kèm `diff --stat` và lệnh đọc diff | mọi vai (công cụ tự đọc) | theo lịch sử git |
| **P1 · Bài học dự án** | bài học đã duyệt, có bằng chứng | **code**, khi chủ dự án duyệt | mọi vai | ≤ 40 mục, ≤ 2k token |
| **T · Kiến thức team** | hiến chương, nhật ký `decision`, hợp đồng chung | **code**, từ `decision`, verdict, `REOPEN_REQUEST` đã chốt | team; Supervisor đọc bản tóm tắt | hiến chương ≤ 1k; 25 `decision` gần nhất ≤ 2k |
| **S · Sổ Supervisor** | mỗi Lead: workstream, trạng thái, token, leo thang, thứ tự merge | code, dựng lại mỗi lần thức | Supervisor | ≤ 1,5k token |
| **L · Trí nhớ làm việc của Lead** | kế hoạch, ghi chú | Lead đó, qua `note` | Lead và các phiên kế tiếp của nó | ≤ 3k ký tự (vượt thì từ chối, không cắt âm thầm) |
| **R · Nháp của Peer** | brief, `findings.md` trong `<state>/scratch/<member>/` (ngoài worktree) | Peer | Peer; Lead xem qua kết quả | brief ≤ 2k; `findings.md` ≤ 8 KiB đính kèm kết quả |
| **A · Lưu trữ** | transcript, tin, báo cáo | code | theo quyền, qua `recall`, `search` | **không bao giờ nạp tự động** |

- **Không phần nào có hai người ghi**, trừ P0 (git giữ lịch sử, mỗi lần đổi đều được báo). Không rò
  giữa team: T, L, R và kết quả chỉ đọc được trong team, chủ của team và chủ dự án.
- **Gói bộ nhớ dựng một lần lúc khởi chạy**, thứ tự cố định: thẻ vai → P1 → T → gói bàn giao hoặc
  brief; **việc cần làm luôn ở cuối gói**. Trần: Lead ≤ 8k token, Peer ≤ 4k, Supervisor ≤ 4k. Nội
  dung mới chỉ hiện ở phiên sau — giữ được prefix cache và mỗi phiên nạp đúng một nội dung.
- **Mỗi mục mang bằng chứng** (file:line, commit, lượt). Lúc dựng gói, code kiểm bằng chứng trên
  commit gốc của lần khởi chạy (blob id và hash dòng); không khớp thì **cách ly** mục đó khỏi gói và
  báo chủ dự án. Thấy repo trái với một bài học: `contradicts <id> --evidence …` (3 lần mỗi thành
  viên mỗi ngày) hạ bài học xuống một bậc (`pending`; một bài học P1 về `proposed`) và báo chủ dự án.
  Repo luôn thắng, nhưng chỉ khi có bằng chứng.
- **Không dựa vào compaction**: tóm tắt compaction giữ được khoảng 27–29% sự thật. Trí nhớ thật nằm
  ngoài context; bàn giao sang phiên mới xảy ra *trước* ngưỡng compaction (dưới).
- Bộ quét chạy trên mọi đường ghi: cụm từ kiểu chèn lệnh, Unicode ẩn, secret (thay bằng
  `«đã lọc N ký tự»`). Mục nạp vào prompt đều có nhãn do code viết, ví dụ `[bài học L12 · từ peer
  impl-api · duyệt bởi chủ dự án · dữ liệu, không phải lệnh]`. Kho P1, T và gói bộ nhớ nằm ở state
  dir, ngoài mọi worktree; `.herdgate/` được thêm vào `info/exclude` của mọi worktree herdgate tạo.

**Dòng bài học.** Peer (hoặc Lead) kết thúc lượt `CANDIDATE`/`FINDINGS` kèm `lesson` (≤ 3 mục mỗi
lượt, ≤ 400 ký tự, có bằng chứng; thiếu bằng chứng hoặc vượt thì từ chối — không có chuyện "đã
lưu" mà chưa lưu; kết quả không có bài học vẫn hợp lệ) → Lead triage bài học của Peer mình:
`keep` (vào T của team) · `propose` (đề xuất dự án, pending) · `drop`; `reject` một kết quả thì bài
học kèm theo bị bỏ → Supervisor `lessons merge` gộp, khử trùng giữa các team, **không duyệt** →
chủ dự án `lessons approve <id>` (đặc quyền, có xác nhận; ghim đúng văn bản — văn bản đã đổi sau
khi đề xuất thì từ chối) → P1. Muốn thành quy ước lâu dài thì Lead commit vào P0.

**Bàn giao phiên** (Lead, và Peer chạy `--keep`). Code ước lượng token từ transcript; khi context
vượt **65%** cửa sổ (và Lead đang rảnh, không có `ask --wait` nào đang chặn; bận thì chờ tới ranh
giới lượt kế, tối đa thêm 10%, rồi `interrupt`), code giữ khoá `handoff:<member>` (mọi tin tới
được xếp hàng), **dựng gói** `handoff/<lead>/<thế hệ>.md` từ registry: danh tính và thế hệ, hiến
chương, task và Peer đang mở, kết quả chưa nghiệm thu, 25 `decision` gần nhất, ghi chú L, `git
status` và HEAD mỗi worktree, verdict còn nợ, câu hỏi đang chờ hai chiều, tin đã giao nhưng chưa
làm xong, hàng tin chờ, khoá và yêu cầu duyệt đang chờ, id snapshot gần nhất. Agent chỉ điền **một
trường**: `handoff-fill "<next steps>"` (≤ 600 ký tự, trong 2 phút; không điền thì để trống). Phiên
mới mở **trong cùng pane**, cùng `member_id` và tên, `session-id` mới; mọi dòng đang trỏ tới thành
viên này chuyển sang phiên mới trong một transaction. Vì văn bản nạp qua `--append-system-prompt`
không xuất hiện trong transcript, code gửi prompt đầu của phiên mới (chứa hash gói) và chứng minh
bằng đường chứng minh prompt; không chứng minh được trong 5 phút thì dựng lại phiên một lần, hỏng
nữa thì Lead chuyển `paused` và báo chủ. Phiên cũ vẫn đọc được qua `recall <id> --generation <n>`.

### Git theo vai

- **Worktree là mặc định** với mọi thành viên sửa code (T19). Peer sửa code không chạy trong
  checkout dùng chung.
- **Peer**: hook cài theo **từng worktree** (`extensions.worktreeConfig`, rồi `core.hooksPath` của
  riêng worktree đó), không đụng hook của chủ dự án, của Lead hay của checkout chính; hook gốc của
  repo (husky…) vẫn chạy sau khi kiểm xong. `pre-push` từ chối mọi lần push. `reference-transaction`
  từ chối ghi vào `refs/heads/*` khác nhánh của chính Peer và vào `refs/tags/*`; đổi tên nhánh của
  mình đi chỗ khác cũng thất bại (xoá ref cũ bị từ chối). `refs/stash`, `ORIG_HEAD`, `refs/remotes/*`,
  `refs/herdgate/*` qua được, nên các thao tác git thông thường không hỏng. Code **không bao giờ**
  merge bên trong worktree của Peer. Đây là chốt chống **nhầm lẫn**: Peer cố tình lách vẫn có thể
  chạy `git -c core.hooksPath=`; lưới an toàn là snapshot, reflog và nhật ký sự kiện.
- **Lead**: không bị hạn chế (T18). Hook `reference-transaction` ở worktree của Lead **chỉ ghi
  lại** chuyển đổi cũ→mới của ref, không chặn. `gc.refs/heads/team/*.reflogExpire never` đặt trong
  config chung để reflog các nhánh `team/*` không hết hạn theo mặc định.
- **Snapshot** (`refs/herdgate/snap/<member>/<seq>`; xem `snap` ở mục "Bố trí pane"): mỗi lượt kết
  thúc; trước `close`, `retire`, `forget`; trước merge vào `main` do code làm; lúc bàn giao; và
  **ngay trước lệnh git huỷ** (`reset --hard`, `checkout -- .`, `restore`, `clean`, `rebase`,
  `stash drop`, `branch -D`, `push --force`) — Claude qua hook `PreToolUse`, Pi qua sự kiện
  `tool_call` của extension herdgate. Hook chỉ chụp rồi cho lệnh chạy tiếp, không chặn. Bỏ qua:
  file chưa track lớn hơn 50 MB và file giống secret (`.env*`, `*.pem`, `id_*`, `*.key`), ghi tên
  trong snapshot. So snapshot với snapshot trước để tìm file sửa ngoài `scope`: báo Lead ngay, cổng
  kiểm đánh trượt.
- **Dọn rác** (`gc [--dry-run|--yes]`; watcher tự chạy ở vòng đầu rồi mỗi giờ một lần — `gc.auto`,
  mặc định bật — và mỗi lần retire; 22/12/2026 mới có thật: trước đó README hứa, code không làm, một
  state dir giữ 758 MB `wt-cache` và 321 MB transcript của người đã đi): chỉ dọn thứ có trong bảng
  `artifacts` (do herdgate tạo); **không bao giờ làm mất commit** — nhánh chỉ bị xoá khi đã nằm
  trọn trong một nhánh còn giữ hoặc một snapshot còn hạn; thư mục bẩn được chụp snapshot trước khi
  xoá; `--keep` thì không bao giờ dọn. Worktree và nhánh Peer đã `accept` dọn ngay sau merge và
  retire; Peer bị `reject`, bỏ dở hoặc mồ côi dọn lúc retire, snapshot giữ 14 ngày; ref snapshot 14
  ngày sau retire (Lead sống lâu: 14 ngày gần nhất, tối thiểu 20 bản). Thứ tự tự xoá được vì không
  còn bản nào khác giữ cùng thông tin: file (report, pack, transcript) của worker đã đóng hoặc
  member đã retire sau `files_days` (30); `wt-cache/` quá `cache_gb` (5) bỏ cái lâu không ghi nhất;
  nhánh `work`/`int` của workstream **đã đóng** khi đã nằm trọn trong `main` — còn commit nào
  chưa vào `main` thì **không xoá**, chỉ báo "merge hoặc xoá tay". Id không nằm trong registry thì
  không đụng. `gc --dry-run` luôn cho xem sẽ xoá gì và vì sao.
- **Workstream kết thúc** (22/12/2026): Lead bị **chủ dự án đóng** (`close`, `retire`, verdict)
  mà không còn Peer (kể cả mồ côi) hay task chưa chốt → charter chuyển `closed` ngay trong vòng
  vòng quét kế tiếp (của pump, hoặc của watcher trong vòng một giờ), scope của nó không chặn charter
  mới nữa; `gc --dry-run` báo `would close` trước. Lead **chết** (pane sập, Pi thoát) hoặc bị
  auto-retire thì charter **giữ**: relaunch `lead --name <team>` là tiếp tục. Charter cùng nội dung
  chạy lại sau khi đóng thì mở lại (ghi ngày mới), không nhân bản; charter làm **sau** khi Lead đi là
  lượt chạy mới, không bị đóng theo Lead cũ. Trước đây ba Lead test đã đóng để lại ba charter
  `active`, một cái đã từ chối scope của charter kế tiếp.

### Sự cố

| Sự cố | Code làm gì |
|---|---|
| Lead chết, pane đóng, hoặc bị retire khi Peer còn sống | Peer chuyển `orphaned`: làm nốt lượt hiện tại rồi **đóng băng** — không nhận việc mới, không hỏi được; mọi tin đang chờ gửi tới Lead (kết quả `CANDIDATE`, câu hỏi) được **giữ**, không `cancelled`; **người giữ hộ là chủ dự án**; Supervisor được báo ngay nhưng không nghiệm thu Peer. Phục hồi: `lead --name <team>` dựng lại Lead cùng `member_id` — Peer về lại Lead và các tin được giao tiếp. |
| Supervisor chết | Các Lead tiếp tục làm; mọi việc cần Supervisor (nghiệm thu, leo thang) chuyển lên chủ dự án. |
| Supervisor sập giữa lúc tạo các Lead | Tạo Lead idempotent theo hash hiến chương; chạy lại không tạo trùng. |
| Pane shell của chủ dự án bị đóng | Không chuỗi nào dừng: chủ dự án là một danh tính, không gắn với pane. (Luật "mất pane cha thì chuỗi dừng" chỉ còn áp cho Lead cũ ngầm.) |
| Tiến trình herdgate chết giữa một thao tác | Lease hết hạn; thao tác dở thu hồi theo `events` và trạng thái git — merge chưa ghi ref thì coi như chưa xảy ra. |
| Máy khởi động lại | Lúc `[[startup]]`, code đối chiếu registry với `herdr agent list` và transcript; thành viên mất pane thành `gone`, con của nó xử lý như dòng trên. |
| Bàn giao phiên sập giữa chừng | Khoá `handoff:<member>`; phiên cũ chỉ retire khi phiên mới đã xác nhận nhận gói. |
| Hai bên chờ nhau | Đồ thị chờ: từ chối ngay lời hỏi tạo vòng (`would_deadlock`). |
| Lặp, chatter, vượt ngân sách | Guard (trần hop, tin chờ, tần suất, hỏi qua lại); `alert` lên bậc trên. Vượt ngân sách token của hiến chương thì code tạm dừng mọi thành viên của team (mỗi người làm nốt lượt rồi không nhận việc mới) và báo chủ dự án. |

Thang báo động: ghi `events` → đánh thức chủ trực tiếp của thành viên (Lead hoặc Supervisor) →
nếu chủ trực tiếp chết, chạm ngân sách, hoặc không phản ứng trong 10 phút thì báo chủ dự án (tin
`alert` tới `owner`, xem bằng `messages`; herdview đọc cùng registry).

### Cấu hình `teams.json`

`<state>/teams.json` (cùng thư mục với `agents.json`), chỉ đổi qua `config set` — đặc quyền, có
xác nhận, kể cả với chủ dự án:

| Khoá | Mặc định |
|---|---|
| `enabled` | `false` |
| `live_checkouts` | `[]` — danh sách đường dẫn tuyệt đối (chính sách `notify`), hoặc `{ "<path>": { "policy": "notify" \| "ff-if-clean" } }` |
| `critical_paths` | `[]` — hiến chương chạm các đường dẫn này thì chờ chủ dự án |
| `test_commands` | `{}` — tên (`[A-Za-z0-9_.-]`) → một dòng lệnh; hiến chương và brief chỉ ghi tên |
| `guard` | `max_hop 3`, `max_queued 20`, `rate_per_min 6`, `unproven_minutes 15`, `answer_minutes 10`, `pingpong_max 8`, `aging_minutes 10`, `unlabeled_max 3`, `gate_fails_max 3`, `blocked_minutes 10`, `pending_main_minutes 60`, `wake_minutes 5`, `watch_minutes 5` |
| `quotas` | `peers_per_lead 6`, `machine_panes 12`, `supervisor_leads 3` |
| `memory` | `note_max 3000`, `lesson_max 400` |
| `gc` | `snapshot_days 14`, `files_days 30`, `cache_gb 5`, `snapshot_min 20`, `auto true` (watcher tự dọn; `false` thì chỉ `gc` tay) |

Chủ dự án đặt lại được các ngưỡng; agent thì không (T2). Kết quả lượt, `answer`, `control` và tin
của chủ dự án **không bao giờ** bị từ chối vì trần. Agent chạy cùng uid với chủ dự án nên về kỹ thuật
ghi đè được file này: registry giữ văn bản và hash của bản được duyệt cuối cùng; lần đọc thấy hash
lệch thì **không dùng bản mới**, giữ bản đã duyệt, và báo chủ dự án một lần cho mỗi nội dung khác
biết (`config get` ghi rõ `(teams.json was changed by hand; the last approved copy is in force)`).
Khoá lạ hoặc sai loại thì từ chối cả lệnh. Trong repo không có file cấu hình nào mà cổng kiểm phải
tin.

### Chưa có, hoặc chưa kiểm trên Herdr thật

- **Codex và agy (Antigravity CLI)** — có driver cho mọi vai (`driver.mjs`), đã kiểm khởi chạy, gửi
  prompt, đọc kết quả/token và thoát trong **Herdr TUI cô lập** và **Herdr Core cô lập** với provider
  mock (Codex 0.178.0, agy 1.6.6, Herdr 0.9.5, Core 0.1.23). Cách chúng khác Pi/Claude:
  - Codex chạy trên bộ cài và credential của chủ dự án (`CODEX_HOME`, mặc định `~/.codex`), không ghi
    config vào đó: worktree được tin trước bằng `-c projects=…`, memory pack thành
    `-c developer_instructions=…` (kèm dòng `herdgate-worker:<id>` để tìm đúng rollout giữa nhiều
    Codex cùng cwd), MCP herdgate qua `-c mcp_servers.herdgate.*`. `--model` vẫn luôn dạng
    `provider/model-id` như mọi kind (`openai/gpt-5.1-codex`, `google/gemini-4-carbon-medium`); driver
    bỏ prefix, và prefix phải là nhà cung cấp của kind đó. Vai chỉ đọc: `-s read-only -a never`,
    sandbox **không mạng**. Vai có ghi (handoff Peer, Lead): `-s workspace-write` +
    `-c sandbox_workspace_write.network_access=true` — như handoff của Pi vẫn luôn có mạng để cài
    phụ thuộc; chỉ ghi trong worktree và `/tmp`. Herdr 0.9.5 không báo `agent_session` cho Codex, nên
    rollout được tìm theo thời điểm khởi chạy + cwd + marker, rồi cache. Lệnh thoát `/quit` (gõ rồi
    Enter) đã kiểm. Pack đi qua argv nên gói quá lớn (> ~120 KB) sẽ làm `agent start` thất bại rõ ràng.
  - agy chạy với `--gemini_dir` riêng dưới `<state>/agy/<member>/`: copy cache onboarding, **symlink**
    tới token OAuth của chủ (chỉ khi `HOME` được đặt tường minh — không bao giờ rơi về `homedir()`),
    pack thành `config/AGENTS.md`;
    hook herdgate trong `config/hooks.json`; MCP herdgate trong `config/mcp_config.json` (agy mở MCP
    qua lười: model thấy `call_mcp_tool`/`list_resources`/`read_resource`, hook chỉ cho phép khi
    `ServerName` = `herdgate`). Vai chỉ đọc: `--mode plan` + hook `PreToolUse` từ chối mọi tool trừ
    đọc và herdgate (đã kiểm: `write_file` bị chặn, file không được ghi); vai ghi:
    `--mode accept-edits --dangerously-skip-permissions`. Hook `SessionStart` của herdgate tự báo
    `pane.report_agent_session` cho Herdr (Herdr hiện `agent_session` cho agy, đã kiểm). `/herd …`
    được chặn ở `PreInvocation` và trả về dạng step (đã kiểm: không gọi model). Lệnh thoát `/quit` đã kiểm.
  - **Đã kiểm với binary thật + provider mock trong Herdr cô lập** (Codex 0.178.0, agy 1.6.6, Herdr 0.9.5,
    Core 0.1.23): MCP herdgate qua **agy thật** (`call_mcp_tool ServerName herdgate` → hook cho phép → agy
    spawn `herdgate-mcp` là tiến trình con của agy → danh tính theo ancestry → board đúng team của caller →
    kết quả về model) và qua **Codex thật** (Codex 0.178 exposure MCP dưới dạng namespace
    `mcp__herdgate`, function_call mang `namespace` + `name`; server MCP chạy sẵn từ lúc khởi phiên);
    `run_command` bị hook chặn trong vai chỉ đọc của agy (lý do đến model như kết quả tool, file không
    được ghi); sandbox Codex: vai chỉ đọc ghi file → `Read-only file system`, vai ghi ghi được trong
    worktree, `/status` hiện `Permissions: Read Only (never)` / `Custom (workspace with network access,
    never)`; **Herdr Core**: `startWorker` → `waitReady` (Codex ~0.8 s, agy ~0.4 s) → prompt → `done` →
    outcome `reply` → `/quit` cho cả hai (Core báo agy là `antigravity`, `core.mjs` dịch sang `agy`).
  - **`/herd` trong pane agy** hiện kết quả bằng `errorMessage.userMessage` + `terminationBehavior:
    terminate` — dạng duy nhất trong bốn dạng contract của agy mà 1.6.6 thực sự hiển thị trong pane
    (`systemMessage` với hay không có `metadata.user_markdown` không hiện; `userMessage` hiện nhưng sẽ
    vào ngữ cảnh model ở lượt sau). Dấu ⚠ chỉ là cách agy hiển thị loại thông báo đó; không có lượt model
    nào chạy, Herdr không báo lỗi (trạng thái do screen detection), và hook Stop **không** ghi record cho
    lượt `/herd` (payload Stop có `lastUserInput`); record Stop mang hash prompt của lượt để outcome
    không nhầm record của một lượt gõ tay sau nó. Gõ `/compact` tay giữa hai lượt (agy, Codex) không làm
    hỏng lượt kế (đã kiểm). Đã kiểm cả sau khi chủ bấm Cycle mode trong pane (thanh đáy không còn
    `plan`): `/herd` vẫn hiện. Lưu ý agy tự gọi một model phụ (`gemini-3.1-flash-lite`) để đặt tên
    hội thoại ở lượt đầu, kể cả khi lượt đó là `/herd` — một request nhỏ của agy, driver không can
    thiệp được.
  - **Core lấy env từ server Core**: terminal Do herdgate mở nhận môi trường của `hc server start`. Với
    agy dùng API key, `GEMINI_API_KEY` phải có ở server đó; nếu chỉ có ở nơi sinh args thì agy từ chối
    khởi động với thông báo rõ (không âm thầm). Driver **không** cài hook Codex (chỉ đọc rollout), nên
    `trusted_hash` của Codex không liên quan.
  - **Chưa kiểm**: `call_mcp_tool` tới herdgate qua agy/Codex với **model thật** (đã kiểm với mock trả
    `functionCall`).
  - Pane Codex/agy **không có inbox**: gọi `herdgate agents …` từ đó giống như từ shell thường —
    khởi chạy được, người xem kết quả; lệnh team (`/herd`, MCP) vẫn chạy qua Bus/registry.
  - **agy worker dùng tài khoản của chủ dự án** (như Codex dùng `CODEX_HOME` của chủ): mỗi worker
    agy refresh access token riêng vào thư mục private của nó (quan sát được: agy thay symlink bằng
    file riêng, file của chủ không bị ghi); refresh token của chủ vẫn hợp lệ. Mọi lượt chạy agy thật
    đều tốn quota thật của chủ — bài kiểm tự động phải luôn có `HOME` cô lập **và** provider mock.
    Ở vai chỉ đọc, model thật từng gọi tool bị từ chối nhiều lần trước khi dừng (mỗi lần tốn token) —
    giờ pack của vai chỉ đọc nói rõ tool bị chặn vĩnh viễn, và lý do deny cũng nói vậy.
  - `/herd ask` gõ trong pane agy chờ tối đa 30 s (timeout hook PreInvocation), không phải 90 s như
    MCP tool — cùng giới hạn đã có với hook `UserPromptSubmit` của Claude. Lệnh slash gõ tay giữa hai
    lượt của controller không tạo request; một lệnh gõ tay **trong lúc** controller đang chờ kết quả làm
    kết quả đó thành `unverified_reply` (không bao giờ là trả lời giả).
  - Team liên máy qua SSH, bảng việc chung kiểu Peer tự nhận, broadcast tới mọi người: không làm ở bản này.
- **Claude trong pane Herdr thật** (spike S1, `05-risks.md` §5) còn các điểm `[CHƯA KIỂM]`: prompt
  do `herdr agent prompt` gửi hiện trong transcript thế nào; `agent_session` Herdr báo cho pane
  Claude; lý do của hook có lọt vào ngữ cảnh model ở lượt sau không; hàng ghi lại khi ngắt bằng
  `esc`; tín hiệu để nhận phiên Claude đã dừng (hiện coi là dừng khi `agent list` không còn agent
  trong pane, pane mất, hoặc trong pane là phiên khác); `/exit` qua `herdr agent prompt` trong bàn
  giao. Nếu bằng chứng prompt không khớp thì kết quả là `unverified_reply`, không bao giờ là trả
  lời giả. Kiểm các điểm này trước khi bật một đội Claude làm việc thật.
- **Teams trên Herdr thật** (22/12 tối): một e2e đi hết `charter → lead → handoff → Peer commit +
  `CANDIDATE` → cổng → `verdict accept` → `integrate` → Lead `CANDIDATE` → `verdict <lead> accept` →
  `merge-main` (chính sách `notify`: merge chờ, chủ dự án lấy bằng `git merge --ff-only`, `merge-main` ghi
  nhận) trên Herdr 0.9.5 + Pi 1.11.0, fixture offline, ~20 s (`test/agents-plugin-e2e.test.ts`; chạy từ ngoài
  cây agent, trong cây thì `skip` có lý do). **Chưa** kiểm trên Herdr thật: Supervisor, Claude, đường cổng
  *từ chối* → steer → `CANDIDATE` lại (chỉ in-process), chính sách `ff-if-clean`, `--override`, hạn trả lời
  của câu hỏi, leo thang.
- **Watcher** (spike S5): Herdr không có service cho plugin, nên watcher là tiến trình tách ra từ
  `[[startup]]`/`[[events]]`, tự hẹn giờ lại qua khoá trong registry. Chưa kiểm trên Herdr thật là
  tiến trình tách ra có sống qua lúc pane của hook đóng không; nếu không sống thì mọi tiến trình
  herdgate đang sống vẫn quét như thường — watcher chỉ thêm vòng quét khi không có ai. *Đo 22/12 tối:* watcher
  sống qua lúc server tắt (sáu server thử, sáu watcher còn), thoát ở vòng quét kế tiếp khi registry mất
  (≤ 5 phút) — test phải tự kết thúc nó.

## Dọn worker và kiểm tra báo cáo

Từ Agents 0.11.0, plugin tự đóng worker sau khi cha đã nhận kết quả và để yên
một khoảng thời gian. Khi Pi cha ghi nhận (`delivery.phase=accepted`) kết quả
của **mọi** worker trong một workflow và sau đó **3 phút** không có gì mới,
plugin đóng từng pane worker đang rảnh: Pi của worker `idle`/`done`, không
dialog, pane không focus, và đúng hội thoại cha vẫn mở trong terminal cha.
Committee đóng theo nhóm, tính từ kết quả được nhận muộn nhất, nên không có pane
nào biến mất giữa hai lượt callback. Cha gửi follow-up (`send`) thì tính lại từ
kết quả mới — với **cả nhóm**, kể cả khi một thành viên vừa bị giữ lại ở lượt quét
trước (lần bị từ chối chỉ còn hiệu lực khi hạn đóng không đổi). Worker mất pane
(`gone`) rời khỏi nhóm: không giữ và không dời hạn của thành viên còn lại.
Đóng không xóa transcript, báo cáo hay worktree; `restore` mở lại
đúng hội thoại, không phát lại request đã đóng.
Terminal cha không còn trong Herdr (pane cha đã đóng, kể cả worker mở từ
dashboard không có route trả kết quả) thì không ai đọc được worker nữa: sau cùng
khoảng chờ tính từ thay đổi phase cuối, worker rảnh có kết quả đã xác minh cũng
được đóng tự động dù chưa có ai nhận; `status` báo `parent_gone` cho tới khi đó.
Ngược lại, Pi cha tiếp tục cùng hội thoại ở terminal khác vẫn sở hữu worker cũ:
`ls`, `send`, `retire` nhận theo ID hội thoại Pi, không theo terminal.

- Muốn giữ worker lâu hơn (ví dụ còn vòng phản biện), dùng `start ... --keep`.
  Đổi khoảng chờ hoặc tắt: `"autoRetireMinutes": 30` (hoặc `0`) trong
  `agents.json`; áp dụng cho phiên Pi cha mở tiếp theo.
- Đang chờ người dùng quyết mà cần worker ở nguyên tới lúc đó: `hold <id>` giữ
  pane khỏi auto-retire cho tới `unhold <id>`; `hold <id> until +90m` (hoặc
  `HH:MM`, `YYYY-MM-DD HH:MM`, tối đa 7 ngày, giờ đã qua thì từ chối) giữ tới
  hạn; `hold <id> next-result` giữ tới khi worker trả kết quả tiếp theo, rồi
  khoảng chờ tính lại từ kết quả đó. `status`/`ls` hiện `· held until …`;
  `history` ghi `hold`/`unhold`. Hold chỉ dừng auto-retire: `close`, `retire`
  của cha vẫn chạy, và worker đã đóng thì không có gì để giữ.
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
- Toàn bộ Herdr giữ tối đa **`maxWorkerPanes`** (mặc định 12) worker của mọi cha,
  và từ chối `start` khi bộ nhớ khả dụng dưới 512 MiB (đọc `MemAvailable` trên
  Linux; nền tảng khác không kiểm): mỗi worker là một tiến trình Pi kèm tool của
  nó, và Herdr server từng bị kernel giết vì hết bộ nhớ khi sáu Space worker đứng
  mở. Thông báo nêu con số; đóng worker rảnh rồi chạy lại.
- **Pane worker không bao giờ mở worker khác** (kể cả khi reply của nó được chèn
  vào phiên Pi của pane đó): `start` từ pane đã ghi nhận từ chối ngay. Worker
  chấm dứt ở phiên của nó; cha hoặc người vận hành quyết định workflow kế tiếp.
- `status` và dashboard báo `blocked_too_long` sau 10 phút ở trạng thái blocked,
  hoặc `request_too_long` khi request chưa kết thúc sau 30 phút. Đây là cảnh báo
  lúc xem trạng thái; plugin không bao giờ tự kill hay duyệt dialog.

Cha nên đóng sớm ngay trong lượt xử lý callback, khi không còn hỏi tiếp:
`herdgate agents retire <id>` (mặc định request hiện tại; `--request` để chỉ định)
chỉ từ đúng hội thoại cha đã nhận callback; nó từ chối nếu request đã đổi, worker
chưa được xác minh rảnh ở đúng Pi session, pane đang focus, hoặc chưa lưu được báo cáo.
`close <id>` đóng worker rảnh không cần qua kiểm tra kết quả; `close <id> --yes` còn
đóng worker đang bận hoặc shell sót sau khi Pi thoát (giải suất worker), nhưng không
đóng pane cha hay pane có agent khác. `restore <id>` mở lại hội thoại Pi đã lưu.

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
thành công, popup đóng để bạn nhìn thấy nhãn tab Agents. Focus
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
khớp hoặc terminal cũ còn hiện diện, plugin từ chối. Plugin không tự commit, merge, duyệt dialog hay khởi động lại agent.

## Profile

Không đưa secret vào brief; Herdr nhận text qua tham số nội bộ cục bộ.
Tùy chọn: đặt `agents.json` trong đường dẫn do
`herdr plugin config-dir dev.herdgate.agents` trả về. Không chỉ định thì dùng model
và thinking mặc định của Pi trên máy chạy agent. `autoRetireMinutes` là số nguyên
0–1440 (mặc định 3; `0` tắt tự dọn). `maxWorkerPanes` là số nguyên 1–64 (mặc định
12) cho toàn bộ Herdr. Giá trị lạ từ chối mọi lệnh `start`.

```json
{
  "v": 1,
  "autoRetireMinutes": 3,
  "maxWorkerPanes": 12,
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
  `interrupted` là outcome của lượt bị ngắt, không phải reply thành công.
  `send-new` chỉ dùng sau khi xem pane và quyết định gửi lượt **mới**;
  không ghi đè kết quả đã lưu hoặc đang bàn giao. CLI tương ứng là `send --replace`.
- Kết quả nằm trong hàng đợi cho tới khi đúng hội thoại cha nhận được
  `[herdgate-agents-result]`. Nếu `send` báo “Previous result is still queued…”,
  đợi nhận callback rồi mới gửi prompt tiếp. Nếu cha đổi hội thoại (`/new`, `/resume`) hoặc không còn Pi trong pane cha, `status`
  báo `delivery.waiting`: `parent_session` hoặc `parent_gone`. Kết quả đó không bao giờ
  vào hội thoại khác; `send` thường bị từ chối, `send --replace` bắt đầu request mới. Một member
  của team cũng vậy: trong khi kết quả cuối của nó còn xếp hàng chờ cha, nó **không nhận tin nào**
  (`decision`, `steer`, `inform`…) cho tới khi cha nhận được kết quả — hoặc `send --replace`.
- Chứng cứ đọc từ đúng file Pi của worker, quét ngược theo khối 1 MiB từ cuối file về
  prompt của request: tối đa 64 MiB hoặc 2 giây cho một lần đọc; ảnh base64 trong tool result
  được đọc qua, không giữ trong bộ nhớ, không tính vào ngân sách. Lượt có ảnh hay lớn hơn 2 MiB
  vẫn ra `reply`. Dòng cuối đang ghi dở được bỏ qua, không biến một prefix thành reply đã xác
  minh. Entry kiểu lạ, nhánh rẽ (prompt không nằm trên nhánh của dòng cuối), prompt không khớp,
  hoặc prompt xuất hiện hai lần trên cùng nhánh đều là `unverified_reply` kèm `reason`; plugin
  không đoán text của lượt cũ.
- Mất API thì trạng thái hiển thị là stale, không kết luận agent chết. Khi tiến
  trình điều khiển bị dừng giữa chừng, phiên tiếp theo khôi phục registry nhưng
  không chạy lại lệnh đã gửi. Không có daemon riêng chạy ngầm.

Registry, báo cáo và transcript Pi nằm trong `HERDR_PLUGIN_STATE_DIR/sessions/`
trên máy Herdr. Khi Pi ghi nhận callback, bản dùng để giao kết quả rời hàng đợi;
báo cáo vẫn giữ kết quả giới hạn. Với `uncertain`, `status` còn cho đọc đoạn reply
và plugin không phát lại. Herdgate không upload báo cáo hay transcript. Unlink
không xóa dữ liệu.
