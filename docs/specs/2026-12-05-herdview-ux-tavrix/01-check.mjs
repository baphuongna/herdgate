// Cổng A; chỉ đọc, chạy từ gốc repo. Không cần node_modules, không nạp/chạy code vendor.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readJSON = path => JSON.parse(readFileSync(path, 'utf8'));
const catalog = readJSON('herdview/vendor/tavrix/catalog.json');
const audit = readJSON(new URL('01-catalog-audit.json', import.meta.url));
const md = readFileSync(new URL('01-catalog-audit.md', import.meta.url), 'utf8');
const ids = new Map(catalog.map(item => [item.id, item]));
const blocked = readJSON('herdview/vendor/tavrix/BROKEN.json');
// Hai ngoại lệ inspector, khác với ba graph bị chặn trong BROKEN.json.
const inspectorSource = readFileSync('herdview/scripts/catalog-vite.ts', 'utf8');
const inspectorBlock = /^const BROKEN:[^\n]*= \{\n([\s\S]*?)^\};/m.exec(inspectorSource);
assert(inspectorBlock, 'không tìm thấy bảng chặn riêng của inspector');
const inspector = new Set([...inspectorBlock[1].matchAll(/^\s*"([\w-]+\/[\w-]+)":/gm)].map(m => m[1]));
assert.equal(inspector.size, 2, 'rà lại ngoại lệ inspector');
const seen = new Set();
const fields = ['section', 'access', 'status'];
const tally = Object.fromEntries([...fields, 'flags', 'verdict'].map(k => [k, {}]));
const count = (k, v) => { tally[k][v] = (tally[k][v] ?? 0) + 1; };
const strings = (xs, label) => {
  assert(Array.isArray(xs) && xs.every(x => typeof x === 'string' && x.trim()), label);
  assert.equal(new Set(xs).size, xs.length, `${label}: phần tử trùng`);
};
const hasToken = (text, token) => {
  const literal = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\w$-])${literal}(?![\\w$-])`, 'u').test(text);
};
let files = 0, lf = 0, noFinalLF = 0, empty = 0, longFiles = 0;
assert.equal(catalog.length, 268, 'độ dài catalog');
assert.equal(ids.size, 268, 'id catalog trùng');
assert(Array.isArray(audit) && audit.length === 268, 'cần 268 bản ghi');
for (const row of audit) {
  const { id } = row;
  assert(ids.has(id) && !seen.has(id), `id lạ/trùng: ${id}`);
  seen.add(id);
  const item = ids.get(id);
  for (const k of fields) {
    assert.equal(row[k], item[k], `${id}.${k}`);
    count(k, row[k]);
  }
  const paths = item.sourceFiles.map(path => {
    assert(path.startsWith(`/catalog/code/${item.section}/${id}/`) && !path.split('/').includes('..'), path);
    return 'herdview/vendor/tavrix/' + path.slice('/catalog/'.length);
  });
  assert(Array.isArray(row.files) && paths.length > 0, `${id}.files`);
  assert.deepEqual(row.files.map(f => f.path).sort(), paths.sort(), `${id}: phải liệt kê đúng toàn bộ sourceFiles`);
  let bytes = 0;
  const logicalLines = new Map();
  const sources = row.files.map(({ path, lines }) => {
    const buf = readFileSync(path);
    const n = buf.reduce((sum, byte) => sum + Number(byte === 10), 0); // như wc -l, kể cả file thiếu LF cuối
    assert.equal(lines, n, `${id}: wc -l ${path}`);
    bytes += buf.length;
    files++; lf += n;
    const partial = Number(buf.length > 0 && buf.at(-1) !== 10);
    logicalLines.set(path, n + partial);
    noFinalLF += partial;
    if (n + partial > 400) longFiles++;
    return buf.toString('utf8');
  });
  for (const k of ['exports', 'props', 'a11y', 'flags', 'deps', 'fit']) strings(row[k], `${id}.${k}`);
  for (const k of ['exports', 'props', 'a11y', 'deps']) {
    for (const token of row[k]) assert(sources.some(s => hasToken(s, token)), `${id}.${k}: không thấy ${token}`);
  }
  assert.equal(row.flags.includes('rỗng'), bytes === 0, `${id}: cờ rỗng phải đúng hai chiều`);
  const key = `${row.section}/${id}`;
  assert.equal(row.flags.includes('gãy'), Object.hasOwn(blocked, key), `${key}: cờ gãy graph`);
  assert.equal(row.flags.includes('gãy inspector'), inspector.has(key), `${key}: cờ gãy inspector`);
  assert(['none', 'css', 'js'].includes(row.motion) && typeof row.reducedMotion === 'boolean', `${id}: motion`);
  assert(typeof row.detail === 'string' && row.detail.trim() && row.fit.length, `${id}: cần chi tiết và fit`);
  if (!bytes) {
    empty++;
    assert.equal(row.verdict, 'không', `${id}: không có nguồn để dùng`);
    assert(row.motion === 'none' && !row.reducedMotion, `${id}: không có nguồn motion`);
  } else {
    assert(row.exports.length, `${id}: thiếu export của entry có mã`);
    const at = /\((herdview\/vendor\/tavrix\/code\/[^:()]+):(\d+)(?:[–-](\d+))?\)$/.exec(row.detail);
    assert(at && logicalLines.has(at[1]), `${id}: chi tiết cần trỏ vào file của chính mục`);
    const first = Number(at[2]), last = Number(at[3] ?? at[2]);
    assert(first >= 1 && last >= first && last <= logicalLines.get(at[1]), `${id}: file:dòng ngoài giới hạn`);
  }
  assert(['dùng', 'có thể', 'không'].includes(row.verdict), `${id}.verdict`);
  count('verdict', row.verdict);
  for (const flag of row.flags) count('flags', flag);
}
assert.equal(empty, 49, 'baseline: 49 mục 0 byte');
const headings = [...md.matchAll(/^### `([^`]+)` — /gm)].map(m => m[1]);
assert.deepEqual(headings.sort(), [...ids.keys()].sort(), 'Markdown: cần đúng một mục con mỗi id');
console.log(`PASS ${seen.size}/${ids.size} id; ${files} file; wc -l = ${lf}; ${noFinalLF} file thiếu LF cuối; ${empty} mục 0 byte`);
console.log(`Nguồn: ${files - longFiles} file ≤400 dòng, ${longFiles} file >400 dòng (kể cả dòng cuối thiếu LF)`);
for (const [k, values] of Object.entries(tally)) console.log(`${k}: ${Object.entries(values).map(([key, n]) => `${key} ${n}`).join(' / ')}`);
