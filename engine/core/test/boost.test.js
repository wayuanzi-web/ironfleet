// 玩家兵器加強（CAP-95）：六格各自單獨開，在假靶場量到的倍數和表相符；別人的彈一樣不變；存了再讀接著打一樣。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, of } from './lab.js';
import { ARMS, BEHAVIORS, SPECS, WEAPONS, SIT, group, setup, plane } from './fakes.js';
import { boosted, harder, shotsOf, spread } from '../boost.js';

const ONE = { damage: 1, blast: 1, shellSpeed: 1, reload: 1, salvo: 1, aimAssist: 1 };
const all = x => Object.fromEntries(['gun', 'egg', 'fish', 'dart'].map(w => [w, { ...ONE, ...x }]));
const near = (a, b, what = '', eps = 0.02) => assert.ok(Math.abs(a / b - 1) < eps, `${what}：${a} 不是 ${b}`);
/** 靶場：玩家與一架一樣的友機，前面一艘不還手的船 */
const R = { refillSec: { gun: 0, egg: 3, fish: 3, dart: 3 }, comboSec: 10, showCombo: true, respawnSec: 3, failAfterSec: 1200, usedSec: 0 };
function range(boost, load = 'default', x = {}) {
  const seen = [], hits = [], spy = W => ({ ...W, spawn(w, from, to, aim, rng, s) { W.spawn(w, from, to, aim, rng, s); seen.push({ by: from.id, weapon: s.weapon, w, s, speed: Math.hypot(...s.vel) }); } });
  const weapons = Object.fromEntries(Object.entries(WEAPONS).map(([k, W]) => [k, spy(W)])), made = [];
  const tell = B => ({ ...B, create: d => { made.push(d); return B.create(d); }, hurt(s, d, w) { hits.push({ by: d.by, weapon: d.weapon, power: d.power, radiusM: d.radiusM, holeM2: d.holeM2, chargeKg: d.chargeKg }); return B.hurt(s, d, w); } });
  const units = { ...SPECS, hull: { ...SPECS.hull, tons: 1e9, weapons: [], loadouts: {}, zones: [] }, jet: { ...SPECS.jet, weapons: SPECS.jet.weapons.filter(w => load === 'default' || w.weapon !== 'egg') } };
  const b = open({ tables: { ...setup().tables, units }, boost, rampage: R, groups: [group('bb', 'red', 'hull', [0, 0, 4000]), group('mate', 'blue', 'jet', [300, 300, 4900], { speed: 160, more: { loadout: load }, order: { to: 'mate', do: 'attack', target: 'bb', releaseM: 2000 } })],
    role: { more: { loadout: load }, start: { at: [0, 300, 6000], hdg: 0, speed: 160 } }, ...x }, { weapons, behaviors: { ...BEHAVIORS, 'fixed-wing': tell(plane), surface: tell(BEHAVIORS.surface) } });
  const me = [...b.snapshot().units.values()].find(u => u.group === 'pilot') ?? [...b.snapshot().units.values()].find(u => u.id !== 1 && u.group !== 'mate' && u.group !== 'bb'); b.sit({ ...SIT, unit: me.id }); run(b, 0.5);
  return { b, seen, hits, made, me: me.id };
}
const mine = (l, r) => l.filter(x => x.by === r.me), theirs = (l, r) => l.filter(x => x.by !== r.me);
const gunning = boost => { const r = range(boost); r.b.act('target.next'); r.b.act('fire.main'); r.ev = run(r.b, 6); return r; };

test('威力、範圍、初速、裝填：各自單獨開，量到的就是那個倍數；友機的不變', () => {
  const base = gunning(null), n = l => l.length; assert.ok(n(mine(base.seen, base)) > 50 && n(mine(base.hits, base)) > 10, `${n(mine(base.seen, base))}／${n(mine(base.hits, base))}`); assert.ok(n(theirs(base.seen, base)) > 10);
  const hurt = gunning(all({ damage: 3 })); near(mine(hurt.hits, hurt)[0].power, 36, '威力'); assert.ok(theirs(hurt.hits, hurt).every(x => x.power === 12));
  assert.ok(mine(hurt.seen, hurt).every(x => x.weapon === 'gun' && x.w.damage.power === 12), '武器表的威力不動，打到才乘');
  const big = gunning(all({ blast: 2 })); near(mine(big.hits, big)[0].chargeKg, 0.08, '炸藥量是三次方'); assert.equal(mine(big.hits, big)[0].power, 12);
  const fast = gunning(all({ shellSpeed: 1.5 })); near(mine(fast.seen, fast)[0].speed, mine(base.seen, base)[0].speed * 1.5, '初速', 0.001); near(theirs(fast.seen, fast)[0].speed, theirs(base.seen, base)[0].speed, '友機初速', 0.001);
  const quick = gunning(all({ reload: 2 })); near(n(mine(quick.seen, quick)), n(mine(base.seen, base)) * 2, '發數', 0.05); near(n(theirs(quick.seen, quick)), n(theirs(base.seen, base)), '友機發數', 0.05);
  const more = gunning(all({ salvo: 3 })); assert.equal(n(mine(more.seen, more)), n(mine(base.seen, base)), '連射的不多射');
});
test('按一次射幾枚：炸彈排成一串、魚雷排成扇形，中間那一枚對著本來的地方；彈只扣原來的', () => {
  for (const [load, w] of [['default', 'egg'], ['fish', 'fish']]) {
    const a = range(null, load), b = range(all({ salvo: 3 }), load); for (const r of [a, b]) { r.b.act('target.next'); r.b.act('drop.main', 1); r.ev = run(r.b, 1); }
    const one = mine(a.seen, a).filter(x => x.weapon === w), three = mine(b.seen, b).filter(x => x.weapon === w); assert.equal(one.length, 1, w); assert.equal(three.length, 3, w); assert.equal(of(b.ev, 'fire').find(e => e.weapon === w).data.count, 3);
    assert.equal(b.b.snapshot().units.get(b.me).ammo?.[w], a.b.snapshot().units.get(a.me).ammo?.[w]);
  }
  const mk = (cls, vel) => ({ cls, pos: [0, 0, 0], vel }), bombs = [0, 1, 2].map(k => { const s = mk('bomb', [0, -50, -100]); spread(s, k, 3); return s.pos[2]; }), fish = [0, 1, 2].map(k => { const s = mk('torpedo', [0, 0, -20]); spread(s, k, 3); return Math.atan2(s.vel[0], -s.vel[2]) * 180 / Math.PI; });
  assert.deepEqual(bombs, [22, 0, -22]); assert.deepEqual(fish.map(x => Math.round(x * 100) / 100), [-2, 0, 2]); assert.equal(shotsOf('bomb', 2, { ...ONE, salvo: 1.5 }), 3); assert.equal(shotsOf('gun', 2, { ...ONE, salvo: 3 }), 2);
});
test('鎖定錐、同時導引幾枚、有自己動力的不加初速；原來的表不動', () => {
  const w = { class: 'missile', speed: 290, reloadSec: 3, lock: { coneDeg: 100, keepDeg: 150, maxM: 9000 }, guidance: { type: 'radar', channels: 2 } }, was = JSON.stringify(w), o = boosted(w, { ...ONE, shellSpeed: 2, reload: 1.5, salvo: 3, aimAssist: 1.5 });
  assert.equal(o.speed, 290); assert.equal(o.reloadSec, 2); assert.equal(o.lock.coneDeg, 150); assert.equal(o.lock.keepDeg, 180); assert.equal(o.lock.maxM, 9000); assert.equal(o.guidance.channels, 6); assert.equal(JSON.stringify(w), was);
  assert.equal('keepDeg' in boosted({ class: 'missile', lock: { coneDeg: 20 } }, ONE).lock, false); const d = { power: 10, penMm: 100, holeM2: 4, radiusM: 10, chargeKg: 100 }; harder(d, { ...ONE, damage: 2, blast: 2 }); assert.deepEqual(d, { power: 20, penMm: 200, holeM2: 8, radiusM: 20, chargeKg: 800 });
  const n = { power: 10, penMm: null, holeM2: 0, radiusM: 0, chargeKg: 0 }; harder(n, { ...ONE, damage: 2 }); assert.equal(n.penMm, null);
});
test('行為模組：玩家那一架拿到加強過的表與六格，別人拿到原來的', () => {
  const r = range(all({ reload: 2, salvo: 3 }), 'default', { tables: { ...setup().tables, units: { ...SPECS, jet: { ...SPECS.jet, guideChannels: 2 } } } }), planes = r.made.filter(d => d.spec.class === 'air'), up = planes.filter(d => d.boost);
  assert.equal(planes.length, 2); assert.equal(up.length, 1); assert.equal(up[0].tables.weapons.gun.rpm, ARMS.gun.rpm * 2); assert.equal(up[0].spec.guideChannels, 6); const other = planes.find(d => !d.boost); assert.equal(other.boost, null); assert.equal(other.tables.weapons.gun.rpm, ARMS.gun.rpm); assert.equal(other.spec.guideChannels, 2);
});
test('按鍵的裝填條照加強後的秒數走', () => {
  const at = boost => { const r = range(boost, 'fish'); r.b.act('target.next'); r.b.act('drop.main', 1); run(r.b, 0.5); return r.b.snapshot().player.keys['drop.main'].reload; };
  near(at(null), 0.25, '沒加強', 0.1); near(at(all({ reload: 2 })), 0.5, '快一倍', 0.1);
});
test('彈還在飛的時候存檔，讀回來落地一樣痛', () => {
  const play = (cut, tail) => { const r = range(all({ damage: 2, blast: 1.5, salvo: 3 }), 'fish'); r.b.act('target.next'); r.b.act('drop.main', 1); run(r.b, cut); const b = r.b.core.restoreBattle(r.b.save(), r.b.rules); return [r.b, b].map(x => ({ ev: run(x, tail), hash: x.hash() })); };
  const [a, b] = play(5, 90); assert.ok(of(a.ev, 'hit').length > 0); assert.deepEqual(b, a);
});
