# O.8 — Hợp đồng lõi cho sức khoẻ fleet (HealthSample)

Worker viết theo O8-0 (06/12 16:30) trên phép đo của mã tại HEAD `654d3c01` (= `773e6a06` + một commit
chỉ docs ở `docs/research/2026-12-05-crossdesk/`, mã không đổi). Mọi brief O8-* lấy định nghĩa từ đây; đo
ra khác thì sửa file này trước, rồi làm. **[Đ]** = đo trong lượt này (`file:dòng` tại HEAD này, hoặc output
lệnh ghi bên cạnh); **[T]** = đề xuất chưa đo. Cha chưa đo phần này — mọi dòng [Đ] là của worker, Cha kiểm lại.

## 0. Số đo [Đ] — đã có gì, thiếu gì

| Thứ | Đã có | Chưa có |
|---|---|---|
| Thiết kế Vận hành trong mã | 0 khoá `ux.ops.*` ở `herdview/src/lib/i18n.ts` (grep 06/12); không có `FleetHealth`/`HealthSample`/`LayerObservation` trong `herdview/{src,adapter,server,test}`. Màn Machines = `src/components/MachinesView.tsx` (281 dòng) + `src/components/machines/{MachinesTable 378, MachinePage 252, MachineDetail 228, MachineDialog 200, HerdrMachinesSection 128, useGateRoster 104, PaneSummary 78, ConnectionLine 63}` = 1.608 dòng | §3.3 (FleetHealth, chỉ số, giờ yên ở Vận hành) — chưa có gì |
| Điểm vào RPC của adapter | `HerdviewCore.handle()` `herdview/adapter/core.ts:231`; `rpc` → `#rpc()` `:339–372`: `backend.rpc(...)` `:350`, trả lời `:340`/`:366`/`:369`; đếm đang bay theo **device** `rpcInFlight`/`MAX_RPC_IN_FLIGHT = 32` `:25, :245–249`; `classify()` `src/lib/protocol/hv.ts:166–169` chỉ ra `read`/`write`/`unknown` — không có họ lệnh | đồng hồ nào ở `#rpc` (không `performance.now()`/`Date.now()` trong `adapter/core.ts`, grep); độ trễ theo backend/họ lệnh |
| Tally sẵn có | `RpcCounter` `adapter/transport.ts:39–78`: `calls`/`failed` theo backend+method, trong tiến trình, bật bằng `HERDVIEW_RPC_COUNT=1`, in stderr mỗi 60 s (`startRpcSummary` `:102–130`); cả hai backend gọi qua `#observe(method, failed)` sau `await` (`adapter/tui-backend.ts:142, :157, :220, :223`; `adapter/hc-backend.ts:65, :70, :111, :114`) | thời lượng; khoá theo device/host; vòng ring; percentile |
| Backend hc | `request()` `adapter/hc/connection.ts:281–312`: `sentAt = performance.now()` ngay trước `transport.write` `:301`; `line.heardAt` cập nhật trên **mỗi chunk** `:335` (liveness của đường, dùng cho "hc stopped answering" `:295`); lời giải ở `onFrame` `:411–422` | `sentAt` là biến cục bộ của `request()`, không lưu vào `pending` → không trừ được theo từng lệnh; không có `rtt` nào |
| Backend tui | `NdjsonClient.request()` `adapter/ndjson.ts:32–70`: **một socket mới mỗi lệnh** (`createConnection` `:38`), timeout 10 s (`adapter/tui-backend.ts:155`) | đồng hồ |
| Probe liveness đã có | `backend.status()` gọi lúc hello (`core.ts:216–227`, bọc `withTimeout` 1,5 s `:220`): tui = `ping` 1,5 s (`tui-backend.ts:191–204`), hc = `hello()` (`hc-backend.ts:98–105`); kết quả `online/detail` trong `Hello.backends` (`BackendStatus` `hv.ts:260–267`, `Hello` `:268–277`) | thời lượng của probe (chỉ `online` + `detail`) |
| Trình duyệt | `Session.rpc()` `src/lib/client/session.ts:514–535`: gửi ở `#send` `:527` (định nghĩa `:368`), resolve ở `rpc.result` `:465–470`, `RPC_DEADLINE_MS = 15_000` `:137`; `attach.ts:770, :827` dùng `performance.now()` cho lease/focus | đồng hồ cho round trip; dấu thời gian phím→echo |
| Gate | `probeGateRoster()` `src/lib/client/gateRoster.ts:96–131` (socket ngắn, hello, đóng), `probeGate()` `:139–148` ghi `at: now()`; `rosterStore` `:54–76`; host đang sống nhận roster từ hello của Gate và `{t:"roster"}` (`src/lib/client/cloudProtocol.ts:60–65`); `useGateRoster.ts:22` `REFRESH_MS = 60_000` **chỉ** cho Gate không có device sống (`:66–101`) | thời lượng hello của Gate; mốc presence theo host đang sống |
| Hàng đợi | adapter→device: `Outbox` `adapter/pacer.ts:51–128`, `get pending()` `:71` (mọi payload đang chờ gửi tới device), `queuedEvents` riêng tư (chỉ `event`), trần `MAX_QUEUED_EVENTS = 4000` `:42`, đánh dấu `events_lost`; device→adapter: `queuedInputCount()` `src/lib/client/input-queue.ts:31` (một biến module, **mọi pane**, số mục nhập chưa được backend nhận, một send đang bay, không retry — `:1–8`), `maxTextBytes` 8192 `:76` | hàng đợi theo host/pane; byte |
| Quota | **Không có nguồn cấp host** trong `SessionState` (`session.ts:73–102`) hay `HostSession` (`src/lib/client/hosts.ts:89`). Nguồn TỒN TẠI nhưng **không phải cấp host, không dùng**: lỗi provider `class: rate_limit\|usage_limit\|billing` + `resetAt` của plugin agents theo worker/request (`plugin/agents/server/transcript.mjs:136–167`, `policy.mjs:9`); giới hạn đăng nhập 429 của operator (`server/operator.ts:110`); token bucket pacer 60 msg/s, burst 120 (`pacer.ts:2–36`, `LIMITS` `hv.ts:33`) là ngân sách gửi cục bộ | quota `{used, limit, unit}` theo host/backend |
| Giới hạn khung | `MAX_FRAME_BYTES = 256 KiB` (`src/protocol/envelope.ts:15`), `HELLO_TIMEOUT_MS = 10_000` `:18`, `RATE_MSG_PER_S = 60` `:21`, `RATE_BURST = 120` `:22` | — |
| Harness | `test/perf/terminal-perf.mjs` (phím→echo `t2−t0` p50/p95 `:480`, sentinel, CPU server, longtask), `test/perf/tui-scroll-invalidation.mjs:186`; SDD `measure.mjs` (Chrome/CDP, `docs/specs/2026-12-05-herdview-ux-completion/measure/measure.mjs:1–13`) | harness nào đo trong sản phẩm; số renderer/GPU tự chạy |

`grep -rn -i "p95\|p50\|latency\|rtt"` trong `src/ adapter/ server/ test/ scripts/` chỉ ra: 2 dòng shelf
catalog (`src/components/kit/insights/shelf.ts:192–193`) và harness (`test/perf/*`) — **0 dòng đo trong
`server/`, `adapter/`, `src/lib/client/`** [Đ].

## 1. Hình dữ liệu

```ts
/** Một mẫu sức khoẻ của MỘT đối tượng, đo ở MỘT nơi, trong MỘT cửa sổ. Web chỉ nhận; không trường nào bị suy. */
interface HealthSample {
  v: 1;
  /** Ai đo: `adapter` (bridge/adapter trên máy chủ) hay `browser` (trình duyệt này). Gate không tự báo. */
  source: "adapter" | "browser";
  subject: {
    /** HostId của `hosts.ts` (`local…` hoặc `cloud:<gate>:<deviceId>`). Adapter KHÔNG gửi `host` (nó không biết HostId
     * do trình duyệt đặt) — biên giới web đóng dấu từ `Session` trả lời (`readHealthSamples(raw, { host })`). Mẫu `browser`
     * tự ghi host của mình. Đúng một trong `host` / `gate` có mặt. */
    host?: string;
    /** Chỉ với `gate.hello`: `GateProbe.gate` (tên Gate, không phải HostId — hàng Gate chưa pair `MachinesTable.tsx:267–290`). */
    gate?: string;
    /** Chỉ với `rpc`/`backend.status`: backend bị hỏi. */
    backend?: "hc" | "tui";
    /** Họ lệnh = phần trước dấu chấm của method (`terminal`, `pane`, `session`, `agents`, `machine`, `doc`, `git`, `fs`, `ping`…). Không bao giờ method đầy đủ, params, id. */
    family?: string;
  };
  probeKind: "rpc" | "backend.status" | "gate.hello" | "device.rpc" | null; /** `null` chỉ trên mẫu mang `queue` (một lần đọc hàng đợi, không phải probe): khi đó `p50Ms`/`p95Ms` luôn null. */
  /** ISO, đồng hồ của máy đo, lúc tính mẫu (không phải lúc bắt đầu cửa sổ). */
  observedAt: string;
  /** Cố định 60_000 (§1.2). */
  windowMs: number;
  /** Số mẫu trong cửa sổ hiện tại (lỗi/timeout tính vào — §4.4). */
  n: number;
  /** null khi n < 5; nếu không null là số nguyên ms, nearest-rank. */
  p50Ms: number | null;
  /** null khi n < 20 HOẶC các mẫu không cùng probe + cửa sổ; không bao giờ lấy p50 thế. */
  p95Ms: number | null;
  /** Số mẫu lỗi/timeout trong cửa sổ (≤ n). */
  failed: number;
  /** null = không có nguồn (hôm nay: luôn null — §2f). limit null ≠ unlimited. Không cộng hai mẫu quota khác unit. */
  quota: { used: number; limit: number | null; unit: string; resetsAt: string | null } | null;
  /** null = không đo. Nói loại, không suy concurrency, không cancel/promote. */
  /** `kind` là tập đóng `QUEUE_KINDS` (`herdview/src/lib/protocol/health.ts`); loại lạ bị bỏ ở biên giới, không vẽ id thô. */
  queue: { kind: "transport.events" | "input.items"; depth: number; max: number | null } | null;
}
```

`probeKind` là tập đóng, lấy từ những thứ **có nguồn thật** ở §2:

| probeKind | Đo gì | Ai đo | Nguồn hôm nay |
|---|---|---|---|
| `rpc` | một lệnh `backend.rpc` trọn vẹn: adapter → backend → adapter (`core.ts:350`) | adapter | có móc, chưa đồng hồ [Đ] |
| `backend.status` | probe liveness của hello (`core.ts:220`; tui `ping`, hc `hello`) | adapter | có probe, chưa đồng hồ [Đ] |
| `gate.hello` | trình duyệt → Gate → hello của Gate (`gateRoster.ts:96–131`; host sống: hello của host) | browser | có probe, chưa đồng hồ [Đ] |
| `device.rpc` | cùng một lệnh nhìn từ trình duyệt: gửi `#send` → resolve `rpc.result` (`session.ts:514–535`) | browser | có móc, chưa đồng hồ [Đ] |

**Chưa có probe `input.echo`** (phím→echo PTY): trong sản phẩm không có chỗ nào biết byte nào của
`attach.data` là echo của phím nào (`attach.ts:770, :827` chỉ đánh dấu focus/lease); chỉ harness đo được
(`terminal-perf.mjs`, MutationObserver trên `.xterm-rows`, README "Định nghĩa phép đo"). Thêm probe này
vào sản phẩm là một quyết định riêng (O8-3), không bịa số từ `device.rpc` thay.

### 1.1 Luật

1. **Không bịa percentile.** p50/p95 chỉ từ các mẫu thật đã giữ trong ring (§4), nearest-rank trên mảng
   đã sắp; thiếu mẫu → `null`, không nội suy, không lấy cái kia thay.
2. **p95 chỉ gửi khi `n ≥ 20`** và mọi mẫu cùng `probeKind` + `windowMs` + `subject`; p50 khi `n ≥ 5` [T];
   `n < 5` → cả hai `null`, UI nói "n mẫu, chưa đủ nói".
3. **Mẫu cũ giữ giờ của nó, không trộn.** Mẫu có `observedAt` cũ hơn `windowMs` so với giờ máy đọc là
   "mốc cũ": UI hiện với `observedAt` của nó, **không** cộng vào cửa sổ hiện tại, không vẽ lên cùng trục
   với mẫu mới; host offline giữ mẫu cũ, không ghi 0 (thiết kế §4 "offline").
4. **Không cộng các đơn vị**: `n` của một probe không cộng với probe khác; `quota` khác `unit` không cộng;
   `queue` khác `kind` không cộng; "hàng đợi" ≠ "đang chạy".
5. **`null` ≠ 0 ≠ unlimited**: `p50Ms: null` là "không biết"; `depth: 0` là "đo được 0"; `quota.limit: null`
   là "nguồn không nói hạn mức", không phải "vô hạn".
6. **Mẫu không mang chữ**: không method, params, đường dẫn, id ngoài `subject`; `family` và `unit` là mã
   dữ liệu, UI dịch qua khoá đóng.
7. **Cùng dữ liệu → cùng mẫu** (hàm gộp thuần, §5); mẫu sai dạng ở biên (âm, NaN, `n` > 10 000, `observedAt`
   không ISO, `probeKind` lạ) → bỏ cả mẫu.

### 1.2 Cửa sổ cố định 60 000 ms [T]

Lý do: (i) nhịp tự nhiên sẵn có của fleet là 60 s — probe roster Gate `useGateRoster.ts:22`, dòng tổng kết
`RpcCounter` `transport.ts:115`; (ii) p95 cần ≥ 20 mẫu: ở nhịp refresh hiện có (3 lệnh/lần refresh,
`session.ts:610–612`, không định kỳ) một cửa sổ 60 s thường chưa đủ cho p95 — nói thật "n mẫu", không hạ
ngưỡng; (iii) cửa sổ ngắn hơn (10 s) làm p95 nhảy theo từng cú bấm. Adapter giữ mẫu 2 phút (hai cửa sổ) để còn tính "cũ" khi có người hỏi; không giữ lâu hơn — **khoá không ghi gì trong hai cửa sổ thì không được báo gì, kể cả `n = 0`** (O8-1, Cha); khoá chỉ im trong một cửa sổ vẫn báo `n = 0` với `observedAt` của lần hỏi.

## 2. Bảng nguồn — phép đo [Đ]

| # | Số | Nơi lấy được hôm nay | Ai đo | Có chưa | Ghi chú |
|---|---|---|---|---|---|
| a | Round trip RPC theo backend (`tui`, `hc`) | `core.ts:350` (`await backend.rpc`) — bọc `performance.now()` hai đầu | adapter | **chưa** (có móc, không đồng hồ) | Lệnh của adapter tự trả (`backend_unavailable` `:344`, `unknown_method` `:346`, `act_required` `:347–348`, `busy` `:245–248`) không tới backend → không tính |
| a' | … và theo họ lệnh | `family` = phần trước `.` của `payload.method` tại `#rpc` (danh sách method đóng ở `hv.ts:37–130` `HC_READ_METHODS`/`TUI_READ_METHODS`/`*_WRITE_METHODS`); `classify()` `:166–169` không trả họ | adapter | **chưa** | Không gửi method đầy đủ lên web |
| a'' | Round trip trông từ trình duyệt | `session.ts:514–535` (`#send` `:527` → resolve `:465–470`) | browser | **chưa** | Gồm chiều về tới trình duyệt, **không** gồm chờ `Outbox` (`rpc.result` đi thẳng, `pacer.ts:46–50`) — khác `rpc` của adapter, không thay thế nhau |
| b | Chân Gate (presence/roster) | Gate **không** có host sống: `probeGateRoster()` `gateRoster.ts:96–131` mở socket, hello, đọc `agents[]`, đóng (`useGateRoster.ts:22, :66–101`), `probeGate()` `:139–147` ghi `at`. Gate **đang sống**: hello của chính kết nối fleet trong `cloudOpener()` `src/lib/client/cloudTransport.ts:9–20` (`onRoster` mặc định đăng roster ở `:20`) và `{t:"roster"}` (`cloudProtocol.ts:60–65`) | browser | mốc **có** (`GateProbe.at`), thời lượng **chưa** | **Không mở socket thứ hai để đo**: socket thứ hai cùng device làm Gate thay thế kết nối đang sống của fleet (`gateRoster.ts`, chú thích trên `rosterStore`). Gate sống đo ở hello của `cloudOpener`; Gate không sống đo ở `probeGateRoster`. Mốc presence ở Gate không chứng minh adapter/backend đã bắt tay (thiết kế §3.1) — hai mẫu riêng |
| c | Round trip PTY phím→echo | không có trong sản phẩm; `attach.ts:770, :827` là dấu lease/focus; `controller.input()` `session.ts:773–777` chỉ trả "đã gửi frame" | — | **chưa có nguồn** | Chỉ harness: `test/perf/terminal-perf.mjs` (t0 InputEvent → t2 DOM). Không đo bằng `device.rpc` thay |
| d | Hàng đợi | adapter→device `Outbox.pending` `pacer.ts:71` (mọi payload), `queuedEvents` (riêng tư, chỉ event), trần `MAX_QUEUED_EVENTS = 4000` `:42`; device→adapter `queuedInputCount()` `input-queue.ts:31` | adapter / browser | số **có**, chưa đi ra ngoài | Loại: `transport.events` (sự kiện + chunk attach chờ tới device) và `input.items` (mục nhập chờ backend nhận). **Không** suy concurrency |
| e | hc `sentAt`/`heardAt` | `connection.ts:301` (cục bộ trong `request()`), `:335` (mỗi chunk), dùng `:295` | adapter | có, **cấp đường**, không cấp lệnh | Không phải RTT; có thể dùng làm "đường còn nghe" nhưng không phải mẫu |
| f | Quota theo host | **chưa có nguồn**. Tồn tại nhưng không dùng: `resetAt`/class lỗi provider của plugin agents (`transcript.mjs:150–167`) — theo worker/request; 429 đăng nhập (`operator.ts:110`); pacer (`pacer.ts:2–36`) | — | **chưa có nguồn** | Ghi `quota: null`; khi có nguồn thì thêm `unit` đóng, không dùng ba nguồn trên |

## 3. Vận chuyển — không mở polling/socket mới

Hai cách, so sánh trên mã:

**(i) Piggyback vào lần refresh đang có.** Lần refresh duy nhất của fleet là `Session.refresh()` →
`#flushRefresh()` → `#refreshBackends()` (`session.ts:560–612`): đọc `hc terminal.list`, `tui
session.snapshot`, `hc doc.get` (`:610–612`) — chạy lúc hello, khi có sự kiện cấu trúc, khi Explorer/Machines
gọi `refresh()`; **không định kỳ** (grep `setInterval` trong `session.ts` không có). Nút "Kiểm tra lại" của
Machines gọi `host.refresh()` cho mỗi host online + dò roster (`MachinesView.tsx:128–150`, đọc ở `:139`).
Probe định kỳ duy nhất là roster Gate 60 s cho Gate không sống (`useGateRoster.ts:22, :94–101`). Piggyback
vào `rpc.result` của `session.snapshot` nghĩa là sửa hình kết quả của Herdr — không làm. Piggyback vào
`hello` (`Hello` `hv.ts:268–277`, dựng ở `core.ts:216–227`) thì được: thêm `health?: HealthSample[]` — một
lần mỗi kết nối/reconnect, không tốn round trip, nhưng **chỉ là mảnh lúc kết nối**, không làm tươi được.

**(ii) Đọc có chủ ý.** Một kinds mới của thiết bị→adapter `health.ask` (giống `hello.ask` `hv.ts:174–177`,
rẽ ở `core.ts:239–241`) và adapter→thiết bị `health` (vào `AdapterPayload` `hv.ts:328`): adapter trả các mẫu
hiện có của đúng device đang hỏi, tính percentile lúc đó. Một round trip, **read scope được xem** (D09: read
xem; act chỉ chỉnh giờ yên), không đụng backend, không socket mới (đi trên socket của host đó),
`state.send` đi thẳng như `rpc.result` (`pacer.ts:46–50`; `#rpc` dùng `state.send` qua `reply()` `:340`).

**Khuyến nghị [T]: (ii) là chính, (i) là mảnh đầu.** `hello.health` cho mốc ngay khi kết nối (để màn không
trống), `health.ask` khi mở Vận hành và khi bấm "Kiểm tra lại" (đúng host: gửi trên `useHost()` của hàng —
`Hosts` giữ một `Session` mỗi host, `hosts.ts:255–256`). Không piggyback vào refresh vì refresh không định
kỳ và đã là 3 lệnh của backend. Mẫu `browser` (`device.rpc`, `gate.hello`) trình duyệt tự có, không hỏi ai.

- **Scope**: `health.ask` cho phép ở `read` lẫn `act`; không có lệnh nào sửa mẫu ở adapter.
- **Kích thước tối đa** (Cha chốt 06/12): ≤ 29 mẫu/lần trả lời (13 họ × 2 backend + 2 `backend.status` + 1 hàng đợi — 13 họ
  là số đo được từ danh sách method `hv.ts:37–130`: `terminal pane workspace tab machine agent file server doc worktree
  templates session layout`), mỗi mẫu ≤ 256 B JSON (không có `host` trên dây) → trần **8 KiB**, đo bằng `Buffer.byteLength`
  của khung; vượt → bỏ họ ít mẫu nhất trước, không bỏ `n`/`p50`; so với `MAX_FRAME_BYTES` 256 KiB (`envelope.ts:15`) là
  không đáng kể, không làm đứt nhịp pacer.
- **Không chữ**: chỉ `family`, `probeKind`, số, ISO; `device` id không đi vào mẫu.

## 4. Luật thu thập ở bridge/adapter [T]

1. **Đếm ở đâu**: `core.#rpc` (`core.ts:339–372`): `t0 = performance.now()` ngay trước `backend.rpc`
   (`:350`), `t1` ngay sau `await` (dù thành công hay lỗi); `backend.status()` trong `hello()` (`:220`):
   cùng hai mốc. Khoá ring = `${device}\0${backend}\0${probeKind}\0${family}` (bốn đoạn — O8-1; `probeKind` nằm trong khoá để họ rpc tên `status` không đè lên `backend.status`); `family` từ `payload.method` (không lưu method). Trình duyệt: `session.ts:514` hai mốc quanh `#send`/resolve; `gate.hello` hai mốc trong
   `probeGateRoster` (mở socket → hello) [T].
2. **Giữ bao nhiêu**: ring 64 mẫu/khoá (mảng Float64 512 B), ≤ 32 khoá/device (tối đa thật 29 — §3) → ≤ 16 KiB/device, khoá đầy thì bỏ khoá lâu không ghi nhất; giữ mẫu
   tối đa 2 phút (hai cửa sổ 60 s) để phân biệt "cũ"; percentile **chỉ tính khi có người hỏi**
   (`health.ask`/hello): sắp 64 số — không đo từng khung hình, không timer mới, không đụng `Pump`
   (`attach.data` không đo ở adapter: không biết echo của phím nào).
3. **Bỏ mẫu khi thiết bị rời**: `dropDevice()` (`core.ts:268–278`) xoá ring của device cùng pumps/outbox;
   không giữ theo host sau khi rời — "mốc cũ" chỉ còn ở trình duyệt dưới dạng mẫu đã nhận (giữ
   `observedAt` của nó).
4. **Sampler lề**: lỗi và timeout **có** vào mẫu (tính vào `n` và `failed`) — một backend chậm đến mức lỗi
   là điều người vận hành cần thấy; **không** vào mẫu: lệnh adapter tự trả trước khi tới backend
   (`backend_unavailable`, `unknown_method`, `act_required`, `busy` — `core.ts:344–348`), và `frame_too_large`
   (`:363–364`, là lỗi khung của bridge). Mẫu > 60 s (treo) vẫn giữ nguyên giá trị, không cắt.
5. **CPU**: 2 × `performance.now()` mỗi lệnh (không mỗi khung), 1 `Map.get` + ghi 1 số; tính percentile
   theo yêu cầu. Không đo ở `Pump.push`, không ở `onFrame` của hc.

## 5. Kế hoạch test

- **Hàm thuần gộp mẫu** (`adapter/health.ts`, node:test ở `herdview/test/health-model.test.ts`): ring giữ
  đúng 64, bỏ mẫu ngoài 2 phút; percentile nearest-rank đúng trên dãy biết; `n < 20` → `p95Ms null`, `n < 5`
  → cả hai null; mẫu cũ (quá `windowMs`) không vào `n`; junk (âm, NaN, Infinity, chuỗi, `n` > 10 000,
  `probeKind` lạ, `observedAt` không ISO) bị bộ đọc web bỏ cả mẫu; cùng dữ liệu → cùng kết quả; `failed ≤ n`.
- **Bridge với backend giả trả chậm** (`herdview/test/health-core.test.ts`, `FakeBackend` của
  `test/helpers.ts` với `rpc` sleep 5/15 ms): `health.ask` trên channel read trả mẫu `rpc` của đúng
  backend/họ với `n` đúng số lệnh; lệnh `busy`/`act_required` không vào mẫu; `dropDevice` xoá mẫu;
  `hello` có `health`; gói trả lời ≤ 4 KiB với 16 khoá; một backend trả lỗi → `failed = 1`, `n = 1`.
- **Firefox `FleetHealth`** (O8-2, `herdview/test/ui/fleet-health-firefox.mjs` + manifest): fixture hai
  host — A rớt (mẫu cũ giữ `observedAt`, không 0), B còn (p50 có, p95 `null` khi n < 20, có khi n ≥ 20),
  quota `null` ("chưa có nguồn", không "vô hạn"), queue hai loại, mẫu từ host trước không vẽ dưới host sau; contrast ≥ 4,5:1 hai theme, 44×44, không tràn ngang, `page.err()` rỗng, không ghi. **Đã có (O8-1):** `herdview/test/health-model.test.ts` (ring, percentile, biên giới), `test/health-core.test.ts` (bridge + backend giả), `test/health-protocol.test.ts` (hai transport, `Session.health()`, dấu dò Gate chết), `test/health-gate-hello.test.ts` (dấu hello của kết nối Gate sống: một dấu mỗi lần thử, không dấu khi Gate từ chối).

## 6. Quyết định cần Cha chốt trước O8-1

1. **Chạm file đã duyệt của frame**: `herdview/AGENTS.md` ("The terminal frame is the signed-off build")
   giữ `lib/client/{attach,session}.ts`, "the protocol and adapter files" và suite của chúng; O8-1 đụng
   `adapter/core.ts` và `src/lib/client/session.ts` (không đụng `attach.ts`, `pacer.ts`, `envelope.ts`).
   Tiền lệ: `hv.ts` đổi 6 commit, `session.ts` 2 commit sau 02/12 (fleet `8e21ca51`, O5b-2 `070e78c8`), cổng
   là frame-diff + suite `terminal-*`. O8-1 **không đổi hành vi** của các file này (chỉ thêm mốc thời gian và
   một kinds không đụng terminal) — vẫn chạy frame-diff với dist 0.16.10 và
   `--only terminal-input,s3-input,s6-machines,fleet`.
2. **`probeKind` đóng 4 giá trị**, không có `input.echo` cho tới khi có nguồn trong sản phẩm (O8-3 quyết).
3. **Cửa sổ 60 s, ngưỡng 5/20** — số [T], Cha có thể đổi trước O8-1.
4. **`queue.input.items` là của trình duyệt, không theo host** (`input-queue.ts:20–31` biến module): hoặc
   gửi kèm `subject.host` của host đang xem kèm chú thích "của thiết bị này", hoặc bỏ khỏi O8-1.

**Cha chốt 06/12 16:50** (sau khi kiểm lại từng `file:dòng` ở §0, §2 tại `654d3c01` — khớp):

1. **Được chạm file frame** (`adapter/core.ts`, `src/lib/client/session.ts`, `hv.ts`) với điều kiện đã viết ở mục 1: chỉ thêm mốc thời gian và kinds không đụng terminal; cổng frame-diff với dist 0.16.10 + `--only terminal-input,s3-input,s6-machines,fleet`. Không đụng `attach.ts`, `pacer.ts`, `envelope.ts`.
2. **`probeKind` đóng 4 giá trị**; không `input.echo` cho tới khi có nguồn trong sản phẩm (O8-3 quyết).
3. **Cửa sổ 60 s, ngưỡng 5/20** giữ [T]; O8-2 đo trên dữ liệu thật xem `n` thường là bao nhiêu rồi mới xét lại.
4. **`queue.input.items` không phát trong O8-1** — số của cả thiết bị không được gán cho một host (luật "sai chủ thể"); O8-2 nếu hiện thì một dòng riêng ở cấp thiết bị, không nằm trong mẫu của host.
5. **`subject.host` không đi trên dây từ adapter**; biên giới web đóng dấu từ `Session` trả lời. Mẫu `gate.hello` mang `subject.gate`, không `host`.
6. **`gate.hello` của Gate đang sống đo ở hello của `cloudOpener`, không mở socket thứ hai** (mục b ở §2).
7. Số perf ở `O8-plan.md` O8-3 là số harness Firefox headless kết xuất phần mềm, local. Entry JS ghi cả hai cách đo: vite báo 328 kB gzip lúc build 15:48 (Cha), `gzip -9` 324 692 B (worker) — cùng bản mã, khác công cụ; ngân sách SDD §4 `:112` (JS ≤210 KiB, CSS ≤35 KiB) là [T].

**Cha chốt thêm 06/12 17:10, sau khi nghiệm thu O8-1 (request `471cc296`):**

8. **Lệch của O8-1 được nhận:** khoá ring bốn đoạn (§4.1); mẫu hàng đợi mang `probeKind: null` và không có percentile; `core.hello(scope, device?)` — hello của bridge tự gọi (một tham số, `bridge.ts`) không mang `health`; hai file brief không nêu nhưng phải sửa: `src/lib/client/cloudProtocol.ts` (thiếu `case "health"` thì trả lời rơi ở đường Cloud) và `src/lib/client/hosts.ts` (`healthHost` = id của host).
9. **Biên giới không tin `host` hay `gate` trên dây**: mẫu từ adapter mang `subject.host` hoặc `subject.gate` bị bỏ, không sửa; dấu host chỉ do `Session` trả lời đóng (`readHealthSamples(raw, { host })`).
10. **`queue.kind` tập đóng** (`transport.events`, `input.items`), `max` được `null` ("nguồn không biết trần", không phải "vô hạn"); `input.items` vẫn trong tập nhưng O8-1 không phát (mục 4).

## 7. Thứ tự giao

O8-1 (core: §1, §3 ii, §4, §5 hai test đầu) → O8-2 (web: `FleetHealth` theo thiết kế §3.3/§5, i18n
`ux.ops.*`) → O8-3 (ngân sách §4 của SDD, có số đo ở `O8-plan.md`). Không lát nào mở polling/socket mới.
