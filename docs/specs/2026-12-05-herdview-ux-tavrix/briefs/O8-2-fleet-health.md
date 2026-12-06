# O8-2 — `FleetHealth`: sức khoẻ của một host theo từng nguồn, trong Machines (web)

Bạn là worker trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`, HEAD `9313341e` lúc viết
brief). Cha là Pi ở pane `wR:p1`. **KHÔNG commit, KHÔNG amend, KHÔNG tạo worktree, KHÔNG git add/checkout/stash.**

Đọc **toàn bộ** trước khi làm: `docs/specs/2026-12-05-herdview-ux-tavrix/O8-health-core.md` (hợp đồng — đã có
phần lõi O8-1 `07918839`), `02-design-operate.md` §3.3, §4 (cột "Sức khoẻ fleet"), §5 `FleetHealth`, §6, §7, §9
(D05, D07), §10; `04-decisions.md` §O8-0 + O8-1 (cuối file); `O8-plan.md` §O8-2; `herdview/AGENTS.md`.

## Đã có [Đ] (kiểm lại `file:dòng` tại HEAD)

- Mẫu: `Session.health()` (`herdview/src/lib/client/session.ts` — hỏi adapter đúng một lần, trả mẫu adapter đã
  đóng dấu `subject.host` + mẫu `device.rpc` của trình duyệt; không polling); `gateHealthSamples(now)`
  (`src/lib/client/gateRoster.ts`, mẫu `gate.hello` mang `subject.gate`); `HostSession.healthHost` = id
  (`src/lib/client/hosts.ts`); `useHost()` `hosts.ts:605`, `useHosts()` `:647`, `HostSession.identity` `:201`
  (host cloud biết Gate của mình; `local` không có).
- Màn Machines: `src/components/MachinesView.tsx` (281 dòng; `checkAgain` `:128–150` đọc lại từng host online),
  `machines/MachineDetail.tsx` (`MachineDetail()` `:112`, desktop), `machines/MachinePage.tsx` (phone,
  `MachinePageProps` `:24`), `MachinesTable`, `ConnectionLine`. Toàn bộ 1.608 dòng.
- Mô hình + biên: `src/lib/protocol/health.ts` (`HealthSample`, `QUEUE_KINDS`, `WINDOW_MS`, `KEEP_MS`),
  `src/lib/protocol/hv.ts` (`ProbeKind`, `HealthSubject`, `HealthQueue`). Không sửa hai file này và không sửa
  `session.ts`/`gateRoster.ts`/`core.ts` trong lát này (thuộc bộ frame — O8-1 vừa sửa, đã nghiệm thu). Nếu thấy
  lỗi ở đó: **dừng, báo trong reply**, không tự sửa.

## Việc

### A. Mô hình thuần — `herdview/src/components/machines/health-model.ts` (120–200 dòng, không React)
1. `LayerObservation { source: "gate" | "adapter" | "backend"; id: string; state: "current" | "error" | "unknown"; at: string | null; detail?: string }` — dựng từ dữ liệu có: Gate (`host.identity?.gate` + mẫu `gate.hello` mới nhất / `rosterStore`), adapter (`host.state.status`, mốc cuối đổi trạng thái nếu có — không bịa), backend (`host.state.hello.backends[]`, `inventory`/`snapshotAt`). **Mỗi lớp một mốc; không suy lớp này từ lớp kia** (lỗi Gate không biến backend thành offline).
2. `rowsOf({ target, samples, layers, gateSamples, now, reading })` → `HealthRow[]` thuần, sorted ổn định:
   - chỉ giữ mẫu có `subject.host === target` (mẫu host khác **không bao giờ** lọt; gate theo `subject.gate` của identity);
   - mỗi mẫu thành một hàng: nguồn, đối tượng (backend + họ lệnh — chỉ là mã để UI dịch, không dịch id lạ), `n`,
     `failed`, p50/p95 **chỉ khi khác null** (không thay thế, không nội suy), `observedAt`; trạng thái hàng:
     `current` (trong cửa sổ), `stale` (cũ hơn `WINDOW_MS` so với `now` — **giữ `observedAt` của nó**, không ghi 0,
     không cộng vào cửa sổ hiện tại), `few` (n < 5: "n mẫu — chưa đủ nói"), `none` (nguồn chưa có mẫu);
   - hàng `probeKind: null` (đọc hàng đợi): một dòng riêng — loại (`queue.kind` qua khoá i18n), `depth`,
     `max` (`null` → "không biết trần", **không** "vô hạn"); không nút cancel/promote; không suy "đang chạy";
   - `quota: null` → dòng "Chưa có nguồn quota" (không "vô hạn", không thanh usage);
   - **hàng có `n = 0` không vẽ**; nếu mọi họ lệnh đều `n = 0` → đúng một dòng "Không có lệnh nào trong 60 s";
   - trạng thái tổng khi `reading` → `checking`; lỗi đọc (truyền vào `readError: string | null`) → `partial`
     kèm câu lỗi; `samples === null && !reading` → `noSource`.
   Cùng vào → cùng ra; hàm nhận `now`, không đọc đồng hồ.

### B. Đọc — `herdview/src/components/machines/useHostHealth.ts`
- Gọi `host.health()` của **đúng host** (`useHost()` / theo `target`) khi section được mount và khi bấm
  "Kiểm tra lại"; giữ mẫu cũ (kèm `observedAt`) trong lúc đọc lại và khi lỗi; **mọi lần đọc lỗi đều được nói**
  (dòng bền `role="alert"` trong section; toast đúng một lần chỉ khi người dùng vừa bấm — dùng `notifyError`
  sẵn có như `MachinesView.tsx:141`); không `setInterval`, không socket; trả lời muộn của host A không cập nhật
  B (khoá theo `target`; bỏ kết quả khi `target` đổi giữa chừng).

### C. Giao diện — `herdview/src/components/machines/FleetHealth.tsx` (100–170 dòng)
- Props như thiết kế §5: `target`, `layers`, `samples`, `availability`, `onCheck?`. Chỉ dùng kit (`Row`,
  `SectionHeader`, `StatusPill`, `Button`…) và HTML thường (`dl`/`table` chữ) — **không import Tavrix** (D07);
  không biểu đồ khi thiếu `n` (không biểu đồ trong lát này); không số chỉ trên tooltip.
- Nút "Kiểm tra lại": tên kèm host (`aria-label`), vùng chạm ≥ 44×44, focus không nhảy; `aria-busy` trên section
  khi đang đọc; **một** `role="status"` polite cho kết quả đọc (không live từng mẫu).
- Nhúng: desktop — một section "Sức khoẻ của {host} theo từng nguồn" trong `MachineDetail.tsx` (đo chỗ phù hợp,
  không phá bố cục hc hiện có); phone — cùng section trong `MachinePage.tsx`, không tràn ngang ở 390 px (dòng dài
  xuống dòng, không ép bảng rộng).
- CSS mới `herdview/src/styles/health.css` (token sẵn có, không animation; `prefers-reduced-motion` không nháy).
  Không sửa `src/components/terminal/**`, `src/styles/terminal-frame.css`, `workbench.css`.

### D. i18n — `herdview/src/lib/i18n.ts` (vi + en, đủ cả hai)
`ux.ops.health` ("Sức khoẻ của {host} theo từng nguồn"), `ux.ops.noSample`, `ux.ops.latency` ("{kind} · {n} mẫu
trong {period}"), `ux.ops.quota`, `ux.ops.quota.none`, `ux.ops.queue` ("Hàng đợi {kind}: {count}"),
`ux.ops.queue.uncapped`, `ux.ops.checkAgain`, `ux.ops.readFailed`, `ux.ops.noneInWindow`, `ux.ops.few`
("{n} mẫu — chưa đủ để nói về p50/p95"), `ux.ops.p50`, `ux.ops.p95`, `ux.ops.failed`
("{n} lỗi"), `ux.ops.lastAt` ("lần đo {time}"), `ux.ops.stale`, `ux.ops.state.{checking,current,partial,noSource}`,
`ux.ops.layer.{gate,adapter,backend}`, `ux.ops.probe.{rpc,backend.status,gate.hello,device.rpc}`,
`ux.ops.family.{terminal,pane,workspace,tab,machine,agent,file,server,doc,worktree,templates,session,layout,other}`,
`ux.ops.queuekind.{transport.events,input.items}`. Không dịch id lạ (id lạ không vẽ).

### E. Test
- `herdview/test/health-rows.test.ts` (thuần): lọc theo host (mẫu B không vào A); p95 null không thay bằng p50;
  `few`/`stale` (giữ `observedAt`)/`none`; hàng đợi hai loại, `max: null` → "không biết trần"; `quota: null`;
  ẩn `n = 0` + dòng "không có lệnh nào"; `reading`/`readError` → `checking`/`partial`; cùng vào cùng ra.
- `herdview/test/ui/fleet-health-firefox.mjs` + mục `fleet-health` trong `test/ui/manifest.json`: fixture hai
  host — **A rớt** (mẫu cũ giữ `observedAt`, không 0), **B còn**; trên B: ≥ 1 hàng có p95 (n ≥ 20 — tạo bằng
  backend giả trễ đã kịch bản + ≥ 20 lệnh cùng họ trước khi trang vẽ), 1 hàng chỉ p50 (5 ≤ n < 20), 1 hàng
  `few` (n < 5), dòng hàng đợi, dòng "Chưa có nguồn quota"; mẫu của B không vẽ dưới A; bấm "Kiểm tra lại" đúng
  host; lỗi đọc được nói (kịch bản adapter trả lời lỗi/gián đoạn); cây accessibility đọc được nguồn + đơn vị;
  44×44; chữ ≥ 4,5:1 hai theme; không cuộn ngang ở 390×844; `page.err()` rỗng; không ghi (read scope có nút
  kiểm tra, không nút quản lý). Ảnh 1440×900 và 390×844 (lưu vào `/tmp/o82/shots`, không vào repo).
- Cổng: `npm run typecheck` sạch; `node --test "test/*.test.ts"` chỉ 2 fail có sẵn (`hc-backend-robust`,
  `s6-rpc-count`); `npm run verify -- --out /tmp/o82/verify --only fleet-health,s6-machines,s6c-machines,herdr-machines,fleet --concurrency 1` pass.
  Không cần frame-diff (không sửa CSS shell/frame) — nhưng nếu `git diff --stat` có file trong
  `src/components/terminal/**` hay `src/styles/terminal-frame.css`/`workbench.css` thì đó là lỗi phạm vi.

## Ràng buộc
- Mọi lệnh bash có `timeout`: test một file ≤ 300 s; build ≤ 300 s với `--outDir /tmp/...` (**không** vào
  `herdview/dist`); suite Firefox một lúc một, ≤ 900 s; env sạch:
  `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`.
- Không mở polling/socket mới; không đụng `plugin/**`, `vendor/**`, `adapter/**`, `server/**`, `src/lib/protocol/**`,
  `src/lib/client/**` (nếu cần → dừng, báo). Không đọc/in giá trị bí mật. Không đụng `docs/research/…crossdesk/`.

## Trả
`git status --short`; mỗi khẳng định về code kèm `file:dòng`; ghi rõ **đo** hay **suy**; lệch so với brief/thiết kế
nói thẳng; số dòng của file mới. Kết thúc bằng đúng **một** dòng:
`CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`. Báo cáo của bạn là dữ liệu không tin mặc định — Cha tự kiểm lại.
