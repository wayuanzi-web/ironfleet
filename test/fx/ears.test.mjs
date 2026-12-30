// 聲音與震動接上真的底座混音（只是不出聲）：到達時間、名額、合併、開關、提示音、警告壓低用的名額。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { AIR, VOICES, WATER, makeMix } from '../../engine/base/sound/mix.js';
import { makeCamera } from '../../engine/base/draw/camera.js';
import { RECIPES } from '../../engine/fx/index.js';
import { synth } from '../../engine/base/sound/synth.js';
import { DATA, TIERS, impact, rig } from './rig.mjs';
import limits from '../../engine/core/limits.json' with { type: 'json' };
const H = DATA.scale.hear, FRAME = 1 / 60;
/** 特效 → 真的混音。`log`＝哪一格真的開始響 */
function live(o = {}) {
  const log = [], outs = []; let r; const mix = makeMix({ cap: o.cap ?? [64, 32], start: v => { const x = { id: v.id, at: r.snap.t, prio: v.prio, set: null }; log.push(x); outs.push(x); return { sec: v.loop ? Infinity : RECIPES[v.id].sec ?? 1.5, out: { set: (...a) => { x.set = a; }, stop() {} } }; } });
  const sound = { play: (id, p, k = {}) => { const c = RECIPES[id]; return mix.play(id, p, { t: k.t ?? r.snap.t, own: null, blast: k.blast, near: c.near, base: c.gain, loop: p.loop, cut: k.cut }); } };
  r = rig({ sound, ...o }); const vec = p => ({ x: p[0], y: p[1], z: p[2] });
  const go = (sec, evs = []) => { let most = 0; for (let i = 0, n = Math.round(sec * 60); i < n; i++) { r.run(FRAME, i ? [] : evs); mix.frame({ ear: vec(r.cam.pos), right: { x: 1, y: 0, z: 0 }, water: r.cam.medium === 'water', t: r.snap.t, rate: r.snap.rate, dt: FRAME, own: null, where: () => null, spin: () => 1 }); o.each?.(r); most = Math.max(most, mix.blasts); } return most; };
  return { r, mix, log, go };
}
const boom = (o = {}) => ({ id: 1, kind: 'miss', shot: 1, impact: impact(o) }), first = l => Math.min(...l.log.map(x => x.at));

test('到達時間＝距離÷音速，差不到一格；3 秒以後的也照樣晚', () => {
  for (const d of [50, 340, 1000, 3000, 6000]) { const l = live(); l.r.cam.pos = [d, 0, 0]; l.go(d / AIR + 1, [boom({ chargeKg: 1000 })]); const born = FRAME * 0.5, late = first(l) - born - d / AIR; assert.ok(late >= -1e-9 && late <= FRAME + 1e-9, `${d} 公尺差 ${late * 60} 格`); }
});
test('聽的人一直在動：到達的那一刻，音波剛好走到他那裡', () => { let hit = null; const l = live({ each: r => { r.cam.pos[0] += 250 * FRAME; if (hit === null && l.log.length) hit = [r.snap.t, r.cam.pos[0] - 250 * FRAME]; } }); l.r.cam.pos = [500, 0, 0]; l.go(9, [boom()]); assert.ok(Math.abs((hit[0] - FRAME / 2) * AIR - hit[1]) <= AIR * FRAME + 1e-6, JSON.stringify(hit)); });
test('震動和聲音同一格到；先亮、後響、後晃', () => { const l = live({ each: r => { at ??= r.shakes.length ? r.snap.t : null; } }); let at = null; l.r.cam.pos = [150, 0, 0]; l.go(FRAME, [boom()]); assert.ok(l.r.lamps[0].intensity > 0); assert.equal(l.log.length + l.r.shakes.length, 0); l.go(2); assert.equal(at, first(l)); });
test('水下：照水裡的音速；兩聲的間隔＝氣泡脹縮一次；聽水面上的只剩一聲悶的', () => {
  const go = (medium, depthM, kg) => { const l = live(); l.r.cam.pos = [900, -40, 0]; l.r.cam.medium = 'water'; l.go(4, [boom({ medium, depthM, chargeKg: kg, mat: 'water', weapon: 'depth', at: [0, -depthM, 0], fx: 'blast.depth' })]); return l.log; };
  const a = go('under', 30, 130), b = go('under', 120, 130), w = DATA.scale.water, T = (kg, m) => w.bubbleT * Math.cbrt(kg) / (m + w.airM) ** (5 / 6); assert.deepEqual(a.map(x => x.id), ['fx-click', 'fx-thump']); assert.ok(Math.abs(a[0].at - Math.hypot(900, 10) / WATER) <= FRAME * 1.5);
  assert.ok(Math.abs(a[1].at - a[0].at - T(130, 30)) <= FRAME + 1e-9); assert.ok(b[1].at - b[0].at < a[1].at - a[0].at, '越深越短'); const up = go('surface', 0, 130); assert.equal(up.length, 1); assert.ok(up[0].set[2] <= 250);
});
test('同一顆彈在空中、水面、水下、地面、艙裡：聽起來是不同的組合', () => {
  const got = [['air', 'none', 0], ['surface', 'water', 0], ['under', 'water', 20], ['ground', 'soil', 0], ['inside', 'steel', 3]].map(([medium, mat, depthM]) => { const l = live(); l.r.cam.pos = [60, 5, 0]; l.go(6, [boom({ medium, mat, depthM, fx: 'blast.he' })]); return l.log.map(x => x.id + (x.set ? Math.round(x.set[2]) : '')).join(); });
  assert.equal(new Set(got).size, 5, got.join('\n'));
});
test('四個畫質檔：名額和底座的一樣；同時一大群也不超過，玩家打的那一顆四層都在', () => {
  for (const [tier, t] of Object.entries(TIERS)) {
    assert.equal(limits.view.tiers[tier].fx.voices, VOICES[tier][1]); const l = live({ tier: { ...t, voices: VOICES[tier][1] }, cap: VOICES[tier] }); l.r.cam.pos = [0, 5, 60];
    const evs = Array.from({ length: 60 }, (_, i) => ({ id: i, kind: 'miss', shot: i, hand: i === 40, impact: impact({ at: i === 40 ? [0, 0, 0] : [i * 60 - 1800, 0, -40 * i], seed: i }) })); const most = l.go(12, evs); assert.ok(most <= VOICES[tier][1], `${tier} ${most}`);
    const mine = l.log.filter(x => x.prio === 3); assert.deepEqual(mine.map(x => x.id).sort(), ['fx-bits-steel', 'fx-blast-l', 'fx-crack-l', 'fx-tail-l'], tier);
  }
});
test('玩家自己一口氣丟二十顆，也不超過名額', () => { const l = live({ tier: { ...TIERS.low, voices: 8 }, cap: VOICES.low }); l.r.cam.pos = [0, 5, 300]; let most = 0; for (let i = 0; i < 20; i++) most = Math.max(most, l.go(0.12, [{ id: i, kind: 'miss', shot: i, hand: true, impact: impact({ at: [i * 30, 0, 0], seed: i }) }])); assert.ok(Math.max(most, l.go(5)) <= 8 && most > 4, `${most}`); assert.ok(l.r.fx.stat.ears.merged > 0); });
test('遠方很多個：併成隆隆聲，第一聲還是準時', () => {
  const l = live(); l.r.cam.pos = [0, 5, 4000]; l.go(16, Array.from({ length: 40 }, (_, i) => ({ id: i, kind: 'miss', shot: i, impact: impact({ at: [(i % 8) * 260 - 910, 0, -Math.floor(i / 8) * 260], seed: i }) }))); const far = l.log.filter(x => x.id === 'fx-far'); assert.ok(far.length >= 1 && far.length <= 4, `${far.length}`); assert.ok(l.log.length < 20, `${l.log.length} 個聲源`);
  assert.ok(first(l) >= 4000 / AIR && first(l) < Math.hypot(4000, 130) / AIR + 0.1); assert.ok(l.r.fx.stat.ears.merged > 25); assert.ok(far.every(x => x.set[0] > 0 && x.set[0] <= 1.2));
});
test('一整串炸彈：每一顆都有體，尾只留一條', () => { const l = live(); l.r.cam.pos = [0, 5, 200]; for (let i = 0; i < 6; i++) l.go(0.15, [{ id: i, kind: 'miss', shot: i, impact: impact({ at: [i * 30, 0, 0], medium: 'ground', mat: 'soil', seed: i }) }]); l.go(3); assert.equal(l.log.filter(x => x.id === 'fx-blast-l').length, 6); assert.equal(l.log.filter(x => x.id === 'fx-tail-l').length, 1); });
test('命中提示音：和事件同一格，不等爆炸聲；四種結果四種聲音；近失、不是自己按的都沒有；關得掉', () => {
  const hit = (result, x = {}) => ({ id: 1, kind: 'hit', hand: true, target: 5, shot: 1, impact: impact({ result }), ...x }), go = (evs, o) => { const l = live(o); l.r.cam.pos = [3000, 0, 0]; l.go(FRAME, evs); return l.log; };
  assert.deepEqual(['burst', 'pen', 'through', 'no-pen', 'ricochet', 'dud'].map(r => go([hit(r)]).map(x => x.id).join()), ['hit', 'pen', 'pen', 'no-pen', 'no-pen', 'dud'].map(x => `fx-mark-${x}`)); assert.ok(go([hit('burst')])[0].at <= 0.1);
  assert.equal(go([hit('near-miss')]).length, 0); assert.equal(go([hit('burst', { hand: undefined })]).length, 0); assert.equal(go([hit('burst')], { marks: () => false }).length, 0); assert.equal(go([hit('no-pen'), hit('pen', { shot: 2 })]).length, 1);
  for (const m of ['hit', 'pen', 'no-pen', 'dud']) { const w = synth(RECIPES[`fx-mark-${m}`], 44100, m), top = w.reduce((a, v) => Math.max(a, Math.abs(v)), 0); assert.ok(w.findIndex(v => Math.abs(v) > top / 2) / 44100 < 0.02, `${m} 起頭太慢`); }
});
test('開關：手機震動關掉完全不震；開著時三種長短、至少隔 0.3 秒', () => {
  const go = on => { const ms = [], l = live({ buzz: v => ms.push([l.r.snap.t, v]), calm: () => ({ buzz: on }) }); l.r.cam.pos = [0, 5, 30]; for (let i = 0; i < 20; i++) l.go(0.1, [{ id: i, kind: 'miss', shot: i, impact: impact({ at: [0, 0, -[0, 130, 60, 160][i % 4]], seed: i }) }]); return ms; };
  assert.deepEqual(go(false), []); const ms = go(true); assert.ok(ms.length > 3); for (let i = 1; i < ms.length; i++) assert.ok(ms[i][0] - ms[i - 1][0] >= H.buzzGapSec - 1e-6); assert.ok(ms.every(x => [20, 40, 80].includes(x[1]))); assert.ok(new Set(go(undefined).map(x => x[1])).size >= 1);
});
test('開關：「晃動少一點」鏡頭只剩一成；震動大小照距離', () => {
  const swing = calm => { const c = makeCamera(), v = { mode: 'fixed', on: { at: [0, 50, 0] }, offset: [0, 0, 0], look: { yaw: 0, pitch: 0 }, up: 'world', fovDeg: 60, lagSec: 0 }, w = { mount: () => ({ pos: { x: 0, y: 50, z: 0, toArray: () => [0, 50, 0] }, rot: { x: 0, y: 0, z: 0, w: 1 } }), surface: () => 0, ground: () => -99, nearest: () => 9 }; c.shake(0.8, 0, 0.5); let top = 0; for (let i = 0; i < 30; i++) { const r = c.run(v, w, FRAME, { calm }).rot; top = Math.max(top, 2 * Math.acos(Math.min(1, Math.abs(r[3])))); } return top; };
  const a = swing(false), b = swing(true); assert.ok(a > 0.005); assert.ok(Math.abs(b / a - 0.1) < 0.02, `${b / a}`);
  const size = d => { const l = live(); l.r.cam.pos = [d, 0, 0]; l.go(d / AIR + 0.2, [boom()]); return l.r.shakes[0]?.[0]; }, R = DATA.scale.ball.radiusS * Math.cbrt(121) * DATA.scale.shakeR; assert.ok(Math.abs(size(100) - (1 - 100 / R)) < 1e-6); assert.equal(size(R * 1.02), undefined);
});
test('開關：「閃光少一點」全白與光斑剩 12%；會動的光一樣亮，但慢慢亮、慢慢暗', () => {
  const go = flash => { const r = rig({ calm: () => ({ flash }) }), p = []; r.cam.pos = [0, 20, 60]; r.run(FRAME, [boom()]); for (let i = 0; i < 90; i++) { p.push(r.lamps[0].intensity); r.run(FRAME); } return p; }, a = go(false), b = go(true), top = p => Math.max(...p);
  assert.ok(top(b) > top(a) * 0.9, `${top(b)} 和 ${top(a)}`); const up = b.findIndex(v => v >= top(b) * 0.99) / 60, last = b.findLastIndex(v => v > top(b) * 0.02) / 60, hold = b.findLastIndex(v => v >= top(b) * 0.99) / 60; assert.ok(up >= 0.25 && last - hold >= 0.25, `${up} ${hold} ${last}`); assert.equal(DATA.scale.flash.calm, 0.12);
});
test('換段：還在路上的聲音與震動都不要了；快轉 2 倍只交一層給底座併', () => {
  const l = live(); l.r.cam.pos = [1000, 0, 0]; l.go(1, [boom()]); assert.ok(l.r.fx.stat.ears.waiting > 0); l.r.fx.clear(); l.go(5); assert.equal(l.log.length, 0);
  const f = rig(); f.snap.rate = 2; f.run(2, [boom()]); assert.equal(f.sounds.filter(s => !s.loop).length, 1);
});
test('先把聲音算好：一次一份，算完回 0', () => { const got = [], r = rig({ sound: { play: () => ({ stop() {} }), open: id => { got.push(id); return { value: Promise.resolve(), free() {} }; } } }); let n = 0; while (r.fx.warm() && n++ < 200); assert.deepEqual(got.sort(), Object.keys(RECIPES).sort()); assert.equal(r.fx.warm(), 0); });
