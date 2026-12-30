// 商船樣板：和軍艦（ship-kit.test.mjs）查同樣的事，再加油艙；拿掉油艙換成貨艙也算得出來
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { makeFlood } from '../../../engine/ship/flood/index.js';
import { validate } from '../../models/lib/format.mjs';
import { merchant } from '../../models/patches/ship/merchant.mjs';
import { MERCHANTS } from '../../models/patches/ship/make.mjs';
import GENYO from '../../models/patches/ship/plans/genyo-1944.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..'); const json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const plans = async () => Promise.all(Object.keys(MERCHANTS).map(async (id) => [id, (await import(`../../models/patches/ship/plans/${id}.mjs`)).default]));
const ids = (l) => { const n = l.map((x) => x.id); assert.equal(new Set(n).size, n.length, `代號重複：${n.filter((x, i) => n.indexOf(x) !== i)}`); return n; };

test('每一艘：代號不重複、分區都有耐久、殉爆對得上砲塔（油艙沒有砲塔）、重量加起來等於排水量', async () => {
  for (const [id, P] of await plans()) {
    const m = MERCHANTS[id](P); assert.deepEqual(validate('params', m.params, id), []); ids(m.params.blocks); ids(m.params.joints); const turrets = ids(m.params.turrets); ids(m.params.mounts); const zones = m.params.zones.map((z) => z.zone); assert.deepEqual([...m.zones.zones.map((z) => z.zone)].sort(), [...zones].sort(), `${id} 分區和耐久表不同`);
    for (const t of [...m.params.turrets, ...m.params.mounts]) assert.ok(zones.includes(t.zone) && (!t.magazine || zones.includes(t.magazine)), `${id} ${t.id}`); for (const [k, b] of [...Object.entries(m.params.breaches), ...Object.entries(m.params.drops), ...Object.entries(m.params.points)]) assert.ok(zones.includes(b.zone), `${id} ${k}`);
    const s = m.sink; const sum = [...s.weights, ...s.spotWeights, ...s.turrets].reduce((a, w) => a + w.tons, 0); assert.ok(Math.abs(sum - s.massT) < 1, `${id} 重量 ${sum}，排水量 ${s.massT}`); for (const g of s.magazines) if (g.turret === null) assert.equal(g.kind, 'fuel', `${id} ${g.id} 不是油艙卻沒有砲塔`); else assert.ok(turrets.includes(g.turret), g.id);
  }
});

test('每一個油艙：起火、冒煙、爆點、左右各一個漏油點、破口都有；中、右、左三排加起來是整個寬度', async () => {
  for (const [id, P] of await plans()) {
    const m = MERCHANTS[id](P); const tanks = P.zones.tanks || []; const pts = Object.entries(m.params.points);
    for (const t of tanks) { const own = pts.filter(([, p]) => p.zone === t.id); for (const k of ['fire', 'smoke', 'blast']) assert.ok(own.some(([n]) => n.startsWith(`${k}_`)), `${id} ${t.id} 沒有 ${k}`); const leak = own.filter(([n]) => n.startsWith('leak_')).map(([, p]) => Math.sign(p.at[0])).sort(); assert.deepEqual(leak, [-1, 1]); assert.ok(Object.values(m.params.breaches).some((b) => b.zone === t.id), `${id} ${t.id} 沒有破口`); }
    const by = new Map(); for (const c of P.sink.compartments) if (c.share) by.set(c.z0, (by.get(c.z0) || 0) + c.share); for (const [z, v] of by) assert.equal(v, 1, `${id} ${z}`); for (const c of m.sink.compartments) if (/^T\d/.test(c.id)) assert.ok(c.volM3 > 100, c.id);
  }
});

test('每一艘的進水艙：相通互相登記、左右對稱、切面都在艙壁上、落點離艙壁至少 8 公尺', async () => {
  for (const [id, P] of await plans()) {
    const m = MERCHANTS[id](P); const all = m.sink.compartments; const by = new Map(all.map((c) => [c.id, c])); const wall = new Set(all.flatMap((c) => [c.z0, c.z1]));
    for (const c of all) { for (const t of c.to) assert.ok(by.get(t)?.to.includes(c.id), `${id} ${c.id}→${t}`); if (c.side !== 'C') assert.ok(all.some((d) => d.side !== c.side && d.side !== 'C' && d.z0 === c.z0 && d.z1 === c.z1 && d.y1 === c.y1 && d.xM === -c.xM && d.volM3 === c.volM3), `${id} ${c.id} 另一舷沒有同樣的一間`); }
    for (const q of m.sink.cuts) assert.ok(wall.has(q), `${id} 切面 ${q} 不在艙壁上`); for (const z of Object.values(m.zones.aimCells).flat()) for (const q of m.sink.cuts) assert.ok(Math.abs(z - q) >= 8, `${id} 落點 ${z} 離艙壁 ${q} 太近`);
  }
});

test('每一艘：靜止不漂不歪；單枚魚雷打在任何一段、任何一舷都不沉，左右結果一樣', async () => {
  const F = makeFlood({ hz: 10 });
  for (const [id] of await plans()) {
    const sink = json(`packs/pacific/units/${id}/sink.json`); const still = F.create(sink, {}); assert.ok(F.drift(still, 60) < 1e-3, `${id} 靜止會歪`); const p = F.pose(still); assert.ok(Math.abs(p.sink) < 0.05 && Math.abs(p.trim) < 0.005, `${id} 靜止就下沉或俯仰 ${p.sink} ${p.trim}`);
    const half = sink.lengthM / 2; for (let k = -0.9; k < 0.95; k += 0.2) { const [a, b] = [-1, 1].map((s) => { const f = F.create(sink, {}); F.hole(f, { local: [(s * sink.beamWlM) / 2, sink.knobs?.torpY ?? -4.5, k * half] }); for (let i = 0; i < 3000 && f.dyingAt < 0; i++) F.step(f, 5000); assert.ok(f.dyingAt < 0, `${id} 單枚打在 ${Math.round(k * half)}（${s < 0 ? '左' : '右'}舷）就沉`); return F.pose(f); }); assert.ok(Math.abs(a.heel + b.heel) < 0.02 && Math.abs(a.sink - b.sink) < 0.05, `${id} ${Math.round(k * half)} 左右不同：${a.heel} ${b.heel}`); }
  }
});

test('每一艘：重量前後對得上浮心，被打醒以後（還沒進水）不會自己俯仰、下沉', async () => {
  const F = makeFlood({ hz: 10 });
  for (const [id] of await plans()) {
    const f = F.create(json(`packs/pacific/units/${id}/sink.json`), {}); F.hole(f, { local: [0, 1e3, 0], kind: 'deck' }); for (let i = 0; i < 600; i++) F.step(f, 5000);
    const p = F.pose(f); assert.ok(p.floodT < 5 && Math.abs(p.sink) < 0.1 && Math.abs((p.trim * 180) / Math.PI) < 0.25, `${id} 醒著下沉 ${p.sink}、俯仰 ${p.trim}`);
  }
});

test('樣板套得到貨船：沒有油艙與貨油甲板，換成一排貨艙口與更多吊桿柱', () => {
  const [gate] = GENYO.posts.filter((p) => p.x); const holds = [-50, -38, -2, 12].map((z) => ({ z, w: 6, l: 8 })); const m = merchant({ ...GENYO, id: 'cargo', cargo: undefined, holds, posts: [...GENYO.posts, { ...gate, id: 'gate-2', z: 18 }], zones: { ...GENYO.zones, tanks: undefined, pump: undefined } });
  assert.deepEqual(validate('params', m.params, 'cargo'), []); const has = (k) => m.params.blocks.filter((b) => b.id.startsWith(k)).length; assert.equal(has('hold-coaming'), holds.length); assert.equal(has('tank-hatch') + has('oil-main') + has('manifold'), 0); assert.equal(m.params.joints.filter((j) => /^crane\d+$/.test(j.id)).length, 8); assert.ok(!m.params.zones.some((z) => /^(tank|pump)/.test(z.zone)));
});
