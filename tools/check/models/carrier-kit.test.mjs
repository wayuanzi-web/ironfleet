// 航空母艦樣板：和軍艦（ship-kit.test.mjs）查同樣的事，再加升降機、機庫、飛行甲板左右不同寬、煙囪往下彎
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { makeFlood } from '../../../engine/ship/flood/index.js';
import { validate } from '../../models/lib/format.mjs';
import { form } from '../../models/patches/ship/carrier.mjs';
import { CARRIERS } from '../../models/patches/ship/make.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..'); const json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const plans = async () => Promise.all(Object.keys(CARRIERS).map(async (id) => [id, (await import(`../../models/patches/ship/plans/${id}.mjs`)).default]));
const ids = (l) => { const n = l.map((x) => x.id); assert.equal(new Set(n).size, n.length, `代號重複：${n.filter((x, i) => n.indexOf(x) !== i)}`); return n; };
const near = (a, b, tol, why) => assert.ok(Math.abs(a - b) <= tol, `${why}：${a}，應該是 ${b}`);
const inside = (pts, x, z) => { let on = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [[a, b], [c, d]] = [pts[i], pts[j]]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) on = !on; } return on; };
const covers = (params, x, z) => params.blocks.some((b) => /^flight(-\d+)?$/.test(b.id) && inside(b.pts, x, z));

test('每一艘：代號不重複、分區都有耐久、每座砲與零件都掛在有的分區、重量加起來等於排水量', async () => {
  for (const [id, P] of await plans()) {
    const m = CARRIERS[id](P); assert.deepEqual(validate('params', m.params, id), []); ids(m.params.blocks); ids(m.params.joints); ids(m.params.mounts); const zones = ids(m.params.zones.map((z) => ({ id: z.zone }))); assert.deepEqual(m.zones.zones.map((z) => z.zone).sort(), [...zones].sort(), `${id} 分區和耐久表不同`);
    for (const t of m.params.mounts) assert.ok(zones.includes(t.zone) && zones.includes(t.magazine), `${id} ${t.id}`); for (const [k, b] of [m.params.breaches, m.params.drops, m.params.points].flatMap(Object.entries)) assert.ok(zones.includes(b.zone), `${id} ${k}`);
    for (const z of zones.filter((q) => /^(hangar|lift|flightdeck|island|funnel|fuel|magazine|boiler|engine)/.test(q))) assert.ok(Object.values(m.params.points).some((p) => p.zone === z) || Object.values(m.params.breaches).some((b) => b.zone === z), `${id} ${z} 沒有起火冒煙點，也沒有破口`);
    const s = m.sink; near([...s.weights, ...s.spotWeights, ...s.turrets].reduce((a, w) => a + w.tons, 0), s.massT, 1, `${id} 重量`); near(P.lines.length, new Set(P.lines.map((q) => q[0])).size, 0, `${id} 站位`);
  }
});

test('升降機：甲板在開口留洞、四周接得上；降到底，台面的底停在機庫地板上；分區從機庫一路到甲板', async () => {
  for (const [id, P] of await plans()) {
    const { params } = CARRIERS[id](P); const G = P.hangar; const F = P.flight.y; assert.equal(params.layout.elev.length, P.lifts.length);
    for (const [i, q] of [...P.lifts].sort((a, b) => a.z - b.z).entries()) {
      for (const [dx, dz] of [[0, 0], [0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]]) assert.ok(!covers(params, dx * q.w, q.z + dz * q.l), `${id} 升降機 ${i + 1} 的開口被甲板蓋住`); for (const [x, z] of [[q.w / 2 + 0.5, q.z + 0.1], [-q.w / 2 - 0.5, q.z + 0.1], [0.3, q.z - q.l / 2 - 0.5], [-0.3, q.z + q.l / 2 + 0.5]]) assert.ok(covers(params, x, z), `${id} 升降機 ${i + 1} 旁邊 ${x}、${z} 沒有甲板`);
      const j = params.joints.find((x) => x.id === `elev${i + 1}`); assert.ok(j.slide && j.axis[1] === 1 && j.max === 0); near(j.at[2], q.z, 1e-6, `${id} ${j.id}`); near(j.at[1], F, 1e-6, `${id} ${j.id}`); const bottom = F + j.min + Math.min(...j.shapes.map((s) => s.y0)); assert.ok(bottom >= G.floor && bottom < G.floor + 0.15, `${id} ${j.id} 降到底在 ${bottom}，機庫地板 ${G.floor}`);
      const z = params.zones.find((x) => x.zone === `lift-${i + 1}`); near(z.at[2], q.z, 1e-6, z.zone); assert.ok(z.at[1] - z.size[1] / 2 <= G.floor && z.at[1] + z.size[1] / 2 >= F, z.zone); assert.ok(q.z - q.l / 2 > G.z0 && q.z + q.l / 2 < G.z1, `${id} ${z.zone} 不在機庫上面`);
    }
  }
});

test('機庫是空的：船身的甲板在機庫那一段只到機庫地板，機庫裡沒有伸進實心的方塊，分區和機庫一樣大', async () => {
  for (const [id, P] of await plans()) {
    const { params } = CARRIERS[id](P); const G = P.hangar; for (const s of params.stations.filter((q) => q.z > G.z0 && q.z < G.z1)) assert.ok(s.deckY <= G.floor + 0.01, `${id} 船身在 ${s.z} 高到 ${s.deckY}，會塞住機庫`);
    const z = params.zones.find((x) => x.zone === 'hangar'); near(z.at[1] - z.size[1] / 2, G.floor, 1e-6, 'hangar'); near(z.size[0], 2 * G.half, 1e-6, 'hangar'); near(z.size[2], G.z1 - G.z0, 1e-6, 'hangar');
    const mid = [G.floor + 1, P.flight.y - 1.5]; for (const b of params.blocks) { if (b.shape !== 'box' || !b.at) continue; const [x, y, w] = b.at; if (Math.abs(x) < G.half - 1.5 && w > G.z0 + 1 && w < G.z1 - 1 && y + b.size[1] > mid[0] && y < mid[1]) assert.fail(`${id} ${b.id} 在機庫裡面`); }
  }
});

test('飛行甲板：只填右舷就左右一樣；兩邊都填，每一邊照自己的表，砲座與走道跟著接', async () => {
  for (const [id, P] of await plans()) {
    const one = CARRIERS[id]({ ...P, flight: { ...P.flight, port: undefined } }).params; const z = P.flight.z0 + 12.3; const w = (p, s) => { let x = 0; while (covers(p, s * (x + 0.05), z)) x += 0.05; return x; }; near(w(one, 1), w(one, -1), 0.06, `${id} 左右`); assert.equal(one.layout.fdeck[0].length, 2);
    const wider = CARRIERS[id]({ ...P, flight: { ...P.flight, port: P.flight.star.map(([a, b]) => [a, b + 1.5]) } }).params; assert.deepEqual(validate('params', wider, id), []); ids(wider.blocks); near(w(wider, 1), w(one, 1), 0.06, `${id} 右舷`); near(w(wider, -1), w(one, 1) + 1.5, 0.06, `${id} 左舷`); for (const q of wider.layout.fdeck) near(q[2] - q[1], 1.5, 2e-3, `${id} fdeck ${q[0]}`);
    const rail = (p, s) => Math.max(...p.blocks.filter((b) => b.id.startsWith('side-walk')).flatMap((b) => b.pts.map(([x]) => s * x))); near(rail(wider, -1) - rail(one, -1), 1.5, 0.01, `${id} 左舷走道`); near(rail(wider, 1), rail(one, 1), 0.01, `${id} 右舷走道`); assert.equal(wider.blocks.length, one.blocks.length);
  }
});

test('煙囪可以從舷側往下彎，也可以沒有艦島', async () => {
  const [[, P]] = await plans(); const make = Object.values(CARRIERS)[0]; const down = { kind: 'down', side: 1, x: 12, y: 9, z: -20, h: 3, l: 7, reach: 4, bend: 1.2 }; const p = make({ ...P, id: 'flush', island: undefined, funnel: [down] }).params;
  assert.deepEqual(validate('params', p, 'flush'), []); assert.equal(p.layout.island, null); assert.ok(!p.blocks.some((b) => b.id.startsWith('island'))); const duct = p.blocks.filter((b) => b.id.startsWith('funnel-duct')); assert.ok(duct.length >= 5 && duct.every((b) => b.at[0] > 11)); const tip = p.points.smoke_funnel.at; assert.ok(tip[0] > 14 && tip[1] < 9, `出口在 ${tip}`);
});

test('每一艘的船形：算出來的排水量和資料寫的差 3% 以內', async () => {
  for (const [id, P] of await plans()) { const f = form(P); const [a, b] = [P.lines[0][0], P.lines.at(-1)[0]]; const n = 400; let v = 0; for (let i = 0; i < n; i++) v += (f.area(a + ((b - a) * (i + 0.5)) / n) * (b - a)) / n; near((v * 1.025) / P.sink.massT, 1, 0.03, `${id} 排水量比`); }
});

test('每一艘的進水艙：相通互相登記、左右對稱、切面都在艙壁上、落點離艙壁至少 8 公尺', async () => {
  for (const [id, P] of await plans()) {
    const m = CARRIERS[id](P); const all = m.sink.compartments; const by = new Map(all.map((c) => [c.id, c])); const wall = new Set(all.flatMap((c) => [c.z0, c.z1]));
    for (const c of all) { for (const t of c.to) assert.ok(by.get(t)?.to.includes(c.id), `${id} ${c.id}→${t}`); if (c.side !== 'C') assert.ok(all.some((d) => d.side !== c.side && d.side !== 'C' && d.z0 === c.z0 && d.z1 === c.z1 && d.y1 === c.y1 && d.xM === -c.xM && d.volM3 === c.volM3), `${id} ${c.id} 另一舷沒有同樣的一間`); }
    for (const q of m.sink.cuts) assert.ok(wall.has(q), `${id} 切面 ${q} 不在艙壁上`); for (const z of Object.values(m.zones.aimCells).flat()) for (const q of m.sink.cuts) assert.ok(Math.abs(z - q) >= 8, `${id} 落點 ${z} 離艙壁 ${q} 太近`);
  }
});

test('每一艘：靜止不漂不歪，被打醒也不會自己俯仰；單枚魚雷打在任何一段、任何一舷都不沉，左右結果一樣', async () => {
  const F = makeFlood({ hz: 10 });
  for (const [id] of await plans()) {
    const sink = json(`packs/pacific/units/${id}/sink.json`); const still = F.create(sink, {}); assert.ok(F.drift(still, 60) < 1e-3, `${id} 靜止會歪`); const w = F.create(sink, {}); F.hole(w, { local: [0, 1e3, 0], kind: 'deck' }); for (let i = 0; i < 600; i++) F.step(w, 5000); const q = F.pose(w); assert.ok(q.floodT < 5 && Math.abs(q.sink) < 0.1 && Math.abs((q.trim * 180) / Math.PI) < 0.25, `${id} 醒著下沉 ${q.sink}、俯仰 ${q.trim}`);
    const half = sink.lengthM / 2; for (let k = -0.9; k < 0.95; k += 0.2) { const [a, b] = [-1, 1].map((s) => { const f = F.create(sink, {}); F.hole(f, { local: [(s * sink.beamWlM) / 2, sink.knobs?.torpY ?? -4.5, k * half] }); for (let i = 0; i < 3000 && f.dyingAt < 0; i++) F.step(f, 5000); assert.ok(f.dyingAt < 0, `${id} 單枚打在 ${Math.round(k * half)}（${s < 0 ? '左' : '右'}舷）就沉`); return F.pose(f); }); assert.ok(Math.abs(a.heel + b.heel) < 0.02 && Math.abs(a.sink - b.sink) < 0.05, `${id} ${Math.round(k * half)} 左右不同：${a.heel} ${b.heel}`); }
  }
});
