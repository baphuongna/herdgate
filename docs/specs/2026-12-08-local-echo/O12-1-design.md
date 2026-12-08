# O12-1 (vòng 1) — Echo cục bộ ở view TUI: đo và thiết kế

Trạng thái: **vòng 1 / kiểm điểm + thiết kế**. Không sửa `src/**`, không sửa harness. Mọi số `[Đ]` đo trong lượt này
trên máy này; `[T]` là suy luận/thiết kế.

Mốc: `main` @ `3c7f71fc`, cây sạch lúc bắt đầu. Đường dẫn dưới đây tính từ `/home/bom/source/herdgate/herdview` trừ khi
ghi `repo:`.

---

## 1. Đường đi hôm nay của một phím thường ở V

Đúng **4 lần một chiều** qua WS mỗi phím, không có method `terminal.input`:

1. **keydown → xterm.** `attach.ts:255` mount với `disableStdin: !options.interactive`; view mirror của V là
   `interactive: false` (`TuiTerminalView.tsx:165`), nên xterm **không tự echo** ký tự vào grid — grid chỉ được vẽ từ
   khung Herdr. Phím đi vào qua listener riêng: `attach.ts:303-305` `term.onData(input) → decodeTerminalInput`
   (`keys.ts:85-123`, tách phím có tên ESC/C0 khỏi chuỗi chữ thường).
2. **→ hàng đợi nhập.** `TuiTerminalView.tsx:163-168` `onData: take` → `input-queue.ts:72 push`; chữ thường được gom
   `TEXT_FLUSH_MS = 25` ms (`input-queue.ts:55,83`) rồi mới gửi.
3. **→ RPC ghi.** `TuiTerminalView.tsx:142-149`: `keys → session.sendKeys`, `text → session.sendText`,
   `paste → session.sendPaste`, `{submit} → sendPromptOrText`. Thân RPC ở `session.ts:999-1005` —
   `pane.send_text {pane_id, text}` (byte thô, đúng cái terminal sẽ nhận); `pane.send_keys` `:1019`;
   `pane.send_input` `:989`/`:1012`. Gửi xong `paneReadsFor(this).invalidate(terminal.id)` (`session.ts:1004`).
4. **→ sự kiện pane về.** `session.ts:557-561`: `payload.type.startsWith("pane.")` → `paneReadsFor(this).invalidate(payload.pane)`.
   Đây là **cú đánh thức duy nhất**; server không đẩy khung (xem §2).
5. **→ `pane.read`.** `workbench-reads.ts:113-136` `#run` gọi `#read({pane_id, source:"visible", format:"ansi",
   lines: undefined})` — `format:"ansi"`, **không** `lines` (khung ANSI là cả màn hình, cắt dòng sẽ cụt), `source:"visible"`.
   Nhịp poll: `FOCUSED_POLL_MS = 120` ms khi focus, 700 ms khi không (`workbench-reads.ts:7`,
   `TuiTerminalView.tsx:311-316`).
6. **→ vẽ.** `TuiTerminalView.tsx:288-301` `onRead` → `paneText(result)` (`workbench-reads.ts:165-173`) → so với khung
   trước, giống thì bỏ (A21) → `view.write(ansi)` → `attach.ts:378-379` xoá cả màn rồi vẽ lại một lần
   (`\x1b[0m\x1b[H\x1b[2J\x1b[3J${ansi}`).

**Có trường nào cho biết "bản này đã xử lý phím của tôi chưa"?** **Không.** [Đ] đo trực tiếp trên herdr 0.9.5:

- `pane.read.revision` **luôn 0**, kể cả sau khi text đổi (4 lần đọc liên tiếp, `textLen` 133 → 136, `revision` 0/0/0/0).
  Vô dụng làm mốc.
- `pane.output_changed` chỉ tồn tại trong `EventMatch` của `events.wait`, **không subscribe được**: server trả
  `invalid variant ... expected one of ...`.
- Không có `pane.*` push nào cho một phím thường: subscribe `pane.updated` + `pane.scroll_changed` → **0 khung** sau một
  phím; subscribe toàn bộ loại sự kiện → **0 khung** sau 5 phím + 1 lệnh.
- `pane.copy_motion.content_revision` **có** tiến theo từng phím (idle 22 → 24 → 26 → 28, idle giữ 28; sau `clear`+Enter
  nhảy 36). Đây là mốc nội dung dùng được — **nhưng** `pane.copy_motion` không nằm trong tập method đọc được
  (`hv.ts:84-116`), nên muốn dùng phải mở bridge + protocol (việc vòng 2, xem §5).

**Vì vậy echo cục bộ phải làm theo kiểu mosh:** không có "khung đã xử lý phím X". Mốc duy nhất là **khung trước khi gõ**
(ảnh chụp `drawn` trong `TuiTerminalView.tsx:287-289`) cộng vị trí con trỏ suy ra từ khung đó, rồi so khung kế tiếp với
dự đoán. Rủi ro: (a) nếu một khung trung gian bị mất/bỏ (A21 bỏ khung trùng) thì không phân biệt được "chưa xử lý" với
"xử lý rồi mà hiển thị khác"; (b) pane không ở chế độ điều khiển (chương trình tự vẽ, con trỏ ẩn) thì dự đoán sai chỗ;
(c) nhịp poll 120 ms nghĩa là khung "kế tiếp" có thể tới sau 0–120 ms và không nói gì về phím nào.

---

## 2. Herdr 0.9.5 có đẩy khung không (hướng (b))?

**Không, không có luồng push khung dùng được.** [Đ]

- Danh sách sự kiện adapter chuyển tiếp: `adapter/tui-backend.ts:28-58` (`TUI_EVENT_TYPES`) gồm `pane.updated`,
  `pane.scroll_changed`, `pane.exited`… **không** có loại nào mang khung. `tui-backend.ts:82-83` ghi rõ
  `pane.output_matched` không được chuyển tiếp (nó là watch cần `source` + `match`).
- Đo: `pane.output_matched` là **one-shot** — nổ đúng một lần lúc subscribe rồi chết (1 khung lúc subscribe, 0 khung sau 5
  phím với `[\s\S]`, `.*`, `""`).
- Re-arm một subscription mỗi phím thì chạy được: send → khung được đẩy **p50 64.5 / p95 71.7 / max 76.5 ms**, so với
  send → await → read hôm nay **p50 102.6 / p95 202.4 ms** (20 mẫu). Nhưng nó **thêm một RPC subscribe mỗi phím** —
  nhiều RPC hơn, không phải ít hơn, và không phải luồng push sạch. `PaneOutputMatchedEvent.data` mang cả một
  `PaneReadResult` (revision 0). [T] Nếu vòng 2 muốn đi hướng này thì phải tính như "đổi 1 read lấy 1 subscribe",
  không phải "bỏ 2 chặng".

**Phát hiện lớn kèm theo (đổi cả cách hiểu con số):** socket API của Herdr 0.9.5 trả lời theo **lưới 100 ms**. [Đ]
Viết request lúc accept+0 → trả lời ~0.3 ms **hoặc** ~100 ms; +50 ms → luôn ~50 ms; +95 → ~5 ms; +105 → ~95 ms. Tức
thời điểm trả lời rơi vào một mốc lưới cố định, không phụ thuộc request nhanh cỡ nào. Hệ quả:

- `pane.send_text` và `pane.read` mỗi cái ≈ 0 **hoặc** 100 ms; hai cái tuần tự ≈ 100 **hoặc** 200 ms. Adapter đo được
  `pane.read` p50 101.1 ms, `pane.send_text` p50 101.1 ms.
- Bắn `read` **song song** với `send` → p50 101 ms nhưng `read` **trượt ký tự 36/40 lần** ⇒ không dùng được; phải tuần tự.
- Poll 120 ms đang chạy không làm server "thức" tốt hơn (vẫn hai đỉnh).

Đây là lý do gốc của p95: không phải mạng, mà là pha lưới 100 ms nhân hai chặng.

---

## 3. An toàn của echo cục bộ (bắt buộc)

**Dấu vân tay an toàn đã kiểm chứng [Đ]:** với `stty -echo` (mật khẩu), `pane.copy_motion.content_revision` **đứng yên**
(18 → 18 qua 5 phím) và `pane.read` **không bao giờ chứa** ký tự đã gõ (`s`,`e`,`c`,`r`,`t` đều vắng). Ngược lại, khi
server echo thật, `content_revision` **tiến mỗi phím**. Đó chính là tín hiệu adaptive: *chỉ dự đoán khi server đã chứng
minh nó đang echo*.

Luật đề xuất (mọi luật đều phải qua unit test, §5):

1. **Học trước, đoán sau (adaptive như mosh).** Chỉ bật dự đoán sau khi server đã echo **liên tiếp ≥ 3 phím** mà mỗi
   khung về đúng vị trí dự đoán (con trỏ nhích đúng 1 ô, đúng ký tự). Sai một lần → về 0, tắt dự đoán tới khi học lại đủ.
2. **Dừng ngay khi khung không khớp.** Khung đầu tiên không chứa ký tự dự đoán ở vị trí dự đoán → xoá **toàn bộ** ký tự
   đã dự đoán trong lần gõ đó, hiển thị khung thật, hạ bộ đếm về 0.
3. **Không dự đoán** với: `Enter`, `Tab`, `Shift+Tab`, mọi mũi tên/Home/End/PageUp/PageDown/Insert/Delete, mọi tổ hợp
   `Ctrl-`/`Alt-`/`Meta-` (đều thành item `keys` ở `keys.ts:85-123`, không phải `text`), mọi item ≥ 2 ký tự, `paste`
   (`attach.ts:313-325`, `ignoreBracketedPasteMode` `:255`), và mọi thứ tới trong lúc IME đang soạn
   (`compositionstart` → `compositionend`; `attach.ts:145-152` đã chặn Enter của IME, guard này dùng lại; tiếng Việt qua
   `speech.ts` cũng là nhiều ký tự + composition nên tự rơi vào luật này).
4. **Không dự đoán khi** con trỏ đang ẩn (`?25l`) hoặc pane không ở chế độ điều khiển — nhận biết bằng khung ANSI: có
   `\x1b[?25l` hoặc không tìm thấy con trỏ sau khi parse thì tắt. Cũng tắt khi `document.hidden` (không ai nhìn, dự đoán
   vô nghĩa) và khi `interactive` bật (đường khác, `attach.ts:799-804`).
5. **Chỉ dự đoán ký tự in được** U+0020–U+007E và chữ có dấu dựng sẵn (một `code point`); không dự đoán ký tự tổ hợp,
   không dự đoán emoji ZWJ, không dự đoán chữ rộng 2 ô (CJK) ở vòng 2 (đếm ô sai dễ hơn sửa).
6. **Trần N ký tự dự đoán** (đề xuất 8) cho mỗi lần gõ; chạm trần thì thôi dự đoán, đợi khung thật. Trần bảo vệ trường hợp
   khung không bao giờ về (mất sự kiện) — không có trần thì màn hình trôi khỏi sự thật.
7. **Vẽ mờ, xoá khi khung thật tới.** Ký tự dự đoán vào một lớp riêng (`.hv-echo-ghost`, `styles.css` cạnh
   `.hv-term-body`, `:310`), ghi vào grid xterm ở chế độ "ghost" (ghi rồi khôi phục ô khi khung tới, hoặc dùng
   `xterm` marker/decoration đã bật `allowProposedApi` `attach.ts:253`). Khung thật luôn thắng: `write()` xoá cả màn
   (`attach.ts:378-379`) nên ghost tự biến mất nếu ta không ghi lại.
8. **Mặc định tắt**, bật bằng pref (`prefs.ts` — `getPref`/`setPref`, prefix `herdview.pref.`), khoá đề xuất
   `"s2.localEcho"`. Bật chỉ sau khi Cha đo xong §4/§5 và chủ repo đồng ý.
9. **Tắt cứng khi có dấu hiệu mật khẩu**, kể cả khi đang học đủ: nếu trong 20 khung gần nhất `content_revision` không
   tiến mà ta vừa gửi ≥ 2 phím → coi là `stty -echo`, tắt dự đoán tới khi có khung tiến trở lại. Không có
   `content_revision` (hôm nay, chưa mở bridge) thì dùng proxy: khung không đổi sau khi gửi phím ⇒ nghi không echo ⇒ tắt.

**Trường hợp con thấy thêm:**

- **Dự đoán ở ô cuối dòng** → phải tự xuống dòng; nếu pane đang ở chế độ wrap khác (`?7l`) thì dự đoán sai. Luật: không
  dự đoán khi con trỏ ở cột `cols-1`.
- **Pane đang chạy TUI toàn màn (vim, htop)**: mọi ký tự đều có thể là lệnh, và khung về thường đổi cả màn. Luật 1 (học
  3 phím đúng vị trí) tự chặn phần lớn; thêm: nếu khung thật khác dự đoán ở **quá 1 ô** thì tắt dự đoán cho phiên đó,
  không chỉ hạ bộ đếm.
- **Gõ nhanh hơn khung về**: 3 phím trong 40 ms, khung đầu tiên chỉ chứa 1 ký tự ⇒ không được coi là "không khớp". Luật:
  so **tiền tố** — khung thật phải chứa một tiền tố (≥1) của chuỗi dự đoán tại đúng vị trí; khớp tiền tố thì giữ phần còn
  lại, không khớp tiền tố nào thì xoá sạch.
- **Phím gõ vào lúc `pane.send_text` lỗi** (`input-queue.ts` onError, `TuiTerminalView.tsx:152-157`): ghost phải bị xoá
  cùng lúc với lỗi, không để chữ ma trên màn hình.
- **Copy/selection**: ghost không được lọt vào `getSelection()` (`attach.ts:164`) hay nút copy — ký tự dự đoán phải nằm
  ngoài buffer thật hoặc bị loại khi đọc selection.
- **Rời pane / đổi pane**: xoá ghost, hạ bộ đếm.
- **`Ctrl-C`/`Ctrl-D`**: không dự đoán (đã ở luật 3) nhưng cũng phải **xoá ghost** — người dùng đang huỷ, chữ ma gây
  hiểu sai.

---

## 4. Số trước (đo, không suy)

Build ở `/tmp` (không đụng `herdview/dist`), 3 vòng × 30 mẫu = **n = 90** mỗi đối tượng, pha `echo`:

```
cd /home/bom/source/herdgate/herdview
env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom \
  LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb HV_HERDR_BIN=/home/bom/.local/bin/herdr \
  HV_HC_BIN=/home/bom/.local/bin/herdr-core \
  timeout 900 node test/perf/perf-driver.mjs /tmp/o121/build \
    --only v,g --phases echo --samples 30 --relay-ms 81 \
    --rtt-profile /tmp/hv-o83e-accept/rtt.json --out /tmp/o121/vg81
```

(Bản build: `npm run build` trong `herdview`, `outDir` chuyển sang `/tmp/o121/build`.)

| Đối tượng | p50 | p95 | max | > 120 ms | > 200 ms | `pane.read` p50/p95 | `frame` p50/p95 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **V** · mirror TUI local | **49** | **223** | 257 | 30/90 | 8/90 | 100 / 226 | 16 / 21 |
| **G** · cùng pane qua Gate loopback (relay 81 ms/hướng) | **326** | **438** | 448 | 90/90 | 87/90 | 123 / 263 | 3 / 15 |

Ngân sách §4 của O8: `2X + 80 = 242 ms` cho G → **G LỆCH +196 ms**. V nằm dưới ngân sách đó ở p95 (223 < 242) nhưng
không phải vì V nhanh: X ở V ≈ 0, cái đội p95 của V là lưới 100 ms của socket (§2), cộng dồn hai chặng.

Chặng (từ `summary.md`): V `t_read − t0` p50 99 ms, `t2 − t_read` p50 −47 ms (mốc (a) lấy mẫu poll 20 ms nên âm);
G `t_read − t0` p50 122 ms, `t2 − t_read` p50 205 ms.

**Chưa đo:** H (hc attach/xterm) và T (ttyd) — brief chỉ đòi V + G, nhưng cổng "đáng bật" sẽ cần H làm mốc so sánh.
`loadavg` lúc chạy leo 6.74 → 8.95 (có `pi` khác chạy song song), nên **p95 ở đây là cận trên**; p50 đáng tin hơn.
Một số đo chi tiết (lưới 100 ms, re-arm `output_matched`) đến từ probe in-process trên socket, không qua harness trình
duyệt — đúng cơ chế, khác môi trường.

---

## 5. Thiết kế vòng 2 [T]

### 5.1 File thêm/sửa

| File | Việc |
| --- | --- |
| **`src/lib/client/local-echo.ts`** (mới) | Module **thuần**, không DOM, không React, không xterm. Kiểu mẫu theo `read-options.ts`/`input-mode.ts`. Xuất `createLocalEcho(options)` với `observe(key: InputItem, frame: string): void`, `predict(item): Ghost \| null`, `onFrame(frame: string): Ghost[]` (trả về ghost cần xoá), `reset()`. Trạng thái trong closure, không biến toàn cục. |
| `src/components/terminal/TuiTerminalView.tsx` | Cắm vào 3 chỗ: `take` (`:160-168`) gọi `echo.predict(item)`; `onRead` (`:288-301`) gọi `echo.onFrame(ansi)` **trước** `view.write`; `write` callback (`:296-300`) áp ghost. Truyền `reads`/`mode`/`focusedRef` để luật 4 (§3) có dữ liệu. |
| `src/lib/client/attach.ts` | Thêm vào `TuiTerminal` một `writeGhost(cells: GhostCell[], clear: boolean)` — ghi ô ở lớp ghost, **không** đụng buffer thật; `getSelection()` lọc ghost theo cờ (§3, mục "Copy/selection"). Không đổi `write()`. |
| `src/styles.css` | `.hv-echo-ghost` (màu `color-mix` ~45 % với nền, `opacity`, không `!important`) cạnh `.hv-term-body` (`:309-314`). |
| `src/lib/client/prefs.ts` | Không sửa code, chỉ dùng: khoá `"s2.localEcho"`, mặc định `false`. |
| `src/lib/protocol/hv.ts` | **Chỉ nếu** quyết định dùng `content_revision` (§1): thêm `pane.copy_motion` vào `TUI_READ_METHODS` (`:84-116`) + adapter `adapter/tui-backend.ts` forward. Đây là thay đổi bridge, phải làm thành bước riêng và đo lại. Vòng 2 **không** làm bước này; vòng 2 dùng proxy "khung có đổi không". |
| `test/local-echo.test.ts` (mới) | 12 test đơn vị, thuần Node, không DOM. |
| `test/ui/terminal-input-firefox.mjs` | Thêm pha `echo`: gõ 10 ký tự thường, đọc ghost, đợi khung thật, khẳng định ghost biến mất và DOM khớp `pane.read`; pha phụ `echo-off`: pref tắt ⇒ 0 ghost. |

### 5.2 Test đơn vị (≥ 8, thực tế 12)

1. Không dự đoán trước khi học đủ 3 phím đúng.
2. Học đủ 3 phím → phím thứ 4 được dự đoán, đúng vị trí.
3. **Dừng sau khung không khớp** — khung về không chứa ký tự dự đoán ⇒ xoá toàn bộ ghost, bộ đếm về 0.
4. **Không dự đoán Enter/Tab/mũi tên/Ctrl-/Alt-** — mỗi loại một assert `predict() === null`.
5. **IME/paste không dự đoán** — `compositionstart` chưa `end` ⇒ null; item `paste` ⇒ null.
6. **Tối đa N ký tự** — gõ 20 ký tự liên tiếp không khung về ⇒ ghost ≤ 8.
7. Con trỏ ẩn trong khung (`\x1b[?25l`) ⇒ null cho mọi phím.
8. Khung không đổi sau khi gửi ≥ 2 phím (proxy `stty -echo`) ⇒ tắt dự đoán, và **không** dự đoán lại cho tới khi khung đổi.
9. Khớp tiền tố: 3 phím gõ nhanh, khung chỉ có 1 ký tự ⇒ giữ 2 ghost còn lại, không xoá sạch.
10. Khung khác dự đoán ở **quá 1 ô** ⇒ tắt cho phiên (không chỉ hạ bộ đếm).
11. Phím ở cột `cols-1` ⇒ null.
12. `reset()` (đổi pane, ẩn tab, lỗi gửi) ⇒ 0 ghost, bộ đếm 0.

### 5.3 Suite Firefox

`test/ui/terminal-input-firefox.mjs` đã có `FakeBackend`, `heldSend` (giữ `pane.send_text` để mô phỏng echo trễ) —
đúng thứ cần: thêm pha `echo` dựng cảnh "send chậm 300 ms, khung về sau đó", khẳng định (a) ký tự hiện ngay với class
ghost, (b) `heldSend` nhả xong thì ghost biến mất và DOM có đúng ký tự một lần, không hai; (c) pha `echo-off` với pref
tắt cho 0 ghost.

### 5.4 Đo trước/sau và cổng

Cùng lệnh §4, cùng `--relay-ms 81 --rtt-profile`, n ≥ 30 × 3 vòng, **V + G + H** (H làm mốc "không thể tốt hơn"):

- **Cổng bật:** p95 phím→echo của **V giảm ≥ 50 %** (223 → ≤ 110 ms) **và** của **G giảm ≥ 40 %** (438 → ≤ 260 ms, tức
  lọt ngân sách 242 ms ở p50 và sát ngưỡng ở p95), đo trên **cùng loadavg ± 20 %** (ghi `meta.loadavg` từng lần).
  Không đạt cả hai thì giữ mặc định tắt.
- **Không tăng RPC:** số RPC/phím trên đường happy path **không được tăng** so với hôm nay (1 `pane.send_text` + poll
  120 ms). Nếu chọn re-arm `pane.output_matched` thì đó là **+1 subscribe/phím** ⇒ phải chứng minh p95 giảm ≥ 65 % mới
  đáng, và ghi rõ trong báo cáo.
- **Không hồi quy:** p50 V không được xấu hơn 49 ms; số khung vẽ lại mỗi phím không tăng (đếm trong `onRead`); CPU
  `herdr`/`bridge` không tăng quá 10 % (cột trong `summary.md`).
- **An toàn là cổng cứng, không phải số:** toàn bộ 12 unit test + pha Firefox `echo-off` xanh, và một test mật khẩu
  (`stty -echo` trên pane fixture, gõ 6 ký tự, khẳng định DOM **không** chứa ký tự nào và 0 ghost) — sai một cái là
  không bật, bất kể số đẹp.

### 5.5 Rủi ro còn lại

- Không có mốc "khung đã xử lý phím" thật (§1) ⇒ echo cục bộ là **đoán**, luôn có cửa sổ sai. Trần N + luật 1–2 giữ
  cửa sổ đó ≤ 8 ký tự và ≤ 1 khung.
- `content_revision` (mốc tốt nhất) cần mở bridge + protocol ⇒ nếu vòng 3 muốn độ chính xác cao hơn thì đó là việc
  riêng, có đo riêng.
- Số p95 hiện tại đo dưới loadavg 6–9; cổng "giảm 50 %" phải đo lại trên máy êm, nếu không thì so p50.

---

CANDIDATE

---

## §6. Vòng 2 xong (Cha nghiệm thu 08/12 07:29 — `146b9de0`, worker `99149e7d`) — **mặc định TẮT**

| Mục | Kết quả [Đ] |
|---|---|
| Mã | `src/lib/client/local-echo.ts` (thuần: học 3 phím đúng vị trí, trần 8, dừng sau ≥ 2 lần gửi đã settle mà khung không đổi, chỉ ký tự in được 1 ô, con trỏ ẩn/`document.hidden`/cột cuối không đoán, khớp tiền tố, khác > 1 ô tắt phiên, Backspace giữ học); `TuiTerminalView.tsx` (pref `s2.localEcho` mặc định `false`, đọc live; predict ngay trên phím; `onFrame` trước khi vẽ); `attach.ts` lớp `.hv-echo-ghost-layer` ngoài buffer, `aria-hidden`, `user-select:none`; Settings "Local echo (experimental)"; i18n en/vi (Cha thêm câu giới hạn vào hint). Cha sửa: `window.__hvEcho` chỉ đặt khi pref bật lúc mount, xoá khi tháo. |
| Cha đo (clone sạch `a7174059` + 10 file) | `tsc` 0; `local-echo` 19/19; unit herdview **1104 = 1103 / 0 fail / 1 skip**; `verify --only terminal-input,fit,ux-frame` 3 pass (13 pha terminal-input). Đo lại dưới loadavg 12,8–19,2: ghost V p50/p95/max **10/18/21 ms** (n 54), G **4/13/16 ms** (n 80); khung thật V 59/168, G 324/475; `drawn` 27/vòng, `wrong` **0**, `correct` 30; RPC/phím không tăng. Số của worker (loadavg 5–8): ghost V 11/14, G 8/13; khung thật V 44/158 (trước 49/223), G 326/447 (trước 326/438); H 12/21. Mutant Cha 6/6 + worker 14/14. |
| Cổng | (a) đạt — p95 "ký tự hiện" 13–18 ms thay vì 438–475 ms qua Gate; (b) khung thật không xấu hơn (số worker; lần Cha đo dưới tải quá nặng để so); (c) RPC không tăng; `ghostWrong/ghostDrawn` = 0 %. **Cổng cứng lệch một ý so với brief**: chương trình ngừng echo **giữa chừng** (đã học, không có Enter trước) lộ **tối đa 2 ký tự** trong ≤ 1–2 khung; luồng mật khẩu thật (Enter trước prompt) lộ **0** (vì poll 120 ms + khung đang đường đi không phân biệt được với "không echo" khi ngưỡng 1). |
| Quyết định của Cha | **giữ mặc định TẮT**; bật là quyết định của chủ repo sau khi đọc giới hạn trên (lợi: p95 13–18 ms; rủi ro: ≤ 2 ký tự nhìn thấy trên chính màn hình người gõ trong ≤ 1–2 khung ở trường hợp hiếm). Đường về 0: `pane.copy_motion.content_revision` qua bridge + protocol (vòng sau, có đo riêng). |
| Chưa đo | Chrome/Safari; IME tiếng Việt thật (chỉ mô phỏng composition); con trỏ ẩn `?25l` và cột cuối chỉ unit-test (khung thật của shell không mang escape — probe27); máy chủ repo; đo lại khi máy êm (H p50 12 ms tốt bất thường). Vi phạm ràng buộc của worker (đã tự hoàn nguyên): `stash push/pop` 4 lần và `checkout -- prefs.ts` trong lúc bisect — cây còn nguyên, `git stash list` rỗng. |

