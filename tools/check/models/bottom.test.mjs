// 船底漆與水線帶：照高度上色、不多一種材質、船殼一樣封閉、資料一樣
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { band, bandsOf } from '../../models/lib/band.mjs';
import { validate } from '../../models/lib/format.mjs';
import { openEdges, volume } from '../../models/lib/geom.mjs';
import { body } from '../../models/lib/templates/ship.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { read } from '../../models/lib/process.mjs';
import { roots } from '../../models/lib/doc.mjs';
import { readJson } from '../../models/lib/util.mjs';
import path from 'node:path';
import { ROOT, sand } from './helper.mjs';
const P = 'models/sea/fake-ship-a/params.json'; const near = (a, b, e) => assert.ok(Math.abs(a - b) <= e, `${a} 和 ${b} 差超過 ${e}`);
const color = (id) => ({ red: [112, 71, 59], black: [20, 20, 20] })[id]; const BOTTOM = { color: 'red', to: 0.2, line: { color: 'black', to: 0.8 } };
const params = () => readJson(path.join(ROOT, 'tools/check/models/fixtures/packs/_fake', P));

test('切在高度上：每個三角形只有一種顏色，船殼沒有裂開、體積一樣；沒寫就一個數字都不變', () => {
  const plain = body(params()).hull; const before = structuredClone(plain[0].p); assert.equal(band(plain, bandsOf(undefined, color)), plain); assert.equal(plain[0].paint, undefined);
  const [h] = band(body(params()).hull, bandsOf(BOTTOM, color)); assert.equal(h.paint.length, h.p.length / 9); assert.equal(openEdges(h.p), 0); near(volume(h.p), volume(before), volume(before) * 1e-6);
  h.paint.forEach((c, t) => { for (const k of [1, 4, 7]) { const y = h.p[t * 9 + k]; if (c === 1) assert.ok(y <= 0.2 + 1e-3); if (c === 2) assert.ok(y >= 0.2 - 1e-3 && y <= 0.8 + 1e-3); if (c === 0) assert.ok(y >= 0.8 - 1e-3); } }); assert.deepEqual([...new Set(h.paint)].sort(), [0, 1, 2]);
});
test('水面下的舵換成船殼那一種材質，水面上的不動；水線帶寫反了會停', () => {
  const tri = (y) => [0, y, 0, 1, y, 0, 0, y + 0.1, 1]; const B = bandsOf({ color: 'red' }, color); const rud = () => [{ kind: 'paint', lib: 'steel-hull', p: tri(0) }, { kind: 'metal', lib: 'metal-bare', p: tri(-3) }];
  const wet = band(rud(), B, -2); assert.deepEqual(wet.map((s) => [s.kind, s.paint]), [['hull', [1]], ['metal', undefined]]); assert.deepEqual(band(rud(), B, 5).map((s) => s.kind), ['paint', 'metal']);
  assert.throws(() => bandsOf({ color: 'red', to: 1, line: { color: 'black', to: 1 } }, color), /水線帶要在船底漆上面/); const p = params(); p.dims.bottom = { to: 1 }; assert.match(validate('params', p, 'x').join(), /bottom 少了 color/);
});
test('整艘建出來：材質種類和畫的次數都沒多，最遠層還是一種；船殼資料與沉沒資料逐字相同；漆色改了要重建', async (t) => {
  const s = await sand(t); fs.mkdirSync(s.at('liveries'), { recursive: true }); const paints = (red) => fs.writeFileSync(s.at('liveries/palette.json'), JSON.stringify({ schema: 1, sources: { x: { title: 'x', url: 'x', license: 'x' } }, paints: [['red', red], ['black', [20, 20, 20]]].map(([id, srgb]) => ({ id, name: id, srgb, basis: '測試', src: ['x'], conf: '低', use: '測試' })) })); paints([112, 71, 59]);
  const go = async (bottom) => { s.edit(P, (p) => { if (bottom) p.dims.bottom = bottom; }); const R = s.repo(); return buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); };
  const look = async (b) => { const o = {}; for (const f of ['far', 'near']) { const d = await read(fs.readFileSync(path.join(s.out, 'assets', b.index.layers[f].file))); for (const n of roots(d)) if (/^LOD/.test(n.getName())) { const mats = new Set(); let draws = 0; const walk = (x) => { x.getMesh()?.listPrimitives().forEach((q) => { mats.add(q.getMaterial()); draws++; }); x.listChildren().forEach(walk); }; walk(n); o[n.getName()] = [mats.size, draws]; } } return o; };
  const a = await go(null); const x = await look(a); const b = await go(BOTTOM); const y = await look(b); assert.deepEqual(b.rules.bad, []); assert.deepEqual(Object.keys(y), Object.keys(x)); for (const k of Object.keys(x)) assert.ok(y[k][0] <= x[k][0] && y[k][1] <= x[k][1], `${k}：${x[k]} → ${y[k]}`); assert.equal(y.LOD2[0], 1);
  const data = (q) => q.units.map((u) => [u.hull, u.sink].map((v) => v && { ...v, from: null })); assert.deepEqual(data(b), data(a)); // from 是來源檔的雜湊 paints([90, 40, 30]); assert.notEqual((await go(BOTTOM)).key, b.key);
});
// 真的切鋼板區要 Blender
test('艏甲板的鋼板區：底色照 steelColor，木甲板不動；整片都是鋼的又寫一次會停', { skip: process.env.MODELS_PYTHON || process.env.CI ? false : '沒有裝 Blender（MODELS_PYTHON）' }, async (t) => {
  const s = await sand(t); fs.mkdirSync(s.at('liveries'), { recursive: true }); fs.writeFileSync(s.at('liveries/palette.json'), JSON.stringify({ schema: 1, sources: { x: { title: 'x', url: 'x', license: 'x' } }, paints: [['green', [0, 255, 0]], ['blue', [0, 0, 255]]].map(([id, srgb]) => ({ id, name: id, srgb, basis: '測試', src: ['x'], conf: '低', use: '測試' })) }));
  s.edit('models/sea/fake-ship-a/spec.json', (p) => { p.template = 'warship'; }); s.edit(P, (p) => { p.hull = { camber: 0.1, foredeck: { side: -20, center: -21, half: 5, to: -10 } }; });
  const go = async (dims) => { s.edit(P, (p) => { delete p.dims.steelColor; delete p.dims.deckColor; Object.assign(p.dims, dims); }); const R = s.repo(); return buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); };
  const deck = (b) => Object.fromEntries(b.doc.getRoot().listMaterials().filter((m) => m.getName() === 'deck').map((m) => [m.getExtras().lib, m.getBaseColorFactor().slice(0, 3).map((v) => +v.toFixed(2))]));
  const a = await go({}); const b = await go({ steelColor: 'green' }); assert.deepEqual(b.rules.bad, []); assert.deepEqual(deck(b), { ...deck(a), 'steel-deck': [0, 1, 0] }); assert.notEqual(a.key, b.key);
  assert.deepEqual(deck(await go({ steelColor: 'green', deckColor: 'blue' })), { 'wood-deck': [0, 0, 1], 'steel-deck': [0, 1, 0] }); await assert.rejects(go({ deckLib: 'steel-deck', steelColor: 'green' }), /底色寫 deckColor/); await assert.rejects(go({ deckLib: undefined, steelColor: 'no-such' }), /漆色表沒有 no-such/);
});
