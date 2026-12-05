# Kiểm kê TavrixUI cho Herdview — giai đoạn A

## Cách đọc

- **Đã kiểm tĩnh:** đối chiếu catalog, mở theo đúng `sourceFiles`, đọc byte (kể cả demo, CSS, JS chụp lại), duyệt cú pháp TS/TSX/JS và kiểm chi tiết triển khai theo từng id. Không dùng `description` để suy API. Mốc nguồn: `herdview/vendor/tavrix/UPSTREAM.md:3–7`. Không build hoặc chạy preview.
- **Địa chỉ:** một tiểu mục = một thư mục dưới [herdview/vendor/tavrix/code/](../../../herdview/vendor/tavrix/code/). `index.tsx:12,16` là dòng 12 và 16 của tệp tại thư mục ấy; số sau tên tệp trong hàng **Nguồn** là `wc -l`, không phải số byte. 25 file khác rỗng thiếu LF cuối: **155 218 LF = 155 243 dòng văn bản**. File 0 B không có “dòng 1”. Status là workflow upstream, không nói lên khả năng dùng.
- **API:** export là bề mặt ở entry, không nhập helper riêng, fixture hoặc tên class làm component. ᵀ = type/interface. Mũi tên phân biệt alias/default với binding nội bộ; JSON ghi tên công khai và tên khai báo của default có tên. Props của **component chính**: `!` bắt buộc theo type, `?` tuỳ chọn/default/DOM, `~` thấy đọc nhưng không có hợp đồng TS để kết luận bắt buộc. Với union, tra type theo variant; không bung toàn bộ DOM props qua spread.
- **Dependency:** chỉ import thực; React (kể cả jsx-runtime) và relative không phải package mới. Cạnh relative qua thư mục khác được ghi riêng, gồm cả demo. Chữ trong code mẫu, URL asset và JSDoc không phải package. **CSS/a11y/motion** xét entry, các module nguồn kèm trong mục và stylesheet, không lấy khả năng từ fixture, bundle site chụp lại của revenue-chat hay từ component import ở mục khác. Riêng agent-overview import trực tiếp sáu card JS kèm theo nên tính chúng. Với block ghép nhiều mục, theo các cạnh relative để biết a11y/motion của từng con; “không thấy” ở vỏ không có nghĩa toàn cây tĩnh. Class/biến/Tailwind là ví dụ, không phải bảng token đầy đủ. “—” = không tìm thấy bằng chứng trực tiếp, không phủ định hành vi native.
- **Motion:** `js` khi code điều khiển hiệu ứng (kể cả phối hợp CSS), `css` khi stylesheet/SMIL đảm nhiệm, `none` nếu không thấy. Không tính timer đồng hồ hay rAF chỉ đặt focus là animation. `reducedMotion: true` = có nhánh media/CSS hoặc JS giảm ít nhất một hiệu ứng; **không** chứng minh tắt hết animation/timer. A11y ghi dấu hiệu trong code, không phải chứng nhận screen reader, focus, tương phản hay touch target.
- **Cờ:** `rỗng` = mọi file 0 B; `gãy` = ngoài module graph đã duyệt (BROKEN.json); `gãy inspector` = hai ngoại lệ riêng ở catalog-vite.ts, không phải thiếu npm package; `chỉ demo` = entry chỉ cấp cảnh mẫu, không có component dữ liệu công khai (có thể vẫn export hằng mẫu hoặc nhận prop trình bày như thumbnail/theme). Không gắn cờ cho tranh có API minh hoạ độc lập chỉ vì không phải control; hai cảnh HTML chụp nguyên từ preview được ghi riêng là demo. Có demo hoặc có dữ liệu mặc định **không đủ** để gắn cờ này.
- **Chưa kiểm runtime; Fit và verdict là đề xuất cho B:** **dùng** = có API phù hợp để bọc trong kit; **có thể** = tham khảo/điều chỉnh theo điều kiện nêu; **không** = không nhập, hoặc viết mới nếu công việc cần. Không cấp quyền từ UI, không suy pass từ trạng thái, không tự đổi frame đã duyệt (`herdview/AGENTS.md:15–44`). Dùng nội bộ không giải quyết quyền phân phối 193 mục pro.

## Mục lục theo section

| Section | Đã kiểm kê |
|---|---:|
| [components](#components) | 162 |
| [screens](#screens) | 51 |
| [blocks](#blocks) | 16 |
| [illustrations](#illustrations) | 31 |
| [motion](#motion) | 8 |

**Tổng: 268/268** · rỗng 49 · gãy 3 · gãy inspector 2 · chỉ demo 39 · dùng 44 · có thể 116 · không 108.

## components

### `ai-answer` — AI Answer

**components · pro · done** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/ai-answer/`](../../../herdview/vendor/tavrix/code/components/ai-answer/)): `index.css` 2; `index.tsx` 983.
- Export (`index.tsx`): `answers` (← g), `sources` (← h), `AiAnswerDemo`, `default` (→ AiAnswerDemo) (index.tsx:981–983).
- Props chính (AiAnswerDemo · default, index.tsx:967): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-ansc__mark` (index.tsx:92), `ui-ansc__mark-big` (index.tsx:96); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: JS `requestAnimationFrame` (index.tsx:207) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-ansc-word` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:773; index.css:1).
- A11y: `aria-hidden`, `aria-label`, `role`, `aria-busy`, `aria-pressed`, `aria-live`, `tabIndex`, `aria-describedby`, `onFocus`, `onBlur`, `onKeyDown` (index.tsx:79,319–320,441,541,578,606,730,733–734,736); giá trị role: `list`, `listitem`, `tooltip` (index.tsx:320,367,622); phím: `Escape` (index.tsx:736); HTML: `a`, `button` (index.tsx:370,488).
- **Bằng chứng:** Bộ tách citation đổi chỉ số từ 1 sang 0, bỏ chỉ số ngoài danh sách và gộp các citation kề nhau ([`index.tsx:14–27`](../../../herdview/vendor/tavrix/code/components/ai-answer/index.tsx#L14-L27)).
- **Fit (§2):** Lấy bằng chứng — mượn cách nối trích dẫn với nguồn; viết EvidencePanel có request/hash, không nhập cả cảnh trả lời mẫu.

### `chat-composer` — Chat Composer

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/chat-composer/`](../../../herdview/vendor/tavrix/code/components/chat-composer/)): `index.css` 142; `index.tsx` 903.
- Export (`index.tsx`): `ChatModel`ᵀ, `ChatApp`ᵀ, `ChatComposerProps`ᵀ, `ChatComposer`, `ChatComposerDemo`, `default` (→ ChatComposer) (index.tsx:22–23,25,540,902–903).
- Props chính (ChatComposer, index.tsx:540): `placeholder?`, `models?`, `loadMs?`, `dictation?`, `onSend?`, `onModelChange?`, `onAttach?`, `onRequestApproval?`, `folders?`, `folder?`, `onFolderChange?`, `apps?`, `connectedApps?`, `onAppsChange?`, `className?` (index.tsx:26–27,29,31–42).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-ccc__menu` (index.tsx:470), `ui-ccc__menu-panel` (index.tsx:490); Tailwind: —; biến: `--aui-surface` (index.css:2), `--aui-radius` (index.css:8).
- Motion: JS `Web Animations API` (index.tsx:624) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-ccc-model-in` (index.tsx:773; index.css:33,116); `prefers-reduced-motion`: có nhánh (index.tsx:623; index.css:137).
- A11y: `aria-hidden`, `focus`, `inert`, `role`, `tabIndex`, `aria-label`, `aria-activedescendant`, `onKeyDown`, `aria-selected`, `aria-checked`, `readOnly`, `aria-haspopup`, `aria-expanded`, `aria-busy`, `disabled`, `aria-live` (index.tsx:47,421,476,491–495,518–519,765,796–797,808,843,896); giá trị role: `group`, `menu` (index.tsx:510,890); phím: `Enter`, `Escape`, `Tab` (index.tsx:455,458,462); HTML: `textarea`, `button` (index.tsx:763,792).
- **Bằng chứng:** Hàm công khai có cả onSend lẫn onRequestApproval; dictation có sẵn một câu tiếng Anh mặc định ([`index.tsx:540–554`](../../../herdview/vendor/tavrix/code/components/chat-composer/index.tsx#L540-L554)).
- **Fit (§2):** Giao / Hành động — tham khảo composer cho brief; thay dữ liệu model/app và không biến dictation hoặc yêu cầu approval thành input PTY.

### `thinking-state` — Thinking State

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/thinking-state/`](../../../herdview/vendor/tavrix/code/components/thinking-state/)): `demo.tsx` 204; `index.css` 2; `index.tsx` 356.
- Export (`index.tsx`): `t` (← a), `default` (→ a) (index.tsx:355–356).
- Export phụ (không phải API entry): `steps` (demo.tsx:202), `ThinkingStateDemo` (demo.tsx:203), `default → ThinkingStateDemo` (demo.tsx:204).
- Props chính (default, index.tsx:11): `steps~`, `doneLabel?`, `stepMs?`, `loop?`, `collapseOnDone?`, `onDone~`, `className~` (index.tsx:12–18).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-thinkc__head` (index.tsx:70), `ui-thinkc__mark` (index.tsx:75); Tailwind: —; biến: `--aui-ink` (index.css:1).
- Motion: JS `setTimeout` (index.tsx:43) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-thinkc-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-expanded`, `aria-hidden`, `aria-live` (index.tsx:71,76,120); HTML: `button`, `ol`, `a` (index.tsx:68,118,302).
- **Bằng chứng:** stepMs mặc định 1300 và collapseOnDone tách riêng khỏi onDone; tên export công khai không phải ThinkingState ([`index.tsx:11–23`](../../../herdview/vendor/tavrix/code/components/thinking-state/index.tsx#L11-L23)).
- **Fit (§2):** Giao — cho xem diễn tiến của request; phải lái bằng bước thật, không coi bộ đếm tự chạy là report.

### `writing-assistant` — Writing Assistant

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/writing-assistant/`](../../../herdview/vendor/tavrix/code/components/writing-assistant/)): `index.css` 2; `index.tsx` 434.
- Export (`index.tsx`): `WritingAssistantDemo`, `default` (→ WritingAssistantDemo) (index.tsx:433–434).
- Props chính (WritingAssistantDemo · default, index.tsx:427): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-wac__head` (index.tsx:193), `ui-wac__id` (index.tsx:196); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-wac-pink` (index.tsx:216).
- Motion: JS `setInterval` (index.tsx:111) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-wac-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:104; index.css:1).
- A11y: `aria-hidden`, `aria-label`, `tabIndex`, `aria-live`, `readOnly`, `onKeyDown`, `aria-pressed`, `disabled` (index.tsx:204,256,258,291,359,361,376,379); phím: `Enter` (index.tsx:362); HTML: `button`, `form`, `textarea` (index.tsx:253,348,355).
- **Bằng chứng:** Nội dung phản hồi rẽ nhánh theo chữ remind/shorter trong input chứ không lấy reply từ host ([`index.tsx:13–19`](../../../herdview/vendor/tavrix/code/components/writing-assistant/index.tsx#L13-L19)).
- **Fit (§2):** Không dùng — trả lời soạn thảo giả lập không phải reply của worker; không đưa vào luồng Hành động.

### `thinking-loader` — Thinking Loader

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/thinking-loader/`](../../../herdview/vendor/tavrix/code/components/thinking-loader/)): `index.css` 187; `index.tsx` 212.
- Export (`index.tsx`): `ThinkingLoaderProps`ᵀ, `ThinkingLoader` (index.tsx:14,44).
- Props chính (ThinkingLoader, index.tsx:44): `phases?`, `interval?`, `phase?`, `loop?`, `done?`, `doneLabel?`, `size?`, `variant?`, `className?` (index.tsx:16,18,20,22,24,26–27,29–30).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-tlc__icon` (index.tsx:154), `ui-tlc__spinner` (index.tsx:155); Tailwind: `[--ui-tlc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:3), `[--ui-tlc-text:var(--aui-muted,_rgba(0,_0,_0,_0.61))]` (index.css:4); biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:4).
- Motion: JS `setInterval` (index.tsx:75) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-tlc-ray` (index.tsx:110; index.css:67,158); `prefers-reduced-motion`: có nhánh (index.css:136).
- A11y: `role`, `aria-live`, `aria-hidden` (index.tsx:150–151,154); giá trị role: `status` (index.tsx:150).
- **Bằng chứng:** Không có phases thì lấy đúng một phase mặc định; interval dương được chặn dưới 200 ms ([`index.tsx:55–60`](../../../herdview/vendor/tavrix/code/components/thinking-loader/index.tsx#L55-L60)).
- **Fit (§2):** Hành động — phản hồi đang xử lý cạnh đích gửi; nhãn từ trạng thái hàng đợi thật, không báo đã nhận.

### `badge` — Badge

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/badge/`](../../../herdview/vendor/tavrix/code/components/badge/)): `demo.css` 123; `demo.tsx` 84; `index.css` 143; `index.tsx` 93.
- Export (`index.tsx`): `HugeIcon`ᵀ, `BadgeTone`ᵀ, `BadgeProps`ᵀ, `Badge` (index.tsx:15,17,19,36).
- Export phụ (không phải API entry): `BadgeDemo` (demo.tsx:23), `default → BadgeDemo` (demo.tsx:84).
- Props chính (Badge, index.tsx:36): `tone?`, `size?`, `dot?`, `live?`, `icon?`, `count?`, `max?`, `className?`, `children?` (index.tsx:21,23,25,27,29,31,33,36); còn kế thừa `ComponentPropsWithRef<"span">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-bdgc__dot` (index.tsx:56), `ui-bdgc__icon` (index.tsx:58); Tailwind: —; biến: `--aui-subtle` (index.css:5), `--aui-info-soft` (index.css:8).
- Motion: CSS/SVG `animation:`, `@keyframes ui-bdgc-live` (index.css:92,94); `prefers-reduced-motion`: có nhánh (index.css:121).
- A11y: `aria-hidden`, `focusable` (index.tsx:56,85).
- **Bằng chứng:** max mặc định 99; tone không thuộc TONES rơi về neutral ([`index.tsx:36–45`](../../../herdview/vendor/tavrix/code/components/badge/index.tsx#L36-L45)).
- **Fit (§2):** Vận hành / Shell — StatusPill cho online, stale, read, act; luôn có chữ ngoài chấm màu.

### `avatar` — Avatar

**components · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/avatar/`](../../../herdview/vendor/tavrix/code/components/avatar/)): `demo.tsx` 70; `index.css` 208; `index.tsx` 248.
- Export (`index.tsx`): `AvatarSize`ᵀ, `AvatarProps`ᵀ, `Avatar`, `AvatarGroupProps`ᵀ, `AvatarGroup` (index.tsx:21,23,44,113,123).
- Export phụ (không phải API entry): `AvatarDemo` (demo.tsx:13), `default → AvatarDemo` (demo.tsx:70).
- Props chính (Avatar, index.tsx:44): `name?`, `src?`, `size?`, `shape?`, `status?`, `kind?`, `seed?`, `color?`, `working?`, `className?`, `style?` (index.tsx:25,27,29,31,33,35,37,39,41,54–55); còn kế thừa `ComponentPropsWithRef<"span">`.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-avtc__face` (index.tsx:88), `ui-avtc__img` (index.tsx:92); Tailwind: `[--ui-avtc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:4), `[--ui-avtc-text:rgba(0,_0,_0,_0.61)]` (index.css:5); biến: `--aui-ink` (index.css:4), `--aui-subtle` (index.css:6).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-avtc-pixel` (index.css:93,126,200); `prefers-reduced-motion`: có nhánh (index.css:175).
- A11y: `role`, `aria-label`, `aria-hidden`, `alt` (index.tsx:82–84,94); giá trị role: `img`, `group` (index.tsx:82,134).
- **Bằng chứng:** Phần tử chấm trạng thái mang data-status nhưng aria-hidden; không đọc nó như một nhãn độc lập ([`index.tsx:101–108`](../../../herdview/vendor/tavrix/code/components/avatar/index.tsx#L101-L108)).
- **Fit (§2):** Giao — nhận diện worker kèm tên trong roster, không lấy chấm avatar làm nguồn trạng thái.

### `breadcrumb` — Breadcrumb

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/breadcrumb/`](../../../herdview/vendor/tavrix/code/components/breadcrumb/)): `demo.css` 163; `demo.tsx` 114; `index.css` 197; `index.tsx` 385.
- Export (`index.tsx`): `HugeIcon`ᵀ, `BreadcrumbItem`ᵀ, `BreadcrumbProps`ᵀ, `Breadcrumb` (index.tsx:28,30,40,49).
- Export phụ (không phải API entry): `default → BreadcrumbDemo` (demo.tsx:72).
- Props chính (Breadcrumb, index.tsx:49): `items!`, `separator?`, `maxItems?`, `className?`, `aria-label?`, `ref?` (index.tsx:42,44,46,53–55); còn kế thừa `ComponentPropsWithRef<"nav">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-bcrc__sep` (index.tsx:99), `ui-bcrc__item` (index.tsx:110); Tailwind: —; biến: `--aui-ink` (index.css:5), `--aui-muted` (index.css:6).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-bcrc-in` (index.css:73,78,169); `prefers-reduced-motion`: có nhánh (index.css:181).
- A11y: `role`, `aria-hidden`, `aria-label`, `aria-current`, `focus`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `onKeyDown`, `tabIndex`, `aria-disabled`, `focusable` (index.tsx:99,130,158,212,271–273,276,300,312,356); giá trị role: `presentation`, `menu`, `menuitem` (index.tsx:99,286,300); phím: `ArrowDown`, `ArrowUp`, `Home`, `End`, `Escape`, `Tab` (index.tsx:248–253); HTML: `nav`, `ol`, `a`, `button` (index.tsx:127,134,164,170).
- **Bằng chứng:** Số crumb ẩn bị chặn ở n − 2, kể cả khi phải thu thêm vì thiếu bề ngang ([`index.tsx:61–72`](../../../herdview/vendor/tavrix/code/components/breadcrumb/index.tsx#L61-L72)).
- **Fit (§2):** Tìm — breadcrumb host → workspace → pane trên phone; giữ tên host và đích khi thu gọn.

### `card` — Card

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/card/`](../../../herdview/vendor/tavrix/code/components/card/)): `demo.css` 190; `demo.tsx` 69; `index.css` 117; `index.tsx` 86.
- Export (`index.tsx`): `CardProps`ᵀ, `Card`, `CardHeaderProps`ᵀ, `CardHeader`, `CardContentProps`ᵀ, `CardContent`, `CardFooterProps`ᵀ, `CardFooter` (index.tsx:17,29,45,58,74,76,80,83).
- Export phụ (không phải API entry): `default → CardDemo` (demo.tsx:31).
- Props chính (Card, index.tsx:29): `as?`, `interactive?`, `selected?`, `className?`, `children?` (index.tsx:19,24,26,29); còn kế thừa `ComponentPropsWithRef<"div">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-crdc__icon` (index.tsx:63), `ui-crdc__titles` (index.tsx:64); Tailwind: —; biến: `--aui-surface` (index.css:5), `--aui-ink` (index.css:6).
- Motion: CSS/SVG `transition:` (index.css:35); `prefers-reduced-motion`: có nhánh (index.css:97).
- A11y: —.
- **Bằng chứng:** as chỉ chấp nhận div/section/article/li; interactive và selected trở thành data-attribute ([`index.tsx:29–36`](../../../herdview/vendor/tavrix/code/components/card/index.tsx#L29-L36)).
- **Fit (§2):** Lấy bằng chứng — vỏ thẻ report/HEAD; gắn nút thật cho hành động, không coi interactive là button.

### `checkbox` — Checkbox

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/checkbox/`](../../../herdview/vendor/tavrix/code/components/checkbox/)): `demo.css` 48; `demo.tsx` 61; `index.css` 113; `index.tsx` 104.
- Export (`index.tsx`): `CheckboxProps`ᵀ, `Checkbox` (index.tsx:14,27).
- Export phụ (không phải API entry): `CheckboxDemo` (demo.tsx:15), `default → CheckboxDemo` (demo.tsx:61).
- Props chính (Checkbox, index.tsx:27): `label?`, `description?`, `indeterminate?`, `error?`, `variant?`, `className?`, `id?`, `disabled?`, `ref?`, `aria-describedby?` (index.tsx:16,18,20,22,24,33–37); còn kế thừa `ComponentPropsWithRef<"input">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-chkc__row` (index.tsx:59), `ui-chkc__control` (index.tsx:60); Tailwind: —; biến: `--aui-ink` (index.css:5), `--aui-muted` (index.css:6).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-chkc-message` (index.css:49,66,90); `prefers-reduced-motion`: có nhánh (index.css:94).
- A11y: `htmlFor`, `disabled`, `aria-invalid`, `aria-describedby`, `aria-hidden`, `aria-live` (index.tsx:59,72–74,77,96); HTML: `label`, `input` (index.tsx:59,61).
- **Bằng chứng:** aria-describedby ghép mô tả sẵn có, description và id lỗi thay vì chỉ trỏ tới một hint ([`index.tsx:69–76`](../../../herdview/vendor/tavrix/code/components/checkbox/index.tsx#L69-L76)).
- **Fit (§2):** Phát hành — checklist của cha với kết quả chưa biết; check của người đọc không phải probe đã pass.

### `color-picker` — Color Picker

**components · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/color-picker/`](../../../herdview/vendor/tavrix/code/components/color-picker/)): `demo.css` 73; `demo.tsx` 59; `index.css` 232; `index.tsx` 563.
- Export (`index.tsx`): `ColorPreset`ᵀ, `ColorPickerPanelProps`ᵀ, `ColorPickerProps`ᵀ, `ColorPicker`, `ColorPickerPanel` (index.tsx:28,43,45,70,217).
- Export phụ (không phải API entry): `ColorPickerDemo` (demo.tsx:27), `default → ColorPickerDemo` (demo.tsx:59).
- Props chính (ColorPicker, index.tsx:70): `value?`, `defaultValue?`, `onValueChange?`, `alpha?`, `presets?`, `open?`, `defaultOpen?`, `onOpenChange?`, `label?`, `showValue?`, `size?`, `side?`, `align?`, `name?`, `className?`, `disabled?`, `ref?`, `onClick?` (index.tsx:32,34,36,38,40,48,50–51,53,55,57,59,61,63,85–88); còn kế thừa `ComponentPropsWithRef<"button">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-clpc__trigger` (index.tsx:187), `ui-clpc__swatch` (index.tsx:198); Tailwind: —; biến: `--aui-ink` (index.css:5), `--aui-muted` (index.css:7).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-clpc-in` (index.css:57,95,191); `prefers-reduced-motion`: có nhánh (index.css:210).
- A11y: `focus`, `focusin`, `focusout`, `keydown`, `disabled`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `aria-hidden`, `role`, `aria-label`, `tabIndex`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext`, `onKeyDown`, `aria-orientation`, `aria-invalid`, `onBlur`, `aria-checked` (index.tsx:133,139–140,159,189–192,198,207,275,278–281,283,311,358,369,393); giá trị role: `dialog`, `slider`, `radiogroup`, `radio` (index.tsx:207,274,386,391); phím: `Escape`, `Enter`, `ArrowRight`, `ArrowDown`, `ArrowLeft`, `ArrowUp`, `Home`, `End` (index.tsx:146,375,404–405); HTML: `button`, `input`, `label` (index.tsx:179,205,350).
- **Bằng chứng:** Ô nhập hex có data-invalid ngay trên nhãn khi giá trị nhập sai ([`index.tsx:350–354`](../../../herdview/vendor/tavrix/code/components/color-picker/index.tsx#L350-L354)).
- **Fit (§2):** Học — chọn màu nhãn Notes nếu cần, kèm tên; không cho sửa màu ngữ nghĩa read/act.

### `date-picker` — Date Picker

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/date-picker/`](../../../herdview/vendor/tavrix/code/components/date-picker/)): `demo.css` 25; `demo.tsx` 36; `index.css` 197; `index.tsx` 490.
- Export (`index.tsx`): `DatePickerProps`ᵀ, `DatePicker` (index.tsx:18,113).
- Export phụ (không phải API entry): `DatePickerDemo` (demo.tsx:11), `default → DatePickerDemo` (demo.tsx:36).
- Props chính (DatePicker, index.tsx:113): `value?`, `defaultValue?`, `onChange?`, `min?`, `max?`, `isDateDisabled?`, `locale?`, `weekStartsOn?`, `placeholder?`, `label?`, `hint?`, `error?`, `optional?`, `size?`, `disabled?`, `name?`, `required?`, `today?`, `defaultOpen?`, `id?`, `className?`, `aria-label?`, `ref?` (index.tsx:20,22,24,26,28,30,32,34,36,38,40,42,44,46–47,49–50,52,54–58).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-dpkc__head` (index.tsx:308), `ui-dpkc__label` (index.tsx:309); Tailwind: —; biến: `--aui-ink` (index.css:5), `--aui-muted` (index.css:8).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-dpkc-open` (index.css:79,89,160); `prefers-reduced-motion`: có nhánh (index.css:169).
- A11y: `focus`, `htmlFor`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-invalid`, `aria-required`, `disabled`, `onKeyDown`, `aria-hidden`, `role`, `aria-modal`, `onBlur`, `aria-live`, `aria-selected`, `tabIndex`, `aria-current`, `aria-disabled`, `onFocus` (index.tsx:197,309,324–332,334,344,361–362,372,382,407,414,416–417,419); giá trị role: `dialog`, `grid`, `row`, `columnheader`, `gridcell` (index.tsx:361,392–393,395,407); phím: `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `PageUp`, `PageDown`, `Home`, `End`, `Enter`, `Escape` (index.tsx:265–273,338); HTML: `label`, `button`, `input` (index.tsx:309,315,354).
- **Bằng chứng:** Khi chọn ngày đầu tuần, code có tập SUNDAY_FIRST và dùng region để trả về 0 hoặc 1 ([`index.tsx:95–106`](../../../herdview/vendor/tavrix/code/components/date-picker/index.tsx#L95-L106)).
- **Fit (§2):** Tìm — lọc lịch sử verify theo ngày; truyền locale thay vì khoá tuần theo US.

### `dropdown-menu` — Dropdown Menu

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/dropdown-menu/`](../../../herdview/vendor/tavrix/code/components/dropdown-menu/)): `demo.css` 49; `demo.tsx` 169; `index.css` 190; `index.tsx` 679.
- Export (`index.tsx`): `HugeIcon`ᵀ, `DropdownMenuItem`ᵀ, `DropdownMenuTriggerProps`ᵀ, `DropdownMenuProps`ᵀ, `DropdownMenu` (index.tsx:26,28,56,64,94).
- Export phụ (không phải API entry): `DropdownMenuDemo` (demo.tsx:86), `default → DropdownMenuDemo` (demo.tsx:169).
- Props chính (DropdownMenu, index.tsx:94): `trigger!`, `items!`, `align?`, `side?`, `title?`, `header?`, `open?`, `defaultOpen?`, `onOpenChange?`, `menuClassName?`, `width?`, `empty?`, `className?`, `aria-label?` (index.tsx:66–67,69,71,73,75,77–79,81,83,85,87,89).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-dmc__title` (index.tsx:222), `ui-dmc__list` (index.tsx:396); Tailwind: `[--ui-dmc-surface:var(--aui-overlay,_var(--aui-surface,_#ffffff))]` (index.css:3), `[--ui-dmc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:4); biến: `--aui-overlay` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-dmc-in` (index.css:48,83,164); `prefers-reduced-motion`: có nhánh (index.css:142).
- A11y: `focus`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `onKeyDown`, `onBlur`, `role`, `aria-orientation`, `aria-labelledby`, `aria-label`, `tabIndex`, `onFocus`, `aria-hidden`, `aria-checked`, `aria-disabled`, `focusable` (index.tsx:134,149,210–211,216,397–401,403,411,425–426,642); giá trị role: `menu`, `separator` (index.tsx:397,419); phím: `ArrowDown`, `ArrowUp`, `Home`, `PageUp`, `End`, `PageDown`, `ArrowRight`, `ArrowLeft`, `Escape`, `Enter`, `Tab` (index.tsx:196,341–342,344–345,347,353,359,362,367); HTML: `kbd` (index.tsx:461).
- **Bằng chứng:** ArrowDown/ArrowUp trên trigger mở menu, tách đường này khỏi sự kiện phát từ panel đang mở ([`index.tsx:194–201`](../../../herdview/vendor/tavrix/code/components/dropdown-menu/index.tsx#L194-L201)).
- **Fit (§2):** Shell / phone — menu theo ngữ cảnh host/pane qua recipe Menu; không thêm một nút ⋯ vào frame.

### `pagination` — Pagination

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/pagination/`](../../../herdview/vendor/tavrix/code/components/pagination/)): `demo.css` 133; `demo.tsx` 64; `index.css` 116; `index.tsx` 246.
- Export (`index.tsx`): `PaginationProps`ᵀ, `Pagination` (index.tsx:14,38).
- Export phụ (không phải API entry): `PaginationDemo` (demo.tsx:31), `default → PaginationDemo` (demo.tsx:64).
- Props chính (Pagination, index.tsx:38): `page!`, `onPageChange!`, `total?`, `pageSize?`, `pageCount?`, `pageSizes?`, `onPageSizeChange?`, `siblings?`, `compact?`, `disabled?`, `className?`, `aria-label?`, `ref?` (index.tsx:16–17,19,21,23,25,27,29,31,33,49–51); còn kế thừa `ComponentPropsWithRef<"nav">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-pgnc__info` (index.tsx:125), `ui-pgnc__size` (index.tsx:127); Tailwind: `[--ui-pgnc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:3), `[--ui-pgnc-text:rgba(0,_0,_0,_0.61)]` (index.css:4); biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:5).
- Motion: CSS/SVG `transition:` (index.css:52); `prefers-reduced-motion`: có nhánh (index.css:100).
- A11y: `focus`, `aria-label`, `disabled`, `aria-live`, `aria-atomic`, `aria-disabled`, `aria-hidden`, `aria-current`, `focusable` (index.tsx:95,119,133,152,175,184,194,235); HTML: `nav`, `label`, `select`, `button` (index.tsx:112,127,130,171).
- **Bằng chứng:** total không hữu hạn hoặc không có thì biến rows là null; pageSize được ép về số nguyên ít nhất 1 ([`index.tsx:54–59`](../../../herdview/vendor/tavrix/code/components/pagination/index.tsx#L54-L59)).
- **Fit (§2):** Tìm / Lấy bằng chứng — phân trang audit/report; không truyền total=0 thay cho chưa tải.

### `popover` — Popover

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/popover/`](../../../herdview/vendor/tavrix/code/components/popover/)): `demo.css` 1; `demo.tsx` 139; `index.css` 5; `index.tsx` 357.
- Export (`index.tsx`): `PopoverProps`ᵀ, `Popover` (index.tsx:14,40).
- Export phụ (không phải API entry): `PopoverDemo` (demo.tsx:51), `default → PopoverDemo` (demo.tsx:139).
- Props chính (Popover, index.tsx:40): `open!`, `onClose!`, `children?`, `side?`, `align?`, `offset?`, `anchor?`, `title?`, `description?`, `width?`, `focusOnOpen?`, `unstyled?`, `ref?`, `className?`, `style?`, `role?` (index.tsx:15,17–18,20,22,24,26,28,30,32,34,36–37,53–55); còn kế thừa `ComponentPropsWithoutRef<"div">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (chỉ chú thích); style trong TSX (index.tsx:167); class: `ui-popc__head` (index.tsx:171), `ui-popc__title` (index.tsx:173); Tailwind: —; biến: `--aui-overlay` (index.tsx:271), `--aui-ink` (index.tsx:272).
- Motion: CSS/SVG `animation:`, `@keyframes ui-popc-in` (index.tsx:288,333); `prefers-reduced-motion`: có nhánh (index.tsx:344).
- A11y: `focus`, `focusin`, `focusout`, `keydown`, `role`, `aria-labelledby`, `aria-describedby`, `tabIndex` (index.tsx:98,103–104,136,157–160); phím: `Escape` (index.tsx:119).
- **Bằng chứng:** Có nhánh showPopover trên top layer và helper refocus dùng timeout, không phải animation JS ([`index.tsx:209–219`](../../../herdview/vendor/tavrix/code/components/popover/index.tsx#L209-L219)).
- **Fit (§2):** Shell / Tìm — Peek thông tin host; khi bấm ngoài hay Escape trả focus về đúng trigger.

### `rating` — Rating

**components · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/rating/`](../../../herdview/vendor/tavrix/code/components/rating/)): `demo.tsx` 39; `index.css` 122; `index.tsx` 434.
- Export (`index.tsx`): `StarRatingProps`ᵀ, `ThumbsRatingProps`ᵀ, `RatingProps`ᵀ, `Rating` (index.tsx:26,38,47,49).
- Export phụ (không phải API entry): `RatingDemo` (demo.tsx:9), `default → RatingDemo` (demo.tsx:39).
- Props chính (Rating, index.tsx:49): `readOnly?`, `disabled?`, `size?`, `allowClear?`, `name?`, `variant?`, `value?`, `defaultValue?`, `onValueChange?`, `max?`, `getValueLabel?`, `labels?` (index.tsx:16–17,19,21,23,27,29–31,33,35,44); còn kế thừa `ComponentPropsWithRef<"div">`.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); style trong TSX (index.tsx:53); class: `ui-rtgc__star` (index.tsx:95), `ui-rtgc__glyph` (index.tsx:177); Tailwind: —; biến: `--aui-muted` (index.tsx:318), `--aui-ink` (index.tsx:319).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-rtgc-pop` (index.tsx:364,374,404); `prefers-reduced-motion`: có nhánh (index.tsx:417).
- A11y: `role`, `aria-label`, `focus`, `aria-disabled`, `aria-checked`, `tabIndex`, `disabled`, `onKeyDown`, `aria-hidden`, `focusable` (index.tsx:93,125,133,150,152–153,159,181,183); giá trị role: `img`, `radiogroup`, `radio` (index.tsx:93,131,148); phím: `Delete`, `Backspace`, `Home`, `End`, `ArrowUp`, `ArrowLeft`, `ArrowRight`, `ArrowDown` (index.tsx:111,119); HTML: `button`, `input` (index.tsx:145,165).
- **Bằng chứng:** Giới hạn số mức: max được ép về khoảng 1–50, mặc định 5 ([`index.tsx:82–86`](../../../herdview/vendor/tavrix/code/components/rating/index.tsx#L82-L86)).
- **Fit (§2):** Học — phản hồi cá nhân tuỳ chọn trên Notes; không dùng số sao thay verdict.

### `select` — Select

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/select/`](../../../herdview/vendor/tavrix/code/components/select/)): `demo.tsx` 38; `index.css` 204; `index.tsx` 382.
- Export (`index.tsx`): `SelectOption`ᵀ, `SelectProps`ᵀ, `Select` (index.tsx:14,24,52).
- Export phụ (không phải API entry): `SelectDemo` (demo.tsx:29).
- Props chính (Select, index.tsx:52): `options!`, `value?`, `defaultValue?`, `onChange?`, `placeholder?`, `label?`, `hint?`, `error?`, `optional?`, `size?`, `disabled?`, `name?`, `required?`, `id?`, `className?`, `aria-label?`, `ref?` (index.tsx:25,27–29,31,33,35,37,39,41–42,44–49).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-selc__head` (index.tsx:248), `ui-selc__label` (index.tsx:249); Tailwind: `[--ui-selc-title:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:3), `[--ui-selc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:4); biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:5).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-selc-in` (index.css:68,100,169); `prefers-reduced-motion`: có nhánh (index.css:145).
- A11y: `focus`, `htmlFor`, `role`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-invalid`, `aria-required`, `disabled`, `onKeyDown`, `aria-hidden`, `aria-selected`, `aria-disabled`, `aria-live` (index.tsx:116,249,264–274,276,279,312–313,336); giá trị role: `combobox`, `listbox`, `option` (index.tsx:264,296,310); phím: `ArrowDown`, `ArrowUp`, `Enter`, `Home`, `PageUp`, `End`, `PageDown`, `Escape`, `Tab` (index.tsx:196,211–212,216–217,227,231); HTML: `label`, `button`, `input` (index.tsx:249,255,290).
- **Bằng chứng:** Khi đặt listbox, code giới hạn chiều cao mong muốn ở 288 trước khi đặt popover ([`index.tsx:130–147`](../../../herdview/vendor/tavrix/code/components/select/index.tsx#L130-L147)).
- **Fit (§2):** Kết nối — chọn room có nhãn và chưa chọn; không lấy option đầu khi có hai room.

### `switch` — Switch

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/switch/`](../../../herdview/vendor/tavrix/code/components/switch/)): `demo.css` 14; `demo.tsx` 18; `index.css` 92; `index.tsx` 65.
- Export (`index.tsx`): `SwitchProps`ᵀ, `Switch` (index.tsx:13,24).
- Export phụ (không phải API entry): `SwitchDemo` (demo.tsx:4).
- Props chính (Switch, index.tsx:24): `label?`, `description?`, `placement?`, `size?`, `className?`, `id?`, `disabled?`, `ref?`, `aria-describedby?` (index.tsx:15,17,19,21,24); còn kế thừa `ComponentPropsWithRef<"input">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-swc__row` (index.tsx:36), `ui-swc__control` (index.tsx:37); Tailwind: `[--ui-swc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:3), `[--ui-swc-subtle:var(--aui-muted,_rgba(0,_0,_0,_0.45))]` (index.css:4); biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:4).
- Motion: CSS/SVG `transition:` (index.css:43); `prefers-reduced-motion`: có nhánh (index.css:76).
- A11y: `htmlFor`, `role`, `disabled`, `aria-describedby`, `aria-hidden` (index.tsx:36,43,45–46,48); giá trị role: `switch` (index.tsx:43); HTML: `label`, `input` (index.tsx:36,38).
- **Bằng chứng:** Input dùng role switch và ghép id của description vào aria-describedby ([`index.tsx:39–47`](../../../herdview/vendor/tavrix/code/components/switch/index.tsx#L39-L47)).
- **Fit (§2):** Vận hành — thay tuỳ chọn có backend thật, không dùng switch local để tự nâng read thành act.

### `tag-input` — Tag Input

**components · free · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/tag-input/`](../../../herdview/vendor/tavrix/code/components/tag-input/)): `demo.css` 27; `demo.tsx` 33; `index.css` 171; `index.tsx` 300.
- Export (`index.tsx`): `TagInputProps`ᵀ, `TagInput` (index.tsx:14,47).
- Export phụ (không phải API entry): `default → TagInputDemo` (demo.tsx:8).
- Props chính (TagInput, index.tsx:47): `value?`, `defaultValue?`, `onChange?`, `label?`, `hint?`, `error?`, `optional?`, `placeholder?`, `validate?`, `normalize?`, `splitOnSpace?`, `max?`, `avatar?`, `disabled?`, `name?`, `id?`, `className?`, `aria-label?`, `ref?` (index.tsx:16–18,20,22,24,26–27,29,31,33,35,37–38,40–44).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tagc__head` (index.tsx:195), `ui-tagc__label` (index.tsx:196); Tailwind: `[--ui-tagc-title:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:3), `[--ui-tagc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:4); biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:5).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-tagc-in` (index.css:58,79,161); `prefers-reduced-motion`: có nhánh (index.css:137).
- A11y: `focus`, `htmlFor`, `tabIndex`, `onKeyDown`, `aria-hidden`, `aria-label`, `disabled`, `aria-invalid`, `aria-describedby`, `onBlur`, `aria-live`, `role` (index.tsx:128,196,217,221,225,235,256,261–262,274,284,295); giá trị role: `status` (index.tsx:295); phím: `Enter`, `Tab`, `Backspace`, `ArrowLeft`, `Escape`, `ArrowRight`, `Delete` (index.tsx:136,145,154,159,172,176); HTML: `label`, `button`, `input` (index.tsx:196,231,246).
- **Bằng chứng:** Khi tách một lần dán, so từng giá trị với cả tags hiện có lẫn mảng added của chính lượt này ([`index.tsx:96–113`](../../../herdview/vendor/tavrix/code/components/tag-input/index.tsx#L96-L113)).
- **Fit (§2):** Tạo / Giao — thêm nhãn phạm vi hoặc nhãn bằng chứng; chuẩn hoá trùng trước khi lưu brief.

### `text-area` — Text Area

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/text-area/`](../../../herdview/vendor/tavrix/code/components/text-area/)): `demo.css` 4; `demo.tsx` 19; `index.css` 172; `index.tsx` 255.
- Export (`index.tsx`): `TextAreaProps`ᵀ, `TextArea` (index.tsx:13,41).
- Export phụ (không phải API entry): `default → TextAreaDemo` (demo.tsx:10).
- Props chính (TextArea, index.tsx:41): `label?`, `hint?`, `error?`, `optional?`, `counter?`, `minRows?`, `maxRows?`, `expandable?`, `expandedRows?`, `expanded?`, `onExpandedChange?`, `onSubmitShortcut?`, `inputClassName?`, `className?`, `id?`, `value?`, `defaultValue?`, `onChange?`, `onKeyDown?`, `disabled?`, `readOnly?`, `maxLength?`, `ref?`, `aria-describedby?` (index.tsx:15,17,19,21,23,25,27,29,31,33–34,36,38,54,56–65); còn kế thừa `ComponentPropsWithRef<"textarea">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tac__head` (index.tsx:160), `ui-tac__label` (index.tsx:161); Tailwind: `[--ui-tac-title:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:3), `[--ui-tac-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:4); biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:5).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-tac-nudge` (index.css:49,53,155); `prefers-reduced-motion`: có nhánh (index.css:129).
- A11y: `htmlFor`, `disabled`, `readOnly`, `aria-label`, `aria-invalid`, `aria-describedby`, `aria-keyshortcuts`, `onKeyDown`, `aria-pressed`, `aria-controls`, `aria-live`, `aria-hidden` (index.tsx:161,180–181,184–187,193,206–207,219,244); phím: `Enter` (index.tsx:194); HTML: `label`, `textarea`, `button` (index.tsx:161,168,202).
- **Bằng chứng:** Shortcut chỉ gọi onSubmitShortcut với Ctrl/Meta+Enter và khi nativeEvent.isComposing là false ([`index.tsx:194–197`](../../../herdview/vendor/tavrix/code/components/text-area/index.tsx#L194-L197)).
- **Fit (§2):** Giao / Hành động — soạn nháp brief có submit tường minh, tách khỏi gửi Enter cho terminal.

### `text-field` — Text Field

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/text-field/`](../../../herdview/vendor/tavrix/code/components/text-field/)): `demo.css` 6; `demo.tsx` 22; `index.css` 215; `index.tsx` 292.
- Export (`index.tsx`): `TextFieldProps`ᵀ, `TextField` (index.tsx:13,40).
- Export phụ (không phải API entry): `TextFieldDemo` (demo.tsx:7).
- Props chính (TextField, index.tsx:40): `label?`, `hint?`, `error?`, `prefix?`, `suffix?`, `size?`, `optional?`, `clearable?`, `copyable?`, `counter?`, `onClear?`, `inputClassName?`, `onKeyDown?`, `className?`, `id?`, `type?`, `value?`, `defaultValue?`, `onChange?`, `disabled?`, `readOnly?`, `maxLength?`, `ref?`, `aria-describedby?` (index.tsx:15,17,19,21,23,25,27,29,31,33,35,37,52–53,55–64); còn kế thừa `ComponentPropsWithRef<"input">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tfc__head` (index.tsx:134), `ui-tfc__label` (index.tsx:135); Tailwind: `[--ui-tfc-title:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:3), `[--ui-tfc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:4); biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:5).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-tfc-nudge` (index.css:62,72,194); `prefers-reduced-motion`: có nhánh (index.css:167).
- A11y: `focus`, `htmlFor`, `disabled`, `readOnly`, `aria-label`, `aria-invalid`, `aria-describedby`, `onKeyDown`, `tabIndex`, `aria-pressed`, `role`, `aria-live`, `aria-hidden` (index.tsx:108,135,168–169,171–173,176,191,200,223,231,257); giá trị role: `status` (index.tsx:223); phím: `Escape` (index.tsx:178); HTML: `label`, `input`, `button` (index.tsx:135,156,191).
- **Bằng chứng:** Đường copy await clipboard.writeText; trạng thái copied có timer xoá sau 1600 ms ([`index.tsx:113–124`](../../../herdview/vendor/tavrix/code/components/text-field/index.tsx#L113-L124)).
- **Fit (§2):** Kết nối / Tạo — trường endpoint, tên workspace và lỗi; không bật copy cho bí mật chỉ vì có prop.

### `time-picker` — Time Picker

**components · free · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/time-picker/`](../../../herdview/vendor/tavrix/code/components/time-picker/)): `demo.css` 27; `demo.tsx` 30; `index.css` 216; `index.tsx` 541.
- Export (`index.tsx`): `TimePickerProps`ᵀ, `TimePicker` (index.tsx:16,127).
- Export phụ (không phải API entry): `default → TimePickerDemo` (demo.tsx:10).
- Props chính (TimePicker, index.tsx:127): `value?`, `defaultValue?`, `onChange?`, `step?`, `min?`, `max?`, `hourCycle?`, `locale?`, `placeholder?`, `label?`, `hint?`, `error?`, `optional?`, `size?`, `disabled?`, `name?`, `required?`, `id?`, `className?`, `aria-label?`, `ref?` (index.tsx:18,20,22,24,26,28,30,32,34,36,38,40,42,44–45,47–52).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tpkc__head` (index.tsx:373), `ui-tpkc__label` (index.tsx:374); Tailwind: `[--ui-tpkc-title:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:3), `[--ui-tpkc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:4); biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:5).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-tpkc-in` (index.css:61,125,193); `prefers-reduced-motion`: có nhánh (index.css:168).
- A11y: `htmlFor`, `focus`, `aria-hidden`, `role`, `aria-autocomplete`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `aria-label`, `aria-describedby`, `aria-invalid`, `aria-required`, `disabled`, `onKeyDown`, `onBlur`, `tabIndex`, `aria-labelledby`, `aria-selected`, `aria-live` (index.tsx:374,380–381,393,398–405,407,410,412,420,441,453,471); giá trị role: `combobox`, `listbox`, `option` (index.tsx:393,440,451); phím: `ArrowDown`, `ArrowUp`, `PageDown`, `PageUp`, `Enter`, `Escape`, `Tab` (index.tsx:317,322,326,331,336,346,356); HTML: `label`, `input`, `button` (index.tsx:374,384,417).
- **Bằng chứng:** Parser có bảng mã điểm zero của nhiều bộ chữ số thay vì chỉ chấp nhận ASCII ([`index.tsx:70–77`](../../../herdview/vendor/tavrix/code/components/time-picker/index.tsx#L70-L77)).
- **Fit (§2):** Vận hành — đặt giờ yên trong ngày, phối hợp với múi giờ host; không dùng thay cho timestamp hết hạn.

### `combobox` — Combobox

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/combobox/`](../../../herdview/vendor/tavrix/code/components/combobox/)): `index.css` 2; `index.tsx` 878.
- Export (`index.tsx`): `ComboboxDemo`, `default` (→ ComboboxDemo) (index.tsx:877–878).
- Props chính (ComboboxDemo · default, index.tsx:864): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-cbxc__icon` (index.tsx:43), `ui-cbxc__avatar` (index.tsx:46); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: JS `Web Animations API` (index.tsx:86) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-cbxc-open` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:14; index.css:1).
- A11y: `alt`, `aria-hidden`, `role`, `aria-selected`, `focus`, `onBlur`, `htmlFor`, `aria-label`, `tabIndex`, `aria-expanded`, `aria-controls`, `aria-autocomplete`, `aria-activedescendant`, `onKeyDown`, `aria-multiselectable`, `aria-labelledby`, `aria-live` (index.tsx:48,54,122–123,462,484,490,545,570,617–620,625,652–653,784); giá trị role: `option`, `list`, `combobox`, `listbox`, `group` (index.tsx:122,544,616,651,670); phím: `Backspace`, `ArrowDown`, `ArrowUp`, `Enter`, `Escape`, `Tab` (index.tsx:437–438,445,448,450); HTML: `label`, `button`, `input`, `kbd` (index.tsx:487,567,607,769).
- **Bằng chứng:** Query được normalize NFD rồi bỏ dấu kết hợp bằng Unicode property M trước khi hạ chữ thường ([`index.tsx:24`](../../../herdview/vendor/tavrix/code/components/combobox/index.tsx#L24)).
- **Fit (§2):** Tìm — mượn cách tìm bỏ dấu cho Picker; viết API nhận danh sách host vì entry chỉ là demo.

### `command-menu` — Command Menu

**components · pro · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/command-menu/`](../../../herdview/vendor/tavrix/code/components/command-menu/)): `demo.tsx` 17; `index.css` 2; `index.tsx` 836.
- Export (`index.tsx`): `n` (← c), `t` (← h), `default` (→ h) (index.tsx:835–836).
- Export phụ (không phải API entry): `CommandMenuDemo` (demo.tsx:16), `default → CommandMenuDemo` (demo.tsx:17).
- Props chính (default, index.tsx:514): `groups?`, `placeholder?`, `onRun~`, `onClose~`, `autoFocus~`, `className~` (index.tsx:515–520).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-cmc__glyph` (index.tsx:13), `ui-cmc__item` (index.tsx:467); Tailwind: —; biến: `--aui-overlay` (index.css:1).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-cmc-ran` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `role`, `aria-selected`, `tabIndex`, `focus`, `keydown`, `aria-label`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `onKeyDown`, `aria-live` (index.tsx:14,464–465,468,623,626,683,685–687,691,784); giá trị role: `option`, `combobox`, `listbox`, `group` (index.tsx:464,684,729,748); phím: `ArrowDown`, `ArrowUp`, `Enter`, `Tab`, `Escape` (index.tsx:692,694–695,706); HTML: `button`, `kbd`, `label`, `input` (index.tsx:460,507,667,678).
- **Bằng chứng:** Hàm h nhận groups có giá trị mặc định, onRun, onClose và autoFocus; h là default, không có named export CommandMenu ([`index.tsx:514–524`](../../../herdview/vendor/tavrix/code/components/command-menu/index.tsx#L514-L524)).
- **Fit (§2):** Tìm / Shell — palette theo nhóm, truyền lệnh có host và quyết định phạm vi tại onRun; bỏ nhóm mẫu.

### `context-menu` — Context Menu

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/context-menu/`](../../../herdview/vendor/tavrix/code/components/context-menu/)): `demo.css` 69; `demo.tsx` 196; `index.css` 186; `index.tsx` 777.
- Export (`index.tsx`): `HugeIcon`ᵀ, `ContextMenuItem`ᵀ, `ContextMenuProps`ᵀ, `ContextMenu` (index.tsx:34,36,63,100).
- Export phụ (không phải API entry): `ContextMenuDemo` (demo.tsx:104), `default → ContextMenuDemo` (demo.tsx:196).
- Props chính (ContextMenu, index.tsx:100): `children!`, `items!`, `title?`, `aria-label?`, `disabled?`, `onOpenChange?`, `width?`, `menuClassName?` (index.tsx:65,71,73,75,77,79,81,83).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-ctxc__title` (index.tsx:340), `ui-ctxc__list` (index.tsx:504); Tailwind: `[--ui-ctxc-surface:var(--aui-overlay,_var(--aui-surface,_#ffffff))]` (index.css:3), `[--ui-ctxc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:4); biến: `--aui-overlay` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-ctxc-in` (index.css:44,79,160); `prefers-reduced-motion`: có nhánh (index.css:138).
- A11y: `focus`, `onKeyDown`, `role`, `aria-orientation`, `aria-labelledby`, `aria-label`, `tabIndex`, `onFocus`, `onBlur`, `aria-hidden`, `aria-checked`, `aria-disabled`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `focusable` (index.tsx:139,183,505–509,511–512,519,533–537,740); giá trị role: `menu`, `separator` (index.tsx:505,527); phím: `ContextMenu`, `F10`, `ArrowDown`, `ArrowUp`, `Home`, `PageUp`, `End`, `PageDown`, `ArrowRight`, `ArrowLeft`, `Escape`, `Enter`, `Tab` (index.tsx:93,445,447,449–450,452–453,455,461,467,470,475); HTML: `kbd` (index.tsx:569).
- **Bằng chứng:** isMenuKey chấp nhận cả phím ContextMenu lẫn Shift+F10 ([`index.tsx:93`](../../../herdview/vendor/tavrix/code/components/context-menu/index.tsx#L93)).
- **Fit (§2):** Tìm / Shell — thao tác một node Explorer; trên phone có đường mở bằng nút, không phụ thuộc right click.

### `date-range-picker` — Date Range Picker

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/date-range-picker/`](../../../herdview/vendor/tavrix/code/components/date-range-picker/)): `index.css` 4; `index.tsx` 685.
- Export (`index.tsx`): `DateRangePickerDemo`, `default` (→ DateRangePickerDemo) (index.tsx:684–685).
- Props chính (DateRangePickerDemo · default, index.tsx:678): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-drpc__trigger` (index.tsx:329), `ui-drpc__trigger-inner` (index.tsx:336); Tailwind: —; biến: `--aui-ink` (index.css:1).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-drpc-open` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `focus`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `role`, `aria-label`, `onKeyDown`, `aria-selected`, `aria-live`, `tabIndex`, `disabled`, `aria-current`, `onFocus`, `aria-checked` (index.tsx:115,183,330–332,364–365,367,392,451,531,534,537,543,621); giá trị role: `dialog`, `listbox`, `option`, `grid`, `row`, `columnheader`, `gridcell`, `radiogroup`, `radio` (index.tsx:364,381,389,455,460,466,490,613,620); phím: `PageUp`, `PageDown`, `Home`, `End`, `Escape` (index.tsx:245,251,257,259,368); HTML: `button` (index.tsx:326).
- **Bằng chứng:** Tính độ dài khoảng ngày bằng số ngày chênh lệch làm tròn rồi cộng một (tính cả hai đầu) ([`index.tsx:17`](../../../herdview/vendor/tavrix/code/components/date-range-picker/index.tsx#L17)).
- **Fit (§2):** Tìm / Học — tham khảo đánh khoảng cho bộ lọc lịch sử; cần viết API controlled thay vì render demo.

### `dropzone` — Dropzone

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/dropzone/`](../../../herdview/vendor/tavrix/code/components/dropzone/)): `index.css` 2; `index.tsx` 654.
- Export (`index.tsx`): `DropzoneDemo`, `default` (→ DropzoneDemo) (index.tsx:653–654).
- Props chính (DropzoneDemo · default, index.tsx:644): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-dzc__file` (index.tsx:86), `ui-dzc__file-sheet` (index.tsx:90); Tailwind: —; biến: `--aui-ink` (index.css:1).
- Motion: JS `setInterval` (index.tsx:281) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-dzc-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `tabIndex`, `aria-describedby`, `aria-label`, `role`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-live` (index.tsx:73,421,431,481,569,571–573,637); giá trị role: `progressbar` (index.tsx:569); HTML: `input`, `button` (index.tsx:414,427).
- **Bằng chứng:** Các tệp trong một lượt được đưa lần lượt vào bằng timeout lệch nhau 140 ms ([`index.tsx:318`](../../../herdview/vendor/tavrix/code/components/dropzone/index.tsx#L318)).
- **Fit (§2):** Lấy bằng chứng — tham khảo bề mặt chọn artefact; cần xử lý tệp/hash thật, không nhận tiến độ của demo làm chứng cứ.

### `hover-card` — Hover Card

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/hover-card/`](../../../herdview/vendor/tavrix/code/components/hover-card/)): `demo.css` 93; `demo.tsx` 112; `index.css` 4; `index.tsx` 434.
- Export (`index.tsx`): `HoverCardProps`ᵀ, `HoverCard` (index.tsx:29,58).
- Export phụ (không phải API entry): `HoverCardDemo` (demo.tsx:66), `default → HoverCardDemo` (demo.tsx:112).
- Props chính (HoverCard, index.tsx:58): `content!`, `children!`, `side?`, `align?`, `offset?`, `openDelay?`, `closeDelay?`, `width?`, `disabled?`, `open?`, `onOpenChange?`, `className?` (index.tsx:31,33,35,37,39,41,43,45,47,49–50,52).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (chỉ chú thích); style trong TSX (index.tsx:243); class: —; Tailwind: —; biến: `--aui-overlay` (index.tsx:360), `--aui-ink` (index.tsx:361).
- Motion: CSS/SVG `animation:`, `@keyframes ui-hvcc-in` (index.tsx:392,412); `prefers-reduced-motion`: có nhánh (index.tsx:422).
- A11y: `focus`, `keydown`, `onFocus`, `onBlur` (index.tsx:151,167,224,231); phím: `Escape` (index.tsx:145).
- **Bằng chứng:** Hai timer mở/đóng dùng openDelay và closeDelay riêng, mỗi độ trễ được chặn không âm ([`index.tsx:94–104`](../../../herdview/vendor/tavrix/code/components/hover-card/index.tsx#L94-L104)).
- **Fit (§2):** Tìm / Đọc — Peek metadata của đích; thêm đường tap/focus tới cùng thông tin khi không hover.

### `otp-input` — OTP Input

**components · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/otp-input/`](../../../herdview/vendor/tavrix/code/components/otp-input/)): `demo.css` 34; `demo.tsx` 46; `index.css` 4; `index.tsx` 758.
- Export (`index.tsx`): `OtpStatus`ᵀ, `OtpInputProps`ᵀ, `OtpInput` (index.tsx:17,19,80).
- Export phụ (không phải API entry): `OtpInputDemo` (demo.tsx:8), `default → OtpInputDemo` (demo.tsx:46).
- Props chính (OtpInput, index.tsx:80): `length?`, `separator?`, `numeric?`, `value?`, `defaultValue?`, `onChange?`, `onComplete?`, `status?`, `errorMessage?`, `clearOnError?`, `successLabel?`, `onResend?`, `resendIn?`, `align?`, `disabled?`, `autoFocus?`, `label?`, `className?` (index.tsx:21,23,25,27,29–30,32–33,35,37,39,41,43,45–47,49–50).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (chỉ chú thích); style trong TSX (index.tsx:370); class: `ui-otpc__sep` (index.tsx:340), `ui-otpc__box` (index.tsx:348); Tailwind: —; biến: `--aui-surface` (index.tsx:475), `--aui-ink` (index.tsx:476).
- Motion: JS `Web Animations API` (index.tsx:300) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-otpc-pop` (index.tsx:542,547,713); `prefers-reduced-motion`: có nhánh (index.tsx:73,731).
- A11y: `focus`, `aria-hidden`, `enterKeyHint`, `aria-label`, `aria-invalid`, `aria-describedby`, `disabled`, `readOnly`, `onKeyDown`, `onFocus`, `onBlur`, `aria-live` (index.tsx:226,383,407–412,415–416,420,460); HTML: `input`, `button` (index.tsx:396,453).
- **Bằng chứng:** length không hữu hạn rơi về 6; nếu hữu hạn lấy floor và chặn giữa 1 với MAX_LENGTH ([`index.tsx:100–103`](../../../herdview/vendor/tavrix/code/components/otp-input/index.tsx#L100-L103)).
- **Fit (§2):** Kết nối — chỉ dùng nếu contract yêu cầu mã ngắn; không áp bộ lọc số lên token Gate.

### `segmented-control` — Segmented Control

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/segmented-control/`](../../../herdview/vendor/tavrix/code/components/segmented-control/)): `demo.css` 9; `demo.tsx` 47; `index.css` 236; `index.tsx` 387.
- Export (`index.tsx`): `SegmentOption`ᵀ, `SegmentedControlProps`ᵀ, `SegmentedControl` (index.tsx:25,40,60).
- Export phụ (không phải API entry): `default → SegmentedControlDemo` (demo.tsx:14).
- Props chính (SegmentedControl, index.tsx:60): `options!`, `value?`, `defaultValue?`, `onChange?`, `size?`, `variant?`, `fullWidth?`, `kind?`, `disabled?`, `aria-label?`, `aria-labelledby?`, `className?` (index.tsx:41,43,45–47,49,51,53–57).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-segc__scroller` (index.tsx:320), `ui-segc__track` (index.tsx:323); Tailwind: `[--ui-segc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:7), `[--ui-segc-text:var(--aui-muted,_rgba(0,_0,_0,_0.61))]` (index.css:8); biến: `--aui-ink` (index.css:7), `--aui-muted` (index.css:8).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-segc-in` (index.css:63,131,223); `prefers-reduced-motion`: có nhánh (index.css:200).
- A11y: `focus`, `role`, `aria-label`, `aria-labelledby`, `aria-disabled`, `aria-orientation`, `onKeyDown`, `aria-hidden`, `aria-checked`, `aria-selected`, `aria-controls`, `disabled`, `tabIndex` (index.tsx:222,324–329,336,348–350,353–354); giá trị role: `tablist`, `radiogroup`, `tab`, `radio` (index.tsx:324,347); phím: `Home`, `End` (index.tsx:239–240); HTML: `button` (index.tsx:343).
- **Bằng chứng:** Bộ lọc options loại giá trị null và bỏ mục có value trùng sau khi chuyển sang chuỗi ([`index.tsx:76–84`](../../../herdview/vendor/tavrix/code/components/segmented-control/index.tsx#L76-L84)).
- **Fit (§2):** Shell / phone — chuyển danh sách/board ngoài terminal qua recipe Segmented; cung cấp tên nhóm.

### `stepper-form` — Stepper Form

**components · pro · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/stepper-form/`](../../../herdview/vendor/tavrix/code/components/stepper-form/)): `index.css` 77; `index.tsx` 245.
- Export (`index.tsx`): `StepContext`ᵀ, `Step`ᵀ, `StepperFormProps`ᵀ, `StepperField`, `StepperInput`, `StepperTags`, `Choice`ᵀ, `StepperChoices`, `StepperReview`, `StepperSuccess`, `StepperForm` (index.tsx:12,19,28,41,52,61,86–87,109,122,171).
- Props chính (StepperForm, index.tsx:171): `steps?`, `initialValues?`, `onComplete?`, `initialStep?`, `step?`, `onStepChange?`, `submitLabel?`, `submittingLabel?`, `success?`, `className?` (index.tsx:29–38).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-stpc__field` (index.tsx:43), `ui-stpc__label` (index.tsx:44); Tailwind: —; biến: `--aui-surface` (index.css:2), `--ui-stpc-focus` (index.css:7).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-stpc-enter` (index.css:14,18,70); `prefers-reduced-motion`: có nhánh (index.css:75).
- A11y: `htmlFor`, `role`, `aria-label`, `aria-hidden`, `onKeyDown`, `onBlur`, `focus`, `aria-checked`, `tabIndex`, `aria-invalid`, `aria-describedby`, `aria-current`, `disabled`, `aria-live` (index.tsx:43,46,77–78,81,95,99,136,227,242); giá trị role: `alert`, `radiogroup`, `radio`, `status` (index.tsx:46,89,99,124); phím: `Enter`, `Backspace`, `ArrowRight`, `ArrowLeft` (index.tsx:79–80,90); HTML: `label`, `input`, `button`, `ol` (index.tsx:43,56,77,223).
- **Bằng chứng:** Bước cuối đợi onComplete, chỉ setDone khi promise hoàn tất và chuyển lỗi vào submitError ([`index.tsx:203–215`](../../../herdview/vendor/tavrix/code/components/stepper-form/index.tsx#L203-L215)).
- **Fit (§2):** Kết nối / Tạo — host, room, chờ duyệt và review; cung cấp steps/success riêng thay onboarding bán gói.

### `toaster` — Toaster

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/toaster/`](../../../herdview/vendor/tavrix/code/components/toaster/)): `demo.css` 20; `demo.tsx` 29; `index.css` 76; `index.tsx` 219.
- Export (`index.tsx`): `ToastId`ᵀ, `ToastOptions`ᵀ, `ToastItem`ᵀ, `ToasterProps`ᵀ, `toast`, `Toaster` (index.tsx:12–13,22,30,82,107).
- Export phụ (không phải API entry): `ToasterDemo` (demo.tsx:17).
- Props chính (Toaster, index.tsx:107): `position?`, `inline?`, `id?`, `duration?`, `visibleToasts?`, `expand?`, `offset?`, `gap?`, `hotkey?`, `hairline?`, `closeButton?`, `label?`, `className?` (index.tsx:31–43).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tsc__sr` (index.tsx:190), `ui-tsc__toast` (index.tsx:196); Tailwind: —; biến: `--aui-overlay` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-tsc-in` (index.css:42–43,61); `prefers-reduced-motion`: có nhánh (index.css:64).
- A11y: `focus`, `keydown`, `aria-label`, `onFocus`, `onBlur`, `onKeyDown`, `role`, `aria-live`, `tabIndex`, `aria-hidden` (index.tsx:145,147,181,184–186,190,198,207); giá trị role: `status` (index.tsx:190); phím: `Escape` (index.tsx:187); HTML: `button` (index.tsx:209).
- **Bằng chứng:** Lệnh dismiss không truyền id xoá cả store; có id thì lọc riêng toast đó ([`index.tsx:62–64`](../../../herdview/vendor/tavrix/code/components/toaster/index.tsx#L62-L64)).
- **Fit (§2):** Vận hành — phản hồi ngắn về một hành động có đích; không giữ bằng chứng duy nhất trong toast tự mất.

### `usage-meter` — Usage Meter

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/usage-meter/`](../../../herdview/vendor/tavrix/code/components/usage-meter/)): `index.css` 140; `index.tsx` 686.
- Export (`index.tsx`): `UsagePart`ᵀ, `UsageLimit`ᵀ, `UsageDay`ᵀ, `UsagePeriod`ᵀ, `UsageState`ᵀ, `UsageMeterProps`ᵀ, `UsageMeter` (index.tsx:23–27,29,172).
- Props chính (UsageMeter, index.tsx:172): `total?`, `used?`, `limits?`, `periods?`, `period?`, `defaultPeriod?`, `onPeriodChange?`, `resetAt?`, `daily?`, `onUpgrade?`, `title?`, `plan?`, `unit?`, `warnAt?`, `upgradeLabel?`, `topUpLabel?`, `className?` (index.tsx:31,33,35,37,39,41,43,45,47,49,51,53,55,57,59,61–62).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-umc__card` (index.tsx:408), `ui-umc__inner` (index.tsx:409); Tailwind: —; biến: `--aui-surface` (index.css:2), `--aui-radius-lg` (index.css:10).
- Motion: JS `requestAnimationFrame` (index.tsx:155) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-umc-in` (index.css:10,31,91); `prefers-reduced-motion`: có nhánh (index.tsx:117; index.css:135).
- A11y: `focus`, `aria-labelledby`, `role`, `aria-label`, `onKeyDown`, `aria-hidden`, `aria-checked`, `tabIndex`, `onBlur`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext`, `aria-live` (index.tsx:391,405,424–425,431–432,474,479–482,496); giá trị role: `radiogroup`, `radio`, `group`, `meter`, `img` (index.tsx:424,430,458,478,562); phím: `ArrowRight`, `ArrowLeft`, `Escape`, `ArrowDown`, `ArrowUp` (index.tsx:348–350,386–387); HTML: `time`, `button` (index.tsx:418,427).
- **Bằng chứng:** Giới hạn unlimited có nhánh riêng với data-unlimited, role img và nhãn ghi unlimited ([`index.tsx:628`](../../../herdview/vendor/tavrix/code/components/usage-meter/index.tsx#L628)).
- **Fit (§2):** Vận hành — meter khi host cung cấp quota thật, không hiện 0 cho giá trị chưa biết hoặc CTA upgrade mẫu.

### `agent-checkpoints` — Agent Checkpoints

**components · pro · done** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-checkpoints/`](../../../herdview/vendor/tavrix/code/components/agent-checkpoints/)): `agent-checkpoint-icons.tsx` 48; `agent-checkpoint-run.ts` 56; `index.css` 135; `index.tsx` 132.
- Export (`index.tsx`): `AgentCheckpoints` (index.tsx:19).
- Export phụ (không phải API entry): `checkpointIcons` (agent-checkpoint-icons.tsx:2), `initialRun` (agent-checkpoint-run.ts:34), `checkpointRun` (agent-checkpoint-run.ts:36), `activeCheckpoints` (agent-checkpoint-run.ts:52).
- Props chính (AgentCheckpoints, index.tsx:19): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ack-card` (index.tsx:74), `ack-header` (index.tsx:75); Tailwind: —; biến: `--ack-stage` (index.css:8), `--ack-stage-line` (index.css:9).
- Motion: JS `setTimeout` (index.tsx:35) + CSS/SVG `transition:`, `animation:`, `@keyframes ack-draw` (index.css:78,89,128); `prefers-reduced-motion`: có nhánh (index.css:123).
- A11y: `focus`, `aria-labelledby`, `aria-hidden`, `aria-live`, `aria-label`, `aria-current`, `tabIndex`, `onFocus`, `onBlur`, `onKeyDown` (index.tsx:39,74,76,82–83,110,112); phím: `ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter` (index.tsx:59,63); HTML: `button`, `ol` (index.tsx:83,108).
- **Bằng chứng:** Khi không pause, timer tự dispatch tick sau 720 ms hoặc restart sau 3500 ms nếu đã complete ([`index.tsx:34–46`](../../../herdview/vendor/tavrix/code/components/agent-checkpoints/index.tsx#L34-L46)).
- **Fit (§2):** Lấy bằng chứng — mượn hình cây checkpoint để viết lịch sử theo request; không dùng reducer mẫu cho verify/rewind.

### `agent-crew` — Agent Crew

**components · pro · done** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-crew/`](../../../herdview/vendor/tavrix/code/components/agent-crew/)): `agent-crew-data.ts` 114; `index.css` 201; `index.tsx` 253.
- Export (`index.tsx`): `AgentCrew` (index.tsx:138).
- Export phụ (không phải API entry): `Tool` (agent-crew-data.ts:2), `CrewAgent` (agent-crew-data.ts:3), `projects` (agent-crew-data.ts:23), `crewRoute` (agent-crew-data.ts:89), `crewAt` (agent-crew-data.ts:102).
- Props chính (AgentCrew, index.tsx:138): `thumbnail?` (index.tsx:138).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `crew-status` (index.tsx:25), `crew-spin` (index.tsx:26); Tailwind: —; biến: `--crew-blue` (index.tsx:7), `--crew-muted` (index.css:35).
- Motion: JS `setTimeout` (index.tsx:167) + CSS/SVG `transition:`, `animation-play-state:`, `@keyframes crew-travel` (index.css:72,84,188); `prefers-reduced-motion`: có nhánh (index.css:197).
- A11y: `aria-hidden`, `aria-label`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `focus`, `role`, `aria-current`, `aria-labelledby`, `required`, `autoFocus` (index.tsx:20,47,180,232,238,240,248); giá trị role: `group`, `dialog` (index.tsx:232,237); HTML: `button`, `form`, `input` (index.tsx:47,248).
- **Bằng chứng:** Chữ ký AgentCrew chỉ nhận thumbnail, không nhận danh sách worker hay handler gửi thật ([`index.tsx:138`](../../../herdview/vendor/tavrix/code/components/agent-crew/index.tsx#L138)).
- **Fit (§2):** Giao — tham khảo bố cục đội worker, không dùng cảnh tự chạy như roster live; cần API worker/request.

### `agent-cursors` — Agent Cursors

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-cursors/`](../../../herdview/vendor/tavrix/code/components/agent-cursors/)): `demo.tsx` 3; `index.css` 1826; `index.tsx` 1878.
- Export (`index.tsx`): `AgentCursors`, `acceptSuggestion`, `AgentCursorsDemo`, `default` (→ AgentCursors) (index.tsx:1875–1878).
- Export phụ (không phải API entry): `default` (demo.tsx:3).
- Props chính (AgentCursors, index.tsx:86): `agents~`, `blocks~`, `suggestions?`, `comments?`, `onResolveComment~`, `onReply~`, `cursors~`, `onAccept~`, `onReject~`, `onAcceptAll~`, `following~`, `onFollowingChange~`, `height~`, `tabs~`, `tab~`, `onTabChange~`, `formatCost?`, `title?`, `className~` (index.tsx:87–105).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); style trong TSX (index.tsx:697); class: `ui-acuc__face-initial` (index.tsx:385), `ui-acuc__del` (index.tsx:418); Tailwind: —; biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:6).
- Motion: JS `requestAnimationFrame` (index.tsx:294) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-acuc-view` (index.css:105,124,126); `prefers-reduced-motion`: có nhánh (index.css:1306).
- A11y: `keydown`, `aria-label`, `role`, `aria-hidden`, `alt`, `aria-selected`, `aria-pressed`, `disabled`, `onFocus`, `onBlur`, `aria-expanded`, `tabIndex`, `onKeyDown`, `aria-live` (index.tsx:369,423,488,496,498,715,781,839,916,919,931,933,972,1187); giá trị role: `img`, `tablist`, `tab`, `group`, `dialog`, `status` (index.tsx:488,706,713,768,1117,1186); phím: `Escape`, `Enter` (index.tsx:367,973); HTML: `table`, `button`, `input` (index.tsx:554,709,965).
- **Bằng chứng:** Helper áp đề xuất ghép các lát text theo vị trí rồi lọc lại danh sách id ([`index.tsx:18–32`](../../../herdview/vendor/tavrix/code/components/agent-cursors/index.tsx#L18-L32)).
- **Fit (§2):** Duyệt/gộp — tham khảo đánh dấu đề xuất và comment cho review; accept một suggestion không được merge Git.

### `agent-finder` — Agent Finder

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-finder/`](../../../herdview/vendor/tavrix/code/components/agent-finder/)): `demo-data.ts` 358; `demo.tsx` 26; `icons.tsx` 44; `index.css` 0; `index.tsx` 1113.
- Export (`index.tsx`): `FinderStatus`ᵀ, `FinderFile`ᵀ, `FinderAgent`ᵀ, `FinderAction`ᵀ, `FinderArrangement`ᵀ, `AgentFinderProps`ᵀ, `default` (→ AgentFinder) (index.tsx:30,32,47,62,76,78,316).
- Export phụ (không phải API entry): `demoTitle` (demo-data.ts:3), `demoSubtitle` (demo-data.ts:4), `demoAgents` (demo-data.ts:6), `default → AgentFinderDemo` (demo.tsx:17), `NotionIcon` (icons.tsx:4), `LinearIcon` (icons.tsx:7), `GithubIcon` (icons.tsx:10), `SlackIcon` (icons.tsx:13), `ShellIcon` (icons.tsx:16), `BrowserIcon` (icons.tsx:19), `ClaudeMark` (icons.tsx:22), `OpenAIMark` (icons.tsx:25), `GeminiMark` (icons.tsx:27).
- Props chính (AgentFinder · default, index.tsx:316): `agents!`, `title?`, `subtitle?`, `defaultView?`, `onOpen?`, `onOpenFile?`, `onSelect?`, `onAction?`, `onArrange?`, `className?` (index.tsx:79–88).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-afdc__stamp` (index.tsx:205), `ui-afdc__folder` (index.tsx:222); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-afdc-stamp-light` (index.tsx:210).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-afdc-menu` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `role`, `aria-label`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `focus`, `disabled`, `aria-checked`, `tabIndex`, `onKeyDown`, `aria-selected`, `aria-posinset`, `aria-setsize`, `aria-level`, `aria-expanded`, `aria-current`, `aria-live`, `autoFocus`, `aria-modal` (index.tsx:222,283–287,412,690,707,710,712,765–767,827–828,977,993,1035,1051); giá trị role: `progressbar`, `region`, `radiogroup`, `radio`, `listbox`, `treegrid`, `option`, `row`, `columnheader`, `gridcell`, `menu`, `menuitem`, `dialog` (index.tsx:283,685,701,706,749,764,809–810,843,1003,1031,1050); phím: `Escape`, `ArrowUp`, `Backspace`, `F10`, `ContextMenu`, `Enter`, `Home`, `End`, `ArrowLeft`, `ArrowRight`, `ArrowDown` (index.tsx:559,565–567,577,579,588,598); HTML: `button`, `label`, `input`, `kbd` (index.tsx:690,737,739,1040).
- **Bằng chứng:** Nhánh copy-id ghi thẳng item.agent.id ra clipboard, không ghép host vào chuỗi ([`index.tsx:487`](../../../herdview/vendor/tavrix/code/components/agent-finder/index.tsx#L487)).
- **Fit (§2):** Tìm — có thể mượn finder agent/tệp; đổi hành động copy thành đích kèm host, chỉ hiển thị Files khi đủ quyền.

### `agent-findings` — Agent Findings

**components · pro · done** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/agent-findings/`](../../../herdview/vendor/tavrix/code/components/agent-findings/)): `demo.tsx` 133; `index.tsx` 312.
- Export (`index.tsx`): `FindingSeverity`ᵀ, `FindingAgent`ᵀ, `Finding`ᵀ, `AgentFindingsProps`ᵀ, `AgentFindings`, `default` (→ AgentFindings) (index.tsx:13,15,27,37,130,309).
- Export phụ (không phải API entry): `default → AgentFindingsDemo` (demo.tsx:105).
- Props chính (AgentFindings, index.tsx:130): `agents?`, `findings?`, `title?`, `rows?`, `now?`, `onOpen?`, `className?` (index.tsx:38–40,42,44–46).
- Import ngoài React/relative: —.
- CSS: không có tệp .css; style trong TSX (index.tsx:201); class: `ui-afc__mark` (index.tsx:99), `ui-afc__step` (index.tsx:117); Tailwind: —; biến: `--aui-ink` (index.tsx:312).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-afc-in` (index.tsx:312); `prefers-reduced-motion`: có nhánh (index.tsx:312).
- A11y: `aria-hidden`, `aria-label`, `aria-pressed`, `aria-live`, `tabIndex` (index.tsx:99,210,235,279,287); HTML: `button`, `ol` (index.tsx:231,279).
- **Bằng chứng:** Nếu phải tự giữ thời gian, component cập nhật clock bằng setInterval 5000 ms ([`index.tsx:140–148`](../../../herdview/vendor/tavrix/code/components/agent-findings/index.tsx#L140-L148)).
- **Fit (§2):** Lấy bằng chứng — hiển thị danh sách phát hiện từ runner, mở đúng request; cấp now chung nếu đã có clock.

### `agent-flame-graph` — Agent Flame Graph

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-flame-graph/`](../../../herdview/vendor/tavrix/code/components/agent-flame-graph/)): `demo.tsx` 203; `icons.tsx` 79; `index.css` 286; `index.tsx` 646.
- Export (`index.tsx`): `FlameKind`ᵀ, `FlameStatus`ᵀ, `FlameMetric`ᵀ, `FlameNode`ᵀ, `AgentFlameGraphProps`ᵀ, `AgentFlameGraph`, `default` (→ AgentFlameGraph) (index.tsx:17–19,21,39,170,646).
- Export phụ (không phải API entry): `AgentFlameGraphDemo` (demo.tsx:170), `default → AgentFlameGraphDemo` (demo.tsx:203), `ClaudeMark` (icons.tsx:5), `OpenAIMark` (icons.tsx:9), `GeminiMark` (icons.tsx:13), `GithubIcon` (icons.tsx:18), `NotionIcon` (icons.tsx:22), `LinearIcon` (icons.tsx:26), `ShellIcon` (icons.tsx:30), `SlackIcon` (icons.tsx:34), `SearchIcon` (icons.tsx:53), `ChevronIcon` (icons.tsx:57), `CloseIcon` (icons.tsx:61), `RetryIcon` (icons.tsx:65), `RunIcon` (icons.tsx:69), `AgentMark` (icons.tsx:74).
- Props chính (AgentFlameGraph, index.tsx:170): `root!`, `now?`, `startedAt?`, `metric?`, `defaultMetric?`, `onMetricChange?`, `zoomId?`, `defaultZoomId?`, `onZoomChange?`, `query?`, `defaultQuery?`, `onQueryChange?`, `onRetry?`, `title?`, `rootLabel?`, `formatCost?`, `className?` (index.tsx:40–56).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-afgc__logo` (index.tsx:458), `ui-afgc__swatch` (index.tsx:458); Tailwind: —; biến: `--aui-ink` (icons.tsx:3), `--aui-muted` (index.css:6).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-afgc-grow` (index.css:85,94,231); `prefers-reduced-motion`: có nhánh (index.tsx:581; index.css:241).
- A11y: `focus`, `aria-hidden`, `role`, `aria-label`, `aria-checked`, `tabIndex`, `onKeyDown`, `aria-current`, `onBlur`, `aria-level`, `aria-selected`, `onFocus` (index.tsx:373,473,477,485–486,488,501,522,563–564,579); giá trị role: `radiogroup`, `radio`, `status`, `tree`, `treeitem`, `dialog`, `tooltip` (index.tsx:477,483,512,535,562,605); phím: `ArrowLeft`, `ArrowRight`, `Home`, `End` (index.tsx:434); HTML: `button`, `nav`, `label`, `input` (index.tsx:480,493,514,516).
- **Bằng chứng:** Nút Retry chỉ có khi node failed và caller cung cấp onRetry; callback nhận đúng node được chọn ([`index.tsx:634–636`](../../../herdview/vendor/tavrix/code/components/agent-flame-graph/index.tsx#L634-L636)).
- **Fit (§2):** Lấy bằng chứng — chỉ hiện flame graph cho trace có quan hệ cha/con và thời gian thật; retry vẫn qua scope.

### `agent-fleet` — Agent Fleet

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-fleet/`](../../../herdview/vendor/tavrix/code/components/agent-fleet/)): `demo.tsx` 382; `icons.tsx` 222; `index.css` 911; `index.tsx` 719.
- Export (`index.tsx`): `FleetStatus`ᵀ, `FleetStep`ᵀ, `FleetAgent`ᵀ, `FleetResolve`ᵀ, `AgentFleetProps`ᵀ, `default` (→ AgentFleet) (index.tsx:6,8,15,32,34,445).
- Export phụ (không phải API entry): `default → AgentFleetDemo` (demo.tsx:353), `ClaudeMark` (icons.tsx:5), `OpenAIMark` (icons.tsx:16), `GeminiMark` (icons.tsx:28), `NotionIcon` (icons.tsx:59), `GithubIcon` (icons.tsx:71), `SlackIcon` (icons.tsx:83), `FigmaIcon` (icons.tsx:157), `HubspotIcon` (icons.tsx:191), `StripeIcon` (icons.tsx:202).
- Props chính (AgentFleet · default, index.tsx:445): `agents!`, `open?`, `defaultOpen?`, `onOpenChange?`, `onSelect?`, `onResolve?`, `now?`, `formatCost?`, `title?`, `highlight?`, `className?` (index.tsx:35–45).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-agfc__spin` (index.tsx:135), `ui-agfc__task` (index.tsx:247); Tailwind: —; biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:5).
- Motion: JS `requestAnimationFrame` (index.tsx:546) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-agfc-draw` (index.css:190,278,743); `prefers-reduced-motion`: có nhánh (index.tsx:88; index.css:817).
- A11y: `aria-hidden`, `aria-expanded`, `aria-controls`, `onKeyDown`, `onFocus`, `tabIndex`, `aria-haspopup`, `role`, `aria-label`, `autoFocus`, `focus`, `keydown`, `aria-live` (index.tsx:125,301–302,305–307,355,376,383,505,511,671); giá trị role: `dialog`, `treeitem`, `group`, `tree` (index.tsx:376,414,417,430); phím: `Enter`, `Escape`, `ArrowDown`, `ArrowUp`, `Home`, `End` (index.tsx:358,504,647); HTML: `button`, `ol` (index.tsx:295,390).
- **Bằng chứng:** Khi đổi nhánh, thời gian giữ nhánh trước là 0 nếu không có sub hoặc reducedMotion, nếu không là settleTime + 40 ([`index.tsx:487`](../../../herdview/vendor/tavrix/code/components/agent-fleet/index.tsx#L487)).
- **Fit (§2):** Giao / Vận hành — cây của một workflow có host; bỏ cost nếu không có nguồn, đừng suy done từ idle.

### `agent-graph` — Agent Graph

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-graph/`](../../../herdview/vendor/tavrix/code/components/agent-graph/)): `demo.tsx` 176; `icons.tsx` 43; `index.css` 9; `index.tsx` 1211.
- Export (`index.tsx`): `GraphKind`ᵀ, `GraphStatus`ᵀ, `GraphNode`ᵀ, `GraphCall`ᵀ, `AgentGraphProps`ᵀ, `AgentGraph`, `default` (→ AgentGraph) (index.tsx:6–7,9,22,32,447,1211).
- Export phụ (không phải API entry): `AgentGraphDemo` (demo.tsx:164), `default → AgentGraphDemo` (demo.tsx:176), `ClaudeMark` (icons.tsx:5), `GeminiMark` (icons.tsx:8), `OpenAIMark` (icons.tsx:12), `WebSearchIcon` (icons.tsx:15), `NotionIcon` (icons.tsx:18), `HubspotIcon` (icons.tsx:21), `DatabaseIcon` (icons.tsx:24), `GithubIcon` (icons.tsx:27), `StripeIcon` (icons.tsx:30), `SlackIcon` (icons.tsx:33), `YouIcon` (icons.tsx:41).
- Props chính (AgentGraph, index.tsx:447): `nodes!`, `calls?`, `edges?`, `now?`, `heatWindow?`, `onSelect?`, `height?`, `formatCost?`, `title?`, `className?` (index.tsx:33–42).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-aggc__spin` (index.tsx:426), `ui-aggc__node` (index.tsx:953); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-aggc-glow` (index.tsx:1133).
- Motion: JS `requestAnimationFrame` (index.tsx:784) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-aggc-turn` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:473; index.css:1).
- A11y: `aria-hidden`, `tabIndex`, `aria-label`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `onFocus`, `onBlur`, `focus`, `role`, `onKeyDown`, `autoFocus`, `aria-live` (index.tsx:366,974–978,981–982,1017,1020,1030,1099); giá trị role: `dialog`, `group` (index.tsx:1020,1126); phím: `Escape` (index.tsx:1014); HTML: `button` (index.tsx:968).
- **Bằng chứng:** Khi chọn node, onSelect nhận đối tượng tra theo id trong byId, không có thì null ([`index.tsx:867`](../../../herdview/vendor/tavrix/code/components/agent-graph/index.tsx#L867)).
- **Fit (§2):** Giao — sơ đồ quan hệ chỉ khi có edges/calls thật; danh sách là đường đọc nhẹ trên phone.

### `agent-handoff` — Agent Handoff

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-handoff/`](../../../herdview/vendor/tavrix/code/components/agent-handoff/)): `index.css` 1131; `index.tsx` 1648.
- Export (`index.tsx`): `AgentHandoff` (← T), `default` (→ U) (index.tsx:1648).
- Props chính (AgentHandoff, index.tsx:258): `agents~`, `handoffs~`, `tasks~`, `onAssign~`, `onRestore~`, `className~` (index.tsx:259–264).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-ahc__spin` (index.tsx:53), `ui-ahc__state-icon` (index.tsx:92); Tailwind: —; biến: `--aui-ink` (index.tsx:1103), `--aui-muted` (index.css:5).
- Motion: JS `Web Animations API` (index.tsx:346) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-ahc-streak` (index.tsx:1103); `prefers-reduced-motion`: có nhánh (index.tsx:1103).
- A11y: `aria-hidden`, `keydown`, `role`, `tabIndex`, `aria-label`, `aria-expanded`, `onKeyDown`, `aria-pressed`, `inert` (index.tsx:19,322,599–601,604,609,918,990); giá trị role: `button`, `dialog` (index.tsx:599,736); phím: `Escape`, `Enter` (index.tsx:319,611); HTML: `button` (index.tsx:754).
- **Bằng chứng:** Component nhận ba tập agents, handoffs, tasks và tách onAssign khỏi onRestore; dùng named export thay default diễn tập ([`index.tsx:258–268`](../../../herdview/vendor/tavrix/code/components/agent-handoff/index.tsx#L258-L268)).
- **Fit (§2):** Giao — tham khảo giao diện chuyển chủ task, chỉ cha mới có thể xác lập worker/request; không nối kéo thả với spawn.

### `agent-inbox` — Agent Inbox

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-inbox/`](../../../herdview/vendor/tavrix/code/components/agent-inbox/)): `demo.tsx` 224; `index.tsx` 545.
- Export (`index.tsx`): `AgentTaskStatus`ᵀ, `AgentStep`ᵀ, `AgentTask`ᵀ, `AgentInboxView`ᵀ, `AgentInboxProps`ᵀ, `AgentInbox`, `default` (→ AgentInbox) (index.tsx:21,23,28,44,46,238,542).
- Export phụ (không phải API entry): `default → AgentInboxDemo` (demo.tsx:177).
- Props chính (AgentInbox, index.tsx:238): `tasks?`, `onApprove?`, `onReject?`, `onRetry?`, `onOpen?`, `title?`, `view?`, `defaultView?`, `onViewChange?`, `lanes?`, `highlight?`, `className?` (index.tsx:47–52,54,56–57,59,61–62).
- Import ngoài React/relative: —.
- CSS: không có tệp .css; style trong TSX (index.tsx:491); class: `ui-aic__state-icon` (index.tsx:172), `ui-aic__card` (index.tsx:396); Tailwind: —; biến: `--aui-subtle` (index.tsx:545).
- Motion: JS `Web Animations API` (index.tsx:326) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-aic-spin` (index.tsx:545); `prefers-reduced-motion`: có nhánh (index.tsx:149,545).
- A11y: `aria-hidden`, `focus`, `aria-expanded`, `aria-controls`, `inert`, `onKeyDown`, `role`, `aria-label`, `aria-checked`, `aria-live` (index.tsx:163,363,408–409,441,489,500,506,537); giá trị role: `radiogroup`, `radio` (index.tsx:500,505); phím: `Escape` (index.tsx:361); HTML: `button`, `ol`, `time` (index.tsx:405,446,450).
- **Bằng chứng:** Click Approve gọi apply với trạng thái running; Reject dùng failed, chứ đây không phải verdict của cha ([`index.tsx:458–463`](../../../herdview/vendor/tavrix/code/components/agent-inbox/index.tsx#L458-L463)).
- **Fit (§2):** Hành động / Giao — giữ khung board/list của kit, nhưng tách local override khỏi trạng thái đã xác nhận và tuyệt đối tách Approve khỏi reply.

### `agent-issue-stack` — Agent Issue Stack

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-issue-stack/`](../../../herdview/vendor/tavrix/code/components/agent-issue-stack/)): `demo.tsx` 169; `index.tsx` 540.
- Export (`index.tsx`): `IssuePriority`ᵀ, `IssueRefKind`ᵀ, `IssueRef`ᵀ, `IssueDiff`ᵀ, `IssueOwner`ᵀ, `AgentIssue`ᵀ, `AgentIssueStackVariant`ᵀ, `AgentIssueStackProps`ᵀ, `AgentIssueStack`, `default` (→ AgentIssueStack) (index.tsx:13–17,19,33,35,305,537).
- Export phụ (không phải API entry): `default → AgentIssueStackDemo` (demo.tsx:143).
- Props chính (AgentIssueStack, index.tsx:305): `issues!`, `variant?`, `autoPlay?`, `interval?`, `label?`, `onChange?`, `className?` (index.tsx:37,39,41,43,45,47–48).
- Import ngoài React/relative: —.
- CSS: không có tệp .css; style trong TSX (index.tsx:428); class: `ui-aisc__mark` (index.tsx:150), `ui-aisc__ref` (index.tsx:237); Tailwind: —; biến: `--aui-surface` (index.tsx:540).
- Motion: JS `setTimeout` (index.tsx:125) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-aisc-pixel` (index.tsx:540); `prefers-reduced-motion`: có nhánh (index.tsx:104,540).
- A11y: `aria-hidden`, `role`, `aria-roledescription`, `aria-label`, `tabIndex`, `onKeyDown`, `aria-live` (index.tsx:153,431–434,436,522); giá trị role: `region` (index.tsx:431); phím: `ArrowRight`, `ArrowDown`, `ArrowLeft`, `ArrowUp`, `Home`, `End` (index.tsx:379,382,385,388); HTML: `button` (index.tsx:519).
- **Bằng chứng:** Timer lật thẻ có sàn 1200 ms, interval không hữu hạn dùng 3200 ms ([`index.tsx:125`](../../../herdview/vendor/tavrix/code/components/agent-issue-stack/index.tsx#L125)).
- **Fit (§2):** Hành động / phone — thẻ việc cần bạn; tắt autoplay để không trượt sang đích khác ngay trước khi trả lời.

### `agent-lanes` — Agent Lanes

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-lanes/`](../../../herdview/vendor/tavrix/code/components/agent-lanes/)): `demo.tsx` 401; `index.css` 723; `index.tsx` 586.
- Export (`index.tsx`): `AgentLanes`, `default` (→ AgentLanes) (index.tsx:585–586).
- Export phụ (không phải API entry): `AgentLanesDemo` (demo.tsx:400), `default → AgentLanesDemo` (demo.tsx:401).
- Props chính (AgentLanes, index.tsx:72): `agents~`, `tasks~`, `span?`, `now~`, `onApprove~`, `onReject~`, `onOpen~`, `title?`, `highlight~`, `className~` (index.tsx:73–82).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-alc__card` (index.tsx:218), `ui-alc__bar` (index.tsx:221); Tailwind: —; biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:5).
- Motion: JS `điều khiển hiệu ứng` (index.tsx:123) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-alc-pulse` (index.css:149,235,598); `prefers-reduced-motion`: có nhánh (index.tsx:117; index.css:645).
- A11y: `aria-hidden`, `onKeyDown`, `focus`, `aria-label`, `aria-expanded`, `aria-controls`, `role`, `autoFocus`, `aria-live` (index.tsx:46,209,213,375,408–409,470,501,577); giá trị role: `dialog`, `tooltip` (index.tsx:470,513); phím: `Escape` (index.tsx:210); HTML: `button` (index.tsx:396).
- **Bằng chứng:** Có đường tự cấp thời gian bằng setInterval cập nhật Date.now() mỗi 250 ms ([`index.tsx:88–94`](../../../herdview/vendor/tavrix/code/components/agent-lanes/index.tsx#L88-L94)).
- **Fit (§2):** Giao — timeline task theo worker; không có timestamp thật thì dùng list, không gọi approve từ luồng quan sát.

### `agent-ledger` — Agent Ledger

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-ledger/`](../../../herdview/vendor/tavrix/code/components/agent-ledger/)): `demo.tsx` 223; `index.tsx` 327.
- Export (`index.tsx`): `LedgerEntry`ᵀ, `AgentLedgerProps`ᵀ, `AgentLedger`, `default` (→ AgentLedger) (index.tsx:13,30,157,324).
- Export phụ (không phải API entry): `default → AgentLedgerDemo` (demo.tsx:187).
- Props chính (AgentLedger, index.tsx:157): `entries!`, `agent?`, `now?`, `undone?`, `defaultUndone?`, `onUndo?`, `onRedo?`, `pointAt?`, `title?`, `className?` (index.tsx:31–32,34,36,38,40–41,43–45).
- Import ngoài React/relative: —.
- CSS: không có tệp .css; style trong TSX (index.tsx:223); class: `ui-ldgc__bar` (index.tsx:225), `ui-ldgc__mark` (index.tsx:226); Tailwind: —; biến: `--aui-surface` (index.tsx:327).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-ldgc-grow` (index.tsx:327); `prefers-reduced-motion`: có nhánh (index.tsx:327).
- A11y: `aria-hidden`, `aria-labelledby`, `aria-label`, `onFocus`, `onBlur` (index.tsx:100,237,265,304–305); HTML: `ol`, `button` (index.tsx:237,289).
- **Bằng chứng:** Undo tạo mảng id gồm entry và các phụ thuộc có thể hoàn tác rồi gọi onUndo với cả mảng ([`index.tsx:201–213`](../../../herdview/vendor/tavrix/code/components/agent-ledger/index.tsx#L201-L213)).
- **Fit (§2):** Lấy bằng chứng / Duyệt/gộp — lịch sử theo request; chỉ mượn hiển thị, không ánh xạ Undo dây chuyền thành revert repository.

### `agent-loop` — Agent Loop

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-loop/`](../../../herdview/vendor/tavrix/code/components/agent-loop/)): `demo-state.tsx` 347; `index.css` 1292; `index.tsx` 958.
- Export (`index.tsx`): `AgentLoop` (← D), `default` (→ oe) (index.tsx:958).
- Export phụ (không phải API entry): `n` (demo-state.tsx:347), `t` (demo-state.tsx:347).
- Props chính (AgentLoop, index.tsx:290): `steps~`, `loops?`, `artifacts?`, `title?`, `subtitle~`, `logo~`, `iteration~`, `onSelect~`, `children~`, `formatTime?`, `className~` (index.tsx:291–301).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-alp__mark` (index.tsx:43), `ui-alp__icon` (index.tsx:78); Tailwind: —; biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: JS `requestAnimationFrame` (index.tsx:160) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-alp-in` (index.css:198,249,1065); `prefers-reduced-motion`: có nhánh (index.tsx:115; index.css:1150).
- A11y: `aria-hidden`, `focus`, `keydown`, `role`, `aria-label`, `alt`, `aria-expanded`, `onFocus`, `onBlur`, `onKeyDown` (index.tsx:45,199,246,255–256,280,561,565–567); giá trị role: `dialog`, `status` (index.tsx:255,488); phím: `Escape`, `ArrowRight`, `ArrowDown`, `ArrowLeft`, `ArrowUp`, `Home`, `End` (index.tsx:242,439); HTML: `button`, `ol` (index.tsx:552,879).
- **Bằng chứng:** Đường vẽ kiểm matchMedia reduce trước khi dùng chiều dài path SVG để chạy hiệu ứng ([`index.tsx:115–134`](../../../herdview/vendor/tavrix/code/components/agent-loop/index.tsx#L115-L134)).
- **Fit (§2):** Học / Vận hành — trực quan hoá LoopStatus theo dữ liệu loop được phép đọc, không tự chạy iteration.

### `agent-metro-map` — Agent Metro Map

**components · pro · done** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/agent-metro-map/`](../../../herdview/vendor/tavrix/code/components/agent-metro-map/)): `index.css` 860; `index.tsx` 1136.
- Export (`index.tsx`): `AgentMetroMap` (← w), `default` (→ B) (index.tsx:1136).
- Props chính (AgentMetroMap, index.tsx:198): `lines~`, `stations~`, `title?`, `onApprove~`, `onReject~`, `onSelect~`, `className~` (index.tsx:198).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-amm__mark` (index.tsx:29), `ui-amm__light` (index.tsx:126); Tailwind: —; biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: JS `Web Animations API` (index.tsx:116) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-amm-fade` (index.css:126,195,688); `prefers-reduced-motion`: có nhánh (index.tsx:110; index.css:731).
- A11y: `aria-hidden`, `focus`, `keydown`, `role`, `aria-label`, `aria-expanded`, `onFocus`, `onBlur` (index.tsx:32,135,182,188,394,398–399); giá trị role: `dialog` (index.tsx:188); phím: `Escape` (index.tsx:178); HTML: `button`, `ol` (index.tsx:389,692).
- **Bằng chứng:** Đường tàu lấy chiều dài thực bằng getTotalLength để đặt hiệu ứng trên path ([`index.tsx:110–114`](../../../herdview/vendor/tavrix/code/components/agent-metro-map/index.tsx#L110-L114)).
- **Fit (§2):** Không dùng trong Shell — route theo trạm và chuyển động trên path tốn không gian mà không giúp chọn host/request chính xác.

### `agent-monitor` — Agent Monitor

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-monitor/`](../../../herdview/vendor/tavrix/code/components/agent-monitor/)): `index.css` 1187; `index.tsx` 1147.
- Export (`index.tsx`): `AgentMonitor` (← te), `default` (→ O) (index.tsx:1147).
- Props chính (AgentMonitor, index.tsx:178): `state?`, `agent?`, `steps?`, `current~`, `since~`, `until~`, `pausedFor?`, `cost~`, `ask~`, `outcome~`, `error~`, `defaultFolded?`, `onPause~`, `onResume~`, `onCancel~`, `onAllow~`, `onDecline~`, `onRetry~`, `onOpenLog~`, `className~` (index.tsx:179–198).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-agm__roll-layer` (index.tsx:129), `ui-agm__morph-layer` (index.tsx:164); Tailwind: —; biến: `--aui-subtle` (index.css:2), `--aui-ink` (index.css:4).
- Motion: JS `scrollTo` (index.tsx:248) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-agm-breathe` (index.css:98,198,1017); `prefers-reduced-motion`: có nhánh (index.css:1125).
- A11y: `aria-hidden`, `inert`, `focus`, `onKeyDown`, `aria-label`, `aria-expanded`, `aria-controls`, `tabIndex`, `role` (index.tsx:21,167,206,409,419–421,482,536); giá trị role: `img`, `dialog` (index.tsx:536,584); phím: `Enter`, `Escape` (index.tsx:275); HTML: `button`, `ol`, `kbd` (index.tsx:414,541,655).
- **Bằng chứng:** API phân biệt onPause/onResume, onAllow/onDecline và onOpenLog thay vì gộp thành một lệnh điều khiển ([`index.tsx:178–202`](../../../herdview/vendor/tavrix/code/components/agent-monitor/index.tsx#L178-L202)).
- **Fit (§2):** Hành động / Vận hành — detail một agent, chỉ cấp callback cho thao tác thật sự được phép; tên callback không cấp quyền.

### `agent-org-chart` — Agent Org Chart

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-org-chart/`](../../../herdview/vendor/tavrix/code/components/agent-org-chart/)): `demo.tsx` 298; `index.tsx` 1022.
- Export (`index.tsx`): `OrgKind`ᵀ, `OrgStatus`ᵀ, `OrgTool`ᵀ, `OrgNode`ᵀ, `OrgEscalation`ᵀ, `AgentOrgChartProps`ᵀ, `AgentOrgChart`, `default` (→ AgentOrgChart) (index.tsx:27–28,30,35,52,61,227,1019).
- Export phụ (không phải API entry): `default → AgentOrgChartDemo` (demo.tsx:242).
- Props chính (AgentOrgChart, index.tsx:227): `nodes?`, `escalations?`, `onApprove?`, `onReply?`, `title?`, `className?` (index.tsx:62–67).
- Import ngoài React/relative: —.
- CSS: không có tệp .css; style trong TSX (index.tsx:898); class: `ui-aocc__mark` (index.tsx:151), `ui-aocc__roll` (index.tsx:162); Tailwind: —; biến: `--aui-surface` (index.tsx:1022), `--ui-aocc-p1` (index.tsx:79).
- Motion: JS `Web Animations API` (index.tsx:207) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-aocc-pixel` (index.tsx:1022); `prefers-reduced-motion`: có nhánh (index.tsx:103,1022).
- A11y: `aria-hidden`, `alt`, `focus`, `role`, `aria-level`, `aria-setsize`, `aria-posinset`, `aria-expanded`, `aria-selected`, `aria-haspopup`, `aria-label`, `tabIndex`, `onFocus`, `onBlur`, `onKeyDown`, `aria-labelledby`, `aria-live` (index.tsx:151,174,472,615–622,637,646,650–651,894,1014); giá trị role: `treeitem`, `none`, `group`, `tree`, `dialog`, `status` (index.tsx:615,707,710,917,995,1014); phím: `ArrowUp`, `ArrowLeft`, `ArrowDown`, `ArrowRight`, `Home`, `End`, `Enter`, `Escape` (index.tsx:500–501,506–509); HTML: `button` (index.tsx:810).
- **Bằng chứng:** Khi có callback, nút approve chuyển object gồm id, from, to và label của escalation ([`index.tsx:823–831`](../../../herdview/vendor/tavrix/code/components/agent-org-chart/index.tsx#L823-L831)).
- **Fit (§2):** Giao — dùng cây cha/con nếu có định danh; approval phải quay về cha sở hữu request, không chỉ truy theo tên trên sơ đồ.

### `agent-overlap-map` — Agent Overlap Map

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-overlap-map/`](../../../herdview/vendor/tavrix/code/components/agent-overlap-map/)): `demo.tsx` 154; `index.tsx` 570.
- Export (`index.tsx`): `OverlapSeverity`ᵀ, `OverlapSide`ᵀ, `OverlapPerson`ᵀ, `OverlapConflict`ᵀ, `OverlapHarness`ᵀ, `AgentOverlapMapProps`ᵀ, `AgentOverlapMap`, `default` (→ AgentOverlapMap) (index.tsx:13,15,21,28,36,41,123,567).
- Export phụ (không phải API entry): `default → AgentOverlapMapDemo` (demo.tsx:147).
- Props chính (AgentOverlapMap, index.tsx:123): `people!`, `conflicts!`, `harnesses?`, `selectedPersonId?`, `selectedConflictId?`, `highlightedConflictId?`, `onSelectPerson?`, `onSelectConflict?`, `onHighlightConflict?`, `height?`, `title?`, `className?` (index.tsx:42–53).
- Import ngoài React/relative: —.
- CSS: không có tệp .css; style trong TSX (index.tsx:322); class: `ui-aomc__mark` (index.tsx:115), `ui-aomc__logo` (index.tsx:312); Tailwind: —; biến: `--aui-surface` (index.tsx:570), `--ui-aomc-agent` (index.tsx:72).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-aomc-in` (index.tsx:570); `prefers-reduced-motion`: có nhánh (index.tsx:570).
- A11y: `aria-hidden`, `focus`, `keydown`, `aria-label`, `aria-expanded`, `onFocus`, `onBlur`, `role` (index.tsx:115,287,296,321,392,401–402,479); giá trị role: `group` (index.tsx:479); phím: `Escape` (index.tsx:290); HTML: `button` (index.tsx:375).
- **Bằng chứng:** Mỗi conflict lọc bỏ side không có người tương ứng, khử trùng theo personId và agentName, rồi bỏ conflict hết side ([`index.tsx:173–185`](../../../herdview/vendor/tavrix/code/components/agent-overlap-map/index.tsx#L173-L185)).
- **Fit (§2):** Duyệt/gộp — map xung đột quyền ghi giữa worker nếu có bằng chứng chồng file; không suy conflict từ hai tên giống nhau.

### `agent-queue` — Agent Queue

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-queue/`](../../../herdview/vendor/tavrix/code/components/agent-queue/)): `index.css` 13; `index.tsx` 1633.
- Export (`index.tsx`): `AgentQueue` (← S), `default` (→ Be) (index.tsx:1633).
- Props chính (AgentQueue, index.tsx:372): `jobs~`, `workers~`, `now~`, `rateLimits?`, `paused?`, `onPausedChange~`, `onConcurrencyChange~`, `minConcurrency?`, `maxConcurrency?`, `backpressure~`, `window?`, `totals~`, `openId~`, `defaultOpenId?`, `onOpenChange~`, `onPromote~`, `onCancel~`, `title?`, `name~`, `className~` (index.tsx:373–392).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-agq__num` (index.tsx:574), `ui-agq__job` (index.tsx:735); Tailwind: —; biến: `--aui-ink` (index.css:1), `--ui-agqc-strong` (index.tsx:1219).
- Motion: JS `requestAnimationFrame` (index.tsx:612) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-agq-calm` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:50; index.css:1).
- A11y: `aria-hidden`, `focus`, `tabIndex`, `aria-label`, `aria-haspopup`, `aria-expanded`, `onFocus`, `onKeyDown`, `role`, `aria-pressed`, `disabled`, `aria-live` (index.tsx:143,677,743,745–747,751,755,814,954,971,977); giá trị role: `dialog`, `tooltip`, `status`, `group`, `img` (index.tsx:814,933,965,1131); phím: `Escape` (index.tsx:821); HTML: `button`, `output` (index.tsx:728,975).
- **Bằng chứng:** Cùng API có paused và onPausedChange, min/maxConcurrency lẫn callback cho promote/cancel; cần adapter giới hạn từng hành động ([`index.tsx:372–394`](../../../herdview/vendor/tavrix/code/components/agent-queue/index.tsx#L372-L394)).
- **Fit (§2):** Vận hành — xem hàng đợi thật và backpressure; không cho đổi concurrency/cancel chỉ vì nút tồn tại.

### `agent-recap` — Agent Recap

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-recap/`](../../../herdview/vendor/tavrix/code/components/agent-recap/)): `demo.tsx` 178; `index.css` 3; `index.tsx` 659.
- Export (`index.tsx`): `AgentRecap`, `default` (→ AgentRecap) (index.tsx:658–659).
- Export phụ (không phải API entry): `AgentRecapDemo` (demo.tsx:177), `default → AgentRecapDemo` (demo.tsx:178).
- Props chính (AgentRecap, index.tsx:61): `events~`, `since~`, `until~`, `title?`, `onAction~`, `onUndo~`, `onRedo~`, `limit?`, `board?`, `replay?`, `locale~`, `onHover~`, `className~` (index.tsx:62–74).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-rcp__sr` (index.tsx:200), `ui-rcp__head` (index.tsx:205); Tailwind: —; biến: `--ui-rcp-area` (index.tsx:279), `--ui-rcp-card` (index.css:1).
- Motion: JS `requestAnimationFrame` (index.tsx:102) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-rcp-pop` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:96; index.css:1).
- A11y: `focus`, `onKeyDownCapture`, `aria-label`, `aria-live`, `aria-hidden`, `onFocus`, `onBlur`, `disabled` (index.tsx:137,193,197,201,246,432–433,563); HTML: `time`, `button` (index.tsx:490,510).
- **Bằng chứng:** Nhánh replay kiểm prefers-reduced-motion trước khi hẹn timeout chuyển bước ([`index.tsx:94–106`](../../../herdview/vendor/tavrix/code/components/agent-recap/index.tsx#L94-L106)).
- **Fit (§2):** Học — tóm tắt sự kiện từ lần xem trước, giữ mốc thật; không phát replay trên đường nóng.

### `agent-router` — Agent Router

**components · pro · done** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/agent-router/`](../../../herdview/vendor/tavrix/code/components/agent-router/)): `index.css` 3; `index.tsx` 1980.
- Export (`index.tsx`): `AgentRouterDemo`, `default` (→ AgentRouterDemo) (index.tsx:1979–1980).
- Props chính (AgentRouterDemo · default, index.tsx:1869): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-artrc__spin` (index.tsx:62), `ui-artrc__mark` (index.tsx:262); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-artrc-blue` (index.tsx:295).
- Motion: JS `Web Animations API` (index.tsx:1380) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-artrc-drop` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:33,1868; index.css:1).
- A11y: `aria-hidden`, `focus`, `tabIndex`, `aria-label`, `onFocus`, `onKeyDown`, `aria-expanded`, `aria-haspopup`, `aria-pressed`, `role`, `aria-live`, `onBlur` (index.tsx:67,575,699–702,722–723,835,1065,1351,1963); giá trị role: `group`, `list`, `listitem`, `dialog` (index.tsx:1065,1234,1243,1579); phím: `ArrowRight`, `ArrowDown`, `ArrowLeft`, `ArrowUp`, `Home`, `End`, `Enter`, `Escape` (index.tsx:686–691); HTML: `button` (index.tsx:1602).
- **Bằng chứng:** Entry giữ chỉ số cảnh bằng useState và đổi cảnh bằng setTimeout; dữ liệu route không đi vào từ props công khai ([`index.tsx:1869–1887`](../../../herdview/vendor/tavrix/code/components/agent-router/index.tsx#L1869-L1887)).
- **Fit (§2):** Không dùng — sơ đồ tự diễn route không phải scheduler hay hợp đồng giao việc của cha.

### `agent-sequence` — Agent Sequence

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-sequence/`](../../../herdview/vendor/tavrix/code/components/agent-sequence/)): `demo.tsx` 247; `index.css` 853; `index.tsx` 1342.
- Export (`index.tsx`): `SeqParticipantKind`ᵀ, `SeqParticipant`ᵀ, `SeqMessage`ᵀ, `AgentSequenceProps`ᵀ, `AgentSequence`, `default` (→ AgentSequence) (index.tsx:19,21,31,44,799,1342).
- Export phụ (không phải API entry): `default → AgentSequenceDemo` (demo.tsx:189).
- Props chính (AgentSequence, index.tsx:799): `participants!`, `messages!`, `title?`, `running?`, `onSelect?`, `times?`, `formatTime?`, `className?` (index.tsx:45–52).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-asqc__logo` (index.tsx:156), `ui-asqc__mark` (index.tsx:164); Tailwind: —; biến: `--aui-surface` (index.css:2), `--aui-ink` (index.css:3).
- Motion: JS `Web Animations API` (index.tsx:236) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-asqc-pixel` (index.css:165,213,482); `prefers-reduced-motion`: có nhánh (index.tsx:110; index.css:754).
- A11y: `aria-haspopup`, `aria-expanded`, `tabIndex`, `aria-label`, `onKeyDown`, `aria-hidden`, `role`, `focus`, `aria-live` (index.tsx:321–322,324–325,327,341,569,1012,1335); giá trị role: `dialog` (index.tsx:569); phím: `Escape` (index.tsx:573); HTML: `button`, `ol` (index.tsx:636,1234).
- **Bằng chứng:** API tách participants khỏi messages và cho truyền formatTime; sơ đồ không cần suy người gửi từ nội dung log ([`index.tsx:799–809`](../../../herdview/vendor/tavrix/code/components/agent-sequence/index.tsx#L799-L809)).
- **Fit (§2):** Lấy bằng chứng / Giao — map trình tự giao/nhận report theo request, không nhầm delivery với verdict.

### `agent-state-machine` — Agent State Machine

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-state-machine/`](../../../herdview/vendor/tavrix/code/components/agent-state-machine/)): `index.css` 3; `index.tsx` 1491.
- Export (`index.tsx`): `AgentStateMachineDemo`, `default` (→ AgentStateMachineDemo) (index.tsx:1490–1491).
- Props chính (AgentStateMachineDemo · default, index.tsx:1442): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-asmc__mark` (index.tsx:50), `ui-asmc__glyph` (index.tsx:65); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-asmc-strong` (index.tsx:1176).
- Motion: JS `Web Animations API` (index.tsx:199) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-asmc-in` (index.tsx:880; index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:190; index.css:1).
- A11y: `aria-hidden`, `focus`, `keydown`, `role`, `aria-label`, `aria-expanded`, `onFocus`, `onBlur` (index.tsx:52,231,291,301–302,775,779–780); giá trị role: `dialog`, `status` (index.tsx:301,629); phím: `Escape` (index.tsx:287); HTML: `button` (index.tsx:751).
- **Bằng chứng:** onApprove trong cảnh mẫu chỉ tăng chỉ số khi pha hiện tại là ask ([`index.tsx:1485`](../../../herdview/vendor/tavrix/code/components/agent-state-machine/index.tsx#L1485)).
- **Fit (§2):** Vận hành — có thể lấy cách mô tả state transition để viết LoopStatus, không dùng state tự chạy trong demo.

### `agent-steering` — Agent Steering

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-steering/`](../../../herdview/vendor/tavrix/code/components/agent-steering/)): `demo.tsx` 172; `index.css` 3; `index.tsx` 672.
- Export (`index.tsx`): `AgentSteering`, `default` (→ AgentSteering) (index.tsx:671–672).
- Export phụ (không phải API entry): `AgentSteeringDemo` (demo.tsx:171), `default → AgentSteeringDemo` (demo.tsx:172).
- Props chính (AgentSteering, index.tsx:248): `title~`, `agent~`, `steps~`, `queue~`, `status?`, `startedAt~`, `onQueue~`, `onInterrupt~`, `onRemove~`, `draft~`, `onDraftChange~`, `onPause~`, `onResume~`, `placeholder?`, `highlight~`, `compose?`, `className~` (index.tsx:249–265).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-stc__step-icon` (index.tsx:87), `ui-stc__card` (index.tsx:390); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: JS `Web Animations API` (index.tsx:312) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-stc-spin` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:53; index.css:1).
- A11y: `aria-hidden`, `aria-label`, `aria-current`, `focus`, `disabled`, `aria-describedby`, `onKeyDown`, `aria-live` (index.tsx:70,455,485,608,615,619,621,665); phím: `Enter`, `Escape` (index.tsx:366,368); HTML: `button`, `ol`, `textarea`, `kbd` (index.tsx:452,473,610,641).
- **Bằng chứng:** Chữ ký có onQueue, onInterrupt, onRemove và cặp draft/onDraftChange, không đồng nhất thao tác ngắt với gửi text ([`index.tsx:248–269`](../../../herdview/vendor/tavrix/code/components/agent-steering/index.tsx#L248-L269)).
- **Fit (§2):** Hành động — tham khảo bảng điều khiển có queue, interrupt và draft riêng; không thay composer terminal hay retry ngầm.

### `agent-time-split` — Agent Time Split

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-time-split/`](../../../herdview/vendor/tavrix/code/components/agent-time-split/)): `demo.tsx` 38; `index.css` 2; `index.tsx` 234.
- Export (`index.tsx`): `AgentTimeSplit`, `default` (→ AgentTimeSplit) (index.tsx:233–234).
- Export phụ (không phải API entry): `AgentTimeSplitDemo` (demo.tsx:37), `default → AgentTimeSplitDemo` (demo.tsx:38).
- Props chính (AgentTimeSplit, index.tsx:77): `slices~`, `live~`, `ticks?`, `title?`, `icon~`, `actionLabel?`, `onAction~`, `formatDuration?`, `className~` (index.tsx:78–86).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-atsc__head` (index.tsx:124), `ui-atsc__icon` (index.tsx:127); Tailwind: —; biến: `--aui-ink` (index.css:1), `--ui-atsc-c` (index.tsx:10).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-atsc-grow` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `aria-label`, `tabIndex`, `onFocus`, `onBlur` (index.tsx:44,191,196,201–202); HTML: `button` (index.tsx:136).
- **Bằng chứng:** Khi chia độ rộng, một phần có giá trị dương được ít nhất một đơn vị sau khi lấy floor ([`index.tsx:23–28`](../../../herdview/vendor/tavrix/code/components/agent-time-split/index.tsx#L23-L28)).
- **Fit (§2):** Học — hiển thị phân bổ thời gian khi có đủ start/end; không gán thời gian chờ không biết vào một worker.

### `agent-timing` — Agent Timing

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/agent-timing/`](../../../herdview/vendor/tavrix/code/components/agent-timing/)): `index.css` 2; `index.tsx` 979.
- Export (`index.tsx`): `AgentTimingDemo`, `default` (→ AgentTimingDemo) (index.tsx:978–979).
- Props chính (AgentTimingDemo · default, index.tsx:942): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-atgc__mark` (index.tsx:61), `ui-atgc__bar` (index.tsx:380); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-atgc-person` (index.tsx:140).
- Motion: JS `requestAnimationFrame` (index.tsx:953) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-atgc-pixel` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:941; index.css:1).
- A11y: `aria-hidden`, `focus`, `aria-labelledby`, `aria-label`, `role`, `onFocus`, `onBlur` (index.tsx:63,303,376,418,694,963,965); giá trị role: `tooltip` (index.tsx:694); phím: `ArrowRight`, `ArrowLeft`, `ArrowDown`, `ArrowUp`, `Home`, `End`, `Escape` (index.tsx:313–315,317,319–321).
- **Bằng chứng:** Vòng requestAnimationFrame đặt lại đồng hồ mô phỏng về 0 khi chạm 55.6 ([`index.tsx:947–955`](../../../herdview/vendor/tavrix/code/components/agent-timing/index.tsx#L947-L955)).
- **Fit (§2):** Không dùng nguyên demo cho Vận hành — trục thời gian lặp lại không đo được độ trễ Gate; nếu cần phải cấp trace thật.

### `agent-trail` — Agent Trail

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-trail/`](../../../herdview/vendor/tavrix/code/components/agent-trail/)): `index.css` 2; `index.tsx` 975.
- Export (`index.tsx`): `AgentTrailDemo`, `default` (→ AgentTrailDemo) (index.tsx:974–975).
- Props chính (AgentTrailDemo · default, index.tsx:917): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-atrc__head` (index.tsx:163), `ui-atrc__task` (index.tsx:166); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-atrc-strong` (index.tsx:791).
- Motion: JS `setTimeout` (index.tsx:927) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-atrc-run` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `aria-label`, `role`, `aria-live`, `focus`, `aria-expanded`, `aria-controls`, `aria-current`, `tabIndex`, `inert`, `onKeyDown` (index.tsx:179,193,237–238,300,344–345,431,450,460–461); giá trị role: `status`, `group` (index.tsx:237,448); phím: `Escape` (index.tsx:462); HTML: `ol`, `button` (index.tsx:205,340).
- **Bằng chứng:** Wrapper đặt cứng tiêu đề Fix the checkout crash và agent Claude Code trước khi đẩy steps vào thành phần nội bộ ([`index.tsx:965–971`](../../../herdview/vendor/tavrix/code/components/agent-trail/index.tsx#L965-L971)).
- **Fit (§2):** Lấy bằng chứng — tham khảo chuỗi bước và gate, viết lịch sử nạp từ report, không để demo đại diện việc đã xong.

### `agent-tree` — Agent Tree

**components · pro · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/agent-tree/`](../../../herdview/vendor/tavrix/code/components/agent-tree/)): `demo.tsx` 375; `index.css` 2; `index.tsx` 1049.
- Export (`index.tsx`): `AgentTree`, `default` (→ AgentTree) (index.tsx:1048–1049).
- Export phụ (không phải API entry): `AgentTreeDemo` (demo.tsx:374), `default → AgentTreeDemo` (demo.tsx:375).
- Props chính (AgentTree, index.tsx:244): `root~`, `beside~`, `top~`, `collapsed~`, `defaultCollapsed?`, `onCollapsedChange~`, `onSelect~`, `selected~`, `onResolve~`, `now~`, `formatCost?`, `title?`, `className~` (index.tsx:245–257).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-agtc__spin` (index.tsx:75), `ui-agtc__node` (index.tsx:634); Tailwind: —; biến: `--aui-ink` (index.css:1).
- Motion: JS `Web Animations API` (index.tsx:507) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-agtc-shine` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:43; index.css:1).
- A11y: `aria-hidden`, `tabIndex`, `onKeyDown`, `aria-current`, `aria-expanded`, `aria-label`, `role`, `aria-live`, `aria-haspopup`, `autoFocus` (index.tsx:57,646–647,656,765–766,786,850,867,944); giá trị role: `treeitem`, `group`, `dialog`, `tree` (index.tsx:786,796,895,963); phím: `Enter`, `Escape` (index.tsx:650,898); HTML: `button` (index.tsx:762).
- **Bằng chứng:** API tách selected/onSelect khỏi collapsed/defaultCollapsed/onCollapsedChange và nhận now từ caller ([`index.tsx:244–260`](../../../herdview/vendor/tavrix/code/components/agent-tree/index.tsx#L244-L260)).
- **Fit (§2):** Giao — cây subagent theo root thật, giữ selected/collapsed theo host; resolve đi qua handler của cha.

### `agent-workbench` — Agent Workbench

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/agent-workbench/`](../../../herdview/vendor/tavrix/code/components/agent-workbench/)): `index.css` 2; `index.tsx` 1391.
- Export (`index.tsx`): `AgentWorkbenchDemo`, `default` (→ AgentWorkbenchDemo) (index.tsx:1390–1391).
- Props chính (AgentWorkbenchDemo · default, index.tsx:1307): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-awbc__mark` (index.tsx:28), `ui-awbc__file-icon` (index.tsx:120); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: JS `Web Animations API` (index.tsx:1005) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-awbc-pixel` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:168; index.css:1).
- A11y: `aria-hidden`, `focus`, `keydown`, `aria-label`, `aria-expanded`, `aria-controls`, `alt`, `aria-live`, `role` (index.tsx:31,201,222,232–234,393,462,958); giá trị role: `dialog` (index.tsx:958); phím: `Escape` (index.tsx:218); HTML: `button`, `ol` (index.tsx:420,459).
- **Bằng chứng:** Kịch bản bắt đầu sau 600 ms rồi cộng dồn ms của từng cảnh để đặt timeout đổi bước ([`index.tsx:1313–1324`](../../../herdview/vendor/tavrix/code/components/agent-workbench/index.tsx#L1313-L1324)).
- **Fit (§2):** Không dùng làm Workbench — đây là diễn tập có timeline nội bộ, không thay frame terminal đã duyệt.

### `approval-gates` — Approval Gates

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/approval-gates/`](../../../herdview/vendor/tavrix/code/components/approval-gates/)): `index.css` 2; `index.tsx` 1179.
- Export (`index.tsx`): `ApprovalGatesDemo`, `default` (→ ApprovalGatesDemo) (index.tsx:1178–1179).
- Props chính (ApprovalGatesDemo · default, index.tsx:1146): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-gatec__diff` (index.tsx:173), `ui-gatec__file` (index.tsx:181); Tailwind: —; biến: `--aui-ink` (index.css:1).
- Motion: JS `setInterval` (index.tsx:1154) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-gatec-fade` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:31; index.css:1).
- A11y: `aria-hidden`, `tabIndex`, `aria-label`, `focus`, `role`, `aria-roledescription`, `onKeyDown`, `autoFocus`, `aria-expanded`, `inert`, `disabled`, `aria-live` (index.tsx:47,175–176,358,500–501,510,668,680,694,720,981); giá trị role: `group`, `status` (index.tsx:500,980); phím: `ArrowRight`, `ArrowLeft`, `Escape`, `Enter` (index.tsx:382–383,660,662); HTML: `ol`, `button`, `textarea` (index.tsx:250,515,633).
- **Bằng chứng:** Cảnh Launch the new pricing page truyền onDecide chỉ để bật một ref trong demo ([`index.tsx:1163–1174`](../../../herdview/vendor/tavrix/code/components/approval-gates/index.tsx#L1163-L1174)).
- **Fit (§2):** Duyệt/gộp — tham khảo cách trình bày gate, viết mới với request, SHA, hash; không nối verdict vào tín hiệu của demo.

### `autonomy-dial` — Autonomy Dial

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/autonomy-dial/`](../../../herdview/vendor/tavrix/code/components/autonomy-dial/)): `index.css` 2; `index.tsx` 712.
- Export (`index.tsx`): `AutonomyDialDemo`, `default` (→ AutonomyDialDemo) (index.tsx:711–712).
- Props chính (AutonomyDialDemo · default, index.tsx:674): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-adlc__roll` (index.tsx:201), `ui-adlc__row` (index.tsx:309); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-adlc-strong` (index.tsx:586).
- Motion: JS `Web Animations API` (index.tsx:284) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-adlc-roll-up` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:28; index.css:1).
- A11y: `aria-hidden`, `focus`, `aria-pressed`, `aria-label`, `role`, `aria-describedby`, `onKeyDown`, `aria-checked`, `tabIndex`, `aria-labelledby`, `aria-live`, `onKeyDownCapture` (index.tsx:40,264,356–357,414,416–417,424–425,447,507,699); giá trị role: `radiogroup`, `radio` (index.tsx:414,423); phím: `ArrowRight`, `ArrowDown`, `ArrowLeft`, `ArrowUp` (index.tsx:256,258); HTML: `button` (index.tsx:353).
- **Bằng chứng:** Điều kiện phải hỏi phụ thuộc id trong danh sách, mức số và risk khác safe ([`index.tsx:9–13`](../../../herdview/vendor/tavrix/code/components/autonomy-dial/index.tsx#L9-L13)).
- **Fit (§2):** Không dùng — các mức tự chủ mô phỏng không phải quyền read/act do host duyệt.

### `away-summary` — Away Summary

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/away-summary/`](../../../herdview/vendor/tavrix/code/components/away-summary/)): `index.css` 13; `index.tsx` 771.
- Export (`index.tsx`): `AwaySummaryDemo`, `default` (→ AwaySummaryDemo) (index.tsx:770–771).
- Props chính (AwaySummaryDemo · default, index.tsx:671): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-awc__tick` (index.tsx:66), `ui-awc__halo` (index.tsx:111); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-awc-done` (index.tsx:63).
- Motion: JS `setInterval` (index.tsx:678) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-awc-tick` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:50; index.css:1).
- A11y: `aria-hidden`, `focus`, `aria-label`, `aria-busy`, `aria-disabled`, `onFocus`, `onBlur`, `role`, `aria-live`, `inert`, `aria-expanded`, `aria-controls`, `onKeyDown` (index.tsx:57,298,361,363–364,389,393,409–410,418,429–430,475); giá trị role: `status` (index.tsx:409); phím: `Escape` (index.tsx:476); HTML: `button` (index.tsx:357).
- **Bằng chứng:** setInterval 125 ms tính thời gian từ performance.now rồi đặt lại về 0 ở cuối chu kỳ ([`index.tsx:676–685`](../../../herdview/vendor/tavrix/code/components/away-summary/index.tsx#L676-L685)).
- **Fit (§2):** Học — lấy bố cục tóm tắt thay đổi khi quay lại; phải chọn sự kiện từ mốc đã lưu thay đồng hồ demo.

### `cited-answer` — Cited Answer

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/cited-answer/`](../../../herdview/vendor/tavrix/code/components/cited-answer/)): `index.css` 3; `index.tsx` 858.
- Export (`index.tsx`): `CitedAnswerDemo`, `default` (→ CitedAnswerDemo) (index.tsx:857–858).
- Props chính (CitedAnswerDemo · default, index.tsx:802): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-cac__swap` (index.tsx:90), `ui-cac__swap-item` (index.tsx:96); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: JS `setTimeout` (index.tsx:832) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-cac-swap-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `aria-expanded`, `aria-controls`, `aria-label`, `onFocus`, `onBlur`, `focus`, `role`, `onKeyDown`, `inert`, `aria-live`, `onKeyDownCapture`, `onFocusCapture` (index.tsx:99,163–165,171–172,290,403,406,580,717,846–847); giá trị role: `group`, `list`, `listitem`, `region` (index.tsx:403,484,493,581); phím: `Escape`, `ArrowRight`, `ArrowLeft`, `Home`, `End` (index.tsx:305,315,317,319,321); HTML: `button`, `a` (index.tsx:156,652).
- **Bằng chứng:** Demo tự dispatch PointerEvent tới marker data-source, rồi lên lịch click; đó không phải tương tác thật của người đọc ([`index.tsx:810–826`](../../../herdview/vendor/tavrix/code/components/cited-answer/index.tsx#L810-L826)).
- **Fit (§2):** Lấy bằng chứng — mượn marker tới nguồn, không nhập autoplay; source phải gắn report/hash, không chỉ là liên kết.

### `code-block` — Code Block

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/code-block/`](../../../herdview/vendor/tavrix/code/components/code-block/)): `demo.css` 10; `demo.tsx` 37; `index.css` 198; `index.tsx` 316.
- Export (`index.tsx`): `CodeBlockProps`ᵀ, `CodeBlock` (index.tsx:15,41).
- Export phụ (không phải API entry): `CodeBlockDemo` (demo.tsx:22), `default → CodeBlockDemo` (demo.tsx:37).
- Props chính (CodeBlock, index.tsx:41): `code!`, `language?`, `filename?`, `showLineNumbers?`, `highlightLines?`, `wrap?`, `maxHeight?`, `copyable?`, `onCopy?`, `className?`, `style?` (index.tsx:17,19,21,23,25,27,29,31,33–35).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-codec__head` (index.tsx:102), `ui-codec__label` (index.tsx:103); Tailwind: `[--ui-codec-bg:#fafafa]` (index.css:3), `[--ui-codec-line:var(--aui-border,_rgba(0,_0,_0,_0.06))]` (index.css:4); biến: `--aui-border` (index.css:4), `--aui-ink` (index.css:5).
- Motion: CSS/SVG `transition:` (index.css:80); `prefers-reduced-motion`: có nhánh (index.css:169).
- A11y: `aria-label`, `aria-hidden`, `role`, `tabIndex` (index.tsx:111,115,128,136); giá trị role: `status`, `region` (index.tsx:128,137); HTML: `button`, `textarea` (index.tsx:107,287).
- **Bằng chứng:** Dòng bật data-marked bằng marked.has(i + 1), tức highlight đánh số từ 1 ([`index.tsx:143`](../../../herdview/vendor/tavrix/code/components/code-block/index.tsx#L143)).
- **Fit (§2):** Đọc / Lấy bằng chứng — trình bày đoạn log, SHA hoặc output kiểm tra có dòng đánh dấu; lọc dữ liệu bí mật ở nguồn.

### `collaboration-stream` — Collaboration Stream

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/collaboration-stream/`](../../../herdview/vendor/tavrix/code/components/collaboration-stream/)): `demo.tsx` 486; `index.css` 2; `index.tsx` 1294.
- Export (`index.tsx`): `CollaborationStream`, `default` (→ CollaborationStream) (index.tsx:1293–1294).
- Export phụ (không phải API entry): `CollaborationStreamDemo` (demo.tsx:485), `default → CollaborationStreamDemo` (demo.tsx:486).
- Props chính (CollaborationStream, index.tsx:276): `agents~`, `messages~`, `task~`, `live?`, `selected~`, `onSelectedChange~`, `focusAgent~`, `onFocusAgentChange~`, `maxHeight?`, `logos~`, `onSend~`, `placeholder?`, `title?`, `className~` (index.tsx:277–290).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-crsc__window-empty` (index.tsx:191), `ui-crsc__sheet` (index.tsx:203); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: JS `scrollIntoView` (index.tsx:430) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-crsc-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:13; index.css:1).
- A11y: `aria-hidden`, `focus`, `role`, `aria-label`, `onKeyDown`, `aria-pressed`, `tabIndex`, `onFocus`, `aria-live`, `aria-current`, `aria-haspopup`, `inert`, `aria-selected`, `aria-autocomplete`, `aria-expanded`, `onBlur`, `disabled`, `aria-modal` (index.tsx:51,416,619–620,625,630–632,698,778,928,958,1055,1116–1117,1121,1170,1210); giá trị role: `toolbar`, `log`, `listbox`, `option`, `dialog` (index.tsx:619,696,1048,1054,1209); phím: `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Escape`, `ArrowLeft`, `ArrowRight`, `Tab` (index.tsx:404,406,408,410,419,424,502,587); HTML: `table`, `button`, `textarea` (index.tsx:202,627,1109).
- **Bằng chứng:** Chữ ký nhận cả selected/onSelectedChange và focusAgent/onFocusAgentChange; chọn tin khác lọc tác nhân ([`index.tsx:276–295`](../../../herdview/vendor/tavrix/code/components/collaboration-stream/index.tsx#L276-L295)).
- **Fit (§2):** Giao — luồng trao đổi theo host/workflow/request; phân loại report/progress và không chuyển onSend thành gửi PTY thô.

### `compact-breakdown` — Compact Breakdown

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/compact-breakdown/`](../../../herdview/vendor/tavrix/code/components/compact-breakdown/)): `index.css` 2; `index.tsx` 466.
- Export (`index.tsx`): `CompactBreakdownDemo`, `default` (→ CompactBreakdownDemo) (index.tsx:465–466).
- Props chính (CompactBreakdownDemo · default, index.tsx:436): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-cbc__body` (index.tsx:181), `ui-cbc__head` (index.tsx:184); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-cbc-c1` (index.tsx:13).
- Motion: JS `Web Animations API` (index.tsx:120) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-cbc-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:23; index.css:1).
- A11y: `focus`, `role`, `aria-labelledby`, `aria-label`, `onKeyDown`, `aria-hidden`, `aria-checked`, `tabIndex`, `onFocus`, `onBlur`, `onKeyDownCapture`, `onFocusCapture` (index.tsx:168,177–178,199–200,205,213–214,342–343,451–452); giá trị role: `group`, `radiogroup`, `radio` (index.tsx:177,198,212); phím: `ArrowRight`, `ArrowDown`, `ArrowLeft`, `ArrowUp`, `Home`, `End` (index.tsx:154,156,158,160); HTML: `button` (index.tsx:208).
- **Bằng chứng:** Formatter phân biệt phần dương dưới 1% với 0, trên 99% nhưng dưới 100% với 100 ([`index.tsx:25–27`](../../../herdview/vendor/tavrix/code/components/compact-breakdown/index.tsx#L25-L27)).
- **Fit (§2):** Không nhập biểu đồ demo vào Học — không đưa tỷ lệ mẫu vào Insights; chọn chart có props dữ liệu thật.

### `conflict-radar` — Conflict Radar

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/conflict-radar/`](../../../herdview/vendor/tavrix/code/components/conflict-radar/)): `index.css` 2; `index.tsx` 802.
- Export (`index.tsx`): `ConflictRadarDemo`, `default` (→ ConflictRadarDemo) (index.tsx:801–802).
- Props chính (ConflictRadarDemo · default, index.tsx:766): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-crc__legend` (index.tsx:120), `ui-crc__bar-s` (index.tsx:133); Tailwind: —; biến: `--aui-ink` (index.css:1), `--ui-crc-strong` (index.tsx:635).
- Motion: JS `setInterval` (index.tsx:771) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-crc-grow` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `disabled`, `role`, `aria-label`, `aria-pressed`, `aria-live`, `aria-checked` (index.tsx:71,232,252–253,499,522,564); giá trị role: `table`, `row`, `columnheader`, `cell`, `radiogroup`, `radio` (index.tsx:252,258,262,371,553,563); HTML: `button` (index.tsx:228).
- **Bằng chứng:** onResolve của cảnh mẫu chỉ ghi lựa chọn vào object trong state theo khoá ([`index.tsx:797`](../../../herdview/vendor/tavrix/code/components/conflict-radar/index.tsx#L797)).
- **Fit (§2):** Duyệt/gộp — tham khảo bảng so chồng vùng file; cần so base/head thực, không nhận local resolve là hết conflict.

### `context-compaction` — Context Compaction

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/context-compaction/`](../../../herdview/vendor/tavrix/code/components/context-compaction/)): `index.css` 2; `index.tsx` 1207.
- Export (`index.tsx`): `ContextCompactionDemo`, `default` (→ ContextCompactionDemo) (index.tsx:1206–1207).
- Props chính (ContextCompactionDemo · default, index.tsx:1151): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-cpxc__mark` (index.tsx:48), `ui-cpxc__glyph` (index.tsx:146); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-cpxc-k-system` (index.tsx:11).
- Motion: JS `requestAnimationFrame` (index.tsx:339) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-cpxc-pixel` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:271; index.css:1).
- A11y: `aria-hidden`, `focus`, `aria-labelledby`, `role`, `aria-label`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext`, `tabIndex`, `onFocus`, `onBlur`, `onKeyDown`, `aria-expanded`, `disabled`, `aria-live` (index.tsx:50,378,462,519–524,611,615,619–620,623,729,862); giá trị role: `meter`, `tooltip`, `status` (index.tsx:519,741,861); phím: `ArrowDown`, `ArrowUp`, `Home`, `End`, `Escape`, `Enter` (index.tsx:380–385); HTML: `button` (index.tsx:725).
- **Bằng chứng:** Nhánh compact tự thay mảng state sau timeout D rồi xoá danh sách đang chuyển ([`index.tsx:1160–1167`](../../../herdview/vendor/tavrix/code/components/context-compaction/index.tsx#L1160-L1167)).
- **Fit (§2):** Không dùng — mô phỏng gộp context không có nguồn từ protocol; không dùng chỗ này để cam kết lịch sử không bị cắt.

### `context-map` — Context Map

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/context-map/`](../../../herdview/vendor/tavrix/code/components/context-map/)): `demo.tsx` 735; `index.css` 2; `index.tsx` 909.
- Export (`index.tsx`): `ContextMap`, `default` (→ ContextMap) (index.tsx:908–909).
- Export phụ (không phải API entry): `ContextMapDemo` (demo.tsx:734), `default → ContextMapDemo` (demo.tsx:735).
- Props chính (ContextMap, index.tsx:191): `blocks~`, `limit~`, `model~`, `modelIcon~`, `agents~`, `agent~`, `onAgentChange~`, `compaction~`, `view~`, `onViewChange~`, `status~`, `onSelect~`, `title?`, `className~` (index.tsx:192–205).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-cmpc__spin` (index.tsx:133), `ui-cmpc__bar` (index.tsx:369); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: JS `requestAnimationFrame` (index.tsx:326) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-cmpc-roll-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `keydown`, `aria-haspopup`, `aria-expanded`, `role`, `aria-checked`, `aria-label`, `aria-pressed`, `aria-labelledby` (index.tsx:32,231,389–390,429,436,525,531,562); giá trị role: `menu`, `menuitemradio`, `group`, `list`, `listitem`, `tooltip` (index.tsx:429,435,524,561,576,676); phím: `Escape` (index.tsx:228); HTML: `button` (index.tsx:386).
- **Bằng chứng:** API nhận blocks, compaction, view và onViewChange riêng; đổi góc nhìn không đòi gọi compact ([`index.tsx:191–207`](../../../herdview/vendor/tavrix/code/components/context-map/index.tsx#L191-L207)).
- **Fit (§2):** Đọc / Lấy bằng chứng — bản đồ đoạn ngữ cảnh khi có manifest block và limit thật, không yêu cầu lộ transcript.

### `context-window` — Context Window

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/context-window/`](../../../herdview/vendor/tavrix/code/components/context-window/)): `demo.tsx` 80; `index.css` 3; `index.tsx` 647.
- Export (`index.tsx`): `ContextWindow`, `default` (→ ContextWindow) (index.tsx:646–647).
- Export phụ (không phải API entry): `ContextWindowDemo` (demo.tsx:79), `default → ContextWindowDemo` (demo.tsx:80).
- Props chính (ContextWindow, index.tsx:205): `parts~`, `limit~`, `title?`, `model~`, `modelIcon~`, `onRemoveItem~`, `onCompact~`, `action~`, `warnAt?`, `cells?`, `columns?`, `className~` (index.tsx:206–217).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-cwc__swap` (index.tsx:75), `ui-cwc__swap-item` (index.tsx:81); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-cwc-c1` (index.tsx:11).
- Motion: JS `requestAnimationFrame` (index.tsx:55) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-cwc-leave` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:34; index.css:1).
- A11y: `aria-hidden`, `aria-label`, `disabled`, `onFocus`, `onBlur`, `role`, `aria-labelledby`, `aria-expanded`, `aria-controls`, `inert`, `aria-live` (index.tsx:84,191,397,402–403,430–431,582–583,599,623); giá trị role: `group` (index.tsx:430); HTML: `button` (index.tsx:188).
- **Bằng chứng:** onRemoveItem và onCompact là hai đầu vào riêng với warnAt, cells và columns ([`index.tsx:205–220`](../../../herdview/vendor/tavrix/code/components/context-window/index.tsx#L205-L220)).
- **Fit (§2):** Đọc — meter về context nếu backend có thống kê; ẩn tác vụ remove/compact khi chỉ đọc.

### `cost-waterfall` — Cost Waterfall

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/cost-waterfall/`](../../../herdview/vendor/tavrix/code/components/cost-waterfall/)): `index.css` 2; `index.tsx` 1161.
- Export (`index.tsx`): `CostWaterfallDemo`, `default` (→ CostWaterfallDemo) (index.tsx:1160–1161).
- Props chính (CostWaterfallDemo · default, index.tsx:1111): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-cwfc__spin` (index.tsx:161), `ui-cwfc__detail` (index.tsx:388); Tailwind: —; biến: `--aui-ink` (index.css:1), `--ui-cwfc-depth` (index.tsx:687).
- Motion: JS `requestAnimationFrame` (index.tsx:288) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-cwfc-row` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:78; index.css:1).
- A11y: `aria-hidden`, `focus`, `role`, `aria-label`, `onKeyDown`, `aria-pressed`, `aria-live`, `aria-level`, `aria-expanded`, `aria-selected`, `tabIndex`, `onFocus` (index.tsx:98,330,390–392,476,487,662–664,667,677); giá trị role: `region`, `group`, `tree`, `treeitem` (index.tsx:390,469,619,661); phím: `Escape` (index.tsx:393); HTML: `button` (index.tsx:472).
- **Bằng chứng:** Vòng rAF chỉ cập nhật sau ít nhất 32 ms và tự chuyển các trạng thái research/write theo thời gian modulo D ([`index.tsx:1117–1132`](../../../herdview/vendor/tavrix/code/components/cost-waterfall/index.tsx#L1117-L1132)).
- **Fit (§2):** Không dùng cho Học — các số tiền và token của cảnh lặp không chứng minh chi phí workflow nào.

### `critical-path` — Critical Path

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/critical-path/`](../../../herdview/vendor/tavrix/code/components/critical-path/)): `index.css` 2; `index.tsx` 1684.
- Export (`index.tsx`): `CriticalPathDemo`, `default` (→ CriticalPathDemo) (index.tsx:1683–1684).
- Props chính (CriticalPathDemo · default, index.tsx:1672): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-crpc__mark` (index.tsx:83), `ui-crpc__head` (index.tsx:836); Tailwind: —; biến: `--aui-ink` (index.css:1), `--ui-crpc-ink` (index.tsx:84).
- Motion: JS `requestAnimationFrame` (index.tsx:417) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-crpc-grow` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:63; index.css:1).
- A11y: `aria-hidden`, `focus`, `keydown`, `disabled`, `role`, `aria-label`, `tabIndex`, `aria-pressed`, `onKeyDown`, `onFocus`, `aria-live` (index.tsx:85,472,639,862,877–878,1007–1008,1030–1031,1127); giá trị role: `group`, `button` (index.tsx:877,1006); phím: `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Escape` (index.tsx:594,600,608,610,616,618); HTML: `button` (index.tsx:859).
- **Bằng chứng:** Wrapper đặt cứng title Ship v2.4, lanes, spans và hint kéo bước translate ([`index.tsx:1672–1682`](../../../herdview/vendor/tavrix/code/components/critical-path/index.tsx#L1672-L1682)).
- **Fit (§2):** Phát hành — mượn ký hiệu phụ thuộc bước khi có checklist thật; không để kéo span thay đổi thứ tự gate của cha.

### `decision-card` — Decision Card

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/decision-card/`](../../../herdview/vendor/tavrix/code/components/decision-card/)): `index.css` 13; `index.tsx` 817.
- Export (`index.tsx`): `DecisionCardDemo`, `default` (→ DecisionCardDemo) (index.tsx:816–817).
- Props chính (DecisionCardDemo · default, index.tsx:740): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-ccc` (index.tsx:14), `ui-ccc__body` (index.tsx:16); Tailwind: —; biến: `--aui-ink` (index.css:1), `--aui-surface` (index.css:2).
- Motion: JS `setTimeout` (index.tsx:750) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-dcc-clip` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `aria-label`, `disabled`, `focus`, `role`, `aria-live`, `inert`, `aria-labelledby`, `onKeyDown`, `aria-keyshortcuts`, `aria-orientation`, `aria-selected`, `tabIndex`, `onFocus`, `aria-disabled` (index.tsx:10,16,87,271,301–302,307,408,410,479,519,530,532–533,622); giá trị role: `status`, `group`, `listbox`, `option` (index.tsx:301,407,517,527); phím: `Escape`, `ArrowDown`, `Home`, `End`, `Enter`, `ArrowUp` (index.tsx:413,418,426,428,430,612); HTML: `textarea`, `button`, `input` (index.tsx:26,39,599).
- **Bằng chứng:** Timeout của demo có thể lấy a[0] rồi bỏ nó bằng slice(1), không cần cha trả verdict ([`index.tsx:750–765`](../../../herdview/vendor/tavrix/code/components/decision-card/index.tsx#L750-L765)).
- **Fit (§2):** Hành động / Duyệt/gộp — dùng recipe DecisionCard của kit cho việc thật; chỉ đối chiếu cách đặt câu hỏi của vendor.

### `decision-table` — Decision Table

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/decision-table/`](../../../herdview/vendor/tavrix/code/components/decision-table/)): `index.css` 2; `index.tsx` 1145.
- Export (`index.tsx`): `DecisionTableDemo`, `default` (→ DecisionTableDemo) (index.tsx:1144–1145).
- Props chính (DecisionTableDemo · default, index.tsx:1104): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-dmnc__any` (index.tsx:99), `ui-dmnc__chips` (index.tsx:103); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: JS `setTimeout` (index.tsx:304) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-dmnc-pixel` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:219; index.css:1).
- A11y: `aria-hidden`, `alt`, `focus`, `aria-label`, `role`, `onKeyDown`, `tabIndex`, `aria-describedby`, `onFocus`, `aria-live`, `disabled`, `onBlur` (index.tsx:146,190,365,439,561,564,632,634–635,811,911,1123); giá trị role: `table`, `row`, `columnheader`, `cell`, `tooltip` (index.tsx:561,568,572,640,722); phím: `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Escape` (index.tsx:351–355,358); HTML: `button` (index.tsx:903).
- **Bằng chứng:** State tiến theo (e + 1) % A.length sau timeout; focus-visible có thể ngăn chu kỳ đó ([`index.tsx:1110–1124`](../../../herdview/vendor/tavrix/code/components/decision-table/index.tsx#L1110-L1124)).
- **Fit (§2):** Duyệt/gộp — tham khảo bảng tiêu chí/result; hàng phải do runner trả, không luân chuyển tình huống khi xác nhận.

### `decision-tree` — Decision Tree

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/decision-tree/`](../../../herdview/vendor/tavrix/code/components/decision-tree/)): `index.css` 2; `index.tsx` 1583.
- Export (`index.tsx`): `DecisionTreeDemo`, `default` (→ DecisionTreeDemo) (index.tsx:1582–1583).
- Props chính (DecisionTreeDemo · default, index.tsx:1544): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-dctc__flag` (index.tsx:497), `ui-dctc__apps` (index.tsx:527); Tailwind: —; biến: `--aui-ink` (index.css:1), `--ui-dctc-strong` (index.tsx:1102).
- Motion: JS `setTimeout` (index.tsx:1555) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-dctc-draw` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:19; index.css:1).
- A11y: `aria-hidden`, `focus`, `tabIndex`, `aria-label`, `aria-describedby`, `onFocus`, `onBlur`, `role`, `disabled`, `aria-keyshortcuts`, `onKeyDown`, `aria-live`, `aria-atomic`, `onKeyDownCapture` (index.tsx:32,208,499–501,504–505,653,666–667,838,1080–1081,1570); giá trị role: `group`, `tooltip` (index.tsx:653,1011); phím: `Escape`, `Enter` (index.tsx:839,848); HTML: `button`, `kbd`, `textarea` (index.tsx:659,671,830).
- **Bằng chứng:** Demo trải mảng ae thành nhiều timeout và dọn cả mảng khi effect kết thúc ([`index.tsx:1550–1557`](../../../herdview/vendor/tavrix/code/components/decision-tree/index.tsx#L1550-L1557)).
- **Fit (§2):** Không dùng cho quyết định merge — cây tự chạy sự kiện theo lịch, không phải đồ thị phê duyệt của cha.

### `deep-research-progress` — Deep Research Progress

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/deep-research-progress/`](../../../herdview/vendor/tavrix/code/components/deep-research-progress/)): `index.css` 2; `index.tsx` 1484.
- Export (`index.tsx`): `DeepResearchProgressDemo`, `default` (→ DeepResearchProgressDemo) (index.tsx:1483–1484).
- Props chính (DeepResearchProgressDemo · default, index.tsx:1410): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-rshc__mark` (index.tsx:27), `ui-rshc__stat-icon` (index.tsx:115); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: JS `Web Animations API` (index.tsx:908) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-rshc-pixel` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:177; index.css:1).
- A11y: `aria-hidden`, `focus`, `aria-label`, `role`, `onKeyDown`, `aria-selected`, `aria-controls`, `tabIndex`, `onFocus`, `onBlur`, `aria-live` (index.tsx:29,326,412,510,512,527–528,530,538,543,885); giá trị role: `listbox`, `option`, `tooltip` (index.tsx:510,526,593); phím: `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Escape` (index.tsx:310–314,317); HTML: `button`, `ol` (index.tsx:450,682).
- **Bằng chứng:** Cảnh dùng timeout 380 ms để áp n.read vào state; thời điểm này không phải mốc runner ([`index.tsx:1434`](../../../herdview/vendor/tavrix/code/components/deep-research-progress/index.tsx#L1434)).
- **Fit (§2):** Lấy bằng chứng — tham khảo phân tách tiến độ đọc nguồn; không suy report cuối từ thanh tiến độ mẫu.

### `delegate-board` — Delegate Board

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/delegate-board/`](../../../herdview/vendor/tavrix/code/components/delegate-board/)): `index.css` 2; `index.tsx` 1113.
- Export (`index.tsx`): `DelegateBoardDemo`, `default` (→ DelegateBoardDemo) (index.tsx:1112–1113).
- Props chính (DelegateBoardDemo · default, index.tsx:1053): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-dbc__tools` (index.tsx:56), `ui-dbc__tool` (index.tsx:61); Tailwind: —; biến: `--aui-ink` (index.css:1), `--ui-dbc-strong` (index.tsx:801).
- Motion: JS `Web Animations API` (index.tsx:296) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-dbc-spin` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:29; index.css:1).
- A11y: `aria-hidden`, `aria-describedby`, `onKeyDown`, `role`, `aria-checked`, `aria-labelledby`, `aria-label`, `aria-live`, `onKeyDownCapture` (index.tsx:57,82,87,437–438,462,633,780,1100); giá trị role: `switch`, `tooltip` (index.tsx:437,682); phím: `ArrowDown`, `ArrowUp`, `Enter`, `Escape` (index.tsx:367,373,375); HTML: `button` (index.tsx:76).
- **Bằng chứng:** Nhánh kéo bắt con trỏ bằng setPointerCapture(event.pointerId) trong implementation của board ([`index.tsx:326`](../../../herdview/vendor/tavrix/code/components/delegate-board/index.tsx#L326)).
- **Fit (§2):** Giao — lấy cách biểu đạt task/đích; luôn có lựa chọn bằng phím/phone và preview đích, không spawn từ drop.

### `dialog` — Dialog

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/dialog/`](../../../herdview/vendor/tavrix/code/components/dialog/)): `demo.css` 73; `demo.tsx` 156; `index.css` 273; `index.tsx` 484.
- Export (`index.tsx`): `DialogProps`ᵀ, `Dialog`, `AlertDialogProps`ᵀ, `AlertDialog` (index.tsx:60,73,116,131).
- Export phụ (không phải API entry): `DialogDemo` (demo.tsx:66), `default → DialogDemo` (demo.tsx:156).
- Props chính (Dialog, index.tsx:73): `open?`, `defaultOpen?`, `onOpenChange?`, `trigger?`, `title!`, `description?`, `size?`, `width?`, `initialFocus?`, `contained?`, `children?`, `footer?`, `closeOnBackdrop?`, `closeButton?`, `closeLabel?` (index.tsx:39,41,43,45,47,49,51,53,55,57,62,64,66,68,70); còn kế thừa `ComponentPropsWithoutRef<"dialog">`.
- Import ngoài React/relative: —; cạnh relative sang thư mục khác: `../button` (demo.tsx:6).
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-dlgc__btn` (index.tsx:192), `ui-dlgc__btn-label` (index.tsx:203); Tailwind: `[--ui-dlgc-scrim:rgba(0,_0,_0,_0.16)]` (index.css:3), `[--ui-dlgc-surface:var(--aui-overlay,_var(--aui-surface,_#ffffff))]` (index.css:4); biến: `--aui-overlay` (index.css:4), `--aui-ink` (index.css:5).
- Motion: JS `Web Animations API` (index.tsx:351) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-dlgc-scrim` (index.css:50,110,259); `prefers-reduced-motion`: có nhánh (index.tsx:435; index.css:224).
- A11y: `disabled`, `aria-disabled`, `aria-hidden`, `focus`, `keydown`, `role`, `aria-modal`, `aria-labelledby`, `aria-describedby`, `aria-busy`, `tabIndex`, `aria-label`, `focusable`, `aria-haspopup`, `aria-expanded` (index.tsx:192,200,204,304,331,363–367,373,386,388,421–422); giá trị role: `alertdialog` (index.tsx:363); phím: `Escape`, `Tab` (index.tsx:322,327); HTML: `button`, `dialog` (index.tsx:192,358).
- **Bằng chứng:** AlertDialog chờ promise từ onConfirm, không đóng khi promise reject, sau cùng mới bỏ busy ([`index.tsx:157–170`](../../../herdview/vendor/tavrix/code/components/dialog/index.tsx#L157-L170)).
- **Fit (§2):** Duyệt/gộp / Tạo — AlertDialog cho xác nhận repo, nhánh, SHA, trả focus về opener; onConfirm phải kiểm quyền và HEAD hiện tại.

### `experiment-card` — Experiment Card

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/experiment-card/`](../../../herdview/vendor/tavrix/code/components/experiment-card/)): `index.css` 3; `index.tsx` 658.
- Export (`index.tsx`): `ExperimentCardDemo`, `default` (→ ExperimentCardDemo) (index.tsx:657–658).
- Props chính (ExperimentCardDemo · default, index.tsx:609): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-xcc__card` (index.tsx:305), `ui-xcc__head` (index.tsx:308); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-xcc-c1` (index.tsx:11).
- Motion: JS `requestAnimationFrame` (index.tsx:48) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-xcc-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:28; index.css:1).
- A11y: `aria-hidden`, `focus`, `onKeyDown`, `aria-expanded`, `aria-controls`, `aria-label`, `inert`, `role`, `aria-checked`, `tabIndex`, `onFocus`, `onBlur`, `aria-live`, `onKeyDownCapture`, `onFocusCapture` (index.tsx:67,215,302,313–315,405,415,433–434,466–467,537,641–642); giá trị role: `radiogroup`, `radio` (index.tsx:415,432); phím: `Escape`, `ArrowRight`, `ArrowLeft`, `Home`, `End` (index.tsx:211,237,239,241,243); HTML: `button` (index.tsx:310).
- **Bằng chứng:** Kịch bản demo tự hẹn lần chạy sau bằng interval 2200 ms ([`index.tsx:625–632`](../../../herdview/vendor/tavrix/code/components/experiment-card/index.tsx#L625-L632)).
- **Fit (§2):** Không dùng — thắng/thua của thử nghiệm mẫu không chứng minh candidate được verify.

### `fallback-chain` — Fallback Chain

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/fallback-chain/`](../../../herdview/vendor/tavrix/code/components/fallback-chain/)): `index.css` 3; `index.tsx` 1045.
- Export (`index.tsx`): `FallbackChainDemo`, `default` (→ FallbackChainDemo) (index.tsx:1044–1045).
- Props chính (FallbackChainDemo · default, index.tsx:979): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-fbkc__mark` (index.tsx:62), `ui-fbkc__pop` (index.tsx:152); Tailwind: —; biến: `--aui-ink` (index.css:1), `--ui-fbkc-card` (index.tsx:127).
- Motion: JS `setInterval` (index.tsx:983) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-fbkc-swap` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `role`, `aria-label`, `tabIndex`, `aria-describedby` (index.tsx:79,154,412,463–464); giá trị role: `tooltip`, `status` (index.tsx:154,386); HTML: `button`, `ol` (index.tsx:448,518).
- **Bằng chứng:** Thời lượng dưới một giây làm tròn theo nấc 10 ms; số in ra không phải log thời gian gốc ([`index.tsx:13–19`](../../../herdview/vendor/tavrix/code/components/fallback-chain/index.tsx#L13-L19)).
- **Fit (§2):** Vận hành — mượn cách trình bày đường thử kết nối; thay chain provider mẫu bằng lịch sử host thật, không tự failover sang host khác.

### `fan-out-grid` — Fan-out Grid

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/fan-out-grid/`](../../../herdview/vendor/tavrix/code/components/fan-out-grid/)): `index.css` 2; `index.tsx` 616.
- Export (`index.tsx`): `FanOutGridDemo`, `default` (→ FanOutGridDemo) (index.tsx:615–616).
- Props chính (FanOutGridDemo · default, index.tsx:582): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-fogc__cell` (index.tsx:57), `ui-fogc__bar` (index.tsx:246); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: JS `setInterval` (index.tsx:590) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-fogc-cell-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `role`, `aria-label`, `aria-describedby`, `tabIndex`, `onKeyDown`, `onBlur`, `aria-pressed`, `aria-live`, `aria-atomic` (index.tsx:73,297–301,303,335,433–434); giá trị role: `group`, `tooltip` (index.tsx:297,373); phím: `Enter`, `Escape` (index.tsx:234,236); HTML: `button` (index.tsx:329).
- **Bằng chứng:** onRetry của demo lấy hiệu giữa performance.now() và một ref nội bộ, không gửi yêu cầu tới worker ([`index.tsx:610`](../../../herdview/vendor/tavrix/code/components/fan-out-grid/index.tsx#L610)).
- **Fit (§2):** Giao — mượn bố cục cho committee song song; retry chỉ khi có contract, không dùng callback của demo.

### `form-field` — Form Field

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/form-field/`](../../../herdview/vendor/tavrix/code/components/form-field/)): `demo.css` 114; `demo.tsx` 57; `index.css` 4; `index.tsx` 207.
- Export (`index.tsx`): `FormFieldControlProps`ᵀ, `FormFieldProps`ᵀ, `FormField` (index.tsx:14,24,45).
- Export phụ (không phải API entry): `FormFieldDemo` (demo.tsx:15), `default → FormFieldDemo` (demo.tsx:57).
- Props chính (FormField, index.tsx:45): `label?`, `hint?`, `error?`, `required?`, `optional?`, `counter?`, `disabled?`, `htmlFor?`, `children!`, `className?` (index.tsx:26,28,30,32,34,36,38,40,42,54); còn kế thừa `ComponentPropsWithRef<"div">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (chỉ chú thích); style trong TSX (index.tsx:112); class: `ui-fld__head` (index.tsx:116), `ui-fld__label` (index.tsx:117); Tailwind: —; biến: `--aui-ink` (index.tsx:154), `--aui-muted` (index.tsx:155).
- Motion: CSS/SVG `animation:`, `@keyframes ui-fld-message` (index.tsx:188,193); `prefers-reduced-motion`: có nhánh (index.tsx:196).
- A11y: `aria-describedby`, `aria-invalid`, `aria-required`, `disabled`, `aria-labelledby`, `htmlFor`, `aria-hidden`, `aria-live` (index.tsx:78–80,82,99,117,120,132); HTML: `label` (index.tsx:117).
- **Bằng chứng:** Control nhận aria-describedby ghép mô tả sẵn có với messageId và counterId; error ưu tiên hơn hint ([`index.tsx:69–82`](../../../herdview/vendor/tavrix/code/components/form-field/index.tsx#L69-L82)).
- **Fit (§2):** Kết nối / Giao — field có nhãn, hint, lỗi và bộ đếm cho endpoint/brief; compose trong recipe Field.

### `guardrail-funnel` — Guardrail Funnel

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/guardrail-funnel/`](../../../herdview/vendor/tavrix/code/components/guardrail-funnel/)): `index.css` 2; `index.tsx` 1183.
- Export (`index.tsx`): `GuardrailFunnelDemo`, `default` (→ GuardrailFunnelDemo) (index.tsx:1182–1183).
- Props chính (GuardrailFunnelDemo · default, index.tsx:1137): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-gdfc__mark` (index.tsx:92), `ui-gdfc__glyph` (index.tsx:174); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-gdfc-t-` (index.tsx:44).
- Motion: JS `requestAnimationFrame` (index.tsx:68) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-gdfc-pixel` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:47; index.css:1).
- A11y: `aria-hidden`, `focus`, `aria-labelledby`, `role`, `aria-label`, `aria-checked`, `tabIndex`, `onKeyDown`, `aria-orientation`, `aria-selected`, `aria-controls`, `onFocus`, `onBlur`, `aria-live` (index.tsx:94,308,353,397–398,409–410,413,437,446–447,456,460,699); giá trị role: `radiogroup`, `radio`, `listbox`, `option`, `region` (index.tsx:397,408,435,445,697); phím: `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Escape`, `ArrowRight`, `ArrowLeft` (index.tsx:310–315,325,327); HTML: `button` (index.tsx:401).
- **Bằng chứng:** Interval dùng Math.random để tăng requests và các bộ đếm pii/tool/output ([`index.tsx:1144–1157`](../../../herdview/vendor/tavrix/code/components/guardrail-funnel/index.tsx#L1144-L1157)).
- **Fit (§2):** Không dùng trong Vận hành — không có phép đo cho các con số lọc và không được trình diễn chúng như audit đã qua.

### `handoff-relay` — Handoff Relay

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/handoff-relay/`](../../../herdview/vendor/tavrix/code/components/handoff-relay/)): `index.css` 2; `index.tsx` 1286.
- Export (`index.tsx`): `HandoffRelayDemo`, `default` (→ HandoffRelayDemo) (index.tsx:1285–1286).
- Props chính (HandoffRelayDemo · default, index.tsx:1259): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-hrc__mark` (index.tsx:45), `ui-hrc__card` (index.tsx:206); Tailwind: —; biến: `--aui-ink` (index.css:1), `--ui-hrc-c` (index.tsx:10).
- Motion: JS `requestAnimationFrame` (index.tsx:252) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-hrc-pixel` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:339; index.css:1).
- A11y: `aria-hidden`, `focus`, `keydown`, `focusin`, `role`, `aria-label`, `tabIndex`, `aria-haspopup`, `aria-expanded`, `onFocus`, `onKeyDown`, `disabled`, `aria-live`, `aria-atomic` (index.tsx:48,137,192–193,204–205,536–538,541–542,963,987–988); giá trị role: `dialog`, `group` (index.tsx:204,497); phím: `Escape`, `ArrowRight`, `ArrowLeft`, `Home`, `End` (index.tsx:184,421); HTML: `button`, `ol` (index.tsx:527,768).
- **Bằng chứng:** Sau onFinish, demo đợi 4200 ms và tăng key để bắt đầu lại relay ([`index.tsx:1263–1279`](../../../herdview/vendor/tavrix/code/components/handoff-relay/index.tsx#L1263-L1279)).
- **Fit (§2):** Giao — tham khảo cách trình bày sự kiện bàn giao; bỏ phát lại và lấy lịch sử theo workflow/request.

### `handoff-swimlanes` — Handoff Swimlanes

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/handoff-swimlanes/`](../../../herdview/vendor/tavrix/code/components/handoff-swimlanes/)): `demo.tsx` 180; `index.css` 3; `index.tsx` 1093.
- Export (`index.tsx`): `t` (← T), `default` (→ T) (index.tsx:1092–1093).
- Export phụ (không phải API entry): `HandoffSwimlanesDemo` (demo.tsx:179), `default → HandoffSwimlanesDemo` (demo.tsx:180).
- Props chính (default, index.tsx:311): `lanes~`, `tasks~`, `title?`, `onSelect~`, `onApprove~`, `onReject~`, `laneHeight~`, `fitHeight~`, `className~` (index.tsx:312–320).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-hsc__logo` (index.tsx:52), `ui-hsc__mark` (index.tsx:55); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-hsc-person` (index.tsx:342).
- Motion: JS `Web Animations API` (index.tsx:189) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-hsc-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:180; index.css:1).
- A11y: `aria-hidden`, `focus`, `keydown`, `role`, `aria-label`, `onKeyDown`, `aria-expanded` (index.tsx:58,225,291,301–302,304,583); giá trị role: `dialog`, `status` (index.tsx:301,540); phím: `Escape` (index.tsx:287); HTML: `button` (index.tsx:579).
- **Bằng chứng:** Chiều cao lane có sàn 48; API nhận laneHeight và fitHeight riêng ([`index.tsx:311–324`](../../../herdview/vendor/tavrix/code/components/handoff-swimlanes/index.tsx#L311-L324)).
- **Fit (§2):** Giao — các lane cha/worker, có view list trên phone và tước callback quyết định khỏi read; dùng default, không gọi named HandoffSwimlanes.

### `integration-picker` — Integration Picker

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/integration-picker/`](../../../herdview/vendor/tavrix/code/components/integration-picker/)): `demo.css` 17; `demo.tsx` 48; `index.css` 5; `index.tsx` 424.
- Export (`index.tsx`): `Integration`ᵀ, `IntegrationPickerProps`ᵀ, `IntegrationPicker`, `IntegrationPickerDemo` (index.tsx:14,27,79,310).
- Export phụ (không phải API entry): `IntegrationPickerDemo` (demo.tsx:34), `default → IntegrationPickerDemo` (demo.tsx:48).
- Props chính (IntegrationPicker, index.tsx:79): `integrations?`, `appName?`, `appIcon?`, `defaultSelected?`, `onToggle?`, `onExplore?`, `onBack?`, `onClose?`, `labels?`, `action?`, `className?` (index.tsx:28–36,43–44).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (chỉ chú thích); style trong TSX (index.tsx:181); class: `ui-ipc__logo` (index.tsx:70), `ui-ipc__card` (index.tsx:182); Tailwind: —; biến: `--aui-surface` (index.tsx:313), `--aui-radius-lg` (index.tsx:318).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-ipc-spread` (index.tsx:320,358,421); `prefers-reduced-motion`: có nhánh (index.tsx:417).
- A11y: `onKeyDown`, `aria-label`, `aria-hidden`, `aria-controls`, `aria-activedescendant`, `role`, `aria-expanded`, `aria-selected`, `tabIndex`, `aria-live`, `aria-checked` (index.tsx:179,184–185,193–196,216,218,234,265); giá trị role: `combobox`, `listbox`, `group`, `option`, `switch` (index.tsx:195,204,207,215,264); phím: `Escape`, `ArrowDown`, `ArrowUp`, `Enter`, `ArrowLeft` (index.tsx:152,156,164,168); HTML: `button`, `label`, `input`, `kbd` (index.tsx:184,187,189,199).
- **Bằng chứng:** Nếu không được cấp lựa chọn ban đầu, picker lấy id của các integration có connected ([`index.tsx:94–101`](../../../herdview/vendor/tavrix/code/components/integration-picker/index.tsx#L94-L101)).
- **Fit (§2):** Kết nối — chọn adapter theo capability thật; không dùng danh sách app mẫu hoặc coi toggle là đã pair.

### `integration-settings` — Integration Settings

**components · pro · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/integration-settings/`](../../../herdview/vendor/tavrix/code/components/integration-settings/)): `demo.css` 14; `demo.tsx` 27; `index.css` 5; `index.tsx` 386.
- Export (`index.tsx`): `IntegrationValues`ᵀ, `IntegrationSettingsProps`ᵀ, `IntegrationSettings`, `IntegrationSettingsDemo`, `default` (→ IntegrationSettings) (index.tsx:11,18,54,272–273).
- Export phụ (không phải API entry): `IntegrationSettingsDemo` (demo.tsx:14), `default → IntegrationSettingsDemo` (demo.tsx:27).
- Props chính (IntegrationSettings, index.tsx:54): `name?`, `logo?`, `count?`, `meta?`, `defaultValues?`, `siteHint?`, `timeZones?`, `onGenerateKey?`, `onSave?`, `onToggle?`, `className?` (index.tsx:19–29).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (chỉ chú thích); style trong TSX (index.tsx:135); class: `ui-isc__glyph-solid` (index.tsx:41), `ui-isc__glyph` (index.tsx:48); Tailwind: —; biến: `--aui-ink` (index.tsx:276), `--aui-radius-sm` (index.tsx:290).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-isc-in` (index.tsx:292,308,381); `prefers-reduced-motion`: có nhánh (index.tsx:375).
- A11y: `aria-hidden`, `aria-label`, `onKeyDown`, `role`, `aria-checked`, `disabled`, `htmlFor`, `aria-invalid`, `aria-describedby`, `aria-haspopup`, `aria-expanded`, `aria-labelledby`, `aria-selected`, `inert` (index.tsx:41,132–133,149–150,170,185,194–195,216–218,241,256); giá trị role: `switch`, `listbox`, `option` (index.tsx:149,225,240); phím: `Escape` (index.tsx:121); HTML: `button`, `label`, `input` (index.tsx:147,185,188).
- **Bằng chứng:** Nút Copy API key truy cập trực tiếp clipboard với values.apiKey ([`index.tsx:167`](../../../herdview/vendor/tavrix/code/components/integration-settings/index.tsx#L167)).
- **Fit (§2):** Không dùng nguyên màn cấu hình cho Gate — hành vi copy API key và generate không tương đương ghép thiết bị hay forget local.

### `judge-bracket` — Judge Bracket

**components · pro · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/judge-bracket/`](../../../herdview/vendor/tavrix/code/components/judge-bracket/)): `demo.css` 20; `demo.tsx` 15; `index.css` 5; `index.tsx` 408.
- Export (`index.tsx`): `Contender`ᵀ, `Verdict`ᵀ, `JudgeBracketProps`ᵀ, `JudgeBracket`, `JudgeBracketDemo`, `default` (→ JudgeBracket) (index.tsx:6,14,20,106,314–315).
- Export phụ (không phải API entry): `JudgeBracketDemo` (demo.tsx:7), `default → JudgeBracketDemo` (demo.tsx:15).
- Props chính (JudgeBracket, index.tsx:106): `contenders?`, `verdicts?`, `judging?`, `selected?`, `judge?`, `task?`, `onPick?`, `title?`, `narrow?`, `className?` (index.tsx:21–30).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (chỉ chú thích); style trong TSX (index.tsx:189); class: `ui-jbc__slot` (index.tsx:165), `ui-jbc__slot-in` (index.tsx:172); Tailwind: —; biến: `--aui-ink` (index.tsx:318), `--aui-radius-sm` (index.tsx:328).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-jbc-draw` (index.tsx:328,338,402); `prefers-reduced-motion`: có nhánh (index.tsx:396).
- A11y: `aria-hidden`, `focus`, `aria-label`, `aria-live`, `role`, `aria-pressed`, `disabled`, `onKeyDown`, `tabIndex` (index.tsx:45,160,187,206,210,223,226–227,295); giá trị role: `group` (index.tsx:210); phím: `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `Home`, `End` (index.tsx:145); HTML: `button` (index.tsx:218).
- **Bằng chứng:** Code tạo vòng tiếp theo bằng cách ghép từng cặp phần tử liền nhau ([`index.tsx:120–125`](../../../herdview/vendor/tavrix/code/components/judge-bracket/index.tsx#L120-L125)).
- **Fit (§2):** Không dùng cho Duyệt/gộp — review evidence không phải cuộc đấu loại; thắng một cặp không có nghĩa pass hoặc accept.

### `kpi-chart` — KPI Chart

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/kpi-chart/`](../../../herdview/vendor/tavrix/code/components/kpi-chart/)): `index.css` 60; `index.tsx` 277.
- Export (`index.tsx`): `KpiSeries`ᵀ, `KpiChartProps`ᵀ, `KpiChart` (index.tsx:14,23,73).
- Props chính (KpiChart, index.tsx:73): `title?`, `value?`, `delta?`, `format?`, `labels?`, `tooltipLabels?`, `series?`, `footer?`, `defaultIndex?`, `emptyText?`, `className?` (index.tsx:25,27,29,31,33,35,37,39,41,43–44).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-kpic__body` (index.tsx:164), `ui-kpic__title` (index.tsx:165); Tailwind: —; biến: `--aui-surface` (index.css:2), `--aui-radius-sm` (index.css:7).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-kpic-draw` (index.css:16,18,42); `prefers-reduced-motion`: có nhánh (index.css:56).
- A11y: `aria-hidden`, `role`, `tabIndex`, `aria-label`, `onBlur`, `onKeyDown`, `aria-live` (index.tsx:178,186–188,192–193,225); giá trị role: `group`, `status` (index.tsx:186,224); phím: `ArrowRight`, `ArrowLeft`, `Home`, `End`, `Escape` (index.tsx:139,144,148,152).
- **Bằng chứng:** DEFAULT_LABELS chứa đúng các ngày Mar 3 đến Mar 9 ([`index.tsx:55–58`](../../../herdview/vendor/tavrix/code/components/kpi-chart/index.tsx#L55-L58)).
- **Fit (§2):** Học — KPI có nguồn và đơn vị rõ; truyền cả labels/series và emptyText, không để thời gian mẫu lọt vào Insights.

### `latency-range` — Latency Range

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/latency-range/`](../../../herdview/vendor/tavrix/code/components/latency-range/)): `demo.css` 8; `demo.tsx` 45; `index.css` 2; `index.tsx` 233.
- Export (`index.tsx`): `LatencyPoint`ᵀ, `LatencyRangeProps`ᵀ, `LatencyRange` (index.tsx:8,19,66).
- Export phụ (không phải API entry): `default → LatencyRangeDemo` (demo.tsx:30).
- Props chính (LatencyRange, index.tsx:66): `points!`, `target?`, `title?`, `icon?`, `actionLabel?`, `onAction?`, `formatMs?`, `className?` (index.tsx:21,23,25,27,29,31,33–34).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-ltrc__head` (index.tsx:124), `ui-ltrc__icon` (index.tsx:125); Tailwind: —; biến: `--aui-ink` (index.css:2).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-ltrc-grow` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `aria-hidden`, `role`, `tabIndex`, `aria-label`, `aria-describedby`, `onKeyDown`, `onBlur` (index.tsx:52,155–158,160–161); giá trị role: `group`, `tooltip` (index.tsx:155,193); phím: `Escape` (index.tsx:110); HTML: `button` (index.tsx:128).
- **Bằng chứng:** Tooltip đổi data-side sang left khi điểm active nằm quá nửa số điểm ([`index.tsx:195`](../../../herdview/vendor/tavrix/code/components/latency-range/index.tsx#L195)).
- **Fit (§2):** Vận hành — biểu đồ độ trễ theo host nếu probe có sample thật; đưa con số/text ra ngoài tooltip.

### `memory-graph` — Memory Graph

**components · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/memory-graph/`](../../../herdview/vendor/tavrix/code/components/memory-graph/)): `demo.css` 24; `demo.tsx` 90; `index.css` 237; `index.tsx` 636.
- Export (`index.tsx`): `MemoryArtifact`ᵀ, `Memory`ᵀ, `MemoryTool`ᵀ, `MemoryGraphProps`ᵀ, `MemoryGraph` (index.tsx:15–16,32,45,233).
- Export phụ (không phải API entry): `MemoryGraphDemo` (demo.tsx:57), `default → MemoryGraphDemo` (demo.tsx:90).
- Props chính (MemoryGraph, index.tsx:233): `agent?`, `memories?`, `tools?`, `using?`, `recalling?`, `onToggle?`, `onForget?`, `catalog?`, `onAddTool?`, `onAddFiles?`, `onSelect?`, `highlight?`, `title?`, `now?`, `formatDate?`, `className?` (index.tsx:46–56,58–62).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-mgc__got` (index.tsx:196), `ui-mgc__floor` (index.tsx:197); Tailwind: —; biến: `--aui-surface` (index.css:1), `--aui-radius-lg` (index.css:26).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-mgc-pixel` (index.css:17,21,184); `prefers-reduced-motion`: có nhánh (index.css:229).
- A11y: `aria-hidden`, `focus`, `keydown`, `aria-label`, `aria-haspopup`, `aria-expanded`, `tabIndex`, `onKeyDown`, `role`, `aria-checked`, `aria-live` (index.tsx:164,312,321,389,430–431,469,477,531,562,632); giá trị role: `dialog`, `switch` (index.tsx:531,562); phím: `Escape`, `ArrowDown`, `ArrowUp`, `Home`, `End`, `ArrowRight`, `ArrowLeft` (index.tsx:319,342,346,349,352); HTML: `button`, `a`, `label`, `input` (index.tsx:427,553,606,611).
- **Bằng chứng:** Nhánh chọn memory tìm theo id trong tập memories và trả null nếu không còn mục ([`index.tsx:335–338`](../../../herdview/vendor/tavrix/code/components/memory-graph/index.tsx#L335-L338)).
- **Fit (§2):** Không dùng cho Notes — xoá memory hoặc thêm tool không phải thao tác lưu ghi chú cá nhân; không mở thêm quyền file.

### `memory-panel` — Memory Panel

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/memory-panel/`](../../../herdview/vendor/tavrix/code/components/memory-panel/)): `demo.css` 16; `demo.tsx` 15; `index.css` 5; `index.tsx` 565.
- Export (`index.tsx`): `PanelMemory`ᵀ, `MemoryPanelProps`ᵀ, `MemoryPanel`, `MemoryPanelDemo`, `default` (→ MemoryPanel) (index.tsx:14,23,76,415–416).
- Export phụ (không phải API entry): `MemoryPanelDemo` (demo.tsx:7), `default → MemoryPanelDemo` (demo.tsx:15).
- Props chính (MemoryPanel, index.tsx:76): `memories?`, `onChange?`, `onAdd?`, `onEdit?`, `onPause?`, `onForget?`, `onRestore?`, `enabled?`, `defaultEnabled?`, `onEnabledChange?`, `categories?`, `defaultCategory?`, `title?`, `maxHeight?`, `undoFor?`, `addedSource?`, `action?`, `className?` (index.tsx:24–41).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (chỉ chú thích); style trong TSX (index.tsx:263); class: `ui-mpc__fold` (index.tsx:196), `ui-mpc__clip` (index.tsx:197); Tailwind: —; biến: `--aui-ink` (index.tsx:419), `--aui-radius-lg` (index.tsx:429).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-mpc-in` (index.tsx:430,477,562); `prefers-reduced-motion`: có nhánh (index.tsx:556).
- A11y: `aria-hidden`, `focus`, `autoFocus`, `aria-label`, `onKeyDown`, `role`, `aria-labelledby`, `aria-checked`, `aria-controls`, `inert`, `tabIndex`, `aria-expanded`, `disabled`, `aria-live` (index.tsx:58,137,205–206,208,258–259,268,274,291,316,380,389); giá trị role: `group`, `switch`, `radiogroup`, `radio` (index.tsx:258,268,284,289); phím: `ArrowRight`, `ArrowLeft`, `Enter`, `Escape` (index.tsx:181,189–190); HTML: `textarea`, `button`, `input` (index.tsx:201,211,302).
- **Bằng chứng:** UI xoá trạng thái forgotten bằng timeout undoFor; khoảng hiển thị Undo khác khả năng khôi phục nghiệp vụ ([`index.tsx:130–134`](../../../herdview/vendor/tavrix/code/components/memory-panel/index.tsx#L130-L134)).
- **Fit (§2):** Học — tham khảo panel danh sách và khôi phục cho Notes; lưu bền theo host/người xem, không dùng memory của agent.

### `message-actions` — Message Actions

**components · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/message-actions/`](../../../herdview/vendor/tavrix/code/components/message-actions/)): `demo.css` 78; `demo.tsx` 93; `index.css` 203; `index.tsx` 562.
- Export (`index.tsx`): `MessageActionKey`ᵀ, `FeedbackKind`ᵀ, `MessageActionsProps`ᵀ, `MessageText`, `MessageActions` (index.tsx:18–19,21,96,150).
- Export phụ (không phải API entry): `MessageActionsDemo` (demo.tsx:14), `default → MessageActionsDemo` (demo.tsx:93).
- Props chính (MessageActions, index.tsx:150): `text?`, `actions?`, `versions?`, `version?`, `defaultVersion?`, `onVersionChange?`, `onCopy?`, `onRegenerate?`, `regenerating?`, `onFeedback?`, `reasons?`, `onSpeak?`, `speaking?`, `speakDuration?`, `quiet?`, `label?`, `className?` (index.tsx:23,25,27,29,31,33,35,37,39,41,43,45,47,49,51,53–54).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-mac__swap-item` (index.tsx:81), `ui-mac-text__inner` (index.tsx:108); Tailwind: `[--ui-mac-card:var(--aui-surface,_#ffffff)]` (index.css:3), `[--ui-mac-strong:var(--aui-ink,_#000000)]` (index.css:4); biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-mac-in` (index.css:47,75,193); `prefers-reduced-motion`: có nhánh (index.tsx:60; index.css:163).
- A11y: `aria-hidden`, `focus`, `aria-label`, `aria-pressed`, `aria-expanded`, `aria-controls`, `inert`, `role`, `disabled`, `aria-labelledby`, `onKeyDown`, `aria-disabled`, `aria-live` (index.tsx:81,270,317–320,369–370,376,477,506,543); giá trị role: `group` (index.tsx:370); phím: `Escape`, `Enter` (index.tsx:457,532); HTML: `button`, `input` (index.tsx:313,524).
- **Bằng chứng:** Nhánh copy gọi clipboard.writeText(text) nếu có text và nuốt lỗi promise; không dùng nó làm bằng chứng thao tác thành công ([`index.tsx:212`](../../../herdview/vendor/tavrix/code/components/message-actions/index.tsx#L212)).
- **Fit (§2):** Đọc / Lấy bằng chứng — lấy action copy cho đoạn đã lọc; bỏ regenerate/feedback trên báo cáo bất biến.

### `metering-chart` — Metering Chart

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/metering-chart/`](../../../herdview/vendor/tavrix/code/components/metering-chart/)): `demo.css` 8; `demo.tsx` 126; `index.css` 74; `index.tsx` 333.
- Export (`index.tsx`): `MeteringPart`ᵀ, `MeteringDay`ᵀ, `MeteringTotal`ᵀ, `MeteringChartProps`ᵀ, `MeteringChart` (index.tsx:13–14,22,24,142).
- Export phụ (không phải API entry): `default → MeteringChartDemo` (demo.tsx:89).
- Props chính (MeteringChart, index.tsx:142): `title?`, `data?`, `totals?`, `period?`, `live?`, `badge?`, `format?`, `axisFormat?`, `colors?`, `accent?`, `height?`, `emptyText?`, `breakdownLimit?`, `otherLabel?`, `className?` (index.tsx:26,28,30,32,34,36,38,40,42,44,46,48,50,52–53).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-mtrc__head` (index.tsx:207), `ui-mtrc__heading` (index.tsx:208); Tailwind: —; biến: `--aui-surface` (index.css:2), `--aui-radius-sm` (index.css:7).
- Motion: JS `requestAnimationFrame` (index.tsx:115) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-mtrc-rise` (index.css:8,22,47); `prefers-reduced-motion`: có nhánh (index.tsx:90; index.css:67).
- A11y: `aria-label`, `aria-hidden`, `role`, `tabIndex`, `onKeyDown`, `onBlur`, `aria-live` (index.tsx:205,213,246–247,252–253,284); giá trị role: `group`, `status` (index.tsx:246,283); phím: `ArrowRight`, `ArrowLeft`, `Home`, `End`, `Escape` (index.tsx:187–191).
- **Bằng chứng:** Formatter money mặc định làm tròn trước khi ghép ký hiệu đô la ([`index.tsx:65`](../../../herdview/vendor/tavrix/code/components/metering-chart/index.tsx#L65)).
- **Fit (§2):** Học — vẽ usage có data và period thật; thay formatter tiền bằng đơn vị phù hợp, không nạp chart trên shell lạnh.

### `model-picker` — Model Picker

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/model-picker/`](../../../herdview/vendor/tavrix/code/components/model-picker/)): `demo.css` 89; `demo.tsx` 94; `index.css` 5; `index.tsx` 567.
- Export (`index.tsx`): `PickerModel`ᵀ, `PickerEffort`ᵀ, `ModelPickerProps`ᵀ, `ModelPicker`, `default` (→ ModelPicker) (index.tsx:19,31,33,224,565).
- Export phụ (không phải API entry): `ModelPickerDemo` (demo.tsx:24), `default → ModelPickerDemo` (demo.tsx:94).
- Props chính (ModelPicker, index.tsx:224): `models?`, `value?`, `defaultValue?`, `onChange?`, `thinking?`, `defaultThinking?`, `onThinkingChange?`, `webSearch?`, `defaultWebSearch?`, `onWebSearchChange?`, `effort?`, `defaultEffort?`, `onEffortChange?`, `open?`, `defaultOpen?`, `onOpenChange?`, `align?`, `side?`, `className?` (index.tsx:34–52).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (chỉ chú thích); style trong TSX (index.tsx:444); class: `ui-mdpc__swap` (index.tsx:135), `ui-mdpc__swap-item` (index.tsx:136); Tailwind: —; biến: `--aui-ink` (index.tsx:567).
- Motion: JS `requestAnimationFrame` (index.tsx:112) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-mdpc-swap-in` (index.tsx:567); `prefers-reduced-motion`: có nhánh (index.tsx:68,567).
- A11y: `aria-hidden`, `role`, `aria-selected`, `aria-label`, `focus`, `onKeyDown`, `onBlur`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `inert`, `tabIndex`, `aria-activedescendant`, `aria-checked`, `aria-labelledby`, `onFocus`, `aria-live` (index.tsx:136,184–186,277,441–442,449–451,470,483–484,504,517,546,558); giá trị role: `option`, `dialog`, `listbox`, `switch`, `radiogroup`, `radio` (index.tsx:184,468,481,504,516,526); phím: `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `ArrowRight`, `ArrowLeft`, `Escape` (index.tsx:357,372–374,381–382,390); HTML: `button`, `kbd` (index.tsx:445,557).
- **Bằng chứng:** Chữ ký tách giá trị model, thinking, webSearch, effort và các onChange tương ứng ([`index.tsx:224–246`](../../../herdview/vendor/tavrix/code/components/model-picker/index.tsx#L224-L246)).
- **Fit (§2):** Giao — chọn model/effort chỉ khi hợp đồng cha cho phép; truyền danh sách khả dụng và bỏ mặc định minh hoạ.

### `model-router` — Model Router

**components · pro · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/model-router/`](../../../herdview/vendor/tavrix/code/components/model-router/)): `demo.css` 7; `demo.tsx` 80; `index.css` 0; `index.tsx` 808.
- Export (`index.tsx`): `RouterModel`ᵀ, `RouterStrategy`ᵀ, `RouterPolicy`ᵀ, `ModelRouterProps`ᵀ, `ModelRouter`, `default` (→ ModelRouter) (index.tsx:17,27,33,38,533,808).
- Export phụ (không phải API entry): `default → ModelRouterDemo` (demo.tsx:68).
- Props chính (ModelRouter, index.tsx:533): `models!`, `strategies!`, `live!`, `version?`, `environment?`, `onDeploy?`, `onChange?`, `title?`, `className?` (index.tsx:39–47).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-mrc__spinner` (index.tsx:160), `ui-mrc__roll` (index.tsx:201); Tailwind: —; biến: `--aui-red` (index.tsx:51), `--aui-amber` (index.tsx:52).
- Motion: JS `requestAnimationFrame` (index.tsx:317) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-mrc-roll-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:81; index.css:1).
- A11y: `aria-hidden`, `focus`, `aria-label`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `disabled`, `onKeyDown`, `role`, `aria-checked`, `tabIndex`, `aria-live`, `aria-disabled` (index.tsx:114,427,451–455,460,479,506–507,765,797); giá trị role: `menu`, `menuitemradio`, `radiogroup`, `radio`, `switch` (index.tsx:479,505,624,634,710); phím: `ArrowDown`, `ArrowUp`, `Escape`, `Home`, `End`, `Tab`, `ArrowRight`, `ArrowLeft` (index.tsx:461,483,489,492,587); HTML: `button`, `table` (index.tsx:447,655).
- **Bằng chứng:** Luồng deploy có promise chờ timeout 900 ms hoặc 0 theo reduced motion; hết timer không chứng minh registry/probe ([`index.tsx:577`](../../../herdview/vendor/tavrix/code/components/model-router/index.tsx#L577)).
- **Fit (§2):** Không dùng cho Phát hành — Deploy policy model có ngữ nghĩa khác deploy gói Herdgate hay gia hạn cửa sổ.

### `model-usage` — Model Usage

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/model-usage/`](../../../herdview/vendor/tavrix/code/components/model-usage/)): `index.css` 105; `index.tsx` 427.
- Export (`index.tsx`): `UsageMetric`ᵀ, `UsageValues`ᵀ, `UsageModel`ᵀ, `UsageCompany`ᵀ, `UsageKind`ᵀ, `ModelUsageProps`ᵀ, `ModelUsage` (index.tsx:14–16,24,36,38,161).
- Props chính (ModelUsage, index.tsx:161): `companies?`, `previous?`, `since?`, `metrics?`, `defaultMetric?`, `title?`, `kinds?`, `format?`, `axisMax?`, `className?` (index.tsx:40,42,44,46,48,50,52,54,56–57).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-muc__head` (index.tsx:271), `ui-muc__sum` (index.tsx:272); Tailwind: —; biến: `--aui-red` (index.tsx:61), `--aui-amber` (index.tsx:62).
- Motion: JS `requestAnimationFrame` (index.tsx:152) + CSS/SVG `transition:`, `animation-delay:`, `@keyframes ui-muc-roll-in` (index.css:15,31,92); `prefers-reduced-motion`: có nhánh (index.tsx:142; index.css:102).
- A11y: `aria-hidden`, `focus`, `aria-label`, `onKeyDown`, `role`, `aria-pressed`, `tabIndex`, `onFocus`, `onBlur` (index.tsx:80,222,268–269,284,291–292,330–331); giá trị role: `group`, `tooltip` (index.tsx:284,350); phím: `ArrowRight`, `ArrowLeft`, `Home`, `End`, `Escape` (index.tsx:232,235,238,241,244); HTML: `button` (index.tsx:286).
- **Bằng chứng:** Nhánh matchMedia reduce rút ngắn đường nội suy; đường thường tính tiến độ từ thời gian trước mỗi frame ([`index.tsx:142–151`](../../../herdview/vendor/tavrix/code/components/model-usage/index.tsx#L142-L151)).
- **Fit (§2):** Học — breakdown theo model khi có nguồn usage, không lấy dữ liệu mẫu cho host không báo phí.

### `number-input` — Number Input

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/number-input/`](../../../herdview/vendor/tavrix/code/components/number-input/)): `demo.css` 31; `demo.tsx` 48; `index.css` 190; `index.tsx` 391.
- Export (`index.tsx`): `NumberInputProps`ᵀ, `NumberInput` (index.tsx:15,55).
- Export phụ (không phải API entry): `default → NumberInputDemo` (demo.tsx:11).
- Props chính (NumberInput, index.tsx:55): `value?`, `defaultValue?`, `onValueChange?`, `min?`, `max?`, `step?`, `largeStep?`, `unit?`, `prefix?`, `locale?`, `formatOptions?`, `label?`, `hint?`, `error?`, `optional?`, `size?`, `inputClassName?`, `className?`, `id?`, `name?`, `form?`, `disabled?`, `readOnly?`, `placeholder?`, `onKeyDown?`, `onBlur?`, `ref?`, `aria-describedby?` (index.tsx:20,22,24,26,28,30,32,34,36,38,40,42,44,46,48,50,52,72,74–83); còn kế thừa `ComponentPropsWithRef<"input">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-nmic__step` (index.tsx:214), `ui-nmic__head` (index.tsx:250); Tailwind: —; biến: `--aui-ink` (index.css:5), `--aui-muted` (index.css:7).
- Motion: JS `Web Animations API` (index.tsx:367) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-nmic-message` (index.css:65,157,161); `prefers-reduced-motion`: có nhánh (index.tsx:366; index.css:165).
- A11y: `tabIndex`, `aria-label`, `aria-controls`, `aria-disabled`, `disabled`, `htmlFor`, `focus`, `role`, `readOnly`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-valuetext`, `aria-invalid`, `aria-describedby`, `onBlur`, `onKeyDown`, `aria-live`, `aria-hidden` (index.tsx:216–220,251,263,279,286,289–294,298,302,332,379); giá trị role: `spinbutton` (index.tsx:279); phím: `Escape`, `Enter` (index.tsx:318–319); HTML: `button`, `label`, `input` (index.tsx:212,251,267).
- **Bằng chứng:** Giá trị đi qua clamp(min/max); kích thước không thuộc SIZES dùng md ([`index.tsx:116–120`](../../../herdview/vendor/tavrix/code/components/number-input/index.tsx#L116-L120)).
- **Fit (§2):** Đọc / Shell — trường cỡ chữ hoặc giới hạn dòng trong Settings, đưa min/max theo loại màn; không tự thay frame.

### `parallel-attempts` — Parallel Attempts

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/parallel-attempts/`](../../../herdview/vendor/tavrix/code/components/parallel-attempts/)): `demo.css` 4; `demo.tsx` 172; `index.css` 0; `index.tsx` 243.
- Export (`index.tsx`): `AttemptStatus`ᵀ, `Attempt`ᵀ, `ParallelAttemptsProps`ᵀ, `ParallelAttempts`, `default` (→ ParallelAttempts) (index.tsx:9,11,28,103,243).
- Export phụ (không phải API entry): `default → ParallelAttemptsDemo` (demo.tsx:147).
- Props chính (ParallelAttempts, index.tsx:103): `attempts!`, `task?`, `picked?`, `onPick?`, `formatCost?`, `title?`, `className?` (index.tsx:29–30,32–36).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-pac__bar` (index.tsx:133), `ui-pac__mark` (index.tsx:134); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-pac-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `role`, `aria-labelledby`, `aria-checked`, `aria-label` (index.tsx:81,147,224,228); giá trị role: `radiogroup`, `radio` (index.tsx:147,223); HTML: `button` (index.tsx:221).
- **Bằng chứng:** Nhãn ẩn dùng data-hide khi attempt done và đã picked hoặc complete, không kiểm hash ở điều kiện này ([`index.tsx:216`](../../../herdview/vendor/tavrix/code/components/parallel-attempts/index.tsx#L216)).
- **Fit (§2):** Duyệt/gộp — so candidate của nhiều lần thử khi mỗi attempt có SHA/hash; picked không phải accept.

### `permission-request` — Permission Request

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/permission-request/`](../../../herdview/vendor/tavrix/code/components/permission-request/)): `demo.css` 5; `demo.tsx` 44; `index.css` 99; `index.tsx` 214.
- Export (`index.tsx`): `PermissionScope`ᵀ, `PermissionRisk`ᵀ, `PermissionDecision`ᵀ, `PreviewRow`ᵀ, `PermissionRequestProps`ᵀ, `PermissionRequest` (index.tsx:8–11,13,65).
- Export phụ (không phải API entry): `PermissionRequestDemo` (demo.tsx:10), `default → PermissionRequestDemo` (demo.tsx:44).
- Props chính (PermissionRequest, index.tsx:65): `agent?`, `action?`, `target?`, `toolIcon?`, `risk?`, `reason?`, `preview?`, `previewTitle?`, `previewLimit?`, `scopes?`, `scope?`, `defaultScope?`, `onScopeChange?`, `duration?`, `decision?`, `defaultDecision?`, `onDecisionChange?`, `now?`, `className?` (index.tsx:14–32).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-prc__card` (index.tsx:151), `ui-prc__result` (index.tsx:152); Tailwind: —; biến: `--aui-ink` (index.css:1), `--aui-radius-lg` (index.css:8).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-prc-in` (index.css:10,38,70); `prefers-reduced-motion`: có nhánh (index.css:92).
- A11y: `aria-hidden`, `role`, `onKeyDown`, `aria-labelledby`, `aria-describedby`, `aria-label`, `aria-checked`, `tabIndex` (index.tsx:40,152,167–168,199,201); giá trị role: `status`, `dialog`, `radiogroup`, `radio` (index.tsx:152,168,199,201); phím: `Enter`, `Escape`, `ArrowLeft`, `ArrowRight` (index.tsx:129–131); HTML: `button`, `kbd` (index.tsx:158,207).
- **Bằng chứng:** Loại scope always khi risk là destructive; nếu scope hiện tại không hợp lệ, hiển thị lựa chọn đầu hoặc once ([`index.tsx:94–97`](../../../herdview/vendor/tavrix/code/components/permission-request/index.tsx#L94-L97)).
- **Fit (§2):** Kết nối / Hành động — tham khảo thẻ xin act có đích, preview và thời hạn; chỉ host cấp quyền, không tái dùng quyết định local.

### `petri-net` — Petri Net

**components · pro · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/petri-net/`](../../../herdview/vendor/tavrix/code/components/petri-net/)): `demo.css` 33; `demo.tsx` 38; `index.css` 5; `index.tsx` 529.
- Export (`index.tsx`): `PetriPlace`ᵀ, `PetriAgent`ᵀ, `PetriPerson`ᵀ, `PetriTransition`ᵀ, `PetriProps`ᵀ, `PetriNet`, `default` (→ PetriNet) (index.tsx:16,24–26,36,202,527).
- Export phụ (không phải API entry): `PetriNetDemo` (demo.tsx:30), `default → PetriNetDemo` (demo.tsx:38).
- Props chính (PetriNet, index.tsx:202): `name?`, `places?`, `transitions?`, `run?`, `loop?`, `pace?`, `onFire?`, `className?` (index.tsx:37–39,41–42,44–46).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (chỉ chú thích); style trong TSX (index.tsx:385); class: `ui-pnc__mark` (index.tsx:70), `ui-pnc__face` (index.tsx:80); Tailwind: —; biến: `--aui-surface` (index.tsx:529).
- Motion: JS `Web Animations API` (index.tsx:155) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-pnc-pixel` (index.tsx:529); `prefers-reduced-motion`: có nhánh (index.tsx:184,529).
- A11y: `aria-hidden`, `alt`, `keydown`, `aria-label`, `role`, `aria-expanded`, `aria-controls`, `onKeyDown`, `aria-live` (index.tsx:70,81,359,384,406,450–451,453,518); giá trị role: `group`, `dialog` (index.tsx:406,473); phím: `Escape` (index.tsx:357); HTML: `button` (index.tsx:397).
- **Bằng chứng:** PetriNet mặc định loop=true, pace=650 ngay trong chữ ký ([`index.tsx:202`](../../../herdview/vendor/tavrix/code/components/petri-net/index.tsx#L202)).
- **Fit (§2):** Không dùng — mạng token tự chuyển trạng thái khác vòng đời verify/release; không coi simulation là thực thi.

### `plan-vs-actual` — Plan vs Actual

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/plan-vs-actual/`](../../../herdview/vendor/tavrix/code/components/plan-vs-actual/)): `demo.css` 7; `demo.tsx` 69; `index.css` 0; `index.tsx` 567.
- Export (`index.tsx`): `PlanStep`ᵀ, `PlanVsActualProps`ᵀ, `PlanVsActual`, `default` (→ PlanVsActual) (index.tsx:16,30,365,567).
- Export phụ (không phải API entry): `default → PlanVsActualDemo` (demo.tsx:34).
- Props chính (PlanVsActual, index.tsx:365): `steps!`, `now?`, `task?`, `formatTime?`, `formatCost?`, `title?`, `className?` (index.tsx:31,33–38).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-pvac__spin` (index.tsx:149), `ui-pvac__row` (index.tsx:274); Tailwind: —; biến: `--aui-ink` (index.css:1).
- Motion: JS `requestAnimationFrame` (index.tsx:205) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-pvac-fade` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:182; index.css:1).
- A11y: `aria-hidden`, `role`, `tabIndex`, `onFocus`, `onBlur`, `aria-label`, `aria-labelledby` (index.tsx:131,275–276,282–284,479); giá trị role: `listitem`, `list` (index.tsx:275,478).
- **Bằng chứng:** UI ẩn delta nhỏ khi Math.abs(delta) < OVER bằng data-hidden ([`index.tsx:513`](../../../herdview/vendor/tavrix/code/components/plan-vs-actual/index.tsx#L513)).
- **Fit (§2):** Phát hành / Học — đối chiếu kế hoạch với lần chạy thật khi có cả hai mốc; thiếu mốc thì hiện chưa biết.

### `profile-menu` — Profile Menu

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/profile-menu/`](../../../herdview/vendor/tavrix/code/components/profile-menu/)): `demo.tsx` 14; `index.css` 231; `index.tsx` 242.
- Export (`index.tsx`): `ProfileMenuItem`ᵀ, `ProfileSetup`ᵀ, `ProfileMenuProps`ᵀ, `ProfileMenu`, `SettingsIcon`, `LanguageIcon`, `DocsIcon`, `AppsIcon`, `LogoutIcon` (index.tsx:11,20,29,44,173,180,186,193,202).
- Export phụ (không phải API entry): `default → ProfileMenuDemo` (demo.tsx:6).
- Props chính (ProfileMenu, index.tsx:44): `name!`, `email!`, `avatar?`, `items?`, `setup?`, `className?` (index.tsx:30–31,33–34,36–37).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-pmc__card` (index.tsx:88), `ui-pmc__user` (index.tsx:89); Tailwind: `[--ui-pmc-card:var(--aui-overlay,_#ffffff)]` (index.css:3), `[--ui-pmc-strong:var(--aui-ink,_#000000)]` (index.css:4); biến: `--aui-overlay` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `transition:` (index.css:91); `prefers-reduced-motion`: có nhánh (index.css:204).
- A11y: `focus`, `role`, `aria-label`, `onKeyDown`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-hidden` (index.tsx:82,105,147–149,168); giá trị role: `menu`, `menuitem`, `progressbar` (index.tsx:105,107,145); phím: `ArrowDown`, `ArrowUp`, `Home`, `End` (index.tsx:75–78); HTML: `button` (index.tsx:107).
- **Bằng chứng:** ArrowDown quay vòng bằng modulo số button, tách khỏi chọn một mục ([`index.tsx:72–80`](../../../herdview/vendor/tavrix/code/components/profile-menu/index.tsx#L72-L80)).
- **Fit (§2):** Kết nối / Shell — khung HostMenu có menuitem và bước thiết lập; thay email bằng thông tin đích phù hợp hoặc bọc lại.

### `project-card` — Project Card

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/project-card/`](../../../herdview/vendor/tavrix/code/components/project-card/)): `demo.css` 39; `demo.tsx` 55; `index.css` 2; `index.tsx` 457.
- Export (`index.tsx`): `ProjectCard`, `default` (→ ProjectCard) (index.tsx:456–457).
- Export phụ (không phải API entry): `ProjectCardDemo` (demo.tsx:54), `default → ProjectCardDemo` (demo.tsx:55).
- Props chính (ProjectCard, index.tsx:111): `title~`, `tasks~`, `onTasksChange~`, `statuses?`, `status~`, `onStatusChange~`, `due~`, `members?`, `action~`, `hint~`, `trigger?`, `open~`, `defaultOpen?`, `onOpenChange~`, `className~` (index.tsx:112–126).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-pcc__ring` (index.tsx:98), `ui-pcc__disc` (index.tsx:99); Tailwind: —; biến: `--aui-ink` (index.css:2).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-pcc-in` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `aria-hidden`, `alt`, `focus`, `onKeyDown`, `aria-expanded`, `aria-controls`, `aria-label`, `tabIndex`, `aria-pressed`, `onFocus`, `onBlur`, `inert`, `role`, `aria-checked`, `aria-live` (index.tsx:44,108,173,219,230–232,292,325,330–331,354,367,376,435); giá trị role: `radiogroup`, `radio`, `checkbox` (index.tsx:367,375,403); phím: `Escape` (index.tsx:171); HTML: `button` (index.tsx:227).
- **Bằng chứng:** API tách onTasksChange, onStatusChange và onOpenChange; mở thẻ không đồng nghĩa cập nhật công việc ([`index.tsx:111–129`](../../../herdview/vendor/tavrix/code/components/project-card/index.tsx#L111-L129)).
- **Fit (§2):** Giao — thẻ brief có tasks, due và thành viên; không cho cập nhật status khi chưa có handler/cha hợp lệ.

### `prompt-library` — Prompt Library

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/prompt-library/`](../../../herdview/vendor/tavrix/code/components/prompt-library/)): `demo.css` 39; `demo.tsx` 134; `index.css` 2; `index.tsx` 508.
- Export (`index.tsx`): `PromptLibrary`, `default` (→ PromptLibrary) (index.tsx:507–508).
- Export phụ (không phải API entry): `PromptLibraryDemo` (demo.tsx:133), `default → PromptLibraryDemo` (demo.tsx:134).
- Props chính (PromptLibrary, index.tsx:247): `templates~`, `value~`, `defaultValue~`, `onSelect~`, `onUse~`, `onCopy~`, `title?`, `useLabel?`, `className~` (index.tsx:248–256).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-plic__swap` (index.tsx:68), `ui-plic__swap-item` (index.tsx:73); Tailwind: —; biến: `--aui-surface` (index.css:2).
- Motion: JS `requestAnimationFrame` (index.tsx:48) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-plic-in` (index.css:2); `prefers-reduced-motion`: có nhánh (index.tsx:33; index.css:2).
- A11y: `aria-hidden`, `inert`, `aria-label`, `onFocus`, `onBlur`, `onKeyDown`, `aria-labelledby`, `role`, `aria-selected`, `tabIndex`, `focus`, `aria-controls`, `focusable`, `disabled`, `aria-disabled`, `aria-live` (index.tsx:73,133,184,188–190,207–208,235–236,320,409,442,471,488,502); giá trị role: `region`, `option`, `group`, `listbox`, `status` (index.tsx:208,234,381,426,502); phím: `Enter`, `ArrowDown`, `ArrowUp`, `Home`, `End`, `Escape` (index.tsx:191,315–318,416); HTML: `input`, `label`, `button` (index.tsx:178,400,466).
- **Bằng chứng:** Ước lượng lấy độ dài chuỗi chia 4 làm tròn và có sàn 1 ([`index.tsx:26`](../../../herdview/vendor/tavrix/code/components/prompt-library/index.tsx#L26)).
- **Fit (§2):** Giao — chọn mẫu brief rồi vào nháp, onUse không spawn; đừng coi số token ước lượng là phép đo.

### `reasoning-summary` — Reasoning Summary

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/reasoning-summary/`](../../../herdview/vendor/tavrix/code/components/reasoning-summary/)): `demo.css` 2; `demo.tsx` 176; `index.css` 2; `index.tsx` 541.
- Export (`index.tsx`): `ReasoningSummary`, `default` (→ ReasoningSummary) (index.tsx:540–541).
- Export phụ (không phải API entry): `ReasoningSummaryDemo` (demo.tsx:175), `default → ReasoningSummaryDemo` (demo.tsx:176).
- Props chính (ReasoningSummary, index.tsx:110): `steps~`, `models?`, `sources?`, `sourceCount~`, `running?`, `estimate~`, `kinds~`, `defaultOpen?`, `agent~`, `className~` (index.tsx:111–120).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-rsc__mark` (index.tsx:103), `ui-rsc__block` (index.tsx:199); Tailwind: —; biến: `--aui-red` (index.tsx:26), `--aui-amber` (index.tsx:31).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-rsc-pixel` (index.css:2); `prefers-reduced-motion`: có nhánh (index.tsx:71; index.css:2).
- A11y: `aria-hidden`, `focus`, `aria-label`, `onKeyDown`, `role`, `tabIndex`, `aria-pressed`, `onFocus`, `onBlur`, `aria-expanded`, `aria-controls`, `disabled`, `aria-live` (index.tsx:20,174,193–194,219,258–259,264–265,305–306,354,479); giá trị role: `img` (index.tsx:219); phím: `Home`, `End`, `ArrowDown`, `ArrowUp`, `Escape` (index.tsx:170–172,195); HTML: `button`, `ol`, `a` (index.tsx:255,399,458).
- **Bằng chứng:** Component nhận steps, sources/sourceCount và running riêng, cho phép có tổng số mà không có toàn bộ nguồn ([`index.tsx:110–126`](../../../herdview/vendor/tavrix/code/components/reasoning-summary/index.tsx#L110-L126)).
- **Fit (§2):** Lấy bằng chứng — chỉ hiển thị bước công khai của runner cùng nguồn; không tìm cách phơi suy nghĩ riêng hay log thô.

### `repo-map` — Repo Map

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/repo-map/`](../../../herdview/vendor/tavrix/code/components/repo-map/)): `demo.css` 2; `demo.tsx` 108; `index.css` 2; `index.tsx` 482.
- Export (`index.tsx`): `RepoMap`, `default` (→ RepoMap) (index.tsx:481–482).
- Export phụ (không phải API entry): `RepoMapDemo` (demo.tsx:107), `default → RepoMapDemo` (demo.tsx:108).
- Props chính (RepoMap, index.tsx:98): `files~`, `agents~`, `title?`, `branch~`, `depth?`, `className~` (index.tsx:98).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-rpmc__mark` (index.tsx:93), `ui-rpmc__bar` (index.tsx:222); Tailwind: —; biến: `--aui-surface` (index.css:2), `--ui-rpmc-blue` (index.tsx:18).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-rpmc-fill` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `aria-hidden`, `focus`, `aria-labelledby`, `role`, `aria-label`, `aria-pressed`, `tabIndex`, `onFocus`, `onBlur`, `onKeyDown`, `aria-live` (index.tsx:68,194,219,253–254,262,327,341,344–345,476); giá trị role: `group`, `img`, `tooltip` (index.tsx:253,326,407); phím: `ArrowRight`, `ArrowDown`, `ArrowLeft`, `ArrowUp`, `Home`, `End`, `Escape` (index.tsx:196–200); HTML: `button` (index.tsx:257).
- **Bằng chứng:** Mức depth mặc định 2 và branch là prop riêng bên cạnh files/agents ([`index.tsx:98`](../../../herdview/vendor/tavrix/code/components/repo-map/index.tsx#L98)).
- **Fit (§2):** Đọc / Duyệt/gộp — bản đồ path theo repo/nhánh trong worktree đã chọn; chỉ đọc metadata Files khi có quyền thích hợp.

### `review-center` — Review Center

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/review-center/`](../../../herdview/vendor/tavrix/code/components/review-center/)): `demo.tsx` 181; `index.css` 3; `index.tsx` 718.
- Export (`index.tsx`): `ReviewFlag`ᵀ, `ReviewText`ᵀ, `ReviewFile`ᵀ, `ReviewStep`ᵀ, `ReviewSource`ᵀ, `ReviewItem`ᵀ, `ReviewResult`ᵀ, `ReviewFilter`ᵀ, `ReviewCenterHandle`ᵀ, `ReviewCenterProps`ᵀ, `ReviewCenter`, `default` (→ ReviewCenter) (index.tsx:18–23,42,48–49,63,430,718).
- Export phụ (không phải API entry): `ReviewCenterDemo` (demo.tsx:177), `default → ReviewCenterDemo` (demo.tsx:181).
- Props chính (ReviewCenter, index.tsx:430): `items?`, `reviewed?`, `total?`, `sla?`, `now?`, `lowConfidence?`, `reasons?`, `order?`, `filter?`, `defaultFilter?`, `onFilterChange?`, `onDecide?`, `onUndo?`, `onSkip?`, `title?`, `className?` (index.tsx:64–79).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-rvcc__flag` (index.tsx:162), `ui-rvcc__hunk` (index.tsx:188); Tailwind: —; biến: `--aui-ink` (index.css:2).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-rvcc-row-in` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `tabIndex`, `aria-describedby`, `aria-label`, `onFocus`, `onBlur`, `aria-hidden`, `aria-current`, `disabled`, `aria-keyshortcuts`, `focus`, `keydown`, `onKeyDown`, `role`, `aria-pressed`, `focusable`, `aria-live`, `aria-atomic` (index.tsx:164–168,208,240,418–419,520,588,603,630,632,644,713); giá trị role: `group`, `tooltip` (index.tsx:630,677); phím: `Escape`, `Enter` (index.tsx:570–571); HTML: `button`, `input`, `textarea`, `ol` (index.tsx:235,308,326,355).
- **Bằng chứng:** ReviewCenter dùng forwardRef và nhận onDecide, onUndo, onSkip riêng với filter/order ([`index.tsx:430–455`](../../../herdview/vendor/tavrix/code/components/review-center/index.tsx#L430-L455)).
- **Fit (§2):** Duyệt/gộp — hàng chờ review với skip khác decide; wrapper phải chặn cho tới khi đúng request, HEAD, hash và cha.

### `root-cause-tree` — Root Cause Tree

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/root-cause-tree/`](../../../herdview/vendor/tavrix/code/components/root-cause-tree/)): `demo.tsx` 30; `index.css` 118; `index.tsx` 109.
- Export (`index.tsx`): `CauseStatus`ᵀ, `Cause`ᵀ, `RootCauseTreeProps`ᵀ, `DEFAULT_FAILURE`, `RootCauseTree` (index.tsx:7–8,20,28,44).
- Export phụ (không phải API entry): `RootCauseTreeDemo` (demo.tsx:15).
- Props chính (RootCauseTree, index.tsx:44): `failure?`, `onAction?`, `formatTime?`, `title?`, `className?` (index.tsx:21–25).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-rctc__head` (index.tsx:87), `ui-rctc__mark` (index.tsx:87); Tailwind: —; biến: `--aui-ink` (index.css:2), `--aui-radius-sm` (index.css:11).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-rctc-draw` (index.css:11,18,95); `prefers-reduced-motion`: có nhánh (index.css:112).
- A11y: `focus`, `aria-label`, `aria-hidden`, `role`, `onKeyDown`, `aria-level`, `aria-setsize`, `aria-posinset`, `aria-selected`, `tabIndex`, `onFocus`, `aria-live` (index.tsx:82,86–88,101,107); giá trị role: `tree`, `treeitem` (index.tsx:88,101); phím: `ArrowDown`, `ArrowRight`, `ArrowUp`, `ArrowLeft`, `Home`, `End`, `Escape`, `Enter` (index.tsx:90–93,101); HTML: `button` (index.tsx:107).
- **Bằng chứng:** Đường nguyên nhân lấy từ lá có status confirmed và không còn children ([`index.tsx:69–74`](../../../herdview/vendor/tavrix/code/components/root-cause-tree/index.tsx#L69-L74)).
- **Fit (§2):** Vận hành / Lấy bằng chứng — cây chẩn đoán khi có failure thực; không dùng DEFAULT_FAILURE lúc probe chưa trả.

### `run-transit` — Run Transit

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/run-transit/`](../../../herdview/vendor/tavrix/code/components/run-transit/)): `demo.tsx` 39; `index.css` 2; `index.tsx` 143.
- Export (`index.tsx`): `TransitPlace`ᵀ, `TransitAgent`ᵀ, `TransitStatus`ᵀ, `RunTransitProps`ᵀ, `RunTransit`, `default` (→ RunTransit) (index.tsx:7–9,11,79,143).
- Export phụ (không phải API entry): `RunTransitDemo` (demo.tsx:11), `default → RunTransitDemo` (demo.tsx:39).
- Props chính (RunTransit, index.tsx:79): `from!`, `to!`, `progress?`, `eta?`, `took?`, `status?`, `agent?`, `title?`, `icon?`, `actionLabel?`, `onAction?`, `className?` (index.tsx:12–13,15,17,19–22,24–27).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-rtrc__mark` (index.tsx:47), `ui-rtrc__head` (index.tsx:108); Tailwind: —; biến: `--aui-ink` (index.css:2).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-rtrc-sweep` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `aria-hidden`, `role`, `aria-label`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow` (index.tsx:47,133); giá trị role: `progressbar` (index.tsx:133); HTML: `button` (index.tsx:112).
- **Bằng chứng:** clamp01 rơi về 0 cho giá trị không hữu hạn, nên caller phải phân biệt chưa biết trước khi render ([`index.tsx:53`](../../../herdview/vendor/tavrix/code/components/run-transit/index.tsx#L53)).
- **Fit (§2):** Giao — sơ đồ from/to để phân biệt giao tin với nhận report; không hiển thị progress khi chưa đo được.

### `run-window` — Run Window

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/run-window/`](../../../herdview/vendor/tavrix/code/components/run-window/)): `demo.css` 3; `demo.tsx` 38; `index.css` 2; `index.tsx` 268.
- Export (`index.tsx`): `RunAgent`ᵀ, `RunWindowProps`ᵀ, `RunWindow`, `default` (→ RunWindow) (index.tsx:7,9,88,268).
- Export phụ (không phải API entry): `RunWindowDemo` (demo.tsx:11), `default → RunWindowDemo` (demo.tsx:38).
- Props chính (RunWindow, index.tsx:88): `range!`, `start?`, `end?`, `now?`, `onChange?`, `step?`, `agent?`, `label?`, `title?`, `icon?`, `actionLabel?`, `onAction?`, `className?` (index.tsx:11,13–14,16,18,20,22,24,26,28,30,32–33).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-rwnc__mark` (index.tsx:67), `ui-rwnc__head` (index.tsx:186); Tailwind: —; biến: `--aui-ink` (index.css:2).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-rwnc-sweep` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `aria-hidden`, `role`, `tabIndex`, `aria-label`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext`, `onKeyDown` (index.tsx:67,210–216,218); giá trị role: `slider` (index.tsx:210); HTML: `button` (index.tsx:189).
- **Bằng chứng:** Nhãn giờ làm tròn phút rồi lấy modulo 1440 có xử lý số âm; bản thân nhãn không mang ngày hết hạn ([`index.tsx:42–45`](../../../herdview/vendor/tavrix/code/components/run-window/index.tsx#L42-L45)).
- **Fit (§2):** Vận hành — tham khảo nhãn cửa sổ thời gian chỉ đọc, không cho kéo giờ như API gia hạn HTTPS.

### `running-now` — Running Now

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/running-now/`](../../../herdview/vendor/tavrix/code/components/running-now/)): `demo.css` 12; `demo.tsx` 51; `index.css` 87; `index.tsx` 249.
- Export (`index.tsx`): `RunningState`ᵀ, `RunningTask`ᵀ, `RunningNowLabels`ᵀ, `RunningNowProps`ᵀ, `RunningNow` (index.tsx:13–14,24,41,85).
- Export phụ (không phải API entry): `default → RunningNowDemo` (demo.tsx:22).
- Props chính (RunningNow, index.tsx:85): `tasks?`, `onPause?`, `onResume?`, `onOpen?`, `onOpenAll?`, `defaultOpen?`, `open?`, `onOpenChange?`, `align?`, `labels?`, `className?` (index.tsx:43–47,49,51–52,54,56–57).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-rnc__trigger` (index.tsx:178), `ui-rnc__part` (index.tsx:186); Tailwind: —; biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-rnc-pulse` (index.css:34,38,69); `prefers-reduced-motion`: có nhánh (index.css:72).
- A11y: `focus`, `onBlur`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `aria-label`, `onKeyDown`, `aria-hidden`, `role`, `onFocus`, `aria-live` (index.tsx:134,171,179–182,184,186,194,216,242); giá trị role: `dialog`, `status` (index.tsx:194,242); phím: `ArrowDown`, `ArrowUp`, `Escape`, `Home`, `End` (index.tsx:142,145,152); HTML: `button` (index.tsx:175).
- **Bằng chứng:** Đếm riêng tasks có state running và paused chứ không dùng tổng length thay số đang chạy ([`index.tsx:123–124`](../../../herdview/vendor/tavrix/code/components/running-now/index.tsx#L123-L124)).
- **Fit (§2):** Vận hành / phone — tóm tắt việc đang chạy theo một host; cấp nút pause/resume chỉ khi có đích và scope.

### `scheduled-runs` — Scheduled Runs

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/scheduled-runs/`](../../../herdview/vendor/tavrix/code/components/scheduled-runs/)): `index.css` 87; `index.tsx` 393.
- Export (`index.tsx`): `ScheduledTask`ᵀ, `WeekSlot`ᵀ, `ScheduledPart`ᵀ, `ScheduledAgent`ᵀ, `ScheduledRunsProps`ᵀ, `planWeek`, `ScheduledRuns` (index.tsx:13,24–25,33,35,87,152).
- Props chính (ScheduledRuns, index.tsx:152): `tasks?`, `days?`, `sessions?`, `now?`, `limit?`, `minPiece?`, `agents?`, `defaultMode?`, `autoRun?`, `loop?`, `title?`, `note?`, `onScheduled?`, `onPlace?`, `onMove?`, `className?` (index.tsx:36,38,40,42,44,46–48,50,52–58).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-srn__heading` (index.tsx:293), `ui-srn__title` (index.tsx:294); Tailwind: —; biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:5).
- Motion: JS `setTimeout` (index.tsx:191) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-srn-in` (index.css:38,58,72); `prefers-reduced-motion`: có nhánh (index.css:74).
- A11y: `aria-label`, `aria-pressed`, `role`, `onKeyDown`, `aria-checked`, `tabIndex`, `aria-hidden`, `aria-live` (index.tsx:292,298,304,308,356,382,390); giá trị role: `radiogroup`, `radio`, `button`, `status` (index.tsx:304,308,356,390); phím: `ArrowLeft`, `ArrowRight`, `Escape`, `Enter` (index.tsx:305,331,356); HTML: `button` (index.tsx:298).
- **Bằng chứng:** planWeek tính độ lớn task tối thiểu 1, sinh slot theo days × sessions trước khi phân chỗ ([`index.tsx:99–103`](../../../herdview/vendor/tavrix/code/components/scheduled-runs/index.tsx#L99-L103)).
- **Fit (§2):** Phát hành — chỉ tham khảo lưới lịch khi có kế hoạch thật; không autoRun/loop và không coi đặt slot là đã release.

### `stat-card` — Stat Card

**components · pro · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/stat-card/`](../../../herdview/vendor/tavrix/code/components/stat-card/)): `demo.css` 11; `demo.tsx` 36; `index.css` 43; `index.tsx` 211.
- Export (`index.tsx`): `StatCardProps`ᵀ, `StatCard` (index.tsx:14,105).
- Export phụ (không phải API entry): `default → StatCardDemo` (demo.tsx:18).
- Props chính (StatCard, index.tsx:105): `label?`, `value?`, `format?`, `change?`, `changeFormat?`, `changeLabel?`, `lowerIsBetter?`, `icon?`, `chart?`, `layout?`, `footer?`, `loading?`, `href?`, `onClick?`, `hitProps?`, `action?`, `selected?`, `className?`, `style?` (index.tsx:16,18,20,22,24,26,28,30,32,34,36,38,40,42,44,46,48–50).
- Import ngoài React/relative: —; cạnh relative sang thư mục khác: `../trend-chart` (index.tsx:7).
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-statc__sr` (index.tsx:100), `ui-statc__body` (index.tsx:136); Tailwind: —; biến: `--aui-surface` (index.css:2), `--aui-radius-sm` (index.css:22).
- Motion: JS `requestAnimationFrame` (index.tsx:90) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-statc-sheen` (index.css:2,30,36); `prefers-reduced-motion`: có nhánh (index.tsx:65; index.css:39).
- A11y: `aria-hidden`, `aria-busy`, `aria-label` (index.tsx:99,200,204); HTML: `a`, `button` (index.tsx:204,206).
- **Bằng chứng:** data-link bật khi có href hoặc onClick; data-dim chỉ bật khi selected đúng bằng false ([`index.tsx:198–199`](../../../herdview/vendor/tavrix/code/components/stat-card/index.tsx#L198-L199)).
- **Fit (§2):** Học / Vận hành — card cho số host đã xác nhận so với online; cung cấp label/format/lowerIsBetter và loading.

### `tips-panel` — Tips Panel

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/tips-panel/`](../../../herdview/vendor/tavrix/code/components/tips-panel/)): `demo.css` 5; `demo.tsx` 32; `index.css` 231; `index.tsx` 129.
- Export (`index.tsx`): `Tip`ᵀ, `TipsPanelProps`ᵀ, `TipsPanel`, `Kbd` (index.tsx:11,25,34,108).
- Export phụ (không phải API entry): `default → TipsPanelDemo` (demo.tsx:20).
- Props chính (TipsPanel, index.tsx:34): `title?`, `tips!`, `onClose?`, `closeLabel?`, `className?` (index.tsx:26–27,29–31).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tpc__head` (index.tsx:49), `ui-tpc__title` (index.tsx:50); Tailwind: `[--ui-tpc-card:var(--aui-surface,_#ffffff)]` (index.css:3), `[--ui-tpc-strong:var(--aui-ink,_#000000)]` (index.css:4); biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-tpc-in` (index.css:97–98,221); `prefers-reduced-motion`: có nhánh (index.css:194).
- A11y: `aria-label`, `aria-live`, `role`, `aria-hidden` (index.tsx:48,53,71,111); giá trị role: `status` (index.tsx:71); HTML: `button`, `kbd` (index.tsx:76,108).
- **Bằng chứng:** doneCount chỉ đếm các key trong tips hiện tại có trong Set done ([`index.tsx:41–48`](../../../herdview/vendor/tavrix/code/components/tips-panel/index.tsx#L41-L48)).
- **Fit (§2):** Học — hướng dẫn phím hoặc bước đầu, không coi tick tip là đã verify artefact.

### `token-budget` — Token Budget

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/token-budget/`](../../../herdview/vendor/tavrix/code/components/token-budget/)): `demo.css` 2; `demo.tsx` 26; `index.css` 68; `index.tsx` 232.
- Export (`index.tsx`): `BudgetRun`ᵀ, `BudgetModel`ᵀ, `TokenBudgetProps`ᵀ, `TokenBudget` (index.tsx:13,24,31,74).
- Export phụ (không phải API entry): `TokenBudgetDemo` (demo.tsx:12).
- Props chính (TokenBudget, index.tsx:74): `runs?`, `limit?`, `models?`, `title?`, `icon?`, `actionLabel?`, `onAction?`, `formatTokens?`, `className?` (index.tsx:33,35,37,39,41,43,45,47–48).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tbgc__head` (index.tsx:120), `ui-tbgc__icon` (index.tsx:121); Tailwind: —; biến: `--aui-ink` (index.css:2), `--aui-surface` (index.css:8).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-tbgc-grow` (index.css:10,33,59); `prefers-reduced-motion`: có nhánh (index.css:65).
- A11y: `aria-label`, `aria-hidden`, `role`, `tabIndex`, `aria-describedby`, `onKeyDown`, `onBlur` (index.tsx:119,121,153–154,157,160–161); giá trị role: `group`, `tooltip` (index.tsx:153,195); phím: `ArrowRight`, `ArrowLeft`, `Home`, `End`, `Escape` (index.tsx:104,108–110); HTML: `button` (index.tsx:131).
- **Bằng chứng:** Formatter đổi số từ 1000 sang k bằng Math.round(n / 1000) ([`index.tsx:69–71`](../../../herdview/vendor/tavrix/code/components/token-budget/index.tsx#L69-L71)).
- **Fit (§2):** Học — chỉ vẽ khi có usage/limit từ host; cấp formatTokens để giữ số chính xác trong chi tiết.

### `token-flow` — Token Flow

**components · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/token-flow/`](../../../herdview/vendor/tavrix/code/components/token-flow/)): `demo.tsx` 32; `index.css` 75; `index.tsx` 258.
- Export (`index.tsx`): `TokenSource`ᵀ, `TokenModel`ᵀ, `TokenOutcome`ᵀ, `TokenLink`ᵀ, `TokenFlowProps`ᵀ, `TokenFlow` (index.tsx:12,22–24,26,80).
- Export phụ (không phải API entry): `default → TokenFlowDemo` (demo.tsx:30).
- Props chính (TokenFlow, index.tsx:80): `sources?`, `models?`, `outcomes?`, `links?`, `previous?`, `unit?`, `defaultUnit?`, `onUnitChange?`, `streaming?`, `title?`, `height?`, `className?` (index.tsx:27–38).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-tflc__card` (index.tsx:172), `ui-tflc__card-top` (index.tsx:185); Tailwind: —; biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:4).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-tflc-grow` (index.css:44,62); `prefers-reduced-motion`: có nhánh (index.css:66).
- A11y: `aria-label`, `aria-expanded`, `onFocus`, `onBlur`, `onKeyDown`, `aria-hidden`, `role`, `aria-checked`, `focus` (index.tsx:176–177,180–182,185,207–208,250); giá trị role: `radiogroup`, `radio` (index.tsx:207–208); HTML: `button` (index.tsx:169).
- **Bằng chứng:** totalTokens cộng các links có from khớp id nguồn, không cộng toàn bộ cạnh qua trung gian ([`index.tsx:121`](../../../herdview/vendor/tavrix/code/components/token-flow/index.tsx#L121)).
- **Fit (§2):** Không dùng cho luồng factory — Sankey token/cost không phải đường đi của report và chưa có số liệu liên kết tương ứng.

### `tool-access-map` — Tool Access Map

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/tool-access-map/`](../../../herdview/vendor/tavrix/code/components/tool-access-map/)): `demo.css` 1; `demo.tsx` 29; `index.css` 119; `index.tsx` 219.
- Export (`index.tsx`): `ToolCall`ᵀ, `AgentTool`ᵀ, `MapAgent`ᵀ, `AccessTool`ᵀ, `ToolAccessMapProps`ᵀ, `ToolAccessMap` (index.tsx:12,22–23,32–33,86).
- Export phụ (không phải API entry): `default → ToolAccessMapDemo` (demo.tsx:24).
- Props chính (ToolAccessMap, index.tsx:86): `agents?`, `tools?`, `agent?`, `defaultAgent?`, `onAgentChange?`, `onReplay?`, `formatTime?`, `title?`, `className?` (index.tsx:34–42).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tamc__head` (index.tsx:126), `ui-tamc__heading` (index.tsx:127); Tailwind: —; biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-tamc-pulse` (index.css:42,68,100); `prefers-reduced-motion`: có nhánh (index.css:105).
- A11y: `aria-label`, `aria-hidden`, `role`, `aria-selected`, `onKeyDown`, `aria-pressed` (index.tsx:125,128,137,139,182); giá trị role: `tablist`, `tab`, `tabpanel`, `dialog` (index.tsx:137,139,145,193); phím: `Escape`, `ArrowLeft`, `ArrowRight` (index.tsx:116–117); HTML: `button`, `textarea` (index.tsx:139,206).
- **Bằng chứng:** reachable đếm tools qua access(t.id), không phải số tool đã gọi thành công ([`index.tsx:109`](../../../herdview/vendor/tavrix/code/components/tool-access-map/index.tsx#L109)).
- **Fit (§2):** Vận hành — ma trận capability theo agent, chỉ cho xem những gì host quảng bá; không coi reachability là quyền act.

### `tool-activity` — Tool Activity

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/tool-activity/`](../../../herdview/vendor/tavrix/code/components/tool-activity/)): `demo.tsx` 25; `index.css` 69; `index.tsx` 84.
- Export (`index.tsx`): `ActivityTool`ᵀ, `ActivityDay`ᵀ, `ToolActivityProps`ᵀ, `ToolActivity` (index.tsx:7–9,32).
- Export phụ (không phải API entry): `ToolActivityDemo` (demo.tsx:16).
- Props chính (ToolActivity, index.tsx:32): `tools?`, `days?`, `unit?`, `title?`, `icon?`, `actionLabel?`, `onAction?`, `className?` (index.tsx:10–17).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-aact__head` (index.tsx:62), `ui-aact__icon` (index.tsx:63); Tailwind: —; biến: `--aui-ink` (index.css:2), `--aui-surface` (index.css:8).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-aact-in` (index.css:10,28,53); `prefers-reduced-motion`: có nhánh (index.css:64).
- A11y: `aria-label`, `aria-hidden`, `role`, `tabIndex`, `aria-describedby`, `onKeyDown`, `onBlur` (index.tsx:61,63,69); giá trị role: `group`, `tooltip` (index.tsx:69,78); phím: `Escape`, `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `Home`, `End` (index.tsx:42,46–51); HTML: `button` (index.tsx:65).
- **Bằng chứng:** Hàm count trả 0 cho undefined, không hữu hạn hoặc không dương; cần giữ trạng thái unknown ở wrapper ([`index.tsx:21–22`](../../../herdview/vendor/tavrix/code/components/tool-activity/index.tsx#L21-L22)).
- **Fit (§2):** Học — heatmap khi có event theo ngày; không vẽ thiếu dữ liệu như ngày 0 cuộc gọi.

### `tool-call-card` — Tool Call Card

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/tool-call-card/`](../../../herdview/vendor/tavrix/code/components/tool-call-card/)): `demo.css` 23; `demo.tsx` 43; `index.css` 476; `index.tsx` 524.
- Export (`index.tsx`): `ToolCallStatus`ᵀ, `ToolCallCardProps`ᵀ, `ToolCallGroupProps`ᵀ, `ToolCallCard`, `ToolCallGroup` (index.tsx:26,28,60,77,215).
- Export phụ (không phải API entry): `default → ToolCallCardDemo` (demo.tsx:23).
- Props chính (ToolCallCard, index.tsx:77): `name!`, `summary?`, `icon?`, `status!`, `args?`, `result?`, `error?`, `startedAt?`, `duration?`, `defaultOpen?`, `open?`, `onOpenChange?`, `openOnError?`, `onRetry?`, `maxCodeHeight?`, `className?` (index.tsx:30,32,34–35,37,39,41,43,45,47,49–50,52,54,56–57).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tclc-sr` (index.tsx:131), `ui-tclc__head` (index.tsx:137); Tailwind: `[--ui-tclc-card:#ffffff]` (index.css:4), `[--ui-tclc-strong:var(--aui-ink,_#000000)]` (index.css:5); biến: `--aui-ink` (index.css:5), `--aui-muted` (index.css:7).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-tclc-in` (index.css:70,142,458); `prefers-reduced-motion`: có nhánh (index.css:416).
- A11y: `role`, `aria-live`, `aria-expanded`, `aria-controls`, `aria-hidden`, `inert`, `aria-label` (index.tsx:131,138–139,145,174,358); giá trị role: `status` (index.tsx:131); HTML: `button`, `textarea` (index.tsx:135,501).
- **Bằng chứng:** Khi open không controlled, openOnError tự mở thẻ lúc lỗi và có thể đóng lại sau lỗi chỉ nếu chính nó đã tự mở ([`index.tsx:103–118`](../../../herdview/vendor/tavrix/code/components/tool-call-card/index.tsx#L103-L118)).
- **Fit (§2):** Lấy bằng chứng — thẻ args/result/error đã lọc theo request; khoá retry nếu thiếu act, không in nguyên bí mật.

### `tool-calls-network` — Tool Calls Network

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/tool-calls-network/`](../../../herdview/vendor/tavrix/code/components/tool-calls-network/)): `index.css` 104; `index.tsx` 186.
- Export (`index.tsx`): `NetworkAttempt`ᵀ, `NetworkCall`ᵀ, `NetworkAgent`ᵀ, `ToolCallsNetworkProps`ᵀ, `ToolCallsNetwork` (index.tsx:12–13,33–34,67).
- Props chính (ToolCallsNetwork, index.tsx:67): `calls?`, `agents?`, `now?`, `startedAt?`, `live?`, `openId?`, `defaultOpenId?`, `onOpenChange?`, `rows?`, `title?`, `className?` (index.tsx:35–45).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-tcnc__toolbar` (index.tsx:123), `ui-tcnc__filters` (index.tsx:124); Tailwind: —; biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `animation:`, `@keyframes ui-tcnc-pulse` (index.css:62,88); `prefers-reduced-motion`: có nhánh (index.css:92).
- A11y: `focus`, `aria-label`, `role`, `aria-checked`, `aria-hidden`, `onKeyDown`, `aria-selected`, `tabIndex` (index.tsx:113,122,124,126,132,137,154–155); giá trị role: `radiogroup`, `radio`, `treegrid`, `row`, `columnheader`, `cell`, `dialog`, `tablist`, `tab` (index.tsx:124,126,137–139,159,171,176–177); phím: `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Escape` (index.tsx:108,114,118); HTML: `button`, `input` (index.tsx:126,129).
- **Bằng chứng:** Tầm thời gian lấy max của now và từng end, thiếu end thì thay bằng now ([`index.tsx:87`](../../../herdview/vendor/tavrix/code/components/tool-calls-network/index.tsx#L87)).
- **Fit (§2):** Lấy bằng chứng — treegrid các call khi runner có id và timestamp; ép truyền calls thật thay số mẫu.

### `tooltip` — Tooltip

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/tooltip/`](../../../herdview/vendor/tavrix/code/components/tooltip/)): `demo.css` 15; `demo.tsx` 56; `index.css` 86; `index.tsx` 298.
- Export (`index.tsx`): `TooltipProps`ᵀ, `Tooltip` (index.tsx:28,60).
- Export phụ (không phải API entry): `TooltipDemo` (demo.tsx:23).
- Props chính (Tooltip, index.tsx:60): `content!`, `shortcut?`, `children!`, `side?`, `align?`, `offset?`, `delay?`, `disabled?`, `open?`, `onOpenChange?`, `className?` (index.tsx:30,32,34,36,38,40,42,44,46–47,49).
- Import ngoài React/relative: —; cạnh relative sang thư mục khác: `../icon-button` (demo.tsx:6).
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tipc__text` (index.tsx:240), `ui-tipc__keys` (index.tsx:244); Tailwind: `[--ui-tipc-bg:rgba(24,_24,_27,_0.92)]` (index.css:3), `[--ui-tipc-ink:#fcfcfc]` (index.css:4); biến: `--aui-ease` (index.css:7), `--aui-radius` (index.css:22).
- Motion: CSS/SVG `animation:`, `@keyframes ui-tipc-in` (index.css:36,75); `prefers-reduced-motion`: có nhánh (index.css:62).
- A11y: `keydown`, `aria-describedby`, `onFocus`, `onBlur`, `role` (index.tsx:169,193,211,218,231); giá trị role: `tooltip` (index.tsx:231); phím: `Escape` (index.tsx:163); HTML: `kbd` (index.tsx:244).
- **Bằng chứng:** Escape đã bị consumer preventDefault sẽ không được xử lý lần nữa ở listener của tooltip ([`index.tsx:163–168`](../../../herdview/vendor/tavrix/code/components/tooltip/index.tsx#L163-L168)).
- **Fit (§2):** Shell / phone — chú thích shortcut cho icon; label và đường tap phải tồn tại độc lập với tooltip.

### `trace-waterfall` — Trace Waterfall

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/trace-waterfall/`](../../../herdview/vendor/tavrix/code/components/trace-waterfall/)): `index.css` 103; `index.tsx` 201.
- Export (`index.tsx`): `TraceSpan`ᵀ, `TraceWaterfallProps`ᵀ, `TraceWaterfall` (index.tsx:13,31,82).
- Props chính (TraceWaterfall, index.tsx:82): `root?`, `now?`, `startedAt?`, `collapsed?`, `defaultCollapsed?`, `onCollapsedChange?`, `openId?`, `defaultOpenId?`, `onOpenChange?`, `markSlowest?`, `minRange?`, `formatCost?`, `title?`, `className?` (index.tsx:32–45).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-trwc__bar-head` (index.tsx:147), `ui-trwc__heading` (index.tsx:148); Tailwind: —; biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `animation:`, `@keyframes ui-trwc-sweep` (index.css:71,86); `prefers-reduced-motion`: có nhánh (index.css:89).
- A11y: `focus`, `aria-label`, `aria-hidden`, `role`, `onKeyDown`, `aria-level`, `aria-expanded`, `aria-selected`, `tabIndex`, `aria-live` (index.tsx:138,146,148,157,164,198); giá trị role: `tree`, `treeitem`, `dialog`, `status` (index.tsx:157,164,184,198); phím: `ArrowDown`, `ArrowUp`, `Home`, `End`, `ArrowRight`, `ArrowLeft`, `Enter`, `Escape` (index.tsx:133,139–142); HTML: `button` (index.tsx:185).
- **Bằng chứng:** Chỉ thăm children khi span chưa folded; tập finished lọc các span llm/tool có status done ([`index.tsx:105–112`](../../../herdview/vendor/tavrix/code/components/trace-waterfall/index.tsx#L105-L112)).
- **Fit (§2):** Lấy bằng chứng — trace lồng nhau từ runner; truyền root thật và ghi rõ suite bị bỏ qua, không suy pass từ bar.

### `trend-chart` — Trend Chart

**components · pro · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/trend-chart/`](../../../herdview/vendor/tavrix/code/components/trend-chart/)): `demo-data.ts` 3; `demo.css` 20; `demo.tsx` 49; `index.css` 80; `index.tsx` 324.
- Export (`index.tsx`): `TrendSeries`ᵀ, `TrendChartProps`ᵀ, `TrendChart` (index.tsx:13,24,75).
- Export phụ (không phải API entry): `week` (demo-data.ts:2), `month` (demo-data.ts:3), `default → TrendChartDemo` (demo.tsx:8).
- Props chính (TrendChart, index.tsx:75): `labels?`, `tooltipLabels?`, `series?`, `variant?`, `format?`, `axisFormat?`, `height?`, `axis?`, `tooltip?`, `zero?`, `index?`, `onIndexChange?`, `defaultIndex?`, `label?`, `emptyText?`, `fill?`, `className?` (index.tsx:26,28,30,32,34,36,38,40,42,44,46,48,50,52,54,56–57).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-trc__yaxis` (index.tsx:177), `ui-trc__plot` (index.tsx:182); Tailwind: —; biến: `--aui-blue` (index.tsx:63), `--aui-surface` (index.css:2).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-trc-draw` (index.css:14,19,56); `prefers-reduced-motion`: có nhánh (index.css:76).
- A11y: `aria-hidden`, `role`, `tabIndex`, `aria-label`, `onKeyDown`, `onBlur`, `aria-live` (index.tsx:177,184–186,190–191,275); giá trị role: `group`, `status` (index.tsx:184,274); phím: `ArrowRight`, `ArrowLeft`, `Home`, `End`, `Escape` (index.tsx:135–139).
- **Bằng chứng:** Cùng entry có nhãn Mar 3…Mar 9 và formatter mặc định thêm ký hiệu đô la ([`index.tsx:60–67`](../../../herdview/vendor/tavrix/code/components/trend-chart/index.tsx#L60-L67)).
- **Fit (§2):** Học — xu hướng verify/release khi có series thật, đơn vị và khoảng trống rõ; không dùng mặc định tiền/ngày.

### `voice-session` — Voice Session

**components · pro · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/voice-session/`](../../../herdview/vendor/tavrix/code/components/voice-session/)): `demo.css` 5; `demo.tsx` 40; `index.css` 108; `index.tsx` 105.
- Export (`index.tsx`): `VoiceTurn`ᵀ, `VoiceSettingsItem`ᵀ, `VoiceSettingsSection`ᵀ, `VoiceSessionProps`ᵀ, `VoiceSession` (index.tsx:7,16–18,56).
- Export phụ (không phải API entry): `VoiceSessionDemo` (demo.tsx:21).
- Props chính (VoiceSession, index.tsx:56): `agent?`, `title?`, `subtitle?`, `personName?`, `personAvatar?`, `status?`, `turns?`, `levels?`, `initialLevels?`, `startedAt?`, `budgetMs?`, `paused?`, `onPauseChange?`, `onBargeIn?`, `settings?`, `showTranscript?`, `className?` (index.tsx:19–35).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-vsnc__mark` (index.tsx:53), `ui-vsnc__avatar` (index.tsx:81); Tailwind: —; biến: `--ui-vsnc-card` (index.tsx:88), `--call-text` (index.css:18).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes voice-pulse` (index.css:49–50,91); `prefers-reduced-motion`: có nhánh (index.css:108).
- A11y: `aria-hidden`, `focus`, `alt`, `aria-label`, `aria-haspopup`, `aria-expanded`, `role`, `onKeyDown`, `aria-checked`, `tabIndex`, `onFocus`, `onBlur`, `aria-live`, `aria-pressed` (index.tsx:53,78,81,84,88–89,99,101–102); giá trị role: `menu`, `group`, `menuitem`, `menuitemcheckbox`, `img`, `status` (index.tsx:89,98,101); phím: `Escape`, `ArrowDown`, `ArrowUp` (index.tsx:73–74); HTML: `button` (index.tsx:88).
- **Bằng chứng:** Thiếu latency vẫn có object mặc định với endpoint 175, transcribe 70, model 220, voice 115 và network 45 ([`index.tsx:66–68`](../../../herdview/vendor/tavrix/code/components/voice-session/index.tsx#L66-L68)).
- **Fit (§2):** Không dùng — độ trễ thoại không phải số đo phím qua Gate và Herdview không cần bắt mic để đọc terminal.

### `approval-card` — Approval Card

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/approval-card/`](../../../herdview/vendor/tavrix/code/components/approval-card/)): `index.css` 32; `index.tsx` 643.
- Export (`index.tsx`): `ApprovalCardDemo`, `default` (→ ApprovalCardDemo) (index.tsx:642–643).
- Props chính (ApprovalCardDemo · default, index.tsx:522): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-apc__always` (index.tsx:182), `ui-apc__box` (index.tsx:185); Tailwind: —; biến: `--aui-subtle` (index.css:1), `--ap-demo-focus` (index.css:21).
- Motion: JS `requestAnimationFrame` (index.tsx:125) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-apc-out` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `focus`, `disabled`, `aria-hidden`, `aria-disabled`, `aria-keyshortcuts`, `role`, `aria-labelledby`, `aria-describedby`, `aria-busy`, `onKeyDown`, `onFocus`, `onBlur`, `inert`, `tabIndex`, `aria-live` (index.tsx:148,190,195,235,242,290–293,298,301–302,317,435,489); giá trị role: `group`, `status` (index.tsx:290,488); phím: `Enter`, `Escape` (index.tsx:96,98); HTML: `label`, `input`, `button`, `kbd` (index.tsx:181,187,232,248).
- **Bằng chứng:** onApprove của demo tạo promise bằng timeout 700 ms; đây không phải xác nhận từ backend ([`index.tsx:591–595`](../../../herdview/vendor/tavrix/code/components/approval-card/index.tsx#L591-L595)).
- **Fit (§2):** Duyệt/gộp — chỉ tham khảo bố cục hỏi trước khi ghi; dùng AlertDialog + contract cha chứ không dùng demo.

### `breakdown-chart` — Breakdown Chart

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/breakdown-chart/`](../../../herdview/vendor/tavrix/code/components/breakdown-chart/)): `demo.tsx` 105; `index.css` 2; `index.tsx` 698.
- Export (`index.tsx`): `n` (← h), `t` (← d), `default` (→ d) (index.tsx:697–698).
- Export phụ (không phải API entry): `BreakdownChartDemo` (demo.tsx:104), `default → BreakdownChartDemo` (demo.tsx:105).
- Props chính (default, index.tsx:36): `records~`, `dimensions~`, `measures~`, `title?`, `defaultMeasure~`, `defaultSlice~`, `defaultSegment~`, `className~` (index.tsx:37–44).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-bcc__head` (index.tsx:126), `ui-bcc__title` (index.tsx:129); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-bcc-drop` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-label`, `onFocus`, `onBlur`, `role`, `aria-pressed`, `keydown`, `aria-haspopup`, `aria-expanded`, `aria-labelledby`, `aria-selected`, `autoFocus`, `onKeyDown`, `focus`, `aria-hidden` (index.tsx:123,210–211,250,460,506,526–528,547,549,553,561,591); giá trị role: `status`, `group`, `listbox`, `option` (index.tsx:250,452,539,546); phím: `Escape`, `ArrowDown`, `ArrowUp` (index.tsx:503,560,562); HTML: `button`, `table` (index.tsx:201,352).
- **Bằng chứng:** Nếu khoá measure hoặc dimension không tìm được, code quay về phần tử đầu trong mảng tương ứng ([`index.tsx:55–56`](../../../herdview/vendor/tavrix/code/components/breakdown-chart/index.tsx#L55-L56)).
- **Fit (§2):** Học — pivot theo backend/host khi có records và measures thật; cung cấp tên/formatter theo miền, không suy zero.

### `button` — Button

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/button/`](../../../herdview/vendor/tavrix/code/components/button/)): `demo.css` 49; `demo.tsx` 105; `index.css` 306; `index.tsx` 176.
- Export (`index.tsx`): `ButtonProps`ᵀ, `Button` (index.tsx:22,34).
- Export phụ (không phải API entry): `default → ButtonDemo` (demo.tsx:41).
- Props chính (Button, index.tsx:34): `variant?`, `size?`, `loading?`, `icon?`, `iconRight?`, `children?`, `className?`, `disabled?`, `onClick?`, `onPointerEnter?`, `type?`, `ref?` (index.tsx:24–25,27,29,31,40–46); còn kế thừa `ComponentPropsWithRef<"button">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-buttonc__icon` (index.tsx:125), `ui-buttonc__label` (index.tsx:130); Tailwind: —; biến: `--aui-ink` (index.css:5), `--aui-muted` (index.css:7).
- Motion: JS `Web Animations API` (index.tsx:82) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-buttonc-label-in` (index.css:57,191,233); `prefers-reduced-motion`: có nhánh (index.tsx:81; index.css:263).
- A11y: `disabled`, `aria-busy`, `aria-disabled`, `aria-hidden` (index.tsx:105–107,125); HTML: `button` (index.tsx:90).
- **Bằng chứng:** loading đặt aria-disabled; onClick chặn event và return trước khi gọi handler của caller ([`index.tsx:107–115`](../../../herdview/vendor/tavrix/code/components/button/index.tsx#L107-L115)).
- **Fit (§2):** Hành động / Tạo — nút gửi/tạo có loading qua kit, nhưng chống bấm đôi và kiểm generation vẫn ở tầng hành động.

### `data-table` — Data Table

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/data-table/`](../../../herdview/vendor/tavrix/code/components/data-table/)): `demo.tsx` 201; `index.css` 3; `index.tsx` 896.
- Export (`index.tsx`): `a` (← C), `i` (← w), `n` (← E), `r` (← T), `t` (← m), `default` (→ m) (index.tsx:895–896).
- Export phụ (không phải API entry): `DataTableDemo` (demo.tsx:200), `default → DataTableDemo` (demo.tsx:201).
- Props chính (default, index.tsx:33): `title~`, `icon~`, `columns~`, `rows~`, `tagTones?`, `editable?`, `onRowsChange~`, `onSelectionChange~`, `className~` (index.tsx:34–42).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-dtc__head` (index.tsx:324), `ui-dtc__title-icon` (index.tsx:328); Tailwind: —; biến: `--aui-ink` (index.css:1).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-dtc-drop` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `focus`, `aria-label`, `disabled`, `role`, `aria-rowcount`, `aria-multiselectable`, `tabIndex`, `onKeyDown`, `aria-sort`, `aria-hidden`, `aria-live`, `aria-selected`, `aria-readonly`, `onBlur`, `autoFocus`, `aria-checked` (index.tsx:134,321,345,374,376–379,424,451,534,585–586,701,787,833); giá trị role: `grid`, `presentation`, `row`, `columnheader`, `status`, `gridcell`, `listbox`, `option`, `checkbox` (index.tsx:374,387,403,407,504,565,774,784,832); phím: `Enter`, `Tab`, `F2`, `Escape`, `Delete`, `Backspace`, `ArrowDown`, `ArrowUp` (index.tsx:164,179,181,183–184,800,802); HTML: `button`, `table`, `a`, `input` (index.tsx:340,385,638,694).
- **Bằng chứng:** editable mặc định !0 (true); bảng khởi tạo state từ rows và giữ ref có past/future ([`index.tsx:33–47`](../../../herdview/vendor/tavrix/code/components/data-table/index.tsx#L33-L47)).
- **Fit (§2):** Vận hành / Lấy bằng chứng — bảng inventory/verify theo host; chủ động đặt editable=false cho mặt đọc và không hợp thức hoá edit local.

### `filter-menu` — Filter Menu

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/filter-menu/`](../../../herdview/vendor/tavrix/code/components/filter-menu/)): `demo.css` 8; `demo.tsx` 54; `index.css` 271; `index.tsx` 329.
- Export (`index.tsx`): `FilterOption`ᵀ, `FilterGroup`ᵀ, `FilterValue`ᵀ, `FilterMenuProps`ᵀ, `FilterMenu` (index.tsx:15,17,26,28,48).
- Export phụ (không phải API entry): `FilterMenuDemo` (demo.tsx:43), `default → FilterMenuDemo` (demo.tsx:54).
- Props chính (FilterMenu, index.tsx:48): `groups!`, `value?`, `defaultValue?`, `onChange?`, `defaultOpen?`, `title?`, `hints?`, `className?` (index.tsx:29,31,33–34,36–37,39–40).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-fmc__head` (index.tsx:175), `ui-fmc__title` (index.tsx:176); Tailwind: `[--ui-fmc-card:#ffffff]` (index.css:3), `[--ui-fmc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:4); biến: `--aui-ink` (index.css:4), `--aui-muted` (index.css:6).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-fmc-chip-in` (index.css:55,81,265); `prefers-reduced-motion`: có nhánh (index.css:240).
- A11y: `focus`, `disabled`, `aria-live`, `aria-hidden`, `aria-label`, `onKeyDown`, `tabIndex`, `aria-expanded`, `aria-controls`, `onFocus`, `role`, `aria-checked` (index.tsx:144,179,186,188,202,223,234–237,256,266); giá trị role: `group`, `checkbox` (index.tsx:256,265); phím: `ArrowDown`, `ArrowUp`, `Home`, `End`, `ArrowRight`, `ArrowLeft`, `Enter` (index.tsx:150,154,157,165); HTML: `button`, `kbd` (index.tsx:179,295).
- **Bằng chứng:** Trạng thái mở mặc định dùng id nhóm đầu (groups.slice(0, 1)), khác với giá trị lọc đang chọn ([`index.tsx:68–71`](../../../herdview/vendor/tavrix/code/components/filter-menu/index.tsx#L68-L71)).
- **Fit (§2):** Tìm — bộ lọc host/scope/status, lưu value theo ngữ cảnh; nhóm lọc không tự chọn host làm đích.

### `flow-builder` — Flow Builder

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/flow-builder/`](../../../herdview/vendor/tavrix/code/components/flow-builder/)): `index.css` 2; `index.tsx` 1395.
- Export (`index.tsx`): `FlowBuilderDemo`, `default` (→ FlowBuilderDemo) (index.tsx:1394–1395).
- Props chính (FlowBuilderDemo · default, index.tsx:1314): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-flbc__mark` (index.tsx:264), `ui-flbc__got` (index.tsx:334); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-flbc-floor-1` (index.tsx:361).
- Motion: JS `requestAnimationFrame` (index.tsx:329) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-flbc-pixel` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:322; index.css:1).
- A11y: `aria-hidden`, `focus`, `aria-label`, `aria-haspopup`, `aria-expanded`, `disabled`, `aria-pressed`, `aria-describedby`, `onKeyDown`, `role`, `aria-live` (index.tsx:220,652,828–831,866–867,870,1086,1128); giá trị role: `group`, `status`, `menu`, `menuitem` (index.tsx:1086,1127,1191,1205); phím: `ArrowDown`, `ArrowUp`, `Home`, `End`, `Escape`, `Tab`, `Delete`, `Backspace` (index.tsx:740,742,744,746,748,750,769); HTML: `button`, `kbd` (index.tsx:825,1173).
- **Bằng chứng:** Canvas lấy pointer capture theo pointerId trong trình kéo của editor mẫu ([`index.tsx:797`](../../../herdview/vendor/tavrix/code/components/flow-builder/index.tsx#L797)).
- **Fit (§2):** Không dùng — workflow factory có chủ và điều kiện mở lại, không phải canvas cho phép sửa topology bằng drag.

### `reaction-bar` — Reaction Bar

**components · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/reaction-bar/`](../../../herdview/vendor/tavrix/code/components/reaction-bar/)): `demo.tsx` 10; `index.css` 113; `index.tsx` 274.
- Export (`index.tsx`): `ReactionKey`ᵀ, `ReactionState`ᵀ, `ReactionBarProps`ᵀ, `ReactionBar` (index.tsx:12,14,16,40).
- Export phụ (không phải API entry): `ReactionBarDemo` (demo.tsx:6), `default → ReactionBarDemo` (demo.tsx:10).
- Props chính (ReactionBar, index.tsx:40): `reactions?`, `onReact?`, `actions?`, `className?` (index.tsx:18,20,22–23).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); style trong TSX (index.tsx:63); class: `ui-rbc__btn` (index.tsx:74), `ui-rbc__icon` (index.tsx:81); Tailwind: —; biến: `--aui-ink` (index.tsx:163), `--aui-muted` (index.tsx:164).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-rbc-pop` (index.tsx:201,222,242); `prefers-reduced-motion`: có nhánh (index.tsx:257).
- A11y: `role`, `aria-label`, `aria-pressed`, `aria-hidden` (index.tsx:66,76,112); giá trị role: `group` (index.tsx:66); HTML: `button` (index.tsx:71).
- **Bằng chứng:** actions mặc định gồm like, comment, repost, share; danh sách được lọc cả khoá không hợp lệ và phần tử trùng ([`index.tsx:40–43`](../../../herdview/vendor/tavrix/code/components/reaction-bar/index.tsx#L40-L43)).
- **Fit (§2):** Không dùng cho Duyệt/gộp — like/repost không phải xác nhận report; tránh trùng ý nghĩa Accept.

### `response-stream` — Response Stream

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/response-stream/`](../../../herdview/vendor/tavrix/code/components/response-stream/)): `demo.css` 86; `demo.tsx` 67; `index.css` 83; `index.tsx` 211.
- Export (`index.tsx`): `StreamStatus`ᵀ, `ResponseSteer`ᵀ, `ResponseBend`ᵀ, `ResponseStreamProps`ᵀ, `ResponseStream` (index.tsx:13–15,17,86).
- Export phụ (không phải API entry): `ResponseStreamDemo` (demo.tsx:12).
- Props chính (ResponseStream, index.tsx:86): `text?`, `status?`, `error?`, `steer?`, `bends?`, `agent?`, `prompt?`, `meta?`, `onStop?`, `onContinue?`, `onRetry?`, `onDismiss?`, `onRemoveSteer?`, `onCopy?`, `onRegenerate?`, `escToStop?`, `className?` (index.tsx:19,21,23,25,27,29,31,33–40,42–43).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-rstrc__w` (index.tsx:65), `ui-rstrc__p` (index.tsx:76); Tailwind: —; biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:4).
- Motion: CSS/SVG `animation:`, `@keyframes ui-rstrc-twinkle` (index.css:34,66); `prefers-reduced-motion`: có nhánh (index.css:71).
- A11y: `keydown`, `aria-label`, `aria-hidden`, `aria-busy`, `role`, `aria-live` (index.tsx:117,143,146,165,169,208); giá trị role: `separator`, `status` (index.tsx:169,208); phím: `Escape` (index.tsx:112); HTML: `button`, `kbd` (index.tsx:158,180).
- **Bằng chứng:** Khi còn streaming, token cuối chưa có khoảng trắng bị cắt khỏi danh sách complete ([`index.tsx:64`](../../../herdview/vendor/tavrix/code/components/response-stream/index.tsx#L64)).
- **Fit (§2):** Đọc / Lấy bằng chứng — bề mặt progress ngoài terminal; report cuối là bản nguyên vẹn có hash, không lấy text đã render để verify.

### `run-controls` — Run Controls

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/run-controls/`](../../../herdview/vendor/tavrix/code/components/run-controls/)): `demo.tsx` 48; `index.css` 135; `index.tsx` 250.
- Export (`index.tsx`): `RunStatus`ᵀ, `RunMode`ᵀ, `Permission`ᵀ, `RunSteer`ᵀ, `QueuedMessage`ᵀ, `RunControlsProps`ᵀ, `RunControls` (index.tsx:13–17,19,88).
- Export phụ (không phải API entry): `RunControlsDemo` (demo.tsx:11).
- Props chính (RunControls, index.tsx:88): `agent?`, `prompt?`, `answer?`, `status?`, `steers?`, `queue?`, `context?`, `took?`, `mode?`, `defaultMode?`, `onModeChange?`, `permission?`, `defaultPermission?`, `onPermissionChange?`, `onSend?`, `onSteer?`, `onQueue?`, `onUnqueue?`, `onStop?`, `onResume?`, `onRetry?`, `onDismiss?`, `placeholder?`, `className?` (index.tsx:21,23,25,27,29,31,33,35,37–39,41–44,46,48–55).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-rclc__log` (index.tsx:196), `ui-rclc__turn` (index.tsx:197); Tailwind: —; biến: `--aui-surface` (index.css:2), `--aui-radius-lg` (index.css:10).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-rclc-pixel` (index.css:13,33,93); `prefers-reduced-motion`: có nhánh (index.css:132).
- A11y: `focus`, `keydown`, `aria-label`, `role`, `tabIndex`, `aria-hidden`, `aria-describedby`, `onKeyDown`, `aria-checked`, `onBlur`, `aria-haspopup`, `aria-expanded`, `disabled`, `aria-live` (index.tsx:149,159,195–196,200,222,227,229–230,237,242); giá trị role: `region`, `radiogroup`, `radio`, `menu`, `menuitemradio`, `status` (index.tsx:196,226–227,231–232,242); phím: `Escape`, `Enter`, `ArrowRight`, `ArrowLeft`, `ArrowDown`, `ArrowUp` (index.tsx:155,164,226,231); HTML: `kbd`, `button`, `textarea` (index.tsx:211,213,222).
- **Bằng chứng:** Khi đang chạy và nháp có chữ, nút Queue kiểm tra onQueue riêng trước khi cho gửi ([`index.tsx:236–239`](../../../herdview/vendor/tavrix/code/components/run-controls/index.tsx#L236-L239)).
- **Fit (§2):** Hành động — tham khảo phân biệt Queue/Stop/Retry; handler tái kiểm host/scope, không thay toolbar/composer đã duyệt.

### `skeleton` — Skeleton

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/skeleton/`](../../../herdview/vendor/tavrix/code/components/skeleton/)): `demo.css` 26; `demo.tsx` 55; `index.css` 49; `index.tsx` 88.
- Export (`index.tsx`): `SkeletonProps`ᵀ, `Skeleton`, `LoadingProps`ᵀ, `Loading` (index.tsx:16,30,57,66).
- Export phụ (không phải API entry): `SkeletonDemo` (demo.tsx:16).
- Props chính (Skeleton, index.tsx:30): `width?`, `height?`, `radius?`, `line?`, `className?`, `style?` (index.tsx:18,20,22,27,30); còn kế thừa `ComponentPropsWithRef<"span">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-sklc` (index.css:2), `ui-sklc__line` (index.css:25); Tailwind: `[--ui-sklc-fill:rgba(0,_0,_0,_0.06)]` (index.css:3), `[--ui-sklc-sheen:rgba(255,_255,_255,_0.7)]` (index.css:4); biến: `--aui-ease` (index.css:6), `--aui-radius-sm` (index.css:14).
- Motion: CSS/SVG `animation:`, `@keyframes ui-sklc-sweep` (index.css:23,37); `prefers-reduced-motion`: có nhánh (index.css:28).
- A11y: `aria-hidden`, `role`, `aria-busy`, `aria-label` (index.tsx:36,68); giá trị role: `status` (index.tsx:68).
- **Bằng chứng:** Loading bọc children bằng role status, aria-busy=true và aria-label, còn các thanh riêng aria-hidden ([`index.tsx:60–68`](../../../herdview/vendor/tavrix/code/components/skeleton/index.tsx#L60-L68)).
- **Fit (§2):** Shell / Tìm / Lấy bằng chứng — giữ kích thước hàng khi tải; dùng một Loading có nhãn cho vùng thay vì báo từng thanh.

### `smart-recommendation` — Smart Recommendation

**components · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/smart-recommendation/`](../../../herdview/vendor/tavrix/code/components/smart-recommendation/)): `index.css` 319; `index.tsx` 216.
- Export (`index.tsx`): `Recommendation`ᵀ, `SmartRecommendationProps`ᵀ, `SmartRecommendation` (index.tsx:13,23,42).
- Props chính (SmartRecommendation, index.tsx:42): `title?`, `options!`, `onAccept?`, `onUndo?`, `defaultOpen?`, `className?` (index.tsx:24,26–30).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-src__head` (index.tsx:92), `ui-src__title` (index.tsx:94); Tailwind: `[--ui-src-card:var(--aui-surface,_#ffffff)]` (index.css:3), `[--ui-src-strong:var(--aui-ink,_#000000)]` (index.css:4); biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-src-swap` (index.css:63,78,316); `prefers-reduced-motion`: có nhánh (index.css:277).
- A11y: `keydown`, `aria-label`, `aria-expanded`, `inert`, `aria-hidden`, `aria-haspopup`, `role`, `aria-checked` (index.tsx:73,91–92,102,110,124,132,138); giá trị role: `menu`, `menuitemradio`, `status` (index.tsx:132,137,165); phím: `Escape` (index.tsx:71); HTML: `button` (index.tsx:92).
- **Bằng chứng:** Giá trị tín hiệu sau làm tròn bị chặn về bốn mức 0–3 ([`index.tsx:36–37`](../../../herdview/vendor/tavrix/code/components/smart-recommendation/index.tsx#L36-L37)).
- **Fit (§2):** Không dùng để đề nghị accept/merge — mức tín hiệu UI không xác minh hash, HEAD hay quyết định cha.

### `spinner` — Spinner

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/spinner/`](../../../herdview/vendor/tavrix/code/components/spinner/)): `demo.css` 46; `demo.tsx` 37; `index.css` 15; `index.tsx` 36.
- Export (`index.tsx`): `SpinnerProps`ᵀ, `Spinner` (index.tsx:13,20).
- Export phụ (không phải API entry): `SpinnerDemo` (demo.tsx:9).
- Props chính (Spinner, index.tsx:20): `size?`, `label?`, `className?` (index.tsx:15,17,20); còn kế thừa `ComponentPropsWithRef<"svg">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-spnc` (index.css:2); Tailwind: `[--ui-spnc-speed:800ms]` (index.css:3), `[display:inline-block]` (index.css:4); biến: —.
- Motion: CSS/SVG `animation:`, `@keyframes ui-spnc-turn` (index.css:7,13); `prefers-reduced-motion`: có nhánh (index.css:9).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:29); giá trị role: `status` (index.tsx:29).
- **Bằng chứng:** Có label thì SVG nhận role status và aria-label, không label thì aria-hidden ([`index.tsx:25–30`](../../../herdview/vendor/tavrix/code/components/spinner/index.tsx#L25-L30)).
- **Fit (§2):** Kết nối / Phát hành — trạng thái chờ duyệt/chờ probe cạnh chữ; không thay trạng thái lỗi/offline bằng vòng quay.

### `agent-plan` — Agent Plan

**components · pro · done** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/agent-plan/`](../../../herdview/vendor/tavrix/code/components/agent-plan/)): `demo.tsx` 241; `index.tsx` 963.
- Export (`index.tsx`): `PlanStepStatus`ᵀ, `PlanStatus`ᵀ, `PlanStep`ᵀ, `AgentPlanProps`ᵀ, `AgentPlan`, `default` (→ AgentPlan) (index.tsx:22–23,25,36,270,960).
- Export phụ (không phải API entry): `default → AgentPlanDemo` (demo.tsx:216).
- Props chính (AgentPlan, index.tsx:270): `steps?`, `defaultSteps?`, `status?`, `onChange?`, `onRun?`, `onCancel?`, `onRetry?`, `title?`, `estimate?`, `className?` (index.tsx:38,40–42,44–49).
- Import ngoài React/relative: —.
- CSS: không có tệp .css; style trong TSX (index.tsx:631); class: `ui-plc__spinner` (index.tsx:141), `ui-plc__card` (index.tsx:633); Tailwind: —; biến: `--aui-ink` (index.tsx:963).
- Motion: JS `điều khiển hiệu ứng` (index.tsx:347) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-plc-fade` (index.tsx:963); `prefers-reduced-motion`: có nhánh (index.tsx:65,963).
- A11y: `focus`, `aria-hidden`, `aria-label`, `tabIndex`, `aria-describedby`, `aria-current`, `onKeyDown`, `autoFocus`, `onFocus`, `onBlur`, `inert`, `enterKeyHint`, `disabled`, `role`, `aria-live` (index.tsx:357,637,673,696–699,747–748,750,838,851,890,953); giá trị role: `status` (index.tsx:953); phím: `ArrowUp`, `ArrowDown`, `Enter`, `F2`, `Delete`, `Backspace`, `Escape` (index.tsx:496,504,507,755); HTML: `ol`, `input`, `button`, `label` (index.tsx:673,742,790,840).
- **Bằng chứng:** Nút Retry phụ thuộc có onRetry và chỉ chuyển step.id; caller còn phải chốt ngữ cảnh cha và request ([`index.tsx:789–794`](../../../herdview/vendor/tavrix/code/components/agent-plan/index.tsx#L789-L794)).
- **Fit (§2):** Giao / Phát hành — checklist bước và lưu nháp trước khi chạy; onRun/onRetry không nối tới shell tự do.

### `billing-schedule` — Billing Schedule

**components · pro · ready** | Cờ: gãy inspector, chỉ demo (herdview/scripts/catalog-vite.ts:75) | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/billing-schedule/`](../../../herdview/vendor/tavrix/code/components/billing-schedule/)): `index.css` 2; `index.tsx` 935.
- Export (`index.tsx`): `BillingScheduleDemo`, `default` (→ BillingScheduleDemo) (index.tsx:934–935).
- Props chính (BillingScheduleDemo · default, index.tsx:928): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-bsc__head` (index.tsx:123), `ui-bsc__title` (index.tsx:126); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-bsc-fade` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-label`, `aria-hidden`, `role`, `aria-selected`, `disabled`, `aria-live`, `onFocus`, `onBlur`, `onKeyDown`, `focus`, `keydown`, `aria-haspopup`, `aria-expanded`, `aria-labelledby`, `tabIndex`, `aria-current` (index.tsx:137,144,196–197,489,517,577,579,583,611,615,651–653,882,884); giá trị role: `option`, `table`, `row`, `columnheader`, `cell`, `listbox`, `dialog`, `grid`, `gridcell` (index.tsx:196,214,219,221,250,667,814,846,877); phím: `Enter`, `Escape`, `ArrowDown`, `ArrowUp`, `Home`, `End`, `ArrowLeft`, `ArrowRight`, `PageUp`, `PageDown` (index.tsx:583,611,675–678,765,767,777,779); HTML: `input`, `button` (index.tsx:133,192).
- **Bằng chứng:** Danh mục sản phẩm nội bộ đã đặt giá Set-up fee 4999 và Platform licence 1200 ([`index.tsx:23–29`](../../../herdview/vendor/tavrix/code/components/billing-schedule/index.tsx#L23-L29)).
- **Fit (§2):** Không dùng — wizard lập hoá đơn không có việc tương ứng ở §2; inspector còn chặn demo này, không chữa vendor.

### `change-summary` — Change Summary

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/change-summary/`](../../../herdview/vendor/tavrix/code/components/change-summary/)): `demo.css` 8; `demo.tsx` 23; `index.css` 146; `index.tsx` 99.
- Export (`index.tsx`): `MetricChange`ᵀ, `ChangeSummaryProps`ᵀ, `ChangeSummary` (index.tsx:14,24,33).
- Export phụ (không phải API entry): `default → ChangeSummaryDemo` (demo.tsx:8).
- Props chính (ChangeSummary, index.tsx:33): `title?`, `period?`, `icon?`, `changes!`, `className?` (index.tsx:25,27–30).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-csc__head` (index.tsx:37), `ui-csc__title` (index.tsx:38); Tailwind: —; biến: `--aui-surface` (index.css:5), `--aui-ink` (index.css:6).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-csc-in` (index.css:74–75,123); `prefers-reduced-motion`: có nhánh (index.css:126).
- A11y: `aria-label`, `aria-hidden` (index.tsx:36,63).
- **Bằng chứng:** Độ trễ xuất hiện mỗi dòng tăng theo index nhưng chặn ở index 12; dấu xu hướng có data-tone ([`index.tsx:58–64`](../../../herdview/vendor/tavrix/code/components/change-summary/index.tsx#L58-L64)).
- **Fit (§2):** Học — thay đổi từ lần xem trước, truyền changes từ cùng host và khoảng period được xác nhận.

### `comments-panel` — Comments Panel

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/comments-panel/`](../../../herdview/vendor/tavrix/code/components/comments-panel/)): `index.css` 2; `index.tsx` 489.
- Export (`index.tsx`): `CommentsPanelDemo`, `default` (→ CommentsPanelDemo) (index.tsx:488–489).
- Props chính (CommentsPanelDemo · default, index.tsx:478): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-cpc__head` (index.tsx:104), `ui-cpc__title` (index.tsx:107); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: JS `scrollTo` (index.tsx:94) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-cpc-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-label`, `role`, `aria-selected`, `aria-haspopup`, `aria-expanded`, `aria-checked`, `aria-live`, `aria-pressed`, `disabled`, `aria-hidden`, `alt` (index.tsx:101,127,135,166–167,184,212,252,316,324,394); giá trị role: `tablist`, `tab`, `menu`, `menuitemradio`, `status` (index.tsx:127,134,174,183,295); HTML: `button`, `time`, `form`, `input` (index.tsx:113,244,352,359).
- **Bằng chứng:** Khi thiếu handler, code có promise fallback dùng setTimeout 1100 ms ([`index.tsx:72`](../../../herdview/vendor/tavrix/code/components/comments-panel/index.tsx#L72)).
- **Fit (§2):** Duyệt/gộp — tham khảo thread theo report; viết adapter lưu bền, không dùng mô phỏng đợi để đánh dấu đã gửi.

### `commit-trail` — Commit Trail

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/commit-trail/`](../../../herdview/vendor/tavrix/code/components/commit-trail/)): `index.css` 3; `index.tsx` 1293.
- Export (`index.tsx`): `CommitTrailDemo`, `default` (→ CommitTrailDemo) (index.tsx:1292–1293).
- Props chính (CommitTrailDemo · default, index.tsx:1236): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-cmtc__mark` (index.tsx:141), `ui-cmtc__name` (index.tsx:151); Tailwind: —; biến: `--aui-surface` (index.css:1), `--ui-cmtc-kind-` (index.tsx:213).
- Motion: JS `setTimeout` (index.tsx:1245) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-cmtc-enter` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:1235; index.css:1).
- A11y: `aria-hidden`, `focus`, `aria-label`, `role`, `aria-expanded`, `aria-controls`, `onKeyDown`, `inert`, `aria-live`, `aria-haspopup`, `aria-checked`, `tabIndex`, `onFocus`, `onBlur` (index.tsx:143,380,429,530,540–541,543,590,701,956,1007,1009,1269–1270); giá trị role: `group`, `status`, `menu`, `menuitemradio` (index.tsx:530,700,981,1006); phím: `ArrowDown`, `ArrowUp`, `Home`, `End`, `Escape`, `Tab` (index.tsx:372–376,999); HTML: `ol`, `button` (index.tsx:427,535).
- **Bằng chứng:** Entry demo giữ chỉ số bằng useState rồi lên lịch setTimeout để cập nhật cảnh, không nhận danh sách commit ([`index.tsx:1236–1250`](../../../herdview/vendor/tavrix/code/components/commit-trail/index.tsx#L1236-L1250)).
- **Fit (§2):** Duyệt/gộp / Phát hành — hình thức trail hữu ích, nhưng phải viết history theo Git SHA và worktree thật.

### `email-draft` — Email Draft

**components · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`components/email-draft/`](../../../herdview/vendor/tavrix/code/components/email-draft/)): `index.css` 479; `index.tsx` 415.
- Export (`index.tsx`): `DraftContact`ᵀ, `DraftTone`ᵀ, `EmailDraftProps`ᵀ, `EmailDraft` (index.tsx:14,16,18,82).
- Props chính (EmailDraft, index.tsx:82): `reference?`, `account?`, `amount?`, `status?`, `agent?`, `contacts?`, `attachment?`, `tones?`, `link?`, `onSend?`, `onDiscard?`, `className?` (index.tsx:20,22,24,26,28–30,32,34–37).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-edc__record` (index.tsx:196), `ui-edc__ref` (index.tsx:197); Tailwind: `[--ui-edc-card:#ffffff]` (index.css:3), `[--ui-edc-strong:#000000]` (index.css:4); biến: `--aui-ink` (index.css:5), `--aui-muted` (index.css:6).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-edc-in` (index.css:103,105,471); `prefers-reduced-motion`: có nhánh (index.css:435).
- A11y: `keydown`, `focus`, `aria-haspopup`, `aria-expanded`, `aria-hidden`, `role`, `aria-label`, `aria-selected`, `onKeyDown`, `onBlur`, `aria-pressed`, `disabled` (index.tsx:124,145,225–226,234,242,245,300,307,323,369); giá trị role: `listbox`, `option`, `group`, `status` (index.tsx:242,245,321,337); phím: `Escape`, `Enter` (index.tsx:122,301); HTML: `button`, `textarea`, `a` (index.tsx:222,294,313).
- **Bằng chứng:** Phần receipt đổi data-tone thành ok chỉ theo phase nội bộ bằng sent ([`index.tsx:337–340`](../../../herdview/vendor/tavrix/code/components/email-draft/index.tsx#L337-L340)).
- **Fit (§2):** Không dùng cho Giao — gửi/reply email và receipt khác gửi brief đến đúng worker; tránh nhập trạng thái sent của demo.

### `icon-button` — Icon Button

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/icon-button/`](../../../herdview/vendor/tavrix/code/components/icon-button/)): `demo.css` 49; `demo.tsx` 76; `index.css` 4; `index.tsx` 242.
- Export (`index.tsx`): `HugeIcon`ᵀ, `IconButtonProps`ᵀ, `IconButton` (index.tsx:13,15,28).
- Export phụ (không phải API entry): `IconButtonDemo` (demo.tsx:46), `default → IconButtonDemo` (demo.tsx:76).
- Props chính (IconButton, index.tsx:28): `icon!`, `label!`, `variant?`, `size?`, `pressed?`, `title?`, `className?`, `type?` (index.tsx:17,19,21,23,25,34–36); còn kế thừa `ComponentPropsWithRef<"button">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (chỉ chú thích); style trong TSX (index.tsx:46); class: `ui-icbc__icon` (index.tsx:60); Tailwind: —; biến: `--aui-muted` (index.tsx:91), `--aui-ink` (index.tsx:92).
- Motion: CSS/SVG `transition:` (index.tsx:126); `prefers-reduced-motion`: có nhánh (index.tsx:211).
- A11y: `aria-label`, `aria-pressed`, `aria-hidden`, `focusable` (index.tsx:54,57,60,77); HTML: `button` (index.tsx:49).
- **Bằng chứng:** Hàm nhận icon lẫn label; variant không nằm trong VARIANTS quay về ghost ([`index.tsx:28–42`](../../../herdview/vendor/tavrix/code/components/icon-button/index.tsx#L28-L42)).
- **Fit (§2):** Shell / phone — icon thao tác có label VI/EN và đích rõ; kiểm hit box riêng ở 390 px.

### `progress-tracker` — Progress Tracker

**components · free · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/progress-tracker/`](../../../herdview/vendor/tavrix/code/components/progress-tracker/)): `index.css` 305; `index.tsx` 163.
- Export (`index.tsx`): `ProgressStep`ᵀ, `ProgressTrackerProps`ᵀ, `ProgressTracker` (index.tsx:12,20,31).
- Props chính (ProgressTracker, index.tsx:31): `title?`, `steps!`, `autoPlay?`, `interval?`, `onChange?`, `className?` (index.tsx:21–22,24,26–28).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-progressc__head` (index.tsx:85), `ui-progressc__title` (index.tsx:86); Tailwind: `[--ui-pgc-card:var(--aui-surface,_#ffffff)]` (index.css:3), `[--ui-pgc-strong:var(--aui-ink,_#000000)]` (index.css:4); biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: JS `setTimeout` (index.tsx:67) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-progressc-pop` (index.css:82,101,272); `prefers-reduced-motion`: có nhánh (index.css:242).
- A11y: `onKeyDown`, `aria-hidden`, `role`, `aria-label`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext`, `aria-checked` (index.tsx:82,89,99–104,120); giá trị role: `progressbar`, `checkbox` (index.tsx:99,119); HTML: `button` (index.tsx:117).
- **Bằng chứng:** Khi playing, timer gọi toggle cho bước còn mở đầu tiên; hết bước thì đặt lại Set ban đầu ([`index.tsx:62–74`](../../../herdview/vendor/tavrix/code/components/progress-tracker/index.tsx#L62-L74)).
- **Fit (§2):** Phát hành — mượn nhãn bước/đếm; viết ReleaseChecklist controlled từ runner, không dùng autoPlay để tick phát hành.

### `tree-view` — Tree View

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/tree-view/`](../../../herdview/vendor/tavrix/code/components/tree-view/)): `demo.css` 11; `demo.tsx` 42; `icons.tsx` 35; `index.css` 149; `index.tsx` 343.
- Export (`index.tsx`): `TreeNode`ᵀ, `TreeViewProps`ᵀ, `TreeView` (index.tsx:15,31,56).
- Export phụ (không phải API entry): `TreeViewDemo` (demo.tsx:24), `TreeIcon` (icons.tsx:33).
- Props chính (TreeView, index.tsx:56): `items!`, `expanded?`, `defaultExpanded?`, `onExpandedChange?`, `selected?`, `defaultSelected?`, `onSelect?`, `guides?`, `emptyText?`, `aria-label?`, `aria-labelledby?`, `className?` (index.tsx:32,34,36–37,39,41,43,45,47–50).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tvc__item` (index.tsx:227), `ui-tvc__row` (index.tsx:243); Tailwind: `[--ui-tvc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:3), `[--ui-tvc-icon:var(--aui-muted,_rgba(0,_0,_0,_0.447))]` (index.css:4); biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:4).
- Motion: CSS/SVG `transition:` (index.css:50); `prefers-reduced-motion`: có nhánh (index.css:133).
- A11y: `focus`, `role`, `aria-level`, `aria-posinset`, `aria-setsize`, `aria-expanded`, `aria-selected`, `aria-disabled`, `aria-labelledby`, `aria-describedby`, `tabIndex`, `onFocus`, `aria-hidden`, `aria-label`, `onKeyDown` (index.tsx:121,226,229–238,255,304,308); giá trị role: `treeitem`, `group`, `none`, `tree` (index.tsx:226,284,289,303); phím: `ArrowLeft`, `ArrowRight`, `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter` (index.tsx:164,169,172,175,178,191).
- **Bằng chứng:** Nhánh đã có trong seen.current vẫn render con sau khi đóng; data-open điều khiển phần fold ([`index.tsx:282–288`](../../../herdview/vendor/tavrix/code/components/tree-view/index.tsx#L282-L288)).
- **Fit (§2):** Tìm — Explorer có host trong khoá node, điều hướng phím; đo DOM của cây lớn đã mở rồi gập thay vì giả định virtualization.

### `comment-thread` — Comment Thread

**components · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/comment-thread/`](../../../herdview/vendor/tavrix/code/components/comment-thread/)): `demo.css` 14; `demo.tsx` 77; `index.css` 324; `index.tsx` 316.
- Export (`index.tsx`): `ThreadAuthor`ᵀ, `ThreadMessage`ᵀ, `CommentThreadProps`ᵀ, `CommentThread`, `AssistantMark` (index.tsx:14,16,26,66,269).
- Export phụ (không phải API entry): `CommentThreadDemo` (demo.tsx:54), `default → CommentThreadDemo` (demo.tsx:77).
- Props chính (CommentThread, index.tsx:66): `title?`, `messages!`, `currentUser!`, `assistant?`, `onReply?`, `onClose?`, `className?` (index.tsx:27–29,31,36–38).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-ctc__head` (index.tsx:133), `ui-ctc__title` (index.tsx:134); Tailwind: `[--ui-ctc-card:var(--aui-surface,_#ffffff)]` (index.css:3), `[--ui-ctc-strong:var(--aui-ink,_#000000)]` (index.css:4); biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: JS `scrollTo` (index.tsx:92) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-ctc-in` (index.css:79,101,315); `prefers-reduced-motion`: có nhánh (index.css:281).
- A11y: `aria-label`, `aria-live`, `aria-expanded`, `disabled`, `aria-hidden`, `inert`, `alt` (index.tsx:132,149,180–181,184,197,259); HTML: `button`, `time`, `form`, `input` (index.tsx:141,160,229,236).
- **Bằng chứng:** Chi tiết đã thu gọn nhận inert khi !isOpen, không chỉ giấu bằng CSS ([`index.tsx:197`](../../../herdview/vendor/tavrix/code/components/comment-thread/index.tsx#L197)).
- **Fit (§2):** Giao / Lấy bằng chứng — thảo luận gắn một request, reply khác report; tắt trả lời khi không được phép.

### `inline-diff` — Inline Diff

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/inline-diff/`](../../../herdview/vendor/tavrix/code/components/inline-diff/)): `demo.tsx` 63; `index.css` 3; `index.tsx` 664.
- Export (`index.tsx`): `t` (← m), `default` (→ m) (index.tsx:663–664).
- Export phụ (không phải API entry): `InlineDiffDemo` (demo.tsx:62), `default → InlineDiffDemo` (demo.tsx:63).
- Props chính (default, index.tsx:194): `original?`, `suggested?`, `changes~`, `onChange~`, `onDone~`, `label~`, `ref~`, `className~` (index.tsx:195–202).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-dfc__card` (index.tsx:397), `ui-dfc__body` (index.tsx:400); Tailwind: —; biến: `--aui-surface` (index.css:1).
- Motion: JS `scrollIntoView` (index.tsx:321) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-dfc-draw` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:320; index.css:1).
- A11y: `focus`, `onKeyDown`, `aria-hidden`, `tabIndex`, `role`, `aria-label`, `onFocus`, `onBlur`, `inert`, `disabled`, `aria-live` (index.tsx:302,391,408,440–442,446–447,479,507,656); giá trị role: `button`, `group`, `status` (index.tsx:441,606,655); phím: `Escape` (index.tsx:392); HTML: `button`, `kbd` (index.tsx:503,628).
- **Bằng chứng:** Vòng tìm diff có giới hạn n mặc định 1500 và còn bị chặn bởi tổng độ dài hai phía ([`index.tsx:15–23`](../../../herdview/vendor/tavrix/code/components/inline-diff/index.tsx#L15-L23)).
- **Fit (§2):** Duyệt/gộp — xem khác biệt trên report; giữ original/suggested và HEAD riêng, onDone không chạy merge.

### `separator` — Separator

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/separator/`](../../../herdview/vendor/tavrix/code/components/separator/)): `demo.css` 15; `demo.tsx` 35; `index.css` 54; `index.tsx` 59.
- Export (`index.tsx`): `SeparatorProps`ᵀ, `Separator` (index.tsx:12,24).
- Export phụ (không phải API entry): `default → SeparatorDemo` (demo.tsx:5).
- Props chính (Separator, index.tsx:24): `orientation?`, `decorative?`, `label?`, `className?` (index.tsx:14,19,21,24); còn kế thừa `ComponentPropsWithRef<"div">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-sepc__line` (index.tsx:51), `ui-sepc__label` (index.tsx:52); Tailwind: `[--ui-sepc-line:var(--aui-border,_rgba(0,_0,_0,_0.06))]` (index.css:3), `[--ui-sepc-text:var(--aui-muted,_rgba(0,_0,_0,_0.45))]` (index.css:4); biến: `--aui-border` (index.css:3), `--aui-muted` (index.css:4).
- Motion: không thấy; `prefers-reduced-motion`: không thấy nhánh trong nguồn chính.
- A11y: `role`, `aria-orientation`, `aria-label`, `aria-hidden` (index.tsx:35–37,51).
- **Bằng chứng:** Mặc định horizontal và decorative=true, label là tham số riêng ([`index.tsx:24`](../../../herdview/vendor/tavrix/code/components/separator/index.tsx#L24)).
- **Fit (§2):** Shell — ngăn nhóm điều hướng/nguồn; dùng decorative cho vạch trang trí, không lấy nó làm resize handle.

### `setup-guide` — Setup Guide

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/setup-guide/`](../../../herdview/vendor/tavrix/code/components/setup-guide/)): `demo.tsx` 9; `index.css` 70; `index.tsx` 95.
- Export (`index.tsx`): `SetupTask`ᵀ, `SetupGroup`ᵀ, `SetupGuideProps`ᵀ, `SetupGuide` (index.tsx:7–9,33).
- Export phụ (không phải API entry): `default → SetupGuideDemo` (demo.tsx:6).
- Props chính (SetupGuide, index.tsx:33): `groups?`, `title?`, `onEdit?`, `onClose?`, `onChange?`, `className?` (index.tsx:10–15).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-sgdc__head` (index.tsx:53), `ui-sgdc__title` (index.tsx:54); Tailwind: —; biến: `--aui-surface` (index.css:2), `--aui-radius-sm` (index.css:10).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-sgdc-pop` (index.css:10,50,70); `prefers-reduced-motion`: có nhánh (index.css:64).
- A11y: `aria-label`, `aria-expanded`, `aria-hidden`, `role`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `inert`, `aria-controls`, `aria-pressed`, `disabled` (index.tsx:52,57–58,64,68,75,83); giá trị role: `progressbar` (index.tsx:64); HTML: `button` (index.tsx:56).
- **Bằng chứng:** Tập done khởi tạo từ task.done rồi count bằng các id còn nằm trong danh sách task ([`index.tsx:33–40`](../../../herdview/vendor/tavrix/code/components/setup-guide/index.tsx#L33-L40)).
- **Fit (§2):** Kết nối — danh sách việc cần để pair; thay groups mẫu, tính hoàn tất từ handshake thay vì state cục bộ.

### `toggle-group` — Toggle Group

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/toggle-group/`](../../../herdview/vendor/tavrix/code/components/toggle-group/)): `demo.css` 10; `demo.tsx` 24; `index.css` 149; `index.tsx` 178.
- Export (`index.tsx`): `ToggleGroupItem`ᵀ, `ToggleGroupProps`ᵀ, `ToggleGroup` (index.tsx:16,38,56).
- Export phụ (không phải API entry): `ToggleGroupDemo` (demo.tsx:17).
- Props chính (ToggleGroup, index.tsx:56): `items!`, `size?`, `variant?`, `disabled?`, `aria-label?`, `aria-labelledby?`, `className?`, `type?`, `value?`, `defaultValue?`, `onChange?` (index.tsx:26,28,30,32–35,42–45).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tglc__item` (index.tsx:147), `ui-tglc__icon` (index.tsx:158); Tailwind: `[--ui-tglc-ink:var(--aui-ink,_rgba(0,_0,_0,_0.88))]` (index.css:3), `[--ui-tglc-text:var(--aui-muted,_rgba(0,_0,_0,_0.61))]` (index.css:4); biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:4).
- Motion: CSS/SVG `transition:` (index.css:69); `prefers-reduced-motion`: có nhánh (index.css:131).
- A11y: `focus`, `role`, `aria-label`, `aria-labelledby`, `aria-disabled`, `onKeyDown`, `aria-pressed`, `disabled`, `tabIndex`, `onFocus`, `aria-hidden` (index.tsx:122,128–131,136,148,152–154,158); giá trị role: `group` (index.tsx:128); phím: `ArrowLeft`, `ArrowRight`, `ArrowDown`, `ArrowUp`, `Home`, `End` (index.tsx:113,116–119); HTML: `button` (index.tsx:144).
- **Bằng chứng:** Trước khi vẽ, bỏ item thiếu value và loại value trùng theo dạng chuỗi ([`index.tsx:71–75`](../../../herdview/vendor/tavrix/code/components/toggle-group/index.tsx#L71-L75)).
- **Fit (§2):** Tìm / Shell — nhóm chọn filter đơn/đa; lưu lựa chọn theo host, không dùng toggle để quyết định quyền ở client.

### `decision-inbox` — Decision Inbox

**components · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/decision-inbox/`](../../../herdview/vendor/tavrix/code/components/decision-inbox/)): `demo.css` 8; `demo.tsx` 31; `index.css` 236; `index.tsx` 147.
- Export (`index.tsx`): `Decision`ᵀ, `DecisionInboxProps`ᵀ, `DecisionInbox` (index.tsx:12,25,34).
- Export phụ (không phải API entry): `default → DecisionInboxDemo` (demo.tsx:25).
- Props chính (DecisionInbox, index.tsx:34): `decisions!`, `onDecide?`, `className?` (index.tsx:26,28–29).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-dic__head` (index.tsx:61), `ui-dic__card` (index.tsx:77); Tailwind: `[--ui-dic-card:var(--aui-surface,_#ffffff)]` (index.css:3), `[--ui-dic-strong:var(--aui-ink,_#000000)]` (index.css:4); biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-dic-in` (index.css:61,69,229); `prefers-reduced-motion`: có nhánh (index.css:201).
- A11y: `aria-live`, `inert`, `role`, `aria-hidden` (index.tsx:61,81,102,135); giá trị role: `status` (index.tsx:102); HTML: `button` (index.tsx:89).
- **Bằng chứng:** decide đánh dấu answered trước onDecide, sau 1100 ms gỡ hàng và mở hàng kế — không đợi promise từ host ([`index.tsx:43–55`](../../../herdview/vendor/tavrix/code/components/decision-inbox/index.tsx#L43-L55)).
- **Fit (§2):** Hành động / phone — thẻ việc chờ trả lời, nhưng phải đợi ACK đúng request rồi mới bỏ việc khỏi danh sách.

### `kbd` — Kbd

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/kbd/`](../../../herdview/vendor/tavrix/code/components/kbd/)): `demo.css` 166; `demo.tsx` 44; `index.css` 66; `index.tsx` 124.
- Export (`index.tsx`): `KbdPlatform`ᵀ, `KbdProps`ᵀ, `Kbd` (index.tsx:12,14,27).
- Export phụ (không phải API entry): `KbdDemo` (demo.tsx:17), `default → KbdDemo` (demo.tsx:44).
- Props chính (Kbd, index.tsx:27): `keys?`, `size?`, `platform?`, `className?`, `children?` (index.tsx:20,22,24,27); còn kế thừa `ComponentPropsWithRef<"kbd">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-kbdc__keys` (index.tsx:46), `ui-kbdc__key` (index.tsx:48); Tailwind: `[--ui-kbdc-bg:color-mix(in_srgb,_currentColor_7%,_transparent)]` (index.css:3), `[--ui-kbdc-edge:color-mix(in_srgb,_currentColor_6%,_transparent)]` (index.css:4); biến: `--aui-radius-sm` (index.css:17), `--aui-font` (index.css:20).
- Motion: không thấy; `prefers-reduced-motion`: không thấy nhánh trong nguồn chính.
- A11y: `aria-hidden` (index.tsx:46); HTML: `kbd` (index.tsx:37).
- **Bằng chứng:** keys nhận chuỗi hoặc danh sách, lọc các chuỗi rỗng trước khi render ([`index.tsx:27–32`](../../../herdview/vendor/tavrix/code/components/kbd/index.tsx#L27-L32)).
- **Fit (§2):** Học / Shell — glyph shortcut theo nền tảng, hiển thị kèm tên hành động; không dùng như nút gửi phím vào pane.

### `scroll-area` — Scroll Area

**components · free · pending** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/scroll-area/`](../../../herdview/vendor/tavrix/code/components/scroll-area/)): `demo.css` 29; `demo.tsx` 93; `index.css` 147; `index.tsx` 239.
- Export (`index.tsx`): `ScrollAreaProps`ᵀ, `ScrollArea` (index.tsx:14,31).
- Export phụ (không phải API entry): `default → ScrollAreaDemo` (demo.tsx:77).
- Props chính (ScrollArea, index.tsx:31): `orientation?`, `type?`, `fade?`, `maxHeight?`, `viewportRef?`, `onScroll?`, `className?`, `style?`, `children?`, `aria-label?`, `aria-labelledby?`, `ref?` (index.tsx:16,18,20,22,24,26,38–43); còn kế thừa `ComponentPropsWithRef<"div">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-sac__bar` (index.tsx:174), `ui-sac__thumb` (index.tsx:176); Tailwind: `[--ui-sac-thumb:rgba(0,_0,_0,_0.2)]` (index.css:7), `[--ui-sac-thumb-hover:rgba(0,_0,_0,_0.34)]` (index.css:8); biến: `--aui-focus` (index.css:14), `--aui-ease` (index.css:15).
- Motion: JS `điều khiển hiệu ứng` (index.tsx:159) + CSS/SVG `transition:` (index.css:65); `prefers-reduced-motion`: có nhánh (index.tsx:159; index.css:123).
- A11y: `aria-hidden`, `tabIndex`, `role`, `aria-label`, `aria-labelledby` (index.tsx:174,203–206); giá trị role: `region` (index.tsx:204).
- **Bằng chứng:** Chiều dài thumb có sàn min(24, track); vị trí được tính theo chiều dài nội dung có thể cuộn ([`index.tsx:73–77`](../../../herdview/vendor/tavrix/code/components/scroll-area/index.tsx#L73-L77)).
- **Fit (§2):** Đọc / Lấy bằng chứng — cuộn phần detail/report độc lập, không tạo viewport mới quanh xterm.

### `diff-timeline` — Diff Timeline

**components · pro · ready** | Cờ: chỉ demo | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/diff-timeline/`](../../../herdview/vendor/tavrix/code/components/diff-timeline/)): `index.css` 2; `index.tsx` 1168.
- Export (`index.tsx`): `DiffTimelineDemo`, `default` (→ DiffTimelineDemo) (index.tsx:1167–1168).
- Props chính (DiffTimelineDemo · default, index.tsx:1129): không có tham số props.
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-dtlc__mark` (index.tsx:58), `ui-dtlc__glyph` (index.tsx:109); Tailwind: —; biến: `--aui-surface` (index.css:1), `--brand-accent` (index.tsx:1020).
- Motion: JS `requestAnimationFrame` (index.tsx:1142) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-dtlc-pixel` (index.css:1); `prefers-reduced-motion`: có nhánh (index.tsx:340; index.css:1).
- A11y: `aria-hidden`, `aria-live`, `tabIndex`, `role`, `aria-label`, `aria-describedby`, `onFocus`, `onBlur`, `onKeyDown`, `onKeyDownCapture` (index.tsx:60,381,450–453,458,463–464,1156); giá trị role: `group`, `status`, `region` (index.tsx:451,666,790); phím: `ArrowRight`, `ArrowLeft`, `Home`, `End`, `Escape` (index.tsx:311,313,315,317,319).
- **Bằng chứng:** Dòng import PLANS từ @/lib/plans nằm trong thuộc tính text của entry kind:add, không phải import của module ([`index.tsx:1008–1011`](../../../herdview/vendor/tavrix/code/components/diff-timeline/index.tsx#L1008-L1011)).
- **Fit (§2):** Lấy bằng chứng / Duyệt/gộp — chỉ tham khảo cách gắn diff với mốc; viết mới từ Git, không cài package vì chữ trong diff mẫu.

### `notification-stack` — Notification Stack

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/notification-stack/`](../../../herdview/vendor/tavrix/code/components/notification-stack/)): `demo.css` 8; `demo.tsx` 43; `index.css` 212; `index.tsx` 239.
- Export (`index.tsx`): `NoticePattern`ᵀ, `Notice`ᵀ, `NotificationStackProps`ᵀ, `NotificationStack` (index.tsx:13,15,26,35).
- Export phụ (không phải API entry): `NotificationStackDemo` (demo.tsx:35), `default → NotificationStackDemo` (demo.tsx:43).
- Props chính (NotificationStack, index.tsx:35): `notices!`, `onDismiss?`, `className?` (index.tsx:27,29–30).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-nsc__card` (index.tsx:106), `ui-nsc__body` (index.tsx:120); Tailwind: `[--ui-nsc-card:var(--aui-surface,_#ffffff)]` (index.css:3), `[--ui-nsc-strong:var(--aui-ink,_#000000)]` (index.css:4); biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: CSS/SVG `transition:` (index.css:31); `prefers-reduced-motion`: có nhánh (index.css:175).
- A11y: `aria-label`, `aria-labelledby`, `aria-hidden`, `inert` (index.tsx:85,109–111); HTML: `button`, `a` (index.tsx:129,149).
- **Bằng chứng:** Mỗi lần notices thay đổi, item từng dismiss vẫn bị lọc bằng removed.current.has(n.id) ([`index.tsx:39–44`](../../../herdview/vendor/tavrix/code/components/notification-stack/index.tsx#L39-L44)).
- **Fit (§2):** Vận hành / Hành động — stack cho waiting/disconnected; id gồm host và request để dismiss host A không nuốt sự kiện host B.

### `rate-limit-planner` — Rate Limit Planner

**components · pro · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`components/rate-limit-planner/`](../../../herdview/vendor/tavrix/code/components/rate-limit-planner/)): `demo.css` 2; `demo.tsx` 68; `index.css` 2; `index.tsx` 991.
- Export (`index.tsx`): `h`, `RateLimitPlanner`, `default` (→ RateLimitPlanner) (index.tsx:989–991).
- Export phụ (không phải API entry): `RateLimitPlannerDemo` (demo.tsx:67), `default → RateLimitPlannerDemo` (demo.tsx:68).
- Props chính (RateLimitPlanner, index.tsx:141): `runs~`, `defaultRuns?`, `onRunsChange~`, `limit~`, `buffer?`, `startHour?`, `checkpoint~`, `now~`, `today?`, `actual~`, `selected~`, `onSelectedChange~`, `title?`, `className~` (index.tsx:142–155).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-rlpc__mark` (index.tsx:94), `ui-rlpc__n` (index.tsx:480); Tailwind: —; biến: `--aui-blue` (index.tsx:30), `--aui-purple` (index.tsx:31).
- Motion: JS `requestAnimationFrame` (index.tsx:378) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-rlpc-sheen` (index.css:2); `prefers-reduced-motion`: có nhánh (index.tsx:369; index.css:2).
- A11y: `aria-hidden`, `focus`, `disabled`, `role`, `aria-label`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext`, `aria-disabled`, `aria-describedby`, `onFocus`, `onKeyDown`, `aria-haspopup`, `aria-expanded`, `onBlur`, `aria-live` (index.tsx:95,319,553,728–729,785–790,795–796,825–826,840,973); giá trị role: `group`, `slider`, `dialog` (index.tsx:728,777,837); phím: `Enter`, `Delete`, `Backspace`, `Escape` (index.tsx:444–445,845); HTML: `button`, `label`, `input` (index.tsx:549,848,852).
- **Bằng chứng:** Bắt đầu kéo lưu cả id và offset vào ref rồi bắt pointerId; đó là state của planner ([`index.tsx:433`](../../../herdview/vendor/tavrix/code/components/rate-limit-planner/index.tsx#L433)).
- **Fit (§2):** Vận hành — chỉ dùng làm mô phỏng tách biệt nếu có limit và usage thật; kéo kế hoạch không làm thay đổi quota host.

### `resizable` — Resizable

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/resizable/`](../../../herdview/vendor/tavrix/code/components/resizable/)): `demo.css` 67; `demo.tsx` 38; `index.css` 98; `index.tsx` 411.
- Export (`index.tsx`): `ResizablePanelGroupProps`ᵀ, `ResizablePanelProps`ᵀ, `ResizableHandleProps`ᵀ, `ResizablePanelGroup`, `ResizablePanel`, `ResizableHandle` (index.tsx:29,38,51,76,165,201).
- Export phụ (không phải API entry): `ResizableDemo` (demo.tsx:20).
- Props chính (ResizablePanelGroup, index.tsx:76): `direction?`, `onLayout?`, `keyboardStep?`, `className?`, `style?`, `children?`, `ref?` (index.tsx:31,33,35,76); còn kế thừa `ComponentPropsWithRef<"div">`.
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-rszc__grip` (index.tsx:326), `ui-rszc` (index.css:2); Tailwind: `[--ui-rszc-line:var(--aui-border,_rgba(0,_0,_0,_0.06))]` (index.css:3), `[--ui-rszc-line-active:rgba(0,_0,_0,_0.22)]` (index.css:4); biến: `--aui-border` (index.css:3), `--aui-surface` (index.css:5).
- Motion: CSS/SVG `transition:` (index.css:29); `prefers-reduced-motion`: có nhánh (index.css:77).
- A11y: `inert`, `focus`, `role`, `tabIndex`, `aria-orientation`, `aria-label`, `aria-controls`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `onKeyDown`, `aria-hidden` (index.tsx:190,231,307–308,310–315,323,326); giá trị role: `separator` (index.tsx:307); phím: `ArrowRight`, `ArrowLeft`, `ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter` (index.tsx:282–283,287,290).
- **Bằng chứng:** Group mặc định keyboardStep=5, thứ tự panel lấy từ các con trực tiếp có thuộc tính PANEL ([`index.tsx:76–89`](../../../herdview/vendor/tavrix/code/components/resizable/index.tsx#L76-L89)).
- **Fit (§2):** Shell — dùng cho vùng phụ desktop, không đổi split/header của terminal; có bố cục không kéo trên phone.

### `empty-state` — Empty State

**components · free · ready** | Cờ: — | Đề xuất: **dùng**.

- Nguồn (`wc -l`; thư mục [`components/empty-state/`](../../../herdview/vendor/tavrix/code/components/empty-state/)): `demo.css` 53; `demo.tsx` 69; `index.css` 86; `index.tsx` 76.
- Export (`index.tsx`): `HugeIcon`ᵀ, `EmptyStateProps`ᵀ, `EmptyState` (index.tsx:13,15,30).
- Export phụ (không phải API entry): `EmptyStateDemo` (demo.tsx:33), `default → EmptyStateDemo` (demo.tsx:69).
- Props chính (EmptyState, index.tsx:30): `title!`, `text?`, `action?`, `icon?`, `bare?`, `tall?`, `className?` (index.tsx:17,19,21,23,25,27,30); còn kế thừa `ComponentPropsWithRef<"div">`.
- Import ngoài React/relative: —; cạnh relative sang thư mục khác: `../button` (demo.tsx:6).
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-estc__icon` (index.tsx:36), `ui-estc__title` (index.tsx:40); Tailwind: `[--ui-estc-title:var(--aui-ink,_#000000)]` (index.css:3), `[--ui-estc-text:var(--aui-muted,_rgba(0,_0,_0,_0.45))]` (index.css:4); biến: `--aui-ink` (index.css:3), `--aui-muted` (index.css:4).
- Motion: không thấy; `prefers-reduced-motion`: không thấy nhánh trong nguồn chính.
- A11y: `aria-hidden`, `focusable` (index.tsx:36,55).
- **Bằng chứng:** Icon mặc định là FILE; bare và tall được phản ánh thành hai data-attribute độc lập ([`index.tsx:30–35`](../../../herdview/vendor/tavrix/code/components/empty-state/index.tsx#L30-L35)).
- **Fit (§2):** Kết nối / Tìm / Lấy bằng chứng — một lý do và một bước tiếp theo qua action; tách chưa tải, rỗng thật và mất host.

## screens

### `app-shell-flat` — App Shell Flat

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/app-shell-flat/`](../../../herdview/vendor/tavrix/code/screens/app-shell-flat/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Shell — không có layout để nhập; giữ grid kit và frame đã duyệt thay vì dựa vào ảnh màn.

### `app-shell` — App Shell Inset

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/app-shell/`](../../../herdview/vendor/tavrix/code/screens/app-shell/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Shell / phone — cần surface điều hướng từ shell thật, resizable và Menu; không có AppShell vendor.

### `assistant-home` — AI Chat / Start

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/assistant-home/`](../../../herdview/vendor/tavrix/code/screens/assistant-home/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Hành động — trang cần bạn phải ghép decision-inbox với dữ liệu thật; không có home sẵn.

### `assistant-overview` — AI Chat / Overview

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/assistant-overview/`](../../../herdview/vendor/tavrix/code/screens/assistant-overview/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Học — nếu cần tổng quan, viết từ change-summary/stat-card và mốc lần xem; entry không có implementation.

### `agent-chat` — AI Chat / Agents

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-chat/`](../../../herdview/vendor/tavrix/code/screens/agent-chat/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Hành động — phải ghép composer theo ngữ cảnh đích và stream; không có màn chat sẵn để nối PTY.

### `agent-chat-rail` — AI Chat / Double Sidebar

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-chat-rail/`](../../../herdview/vendor/tavrix/code/screens/agent-chat-rail/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Shell / Giao — viết rail theo host/workflow cho desktop và sheet cho phone; không có rail trong file.

### `agent-chat-progress` — AI Chat / Progress

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-chat-progress/`](../../../herdview/vendor/tavrix/code/screens/agent-chat-progress/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Lấy bằng chứng — viết phân biệt progress/report từ response-stream và StatusPill; không có nguồn màn này.

### `agent-run` — AI Chat / Run

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-run/`](../../../herdview/vendor/tavrix/code/screens/agent-run/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Đọc / Vận hành — cần detail thật từ run-inspector hoặc kit; màn không mở được run nào.

### `files` — Folders / Overview

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/files/`](../../../herdview/vendor/tavrix/code/screens/files/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Đọc — mặt Files của pane phải viết trên tree-view/code-block và kiểm act; không có browser tệp ở đây.

### `folder` — Folders / Detail

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/folder/`](../../../herdview/vendor/tavrix/code/screens/folder/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Tìm / Đọc — ghép breadcrumb, tree-view và EmptyState theo host/cwd; không có màn thư mục.

### `integrations` — Integrations

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/integrations/`](../../../herdview/vendor/tavrix/code/screens/integrations/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Kết nối — tự làm HostMenu + stepper-form dựa vào handshake Gate, không nhập màn trống.

### `ai-chat-revenue` — AI Chat / Revenue Analyst

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/ai-chat-revenue/`](../../../herdview/vendor/tavrix/code/screens/ai-chat-revenue/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Không dùng — không có code và chat doanh thu không giải quyết hành trình Herdview.

### `ai-chat-spend` — AI Chat / Spend Planner

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/ai-chat-spend/`](../../../herdview/vendor/tavrix/code/screens/ai-chat-spend/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Không dùng — không có code lẫn nguồn chi phí bắt buộc cho hành trình vận hành.

### `ai-chat-agents` — AI Chat / Agent Run

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/ai-chat-agents/`](../../../herdview/vendor/tavrix/code/screens/ai-chat-agents/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Giao — nếu cần thread của agent phải viết theo request/worker; không có màn để suy contract.

### `crm` — CRM

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/crm/`](../../../herdview/vendor/tavrix/code/screens/crm/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Không dùng — màn CRM rỗng, Herdview theo workflow/pane chứ không quản khách hàng.

### `kanban` — Kanban Board

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/kanban/`](../../../herdview/vendor/tavrix/code/screens/kanban/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Hành động / Giao — dựa agent-inbox hoặc task-board đã có code; tự viết lane có nghĩa đúng, không nhập screen.

### `workflow-builder` — Workflow Builder

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/workflow-builder/`](../../../herdview/vendor/tavrix/code/screens/workflow-builder/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Giao — thay bằng form brief có điều kiện mở lại; không có editor workflow dùng lại.

### `agent-orchestration` — Agent / Orchestration

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-orchestration/`](../../../herdview/vendor/tavrix/code/screens/agent-orchestration/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Giao — viết bề mặt quan sát parent/worker từ agent-tree; không có màn điều phối hay RPC phát sinh.

### `agent-thread` — Agent / Thread

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-thread/`](../../../herdview/vendor/tavrix/code/screens/agent-thread/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Giao / Lấy bằng chứng — ghép thread có ID report và trạng thái cắt; screen không có code.

### `agent-tool-calls` — Agent / Tool Calls

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-tool-calls/`](../../../herdview/vendor/tavrix/code/screens/agent-tool-calls/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Lấy bằng chứng — ghép tool-call-card theo request có kiểm redaction; không có màn log sẵn.

### `inbox` — Agent / Inbox

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/inbox/`](../../../herdview/vendor/tavrix/code/screens/inbox/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Hành động — xây inbox trên decision-inbox/kit với đích và quyền thật; không có screen để import.

### `prompt-explorer` — AI Search / Prompt Explorer

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/prompt-explorer/`](../../../herdview/vendor/tavrix/code/screens/prompt-explorer/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Giao — nếu cần tìm brief mẫu dùng prompt-library rồi lưu nháp; explorer này rỗng.

### `agent-inbox-board` — Agent / Inbox Board

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-inbox-board/`](../../../herdview/vendor/tavrix/code/screens/agent-inbox-board/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Giao / phone — ghép board và list từ component agent-inbox; không coi tên screen là triển khai.

### `brand-regions` — AI Search / Regions

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/brand-regions/`](../../../herdview/vendor/tavrix/code/screens/brand-regions/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Không dùng — không có code; vùng thương hiệu không phải định danh host.

### `agent-analytics` — Agent / Model Usage

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-analytics/`](../../../herdview/vendor/tavrix/code/screens/agent-analytics/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Học — ghép stat-card/trend-chart chỉ với event đo thật; không có màn analytics.

### `agent-handoffs` — Agent Run / Handoffs

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-handoffs/`](../../../herdview/vendor/tavrix/code/screens/agent-handoffs/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Giao — viết lịch sử bàn giao theo host/workflow/worker/request, có thể dựa agent-handoff named export; screen trống.

### `agents` — Agent / Agents

**screens · pro · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`screens/agents/`](../../../herdview/vendor/tavrix/code/screens/agents/)): `index.css` 5; `index.tsx` 77.
- Export (`index.tsx`): `Agent`ᵀ, `AgentsProps`ᵀ, `default` (→ Agents) (index.tsx:6,12,38).
- Props chính (Agents · default, index.tsx:38): `agents?`, `defaultView?`, `defaultOpen?`, `onPause?`, `onMessage?`, `onCreate?`, `onNavigate?`, `loading?`, `empty?`, `className?` (index.tsx:13–16).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `agents-model` (index.tsx:35), `agents-apps` (index.tsx:36); Tailwind: —; biến: `--ag-bg` (index.css:1).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes agents-enter` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `aria-label`, `focus`, `aria-current`, `role`, `aria-selected`, `tabIndex`, `onKeyDown`, `aria-checked`, `aria-expanded`, `aria-live`, `aria-labelledby`, `autoFocus`, `disabled` (index.tsx:33,36,54,69–70,73–75); giá trị role: `tablist`, `tab`, `radiogroup`, `radio`, `img` (index.tsx:70,73); phím: `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `Enter` (index.tsx:61,75); HTML: `button`, `kbd`, `nav`, `dialog` (index.tsx:69,75).
- **Bằng chứng:** Mặc định mở id builder ở view grid; counts được tính riêng theo status từ tập agent ([`index.tsx:38–52`](../../../herdview/vendor/tavrix/code/screens/agents/index.tsx#L38-L52)).
- **Fit (§2):** Giao / Vận hành — tham khảo filter riêng idle/working, truyền roster thật, bỏ nav và model mẫu; không làm shell thứ hai.

### `agent-run-detail` — Agent / Run Detail

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-run-detail/`](../../../herdview/vendor/tavrix/code/screens/agent-run-detail/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Lấy bằng chứng — cần EvidencePanel nguồn, hash, HEAD và suite bỏ qua; không có run detail trong file.

### `agent-tasks` — Agent / Tasks

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-tasks/`](../../../herdview/vendor/tavrix/code/screens/agent-tasks/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Giao — dùng danh sách task có đích và trạng thái từ contract; màn này không định nghĩa API task.

### `agent-memory` — Agent / Memory

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-memory/`](../../../herdview/vendor/tavrix/code/screens/agent-memory/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Học — nếu cần Notes viết kho riêng; màn rỗng không chứng minh khả năng đọc memory agent.

### `agent-permissions` — Agent / Permissions

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-permissions/`](../../../herdview/vendor/tavrix/code/screens/agent-permissions/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Kết nối — tự hiện scope read/act và ai được duyệt; không có screen quản quyền để dùng.

### `agent-usage` — Agent / Usage

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-usage/`](../../../herdview/vendor/tavrix/code/screens/agent-usage/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Vận hành / Học — chỉ ghép usage-meter khi có dữ liệu; màn trống không phải nguồn usage.

### `agent-activity` — Agent / Activity

**screens · pro · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`screens/agent-activity/`](../../../herdview/vendor/tavrix/code/screens/agent-activity/)): `index.css` 3; `index.tsx` 71.
- Export (`index.tsx`): `ActivityApp`ᵀ, `ActivityItem`ᵀ, `AgentActivityProps`ᵀ, `default` (→ AgentActivity) (index.tsx:6–8,36).
- Props chính (AgentActivity · default, index.tsx:36): `apps?`, `items?`, `defaultSelected?`, `onUndo?`, `onOpenTask?`, `onSelect?`, `onNavigate?`, `loading?`, `empty?`, `className?` (index.tsx:8).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `aa-gmail` (index.tsx:11), `aa-slack` (index.tsx:13); Tailwind: —; biến: `--aa-bg` (index.css:1).
- Motion: CSS/SVG `animation:`, `@keyframes aa-enter` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `focus`, `onKeyDown`, `aria-label`, `aria-current`, `role`, `aria-selected`, `aria-live` (index.tsx:58,65–67,69); giá trị role: `tablist`, `tab` (index.tsx:67); phím: `Escape`, `ArrowDown`, `ArrowUp`, `ArrowRight`, `ArrowLeft` (index.tsx:58,61,67); HTML: `button`, `kbd`, `nav`, `label` (index.tsx:66–67).
- **Bằng chứng:** defaultSelected là a1, đồng hồ refresh mỗi 30 giây, danh sách còn trộn cờ undone local với item ([`index.tsx:36–45`](../../../herdview/vendor/tavrix/code/screens/agent-activity/index.tsx#L36-L45)).
- **Fit (§2):** Lấy bằng chứng / Học — bề mặt feed theo thời gian, cần thay items mẫu, khoá selection theo request và bỏ Undo local.

### `agent-schedules` — Agent / Schedules

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-schedules/`](../../../herdview/vendor/tavrix/code/screens/agent-schedules/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Phát hành — nếu cần lịch, viết checklist/timeline có bước đang chờ; màn này không lập lịch.

### `agent-skills` — Agent / Skills

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/agent-skills/`](../../../herdview/vendor/tavrix/code/screens/agent-skills/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Giao — cần liệt kê capability thật theo worker nếu contract có; không có màn kỹ năng.

### `analytics` — Analytics

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/analytics/`](../../../herdview/vendor/tavrix/code/screens/analytics/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Học — dùng change-summary với series có mốc, chưa biết thì giữ rỗng; không thể dùng màn analytics này.

### `onboarding` — Onboarding

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/onboarding/`](../../../herdview/vendor/tavrix/code/screens/onboarding/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Kết nối — viết wizard local/HTTPS/Gate trên stepper-form; không có flow onboarding sẵn.

### `onboarding-website` — Onboarding / Website

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/onboarding-website/`](../../../herdview/vendor/tavrix/code/screens/onboarding-website/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Kết nối — nếu cần nhập endpoint, dùng text-field có validate; screen này không thực hiện kết nối.

### `onboarding-brand` — Onboarding / Brand

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/onboarding-brand/`](../../../herdview/vendor/tavrix/code/screens/onboarding-brand/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Không dùng — không có code và cấu hình thương hiệu không phải bước pair host.

### `onboarding-tone` — Onboarding / Tone

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/onboarding-tone/`](../../../herdview/vendor/tavrix/code/screens/onboarding-tone/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Không dùng — không có code; chọn giọng thương hiệu không phải scope hay ý định gửi pane.

### `onboarding-ready` — Onboarding / Ready

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/onboarding-ready/`](../../../herdview/vendor/tavrix/code/screens/onboarding-ready/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Kết nối — viết bước cuối theo inventory và scope thực, không hiện ready vì đã đi hết form; màn rỗng.

### `evals` — Evals

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/evals/`](../../../herdview/vendor/tavrix/code/screens/evals/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Lấy bằng chứng — viết bảng suite, hash và kết quả bị bỏ qua; không có màn eval để đánh dấu pass.

### `settings-preferences` — Settings / Preferences

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/settings-preferences/`](../../../herdview/vendor/tavrix/code/screens/settings-preferences/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Shell / Đọc — dùng kit Field/Select cho tuỳ chọn có hiệu lực; không có màn tuỳ chọn.

### `settings-notifications` — Settings / Notifications

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/settings-notifications/`](../../../herdview/vendor/tavrix/code/screens/settings-notifications/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Vận hành — viết tuỳ chọn theo nguồn waiting/disconnected, không tự sinh nguồn lỗi; không có màn vendor.

### `settings-privacy` — Settings / Privacy

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/settings-privacy/`](../../../herdview/vendor/tavrix/code/screens/settings-privacy/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Kết nối — viết giải thích lưu credential ở đâu và forget local khác revoke; màn rỗng.

### `settings-subscription` — Settings / Billing

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/settings-subscription/`](../../../herdview/vendor/tavrix/code/screens/settings-subscription/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Không dùng — không có code; hạn cửa sổ HTTPS không phải trạng thái thuê bao.

### `settings-general` — Settings / General

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/settings-general/`](../../../herdview/vendor/tavrix/code/screens/settings-general/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Shell — Settings dùng nhóm field/section header hiện có; không import được màn chung này.

### `settings-profile` — Settings / Profile

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/settings-profile/`](../../../herdview/vendor/tavrix/code/screens/settings-profile/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Kết nối — nếu cần bề mặt danh tính, hiện đúng host/thiết bị từ app; không có profile screen.

### `settings-members` — Settings / Teams

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/settings-members/`](../../../herdview/vendor/tavrix/code/screens/settings-members/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Giao — worker/cha không phải member của SaaS; không có màn hay contract phân quyền nhóm.

### `settings-models` — Settings / Models

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/settings-models/`](../../../herdview/vendor/tavrix/code/screens/settings-models/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Giao — chỉ chọn model được cha cho phép qua field/picker mới; không có settings screen.

### `settings-security` — Settings / Security

**screens · pro · waiting** | Cờ: rỗng | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`screens/settings-security/`](../../../herdview/vendor/tavrix/code/screens/settings-security/)): `index.tsx` 0.
- Export / props / import ngoài / CSS / a11y: —. Motion: `none`; reduced-motion: không có code. **Bằng chứng:** index.tsx: mỗi file đúng 0 B; không có dòng nào để trích.
- **Fit (§2):** Vận hành / Kết nối — viết trạng thái deadline/scope thật; không có màn bảo mật và không suy quyền từ tên.

## blocks

### `client-context` — Client Context

**blocks · pro · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`blocks/client-context/`](../../../herdview/vendor/tavrix/code/blocks/client-context/)): `index.css` 1; `index.tsx` 1791.
- Export (`index.tsx`): `ClientContext` (← ne), `defaultClients` (← a), `defaultPeople` (← i), `default` (→ ne) (index.tsx:1789–1791).
- Props chính (ClientContext, index.tsx:286): `clients?`, `me?`, `onAddContext?`, `onCreateClient?`, `className?` (index.tsx:287–291).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-cxc__head` (index.tsx:530), `ui-cxc__who` (index.tsx:535); Tailwind: —; biến: `--aui-focus` (index.css:1), `--ui-cxc-card` (index.tsx:1645).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-cxc-breathe` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `focus`, `keydown`, `aria-label`, `aria-hidden`, `aria-haspopup`, `aria-expanded`, `onKeyDown`, `role`, `aria-selected`, `tabIndex`, `autoFocus`, `disabled`, `aria-pressed`, `aria-controls`, `aria-labelledby`, `aria-activedescendant`, `inert`, `aria-checked`, `alt` (index.tsx:348,357,565,570,590–592,605,614–615,649,659,703,771,892,945,1145,1339,1563); giá trị role: `listbox`, `option`, `tablist`, `tab`, `tabpanel`, `switch` (index.tsx:605,613,738,769,891,1338); phím: `Escape`, `ArrowDown`, `ArrowUp`, `Home`, `End`, `Tab`, `ArrowRight`, `ArrowLeft`, `Enter` (index.tsx:348,370,374,378,380,385,743,745,927); HTML: `button`, `form`, `input`, `label` (index.tsx:561,642,648,786).
- **Bằng chứng:** Component nhận clients và me riêng, tách onAddContext khỏi onCreateClient ([`index.tsx:286–294`](../../../herdview/vendor/tavrix/code/blocks/client-context/index.tsx#L286-L294)).
- **Fit (§2):** Giao — mượn cách tổ chức các tab ngữ cảnh cho brief; thay toàn bộ client CRM bằng host/worktree/request thật.

### `invoice-credit` — Invoice & Credit Note

**blocks · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`blocks/invoice-credit/`](../../../herdview/vendor/tavrix/code/blocks/invoice-credit/)): `demo.css` 2; `index.css` 1; `index.tsx` 553.
- Export (`index.tsx`): `Party`ᵀ, `InvoiceLine`ᵀ, `InvoiceCreditProps`ᵀ, `InvoiceCredit`, `default` (→ InvoiceCreditDemo) (index.tsx:15,20,29,228,521).
- Props chính (InvoiceCredit, index.tsx:228): `seller?`, `buyer?`, `invoiceNo?`, `creditNo?`, `invoiceDate?`, `dueDate?`, `period?`, `lines?`, `currency?`, `onIssue?`, `className?` (index.tsx:30–40).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-ivc__brand` (index.tsx:110), `ui-ivc__logo` (index.tsx:111); Tailwind: —; biến: `--aui-focus` (index.css:2).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-ivc-fade` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `aria-hidden`, `aria-label`, `disabled`, `onFocus`, `onBlur`, `onKeyDown`, `focus`, `role`, `aria-selected`, `aria-controls`, `tabIndex`, `aria-description`, `aria-labelledby`, `inert`, `aria-checked` (index.tsx:102,205–206,208,210,214,249,309,316–318,337,356,358,468); giá trị role: `tablist`, `tab`, `tabpanel`, `checkbox` (index.tsx:309,314,355,467); phím: `Enter`, `Escape`, `ArrowRight`, `ArrowDown`, `ArrowLeft`, `ArrowUp`, `Home`, `End` (index.tsx:215–216,256,258,260,262); HTML: `label`, `input`, `button`, `a` (index.tsx:199,202,311,365).
- **Bằng chứng:** API nhận invoiceNo và creditNo riêng, kèm các dòng hoá đơn, currency và onIssue ([`index.tsx:228–244`](../../../herdview/vendor/tavrix/code/blocks/invoice-credit/index.tsx#L228-L244)).
- **Fit (§2):** Không dùng — lập credit note không phải hoàn tác merge; không nhập UI tiền tệ vào lịch sử phát hành.

### `logo-marquee` — Logo Marquee

**blocks · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`blocks/logo-marquee/`](../../../herdview/vendor/tavrix/code/blocks/logo-marquee/)): `demo.tsx` 25; `index.css` 185; `index.tsx` 414.
- Export (`index.tsx`): `MarqueeLogo`ᵀ, `LogoMarqueeProps`ᵀ, `LogoMarquee` (index.tsx:17,32,99).
- Export phụ (không phải API entry): `LogoMarqueeDemo` (demo.tsx:18).
- Props chính (LogoMarquee, index.tsx:99): `logos!`, `speed?`, `direction?`, `rows?`, `gap?`, `pauseOnHover?`, `grayscale?`, `labels?`, `label?`, `className?` (index.tsx:33,35,37,39,41,43,45,47,49–50).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-lmc__mark` (index.tsx:90), `ui-lmc__tile` (index.tsx:91); Tailwind: `[--ui-lmc-focus:var(--aui-focus,_rgba(0,_96,_226,_0.7))]` (index.css:5), `[--ui-lmc-h:24px]` (index.css:6); biến: `--aui-muted` (index.css:3), `--aui-focus` (index.css:5).
- Motion: JS `requestAnimationFrame` (index.tsx:199) + CSS/SVG `transition:` (index.css:73); `prefers-reduced-motion`: có nhánh (index.tsx:135; index.css:167).
- A11y: `alt`, `aria-hidden`, `tabIndex`, `onFocus`, `focus`, `role`, `aria-label`, `onKeyDown`, `onBlur`, `inert` (index.tsx:87,90,305–306,328,349–350,353,363,402); giá trị role: `region` (index.tsx:349); phím: `ArrowLeft`, `ArrowRight` (index.tsx:321); HTML: `a` (index.tsx:301).
- **Bằng chứng:** Nhánh hai hàng chia logo theo chỉ số chẵn/lẻ; có media query cho reduced motion ([`index.tsx:125–136`](../../../herdview/vendor/tavrix/code/blocks/logo-marquee/index.tsx#L125-L136)).
- **Fit (§2):** Không dùng — băng logo chạy liên tục không giúp chọn host hay đọc evidence; giữ ngoài shell nóng.

### `metrics-dashboard` — Metrics Dashboard

**blocks · pro · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`blocks/metrics-dashboard/`](../../../herdview/vendor/tavrix/code/blocks/metrics-dashboard/)): `demo.css` 2; `demo.tsx` 47; `index.css` 2; `index.tsx` 456; `stat-card.css` 1; `stat-card.tsx` 186; `trend-chart.css` 1; `trend-chart.tsx` 441.
- Export (`index.tsx`): `MetricsRangeKey`ᵀ, `MetricsMetricKey`ᵀ, `MetricsDatum`ᵀ, `MetricsShare`ᵀ, `MetricsDashboardProps`ᵀ, `MetricsDashboard`, `default` (→ MetricsDashboard) (index.tsx:16–17,19,30,37,285,456).
- Export phụ (không phải API entry): `default → MetricsDashboardDemo` (demo.tsx:15), `StatCardProps` (stat-card.tsx:8), `StatCard` (stat-card.tsx:85), `TrendSeries` (trend-chart.tsx:8), `TrendChartProps` (trend-chart.tsx:15), `TrendChart` (trend-chart.tsx:142).
- Props chính (MetricsDashboard, index.tsx:285): `title?`, `site?`, `defaultRange?`, `defaultMetric?`, `onExport?`, `data?`, `products?`, `channels?`, `currency?`, `className?` (index.tsx:39,41,43,45,47,49,51,53,55–56).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule), `stat-card.css` (rule), `trend-chart.css` (rule); class: `ui-mdc__list` (index.tsx:254), `ui-mdc__list-head` (index.tsx:255); Tailwind: —; biến: `--aui-ink` (index.css:2), `--aui-surface` (stat-card.css:2).
- Motion: JS `requestAnimationFrame` (index.tsx:243) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-statc-sheen` (index.css:2; stat-card.css:2); `prefers-reduced-motion`: có nhánh (index.tsx:233; index.css:2; stat-card.tsx:31).
- A11y: `focus`, `aria-hidden`, `role`, `aria-label`, `onKeyDown`, `aria-checked`, `tabIndex`, `aria-live`, `aria-selected`, `aria-controls`, `aria-labelledby`, `aria-busy`, `onBlur` (index.tsx:221,276,336,343–344,367,394–395,404; stat-card.tsx:130; trend-chart.tsx:306); giá trị role: `radiogroup`, `radio`, `tablist`, `tab`, `tabpanel`, `switch`, `group`, `status` (index.tsx:336,342,372,392,404,427; trend-chart.tsx:299,395); phím: `ArrowRight`, `ArrowDown`, `ArrowLeft`, `ArrowUp`, `Home`, `End`, `Escape` (index.tsx:214–217; trend-chart.tsx:229); HTML: `button`, `label`, `input` (index.tsx:339,426–427).
- **Bằng chứng:** Dữ liệu mặc định dựng orders có hệ số random rồi tính revenue bằng orders × price ([`index.tsx:103–109`](../../../herdview/vendor/tavrix/code/blocks/metrics-dashboard/index.tsx#L103-L109)).
- **Fit (§2):** Học — tham khảo bố cục card + series, không đưa dashboard bán hàng vào sản phẩm; feed series đo thật.

### `pricing-plans` — Pricing Plans

**blocks · pro · waiting** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`blocks/pricing-plans/`](../../../herdview/vendor/tavrix/code/blocks/pricing-plans/)): `demo.css` 20; `demo.tsx` 13; `index.css` 2; `index.tsx` 75.
- Export (`index.tsx`): `PricingPlan`ᵀ, `PricingPlans` (index.tsx:5,54).
- Export phụ (không phải API entry): `default → PricingPlansDemo` (demo.tsx:11).
- Props chính (PricingPlans, index.tsx:54): `plans!`, `title?`, `subtitle?`, `onSelect?` (index.tsx:17–20).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-ppc__card` (index.tsx:35), `ui-ppc__name` (index.tsx:36); Tailwind: —; biến: `--aui-focus` (index.css:2).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-ppc-roll` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `aria-hidden`, `aria-label`, `aria-expanded`, `aria-controls`, `inert`, `role`, `focus`, `onKeyDown`, `aria-checked`, `tabIndex` (index.tsx:26,37,41–42,46,62,68,70); giá trị role: `img`, `radiogroup`, `radio` (index.tsx:46,68,70); phím: `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown` (index.tsx:58); HTML: `button` (index.tsx:39).
- **Bằng chứng:** CTA Start free trial gọi onSelect(plan, billing); hình integration lấy theo URL /pricing-plans/ ([`index.tsx:39–46`](../../../herdview/vendor/tavrix/code/blocks/pricing-plans/index.tsx#L39-L46)).
- **Fit (§2):** Không dùng — trial và so bảng giá không phải giải thích scope read/act.

### `task-board` — Task Board

**blocks · pro · waiting** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`blocks/task-board/`](../../../herdview/vendor/tavrix/code/blocks/task-board/)): `demo.css` 8; `demo.tsx` 27; `dialog.css` 15; `index.css` 2; `index.tsx` 71.
- Export (`index.tsx`): `TaskStatus`ᵀ, `TaskLabel`ᵀ, `TaskPerson`ᵀ, `Task`ᵀ, `TaskBoardProps`ᵀ, `TaskBoard` (index.tsx:7–11,20).
- Export phụ (không phải API entry): `default → TaskBoardDemo` (demo.tsx:24).
- Props chính (TaskBoard, index.tsx:20): `tasks!`, `statuses!`, `labels!`, `people!`, `path!`, `onChange!` (index.tsx:11).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `dialog.css` (rule), `index.css` (rule); class: `ui-tbc__prio` (index.tsx:14), `ui-tbc__status` (index.tsx:17); Tailwind: —; biến: `--aui-focus` (index.css:2), `--ui-tbc-scrim` (dialog.css:13).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-tbc-rise` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `aria-label`, `role`, `aria-hidden`, `focus`, `keydown`, `aria-current`, `aria-pressed`, `aria-expanded`, `autoFocus`, `onKeyDown` (index.tsx:14,17,55,60,65–66,68); giá trị role: `img`, `group` (index.tsx:14,66); phím: `Escape` (index.tsx:59); HTML: `nav`, `button`, `label`, `input` (index.tsx:65–66).
- **Bằng chứng:** Card đã chọn được tra bằng task.key và mở qua showModal; tìm lọc trên cả key lẫn title ([`index.tsx:32–37`](../../../herdview/vendor/tavrix/code/blocks/task-board/index.tsx#L32-L37)).
- **Fit (§2):** Giao — board theo statuses thật, nhưng caller phải sở hữu onChange; không biến chuyển cột thành merge/act.

### `testimonial-wall` — Testimonial Wall

**blocks · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`blocks/testimonial-wall/`](../../../herdview/vendor/tavrix/code/blocks/testimonial-wall/)): `demo.css` 29; `demo.tsx` 29; `index.css` 220; `index.tsx` 471.
- Export (`index.tsx`): `Testimonial`ᵀ, `TestimonialWallProps`ᵀ, `TestimonialWall` (index.tsx:20,36,122).
- Export phụ (không phải API entry): `default → TestimonialWallDemo` (demo.tsx:19).
- Props chính (TestimonialWall, index.tsx:122): `items!`, `columns?`, `speed?`, `pauseOnHover?`, `label?`, `className?` (index.tsx:37,39,41,43,45,47).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-twc__avatar` (index.tsx:102), `ui-twc__item` (index.tsx:339); Tailwind: `[--ui-twc-card:var(--aui-surface,_#ffffff)]` (index.css:3), `[--ui-twc-title:var(--aui-ink,_#000000)]` (index.css:4); biến: `--aui-surface` (index.css:3), `--aui-ink` (index.css:4).
- Motion: JS `requestAnimationFrame` (index.tsx:234) + CSS/SVG `transition:` (index.css:80); `prefers-reduced-motion`: có nhánh (index.tsx:152; index.css:197).
- A11y: `alt`, `aria-hidden`, `tabIndex`, `onFocus`, `role`, `aria-label`, `onBlur`, `inert` (index.tsx:104,113,342–343,346,417,444); giá trị role: `img`, `region` (index.tsx:346,386).
- **Bằng chứng:** Grid tường có data-static theo reduced và data-empty theo items.length, không có khái niệm verdict ([`index.tsx:388–392`](../../../herdview/vendor/tavrix/code/blocks/testimonial-wall/index.tsx#L388-L392)).
- **Fit (§2):** Không dùng — lời chứng thực tự cuộn không phải report/verify; không đưa hiệu ứng lên phone Workbench.

### `agent-overview` — Agent Overview

**blocks · pro · pending** | Cờ: gãy (BROKEN.json:2) | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`blocks/agent-overview/`](../../../herdview/vendor/tavrix/code/blocks/agent-overview/)): `cards/agent-time-split.js` 2; `cards/jsx-shim.js` 2; `cards/latency-range.js` 2; `cards/react-shim.js` 2; `cards/run-transit.js` 2; `cards/run-window.js` 2; `cards/token-budget.js` 2; `cards/tool-activity.js` 2; `index.css` 1; `index.tsx` 170.
- Export (`index.tsx`): `AgentOverviewProps`ᵀ, `AgentOverview`, `default` (→ AgentOverviewDemo) (index.tsx:15,28,98).
- Export phụ (không phải API entry): `AgentTimeSplit` (cards/agent-time-split.js:2), `t` (cards/jsx-shim.js:2), `LatencyRange` (cards/latency-range.js:2), `t` (cards/react-shim.js:2), `RunTransit` (cards/run-transit.js:2), `RunWindow` (cards/run-window.js:2), `TokenBudget` (cards/token-budget.js:2), `ToolActivity` (cards/tool-activity.js:2).
- Props chính (AgentOverview, index.tsx:28): `title?`, `subtitle?`, `activity?`, `timeSplit?`, `budget?`, `latency?`, `transit?`, `window?`, `className?` (index.tsx:16–24).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); style trong TSX (cards/agent-time-split.js:2); class: `ui-aovc__head` (index.tsx:32), `ui-aovc__title` (index.tsx:33); Tailwind: —; biến: `--aui-ink` (cards/agent-time-split.js:2), `--ui-atsc-c` (cards/agent-time-split.js:2).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-atsc-grow` (cards/agent-time-split.js:2); `prefers-reduced-motion`: có nhánh (cards/agent-time-split.js:2).
- A11y: `aria-label`, `aria-hidden`, `tabIndex`, `onFocus`, `onBlur`, `role`, `aria-describedby`, `onKeyDown`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext` (index.tsx:30; cards/agent-time-split.js:2; cards/latency-range.js:2; cards/run-transit.js:2; cards/run-window.js:2); giá trị role: `group`, `tooltip`, `progressbar`, `slider` (cards/latency-range.js:2; cards/run-transit.js:2; cards/run-window.js:2); phím: `ArrowLeft`, `ArrowRight`, `Home`, `End`, `Escape`, `ArrowDown`, `ArrowUp` (cards/latency-range.js:2; cards/run-window.js:2); HTML: `button` (cards/agent-time-split.js:2).
- **Bằng chứng:** Card shim bọc import namespace React vào hàm export t; đây là shim của capture, không phải package npm cần bổ sung ([`cards/react-shim.js:1–2`](../../../herdview/vendor/tavrix/code/blocks/agent-overview/cards/react-shim.js#L1-L2)).
- **Fit (§2):** Vận hành — không nhập block ngoài module graph; nếu cần chọn riêng tool-activity, latency-range, run-window và cấp dữ liệu thật.

### `app-directory` — App Directory

**blocks · pro · pending** | Cờ: gãy (BROKEN.json:3) | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`blocks/app-directory/`](../../../herdview/vendor/tavrix/code/blocks/app-directory/)): `index.css` 1; `index.tsx` 981; `shim-jsx.js` 2; `shim-react.js` 2.
- Export (`index.tsx`): `AppDirectory` (← s), `defaultApps` (← C), `defaultCategories` (← x), `default` (→ s) (index.tsx:979–981).
- Props chính (AppDirectory, index.tsx:24): `title?`, `subtitle?`, `apps?`, `categories?`, `onToggle?`, `className?` (index.tsx:25–30).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-adc__tile-initial` (index.tsx:21), `ui-adc__card` (index.tsx:141); Tailwind: —; biến: `--aui-focus` (index.css:1), `--ui-adc-on-accent` (index.tsx:591).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-adc-in` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `focus`, `keydown`, `aria-label`, `htmlFor`, `aria-haspopup`, `aria-expanded`, `onKeyDown`, `role`, `aria-checked`, `tabIndex`, `aria-current`, `aria-live`, `aria-hidden`, `onBlur` (index.tsx:49,57,139,179,200–201,204,213,222–223,270,303,427,515); giá trị role: `menu`, `menuitemradio`, `img` (index.tsx:213,221,578); phím: `Escape`, `ArrowDown`, `ArrowUp`, `Home`, `End`, `Tab` (index.tsx:49,71,75,79,81,84); HTML: `a`, `label`, `input`, `button` (index.tsx:158,177,182,196).
- **Bằng chứng:** shim-jsx nhập react/jsx-runtime rồi export hàm t trả về cả namespace ([`shim-jsx.js:1–2`](../../../herdview/vendor/tavrix/code/blocks/app-directory/shim-jsx.js#L1-L2)).
- **Fit (§2):** Kết nối — không dùng block có shim bị chặn; dùng HostMenu/Picker với discovery thực, không đo trạng thái pair bằng toggle local.

### `kpi-board` — KPI Board

**blocks · pro · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`blocks/kpi-board/`](../../../herdview/vendor/tavrix/code/blocks/kpi-board/)): `demo.css` 2; `index.css` 1; `index.tsx` 607; `stat-card.css` 1; `stat-card.tsx` 186; `trend-chart.css` 1; `trend-chart.tsx` 441.
- Export (`index.tsx`): `KpiStat`ᵀ, `KpiOverview`ᵀ, `KpiFocus`ᵀ, `KpiPeriod`ᵀ, `KpiOption`ᵀ, `KpiAction`ᵀ, `KpiBoardProps`ᵀ, `KpiBoard`, `default` (→ KpiBoardDemo) (index.tsx:17,27,35,46–48,50,280,547).
- Export phụ (không phải API entry): `StatCardProps` (stat-card.tsx:8), `StatCard` (stat-card.tsx:85), `TrendSeries` (trend-chart.tsx:8), `TrendChartProps` (trend-chart.tsx:15), `TrendChart` (trend-chart.tsx:142).
- Props chính (KpiBoard, index.tsx:280): `data!`, `ranges?`, `range?`, `defaultRange?`, `onRangeChange?`, `segments?`, `segment?`, `defaultSegment?`, `onSegmentChange?`, `compareLabel?`, `currentLabel?`, `previousLabel?`, `formatMoney?`, `icon?`, `title?`, `setup?`, `action?`, `className?` (index.tsx:51–68).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule), `stat-card.css` (rule), `trend-chart.css` (rule); class: `ui-kbc__change` (index.tsx:174), `ui-kbc__pick` (index.tsx:236); Tailwind: —; biến: `--aui-surface` (index.css:2), `--aui-blue` (trend-chart.tsx:36).
- Motion: JS `requestAnimationFrame` (index.tsx:111) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-kbc-rise` (index.css:2); `prefers-reduced-motion`: có nhánh (index.tsx:87; index.css:2; stat-card.tsx:31).
- A11y: `aria-hidden`, `focus`, `onKeyDown`, `role`, `aria-label`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `onKeyUp`, `aria-selected`, `onKeyDownCapture`, `onFocusCapture`, `aria-busy`, `tabIndex`, `onBlur`, `aria-live` (index.tsx:122,206,236,240–245,247,260,589–590; stat-card.tsx:130; trend-chart.tsx:298,306,396); giá trị role: `combobox`, `listbox`, `option`, `status`, `group` (index.tsx:240,254,259,423; trend-chart.tsx:299); phím: `ArrowDown`, `ArrowUp`, `Enter`, `Escape`, `Home`, `End`, `Tab`, `ArrowLeft`, `ArrowRight` (index.tsx:211,217,224,230; trend-chart.tsx:224–225); HTML: `button` (index.tsx:237).
- **Bằng chứng:** Hàm sum biến giá trị không hữu hạn thành 0 trong phép cộng; wrapper không thể dùng nó để phân biệt dữ liệu thiếu ([`index.tsx:77–78`](../../../herdview/vendor/tavrix/code/blocks/kpi-board/index.tsx#L77-L78)).
- **Fit (§2):** Học — nếu cần phân đoạn/kỳ, tích hợp named KpiBoard với data thật thay default demo; giữ unknown trước khi tổng hợp.

### `run-inspector` — Run Inspector

**blocks · pro · waiting** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`blocks/run-inspector/`](../../../herdview/vendor/tavrix/code/blocks/run-inspector/)): `demo.tsx` 36; `index.css` 2; `index.tsx` 87.
- Export (`index.tsx`): `RunSpan`ᵀ, `RunInspectorProps`ᵀ, `RunInspector` (index.tsx:7,28,60).
- Export phụ (không phải API entry): `default → RunInspectorDemo` (demo.tsx:8).
- Props chính (RunInspector, index.tsx:60): `run!`, `supervisor?`, `now?`, `startedAt?`, `selected?`, `onSelectedChange?`, `call?`, `onCallChange?`, `formatCost?`, `className?` (index.tsx:29–38).
- Import ngoài React/relative: —; cạnh relative sang thư mục khác: `../../components/agent-tree` (index.tsx:4).
- CSS: `index.css` (rule); class: `ui-rinc__trace` (index.tsx:52), `ui-rinc__item` (index.tsx:56); Tailwind: —; biến: `--aui-surface` (index.css:2).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-rinc-sweep` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `role`, `aria-label`, `onKeyDown`, `aria-expanded`, `aria-controls`, `aria-hidden` (index.tsx:52,56); giá trị role: `list`, `listitem` (index.tsx:52,56); phím: `Escape` (index.tsx:56); HTML: `button` (index.tsx:56).
- **Bằng chứng:** Block đưa run vào AgentTree và chỉ đưa supervisor vào beside nếu có; người gọi không được giả một node cha ([`index.tsx:86`](../../../herdview/vendor/tavrix/code/blocks/run-inspector/index.tsx#L86)).
- **Fit (§2):** Lấy bằng chứng — khung detail run/call gắn request thật; bổ sung HEAD/hash/suite, không chỉ render cây agent.

### `revenue-chat` — Revenue Chat

**blocks · pro · pending** | Cờ: gãy (BROKEN.json:4) | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`blocks/revenue-chat/`](../../../herdview/vendor/tavrix/code/blocks/revenue-chat/)): `ArrowUpRight01Icon-C9pA22LI.js` 0; `ChartLineData02Icon-CL55iCL7.js` 0; `Copy01Icon-DrPxamgF.js` 0; `Download04Icon-C2-aGxK5.js` 0; `HugeiconsIcon-C2cDExRS.js` 0; `RefreshIcon-C_kyWUfS.js` 0; `ThumbsUpIcon-B82gm2BX.js` 0; `component.clean-BfuQo_-y.js` 92; `component.clean-CjA7w2hF.js` 44; `demo.css` 2; `demo.tsx` 75; `index-B5uIhTLw.js` 111; `index.css` 7; `index.tsx` 795; `jsx-runtime-CTsRTJUX.js` 0; `react-BkAXpnfr.js` 0.
- Export (`index.tsx`): `RevenueIcon`ᵀ, `TrendChartData`ᵀ, `ForecastChartData`ᵀ, `SplitChartData`ᵀ, `ChartData`ᵀ, `ChartFocus`ᵀ, `Kpi`ᵀ, `Answer`ᵀ, `UserTurn`ᵀ, `ChatTurn`ᵀ, `RevenueChatProps`ᵀ, `RevenueChat`, `default` (→ RevenueChat) (index.tsx:31,33,40,47,54,57–59,68–69,71,660,795).
- Export phụ (không phải API entry): `default → RevenueChatDemo` (demo.tsx:15).
- Props chính (RevenueChat, index.tsx:660): `onAsk?`, `turns?`, `loading?`, `empty?`, `className?` (index.tsx:73,75,77,79–80).
- Import ngoài React/relative: —; cạnh relative sang thư mục khác: `../../components/chat-composer`, `../../components/empty-state`, `../../components/skeleton`, `../../components/model-usage`, `../../components/trend-chart` (index.tsx:18–22).
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-rcb-mark` (index.tsx:178), `ui-rcb-askable` (index.tsx:369); Tailwind: —; biến: `--aui-blue` (index.tsx:222), `--aui-focus` (index.css:2).
- Motion: JS `setTimeout` (index.tsx:584) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-rcb-ask-in` (index.css:2); `prefers-reduced-motion`: có nhánh (index.tsx:170; index.css:2).
- A11y: `aria-hidden`, `focusable`, `focus`, `onKeyDown`, `role`, `aria-label`, `enterKeyHint`, `aria-busy`, `aria-live` (index.tsx:178,211,254,373,388–389,414,590,788); giá trị role: `dialog`, `status` (index.tsx:388,776); phím: `Escape`, `Enter` (index.tsx:299,305); HTML: `form`, `input`, `button` (index.tsx:401,408,629).
- **Bằng chứng:** Entry chunk hash tham chiếu các chunk như supabase-DZKEQN-e.js, không phải một dependency package mới khai báo ở index.tsx ([`index-B5uIhTLw.js:1–2`](../../../herdview/vendor/tavrix/code/blocks/revenue-chat/index-B5uIhTLw.js#L1-L2)).
- **Fit (§2):** Không dùng — bundle capture bị loại; đường chat doanh thu không phải bằng chứng release. Không thêm Supabase để cứu preview.

### `agent-gallery` — Agent Gallery

**blocks · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`blocks/agent-gallery/`](../../../herdview/vendor/tavrix/code/blocks/agent-gallery/)): `index.css` 0; `index.tsx` 376.
- Export (`index.tsx`): `GalleryItem`ᵀ, `AgentGalleryProps`ᵀ, `AgentGallery` (index.tsx:6,17,244).
- Props chính (AgentGallery, index.tsx:244): `title?`, `subtitle?`, `items?`, `defaultIndex?`, `className?` (index.tsx:18–22).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-agc__spark` (index.tsx:72), `ui-agc__avatar` (index.tsx:81); Tailwind: —; biến: `--aui-focus` (index.css:1).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-agc-fade` (index.css:1); `prefers-reduced-motion`: có nhánh (index.css:1).
- A11y: `aria-hidden`, `aria-label`, `inert`, `aria-roledescription`, `role`, `tabIndex`, `onKeyDown`, `aria-live` (index.tsx:51,97,309,316,318–319,356); giá trị role: `group` (index.tsx:316); phím: `ArrowRight`, `ArrowLeft`, `Home`, `End` (index.tsx:281,284,287,290); HTML: `ol`, `button` (index.tsx:157,337).
- **Bằng chứng:** Thẻ cách điểm hiện tại từ hai vị trí trở lên nhận data-far ([`index.tsx:329–331`](../../../herdview/vendor/tavrix/code/blocks/agent-gallery/index.tsx#L329-L331)).
- **Fit (§2):** Không dùng cho Tìm — carousel khoảng cách với thẻ đang mở che bớt đích; roster/list có tên host phù hợp hơn.

### `mission-control` — Mission Control

**blocks · pro · waiting** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`blocks/mission-control/`](../../../herdview/vendor/tavrix/code/blocks/mission-control/)): `demo.css` 2; `demo.tsx` 164; `index.css` 2; `index.tsx` 171.
- Export (`index.tsx`): `MissionFilter`ᵀ, `MissionEvent`ᵀ, `MissionControlProps`ᵀ, `default` (→ MissionControl) (index.tsx:10,12,23,64).
- Export phụ (không phải API entry): `default → MissionControlDemo` (demo.tsx:100).
- Props chính (MissionControl · default, index.tsx:64): `agents!`, `events!`, `since!`, `now?`, `filter?`, `onFilterChange?`, `onResolve?`, `className?` (index.tsx:24–31).
- Import ngoài React/relative: —; cạnh relative sang thư mục khác: `../../components/agent-fleet`, `../../components/agent-inbox`, `../../components/agent-recap` (index.tsx:5–7).
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-mcc__bar` (index.tsx:133), `ui-mcc__title` (index.tsx:134); Tailwind: —; biến: `--aui-ink` (index.css:2).
- Motion: CSS/SVG `transition:` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `focus`, `aria-label`, `role`, `aria-checked`, `tabIndex`, `onKeyDown` (index.tsx:128,132,135,141–142,145); giá trị role: `radiogroup`, `radio` (index.tsx:135,140); phím: `ArrowRight`, `ArrowDown`, `ArrowLeft`, `ArrowUp`, `Home`, `End` (index.tsx:123–124); HTML: `button` (index.tsx:137).
- **Bằng chứng:** Bộ đếm waiting tính cả agent có status failed lẫn waiting ([`index.tsx:89–91`](../../../herdview/vendor/tavrix/code/blocks/mission-control/index.tsx#L89-L91)).
- **Fit (§2):** Vận hành — tham khảo cách ghép nhiều panel, không nhập đường cập nhật local làm quyết định; failed và waiting phải giữ nghĩa riêng.

### `mission-timeline` — Mission Timeline

**blocks · pro · waiting** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`blocks/mission-timeline/`](../../../herdview/vendor/tavrix/code/blocks/mission-timeline/)): `demo.css` 2; `demo.tsx` 161; `index.css` 2; `index.tsx` 71.
- Export (`index.tsx`): `default` (→ MissionTimeline) (index.tsx:34).
- Export phụ (không phải API entry): `default → MissionTimelineDemo` (demo.tsx:98).
- Props chính (MissionTimeline · default, index.tsx:34): `agents!`, `events!`, `since!`, `now?`, `className?` (index.tsx:24–28).
- Import ngoài React/relative: —; cạnh relative sang thư mục khác: `../../components/agent-lanes`, `../../components/agent-inbox`, `../../components/agent-recap`, `../../components/agent-fleet`, `../mission-control` (index.tsx:5–9).
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-mtc__recap` (index.tsx:60), `ui-mtc__grid` (index.tsx:61); Tailwind: —; biến: `--aui-ink` (index.css:2).
- Motion: CSS/SVG `transition:` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `aria-label` (index.tsx:59).
- **Bằng chứng:** Block cấp cho AgentInbox một lane needs và callback approve đổi trạng thái sang running ([`index.tsx:66`](../../../herdview/vendor/tavrix/code/blocks/mission-timeline/index.tsx#L66)).
- **Fit (§2):** Giao / Lấy bằng chứng — tham khảo timeline đối chiếu inbox, bỏ cập nhật mô phỏng khi dùng workflow thật.

### `live-session` — Live Session

**blocks · pro · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`blocks/live-session/`](../../../herdview/vendor/tavrix/code/blocks/live-session/)): `demo.css` 2; `demo.tsx` 442; `index.css` 2; `index.tsx` 225.
- Export (`index.tsx`): `LiveSessionAgent`ᵀ, `LiveSessionAttachment`ᵀ, `LiveSessionMessage`ᵀ, `LiveSessionStep`ᵀ, `LiveSessionContextPart`ᵀ, `LiveSessionContext`ᵀ, `LiveSessionProps`ᵀ, `LiveSession`, `default` (→ LiveSession) (index.tsx:17,28,39,62,77,90,101,135,225).
- Export phụ (không phải API entry): `default → LiveSessionDemo` (demo.tsx:320).
- Props chính (LiveSession, index.tsx:135): `agents!`, `messages!`, `task!`, `steps!`, `status?`, `startedAt?`, `context?`, `live?`, `logos?`, `focusAgent?`, `onFocusAgentChange?`, `onSend?`, `onPause?`, `onResume?`, `maxHeight?`, `className?` (index.tsx:103,105,107,109,111,113,115,117,119,121,123,125,127,129,131–132).
- Import ngoài React/relative: —; cạnh relative sang thư mục khác: `../../components/agent-steering`, `../../components/collaboration-stream`, `../../components/context-window` (index.tsx:7–9).
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-lssc__grid` (index.tsx:168), `ui-lssc__main` (index.tsx:169); Tailwind: —; biến: `--aui-font` (index.css:2).
- Motion: không thấy; `prefers-reduced-motion`: không thấy nhánh trong nguồn chính.
- A11y: `aria-label` (index.tsx:165).
- **Bằng chứng:** Khi focus một agent, code lọc steps theo step.agent rồi mới lấy id để highlight ([`index.tsx:159–160`](../../../herdview/vendor/tavrix/code/blocks/live-session/index.tsx#L159-L160)).
- **Fit (§2):** Giao — tham khảo ghép stream với các step theo worker; phân quyền riêng cho onSend/onPause và không hoán đổi với PTY.

## illustrations

### `cover-flow` — Cover Flow

**illustrations · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/cover-flow/`](../../../herdview/vendor/tavrix/code/illustrations/cover-flow/)): `demo.css` 12; `demo.tsx` 36; `index.css` 275; `index.tsx` 477.
- Export (`index.tsx`): `CoverFlowItem`ᵀ, `CoverFlowProps`ᵀ, `CoverFlow` (index.tsx:23,34,67).
- Export phụ (không phải API entry): `CoverFlowDemo` (demo.tsx:28), `default → CoverFlowDemo` (demo.tsx:36).
- Props chính (CoverFlow, index.tsx:67): `items!`, `index?`, `defaultIndex?`, `onIndexChange?`, `onSelect?`, `itemWidth?`, `itemHeight?`, `angle?`, `reflection?`, `caption?`, `renderCaption?`, `controls?`, `ticks?`, `sound?`, `aria-label?`, `className?` (index.tsx:35,37,39–40,42,44–45,47,49,51,53,55,57,59–61).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-cf__media` (index.tsx:341), `ui-cf__viewport` (index.tsx:366); Tailwind: `[--ui-cf-ink:#171717]` (index.css:3), `[--ui-cf-muted:#8a8a8a]` (index.css:4); biến: `--aui-tw-perspective` (index.css:264), `--aui-tw-transform` (index.css:267).
- Motion: JS `requestAnimationFrame` (index.tsx:192) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-cf-in` (index.css:175,188,254); `prefers-reduced-motion`: có nhánh (index.tsx:103; index.css:233).
- A11y: `alt`, `role`, `aria-roledescription`, `aria-label`, `tabIndex`, `onKeyDown`, `aria-hidden`, `inert`, `disabled`, `aria-live`, `aria-current` (index.tsx:346,367–371,391,396,409,416,453); giá trị role: `region`, `group` (index.tsx:367,388); phím: `Enter` (index.tsx:330); HTML: `button` (index.tsx:409).
- **Bằng chứng:** onSelect nhận cả items[cur] lẫn chỉ số cur, không có địa chỉ host/pane mặc định ([`index.tsx:332`](../../../herdview/vendor/tavrix/code/illustrations/cover-flow/index.tsx#L332)).
- **Fit (§2):** Không dùng cho Tìm — thẻ có phản chiếu/âm thanh và thao tác kéo không giúp phân biệt hai host trùng key.

### `frost-cloud` — Frost Cloud

**illustrations · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`illustrations/frost-cloud/`](../../../herdview/vendor/tavrix/code/illustrations/frost-cloud/)): `demo.css` 25; `demo.tsx` 16; `index.css` 77; `index.tsx` 297.
- Export (`index.tsx`): `FrostCloudProps`ᵀ, `FrostCloud` (index.tsx:14,58).
- Export phụ (không phải API entry): `FrostCloudDemo` (demo.tsx:8), `default → FrostCloudDemo` (demo.tsx:16).
- Props chính (FrostCloud, index.tsx:58): `background?`, `color?`, `followPointer?`, `className?`, `label?` (index.tsx:16,18,20–21,23).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-fc__eye-drop` (index.tsx:202), `ui-fc__eye-shade` (index.tsx:207); Tailwind: `[--ui-fc-sky-top:#2475ea]` (index.css:3), `[--ui-fc-sky-bottom:#4ac8f5]` (index.css:4); biến: `--aui-tw-stop-color` (index.css:72), `--aui-tw-stop-opacity` (index.css:75).
- Motion: JS `requestAnimationFrame` (index.tsx:144); `prefers-reduced-motion`: có nhánh (index.tsx:80).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:218–219,221); giá trị role: `img` (index.tsx:218).
- **Bằng chứng:** Hiệu ứng chớp mắt chỉnh trực tiếp transform của mắt phải bằng min(both, wink) ([`index.tsx:107–112`](../../../herdview/vendor/tavrix/code/illustrations/frost-cloud/index.tsx#L107-L112)).
- **Fit (§2):** Kết nối — có thể minh hoạ màn rỗng ngoài pane, cần text offline/khôi phục và bản tĩnh, không vẽ cho mỗi host.

### `glow-cloud` — Glow Cloud

**illustrations · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/glow-cloud/`](../../../herdview/vendor/tavrix/code/illustrations/glow-cloud/)): `demo.css` 25; `demo.tsx` 16; `index.css` 75; `index.tsx` 301.
- Export (`index.tsx`): `GlowCloudProps`ᵀ, `GlowCloud` (index.tsx:14,58).
- Export phụ (không phải API entry): `GlowCloudDemo` (demo.tsx:8), `default → GlowCloudDemo` (demo.tsx:16).
- Props chính (GlowCloud, index.tsx:58): `background?`, `color?`, `followPointer?`, `className?`, `label?` (index.tsx:16,18,20–21,23).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-glw__eye-shade` (index.tsx:206), `ui-glw__shadow` (index.tsx:261); Tailwind: `[--ui-glw-sky-top:#2475ea]` (index.css:3), `[--ui-glw-sky-bottom:#4ac8f5]` (index.css:4); biến: `--aui-tw-stop-color` (index.css:70), `--aui-tw-stop-opacity` (index.css:73).
- Motion: JS `requestAnimationFrame` (index.tsx:144); `prefers-reduced-motion`: có nhánh (index.tsx:80).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:217–218,220); giá trị role: `img` (index.tsx:217).
- **Bằng chứng:** Gốc tranh mang data-bg và data-color riêng với nhãn; các mode này không là trạng thái mạng ([`index.tsx:215–219`](../../../herdview/vendor/tavrix/code/illustrations/glow-cloud/index.tsx#L215-L219)).
- **Fit (§2):** Không dùng thêm — trùng vai trò tranh trống của frost-cloud; tránh thêm chuyển động nhìn theo chuột vào shell.

### `glow-keyboard` — Glow Keyboard

**illustrations · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/glow-keyboard/`](../../../herdview/vendor/tavrix/code/illustrations/glow-keyboard/)): `demo.css` 19; `demo.tsx` 16; `index.css` 2; `index.tsx` 483.
- Export (`index.tsx`): `GlowKeyboardProps`ᵀ, `GlowKeyboard` (index.tsx:116,129).
- Export phụ (không phải API entry): `GlowKeyboardDemo` (demo.tsx:8), `default → GlowKeyboardDemo` (demo.tsx:16).
- Props chính (GlowKeyboard, index.tsx:129): `prompts?`, `placeholder?`, `onSubmit?`, `label?`, `className?` (index.tsx:118,120,122,124,126).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-gk-frame` (index.tsx:416), `ui-gk-floor` (index.tsx:417); Tailwind: —; biến: `--ui-gk-u` (index.tsx:402), `--ui-gk-bg` (index.css:2).
- Motion: JS `Web Animations API` (index.tsx:232) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-gk-drift-color` (index.css:2); `prefers-reduced-motion`: có nhánh (index.tsx:150; index.css:2).
- A11y: `keydown`, `keyup`, `role`, `aria-label`, `focus`, `aria-hidden` (index.tsx:291–292,407–408,412,417); giá trị role: `group` (index.tsx:407); phím: `Enter` (index.tsx:280); HTML: `input` (index.tsx:463).
- **Bằng chứng:** Ánh xạ key một ký tự chỉ chấp nhận ký tự có trong tập drawn của hình bàn phím ([`index.tsx:98–104`](../../../herdview/vendor/tavrix/code/illustrations/glow-keyboard/index.tsx#L98-L104)).
- **Fit (§2):** Không dùng cho Hành động — đây là bàn phím minh hoạ có animation, không thay keybar/IME terminal đã duyệt.

### `integration-beam` — Integration Beam

**illustrations · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`illustrations/integration-beam/`](../../../herdview/vendor/tavrix/code/illustrations/integration-beam/)): `index.css` 291; `index.tsx` 557.
- Export (`index.tsx`): `BeamTool`ᵀ, `BeamCenter`ᵀ, `IntegrationBeamProps`ᵀ, `IntegrationBeam` (index.tsx:15,22,29,61).
- Props chính (IntegrationBeam, index.tsx:61): `left?`, `right?`, `center?`, `className?`, `label?` (index.tsx:31,33,35–36,38).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-ibm__tool` (index.tsx:351), `ui-ibm__ring` (index.tsx:363); Tailwind: `[--ui-ibm-ink:#171717]` (index.css:3), `[--ui-ibm-text:#404040]` (index.css:4); biến: `--aui-tw-opacity` (index.css:280), `--aui-tw-stroke-dasharray` (index.css:283).
- Motion: JS `Web Animations API` (index.tsx:161) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-ibm-in` (index.css:51,192,276); `prefers-reduced-motion`: có nhánh (index.tsx:111; index.css:245).
- A11y: `aria-pressed`, `aria-label`, `onFocus`, `onBlur`, `aria-hidden`, `role`, `aria-live` (index.tsx:352–353,359–360,368,382,455); giá trị role: `group` (index.tsx:382); HTML: `button` (index.tsx:345).
- **Bằng chứng:** data-syncing cần cả syncing lẫn connected > 0; dot riêng nhận data-idle khi connected bằng 0 ([`index.tsx:437–444`](../../../herdview/vendor/tavrix/code/illustrations/integration-beam/index.tsx#L437-L444)).
- **Fit (§2):** Kết nối — chỉ tham khảo sơ đồ giải thích bridge/Gate trên trang hướng dẫn; nét chuyển động không chứng minh link live.

### `logo-cluster` — Logo Cluster

**illustrations · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/logo-cluster/`](../../../herdview/vendor/tavrix/code/illustrations/logo-cluster/)): `index.css` 112; `index.tsx` 145.
- Export (`index.tsx`): `ClusterLogo`ᵀ, `LogoClusterProps`ᵀ, `LogoCluster` (index.tsx:14,16,74).
- Props chính (LogoCluster, index.tsx:74): `className?`, `label?` (index.tsx:17,19).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-lc-frame` (index.tsx:95), `ui-lc-orbit` (index.tsx:96); Tailwind: `[--ui-lc-bubble:#ffffff]` (index.css:3), `[--ui-lc-mid:#ffffff]` (index.css:4); biến: `--aui-tw-color` (index.css:110), `--ui-lc-u` (index.tsx:72).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-lc-mid` (index.css:40,68,96); `prefers-reduced-motion`: có nhánh (index.css:88).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:94–95); giá trị role: `img` (index.tsx:94).
- **Bằng chứng:** Không có IntersectionObserver thì bật shown trực tiếp; có observer mới theo dõi phần tử vào vùng nhìn ([`index.tsx:83–88`](../../../herdview/vendor/tavrix/code/illustrations/logo-cluster/index.tsx#L83-L88)).
- **Fit (§2):** Không dùng — cụm logo không mang scope hay hành động ghép host, tránh mount đồ trang trí.

### `model-orbit` — Model Orbit

**illustrations · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/model-orbit/`](../../../herdview/vendor/tavrix/code/illustrations/model-orbit/)): `index.css` 85; `index.tsx` 433.
- Export (`index.tsx`): `OrbitModel`ᵀ, `ModelOrbitProps`ᵀ, `ModelOrbit` (index.tsx:15,21,226).
- Props chính (ModelOrbit, index.tsx:226): `models?`, `labels?`, `draggable?`, `className?`, `label?` (index.tsx:23,25,27–28,30).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-mor-ink` (index.tsx:43), `ui-mor-spark` (index.tsx:215); Tailwind: `[--ui-mor-ink:#171717]` (index.css:3), `[--ui-mor-chip:#ffffff]` (index.css:4); biến: `--aui-focus` (index.css:12), `--aui-font` (index.css:16).
- Motion: JS `requestAnimationFrame` (index.tsx:199) + CSS/SVG `animation:`, `@keyframes ui-mor-tip` (index.css:41,74); `prefers-reduced-motion`: có nhánh (index.tsx:161; index.css:43).
- A11y: `aria-hidden`, `role`, `aria-label`, `tabIndex`, `onKeyDown` (index.tsx:36,313–315,322); giá trị role: `img` (index.tsx:313); phím: `ArrowLeft`, `ArrowRight` (index.tsx:295–296).
- **Bằng chứng:** Đường drag giữ pointerId bằng setPointerCapture trên phần tử tương tác ([`index.tsx:259`](../../../herdview/vendor/tavrix/code/illustrations/model-orbit/index.tsx#L259)).
- **Fit (§2):** Không dùng làm picker — kéo quỹ đạo mô hình không thay danh sách có tên, quyền và focus rõ ràng.

### `model-wheel` — Model Wheel

**illustrations · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/model-wheel/`](../../../herdview/vendor/tavrix/code/illustrations/model-wheel/)): `index.css` 82; `index.tsx` 266.
- Export (`index.tsx`): `WheelModel`ᵀ, `ModelWheelProps`ᵀ, `defaultModels`, `ModelWheel` (index.tsx:15,17,28,44).
- Props chính (ModelWheel, index.tsx:44): `models?`, `hold?`, `className?`, `label?` (index.tsx:19,21–22,24).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-mw-fill` (index.tsx:231), `ui-mw-drum` (index.tsx:232); Tailwind: `[touch-action:none]` (index.css:3), `[cursor:grab]` (index.css:4); biến: `--aui-tw-color` (index.css:74), `--aui-tw-opacity` (index.css:77).
- Motion: JS `requestAnimationFrame` (index.tsx:125) + CSS/SVG `transition:` (index.css:27); `prefers-reduced-motion`: có nhánh (index.tsx:86; index.css:62).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:230–231); giá trị role: `img` (index.tsx:230).
- **Bằng chứng:** Mỗi hàng nhận biến opacity theo cos của góc quay luỹ thừa 1.6, không phải một chỉ báo availability ([`index.tsx:75`](../../../herdview/vendor/tavrix/code/illustrations/model-wheel/index.tsx#L75)).
- **Fit (§2):** Không dùng cho Giao — chuyển bánh xe model liên tục không giúp chốt đích; khi thực sự chọn dùng model-picker.

### `project-flow` — Project Flow

**illustrations · pro · pending** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/project-flow/`](../../../herdview/vendor/tavrix/code/illustrations/project-flow/)): `content.ts` 261; `index.css` 7; `index.tsx` 43.
- Export (`index.tsx`): `ProjectFlowProps`ᵀ, `ProjectFlow` (index.tsx:7,14).
- Export phụ (không phải API entry): `html` (content.ts:2).
- Props chính (ProjectFlow, index.tsx:14): `className?`, `label?`, `theme?` (index.tsx:8–10).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-pf` (content.ts:2), `pf-g` (content.ts:3); Tailwind: —; biến: `--ui-pf-bg` (index.css:5), `--preview` (index.css:6).
- Motion: CSS/SVG `animation-duration:`, `@keyframes ui-pf-slide-down` (content.ts:216; index.css:5); `prefers-reduced-motion`: có nhánh (index.css:5).
- A11y: `role`, `aria-label`, `aria-hidden` (content.ts:2); giá trị role: `img` (content.ts:2).
- **Bằng chứng:** label được thay vào chuỗi HTML rồi markup đi vào dangerouslySetInnerHTML; không truyền nội dung không tin cậy ([`index.tsx:32–40`](../../../herdview/vendor/tavrix/code/illustrations/project-flow/index.tsx#L32-L40)).
- **Fit (§2):** Không dùng cho brief do người dùng nhập — artboard markup chụp lại, không phải graph task; dùng agent-tree hoặc layout mới.

### `agent-mode` — Agent Mode

**illustrations · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/agent-mode/`](../../../herdview/vendor/tavrix/code/illustrations/agent-mode/)): `index.css` 2; `index.tsx` 109.
- Export (`index.tsx`): `AgentModeProps`ᵀ, `AgentMode` (index.tsx:4,75).
- Props chính (AgentMode, index.tsx:75): `placeholder?`, `agentPlaceholder?`, `label?`, `agent?`, `active?`, `className?` (index.tsx:6,8,10,12,14,16).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-agmd__mark` (index.tsx:39), `ui-agmd__bg` (index.tsx:85); Tailwind: —; biến: `--ui-agmd-radius` (index.css:2).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-agmd-press` (index.css:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `aria-hidden` (index.tsx:48).
- **Bằng chứng:** active được stringify thành data-active trên vỏ minh hoạ khi có giá trị ([`index.tsx:84`](../../../herdview/vendor/tavrix/code/illustrations/agent-mode/index.tsx#L84)).
- **Fit (§2):** Không dùng làm công tắc quyền — trạng thái hình ảnh không cấp act và không phải trạng thái lease của pane.

### `region-dach` — DACH Region

**illustrations · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/region-dach/`](../../../herdview/vendor/tavrix/code/illustrations/region-dach/)): `index.css` 238; `index.tsx` 501.
- Export (`index.tsx`): `Region`ᵀ, `RegionDachProps`ᵀ, `RegionDach` (index.tsx:15,17,42).
- Props chính (RegionDach, index.tsx:42): `region?`, `defaultRegion?`, `onRegionChange?`, `showSwitcher?`, `className?`, `label?` (index.tsx:19,21,23,25–26,28).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-rd-map` (index.tsx:100), `ui-rd-art` (index.tsx:104); Tailwind: `[--ui-rd-ease:cubic-bezier(0.22,_1,_0.36,_1)]` (index.css:3), `[position:relative]` (index.css:4); biến: `--aui-tw-height` (index.css:230), `--aui-tw-opacity` (index.css:233).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-rd-travel` (index.css:17,64,208); `prefers-reduced-motion`: có nhánh (index.css:173).
- A11y: `role`, `aria-label`, `aria-hidden`, `focus`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `onKeyDown`, `inert`, `tabIndex`, `aria-activedescendant`, `aria-selected` (index.tsx:101–102,104,246,306–308,311,325,332,334,352); giá trị role: `img`, `listbox`, `option` (index.tsx:101,331,351); phím: `Enter`, `Escape`, `Tab`, `ArrowDown`, `ArrowUp` (index.tsx:288,291,295,312); HTML: `button` (index.tsx:302).
- **Bằng chứng:** Lớp exit được xoá sau 480 ms và scale viewport có sàn 0.62 ([`index.tsx:77–86`](../../../herdview/vendor/tavrix/code/illustrations/region-dach/index.tsx#L77-L86)).
- **Fit (§2):** Không dùng trong Vận hành — bản đồ vùng không thay định danh thiết bị/host; không cần animation đổi bản đồ.

### `empty-calendar` — Empty Calendar

**illustrations · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`illustrations/empty-calendar/`](../../../herdview/vendor/tavrix/code/illustrations/empty-calendar/)): `index.css` 66; `index.tsx` 124.
- Export (`index.tsx`): `EmptyCalendarProps`ᵀ, `EmptyCalendar` (index.tsx:13,19).
- Props chính (EmptyCalendar, index.tsx:19): `className?`, `label?` (index.tsx:14,16).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-ec-art` (index.tsx:27), `ui-ec-drop` (index.tsx:33); Tailwind: `[position:relative]` (index.css:3), `[width:100%]` (index.css:4); biến: —.
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-ec-shimmer` (index.css:16,23,53); `prefers-reduced-motion`: có nhánh (index.css:36,46).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:26–27); giá trị role: `img` (index.tsx:26).
- **Bằng chứng:** Join meeting là text bên trong SVG, không phải một button có thể focus ([`index.tsx:118–124`](../../../herdview/vendor/tavrix/code/illustrations/empty-calendar/index.tsx#L118-L124)).
- **Fit (§2):** Phát hành — minh hoạ lịch trống nếu có hẹn thật; kèm câu và CTA bằng tiếng người dùng, không dùng chữ trong tranh làm control.

### `inspect-agent-card` — Inspect Agent Card

**illustrations · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/inspect-agent-card/`](../../../herdview/vendor/tavrix/code/illustrations/inspect-agent-card/)): `demo.css` 17; `demo.tsx` 16; `index.css` 2; `index.tsx` 305.
- Export (`index.tsx`): `InspectAgentStatus`ᵀ, `InspectAgent`ᵀ, `InspectAgentCardProps`ᵀ, `InspectAgentCard` (index.tsx:45,47,66,245).
- Export phụ (không phải API entry): `InspectAgentCardDemo` (demo.tsx:8), `default → InspectAgentCardDemo` (demo.tsx:16).
- Props chính (InspectAgentCard, index.tsx:245): `agent?`, `above?`, `playing?`, `hold?`, `delay?`, `mirror?`, `flat?`, `className?` (index.tsx:68,70,72,74,76,78,80,82).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-iac__spin` (index.tsx:37), `ui-iac__card` (index.tsx:215); Tailwind: —; biến: `--ui-iac-strong` (index.tsx:17), `--ui-iac-text` (index.css:2).
- Motion: JS `setTimeout` (index.tsx:176) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-iac-spin` (index.css:2); `prefers-reduced-motion`: có nhánh (index.tsx:170; index.css:2).
- A11y: `aria-hidden` (index.tsx:14).
- **Bằng chứng:** Phần công cụ của thẻ minh hoạ chỉ render agent.tools.slice(0, 3) ([`index.tsx:230`](../../../herdview/vendor/tavrix/code/illustrations/inspect-agent-card/index.tsx#L230)).
- **Fit (§2):** Không dùng làm EvidencePanel — đây là cảnh thanh tra thiết kế; metadata worker không được tuỳ tiện cắt theo hình.

### `inspect-composer` — Inspect Composer

**illustrations · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/inspect-composer/`](../../../herdview/vendor/tavrix/code/illustrations/inspect-composer/)): `index.css` 90; `index.tsx` 214.
- Export (`index.tsx`): `InspectComposerProps`ᵀ, `InspectComposer` (index.tsx:160,172).
- Props chính (InspectComposer, index.tsx:172): `message?`, `above?`, `mode?`, `playing?`, `hold?`, `delay?`, `mirror?`, `flat?`, `className?` (index.tsx:161–169).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-icp__cursor` (index.tsx:59), `ui-icp__body` (index.tsx:136); Tailwind: —; biến: `--ui-icp-muted` (index.css:10), `--ui-icp-tray` (index.css:11).
- Motion: JS `setTimeout` (index.tsx:112) + CSS/SVG `transition:`, `@keyframes ui-icp-spin` (index.css:37,85); `prefers-reduced-motion`: có nhánh (index.tsx:106).
- A11y: `aria-hidden` (index.tsx:19).
- **Bằng chứng:** Nhãn W Fill in Math.round(row.width) kèm px ngay trong hình minh hoạ ([`index.tsx:208`](../../../herdview/vendor/tavrix/code/illustrations/inspect-composer/index.tsx#L208)).
- **Fit (§2):** Không dùng thay composer — scene hiển thị kích thước thiết kế, không phải trường soạn nháp hay gửi Enter.

### `integration-flow` — Integration Flow

**illustrations · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/integration-flow/`](../../../herdview/vendor/tavrix/code/illustrations/integration-flow/)): `demo.css` 37; `demo.tsx` 16; `index.css` 118; `index.tsx` 218.
- Export (`index.tsx`): `IntegrationFlowItem`ᵀ, `IntegrationFlow` (index.tsx:13,104).
- Export phụ (không phải API entry): `IntegrationFlowDemo` (demo.tsx:8), `default → IntegrationFlowDemo` (demo.tsx:16).
- Props chính (IntegrationFlow, index.tsx:104): `className?`, `label?`, `items?` (index.tsx:108).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-if-rim` (index.tsx:56), `ui-if-defs` (index.tsx:73); Tailwind: —; biến: `--ui-if-bg` (index.css:2), `--rot` (index.css:8).
- Motion: JS `setTimeout` (index.tsx:132) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-if-drift` (index.css:8–9,53); `prefers-reduced-motion`: có nhánh (index.tsx:129).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:158–159); giá trị role: `img` (index.tsx:158).
- **Bằng chứng:** Nhánh reduce bỏ lập lịch; đường thường gom timeout vào Set để chạy và dọn từng pha ([`index.tsx:129–135`](../../../herdview/vendor/tavrix/code/illustrations/integration-flow/index.tsx#L129-L135)).
- **Fit (§2):** Không dùng làm báo trạng thái Kết nối — phase của tranh chạy theo timer, không theo handshake của thiết bị.

### `model-menu` — Model Menu

**illustrations · pro · waiting** | Cờ: gãy inspector (herdview/scripts/catalog-vite.ts:74) | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/model-menu/`](../../../herdview/vendor/tavrix/code/illustrations/model-menu/)): `index.tsx` 126.
- Export (`index.tsx`): `MenuModel`ᵀ, `ModelMenuProps`ᵀ, `ModelMenu` (index.tsx:12,18,90).
- Props chính (ModelMenu, index.tsx:90): `models?`, `title?`, `selected?`, `playing?`, `hold?`, `walk?`, `className?` (index.tsx:19,21,23,25,27,29,31).
- Import ngoài React/relative: —.
- CSS: không có tệp .css; style trong TSX (index.tsx:106); class: `ui-mmn__gemini` (index.tsx:53), `ui-mmn__mistral` (index.tsx:56); Tailwind: —; biến: `--ui-mmn-strong` (index.tsx:41), `--ui-mmn-ink` (index.tsx:88).
- Motion: JS `setInterval` (index.tsx:100) + CSS/SVG `transition:` (index.tsx:88); `prefers-reduced-motion`: có nhánh (index.tsx:88,99).
- A11y: `aria-hidden` (index.tsx:35).
- **Bằng chứng:** Stylesheet hoisted chứa nội suy ${ROW}px trong quy tắc chiều cao thay vì một literal CSS tĩnh ([`index.tsx:88`](../../../herdview/vendor/tavrix/code/illustrations/model-menu/index.tsx#L88)).
- **Fit (§2):** Không dùng — inspector không thể tách CSS nội suy theo CSP; đây còn là menu tự chọn minh hoạ, không phải model-picker.

### `progress-pill` — Progress Pill

**illustrations · pro · pending** | Cờ: chỉ demo | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/progress-pill/`](../../../herdview/vendor/tavrix/code/illustrations/progress-pill/)): `content.ts` 2; `index.css` 7; `index.tsx` 74.
- Export (`index.tsx`): `ProgressPillProps`ᵀ, `ProgressPill` (index.tsx:7,26).
- Export phụ (không phải API entry): `html` (content.ts:2).
- Props chính (ProgressPill, index.tsx:26): `className?` (index.tsx:8).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-ppl` (content.ts:2), `progress-pill-demo` (index.css:3); Tailwind: —; biến: `--ui-ppl-ink` (index.css:2).
- Motion: JS `setInterval` (index.tsx:41) + CSS/SVG `transition:`, `animation-delay:`, `@keyframes ui-ppl-pixel` (index.css:2; content.ts:2); `prefers-reduced-motion`: có nhánh (index.css:2).
- A11y: `aria-hidden` (content.ts:2).
- **Bằng chứng:** steps đặt cứng Report ready = 100% tại 8000 ms và trở lại Read 24 sources = 6% tại 10000 ms ([`index.tsx:12–23`](../../../herdview/vendor/tavrix/code/illustrations/progress-pill/index.tsx#L12-L23)).
- **Fit (§2):** Không dùng cho Lấy bằng chứng — Report ready là chữ trong timeline mẫu, không phụ thuộc runner hay hash.

### `voice-capture` — Voice Capture

**illustrations · pro · waiting** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/voice-capture/`](../../../herdview/vendor/tavrix/code/illustrations/voice-capture/)): `index.tsx` 134.
- Export (`index.tsx`): `VoiceCaptureProps`ᵀ, `VoiceCapture` (index.tsx:12,100).
- Props chính (VoiceCapture, index.tsx:100): `playing?`, `start?`, `className?` (index.tsx:14,16,18).
- Import ngoài React/relative: —.
- CSS: không có tệp .css; style trong TSX (index.tsx:119); class: `ui-vcp__voice` (index.tsx:95), `ui-vcp__stack` (index.tsx:120); Tailwind: —; biến: `--ui-vcp-ink` (index.tsx:98).
- Motion: JS `requestAnimationFrame` (index.tsx:81) + CSS/SVG `animation:`, `@keyframes ui-vcp-blink` (index.tsx:98); `prefers-reduced-motion`: có nhánh (index.tsx:98,110).
- A11y: `aria-hidden` (index.tsx:118); HTML: `kbd` (index.tsx:127).
- **Bằng chứng:** Timer tự tăng seconds mỗi giây, toàn khung minh hoạ mang aria-hidden=true ([`index.tsx:110–118`](../../../herdview/vendor/tavrix/code/illustrations/voice-capture/index.tsx#L110-L118)).
- **Fit (§2):** Không dùng làm indicator thu âm/input — scene giả lập thời gian, không cấp trạng thái mic hay lease.

### `voice-orb` — Voice Orb

**illustrations · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/voice-orb/`](../../../herdview/vendor/tavrix/code/illustrations/voice-orb/)): `index.css` 102; `index.tsx` 312.
- Export (`index.tsx`): `VoiceOrbState`ᵀ, `VoiceOrbProps`ᵀ, `VoiceOrb` (index.tsx:14–15,50).
- Props chính (VoiceOrb, index.tsx:50): `state?`, `level?`, `size?`, `dots?`, `accent?`, `label?`, `interactive?`, `onPress?`, `className?`, `style?` (index.tsx:16,18,20–23,25,27–29).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-vo__canvas` (index.tsx:282), `ui-vo__label` (index.tsx:284); Tailwind: —; biến: `--ui-vo-ink` (index.css:15), `--ui-vo-focus` (index.css:24).
- Motion: JS `requestAnimationFrame` (index.tsx:216) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-vo-in` (index.css:32,54,78); `prefers-reduced-motion`: có nhánh (index.tsx:110; index.css:89).
- A11y: `aria-hidden`, `aria-live`, `aria-label`, `role` (index.tsx:282,284,302,308); giá trị role: `img` (index.tsx:308); HTML: `button` (index.tsx:297).
- **Bằng chứng:** Dùng context 2D và Float32Array cho quả cầu phân bố Fibonacci, chặn dưới 60 chấm ([`index.tsx:69–84`](../../../herdview/vendor/tavrix/code/illustrations/voice-orb/index.tsx#L69-L84)).
- **Fit (§2):** Không dùng — cầu chấm canvas không thay nhãn trạng thái và không đáng chi phí vẽ trong Workbench.

### `tab-overload` — Tab Overload

**illustrations · free · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`illustrations/tab-overload/`](../../../herdview/vendor/tavrix/code/illustrations/tab-overload/)): `index.css` 74; `index.tsx` 114.
- Export (`index.tsx`): `TabOverloadProps`ᵀ, `TabOverload` (index.tsx:13,26).
- Props chính (TabOverload, index.tsx:26): `className?`, `label?` (index.tsx:14,16).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-to-art` (index.tsx:34), `ui-to-frame` (index.tsx:79); Tailwind: `[position:relative]` (index.css:3), `[width:100%]` (index.css:4); biến: —.
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-to-shimmer` (index.css:22,29,65); `prefers-reduced-motion`: có nhánh (index.css:51,61).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:33–34); giá trị role: `img` (index.tsx:33).
- **Bằng chứng:** SVG viewBox 360×240 ẩn với AT, div cha dùng role img và aria-label ([`index.tsx:33–35`](../../../herdview/vendor/tavrix/code/illustrations/tab-overload/index.tsx#L33-L35)).
- **Fit (§2):** Shell / Học — tranh nhắc quản lý tab nếu cần, kèm CTA thật; không thay tab strip phone bằng các tab trong SVG.

### `world-map` — World Map Continental

**illustrations · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/world-map/`](../../../herdview/vendor/tavrix/code/illustrations/world-map/)): `index.css` 215; `index.tsx` 424.
- Export (`index.tsx`): `Continent`ᵀ, `WorldMapContinentalProps`ᵀ, `WorldMapContinental` (index.tsx:14,16,44).
- Props chính (WorldMapContinental, index.tsx:44): `continent?`, `defaultContinent?`, `onContinentChange?`, `showSwitcher?`, `className?`, `label?` (index.tsx:18,20,22,24,26,28).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-wm-map` (index.tsx:102), `ui-wm-art` (index.tsx:106); Tailwind: `[--ui-wm-ease:cubic-bezier(0.22,_1,_0.36,_1)]` (index.css:3), `[position:relative]` (index.css:4); biến: `--ui-wm-s` (index.css:40), `--from-h` (index.css:109).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-wm-travel` (index.css:17,63,205); `prefers-reduced-motion`: có nhánh (index.css:172).
- A11y: `role`, `aria-label`, `aria-hidden`, `focus`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `onKeyDown`, `inert`, `tabIndex`, `aria-activedescendant`, `aria-selected` (index.tsx:103–104,106,227,287–289,292,306,313,315,333); giá trị role: `img`, `listbox`, `option` (index.tsx:103,312,332); phím: `Enter`, `Escape`, `Tab`, `ArrowDown`, `ArrowUp` (index.tsx:269,272,276,293); HTML: `button` (index.tsx:283).
- **Bằng chứng:** Đổi vùng giữ lớp exit 480 ms rồi xoá, còn scale tranh có sàn 0.62 ([`index.tsx:79–89`](../../../herdview/vendor/tavrix/code/illustrations/world-map/index.tsx#L79-L89)).
- **Fit (§2):** Không dùng để chọn host — vị trí lục địa không phân giải pane trùng ID; ưu tiên picker có tên và scope.

### `ghosted-chat` — Ghosted Chat

**illustrations · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`illustrations/ghosted-chat/`](../../../herdview/vendor/tavrix/code/illustrations/ghosted-chat/)): `index.css` 212; `index.tsx` 101.
- Export (`index.tsx`): `GhostedChatProps`ᵀ, `GhostedChat` (index.tsx:15,21).
- Props chính (GhostedChat, index.tsx:21): `className?`, `label?` (index.tsx:16,18).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-gc-stage` (index.tsx:60), `ui-gc-content` (index.tsx:65); Tailwind: `[--ui-gc-bubble:#FFFFFF]` (index.css:3), `[--ui-gc-bubble-border:#EDEDED]` (index.css:4); biến: `--aui-tw-transform` (index.css:207), `--aui-tw-visibility` (index.css:210).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-gc-arrive` (index.css:47,65,193); `prefers-reduced-motion`: có nhánh (index.css:172).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:58,61); giá trị role: `img` (index.tsx:58).
- **Bằng chứng:** IntersectionObserver chờ ngưỡng 0.35, setPlay(true) rồi tự disconnect ([`index.tsx:33–43`](../../../herdview/vendor/tavrix/code/illustrations/ghosted-chat/index.tsx#L33-L43)).
- **Fit (§2):** Giao — tranh rỗng cho thread chưa có reply, kèm mốc cuối và bước tiếp; không dùng để diễn tả đã đọc thật.

### `lead-sourcing` — Lead Sourcing

**illustrations · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/lead-sourcing/`](../../../herdview/vendor/tavrix/code/illustrations/lead-sourcing/)): `index.css` 20; `index.tsx` 310.
- Export (`index.tsx`): `LeadSourcingProps`ᵀ, `LeadSourcing` (index.tsx:13,27).
- Props chính (LeadSourcing, index.tsx:27): `className?`, `label?` (index.tsx:14,16).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-ls-art` (index.tsx:36), `ui-ls-drop` (index.tsx:42); Tailwind: `[position:relative]` (index.css:3), `[width:100%]` (index.css:4); biến: —.
- Motion: CSS/SVG `<animate` (index.tsx:83); `prefers-reduced-motion`: có nhánh (index.tsx:220).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:35–36); giá trị role: `img` (index.tsx:35).
- **Bằng chứng:** Các animate có repeatCount indefinite nằm trong nhánh !reducedMotion, không chỉ ẩn bằng CSS ([`index.tsx:81–95`](../../../herdview/vendor/tavrix/code/illustrations/lead-sourcing/index.tsx#L81-L95)).
- **Fit (§2):** Không dùng — cảnh tìm lead không giải quyết Tìm pane; giữ ngoài shell, nhất là hiệu ứng lặp của SVG.

### `enrichment-orbit` — Enrichment Orbit

**illustrations · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/enrichment-orbit/`](../../../herdview/vendor/tavrix/code/illustrations/enrichment-orbit/)): `index.css` 47; `index.tsx` 139.
- Export (`index.tsx`): `EnrichmentOrbitProps`ᵀ, `EnrichmentOrbit` (index.tsx:13,22).
- Props chính (EnrichmentOrbit, index.tsx:22): `className?`, `label?` (index.tsx:14,16).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-eo-art` (index.tsx:30), `ui-eo-drop` (index.tsx:36); Tailwind: `[position:relative]` (index.css:3), `[width:100%]` (index.css:4); biến: `--aui-tw-animation-delay` (index.css:45).
- Motion: CSS/SVG `animation:`, `@keyframes ui-eo-turn` (index.css:17,39); `prefers-reduced-motion`: có nhánh (index.css:29).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:29–30); giá trị role: `img` (index.tsx:29).
- **Bằng chứng:** Hai circle bán kính 56 và 80 có lớp sao chổi với hướng quay ngược nhau ([`index.tsx:74–92`](../../../herdview/vendor/tavrix/code/illustrations/enrichment-orbit/index.tsx#L74-L92)).
- **Fit (§2):** Không dùng — quỹ đạo trang trí không phải quan hệ worker/request, không tải trong roster.

### `outreach-branches` — Outreach Branches

**illustrations · pro · waiting** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/outreach-branches/`](../../../herdview/vendor/tavrix/code/illustrations/outreach-branches/)): `index.tsx` 194.
- Export (`index.tsx`): `OutreachBranchesProps`ᵀ, `OutreachBranches` (index.tsx:12,116).
- Props chính (OutreachBranches, index.tsx:116): `className?`, `label?` (index.tsx:14,16).
- Import ngoài React/relative: —.
- CSS: không có tệp .css; style trong TSX (index.tsx:121); class: `ui-ob-notion-page` (index.tsx:108), `ui-ob-mark` (index.tsx:109); Tailwind: —; biến: `--from` (index.tsx:114).
- Motion: CSS/SVG `animation-duration:`, `@keyframes ui-ob-flow` (index.tsx:114); `prefers-reduced-motion`: có nhánh (index.tsx:114).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:120,122); giá trị role: `img` (index.tsx:120).
- **Bằng chứng:** Nhãn mặc định đọc tên ba dịch vụ cố định; phần gốc là role img ([`index.tsx:116–122`](../../../herdview/vendor/tavrix/code/illustrations/outreach-branches/index.tsx#L116-L122)).
- **Fit (§2):** Không dùng — Gmail/Slack/Notion trong tranh không phải các đường bridge/Gate thật.

### `glass-folder` — Glass Folder

**illustrations · pro · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`illustrations/glass-folder/`](../../../herdview/vendor/tavrix/code/illustrations/glass-folder/)): `index.css` 83; `index.tsx` 94.
- Export (`index.tsx`): `GlassFolderProps`ᵀ, `GlassFolder` (index.tsx:12,31).
- Props chính (GlassFolder, index.tsx:31): `className?`, `label?` (index.tsx:13,15).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-fd-icon` (index.tsx:39), `ui-fd-layer` (index.tsx:40); Tailwind: `[--ui-fd-ease:cubic-bezier(0.2,_0.85,_0.25,_1)]` (index.css:3), `[position:relative]` (index.css:4); biến: —.
- Motion: CSS/SVG `transition:` (index.css:21); `prefers-reduced-motion`: có nhánh (index.css:64).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:38–39); giá trị role: `img` (index.tsx:38).
- **Bằng chứng:** Lớp nền của folder là SVG viewBox 600×500 với path FOLDER trong div con aria-hidden ([`index.tsx:38–51`](../../../herdview/vendor/tavrix/code/illustrations/glass-folder/index.tsx#L38-L51)).
- **Fit (§2):** Đọc — có thể minh hoạ thư mục rỗng, nhưng ưu tiên một tranh duy nhất và CTA mở/đổi thư mục có quyền.

### `side-folder` — Side Folder

**illustrations · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`illustrations/side-folder/`](../../../herdview/vendor/tavrix/code/illustrations/side-folder/)): `index.css` 60; `index.tsx` 83.
- Export (`index.tsx`): `SideFolderProps`ᵀ, `SideFolder` (index.tsx:13,28).
- Props chính (SideFolder, index.tsx:28): `className?`, `label?` (index.tsx:14,16).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-sf-icon` (index.tsx:36), `ui-sf-layer` (index.tsx:38); Tailwind: `[--ui-sf-ease:cubic-bezier(0.2,_0.85,_0.25,_1)]` (index.css:3), `[position:relative]` (index.css:4); biến: —.
- Motion: CSS/SVG `transition:` (index.css:20); `prefers-reduced-motion`: có nhánh (index.css:57).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:35–36); giá trị role: `img` (index.tsx:35).
- **Bằng chứng:** Mask của tài liệu được dựng thành data:image/svg+xml bằng encodeURIComponent ([`index.tsx:22–26`](../../../herdview/vendor/tavrix/code/illustrations/side-folder/index.tsx#L22-L26)).
- **Fit (§2):** Đọc — tranh phụ cho Files rỗng, dùng label bản địa hoá và CTA tạo/mở bên ngoài; không phải tree item.

### `team-invite` — Team Invite

**illustrations · free · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/team-invite/`](../../../herdview/vendor/tavrix/code/illustrations/team-invite/)): `index.css` 65; `index.tsx` 86.
- Export (`index.tsx`): `TeamInviteAvatar`ᵀ, `TeamInviteProps`ᵀ, `TeamInvite` (index.tsx:13,20,28).
- Props chính (TeamInvite, index.tsx:28): `avatars!`, `className?`, `label?` (index.tsx:22–23,25).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-ti-lines` (index.tsx:40), `ui-ti-stop-a` (index.tsx:43); Tailwind: —; biến: `--u` (index.css:2), `--ui-ti-line-a` (index.css:5).
- Motion: CSS/SVG `animation:`, `@keyframes ui-ti-drag` (index.css:8,24); `prefers-reduced-motion`: không thấy nhánh trong nguồn chính.
- A11y: `role`, `aria-label`, `aria-hidden`, `alt` (index.tsx:36–37,40,81); giá trị role: `img` (index.tsx:36).
- **Bằng chứng:** Nếu thiếu label, aria-label lấy ba tên theo thứ tự mảng để mô tả hai người đã nối và người đang được kéo ([`index.tsx:35–40`](../../../herdview/vendor/tavrix/code/illustrations/team-invite/index.tsx#L35-L40)).
- **Fit (§2):** Không dùng làm lời mời Gate — tranh kéo avatar không phải pair/approve; không xác nhận danh tính bằng avatar.

### `layer-stack` — Layer Stack

**illustrations · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`illustrations/layer-stack/`](../../../herdview/vendor/tavrix/code/illustrations/layer-stack/)): `index.css` 178; `index.tsx` 182.
- Export (`index.tsx`): `LayerStackItem`ᵀ, `LayerIcon`ᵀ, `LayerStackProps`ᵀ, `LayerStack` (index.tsx:14,23,25,54).
- Props chính (LayerStack, index.tsx:54): `items?`, `defaultIndex?`, `interval?`, `onChange?`, `className?` (index.tsx:27,29,31,33–34).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-lyr-stack` (index.tsx:90), `ui-lyr-layer` (index.tsx:102); Tailwind: `[--u:calc(100cqw_/_600)]` (index.css:4), `[--ui-lyr-row:calc(52_*_var(--u))]` (index.css:5); biến: `--aui-tw-transform` (index.css:176), `--ui-lyr-row` (index.tsx:127).
- Motion: JS `setInterval` (index.tsx:66) + CSS/SVG `transition:` (index.css:34); `prefers-reduced-motion`: có nhánh (index.tsx:65; index.css:154).
- A11y: `onFocus`, `onBlur`, `aria-hidden`, `role`, `aria-label`, `aria-orientation`, `aria-selected`, `tabIndex`, `onKeyDown`, `focus` (index.tsx:86–87,90,126,133–134,137,143); giá trị role: `tablist`, `tab` (index.tsx:126,132); phím: `ArrowDown`, `ArrowUp` (index.tsx:138); HTML: `button` (index.tsx:129).
- **Bằng chứng:** Mảng rỗng rơi về defaultItems, chỉ lấy năm phần tử và có interval xoay chỉ số active ([`index.tsx:57–67`](../../../herdview/vendor/tavrix/code/illustrations/layer-stack/index.tsx#L57-L67)).
- **Fit (§2):** Không dùng để chuyển giữa host — tự xoay item có thể đổi đích khi người dùng đang đọc.

### `agent-team` — Agent Team

**illustrations · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`illustrations/agent-team/`](../../../herdview/vendor/tavrix/code/illustrations/agent-team/)): `demo.css` 7; `demo.tsx` 22; `index.css` 262; `index.tsx` 191.
- Export (`index.tsx`): `AgentTool`ᵀ, `AgentTeamMember`ᵀ, `AgentTeamProps`ᵀ, `AgentTeam` (index.tsx:13,15,24,44).
- Export phụ (không phải API entry): `AgentTeamDemo` (demo.tsx:14), `default → AgentTeamDemo` (demo.tsx:22).
- Props chính (AgentTeam, index.tsx:44): `prompt?`, `members!`, `className?`, `label?` (index.tsx:26,28–29,31).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-atm-lines` (index.tsx:83), `ui-atm-reveal` (index.tsx:87); Tailwind: `[--u:calc(100cqw_/_600)]` (index.css:4), `[--ui-atm-surface:#ffffff]` (index.css:5); biến: `--aui-tw-left` (index.css:260), `--u` (index.tsx:115).
- Motion: JS `setTimeout` (index.tsx:57) + CSS/SVG `transition:`, `animation:`, `@keyframes ui-atm-blink` (index.css:48,107,252); `prefers-reduced-motion`: có nhánh (index.tsx:51; index.css:228).
- A11y: `role`, `aria-label`, `aria-hidden`, `alt` (index.tsx:79–80,83,118); giá trị role: `img` (index.tsx:79).
- **Bằng chứng:** Chữ trong prompt xuất hiện bằng prompt.slice(0, typed), không phải dữ liệu từ phiên terminal ([`index.tsx:101–105`](../../../herdview/vendor/tavrix/code/illustrations/agent-team/index.tsx#L101-L105)).
- **Fit (§2):** Học — tranh riêng cho hướng dẫn vai trò worker, không giả rằng hiệu ứng gõ prompt đã tạo worker thật.

### `integration-grid` — Integration Grid

**illustrations · free · ready** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`illustrations/integration-grid/`](../../../herdview/vendor/tavrix/code/illustrations/integration-grid/)): `index.css` 83; `index.tsx` 245.
- Export (`index.tsx`): `IntegrationGridLogo`ᵀ, `IntegrationGridProps`ᵀ, `IntegrationGrid` (index.tsx:14,25,58).
- Props chính (IntegrationGrid, index.tsx:58): `logos?`, `mark?`, `columns?`, `className?`, `label?` (index.tsx:27,29,31–32,34).
- Import ngoài React/relative: —.
- CSS: `index.css` (rule); class: `ui-ig-tile` (index.tsx:78), `ui-ig-logo` (index.tsx:107); Tailwind: `[--u:calc(100cqw_/_var(--ui-ig-w,_1520))]` (index.css:4), `[--ui-ig-ink:#0a0a0a]` (index.css:5); biến: `--ui-ig-ink` (index.tsx:189), `--ui-ig-w` (index.css:17).
- Motion: CSS/SVG `transition:` (index.css:36); `prefers-reduced-motion`: có nhánh (index.css:66).
- A11y: `role`, `aria-label`, `aria-hidden` (index.tsx:69–70,80); giá trị role: `img` (index.tsx:69).
- **Bằng chứng:** Danh sách logo bị cắt theo số slot ngoài tâm, nên không thể dùng số hình làm tổng inventory ([`index.tsx:60–63`](../../../herdview/vendor/tavrix/code/illustrations/integration-grid/index.tsx#L60-L63)).
- **Fit (§2):** Kết nối — chỉ làm minh hoạ danh sách adapter trong trợ giúp; trạng thái pair thực vẫn dùng Row và StatusPill.

## motion

### `blur-crossfade` — Blur Crossfade

**motion · pro · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`motion/blur-crossfade/`](../../../herdview/vendor/tavrix/code/motion/blur-crossfade/)): `demo.css` 92; `demo.tsx` 85; `index.css` 35; `index.tsx` 145.
- Export (`index.tsx`): `BlurCrossfadeProps`ᵀ, `BlurCrossfade` (index.tsx:15,34).
- Export phụ (không phải API entry): `BlurCrossfadeDemo` (demo.tsx:15), `default → BlurCrossfadeDemo` (demo.tsx:85).
- Props chính (BlurCrossfade, index.tsx:34): `id!`, `children!`, `duration?`, `blur?`, `morph?`, `as?`, `className?`, `style?` (index.tsx:17,19,21,23,25,27,29,31).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-bx__layer` (index.tsx:133), `ui-bx` (index.css:2); Tailwind: `[--ui-bx-duration:420ms]` (index.css:3), `[--ui-bx-blur:10px]` (index.css:4); biến: `--ui-bx-duration` (index.css:19), `--ui-bx-blur` (index.css:22).
- Motion: JS `điều khiển hiệu ứng` (index.tsx:89) + CSS/SVG `animation:`, `@keyframes ui-bx-in` (index.css:18,21); `prefers-reduced-motion`: có nhánh (index.tsx:13; index.css:30).
- A11y: `aria-hidden`, `inert` (index.tsx:134–135).
- **Bằng chứng:** Khi morph kích thước, code đọc offsetHeight để chốt layout rồi ghi transition mới, xoá style sau duration + 30 ([`index.tsx:84–98`](../../../herdview/vendor/tavrix/code/motion/blur-crossfade/index.tsx#L84-L98)).
- **Fit (§2):** Shell — chuyển panel phụ có chủ ý; tránh chồng hai đích nút ghi và không áp lên frame terminal.

### `gradient-floor` — Gradient Floor

**motion · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`motion/gradient-floor/`](../../../herdview/vendor/tavrix/code/motion/gradient-floor/)): `demo.css` 9; `demo.tsx` 16; `index.css` 62; `index.tsx` 144.
- Export (`index.tsx`): `GradientFloorProps`ᵀ, `GradientFloor` (index.tsx:71,82).
- Export phụ (không phải API entry): `GradientFloorDemo` (demo.tsx:8), `default → GradientFloorDemo` (demo.tsx:16).
- Props chính (GradientFloor, index.tsx:82): `children?`, `colors?`, `speed?`, `className?` (index.tsx:73,75,77,79).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-gf-layer` (index.tsx:120), `ui-gf-bleed` (index.tsx:121); Tailwind: `[position:relative]` (index.css:3), `[container-type:inline-size]` (index.css:4); biến: `--ui-gf-bg` (index.css:7).
- Motion: JS `requestAnimationFrame` (index.tsx:95) + CSS/SVG `animation:`, `@keyframes ui-gf-drift-color` (index.css:43,52); `prefers-reduced-motion`: có nhánh (index.tsx:91; index.css:47).
- A11y: `aria-hidden` (index.tsx:120).
- **Bằng chứng:** rAF thay thuộc tính d của cả colorPath và lightPath, bỏ qua lượt chưa đủ 32 ms ([`index.tsx:94–101`](../../../herdview/vendor/tavrix/code/motion/gradient-floor/index.tsx#L94-L101)).
- **Fit (§2):** Không dùng trong Workbench — nền SVG động không chuyển thông tin nào về host/request.

### `gradient-text` — Gradient Text

**motion · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`motion/gradient-text/`](../../../herdview/vendor/tavrix/code/motion/gradient-text/)): `demo.css` 35; `demo.tsx` 23; `index.css` 70; `index.tsx` 78.
- Export (`index.tsx`): `GradientTextProps`ᵀ, `GradientText` (index.tsx:12,27).
- Export phụ (không phải API entry): `GradientTextDemo` (demo.tsx:9), `default → GradientTextDemo` (demo.tsx:23).
- Props chính (GradientText, index.tsx:27): `children!`, `colors?`, `speed?`, `sweep?`, `as?`, `className?` (index.tsx:14,16,18,20,22,24).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-gt__base` (index.tsx:74), `ui-gt__fill` (index.tsx:75); Tailwind: `[--ui-gt-c1:#dd0674]` (index.css:3), `[--ui-gt-c2:#5e3ee0]` (index.css:4); biến: `--ui-gt-c3` (index.css:25), `--ui-gt-sweep` (index.css:42).
- Motion: CSS/SVG `transition:`, `animation:`, `@keyframes ui-gt-flow` (index.css:16,32,64); `prefers-reduced-motion`: có nhánh (index.css:44).
- A11y: `aria-hidden` (index.tsx:75).
- **Bằng chứng:** children được render hai lần, lớp fill mang aria-hidden để không đọc lặp ([`index.tsx:73–76`](../../../herdview/vendor/tavrix/code/motion/gradient-text/index.tsx#L73-L76)).
- **Fit (§2):** Không dùng cho trạng thái — màu gradient không nói offline hay thiếu evidence; dùng chữ dịch được và StatusPill.

### `grid-background` — Grid Background

**motion · free · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`motion/grid-background/`](../../../herdview/vendor/tavrix/code/motion/grid-background/)): `demo.css` 63; `demo.tsx` 22; `index.css` 71; `index.tsx` 188.
- Export (`index.tsx`): `GridDirection`ᵀ, `GridBackgroundProps`ᵀ, `GridBackground` (index.tsx:13,15,41).
- Export phụ (không phải API entry): `GridBackgroundDemo` (demo.tsx:8), `default → GridBackgroundDemo` (demo.tsx:22).
- Props chính (GridBackground, index.tsx:41): `children?`, `size?`, `color?`, `speed?`, `direction?`, `reveal?`, `fade?`, `className?` (index.tsx:17,19,21,23,25,27,29–30).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); style trong TSX (index.tsx:95); class: `ui-gb-grid` (index.tsx:98), `ui-gb-reveal` (index.tsx:99); Tailwind: `[--ui-gb-color:rgba(0,_0,_0,_0.07)]` (index.css:9), `[--ui-gb-ease:cubic-bezier(0.22,_1,_0.36,_1)]` (index.css:10); biến: `--ui-gb-fade` (index.tsx:131), `--ui-gb-r` (index.tsx:143).
- Motion: CSS/SVG `animation:`, `@keyframes ui-gb-drift` (index.tsx:147,170); `prefers-reduced-motion`: có nhánh (index.tsx:58,179).
- A11y: `aria-hidden` (index.tsx:98).
- **Bằng chứng:** Khi reduce hoặc không có IntersectionObserver thì setShown ngay, không chờ grid vào vùng nhìn ([`index.tsx:54–65`](../../../herdview/vendor/tavrix/code/motion/grid-background/index.tsx#L54-L65)).
- **Fit (§2):** Không dùng làm nền terminal — hiệu ứng reveal không giúp đọc output, xung đột ngân sách shell rảnh.

### `number-ticker` — Number Ticker

**motion · free · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`motion/number-ticker/`](../../../herdview/vendor/tavrix/code/motion/number-ticker/)): `demo.css` 67; `demo.tsx` 70; `index.css` 67; `index.tsx` 249.
- Export (`index.tsx`): `NumberTickerProps`ᵀ, `NumberTicker` (index.tsx:13,52).
- Export phụ (không phải API entry): `NumberTickerDemo` (demo.tsx:9), `default → NumberTickerDemo` (demo.tsx:70).
- Props chính (NumberTicker, index.tsx:52): `value!`, `format?`, `locale?`, `duration?`, `delay?`, `className?` (index.tsx:15,17,19,21,23–24).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); style trong TSX (index.tsx:147); class: `ui-nt__sr` (index.tsx:151), `ui-nt__track` (index.tsx:152); Tailwind: `[--ui-nt-lh:1.15em]` (index.css:3), `[--ui-nt-ease:cubic-bezier(0.22,_1,_0.36,_1)]` (index.css:4); biến: `--aui-tw-transform` (index.css:65), `--ui-nt-lh` (index.tsx:194).
- Motion: JS `requestAnimationFrame` (index.tsx:139) + CSS/SVG `animation:`, `@keyframes ui-nt-in` (index.tsx:223,237); `prefers-reduced-motion`: có nhánh (index.tsx:109,240).
- A11y: `aria-live`, `aria-hidden` (index.tsx:150,152).
- **Bằng chứng:** Mỗi chữ số có from/to riêng; với reduce, pos và from được đặt thẳng tới to ([`index.tsx:109–123`](../../../herdview/vendor/tavrix/code/motion/number-ticker/index.tsx#L109-L123)).
- **Fit (§2):** Học — nếu dùng cho tổng đã xác nhận thì chỉ animate nơi ít cập nhật; số deadline/read-act cần tức thì và tĩnh.

### `shimmer-loader` — Shimmer Loader

**motion · free · pending** | Cờ: — | Đề xuất: **có thể**.

- Nguồn (`wc -l`; thư mục [`motion/shimmer-loader/`](../../../herdview/vendor/tavrix/code/motion/shimmer-loader/)): `demo.css` 73; `demo.tsx` 70; `index.css` 75; `index.tsx` 153.
- Export (`index.tsx`): `SkeletonProps`ᵀ, `ShimmerTextProps`ᵀ, `Skeleton`, `ShimmerText` (index.tsx:13,26,41,61).
- Export phụ (không phải API entry): `ShimmerLoaderDemo` (demo.tsx:9), `default → ShimmerLoaderDemo` (demo.tsx:70).
- Props chính (Skeleton, index.tsx:41): `width?`, `height?`, `radius?`, `circle?`, `className?`, `style?` (index.tsx:15,17,19,21–23).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); style trong TSX (index.tsx:36); class: `ui-shm` (index.css:2), `ui-shm-text` (index.css:3); Tailwind: `[--ui-shm-base:#ececec]` (index.css:4), `[--ui-shm-glow:rgba(255,_255,_255,_0.9)]` (index.css:5); biến: `--aui-tw-border-radius` (index.css:64), `--aui-tw-flex-shrink` (index.css:67).
- Motion: CSS/SVG `animation:`, `@keyframes ui-shm-sweep` (index.tsx:109,111); `prefers-reduced-motion`: có nhánh (index.tsx:140).
- A11y: `aria-hidden` (index.tsx:48).
- **Bằng chứng:** Skeleton ở section motion lấy chiều rộng thay chiều cao khi circle và đặt borderRadius 50%; thanh mang aria-hidden ([`index.tsx:41–55`](../../../herdview/vendor/tavrix/code/motion/shimmer-loader/index.tsx#L41-L55)).
- **Fit (§2):** Đọc — có thể làm placeholder cô lập nếu recipe Loading chưa đáp ứng; không nhập nhầm với components/skeleton có live region.

### `text-reveal` — Text Reveal

**motion · free · ready** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`motion/text-reveal/`](../../../herdview/vendor/tavrix/code/motion/text-reveal/)): `demo.css` 57; `demo.tsx` 37; `index.css` 62; `index.tsx` 102.
- Export (`index.tsx`): `TextRevealProps`ᵀ, `TextReveal` (index.tsx:14,36).
- Export phụ (không phải API entry): `TextRevealDemo` (demo.tsx:9), `default → TextRevealDemo` (demo.tsx:37).
- Props chính (TextReveal, index.tsx:36): `text!`, `by?`, `stagger?`, `delay?`, `duration?`, `as?`, `once?`, `className?` (index.tsx:16,18,20,22,24,26,28–29).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-trv__p` (index.tsx:68), `ui-trv__w` (index.tsx:75); Tailwind: `[--ui-trv-blur:8px]` (index.css:3), `[--ui-trv-rise:0.35em]` (index.css:4); biến: `--ui-trv-blur` (index.css:28), `--ui-trv-rise` (index.css:29).
- Motion: CSS/SVG `animation:`, `@keyframes ui-trv-in` (index.css:33,49); `prefers-reduced-motion`: có nhánh (index.css:36).
- A11y: `aria-hidden` (index.tsx:99).
- **Bằng chứng:** Có nguyên văn trong span ui-trv__sr, còn các mảnh chữ để diễn hoạt nằm trong span aria-hidden ([`index.tsx:98–99`](../../../herdview/vendor/tavrix/code/motion/text-reveal/index.tsx#L98-L99)).
- **Fit (§2):** Không dùng cho log/report — đọc bằng mắt phải có đầy đủ chứng cứ ngay, không giãn thời gian theo từ.

### `tilt-card` — Tilt Card

**motion · pro · pending** | Cờ: — | Đề xuất: **không**.

- Nguồn (`wc -l`; thư mục [`motion/tilt-card/`](../../../herdview/vendor/tavrix/code/motion/tilt-card/)): `demo.css` 63; `demo.tsx` 38; `index.css` 66; `index.tsx` 101.
- Export (`index.tsx`): `TiltCardProps`ᵀ, `TiltCard` (index.tsx:11,26).
- Export phụ (không phải API entry): `TiltCardDemo` (demo.tsx:8), `default → TiltCardDemo` (demo.tsx:38).
- Props chính (TiltCard, index.tsx:26): `children!`, `maxTilt?`, `glare?`, `scale?`, `perspective?`, `className?` (index.tsx:13,15,17,19,21,23).
- Import ngoài React/relative: —.
- CSS: `demo.css` (rule), `index.css` (rule); class: `ui-tc-card` (index.tsx:95), `ui-tc-glare` (index.tsx:97); Tailwind: `[--ui-tc-radius:20px]` (index.css:3), `[--ui-tc-shadow:0_1px_2px_rgba(0,0,0,0.06),0_8px_24px_-12px_rgba(0,0,0,0.18)]` (index.css:4); biến: `--ui-tc-perspective` (index.css:9), `--ui-tc-radius` (index.css:20).
- Motion: JS `requestAnimationFrame` (index.tsx:66) + CSS/SVG `transition:` (index.css:23); `prefers-reduced-motion`: có nhánh (index.tsx:35; index.css:53).
- A11y: `aria-hidden` (index.tsx:97).
- **Bằng chứng:** Mỗi lượt place đọc bounding rect rồi ghi --rx/--ry theo toạ độ con trỏ đã clamp vào 0..1 ([`index.tsx:51–57`](../../../herdview/vendor/tavrix/code/motion/tilt-card/index.tsx#L51-L57)).
- **Fit (§2):** Không dùng cho thẻ quyết định — xoay theo con trỏ không giúp xác nhận đích; tránh đọc layout trên đường nóng.
