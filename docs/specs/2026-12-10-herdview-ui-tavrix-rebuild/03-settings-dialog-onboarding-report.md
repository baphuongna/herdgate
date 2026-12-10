# 03 — Vùng SETTINGS + DIALOG + ONBOARDING (rebuild TavrixUI, image `main 7a8b511`)

Worktree `/home/bom/.herdr/worktrees/herdgate/hv-ui-settings`, nhánh `hv-ui-settings`, base `5bbd4cae`.
6 commit trên base, mỗi commit cây xanh (xem §5). Ảnh: `/tmp/hv-ui-settings/shots` (31 ảnh) và 6 ảnh đại diện ở `shots/`.
Mọi đường dẫn tính từ `herdview/` trừ khi ghi khác.

Baseline đo trên build của `5bbd4cae` (`/tmp/hv-ui-settings/build-before`); số "sau" đo trên build của HEAD
(`/tmp/hv-ui-settings/verify-final/build/web`). Cả hai dựng bằng `vite build --outDir /tmp/...` với
`HV_VITE_CACHE_DIR=/tmp/hv-ui-settings/vite-cache`, không đụng `herdview/dist/`.

## 0. Tóm tắt một trang

| # | Việc | Kết quả đo được |
|---|---|---|
| 1 | **Focus sau khi bỏ một hàng** | 0/26 hàng key-binding có nút xoá (không phải lỗi focus mà là không có hàng để bỏ); hàng phím cảm ứng: bỏ 1 phím → `document.activeElement` = `<body>` (**lỗi**). Nay focus sang nút nguy hiểm cùng hàng, thêm lại thì focus hàng mới. Quick replies đã đúng sẵn (chip ✕ trả focus về `ui-tagc__input`) — đo, không sửa |
| 2 | **Bộ xương giữ nhãn + ghost control** | Chunk Settings bị giữ 1500 ms: body **4 px**, panel **64 px**, **0** skeleton → nhảy 643 px. Nay: 8 nhãn thật + tiêu đề section + 7 ghost; panel 644 px lúc chờ, 645 px lúc xong, lệch đỉnh **10 px** thay vì 327 |
| 3 | **Lưu khi blur, một toast mỗi lần lưu; danger zone hỏi tên** | General có 7 control, **0** nút Save, **0** submit, và **0** toast khi đổi theme (pref vẫn ghi). Nay 1 toast/lần lưu, lặp cùng cài đặt trong 1,6 s thì thay chứ không chồng. `DataSection` reset-all: hộp thoại xác nhận giờ **đòi gõ `RESET`** mới bấm được; xoá cache thì không (cache tự dựng lại) |
| 4 | **Onboarding** | Guide: focus vào nút "Open Workbench" (nút đóng nằm trước trong DOM), **0** `[data-autofocus]`, "3/4" là chữ trần **không role**. Tips: **0** `[data-autofocus]`. Nay: đúng 1 `[data-autofocus]` trên hành động cần làm (guide + tips), "3/4" = `role="img"` tên "Step 3 of 4 done" (en) / "Xong 3/4 bước" (vi) |
| 5 | **Dialog sync** | 4 lỗi thật: (a) nút footer cách mép panel **4 px**, trên sheet 390 px là mép **màn hình** dưới home indicator; (b) mô tả bị cắt 1 dòng → câu lý do của link chooser (547 px) mất chữ ở cả hai khung; (c) **0** gợi ý bàn phím trong New…/Diagnostics; (d) coarse pointer vẫn chip 32 px trong khi mọi surface khác 44 px |
| 6 | **Lượt toàn vùng** | 4 lỗi thật: tiêu đề section Settings 13 px **dưới** H3 14 px (con nặng hơn cha); nhịp giữa các khối 48 px = 24 body + 24 section; focus ring của header rò vào **mọi** modal (2 class thắng 1 class, `BackLayers` nằm trong `<header>`); nút hành động của guide/tips không có ring riêng (rơi về `3px auto` của trình duyệt) |

Số liệu (§3): `tsc` 0 lỗi; unit **1314 = 1313/0/1** (baseline 1296 = 1295/0/1; +18 test); i18n en = vi **1954 = 1954**
(baseline 1950; +4 key); entry JS gz 306 857 → **308 138** (+1 281 B), CSS gz 56 749 → **57 137** (+388 B);
verify đầy đủ **43 pass / 0 fail / 3 skip** (3 skip là fixture `--real`, không đổi).

## 1. Việc 1 — focus sau khi bỏ một hàng (commit `66211987`)

**Học** (`screens/settings-security/focus.ts:12–35` `focusAfterRemove`, `:37–50` `useReturnFocus`): khi hàng cuối bị bỏ,
focus về hàng trước nó; khi hàng giữa bị bỏ, focus về hàng thay thế cùng vị trí; nếu hết hàng, về phần tử cha mang
`tabIndex={-1}`. `useReturnFocus` giữ node mở hộp thoại để Escape trả focus về đó.

**Đo trước** (`test/ui/measure-settings-focus.mjs`, build `5bbd4cae`):
- Key bindings: 26 hàng, **0** nút xoá — hàng không bị bỏ, chỉ "Change…"/record/Reset giữ focus trên nút vừa bấm. Không có
  lỗi focus ở đây; ghi số, không sửa.
- Touch key row: 13 hàng / 4 phím dự phòng. Bỏ phím thứ 2 → 12 hàng, `document.activeElement` = `<body>`. Thêm lại → 13 hàng,
  lại `<body>`. **Đây là lỗi**: người dùng bàn phím mất chỗ đứng sau mỗi lần xoá.
- Quick replies: chip ✕ **đã** trả focus về `ui-tagc__input` (hành vi của vendor `tag-input`) — đo, không sửa.

**Sửa**: kit recipe 25 `src/components/kit/Focus.ts` — `focusAfterRemove(container, removedIndex, options)`,
`focusRowAt(container, index)`, `useReturnFocus(opener)`. `KeyboardSection.tsx` gọi
`focusAfterRemove(control, 'button[data-danger="true"]')` sau khi xoá và focus hàng cuối mới khi thêm (`<ol>` nhận `tabIndex={-1}`
làm chỗ đứng cuối).

**Sau**: `keybindings-firefox.mjs` thêm khối `keyRowFocus`:
`{"rows":13,"afterDrop":{"inRow":true,"index":1,"name":"Remove Tab"},"afterAdd":{"index":12}}`.
`test/kit-focus.test.ts` 6 ca trên cây phần tử giả.

## 2. Việc 2 — bộ xương giữ nhãn + ghost control (commit `ee5a5587`)

**Học** (`screens/settings-general/settings-layout.tsx:108` "*labels don't load, so they stay*", `:198` ghost control mang
đúng kích thước control thật).

**Đo trước** (chunk `SettingsView` bị giữ 1500 ms): body **4 px**, panel **64 px**, đỉnh **424**, **0** skeleton;
khi chunk tới: 645/707/97 sau ~2,56 s → **tăng 643 px, nhảy 327 px**. Người dùng thấy hộp thoại rỗng bật lên rồi phình ra.

**Sửa**: kit recipe 26 `src/components/kit/SettingsSkeleton.tsx` — `role="status"`, 8 nhãn thật từ `SECTION_META` (entry đã có),
tiêu đề + mô tả section đang mở, 7 hàng ghost `aria-hidden` đúng cỡ đo được (`kit.css` `.hv-set4.hv-setsk`: 80dvh, 900 px;
điện thoại 100%; hai class vì `settings4.css` đặt `min-height:0`). `BackLayers.tsx` Suspense fallback `null` →
`<SettingsSkeleton …>`.

**Sau**: lúc chờ 644/705/107, lúc xong 645/707/97 — lệch panel 1 px, lệch đỉnh 10 px (thay vì 327). `ux-overlay-firefox.mjs`
thêm khối **C0**: giữ 1800 ms, kiểm role/busy/8 nhãn/tiêu đề/7 ghost/0 control/panel ≥ 660, rồi lúc xong: không còn skeleton,
lệch chiều cao ≤ 60 px, lệch đỉnh ≤ 40 px.

## 3. Việc 3 — lưu khi blur, một toast mỗi lần lưu; danger zone hỏi tên (commit `f026da8c`)

**Học** (`settings-general/index.tsx:23–27`): General ghi ngay khi đổi (blur/change), không có nút Save; một thông báo cho
mỗi lần lưu; và danger zone thì hỏi — *gõ tên* cho hành động không thể hoàn tác.

**Đo trước**: General 7 control, **0** nút Save, **0** nút submit. Bấm "Light": `s8.theme="light"` đã ghi, `<html data-theme="light">`
đã đổi, **0 toast** — tức là ghi mà không nói gì. Danger: reset-all mở `<dialog>`, 0 input, nút [Cancel, Reset all settings],
câu "This cannot be undone; export first to keep a copy." — xác nhận hai nút cho một hành động không lùi được.

**Sửa**:
- `settings/shared.ts`: `announceSaved(message)` (thay toast cùng nội dung trong 1,6 s thay vì chồng) và `useSaved()`.
  Key mới `settings.saved` ở cả hai từ điển.
- Nối vào General (theme/style/density/scale/explorer width), Terminal (font/line/scrollback/cursor/blink/local echo/touch keys),
  Notifications (os/sound/waiting/error/disconnected/quiet + clocks), Keyboard (lưu hàng), KeyBindings (đang ghi), QuickReplies,
  Machines (default/reconnect).
- `ConfirmDialog` viết lại: khi có `typedIntent` thì render kit `Dialog` với footer riêng — nút xác nhận **`disabled` thật**
  (AlertDialog của vendor chỉ có *busy*, không bao giờ `disabled`), `closeOnBackdrop={false}`, `[data-autofocus]` trên ô nhập,
  dòng trạng thái `role="status"`. Không có `typedIntent` thì giữ nguyên `AlertDialog`.
  Key mới `kit.confirm.{type,locked,unlocked}`, `set4.data.{resetWord,resetType}` (`"RESET"`).
  `DataSection` reset-all đi qua cổng; xoá cache thì không (cache dựng lại được).

**Sau**: `s8-shell-firefox.mjs` thêm khối save-toast (một "Saved: Theme", lặp lại thì **thay**, hai cài đặt khác nhau → hai toast)
và khối cổng gõ tên (ô nhập/nhãn/trạng thái/disabled/focus trong ô/gần đúng vẫn khoá/đúng từ mở khoá/không gì bị reset/Cancel
không reset gì). i18n 1954 = 1954.

Ghi chú cho người viết test sau: `TextField` của kit đặt `data-testid` của caller **lên chính `<input>`**, không lên wrapper.

## 4. Việc 4 — onboarding (commit `ae84538d`)

**Học** (`onboarding-website/onboarding-flow.tsx:102` — nút "bước trước", `:118` — preview `aria-hidden`, focus
`[data-autofocus]`, `:161` — "Bước n của m" qua `role="img"`; `onboarding/index.tsx:39–43` — checklist nhảy tới, panel
"next steps").

**Đo trước**: SetupGuide focus vào nút `s3e-guide-action`, **0** `[data-autofocus]`, "3/4" là chữ trần **không role**
(progressbar riêng có `aria-valuenow=75`); TipsPanel focus vào nút "Open palette", **0** `[data-autofocus]`. Cả hai panel 560 px.

**Vấn đề thật**: cả hai surface tồn tại để *làm một việc*, nhưng focus mở ra rơi vào **nút ✕** — vì `Dialog` gọi
`firstControl()` trên cây DOM và footer/✕ đứng trước body. Và "3/4" đọc lên là hai con số rời.

**Sửa**: `SetupGuide.tsx` đặt `[data-autofocus]` lên hành động của bước chưa xong đầu tiên (`firstPendingId`);
`TipsPanel.tsx` đặt lên hành động của tip đầu. `<p data-testid="s3e-guide-progress">` thành `role="img"` với
`aria-label` = `setup.stepOf` ("Step {done} of {n} done" / "Xong {done}/{n} bước"), phần chữ `aria-hidden`.
`TipText` chuyển sang dùng kit `Keys` (việc 5).

**Sau**: guide `autofocusEls: 1`, focus = `s3e-guide-action`; tips `autofocus: 1`, focus = `s3e-tip-action`;
guide `progressRole: "img"`, nhãn "Step 3 of 4 done". 390×844: cả hai là sheet 591 px (70dvh), không cuộn.
Suite `guide` khẳng định role/câu/tổng đúng 1 `[data-autofocus]`/và focus nằm trên nó, cho **cả hai** surface; `feedback`, `ux-overlay` xanh.

## 5. Việc 5 — dialog sync (commit `aa44bafa`)

Đo baseline trên build của commit trước, cả 1440×900 và 390×844:

| | New… | Diagnostics | Link chooser |
|---|---|---|---|
| panel | 560 px, radius 14 | 560 px, radius 14 | 400 px |
| header / body pad / footer | 44 / 16 / 52 | 44 / 16 / 52 | 44 / 16 / 52 |
| footer padding | `0 16px` | `0 16px` | `0 16px` |
| nút footer | 24 px, đáy cách panel **4 px** | 24 px, **hai hàng**, đáy cách panel **4 px** | 24 px |
| `kbd` chip | **0** | **0** | **0** |
| Esc → focus về opener | đúng | đúng | đúng |
| 390 px | sheet 591 px (70dvh) | sheet | sheet |

Bốn lỗi và cách sửa:

1. **Nút dính mép.** `kit.css` viết footer là `padding: 0 16px` — shorthand này xoá luôn 16 px dưới nút mà vendor đã đặt.
   Đo được: mọi dialog cách mép dưới panel 4 px; trên sheet 390 px là cách mép **màn hình** 4 px, dưới home indicator
   (Diagnostics: 4 nút, 2 hàng, y 820–844 của khung 844). Sửa: 52 px vẫn là *dải*, 16 px dưới nút trở lại; sheet thêm
   `max(16px, env(safe-area-inset-bottom))` ở mức 5 class (rule footer 3 class sẽ thắng nếu viết 2 class — đã thử và đo lại).
   Sau: footer sheet 60 px trên điện thoại, nút cách panel 16 px; coarse pointer 44 px (trước 32).
2. **Mô tả bị cắt.** Kit ép `ui-dlgc__desc` thành một dòng ellipsis. Câu lý do của link chooser ("The link does not name its
   host, and another host could hold a pane with the same name.") đo 547 px trong head 492 px (desk) và 322 px (phone) — mất chữ
   ở **cả hai**. Sửa: title vẫn một dòng; desc clamp **2 dòng** (`-webkit-line-clamp`). Sau: desc 31 px, `cut: false` ở cả hai khung.
3. **Không có gợi ý bàn phím.** Kit `Dialog` nhận prop `hints`, vẽ bằng recipe mới **27 `Keys`** (bọc `kbd`, đăng ký trong
   `kit-conventions` với danh sách legacy chỉ-ngắn-đi + dòng README): New… "Enter → Creates", "Esc → Cancels"; Diagnostics và
   chooser "Esc → Closes/Cancels". Chip cạnh nhãn là `aria-hidden` (nhãn đã nói việc đó); chip là toàn bộ nội dung gợi ý thì
   không. `test/kit-keys.test.ts` 6 ca.
4. **Coarse pointer giữ chip 32 px** trong khi mọi surface khác của kit tôn trọng 44 px.

`ConnectionDialog.tsx` **không đụng** (vùng Fleet). `DialogHost` không đổi — nó chỉ render ba dialog và chuyển tiếp open/close,
và phép đo xác nhận Esc trả focus về opener ở cả ba.

## 6. Việc 6 — lượt toàn vùng (commit `6b3a24fc`)

Quét chữ/khoảng cách/radius/focus cho cả 8 section Settings, guide, tips, và 3 dialog ở 1440×900 và 390×844.

**Lỗi 1 — thang chữ chạy ngược.** Tiêu đề section Settings render ở `--hv-text-md` (13 px) **dưới** H3 group 14 px: con nặng
hơn cha. Sửa: `--hv-text-lg` (15 px, 650). Sau, mọi section đọc 15 → 14 → 13 → 12,5.

**Lỗi 2 — nhịp gấp đôi.** Body Settings `gap: 24`, mỗi `SettingsSection` cộng thêm `margin-block-start: 24` → khối cách nhau
**48** trong khi bước lớn nhất của thang là 24. Sửa: container giữ nhịp (`margin-block-start: 0`). Sau: mọi section 23–24 px.

**Lỗi 3 — focus ring của header rò vào mọi modal.** `BackLayers` (mount Settings + cả ba dialog) là con của `<header>`, nên
`.hv-workbench-header :is(button, [role=button]):focus-visible` (2 class, inset −2) thắng rule 1 class của từng surface:
hàng nav Settings vẽ −2 thay vì +1 như đã viết. Sửa: `:not(dialog, dialog *)` trên cả ba selector. Sau: ring mọi control trong
Settings là `2px solid rgba(77,141,255,.8)` với offset riêng của nó.

**Lỗi 4 — guide/tips không có ring.** Nút hành động của guide và tips là control duy nhất trong vùng còn rơi về `3px auto`
của trình duyệt. Sửa: `.hv-s8-button:focus-visible` theo recipe §2.8. Sau: `2px solid` đúng màu app.

**Đã kiểm, không cần sửa**: loading/empty/error. Guide nói 4/4 với session sống và 3/4 với backend chết mà không bịa lỗi;
bốn section Settings (Machines/Data/Keyboard/Replies) đo khi backend offline vẫn trung thực — không empty-state giả, không
nuốt lỗi. Radius là thang đã ghi (`--aui-radius-sm` 5, `--aui-radius` 7, 3 cho chip), giống nhau ở cả hai khung.

## 7. Số liệu

| | Trước (`5bbd4cae`) | Sau (HEAD) |
|---|---|---|
| `tsc --noEmit` | 0 lỗi | **0 lỗi** |
| unit `node --test "test/*.test.ts"` | 1296 = 1295/0/1 | **1314 = 1313/0/1** |
| i18n en / vi | 1950 / 1950 | **1954 / 1954** |
| entry JS | 1 008 213 B / 306 857 gz | 1 012 975 / **308 138** (+1 281 gz) |
| entry CSS | 330 945 B / 56 749 gz | 333 091 / **57 137** (+388 gz) |
| verify đầy đủ | 43 pass / 0 fail / 3 skip | **43 pass / 0 fail / 3 skip** |

`verify.mjs --out /tmp/hv-ui-settings/verify-final --builds web,preview,kit --concurrency 1`: **PASS**, head `6b3a24fc142d`,
43 suite xanh, 3 skip là `terminal-pi`/`terminal-native`/`terminal-real` (fixture thật, cần `--real`).

## 8. Không làm / còn lại

- **`ConnectionDialog.tsx`**: không đụng (vùng Fleet). Nó dùng chung kit `Dialog` nên hưởng cả 4 sửa của việc 5, nhưng
  hình học riêng của nó không được đo trong đợt này.
- **Feed của Diagnostics** vẫn có scroller lồng: `max-h-[52vh]` bên trong body cũng `overflow: auto`. Đã thử cho feed chiếm
  hết body (`flex-1`) và **hoàn nguyên**: nó biến hộp thoại 190 px thành panel 756 px phủ gần hết khung. Giữ cap 52vh là
  quyết định có chủ ý (hộp thoại gọn), đã ghi số: 466/540 px ở 1440×900, 248/322 ở khung 480 cao.
- **Nhãn guide/tips**: tiêu đề `ui-dlgc__title` của vendor 15 px/500, khớp *cỡ* với heading Settings mới nhưng nhẹ hơn (500 vs 650).
  Để nguyên: đó là recipe Dialog dùng chung, đổi sẽ ảnh hưởng mọi hộp thoại ngoài vùng.
- **Fixture `--real`**: không chạy (cần môi trường thật), như baseline.
- **Test UI mới** cho cổng gõ tên chỉ nằm trong `s8-shell`; chưa có suite riêng cho `ConfirmDialog` như một recipe.

## 9. File đã đổi

```
herdview/src/components/kit/Focus.ts                    (mới, recipe 25)
herdview/src/components/kit/SettingsSkeleton.tsx        (mới, recipe 26)
herdview/src/components/kit/Keys.tsx                    (mới, recipe 27)
herdview/src/components/kit/Dialog.tsx                  (hints)
herdview/src/components/kit/ConfirmDialog.tsx           (typedIntent)
herdview/src/components/kit/index.ts                    (append 4 export)
herdview/src/components/kit/README.md                   (Round 6)
herdview/src/components/BackLayers.tsx                  (skeleton fallback)
herdview/src/components/SetupGuide.tsx                  (autofocus, stepOf)
herdview/src/components/TipsPanel.tsx                   (autofocus, Keys)
herdview/src/components/NewTerminalDialog.tsx           (hints)
herdview/src/components/DiagnosticsDialog.tsx           (hints)
herdview/src/components/DeepLinkChooser.tsx             (hints)
herdview/src/components/settings/{shared,General,Terminal,Notifications,Keyboard,KeyBindings,QuickReplies,Machines,Data}Section.tsx
herdview/src/components/settings/shared.ts
herdview/src/components/workbench/workbench.css         (:not(dialog, dialog *))
herdview/src/styles/{kit,s8,settings4}.css
herdview/src/lib/i18n.ts, i18n.vi.ts                    (+4 key mỗi bên)
herdview/test/kit-{focus,settings-skeleton,keys}.test.ts (mới)
herdview/test/kit-conventions.test.ts                   (R6 gate)
herdview/test/ui/{keybindings,ux-overlay,s8-shell,guide,new-dialog,deeplink}-firefox.mjs
herdview/test/ui/measure-settings-{focus,height,dialog}.mjs (mới/cập nhật)
docs/specs/.../shots/*.png                              (6 ảnh)
```
