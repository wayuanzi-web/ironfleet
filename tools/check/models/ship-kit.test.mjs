// 日軍重巡樣板：產生的檔沒過期、數字前後一致；換一種砲塔排法（四座、五座、沒有魚雷管後兩座）也算得出來
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { makeFlood } from '../../../engine/ship/flood/index.js';
import { validate } from '../../models/lib/format.mjs';
import { cruiser } from '../../models/patches/ship/jp-ca.mjs';
import { lerp, mirrored, Shapes } from '../../models/patches/ship/kit.mjs';
import { stale, TEMPLATES } from '../../models/patches/ship/make.mjs';
import MYOKO from '../../models/patches/ship/plans/myoko-1942.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..'); const json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const plans = async () => Promise.all(Object.keys(TEMPLATES).map(async (id) => [id, (await import(`../../models/patches/ship/plans/${id}.mjs`)).default]));
const ids = (l) => { const n = l.map((x) => x.id); assert.equal(new Set(n).size, n.length, `代號重複：${n.filter((x, i) => n.indexOf(x) !== i)}`); return n; };

test('自製船的來源檔和零件都是產生器做的那一份，沒有人手改', async () => assert.deepEqual(await stale(ROOT), []));

test('小工具：兩舷鏡射、折線補間、欄杆在魚雷管那一段斷開', () => {
  const S = new Shapes(); S.both(() => S.box('a', [2, 1, 3], [1, 1, 1], { yaw: 0.3 })); assert.deepEqual(S.list.map((s) => [s.id, s.at[0], s.yaw]), [['a', 2, 0.3], ['a-2', -2, -0.3]]);
  assert.equal(lerp([[0, 0], [10, 5]])(4), 2); assert.equal(lerp([[0, 1], [10, 5]])(-3), 1); assert.deepEqual(mirrored([[1, 0], [2, 5]]), [[1, 0], [2, 5], [-2, 5], [-1, 0]]);
  const E = new Shapes(); E.edge('r', () => 5, () => 2, 0, 24, { gaps: [[7, 13]] }); const z = E.list.filter((s) => s.id.startsWith('r-bar')).map((s) => [s.from[2], s.to[2]]); assert.ok(z.length && z.every(([a, b]) => b <= 7.21 || a >= 12), '那一段還有欄杆');
});

test('每一艘：代號不重複、分區都有耐久、彈藥庫和砲塔對得上、重量加起來等於排水量', async () => {
  for (const [id, P] of await plans()) {
    const m = TEMPLATES[id](P); assert.deepEqual(validate('params', m.params, id), []); ids(m.params.blocks); const turrets = ids(m.params.turrets); ids(m.params.mounts); const zones = m.params.zones.map((z) => z.zone); assert.deepEqual([...m.zones.zones.map((z) => z.zone)].sort(), [...zones].sort(), `${id} 分區和耐久表不同`);
    for (const t of [...m.params.turrets, ...m.params.mounts]) assert.ok(zones.includes(t.zone) && (!t.magazine || zones.includes(t.magazine)), `${id} ${t.id}`); for (const [k, b] of [...Object.entries(m.params.breaches), ...Object.entries(m.params.drops)]) assert.ok(zones.includes(b.zone), `${id} ${k}`);
    const s = m.sink; const sum = [...s.weights, ...s.spotWeights, ...s.turrets].reduce((a, w) => a + w.tons, 0); assert.ok(Math.abs(sum - s.massT) < 1, `${id} 重量 ${sum}，排水量 ${s.massT}`); for (const g of s.magazines) assert.ok(turrets.includes(g.turret), g.id);
  }
});

test('每一艘的進水艙：相通互相登記、左右對稱、落點離艙壁至少 8 公尺', async () => {
  for (const [id, P] of await plans()) {
    const m = TEMPLATES[id](P); const by = new Map(m.sink.compartments.map((c) => [c.id, c])); const cut = m.sink.cuts;
    for (const c of by.values()) for (const t of c.to) assert.ok(by.get(t)?.to.includes(c.id), `${id} ${c.id}→${t}`); const x = (side) => [...new Set(m.sink.compartments.filter((c) => c.side === side).map((c) => Math.abs(c.xM)))]; assert.deepEqual(x('S'), x('P'));
    for (const c of by.values()) if (c.side === 'S') assert.ok([...by.values()].some((d) => d.side === 'P' && d.z0 === c.z0 && d.z1 === c.z1 && d.y1 === c.y1), `${id} ${c.id} 左舷沒有同樣的一間`);
    for (const z of Object.values(m.zones.aimCells).flat()) for (const q of cut) assert.ok(Math.abs(z - q) >= 8, `${id} 落點 ${z} 離艙壁 ${q} 太近`);
  }
});

test('每一艘：靜止不漂不歪；單枚魚雷打在任何一段、任何一舷都不沉，左右結果一樣', async () => {
  const F = makeFlood({ hz: 10 }); const all = await plans();
  for (const [id] of all) {
    const sink = json(`packs/pacific/units/${id}/sink.json`); const still = F.create(sink, {}); assert.ok(F.drift(still, 60) < 1e-3, `${id} 靜止會歪`); const p = F.pose(still); assert.ok(Math.abs(p.sink) < 0.05 && Math.abs(p.trim) < 0.005, `${id} 靜止就下沉或俯仰 ${p.sink} ${p.trim}`);
    const half = sink.lengthM / 2; for (let k = -0.9; k < 0.95; k += 0.2) { const [a, b] = [-1, 1].map((s) => { const f = F.create(sink, {}); F.hole(f, { local: [(s * sink.beamWlM) / 2, sink.knobs?.torpY ?? -4.5, k * half] }); for (let i = 0; i < 3000 && f.dyingAt < 0; i++) F.step(f, 5000); assert.ok(f.dyingAt < 0, `${id} 單枚打在 ${Math.round(k * half)}（${s < 0 ? '左' : '右'}舷）就沉`); return F.pose(f); }); assert.ok(Math.abs(a.heel + b.heel) < 0.02 && Math.abs(a.sink - b.sink) < 0.05, `${id} ${Math.round(k * half)} 左右不同：${a.heel} ${b.heel}`); }
  }
});

test('樣板套得到別種排法：四座全部在前、五座、沒有後面兩座魚雷管、沒有凸出部', () => {
  const at = (id, z, y, faces) => ({ id, z, y, faces, arc: [-2, 2], magazine: 'magazine-1' });
  const four = { ...MYOKO, id: 'four', guns: [at('T1', -66, 7.7, 1), at('T2', -55, 10.4, 1), at('T3', -45, 7.2, -1), at('T4', -35, 7, -1)], bulge: undefined }; const m = cruiser(four); assert.deepEqual(validate('params', m.params, 'four'), []); assert.equal(m.params.turrets.filter((t) => /^T\d/.test(t.id)).length, 4); assert.equal(m.params.hull.bulge, undefined); assert.equal(m.sink.turrets.length, 4);
  const late = cruiser({ ...MYOKO, tubes: MYOKO.tubes.slice(0, 1) }); assert.deepEqual(late.params.turrets.filter((t) => t.id.startsWith('TT')).map((t) => t.id), ['TT1', 'TT2']); assert.deepEqual(validate('params', late.params, 'late'), []);
});

test('1944 年差分留的位置：座數對、都在甲板上、不和留下來的砲疊在一起', () => {
  const L = MYOKO.later; const m = cruiser(MYOKO).params; const names = [...m.turrets, ...m.mounts].map((t) => t.id); for (const id of L.remove) assert.ok(names.includes(id), id); const R = { 'jp-20cm-twin': 5, 'jp-127mm-twin': 2.4, 'jp-61cm-quad-tubes': 4.8, 'jp-catapult-19m': 2.2, 'jp-25mm-twin': 1.65, 'jp-13mm-twin': 1.4 };
  const old = [...m.turrets, ...m.mounts].filter((t) => !L.remove.includes(t.id)).map((t) => ({ id: t.id, x: t.at[0], z: t.at[2], r: R[t.part] })); const half = lerp(m.stations.map((s) => [s.z, s.deck])); const add = [];
  for (const g of L.add) { assert.equal(g.at.length * 2, g.n, g.part); const deck = g.on === 'deck'; for (const q of g.at) add.push({ id: `${g.part} ${q}`, x: q[0], z: q.at(-1), r: g.stand ?? 0.9, deck: deck || q[1] === 'deck' }); }
  add.forEach((a, i) => { assert.ok(a.x + a.r * 0.5 <= half(a.z) + 0.6, `${a.id} 伸出船舷`); for (const b of [...old.filter((o) => !(a.deck && (o.id.startsWith('ha') || o.id.startsWith('aa') || o.id.startsWith('cat')))), ...add.slice(i + 1)]) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > a.r + b.r - 0.05, `${a.id} 和 ${b.id} 疊在一起`); });
});
