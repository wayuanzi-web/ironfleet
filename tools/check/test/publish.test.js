'use strict';
// 公開前掃描的壞樣本。全部在執行時拼出來、放暫存資料夾；鎖住場次用假的標題，不寫真的
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFileSync, spawnSync } = require('child_process');
const { BAD } = require('./_repo.js');
const { scanFolder, selfTest } = require('../publish.js');
const hidden = require('../hidden.js');
const licenses = require('../licenses.js');

const ROOT = path.join(__dirname, '..', '..', '..');
const TITLE = '某某基地：夜間大演習';
const list = hidden.load();
const real = structuredClone(list);
list.campaigns['zone.fake-1900'] = { titles: [hidden.seal(TITLE, list.salt)] };
const names = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'names.json'), 'utf8'));
names.names.push('甲乙丙', 'Jon Q Sample', { n: '丁戊', ship: true }, { n: 'Boatname', ship: true });

function scan(files, opt = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pub-'));
  try {
    for (const [f, body] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      if (typeof body.link === 'string') fs.symlinkSync(body.link, path.join(dir, f)); else fs.writeFileSync(path.join(dir, f), body);
    }
    return scanFolder(dir, { list, names, book: new Map(), ...opt }).bad;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const caught = (files, word, opt) => { const b = scan(files, opt); assert.ok(b.some((x) => x.startsWith(word)), `沒抓到「${word}」：${JSON.stringify(b)}`); return b; };
const clean = (files, opt) => assert.deepStrictEqual(scan(files, opt), []);

const crc = (b) => { const n = Buffer.alloc(4); n.writeUInt32BE(zlib.crc32(b)); return n; };
const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]); const n = Buffer.alloc(4); n.writeUInt32BE(data.length); return Buffer.concat([n, b, crc(b)]); };
const png = (...more) => Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', Buffer.from('00000001000000010802000000', 'hex')), ...more, chunk('IEND', Buffer.alloc(0))]);
const glb = (json) => { let j = Buffer.from(JSON.stringify(json)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]); const h = Buffer.alloc(20); h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(20 + j.length, 8); h.writeUInt32LE(j.length, 12); h.write('JSON', 16); return Buffer.concat([h, j]); };
const book = (...bufs) => new Map(bufs.map((b) => [licenses.sha(b), { file: 'x', by: '自己做的', license: '本專案自製', from: '自製' }]));

test('乾淨的頁面會過，登記過的素材會過', () => {
  const p = png();
  clean({ 'index.html': '<!doctype html><p>製作中', 'a/b.js': 'export const a = 1;\n', 'a/x.png': p, '.nojekyll': '', 'vendor/LICENSE-three.txt': 'MIT' }, { book: book(p) });
});
for (const [name, bad] of Object.entries(BAD)) {
  test(`${name}：網頁、程式、資料、模型裡都抓得到，而且不把內容印出來`, () => {
    for (const f of ['index.html', 'a.js', 'a.json', 'a.css']) assert.ok(!caught({ [f]: `x\n${bad}\n` }, '').join().includes(bad));
    const g = glb({ asset: { version: '2.0', copyright: `很長的一段說明文字\n${bad} 結束` } });
    assert.ok(scan({ 'm.glb': g }, { book: book(g) }).length);
  });
}
test('斜線寫成跳脫的樣子，網址與路徑一樣抓得到', () => {
  for (const name of ['對話網址', '含斜線的家目錄']) {
    assert.ok(BAD[name].includes('/'));
    for (const k of [1, 2]) caught({ 'a.json': `{"a":"${BAD[name].replaceAll('/', `${'\\'.repeat(k)}/`)}"}` }, '');
  }
});
test('工作區路徑：掛載點與 file 網址也算', () => {
  caught({ 'a.js': `// ${['', 'mnt', 'files', 'x'].join('/')}` }, '工作區路徑');
  caught({ 'a.json': JSON.stringify({ a: ['file:', '', '', 'c'].join('/') }) }, '工作區路徑');
});
test('個人資料：身分證字號的樣子、照片的拍攝位置', () => {
  caught({ 'a.json': `{"a":"${['A1', '23456789'].join('')}"}` }, '個人資料');
  const tiff = Buffer.from('4d4d002a0000000800018825000400000001000000200000', 'hex');
  const p = png(chunk('eXIf', tiff));
  caught({ 'a.png': p }, '個人資料', { book: book(p) });
  const j = Buffer.concat([Buffer.from('ffd8ffe1002a', 'hex'), Buffer.from('Exif\0\0'), tiff]);
  caught({ 'a.jpg': j }, '個人資料', { book: book(j) });
});
test('真實人名：中文、西文、檔名、跳脫寫法、圖片說明都抓得到', () => {
  caught({ 'a.json': '{"t":"指揮官甲乙丙下令"}' }, '真實人名：a.json 第 1 行');
  caught({ 'a.html': '<b>甲·乙丙</b>' }, '真實人名');
  caught({ 'a.html': '<b>甲乙</b>丙' }, '真實人名');
  caught({ 'a.js': 'const a = "\\u7532\\u4e59\\u4e19";' }, '真實人名');
  caught({ 'a.txt': 'by JON Q. SAMPLE' }, '真實人名');
  caught({ 'jon-q-sample.json': '{}' }, '真實人名：檔名');
  const p = png(chunk('zTXt', Buffer.concat([Buffer.from('Comment\0\0'), zlib.deflateSync(Buffer.from('圖裡的說明寫著 甲乙丙 三個字'))])));
  caught({ 'a.png': p }, '真實人名', { book: book(p) });
});
test('艦級與艦名和人名同字時不算；單獨出現還是算', () => {
  clean({ 'a.json': '{"a":"丁戊級驅逐艦","b":"丁戊號","c":"Boatname class","d":"boatname-1944"}' });
  caught({ 'a.json': '{"a":"丁戊說"}' }, '真實人名');
  caught({ 'a.json': '{"a":"Boatname said"}' }, '真實人名');
  clean({ 'a.json': '{"a":"unBoatnamed Samplers"}' });
});
test('沒登記授權的素材：檔案、改了副檔名、塞在程式裡、外部連結', () => {
  const p = png();
  const big = png(chunk('tEXt', Buffer.concat([Buffer.from('k\0'), Buffer.alloc(300, 65)])));
  caught({ 'a.png': p }, '沒登記授權的素材：a.png');
  caught({ 'a.txt': p }, '沒登記授權的素材');
  caught({ 'a.js': `const i = "data:image/png;base64,${p.toString('base64')}"` }, '沒登記授權的素材');
  caught({ 'a.js': `const i = "${big.toString('base64')}"` }, '沒登記授權的素材');
  caught({ 'a.svg': '<svg/>' }, '沒登記授權的素材');
  caught({ 'a.css': 'a{background:url("data:image/svg+xml,%3Csvg/%3E")}' }, '沒登記授權的素材');
  caught({ 'a.html': '<img src="https://example.org/x.jpg">' }, '沒登記授權的素材');
  caught({ 'a.js': 'loader.load("https://example.org/x.glb")' }, '沒登記授權的素材');
  clean({ 'a.json': '{"來源":"https://example.org/x.jpg"}' });
});
test('登記寫得不清楚也不過；內容改了要重新登記', () => {
  const p = png();
  const e = { file: 'a.png', by: '某館', license: 'CC BY 4.0', from: 'https://example.org' };
  const one = (x) => ({ book: new Map([[licenses.sha(p), x]]) });
  for (const bad of [{ license: '待查證' }, { license: '' }, { license: 'unknown' }, { by: undefined }, { from: ' ' }, {}]) caught({ 'a.png': p }, '沒登記授權的素材', one({ ...e, ...bad }));
  const ok = { ...e, url: 'https://creativecommons.org/licenses/by/4.0/' };
  clean({ 'a.png': p }, one(ok));
  caught({ 'a.png': Buffer.concat([p, Buffer.from([0])]) }, '沒登記授權的素材', one(ok));
});
test('鎖住場次的標題與代號：換寫法、拆標籤、跳脫、檔名都抓得到', () => {
  const K = '鎖住場次';
  for (const s of [TITLE, '某某基地 夜間大演習', '某某基地:夜間－大演習', `今天${TITLE}開始`]) caught({ 'a.html': s }, K);
  caught({ 'a.html': '<b>某某基地</b><i>夜間大</i>演習' }, K);
  caught({ 'a.html': '某某基地&nbsp;夜間大演習' }, K);
  caught({ 'a.json': JSON.stringify({ t: '某某基地\n夜間大演習' }) }, K);
  caught({ 'a.js': `x="${[...TITLE].map((c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`).join('')}"` }, K);
  caught({ 'a.json': `{"u":"${encodeURIComponent(TITLE)}"}` }, K);
  caught({ [`${TITLE.replace('：', '')}.json`]: '{}' }, K);
  caught({ 'a.json': '{"c":"zone.fake-1900"}' }, K);
  caught({ 'packs/zone/pack.json': '["fake-1900"]' }, K);
  const g = glb({ asset: { version: '2.0' }, nodes: [{ name: TITLE }] });
  caught({ 'a.glb': g }, K, { book: book(g) });
  clean({ 'a.html': '某某基地，夜間大演習', 'b.json': '["xfake-1900","fake-19001","夜間大演習"]' });
});
test('鎖住的場自己的檔可以上線，別的檔提到就擋', () => {
  const own = JSON.stringify({ id: 'fake-1900', title: TITLE });
  clean({ 'packs/zone/campaigns/fake-1900.json': own, 'packs/zone/lang/zh-TW/fake-1900.json': own, 'packs/zone/cards/fake-1900.json': own });
  caught({ 'packs/other/campaigns/fake-1900.json': own }, '鎖住場次');
  caught({ 'packs/zone/models/fake-1900.json': own }, '鎖住場次');
  caught({ 'packs/zone/campaigns/fake-1900.json': `{"a":"${BAD.個人信箱}"}` }, '個人信箱');
});
test('.ts 與 .d.ts 當文字檔看：乾淨的會過，壞的抓得到，影片改名的不過', () => {
  clean({ 'a.html': 'x', 'engine/public.d.ts': 'export interface A { n: number }\n', 'b.ts': 'export const b: number = 1;\n' });
  for (const f of ['engine/public.d.ts', 'b.ts']) {
    caught({ [f]: `/** ${TITLE} */\nexport type A = 1;\n` }, '鎖住場次');
    caught({ [f]: '// 甲乙丙\nexport type A = 1;\n' }, '真實人名');
    caught({ [f]: `// ${BAD.對話網址}\n` }, '');
    caught({ [f]: Buffer.from([0x47, 0, 0xff, 0xfe, 0x10]) }, '看不進去的檔');
  }
});
test('看不懂的一律不過：不認得的檔、壓縮檔、捷徑、空資料夾、沒有資料夾', () => {
  caught({ 'a.html': 'x', 'a.xyz': 'x' }, '不認得的檔');
  caught({ 'a.html': 'x', '.env': 'x' }, '不認得的檔');
  caught({ 'a.bin': zlib.gzipSync('x') }, '看不進去的檔');
  caught({ 'a.html': 'x', 'b.html': { link: 'a.html' } }, '看不進去的檔');
  caught({}, '資料夾是空的');
  assert.ok(scanFolder(path.join(os.tmpdir(), 'no-such-dir')).bad.length);
});
test('名單被弄壞或變少，就算頁面乾淨也不過', () => {
  const less = structuredClone(real);
  delete less.campaigns[Object.keys(less.campaigns)[0]];
  caught({ 'a.html': 'x' }, 'locked.json', { list: less });
  const empty = structuredClone(real);
  Object.values(empty.campaigns)[0].titles = [];
  caught({ 'a.html': 'x' }, 'locked.json', { list: empty });
  caught({ 'a.html': 'x' }, 'names.json', { names: { names: [] } });
});
test('自我測試：正常時全抓到', () => assert.deepStrictEqual(selfTest(), []));
test('從指令列跑：沒給資料夾會紅，乾淨的會過，髒的會紅', () => {
  const run = (...a) => spawnSync(process.execPath, [path.join(__dirname, '..', 'publish.js'), ...a], { cwd: ROOT, encoding: 'utf8' });
  assert.strictEqual(run().status, 1);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pub-'));
  fs.writeFileSync(path.join(dir, 'index.html'), 'x');
  assert.strictEqual(run(dir).status, 0);
  fs.writeFileSync(path.join(dir, 'index.html'), BAD.token);
  assert.strictEqual(run(dir).status, 1);
  fs.rmSync(dir, { recursive: true });
});
test('發佈流程真的會跑它：現在這份 repo 打包出來過得了，塞一個壞的就推不出去', () => {
  const { pack, canPublish } = require('../../build/pack.js');
  const { guard } = require('../../build/publish.js');
  assert.ok(canPublish(ROOT));
  const out = `out/publish-test-${process.pid}`;
  const { dst } = pack({ root: ROOT, out });
  try {
    guard(ROOT, dst);
    fs.writeFileSync(path.join(dst, 'x.js'), BAD.token);
    assert.throws(() => execFileSync('npm', ['run', '-s', 'check:publish', '--', dst], { cwd: ROOT, stdio: 'pipe' }));
  } finally { fs.rmSync(dst, { recursive: true, force: true }); }
});

// 同一個標題的各種跳脫寫法，乘上各種裝法，全部要抓到
const chars = [...TITLE];
const hex = (ch, n) => ch.codePointAt(0).toString(16).padStart(n, '0');
const u8 = [...Buffer.from(TITLE)];
const WAYS = {
  'JSON 的 \\u': chars.map((x) => `\\u${hex(x, 4)}`).join(''),
  '大寫十六進位的 \\u': chars.map((x) => `\\u${hex(x, 4).toUpperCase()}`).join(''),
  '疊兩層的 \\\\u': chars.map((x) => `\\\\u${hex(x, 4)}`).join(''),
  '大括號的 \\u{}': chars.map((x) => `\\u{${hex(x, 1)}}`).join(''),
  '八位的 \\U': chars.map((x) => `\\U${hex(x, 8)}`).join(''),
  '一個位元組一段的 \\x': u8.map((b) => `\\x${b.toString(16)}`).join(''),
  '八進位': u8.map((b) => `\\${b.toString(8)}`).join(''),
  'CSS 的寫法': chars.map((x) => `\\${hex(x, 1)} `).join(''),
  'HTML 十進位': chars.map((x) => `&#${x.codePointAt(0)};`).join(''),
  'HTML 十六進位，大寫、沒有分號': chars.map((x) => `&#X${hex(x, 4).toUpperCase()}`).join(''),
  'HTML 疊兩層': chars.map((x) => `&amp;#${x.codePointAt(0)};`).join(''),
  百分比: encodeURIComponent(TITLE),
  '小寫百分比': encodeURIComponent(TITLE).toLowerCase(),
  '百分比疊兩層': encodeURIComponent(encodeURIComponent(TITLE)),
  '百分比加 u': chars.map((x) => `%u${hex(x, 4)}`).join(''),
  '一半直接寫、一半跳脫': chars.map((x, i) => (i % 2 ? `\\u${hex(x, 4)}` : x)).join(''),
  '夾著看不見的字': chars.join('\u200b'),
};
const rawGlb = (text) => { let j = Buffer.from(`{"asset":{"version":"2.0"},"nodes":[{"name":"${text}"}]}`); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]); const h = Buffer.alloc(20); h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(20 + j.length, 8); h.writeUInt32LE(j.length, 12); h.write('JSON', 16); return Buffer.concat([h, j]); };
const CARRY = {
  'a.glb': rawGlb, 'a.wasm': (t) => Buffer.concat([Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]), Buffer.from(t), Buffer.from([0, 1])]),
  'a.png': (t) => png(chunk('iTXt', Buffer.concat([Buffer.from('Title\0\x01\0\0\0', 'latin1'), zlib.deflateSync(Buffer.from(t))]))),
  'b.png': (t) => png(chunk('tEXt', Buffer.concat([Buffer.from('Title\0'), Buffer.from(t)]))),
  'a.gltf': (t) => `{"asset":{"version":"2.0"},"nodes":[{"name":"${t}"}]}`, 'a.js': (t) => `x("${t}")`, 'a.css': (t) => `a::before{content:"${t}"}`,
};
for (const [way, t] of Object.entries(WAYS)) {
  test(`鎖住場次的標題，${way}：每一種檔都抓得到`, () => {
    for (const [f, make] of Object.entries(CARRY)) {
      const body = make(t);
      const bad = scan({ [f]: body }, { book: book(Buffer.from(body)) });
      assert.deepStrictEqual(bad.map((x) => x.split('：')[0]), ['鎖住場次的標題或代號'], `${f}：${JSON.stringify(bad)}`);
    }
  });
}
test('審核第 1 輪的例子：Python 匯出的 .glb 把人名寫成 \\u，也抓得到', () => {
  const g = rawGlb([...'甲乙丙'].map((x) => `\\u${hex(x, 4)}`).join(''));
  caught({ 'a.glb': g }, '真實人名', { book: book(g) });
});
test('兩個位元組一個字的文字，高低位元組反過來也抓得到', () => {
  const le = Buffer.from(`xx${TITLE}`, 'utf16le');
  for (const b of [le, Buffer.from(le).swap16(), Buffer.concat([Buffer.from([1]), le]), Buffer.concat([Buffer.from([1]), Buffer.from(le).swap16()])]) {
    const f = Buffer.concat([Buffer.from('ID3\0'), b]);
    caught({ 'a.mp3': f }, '鎖住場次的標題', { book: book(f) });
  }
});
test('代號把橫線寫成底線、沒寫是什麼的 base64、影片的拍攝位置、沒引號的外部素材、不是 UTF-8 的文字檔', () => {
  caught({ 'a.js': 'x_fake_1900.y; z(fake_1900)' }, '鎖住場次的標題');
  caught({ 'a.js': `x("${Buffer.from(TITLE).toString('base64')}")` }, '鎖住場次的標題');
  const v = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(12), Buffer.from([0xa9, 0x78, 0x79, 0x7a]), Buffer.from('+25.0+121.0/')]);
  caught({ 'a.mp4': v }, '個人資料', { book: book(v) });
  caught({ 'a.html': '<img src=https://example.org/a.png>' }, '沒登記授權的素材');
  caught({ 'a.html': '<img src="//example.org/a.png">' }, '沒登記授權的素材');
  caught({ 'a.txt': Buffer.from([0x41, 0xa4, 0xa4, 0x41]) }, '看不進去的檔');
});
test('還原跳脫寫法不會把一般程式弄成誤抓', () => {
  clean({ 'a.js': 'const re = /\\d+\\.\\w{2,}/; const p = "100%"; const c = a && b; const u = "\\u00a9 2026"; f("https://example.org/x?a=1&b=2")', 'a.css': 'a::before{content:"\\201C"}' });
});

// 場景出處檔：只有來源網址那一格可以有人名
const REFS_AT = 'packs/zone/models/scene/bay-1900/refs.json';
const refsOf = (o) => JSON.stringify({ schema: 1, id: 'bay-1900', sources: { a: { title: '報告', url: 'https://example.org/Jon_Q_Sample/Report.html', ...o.source } }, images: [{ title: '圖', url: 'https://example.org/jon-q-sample/1.html', ...o.image }], ...o.top });
test('refs.json 的來源網址可以含人名', () => clean({ [REFS_AT]: refsOf({}) }));
test('refs.json 的其他欄位、網址欄位裡不是網址的字、別的檔，人名照樣擋', () => {
  const url = 'https://example.org/Jon_Q_Sample/Report.html';
  for (const o of [{ source: { title: 'Jon Q Sample 的報告' } }, { source: { note: url } }, { source: { data: url } }, { image: { by: 'Jon Q Sample' } }, { top: { name: 'Jon Q Sample' } }, { top: { url } }, { top: { decide: [{ url }] } },
    { source: { url: 'Jon Q Sample' } }, { source: { url: 'https://example.org/ Jon Q Sample' } }, { source: { url: 'https://example.org/甲乙丙' } }]) caught({ [REFS_AT]: refsOf(o) }, '真實人名');
  for (const f of ['refs.json', 'hub/refs.json', 'packs/zone/models/scene/bay-1900/spec.json', 'packs/zone/models/scene/bay-1900/my-refs.json', 'a.html']) caught({ [f]: refsOf({}) }, '真實人名');
  caught({ [REFS_AT]: `${refsOf({})}壞掉` }, '真實人名');
});
test('refs.json 的來源網址只放行人名：鎖住的標題、代號、對話網址照樣擋', () => {
  caught({ [REFS_AT]: refsOf({ source: { url: 'https://example.org/fake-1900.html' } }) }, '鎖住場次的標題');
  caught({ [REFS_AT]: refsOf({ source: { url: `https://example.org/${encodeURIComponent(TITLE)}` } }) }, '鎖住場次的標題');
  caught({ [REFS_AT]: refsOf({ source: { url: BAD.對話網址 } }) }, '對話網址');
});
test('場景代號的尾段和鎖住場次的代號相同：資料夾名、內容都擋，不開例外', () => {
  const bad = caught({ 'packs/zone/models/scene/bay-fake-1900/refs.json': '{"id":"bay-fake-1900"}' }, '鎖住場次的標題');
  assert.strictEqual(bad.length, 3, JSON.stringify(bad));
});
test('審核第 2 輪：沒寫是什麼的 base64，文字檔和二進位檔都抓得到，包兩層也抓得到', () => {
  const b64 = Buffer.from(`前面${TITLE}後面`).toString('base64');
  for (const t of [b64, Buffer.from(b64).toString('base64')]) for (const [f, make] of Object.entries(CARRY)) {
    const body = make(t);
    caught({ [f]: body }, '鎖住場次的標題', { book: book(Buffer.from(body)) });
  }
});
test('標題中間夾著有字的 HTML 註解、\\x{} 的寫法', () => {
  caught({ 'a.html': `<b>${TITLE.slice(0, 3)}<!-- 某些字 -->${TITLE.slice(3)}</b>` }, '鎖住場次的標題');
  caught({ 'a.js': chars.map((x) => `\\x{${hex(x, 1)}}`).join('') }, '鎖住場次的標題');
});
test('大檔分段看，標題剛好跨在分段的地方也抓得到', () => {
  for (const at of [(1 << 20) - 4, (1 << 20) + 4090, (1 << 21) - 1]) assert.ok(hidden.findTitles('a'.repeat(at) + TITLE, list).has('zone.fake-1900'), String(at));
});
test('.ts 沒存成 UTF-8：訊息看得懂', () => caught({ 'a.ts': Buffer.from('\ufeffexport {};', 'utf16le') }, '看不進去的檔：a.ts（不是文字檔，或沒存成 UTF-8'));
test('模型管線產生的 out/licenses.json 也算登記；repo 裡別處的 out/ 不算', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lic-'));
  try {
    const put = (f, k) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), JSON.stringify({ files: { [k]: { file: 'x', by: '自己做的', license: '本專案自製', from: '自製' } } })); };
    put('packs/licenses.json', 'a'); put('out/licenses.json', 'b'); put('packs/out/licenses.json', 'c'); put('out/sub/licenses.json', 'd');
    assert.deepStrictEqual([...licenses.register(dir).keys()], ['a', 'b']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
