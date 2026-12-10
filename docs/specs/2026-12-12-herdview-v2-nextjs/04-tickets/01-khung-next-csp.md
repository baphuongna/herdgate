# 01: Khung Next.js chạy được dưới custom server, CSP không chặn

**What to build:** Một `herdview_v2/` có Next 16.4.6 chạy bên trong custom Node server hiện có,
phục vụ đúng một trang `/` nói "herdview_v2", **không cần đăng nhập**, dưới đúng CSP mà Gateway
đang áp (`script-src 'self'`, không inline). Mở được trên Firefox và trên điện thoại 390px. Console
không có lỗi CSP. Đây là nhát cắt trả lời câu Q3: nếu CSP chặn Next thì phải biết ngay ở đây, trước
khi bất cứ thứ gì khác được xây lên trên.

**Blocked by:** Q3 (chủ dự án không cần trả lời — ticket này *là* câu trả lời), Q1 (để biết `src/lib`
sẽ copy hay package — nhưng ticket này chưa cần `src/lib`).

**Status:** ready-for-agent

- [ ] `herdview_v2/` tồn tại, `package.json` ghim `next 16.4.6` + `react 19.3.0`, không dependency nào khác
- [ ] Custom server gọi Next qua handler và phục vụ được `/` trên một cổng riêng (không đụng 7847)
- [ ] Response có header CSP y hệt `herdview` hiện tại
- [ ] Firefox mở trang, DOM có chữ "herdview_v2", **không** có vi phạm CSP trong console
- [ ] Chụp ảnh 1440×900 và 390×844 vào `shots/`
- [ ] `npm run build` chạy xong; ghi lại thời gian build và kích thước output vào commit message
- [ ] Một script ghi lại kết luận Q3 (chặn / không chặn / chặn nhưng nonce cứu được) vào `03-decisions.md`

**Ghi chú:** đừng thêm state library, router, hay bất kỳ dependency nào. Ticket này chỉ trả lời một câu.
