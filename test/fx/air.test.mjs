// 飛機、對空、砲口、尾跡：解體 5 塊與 7 塊、三種入水、主砲壓海面、拖煙接得起來、資料沒有替身。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { gather } from '../../engine/fx/director/gather.js';
import { KINDS, PIVOT, WRECKS, bitAt, makeWrecks, shatter } from '../../engine/fx/draw/wrecks.js';
import { shapes } from '../../engine/fx/draw/wreckshape.js';
import { stream } from '../../engine/fx/rand.js';
import { DATA, rig } from './rig.mjs';
import { drawn } from './drawn.mjs';
const MINE = ['blast.beehive', 'blast.flak', 'blast.fuel', 'break.aircraft', 'break.crash', 'fire.aircraft', 'muzzle.gun', 'muzzle.main', 'muzzle.naval', 'smoke.aircraft', 'trail.flare', 'trail.rocket', 'trail.torpedo', 'trail.tracer'];
const broken = (o = {}) => shatter({ t: 0, p: [0, 400, 0], v: [0, -5, -105], lenM: 9, spanM: 12, wet: true, level: 3, rnd: stream(7), floor: () => 0, ...o }), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('這一組 14 個都到目標等級，不再是替身', () => { for (const id of MINE) { const f = DATA.table[id]; assert.equal(f.level, f.targetLevel, id); assert.ok(!f.flags?.proxy, id); } });
test('單引擎散成 5 塊、多引擎散成 7 塊；每一塊名字不重複、都有外形，自己的轉法不一樣', () => {
  const tri = shapes(); assert.ok(tri.idx.length % 3 === 0 && tri.idx.length > 3000); assert.ok([...tri.pos].every(Number.isFinite));
  for (const [pieces, jet] of [[5, false], [5, true], [7, false]]) {
    const w = broken({ pieces, jet }), names = w.bits.map(b => b.kind); assert.equal(names.length, pieces); assert.equal(new Set(names).size, pieces); for (const n of names) assert.ok(KINDS.includes(n) && PIVOT[n], n); assert.equal(names.includes('noseJet'), jet);
    const turn = w.bits.map(b => bitAt(w, b, 3).q.map(x => x.toFixed(3)).join()); assert.equal(new Set(turn).size, pieces, '有兩塊姿態一樣');
  }
});
test('斷開的那一刻還接在一起，之後越離越遠；翼掉得慢、機首機身掉得快；全部落在水面上就收掉', () => {
  const w = broken(), body = w.bits.find(b => b.kind === 'body'), gap = t => Math.max(...w.bits.map(b => dist(bitAt(w, b, t).p, bitAt(w, body, t).p)));
  assert.ok(gap(0) < 9 && gap(1) > gap(0.2) && gap(4) > gap(1) * 2, `${gap(0)} ${gap(1)} ${gap(4)}`);
  const hit = k => w.bits.find(b => b.kind === k).hit; for (const b of w.bits) { assert.ok(b.hit > 3 && b.hit < 40, `${b.kind} ${b.hit}`); const a = bitAt(w, b, b.hit - 1e-3).p, z = bitAt(w, b, b.hit + 1e-3).p; assert.ok(dist(a, z) < 1.5, `${b.kind} 落水那一刻跳了 ${dist(a, z)}`); } assert.ok(hit('wingL') > hit('body') && hit('wingR') > hit('nose'));
  const all = makeWrecks(); for (let i = 0; i < WRECKS + 3; i++) all.add(broken({ rnd: stream(i) })); assert.ok(all.list.length <= WRECKS); all.draw(70, [0, 0, 0]); assert.equal(all.list.length, 0);
});
test('給一樣的種子散得一樣；停住再跳到同一秒也一樣', () => { const a = broken(), b = broken(); for (const t of [0.1, 7, 2, 30]) assert.deepEqual(a.bits.map(x => bitAt(a, x, t)), b.bits.map(x => bitAt(b, x, t))); });

/** 演一次墜海，量水有多高、往前伸多遠、煙多黑 */
function crash(vel, how) {
  const scene = new Scene(), r = rig({ scene }), out = { high: 0, wide: 0, fwd: 0, fire: 0 }; r.cam.pos = [90, 15, 0]; r.run(1 / 60); r.fx.play('break.crash', [0, 0, 0], { seed: 5, dose: { massKg: 2700, vel, normal: [0, 1, 0], medium: 'surface', mat: 'water', how, fuelKg: 250 } });
  const pool = r.fx.stat; assert.ok(pool); for (let i = 0; i < 60; i++) { r.run(1 / 10, [], 30); const s = r.fx.stat; out.most = Math.max(out.most ?? 0, s.bits.live); out.towers = Math.max(out.towers ?? 0, s.solids.towers); out.pieces = Math.max(out.pieces ?? 0, s.wrecks.live); }
  return { ...out, rows: drawn(scene).join('') };
}
test('入水角度不同，演的東西不同：陡與中是水柱，淺的是擦水、機體散開', () => {
  const steep = crash([0, -150, -45], 'steep'), slant = crash([0, -75, -105], 'steep'), flat = crash([0, -18, -110], 'flat');
  assert.ok(steep.towers >= 2 && slant.towers >= 2 && steep.pieces === 0 && slant.pieces === 0); assert.ok(flat.pieces >= 1, '淺的要看得到飛機散開'); assert.notEqual(steep.rows, slant.rows); assert.notEqual(slant.rows, flat.rows);
});
test('散過的那一架墜海時不再散第二次；`broken` 說得出是哪一架', () => {
  const r = rig({ unit: () => ({ class: 'air', massKg: 2700 }) }), u = { id: 4, unit: 'x', life: 'dying', pos: [0, 200, 0], prevPos: [0, 200, 0], rot: [0, 0, 0, 1], vel: [0, -20, -100], zones: {}, parts: {}, aux: {} }; r.units.set(4, u); r.run(1 / 60); assert.equal(r.fx.broken(4), false);
  r.run(0.2, [{ id: 1, kind: 'hit', target: 4, impact: { at: [0, 200, 0], vel: [0, 0, 0], normal: [0, 1, 0], chargeKg: 6, weapon: 'x', result: 'burst', medium: 'skin', mat: 'steel', depthM: 0, radiusM: 5, seed: 1 }, data: {} }, { id: 2, kind: 'life', target: 4, data: { life: 'dying' } }]);
  assert.equal(r.fx.broken(4), true); assert.equal(r.fx.stat.wrecks.live, 1); u.life = 'gone'; r.run(0.3, [{ id: 3, kind: 'life', target: 4, data: { life: 'gone' } }]); assert.equal(r.fx.stat.wrecks.live, 1);
});
test('多引擎、翼展大的交代成 7 塊；有螺旋槳的不是噴射機首', () => {
  const cues = unit => { const u = { id: 1, unit: 'x', life: 'dying', pos: [0, 200, 0], vel: [0, 0, -90], rot: [0, 0, 0, 1], zones: {} }, snap = { units: new Map([[1, u]]), shots: new Map(), t: 0, step: 0 }, evs = [{ id: 1, step: 0, kind: 'hit', target: 1, impact: { chargeKg: 9, result: 'burst', at: [0, 200, 0], vel: [0, 0, 0], normal: [0, 1, 0], medium: 'skin', mat: 'steel' }, data: {} }, { id: 2, step: 0, kind: 'life', target: 1, data: { life: 'dying' } }]; return gather(evs, snap, { defaults: DATA.defaults, unit: () => unit, hull: () => ({ size: { lo: [-16, -2, -11], hi: [16, 3, 12] }, zones: [] }), weapon: () => null, land: () => false }).find(c => c.id === 'break.aircraft').dose; };
  const big = cues({ class: 'air', prop: {}, engines: [{}, {}] }), one = cues({ class: 'air', prop: {}, engines: [{}] }), fast = cues({ class: 'air', engines: [{}, {}] }); assert.deepEqual([big.pieces, one.pieces, fast.pieces], [7, 5, 5]); assert.deepEqual([big.jet, fast.jet], [false, true]); assert.deepEqual([big.sizeM, big.spanM], [23, 32]);
});
test('主砲齊射在海面壓出白印：砲口低有、砲口很高沒有', () => {
  const go = y => { const r = rig(); r.cam.pos = [80, 30, 80]; r.run(1 / 60); for (const z of [-3, 0, 3]) r.fx.play('muzzle.main', [0, y, z], { seed: 3 + z, dose: { calMm: 406, normal: [0.95, 0.3, 0], vel: [0, 0, 0], medium: 'air', mat: 'steel' } }); r.run(0.5, [], 30); return r.fx.stat.decals?.live ?? r.fx.stat.marks?.live ?? r.fx.stat.decals; };
  assert.ok(go(12) >= 9, `${go(12)}`); assert.ok(!go(200), `${go(200)}`);
});
test('沒有火的樣子不照亮周圍：墜海不亮，墜地有火才亮；熱焰彈只照身邊幾公尺', () => {
  const top = (id, dose, sec = 0.3) => { const r = rig(); r.cam.pos = [90, 15, 0]; r.run(1 / 60); r.fx.play(id, [0, dose.medium === 'air' ? 200 : 0, 0], { seed: 5, dose }); let most = 0, far = 0; for (let i = 0; i < 10; i++) { r.run(sec / 10); const [l] = r.lamps; if (l.intensity > most) { most = l.intensity; far = l.distance; } } return { most, far }; };
  const fall = { massKg: 2700, normal: [0, 1, 0], fuelKg: 250 }, sea = { ...fall, medium: 'surface', mat: 'water' };
  assert.equal(top('break.crash', { ...sea, vel: [0, -150, -45], how: 'steep' }).most, 0); assert.equal(top('break.crash', { ...sea, vel: [0, -18, -110], how: 'flat' }).most, 0); assert.ok(top('break.crash', { ...fall, medium: 'ground', mat: 'soil', vel: [0, -100, -45], how: 'steep' }).most > 0);
  const f = top('trail.flare', { vel: [20, -6, -75], medium: 'air', mat: 'none' }); assert.ok(f.most > 0 && f.far <= 60, JSON.stringify(f));
});
