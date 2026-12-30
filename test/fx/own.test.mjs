// 飛機散開時畫那一架自己的塊：接上去的那一刻不跳、放開不跳、模擬拿掉以後照著飛；沒有塊的退回通用外形。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { bitAt, kindsOf, makeWrecks, shatter, turned } from '../../engine/fx/draw/wrecks.js';
import { stream } from '../../engine/fx/rand.js';
import { impact, rig } from './rig.mjs';
const FIVE = { body: [0, 0.4, 0.1], nose: [0, 0, -2.5], tail: [0, 0.6, 3.8], wingL: [-3.3, 0, -0.8], wingR: [3.3, 0, -0.8] }, SEVEN = { ...FIVE, wingL: [-2.3, 0, -0.8], wingR: [2.3, 0, -0.8], wingLo: [-4.5, 0, -0.8], wingRo: [4.5, 0, -0.8] };
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), spin = (a, b) => 1 - Math.abs(a.reduce((s, v, i) => s + v * b[i], 0)), Q0 = [0.1, 0.3, 0.6, 0.735].map((v, _, l) => v / Math.hypot(...l));
/** 那一塊擺出來以後，整架的原點在哪：接在原位的話每一塊都一樣 */
const origin = x => { const d = turned(x.q, x.about.map(v => -v)); return x.p.map((v, i) => v + d[i]); };

test('名字對得上：五塊、七塊、噴射機首；少一塊就不用', () => {
  assert.deepEqual([kindsOf(FIVE, false).pieces, kindsOf(SEVEN, false).pieces], [5, 7]); assert.equal(kindsOf(FIVE, true).names.noseJet, 'nose'); assert.deepEqual([kindsOf(SEVEN, false).names.innerL, kindsOf(SEVEN, false).names.outerL], ['wingL', 'wingLo']);
  const { tail, ...four } = FIVE; assert.ok(tail); assert.equal(kindsOf(four, false), null); assert.equal(kindsOf(null, false), null);
});
test('斷開的那一刻，每一塊都還在整架原來的位置與姿態；之後各飛各的', () => {
  for (const at of [FIVE, SEVEN]) {
    const cut = kindsOf(at, false), all = makeWrecks(), w = shatter({ t: 0, p: [5, 400, 9], v: [0, -5, -105], q: Q0, lenM: 9, spanM: 11, pieces: cut.pieces, wet: true, level: 3, rnd: stream(3), floor: () => 0, own: { type: 'x', names: cut.names, at: cut.at, view: { parts: {} } } }); w.who = 1; all.add(w);
    assert.equal(all.draw(0, [0, 0, 0]), 0, '不該再畫通用外形'); assert.equal(all.loose.length, cut.pieces); assert.deepEqual(all.stat.own, 1); assert.deepEqual(all.loose.map(x => x.name).sort(), Object.keys(at).sort());
    for (const x of all.loose) { const o = x.name === 'body' ? x.p : origin(x); assert.ok(dist(o, [5, 400, 9]) < 1e-6 && spin(x.q, Q0) < 1e-9, `${x.name} ${o} ${x.q}`); }
    const was = all.loose.slice(); all.draw(2, [0, 0, 0]); assert.ok(all.loose.every(x => was.includes(x)), '同一塊要一直是同一份'); const far = Math.max(...all.loose.map(x => dist(x.p, all.loose[0].p))); assert.ok(far > 12, `${far}`);
  }
});
/** 一架真的在模擬裡飛著、翻著，被打中散開 */
function burst(own) {
  const shown = [], r = rig({ unit: () => ({ class: 'air', massKg: 2700, prop: {} }), hull: () => ({ size: { lo: [-5.5, -1.7, -3.6], hi: [5.5, 1.8, 5.5] }, zones: [], points: {} }), own: own && { of: own, show: l => { shown.length = 0; shown.push(...l.map(x => ({ ...x }))); } } });
  const u = { id: 4, unit: 'x', life: 'ok', pos: [0, 600, 0], prevPos: [0, 600, 0], rot: Q0, prevRot: Q0, vel: [0, -8, -100], zones: { nose: { state: 'ok', hpFrac: 0.5, fire: 0 } }, parts: { gear: 0.7 }, aux: {} }; r.units.set(4, u);
  const step = (evs = [], n = 1) => { for (let i = 0; i < n; i++) { u.prevPos = [...u.pos]; u.prevRot = u.rot; u.vel[1] -= 0.12; for (let k = 0; k < 3; k++) u.pos[k] += u.vel[k] / 60; const a = 0.02, q = u.rot; u.rot = [q[0] + a * q[1], q[1] - a * q[0], q[2] + a * q[3], q[3] - a * q[2]]; u.rot = u.rot.map(v => v / Math.hypot(...u.rot)); r.run(1 / 60, i ? [] : evs); } };
  const hit = () => { u.life = 'dying'; step([{ id: 1, kind: 'hit', target: 4, impact: impact({ at: [...u.pos], chargeKg: 6 }), data: {} }, { id: 2, kind: 'life', target: 4, data: { life: 'dying' } }]); }; step(); return { r, u, shown, step, hit };
}
test('跟著模擬走：散開那一格每一塊都貼在那一架身上；一塊一塊放開的時候也不跳', () => {
  const { r, u, shown, step, hit } = burst(() => FIVE); hit(); assert.equal(r.fx.broken(4), true); assert.equal(shown.length, 5);
  for (const x of shown) { const o = origin(x.name === 'body' ? { ...x, about: [0, 0, 0] } : x); assert.ok(dist(o, u.pos) < 0.6 && spin(x.q, u.rot) < 2e-3, `${x.name} ${o} / ${u.pos}`); }
  const loose = new Map(), w = () => new Map(shown.map(x => [x.name, x])); let last = w(), worst = 0, turn = 0; for (let i = 0; i < 60; i++) { step(); const now = w(); for (const [k, x] of now) { const v = dist(x.p, last.get(k).p) * 60; worst = Math.max(worst, v); turn = Math.max(turn, spin(x.q, last.get(k).q)); loose.set(k, v); } last = now; }
  assert.ok(worst < 175, `有一塊一格之內跳了，等於每秒 ${worst} 公尺`); assert.ok(turn < 0.02, `有一塊一格之內轉太多 ${turn}`); const body = last.get('body'); assert.ok(dist(body.p, u.pos) < 1e-6 && spin(body.q, u.rot) < 1e-9);
});
test('模擬拿掉那一架以後：塊繼續飛，受損與零件的角度停在斷開那一刻；機身交給墜毀的效果', () => {
  const { r, u, shown, step, hit } = burst(() => FIVE); hit(); step([], 30); u.zones.nose.hpFrac = 0; r.units.delete(4); r.run(0.1); const names = shown.map(x => x.name).sort(); assert.deepEqual(names, ['nose', 'tail', 'wingL', 'wingR']); assert.equal(shown[0].view.zones.nose.hpFrac, 0.5); assert.equal(shown[0].view.parts.gear, 0.7); assert.ok(shown.every(x => x.id === 4 && x.type === 'x'));
});
test('沒接、那一型沒切、塊湊不齊、演到一半被收走：都用通用外形，還是散成五塊', () => {
  for (const own of [undefined, () => null, () => ({ body: [0, 0, 0] })]) { const { r, shown, hit } = burst(own); hit(); assert.deepEqual([r.fx.stat.wrecks.live, r.fx.stat.wrecks.own, r.fx.stat.wrecks.bits, shown.length], [1, 0, 5, 0]); assert.ok(r.fx.cost.tris > 6000); }
  let have = true; const { r, shown, step, hit } = burst(() => (have ? FIVE : null)); hit(); assert.equal(r.fx.stat.wrecks.own, 1); have = false; step(); assert.deepEqual([r.fx.stat.wrecks.own, shown.length], [0, 0]); assert.equal(r.fx.stat.wrecks.live, 1);
});
test('換一段、倒回去：交給底座的塊跟著清空', () => { const { r, shown, hit } = burst(() => FIVE); hit(); assert.equal(shown.length, 5); r.fx.clear(); assert.equal(shown.length, 0); assert.equal(r.fx.broken(4), false); });
test('機身拖的火跟得上機身：往回問 0.03 秒，位置真的在後面', () => {
  const v = [0, 0, -100], follow = t => ({ p: [0, 300, v[2] * (t - 1)], q: [0, 0, 0, 1] }), w = shatter({ t: 0, p: [0, 300, 100], v, lenM: 9, wet: true, level: 3, rnd: stream(1), floor: () => 0, follow }), body = w.bits.find(b => b.kind === 'body'); assert.ok(Math.abs(bitAt(w, body, 1).p[2] - bitAt(w, body, 0.97).p[2] + 3) < 1e-6);
});
