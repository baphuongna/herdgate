// Cổng tĩnh B. Mặc định chỉ ĐỌC bản đồ đã lưu, 12 thiết kế, A và nguồn trích dẫn.
// --print-map: in JSON từ các bảng Markdown ra stdout (không ghi file).
// --stdin: kiểm một bản đồ trên stdin, không ghi working tree.
// --self-test: chạy 10 bản đồ sai qua chính đường --stdin, đòi đúng lỗi và exit 1.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
const stateKeys = ['loading', 'empty', 'error', 'offline', 'readAct', 'expiry'];
const layers = {
  layout: 'Bố cục', navigation: 'Điều hướng', data: 'Hiển thị', input: 'Nhập liệu', feedback: 'Phản hồi', confirmation: 'Xác nhận',
};
const regions = {
  shell: [3, 'Shell|phone'], connect: [2, 'Kết nối'], find: [3, 'Tìm'], read: [2, 'Đọc'], act: [3, 'Hành động'],
  create: [2, 'Tạo'], delegate: [3, 'Giao'], evidence: [3, 'bằng chứng'], review: [3, 'Duyệt'],
  release: [2, 'Phát hành'], operate: [3, 'Vận hành'], learn: [3, 'Học'],
};
const basics = new Set('button icon-button tooltip kbd separator skeleton spinner empty-state card badge dialog popover dropdown-menu context-menu switch checkbox avatar'.split(' ').map(id => 'components/' + id));
const choices = ['dùng', 'điều chỉnh', 'không'];
const eligible = row => ['dùng', 'có thể'].includes(row.verdict);
const titles = ['Mục tiêu và việc của người vận hành', 'Hôm nay', 'Màn và bề mặt đích', 'Bảng trạng thái', 'Component viết mới', 'Copy vi/en', 'Phone 390 px', 'Hiệu năng', 'Quyết định cần chủ repo chốt', 'Cổng nghiệm thu UI'];
const vendor = 'herdview/vendor/tavrix/code/';
const sectionId = /^(?:components|blocks|screens|motion|illustrations)\/[a-z0-9-]+$/;
const denied = new Set(['rỗng', 'gãy', 'gãy inspector']);
const catalog = new Map(json(resolve(dir, '01-catalog-audit.json')).map(item => [`${item.section}/${item.id}`, item]));
const shortIds = new Map([...catalog].map(([id, row]) => [row.id, id]));
// Toàn bộ trường fit, không chỉ nhãn đầu; so từ/cụm độc lập để không ăn tiền tố từ khác.
// Do đó cả vài lần nhắc ở phần diễn giải được xét bảo thủ. Ứng viên bổ sung của brief vẫn ở sổ nhưng không tăng mẫu số.
function requiredCandidates(area) {
  const tag = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${regions[area][1]})(?![\\p{L}\\p{M}\\p{N}])`, 'iu');
  return new Set([...catalog].filter(([id, r]) => basics.has(id) || (eligible(r) && r.fit.some(f => tag.test(f.normalize('NFC'))))).map(([id]) => id));
}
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
    // Một quyết định *loại* ID không cấp ngoại lệ. Cờ rỗng/gãy vẫn bị chặn ở trên.
    const prefix = `Ngoại lệ dùng \`${id}\``;
    assert(decisions.some(d => d.includes(prefix) && /^(?: vì |: lý do: )\S.{5,}/iu.test(d.split(prefix)[1])), `${where}: ${id} verdict không, thiếu quyết định ngoại lệ có lý do`);
  } else assert(eligible(row), `${where}: verdict lạ cho ${id}`);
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
  const baseEvidence = body.split('\n').filter(s => s.startsWith('- Gốc: ')).map(line => {
    const m = /^- Gốc: `([^`]+)` — (.+)$/.exec(line);
    assert(m && catalog.has(m[1]), `${where}/${name}: gốc không có trong A: ${line}`);
    const [, id, adaptation] = m;
    const files = new Set(catalog.get(id).files.map(x => x.path));
    const evidence = codes(adaptation).filter(c => files.has(c.split(':')[0]) && /:\d/.test(c));
    assert(evidence.length && /(?:không|chỉ)/iu.test(adaptation), `${where}/${name}: thiếu citation hoặc lý do không dùng nguyên ${id}`);
    citations(adaptation, `${where}/${name}`);
    return { id, citations: evidence, adaptation };
  });
  const basedOn = list(baseEvidence.map(b => b.id), `${where}/${name}/basedOn`);
  assert(nonempty(f('Cỡ và test')), `${where}/${name}: thiếu ước tính/test`);
  return { name, basedOn, baseEvidence, props, states: f('Trạng thái').split(';').map(s => s.trim()), a11y: f('A11y').split(';').map(s => s.trim()), i18nKeys: codes(f('i18n')) };
}
function readLayers(body, where) {
  return Object.fromEntries(Object.entries(layers).map(([key, label]) => {
    const value = field(body, label, where);
    return [key, value.startsWith('không cần: ') ? value : list(codes(value), `${where}/${label}`)];
  }));
}
function parseReview(section, names, file) {
  const rows = table(section, ['ID Tavrix', 'Quyết định', 'Màn', 'Lý do của vùng', 'Cách dùng / thay thế'], file + '/catalogReview');
  return [...rows].map(([short, [decision, n, reason, action]]) => {
    const id = shortIds.get(short) ?? short;
    const row = catalog.get(id);
    assert(row && /^[1-9]\d*$/.test(n) && names[Number(n) - 1], `${file}: ID hoặc màn không hợp lệ: ${short}/${n}`);
    const source = /\((herdview\/vendor\/tavrix\/code\/[^:()]+:\d+(?:[–-]\d+)?)\)$/.exec(row.detail)?.[1];
    // Giữ nguyên vị trí chi tiết code đã nghiệm thu ở A; không tự tạo bằng chứng từ description.
    if (source) {
      assert(row.files.some(f => f.path === source.split(':')[0]), `${file}/${id}: chi tiết A không trỏ vào nguồn của ID`);
      citations('`' + source + '`', file);
    }
    const adaptation = source ? `${action} [A: ${source}]` : action;
    return { id, verdictA: row.verdict, decision, surface: names[Number(n) - 1], reason, adaptation };
  });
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
  const reviewSection = chunks.pop();
  assert.equal(reviewSection?.title, 'Rà catalog', `${file}: thiếu bảng Rà catalog ở cuối mục 3`);
  assert(chunks.length >= regions[id][0], `${file}: thiếu bề mặt tối thiểu (${regions[id][0]})`);
  const names = chunks.map((b, i) => {
    const prefix = `3.${i + 1} `;
    assert(b.title.startsWith(prefix), `${file}: thứ tự bề mặt ${b.title}`);
    return b.title.slice(prefix.length);
  });
  const rows = table(stateTable, ['Trạng thái', ...names], file + '/states');
  const catalogReview = parseReview(reviewSection.body, names, file);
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
    const recipe = codes(f('Kit'));
    const sourceRefs = codes(f('Nguồn'));
    assert([...citations(sourceRefs.map(c => '`' + c + '`').join(' '), file)].some(p => /^(herdview|plugin|src)\//.test(p) && !p.startsWith(vendor)), `${file}/${name}: thiếu nguồn dữ liệu/biên hiện tại`);
    const ownDefinitions = definitions.filter(d => newComponents.some(c => c.name === d.title));
    const here = citations([body, ...ownDefinitions.map(d => d.body)].join('\n'), file);
    for (const ref of new Set([...tavrix, ...newComponents.flatMap(c => c.basedOn)])) {
      const row = checkId(ref, decisions, file + '/' + name);
      const review = catalogReview.find(r => r.id === ref && r.decision !== 'không');
      assert(row.files.some(f => here.has(f.path) || review?.adaptation.includes(`[A: ${f.path}:`)), `${file}/${name}: thiếu file:dòng của ${ref}`);
    }
    return { name, tavrix, kit: recipe, newComponents, layers: readLayers(body, `${file}/${name}`), sourceRefs, states: Object.fromEntries(stateKeys.map(k => [k, rows.get(k)[i]])) };
  });
  const used = new Set(surfaces.flatMap(s => [...s.tavrix, ...s.newComponents.flatMap(c => c.basedOn)]));
  for (const ref of codes(md).filter(t => sectionId.test(t))) assert(used.has(ref) || catalogReview.some(r => r.id === ref) || decisions.some(d => codes(d).includes(ref)), `${file}: ID ngoài phần rà/thiết kế/quyết định: ${ref}`);
  for (const key of codes(md).filter(t => /^ux\.[\w.]+$/.test(t))) assert(copy.has(key), `${file}: khoá mới ngoài bảng copy: ${key}`);
  for (const path of refs) if (path.startsWith(vendor)) {
    const ref = path.slice(vendor.length).split('/').slice(0, 2).join('/');
    assert(used.has(ref) || catalogReview.some(r => r.id === ref) || decisions.some(d => codes(d).includes(ref)), `${file}: nguồn vendor chưa khai báo ${path}`);
  }
  assert(comps.every(c => surfaces.some(s => s.newComponents.includes(c))), `${file}: có định nghĩa component không đặt trên bề mặt`);
  assert(phone.includes('44×44') && perf.includes('prefers-reduced-motion') && perf.includes('socket/poll'), `${file}: thiếu hợp đồng touch/motion/transport`);
  assert(gate.includes('herdview/test/ui/manifest.json') && /frame-diff/i.test(gate) && /accessibility/.test(gate), `${file}: thiếu cổng Firefox/frame/a11y`);
  const suiteNames = codes(gate.split('trong `herdview/test/ui/manifest.json`')[0]);
  list(suiteNames, file + '/Firefox');
  for (const s of suiteNames) { assert(firefox.has(s), `${file}: suite không có trong manifest: ${s}`); suites.add(s); }
  docs.set(id, { copy, md });
  return { id, file, surfaces, catalogReview, decisions, fixesDiagnosis };
}

function validateLayers(s, declared, where) {
  assert.deepEqual(Object.keys(s.layers ?? {}).sort(), Object.keys(layers).sort(), `${where}: cần đúng sáu lớp`);
  const referenced = new Set();
  for (const [key, refs] of Object.entries(s.layers)) {
    if (typeof refs === 'string') {
      assert(['input', 'confirmation'].includes(key) && /^không cần: .{12,}$/u.test(refs), `${where}/${key}: lớp thiếu tham chiếu hoặc lý do`);
      continue;
    }
    for (const ref of list(refs, `${where}/${key}`)) {
      assert(declared.has(ref), `${where}/${key}: chưa khai báo ${ref} ở bề mặt`);
      referenced.add(ref);
    }
  }
  for (const ref of declared) assert(referenced.has(ref), `${where}: ${ref} không có vai trò ở sáu lớp`);
}
function validateReview(area, perSurface) {
  const { id, catalogReview: review, decisions } = area;
  const required = requiredCandidates(id);
  assert(Array.isArray(review), `${id}: thiếu catalogReview`);
  unique(review.map(r => r.id), `${id}/catalogReview`);
  const byId = new Map(review.map(r => [r.id, r]));
  for (const ref of required) assert(byId.has(ref), `${id}: ứng viên chưa xét ${ref}`);
  const reasons = new Set();
  const stats = { candidates: required.size, reviewed: 0, dùng: 0, 'điều chỉnh': 0, không: 0, extra: review.length - required.size };
  for (const r of review) {
    const row = catalog.get(r.id);
    const where = `${id}/catalogReview/${r.id}`;
    assert(row && row.verdict === r.verdictA, `${where}: verdict A không khớp`);
    assert(choices.includes(r.decision), `${where}: quyết định không hợp lệ`);
    assert(nonempty(r.reason) && r.reason.trim().length >= 16 && !reasons.has(r.reason.trim()), `${where}: thiếu lý do riêng của vùng`);
    reasons.add(r.reason.trim());
    assert(nonempty(r.adaptation) && nonempty(r.adaptation.split(' [A: ')[0]), `${where}: thiếu cách dùng hoặc thay thế`);
    assert(perSurface.has(r.surface), `${where}: bề mặt không tồn tại`);
    if (r.decision === 'không') {
      assert(![...perSurface.values()].some(set => set.has(r.id)), `${where}: đã loại nhưng xuất hiện trong thiết kế`);
      if (!eligible(row)) assert(decisions.some(d => codes(d).includes(r.id)), `${where}: ngoài verdict A, chỉ đề cập qua quyết định`);
    } else {
      checkId(r.id, decisions, where);
      assert(perSurface.get(r.surface).has(r.id), `${where}: đã chọn nhưng không gắn vào bề mặt ${r.surface}`);
      if (r.decision === 'điều chỉnh') {
        const ref = /^(D\d+):\s+\S.{12,}/u.exec(r.adaptation)?.[1];
        assert(ref && decisions.some(d => d.startsWith(ref + ':') && /cần core/iu.test(d)), `${where}: điều chỉnh thiếu contract và quyết định cần core`);
      }
    }
    if (required.has(r.id)) { stats.reviewed++; stats[r.decision]++; }
  }
  for (const [surface, set] of perSurface) for (const ref of set) {
    assert(byId.has(ref) && byId.get(ref).decision !== 'không', `${id}/${surface}: ${ref} chưa được chọn trong catalogReview`);
  }
  return stats;
}
function validateMap(map) {
  assert(Array.isArray(map?.areas), 'areas phải là mảng');
  assert.deepEqual(map.areas.map(a => a.id), ids, 'cần 12 area đúng tên và thứ tự');
  const used = new Set(), available = new Set(), components = new Set(), covered = new Set(), coverage = new Map();
  let nSurfaces = 0;
  for (const a of map.areas) {
    const { id, file, decisions } = a;
    assert.equal(file, filename(id), `${id}: đường dẫn file`);
    list(decisions, `${id}/decisions`);
    for (const tag of list(a.fixesDiagnosis, `${id}/fixesDiagnosis`)) covered.add(tag);
    const { copy, md } = docs.get(id);
    for (const [n, re] of frames) if (re.test(md)) assert(decisions.some(d => re.test(d)), `${file}: bản đồ không quyết định ${n}`);
    assert(Array.isArray(a.surfaces) && a.surfaces.length >= regions[id][0], `${id}: thiếu bề mặt tối thiểu (${regions[id][0]})`);
    list(a.surfaces.map(s => s.name), `${id}/surfaces`);
    const perSurface = new Map();
    for (const s of a.surfaces) {
      nSurfaces++;
      const p = `${id}/${s.name}`;
      for (const key of stateKeys) assert(nonempty(s.states?.[key]), `${p}: trạng thái ${key} rỗng`);
      for (const k of list(s.kit, p + '/kit')) assert(kit.has(k), `${p}: không có recipe ${k} trong kit`);
      const selected = new Set(list(s.tavrix, p + '/tavrix'));
      for (const v of selected) checkId(v, decisions, p);
      const declared = new Set([...selected, ...s.kit]);
      assert(Array.isArray(s.newComponents), `${p}: thiếu newComponents`);
      for (const c of s.newComponents) {
        assert(nonempty(c.name) && !components.has(c.name), `${p}: định nghĩa component trùng/rỗng ${c.name}`);
        components.add(c.name); declared.add(c.name);
        const bases = list(c.basedOn, `${c.name}/basedOn`);
        assert.deepEqual(c.baseEvidence?.map(e => e.id), bases, `${c.name}: thiếu căn cứ cho basedOn`);
        for (const e of c.baseEvidence) {
          const row = checkId(e.id, decisions, p);
          selected.add(e.id); declared.add(e.id);
          const ev = list(e.citations, `${c.name}/${e.id}/citations`);
          const paths = citations(ev.map(c => '`' + c + '`').join(' '), c.name);
          assert(paths.size && ev.every(c => paths.has(c.split(':')[0]) && row.files.some(f => f.path === c.split(':')[0])), `${c.name}: citation không thuộc ${e.id}`);
          assert(nonempty(e.adaptation), `${c.name}: thiếu phần mượn và giới hạn`);
        }
        assert(Array.isArray(c.props) && c.props.length >= 3, `${c.name}: cần ít nhất 3 props`);
        list(c.props.map(o => o.name), c.name + '/props');
        assert(c.props.every(o => nonempty(o.type) && typeof o.required === 'boolean'), `${c.name}: prop thiếu kiểu/bắt buộc`);
        list(c.states, c.name + '/states'); list(c.a11y, c.name + '/a11y');
        for (const key of list(c.i18nKeys, c.name + '/i18nKeys')) assert(copy.has(key), `${file}: thiếu bản dịch ${key}`);
      }
      validateLayers(s, declared, p);
      for (const ref of selected) used.add(ref);
      perSurface.set(s.name, selected);
    }
    coverage.set(id, validateReview(a, perSurface));
    for (const r of a.catalogReview) if (r.decision === 'dùng') available.add(r.id);
    const pro = new Set([...perSurface.values()].flatMap(set => [...set]).filter(ref => catalog.get(ref).access === 'pro'));
    for (const ref of pro) assert(decisions.some(d => d.startsWith('D07:') && codes(d).includes(ref)), `${id}: thiếu D07 cho pro ${ref}`);
  }
  for (const d of diagnoses) assert(covered.has(d), `chẩn đoán chưa xử lý: ${d}`);
  const reviewed = new Set(map.areas.flatMap(a => a.catalogReview.map(r => r.id)));
  const positiveIds = [...catalog].filter(([, row]) => eligible(row)).map(([key]) => key);
  const unreviewed = positiveIds.filter(ref => !reviewed.has(ref));
  assert(!unreviewed.length, `chưa xét ID verdict A tích cực: ${unreviewed.join(', ')}`);
  const positiveReviewed = positiveIds.length - unreviewed.length;
  return { used: [...used].map(k => catalog.get(k)), available: [...available].map(k => catalog.get(k)), coverage, nSurfaces, components: [...components], covered, positiveReviewed, positiveTotal: positiveIds.length };
}
function selfTest(good) {
  const area = (map, id) => map.areas.find(a => a.id === id);
  const shell = map => area(map, 'shell').surfaces[0];
  const cases = [
    ['thiếu ứng viên nền', m => { area(m, 'connect').catalogReview = area(m, 'connect').catalogReview.filter(r => r.id !== 'components/kbd'); }, /chưa xét components\/kbd/],
    ['verdict A bị đổi', m => { area(m, 'find').catalogReview.find(r => r.id === 'components/tree-view').verdictA = 'có thể'; }, /verdict A không khớp/],
    ['loại ứng viên dùng không lý do', m => { area(m, 'create').catalogReview.find(r => r.id === 'components/kbd').reason = ''; }, /thiếu lý do riêng/],
    ['dùng ở màn không có ID', m => { const a = area(m, 'learn'); a.catalogReview.find(r => r.id === 'components/comment-thread').surface = a.surfaces[0].name; }, /không gắn vào bề mặt/],
    ['điều chỉnh thiếu contract', m => { area(m, 'delegate').catalogReview.find(r => r.id === 'components/agent-sequence').adaptation = 'Chỉ nối UI vào một nguồn chưa định danh.'; }, /thiếu contract và quyết định cần core/],
    ['thiếu lớp', m => { delete shell(m).layers.confirmation; }, /đúng sáu lớp/],
    ['ít hơn số màn tối thiểu', m => { area(m, 'evidence').surfaces.pop(); }, /thiếu bề mặt tối thiểu/],
    ['quyết định loại không cấp ngoại lệ dùng', m => { area(m, 'act').surfaces[0].tavrix.push('components/autonomy-dial'); }, /verdict không, thiếu quyết định ngoại lệ/],
    ['dùng mục gãy inspector', m => { shell(m).tavrix.push('illustrations/model-menu'); }, /không được dùng.*gãy inspector/],
    ['citation của gốc ngoài file', m => { const c = shell(m).newComponents[0]; c.baseEvidence[0].citations[0] = `${vendor}components/breadcrumb/index.tsx:999999`; }, /ngoài giới hạn/],
  ];
  for (const [label, mutate, why] of cases) {
    const broken = structuredClone(good);
    mutate(broken);
    const result = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--stdin'], {
      input: JSON.stringify(broken), encoding: 'utf8', timeout: 10_000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1, `${label}: exit ${result.status}; ${result.stderr}`);
    assert.match(result.stderr, why, label);
  }
  console.log(`PASS self-test: ${cases.length}/${cases.length} bản đồ sai bị từ chối đúng lý do qua stdin.`);
}
function run(mode) {
  assert(['--print-map', '--stdin', '--self-test', undefined].includes(mode) && process.argv.length <= 3, 'dùng: node 02-check.mjs [--print-map|--stdin|--self-test]');
  assert.equal(catalog.size, 268, 'không đúng baseline A');
  assert.equal(shortIds.size, catalog.size, 'có ID ngắn trùng; cập nhật bảng rà');
  for (const ref of basics) assert(catalog.has(ref), `thiếu mục nền ${ref}`);
  const files = readdirSync(dir).filter(f => /^02-design-.*\.md$/.test(f));
  assert.deepEqual(files.sort(), ids.map(filename).sort(), 'không đúng tập 12 file thiết kế');
  const expected = { areas: ids.map(readArea) };
  const map = mode === '--print-map' ? expected : mode === '--stdin' ? JSON.parse(text(0)) : json(resolve(dir, '02-design-map.json'));
  const { used, available, coverage, nSurfaces, components, covered, positiveReviewed, positiveTotal } = validateMap(map);
  assert.deepEqual(map, expected, 'bản đồ và các bảng/định nghĩa/quyết định trong Markdown không khớp');
  if (mode === '--print-map') { process.stdout.write(JSON.stringify(map, null, 2) + '\n'); return; }
  if (mode === '--self-test') { selfTest(map); return; }
  const tally = (rows, field, values) => values.map(v => `${v} ${rows.filter(r => r[field] === v).length}`).join(' / ');
  const verdicts = ['dùng', 'có thể', 'không'];
  const sections = ['components', 'blocks', 'screens', 'illustrations', 'motion'];
  console.log(`PASS B2: ${ids.length}/12 vùng, ${files.length} file thiết kế, ${nSurfaces} bề mặt × 6 lớp, ${components.length} component mới`);
  console.log('Vùng | Ứng viên | Đã xét | Dùng | Điều chỉnh | Không | Xét thêm');
  for (const [id, s] of coverage) console.log(`${id} | ${[s.candidates, s.reviewed, ...choices.map(v => s[v]), s.extra].join(' | ')}`);
  const normalized = [...coverage.values()];
  console.log(`Tổng lượt ứng viên: ${normalized.reduce((n, s) => n + s.reviewed, 0)}/${normalized.reduce((n, s) => n + s.candidates, 0)}; ${normalized.reduce((n, s) => n + s.extra, 0)} lượt xét thêm`);
  console.log(`ID verdict A tích cực đã xét: ${positiveReviewed}/${positiveTotal}`);
  console.log(`ID dùng duy nhất: ${available.length} có dữ liệu/chức năng hiện có; ${used.length} tính cả ${used.length - available.length} chỉ dùng sau điều chỉnh cần core (v1: 17)`);
  console.log(`Verdict A: dùng trực tiếp [${tally(available, 'verdict', verdicts)}]; tính cả cần core [${tally(used, 'verdict', verdicts)}]`);
  console.log(`Section: dùng trực tiếp [${tally(available, 'section', sections)}]; tính cả cần core [${tally(used, 'section', sections)}]`);
  console.log(`Access (kể cả cần core): ${tally(used, 'access', ['free', 'pro'])}; 0 ID rỗng/gãy trong thiết kế`);
  console.log(`Chẩn đoán ${diagnoses.filter(d => covered.has(d)).length}/6; ${allCites.size} citation trong giới hạn nguồn; ${[...docs.values()].reduce((n, d) => n + d.copy.size, 0)} khoá copy vi/en; ${suites.size} suite Firefox được dẫn (không chạy)`);
  console.log(`Component mới: ${components.join(', ')}`);
}
try { run(process.argv[2]); } catch (error) { console.error('FAIL B:', error.message); process.exitCode = 1; }
