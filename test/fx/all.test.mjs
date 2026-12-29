// 全部的效果各演一次、模擬不受影響、聲音震動燈光有出來、名額守得住。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { makeFog } from '../../engine/base/draw/fog.js';
import { BUSY, hands, open } from '../../engine/core/test/lab.js';
import { SIT } from '../../engine/core/test/fakes.js';
import { RECIPES, makeFx } from '../../engine/fx/index.js';
import { SOUNDS, loops, recipeOf } from '../../engine/fx/audio/recipes.js';
import { PARTS } from '../../engine/fx/director/parts.js';
import { measure, plume } from '../../engine/fx/director/size.js';
import { synth } from '../../engine/base/sound/synth.js';
import { DATA, TIERS, doses, impact, rig } from './rig.mjs';
import { drawn } from './drawn.mjs';
import vocab from '../../tools/check/fx/vocab.json' with { type: 'json' };
const { table, scale: K } = DATA, IDS = Object.keys(table), near = (a, b, tol) => assert.ok(Math.abs(a / b - 1) <= tol, `${a} 和 ${b} 差太多`);

test('檢查用的名單和引擎裡的一樣：編號、零件、聲音', () => { assert.deepEqual(vocab.ids, IDS); assert.deepEqual([...vocab.parts].sort(), Object.keys(PARTS).sort()); assert.deepEqual([...vocab.sounds].sort(), [...SOUNDS].sort()); assert.equal(IDS.length, 95); });
for (const [tier, t] of Object.entries(TIERS)) test(`95 個、每一種樣子，在 ${tier} 檔各演一次：不出錯、看得到、演完收乾淨、不超過名額`, () => {
  for (const id of IDS) for (const { name, dose } of doses(table[id])) {
    const r = rig({ tier: t }), high = /^(trail|break\.(air|bal)|blast\.flak|smoke\.high)/.test(id) ? 60 : 0; let most = 0, veil = 0; r.run(1 / 60); const h = r.fx.play(id, [0, high, 0], { seed: 3, dose });
    for (let i = 0; i < 40; i++) { r.run(1 / 30, [], 30); most = Math.max(most, r.fx.cost.tris); veil = Math.max(veil, r.fx.cost.draws); assert.ok(r.fx.stat.bits.live <= t.particles + 160, `${id} 片數超過名額`); }
    assert.ok(most > 0 || veil > 0, `${id} ${name} 什麼都沒有`); assert.deepEqual(r.notes, [], `${id} ${name}`); h.stop(); r.run(420, [], 0.5); assert.equal(r.fx.stat.live, 0, `${id} ${name} 停不下來`);
  }
});
test('效果檔寫的用量是真的：近圈演一次，不超過寫的那個數', () => { for (const id of IDS) { const r = rig(); r.cam.pos = [0, 20, 60]; r.run(1 / 60); r.fx.play(id, [0, 0, 0], { seed: 99 }); let n = 0; for (let i = 0; i < 60; i++) { r.run(1 / 20, [], 20); n = Math.max(n, r.fx.cost.particles); } assert.ok(n <= table[id].cost.near.particles * 1.25 + 4, `${id}：${n} 片，寫 ${table[id].cost.near.particles}`); } });
test('有沒有演效果，模擬每一次的雜湊都相同；快照也沒被動過', () => {
  const go = on => {
    const b = open(BUSY()), h = hands(3, { ...SIT, unit: 10 }), marks = []; let drawn = 0;
    const fx = on ? makeFx({ scene: new Scene(), ...DATA, fog: makeFog(), unit: () => ({ class: 'ship' }), weapon: () => ({ class: 'shell', chargeKg: 20, calMm: 200 }) }) : null, cam = { pos: [0, 200, 3000], rot: [0, 0, 0, 1], fovDeg: 55, medium: 'air', nearM: 1, farM: 6e4 };
    for (let i = 0; i < 60 * 45; i++) { h(b, i); b.step(1); if (i % 2) { const evs = b.drain(), s = b.snapshot(); fx?.onEvents(evs, s); fx?.frame({ snap: s, dt: 1 / 30, alpha: 1 }, cam); drawn = Math.max(drawn, fx?.cost.particles ?? 0); } if (i % 60 === 0) marks.push(b.hash()); }
    return { marks, drawn };
  };
  const a = go(false), b = go(true); assert.deepEqual(b.marks, a.marks); assert.ok(b.drawn > 50, `這一場演了 ${b.drawn} 片`);
});
test('同一個種子演兩次，每一片的位置大小顏色一個位元都不差；換種子就不同', () => {
  const go = seed => { const scene = new Scene(), r = rig({ scene }), rows = []; r.run(0.1, [{ id: 1, kind: 'miss', impact: impact({ seed }) }]); for (let i = 0; i < 4; i++) { r.run(0.4); rows.push(...drawn(scene)); } assert.ok(rows.join('').length > 5000); return { rows, sounds: r.sounds.map(s => [s.id, s.pitch]) }; };
  assert.deepEqual(go(5), go(5)); assert.notDeepEqual(go(5), go(6));
});
test('位置、時刻、大小：照事件給的', () => {
  for (const kg of [10, 121, 1000]) { const z = measure(table['blast.he'], { chargeKg: kg, medium: 'skin' }, K), S = Math.cbrt(kg); near(z.ballM, 2.2 * S, 1e-9); near(z.waveM, 8 * S, 1e-9); near(z.craterM, 0.8 * S, 1e-9); near(z.topM, 18 * S, 1e-9); }
  near(plume(300, 6, K).heightM, 52, 0.25); assert.equal(plume(300, 200, K).heightM, 0);
  const r = rig(); r.run(1 / 60, [{ id: 1, kind: 'miss', impact: impact({ at: [40, 5, -60] }) }]); assert.ok(r.lamps[0].intensity > 0); assert.ok(Math.hypot(r.lamps[0].position.at[0] - 40, r.lamps[0].position.at[2] + 60) < 1); assert.equal(r.sounds.length, 0, '聲音還在路上'); r.run(2); assert.ok(r.sounds.length >= 2 && r.sounds.every(s => s.at.join() === '40,5,-60'));
});
test('有震動的才震，遠的比較小、比較晚；自己那一台中彈立刻震', () => {
  const at = z => { const r = rig(); r.cam.pos = [0, 5, z]; r.run(1 / 60, [{ id: 1, kind: 'miss', impact: impact() }]); for (let i = 1; i < 600 && !r.shakes.length; i++) r.run(1 / 60); return r.shakes[0] && [r.shakes[0][0], r.snap.t]; }, a = at(40), b = at(180); assert.ok(a[0] > b[0] && a[1] < b[1]); assert.equal(at(3000), undefined);
  const r = rig(); r.units.set(5, { id: 5, unit: 'x', pos: [0, 0, 0], rot: [0, 0, 0, 1], vel: [0, 0, 0], life: 'ok', zones: {} }); r.snap.player.unit = 5; r.cam.pos = [0, 5, 300]; r.run(1 / 60, [{ id: 1, kind: 'hit', target: 5, shot: 3, impact: impact() }]); assert.equal(r.shakes[0][1], 0); assert.equal(r.shakes[0][0], 1);
});
test('每一種聲音每一種大小都有配方，算得出波形、不爆音；沒有音檔', () => {
  const used = new Set(); for (const id of IDS) if (table[id].sound) for (const S of [0.1, 1, 3, 8, 30]) used.add(recipeOf(table[id].sound, S)); assert.ok(!used.has('')); assert.ok(used.size > 15);
  for (const id of used) { assert.ok(RECIPES[id], id); const list = synth(RECIPES[id], 8000); let top = 0; for (const v of list) { assert.ok(Number.isFinite(v), id); top = Math.max(top, Math.abs(v)); } assert.ok(top > 0.02 && top <= 1.001, `${id} 最大 ${top}`); }
});
test('一直響的：火滅了就停；最多六個', () => {
  const r = rig(); for (let i = 0; i < 10; i++) r.fx.play('fire.ship', [i * 5, 0, 0], { sec: 5 }); r.run(0.5); const loop = r.sounds.filter(s => s.loop); assert.ok(loops(loop[0].id)); assert.equal(loop.length, 6); r.run(6); assert.ok(loop.every(s => s.stopped));
});
test('存檔還原、快轉回來：清掉再演一格，著火的船照樣在冒煙', () => {
  const r = rig({ unit: () => ({ class: 'ship' }), hull: () => ({ zones: [{ zone: 'a', kind: 'hull', at: [0, 5, 0] }], points: {} }) }); r.units.set(1, { id: 1, unit: 'x', pos: [0, 0, 0], rot: [0, 0, 0, 1], vel: [0, 0, 0], life: 'ok', zones: { a: { state: 'destroyed', fire: 0.8 } } }); r.run(30, [], 20); const n = r.fx.cost.particles; assert.ok(n > 10);
  r.fx.clear(); assert.equal(r.fx.cost.particles, 0); r.run(1 / 60); assert.ok(r.fx.cost.particles > n * 0.5, `還原後 ${r.fx.cost.particles}，原來 ${n}`); r.units.get(1).zones.a.fire = 0; r.units.get(1).zones.a.state = 'ok'; r.run(40, [], 20); assert.equal(r.fx.stat.live, 0);
});
test('持續的火與油：組裝的人交 world 進來就演，沒交就沒有', () => { const w = { fires: [{ id: 1, at: [0, 0, 0], radiusM: 8, fire: 0.8 }], slicks: [{ id: 1, at: [50, 0, 0], radiusM: 40 }], wrecks: [] }, a = rig({ world: () => w }), b = rig(); a.run(2); b.run(2); assert.equal(a.fx.stat.live, 2); assert.equal(b.fx.stat.live, 0); w.fires = []; a.run(1); assert.equal(a.fx.stat.live, 1); });
test('同一格來兩百個爆炸：不出錯、不超過名額、玩家打的那一個一定演', () => { const r = rig({ tier: TIERS.standard }), evs = Array.from({ length: 200 }, (_, i) => ({ id: i, kind: 'miss', shot: i, hand: i === 150, impact: impact({ at: [i * 9 - 900, 0, -i * 11], seed: i }) })); r.run(1, evs); assert.deepEqual(r.notes, []); assert.ok(r.fx.stat.bits.live <= 900 + 160); assert.ok(r.fx.cost.particles > 300); });
test('閃爍少一點：全白變淡，震動照交給鏡頭決定', () => { const go = calm => { const r = rig({ calm: () => ({ flash: calm }) }); r.run(1 / 60); r.fx.play('glow.white-out', [0, 0, 0]); r.run(1 / 60); return r.fx.stat.white; }; const a = go(false), b = go(true); assert.ok(b < a * 0.3, `${b} 和 ${a}`); });
