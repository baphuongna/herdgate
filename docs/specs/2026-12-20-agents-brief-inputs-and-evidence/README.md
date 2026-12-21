# Herdgate Agents: brief có `inputs`, task có test riêng, bằng chứng trích dẫn kiểm được

- **Ngày**: 2026-12-20. **Trạng thái**: built và test trên nhánh `agents-brief-inputs-and-evidence` (từ `main`; `main` sau đó được rebase lên `origin/main`, nên các ghim dưới đây ở `5d495468`), merged fast-forward vào `main` ngày 21/12 theo lời chủ dự án "làm luôn cả 5" (7 commit; suite trên cây rebase: 1.149 test, 1.129 pass, 2 fail chỉ do môi trường — `herdview_v2/node_modules` symlink trong worktree, fail y hệt trên `main` cùng điều kiện). Dòng `citations` và `citations-strict` của `teams.json` đã gửi qua `config set`, chờ chủ duyệt từ shell của chủ (approval `130caa63`); roots file nằm cạnh `teams.json`.
  Commits trên `main` (sau hai lần rebase vì `main` di chuyển): `c88fe147` tickets 01+03 (`--inputs`), `b6315b89` ticket 02 (`cite.py`),
  `66f6de57` spec, `bce48c2c` `tasks --usage`, `6a216b0a` ticket 04 (trần 2k token), `ab9b8ef2`+`30bc34d0` ghim lại, và commit trạng thái này.
  **Đã chạy trên cây đã rebase lên `main@8461f998`**: `npm run check` sạch; `node --test test/*.test.ts` 1.149 test → 1.129 pass, 18 skipped,
  2 fail (`cloud-release`, `npm-pack-boot`) chỉ do môi trường — `herdview_v2/node_modules` là thư mục symlink trong worktree, gãy khi test copy
  cây ra `/tmp`; fail y hệt trên chính `main@8461f998` với cùng wiring. 3 file của spec: 70/70. `cite.py` với roots file: 19 ghim resolve.
  `links.py` (ICM) trên các file đã đụng: sạch; 13 link `../` sai độ sâu đã sửa. Không gì được push.
- **Trích dẫn trong spec này** ghim ở `this@5d495468` (trên `main`); kiểm bằng `python3 -I docs/specs/tools/cite.py` từ gốc repo.
- **Phạm vi**: `plugin/agents/` (brief của Peer, role card của Lead) và `docs/specs/tools/cite.py` (một test có tên, chủ dự án đăng ký).

## 1. Vì sao

Soi [icm-architect](https://github.com/RinDig/icm-architect) (skill thiết kế workspace theo ICM — *folder structure as agent
architecture*) vào herdgate agents. Kết luận: **không lấy skill, lấy ba bài học có số đo**:

| Bài học (ICM) | Lỗ hổng ở herdgate agents, đo ngày 20/12 | Ticket |
|---|---|---|
| Mỗi bước kết ở một kiểm, và kiểm là **tên** | `handoff --test <name>` có từ step 2 (`this@5d495468:plugin/agents/server/team-flow.mjs:95`, `this@5d495468:plugin/agents/server/team-cli.mjs:33`) nhưng role card của Lead (`this@5d495468:plugin/agents/server/control.mjs:107`, `:114`) nói "the charter's test" → Lead không dùng được | [01](tickets/01-lead-card-test-flag.md) |
| Quote + cite, kiểm bằng script, không "sửa cho dễ đọc" | `docs/` có **5.575** trích dẫn `file:line`; chỉ **261 (4,7%)** resolve trong repo; 72% là tên trần (`control.mjs:421`); repo ngoài drift hoặc mất gốc (`store.ts:7803` không tồn tại ở clone openclaw nào trên máy). Task research **không có `test`** → không gate được | [02](tickets/02-citation-evidence-checker.md) |
| Hợp đồng L2: inputs tách working/reference | Brief là free text ≤ 12 KiB (`this@5d495468:plugin/agents/server/control.mjs:46`); card gợi ý `"<brief: goal, files, done when>"` nhưng `scope` là file *được sửa*, không có chỗ nào liệt kê file *nên đọc* | [03](tickets/03-brief-inputs.md) |
| Mỗi bước có trần, vượt thì **từ chối, không cắt** | 04 §2 nói brief ≤ 2k token; `SECTION_CAP.brief` khai báo nhưng `buildPack` không áp | [04](tickets/04-brief-token-cap.md) |

Đo bằng `links.py`/probe của ICM trên `docs/`: 12 link sai một tầng `../` trong 3 doc đang sống (sửa riêng, không thuộc spec này).

## 2. Quyết định

| # | Quyết định | Vì sao |
|---|---|---|
| **T1** | `--inputs` là **gợi ý, không rào**: code kiểm path tồn tại trên `int`, liệt kê dưới header do code dựng "read these first"; **không** inject nội dung, **không** có "do NOT load" ở v1 | Inject qua code là đi vòng qua allowlist đọc của Claude Lead; "do NOT load" sai một dòng là hại |
| **T2** | Test của task (`--test <name>`) thay test của hiến chương cho cổng kiểm của task đó; role card của Lead phải nói thế | Cơ chế có từ step 2 (`this@5d495468:plugin/agents/server/team-flow.mjs:95`), chỉ là Lead không biết |
| **T3** | Bằng chứng trích dẫn: `` `key@sha:path:line[-line]` `` (L1) và `"nguyên văn" (key@sha:path:line)` (L2). `sha` là commit, không bao giờ nhánh | Cùng định dạng với 04 §7 (blob id + hash dòng); nhánh thì trôi, bằng chứng thì không. Nhà của quyết định này: [ADR 0004](../../adr/0004-citation-evidence-is-pinned.md) |
| **T4** | Checker `docs/specs/tools/cite.py` chỉ kiểm **trích dẫn trên dòng thêm mới** so với `main`; trích dẫn cũ là lịch sử | 5.575 trích dẫn cũ không verify được; kéo vào là gate đỏ vĩnh viễn. Đúng luật "spec cũ là lịch sử" |
| **T5** | Roots (`key = /path`) nằm trong **cấu hình chủ dự án**, cạnh `teams.json`; dòng lệnh trong `test_commands` trỏ vào nó | Đường dẫn theo máy không thuộc repo |
| **T6** | Trích dẫn không ghim là **warning** (`--strict-unpinned` để thành problem); root vắng trên máy là **problem** (`--allow-missing-roots` để thành warning) | Gate không vouch được cho thứ nó không mở được; nhưng không cấm văn xuôi trích `file:line` cũ |

## 3. Không lấy — và vì sao

- **`check.md` pass/fail** → cổng kiểm của herdgate mạnh hơn (merge-tree, scope, contracts, test trên merge thử).
- **State trong tree, agent tự ghi markdown state** → 04 §1–§2; `git check-ignore`: 10/10 file ICM sẽ commit.
- **Luận đề "một agent thay framework"** → teams tồn tại để làm điều ngược lại.
- **Cài skill cho Lead/Peer** → `this@5d495468:plugin/agents/server/driver.mjs:36`: chỉ Supervisor có `--no-skills`. Giữ ở `/tmp`, phiên nào cần thì đọc theo đường dẫn.

## 4. Ngoài phạm vi (docs process, không phải agents)

Status line cho spec README + frontier index; `links.py` trong verify; archive 60 spec đơn cũ. Tách ticket riêng nếu muốn.

## 5. Quyết định ngày 21/12 (các câu hỏi còn mở, chốt theo lời "làm luôn cả 5")

| # | Câu hỏi | Quyết định | Dựa trên |
|---|---|---|---|
| **Q1** | `--strict-unpinned` mặc định cho hiến chương research? | **Hai tên**, hiến chương chọn: `citations` (nhường: trích dẫn không ghim là warning) và `citations-strict` (problem). Mặc định vẫn là `citations` cho tới khi một workstream research đo được | Không ép định dạng mới bằng cổng kiểm khi chưa có ai dùng nó qua một workstream |
| **Q2** | Giữ `inputs` sau số đo? | **Giữ** — cờ tuỳ chọn, chi phí 0 khi không dùng; bỏ cần bằng chứng như giữ. **Số đo là một lệnh**: `herdgate agents tasks --usage` in inputs, turns, tokens mỗi task (ticket 03 follow-up). Xem lại sau ~10 task có inputs | Không có số đo theo cả hai hướng; một cờ tuỳ chọn không đáng xóa khi chưa đo |
| **Q3** | Spec 04 §2 nói brief ≤ 2k token, code chặn 12 KiB? | **Spec đúng, code thiếu**: `SECTION_CAP.brief = 2_000` khai báo ở `this@5d495468:plugin/agents/server/memory.mjs:349` nhưng `buildPack` không áp; `MAX_BRIEF = 12 KiB` chỉ là chặn input thô. **Đã thực thi** ([ticket 04](tickets/04-brief-token-cap.md)): brief do code dựng quá 2k token thì **từ chối lúc giao, không cắt** (04 §1), kể cả task bị `--after` giữ | Số đo thật từ registry trên máy: 13 pack (Lead 360–1.166 token, Peer ~785), **4 brief thật 65–94 token** — trần 2k rộng gấp ~20 lần thực tế |
