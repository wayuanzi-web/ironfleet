// 防空：每一座砲自己挑目標。船體是真的檔，武器數字是推估的。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fight, armed, drones, group, HULLS, ARMED, TARGET } from './aa.mjs';
import { watch, units, wrap, RAD } from './sea.mjs';
import { SPECS } from '../../engine/core/test/fakes.js';
const run = (b, sec) => { const ev = []; for (let i = 0; i < sec; i++) { b.step(60); ev.push(...b.drain()); } return ev; }, fires = (ev, w) => ev.filter(e => e.kind === 'fire' && (!w || e.weapon === w)), Y = 'pacific.yamato-1945', still = { speed: 0 };
const zoneOf = id => HULLS[Y].mounts.find(m => m.id === id || m.muzzles?.[0] === id).zone;

test('沒有玩家也自己開火；一座砲只打射界裡的', () => {
  const b = fight([armed('y', Y, 1, undefined, null, still), drones('t', 1, [1500, 500, 0], { r: 1500, v: 0 })]), f = fires(run(b, 25)); assert.ok(f.length > 100, String(f.length));
  const side = id => HULLS[Y].mounts.find(m => m.id === id || m.muzzles?.[0] === id).at[0]; assert.ok(!f.some(e => e.weapon === 'pacific.jp-25mm-t96' && side(e.data.muzzle) < -12), '目標在右舷，最左邊的機砲不該響');
});
test('兩架時火力會分配；一架玩家加八架隊友，玩家最近也分不到四分之一以上', () => {
  const b = fight([armed('y', Y, 1, undefined, null, still), drones('t', 2, [1200, 500, 0], { r: 1200, v: 150 })]), n = {}; for (const e of fires(run(b, 40))) n[e.target] = (n[e.target] ?? 0) + 1; const v = Object.values(n); assert.equal(v.length, 2); assert.ok(Math.min(...v) / (v[0] + v[1]) > 0.3, v.join(' '));
  const spots = Array.from({ length: 8 }, (_, i) => drones(`m${i}`, 1, [Math.sin(i * 0.8) * 1600, 500 + i * 40, -Math.cos(i * 0.8) * 1600], { r: 1600, v: 150 })), c = fight([armed('y', Y, 1, undefined, null, still), drones('me', 1, [900, 400, 0], { r: 900, v: 150 }), ...spots]);
  const me = [...c.snapshot().units.values()].find(u => u.group === 'me').id, f = fires(run(c, 60)), mine = f.filter(e => e.target === me).length; assert.ok(f.length > 400); assert.ok(mine > 0 && mine / f.length <= 0.25, `玩家 ${mine}／${f.length}`);
});
test('高角砲打不到太低的；三式彈與高角砲都會響；彈數與難度只動間隔與誤差', () => {
  const shoot = (alt, r, skill) => fires(run(fight([armed('y', Y, 1, undefined, null, still), drones('t', 1, [r, alt, 0], { r, v: 120 })], skill ? { difficulty: { level: 'x', enemy: skill, ally: skill } } : {}), 60));
  assert.equal(shoot(100, 2000).filter(e => e.weapon !== 'pacific.jp-25mm-t96').length, 0); const high = shoot(1500, 5000); assert.ok(high.some(e => e.weapon === 'pacific.jp-127mm-t89') && high.some(e => e.weapon === 'pacific.jp-46cm-t3')); assert.ok(!high.some(e => e.weapon === 'pacific.jp-25mm-t96'), '機砲打不到五公里');
  const S = { reactSec: 1.2, aimErr: 1, fireGap: 1, attackers: { air: 2, ship: 3, fixed: 5, vehicle: 2 }, arriveGapSec: 6, intelErr: 1, decoy: { vsPlayer: 0.3, byEnemy: 0.2 } }, a = shoot(500, 1500, { ...S, fireGap: 1.3 }).length, h = shoot(500, 1500, { ...S, fireGap: 0.85 }).length; assert.ok(h / a > 1.3 && h / a < 1.8, `${a} ${h}`);
});
test('看不到的不打：情報裡沒有它，砲不響', () => {
  assert.equal(fires(run(fight([armed('y', Y, 1, undefined, null, still), drones('t', 1, [1500, 500, 0], { r: 1500, v: 100 })], { env: { sea: 0, visibilityKm: 60, light: 1 }, units: { [Y]: { ...ARMED[Y], sensors: [{ kind: 'eye', rangeM: 1000 }] } } }), 30)).length, 0);
});
test('機砲群逐區打啞：那一區不響，別區照打；時間到了又響；整區打壞就不再響', () => {
  const at = { r: 1200, v: 0 }, go = (state, to) => { const b = fight([armed('y', Y, 1, undefined, null, still), drones('t', 1, [1200, 400, 0], at)], { events: [{ id: 'x', when: { t: 10 }, do: { zone: 'y', set: { 'aa-starboard': state } } }] }), ev = run(b, to); return fires(ev).filter(e => zoneOf(e.data.muzzle) === 'aa-starboard').map(e => e.step / 60); };
  const ok = go('ok', 40), off = go('suppressed', 60), dead = go('destroyed', 60); assert.ok(ok.some(t => t > 12 && t < 24)); assert.ok(!off.some(t => t > 10.1 && t < 24), '壓制 15 秒'); assert.ok(off.some(t => t > 26)); assert.ok(!dead.some(t => t > 10.1));
});
test('反艦飛彈：機砲全活時每秒攔下約 3%；砲打掉一半就攔得少', () => {
  const tube = { ...SPECS.post, id: 'tube', sensors: [{ kind: 'eye', rangeM: 90000, errM: 5 }], zones: [], weapons: [{ weapon: 'asm', range: 20000 }], loadouts: { default: [{ store: 'asm', count: 4 }] } }, asm = { id: 'asm', class: 'missile', speed: 270, reloadSec: 12, chargeKg: 220, maxM: 20000, fuzeSpec: { hp: 20, signature: { eye: 0.4, radar: 0.2 } }, damage: { kind: 'blast', power: 0, radiusM: 0 } };
  const go = zones => { let hit = 0, down = 0; for (let k = 0; k < 20; k++) { const a = k * 2.399, b = fight([armed('y', Y, 1, undefined, null, { speed: 0, more: { initial: { zones } } }), group('foe', 'blue', 'tube', [Math.sin(a) * 3500, 5, -Math.cos(a) * 3500], { order: { to: 'foe', do: 'attack', target: 'y' } })], { seed: 100 + k, weapons: { asm }, units: { tube } }); for (const e of run(b, 65)) { if (e.kind === 'intercepted') down++; if (e.kind === 'hit' && e.weapon === 'asm') hit++; } } return { n: hit + down, p: down / (hit + down) }; };
  const all = go({}), half = go({ 'aa-port': 'destroyed', 'aa-starboard': 'destroyed' }), sec = 2500 / 270, rate = -Math.log(1 - all.p) / sec; assert.ok(all.n > 60, String(all.n)); assert.ok(rate > 0.012 && rate < 0.05, `每秒 ${rate.toFixed(3)}，${all.n} 枚`); assert.ok(half.p < all.p, `${half.p} ${all.p}`);
});
test('舵打壞就卡住、一直繞圈，不亂翻；輪機全壞就停下來；艦橋與指揮儀壞了打不準', () => {
  const go = set => fight([armed('y', Y, 1, undefined, { do: 'goto', at: [0, 0, -60000] })], { events: [{ id: 'x', when: { t: 5 }, do: { zone: 'y', set } }] });
  const b = go({ rudder: 'destroyed' }); let sum = 0, was = 0, heel = 0; watch(b, 500, ([u]) => { sum += wrap(u.hdg - was); was = u.hdg; heel = Math.max(heel, Math.abs(b.snapshot().units.get(1).heel ?? 0)); }); assert.ok(Math.abs(sum) > 2 * Math.PI, `轉了 ${(sum / RAD).toFixed()} 度`); assert.ok(heel < 20 * RAD); assert.equal(units(b)[0]?.life ?? b.snapshot().units.get(1).life, 'ok');
  const c = go({ boiler: 'destroyed', engine: 'destroyed' }); c.step(60 * 700); assert.ok(Math.hypot(...c.snapshot().units.get(1).vel) < 1); const d = go({ bow: 'destroyed' }); d.step(60 * 400); const v = Math.hypot(...d.snapshot().units.get(1).vel); assert.ok(v > 5 && v < 10.5, String(v));
});
test('防空打到一半存下再還原，接著跑一模一樣', () => {
  const b = fight([armed('y', Y, 1, undefined, { do: 'goto', at: [0, 0, -60000] }), drones('t', 3, [1500, 500, 0], { r: 1500, v: 150 })]); b.step(60 * 15); const c = b.core.restoreBattle(structuredClone(b.save()), b.rules); assert.ok(typeof c !== 'string'); assert.equal(c.hash(), b.hash()); b.step(900); c.step(900); assert.equal(c.hash(), b.hash());
});
