---
goal: A ranked, evidence-backed risk analysis of Herdgate Agents/Teams at f33736a3 that answers brief-advisor.md in this folder.
scope: [docs/specs/2026-12-22-agents-risk-review/**]
out_of_scope: [any file outside this folder, any code change, commit, merge or publish]
done_when: [this folder holds a reply file that starts with FINDINGS and ranks 5-8 risks, each with path:line evidence and a verified or unverified label]
test: citations
---

Chỉ dùng cho phương án B ở `README.md` §4.3 (`herdgate agents lead`). `test` phải là **tên** trong
`teams.json → test_commands`; máy này có `agents`, `citations`, `citations-strict` (`agents config get`).
Đổi `goal`/`done_when` trước khi nộp nếu muốn Lead viết kết quả ra file nào đó cụ thể.
