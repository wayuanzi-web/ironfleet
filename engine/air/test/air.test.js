// 定翼機接上真的戰場核心：電腦平飛、照命令轉向、坐進與離開、撞地、存檔、兩架同飛。飛機是隨便定的數字，不是哪一型。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixedWing as W } from '../index.js';
import { fly as body, look, move, open as openBody } from '../body.js';
import { wrap } from '../../core/geom.js';
import { BEHAVIORS, SPECS, group, island, setup } from '../../core/test/fakes.js';
import { open, run, unit } from '../../core/test/lab.js';

export const JET = { class: 'air', move: [{ kind: 'fixed-wing', params: { massKg: 16000, areaM2: 45, thrustMilN: 110000, thrustMaxN: 170000, maxG: 7.5, rollRate: 3, cruise: 220 } }], size: { lo: [-6, -2, -8], hi: [6, 2, 8] }, zones: [], sensors: [], seats: [{ seat: 'air', preset: 'fighter', takeover: true }] };
const PARTS = { behaviors: { ...BEHAVIORS, 'fixed-wing': W } }, tables = (jet = JET) => ({ ...setup().tables, units: { ...SPECS, jet } });
const SIT = { unit: 2, seat: 'air', preset: 'fighter', assists: ['pullup.auto'], turnFeel: 'arcade' };
/** 一艘船在遠方，玩家那一架在 (0, 1500, 6000) 往北飛 */
const start = (x = {}, p = {}, jet = JET) => open({ tables: tables(jet), groups: [group('bb', 'red', 'hull', [0, 0, -39000])], role: { start: { at: [0, 1500, 6000], hdg: 0, speed: 220 } }, ...x }, { ...PARTS, ...p });
const bank = (u) => { const [x, y, z, w] = u.rot; return Math.atan2(-2 * (x * y + w * z), 1 - 2 * (x * x + z * z)); };
const DEG = 180 / Math.PI;

test('沒有命令：電腦接手平飛，一分鐘後高度、航向、速度都還在', () => {
  const b = start(); run(b, 60); const u = unit(b, 2);
  assert.ok(Math.abs(u.pos[1] - 1500) < 15, `高度 ${u.pos[1]}`); assert.ok(Math.abs(Math.atan2(u.vel[0], -u.vel[2])) * DEG < 1); assert.ok(Math.abs(Math.hypot(...u.vel) - 220) < 5, `速度 ${Math.hypot(...u.vel)}`); assert.ok(Math.abs(bank(u)) * DEG < 2);
});
test('照命令轉向：往目的地轉、爬到命令的高度、維持命令的速度；左右對稱', () => {
  for (const s of [1, -1]) {
    const b = start(); b.command({ to: 'pilot', do: 'goto', at: [s * 20000, 0, 6000], alt: 2500, speed: 200 }); let most = 0; run(b, 45, (g) => { const u = unit(g, 2); if (u) most = Math.max(most, Math.abs(bank(u))); });
    const u = unit(b, 2), to = Math.atan2(s * 20000 - u.pos[0], u.pos[2] - 6000); assert.ok(Math.abs(wrap(Math.atan2(u.vel[0], -u.vel[2]) - to)) * DEG < 3, `航向 ${Math.atan2(u.vel[0], -u.vel[2]) * DEG}`);
    assert.ok(Math.abs(u.pos[1] - 2500) < 60, `高度 ${u.pos[1]}`); assert.ok(Math.abs(Math.hypot(...u.vel) - 200) < 8, `速度 ${Math.hypot(...u.vel)}`); assert.ok(most * DEG > 30 && most * DEG < 80);
  }
});
test('守著一點：繞圈，不飛走、不掉下去', () => {
  const b = start(); b.command({ to: 'pilot', do: 'hold', at: [0, 1500, 0] }); run(b, 90); let far = 0, low = 1e9; run(b, 60, (g) => { const u = unit(g, 2); far = Math.max(far, Math.hypot(u.pos[0], u.pos[2])); low = Math.min(low, u.pos[1]); }); assert.ok(far < 5000, `最遠 ${far}`); assert.ok(low > 1300);
});
test('坐進去、離開：位置、速度、姿態、油門都接得上；離開後照原來的命令飛', () => {
  const b = start(); b.command({ to: 'pilot', do: 'goto', at: [30000, 0, 6000] }); run(b, 3); let was = null, jump = 0, dv = 0, thr = 0; const watch = (g) => { const u = unit(g, 2), v = { pos: [...u.pos], vel: [...u.vel], bank: bank(u), thr: u.aux.throttle }; if (was) { jump = Math.max(jump, Math.abs(wrap(v.bank - was.bank))); dv = Math.max(dv, Math.hypot(...v.vel.map((x, i) => x - was.vel[i]))); thr = Math.max(thr, Math.abs(v.thr - was.thr)); assert.ok(Math.hypot(...v.pos.map((x, i) => x - was.pos[i])) < 5); } was = v; };
  run(b, 1, watch); assert.equal(b.sit(SIT), ''); run(b, 1 / 60, watch); assert.equal(b.act('steer', { as: 'stick', x: -127, y: 0 }), ''); run(b, 3, watch); b.leave(); run(b, 3, watch);
  assert.ok(jump * DEG < 3.2, `一步最多滾 ${jump * DEG} 度`); assert.ok(dv < (7.5 + 1.15 * 6.5) * 9.81 / 60, `一步速度最多差 ${dv}`); assert.ok(thr < 0.05, `油門一步差 ${thr}`);
  run(b, 40); const u = unit(b, 2); assert.ok(Math.abs(wrap(Math.atan2(u.vel[0], -u.vel[2]) - Math.PI / 2)) * DEG < 25);
});
test('急轉加成：電腦照兵器表的 ai.push，0 就全程沒有，1 就轉得比較快', () => {
  const turned = (push) => { const b = start({}, {}, { ...JET, ai: { push } }); b.command({ to: 'pilot', do: 'goto', at: [0, 0, 39000], alt: 1500 }); run(b, 8); const u = unit(b, 2); return Math.abs(Math.atan2(u.vel[0], -u.vel[2])) * DEG; }; const a = turned(0), c = turned(1); assert.ok(c > a * 1.2, `${a} → ${c}`);
  const s = W.create({ spec: JET, at: [0, 1500, 0], hdg: 0, speed: 220, initial: {}, carried: null, tables: {}, rng: [] }); for (const hdg of [0, 1, 3, -2]) assert.equal(Math.abs(W.control(s, { hdg, alt: 1500, speed: 220 }, null).move.push), 0);
  // 同樣的坡度與 G、同樣的 push，不管是誰填的，轉得一樣快
  const spin = (by) => { const q = openBody({ spec: JET, at: [0, 3000, 0], hdg: 0, speed: 230 }); for (let i = 0; i < 600; i++) { look(q); body(q, move({ bank: 1.2, n: 1 / Math.cos(1.2), push: by, throttle: 0.85 }), 1 / 120); } return look(q).track; }; assert.ok(spin(1) > spin(0) * 1.2);
});
test('自動拉起：開著推到底也不會撞海；關掉就會，說得出是撞的', () => {
  const dive = (assists) => { const b = start({ role: { start: { at: [0, 700, 6000], hdg: 0, speed: 230 } } }); b.sit({ ...SIT, assists }); b.step(1); assert.equal(b.act('steer', { as: 'stick', x: 0, y: -127 }), ''); let low = 1e9; const ev = run(b, 15, (g) => { const u = unit(g, 2); if (u) low = Math.min(low, u.pos[1]); }); return { low, ev }; };
  const on = dive(['pullup.auto']), off = dive([]); assert.ok(on.low > 10, `最低 ${on.low}`); assert.ok(!on.ev.some((e) => e.kind === 'player-lost')); const lost = off.ev.find((e) => e.kind === 'player-lost'); assert.ok(lost, '沒有撞海'); assert.equal(lost.cause, 'crash');
});
test('電腦飛向山也過得去', () => { const b = start({ role: { start: { at: [0, 60, 6000], hdg: 0, speed: 220 } } }, { world: island }); b.command({ to: 'pilot', do: 'goto', at: [0, 0, -20000], alt: 60 }); const ev = run(b, 60); assert.ok(unit(b, 2).pos[2] < -4000); assert.ok(!ev.some((e) => e.kind === 'player-lost' || e.data?.life === 'gone')); });
test('存了再還原，接著飛一個位元都不差：電腦開、有人坐著都一樣', () => {
  for (const sat of [false, true]) {
    const b = start(); b.command({ to: 'pilot', do: 'goto', at: [20000, 0, 0], alt: 900 }); if (sat) { b.sit(SIT); b.step(1); assert.equal(b.act('steer', { as: 'stick', x: 90, y: -60 }), ''); } run(b, 4); const c = b.core.restoreBattle(b.save(), b.rules); assert.equal(typeof c, 'object', String(c)); run(b, 20); run(c, 20); assert.equal(c.hash(), b.hash());
  }
});
test('兩架同飛，和各自單飛完全相同：沒有共用的狀態', () => {
  const one = (hdg) => W.create({ spec: JET, at: [0, 1500, 0], hdg, speed: 220, initial: {}, carried: null, tables: {}, rng: [] }), sea = { height: () => -30 };
  const go = (s, x, y, i) => { if (i === 0) W.toFine(s); const c = W.guard(s, W.fromActions(s, { held: { steer: { as: 'stick', x, y } }, edges: i === 100 ? [{ a: 'special', v: 'stunt' }] : [], target: null }, ['pullup.auto'], sea), sea, true); W.step(s, c, sea, 0, 2); W.step(s, c, sea, 1, 2); };
  const a = one(0), b = one(2), a1 = one(0), b1 = one(2); for (let i = 0; i < 900; i++) { go(a, 100, -90, i); go(b, -60, 40, i); } for (let i = 0; i < 900; i++) go(a1, 100, -90, i); for (let i = 0; i < 900; i++) go(b1, -60, 40, i); assert.deepEqual(a, a1); assert.deepEqual(b, b1);
});
test('步長 1/60 和 1/120：同一段操縱量差多少，列出來', (t) => {
  const go = (dt) => { const s = openBody({ spec: JET, at: [0, 3000, 0], hdg: 0, speed: 230 }); for (let i = 0; i < 10 / dt; i++) body(s, move(i * dt < 1 ? { throttle: 0.85 } : { bank: 1.2, n: 1 / Math.cos(1.2), throttle: 0.85, rollFirst: true }), dt); return s; }; const a = go(1 / 60), b = go(1 / 120), d = Math.hypot(...a.pos.map((v, i) => v - b.pos[i]));
  t.diagnostic(`急轉 9 秒：位置差 ${d.toFixed(2)} 公尺，速度差 ${Math.hypot(...a.vel.map((v, i) => v - b.vel[i])).toFixed(3)} 公尺／秒`); assert.ok(d < 25);
});
test('兩種手感、掃射速度、減速板、跟著附近敵機', () => {
  const sea = { height: () => -30 }, make = () => { const s = W.create({ spec: JET, at: [0, 1500, 0], hdg: 0, speed: 230, initial: {}, carried: null, tables: {}, rng: [] }); W.toFine(s); s.hand.since = -1; return s; }, turnedBy = (feel) => { const s = make(); for (let i = 0; i < 480; i++) { const c = W.guard(s, W.fromActions(s, { held: { steer: { as: 'stick', x: 127, y: 0 } }, edges: [], target: null, feel }, [], sea), sea, true); W.step(s, c, sea, 0, 2); W.step(s, c, sea, 1, 2); } return look(s.body).track; }; assert.ok(turnedBy('arcade') > turnedBy('real') * 1.3); assert.equal(turnedBy(undefined), turnedBy('arcade'));
  const s = make(), one = (edges = []) => { const c = W.guard(s, W.fromActions(s, { held: {}, edges, target: null }, [], sea), sea, true); W.step(s, c, sea, 0, 2); W.step(s, c, sea, 1, 2); }, key = (a) => { const o = {}; W.keys(s, a, o); return o; }; one([{ a: 'power.strafe', v: 'on' }]); assert.deepEqual(key('power.strafe'), { why: '', on: true, next: 'off' }); for (let i = 0; i < 1800; i++) one(); assert.ok(Math.abs(look(s.body).V - 180) < 6, `掃射速度 ${look(s.body).V}`);
  one([{ a: 'power.up', v: 0.9 }]); assert.equal(key('power.strafe').on, false); assert.equal(s.body.thr, 0.9); one([{ a: 'brake.air' }]); assert.equal(key('brake.air').on, true);
  const pull = (iff) => { const p = make(), ai = { goal: { kind: 'none', y: 0, speed: NaN, hdg: NaN }, index: 0 }; for (let i = 0; i < 60; i++) { if (i % 6 === 0) W.think(p, ai, [{ id: 1, iff, pos: [60, 1500, -1500], vel: [0, 0, -200], bearingOnly: false }], sea); const c = W.fromActions(p, { held: { steer: { as: 'stick', x: 40, y: 0 } }, edges: [], target: null }, [], sea); W.step(p, c, sea, 0, 2); W.step(p, c, sea, 1, 2); } return look(p.body).bank; }; assert.equal(pull('friend'), pull(undefined)); assert.ok(Math.abs(pull('enemy') - pull('friend')) > 0.02);
});
test('每一個動作都說得出現在的樣子；特技不能做時有原因', () => {
  const b = start(); b.sit(SIT); run(b, 2); const k = b.snapshot().player.keys; for (const a of W.actions) assert.ok(k[a], `少了 ${a}`); for (const a of ['power.auto', 'power.strafe', 'brake.air']) { assert.equal(k[a].on, false); assert.equal(k[a].next, 'on'); }
  const s = W.create({ spec: JET, at: [0, 1500, 0], hdg: 0, speed: 90, initial: {}, carried: null, tables: {}, rng: [] }), o = {}; W.keys(s, 'special:stunt', o); assert.equal(o.why, 'stunt-slow');
});
test('改平和特技從核心送得進來：按改平就放平；按特技會多轉一圈，做完還能再改平', () => {
  const b = start(); b.sit(SIT); run(b, 1.5); assert.equal(b.act('steer', { as: 'direct', x: 127, y: 0 }), ''); run(b, 0.6); b.act('steer', undefined, true); run(b, 0.2); assert.ok(Math.abs(bank(unit(b, 2))) > 0.5, '有歪');
  assert.equal(b.act('auto', 'level'), ''); run(b, 4); assert.ok(Math.abs(bank(unit(b, 2))) * DEG < 3, `改平 ${bank(unit(b, 2)) * DEG}`);
  assert.equal(b.act('special', 'stunt'), ''); run(b, 0.2); assert.equal(b.snapshot().player.keys['special:stunt'].why, 'stunt-wait'); let sum = 0, was = bank(unit(b, 2)), up = 1; run(b, 6, (g) => { const u = unit(g, 2), v = bank(u); sum += Math.abs(wrap(v - was)); was = v; up = Math.min(up, 1 - 2 * (u.rot[0] ** 2 + u.rot[2] ** 2)); }); assert.ok(sum > Math.PI || up < -0.5, `沒有做特技：滾 ${sum}，最翻 ${up}`);
});
test('二十五架飛機一起飛：每一步的時間', (t) => {
  const b = start({ groups: [group('bb', 'red', 'hull', [0, 0, -39000]), ...[0, 1, 2].map((i) => group('g' + i, i % 2 ? 'red' : 'blue', 'jet', [i * 3000, 1200, 0], { count: 8, speed: 220, order: { to: 'g' + i, do: 'hold', at: [i * 3000, 1200, 0] } }))] }); run(b, 2); const t0 = performance.now(); run(b, 10); t.diagnostic(`平均每步 ${((performance.now() - t0) / 600).toFixed(3)} 毫秒（這台機器，25 架）`);
});
