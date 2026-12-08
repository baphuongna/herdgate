# DEV-LOOP — vòng phát triển tự vận hành của herdgate

> Protocol vận hành: mỗi vòng là **một chu kỳ SDD trọn vẹn**, không làm tạm bợ.
> Trạng thái vòng nằm ở cuối file này — lượt làm việc nào cũng đọc file này
> trước, nối đúng chỗ dừng, không hỏi lại user.

## Tự vận hành (auto-run)

- **Driver hiện tại = chính plugin shipped `dev.herdgate.loop`** (cutover
  C9): action `start` mở workspace `⚙ dev-loop`, boot pi với prompt
  `docs/DEV-LOOP/AUTO.md` (cwd = repo); event hook nudge vòng kế khi
  pane settle. State/log: `~/.local/state/herdr/plugins/dev.herdgate.loop/`
  (state.json: cycles/armed/paused; loop.log: mọi quyết định nudge).
- Mỗi vòng = 1 turn của cùng session pi trong pane đó (không còn
  `pi -p` headless mỗi vòng): 1 chu kỳ SDD trọn (spec → red → green →
  suite → commit → push) rồi dừng đúng 1 vòng.
- **Đóng băng**: action `pause` của plugin; resume: `resume`; dừng hẳn:
  `stop` (đóng cả workspace — đọc câu trả lời cuối trước khi stop). Từ
  C11c, `start` từ chối khi pane cũ còn sống bất kể status (done để lại
  đáp án trên màn hình — stop rồi start lại là một bảng sạch).
- **Nạp việc không mất pane (C20)**: action `kick` — resume + nudge NGAY
  (bypass cooldown một lần, +1 cycle); chừa khi pane `working|blocked`
  (`nudged:false`, không chen ngang), pane chết → exit 1 hẹn `start` lại.
- **Auto-resume (C20)**: config `watchFiles` (1–8 file TUYỆT ĐỐI, phải
  tồn tại — fail-closed): loop tự pause (`pausedBy:"auto"`) mà file đổi
  (mtime > pausedAt) → settle kế tự resume + nudge, cooldown vẫn giữ.
  `pausedBy:"owner"` (action `pause`) không bao giờ tự resume; `status`
  lộ `watchFiles`/`pausedBy`/`pausedAt`.
- Hệ driver cũ (systemd `herdgate-devloopd` + script
  `~/.local/bin/herdgate-dev-loop.sh`) đã **retired** (inactive/disabled,
  log dừng ở era PAUSE 03:47) — giữ làm khảo cổ, đừng khởi động lại khi
  chuỗi plugin đang chạy (double-drive).
- Guardrails AUTO.md: KHÔNG npm publish/tag (ghi `READY-TO-RELEASE`
  khi theme trọn — chủ sở liệu publish), KHÔNG đụng service/pane user,
  KHÔNG in token, đúng 1 vòng/lần.
- **Cycle audit (C18 — cơ chế, không chỉ lời)**: mỗi settle trước nudge,
  plugin đối chiếu git của `cwd` trong window vòng với các luật (bump
  version, tag mới, token commit — `AUDIT ok/VIOLATION` trong loop.log);
  vi phạm → giữ chuỗi (`auditHold`, không nudge) tới khi owner `resume`.
- Theo dõi: `tail -f ~/.local/state/herdr/plugins/dev.herdgate.loop/loop.log`;
  trạng thái: action `status` của plugin.
- **Backlog trống** (hết mục 🔄/queued, không nợ giao/nghiệm thu nào trả
  được ngay): vòng **no-op ngắn** — quét log sống (loop/gate/publisher)
  + 1 dòng Cycle Log `no-op — backlog trống`; KHÔNG săn theme ép;
  loop tự pause sau 2 no-op liên tiếp (ghi log `auto-pause`),
  resume vẫn là quyết định của owner.

## Nguyên tắc bất biến (mọi vòng đều chịu ràng buộc)

1. **SDD đủ bước**: spec (acceptance rõ ràng) → design (đụng wire thì nêu
   frame-budget) → tasks → **test trước (red)** → implement (green) → full
   suite → **verify sống trên máy thật** → commit nhỏ, mesage thật →
   release/tag chỉ khi vòng đó có chủ đề release → cập nhật Cycle Log.
2. **Gate rules**: `read` không ghi; `act` cần `allowAct`; `unknown`
   fail-closed. Mọi op reply phải vừa khung `maxPayload` 256KiB
   (wire-budget shrink loop là mặc định cho mọi op trả dữ liệu lớn).
2b. **Chính sách release (chỉnh sau phản hồi user 2026-11-23)**: KHÔNG bump
   version theo từng vòng nhỏ. Mỗi vòng vẫn commit + test + verify sống, nhưng
   version/npm/laptop-update chỉ chạy khi (a) trọn một **chủ đề lớn** đủ giá trị
   người-dùng (ghi trong Cycle Log là theme nào), hoặc (b) user yêu cầu, hoặc
   (c) hotfix bảo mật/sự cố đang cháy production. Cỡ vòng cũng vậy: gộp các
   việc nhỏ liên quan thành một theme (1 vòng = 1 chủ đề dùng được, không phải
   1 regex).
3. **Self-contained**: `plugin/server` + `plugin/mirror` không import ra
   ngoài shipped tree (`test/release-shape.test.ts` canh).
4. **Không đụng tài sản user**: pane/tab/workspace của user không thuộc
   sở hữu plugin (ownership-by-label `M:<paneId>`, workspace `🏠 <room>`).
5. **Không in owner token**; probe device phải revoke + dọn sau verify.
6. **Trung thực nghiệm thu**: ghi nhận cả cái không đạt; "chưa đạt" được
   ghi vào log thay vì bị bỏ qua.
7. Test đầy đủ: `TEST_PI_BIN=$(which pi) TEST_HERDR_BIN=$(which herdr) npm test`
   (baseline tại lúc viết: **299 pass / 0 fail**).
8. **Đĩa**: timer dev-loop có `ExecCondition` `scripts/disk-guard.sh /home 90`
   — `/home` ≥ 90% (số của `df`) thì chu kỳ bị **bỏ qua**, không tính lỗi
   (journal: `disk-guard … skipping`). Thấy dòng đó thì dọn trước, không chạy tay.

## Protocol một vòng (10 bước)

1. Đọc Cycle Log cuối → xác định vòng tiếp theo trong Backlog (không hỏi user).
2. Viết spec `docs/specs/<ngày>-c<N>-<tên>.md`: bối cảnh, tính năng, tiêu chí
   nghiệm thu (đo được), thiết kế, kế hoạch test, rủi ro.
3. Sinh thay đổi backlog nếu spec làm lộ điều mới.
4. **Test trước**: viết test mới, chạy targeted → xác nhận red đúng chỗ.
5. Implement tối thiểu theo spec.
6. Targeted green → full suite xanh tuyệt đối.
7. Verify sống: home (source, restart service đúng vai) và/hoặc laptop
   (npm, qua drive script: `HG_DRY=1` đọc trước, update `HG_WAIT=75`; `.setup` mồ
   côi >60s tự thu hồi (C1) — không xoá tay).
8. Commit (docs/impl tách commit), bump version + tag + npm publish nếu vòng
   có release; chờ `dist-tags.latest` flip (tarball còn 404 thêm vài phút)
   rồi mới drive update từ xa; E404 thì chạy lại.
9. Dọn rác probe (device revoke, temp file), cập nhật Cycle Log (đạt/chưa đạt).
10. Nếu còn giờ trong lượt: mở vòng sau từ bước 1. Dừng chỉ khi user báo dừng.

## Backlog (xếp hạng bởi PM — giá trị/ngày, rủi ro giảm dần)

| # | Vòng | Chủ đề | Giá trị | Trạng thái |
|---|------|--------|---------|------------|
| C13 | — | **Jobs/results phong phú** — chỉ khi có bằng chứng nhu cầu quan sát được; **EXCAVATION chọn lọc** vẫn parked; **multi-loop registry** (một plugin một loop — probe C10 phải bơm event tay) parked tới khi có nhu cầu thật hai loop song song | Tham khảo | parked |
| — | blocked | VPS cutover (việc user — `docs/plans/vps-cutover.md`); herdr > 0.9.5 lộ pid | — | blocked |

Hàng đã xong (24 hàng: C1–C12, C16–C27, trạng thái "✅ xong") chuyển xuống `DEV-LOOP/LOG-2026-12.md` §"Backlog đã xong — lưu 07/12" để DEV-LOOP.md giữ dưới 32 KiB (C19).

### Bài học C1 (nuôi vòng sau)
- Drive laptop: lệnh đúng là `herdgate update` (không phải `setup update`); flow transaction của setup-tui chết an toàn ở bước `check` trước khi đụng publisher — đã chứng minh trên máy thật.
- `$env:...` trong HG_CMD bị bash local expand — escape `\$` hoặc dùng single-quote quanh lệnh PS.
- Staged release giờ có package.json — mọi helper đọc metadata bản build đều theo đường đó.

### Bài học C2
- Port desktop sang kiến trúc poll phải soát lại mọi hằng số thời gian: grace 150ms tính cho RTT cục bộ thành "luôn contradiction" qua WAN — tham số hoá + bằng chứng sống mới đủ tin.
- Evidence là sản phẩm: header trust meter (`off 1/2`) khiến trạng thái tin cậy quan sát được, không phải đoán.

### Bài học C3
- Review read-only tách commit với fix — audit trail giữ được "tôi thấy gì" trước "tôi đổi gì".
- Lớp bug "reply tự giết socket publisher" lặp lại lần 3 (file.read → giờ panes) — mọi op trả danh sách phải có cap mặc định; cân nhắc invariant test chung ở C5.

### Bài học C4 (phản hồi user)
- Version không phải tiến độ: 5 bump/ngày là nhiễu (npm flip chờ 2-3 phút mỗi lần, laptop update mỗi lần). Release theo chủ đề người-dùng, việc nhỏ nằm gọn trong theme.
- Vòng nhỏ chỉ hợp lệ khi nó là bước NHỎ trong chủ đề lớn (như C3 review là bước của chủ đề ổn định).

### Bài học C7
- Zombie là trạng thái "alive": child spawn detached+unref mà không có exit listener sẽ thành zombie khi chết, `kill(pid,0)` vẫn trả sống — poller tưởng publisher sống mãi. Mọi supervisor phải reap (giữ exit listener); signal-alive không phân biệt được zombie.
- Pidfile trễ một chu kỳ poll là hợp lệ về mặt thiết kế — test phải chờ "pid ĐỔI" chứ không phải "pid alive", nếu không sẽ giết zombie và đếm nhầm số death.

### Bài học C8–C16 (đã lưu — nguyên văn ở `docs/DEV-LOOP/LOG-2026-11.md` §“Bài học C8–C16”)

- C8 pid-liveness trên Windows là lời nói dối → heartbeat; lock biến mất vẫn là một lớp chết. C10 trạng thái tác tử là quan sát, không phải lời khai; một plugin-id = một state = một loop. C11 `pi @file` là một ARGUMENT đường dẫn; release để lại cây sạch. C11b drive laptop qua `herdr --machine`; `pane send-text` không kèm Enter; scrub secret theo tên key là chưa đủ. C11c "done" ≠ "gone"; tài liệu vận hành là code. C11d manifest digest trên bản archive; công cụ verify ra đời trước khi cần. C11e artifact deploy ≠ source chạy; rehearsal state-thật × artifact-thật. C12 bridge là streaming client; env TUI cấp cho plugin action; BOM trong config Windows. C13 hai trục presence khác nhau. C11f atomic write không tự healing phía rác. C16 presence là BA câu hỏi; "dọn sạch" kiểm bằng cái đo được (PORT FREE).

### Bài học wave C17–C21 (subagent glm-5.3-flash max ×5, reviewer gộp)
- **Tối đa 3 subagent song song** trên một API key (zai trả 429/1302 khi 5 cái sinh cùng lúc). Receipt `failed` KHÔNG có nghĩa agent bỏ cuộc — tìm DONE marker trong session trước khi `continue`; `task.mjs continue` chỉ nhận khi agent idle.
- Brief phải yêu cầu **test là bất biến bền**, không ghpin trạng thái một lần ("exactly N rows", "pre-split count") — vòng kế sẽ đỏ suite và BLOCKED loop.
- Reviewer: sau mỗi lần giải conflict chạy `node --check` + test rồi mới `rebase --continue`, chain bằng `&&` — lần này dùng `;` nên file thiếu `}` vẫn lọt tới nhánh tích hợp (sửa trong cùng phút).
- DEV-LOOP.md: **Cycle Log là bảng ở CUỐI file** — vòng mới thêm dòng vào cuối bảng (không chèn sau backlog).

### Bài học wave 3 (SDD với subagent, C23)
- **Spec do PM viết, subagent phản biện TRƯỚC khi code**: critic read-only bắt 3 BLOCK trong spec của chính PM
  (spawn kép cùng id; hàm dùng chung `process.exit` không trả lý do; **đếm kép `noopStreak`** → auto-pause chỉ sau
  1 no-op). Một vòng critic (~5 phút) rẻ hơn một vòng fix sau merge.
- **Read-only ép bằng cấu hình**: `pi --tools read` cho critic/reviewer (bài học "structure over instruction");
  bằng chứng cho reviewer là **file** (diff + log test controller tự chạy), không phải "đọc pane".
- **`herdr agent wait <pane> --until idle --until done --timeout …`** (cờ lặp, không dùng dấu phẩy) thay poll.
- **Hook herdr chạy với env runtime của herdr**: một plugin id = một state dir. Loop scratch với state dir riêng
  nhận được `start` nhưng **mọi event** đi vào state thật → im lặng. Nghiệm thu sống phải dùng thể hệ thật
  (dừng → mượn → khôi phục). Unit test với stub là tầng duy nhất kiểm được cấu hình tách biệt.
- `pgrep -f '<pattern>'` tự khớp chính pipeline — kiểm rò rỉ tiến trình bằng `ps` + lọc, sau khi pipeline thoát.
- Critic còn chỉ ra `plugin/server/index.mjs` dùng `new URL(...).pathname` → C24.

### Bài học C24 — restart một unit: liệt kê cả `cgroup.procs` trước

- 05/12: restart `herdgate-home-tui` để lên 0.16.6, em chỉ đếm tiến trình con khớp mẫu (`remote-client-bridge`, `mobile-tui-core`) rồi báo "3 phiên". Systemd kill cả cgroup; Herdr server của máy (7 spaces, 9 panes) nằm trong đó vì remote client của điện thoại tự start `herdr server` làm con của bridge → chết cùng, mọi tiến trình trong pane mất (server tự lên lại sau 23 s, layout hồi phục). Luật: trước mọi `systemctl restart` trên hạ tầng thật, in `cgroup.procs` của unit và đọc hết — con của con (bridge → server → pane) là của unit. Đã áp `KillMode=process` cho cả hai unit publisher (09:25, đo 13/17 tiến trình sống qua restart — §14.O.2).

### Bài học C25 — chạy test trong pane Herdr: env là của publisher thật

- 05/12 (sau 11:20): `npm test` ở gốc treo > 900 s; chạy từng file thì `self-path` và `publisher-watchdog` treo, `agents-plugin` chỉ là chậm. Nhân: phiên agent này chạy trong một pane do Herdr server mở, và server đó do `remote-client-bridge` của publisher start lại lúc 09:12 (C24) → **mọi pane kế thừa env của publisher thật**: `HERDGATE_PUBLISHER_CHILD=1`, `HERDR_PLUGIN_STATE_DIR`/`CONFIG_DIR` trỏ vào state thật, `HERDR_PLUGIN_ID`, `HERDGATE_PI_WORKER`… Với `HERDGATE_PUBLISHER_CHILD=1`, hook `serve` của test chạy thẳng `publisherLoop()` trong tiến trình của nó thay vì sinh supervisor rồi thoát → không bao giờ exit. Luật: mọi lệnh test/verify từ pane Herdr chạy trong env sạch — sandbox `check.sh` (`bwrap --clearenv`) hoặc `env -i PATH HOME LANG` — và không bao giờ tin kết quả chạy với env kế thừa. Lần này không đụng state thật (file mới nhất trong `~/.config/herdr-app/herdgate` là 11:11, của chính publisher; ba unit thật giữ nguyên pid, 0 restart). Việc mở: herdgate nên dọn env khi start `herdr server` từ bridge, để pane của người dùng không mang `HERDGATE_*` của publisher (chưa làm, chờ chủ repo).
- 07/12 02:03: **mắc lại.** `run.sh` nghiệm thu G2-3b dùng `export PATH=… HOME=…` thay `env -i` → cả bộ 15 phút rác: `plugin.test.ts` #522 `Cannot read properties of undefined (reading 'replace')`, `publisher-watchdog` treo ở test đầu (hook `serve` mang `HERDGATE_PUBLISHER_CHILD=1`, ppid là tiến trình test). Nhận nhanh: `tr '\0' '\n' </proc/<pid>/environ | grep HERDGATE`. Luật: script chạy test gọi `env -i …` **ở từng lệnh**, không `export`.

### Bài học C26 — suite bấm một hàng menu phải đợi hàng enabled

- 06/12 (O5b-3b): `s5-workbench :368` flake 2–15 % trông như app lỗi. Thật ra helper `item()` bấm theo nhãn không đợi: sau một write, Explorer giữ `busy` ~45 ms (`WorkspaceTree.tsx:312–325`), mọi hàng ghi `aria-disabled` → click rơi im lặng. Cha đo 13 lần rồi đổ lỗi cho thay đổi của worker (p ≈ 0,23) và đoán sai nguyên nhân ("menu đang đóng") — worker chứng minh bằng trace + A/B ≥ 20 mỗi bên (gộp p = 0,71) + ép fixture trả chậm 250 ms (cũ 15/15 fail, sửa 15/15 pass). **Luật:** helper menu chuẩn = trước khi mở, đợi menu cũ đóng; khi pick, đợi hàng hiện VÀ không `aria-disabled`; sau pick, đợi menu đóng. Trước khi kết luận "do thay đổi của mình": A/B đủ lớn, cùng điều kiện, và một chứng minh tất định.

### Bài học C27 — `exit 0` không phải bằng chứng; timer `unref()` + `await` = thoát im lặng

- 06/12 (mở cửa sổ 0.16.10): `deploy.mjs` exit 0 sau 6 s, không một dòng verify, không deadline. `verify-public` đợi tunnel bằng `setTimeout(...).unref()`; GET đầu lỗi → event loop rỗng → Node thoát **mã 0** (qua `main().then`) hoặc 13 (top-level await). Vòng warm-up 20 s có từ `a1387c38` **chưa từng chạy**; test cũ tiêm `sleep` riêng nên không thấy. Luật: sau lệnh deploy/cài đặt, **đọc từng dòng kết quả** (12/12) chứ không tin exit code; test cho timer unref'd phải chạy với timer mặc định trong tiến trình con.

### Bài học C28 — `agents install` copy cả checkout: chỉ cài từ cây sạch, so bundle với `git show`

- 06/12 11:56:26: `install` copy `plugin/agents/**` từ checkout **như nó đang là lúc đó**; worker O7-3 đang chạy ghi file đầu tiên 11:56:29–38 — muộn 3 giây nữa là code chưa duyệt thành bundle `enabled`. Luật: (1) chỉ install khi `git status --porcelain plugin/agents` rỗng (hoặc từ worktree sạch tại commit đã nhận); (2) sau install so từng file bundle với `git show <sha>:…`, không so với checkout; (3) hook của worker đang chạy dùng bundle mới ngay — code mới có hiệu lực trên máy trước khi ai đo trên máy.

### Bài học C29 — vòng chờ `while pgrep -f "<tên>"` tự khớp chính lệnh của mình

- 06/12 13:21 (nhận thu O7-4a): các cổng đã xong từ 13:21:10 nhưng lệnh của Cha chờ `while pgrep -f "hv-o74a-accept/run.sh"` — chuỗi lệnh của chính vòng chờ chứa đúng tên đó nên `pgrep` luôn thấy một tiến trình, vòng không bao giờ thoát; chủ repo phải can thiệc sau 22 phút. `timeout 1500` có đặt nhưng quá dài, và không cứu được vòng vô hạn. Luật: không bao giờ chờ bằng `pgrep -f` cùng tên với lệnh đang chạy; script nền tự ghi dòng `== end` rồi Cha đọc file log bằng lệnh ngắn có timeout ≤ 60 s; nếu cần chờ tiến trình thì `tail --pid=<pid> -f /dev/null` với timeout ngắn, hoặc chia nhỏ lệnh.

### Bài học C30 — khởi động cổng trong nền: tách khỏi chuỗi `&&`, chỉ tin khi có file log

- 06/12 15:38 (nhận thu O7-4b): `grep -c … && git status … && nohup run.sh > run2.log &` — `grep -c` trả 0 nên cả chuỗi `&&` dừng trước `nohup`, nhưng lệnh phía sau vẫn in "started": Cha tin cổng đang chạy, ~90 giây sau mới thấy không có `run2.log`. Cùng hồi: nhãn "mutant verify exit 1" thực ra là exit của `grep -c`, lệnh verify không hề chạy. Luật: lệnh khởi động nền đứng một mình; chỉ tin khi file log tồn tại và có dòng `== start`; chuỗi `&&` mà một mắt xích fail thì những lệnh sau **không chạy** — đọc exit của đúng lệnh cần đo.

### Bài học C31 — không `systemctl cat` một unit có `Environment=`: giá trị bí mật lọt thẳng vào phiên

- 06/12 ~15:55 (dọn các mục chờ quyết theo "theo khuyến nghị"): để biết gate khởi động thế nào, Cha chạy `systemctl --user cat herdgate.service` → output mang nguyên dòng `Environment=HERDGATE_ACCOUNT_TOKEN=…` vào phiên (transcript Pi **và** nhà cung cấp mô hình). Token đó là danh tính **chủ tài khoản** trên gate (`gateway.ts:952` "the owner (account token) or a paired device"): ai có nó là chủ account trên mọi host. Luật: với unit có `Environment=`, chỉ đọc tên biến (`systemctl --user show -p Environment <unit> | tr ' ' '\n' | cut -d= -f1`) hoặc lọc `ExecStart|WorkingDirectory`; không `cat` unit; giá trị đã lọt phiên thì báo chủ repo ở dòng đầu và xoay ngay khi được duyệt.

### Bài học C32 — `agents verdict` không gỡ khỏi danh sách chờ; chỉ `retire` (có kết quả kiểm được) mới gỡ

- 06/12 16:00 (dọn "20 câu trả lời đang chờ" theo "dọn kết quả"): Cha đã đề xuất `defer — dọn lịch sử` ×20; ghi xong danh sách vẫn 20, ghi thêm `accept (hành chính)` vẫn 20. Đọc `plugin/agents/server/control.mjs` (~1178–1200): `retire` đòi đúng request, cha là hội thoại Pi gốc, `delivery.phase === "accepted"`, có `reportPath`, `result.status` trong `RETIRABLE` → 7/20 gỡ được, 13 bản ghi cũ 01–04/12 (kết thúc `interrupted`/`response_observed`, không có kết quả kiểm) đứng chờ mãi. Không sửa tay registry. Việc theo dõi: cho `retire` ghi `retirement.closed` khi worker đã đóng và cha đã chấp nhận.

### Bài học C33 — thư mục bị bỏ qua (dist/) thì `git status` không nói gì; kiểm bằng đường dẫn tuyệt đối

- 06/12 17:08 (nhận thu O8-1): sau `cd /tmp/hv-o81-accept`, Cha đọc `stat herdview/dist/index.html` (tương đối) → "No such file", suýt báo dist mất; cùng lúc "dist untouched: 0 lines" của `git status --porcelain herdview/dist` vô nghĩa vì `dist/` nằm trong `.gitignore`. Đúng: `stat /home/bom/source/herdgate/herdview/dist/index.html` (15:48:39, 612 file).
### Bài học C34 — bộ test gốc ghi đè `herdview/dist` từ tree làm việc; chỉ tin dist sau khi đối chiếu sha với bản dựng từ snapshot sạch

- 06/12 23:23 → 07/12 00:20: `test/npm-pack-boot.test.ts:47` chạy `npm pack` không `--ignore-scripts` → `prepack` (`package.json:22`) → `build:view` (`:16`) → `vite build` thẳng vào `herdview/dist` của checkout, kể cả tree đang sửa dở. **Đã sửa:** test `npm pack` trong **bản sao** cây (`git ls-files -co --exclude-standard` → thư mục tạm, hai `node_modules` symlink) — đỏ → xanh, cả bộ không còn ghi đè. Luật: (1) tin dist chỉ sau khi đối chiếu sha với bản dựng từ `git archive <sha>`; (2) khi cần dist giữ nguyên, không chạy cả bộ gốc, hoặc đối chiếu lại sha sau đó; (3) trước khi mở cửa sổ công khai / `herdgate view`, kiểm sha của dist; (4) ghi vào báo cáo mtime + sha, không ghi theo trí nhớ; (5) `dist/view-runtime` không còn được bộ test dựng lại ngẫu nhiên — sau khi đổi `herdview/server/**` hay `adapter/**`, chạy `npm run build:view` trước khi `herdgate view` từ checkout; (6) **lỗ phát hành** [Đ 07/12 03:30, đo trên `git archive b15f972e`: `build-release.sh` cũ cho gói 215 file, 0 `herdview/dist`]: `npm pack --ignore-scripts` bỏ `prepack`, nên script phát hành phải tự dựng **cả hai** `build:cloud` và `build:view` trước khi đóng gói — **đã sửa `b96bdacf`** (+ test `cloud-release` chạy script trong bản sao cây: RED → GREEN ×2, mutant chết); 0.16.10 trên registry đủ file chỉ nhờ đóng từ cây đã có dist. Diễn biến đầy đủ: `docs/DEV-LOOP/LOG-2026-12.md` §"Bài học C34 — nguyên văn".

### Bài học C35 — trần toàn cục phải có trần theo thứ kẻ tấn công không tự tạo được; mutant "chết" vì treo không phải bằng chứng

- 07/12 00:45 (nghiệm thu G2-3a): trần 2 socket/kid và 5 đề nghị/kid đúng luật, nhưng **khoá là miễn phí** — một địa chỉ tạo
  256 khoá là giữ hết 256 slot toàn cục. Sửa: trần theo địa chỉ (4 socket đề nghị, 2 offer đang mở) → `busy`, không strike; test
  riêng; test trần cũ cho mỗi trình duyệt một địa chỉ riêng. Luật: mỗi trần toàn cục hỏi "kẻ tấn công có tự tạo được đơn vị đếm
  không?" — có thì thêm trần theo đơn vị không tự tạo được (địa chỉ, thiết bị đã xác thực).
- Mutant qua `spawnSync(node --test)` có pipe **treo** (ETIMEDOUT, chỉ in "TAP version 13") và báo "26/26 killed" giả; chạy lại
  qua bash + `timeout` + file log + `--test-reporter=tap` mới ra 23/26 thật. Luật: mutant chỉ bị giết khi có dòng `not ok` mang
  tên test; exit 124/hang/không có TAP là "chưa biết".
- Test fail 2/5 lần chạy riêng, **mỗi lần một test khác nhau**, ở file không đổi (plugin spawn, 30 s) → lệch tải (worker khác
  đang chạy cùng máy), không đổ cho thay đổi đang nghiệm thu: kiểm file có trong diff không, plugin có import file đã đổi không.

### Bài học C36 — giờ ghi vào hồ sơ phải đọc từ đồng hồ, không ước lượng

- 07/12 01:21: Cha ghi "nghiệm thu 01:35", "gửi 02:10"… vào G2-plan, hợp đồng, README, brief khi đồng hồ ở 01:14–01:21
  (sửa tiến ở `68591d27`; cửa sổ đo trong thông điệp `a8802936` không sửa mà không viết lại lịch sử). Luật: trước khi ghi
  giờ chạy `date` / `git log --format=%ci`; khoảng đo lấy mốc từ dòng "suite started" trong log, không từ trí nhớ.

### Bài học C37 — xét mỗi thay đổi trên đúng đơn vị nó thay đổi; thay đổi phụ thuộc mạng không đo được trên loopback

- 07/12 03:42–05:03 (O8-3d): brief của Cha đặt luật giữ "VI lạnh FCP −≥20 ms median" **đo trên loopback** cho một thay đổi chỉ
  chuyển một request từ tuần tự sang song song. Trên loopback chunk VI tải trong ~6 ms → không cách nào đạt 20 ms; worker đo
  −3/−7, đúng luật nên hoàn nguyên dù cơ chế chạy. Cha đo lại: loopback −7/0; **profil 40 ms/yêu cầu + 20 Mbps: VI −82/−66 ms
  (11/11 cặp tốt), EN +8/+3**. Luật: luật giữ phải kèm **profil đo** phù hợp với cái thay đổi (mạng → proxy có độ trễ/băng
  thông, gọi tên con số); loopback chỉ là kiểm không hồi quy. Bản vá giữ `299d3619`.

### Bài học C38 — view thành lazy: chạy lại mọi suite đi tới view đó

- 07/12: O8-3c làm `MachinesView` lazy, nghiệm thu chạy 12 suite (không có `share`) → tới lúc phát hành 0.16.11 `share` fail 3/3 (bấm nút ngay sau khi đổi tab; nút đến sau 0,3–1,0 s cùng chunk). Sửa `82baa94b`.
- Luật: lát cắt đụng cách một view tải thì `grep -l` tên view trong `test/ui`, chạy **tất cả** suite khớp; suite vào view lazy phải `until(...)` trước khi bấm.

### Bài học C39 — hết hạn mức nhà cung cấp: nêu đích danh `billing`, `send` thay `resume`, cả hai hết thì dừng và hỏi

- 07/12 13:52–14:29 (gửi O8-3f): zai trả 429 lớp `billing` → rơi vào `*` của chính sách; `resume` không có `--on-error`; hai nhà cung cấp cùng hết, model thứ ba được đổi ngay trong pane.
- Luật: chính sách mặc định nêu `billing:stop` tường minh và đọc `resetAt` để hẹn; cần chính sách khi mở lại worker thì `close` → `model` → `send`, không `resume`; cả hai nhà cung cấp hết → **dừng và hỏi**, không tự chọn model khác. Nguyên văn: `LOG-2026-12.md`.

### Bài học C40 — công cụ đo phải tự chặn; mutant phải chết ở mức tiến trình

- 07/12 O8-3f: 6/7 mutant sống với exit 0 (nhầm build, tải không tới, cửa sổ 1 s, 0 chu kỳ, PSS pid lane, mẫu chỉ `keyup`).
- Luật: cổng chạy sau khi raw đã ghi, exit 3 riêng; mutant sửa mã lane rồi chạy lane thật mới tính; record lành phải qua hết cổng; file kiểm không chứa đường dẫn máy ai. Bản đầy đủ: `LOG-2026-12.md`.

### Bài học C41 — định nghĩa mẫu lấy từ đặc tả API; chứng minh đúng phép đo bằng kênh độc lập

- 07/12: mẫu `keyup` (brief của Cha) thấp hơn `keydown` cùng phím 1,8–3 lần; heap/render đo trên `herdview/dist` thay `<build-dir>`.
- Luật: một tương tác = một `interactionId`, mẫu = entry lớn nhất; lane ghi sha tải qua HTTP == đĩa == server in. Bản đầy đủ: `LOG-2026-12.md`.

### Bài học C42 — thinking max → `response_limit` trước khi viết; test không phụ thuộc vị trí checkout

- 07–08/12: deepseek-v4.1-flash `--thinking max`: 3/3 worker mới gửi đều có lượt **chỉ thinking 16 384 token → `response_limit`**, không viết file nào (hai worker chết 2 lần liên tiếp, cây sạch). Chữa: đóng worker → `agents model <id> --thinking high` → `send` lại **bước nhỏ, viết file trước rồi kiểm** → 2/2 viết ngay trong ~1 phút. `send` bị từ chối khi kết quả cũ còn xếp hàng cho phiên cha: chờ callback rồi gửi.
- Request chết không có reply: `forget` (0.12.1) gỡ khỏi hàng chờ; lượt cha tự ngắt xem C46.
- Test lấy checkout thật làm fixture sẽ đỏ ở clone nghiệm thu dưới `/tmp` (C40 cần cả **vị trí repo**): tiêm `tmpRoot`, không tạo thư mục tạm trong repo.

### Bài học C43 — nghiệm thu bằng `--only` không thay bộ đủ: suite không ai chạy lại thì đỏ im lặng

- 08/12: từ O9-2 (`4d854704`) mỗi lát nghiệm thu bằng `verify --only <suite>`; `roster-firefox.mjs` (chỉ cho 4 đọc, không tính `agents.review` board đọc lúc mount) đỏ 2/2 ngay khi chạy riêng mà 6 lát sau không ai thấy — tới khi D2 cho cổng chạy `verify-full` trên commit thật.
- Luật: lát nào đổi view/route/đọc lúc mount thì trước khi gọi xong chạy `verify.mjs` **đủ bộ** một lần trên clone sạch (≈ 5,5 phút), không chỉ các suite lát đó chạm; `--suites` của cổng là nơi bộ đủ phải xanh.

### Bài học C44 — đọc đồng bộ trên vòng sự kiện của bridge: thứ chờ được thì treo được; chứng minh "không chặn" phải ở tiến trình con

- 08/12 (O9-4): mutant bỏ cổng "chỉ file thường" làm `openSync(O_RDONLY)` chờ trên một FIFO — bridge thật treo vĩnh viễn, và bộ test cũng vậy: timeout của `node:test` là một timer trong cùng tiến trình nên không bao giờ tới (Cha đợi 900 s).
- Luật: đường đọc đồng bộ phục vụ bridge phải loại **trước** mọi thứ có thể chờ (FIFO, socket, thiết bị, file quá khổ) bằng `stat` trước `open`; test chứng minh "không chặn" thì chạy đoạn đọc trong tiến trình con với hạn giết, không tin timeout trong tiến trình.

### Bài học C45 — fixture lấy ngữ pháp từ dữ liệu thật

- 08/12 (O9-5): con trỏ mang `deployId` của CLI (`gate@2574867`, có `@`); fixture worker dùng `dep_1` nên regex thiếu `@` lọt 10 mutant — phân trang thật dừng im lặng.
- Luật: giá trị do tiến trình khác sinh (CLI, kho, file) → đọc mẫu thật, chép đúng dạng kể cả ký tự đặc biệt.

### Bài học C46 — lượt gõ tay trong pane worker không để lại vết

- 08/12 (O9-6a): request cũ đã có result thì `observeRequest` (`control.mjs:203`) không nhìn nữa → gõ tay trong pane worker = không request/report/callback. Đổi thinking = close → resume; kết quả "bị ngắt" chờ vào phiên cha, `send` chặn tới khi callback. Luật: giao bằng `send`/`resume`, không gõ tay; A2 (`adopt`) sẽ theo dõi lượt gõ tay.

## Cycle Log (các vòng gần đây — dòng mới nối vào cuối bảng này; lịch sử đầy đủ: docs/DEV-LOOP/LOG-2026-12.md ([mở bản lưu](DEV-LOOP/LOG-2026-12.md)) và docs/DEV-LOOP/LOG-2026-11.md ([mở bản lưu](DEV-LOOP/LOG-2026-11.md)))

| Vòng | Ngày | Kết quả | Commit/Tag | Ghi chú nghiệm thu |
|------|------|---------|------------|--------------------|
| feat | 2026-12-08 | ✅ **O9-6a chuỗi số liệu** (worker `8fa33d8c`, **max** — deepseek-flash mặc định max từ 14:25): `metric.series` do adapter trả lời, đếm dòng mốc O9-5 theo ngày + `zone`; `null` ≠ 0, `complete:false` = "≥ n", không cursor, không UI. | `eb2eb927` | Clone `0c1930bc`+8: `tsc` 0; unit 1191 = 1190/0/1; root 789 = 773/0/16; `verify` 39/0/3 ×2; mutant 24/24; probe thật 12 ngày 0 sai lệch. Lượt cuối chủ repo gõ tay → không callback (C46, A2). **Chưa:** socket Herdr thật, UI. Contract §12. |
