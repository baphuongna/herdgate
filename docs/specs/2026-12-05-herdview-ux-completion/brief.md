# Advisor — Nghiên cứu UI/UX Herdview đến mức "hoàn thiện nhất"

Chủ repo (05/12): "giờ đến phân tích UI/UX, vẫn chưa ổn lắm… nghiên cứu nâng cấp cho UI/UX hoàn thiện nhất có thể: mức hoàn thiện sẽ có những tính năng nào, các component thế nào, nên làm thế nào để UI/UX hiệu năng tốt nhất và hoạt động software factory hoàn chỉnh nhất".

## Câu hỏi
Từ code và blueprint hiện có: mức "hoàn thiện" của Herdview nên gồm **tính năng nào, component nào, cách đạt hiệu năng tốt nhất, và software factory (Herdr + Herdgate + Herdview + Agents + loop) chạy trọn vòng ra sao** — xếp theo giá trị/chi phí, mỗi mục có tiêu chí kiểm được.

## Hiện trạng (đã kiểm bởi cha, 05/12)
- Repo `/home/bom/source/herdgate`, HEAD `3bd21545`. Herdview ở `herdview/`: React 19.3 + Vite, chỉ 9 dep runtime (`@xterm/xterm` 6.0.0 + fit/search/web-links, lucide-react, ws). Components ~21 k dòng (`src/components/*`: terminal 2.2k, machines 1.4k, chat 2.2k, kit 34 file/2.8k, git 1.0k, files 0.6k, settings 1.1k, agents 0.8k, explorer 0.7k, insights 0.7k, workbench 1.5k); `src/lib` 17 k dòng (i18n 3.0k, session 1.2k, attach 0.9k); 101 file test, 43 suite Firefox (`test/ui`). Quy ước: `herdview/AGENTS.md`, `README.md`.
- View: Workbench (terminal + Explorer Machine→Space→Tab→Pane + tab/split + composer + chat dock + reading tools), Agents (board Needs you/Running/Done, agent/subagent detail), Machines (roster, fleet, pair), Insights, Catalog, Settings (12 file); dialog New…/Connection/Diagnostics/SetupGuide/palette; `components/git`, `components/files`, `components/chat` đã có UI.
- Blueprint `docs/specs/2026-12-01-herdview-ux-blueprint.md` (187 KB): §0 tóm tắt, §2 chấm 8 trục, §5–10 design system, §13 vòng 4, **§13.9 bảng trạng thái "UI dựng trước, core làm sau"**, §14.A UI / 14.B core / 14.C kiểm thử-phát hành, các lát đã làm §14.E → §14.O.4b (fleet, presence, pair nhớ theo máy, windowsHide, env-scrub). SDD liên quan: `2026-12-01-herdview-ux-redesign-sdd.md`, `2026-12-01-herdview-remaining-features-sdd.md`, `2026-11-27-herdgate-web-tui-parity-sdd.md`, `2026-12-02-herdgate-agents-cli-verification-sdd.md`; Agents: `plugin/agents/README.md`; loop: `plugin/loop/`, `docs/specs/2026-11-2x-c*-*.md`.
- Catalog vendor `herdview/vendor/*/catalog.json`: 2 913 mục (reactbits 884, animate-ui 580, shadcn 471, cult-ui 307, tavrix 268, magicui 258, aceternity 112, motion-primitives 33); §13.4 đã gán 51 mục có chủ. Vấn đề giấy phép Confluence "Pro": §12.1.
- Đo thật (05/12, headless Chrome, server ảo, không phải máy chủ thật): màn đầu 1 396 KiB raw (index JS 1 005 KiB / 300 gz; CSS 310 / 53 gz; font 80 KiB); dist 612 file / 8.4 MiB; loopback DCL 96 ms, FCP 232 ms; heap 6.6 MiB sau load; **xterm dựng bằng DOM renderer** (không addon canvas/WebGL). Tab rảnh ~6.5% một lõi; log 200 dòng/s → renderer ~55% + GPU ~24%; vẽ toàn màn 20 fps → renderer ~37% + GPU ~13%, heap 29 MiB. Server `herdgate view` rảnh 0.1–0.3% CPU, ~50 MiB. Đường vào: Cloudflare Tunnel → `127.0.0.1:7847`, đăng nhập bằng mật khẩu, **cửa sổ operator tối đa 2 h**; gõ qua Gate phải nhịp (burst 600 ký tự mất ~95 ký tự).
- Ảnh thật 05/12 (nội dung pane đã bịt): `/tmp/hv-res/ux-shots/` — desktop 1440×900: workbench, machines, agents, insights, catalog, settings, new-dialog; phone 390×844@2x: workbench, machines, agents, insights. Đọc được bằng lệnh `read`.

## Kết quả cần (một bài, tiếng Việt, ≤ 3 500 từ, bảng, là câu trả lời cuối)
1. **Chẩn đoán**: 5–10 vấn đề UX lớn nhất (ảnh + file:dòng, vì sao, mức độ), kể cả cái chủ repo cảm nhận là "chưa ổn".
2. **Tính năng ở mức hoàn thiện**, xếp theo hành trình người vận hành: kết nối → tìm → đọc → hành động → tạo → giao việc (Agents) → xem/lấy bằng chứng → duyệt/gộp/phát hành → vận hành fleet/cửa sổ → học bài. Mỗi mục: câu chuyện 1 dòng, bề mặt/component, trạng thái (loading/empty/error/offline/quyền read-act), tiêu chí kiểm được, mức phải-nên-có-thể, cỡ S/M/L, phụ thuộc core (Herdr/Herdgate/Gate).
3. **Hệ thống component**: token/kit (`components/kit`), mỗi recipe một bản — thêm/gộp/bỏ; catalog đáng dùng vs không; quy tắc a11y, touch, i18n vi/en, motion/phản hồi.
4. **Hiệu năng**: ngân sách (bundle, INP, chi phí vẽ terminal, bộ nhớ, độ trễ gõ qua Gate) + kỹ thuật cụ thể (xterm canvas/WebGL addon, virtual hóa, pacer/stream, code-split theo view, font, ranh giới re-render), gắn với số đo ở trên; nêu cái cần đo thêm và cách đo.
5. **Software factory trọn vòng**: brief → handoff → worker → quan sát → report → verify → accept/reject → merge → bump/publish/deploy → DEV-LOOP; ánh xạ mỗi bước sang bề mặt Herdview; cái web còn thiếu so với TUI/CLI; mô hình trạng thái + thông báo; cổng an toàn (read/act, pair nhớ theo máy, hết hạn cửa sổ).
6. **Lộ trình** theo lát kiểu §14.O.x: thứ tự giá trị/chi phí, cổng kiểm, rủi ro, điều kiện mở lại; và **những thứ không nên làm**.

## Ràng buộc
- Chỉ đọc: không sửa file, không git, không đụng server/pane/Herdr, không gõ vào pane, không chạy lại các phép đo nặng. Mọi nhận định về code dẫn `file:dòng`; tách **đã kiểm** / **giả định**; nêu rõ phần chưa xem. Ước lượng ±50%.
- Ảnh đã bịt nội dung pane là cố ý; không suy gì từ chữ trong tree ngoài việc đọc cấu trúc.
- Mở lại quyết định nếu: chủ repo đổi ưu tiên (desktop-first hay mobile-first), giấy phép §12.1 đổi, hoặc số đo trên máy có GPU/Windows lệch nhiều.
