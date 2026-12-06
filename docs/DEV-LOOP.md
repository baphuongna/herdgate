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
| C1 | v0.9.43 | **Operability pack** | Cao | ✅ xong |
| C2 | v0.9.45 | **Predictive echo enable path** | Trung bình–cao | ✅ xong |
| C3 | v0.9.46 | **Security pass STRIDE** surface mới | Cao | ✅ xong |
| C4 | v0.9.47 | **Cadence thích ứng** (sysmon khi herdr lộ pid) | Trung bình | ✅ xong (sysmon vẫn chờ pid) |
| C5 | v0.10.0 | **Fleet control từ PWA** (theme 2b đầu tiên) | Cao | ✅ xong |
| C6 | — | **Review loop trọn vòng** (client-only) | Trung bình | ✅ xong |
| C7 | — | **Publisher watchdog** (serve path tự chữa) | Cao | ✅ xong |
| C8 | — | **Windows TUI publisher watchdog** (lock run-id riêng — nối theme C7) | Trung bình–cao | ✅ xong |
| C9 | — | **Loop như tính năng shipped** (`plugin/loop/` — shipped, live) | Cao | ✅ xong |
| C10 | kế tiếp | **Loop nudge arming** (bug sống của theme C9 — nudge lúc sinh) | Cao | ✅ xong |
| C11 | — | **Loop boot path Windows** — boot POSIX-only `cd X && pi "$(cat Y)"` trái manifest `windows`; laptop user sẽ hỏng ngay khi start. Fix: dòng boot không chứa cấu trúc shell (cwd qua tab.create, prompt qua `pi @file`) + `bootCommand` override | Cao | ✅ xong |
| C12 | kế tiếp | **Loop sống trên Windows (verify)** — laptop ĐÃ lên 0.12.0 (hello 09:23:53Z, tự/user update): còn đúng 1 việc — link plugin/loop trên laptop herdr + probe thật maxCycles=1 qua event thật (lane ssh edge như C11b) | Cao | ✅ xong |
| C13 | — | **Roster phân biệt publisher-alive vs client-online** — bằng chứng sống 2026-11-23: operator đọc 0/6 online thành "laptop mất kết nối" và điều tra nhầm hàng chục phút, trong khi publisher connected + supervised + hostInfo tươi; ssh-probe vừa kết nối cũng hiện offline | Trung bình–cao | ✅ xong |
| C16 | — | **Presence cho mobile native leg** — bằng chứng sống 2026-11-23 tối: owner xác nhận app mobile TUI đã VÀO ĐƯỢC laptop (sau C14+C15), nhưng roster gate vẫn hiện `app mobile offline, legs []` — presence web leg không đếm mobile native (agent-ws + ssh channel) | Trung bình–cao | ✅ xong |
| C17 | — | **Loop tự pause sau K no-op liên tiếp** (chi phí không có trần — no-op mỗi ~60s vô hạn) | Cao | ✅ xong (wave subagent) |
| C18 | — | **Cycle audit** — guardrail bằng cơ chế (git window: bump/tag/token → `auditHold`) | Cao | ✅ xong (wave subagent) |
| C19 | — | **Cycle Log tách theo tháng** — DEV-LOOP.md 51KB → 28KB, tripwire ≤32KiB | Trung bình | ✅ xong (wave subagent) |
| C20 | — | **`kick` + auto-resume khi backlog đổi** (`watchFiles`, `pausedBy` owner/auto) | Trung bình–cao | ✅ xong (wave subagent) |
| C21 | — | **Device op `loop.status`** — loop hiện diện từ client (read-only, capped) | Trung bình | ✅ xong (wave subagent) |
| C22 | — | **PWA hiển thị `loop.status`** — C21 để ngở: thêm 1 dòng trạng thái loop cạnh worker (`$("worker")`), allowlist tường minh trong app.js + test/web.test.ts; mobile: KHÔNG thêm verb ssh | Trung bình | ✅ xong |
| C23 | — | **Cooldown loop hoãn nudge, không bỏ rơi** (liveness: settle < 60s sau nudge → im lặng vĩnh viễn) — SDD 3 vai: critic → implementer → reviewer | Cao | ✅ xong (wave 3 subagent) |
| C24 | kế tiếp | **SELF path qua `fileURLToPath` ở `plugin/server/index.mjs`** — supervisor còn dùng `new URL(...).pathname` (hỏng Windows: `%20`, `/C:/`), phát hiện khi làm C23 (F7) | Thấp | ✅ xong (owner verify laptop) |
| C26 | kế tiếp | **Trần chuỗi work — `workPauseAfter`** (C17 chỉ đếm no-op; chuỗi work tự sinh việc = chạy mãi, không trần chi phí): N chu kỳ work liên tiếp → auto-pause `pausedBy:auto` như C17; no-op xen giữa reset streak; `unknown` không đụng streak (không phạt bằng đoán); config `workPauseAfter`, chọn default có lý lẽ (gợi ý 0=tắt mặc định + dev-loop thật đặt ~12, hoặc mặc định ≥16) — test đối xứng `noopPauseAfter` trong loop-plugin | Trung bình | ✅ xong (default 0; dev-loop thật = 12) |
| C27 | kế tiếp | **Helper SDD cho loop + dogfood** — `experiments/pi-spawn/sdd.mjs`: spawn vai read-only (critic/reviewer) + `herdr agent wait` + đọc câu trả lời cuối từ session jsonl + close, ép 1 subagent/lúc; test kèm; vòng C27 tự chạy qua cổng VỪA (critic + reviewer thật) để chứng minh pipeline AUTO.md v2 | Trung bình | ✅ xong (dogfood 3 round reviewer) |
| C13 | — | **Jobs/results phong phú** — chỉ khi có bằng chứng nhu cầu quan sát được; **EXCAVATION chọn lọc** vẫn parked; **multi-loop registry** (một plugin một loop — probe C10 phải bơm event tay) parked tới khi có nhu cầu thật hai loop song song | Tham khảo | parked |
| — | blocked | VPS cutover (việc user — `docs/plans/vps-cutover.md`); herdr > 0.9.5 lộ pid | — | blocked |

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

## Cycle Log (các vòng gần đây — dòng mới nối vào cuối bảng này; lịch sử đầy đủ: docs/DEV-LOOP/LOG-2026-12.md ([mở bản lưu](DEV-LOOP/LOG-2026-12.md)) và docs/DEV-LOOP/LOG-2026-11.md ([mở bản lưu](DEV-LOOP/LOG-2026-11.md)))

| Vòng | Ngày | Kết quả | Commit/Tag | Ghi chú nghiệm thu |
|------|------|---------|------------|--------------------|
| ops | 2026-12-06 | ✅ **Cài bundle + push** (chủ repo: "được theo khuyến nghị", "push"): `agents install` 11:56:26 → `bundle-8b73faee…` = HEAD `6ad0299f` 21/21 file; `trace`/`verify --attach` chạy thật (gate O5b-3b → `131dccad` `partial`); push `595dceb1..6ad0299f`; `docs/research/…crossdesk` = của đội bảo mật/tối ưu gate cloud, không đụng | `6ad0299f` | Suýt cài code chưa duyệt → C28. Loader Pi cần reload phiên. |
| feat | 2026-12-06 | ✅ **O7-3:** HandoffEvent — `handoffs.mjs` thuần, `handoffs` trên `history` (JSON, văn bản, `--since`), web `toSubagentHandoffs` + biên, adapter bọc `{events, handoffs}` | `4341d2b7` | Cùng worker (28 phút). Cha đo: agents 147/147, herdview 888/891 (2 fail cũ), Firefox pass; **bản sao registry thật + script độc lập: 173/173 worker, 843 cạnh trùng**, dòng cũ không đổi. Lệch nhận: `at` nullable, `delivery_waiting` cần `result`, `taken_over` giữ workflowId cũ. Cần install (cây sạch) + push; rồi O7-4. |
| feat | 2026-12-06 | ✅ **O7-4a:** panel Subagents thuộc về MỘT request — bộ chọn request, `agents.report {id, requestId}`, bỏ kết quả muộn, `EvidencePanel` + `RunMetrics` (thuần `evidence-model.ts`), phone `Segmented [Báo cáo \| Kiểm chứng]`, suite Firefox `evidence` mới | `db94c85b` | Cùng worker (28 phút). Cha đo: herdview 899/902 (2 fail cũ), Firefox evidence/s4-agents/fleet pass; số thật qua biên web trùng CLI (100 lượt, 19,088 M token, $5,5387). Cha sửa red→green: hàng Model/Nhánh của request cũ lấy của request hiện tại. UI đi theo bản herdview (không cần `agents install`); chờ push + build để xem; rồi O7-4b (RunTimeline + HandoffLanes). |
| feat | 2026-12-06 | ✅ **O7-4b:** RunTimeline (`agents.timeline`, đọc lười, "Thêm" theo con trỏ, không vẽ 0, trần 500) + HandoffLanes (`history.handoffs`, lane Cha \| worker \| nhận bàn giao, cờ không giờ, "chưa xác nhận liên kết") sau chỉ số trong panel Subagents, phone 3 tab, 62 khoá i18n vi/en, 21 test node + suite `evidence` mở rộng | `711a1cb3` | Lần gửi 1 `7ebbe0bd` dừng vì **billing của provider** sau 41 giây (chưa viết code); chủ repo nạp hạn ngạch → gửi tiếp trên cùng phiên (`4e3dd377`, 26 phút, 123 lượt, $4,2722). Cha đo: tsc sạch, herdview 920/923 (2 fail cũ), Firefox evidence/s4-agents/fleet pass, dist không đổi; dữ liệu thật 200/247 mốc, 29 cạnh = ước độc lập. **Cha tự sửa 5 lỗi** (con trỏ không thuộc request → treo/mất trang đầu; "Thêm" thất bại im lặng; lý do dừng trang sau bị nuốt; trần 500; chiều takeover) red → green + mutant. Chưa kiểm: UI thật qua bridge, reader, 500 mốc. Chưa push, chưa build. |
| ops | 2026-12-06 | ✅ **Push + build dist O7-4b** (chủ repo: "đồng ý"): pre-check (0 binary, 0 file ngoài `herdview/` + `docs/`, `plugin/**` không đổi → không cần `agents install`, secret scan sạch, không hook) → push `fb82cb40..82b86577` lúc 15:48:20, `origin/main = 82b86577`; `vite build` 15:48:33 → 15:48:39 từ `82b86577` (3124 module, 612 file) | `82b86577` | `herdview/dist` **trùng 611/611 file (path + sha256) với bản build mà suite Firefox `evidence` cuối đã chạy trên** (`/tmp/hv-o74b-accept/final2/evidence/build/web`; chỉ `sw.js` mang stamp build riêng); chunk `index` 1.050 → 1.084 KB (cảnh báo cũ); lúc build không ai phục vụ từ `dist` (7474/7847 không lắng nghe, operator inactive); `checkout` của operator (0.16.10) không đụng. |
| feat | 2026-12-06 | ✅ **O8-0 + O8-1** (chủ repo: "làm tiếp 0.8"): hợp đồng lõi `O8-health-core.md` (`6755ace9`) rồi core HealthSample (`07918839`): adapter tự đo round trip backend (`rpc`, `backend.status`), `health.ask` mọi scope + `hello.health`, trình duyệt tự đo `device.rpc`/`gate.hello`; không polling, không socket mới; Cha tự sửa 5 lỗi red → green + mutant (khoá im hai cửa sổ vẫn báo n=0; biên giới tin `host`/`gate` trên dây; mẫu hàng đợi mang percentile; `queue.kind` không đóng; thiếu test dấu hello Gate sống) | `07918839` | env sạch `/tmp/hv-o81-accept/run.sh`: tsc sạch; node 964 = 961 pass / 2 fail có sẵn (#202, #576) / 1 skip; Firefox terminal-input 11 s, s3-input 14 s, s6-machines 8 s, fleet 15 s — 4/4; frame-diff 0.16.10 × 5 kích thước identical; 2 bản build trùng sha 612 file; `herdview/dist` không đụng (bản 15:48:39). Chưa push, chưa build dist mới |
| ops | 2026-12-06 | ✅ **Xoay token chủ account của Gate** (chủ repo: "vậy thì xoay"; token lộ lúc 15:55 do Cha `systemctl cat` — C31): đọc `src/cloud/main.ts:34–50` (đúng một trong `HERDGATE_ACCOUNT_TOKEN`/`_FILE`) và `main.ts:129` (account id cố định `a_owner` → xoay không đổi tài khoản, room/thiết bị giữ); runtime 0.16.6 có `_FILE`. Token mới `openssl rand -base64 32` → `~/.config/herdgate/gate-owner-token` (0600, thư mục 700); sửa đúng một dòng `Environment=` trong `~/.config/systemd/user/herdgate.service`; `daemon-reload`; C24: cgroup chỉ có tiến trình gate → `systemctl --user restart` 17:22:25 (pid 2792943 → 948338) | — (ngoài repo) | healthz 200; journal: 3 agent + 13 kết nối SSH của thiết bị xác thực lại trong 20 s, 0 blocked; thử qua `wss://gate.phuongnb.io.vn/v1/device/ws`: token MỚI → hello nhận (5 room, 485 ms); token CŨ → đóng 4001 "unknown account token" → token đã lộ chết. File tạm đã xoá. Còn: `backup-pre-0.9.35/herdgate.service` giữ token cũ (đã chết); giá trị cũ vẫn trong transcript phiên Pi (đã chết; không sửa file phiên đang mở); ghép thiết bị/trình duyệt MỚI cần token mới — đọc từ file, không qua chat |
