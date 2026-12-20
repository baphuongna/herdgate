# NOT-OBTAINED — 21st.dev (toàn bộ)

Không lấy được **hàng loạt** vì mọi endpoint liệt kê/search yêu cầu API key (không tạo tài
khoản theo brief). Bằng chứng (URL + mã HTTP):

- `https://21st.dev/api/v1/components/search?query=button` → HTTP 401 — `{"error":"unauthorized","message":"Missing or invalid Authorization header. Use: Authorization: Bearer <API_KEY>","status":401,"retryable":false,"request_id":"h`
- `https://21st.dev/api/registry` → HTTP 404 — `<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/><link rel="preconnect" href="/" crossorigin=""/><meta name="viewport" content="width=device-width, i`
- `https://21st.dev/r/registry.json` → HTTP 404 — `<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/><link rel="preconnect" href="/" crossorigin=""/><meta name="viewport" content="width=device-width, i`
- `https://21st.dev/registry.json` → HTTP 404 — `<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/><link rel="preconnect" href="/" crossorigin=""/><meta name="viewport" content="width=device-width, i`
- `https://21st.dev/.well-known/ard.json` → HTTP 200 — `{ "specVersion": "1.0", "host": { "displayName": "21st", "identifier": "did:web:21st.dev", "documentationUrl": "https://help.21st.dev" }, "entries": [ { "identi`
- `https://21st.dev/openapi.json` → HTTP 200 — `{ "openapi": "3.0.3", "info": { "title": "21st API", "version": "1.0.0", "description": "REST API for the 21st.dev component marketplace: search and install com`
- `https://21st.dev/llms.txt` → HTTP 200 — `# 21st (https://21st.dev) > Community catalog of 12,000+ hand-crafted React and Tailwind CSS components, templates, and component libraries. Preview live, copy `

Chi tiết body 401 từ API search:
`{"error":"unauthorized","message":"Missing or invalid Authorization header. Use: Authorization: Bearer <API_KEY>","status":401,"retryable":false,"request_id":"hkg1::tjjdk-1796022063184-ffa87bd88c8b"}`

Từng `https://21st.dev/r/<id>.json` công khai nhưng không thể enumerate `id` không cần auth
và không được dò từ khóa → 0 item lấy được (không ghi tên component vì không có danh sách công khai).
