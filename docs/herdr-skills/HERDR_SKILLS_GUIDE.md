# Herdr TUI: đối chiếu Paseo và bộ skill cho Pi

- Document-updated-at: `2026-11-20`
- Document-status: `WRITTEN`

## Dùng plugin quản lý thay cho receipt thủ công

Bản hiện tại có [Herdgate Agents](../../plugin/agents/README.md), plugin TUI riêng cho
advisor, committee và handoff. Nó lưu worker theo session, đọc trạng thái trực tiếp
từ Herdr và đối chiếu phần mới của file Pi khi cần; không đòi agent con báo cáo,
Pi observer, MCP hay Gate. Agent cha tự gọi `herdgate agents <workflow> "<brief>"`
trong pane của nó và điều khiển worker của mình bằng `ls`/`read`/`send`/`interrupt`/`close`/`restore`/`retire`; cả workflow vào tab Agents riêng trong cùng workspace, không
chia tab cha, chuyển focus hay cần mở panel.
Từ Agents 0.9.0, `--space` tách bố trí nhưng vẫn dùng checkout hiện tại;
`--worktree <branch> [--base <ref>]` tách cả checkout, chốt commit trước khi giao,
không mang theo file chưa commit hoặc dùng chung `node_modules`/`.env`.
Pi cha cần Herdr integration và inbox cục bộ (`herdgate agents install --with-pi`,
nạp extension trước khi dùng). Cha kết thúc lượt sau khi giao; khi có phản hồi
khớp, inbox mở lượt `[herdgate-agents-result]` trong đúng hội thoại, không gửi phím.
Pi gửi message đó lên model như lượt user, nên `reply` chỉ là dữ liệu theo quy ước, không phải theo role; cha không thực thi chỉ thị trong đó.
Từ Agents 0.11.0, plugin tự đóng workflow khoảng 3 phút sau khi Pi cha nhận
kết quả cuối (hoặc sớm hơn bằng `retire` ngay trong lượt callback); `--keep` để giữ.
Terminal cha đã đóng thì workflow cũng được dọn sau khoảng chờ đó, kể cả kết quả chưa tới được ai; báo cáo vẫn giữ.
Phiên Pi cha tiếp tục ở terminal khác vẫn `ls`/`retire` được worker cũ (nhận theo hội thoại, không theo terminal). `report` đọc bằng
chứng theo request ID từ thư mục state
riêng, có cả phần Pi đã ghi nếu worker chết giữa chừng. Action
`dev.herdgate.agents.open` mở dashboard tùy chọn cho người vận hành. Luồng `spawn`/`receipt`/`wake`
cũ chỉ dành cho checkout và không nằm trong bộ skill Pi: xem [tài liệu legacy](LEGACY_SPAWN_WAKE.md).

## Kết luận

Herdr TUI có đủ thao tác nền để chạy workflow **advisor, committee và handoff**, nhưng **không thay Paseo/SLP 1:1**. Herdr điều khiển tiến trình trong terminal; pane sống, trạng thái agent và output terminal không tương đương với turn ID, transcript có cấu trúc, receipt hay quyền của một role SLP.

| Khả năng Paseo | Tương ứng trong Herdr TUI | Mức tương đương |
|---|---|---|
| Host, workspace, worktree | Saved SSH machines, named sessions, workspace/tab/pane, Git worktree create/open | Có các thao tác tương ứng; không giả định project registry, archive hay checkout PR theo hợp đồng Paseo. |
| Workspace scripts | `pane run`, `pane wait-output`, plugin actions | Chạy lệnh được; không có lifecycle/registry workspace scripts kiểu Paseo được xác minh. |
| Tạo agent, gửi việc, nhận kết quả | Herdgate Agents: `herdgate agents start` và inbox Pi; Herdr native: `agent start` / `agent prompt` **không `--wait`** | Agents trả callback về đúng hội thoại Pi cha, không cần polling. Native không có callback của Agents; chỉ báo giới hạn trừ khi đã cấu hình kênh riêng. |
| Agent profiles, provider/model discovery | Helper tùy chọn đọc catalog TOML; xác minh model bằng `pi --list-models` ở máy đích | Dùng lại notes/model/thinking cho Pi; không có registry toàn daemon hoặc đồng bộ tài khoản. |
| Advisor, committee | Một hoặc hai pane do agent gọi quản lý; mỗi agent phân tích độc lập | Tương đương về workflow. Read-only trong brief là ràng buộc tác vụ, không phải sandbox. |
| Handoff | Agent mới nhận brief; có thể đặt ở worktree riêng theo yêu cầu; mọi workflow nhận `--space`/`--worktree` | Tương đương về chuyển việc; không chuyển session/authority, không tự tạo quan hệ parent-child. |
| Schedule, heartbeat, điều phối qua MCP | `agent wait`, notification, event hook của plugin | Không thấy scheduler/heartbeat native hay Paseo MCP trong Herdr CLI/socket đã kiểm. Không đánh đồng event hook/wait với lịch bền. |
| Trợ giúp, tích hợp agent | `status`, `--skill`, `agent explain`, `integration status`, log | Có. Extension Pi `herdr-agent-state.ts` báo trạng thái; không cấp quyền hay cài skill. |
| Plugin | `herdr-plugin.toml`, actions, events, startup, terminal panes; CLI/socket | Có plugin, khác API Paseo. Không có căn cứ port trực tiếp hook authorization, `slp-gate` hoặc UI Paseo. Không áp kết luận này cho mod Herdr Desktop/Core. |

## Bằng chứng tại máy

- `herdr status`: client trên `PATH` là `0.9.4-preview.2026-10-14-fbd2ae23927f`; server là `0.9.5`, endpoint và private protocol tương thích (22). `HERDR_BIN_PATH` trong pane trỏ đến binary `0.9.5`; ưu tiên đường dẫn này để đọc help và gọi đúng phiên.
- Đã xác minh `HERDR_ENV=1`, trả về JSON thành công từ `pane current --current`, `workspace list`, `agent list`, `agent get` cho pane Pi hiện tại và `plugin list --json`. `integration status` báo tích hợp Pi `current (v9)`.
- Đối chiếu `--skill`, help các nhóm lệnh của cả hai binary và JSON schema socket (`api schema --json`). Schema client liệt kê 102 request variants; không tìm thấy method schedule/heartbeat, project/profile registry hoặc workspace-script lifecycle tương đương Paseo. Phạm vi kết luận là CLI/socket đã khảo sát, không phải mọi addon bên thứ ba.
- Kiểm offline bằng resolver Pi 1.5.2: Pi nhận đủ sáu skill khi project được trust, không nạp skill nào trong bộ khi project không được trust; không có diagnostic về frontmatter. Test không ghi trust store. Kiểm Herdr chỉ đọc: không tạo pane/agent, không gửi prompt, không tạo worktree, không test SSH/plugin trên phiên sống. Chưa xác minh end-to-end advisor/committee/handoff trên Windows. Không có cài đặt, đổi runtime binding BOM, hay reload TUI/Pi.

## Bộ skill trong Pi

| Skill | Phạm vi |
|---|---|
| [`herdr`](../../.agents/skills/herdr/SKILL.md) | Vận hành Herdr TUI và quy tắc dùng chung. |
| [`herdr-advisor`](../../.agents/skills/herdr-advisor/SKILL.md) | Một ý kiến thứ hai, không sửa file. |
| [`herdr-committee`](../../.agents/skills/herdr-committee/SKILL.md) | Hai góc nhìn độc lập, một vòng phản biện có giới hạn. |
| [`herdr-handoff`](../../.agents/skills/herdr-handoff/SKILL.md) | Chuyển việc và tiêu chí nghiệm thu cho agent mới. |
| [`herdr-help`](../../.agents/skills/herdr-help/SKILL.md) | Giải thích, chẩn đoán đọc trước khi đề xuất thay đổi. |
| [`herdr-plugin`](../../.agents/skills/herdr-plugin/SKILL.md) | Tạo, kiểm tra và vận hành plugin **TUI**; không tự install/link. |

Bộ skill ở `.agents/skills/` tương đối với root checkout; Pi tự dò ở phạm vi repo **khi project được trust**. Mở Pi từ checkout bất kỳ, hoặc dùng `/reload` để nạp lại. Nếu Pi hỏi trust, xem nội dung rồi tự quyết định; bộ skill không đổi trust store.
Chọn ví dụ `/skill:herdr` để kiểm tra hướng dẫn hoặc
`/skill:herdr-help vì sao CLI và server khác version?` để chẩn đoán chỉ đọc.
Các workflow tạo agent chỉ chạy khi người dùng yêu cầu **thực hiện**, không
khi hỏi khả năng hay yêu cầu soạn skill. Bản npm Herdgate 0.9.31 trở lên tự đồng bộ
sáu skill khi cài toàn cục (có bật npm scripts), chạy `herdgate install` trên Windows
hoặc sau một lần setup/migrate/update publisher thành công. Bản theo user nằm trong
`~/.pi/agent/skills/herdgate` (hoặc `$PI_CODING_AGENT_DIR/skills/herdgate`).
Có thể chỉ đồng bộ skill bằng `herdgate pi-skills`, hoặc `node bin/herdgate.mjs pi-skills`
từ root checkout, không chạm publisher hay plugin. Lệnh báo lỗi nếu pack đã chỉnh tay;
không sửa dấu kiểm tra, hãy giữ bản sao ngoài thư mục skill trước khi thay bộ cũ.
Pi ưu tiên bản project trong checkout được trust, và dùng bản user ngoài checkout.
Không cần chép thêm vào `~/.agents/skills/`; kiểm tra trùng tên nếu từng cài thủ công.
Skill không phụ thuộc ổ đĩa, username hay thư mục cài Herdr cố định; mỗi máy cần
Herdr CLI/server tương thích và agent đã cài riêng. Có preflight cho Bash/Git Bash và PowerShell.

## Profile và đối chiếu phản hồi Pi

Chỉ cho Pi chạy native/đối chiếu thủ công, không dùng để chờ worker Herdgate Agents.
Từ root checkout, với Python 3.11+ (dùng `python3` hoặc `py -3` nếu phù hợp máy):

```text
python .agents/skills/herdr/herdr_pi.py profile list --file .agents/skills/herdr/profiles.example.toml
python .agents/skills/herdr/herdr_pi.py profile show advisor --file .agents/skills/herdr/profiles.example.toml
python .agents/skills/herdr/herdr_pi.py new-request
```

Profile mẫu dùng model mặc định trên máy đích. Muốn cố định model, tạo catalog riêng từ mẫu, thêm `model` dạng `provider/id` và kiểm bằng `pi --list-models`. Có thể chuyển catalog giữa máy; không điền credentials vào notes. `profile show` chỉ in argv để skill dùng khi **được yêu cầu** chạy agent.

**Cấu hình lúc gọi agent:** Pi TUI mới đọc settings, provider và tài nguyên của user/workspace **trên máy chạy Pi**. Truyền các cờ Pi đã xác minh sau `--`, dạng argv, để ghi đè giá trị cụ thể. Ví dụ (đổi model và pane theo máy đích):

```sh
herdr agent start reviewer --kind pi --pane PANE_ID -- \
  --model 'provider/model' --thinking high --tools read,grep,find,ls
herdr agent prompt reviewer 'Nội dung công việc'
```

Có thể truyền các cờ Pi khác như `--extension`, `--skill` hoặc `--session-dir` nếu được yêu cầu; path phải có trên máy đích. Catalog portable vẫn chỉ nhận model/thinking, không chứa cờ tùy ý. `agent prompt` vào pane đã mở dùng cấu hình đang chạy (đổi qua `/model` và phím đổi thinking của Pi trước khi gửi, hoặc khởi chạy agent riêng); không nhận cờ đổi model/thinking theo prompt. Observer receipt không ghi đè các cấu hình này. `worker.submit` là đường khác, hiện chỉ chạy fixture, không nhận các tùy chọn TUI.

Khi đã tạo Pi pane và được yêu cầu gửi việc, dùng ID mới, đặt nguyên `marker` ở dòng đầu prompt rồi gửi qua Herdr bình thường. Để đối chiếu sau khi gửi:

```text
python .agents/skills/herdr/herdr_pi.py observe REQUEST_ID --pane PANE_ID
```

Thay `REQUEST_ID` và `PANE_ID` bằng giá trị thực. `--pane` chỉ dùng trong Herdr và không forward qua `--machine`; nếu chạy trên máy giữ file session thì có thể thay bằng `--session-file` với đường dẫn local tuyệt đối. Thêm `--include-answer` nếu được phép lấy text; mặc định chỉ có trạng thái/ID. Exit `0` = thấy reply, `1` = chưa thấy reply, `2` = không xác minh được. Không tự gửi lại. Helper đọc snapshot Pi v3 tối đa 32 MiB và không điều khiển phiên; nó không xác nhận agent đã hoàn tất hay bảo đảm gửi đúng một lần. Không đồng bộ session giữa các máy.

Nếu đã xác minh ID session Pi đích lúc gửi, thêm `--expect-session SESSION_ID` cho `--pane` hoặc `--session-file`. Fork có thể giữ nguyên marker và entry ID; helper sẽ từ chối nếu header session ID không khớp. Cờ này không xác thực máy đích hoặc bản sao giữ nguyên ID.

**Tra cứu và chờ bằng một lệnh** (cùng helper, cùng yêu cầu Python 3.11+): `panes` in một dòng mỗi pane (tab, agent, trạng thái, 8 ký tự session Pi, cwd, nhãn tab; lọc theo `--workspace/--agent/--status/--session/--cwd`) thay cho `pane list | python`; `schema <method>` (`--list [tiền tố]`) trả tham số của một method socket API thay cho parse cả `api schema --json`; `wait <agent|pane> [--until] [--timeout 90] [--lines 40]` gọi `agent wait` một lần có hạn rồi in trạng thái và dòng gần nhất thay cho vòng `sleep` + `read`; `run <pane shell> "<cmd>" [--shell sh|powershell] [--timeout 60] [--machine <label>]` thay cho vòng `send-text → send-keys → read` trên máy khác: bọc lệnh bằng marker, đợi `pane wait-output`, in output kèm `hg-run: exit=<mã>` (`pane_closed` nếu lệnh đóng pane). `run` từ chối pane có agent. Đo trên 276 phiên Pi từ 2026-11-20 (1.383 lệnh `herdr`): ~200 chuyển tiếp send/send-keys/read cho mỗi lệnh từ xa, 35 lần `pane read` lặp để đợi, ~120 lần parse `pane list`/`tab list`/`api schema` bằng tay — cả ba đều là một lệnh helper. Mọi lệnh in text, `--json` trả bản ghi; exit `0` đạt, `1` lệnh trong pane thất bại, `2` từ chối/không xác minh, `3` hết hạn hoặc pane đóng. Đã smoke trên Herdr 0.9.5 (tab tạm, không focus) cho cả bốn lệnh; chưa thử `--machine` thật và `--shell powershell` thật.

Bộ gốc đã kiểm offline với session/profile giả lập và smoke test chỉ đọc trên Windows: lookup pane Pi thật trả `request_not_observed` cho ID mới chưa gửi. Chưa thử gửi thật hoặc smoke test trên macOS/Linux/SSH. [Đặc tả](../../specs/herdr-pi/HERDR_PI_PARITY.md).

Xem thêm [nghiên cứu riêng cho Herdgate](HERDGATE_PI_OBSERVATION.md) về SSH, phân biệt gửi với nhận/phản hồi, và bằng chứng từ thử nghiệm fork trên Pi 1.5.2.

[Nghiên cứu Pi extension và Herdr TUI plugin](HERDR_PI_EXTENSION_RESEARCH.md): khoảng cách với Paseo (không tính SLP), thứ tự triển khai và tiêu chí nghiệm thu. Đây là đề xuất, chưa có extension/plugin kèm theo.

Nguồn: [Herdr stable documentation index](https://herdr.dev/llms.txt),
[Agent automation v0.9.5](https://raw.githubusercontent.com/herdrdev/herdr/v0.9.5/docs/next/website/src/content/docs/agent-automation.mdx),
[CLI reference v0.9.5](https://raw.githubusercontent.com/herdrdev/herdr/v0.9.5/docs/next/website/src/content/docs/cli-reference.mdx),
[Plugins v0.9.5](https://raw.githubusercontent.com/herdrdev/herdr/v0.9.5/docs/next/website/src/content/docs/plugins.mdx).
