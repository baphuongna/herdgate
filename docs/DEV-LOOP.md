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

### Bài học C24–C39 (đã lưu — nguyên văn ở `docs/DEV-LOOP/LOG-2026-12.md` §"Bài học C24–C39")

Mười sáu bài học 04–07/12 (restart unit, env của publisher, `agents install` từ cây sạch, `systemctl cat`, `forget`/`verdict`, `dist/`
bị bỏ qua, trần toàn cục, giờ đọc từ đồng hồ, lazy view chạy lại suite, `billing` → `send` thay `resume`) nằm nguyên văn trong
nhật ký tháng; đọc lại khi làm việc cùng chủ đề. Luật còn hiệu lực: C25 (env sạch khi chạy test), C28 (cài plugin từ cây sạch),
C31 (không in `Environment=`), C34 (`dist` chỉ tin sau khi đối chiếu).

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
- 08/12 17:00 (A2, O9-6b): 2/2 worker mới ở max chết `response_limit` ở **lượt đầu** trên brief lớn (9–12 phút chỉ đọc rồi khối thinking 16–49k chữ). Chữa: lượt 1 = một bước hẹp (một file + test, cấm đọc thêm) → 2/2 viết ngay trong ~4 phút. Luật: worker mới luôn bắt đầu bằng bước 0 hẹp; brief lớn chỉ để tham chiếu; `verdict defer` cho lượt chết rồi `send` lại được ngay (delivery đã `accepted`).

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

- 08/12 (O9-6a): request cũ đã có result thì `observeRequest` (`control.mjs:203`) không nhìn nữa → gõ tay trong pane worker = không request/report/callback. Đổi thinking = close → resume; kết quả "bị ngắt" chờ vào phiên cha, `send` chặn tới khi callback. Luật: giao bằng `send`/`resume`, không gõ tay. **Đã fix ở A2 `a69c1bcf`** (0.13.1 nhận nuôi lượt gõ tay) — hiệu lực sau `agents install`.

### Bài học C47 — worker không xem được ảnh: Cha nhìn ảnh trước khi tin suite; assertion đo cái người đọc thấy

- 08/12 (O9-6b): suite Firefox xanh 3 lần nhưng ảnh in "≥ 0at least 0" và caption hiện rõ — `.hv-sr-only` chỉ nằm trong `evidence.css` (chunk Evidence) mà Insights không tải; suite chỉ đọc `textContent`. Sửa xong lộ lỗi thứ hai: hộp 1 px tuyệt đối thoát khối cuộn không định vị → trang cuộn ngang 311 px ở 390 (suite từng xanh vì chữ đó lúc trước nằm inline).
- Luật: lát UI → Cha mở ảnh 1440 + 390 trước khi kết luận; chữ chỉ-dành-trình-đọc đo bằng hình học (`getBoundingClientRect` ≤ 1 px), không chỉ `textContent`; tiện ích CSS dùng chung ở stylesheet toàn cục; khối cuộn `overflow-x: auto` chứa phần tử tuyệt đối phải `position: relative`.
### Bài học C48 — bước cần đọc nhiều file trước khi viết dòng đầu thì chết `response_limit`; giao "viết trước từ một khuôn, đọc sau"

- 08/12 (O9-6c bước 3): Cha gộp hai việc + một suite Firefox cần bối cảnh lớn → 146 lệnh đọc (~45 khoảng file), thinking ~935 k ký tự, **0 lệnh ghi**, dừng `length` (C42 ở dạng khác: không phải brief dài mà là bước rộng). Chia lại: mỗi lượt một file, nêu file khuôn, danh sách đọc ≤ 3, "viết file trước" → 219 dòng suite sau 4 phút, xanh ở lượt kế.
- Luật: một lượt = một sản phẩm ghi được; việc cần đọc > ~10 file mới viết được dòng đầu thì tách nhỏ (phân trang → hình học → sheet → offline). Ảnh chụp giữa animation gây hiểu sai (mờ, hộp active đang bay) → chờ ≥ 1.2 s sau khi ổn định. Worker thấy lỗi src thì đo + in `GAP`, không tự sửa ngoài phạm vi; Cha xác nhận bằng probe riêng rồi giao lượt sửa (O9-6c: `CopyAction` là widget bong bóng chat, `Row` cần `RowAction`).

## Cycle Log (các vòng gần đây — dòng mới nối vào cuối bảng này; lịch sử đầy đủ: docs/DEV-LOOP/LOG-2026-12.md ([mở bản lưu](DEV-LOOP/LOG-2026-12.md)) và docs/DEV-LOOP/LOG-2026-11.md ([mở bản lưu](DEV-LOOP/LOG-2026-11.md)))

| Vòng | Ngày | Kết quả | Commit/Tag | Ghi chú nghiệm thu |
|------|------|---------|------------|--------------------|
| fix | 2026-12-09 | ✅ **`history` nói đúng lý do chờ: cha còn sống không còn là `parent_gone`** — phát hiện trên máy thật khi xem làn của worker `81c39110` (cha `wR:p1` đang `working`, `status` không có lý do, `history`/làn lại ghi `parent_gone`). Nguyên nhân: `history()` dựng worker từ bản ghi bằng `publicWorker()` không có phiên của cha. | `f5dc9f16` | Test mới (cha sống → không lý do; bỏ cha → `parent_gone` ở request, cạnh, text) đỏ trước xanh sau; mutant 3/4 (1 tương đương khi offline); `agents-*` 214 = 212/0/2 (1 lần `(e)` pane-turn đỏ trong lúc chạy đầy đủ, chạy lại 3/3 + đầy đủ 1 lần xanh — **theo dõi flake**, không bắt được chi tiết). |
| fix | 2026-12-09 | ✅ **Herdview `agents.timeline` gọi `control.trace`** — adapter gọi `control.timeline`, tên **chưa từng có** trong plugin (là `trace`) từ O7-2 (`b3fec557`) → RPC hỏng trên máy thật ("install the new bundle") trong khi mọi test với fake đều xanh. Thêm **test hợp đồng**: đọc tên adapter probe từ chính nguồn adapter, kiểm từng tên trên controller thật của `plugin/agents/server/control.mjs`. | `bae909bf` | `subagents-adapter` 15/15, `tsc` 0, herdview unit **1255 = 1254/0/1**; máy thật: timeline lỗi biến mất, làn in `adopted via typed in the pane` ở 1440 + 390, không cuộn ngang. Bài học: **fake phải được kiểm với module thật** (mở rộng C45). |
| ops | 2026-12-09 | ✅ **Cài plugin 0.13.3 (`bundle-5d734b6a…`, 5 file sha = repo) + deploy cửa sổ công khai tại `a08c8d9f`** (sửa `agents.timeline` + `parent_gone`): `verify` đầy đủ 41/0/0/0/3 (clone sạch, 411 s) trước deploy; checkout lần này bằng `git clone --shared` đúng kiểu. | `a08c8d9f` | Unit `active` 06:41:58, **NRestarts 0**, pin = checkout = `a08c8d9f`, loopback 308, công khai 302 Access (vẫn **blocked** smoke); giữ `checkout-e32b35c1` để rollback; bundle cũ 0.13.1 xoá, giữ 0.13.2. DEV-LOOP còn ~1,7 KB trần. |
| test | 2026-12-09 | ✅ **K1 follow-up: đo mặt dòng 44 bằng một probe chung** (`rowFaces`/`assertRowFaces44` trong `test/ui/firefox.mjs`): đưa mặt dòng vào giữa khối cuộn rồi dò `elementFromPoint` từ tâm ra — hộp 40, vùng chạm 44. Dùng ở kit (390×740) và Agents › dòng Machines (coarse). | `5e58b90a` | Mutant bỏ dòng kit của K1 → kit **và** s4-agents đỏ (121×40). Máy thật (coarse, read-only): dòng Machines của Agents và bảng Machines ≥ 44. Trước khi đưa vào giữa: 121×42 ở mép khối cuộn — chuyện của khối cuộn, không phải của dòng. **Chưa có suite**: bảng Machines trên preset coarse (đo tay 1 lần). Flake `(e)` pane-turn: 8/8 xanh dưới 2 CPU hog + 11 lần lẻ → không tái lập. DEV-LOOP dồn 6 dòng 08/12 sang LOG (31.588 → 27.009 B). |
| docs | 2026-12-09 | ✅ **Rà spec 01/12 + lỗ suite fit**: 7 dòng blueprint `:433–439` và 5 dòng SDD tick theo số đo (90 `.tsx` có `aria-label`, i18n en = vi 1903 khóa…); phát hiện `fit-firefox.mjs` chỉ _đo_ chữ < 11 px ở 360/390 → mọi case giờ đỏ khi **chrome UI** có chữ < 11 px (lưới terminal theo `FONT_MIN_BY_SCREEN`). | `9a336281` `0da862d9` | Build sạch: coarse-844x390 21 / 1024x768 94 / 1440x900 94 nút < 11 px — **tất cả trong `.xterm`**, chrome 0; 12/12 case xanh; mutant `font-size:10px` ngoài lưới → đỏ `coarse-1024x768: 98`. |
| feat | 2026-12-09 | ✅ **S6 Explorer E4 + E3 + E3b** (worker `590456cd`, 7 lượt): dời pane sang tab khác / tab mới bằng **một** `pane.move` theo id; câu hỏi đóng nói cascade đúng 3 nấc Herdr; sau khi đóng, thư mục đổ về pane (không bao giờ `tab:`/`ws:`); Herdr từ chối đóng tab cuối thì hỏi cũng từ chối, không ghi; focus về hàng chọn khi opener mất. **Phát hiện khi nhìn ảnh 390**: dialog lồng trong sheet kế thừa rule sheet (kit.css viết dạng hậu duệ) → câu cascade bị cắt (`scrollWidth 808 / clientWidth 330`, panel 70dvh) — override 3 rule. | `385820e6` `884a35fb` `63d5218b` | Cha tự chạy mỗi lượt trên build riêng: tsc 0, unit **1266 = 1265/0/1**, `s6-explorer-move` 1440 + 390, 5 láng giềng xanh; **20 mutant Cha tự bắn chết** (K5/K7 sống ở lượt 4 → đòi test, không nới assertion); ảnh 1440 + 390 Cha tự nhìn. Ghi trong commit: Herdr sống chưa đối chiếu; `confirmation_required` của worktree group chưa dịch thành lời. |
| ops | 2026-12-09 | ✅ **Deploy cửa sổ công khai tại `ee258334`** (S6 E4+E3+E3b + fit test) theo lời "deploy lại tôi review": `verify` đầy đủ ở đúng sha (clone sạch, 405 s) **42/0/0/0/3** trước deploy; checkout bằng `git clone --shared --no-checkout` + `checkout --detach` + symlink `node_modules`, rồi `deploy.mjs --resident --checkout … --sha …`. | `ee258334` | Unit `active` 15:54:50, **NRestarts 0**, pin = checkout = `ee258334…`; `dist` trùng bản verify (614 asset, `index-DwR479vG.js` sha256 bằng nhau); loopback có Host → 308; journal "ready on 127.0.0.1:7847; resident"; công khai → **302 Access (blocked, không phải fail)** — Cha không kiểm được nội dung công khai. Đo thật qua bridge `act` (chỉ mở câu hỏi rồi Hủy/Esc; 17 hàng · 10 pane · "7 spaces · 10 panes" trước = sau): câu đóng pane lẻ trong space đọc đủ 3 dòng ở 390 (141 px = 19%, không handle); dialog Move ở 390 nằm 225–515 px (39%), nhãn nút fade-in xong ở ~500 ms; 1440: 170 px / 248 px. Giữ `checkout-a08c8d9f` để rollback. **Lưu ý**: ảnh chẩn đoán đầu lỡ chụp scrollback một pane có in token của owner — xoá ngay, không lưu; nhãn nút vendor trắng ở <250 ms sau khi mở (animation), chụp sau 500 ms. |
| feat | 2026-12-09 | ✅ **S9 — ẩn thanh bên Explorer thì picker pane của mobile lên thay chỗ thương hiệu** (theo lời "con nữa - khi chọn Hide Explorer sidebar…"): `App.tsx` vẽ `hv-pane-picker` (tiêu đề pane, space ở dòng dưới, ⌄ → danh sách pane) whenever workbench không có thanh bên — trên phone như cũ, trên desktop sau "Hide Explorer sidebar"/Mod+B; "Show Explorer sidebar" đưa cây về. `workbench.css`: ngoài phone picker là hộp cỡ select 288 px (chỉ đặt flex-basis thì header co theo tiêu đề — đo 233 px). Nhãn menu cứng tiếng Anh → i18n `nav.openExplorer`/`hideExplorer`/`showExplorer` (en = vi 1923 khóa); s0-quick-wins bấm nhãn tiếng Anh ở lượt vi → chọn theo ngôn ngữ. | `35366844` | tsc 0; unit 1266 = 1265/0/1; 9 suite láng giềng xanh; `verify` ở đúng sha (clone sạch, 379 s) **42/0/0/0/3**. Mutant (bundle dựng lại, exit code trực tiếp) chết cả 5: chỉ hiện trên compact; bấm mở sai danh sách; menu không có "Show…"; mất dòng space; bỏ độ rộng (146 px). |
| ops | 2026-12-09 | ✅ **Deploy cửa sổ công khai tại `35366844`** (S9) theo lời "deploy": checkout pinned như lần trước (`clone --shared --no-checkout` + `detach` + symlink `node_modules`), dry-run trước. **Lần 1 Cha chạy `deploy.mjs` dưới `env -i` → `systemctl --user daemon-reload` không nối được bus (exit 1), dừng trước restart** — pin/dist đã đổi nhưng tiến trình cũ còn chạy; chạy lại trong env bình thường thì xong. | `35366844` | Unit `active` 19:26:49, **NRestarts 0**, pin = checkout = `35366844…`; `dist/assets/index-DTHE9uzh.js` sha256 bằng bản dựng từ cùng source; loopback có Host → 308; journal "ready on 127.0.0.1:7847; resident"; công khai → **302 Access (blocked)**. Đo thật qua bridge `act` (chỉ ẩn/hiện thanh bên — state cục bộ, không ghi): menu live đầu dòng "Hide Explorer sidebar" → picker "Switch pane: π - herdgate", 288 px, thanh view bắt đầu 310 px; bấm → "Find a pane or space"; "Show…" → picker mất, cây về 17 hàng; header trước = sau; phone: picker ở trạng thái nghỉ + menu "Open workspace explorer…". **Ảnh chụp phiên thật chụp dính nội dung terminal (một dòng env trông như gán token trong scrollback) — xoá ngay 4 ảnh, chỉ giữ crop header (chỉ có tiêu đề); không commit ảnh phiên thật.** Giữ `checkout-ee258334` để rollback. |
| feat | 2026-12-09 | ✅ **V2 — ghi lại bàn phím: Diagnostics › Keyboard + lưới hứng chữ xterm bỏ lại** (theo lời "kiểm tra xem trên web terminal trên mobile không nhập được tiếng việt", rồi chọn V2). Đo bằng IME thật của Chrome (CDP) mọi kiểu gboard/iOS đều tới pane 1 lần; chỉ thấy 1 lỗ: keydown `Unidentified` không có keyup rồi `insertText` → xterm 6 không gửi gì (chỉ gửi khi không thấy keydown). `ime-log.ts`: chỉ loại sự kiện, mã phím, độ dài, bộ đếm — **không bao giờ ký tự** (terminal nhận mật khẩu, report được gửi cho người khác); `ime-watch.ts`: lưới hứng `insertText` mới ngoài composition khi sau 120 ms xterm chưa gửi, dấu đọc bằng listener capture ở cha của textarea (listener trên textarea chạy sau xterm → bản đầu gửi đôi). | `28fd14d9` | tsc 0; unit 1273 = 1272/0/1; suite `ime` (manifest, `browser: "chrome"`, `test/ui/chrome.mjs`) xanh ở env thường, `env -i`, `env -i` + bus (không có bus Chrome tự kết composition sau 1 update — oracle vẫn đúng); 16 mutant chết. `verify` ở đúng sha lần 1 **42/1** (`s6-explorer-move` phone: "p1 is selected again" timeout dưới tải), chạy riêng 2 lần xanh, lần 2 **43/0/0/0/3** (376 s). Chưa đo: máy thật của owner (mục đích của V2). |
| ops | 2026-12-09 | ✅ **Deploy cửa sổ công khai tại `28fd14d9`** (V2) theo lời "deploy": checkout pinned như lần trước (`clone --shared --no-checkout` + `detach` + symlink `node_modules`), dry-run trước, chạy trong env bình thường (không `env -i`). | `28fd14d9` | Unit `active` 23:39:27, **NRestarts 0**, pin = checkout = `28fd14d9…`; `dist/assets/index-DYkFCcqB.js` sha256 bằng bản `verify`; loopback có Host → 308; journal "ready …; resident"; công khai → **302 Access (blocked)**. Chính bản đang phục vụ chạy suite `ime` xanh. Đo thật qua bridge `act` **chỉ mở Diagnostics — không chạm terminal, không gõ, không chụp**: tab `Live events 0 · Adapter log 0 · Keyboard 2` (1440) / `Keyboard 5` (390), dòng device đúng khung, 16 hàng cây trước = sau. Giữ `checkout-3536684477f1` để rollback. |
| fix | 2026-12-10 | 🔴→✅ **V2 gửi đôi dấu cách + V1 Telex cho phone** — sau deploy owner gõ trên điện thoại "ismobile   still  not  working": ASCII tới, mỗi dấu cách 2 lần (đọc được trong phiên Pi). Đo trong Chrome: phím cách đi bằng key event → xterm gửi ở keypress, browser chèn lại ký tự, lưới hứng lấy mốc **tại input event** (sau keypress) → tưởng xterm im lặng → gửi thêm. Sửa `ime-watch.ts`: lấy mốc khi keydown tới cha của textarea; chữ echo của phím xterm đã gửi chặn trước xterm (xterm tự gửi lại sau keyup). Gốc của tiếng Việt: điện thoại không có bàn phím VI — gotty-mobile của chính owner có engine Telex client-side → port nguyên logic (`telex.ts`, cả 2 mount), mặc định bật khi pointer coarse, bật/tắt ở ⋯ của pane. | `fdc42c71` | tsc 0; unit 1280 = 1279/0/1; `ime-chrome` xanh ở 3 env; mutant 11/11 chết; `verify` ở đúng sha **43/0/0/0/3** (379 s). Chưa deploy lúc viết dòng này; chưa đo trên máy thật. |
