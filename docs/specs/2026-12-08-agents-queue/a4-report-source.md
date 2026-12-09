# A4 — report trên đĩa + `history` + `handoffs` nói đúng request nhận nuôi; lỗi `control_failed` có chi tiết

Một câu: README (`plugin/agents/README.md:25`) hứa "`status`/`ls` in `(typed in the pane)`; `report`/`history` cũng thấy" —
đo thật 08/12 22:10 sau khi cài 0.13.1: **file report JSON trên đĩa không có `source`/`floor`**, `history`/`handoffs` in
`dispatched … (cli)` cho request nhận nuôi (A2 chỉ sửa `status`/`ls`). Lát này làm cho lời hứa đúng, và cho lỗi không-xác-định
một dòng chi tiết để Pi cha không phải đoán.

## Đo thật đã làm bởi Cha [Đ] (HEAD `04bcc3e5`)

- `plugin/agents/server/report.mjs:18–32` `reportRecord(state, worker)` — không có `source`, `floor` (request trong registry có
  từ A2: `request.source === "pane"`, `request.floor` số nguyên ≥ 0).
- `plugin/agents/server/handoffs.mjs:35` `edges.push(edge("dispatched", { …, origin: "cli" }))` — cứng cho mọi request.
- `plugin/agents/server/delegate.mjs:312–318` dòng `history` cho event `request` không in nguồn; `:214`, `:237` (`ls`/`status`)
  đã in ` (typed in the pane)`.
- `plugin/agents/server/control.mjs:532–535` `diagnostic(error)` trả `"control_failed"` cho mọi lỗi không phải
  `HerdrError`/`PlacementError` → `worker.error` (`:784`, `:1090`, `:595`, `:1259`) chỉ là mã, không có vì sao.
- Test hiện có: `test/agents-pane-turn.test.ts` 28, `test/agents-handoffs.test.ts`, `test/agents-plugin.test.ts`;
  cả bộ `agents-*` 204 = 202/0/2 (366–400 s).

## Luật

1. **Report** (bản ghi trên đĩa `writeReport` VÀ bản `report` serve) mang `source: "cli" | "pane"`; request nhận nuôi mang thêm
   `floor` (số nguyên ≥ 0, nguyên văn từ request); request thường không có `floor` (không có khoá, không `null`).
2. **Handoffs**: request `source: "pane"` → cạnh `adopted` (`origin: "pane"`, đúng `requestId`, `at`); request thường giữ
   `dispatched`/`cli`. Không thêm cạnh thứ hai cho cùng request.
3. **`history`**: dòng `request …` của request nhận nuôi có ` (typed in the pane)` ngay sau phase — cùng chữ với `ls`/`status`.
4. **`control_failed`**: `worker.error` vẫn là mã (không đổi nghĩa); thêm `worker.errorDetail` = `error.message` cắt ≤ 200 ký tự,
   một dòng (xuống dòng → khoảng trắng); nếu message khớp `/token|secret|authorization|password|api[_-]?key/i` → thay bằng
   `"(redacted)"`. `status` in thêm dòng `   why: <errorDetail>` khi có; `report` mang khoá `errorDetail` (null khi không có).
   Không in biến môi trường, không in file có token (C31).
5. Không đổi hành vi khác của `observe`/`dispatch`/`retire`; không sửa `adoptPrompt`.

## Việc — từng bước hẹp (một lượt một việc; **viết test/file trước rồi chạy**; cuối mỗi bước một dòng `STATUS`)

0. (lượt đầu) CHỈ viết test đỏ vào `test/agents-pane-turn.test.ts` (dùng fixture/controller có sẵn trong file; chỉ được đọc thêm
   `report.mjs` + `handoffs.mjs`): (a) request nhận nuôi → file JSON trong reports dir có `source === "pane"` và `floor` đúng;
   (b) request thường → `source === "cli"`, không có khoá `floor`; (c) cạnh handoffs của request nhận nuôi là `adopted`/`pane`,
   không có cạnh `dispatched` cho nó; (d) dòng `history` của request nhận nuôi chứa `(typed in the pane)`; (e) một worker lỗi
   thường (`new Error("boom token=abc")`) → `error === "control_failed"`, `errorDetail` đã redact. Chạy file: ghi số đỏ.
1. Sửa `report.mjs` (+ chỗ build report serve trong `control.mjs` ~`:653`), `handoffs.mjs:35`, `delegate.mjs` (history) → chạy
   `test/agents-pane-turn.test.ts` + `test/agents-handoffs.test.ts` (tất cả xanh).
2. Sửa `control.mjs` (`diagnostic` trả cả chi tiết; set `errorDetail` ở 4 chỗ) + `delegate.mjs` (`status` in `why:`) → chạy
   `test/agents-pane-turn.test.ts`, `agents-plugin.test.ts` (xanh; nếu test cũ assert `error === "control_failed"` thì giữ).
3. Mutant ≥ 8 mỗi con một `not ok` (bỏ `floor`; `source` cứng `"cli"`; cạnh vẫn `dispatched`; `history` không in nguồn;
   `errorDetail` không cắt >200; không redact; `errorDetail` ghi cả khi không có lỗi; bỏ `why:`), rồi MỘT lần
   `timeout 1500 node --test --test-concurrency=1 "test/agents-*.test.ts"` (ghi pass/fail/skip). README ≤ 6 dòng nếu cần sửa câu `:25`.

## Bằng chứng trong reply (FINDINGS)

`file:dòng` mỗi mục; số test trước/sau từng file; mutant từng con; **không chạy** `npm test` đầy đủ ở gốc. **Chưa kiểm** nói thẳng.
Một dòng `CANDIDATE commit <file>…` cuối.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree trong kho; **không đụng `herdview/**`**; không `agents install`, không `systemctl`,
không ghi `~/.local/state` ngoài thư mục tạm của test; **không đụng record thật**. Chỉ ghi trong: `plugin/agents/server/report.mjs`,
`handoffs.mjs`, `delegate.mjs`, `control.mjs`, `plugin/agents/README.md` (≤ 6 dòng), `test/agents-pane-turn.test.ts`,
`test/agents-handoffs.test.ts`, `*.d.mts` trong `plugin/agents/server/` nếu cần khai kiểu. Mọi lệnh bash có `timeout`; env sạch:
`env -i PATH=/home/bom/.local/bin:/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8
SHELL=/bin/bash TERM=dumb timeout <N> <lệnh>` (gốc kho). Reply tiếng Việt, số đo [Đ], đề xuất [T].

## Kết quả (08/12 23:35) — worker `62ec4409` (wf `c67150bd`), ba bước hẹp + 2b

- Plugin: `errorDetailOf` (`control.mjs`), set/clear `errorDetail` cùng `error` ở prompt/launch/retire + `refresh`;
  `reportRecord` có `source`, `floor` (chỉ request nhận nuôi), `errorDetail`; cạnh `adopted`/`pane`
  (`handoffs.mjs`); `history` in nguồn; `status` in `why:`; bỏ spread `source` thừa ở chỗ build report phục vụ;
  `.d.mts` hai file; README 0.13.2. Herdview (Cha làm): `HANDOFF_PHASES`/`HANDOFF_ORIGINS` + nhãn làn + test
  (`db138761`) — nếu không, cạnh `adopted` bị `toHandoff` bỏ và request nhận nuôi không còn cạnh nào ở UI.
- Đo (clone sạch): `agents-pane-turn` **37/37** (28 + 9); `agents-*` **212 = 210/0/2**; bộ gốc **833 = 817/0/16**
  (802 s); herdview unit **1254 = 1253/0/1**. Mutant: worker 10/10 + 2; Cha 10/11 → 11/11 sau 2b.
- Chưa: `results()` (`control.mjs ~:1848`) bỏ `online`/`errorDetail` khi Herdr chết — một `diagnostic` thứ hai
  không có chi tiết tới người đọc [T]; `status` chưa in `why:` cho `errorDetail` của `refresh` (chỉ JSON); đã cài 0.13.2 lúc 23:40; máy thật đọc được cạnh
  `adopted`/`pane` của `b1d0064c` (`control.history` → 7 cạnh, 62 ms; `report --json` `source: "pane"`, `floor: 619`);
  làn UI với cạnh thật chưa xem bằng mắt (công khai sau Access).

## Phát hiện sau khi cài (09/12 06:03–06:20) — xem làn của worker thật `81c39110`

- Cạnh `adopted`/`pane` hiện đúng trên làn ở 1440 và 390 ("adopted via typed in the pane"); `history` text in
  `(typed in the pane)`; `report --json` `source: "pane"`, `floor: 696`.
- **Lỗi 1 (plugin)**: làn + `history` ghi `waiting: parent_gone` cho mọi kết quả đang chờ dù cha đang làm việc
  (`status` không ghi) → `f5dc9f16`.
- **Lỗi 2 (Herdview)**: tab timeline báo "plugin has no trace yet: install the new bundle" cho mọi worker — adapter
  gọi `control.timeline`, plugin chỉ có `trace` (từ O7-2) → `bae909bf` + test hợp đồng tên.
- Quên `--model` một lần: worker `46246d70` chạy trên mô hình mặc định và chết `usage_limit` — không trả lời.
- **Nguyên nhân vụ `source: None` (đã rõ, đo 3 lần — `46246d70`, `5a0d2a5f`, `85c88fa3`)**: `state.mjs` ghi lại report ở
  mỗi lần lưu registry (`writeReport`), kể cả `finishReturn` khi cha nhận kết quả — chạy trong **tiến trình Pi của cha**,
  đang giữ module của bundle cũ trong bộ nhớ (Cha không `/reload` sau `agents install`). File mất `source`/`floor` cho
  tới lần lưu kế tiếp bằng code mới (verdict/retire qua CLI). Không phải lỗi của report; là điều kiện vận hành: `/reload`
  Pi cha sau mỗi `agents install` (đã ghi README).

