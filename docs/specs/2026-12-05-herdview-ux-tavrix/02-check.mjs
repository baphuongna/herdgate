// Cổng tĩnh B. Mặc định chỉ ĐỌC bản đồ đã lưu, 12 thiết kế, A và nguồn trích dẫn.
// --print-map: in JSON từ các bảng Markdown ra stdout (không ghi file).
// --stdin: kiểm một bản đồ trên stdin, tiện thử mẫu âm mà không đụng working tree.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(dir, '../../..');
const text = path => readFileSync(path, 'utf8');
const json = path => JSON.parse(text(path));
const ids = 'shell connect find read act create delegate evidence review release operate learn'.split(' ');
const filename = id => `02-design-${id}.md`;
const diagnoses = ['P0-đích', 'P0-chữ', 'P1-done', 'P1-phone', 'P1-máy', 'P1-hết-hạn'];
const stateKeys = ['loading', 'empty', 'error', 'offline', 'readAct'];
const titles = ['Mục tiêu và việc của người vận hành', 'Hôm nay', 'Màn và bề mặt đích', 'Bảng trạng thái', 'Component viết mới', 'Copy vi/en', 'Phone 390 px', 'Hiệu năng', 'Quyết định cần chủ repo chốt', 'Cổng nghiệm thu UI'];
const vendor = 'herdview/vendor/tavrix/code/';
const sectionId = /^(?:components|blocks|screens|motion|illustrations)\/[a-z0-9-]+$/;
const denied = new Set(['rỗng', 'gãy', 'gãy inspector']);
const catalog = new Map(json(resolve(dir, '01-catalog-audit.json')).map(item => [`${item.section}/${item.id}`, item]));
const firefox = new Set(json(resolve(root, 'herdview/test/ui/manifest.json')).suites.map(s => s.name));
const barrel = ['index.ts', 'insights/index.ts'].map(p => text(resolve(root, 'herdview/src/components/kit', p))).join('\n');
const kit = new Set([...barrel.matchAll(/^export\s*\{([^}]+)\}/gm)].flatMap(m => m[1].split(',').map(s => s.trim()).filter(s => !s.startsWith('type '))));
const frames = new Map(['KeyBar', 'PaneToolbar', 'TerminalComposer', 'TuiTerminalView', 'XtermView', 'TerminalPane'].map(n => [n, new RegExp(`\\b${n}\\b`)]));
for (const n of ['attach', 'session']) frames.set(n + '.ts', new RegExp(`\\b${n}\\.ts\\b|lib/client/${n}(?![\\w.-])|\x60${n}\x60`));
const docs = new Map();
const lineCounts = new Map();
const allCites = new Set();
const suites = new Set();

const unique = (xs, where) => assert.equal(new Set(xs).size, xs.length, `${where}: trùng phần tử`);
const nonempty = s => typeof s === 'string' && !!s.trim() && !['—', '-', '…', 'TBD', 'TODO'].includes(s.trim());
const codes = s => [...s.matchAll(/`([^`\n]+)`/g)].map(m => m[1]);
function list(xs, where, min = 1) {
  assert(Array.isArray(xs) && xs.length >= min && xs.every(nonempty), `${where}: cần danh sách không rỗng (tối thiểu ${min})`);
  unique(xs, where);
  return xs;
}
function field(s, name, where) {
  const found = s.split('\n').filter(line => line.startsWith(`- ${name}: `));
  assert.equal(found.length, 1, `${where}: cần một dòng ${name}`);
  return found[0].slice(name.length + 4).trim();
}
// Trả phần sau mỗi heading tới trước heading kế tiếp cùng cấp. Không phân đoạn ở heading con.
function blocks(s, pattern) {
  const hits = [...s.matchAll(pattern)];
  return hits.map((m, i) => ({ title: m[1], body: s.slice(m.index + m[0].length, hits[i + 1]?.index ?? s.length).trim() }));
}
function table(s, header, where) {
  const rows = s.split('\n').filter(line => line.startsWith('|')).map(line => {
    assert(line.endsWith('|'), `${where}: thiếu | cuối hàng`);
    return line.slice(1, -1).split('|').map(c => c.trim());
  });
  assert.deepEqual(rows.shift(), header, `${where}: tên/cột của bảng khác bề mặt`);
  const rule = rows.shift();
  assert(rule?.length === header.length && rule.every(c => /^:?-{3,}:?$/.test(c)), `${where}: thiếu hàng phân cột`);
  for (const row of rows) assert(row.length === header.length && row.every(nonempty), `${where}: ô thiếu/rỗng ở ${row[0]}`);
  unique(rows.map(r => r[0]), where);
  return new Map(rows.map(([key, ...cells]) => [key, cells]));
}
function citations(md, file) {
  const refs = new Set();
  for (const token of codes(md)) {
    if (!/^(herdview|plugin|src)\/[\w./-]+:\d/.test(token)) continue;
    const parts = /^([\w./-]+):([\d,–-]+)$/.exec(token);
    assert(parts && !parts[1].split('/').includes('..'), `${file}: citation sai định dạng ${token}`);
    const [, path, spans] = parts;
    if (!lineCounts.has(path)) {
      const source = text(resolve(root, path));
      lineCounts.set(path, source ? source.split('\n').length - Number(source.endsWith('\n')) : 0);
    }
    for (const span of spans.split(',')) {
      const m = /^(\d+)(?:[–-](\d+))?$/.exec(span);
      assert(m && +m[1] >= 1 && +(m[2] ?? m[1]) >= +m[1] && +(m[2] ?? m[1]) <= lineCounts.get(path), `${file}: ngoài giới hạn ${token}`);
    }
    refs.add(path); allCites.add(token);
  }
  return refs;
}
function checkId(id, decisions, where) {
  const row = catalog.get(id);
  assert(sectionId.test(id) && row, `${where}: id ngoài kiểm kê: ${id}`);
  assert(!row.flags.some(f => denied.has(f)), `${where}: không được dùng ${id} [${row.flags.join(', ')}]`);
  if (row.verdict === 'không') {
    // Ngoại lệ verdict (không phải ngoại lệ cờ): ghi đúng id và lý do cụ thể ngay trong quyết định.
    assert(decisions.some(d => codes(d).includes(id) && /(?:vì|lý do:|bởi)\s+\S.{5,}/iu.test(d)), `${where}: ${id} verdict không, thiếu quyết định có lý do`);
  } else assert(['dùng', 'có thể'].includes(row.verdict), `${where}: verdict lạ cho ${id}`);
  return row;
}
function basedComponent({ title: name, body }, where) {
  const f = label => field(body, label, `${where}/${name}`);
  const propTokens = codes(f('Props')).filter(p => p !== '?');
  const props = propTokens.map(p => {
    const m = /^(\w+)(\?)?:\s+(.+)$/.exec(p);
    assert(m, `${where}/${name}: prop không có kiểu: ${p}`);
    return { name: m[1], type: m[3], required: !m[2] };
  });
  const basedOn = codes(f('Gốc'))[0];
  assert(codes(f('Gốc')).some(p => p.startsWith(`${vendor}${basedOn}/`) && /:\d/.test(p)), `${where}/${name}: thiếu citation của gốc`);
  assert(nonempty(f('Cỡ và test')), `${where}/${name}: thiếu ước tính/test`);
  return { name, basedOn, props, states: f('Trạng thái').split(';').map(s => s.trim()), a11y: f('A11y').split(';').map(s => s.trim()), i18nKeys: codes(f('i18n')) };
}
function readArea(id) {
  const file = filename(id), md = text(resolve(dir, file));
  const sections = blocks(md, /^## (.+)$/gm);
  assert.deepEqual(sections.map(s => s.title), titles.map((t, i) => `${i + 1}. ${t}`), `${file}: cần đúng 10 mục theo thứ tự`);
  assert(sections.every(s => nonempty(s.body)), `${file}: mục rỗng`);
  const [, today, layout, stateTable, componentSection, copySection, phone, perf, owner, gate] = sections.map(s => s.body);
  assert(/herdview\/src\/[\w./-]+:\d/.test(today), `${file}: Hôm nay thiếu nguồn app`);
  const fixesDiagnosis = codes(field(today, 'Chẩn đoán', file));
  const decisions = owner.split('\n').filter(line => line.startsWith('- ')).map(line => line.slice(2));
  list(decisions, `${file}/decisions`);
  assert(decisions.every(d => /^D\d+:\s+\S/.test(d)), `${file}: quyết định cần mã D và nội dung`);
  for (const [name, re] of frames) if (re.test(md)) assert(decisions.some(d => re.test(d)), `${file}: nhắc ${name} nhưng thiếu quyết định tương ứng`);
  const refs = citations(md, file);
  const definitions = blocks(componentSection, /^### (.+)$/gm);
  const comps = definitions.map(b => basedComponent(b, file));
  unique(comps.map(c => c.name), `${file}: component`);
  const copy = table(copySection, ['Khoá', 'vi', 'en'], file + '/copy');
  assert(copy.size > 0, `${file}: bảng copy rỗng`);
  const vars = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
  for (const [key, [vi, en]] of copy) {
    assert(/^[\w-]+(?:\.[\w-]+)+$/.test(key), `${file}: khóa copy sai ${key}`);
    assert.deepEqual(vars(vi), vars(en), `${file}: biến dịch không khớp ${key}`);
  }
  const chunks = blocks(layout, /^### (.+)$/gm);
  assert(chunks.length, `${file}: thiếu bề mặt`);
  const names = chunks.map((b, i) => {
    const prefix = `3.${i + 1} `;
    assert(b.title.startsWith(prefix), `${file}: thứ tự bề mặt ${b.title}`);
    return b.title.slice(prefix.length);
  });
  const rows = table(stateTable, ['Trạng thái', ...names], file + '/states');
  for (const key of stateKeys) assert(rows.has(key), `${file}: thiếu hàng ${key}`);
  const surfaces = chunks.map(({ body }, i) => {
    const name = names[i];
    assert(/```[^`]*1440×900[^`]*390×844[^`]*```/s.test(body), `${file}/${name}: thiếu wireframe 2 viewport`);
    const f = label => field(body, label, file + '/' + name);
    const tavrix = codes(f('Tavrix'));
    const newText = f('Mới');
    const newComponents = (newText === '—' ? [] : list(codes(newText), name)).map(n => {
      const c = comps.find(item => item.name === n);
      assert(c, `${file}/${name}: chưa định nghĩa ${n}`);
      return c;
    });
    const ownDefinitions = definitions.filter(d => newComponents.some(c => c.name === d.title));
    const here = citations([body, ...ownDefinitions.map(d => d.body)].join('\n'), file);
    for (const ref of [...tavrix, ...newComponents.map(c => c.basedOn)]) {
      const row = checkId(ref, decisions, file + '/' + name);
      assert(row.files.some(f => here.has(f.path)), `${file}/${name}: thiếu citation vào nguồn của ${ref}`);
    }
    return { name, tavrix, kit: codes(f('Kit')), newComponents, states: Object.fromEntries(stateKeys.map(k => [k, rows.get(k)[i]])) };
  });
  const used = new Set(surfaces.flatMap(s => [...s.tavrix, ...s.newComponents.map(c => c.basedOn)]));
  for (const ref of codes(md).filter(t => sectionId.test(t))) assert(used.has(ref), `${file}: id trong bài nhưng mất khỏi bản đồ: ${ref}`);
  for (const key of codes(md).filter(t => /^ux\.[\w.]+$/.test(t))) assert(copy.has(key), `${file}: khoá mới ngoài bảng copy: ${key}`);
  for (const path of refs) if (path.startsWith(vendor)) assert(used.has(path.slice(vendor.length).split('/').slice(0, 2).join('/')), `${file}: nguồn vendor chưa khai báo ${path}`);
  assert(comps.every(c => surfaces.some(s => s.newComponents.includes(c))), `${file}: có định nghĩa component không đặt trên bề mặt`);
  assert(phone.includes('44×44') && perf.includes('prefers-reduced-motion') && perf.includes('socket/poll'), `${file}: thiếu hợp đồng touch/motion/transport`);
  assert(gate.includes('herdview/test/ui/manifest.json') && /frame-diff/i.test(gate) && /accessibility/.test(gate), `${file}: thiếu cổng Firefox/frame/a11y`);
  const suiteNames = codes(gate.split('trong `herdview/test/ui/manifest.json`')[0]);
  list(suiteNames, file + '/Firefox');
  for (const s of suiteNames) { assert(firefox.has(s), `${file}: suite không có trong manifest: ${s}`); suites.add(s); }
  docs.set(id, { copy, md });
  return { id, file, surfaces, decisions, fixesDiagnosis };
}

function validateMap(map) {
  assert(Array.isArray(map?.areas), 'areas phải là mảng');
  assert.deepEqual(map.areas.map(a => a.id), ids, 'cần 12 area đúng tên và thứ tự');
  const used = new Set(), components = new Set(), covered = new Set();
  let nSurfaces = 0;
  for (const a of map.areas) {
    const { id, file, decisions } = a;
    assert.equal(file, filename(id), `${id}: đường dẫn file`);
    list(decisions, `${id}/decisions`);
    for (const tag of list(a.fixesDiagnosis, `${id}/fixesDiagnosis`)) covered.add(tag);
    const { copy, md } = docs.get(id);
    for (const [n, re] of frames) if (re.test(md)) assert(decisions.some(d => re.test(d)), `${file}: bản đồ không quyết định ${n}`);
    assert(Array.isArray(a.surfaces) && a.surfaces.length, `${id}: không có bề mặt`);
    list(a.surfaces.map(s => s.name), `${id}/surfaces`);
    for (const s of a.surfaces) {
      nSurfaces++;
      const p = `${id}/${s.name}`;
      for (const key of stateKeys) assert(nonempty(s.states?.[key]), `${p}: trạng thái ${key} rỗng`);
      for (const k of list(s.kit, p + '/kit')) assert(kit.has(k), `${p}: không có recipe ${k} trong kit`);
      for (const v of list(s.tavrix, p + '/tavrix')) { checkId(v, decisions, p); used.add(v); }
      assert(Array.isArray(s.newComponents), `${p}: thiếu newComponents`);
      for (const c of s.newComponents) {
        assert(nonempty(c.name) && !components.has(c.name), `${p}: định nghĩa component trùng/rỗng ${c.name}`);
        components.add(c.name); used.add(c.basedOn); checkId(c.basedOn, decisions, p);
        assert(Array.isArray(c.props) && c.props.length >= 3, `${c.name}: cần ít nhất 3 props`);
        list(c.props.map(o => o.name), c.name + '/props');
        assert(c.props.every(o => nonempty(o.type) && typeof o.required === 'boolean'), `${c.name}: prop thiếu kiểu/bắt buộc`);
        list(c.states, c.name + '/states'); list(c.a11y, c.name + '/a11y');
        for (const key of list(c.i18nKeys, c.name + '/i18nKeys')) assert(copy.has(key), `${file}: thiếu bản dịch ${key}`);
      }
    }
  }
  for (const d of diagnoses) assert(covered.has(d), `chẩn đoán chưa xử lý: ${d}`);
  return { used: [...used].map(k => catalog.get(k)), nSurfaces, components: [...components], covered };
}
function run(mode) {
  assert(['--print-map', '--stdin', undefined].includes(mode) && process.argv.length <= 3, 'dùng: node 02-check.mjs [--print-map|--stdin]');
  assert.equal(catalog.size, 268, 'không đúng baseline A');
  const files = readdirSync(dir).filter(f => /^02-design-.*\.md$/.test(f));
  assert.deepEqual(files.sort(), ids.map(filename).sort(), 'không đúng tập 12 file thiết kế');
  const expected = { areas: ids.map(readArea) };
  const map = mode === '--print-map' ? expected : mode === '--stdin' ? JSON.parse(text(0)) : json(resolve(dir, '02-design-map.json'));
  const { used, nSurfaces, components, covered } = validateMap(map);
  assert.deepEqual(map, expected, 'bản đồ và các bảng/định nghĩa/quyết định trong Markdown không khớp');
  if (mode === '--print-map') { process.stdout.write(JSON.stringify(map, null, 2) + '\n'); return; }
  const by = (field, value) => used.filter(r => r[field] === value).length;
  console.log(`PASS B: ${ids.length}/12 vùng, ${files.length} file thiết kế, ${nSurfaces} bề mặt, ${used.length} id TavrixUI duy nhất, ${components.length} component mới`);
  console.log(`Verdict A: dùng ${by('verdict', 'dùng')} / có thể ${by('verdict', 'có thể')} / không ${by('verdict', 'không')}; free ${by('access', 'free')} / pro ${by('access', 'pro')}; 0 id bị chặn`);
  console.log(`Chẩn đoán ${diagnoses.filter(d => covered.has(d)).length}/6; ${allCites.size} citation trong giới hạn nguồn; ${[...docs.values()].reduce((n, d) => n + d.copy.size, 0)} khoá copy vi/en; ${suites.size} suite Firefox được dẫn (không chạy)`);
  console.log(`Component mới: ${components.join(', ')}`);
}
try { run(process.argv[2]); } catch (error) { console.error('FAIL B:', error.message); process.exitCode = 1; }
