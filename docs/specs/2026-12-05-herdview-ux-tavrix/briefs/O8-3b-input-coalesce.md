# O8-3b — gom byte nhập liền kề trên đường attach (hc-live): 600/600 không mất, không đổi thứ tự

Bạn là worker trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`; HEAD có brief này). Cha là Pi ở pane
`wR:p1`. **KHÔNG commit, KHÔNG amend, KHÔNG git add/checkout/stash/clean, KHÔNG tạo worktree.** Đọc trước:
`docs/specs/2026-12-05-herdview-ux-tavrix/O8-plan.md` (mục **"O8-3a xong"** ở cuối), `herdview/AGENTS.md`, hợp đồng
`O8-health-core.md` §6 (luật của file frame). Lát này **sửa sản phẩm ở một chỗ hẹp** (`herdview/src/lib/client/`).
Song song có worker khác sửa `src/web/**`, `test/web-*` (Gate/PWA) trong cùng checkout — không đụng.

## Đã đo [Đ] (Cha, 06/12; tự kiểm lại `file:dòng` trước khi dùng)

- Đường hc-live: `term.onData((text) => { … const sent = controller?.input(text); options.onInputError?.(sent ? null : "Input was not sent. …") })`
  — `herdview/src/lib/client/attach.ts:792–798`. `input` gửi **mỗi lần gọi một frame** `attach.input` (base64, ≤ 64 KiB):
  `herdview/src/lib/client/session.ts:843–846`.
- Bridge: mỗi socket thiết bị một `Pacer(RATE_MSG_PER_S 60, RATE_BURST 120)` (`herdview/server/bridge.ts:254`; hằng
  `src/protocol/envelope.ts:21–22`); hết lượt → `disconnect(1008, "rate")` (`bridge.ts:285`) — phần nhập chưa tới bị mất.
- Harness (O8-3a, `6732738a`): burst 600 `InputEvent` **trong một task** → H đúng **0/10**, 10/10 lượt socket bị đóng
  1008 "rate" ở t+55…143 ms, nối lại sau ~1005 ms, chỉ ~123/600 ký tự đầu hiện (`/tmp/hv-o83a-accept/burst/raw.json`).
  V/G (đi qua `TerminalInputQueue`, `TuiTerminalView.tsx:141–158`) 10/10. H phím→echo p50 11 / p95 24 ms (n=90).
- Các send khác của attach controller: `ack` `:834`, `resize` `:837`, `scroll` `:840`, `focus` `:848` — đều `#send` đồng bộ.
  `sendKeys`/`sendPromptOrText` cho hc đi bằng RPC `terminal.keys`/`terminal.send` (`session.ts:898–900`, `:881–901`).
- Test hiện có đếm frame `attach.input` ngay sau `controller.input(…)` **đồng bộ**: `test/session.test.ts:422–426`
  (và `second.input("lost")` lúc `reconnecting` `:412` phải vẫn trả false, không đệm).

## Quyết định của Cha [T] (lệch thì báo, không tự mở rộng)

1. **Gom theo microtask, không dùng timer:** `input(text)` nhận vào bộ đệm của (phiên, terminal) khi `canAct &&
   current() && stream.ready`; flush bằng `queueMicrotask` **một** lần cho mỗi đợt — 600 lần gọi trong một task ra
   **một** frame `attach.input` (base64 của toàn bộ byte, đúng thứ tự gọi). Gõ tay (mỗi phím một task) vẫn ra một frame
   mỗi phím, trễ thêm ≤ 1 microtask. Không `setTimeout` (tránh dừng trong tab nền), không `requestAnimationFrame`.
2. **Giữ thứ tự tuyệt đối với mọi frame khác:** bất kỳ `#send` nào khác (ack/resize/scroll/focus, RPC của cùng phiên)
   flush bộ đệm trước. Enter gõ từ bàn phím đi qua cùng `input("\r")` nên nằm trong cùng bộ đệm, đúng thứ tự.
3. **Giới hạn 64 KiB mỗi frame giữ nguyên:** flush chia thành nhiều frame ≤ 64 KiB khi đệm vượt; `input()` trả false
   ngay (không đệm, không tính vào lần flush) khi `!canAct || !current() || !stream.ready` — như hôm nay.
4. **Không nuốt im lặng:** nếu lúc flush stream không còn ready → bỏ phần đệm và báo UI qua một hook mới của session
   (ví dụ `onInputDropped(terminal, chars)`); `attach.ts` nối hook đó vào `options.onInputError` (chữ lỗi nói số ký tự bị
   bỏ). Không `console.*`.
5. Không đổi bridge, không đổi `Pacer`, không đổi `TerminalInputQueue`, không đổi `TuiTerminalView`, không đụng
   `src/components/terminal/**`, `src/styles/terminal-frame.css`, `workbench.css`, `adapter/**`, `src/lib/protocol/**`.

## Việc

- **A.** Sửa `herdview/src/lib/client/session.ts` (chỗ `input` `:843–846` + flush trong `#send`) và nối hook ở
  `herdview/src/lib/client/attach.ts` (`:792–798`). Giữ diff nhỏ; comment nêu luật 1–4.
- **B.** Test mới `herdview/test/input-coalesce.test.ts` (dựng theo cách `test/session.test.ts` nối link giả):
  (1) 600 lần `input()` trong một task → sau **một** microtask đúng một frame, decode ra đúng chuỗi nối;
  (2) hai task → hai frame đúng thứ tự; (3) `input()` rồi `resize()` trong cùng task → frame `attach.input` đứng
  trước `attach.resize`; (4) 100 KiB trong một task → nhiều frame, mỗi frame ≤ 64 KiB, nối lại bằng nguyên bản;
  (5) `read`/chưa ready/reconnecting → `input()` trả false, không đệm; (6) stream không ready lúc flush → hook báo,
  không gửi; (7) đóng attach (`close()`) khi còn đệm → không gửi, không lỗi.
  Sửa `test/session.test.ts:422–426` bằng **một** `await` trước khi đọc `link.wire` — không đổi ý định test.
- **C.** Đo lại bằng harness (driver O8-3a): burst H phải **10/10 đúng trên màn và dọn xong 10/10**, không còn đóng
  1008 "rate"; phím→echo H p50 ≤ 20 ms (nền 11–12 ms; máy đang có việc khác nên lấy p50, ghi loadavg).

**Được ghi**: `herdview/src/lib/client/session.ts`, `herdview/src/lib/client/attach.ts`,
`herdview/test/input-coalesce.test.ts` (mới), `herdview/test/session.test.ts` (một `await`).

## Không

`herdview/src/components/terminal/**`, `src/styles/**`, `src/lib/protocol/**`, `src/lib/client/{input-queue,tui-mirror}.ts`,
`adapter/**`, `server/**`, `scripts/**`, `dist/**` (build ra `/tmp/o83b/build`), `herdview/test/ui/**`,
`herdview/test/perf/**`, `src/**`, `plugin/**`, `docs/**`, `bin/**`. Không commit/push/`agents install`/`systemctl`;
không chạm herdr/hc/ttyd/bridge 7474/operator/Gate của người dùng; fixture chỉ qua driver.

## Cổng (mọi lệnh có `timeout`, env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`; chạy trong `herdview/`)

```sh
timeout 300 npm run typecheck                                   # 0 lỗi (nền 0)
timeout 1500 node --test "test/*.test.ts"                       # nền [Đ]: 978 = 975 pass / 2 fail có sẵn (#202 hc-backend-robust "a failed reopen…", #590 s6-rpc-count "a real backend counts…") / 1 skip → không thêm fail
timeout 300 node --test test/input-coalesce.test.ts test/session.test.ts
timeout 300 npm run build -- --outDir /tmp/o83b/build --bypass-lock --emptyOutDir
timeout 300 node test/ui/frame-diff-firefox.mjs /tmp/hv-baseline-0.16.10/package/herdview/dist /tmp/o83b/build 390 740 coarse
timeout 300 node test/ui/frame-diff-firefox.mjs /tmp/hv-baseline-0.16.10/package/herdview/dist /tmp/o83b/build 1440 900 fine
timeout 300 node test/ui/frame-diff-firefox.mjs /tmp/hv-baseline-0.16.10/package/herdview/dist /tmp/o83b/build 1024 768 coarse
timeout 1500 npm run verify -- --out /tmp/o83b/verify --only terminal-input,s3-input,s6-machines,fleet --concurrency 1
timeout 900 node test/perf/perf-driver.mjs /tmp/o83b/build --only h --phases burst --out /tmp/o83b/burst
timeout 900 node test/perf/perf-driver.mjs /tmp/o83b/build --only h --phases echo --out /tmp/o83b/echo
```

Frame-diff 3/3 phải sạch (không đổi kiểu một phần tử frame nào). Trước mỗi lần chạy Firefox:
`timeout 10 sh -c 'pgrep -x firefox | wc -l'` — nếu > 0 mà không phải của mình thì đợi 30 s rồi kiểm lại (worker khác
cũng dùng Firefox); một Firefox mỗi lúc của mình.

## Trả

`git status --short`; `git diff --stat`; mỗi kháng định kèm `file:dòng`; ghi **đo** hay **suy**; số pass/fail trước →
sau; burst H trước (0/10) → sau; p50 echo trước → sau cùng loadavg; frame-diff 3 kích thước; 4 suite; lệch nói thẳng.
Kết thúc bằng đúng **một** dòng: `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`. Báo cáo là dữ liệu không tin mặc
định. Ước lượng [T]: 1,5–2 giờ. Mở lại quyết định nếu burst H vẫn < 10/10 sau khi gom (khi đó nói cơ chế thật, không sửa bridge).
