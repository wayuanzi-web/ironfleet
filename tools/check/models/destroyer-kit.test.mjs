// 驅逐艦樣板：代號、分區、排水量、進水艙、射界、換件（方角艦橋、通風筒）。每一艘加進 make.mjs 的 DESTROYERS 就自動多查
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { makeFlood } from '../../../engine/ship/flood/index.js';
import { validate } from '../../models/lib/format.mjs';
import { form } from '../../models/patches/ship/destroyer.mjs';
import { DESTROYERS } from '../../models/patches/ship/make.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..'); const json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const plans = async () => Promise.all(Object.keys(DESTROYERS).map(async (id) => [id, (await import(`../../models/patches/ship/plans/${id}.mjs`)).default]));
const ids = (l) => { const n = l.map((x) => x.id); assert.equal(new Set(n).size, n.length, `代號重複：${n.filter((x, i) => n.indexOf(x) !== i)}`); return n; };
const near = (a, b, tol, why) => assert.ok(Math.abs(a - b) <= tol, `${why}：${a}，應該是 ${b}`);

test('每一艘：代號不重複、分區都有耐久、每座砲與零件都掛在有的分區、重量加起來等於排水量', async () => {
  for (const [id, P] of await plans()) {
    assert.equal(P.id, id); const m = DESTROYERS[id](P); assert.deepEqual(validate('params', m.params, id), []); ids(m.params.joints); ids(m.params.mounts); ids(m.params.turrets); ids(m.detail.details || m.detail.items || m.detail);
    const zones = ids(m.params.zones.map((z) => ({ id: z.zone }))); assert.deepEqual(m.zones.zones.map((z) => z.zone).sort(), [...zones].sort(), `${id} 分區和耐久表不同`);
    for (const t of [...m.params.mounts, ...m.params.turrets]) assert.ok(zones.includes(t.zone) && (!t.magazine || zones.includes(t.magazine)), `${id} ${t.id}`); for (const [k, b] of [m.params.breaches, m.params.drops, m.params.points].flatMap(Object.entries)) assert.ok(zones.includes(b.zone), `${id} ${k}`);
    for (const z of zones.filter((q) => /^(turret|tubes|charges|bridge|director|foremast|mainmast|funnel|magazine|boiler|engine|aa-)/.test(q))) assert.ok(Object.values(m.params.points).some((p) => p.zone === z), `${id} ${z} 沒有起火冒煙點`);
    const s = m.sink; near([...s.weights, ...s.spotWeights, ...s.turrets].reduce((a, w) => a + w.tons, 0), s.massT, 1, `${id} 重量`); const turrets = m.params.turrets.map((t) => t.id); for (const g of s.magazines) assert.ok(g.turret === null || turrets.includes(g.turret), `${id} ${g.id}`);
  }
});

test('每一艘的船形：算出來的排水量和資料寫的差 3% 以內，船身在水線的兩端是封起來的', async () => {
  for (const [id, P] of await plans()) {
    const f = form(P); const [a, b] = [P.lines[0][0], P.lines.at(-1)[0]]; const n = 400; let v = 0; for (let i = 0; i < n; i++) v += (f(a + ((b - a) * (i + 0.5)) / n) * (b - a)) / n; near((v * 1.025) / P.sink.massT, 1, 0.03, `${id} 排水量比`);
    for (const [z, , wl, keel] of P.lines) if (keel < 0) assert.ok(wl > 0, `${id} ${z} 在水線下，水線半寬要大於 0，不然船身有縫`);
  }
});

test('每一艘的進水艙：相通互相登記、左右對稱、切面都在艙壁上、落點離艙壁至少 4 公尺', async () => {
  for (const [id, P] of await plans()) {
    const m = DESTROYERS[id](P); const all = m.sink.compartments; const by = new Map(all.map((c) => [c.id, c])); const wall = new Set(all.flatMap((c) => [c.z0, c.z1]));
    for (const c of all) { for (const t of c.to) assert.ok(by.get(t)?.to.includes(c.id), `${id} ${c.id}→${t}`); if (c.side !== 'C') assert.ok(all.some((d) => d.side !== c.side && d.side !== 'C' && d.z0 === c.z0 && d.z1 === c.z1 && d.y1 === c.y1 && d.xM === -c.xM && d.volM3 === c.volM3), `${id} ${c.id} 另一舷沒有同樣的一間`); }
    for (const q of m.sink.cuts) assert.ok(wall.has(q), `${id} 切面 ${q} 不在艙壁上`); for (const z of Object.values(m.zones.aimCells).flat()) for (const q of m.sink.cuts) assert.ok(Math.abs(z - q) >= 4, `${id} 落點 ${z} 離艙壁 ${q} 太近`);
  }
});

test('主砲轉到射界兩端，砲管不會掃進甲板室與艦橋', async () => {
  for (const [id, P] of await plans()) {
    const walls = [...P.guns.filter((g) => g.house).map((g) => [g.id, g.house[0], g.house[1], g.house[2], g.house[3]]), ...P.houses.filter((h) => h.half).map((h) => [h.id, h.half, h.zf, h.zb, h.y1]), ['bridge', P.bridge.levels[0].half, P.bridge.levels[0].zf, P.bridge.levels[0].zb, P.bridge.y + P.bridge.levels[0].h]];
    for (const g of P.guns) for (const e of g.arc) for (let r = 3.2; r <= 6.5; r += 0.3) { const a = (g.faces < 0 ? Math.PI : 0) + e; const [x, z] = [-r * Math.sin(a), g.z - r * Math.cos(a)]; const y = g.y + 1.4; for (const [w, half, zf, zb, top] of walls) assert.ok(w === g.id || top < y - 0.2 || Math.abs(x) > half || z < zf || z > zb, `${id} ${g.id} 轉到 ${e} 時砲管掃到 ${w}`); }
  }
});

test('換件只改該改的：同型兩艘的船身、主砲、進水艙一樣，艦橋不同', async () => {
  const all = Object.fromEntries(await plans()); const [a, b] = ['akizuki-1945', 'suzutsuki-1945'].map((k) => DESTROYERS[k](all[k])); assert.deepEqual(a.params.stations, b.params.stations); assert.deepEqual(a.params.turrets, b.params.turrets); assert.deepEqual(a.sink.compartments, b.sink.compartments);
  const br = (m) => m.params.blocks.filter((q) => /^bridge-\d/.test(q.id) && q.shape === 'prism').map((q) => q.pts.length); assert.notDeepEqual(br(a), br(b)); assert.ok(b.params.blocks.some((q) => q.id.startsWith('vent-trunk')) && !a.params.blocks.some((q) => q.id.startsWith('vent-trunk')));
});

test('每一艘的沉沒資料：靜止不漂；一枚魚雷打在艦首或艦尾不會馬上沉，打在輪機艙會斷', async () => {
  const F = makeFlood({ hz: 20 });
  for (const [id, P] of await plans()) {
    const sink = json(`packs/pacific/units/${id}/sink.json`); const hit = (z, sec) => { const s = F.create(sink, {}); if (z !== null) F.hole(s, { local: [-P.beam / 2, sink.knobs.torpY ?? -4.5, z] }); for (let i = 0; i < sec * 20 && s.dyingAt < 0; i++) F.step(s, 5000); return s; };
    const still = F.pose(hit(null, 60)); assert.ok(Math.abs(still.sink) < 0.05 && Math.abs(still.trim) < 0.005 && Math.abs(still.heel) < 0.005, `${id} 靜止時 ${JSON.stringify(still)}`);
    for (const z of [P.aimCells.bow[0], P.aimCells.stern.at(-1)]) assert.ok(hit(z, 60).dyingAt < 0, `${id} 一枚打在 ${z} 一分鐘內就沉`); assert.ok(hit(P.aimCells.mid[2], 240).dyingAt >= 0, `${id} 一枚打在輪機艙不會沉`);
  }
});
