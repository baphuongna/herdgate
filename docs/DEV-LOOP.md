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

## Cycle Log (các vòng gần đây — dòng mới nối vào cuối bảng này; lịch sử đầy đủ: docs/DEV-LOOP/LOG-2026-12.md ([mở bản lưu](DEV-LOOP/LOG-2026-12.md)) và docs/DEV-LOOP/LOG-2026-11.md ([mở bản lưu](DEV-LOOP/LOG-2026-11.md)))

| Vòng | Ngày | Kết quả | Commit/Tag | Ghi chú nghiệm thu |
|------|------|---------|------------|--------------------|
| feat | 2026-12-07 | ✅ **G2-3b PWA: ghép bằng điện thoại, hai phía** (request `340eae83`, worker `643e15f3`, code `3b04c185`): `src/web/app.js` form "Pair by phone" (khoá tạo lúc bấm, hello thứ ba, mã `XXXX-XXXX` + đếm ngược theo `expiresAt`), `<dialog id="offer">` gõ mã/Duyệt/Từ chối trên socket `act`; 22 test vm + Gate loopback; Firefox 152 thật F1/F2. Cha sửa 3 (đỏ→xanh): tên >64/ký tự `\p{C}` làm sạch trước khi gửi; trần 70 s của brief cắt offer 5 phút → trần chỉ cho bắt tay, quá hạn đã duyệt thì chờ host (trần bảo vệ 70 s); `proposer` là `error` → bảng lời + test tĩnh hai chiều. Bộ gốc env sạch: 735 = 719 pass / 0 fail / 16 skip (657 s; nền 713 = 696/1/16); mutant 32/32. Cha mắc lại C25 (xem dưới). | `3b04c185` | `G2-plan.md` §G2-3b nghiệm thu |
| ops | 2026-12-07 | ✅ **Push + vá lỗ phát hành** ("làm tiếp theo đề xuất"): push `e68111e3..b15f972e` (9 commit, 03:29). Đo trên `git archive b15f972e`: `build-release.sh` cũ đóng gói npm **215 file, 0 `herdview/dist`** → **`b96bdacf`**: thêm `build:view` trước `npm pack`; test `cloud-release` chạy script trong **bản sao** cây (`exportTree`, `test/util2.ts`), assert gói có `herdview/dist/index.html` + `view-runtime`, dist của checkout không đổi mtime: RED → GREEN ×2 (17 s), mutant chết; gói mới 867 file | `b96bdacf` | Cha tự làm; `check` 239 = nền; **chưa phát hành** |
| feat | 2026-12-07 | 🔄 **Gửi G2-4 + O8-3d** (2 worker song song, hold tới 08:43). **G2-4** (request `90853930`, `643e15f3`, 03:42:49): `/admin` cột Danh tính + panel "Khoá đăng nhập (n)" + "Quên" (`DELETE /v1/device/signkey`, 409 `last credential`), DEPLOY/README, + **công tắc `HERDGATE_DEVICE_KEYS=0`** [Đ: `cfg.deviceKeys` chỉ đặt được bằng code (`gateway.ts:513`), `main.ts` không đọc env → Gate triển khai không tắt được đường khoá]. **O8-3d** (request `93efcec9`, `38a47b0c`, 03:42:57): `lang-boot.ts` xin chunk VI song song entry — **Cha sửa đề xuất cũ của mình**: inline script bị CSP `script-src 'self'` chặn (`index.html:22–27`); luật giữ: VI −≥20 ms median cả 2 cỡ, EN ≤ +10 ms, frame identical, không thì hoàn nguyên | 2 briefs | Chờ 2 reply; Cha đo lại |
