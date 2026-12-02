# Herdgate Agents — những điểm học được từ bom-slp và openbot

- Ngày: 2026-11-28
- Trạng thái: DANH MỤC. Đã áp dụng phần nhẹ (A1, A2, A3, A5, A7, B1, B3, B4, B5, B7) trongAgents 0.11.0 — xem mục "Đã áp dụng". Các mục còn lại chờ quyết định.
- Nguyên tắc áp dụng (theo tinh thần ponytail): một dòng cho mỗi ý niệm; không thêm vai, khong marker nhiều dòng, không gate mới; câu chữ trong prompt là quy ước, không phải quyền.
- Nguồn đọc: `baphuongna/bom-slp` @ `658bb15` (WORKSPACE_PROTOCOL, BOM_CLAWS, COMMON_INSTRUCTIONS,
  roles/lead–peer–supervisor, README) và `nightly-labs/openbot` @ `828f2e2` (AGENTS.md, skill
  triage/ship/babysit/release-upgrade-safety, prompt review NorbiAI, review theo domain,
  docs/architecture/change-rules.md, agents.md, skills-and-plugins.md, events.md).
- Nguyên tắc: chỉ lấy ý niệm; không chép prompt, marker, văn bản hay cấu trúc repo. Mỗi mục ghi
  hiện trạng Agents 0.11.0 và khoảng trống.

## A. Hợp đồng làm việc giữa Pi cha và worker (bom-slp)

| # | Ý niệm | Hiện trạng Agents | Khoảng trống |
|---|---|---|---|
| A1 | Mỗi kết quả phải khép bằng một phán quyết rõ ràng: chấp nhận / từ chối / đòi bằng chứng / trả lời / hoãn kèm điều kiện quay lại. "Đã nhận", "xong", test xanh không phải phán quyết. | Callback về đúng hội thoại; cha tự đọc. | Không có bước nào bắt cha trả phán quyết; `settled`/`accepted` dễ bị đọc là "xong". |
| A2 | Worker tự phân loại lúc trả: tìm thấy / giả định sai (mở lại) / thiếu phụ thuộc ngoài scope / bị chặn / câu hỏi — kèm bằng chứng, hậu quả, quyết định cần. | `promptFor` chỉ có 1 câu hướng dẫn vai; trả lời là text tự do. | Cha phải tự đoán loại kết quả từ văn bản. |
| A3 | Brief tự chứa: kết quả quan sát được, phụ thuộc, phạm vi ghi, bằng chứng nghiệm thu, điều kiện mở lại quyết định, ước lượng. | Skill đã yêu cầu brief đủ dùng; chưa có ước lượng và điều kiện mở lại. | Thêm 2 trường đó vào hướng dẫn brief. |
| A4 | Mỗi scope ghi một chủ; worker không mở rộng scope, không điều phối worker khác; đổi hợp đồng chung phải báo trước. | Prompt đã cấm ủy quyền tiếp; worktree tách checkout. | Chưa yêu cầu worker khai "phạm vi ghi giữ lại / đã trả lại". |
| A5 | Quá ước lượng mà không có tín hiệu: kiểm tra **một lần** rồi quyết định kéo dài / nhắc / đổi; im lặng quá hạn là tín hiệu kẹt, không phải lý do polling. | `status` có `request_too_long` (30') / `blocked_too_long` (10'). | Thiếu bước "một lần rồi quyết định" trong skill. |
| A6 | Luật chiếc dù trên xe đạp: trước khi sửa cơ chế, hỏi nó phục vụ chức năng gì và còn phù hợp không; vá, thay hay bỏ chọn cách nhỏ nhất. | Chưa có trong README. | Thêm 5 câu hỏi khi thiết kế lại một cơ chế. |
| A7 | Phản đối một lần, có bằng chứng; im lặng là đồng thuận; chỉ nhắc lại khi có bằng chứng mới. | Committee có một vòng phản biện. | Chưa nói rõ "không lặp lập luận". |

## B. Kỷ luật đội ngũ (openbot)

| # | Ý niệm | Hiện trạng | Khoảng trống |
|---|---|---|---|
| B1 | Chia việc theo vùng độc lập, mỗi vùng một subagent, kiểm bằng chứng từng bản báo cáo, cuối cùng tổng hợp một bảng. | Committee = rca + critic cùng một brief. | Tách câu hỏi riêng cho từng vai; tổng hợp thành một bảng. |
| B2 | Chọn model theo tầng nhiệm vụ: mạnh cho việc cần phán đoán, nhỏ cho việc cơ học; không nâng tầng vì việc lâu; báo cáo thiếu bằng chứng thì chạy lại ở tầng cao hơn, không tự làm thay. | `agents.json` có `profiles.<role>.model`. | Thiếu hướng dẫn chọn tầng và quy tắc "thiếu bằng chứng → tăng tầng". |
| B3 | Chỉ báo phát hiện có bằng chứng: mức ưu tiên, `file:dòng`, hậu quả, cách sửa nhỏ nhất; không báo guốc, không báo viễn kiến. | Skill advisor yêu cầu "dẫn căn cứ". | Chuẩn hóa hình dạng phản hồi của advisor/critic. |
| B4 | Phản biện chỉ rút lại khi có lý do kiểm chứng được (dòng, guard, hợp đồng); không rút vì "không đồng ý mức ưu tiên"; ledger để phát hiện đã xử lý không quay lại. | Chưa có. | Áp cho vòng Committee và cho Advisor. |
| B5 | Nói rõ claim nào chưa xác nhận và đã tìm ở đâu; "không xem" khác "xem rồi sạch"; lệnh không in gì phải chứng minh còn tìm được hit. | Callback phân biệt `reply`/`uncertain`/`truncated` nhưng không nói cha đã kiểm gì. | Cha báo theo ba mức: đã kiểm / chưa kiểm / không rõ. |
| B6 | Không có gì mới thì không báo (silent turn). | Chưa có. | Khi callback không đem gì mới, cha báo một dòng. |
| B7 | Tách "non-negotiable" (chỉ đổi khi chủ dự án quyết định, ghi ngày, lý do) khỏi "default" (theo ưu tiên, được đặt lại nếu nói rõ). | README trộn cả hai. | Tách mục trong README và skill. |
| B8 | Checklist việc trong worktree sống qua compaction. | Registry/report đã bền. | Thêm cột "phán quyết còn nợ" vào report. |
| B9 | Bug đúng trong code nhưng người dùng không tự phục hồi được vẫn là bug UX; lỗi phải nói "xảy ra gì, làm gì tiếp" bằng lời thường. | `sibling_pending`, `request_changed` là thuật ngữ kỹ thuật. | Dashboard/CLI cần câu hướng dẫn kèm mã. |

## C. Kỷ luật phát hành (openbot) — dùng khi bump 0.16.0

| # | Ý niệm | Hiện trạng | Khoảng trống |
|---|---|---|---|
| C1 | Audit trước khi tag, trên tree sạch: mỗi file trong range được gán cho một gate hoặc loại có lý do; gate không kích hoạt vẫn được báo "not triggered". | Chưa có quy trình. | Áp cho range `v0.15.2..HEAD` trước khi tag. |
| C2 | Live provider check trên đúng commit được audit; kết quả pass / needs a human / stop. | Có E2E provider giả lập; có một Advisor live tay. | Một lượt thật trước mỗi bump. |
| C3 | Changelog theo fragment; bump version không có notes thì từ chối. | Chưa có. | Viết release notes cho 0.16.0 sau khi Ovis xong. |
| C4 | Kiểm hẹp khi sửa, kiểm rộng một lần; không chạy nhiều kiểm tra nặng song song. | Đang full suite mỗi lần; flake `loop.status`/`pi-wake` khi tải cao. | Scope trước, full một lần cuối, test nhạy thời gian chạy riêng. |
| C5 | Đổi hành vi cần đề xuất được duyệt trước; bug fix thì không. | Tương đương: spec ngắn cho thay đổi hành vi Agents. | Áp khi làm các mục A/B. |

## D. Đợt đọc thứ hai openbot (2026-12-01) — agents.md (chính sách giao tiếp, side threads,
## routine/workflow), providers.md (idle session, stall), signal-restart.md, sync.md, playbook
## worktree-cleanup của bundle pstack

| # | Ý niệm | Hiện trạng Agents | Khoảng trống |
|---|---|---|---|
| D1 | Quyền theo nguồn gốc lượt: công cụ tốn kém hoặc phá hoại chỉ chạy trong lượt do **người** bắt đầu; lượt do routine/agent/chat ngoài bị từ chối vì "run mang văn bản từ ngoài". | Callback chèn vào phiên cha dưới vai `user`; chỉ có cảnh báo "data không instructions". | Gắn `origin` (callback / người) vào request; sau đó mới cân nhắc từ chối `start` từ lượt callback. Cần quyết định của chủ dự án. |
| D2 | Không bao giờ gửi việc ngược về teammate đã giao; specialist mới chỉ tạo sau khi người dùng đồng ý. | Prompt worker cấm ủy quyền nhưng plugin không chặn. | **Đã áp dụng**: pane worker không `start` được. |
| D3 | Giới hạn theo tầng: số lượt song song mỗi agent, số task mở, trần server-wide, và **hold khi bộ nhớ thấp**; "memory critical" nhả mọi phiên rảnh. | 6 pane mỗi cha; không có trần Herdr-wide, không nhìn bộ nhớ. Herdr server từng bị OOM killer giết lúc 6 Space worker đứng mở. | **Đã áp dụng**: `maxWorkerPanes` (12) cho cả Herdr và từ chối khi `MemAvailable` < 512 MiB. |
| D4 | Stall limit 30 phút cho một lượt không có hoạt động; worker chờ người vẫn `working` kèm `waitingFor`; "Needs you" mới thông báo, lượt giữa agent với nhau không thông báo. | `ls`/dashboard báo `request_too_long`/`blocked_too_long` nhưng không đánh thức cha; worker chờ approval đứng yên tới khi ai đó nhìn. | Một thông báo attention duy nhất qua inbox khi `blocked_too_long` (loại callback mới). |
| D5 | Reply bị chặn có dòng `Unblock:`; reply đề cập teammate không được nói "đã kiểm" khi chưa có kết quả. | Dòng đầu có BLOCKED/DEPENDENCY_REQUEST nhưng không đòi hành động mở khóa. | **Đã áp dụng nhẹ**: BLOCKED nêu một hành động mở khóa, DEPENDENCY_REQUEST nêu chủ sở hữu. |
| D6 | Session rảnh vẫn giữ tiến trình (CLI, MCP server, terminal nền) nên được dỡ sau 5–10 phút; CLI đứng đầu process group, HUP→TERM→KILL cả nhóm khi kết thúc. | Tự đóng 3 phút. Kiểm lại Herdr 0.9.5: đóng pane gửi HUP→TERM→KILL cả *session* (`shutdown_pane_processes`); chỉ daemon tự `setsid` còn sót. | Không làm gì; ghi nhận. |
| D7 | Playbook dọn worktree: clean thì gỡ (nhánh giữ, không mất commit), dirty thì dừng và hỏi; mỗi cái giữ lại có một dòng lý do; "đây là playbook xóa trạng thái người dùng không có review". | Đã làm đúng dạng này (clean gỡ, dirty giữ kèm lý do, `--yes` là quyết định của cha). | Không làm gì; xác nhận. |

## E. plannotator (`backnotprop/plannotator` @ `86b8f38`, đọc bằng worker `584e2695`, review lại 2026-12-01)

Nguồn: `/tmp/hg-learn-plannotator-FINDINGS.md` (22 ý). Cha kiểm 35 trích dẫn `file:dòng`: 34 đúng từng chữ,
1 lệch 2 dòng (`store.ts:7668` → `7666`, nội dung đúng). plannotator là "inbox" giữa người và agent
(Claude Code, Codex, Copilot, Pi…): agent gửi plan/artifact/diff cho người xem, người trả lời thành
lượt kế tiếp của phiên đã hỏi. Điểm đáng học nằm ở **định tuyến phản hồi của người** và **quy trình**.

| # | Ý niệm | Bằng chứng (đã kiểm) | Hiện trạng Herdgate | Hành động |
|---|---|---|---|---|
| E1 | Phản hồi chỉ settle khi đúng phiên chủ (`to` hoặc phiên viết message được trả lời); phiên khác đọc thread không làm nó settle; phiên sai bị từ chối tường minh. | `packages/shared/inbox/store.ts:7803`, `:7666`; `docs/agent-guides/inbox-compose.md:8` | Agents đã vậy: `release()`/`retire` khớp hội thoại cha, callback chỉ `accepted` khi đúng phiên acknowledged, `read` không settle. Giới hạn còn: `matchingSession` tin `true` khi Herdr 0.9.5 không báo phiên. | Xác nhận; ghi vào README một câu. |
| E2 | Phản hồi của người mang mốc "đã thấy tới đâu" (`seen_through_seq`); đối tượng đã tiến thì `409 thread_moved_on`, không áp vào lượt mới. | `docs/agent-guides/inbox-machines.md:67` | Phía cha có `send --replace`, `settledSeq` chặt cho `reply`, `request_changed`. Phía người (PWA→Pi) chưa mang mốc. | Nâng cấp (Gate/PWA): lệnh người gửi kèm request-id/epoch của báo cáo đã đọc. |
| E3 | Lệnh người bền qua offline: outbox theo máy, một key end-to-end; mỗi lần gửi có key idempotent, thử lại bằng key cũ trả đúng kết quả cũ; request đã rời không bao giờ báo "chưa gửi". | `inbox-machines.md:57`, `:66` | Agents cấm phát lại lệnh chưa rõ kết quả (điểm "no replay"); `handoff` chạy lại sau crash tạo workflow thứ hai. Liên quan finding "resume replay TTL", "sync push errors". | Nâng cấp: `--key` idempotent cho `handoff`/`send`; outbox người→host. |
| E4 | Wake chết giữa đường để lại trạng thái `stuck` rõ ràng, không tự giao lại; người chuyển tay. | `inbox-compose.md:30` | `delivery.phase` `sending`/`uncertain` đã có; chưa nêu "hook giao đã chết, gửi lại từ cha" trong `ls`. | Kiểm lại `ls` khi `receiverPid` chết; thêm một dòng hành động. |
| E5 | Claim phiên chỉ tin khi file claim không cũ hơn thời điểm tiến trình cha khởi động (chống pid reuse); shell kế thừa biến của agent cha → `session_ambiguous`, từ chối đoán. | `inbox-foundation.md:19`, `:41` | Marker inbox là env kế thừa của Pi cha; CLI ưu tiên marker rồi `pane current --current`. Worker do Herdr mở nhận env mới (không kế thừa). | Nâng cấp nhẹ: so marker với phiên live của pane trước khi tin. |
| E6 | Sau restart, phiên/cửa sổ cũ bị `409 session_mismatch` tới khi adopt dòng phiên mới. | `inbox-foundation.md:60` | Đã làm (restart Herdr: pane ID + tên agent + phiên Pi; marker cấp lại cho terminal mới). | Xác nhận. |
| E7 | Spec hình thức (Quint) cho vòng đời + "fast-check twin" chạy cạnh code thật; mỗi action so state thật với model. | `spec/README.md:13`, `:154` | Test Agents theo kịch bản (unit + E2E), chưa có model thuộc tính chạy song song. | Nâng cấp: model TS cho routing request/callback qua restart/compaction/đổi tab. |
| E8 | Quy trình: ADR → spike → preflight tự kiểm từng seam → phase → self-review; recap có mục "đã lệch spec ở đâu". | `adr/recap-guided-review-20260702-220407.md:21-22`; `adr/recap-since-base-github-view-20260702.md:17` | Learning list có "Đã áp dụng/Không học", chưa có recap "lệch spec". | Áp ngay (quy trình): thêm mục C6. |
| E9 | Nghiệm thu văn bản hướng dẫn agent kiểu clean-room: agent mới chỉ có đúng text đó, việc thật, phán theo hành vi không theo lời. | `AGENTS.md:20` | Đã làm qua các vòng live accept (Advisor live). | Áp ngay (quy trình): đưa vào C2. |
| E10 | Guide cho agent sinh từ code nó mô tả; test giữ guide khớp code. | `inbox-foundation.md:67` | Có test đồng bộ skill pack; chưa có test so danh sách lệnh CLI với README/skill. | Áp ngay (test) khi rảnh. |
| E11 | Prompt review tùy chỉnh chỉ nhận từ cấu hình người dùng, không từ nội dung repo (fork có thể rơi chỉ thị vào reviewer). | `docs/custom-reviews.md:41` | Agents: profile/brief từ người dùng hoặc cha; prompt worker cố định. | Xác nhận cho D1. |
| E12 | Review phải liệt kê/kiểm cả file untracked. | `adr/recap-since-base-github-view-20260702.md:58` | Handoff chỉ khai phạm vi ghi. | **Đã áp dụng**: scope handoff yêu cầu `git status --short` — cha biết checkout bẩn để quyết định dọn. |
| E13 | Một trải nghiệm mọi thiết bị: hành động chuyển về máy sở hữu đối tượng; máy cũ/offline là khoảng trống duy nhất. | `AGENTS.md:10` | Gate một host; nguyên tắc chưa viết. | Ghi nhận cho Gate đa máy. |
| E14 | Trước mọi signal phải chứng minh pid (health, dòng lệnh, etime). | `inbox-foundation.md:48` | Plugin không signal pid nào (`pane close` do Herdr giết cả session — D6). | Không cần. |
| E15 | "Chữ gõ ra không mất": draft lưu từ phím đầu, mọi nhánh mất chữ là regression. | `inbox-messages.md:6` | E2E có "draft preserved" phía Pi khi callback đến; PWA chưa kiểm. | Kiểm tra PWA; nâng cấp nếu thiếu. |
| E16 | Chỉ bật khi người chạy lệnh; trạng thái bật ghi nguyên file (temp+rename). | `inbox-foundation.md:5` | Agents opt-in (plugin enabled); report ghi temp+rename+flush (`report.mjs:31-35`). | Xác nhận. |
| E17 | "Không thêm ma thủ công để phòng thủ: không gate/xác nhận/cảnh báo". | `AGENTS.md:9` | Gate bán chính ranh giới an ninh (pairing, quyền). | Không học. |

## F. OpenMausBot (`milind-soni/OpenMausBot` @ `35bbcda`, đọc bằng worker `f3ee4349`, review lại 2026-12-01)

Nguồn: `/tmp/hg-learn-openmaus-FINDINGS.md` (28 ý; worker ghi nhầm ngày 2026-12-04 trong tiêu đề — bỏ).
Cha kiểm 46 trích dẫn `file:dòng`: tất cả có thật; 12 câu là trích ghép qua xuống dòng
(`approval-levels.md:198-199, 118-119, 362-363`; `bot-api.md:52-53, 169-170, 180-181`;
`decision-model.md:155-156`; `memory.md:327-328`; `headless-cli.md:55-56, 262-264`;
`desktop-chat-links.md:37-38`; `feature-flags.md:118-119`; `custom-engines.md:286-287`) — nội dung đúng.
OpenMausBot = "nhóm bot trong app chat": mỗi bot là Claude/Codex chạy local với máy cloud riêng;
người duyệt điều quan trọng. Chỉ đọc docs, chưa đọc code server.

| # | Ý niệm | Bằng chứng (đã kiểm) | Hiện trạng Herdgate | Hành động |
|---|---|---|---|---|
| F1 | Nội dung bot đọc từ bot/webhook/app ngoài là **dữ liệu, không bao giờ là phê duyệt**, kể cả khi viết "approved"; nhãn nguồn do hệ thống ghi và escape nên không giả mạo được. Chỉ 4 đường hợp lệ để hành động theo ý người (duyệt trong chat đúng bot, automation người tự viết, handoff từ lượt người, đổi level); ngoài ra sự kiện chỉ là thông tin. Log ghi rõ "không ai ở bàn phím" khi lượt không người hỏi duyệt. | `docs/approval-levels.md:181`, `:188`, `:198-199`, `:170` | D1 mới có cảnh báo "data not instructions"; nhãn/ID trong callback do plugin ghi ✓; chưa ghi `origin` của request. | Nâng cấp: bằng chứng cách làm cho D1 — ghi `origin` (callback/người) vào request và `ls`; README liệt kê 4 đường hợp lệ khi làm D1. |
| F2 | "Cần phê duyệt" là trạng thái riêng: bên ngoài không trả thay được, chỉ chủ trong app trả; bot hỏi được báo rõ "chỉ chủ nó duyệt được". Không cấp duyệt nào tự trả câu hỏi của người. | `docs/bot-api.md:52-53`, `:180-181`; `docs/approval-levels.md:362-363` | Agents không có engine duyệt; `send` đòi worker rảnh nên không thể "trả thay"; `close --yes` kết thúc chứ không duyệt ✓. D4 chưa nêu tên người đang chờ. | Xác nhận; D4 ghi rõ "chờ người ở pane X". |
| F3 | Dọn nền không bao giờ chạm việc đang bận/đang hand-off; kiểm lại "vẫn idle" ngay trước từng bước; đọc được `/proc` (cwd, fd, maps) mới xóa, không đọc được thì không xóa (fail-safe); build output không bao giờ bị dọn; sau khi dọn, bot được báo một dòng ở lượt kế tiếp. Ngưỡng dọn là hằng số, không phải setting. | `docs/idle-reclaim.md:21`, `:110`, `:118`, `:131`, `:133`, `:147` | `release()` kiểm lại idle/focus ngay trước `close` ✓; `git worktree remove` chỉ kiểm pane trong Space, **chưa kiểm tiến trình có cwd trong checkout**; git xóa file ignore (node_modules, dist, `.env` copy) cùng checkout "sạch" — đã đo trên repo tạm. | **Đã áp dụng**: bản ghi ghi tên file ignore đã đi (`worktree.ignored`, `ls -a`). Nâng cấp nhẹ: trước khi gỡ, giữ nếu `/proc/*/cwd` hoặc pane Herdr nào trỏ vào checkout. |
| F4 | Mô hình phụ **fail-open**: lỗi bất kỳ → hành vi y như không có; câu trả lời kiểm hình dạng trước khi dùng; log chỉ hash trạng thái. Mặc định tốn kém chỉ đổi kèm phép đo thật (tool bridge off vì eval 6 lượt $0.56 vs $0.58). | `docs/decision-model.md:155-156`; `docs/memory.md:327-328`; `docs/agents-tool-bridge.md:32-33`, `:39` | Chuỗi model là quy ước thủ công; đổi mặc định 3'/6/12/512 MiB chưa kèm số đo. | Áp ngay (quy ước): đổi mặc định tốn kém phải kèm phép đo; chuỗi model tự đổi theo D-list phải fail-open. |
| F5 | Gửi việc xa đúng một lần, bền qua restart; `--send-id` idempotent ("cùng id không gửi hai lần") nên thử lại an toàn; đọc lại 30→60→120 s, quá 5 lần lỗi thì kết thúc kèm lý do. | `docs/bot-api.md:168-173`; `docs/headless-cli.md:150` | Outbox SQLite bền ✓; `RETRY_MS` 60 s; chưa có key idempotent (E3). | Nâng cấp: `--key` (đã ghi ở task resume/model). |
| F6 | `settled` chỉ nghĩa "hội thoại ngừng làm việc"; kết thúc nằm ở state riêng (completed/failed/idle/stalled) và exit code máy đọc được: 3 = cần người, 4 = hết giờ nhưng việc còn chạy, 130 = Ctrl-C. | `docs/headless-cli.md:121-122`, `:127`, `:262-264` | `request.phase` tách `result.status` ✓ (A1); CLI chưa có exit code ngữ nghĩa cho script. | Nâng cấp nhẹ: exit code cho `ls`/`status` khi có `attention`. |
| F7 | Handoff bước sang người: một câu hướng dẫn + hạn chờ (28 phút) + nút "I'm done"; bot không tự làm bước của người. Link ngoài chỉ điều hướng, không gửi tin, không ngắt lượt. | `src/handoff-preview.tsx:25`, `:29`; `docs/desktop-chat-links.md:37-38` | BLOCKED nêu một hành động mở khóa ✓ (D5); chưa có hạn chờ cho request đang chờ người. | Nâng cấp (nối A5/D4): hạn chờ + attention chỉ điều hướng. |
| F8 | Cấu hình hỏng cục bộ không hạ cả hệ thống (key lạ bị drop kèm nhắc, entry sai hiện "unavailable" kèm lý do); đổi cấu hình giữa chừng: lượt kế dùng giá trị mới, yêu cầu đang hiện vẫn chờ, hành động đang chạy chạy nốt. | `docs/feature-flags.md:118-119`; `docs/custom-engines.md:286-287`; `docs/bot-box.md:55`; `docs/approval-levels.md:118-119` | `agents.json` **cố ý strict** (quyết định ghi ở đầu `config.mjs`): giá trị lạ từ chối mọi `start`. Đổi cấu hình giữa chừng đã đúng nghĩa (đọc lúc `start`, worker đang chạy giữ profile). | Giữ strict, ghi lý do vào README (B7); cân nhắc chỉ từ chối vai bị lỗi nếu gặp trong thực tế. |
| F9 | Báo cáo/journal đặt ngoài vùng worker ghi được; journal không bao giờ làm hỏng lượt. Bí mật bị lọc trước khi ghi đĩa (`«redacted N chars»`). | `docs/memory.md:422`, `:438`, `:39` | Registry/report ở state dir ngoài cwd ✓; report ghi hỏng thì từ chối gửi prompt (quyết định của ta). Chưa lọc secret trong transcript Pi worker (mode 0700). | Ghi nhận; lọc secret là nâng cấp thấp. |
| F10 | Bảng lỗi hai cột "It says \| Do this"; CLI trong shell của bot đóng vai bot đó, không dùng phiên người đã lưu. | `docs/desktop-companion.md:48`; `docs/headless-cli.md:55-56` | B9 ✓; D2 đã chặn pane worker. | Không học thêm. |
| F11 | Xác minh đột biến chỉ trên fixture cô lập, không bao giờ trên app/dữ liệu người thật. | `AGENTS.md:4-5` | Test Agents dùng Herdr/Pi giả lập trong sandbox ✓; live accept chỉ trên luồng không phá hủy. | Xác nhận. |

## G. pi-vcc (`sting8k/pi-vcc` @ `7a428b1`, v0.12.1, 2026-11-24) — tự đánh giá trước khi quyết định (2026-12-02)

Là gì: extension Pi (MIT, ~5,6k dòng TS, 214 test, CI trên hai bản Pi) thay bản tóm tắt LLM của Pi khi
compact bằng tóm tắt **thuật toán**: `[Files And Changes]`, `[Commits]`, `[Tracked Commands]`,
`[User Messages]` + bản ghi ngắn xếp hạng với tham chiếu `(#N)`; `vcc_recall` (BM25 query / range /
expand / touched) đọc file JSONL gốc; `/pi-vcc`, `/pi-vcc-recall`; smart keep-tail; summarize nhánh
không tốn model. Hook `session_before_compact` (Pi ≥ 0.74; live 1.6.1 có).

Đo trên máy này (benchmark template của nó, 600 session trong `~/.pi/agent/sessions`, 8 s,
`/tmp/hg-pi-vcc-bench/benchmark.csv`; so "ranked" hiện tại với "plain tail" 0.3.18 của chính nó,
không so với Pi mặc định vì không đo offline được):

| bucket (brief) | n | Δ recall median | Δ recall mean | thắng/thua | giảm size | density b→r |
|---|---|---|---|---|---|---|
| SMALL <3,5k | 225 | 0 | −0,4pp | 0/3 | 0% | — |
| MED 3,5–8k | 306 | 0 | −5,6pp | 17/107 | 0,3% | 1,17→1,46 |
| LARGE ≥8k | 69 | 0 | −2,6pp | 20/28 | 0,4% | 2,97→4,74 |

Recall tuyệt đối của session LARGE chỉ ~27–29% ở cả hai bản: **brief không phải trí nhớ**, `vcc_recall`
mới là lối thoát. Không session nào mất >10pp; mật độ факт/t ký tự tăng 25–60%.

So với Pi mặc định (định tính): Pi mặc định là văn xuôi LLM — có **tổng hợp** (đang làm gì, đã quyết gì,
còn gì mở) nhưng không deterministic, tốn một lần gọi, và lịch sử mất hẳn. pi-vcc giữ **fact cấu trúc**
xác định, 1 ms, miễn phí, lịch sử tìm được; nhưng **không tổng hợp**: kế hoạch/câu hỏi mở nằm ở văn
phần assistant, chỉ sống sót qua brief xếp hạng (assistant +10, câu kết lượt +14, custom_message
như callback của Agents tính là user-turn +18).

**Đào sâu lần hai (2026-12-02) — replay trên phiên thật.** Chạy pipeline pi-vcc (`compileRanked`, ngân sách
mặc định 4400–8000 ký tự) trên **đúng cửa sổ** mà compaction LLM của Pi đã tóm tắt trong 3 phiên cha có
delegate thật + 2 phiên worker, so với bản tóm tắt Pi thực sự lưu (`compaction.summary`). Script:
`benchmarks/hg-replay.ts` trong clone `/tmp/hg-pi-vcc.2CJmuV`, kết quả `/tmp/hg-pi-vcc-replay/` (nháp, /tmp).

| phiên | messages trong cửa sổ | Pi (ký tự) | pi-vcc (ký tự) | callback | chủ đề callback còn lại pi-vcc / Pi | file đã sửa còn tên pi-vcc / Pi | văn phần assistant trong brief |
|---|---|---|---|---|---|---|---|
| cha `wR:p17` (phiên này) | 4 324 | 35 688 | 6 092 | 10 | 25% / 48% | 49 / 92 | 17 dòng (trên 160 khối) |
| cha `01a22a9e` | 6 742 | 42 100 | 8 081 | 82 | 6% / 31% | 38 / 208 | 18 dòng (trên 237) |
| cha `01a1ece0` (89 MB) | 21 885 | 132 578 | 4 732 | 49 | 7% / 52% | 16 / 511 | 11 dòng (trên 1 558) |
| worker `c47226c1` (handoff) | 939 | 19 878 | 5 531 | 0 | — | 21 / 25 | 39 dòng |
| worker `3937f00a` | 618 | 15 022 | 5 295 | 0 | — | 9 / 11 | 35 dòng |

Đọc hai bản cạnh nhau: Pi lưu **Goal / Constraints / Progress / Blocked / Next Steps** (commit, `file:dòng`,
điều kiện nghiệm thu của brief); pi-vcc lưu `[User Messages]` (tối đa 15 × 300 ký tự), danh sách file bị cắt
("(+82 earlier)"), commit, và brief gần như chỉ là các dòng `* edit`/`* bash` cuối cùng — **không có kết luận,
không có phán quyết, không callback nào của Agents sống sót**. Nguyên nhân trong code: `custom_message` (callback
của Agents) chỉ được render như khối user **cắt 256 token** (`brief.ts:6 TRUNCATE_USER`), không vào `[User Messages]`
(`summary-messages.ts` đánh dấu `injected`); xếp hạng ưu tiên edit 34 / test 26 / user 18, assistant 10 (+14 nếu kết
lượt). Không bản nào giữ requestId/workerId (0/10, 0/82, 0/49; Pi giữ 8/49 ở phiên 89 MB).

Vấn đề thật phía Pi mặc định trên máy này: **tóm tắt phình** — 36 phiên có ≥3 lần compact: size lần cuối/lần đầu
median 1,8× (p90 5,1×); phiên dài 70k–133k ký tự (17k–33k token đọc lại mỗi lượt) vì Pi cộng dồn danh sách file
(`details.readFiles` 555 / `modifiedFiles` 604) và tóm tắt lại từng phần. pi-vcc chặn được kích thước, nhưng mất
nội dung trạng thái.

Nguồn cung (đọc source trước khi cân nhắc cài): không mạng, không `child_process`/`eval`, không install script;
chỉ ghi `pi-vcc-config.json` trong agent dir và `/tmp/pi-vcc-debug.json` khi `debug:true` (chứa
`summaryPreview` của phiên, umask mặc định → nhiều user trên máy thì để `debug:false`); peer chỉ `typebox`.
Tương thích hook với Pi 1.6.1: `preparation.{firstKeptEntryId,tokensBefore,previousSummary,fileOps{read,written,edited}}`
đủ như pi-vcc đọc; `session_before_compact` chỉ có thể *hủy* hoặc *thay toàn bộ* — **không chèn được chỉ dẫn
vào prompt tóm tắt LLM của Pi cho compaction tự động** (`agent-session.js:2683` truyền `undefined`); `/compact
<chỉ dẫn>` chỉ chạy tay. Extension gọi được model (`ctx.modelRegistry.complete`, extensions.md:1224) → một
compactor riêng kiểu lai là khả thi.

Quyết định (sau đào sâu):
- **Không cài pi-vcc cho Pi cha**: mất 75–94% chủ đề kết quả delegate và toàn bộ phán quyết; `results -a` +
  `recall` từ registry/JSONL (đã làm) mới là trí nhớ đúng của cha.
- **Không cài cho worker handoff**: Pi mặc định giữ điều kiện nghiệm thu/constraints của brief (pi-vcc chỉ giữ
  300 ký tự đầu brief + danh sách file); worker research đã ghi finding ra file nên compact ít quan trọng.
- Giữ pi-vcc như **nguồn ý tưởng** (đã lấy G1, G2) và là **phương án chặn phình** nếu sau 0.16.0 muốn thử:
  chỉ thử trên phiên cha mới, đo kích thước + số lần phải `results -a`/`recall`, hủy nếu thiếu trạng thái.
- Thêm mục nâng cấp: **compactor lai cho cha** (spike, spec ngắn trước) — xem mục 7.
- **Lấy ý tưởng, không lấy hook** (bây giờ): chuyển vào Agents hai ý có phạm vi nhỏ, đọc đúng JSONL
  riêng của worker (`recall.mjs`, ghi công MIT): (G1) đọc theo chỉ số `#N` — `herdgate agents recall
  <id> [touched | range a b | expand n… | query từ | /regex/]`; (G2) `touched` = file mà tool call của
  chính worker gọi (read/edit/write) + commit nó tạo (hash từ output `[nhánh hash]`), kèm `#N` — quy
  attribution đúng cả khi worker dùng chung checkout với cha, nơi `git status` không phân được.
- **Chưa cài pi-vcc vào Pi live**: nó đổi cách compact của **mọi** phiên Pi (kể cả phiên người);
  trên dữ liệu của mình nó không giảm size và mất ~3pp recall; giá trị thật nằm ở `vcc_recall` và ở
  worker dài. Đề xuất thử có kiểm soát 1 tuần (mục 7), đo bằng hành vi: cha còn nhớ việc đã giao và
  phán quyết sau compact không; worker dài còn finding không; số lần phải gọi `results -a`/`recall`.
- **Không vendor/bundle** vào Herdgate: peer dep `typebox`, ghì Pi 0.85.1 trong lock, là vấn đề toàn
  cục của Pi chứ không phải của Agents; hook trước_compact viết lại là việc không nhẹ.

## H. Hành vi của agent khi thao tác Herdr (đo trên phiên Pi thật, 2026-12-02)

Nguồn: 276 file phiên Pi từ 2026-11-20 (cha + worker, 114.800 entry) → 1.383 lệnh bash có gọi `herdr`; script quét chỉ đọc `/tmp/hg-behavior/scan.mjs` (tách lệnh theo `&& ; |`, bỏ test runner, đếm chuỗi chuyển tiếp và bọc `python/jq/sleep/loop`). Con số là lượt gọi, không phải số phiên; nhiều lượt tập trung vào 2–3 phiên chạy máy Windows qua SSH.

| Việc agent tự làm tay | Số đo | Hình thức | Thay bằng |
|---|---|---|---|
| Chạy một lệnh trên pane shell máy khác | ~200 chuyển tiếp `send-text → send-keys → read → read → send-text`, `sleep` trong ~150 lệnh, `sed` bỏ ANSI, `grep -i error` | 4–6 lệnh cho 1 lệnh từ xa, không có exit code | `herdr_pi.py run <pane> "<cmd>"` (bọc marker → `pane run` → `pane wait-output` → in output + exit); Herdr native tương đương: `pane run` + `pane wait-output` (đã trả snapshot khớp) |
| Đợi agent xong | 35 lần `pane read` lặp lại trên cùng pane, có lệnh `sleep 275`; `agent wait` không `--timeout` treo tool 14 phút | poll bằng read | `herdr_pi.py wait <target> --timeout 90` (một lần có hạn, in trạng thái + dòng gần nhất); native `agent wait --timeout` |
| Tra pane/tab/agent/session | `pane list`/`tab list` → `python3 -c` ~50 lần, `api schema --json` → python/jq ~32, `api snapshot` → python ~26 | parse JSON lồng mỗi lần | `herdr_pi.py panes` (một dòng/pane, lọc theo workspace/agent/status/session/cwd), `herdr_pi.py schema <method>` / `--list` |
| Gọi API theo lô | 58 chuyển tiếp `--session default remote-api-bridge` (lệnh ẩn) | `printf json` \| `herdr` | để nguyên; đề xuất Herdr công khai `api call <method> <params>` |
| Dõi worker Agents | `agents status → read` 9, `read → read` 16 | poll | đã thay bằng callback + `results`/`recall`; skill cấm poll |

Đã làm: 4 lệnh helper trong skill `herdr` (`panes`, `schema`, `wait`, `run`) với test dùng binary `herdr` giả (7/7) và smoke trên Herdr 0.9.5 bằng tab tạm `--no-focus`; sửa `PANE` regex (ID Herdr dạng `wR:p1V` trước đây bị `observe --pane` từ chối); lỗi Herdr in ra **stderr** dạng JSON `{error:{code}}` → helper báo `herdr_<code>` (ví dụ `herdr_pane_not_found`).

Đề xuất cho Herdr (Rust, repo my-herdr), chưa làm: (1) `pane list --format lines` hoặc `--columns` để không phải parse; (2) `pane run --wait <regex> --timeout --read-lines N` trả output + exit trong một lệnh; (3) `agent wait --then-read N` mặc định có hạn; (4) công khai `api call <method> <params-json>` và `api schema --method <m>` thay cho `remote-api-bridge` ẩn; (5) in lỗi ra stdout kèm stderr khi stdout là pipe (hoặc ghi rõ trong `--skill`).

## Đã áp dụng (ngày 2026-11-28)

- `plugin/agents/server/control.mjs`: `REPLY_CONTRACT` (dòng đầu phân loại, claim `verified`/`unverified`, phần chưa kiểm); RCA và critic nhận câu hỏi riêng; handoff khai phạm vi ghi.
- `plugin/agents/server/return.mjs`: callback nhắc cha kết thúc bằng một dòng phán quyết và những gì chưa kiểm.
- Skill `herdr`, `herdr-advisor`, `herdr-committee`, `herdr-handoff`: phán quyết một dòng, brief có ước lượng và điều kiện mở lại, watchdog một lần, phản biện bằng bằng chứng mới, tổng hợp Committee một bảng.
- `plugin/agents/README.md`: tách "cố định" và "mặc định".
- Test: "a worker is asked to classify its answer first, separate verified from unverified, and committee roles get different questions".
- Đã thử và thu hồi (2026-11-28): gắn dòng đầu brief vào callback/report để cha khớp request sau compaction — hai test hiện có chặn đúng vì báo cáo không được sao chép brief; rủi ro này cả hai worker Committee đều ghi `unverified`, không đổi quy tắc.
- Bài học từ Committee live: không viết câu hỏi theo vai trong brief chung (cả hai trả lời trùng); chỉ đòi gắn nhãn claim mà kết luận dựa vào.
- Đợt 2026-12-01 (F3): `removeWorktree` ghi `worktree.ignored` (tên file ignore git đã xóa cùng checkout "sạch"), `ls -a` hiện `worktree removed (with …)`.
- Đợt 2026-12-01 (E12): scope handoff trong `REPLY_CONTRACT`/`promptFor` yêu cầu liệt kê file tạo/sửa/untracked.
- Đợt 2026-12-01 (D2, D3, D5): `control.mjs` từ chối `start` từ pane worker, `checkHost` (trần Herdr-wide + bộ nhớ khả dụng), `REPLY_CONTRACT` BLOCKED/DEPENDENCY_REQUEST nêu hành động và chủ sở hữu; `config.mjs` thêm `maxWorkerPanes`. Test: "a worker pane never starts workers, and Herdr-wide capacity and memory refuse before any pane".
- Đợt 2026-12-02 (task CLI "đổi model và resume"): `agents model <id> [--model] [--thinking]` (chỉ worker đã dừng vì `provider_error`/`response_limit`, ghi `profileChangedAt`), `agents resume <id> [--model] [--thinking] [brief]` (mở lại đúng phiên Pi cũ, request mới, không có `--model` thì giữ profile đã ghi).
- Đợt 2026-12-02 (verify `model`/`resume` trên Herdr+Pi thật): E2E mới "a worker that hit a provider error continues on the same Pi conversation with the next model, and the answer returns to the parent" (fixture provider trả `stopReason:"error"` khi brief có `FIXTURE_PROVIDER_ERROR`; mô hình thứ hai `test2`); luồng thật là `close` (Pi idle sau lỗi, không cần `--yes`) → `model` → `resume`; `resume` không brief trên worker **đã trả lời** bị từ chối (phát hiện khi smoke live lỡ resume một worker đã retire → đã `close --yes`, tốn một lượt glm ngắn); `resume` không `--model` giữ profile đã ghi (sửa lỗi "already set" khi cả hai undefined).
- Đợt 2026-12-02 (yêu cầu "lấy response, link báo cáo, không dõi tay"): callback mang `report`, `transcript`, `replyPath`; reply > 4000 ký tự lưu nguyên ở `reports/<worker>/<request>.reply.md`; `agents results [-a]` gom mọi câu trả lời còn chờ trong một lần đọc; `agents status` in đường dẫn report; `agents recall` (G1, G2).

## Không học

- ASD-STE100, cấm comment trong code, Effect/Biome/GritQL, cửa sổ 60 ngày Team API — đặc thù openbot.
- Marker `BRIEF`/`PEER-RESPONSE`/`DISPOSITION` nhiều dòng cho người đọc — Herdgate đã có ID trong callback, chỉ cần một dòng phân loại.
- Ba vai Supervisor–Lead–Peer — Pi cha đã là Lead, người dùng là Human; chỉ cần nói rõ 2 câu, không thêm vai.

## Thứ tự đề xuất

1. A1 + A2 + B5 (hợp đồng kết quả, một dòng marker, ba mức xác minh).
2. B1 + A3 + A7 (committee tách câu hỏi, brief có ước lượng và điều kiện mở lại).
3. B7 + B9 (README hai lớp, câu hướng dẫn cho người dùng).
4. A5 + B3 + B4 (watchdog một lần, hình dạng phản hồi, luật phản biện).
5. B2, B6, B8, A4, A6.
6. C1–C5 khi bump bản.
7. **Danh sách nâng cấp sau 0.16.0** (mỗi mục là một spec ngắn trước khi làm, theo C5):
   - D1 `origin` của request (callback / người) ghi vào registry, hiện trong `ls`; sau đó cân
     nhắc từ chối `start` trong lượt callback khi người dùng chưa dặn trước.
   - D4 Thông báo attention duy nhất qua inbox khi `blocked_too_long` hoặc `request_too_long`
     (loại callback mới, không mang reply, không tự đóng).
   - Chuỗi model cho worker (quy ước người vận hành, plugin chưa tự đổi): `zai/glm-5.3` max →
     khi rate limit hoặc hạn 5 giờ: `zai/glm-5.3-flash` max → khi vẫn lỗi: `chiase/deepseek-v4.1-flash`.
     Plugin tự đổi model theo `provider_error` là một nâng cấp riêng (cần phân biệt lỗi limit với lỗi khác).
   - OpenMausBot và plannotator: đọc bằng subagent, kết quả ghi vào mục E.
   - ~~Task CLI: đổi model/thinking và resume một subagent~~ — **đã làm 2026-12-02** (`model` chỉ nhận worker đã dừng vì lỗi provider; `resume` không có `--model` giữ profile). Còn lại: `--key` idempotent (E3) cho `resume`/`handoff`. Ghi lại mục đích ban đầu: khi worker
     chết vì rate limit/hạn 5 giờ, cha đổi sang model kế tiếp trong chuỗi và cho **cùng worker** tiếp
     tục với ngữ cảnh cũ, thay vì mở worker mới làm lại từ đầu.
     - `herdgate agents model <id> <provider/model-id> [--thinking <level>]`: ghi `worker.profile` của
       bản ghi đó (đóng hoặc đang mở); kiểm `MODEL`/`THINKING` như `agents.json`; ghi `profileChangedAt`
       để report biết kết quả thuộc model nào. Worker đang mở: chỉ áp dụng ở lượt kế tiếp (`send`) nếu
       Pi/Herdr cho đổi model khi đang chạy (cần kiểm; nếu không thì từ chối và chỉ dẫn `resume`).
     - `herdgate agents resume <id> [--model …] [--thinking …] [brief | @file]`: `restore` + một lượt
       tiếp tục trên **cùng Pi session** (`--session` đã lưu) với model/thinking mới; brief mặc định là
       một câu cố định ("lần trước dừng vì <lỗi>; nêu bước kế tiếp rồi tiếp tục"). Giữ `worker.id`,
       request id mới, report cũ giữ nguyên; cùng kiểm tra sở hữu, giới hạn 6/12 và bộ nhớ như `restore`;
       tôn trọng `keep`. Không có session đã lưu thì từ chối ("nothing to resume").
     - Kèm E3: `resume`/`handoff` nhận `--key` idempotent để cha thử lại sau crash không tạo bản thứ hai.
     - Test: model/thinking lạ từ chối trước khi tạo pane; `resume` mở lại đúng session và đúng model
       (đọc `agent start` args qua fixture Herdr); `resume` không có session từ chối; E2E: worker
     `provider_error` → `resume --model` → callback về đúng cha.
   - **Compactor lai cho Pi cha (spike)** — thay `session_before_compact` bằng một extension nhỏ của
     Herdgate (đã có `pi-inbox.mjs` làm nền): phần thuật toán từ **registry** (`[Delegated workers]`: id, vai,
     trạng thái, phán quyết, đường dẫn report) + file/commit kiểu pi-vcc (chặn kích thước, có `#N`) + **một**
     lượt LLM có giới hạn (≤1 500 từ) chỉ cho trạng thái/quyết định/bước kế tiếp, kèm dòng trỏ `results -a` /
     `recall`. Fail-open về Pi mặc định khi lỗi (F4). Đo: kích thước tóm tắt (hiện 35k–133k ký tự), số
     callback còn nhớ sau compact (hiện 0), chi phí một lượt LLM mỗi lần compact. Chỉ làm sau 0.16.0.
   - Thói quen vận hành hôm nay (0 dòng code): trước chuỗi delegate dài, cha chạy `/compact giữ danh sách
     worker đã giao (id, vai) và phán quyết` — `/compact <chỉ dẫn>` được Pi hỗ trợ chạy tay.
   - pi-vcc: chỉ thử trên phiên cha **mới** nếu muốn chặn phình, đo kích thước + số lần `results -a`/`recall`,
     hủy nếu thiếu trạng thái; `debug:false`. Lý do chưa cài: mục G (replay).
   - `recall` mở rộng: `--request <id>` để đọc theo request (hiện đọc cả phiên), tóm tắt usage/cost
     từng worker từ entry `usage` của JSONL, `changes` so với git khi dùng worktree (`base..HEAD`).
