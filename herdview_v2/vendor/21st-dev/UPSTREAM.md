# 21st.dev — không lấy được hàng loạt (bằng chứng)

- Nguồn: https://21st.dev — registry cộng đồng "12,000+ hand-crafted React and Tailwind CSS
  components" (theo llms.txt công khai của site).
- Thời điểm kiểm: 2026-11-30T07:01:03.015Z (script `node herdview/vendor/tools/fetch-21st-dev.mjs`
  chạy lại các probe dưới đây, User-Agent `herdview-vendor-check (+https://github.com/bom0792/herdgate)`, nghỉ ~300 ms).

## Kết luận

KHÔNG có endpoint liệt kê công khai không cần auth:

- `https://21st.dev/api/v1/components/search?query=button` → HTTP 401 — `{"error":"unauthorized","message":"Missing or invalid Authorization header. Use: Authorization: Bearer <API_KEY>","status":401,"retryable":false,"request_id":"h`
- `https://21st.dev/api/registry` → HTTP 404 — `<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/><link rel="preconnect" href="/" crossorigin=""/><meta name="viewport" content="width=device-width, i`
- `https://21st.dev/r/registry.json` → HTTP 404 — `<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/><link rel="preconnect" href="/" crossorigin=""/><meta name="viewport" content="width=device-width, i`
- `https://21st.dev/registry.json` → HTTP 404 — `<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/><link rel="preconnect" href="/" crossorigin=""/><meta name="viewport" content="width=device-width, i`
- `https://21st.dev/.well-known/ard.json` → HTTP 200 — `{ "specVersion": "1.0", "host": { "displayName": "21st", "identifier": "did:web:21st.dev", "documentationUrl": "https://help.21st.dev" }, "entries": [ { "identi`
- `https://21st.dev/openapi.json` → HTTP 200 — `{ "openapi": "3.0.3", "info": { "title": "21st API", "version": "1.0.0", "description": "REST API for the 21st.dev component marketplace: search and install com`
- `https://21st.dev/llms.txt` → HTTP 200 — `# 21st (https://21st.dev) > Community catalog of 12,000+ hand-crafted React and Tailwind CSS components, templates, and component libraries. Preview live, copy `

- OpenAPI spec (`https://21st.dev/openapi.json`, HTTP 200) khai báo
  **mọi** endpoint (kể cả `GET /components/search`) với `security: ApiKeyAuth` — cần API key
  tạo tại https://21st.dev/mcp sau khi đăng nhập (brief cấm tạo tài khoản/lấy key).
- Endpoint từng item `https://21st.dev/r/<id>.json` là công khai (cách dùng của shadcn CLI) nhưng
  cần biết `id` trước; không có danh sách `id` công khai, và brief cấm dò từ khóa.
- Trang community (`/community/components`) render client-side, HTML SSR không chứa danh sách
  component (đã kiểm 2026-11-30: chỉ có nav/fonts trong SSR, dữ liệu tải qua API có auth).
- ARD manifest (`/.well-known/ard.json`) và skills index (`/.well-known/skills/index.json`)
  chỉ mô tả API/MCP/CLI, không có danh mục component.

→ `catalog.json` để rỗng; không vendor gì. Nếu sau này có API key hợp lệ, script này là nơi
  thêm logic lấy danh sách rồi fetch từng `https://21st.dev/r/<id>.json`.
