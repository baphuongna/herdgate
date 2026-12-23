# 07 — Phát hành bản mang gate-identity 01–04 và để nó chạy ổn trên máy nhà (cổng mở của 06)

**Status:** ready-for-human
**Wave:** 3
**Blocked by:** —
**Blocks:** 06

## Hôm nay, đo 2026-12-23

Bốn commit của spec này đã ở `main` và `origin/main` (`6c76b55f` 03, `45295e65` 01, `42e6bb29` 02, `66e1edce` 04)
nhưng chưa có trong bản nào đang chạy: gate, hai publisher và PWA trên máy nhà vẫn là **0.23.4** (`ba14e604`,
npm `latest`). `main` kể từ `v0.23.4` ngoài bốn commit đó còn có commit của agent khác (`7c48ed0a`, `99de7e64`,
`4bce65eb` — mods) và docs; `package.json` trên `main` vẫn ghi 0.23.4.

Chủ dự án đã quyết định 06 = **làm**, nhưng **sau khi** bản mang 01–04 chạy ổn (ticket 06, Comments). Ticket này
là cổng đó: phát hành, deploy, kiểm trên máy thật, rồi 06 mở.

## Việc

1. **Chủ dự án chọn đường phát hành** (một từ ở Comments là đủ):
   - **(a) patch từ tag** — `rel/0.23.5` từ `v0.23.4` + đúng bốn commit của spec, như 0.23.3
     (`docs/runbooks/gate-migration.md` §5). Bản chỉ chứa gate-identity, không dính công việc đang dở của
     agent khác.
   - **(b) từ `main`** — kèm các commit mods của agent khác, nên cần sự đồng ý của agent đó và một số phiên bản mới.
2. **Agent làm phần còn lại** theo `DEPLOY.md` và runbook: bằng chứng (`release-proof record` → ba suite đều có
   lần pass mới nhất → `approve` có `--note`), publish, stage, diễn tập, đổi ghim, restart gate (~0,5 s; publisher
   dùng `KillMode=process` nên Herdr không bị đụng), kiểm journal. Không chạy `verify-full` khi agent khác đang
   chạy E2E Herdr thật (máy 4 lõi).
3. **Trên máy thật, sau deploy:** `herdgate status` trên host in hai dòng fingerprint (02); một điện thoại mở PWA
   gặp hộp "So sánh mã khoá của máy này" ở lần bắt tay đầu, so với dòng `E2E host key` trên host, ghim; lần nạp
   lại không hỏi lại.
4. **Quyết định Rule B** (hộp còn mở của 01): bật `HERDGATE_REQUIRE_E2E=1` trên hai publisher hay để `0`. Spec
   (README §4, dòng B4) dự định `1` *sau khi* PWA trong bản phát hành mang banner — tức là từ bản này trở đi là
   có thể. Bật thì journal hello của publisher có `e2e-required`.
5. **"Chạy ổn" rồi mở 06:** ghi ngày deploy và ngày mở vào Comments; đặt Status 07 = `done` thì 06 hết bị chặn
   (06 đã `ready-for-agent`, `Blocked by: 07`).

## Acceptance

- [x] đường phát hành đã chọn ở Comments (a hay b) và số phiên bản
- [x] `release-proof record` cho bản mới: `root-unit`, `herdview-unit`, `verify-full` đều có lần pass mới nhất;
      `approve` có `--note`; `deploy` hết `pending`
- [x] deploy xong trên máy nhà: `/healthz` 200; journal gate `gate started (v…)`; hai publisher `connected to …`;
      host key sshd không đổi
- [ ] `herdgate status` trên host in `E2E host key` và `Gate SSH host key`, khớp trang quản trị
- [ ] PWA trên một điện thoại: hộp "So sánh mã khoá của máy này" đúng một lần, mã khớp host, ghim xong; lần nạp
      lại không hỏi; storage của trình duyệt không còn `herdgate.e2ekey` (04)
- [ ] quyết định Rule B ghi ở Comments; nếu bật: journal publisher hello có `e2e-required`, PWA của các room vẫn nối
      được
- [ ] "chạy ổn": kể từ lúc deploy, **3 ngày** (đề xuất — chủ dự án đổi nếu muốn) không dòng lỗi mới về E2E, pairing
      hay SSH trong journal gate và publisher; ngày mở 06 ghi ở Comments
- [ ] 06 được mở (Status 07 = `done`)

## Comments
- 2026-12-23 — mở ticket theo quyết định của chủ dự án về 06 ("làm theo đề nghị": làm, đợt riêng, sau khi bản
  mang 01–04 chạy ổn). Chờ một từ: **(a) patch từ tag** hay **(b) từ `main`**, và số phiên bản.
- 2026-12-23 — chuẩn bị xong đường (a) ở nhánh cục bộ `rel/0.23.5` (`~/.cache/hg-rel-0.23.5`, chưa push, chưa
  bump): `v0.23.4` + đúng bốn commit (`c00ad9b3`, `fb90f676`, `bbc53a28`, `37e5330e`), cắm sạch; `npm run check`
  0 lỗi; 157/157 test liên quan (sau `npm --prefix herdview_v2 ci`). Chủ dự án: "commit đầy đủ là được" — chưa
  phát hành; ticket giữ nguyên, 06 vẫn chờ ticket này.
- 2026-12-23 tối — chủ dự án: "làm 1 với code commit hiện tại" + "nhớ push lên hết nhé" → chọn **(b) từ `main`**,
  phiên bản **0.23.5**. Đã làm trọn (`docs/runbooks/gate-migration.md` §5 "Lần 3 — 0.23.5"):
  - Tag `v0.23.5` = `98a11cc2` (bump trên `main` tại `30f86d43`, nhánh `rel/0.23.5`); tgz sha1
    `46a95e5b9f15f4ae8c2132495912ece8decf864f`, 4194 file; publish `+ @bom0792/herdgate@0.23.5` (`latest`).
  - Stage hai nơi, backup `gate-2026-12-23T12-48-24-507Z` + `backup-pre-0.23.5/`, diễn tập 18833/12299 xanh; đổi ghim
    ba unit 19:55 (`unit-backups/0.23.5-switch-20261223-195500/`, lùi 30 s về 0.23.4); restart 19:50 +07: `/healthz`
    200 sau 541 ms, `gate started (v0.23.5)`, hai agent + ba thiết bị SSH nối lại, hai publisher `connected`; thẻ danh
    tính `~/.config/herdr-app/herdgate/state/identity.json` có `e2eFp` + `sshHostKeyFp` đúng dạng,
    `sshHostKeyFp` khớp host key gate; `x-hg-build: 0.23.5`.
  - Chứng từ `rel_98a11cc_0.23.5`: `herdview-unit` 2052/2035/0/17 và `verify-full` 62/58/0/4 xanh lần đầu;
    `root-unit` xanh lần 5 (1252/1232/0/20) — bốn lần đỏ: một lỗi thật trong `release-proof` (clone chia sẻ không
    build `herdr-db` → đã sửa `96109470`) và flake tải đã biết của `agents-plugin` (3 test khác nhau, xanh khi chạy
    riêng). `approve --environment gate` ghi lời chủ dự án; `prove deploy`/`prove probe` `pass`; `release show` sáu
    bước `pass`, `serving: checked`.
  - Còn mở (chủ dự án): hộp "So sánh mã khoá" trên một điện thoại thật; quyết định Rule B (`HERDGATE_REQUIRE_E2E=1`);
    "chạy ổn" 3 ngày kể từ 23/12 19:50 → 26/12 mở 06. **Go 1.24+** giờ là yêu cầu build của bản phát hành
    (`30f86d43`): máy nhà chưa có trên PATH (dùng `/tmp/go`), nên cài lâu dài.
