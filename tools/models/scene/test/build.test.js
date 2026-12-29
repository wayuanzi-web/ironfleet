'use strict';
// 高度、地面、擺放：假島的坡度、水深、種類；同一份來源重做逐位元相同；做錯的來源擋得下來
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');
const { need, island } = require('./_island.js');
const B = require('../lib/build.js');
const G = require('../lib/grid.js');
const png = require('../lib/png.js');
const dem = require('../lib/dem.js');
const format = require('../lib/format.js');
const { distance } = G;

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}：${a.toFixed(3)}，應該是 ${b} ± ${tol}`);
const { b, s } = island();

test('假島：高度與水深（容許 0.1 公尺，丘頂 0.3）', () => {
  for (const [e, n, want, what] of [[194, 0, 0.6, '沙灘中間'], [0, -194, 0.6, '南邊沙灘'], [0, -100, 3, '島內平地'], [230, 0, -0.9, '礁盤'], [0, 380, -20, '外海'], [330, 0, -20, '礁外']]) near(b.h(e, n), want, 0.1, what);
  near(b.h(-80, 0), 28, 0.3, '丘頂'); near(b.h(1000, 1000), -20, 0.05, '外圈');
});
test('假島：坡度（容許 1 度）', () => {
  const slope = (e, n) => (Math.atan(Math.hypot(b.h(e + 2, n) - b.h(e - 2, n), b.h(e, n + 2) - b.h(e, n - 2)) / 4) * 180) / Math.PI;
  near(slope(194, 0), (Math.atan(0.1) * 180) / Math.PI, 1, '沙灘 1 比 10'); near(slope(90, -60), (Math.atan(0.1) * 180) / Math.PI, 1, '斜路 1 比 10'); near(slope(20, 110), 0, 0.2, '跑道');
});
test('假島：地面種類照高度、坡度、離岸距離分，畫上去的蓋過自動的', () => {
  const k = (e, n) => b.ground.kindAt(e, n).ground;
  assert.deepStrictEqual([k(0, 380), k(230, 0), k(192, 0), k(0, -100), k(20, 110)], ['seabed', 'reef', 'coral-sand', 'grass', 'concrete']);
  const steep = b.ground.kindAt(-80, 32); assert.ok(['soil', 'rock'].includes(steep.ground), `丘的陡面是 ${steep.ground}`);
});
test('擺放：植被不在水裡、不在建物與跑道上，離火點夠遠；地面標籤照範圍', () => {
  assert.ok(b.plants.length > 100, `只有 ${b.plants.length} 棵`);
  for (const p of b.plants) { assert.ok(b.h(...p.at) > 0, `${p.id} 在水裡`); assert.ok(G.toLine(...p.at, [[-60, 110], [90, 110]]).d > 20, `${p.id} 在跑道上`); assert.ok(Math.hypot(p.at[0] - 0, p.at[1] - 40) > 4, `${p.id} 擋到火點`); assert.ok(Math.max(Math.abs(p.at[0] - 60) - 4, Math.abs(p.at[1] - 20) - 7) > 0, `${p.id} 在房子裡`); }
  assert.strictEqual(b.terrain.props[0].tag, 'military');
});
test('同一份來源重做，逐位元相同；換一個程序、換一個時區語系也一樣', () => {
  const again = island(); for (const [f, v] of Object.entries(b.files)) assert.ok(again.b.files[f].equals(v), f);
  const code = `const {island}=require(${JSON.stringify(path.join(__dirname, '_island.js'))});const c=require('crypto');const h=c.createHash('sha256');for(const v of Object.values(island().b.files))h.update(v);console.log(h.digest('hex'))`;
  const run = (env) => spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', env: { ...process.env, ...env } }).stdout;
  const [x, y] = [run({ TZ: 'UTC', LANG: 'C' }), run({ TZ: 'Asia/Tokyo', LANG: 'tr_TR.UTF-8' })]; assert.match(x, /^[0-9a-f]{64}/); assert.strictEqual(x, y);
});
test('改了來源，產物的指紋跟著變', () => assert.notStrictEqual(island((n) => { n.hills[0].topM = 29; }).b.terrain.from, b.terrain.from));
test('細的一塊和粗的一塊，交界差不到 1 公尺', () => {
  assert.ok(b.gap.d <= 1, `差 ${b.gap.d}`);
  const p = { ...s.params, combat: [{ id: 'half', poly: [[-100, -100], [100, -100], [100, 100], [-100, 100]] }] };
  const two = B.build({ ...s, params: p }); assert.strictEqual(two.terrain.height.length, 2); assert.ok(two.gap.d <= 1, `兩塊：差 ${two.gap.d.toFixed(2)}`);
});
test('ground.png 是一般看圖程式讀得懂的 PNG，第一列在北邊', () => {
  const r = png.read(b.files['ground.png']); assert.strictEqual(r.nx ?? r.width, 400); const buf = b.files['ground.png'];
  let idat = []; for (let o = 8; o < buf.length;) { const n = buf.readUInt32BE(o); if (buf.toString('latin1', o + 4, o + 8) === 'IDAT') idat.push(buf.subarray(o + 8, o + 8 + n)); o += 12 + n; }
  assert.strictEqual(zlib.inflateSync(Buffer.concat(idat)).length, 401 * 400, '用系統的 zlib 也解得開');
});
test('離岸距離和一格一格硬算的一樣', () => {
  const nx = 23; const ny = 17; const rnd = G.random(7); const yes = Uint8Array.from({ length: nx * ny }, () => (rnd() < 0.08 ? 1 : 0)); const d = distance(yes, nx, ny, 3);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let m = Infinity; for (let q = 0; q < ny; q++) for (let p = 0; p < nx; p++) if (yes[q * nx + p]) m = Math.min(m, Math.hypot(p - i, q - j) * 3); near(d[j * nx + i], m, 1e-6, `${i},${j}`); }
});
test('高度檔存進去讀出來，差不到半格', () => {
  const g = G.make([0, 0], 10, 3, 2); g.v.set([0, 1.234, -5.67, 100.01, 1500, -1500]); const buf = dem.pack(g); const back = dem.unpack(buf, { at: [0, 0], stepM: 10, nx: 3, ny: 2 });
  g.v.forEach((v, i) => near(back.v[i], v, 0.0501, `第 ${i} 格`));
});
test('做錯的來源：每一種都擋得下來，而且說得出是哪一個', () => {
  const P = () => structuredClone(s.params); const A = (x) => ({ schema: 1, frozen: false, sets: {}, anchors: x });
  const bad = [
    [format.anchors(A({ beach_a: { at: [0, 0], w: 60 } }), s.params), /beach_a 少了必填的 hdg/],
    [format.anchors(A({ gun_a: { at: [0, 0], hdg: 400 } }), s.params), /gun_a 的 hdg 不對/],
    [format.anchors(A({ gun_far: { at: [900, 0], hdg: 0 } }), s.params), /gun_far 在外圈/],
    [format.anchors(A({ spawn_x: { at: [5000, 0] } }), s.params), /spawn_x 在場景外面/],
    [format.anchors(A({ area_x: { poly: [[0, 0], [10, 10], [10, 0], [0, 10]] } }), s.params), /area_x 的多邊形，邊自己交叉/],
    [format.anchors(A({ foo_x: { at: [0, 0] } }), s.params), /foo/],
    [format.anchors({ ...A({ gun_a: { at: [0, 0], hdg: 0 } }), sets: { guns_x: ['gun_b'] } }, s.params), /指到沒有的接點 gun_b/],
    [format.params({ ...P(), zones: [{ id: 'z', tag: 'military', poly: [[0, 0], [10, 10], [10, 0], [0, 10]] }] }, {}), /z，邊自己交叉/],
    [format.params({ ...P(), zones: [{ id: 'z', tag: 'park', poly: [[0, 0], [10, 0], [10, 10]] }] }, {}), /z 的 tag/],
    [format.params({ ...P(), sources: [{ id: 'x', ref: 'x', file: 'x.bin', at: [0, 0], stepM: 20, nx: 2, ny: 2 }] }, { sources: { x: { url: 'https://example.com' } }, credits: ['x'] }), /x 少了 license/],
    [format.params({ ...P(), groundM: 3 }, {}), /groundM/],
    [format.shape({ strokes: [{ do: 'hill', id: 'h', at: [0, 0], rx: 1, ry: 1, topM: 3 }] }), /h：要寫 why/],
    [format.layout({ items: [{ id: 'a', part: 'p', at: [0, 0], size: [1, 2], why: 'x', src: 'x' }] }), /a：要有 size/],
  ];
  for (const [got, want] of bad) assert.ok(got.some((x) => want.test(x)), `沒抓到 ${want}：${got.join('；')}`);
  assert.throws(() => island((n) => { n.wrong = 1; }), /不認得的欄位 wrong/);
});
test('產生器：只寫幾個、在哪附近的，會攤開放在陸上、收進整批名單、列成待校正', () => {
  const r = island((n) => { n.anchors.gun_auto = { count: 6, near: [60, 60], within: 100 }; n.anchors.beach_auto = { near: [0, -200], within: 60 }; });
  const names = r.s.anchors.sets.guns_auto; assert.strictEqual(names.length, 6); const at = names.map((n) => r.s.anchors.anchors[n].at);
  for (const p of at) assert.ok(r.b.h(...p) > 1); for (const p of at) for (const q of at) assert.ok(p === q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= 12);
  near(Math.hypot(...r.s.anchors.anchors.beach_auto.at), 200, 4, '灘頭在岸線上'); near(r.s.anchors.anchors.beach_auto.hdg, 0, 10, '灘頭朝岸上'); assert.match(r.s.params.todo.join(), /gun_auto_06/);
  assert.throws(() => island((n) => { n.anchors.gun_auto = { count: 50, near: [0, 0], within: 20 }; }), /只放得下/);
});
test('產生器：不蓋掉已經有的檔，也不動史料線的 refs.json', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-')); const dir = path.join(root, 'packs/pacific/models/scene/example-1944'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'refs.json'), '{"id":"example-1944","sources":{},"credits":[]}');
  fs.writeFileSync(path.join(root, 'needs.json'), JSON.stringify(need())); const run = () => spawnSync(process.execPath, [path.join(__dirname, '../../../new-scene.js'), '--id', 'example-1944', '--pack', 'pacific', '--needs', 'needs.json', '--target', '5'], { cwd: root, encoding: 'utf8' });
  const one = run(); assert.strictEqual(one.status, 0, one.stderr); assert.strictEqual(fs.readFileSync(path.join(dir, 'refs.json'), 'utf8'), '{"id":"example-1944","sources":{},"credits":[]}');
  const { audit } = require('../lib/audit.js'); assert.deepStrictEqual(audit(root).bad, []);
  const two = run(); assert.strictEqual(two.status, 1); assert.match(two.stderr, /已經有了，沒有寫任何檔/);
  const h = path.join(root, 'packs/pacific/terrain/example-1944/height.bin'); const v = fs.readFileSync(h); v[1000] ^= 1; fs.writeFileSync(h, v); const bad = audit(root).bad.join(); assert.match(bad, /height\.bin 和來源重做的不一樣/); assert.match(bad, /height\.bin 的授權：沒有登記/);
  fs.rmSync(root, { recursive: true });
});
