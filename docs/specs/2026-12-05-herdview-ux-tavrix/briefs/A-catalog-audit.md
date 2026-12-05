# Handoff A — Kiểm kê TavrixUI 268 mục, có bằng chứng code (cho thiết kế UI/UX Herdview)

Chủ repo (05/12): "việc UI/UX hãy … dùng full TavrixUI 268 component đó để thiết kế các tính năng UI và UX,
nếu trong đó không có thì base trên chúng để viết ra UI/UX các tính năng 1 cách hoàn thiện nhất, không được
kiểm qua loa cho có". Đây là **giai đoạn A (kiểm kê)**; giai đoạn B (thiết kế từng vùng tính năng) giao sau
khi Cha kiểm bản kiểm kê này. Đọc trước: `docs/specs/2026-12-05-herdview-ux-tavrix/README.md`.

## Mục tiêu
Bảng kiểm kê **268/268 mục** của `herdview/vendor/tavrix/catalog.json`, mỗi mục có bằng chứng **đã mở file
code**, đủ để giai đoạn B chọn đúng component và biết component nào phải viết mới.

## Repo, nền, hiện trạng (Cha đã kiểm tại `3bd21545`, nhánh `main`)
- Repo `/home/bom/source/herdgate`. Catalog: 268 mục — components 162, screens 51, blocks 16,
  illustrations 31, motion 8; `access` free 75 / pro 193; `status` ready 150 / waiting 57 / pending 36 /
  done 25. Mỗi mục: `id, name, section, codePath, stylePath, description, sourceFiles`; đường dẫn dạng
  `/catalog/code/<section>/<id>/…`, tính từ `herdview/vendor/tavrix/code/`. 748 file, 155 243 dòng.
  **49 mục có mọi file nguồn 0 byte** (phần lớn `screens`); `BROKEN.json` 3 block;
  `herdview/scripts/catalog-vite.ts` ghi thêm 2 mục không dựng được ở inspector.
- App đã import TavrixUI trực tiếp qua alias `@tavrix/<section>/<id>/index` (`herdview/vite.config.ts:115`);
  kit (`herdview/src/components/kit/*`) bọc badge, button, dialog, dropdown-menu, popover, segmented-control,
  tree-view, text-field, switch, tooltip… Xem `grep -rn "@tavrix/" herdview/src`.
- Thư viện ngoài của TavrixUI: hầu hết chỉ `react`, `react/jsx-runtime`; một ít `@hugeicons/core-free-icons`;
  vài import gãy (`@/lib/plans`, `@/components/landing-page`, `@acme/agents`). Herdview **không có**
  motion/framer-motion/radix-ui trong `node_modules`; có Tailwind 4, React 19.3, biến CSS `--aui-*`/`--hv-*`.
- Quy ước: `herdview/AGENTS.md`; frame terminal là bản đã duyệt (`AGENTS.md:15–44`).
- Tính năng đích: `docs/specs/2026-12-05-herdview-ux-completion-sdd.md` §2 (11 vùng: Kết nối, Tìm, Đọc,
  Hành động, Tạo, Giao, Lấy bằng chứng, Duyệt/gộp, Phát hành, Vận hành, Học — cộng Shell/điều hướng/phone),
  §3 quy tắc component, §6 quyết định.

## Kết quả — ghi file ngay trong lúc làm, không giữ trong đầu
Chỉ được tạo/sửa file trong `docs/specs/2026-12-05-herdview-ux-tavrix/`:
1. `01-catalog-audit.md` — người đọc. Mở bằng quy tắc đánh dấu và mục lục theo `section`; rồi **mỗi mục một
   mục con** có: id, tên, section, access, status; **file nguồn kèm số dòng** (`wc -l`); **export** (tên
   component/hook/type lấy từ code); **props chính** của component chính (tên prop, bắt buộc/tuỳ chọn nếu
   đọc được); **phụ thuộc ngoài** (import không phải `react`/relative); CSS (file riêng, class Tailwind,
   biến); **chuyển động** (transition/animation/@keyframes; có tôn trọng `prefers-reduced-motion` không);
   **a11y** (role, aria-*, focus, bàn phím — trích đúng tên thuộc tính); cờ `rỗng` (0 byte), `gãy` (import
   ngoài module graph), `chỉ demo`; **một chi tiết chỉ biết khi đọc code** (data-attribute, tổ hợp phím, tên
   class…) — bằng chứng đã đọc; **fit cho Herdview**: vùng §2 nào dùng được, vai trò
   (layout/form/bảng/trạng thái/phản hồi/trực quan hoá…) hoặc "không dùng" kèm lý do.
2. `01-catalog-audit.json` — bản máy đọc, mảng 268 phần tử:
   `{ "id", "section", "access", "status", "files": [{ "path", "lines" }], "exports": [...], "props": [...],
   "deps": [...], "motion": "none|css|js", "reducedMotion": true|false, "a11y": [...], "flags": [...],
   "detail": "…", "fit": ["…"], "verdict": "dùng|có thể|không" }`. `path` tính từ gốc repo; `lines` khớp
   `wc -l`; `exports`/`props`/`a11y` là chuỗi có thật trong file.
3. `01-check.mjs` — tự kiểm: chạy `node docs/specs/2026-12-05-herdview-ux-tavrix/01-check.mjs` từ gốc repo:
   đủ 268 id, `section/access/status` khớp `catalog.json`, mọi `path` tồn tại, `lines` khớp, mọi chuỗi
   `exports`/`props`/`a11y` có trong file, mục 0 byte được đánh dấu `rỗng`. In số liệu; exit ≠ 0 khi thiếu.

Quy tắc đọc: file ≤ 400 dòng đọc hết; dài hơn đọc 150 dòng đầu + mọi khai báo `export`, interface props và
phần keyboard/focus/aria. Không suy từ `description`. Không bỏ mục nào vì "rõ ràng không dùng" — vẫn phải có
hàng và lý do. Ghi file sau mỗi ~20 mục để không mất khi nén ngữ cảnh; hết thời gian thì ghi rõ đã làm tới
mục nào.

## Ràng buộc
- Được tạo/sửa **chỉ** trong `docs/specs/2026-12-05-herdview-ux-tavrix/`. Không commit; không sửa code,
  `vendor/`, kit; không build/install; không đụng server/Herdr/pane/Herdr; không gọi mạng. Lệnh chỉ đọc
  (`wc`, `grep`, `sed`, `node -e` đọc JSON) được phép.
- Ước lượng 60–150 phút. Mở lại nếu catalog không đúng mô tả ở trên.

## Trả lời cuối (một tin nhắn, `FINDINGS` ở dòng đầu)
Số mục đã kiểm kê/tổng; số rỗng, số gãy; số `dùng/có thể/không`; 10 phát hiện quan trọng cho thiết kế
(component mạnh, component chỉ demo, dependency phải thêm); kết quả `01-check.mjs`; những gì chưa đọc hết;
phạm vi ghi đã trả lại hay giữ lại.
