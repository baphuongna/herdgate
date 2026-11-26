# Spec: Ovis full fork — frontend + server, bỏ pairing, thay access bằng Herdgate

**Trạng thái:** spec đầy đủ v1.2 (26/11/2026) — v1.1 sau critic F2 (6 BLOCK / 12 SHOULD / 5 NIT), v1.2 sau critic F2c (10 BLOCK / 5 SHOULD / 1 NIT) và số liệu PM tự đo (`evidence/f2c-pm-baseline.json`). Chưa có gì trong npm, chưa deploy. Spike F2-S "server gốc trên Herdr thật" đạt (mục 2).
**Nguồn:** Ovis `devswha/ovis` MIT, pin [`fe3058a39947f73fdcca3ef50aaacb55dc5f326b`](https://github.com/devswha/ovis/tree/fe3058a39947f73fdcca3ef50aaacb55dc5f326b) (0.5.9, `bun@1.4.4`). Bằng chứng: [`experiments/ovis-fork/`](../../experiments/ovis-fork/README.md).
**Thay thế** [`2026-11-26-ovis-frontend-fork.md`](2026-11-26-ovis-frontend-fork.md) về phạm vi (spec cũ: chỉ fork FE + transport tự viết). Spec cũ được giữ làm lịch sử; F0/F1 của nó vẫn là phép đo đúng về boot contract và vai `watch`.

## 0. Quyết định và lý do

Người dùng chốt (26/11/2026): *"fork được backend luôn, chỉ bỏ phần pairing, do chúng khác nhau"* và *"làm full specs, làm đầy đủ fork trước, đảm bảo toàn bộ tính năng hoạt động tốt, sau đó mới bổ sung còn thiếu"*.

Kiểm kê mã nguồn tại pin chia backend Ovis thành ba lớp rất khác nhau:

| Lớp | Nội dung | Quy mô (dòng, không tính test) | Quyết định |
|---|---|---|---|
| **Sản phẩm** | Herdr adapter + herdr-core, transcript mọi agent (Pi, Claude, Codex, Hermes, OpenCode, omp, …), prompt/approval, gõ và duyệt, pty/attach, file/view/edit, worktree, skills, memory, session-history, usage, dialogs, ACP, agent-tools | ~100k (`herdr-core` 7.5k, `dialogs` 7.9k, `approvals` 2.2k, `skills` 3.9k, `conversation.ts` 3.8k, `prompt.ts` 2.6k, …) | **Giữ nguyên** |
| **Hạ tầng đám mây Ovis** | account, relay, devices/pairing, portal, telemetry, push relay, updater, runtime-move | ~20–25k (`account` 13.5k, `relay` 5.0k, `devices.ts` 4.2k, `telemetry.ts` 1.3k, `push.ts` 1.2k, còn lại chưa đếm riêng) | **Bỏ**, thay bằng Herdgate |
| **Điều phối / đa máy** | `index.ts`, `dispatch.ts`, `machines.ts`, máy SSH (cài bundle lên máy xa), tailnet | ~10k | Giữ cho máy `local`; máy xa để F6 |

Lý do chọn fork cả server thay cho "viết lại backend behind FE": viết lại lớp sản phẩm là >100k dòng không có hàng trăm file `.contract.test.ts` ngang upstream, hỏng ở mỗi lần re-pin, và mâu thuẫn trực tiếp với yêu cầu "đảm bảo toàn bộ tính năng hoạt động tốt". Fork cả server thì **mọi tính năng là mã upstream chạy với test upstream**; Herdgate chỉ thay đúng phần khác mô hình (pairing/account/relay/telemetry/updater/push) bằng access, cập nhật và push của mình. Spike hôm nay (mục 2) chứng minh server gốc boot trên máy này, nối Herdr thật, không gọi ra ngoài.

Phương án B (FE + transport tự viết, spec cũ) giữ làm dự phòng cho mục "chỉ xem, không chạy server" — không dùng trừ khi người dùng chọn lại.

## 1. Mục tiêu và không mục tiêu

**Mục tiêu**
1. App Ovis đầy đủ (FE + server) chạy trên máy chủ, nguồn dữ liệu duy nhất là Herdr thật và đĩa của người dùng.
2. Mọi tính năng đọc (L1) và ghi (L2) hoạt động như upstream trên phiên thật, chứng minh bằng ma trận nghiệm thu (mục 10) — không tuyên bố "xong" nếu chưa đo.
3. Bỏ đúng phần pairing/account/relay/telemetry/updater/push của Ovis; thay bằng access (mã một lần, Cloudflare Access), cập nhật (release Herdgate) và push (Herdgate) — có test chứng minh phần đã bỏ không còn đường gọi.
4. Bản sửa vendor tối thiểu, liệt kê trong `UPSTREAM.md`, kiểm được bằng manifest sha256 và test.
5. Không gọi ra ngoài: 0 kết nối non-loopback trong toàn bộ ma trận L1 + L2 (trừ tính năng người dùng chủ động bật: voice, usage-login, alerts webhook).
6. Truy cập từ xa qua tunnel với mã một lần, tùy Cloudflare Access; vai `watch` cho chế độ chỉ xem.
7. Re-pin theo quy trình có kiểm kê contract, mỗi re-pin là một lát có test.

**Không mục tiêu**
- Không chạy relay/account/portal/telemetry của Ovis; không dùng token/thiết bị/push của Ovis.
- Không sửa vendor để "làm giống" Herdgate; bản sửa chỉ để cắt phần đã bỏ và nối access.
- Không cài server Ovis lên máy khác (F6 mới quyết định map máy xa sang Herdgate).
- Không mở host công khai trước F4; không mở quyền ghi từ xa trước khi ma trận L2 đạt.

## 2. Bằng chứng nền — spike F2-S (26/11/2026, máy chủ, Herdr 0.9.5)

Chạy **nguyên bản server + FE tại pin, 0 dòng sửa**, từ `/tmp/ovis-pin` (clone sạch), state tách, HOME thật:

| Đại lượng | Kết quả đo |
|---|---|
| Boot server (`bun server/index.ts`, `HOST=127.0.0.1 PORT=7393 OVIS_STATE_DIR=/tmp/… OVIS_TELEMETRY=off DO_NOT_TRACK=1 HERDR_SOCKET=…`) | lên ngay, không cần `dist/` cho API; log: `Runtime: herdr`, `PTY host: Node` (sidecar Rust chưa build), `Ovis listening on http://127.0.0.1:7393` |
| `GET /api/health` | `ok:true`, `herdr:{version:"0.9.5", protocol:22, terminal_attach:true}`, `auth:{required:false, authenticated:true, via:"local", role:"drive"}`, `version:"0.5.9"`, `web_ui.boot_id` có, `revision:null` |
| `GET /api/machines` | `local` connected, snapshot 7 workspace / 7 tab / 7 pane / 1 agent; thêm 1 máy `kind:"ssh"` state `disconnected` (mục "laptop" phát hiện từ Herdr/ssh config) |
| `GET /api/updates` | `managed:false`, `auto_update:false`, `phase:"idle"` → updater không tự chạy khi chạy từ checkout |
| Build FE (`vite build --configLoader runner`, **runtime Bun**, bwrap `--unshare-net`) | 11,27 s → `dist/` 1.512 file / 44 MB. Chạy bằng Node thì lỗi `Bun is not defined` ở `scripts/theme-bootstrap-build.ts` (plugin dùng API Bun) |
| Trang `/`, `sw.js` | 200 (3.739 B), 200 |
| Chrome headless 1440×900, 9 s, tab tiền cảnh | title "π - source · Ovis"; DOM 6.877 ký tự, 44 nút, 35 khóa localStorage; sidebar Host + 7 workspace đúng; tab `source` mirror **đúng pane thật** (ảnh chụp thấy cả lệnh đang chạy của chính phiên); status bar: model, context %, chi phí, "MCP: 9 servers"; Agents `source ●`; **không** có glyph "View only" (vai `drive`) |
| Mạng từ trình duyệt | đúng 1 origin `http://127.0.0.1:7393`; 14 đường dẫn `/api/*` trong 9 s: nhiều nhất `/api/pane/scroll` 11, `/api/fs/favicon` 7, `/api/worktree/list` 7, `/api/health` 3, `/api/relay/joins` 3, `/api/devices/tailnet-nodes` 3, `/api/account/list/add` 3, `/api/worktree/inventory` 3 |
| Lỗi trình duyệt | 3 × `404 /api/worktree/list` (kiểm kê ở F2); 0 exception |
| Mạng từ server | 0 kết nối TCP non-loopback (`ss -tnp` theo pid); chỉ lắng nghe `127.0.0.1:7393` |
| Tệp ghi trong nhà lúc boot (HOME thật) | `~/.config/herdr-web-ui/bridges/<sha256>.json.guard` (0 byte, 0600) + `OVIS_STATE_DIR`; không thấy gì mới trong `~/.pi` (ngoài sessions), `~/.claude*`, `~/.codex*` (`~/.hermes` đổi do tiến trình Hermes riêng) |
| Mặc định upstream (`server/index.ts`, `server/access.ts`) | `HOST` → `127.0.0.1`, `PORT` → 7317, `OVIS_TOKEN`; loopback không forwarding → `full/local/drive`; có header forwarding → `pairing_required`; `lanExposed` cảnh báo khi bind ngoài loopback không token |

Dọn sau spike: server tắt (0 socket 7393), Chrome tắt (0 tiến trình). Ảnh và log không commit (chứa nội dung phiên); chỉ số liệu cấu trúc vào `evidence/f2-spike-upstream-server.json`.

## 3. Kiến trúc đích

### 3.1 Thành phần

```
Trình duyệt / điện thoại / Herdr App
        │  HTTPS (cloudflared) hoặc http://127.0.0.1:41280
        ▼
┌─────────────────────────────────────────────────────────────┐
│ herdgate frontend service  (systemd --user)                 │
│  1. proxy Herdgate  (src/frontend/proxy.mjs, Node 22)       │
│     - đăng nhập mã một lần (kế thừa 95ef12a) + cookie       │
│     - Host/Origin fail-closed, bỏ header forwarding         │
│     - chèn x-herdgate-access: drive|watch                   │
│     - tunnel WS /ws và SSE /api/machines/events             │
│     - trang đăng nhập (đoạn HTML duy nhất do Herdgate viết) │
│  2. server Ovis fork (bun server/index.ts, vendor)          │
│     HOST=127.0.0.1 PORT=7391 OVIS_STATE_DIR=~/.local/state/  │
│     herdgate/frontend OVIS_TELEMETRY=off DO_NOT_TRACK=1     │
└──────────────┬──────────────────────────────────────────────┘
               │ RPC (socket ~/.config/herdr/herdr.sock, protocol 22)
               ▼
         Herdr TUI thật + transcript agent + đĩa
```

- `frontend/ovis/` trong repo: **ảnh vendor** của upstream tại pin, sinh bằng `git archive <pin>` từ mirror bare `~/.cache/herdgate-console-toolchain/ovis-pin.git`; giữ `src/`, `server/`, `shared/`, `scripts/`, `crates/`, `public/`, `package.json`, `bun.lock`, test upstream + fixtures. **Không nhập** `docs/` (25 MB ảnh, chỉ được nhắc trong comment), `.github/`, `app/` (shell native 387 file/14 MB). Giữ `relay/` (308 KB) và `site/` (296 KB, chứa fixture mà test upstream import) đến F3 — khi đó xoá `relay/` cùng mã relay trong `server/`. Hệ quả đã đo: bỏ cả `relay/`, `site/`, `app/` làm `bun run typecheck` của upstream báo 38 lỗi (37 TS2307 "Cannot find module", 1 TS7006), toàn bộ ở test và script dev; **không** có file runtime trong `server/`/`shared/` import từ các thư mục này. Baseline kỳ vọng sau khi giữ `relay/`, `site/`: 3 lỗi đã biết do `app/electron` (`scripts/plugin.ts`, `UpdateControls.test.tsx`) — ghi trong `UPSTREAM.md`. Mọi `.gitignore` của upstream trong ảnh đổi tên thành `.gitignore.upstream` (pattern của nó có hiệu lực trong repo herdgate và sẽ làm mất file khi `git add`). File quản trị trong ảnh: `UPSTREAM.md`, `SOURCE-MANIFEST.txt`; ngoài ảnh: `frontend/patches/`, `frontend/PATCHED-FILES.txt`, `frontend/DIST-MANIFEST.sha256`. Test đối chiếu `git ls-files frontend/ovis` với manifest trên worktree đã commit.
- `src/frontend/`: mã Herdgate (proxy, đăng nhập, khởi chạy, đóng gói) — kiểu TS như phần còn lại của repo, build bằng `tsc`.
- **Không còn `/hg/*`, không còn `console-rpc.mjs`**: server Ovis tự nói với Herdr; Herdgate chỉ thêm `/herdgate/*` trên proxy (`login`, `session`, `health`).

### 3.2 Dòng truy cập và vai

| Đường | Ai | Vai (`access.role`) | Cách chứng minh |
|---|---|---|---|
| Desktop cùng máy: `http://127.0.0.1:41280` | chủ máy | `drive` (ngang upstream `via:"local"`) | không cần mã mặc định; `HERDGATE_FRONTEND_LOCAL_LOGIN=1` để bắt mã cả ở loopback |
| Máy chủ trực tiếp `127.0.0.1:7391` | tiến trình cùng user | `drive` | như upstream (không đổi) |
| Qua tunnel + mã một lần | chủ máy | `drive` | cookie phiên sau mã (RAM, idle 30 phút, tuyệt đối 8 h) |
| Qua tunnel, chế độ chỉ xem (`HERDGATE_FRONTEND_ROLE=watch`) | chủ máy | `watch` | header `x-herdgate-access: watch`; UI hiện "View only", khung ghi bị từ chối (`read_only`) |
| Cloudflare Access (tùy chọn, F4) | danh tính đã xác thực | lớp ngoài; vai vẫn do phiên Herdgate quyết | header `cf-access-*` đi qua, không bị từ chối |

### 3.3 Mô hình access thay pairing (bản sửa P1)

Upstream phân loại ở một chỗ (`server/access.ts`, dòng 293–328): `relayPeer → token → device → portal → tailscale → loopback&&!forwarded → none/pairing_required`. Bản sửa:

- Thêm `via: "herdgate"` vào union `AccessVia` (và `HealthInfo.auth.via` ở `shared/protocol.ts` nếu là union literal — kiểm ở F2).
- Nhánh mới đặt ở **đầu `decideAccess`** (trước `relayPeer`): grant Herdgate đã xác thực là thẩm quyền duy nhất trên đường proxy, credential/identity Ovis cạnh tranh (token, cookie thiết bị, Portal, Tailscale) không được lấn suất; không phụ thuộc `forwarded` (public host có `x-forwarded-proto`); không phụ thuộc vị trí nhánh `if (input.loopback && !input.forwarded) → local/drive` (đo 26/11: proxy nối từ loopback không forwarding nên nếu đặt sau nhánh đó sẽ không bao giờ tới). Chỉ tin header `x-herdgate-access` khi socket là loopback **và** header `x-herdgate-proxy` khớp bí mật; bí mật nạp **một lần lúc khởi động qua tệp dùng một lần**: supervisor tạo tệp duy nhất `0600` trong state `0700` cho mỗi lần spawn, truyền **chỉ đường dẫn** qua `HERDGATE_PROXY_SECRET_FILE`. Ovis kiểm quyền, unlink và đọc đúng 64 ký tự hex vào bộ nhớ; tệp đã cấu hình nhưng không hợp lệ làm boot thất bại. Supervisor dọn tệp khi ready hoặc khi dừng/thử lại, và chỉ đánh dấu ready khi health xác nhận proof (`auth.via:"herdgate"`, đúng vai). Đường gọi thẳng (không proof) và `decideMachineAccess` giữ nguyên. Vite build không kiểm tra kiểu, nên bản sửa phải chạy typecheck của upstream (`bun run typecheck`, phát declaration — chạy trong bản sao tạm) để bắt map exhaustive phía `src/`.
- Vai `watch` dùng đúng cơ chế của upstream (`role-ack.mode:"observe"`, đã đo ở F1) — Herdgate không tự che nút.

### 3.4 Mạng và egress

- Server Ovis chỉ bind `127.0.0.1`; proxy là điểm hở duy nhất; public host chỉ qua cloudflared (F4).
- Chặn egress bằng hai lớp: (1) **mã**: các nhóm đã bỏ trả `410` tại một điểm chặn duy nhất (F3), không còn đường gọi; (2) **đo**: `strace -f -e trace=connect` trên server trong suốt ma trận → danh sách `connect()` AF_INET/AF_INET6 non-loopback phải rỗng, trừ tính năng người dùng chủ động bật.
- Nếu `IPAddressDeny=any` + `IPAddressAllow=localhost` áp được cho service user (đo ở F2) thì thêm lớp 3; nếu không, ghi rõ trong `UPSTREAM.md` rằng lớp 3 không có.

### 3.5 Trạng thái và tệp

- State supervisor mặc định là `~/.local/state/herdgate/frontend` (0700), chứa control socket và tệp handoff tạm. `OVIS_STATE_DIR` là thư mục con `ovis` (0700), chứa settings, seen, updates-state của upstream. Không dùng `~/.local/state/ovis`.
- Upstream ghi thêm `~/.config/herdr-web-ui/bridges/` (registry bridge cho máy SSH) — kiểm kê ở F2, ghi vào runbook.
- Cookie phiên theo **authority của request**: Host = public host → `__Host-<tên>; Secure; Path=/; HttpOnly; SameSite=Strict`, không `Domain`; Host loopback → tên thường, `HttpOnly; SameSite=Strict`, không `Secure`. Cookie bắt buộc ⟺ Host = public hoặc `HERDGATE_FRONTEND_LOCAL_LOGIN=1`. Token chỉ trong RAM của proxy.
- Env của tiến trình server Ovis là **allowlist** (không kế thừa `process.env`): chặn `OVIS_TOKEN`, `OVIS_ACCOUNT_*`, `OVIS_TAILSCALE_*`, `OVIS_CSP`, `OVIS_AUTO_UPDATE`; truyền `OVIS_REVISION` khi cấu hình.

## 4. Phạm vi theo nhóm tính năng

Số ở cột "FE" là số cặp (helper, đường dẫn) phía frontend gọi; cột "server" là dòng đã đếm (`—` chưa đếm riêng).

| Nhóm | FE | Server | Quyết định | Ghi chú |
|---|---|---|---|---|
| pane (read, scroll, prompt, commands, omo-tasks) + WS attach/pty | 2 + WS | — | **Giữ** | lõi mirror |
| herdr, herdr-ui, worktree, workspace, tab, layout | 4 | `herdr` 1.4k, `herdr-core` 7.5k | **Giữ** | |
| conversation / transcript mọi agent, session-history, usage đã ghi | — | ~20k | **Giữ** | Chat của Pi đã có sẵn ở upstream → F4 "Chat đọc" của kế hoạch cũ không cần làm |
| files, file-view/edit, find, repo diff/log | 2 (`fs`) | — | **Giữ** | |
| skills, skill-invocations, memory, agent-tools, catalogs | 2 (`memory`) | 3.9k + … | **Giữ** | |
| approvals, pending, dialogs, ACP, background agents | — | 2.2k + 7.9k + 1.7k | **Giữ** | L2, nghiệm thu ma trận |
| agents, foreground jobs, prompt monitor, plan | — | — | **Giữ** | |
| preferences, seen, held, fonts, connection-diagnostics, health | 8 | — | **Giữ** | `health` thêm khối `herdgate` qua proxy (không sửa upstream) |
| machines (local) + `/api/machines/events` SSE | 7 | 2.8k + `machine-*` | **Giữ** cho `local` | |
| machines SSH/tailnet (cài bundle lên máy xa) | — | `remote-*`, `tailnet-*` | **Giữ mã, ẩn đến F6** | chạm máy khác; F6 quyết định map sang thiết bị Herdgate |
| usage (usage-login, usage-account-list: hạn mức Claude/Codex) | 8 | 1.5k | **Giữ, tùy chọn** | chỉ gọi nhà cung cấp khi người dùng chủ động đăng nhập |
| alerts (webhook) | 5 | — | **Giữ, tùy chọn** | egress do người dùng cấu hình |
| voice (OpenAI key của người dùng) | 5 | — | **Giữ, tùy chọn** | |
| cliproxy | 1 | ~0.6k | **Giữ, mặc định tắt** | |
| telemetry | 1 | 1.3k | **Bỏ** | đã chặn bằng `OVIS_TELEMETRY=off`; F3 trả `410`, ẩn UI |
| account (đăng nhập, danh sách theo dõi, kênh) | 25 | 13.5k | **Bỏ** | gọi lúc boot (`/api/account/list/add` 3 lần trong 9 s) → phải cắt cả FE |
| devices / pairing / tailnet-nodes | 11 | 4.2k | **Bỏ** | thay bằng access Herdgate |
| relay | 11 | 5.0k | **Bỏ** | gọi lúc boot (`/api/relay/joins`) |
| portal (tunnel nhanh của Ovis) | 3 | — | **Bỏ** | thay bằng cloudflared |
| auth (thiết bị) | 2 | `auth.ts` | **Bỏ** | thay bằng P1 |
| access | 3 | `access.ts` | **Thay (P1)** | |
| updates / updater / runtime-move | 4 + 5 | — | **Bỏ** | `managed:false` khi chạy từ checkout; cập nhật qua release Herdgate |
| push (relay push của Ovis) | 5 | 1.2k | **Bỏ, thay bằng push Herdgate (F6)** | không dùng push của Ovis |
| `/api/worktree/list` | 1 | — | Kiểm kê F2c | là **GET có query** (`src/lib/api.ts` ~1347); POST → 400 `method_not_allowed`; 404 lúc boot nhiều khả năng do `server/http.ts` map lỗi Herdr → đo với query đúng |

## 5. Contract

### 5.1 REST (phía server là nguồn chân lý; FE gọi 115 cặp đã liệt kê)
- Mỗi nhóm giữ nguyên đường dẫn, phương thức, dạng lỗi `{error:{code,message}}` của upstream. Herdgate **không định nghĩa lại** API của Ovis.
- Nhóm đã bỏ: cùng đường dẫn, trả `410 Gone` `{error:{code:"removed_in_herdgate", message}}` tại mọi phương thức; FE không được gọi nữa (đo bằng network log CDP: 0 request tới nhóm đã bỏ sau khi tải trang 30 s).
- Herdgate thêm trên proxy: `POST /herdgate/login` (mã), `GET /herdgate/session`, `POST /herdgate/logout`, `GET /herdgate/health` (không chứa bí mật).

### 5.2 WebSocket `/ws` (đo ở F0/F1; đối chiếu phía server khi F2)
- Client → server: `role`, `presence`, `attach{pane_id,cols,rows,flow_control,receipt_resume_id}`, `conversation-watch`, `ping`, `input`, `keys`, `submit`, `secret`, `insert`, `resize`, `take-over`, `pending-action`.
- Server → client: `role-ack{mode: observe|…}`, `snapshot`, `pane-geometry`, `pty-data`, `input-ready`, `conversation-changed`, `pane-status`.
- Proxy giữ **nguyên `Host` và `Origin`** như trình duyệt gửi: upstream `sameOrigin()` (`server/machine-security.ts`) so `Origin` với origin dựng từ `Host` và dùng cho `/ws` (`dispatch.ts:631`), mọi `/api/*` ghi (`:406`) và máy local (`:593/:601`) — ghi lại Host sẽ thành 403 hàng loạt. Header proxy bị bỏ theo đúng danh sách của upstream (`forwarded`, `x-forwarded-*`, `x-original-*`, `x-real-ip`, `via`); giữ `x-herdr-machine`, `cf-access-*`. Public host HTTPS: proxy **tự đặt** `x-forwarded-proto: https` (không tin giá trị client). Yêu cầu ghi + cookie + thiếu Origin, hoặc `Sec-Fetch-Site ≠ same-origin/none` → proxy từ chối (cookie Herdgate vô hình với upstream, nên proxy là lớp kiểm duy nhất).

### 5.3 SSE
- `/api/machines/events` (`{type:"machines",…}`), các stream conversation — proxy phải tắt buffering, giữ kết nối dài, không nối lại thay client.

### 5.4 Herdr RPC mà server Ovis gọi (từ mã pin; protocol 22 ↔ Herdr 0.9.5)
- Đọc: `session.snapshot`, `events.subscribe`, `pane.read`, `pane.get`, `pane.selection.read`, `pane.process_info`, `pane.updated`, `pane.agent_status_changed`, `pane.scroll`, `worktree.list`, `agent.get`, `plugin.list`, `plugin.action.list`, `plugin.log.list`, `integration.list`, `server.agent_manifests`, `input.log`, `workspace.focused`.
- Ghi (L2): `pane.send_text`, `pane.send_keys`, `pane.split`, `pane.close`, `pane.move`, `pane.swap`, `pane.focus`, `pane.zoom`, `pane.rename`, `pane.resize`, `pane.clear`, `pane.copy_motion`, `pane.copy_search`, `pane.report_agent`, `workspace.{create,rename,move,close}`, `tab.{create,close,move,rename}`, `layout.set_split_ratio`, `worktree.{create,create_checked,open,remove,remove_checked}`, `agent.{start,rename,prompt}`, `plugin.action.invoke`.
- Chẩn đoán: `herdr.rpc`, `herdr.rpc.counts`, `herdr.rpc.failed`, `herdr.rpc.recovered`.
- Ma trận tương thích: pin ↔ phiên bản Herdr; nâng Herdr 0.9.5 → chạy lại bộ test contract upstream + ma trận mục 10.

## 6. Bản sửa vendor (nguyên tắc: tối thiểu, liệt kê, kiểm được)

| # | Tệp | Nội dung | Test chứng minh |
|---|---|---|---|
| P1 (F2c) | `server/access.ts`, `server/dispatch.ts`, `shared/access.ts` | nhánh `via:"herdgate"` ở **đầu `decideAccess`**, chỉ khi socket loopback + `x-herdgate-proxy` khớp bí mật (nạp qua tệp một lần theo §3.3, không truyền giá trị qua env); không phụ thuộc `forwarded`; lưu `frontend/patches/0001-*.patch`, ghi `PATCHED-FILES.txt` | unit (phân loại, qua `bun` con) + qua proxy: `health.auth.via === "herdgate"`, `role-ack.mode === "observe"` ở `watch`, `keys` và `input` bị từ chối riêng (`read_only`), `input-result` khớp ID; helper Bun và PTY không nhận giá trị bí mật |
| P2 | một điểm chặn định tuyến (F3) | nhóm đã bỏ → `410` | test từng nhóm × phương thức; CDP: 0 request tới nhóm đã bỏ |
| P3 | FE Settings/Sidebar (F3, kiểm kê file chính xác trước khi sửa) | ẩn Account/Devices/Relay/Updates/Push/Telemetry/Add PC | screenshot + DOM không còn điều khiển; bundle diff chỉ ở chunk chứa file đã sửa |
| P4 | xóa mã đã bỏ (F7, sau khi P2 ổn định qua 1 re-pin) | giảm bề mặt | suite upstream còn xanh cho phần giữ |

Mọi bản sửa lưu dưới `frontend/patches/000N-*.patch`, áp bằng `git apply --3way` khi nhập; `SOURCE-MANIFEST.txt` ghi sha256 từng file của ảnh **gốc**, `frontend/PATCHED-FILES.txt` liệt kê file được phép khác manifest; `test/frontend-vendor.test.ts` đối chiếu (tên test thống nhất: `frontend-vendor`, `frontend-build`, `frontend-service-*`, `frontend-access`). Bản sửa làm `dirty:true` trong `dist/build.json` — tín hiệu trung thực, không che.

## 7. Bảo mật

- **Xác thực**: mã một lần 120 s, 1 lần, 5 sai (`CODE_ATTEMPTS=5`), 5 mã/phút; redeem 10 lần/10 phút/IP (public host); phiên RAM: idle 30 phút, tuyệt đối 8 giờ, tối đa 32; `randomBytes(32)`, `timingSafeEqual`; watchdog 2 s — kế thừa nguyên hằng số từ `95ef12a:bin/console-service.mjs`.
- **Host/Origin fail-closed** tại proxy: Host ∈ allowlist (`127.0.0.1`/`localhost` + cổng, hostname công khai); Host và Origin đi qua nguyên cho upstream tự kiểm `sameOrigin`; quy tắc Origin thiếu / `Sec-Fetch-Site` ở mục 5.2; bỏ danh sách header proxy của upstream trước khi chuyển (upstream coi có forwarding là không phải chủ máy — nhánh P1 ở F2c không phụ thuộc cờ này).
- **CSP (đo 26/11 trên HTML thật)**: upstream tự đặt `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://account.ovis.sh; media-src 'self'; frame-src 'self' http://127.0.0.1:* https://127.0.0.1:*; worker-src 'self'; object-src 'none'; …` + `X-Content-Type-Options: nosniff` + `Referrer-Policy: no-referrer`. Proxy **không** thêm CSP thứ hai lên phản hồi của app (hai CSP giao nhau có thể phá app), chỉ áp CSP riêng cho trang đăng nhập của Herdgate; F3 cắt `https://account.ovis.sh` khỏi `connect-src` cùng lúc với cắt account (`shared/web-policy.ts`).
- **Không bí mật ra ngoài**: không `OVIS_TOKEN`, không account/relay; bí mật proxy–server sinh mỗi boot, chỉ ở RAM sau khi nạp tệp tạm (§3.3); không đi qua env, argv, log hoặc config cố định.
- **Lệnh ma**: `herdgate frontend` làm preflight (ảnh có `server/index.ts` + `dist/index.html`, bun) → thiếu thì thông báo rõ, exit ≠ 0; ảnh và template chưa vào npm `files` (F7).
- **Quyền**: server chạy bằng user, không root; `OVIS_STATE_DIR` 0700; unit `NoNewPrivileges=yes`, `ProtectSystem=strict`, `ProtectHome=read-only` + `ReadWritePaths` cho state (đo khả năng tương thích ở F2 — upstream cần ghi `~/.config/herdr-web-ui/bridges`).
- **Ghi từ xa**: mặc định `drive` cho phiên có mã; `watch` khi bật; chưa mở public host trước F4; quyền ghi chỉ được coi là đạt sau ma trận L2.

## 8. Xây dựng, đóng gói, vận hành

- **Build FE**: trong `frontend/ovis/`, bwrap `--unshare-net`, Bun 1.4.4 ghim (`~/.cache/herdgate-console-toolchain/`), lệnh `bun node_modules/vite/bin/vite.js build --configLoader runner` (không để Node trong PATH của sandbox); `bun install --frozen-lockfile --ignore-scripts` với registry cục bộ. Kết quả `dist/` là tài sản server upstream tự phục vụ.
- **Cài offline (đã chứng minh 26/11 ở pin)**: stub registry cục bộ + `bun install --frozen-lockfile --ignore-scripts --registry http://127.0.0.1:<port>` trong cùng một bwrap `--unshare-net`, `HOME`/`BUN_INSTALL` ngoài cây nguồn: 249 gói / 27,55 s / 447 MB.
- **Byte-giống (định nghĩa lại)**: `vite.config.ts` nhúng `git rev-parse HEAD` và `git status --porcelain` vào `dist/build.json` và `__APP_REVISION__`, nên phép so chỉ có ý nghĩa khi cả hai build có cùng git-metadata ở pin: git dir chỉ chứa metadata (`ovis-build.git` từ mirror bare) + `GIT_WORK_TREE=<cây>` + sparse-checkout đúng các thư mục bị loại + `reapply` (đã chứng minh: ảnh sạch → `revision = pin`, `dirty = false`; sửa một file → `dirty = true`). Khi chưa có bản sửa: `dist/` của ảnh phải trùng sha256 **từng file** với `dist/` build từ bản trích nguyên bản pin (`build.json` kể cả). Sau bản sửa: chỉ các chunk chứa file đã sửa khác.
- **PTY host**: sidecar Rust chưa build ở spike → Node fallback. F2 đo hiệu năng hai chế độ trên pane 253×78; quyết định build sidecar (cargo, không mạng) hay giữ Node.
- **Chạy**: `herdgate frontend` (CLI) → systemd user `herdgate-frontend.service` (một unit, hai tiến trình do một supervisor nhỏ quản, cùng bí mật); cổng proxy 41280 loopback, server 7391 loopback; drop-in + smoke ở cổng tạm + `systemd-analyze --user verify` trước restart (gate production).
- **Cập nhật**: qua release Herdgate (npm, policy 2b); không updater Ovis.
- **Vận hành**: `herdgate frontend login` in mã; `herdgate frontend status` (health hai tiến trình, số phiên, vai); log không in token/mã.

## 9. Lộ trình và tiêu chí nghiệm thu

| Pha | Việc | Nghiệm thu (đo, không tự báo) |
|---|---|---|
| **F2a Ảnh + build** (worktree riêng) | ảnh vendor qua `git archive` + manifest + `UPSTREAM.md`; script cài offline + build với git-metadata ở pin; test `frontend-vendor`, `frontend-build` | `git ls-files` == manifest; `npm pack` không chứa `frontend/`; `dist/` byte-giống build nguyên bản pin (từng file, kể cả `build.json`); **server boot từ ảnh** (`/api/health` `ok:true`); baseline typecheck = 3 lỗi đã biết; suite + tsc không đổi trừ test mới |
| **F2b Service** (worktree riêng, song song F2a) | proxy + đăng nhập + supervisor + CLI + unit template; test `frontend-service-*` với upstream giả có `sameOrigin` | ma trận cookie/Host; WS + POST đi qua proxy (không skip); env con allowlist; preflight; 0 fail; tích hợp thật do PM chạy với `ovis-pin-checkout` |
| **F2c P1 + đo nghiệm thu sống** | bản sửa P1 + `frontend/patches/0001` + `PATCHED-FILES.txt`; service thật + Chrome headless qua CDP; đo trước trên hai Herdr fixture riêng (`watch`/`drive`), ghim và xác minh socket thuộc PID của fixture trước mọi nhóm thao tác ghi; phép thử frame ghi bị từ chối cũng chỉ chạy trên fixture. Controller đo riêng **session Herdr thật chỉ đọc ở vai `watch`** sau review cô lập; kiểm kê `~/.config/herdr-web-ui`, 404 `/api/worktree/list`, CSP, PTY Node vs sidecar, `IPAddressDeny`/`ProtectHome` | (a) `health.auth.via === "herdgate"`; (b) browser thật: title, sidebar == snapshot, mirror đúng từng hàng (so `pane.read`), "View only" khi `watch`; (c) frame ghi bị từ chối ở `watch`; `drive` gõ được trên session riêng; (d) pane đang xem bị đóng (tab hai pane) → tab và pane còn lại vẫn render; (e) bảng 17 dòng mục 10 với `pass/fail/not-run/deferred` trong `evidence/f2c-acceptance.json` |
| **F3 Cắt pairing/account/relay/telemetry/updates/push** | P2 + P3; bỏ `relay/`, `site/` khỏi ảnh; xóa lệnh mã cũ | (a) 410 cho mọi nhóm đã bỏ; (b) CDP 30 s: 0 request tới nhóm đã bỏ, 0 exception; (c) `strace`: 0 connect non-loopback qua ma trận L1; (d) suite upstream (`bun test`) số pass không giảm so với baseline tại pin ngoài phần đã cắt |
| **F4 Public host** | ingress `bom.phuongnb.io.vn` → proxy; `HERDGATE_FRONTEND_PUBLIC_HOST`; Cloudflare Access tùy chọn | (a) chưa đăng nhập: chỉ thấy trang đăng nhập, asset trái 404/303; (b) mã đúng → 200, sai 5 lần → 429; (c) 429 redeem theo IP; (d) header Access đi qua khi bật; (e) điện thoại 390 px: drawer, không tràn; (f) restart tunnel trong cửa sổ bảo trì (SIGHUP = restart, ~10 s); ghi chú từ review F2b: `Sec-Fetch-Site: cross-site` với GET hiện trả 403 JSON — F4 trả trang HTML "mở tab mới" cho người dùng; `HERDGATE_FRONTEND_PUBLIC_HOST` không nhận port → host công khai phải ở cổng mặc định; proxy trash họ `MACHINE_PROXY_HEADERS` trừ `cf-access-*` và giả định cloudflared ghi đè `CF-Connecting-IP` |
| **F5 Ma trận đầy đủ** | mục 10 trên phiên thật, desktop + điện thoại, cả hai vai | từng dòng có evidence (JSON + ảnh đã strip); lỗi upstream ghi vào danh sách, quyết định patch/báo cáo |
| **F6 Máy xa + push** | quyết định map máy SSH Ovis → thiết bị Herdgate; push thông báo "agent cần input" qua hạ tầng Herdgate | spec riêng trước khi làm |
| **F7 Chốt và phân phối** | P4 xóa mã; re-pin quy trình; shape npm; xem `bun build --compile` | release shape test; cài mới trên laptop |

Quy trình: SDD, NO TEST = NO MERGE, test xanh ≠ review đạt — reviewer đo lại trên browser; agent làm trong worktree riêng; finding → `task.mjs continue`, không vá thay.

## 10. Ma trận nghiệm thu tính năng (F2c bắt buộc: 1, 2, 4, 12, 13, 14, 15 và phép gõ ở `drive`; còn lại `deferred` → F5; dòng 17 → F3)

| # | Tính năng | Lớp | Cách đo |
|---|---|---|---|
| 1 | Khởi động app, sidebar Host + workspace, Agents, trạng thái `Working`/idle | L1 | DOM + ảnh so `session.snapshot` |
| 2 | Terminal lens mirror pane thật, đúng kích thước, màu, scrollback, select/copy | L1 | so `pane.read`; ảnh; `pane-geometry` khớp cols/rows |
| 3 | Chat lens: transcript Pi (và các agent khác có trên máy) | L1 | số lượt khớp file transcript; ảnh |
| 4 | Đổi workspace/tab/pane, split view, phóng to | L1 | snapshot sau mỗi thao tác |
| 5 | Files: xem, tìm, diff/log repo, favicon | L1 | so đĩa |
| 6 | Worktree: inventory, list (lỗi 404 ở spike), tạo | L1/L2 | so `worktree.*` |
| 7 | Skills, memory, usage đã ghi, session history | L1 | so nguồn |
| 8 | Preferences, seen, phông chữ, chẩn đoán kết nối | L1 | vòng đời lưu/restored |
| 9 | Gõ phím, dán, gửi prompt, trả lời câu hỏi/phê duyệt | L2 | pane thật nhận đúng; ảnh chước |
| 10 | Tạo/đóng/đổi tên workspace, tab, pane; layout | L2 | snapshot |
| 11 | Agent start/prompt, plugin action | L2 | snapshot + log |
| 12 | Điện thoại 390×844: drawer, terminal, chat | L1 | ảnh, không tràn |
| 13 | PWA/sw.js, cài app | L1 | manifest + SW đăng ký |
| 14 | `watch`: glyph "View only", mọi khung ghi bị từ chối | L1 | frame `error read_only` |
| 15 | Pane bị đóng / đọc lỗi khi đang xem không mất tab | L1 | sự cố được tái tạo |
| 16 | Tùy chọn (chỉ khi người dùng bật): voice, usage-login, alerts | — | ghi rõ egress |
| 17 | Không gọi ra ngoài (trừ 16) | — | `strace` rỗng |

## 11. Rủi ro

- **Bề mặt upstream lớn** (hàng trăm route, ~45 RPC): cắt thiếu một đường → egress hoặc tính năng "ma". Giảm: P2 chặn tại một điểm + test 410 + CDP + strace.
- **Origin/Host phía sau proxy**: upstream có kiểm tra riêng (`cameThroughProxy`, `ws-proxy-origin`); sai cấu hình → từ chối hết hoặc mở nhầm. Giảm: đọc kỹ ở F2, test integration qua proxy.
- **Re-pin**: mỗi lần upstream đổi contract là một lát; Giảm: quy trình nhập có manifest + suite upstream + ma trận.
- **PTY host Node** có thể chậm hơn sidecar Rust; đo ở F2.
- **Tùy chọn người dùng (voice/usage/alerts)** là egress hợp lý nhưng phải hiện rõ trong UI và tài liệu.
- **Herdr nâng phiên bản**: protocol đổi → test contract + ma trận trước khi nâng production.

## 12. Việc bổ sung sau fork (theo yêu cầu: làm đầy đủ fork trước)

1. Push thông báo từ Herdgate khi agent cần input / phiên xong (thay push Ovis).
2. Máy xa qua thiết bị Herdgate thay SSH-cài-bundle của Ovis.
3. Tích hợp receipt/wake của Pi (`pi-wake`, `pi-receipts`) vào dòng "Agents"/trạng thái nếu upstream chưa có.
4. Windows launcher cho frontend (kế thừa bản bị chặn `console_windows_launcher_blocked`).
5. Nghiệm tin nhắn trên điện thoại thật (đang cần chủ sở hữu).
6. Dọn nợ nền: `npm run check` trên `main` đang báo **209 lỗi tsc** (đo 26/11; chủ yếu trong `test/`: `gate-push` 30, `loop-plugin` 29, `loop-audit` 20, `pi-worker` 18, `web-admin` 12…) — gate của các lát F2 là "số lỗi không tăng so với main", việc dọn là chủ đề riêng, ngoài F2.
7. `sdd.mjs` mặc định model `zai/glm-5.3-flash` trỏ provider rỗng — sửa mặc định (hiện phải truyền `--model cliproxy/glm-5.4` tay).

## Phụ lục — số liệu kiểm kê tại pin

- Server: 494 file `.ts` không tính test, 136.519 dòng; file lớn nhất `devices.ts` 4.175, `conversation.ts` 3.833, `codex.ts` 3.601, `account/list-follow.ts` 3.028, `machines.ts` 2.802, `prompt.ts` 2.555, `claude-subagents.ts` 1.812, `core/pending.ts` 1.760, `usage.ts` 1.517, `herdr-core/adapter.ts` 1.365.
- Frontend: 115 cặp (helper, đường dẫn) REST, ~31 nhóm; helper: `fetch` 6, `apiFetch` 12, `sendJson` 11, `post` 4, `getJson` 2, `postListAdd` 2, `keepEventStream` 1.
- Mặc định: `DEFAULT_PORT = 7317`; `OVIS_TELEMETRY ∈ {0,false,off,no}`; `DO_NOT_TRACK`; `CI`/`HERDR_TEST_MODE` chặn telemetry.
