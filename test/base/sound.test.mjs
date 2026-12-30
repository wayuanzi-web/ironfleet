import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VOICES, makeMix } from '../../engine/base/sound/mix.js';
import { BUILTIN, loops, spin, synth } from '../../engine/base/sound/synth.js';
const O = { x: 0, y: 0, z: 0 }, near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} ≠ ${b}`);
function rig(cap = [32, 16], sec = 2) {
  const log = [], outs = []; let t = 0; const mix = makeMix({ cap, start: v => { const o = { id: v.id, at: t, set: null, stopped: false }; outs.push(o); log.push([v.id, +t.toFixed(3)]); return { sec: v.loop ? Infinity : sec, out: { set: (...a) => { o.set = a; }, stop: () => { o.stopped = true; } } }; } });
  return { mix, log, outs, run(s, o = {}) { let r; const n = Math.round(s * 60); for (let i = 0; i < n; i++) { const rate = o.rate ?? 1; t += rate / 60; r = mix.frame({ ear: O, right: { x: 1, y: 0, z: 0 }, water: false, t, rate, dt: 1 / 60, own: 1, where: () => null, spin: () => 1, ...o }); } return r; }, get t() { return t; } };
}
test('晚到：3 公里外的爆炸在 8.8 秒後出現；水下用水裡的音速；30 秒追不上就丟掉', () => {
  const r = rig(); r.mix.play('blast.l', { at: [3000, 0, 0] }, { t: 0, own: 1, blast: true }); r.run(12); near(r.log[0][1], 3000 / 340, 0.05);
  const w = rig(); w.mix.play('blast.l', { at: [3000, 0, 0] }, { t: 0, own: 1, blast: true }); w.run(5, { water: true }); near(w.log[0][1], 2, 0.05);
  const f = rig(); f.mix.play('blast.l', { at: [20000, 0, 0] }, { t: 0, own: 1, blast: true }); f.run(70); assert.equal(f.log.length, 0); assert.equal(f.mix.waiting, 0);
});
test('一次丟 200 個爆炸：四檔都不超過上限，警告與自己的砲還在，留下來的是近的', () => {
  for (const [tier, cap] of Object.entries(VOICES)) { const r = rig(cap, 60); r.mix.play('alert.lock', { bus: 'alert', loop: true }, { t: 0, own: 1 }); r.mix.play('gun.l', { follow: 1, loop: true }, { t: 0, own: 1 }); for (let i = 0; i < 200; i++) r.mix.play(`b${i}`, { at: [2000 - i * 10, 0, 0] }, { t: 0, own: 1, blast: true, near: 100 });
    let top = 0; for (let k = 0; k < 480; k++) { r.run(1 / 60, { where: () => O }); assert.ok(r.mix.active <= cap[0] && r.mix.blasts <= cap[1], tier); top = Math.max(top, r.mix.blasts); } assert.equal(top, cap[1]); const l = r.mix.list(); assert.ok(l.includes('alert.lock') && l.includes('gun.l')); assert.ok(l.includes('b199') && !l.includes('b0')); }
});
test('快轉：2 倍以上爆炸併成隆隆聲、引擎不變調；4 倍以上只剩警告與介面音', () => {
  const r = rig(); r.mix.play('eng', { follow: 1, loop: true }, { t: 0, own: 1 }); for (let i = 0; i < 20; i++) r.mix.play('b', { at: [10, 0, 0] }, { t: 0, own: 1, blast: true }); r.run(1, { rate: 2, where: () => O }); assert.deepEqual(r.log.map(x => x[0]), ['eng', 'rumble']); assert.equal(r.outs[0].set[3], 1);
  r.mix.play('alert.x', { bus: 'alert' }, { t: r.t, own: 1 }); r.mix.play('ui.key', {}, { t: r.t, own: 1 }); r.mix.play('far', { at: [50, 0, 0] }, { t: r.t, own: 1, blast: true }); const s = r.run(0.5, { rate: 8, where: () => O }); assert.ok(s.mute && s.alert); assert.deepEqual(r.mix.list().sort(), ['alert.x', 'eng', 'ui.key']); assert.equal(r.outs[0].set[0], 0); assert.ok(!r.log.some(x => x[0] === 'far'));
});
test('放慢：音效跟著低、最低 0.7，警告不變；停住就停在原處，繼續接著放', () => {
  const r = rig([32, 16], 1); r.mix.play('a', { at: [1, 0, 0] }, { t: 0, own: 1 }); r.mix.play('w', { bus: 'alert' }, { t: 0, own: 1 }); r.run(0.1); r.run(1 / 60, { rate: 0.8 }); assert.equal(r.outs[0].set[3], 0.8); assert.equal(r.outs[1].set[3], 1); r.run(1 / 60, { rate: 0.3 }); assert.equal(r.outs[0].set[3], 0.7);
  r.run(5, { rate: 0 }); assert.equal(r.outs[0].set[3], 0); assert.ok(r.mix.list().includes('a')); r.run(1); assert.ok(!r.mix.list().includes('a'));
});
test('左右、遠近、經過時的高低音；單位沒了引擎聲跟著停；換段全收', () => {
  const r = rig(); let x = -500; const where = id => (id === 2 && x < 900 ? { x, y: 0, z: 0 } : null); r.mix.play('jet', { follow: 2, loop: true }, { t: 0, own: 1, near: 100 }); r.run(2 / 60, { where }); x += 200 / 60; r.run(1 / 60, { where }); const o = r.outs[0]; assert.ok(o.set[1] < -0.5 && o.set[3] > 1.2); const far = o.set[0]; x = 0; r.run(1 / 60, { where }); x = 50; r.run(1 / 60, { where }); x += 200 / 60; r.run(1 / 60, { where }); assert.ok(o.set[1] > 0.5 && o.set[3] < 0.8 && o.set[0] > far * 2); x = 1000; r.run(1 / 60, { where }); assert.ok(o.stopped);
  r.mix.play('z', { at: [9000, 0, 0] }, { t: r.t, own: 1 }); r.mix.clear(); assert.equal(r.mix.waiting + r.mix.active, 0);
});
test('合成：不爆音、同一份配方每次一樣、會一直響的頭尾接得起來、引擎照轉速變', () => {
  const all = { ...BUILTIN, p: { kind: 'piston', cyl: 14, rpm: [800, 2700], blades: 3, growl: 0.6, whine: 0.1 }, j: { kind: 'jet' }, h: { kind: 'hum' } };
  for (const [k, r] of Object.entries(all)) { const w = synth(r, 22050, k); let p = 0, e = 0, step = 0; for (let i = 0; i < w.length; i++) { assert.ok(Number.isFinite(w[i])); p = Math.max(p, Math.abs(w[i])); e += w[i] ** 2; if (i) step = Math.max(step, Math.abs(w[i] - w[i - 1])); } assert.ok(p <= 1 && p > 0.3, `${k} ${p}`); assert.ok(Math.sqrt(e / w.length) > 0.02, k); if (loops(r) && r.kind !== 'beep') assert.ok(Math.abs(w[0] - w[w.length - 1]) <= step, k); }
  assert.deepEqual(synth(BUILTIN['blast.s'], 8000, 'q'), synth(BUILTIN['blast.s'], 8000, 'q')); near(spin(all.p, 1), 1.25, 1e-9); near(spin(all.p, 0), 800 / 2160, 1e-9);
});
test('濾波門檻：交了 cut 就用比較低的那一個；沒交的和底座照距離算的一樣', () => {
  const at = (d, k, o) => { const r = rig(); r.mix.play('a', { at: [d, 0, 0] }, { t: -30, own: 1, ...k }); r.run(1 / 60, o); return r.outs[0].set[2]; };
  assert.equal(at(900, {}), 10000); assert.equal(at(900, { cut: 700 }), 700); assert.equal(at(900, { cut: 15000 }), 10000); assert.equal(at(900, { cut: 700 }, { water: true }), 700); assert.equal(at(900, { cut: 5000 }, { water: true }), 900); assert.equal(at(900, {}, { water: true }), 900);
});
