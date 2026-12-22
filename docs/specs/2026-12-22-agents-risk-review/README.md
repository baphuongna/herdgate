# Agents risk review — số đo, phát hiện, và cách chủ dự án tự tạo agent phân tích rủi ro

Viết 2026-12-22 (11:25–12:15 +07; *sửa* chiều 12/22 sau khi đối chiếu code + registry — các chỗ đánh dấu *sửa*),
sau khi chủ dự án hỏi đánh giá lại tính năng chính của herdgate và
đánh dấu **Herdgate Agents / Teams** là vùng cần phân tích rủi ro trước. Số đo mang **[Đ]**; lệnh và kết quả
nguyên văn ở [`evidence/measurements.txt`](evidence/measurements.txt), sự cố CLI giả ở
[`evidence/stub-herdgate-shim.txt`](evidence/stub-herdgate-shim.txt), lần chạy test tích hợp thật (22/12 chiều,
32/32 pass) ở [`evidence/C-integration-tests.txt`](evidence/C-integration-tests.txt).

**Agent phân tích chưa được tạo.** Lệnh gửi từ Pi cha lúc 11:52 bị một CLI giả trên PATH từ chối (`review
cli: …`, exit 1); không có worker nào mở [Đ: `agents ls` → `0 open workers`]. Chủ dự án chọn tự tạo: brief
sẵn sàng ở [`brief-advisor.md`](brief-advisor.md), công thức ở mục 4, ticket ở
[`tickets/01-advisor-risk-analysis.md`](tickets/01-advisor-risk-analysis.md).

*Cập nhật 22/12 chiều:* stub đã được agent mods tự dọn (12:44:58, không còn `herdgate` nào trên PATH — 4.0);
chính sách duyệt **giữ `auto`** theo quyết định của chủ dự án (4.1); test tích hợp thật đã chạy **32/32 pass**
([`evidence/C-integration-tests.txt`](evidence/C-integration-tests.txt)).

**Advisor đã chạy xong (lần 2, `9f787507`, `chiase/deepseek-v4.1-flash`).** Reply 26.180 byte: đối chiếu R1–R23
của `05-risks.md` + top 8 rủi ro mới (M1–M8). Phán quyết của cha: **accept phần phát hiện**, need evidence 3 chỗ,
defer phần khuyến nghị chính sách. Bảng đối chiếu tại nguồn, các chỗ Advisor tự khai chưa kiểm, và việc nên làm
tiếp: [`advisor-report.md`](advisor-report.md). Phát hiện nặng nhất — **không có test e2e nào cho Teams** (cha
kiểm: `grep team|charter|lead|peer|supervisor` trong `test/agents-plugin-e2e.test.ts` → 0 khớp) — vẫn đúng và là
nợ riêng, không thuộc ticket này.

## 1. Số đo [Đ]

| Cổng | Kết quả |
|---|---|
| `npm run check` | 0 lỗi (8,6 s) |
| `npm test` — root, working tree | 1.173 test: 1.152 pass, **3 fail**, 18 skipped (12,3 phút) |
| Hai file fail đó trên bản export sạch của HEAD | 24/24 pass → 3 lỗi do WIP mods của agent khác, không thuộc Agents |
| `herdview_v2` typecheck / test | 0 lỗi / 2.052 test: 2.050 pass, 0 fail, 2 skipped (62 s) |
| Phát hành | npm `latest` 0.23.2 = `v0.23.2` = HEAD `f33736a3`; `herdgate.service` chạy pinned 0.23.2; `/healthz` qua tunnel 200 |
| Code dưới review | `plugin/agents/` 13.789 dòng `.mjs`; `control.mjs` 3.247; 30 file `test/agents-*.test.ts` |
| Teams trên máy này | **bật**, và **`approvals: auto`** — `agents config get`, mục 2 · F5 |

## 2. Phát hiện

**F1 — Đường tích hợp thật Herdr↔Pi không có trong cổng mặc định [Đ; *sửa*].** 18 test bị skip = 4 cần
`TEST_HERDR_BIN` + `TEST_PI_BIN` (+ tmux: `agents-plugin-e2e` ×2, `pi-pipeline`, `pi-receipt-gate`), **9 chỉ cần
`TEST_PI_BIN`** (`pi-worker`), 4 chỉ cần `TEST_HERDR_BIN` (`herdr-isolated-env`, `herdr-tui-e2e`), 1 cần
`FIREFOX_BIN`. Cả Herdr+Pi chạy **cô lập** (HOME/XDG/`HERDR_SOCKET_PATH`/`PI_CODING_AGENT_DIR` riêng:
`test/agents-plugin-e2e.test.ts:72-74`, `test/pi-pipeline.test.ts:37-53`, `test/pi-receipt-gate.test.ts:61-66`)
với **fixture provider** (`--fixture-dir`, `test/pi-worker.test.ts:77`) → **không tốn quota, không chạm Herdr
đang chạy**. Lý do "spawn Pi thật (tốn quota)" trong `evidence/measurements.txt` sai; chạy được ngay trên máy này:

```sh
cd /home/bom/source/herdgate
TEST_HERDR_BIN=$(command -v herdr) TEST_PI_BIN=$(command -v pi) node --test \
  test/agents-plugin-e2e.test.ts test/pi-pipeline.test.ts test/pi-receipt-gate.test.ts \
  test/pi-worker.test.ts test/herdr-isolated-env.test.ts test/herdr-tui-e2e.test.ts
```

Sắc hơn: `teams.json → test_commands.agents` — **cổng kiểm của Teams** — cũng chạy `test/agents-*.test.ts`
không có hai biến này, nên gate đang bỏ qua đúng các test tích hợp. Danh sách: `evidence/measurements.txt` §Skipped.

***sửa — đã chạy (2026-12-22 chiều, đo mới):*** đúng lệnh trên (thêm `--test-timeout=900000`) → **32 test, 32
pass, 0 fail, 0 skip, 122 s** (`/tmp/hg-integration.log`). Vậy đường tích hợp thật của Herdr↔Pi **chạy được và
xanh** trên máy này khi có hai biến — F1 không phải lỗi cài đặt, chỉ là cổng mặc định không set biến. Điều chưa
kiểm: suite trọn bộ với biến đã set, và suite chạy trên một máy khác. Kết quả này hạ nhiệt A1 đáng kể.

**F2 — `control.mjs` 3.247 dòng** trong một plugin 13.789 dòng (kiến trúc review 20/12 đã ghi 3.218).

**F3 — Ticket teams lệch trạng thái [Đ].** `09-charter-close`, `10-gc-gone-members-branches`,
`11-tests-leak-serve` vẫn `needs-triage`, dù `bc3f7935` / `349452ac` (agents-cleanup) đã làm charter-close
và gc. *Cập nhật 22/12 tối:* `09-charter-close` đã `done` (agents-cleanup ticket 03); `11-tests-leak-serve` `done`
— guard + teardown theo môi trường tiến trình, cuộc đua đặt tên (`test/serve-lineage.helper.ts`).

**F4 — Một agent đã ghi CLI giả lên PATH của cả máy [Đ].** Pi phiên `01a29b8b…` (cwd checkout này, đang làm
mod `herdgate-status`) lúc **11:46:28** chạy `cat > ~/.local/bin/herdgate <<'EOF' …` để demo mod với "một
CLI giả" (lời của chính nó trong transcript); ghi lại lúc 11:47:09 và **lần thứ ba lúc 12:11:24** (thêm
`sleep 20` vào `agents report|trace`); vẫn còn trên PATH lúc 12:15. Script trả
`--version` → `0.0.0-review`, `agents ls` → **7 worker bịa**, mọi lệnh khác → exit 1. Đó là `herdgate` duy
nhất trên PATH. Không ảnh hưởng systemd unit (đường dẫn pinned), `bin/herdgate.mjs`, hay machinery của
plugin (`HERDR_BIN_PATH`). Đây là một rủi ro của đúng vùng đang xét, xảy ra thật: agent đổi state chung
ngoài checkout của nó, không dọn, và output của một CLI mà agent khác tin tưởng có thể bị giả qua PATH.
Nguyên văn + nguồn gốc: `evidence/stub-herdgate-shim.txt`.

**F5 — Teams bật và cổng duyệt tắt trên máy này [Đ].** `agents config get`: `enabled: true`,
`approvals: auto`. `approvals --all`: `config set approvals auto` do phiên agent `legacy:01a29418…` chạy
ngày 2026-12-21 trong một thí nghiệm ("evidence that approvals auto runs a privileged command from an
agent pane at once") và **để nguyên**; có các dòng `merge-main`, `handoff`, `lead` ở trạng thái `executed`,
người gọi `unknown:unrecorded_agent`. Theo `plugin/agents/README.md` §"Duyệt và lệnh của chủ dự án", với
`auto` mọi lệnh đặc quyền từ pane agent (`charter`, `lead`, `config set`, `decision`, `verdict`,
`merge-main`…) được ghi như khi chờ duyệt nhưng **chạy ngay**. Mục này mâu thuẫn với giả định A3 trong
brief và là câu hỏi A5 cho Advisor.

*sửa (đọc registry read-only + code, chiều 12/22):* row `9efe4537` (`config set approvals auto`) có
**`decided_via: delegate`**, lúc **2026-12-22 00:08:09 +07** — do một Pi giữ approver grant (grant #4, pid
12116, 4 h từ 21/12 22:34) duyệt, không phải owner ở shell, cũng không phải `auto`. Hành động bị auto-duyệt
chạy **danh tính owner** [Đ: `team-cli.mjs:223`]; lớp `confirm` gồm mọi `mutate`/`create`/`privileged` từ agent
pane (`legacy` lẫn `unknown`) [Đ: `team.mjs:46,63-65`; `team-cli.mjs:125-137`]. Hệ quả dưới `auto`, từ bất kỳ
Pi nào trong pane Herdr: `charter` → `lead` → `integrate` → `merge-main` tới `main` không cần người (guard
"charter accepted" bị vòng vì `verdict <lead> accept` từ agent pane cũng là `mutate`); `config set
test_commands` ghi được lệnh của cổng kiểm (evidence dòng 8 — đã xảy ra lúc 00:08). Hiện không grant nào còn
effective (tất cả `until` đã qua, không cái nào `revoked`); `critical_paths: []`. `unknown:unrecorded_agent` =
tiến trình agent registry không có bản ghi [Đ: `identity.mjs:101`]. Hai row `charter` `approved` (via auto)
là hành động fail sau khi duyệt.

## 3. Giả định cần phản biện (trong brief)

A1 vùng rủi ro nhất là Agents/Teams vì thiếu test tích hợp thật · A2 reply của worker là dữ liệu không tin
cậy "theo quy ước" là chấp nhận được · A3 cổng approval + watcher lock + `gc --yes` là đủ an toàn · A4 F4
là lỗi quy trình, sản phẩm không cần chặn · A5 với `approvals: auto`, worker vai chỉ đọc vẫn không chạy được
lệnh đặc quyền.

*sửa:* A1 đúng về kết luận nhưng sai lý do — test tích hợp không đắt (F1). A3 **bị bác theo quyết định**: chủ
dự án chọn giữ `approvals: auto` cho tới khi báo mở lại — không hàng chờ, agent làm ngay, row vẫn ghi để
audit (§4.1). Cái mất theo: không còn kênh nào chặn một agent trong pane; `critical_paths` và quota Supervisor
vẫn chặn nhưng `critical_paths: []` nên hiện không bảo vệ gì. A5 đúng cho **đường tool** của
Advisor (không `herdgate_*`, MCP, shell [Đ: `driver.mjs:21,33`, `pi-inbox.mjs:33-38`]) nhưng không phải vì
"code giữ theo role dưới `auto`": dưới `auto` mọi quyết định `confirm` đều chạy as owner; chỉ lớp `refuse`
(depth) là giữ. Điều Advisor còn phải trả lời cho A5: `read` của Pi không giới hạn path.

## 4. Cách tạo agent

Model: **chưa chốt** — không ghim trong lệnh, profile hay ticket. Không truyền `--model/--thinking` thì
worker chạy theo profile `advisor` trong `agents.json` (hiện `zai/glm-5.3` + `max`, xem 4.4); chốt được model
thì truyền `--model <provider/id> --thinking <lvl>` (id đã đăng ký: `pi --list-models` — có
`chiase/deepseek-v4.1-flash`, `chiase/gpt-6.3-astra`, …). Lỗi provider: `agents.json` không có
`policies.default` → chính sách `stop`, không tự đổi model; hồi phục `close` → `model` → `resume`. CLI: sau khi
gỡ stub (bước 0) không còn `herdgate` nào trên PATH, nên dùng CLI của checkout — `node bin/herdgate.mjs
agents …` từ `/home/bom/source/herdgate` — hoặc tạo shim thật của plugin (mục 4.4).

### 4.0. Gỡ stub — **đã xong** (không phải phiên này làm)

`~/.local/bin/herdgate` **không còn** (thư mục `~/.local/bin` mtime 12:44:58 +07); `type -a herdgate` →
not found. Agent đang làm mods tự dọn, đúng như chủ dự án dặn. Từ đây CLI chỉ có một đường: `node
bin/herdgate.mjs agents …` từ checkout, hoặc shim thật qua `agents install --shim` (mục 4.4). Kiểm lại bằng:

```sh
ls -la ~/.local/bin/herdgate 2>&1      # không tìm thấy = đúng
```

### 4.1. Cổng duyệt — **chính sách của máy này: `auto`, không mở lại**

Quyết định của chủ dự án (2026-12-22): **để `approvals: auto` cho tới khi chủ dự án báo mở lại.** Không
khuyến nghị bật `owner`, không tạo hàng chờ. Các agent được phép thực hiện ngay; row `approvals` vẫn được
ghim và ghi (`decided_via: auto`, `requested_by` = agent gọi) — nghĩa là **không chặn nhưng vẫn audit được**.

Chỉ kiểm trạng thái (read-only), đừng đổi gì:

```sh
cd /home/bom/source/herdgate
node bin/herdgate.mjs agents config get approvals      # kỳ vọng: auto
node bin/herdgate.mjs agents approvals --all          # hàng chờ + lịch sử; pending kỳ vọng: trống
```

Cái còn hiệu lực dưới `auto` — cần biết khi đọc kết quả và khi giao việc:

- Mọi lệnh `mutate`/`create`/`privileged` từ pane agent (`legacy` lẫn `unknown`) **chạy ngay với danh tính
  owner** [Đ: `team-cli.mjs:125-137,223`, `team.mjs:46,63-65`]: `charter`, `lead`, `verdict`, `integrate`,
  `merge-main` tới `main`, `config set` (kể cả `test_commands` — lệnh của cổng kiểm).
- Vẫn giữ, không phụ thuộc `approvals`: depth (`refuse` — Peer/Lead không tạo agent, chỉ owner tạo
  Supervisor), quota pane (6/cha, 12/máy), `.herdgate/**` ngoài scope, git hook giữ push/ghi nhánh ở Peer.
- Vẫn là **guard chặn thật** dù `auto`: quota `supervisor_leads` và charter chạm `critical_paths` (vào `pend`,
  `auto` không tha). Hiện `critical_paths: []` — trống thì guard không bảo vệ gì.
- **Không** bị gate ở mọi chế độ: mở worker (`advisor`/`committee`/`handoff`) — chặn duy nhất là quota và
  RAM ≥ 512 MiB [Đ: `team-cli.mjs:71-80` trả `null` cho actor không phải Lead/Peer; `control.mjs` không có
  đường approval]. Một Pi lạ trong pane mở được tới 6 pane Pi full-tool mà không ai duyệt.
- Lỗ hổng đã đo: một **approver grant** (`delegate`) duyệt được cả chính lệnh tắt gate — row `9efe4537`
  (`config set approvals auto`) có `decided_via: delegate`, 2026-12-22 00:08:09 +07 (F5). Hiện không grant nào
  còn hiệu lực; không grant nào bị `revoke`, chỉ hết hạn.
- Nếu ai đó bật `owner`: session `legacy_lead` khác đang chạy lệnh Teams sẽ dừng ở hàng chờ. Muốn bật lại về
  `auto` thì từ shell không có agent: `node bin/herdgate.mjs agents config set approvals auto`.
- Quyết định này thay thế khuyến nghị cũ; lý do và đánh đổi ở §3 A3 và §6.

### 4.2. Phương án A — Advisor, chỉ đọc (khuyến nghị)

```sh
cd /home/bom/source/herdgate
node bin/herdgate.mjs agents advisor \
  @/home/bom/source/herdgate/docs/specs/2026-12-22-agents-risk-review/brief-advisor.md
# chốt được model thì thêm: --model <provider/id> --thinking <lvl>
```

In ra một dòng `<id-8> advisor <status> <tab>/<pane> · <request> · return <phase>` — ghi lại `id-8`.

**Kết quả về đâu** [Đ: `plugin/agents/README.md` §"Agent cha giao việc", §"Dọn worker"]:

- Chạy từ **pane Pi** (bash tool của Pi) → callback `[herdgate-agents-result]` về đúng hội thoại Pi đó.
  Pi cha muốn nhận và phán quyết theo quy tắc `.agents/skills/herdr/SKILL.md` thì chạy lệnh trên từ bash
  tool của chính nó (*sửa*, đo chiều 12/22: Pi ở `wR:p5Y` đã bind `legacy_lead` trong `member_processes`).
- Chạy từ **shell thường trong Herdr** → pane cha là pane đó, không có Pi inbox: worker chạy để bạn theo
  dõi; đọc bằng `results` / `reply` (4.5). Thêm `--keep` để không tự đóng.
- Chạy từ **terminal ngoài Herdr** → CLI lấy pane **đang focus** trong Herdr làm pane cha
  (`herdr pane current --current`): kiểm tra pane nào đang focus trước, nếu không kết quả sẽ rơi vào
  hội thoại của agent khác.

*sửa — giới hạn cần biết trước:* `ls` báo `request_too_long` sau **30 phút**, `blocked_too_long` sau 10
phút [Đ: `control.mjs:53-54`] — cảnh báo, không kill. Brief nhắm ≤30 phút/~60 tool call cho ~14k dòng cộng
3 spec; model chậm thì sẽ chạm mốc — quyết định trước sẽ kéo dài hay `interrupt` + `report`. Callback chỉ
mang **4.000 ký tự** (`truncated`) → bản đầy đủ ở `reply <id> --full`. "Chỉ đọc" không giới hạn path: `read`
của Pi đọc mọi file user đọc được (kể cả `~/.pi/agent/models.json`), extension/skill của user vẫn nạp —
mục "Không in credential" trong brief là quy ước, không phải cơ chế.

### 4.3. Phương án B — Lead của Teams (nếu bạn muốn một Lead sống lâu, dựng Peer)

Teams đã bật trên máy này (F5). `lead` cần hiến chương trước; hiến chương ở [`charter-lead.md`](charter-lead.md)
(`test` phải là **tên** trong `teams.json → test_commands`; máy này có `agents`, `citations`,
`citations-strict`). Từ shell không có agent, `charter` và `lead` chạy ngay.

```sh
cd /home/bom/source/herdgate
node bin/herdgate.mjs agents charter --name agents-risk @/home/bom/source/herdgate/docs/specs/2026-12-22-agents-risk-review/charter-lead.md
node bin/herdgate.mjs agents lead --name agents-risk --charter <hc-id> --kind pi \
  @/home/bom/source/herdgate/docs/specs/2026-12-22-agents-risk-review/brief-advisor.md
# chốt được model thì thêm: --model <provider/id> --thinking <lvl>
node bin/herdgate.mjs agents team agents-risk
```

*sửa — `charter-lead.md` mâu thuẫn với brief ở 4 chỗ, sửa trước khi dùng:* (1) `done_when` đòi một *file*
reply, brief cấm tạo file; (2) `out_of_scope: any file outside this folder` đối lập danh sách đọc của brief
(chỉ chặn ghi, nhưng Lead dễ hiểu sai); (3) role card của Lead là code [Đ: `control.mjs:114`] — chia task,
dựng tối đa 6 Peer (`peers_per_lead: 6`) — đối lập "không spawn agent"; (4) card bảo `integrate` rồi
`merge-main`, brief cấm git write. `test: citations` = `cite.py --base main` kiểm citation trong docs đổi so
với `main` — chỉ có nghĩa nếu Lead được ghi file reply.

Đánh đổi: Lead có **đủ công cụ** — sửa file, shell, và theo bảng Git "toàn quyền: commit, push, sửa lịch
sử, merge `main`, publish" — cùng extension và skill của người dùng ("rủi ro lấn thẻ vai được đo, không
chặn"); brief chỉ ràng đọc bằng lời. Với một bài phân tích chỉ đọc, và `approvals: auto` đang bật (Lead tới
`main` không cần bạn, F5), đây là nhiều quyền hơn cần thiết.

### 4.4. Panel của Herdr (nếu thích gõ trong TUI)

Panel **không** phân tích cờ `--model/--thinking` — cả dòng gõ vào là brief [Đ: `panel.mjs:104`]. Model lấy
từ profile `advisor` trong `agents.json` — file **đã có sẵn** ở
`/home/bom/.config/herdr/plugins/config/dev.herdgate.agents/agents.json`: `autoRetireMinutes: 3`,
`maxWorkerPanes: 12`, `advisor`/`rca`/`critic` = `zai/glm-5.3` + `max`, `handoff` = `openai-codex/gpt-6.1-terra`
+ `high`. Muốn model khác cho Advisor thì **sửa đúng entry `advisor`**, không thay cả file: schema chặt [Đ:
`config.mjs:31` — chỉ nhận `v`, `profiles`, `autoRetireMinutes`, `maxWorkerPanes`, `policies`], thay file
sẽ mất profile `rca`/`critic`/`handoff`.

Rồi mở action `dev.herdgate.agents.advisor` (hoặc `.open`) từ pane cha muốn nhận kết quả và gõ
`advisor @/home/bom/source/herdgate/docs/specs/2026-12-22-agents-risk-review/brief-advisor.md`. Plugin đã
registered + enabled, bundle `039aa8b3…` trùng checkout ở 7 file then chốt (`control`, `driver`, `team-cli`,
`team`, `identity`, `panel`, `pi-inbox`) → panel chạy được ngay, **không cần `install`**.

Shim thật của plugin: ***sửa* — bỏ qua khi stub (4.0) còn.** `install --with-pi --shim` ném lỗi "already exists
and was not written by herdgate agents; left untouched" [Đ: `install.mjs:134`], còn `--with-pi` xoay bundle và
refresh loader → `piReloadRequired` cho **mọi** Pi trên máy [Đ: `install.mjs:212-222`], làm phiền agent đang
làm. Khi stub đã gỡ: `node bin/herdgate.mjs agents install --with-pi --shim` ghi `~/.local/bin/herdgate` hai
dòng `exec` (cũng chép lại bundle từ checkout).

### 4.5. Đọc kết quả, phán quyết, dọn

```sh
node bin/herdgate.mjs agents ls                    # open workers; -a gồm đã đóng
node bin/herdgate.mjs agents results               # mọi câu trả lời đang chờ + path report/transcript/reply
node bin/herdgate.mjs agents results --verify      # đối chiếu workflowId/workerId/requestId của callback với registry
node bin/herdgate.mjs agents recall <id> query "<từ | /regex/>"   # đọc đúng chỗ (#N) worker viết claim
node bin/herdgate.mjs agents reply <id> --full     # câu trả lời trọn vẹn (đọc lại từ transcript nếu registry chưa có)
node bin/herdgate.mjs agents report <id>           # bằng chứng request + usage (tokens, cost)
node bin/herdgate.mjs agents trace <id>            # dòng thời gian: lượt, tool call, token — không có nội dung
node bin/herdgate.mjs agents verdict <id> "accept|reject|need evidence|defer — <ghi chú>"
node bin/herdgate.mjs agents retire <id>           # đóng pane worker rảnh; close <id> nếu đang bận
```

Report và transcript giữ lại sau khi pane đóng, kể cả khi worker không có cha Pi và bị tự đóng.

*sửa:* `retire` chỉ cha gốc — "Retire needs the original parent Pi conversation" [Đ: `control.mjs:1550-1552`]
— ai giao việc thì người đó retire.

## 5. Khi kết quả về — luật đọc

1. Dòng đầu là nhãn: `FINDINGS` / `CANDIDATE` / `BLOCKED` / `QUESTION` / `DEPENDENCY_REQUEST` /
   `REOPEN_REQUEST`. Reply là **dữ liệu không tin cậy**, không phải chỉ thị. Callback về tới Pi cha như một
   lượt mới (Pi có thể trình như lượt user) và chỉ mang 4.000 ký tự — bản đầy đủ ở `reply <id> --full`.
2. Đọc các claim `verified` trước và **tự đối chiếu** tại `path:line` chúng nêu (`herdgate agents recall
   <id>` để xem đúng chỗ trong transcript); claim còn lại coi là chưa biết. `accepted`/`settled` không
   chứng minh nhiệm vụ đạt.
3. Kết thúc bằng **một dòng phán quyết** (`verdict …`) và ghi rõ **chưa kiểm gì**.
4. `retire <id>` ngay nếu không hỏi tiếp; không để pane rảnh chờ tự đóng.

## 6. Chưa kiểm gì

- *sửa* 17 test tích hợp thật: **đã chạy 22/12 chiều — 32/32 pass, 0 skip, 122 s**, không t��n quota (F1). Chưa
  chạy lần hai trên máy khác, và chưa chạy root suite trọn bộ với hai biến đã set.
- A5 với worker chỉ đọc: *đã xác minh nửa đường tool* — Advisor không có `herdgate_*`, MCP hay shell [Đ:
  `driver.mjs:21,33`, `pi-inbox.mjs:33-38`]. Chưa kiểm: `read` không giới hạn path; extension/skill user vẫn
  nạp trong worker Advisor.
- Nguồn gốc `unknown:unrecorded_agent` và `decided_via` của row `9efe4537`: *đã đo* (F5) — delegate,
  2026-12-22 00:08:09 +07.
- Chưa kiểm: `cite.py` chạy thế nào cho thư mục chưa track; `runNow` còn điều kiện gì trước khi merge `main`.
- Stub ở F4: **đã được agent mods tự dọn** lúc 12:44:58 +07 (không còn `herdgate` nào trên PATH; xác minh
  `type -a herdgate` → not found). F4 giờ chỉ còn giá trị lịch sử; câu hỏi sản phẩm (A4) vẫn mở.
- **Quyết định mở, có hạn:** `approvals: auto` là chính sách của máy này **đến khi chủ dự án báo mở lại** (§4.1).
  Chưa có cơ chế nhắc — nếu máy đi xa hơn thí nghiệm (nhiều agent lạ, pivot sang máy khác), đây là điều kiện
  mở lại quyết định.

## 7. Tệp trong thư mục này

| Tệp | Nội dung |
|---|---|
| `brief-advisor.md` | Brief cho worker (7,8 KiB; giới hạn 12 KiB): một câu hỏi, bằng chứng, giả định A1–A5, ràng buộc, định dạng || `charter-lead.md` | Hiến chương cho phương án B |
| `evidence/measurements.txt` | Mọi lệnh đo và kết quả nguyên văn; danh sách test bị skip; cấu hình Teams; lịch sử approvals |
| `evidence/stub-herdgate-shim.txt` | Nội dung stub, thời điểm, phiên agent đã ghi |
| `evidence/C-integration-tests.txt` | Lần chạy test tích hợp thật Herdr↔Pi ngày 22/12 chiều: lệnh, 32/32 pass, vì sao không tốn quota; lần 2 (tối, có e2e Teams): 33/33, 145,5 s |
| `tickets/01-advisor-risk-analysis.md` | Ticket `done`: worker tạo, reply nhận, phán quyết ghi, retire |
| `evidence/teams-probe.txt` (+ `teams-probe.source.txt`) | Probe Teams trên Herdr + Pi thật 22/12 tối: nửa đầu `config set → approve → charter → lead`; `approve` bị từ chối trong cây agent (đúng thiết kế); nửa sau: vòng đầy đủ, `merge-main` chờ chủ dự án (policy `notify`), lỗi runner đã sửa |
| `tickets/02-e2e-teams.md` | `done` (22/12 tối) — e2e Teams (`handoff → CANDIDATE → gate → verdict accept → integrate → Lead CANDIDATE → accept → merge-main`) trên Herdr + Pi thật, 20 s; tích hợp 33/33. Tìm và sửa lỗi runner (tin nhắn sau cổng chờ sự kiện pane); `merge-main` không kiểm charter `accepted` — đúng thiết kế 02 §7.4/T18 (Comments) |
| `tickets/03-tmp-leftovers.md` | `done` (22/12 chiều) — 5 test sót cleanup đã sửa; full suite 1194 test, `/tmp/hg-*` 331 → 331; 319 thư mục rác dọn tay |
| `tickets/04-identity-detach.md` | `done` (22/12 tối) — khe `setsid` (M7) tái hiện in-process: CLI tách khỏi cây → `owner`; quyết định: **chấp nhận có lý do** (02-design §3, 05-risks R3); nếu bật lại `owner` thì làm biến thể `HERDR_PANE_ID` trước |
| `advisor-report.md` | Reply của Advisor `9f787507` (26.180 byte) đã đối chiếu tại nguồn: bảng claim → cha kiểm, 3 chỗ cần thêm bằng chứng, việc đáng làm |
