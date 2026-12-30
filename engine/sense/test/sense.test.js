// 感測與共同情報（規定 17；CAP-36，CAP-31 認錯那一半）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, real, run, intel, about, reach, eye, radar, sonar, UNITS, TUBE, quiet, group, setup } from './kit.js';
import { BEHAVIORS, SIT, island } from '../../core/test/fakes.js';
import { of, unit } from '../../core/test/lab.js';
import { KEEP, SLOW } from '../index.js';
import { bright, inArc, shows } from '../look.js';

const near = (v, want, tol, msg = '') => assert.ok(Math.abs(v - want) <= tol, `${msg} ${v}，要 ${want} 上下 ${tol}`);
/** 藍方一個看的人在原點，紅方一個靜止的目標在北方 d 公尺 */
const pair = (who, what, d, x = {}) => open({ groups: [group('me', 'blue', who, x.from ?? [0, 0, 0], { ...quiet, ...x.me }), group('it', 'red', what, [0, 0, -d], { ...quiet, ...x.it })], ...x });
const seenAt = (who, what, x = {}, o = {}) => reach(d => pair(who, what, d, x), o);

// ── 看得到多遠
test('白天看得到的距離＝感測器的距離 × 目標多顯眼；能見度蓋過它', () => {
  near(seenAt('post', 'blind'), 12000, 700); near(seenAt('post', 'blind', { units: { blind: { ...UNITS.blind, signature: { eye: 0.5 } } } }), 6000, 400); near(seenAt('post', 'blind', { env: { visibilityKm: 4 } }), 4000, 60);
});
test('夜間變短，而且兩邊一樣；夜視好的看得比較遠，但不會比白天遠', () => {
  const night = { env: { light: 0.08 } }, a = seenAt('post', 'blind', night), swap = reach(d => open({ ...night, groups: [group('it', 'red', 'post', [0, 0, 0], quiet), group('me', 'blue', 'blind', [0, 0, -d], quiet)] }), { side: 'red', uid: 2 }); near(a, 960, 60); near(swap, a, 25, '對調');
  near(seenAt('post', 'blind', { ...night, units: { post: { ...UNITS.post, sensors: [eye({ nightFactor: 3 })] } } }), 2880, 160); near(seenAt('post', 'blind', { units: { post: { ...UNITS.post, sensors: [eye({ nightFactor: 3 })] } } }), 12000, 700);
});
test('亮度只看目標那一邊：目標在燈下就看得遠，看的人自己在燈下沒有用', () => { const w = l => ({ create: a => ({ ...flat(a), light: (_x, _y, z) => (l(z) ? 0.24 : 0.08) }) }), flat = a => parts0.create(a); near(reach(d => pairIn(w(z => z < -100), d)), 2880, 160); near(reach(d => pairIn(w(z => z > -100), d)), 960, 60); });
const parts0 = (await import('../../core/test/fakes.js')).flatSea(), pairIn = (world, d) => open({ groups: [group('me', 'blue', 'post', [0, 0, 0], quiet), group('it', 'red', 'blind', [0, 0, -d], quiet)] }, { world });
test('累積：剛好在邊邊的要看比較久，近的一下就看到；不擲骰子，換種子一樣', () => {
  const when = (d, seed = 7) => { const b = pair('post', 'blind', d, { seed }); for (let i = 0; i < 4000; i++) { b.step(1); if (about(b, 'blue', 2)) return b.clock.step; } return Infinity; };
  const [close, mid, edge] = [2000, 8000, 11500].map(d => when(d)); assert.ok(close <= 60 && mid > close && edge > mid * 2, [close, mid, edge].join()); assert.deepEqual([2000, 8000, 11500].map(d => when(d, 99)), [close, mid, edge]);
});
test('反應時間加在看到以後；警戒低的慢 3 倍、1.5 倍', () => {
  const when = alert => { const b = pair('post', 'blind', 2000, { skill: { reactSec: 2 }, me: { alert } }); while (!about(b, 'blue', 2) && b.clock.step < 3000) b.step(1); return b.clock.step; }, [a, s, u] = ['alert', 'suspicious', 'unaware'].map(when); assert.deepEqual(SLOW, { unaware: 3, suspicious: 1.5, alert: 1 }); near(s - a, 60, 16); near(u - a, 240, 16);
});

// ── 擋住
const cloud = x => ({ id: 'c', kind: 'smoke', at: [0, 0, -2000], radiusM: 400, topM: 3000, drift: [0, 0], blocks: ['eye'], ...x });
test('躲進雲、躲到山後：看不到；情報裡的位置停在最後看到的地方往前推，電腦不朝真實位置開火', () => {
  const shooter = { ...UNITS.post, weapons: [{ weapon: 'gun', range: 9000 }] }, b = open({ units: { post: shooter }, weapons: { gun: { ...setup().tables.weapons.gun, maxM: 9000, damage: { kind: 'pierce', power: 0 } } }, groups: [group('me', 'blue', 'post', [0, 0, 0], { order: { to: 'me', do: 'attack', target: 'it' } }), group('it', 'red', 'hull', [-900, 0, -4000], { ...quiet, hdg: Math.PI / 2, speed: 12, order: { to: 'it', do: 'goto', at: [600, 0, -4000] } })], events: [{ id: 'x', when: { t: 40 }, do: { area: { id: 's', kind: 'smoke', at: [0, 0, -2000], radiusM: 900, topM: 3000, blocks: ['eye'] } } }] });
  assert.ok(of(run(b, 39), 'fire').length > 0, '看得到的時候會打'); run(b, 2); const c = about(b, 'blue', 2), at = [...c.pos]; run(b, 3); const d = about(b, 'blue', 2); assert.ok(d.ageSec > 1 && d.errM > c.errM); near(d.pos[0], at[0] + c.vel[0] * 3, 8, '照最後速度往前推'); run(b, 8); assert.equal(about(b, 'blue', 2), null, '10 秒就忘了'); assert.equal(of(run(b, 20), 'fire').length, 0, '看不到就不開火'); assert.equal(unit(b, 2).pos[0] > -200, true, '真的在這裡');
});
test('山的兩邊：山擋住就看不到，飛高了才看得到；兩邊一起看不到、一起看得到', () => {
  const go = y => { const b = open({ groups: [group('a', 'blue', 'jet', [0, y, 3000], { speed: 1, ...quiet, order: null }), group('b', 'red', 'jet', [0, y, -3000], { speed: 1, ...quiet })], units: { jet: { ...UNITS.jet, move: [{ kind: 'static', params: { maxSpeed: 1, accel: 0, turnRate: 0 } }] } } }, { world: island }); b.step(1200); return [about(b, 'blue', 2), about(b, 'red', 1)].map(Boolean); }; assert.deepEqual([go(40), go(300)], [[false, false], [true, true]]);
});
test('下雨那一塊兩邊都看不到對方；雨飄走了都看得到。雷達照看', () => {
  const both = { ...UNITS.post, weapons: [], loadouts: {}, sensors: [eye()] }, go = (blocks, units = { post: both }) => { const b = open({ units, groups: [group('a', 'blue', 'post', [0, 0, 0], quiet), group('b', 'red', 'post', [0, 0, -4000], quiet)], events: [{ id: 'x', when: { t: 0 }, do: { area: { id: 's', kind: 'rain', at: [0, 0, -2000], radiusM: 400, topM: 3000, drift: [20, 0], blocks } } }] }), at = () => [about(b, 'blue', 2), about(b, 'red', 1)].map(Boolean); run(b, 15); const wet = at(); run(b, 40); return [wet, at()]; };
  assert.deepEqual(go(['eye']), [[false, false], [true, true]]); assert.deepEqual(go(['eye'], { post: { ...both, sensors: [eye(), radar()] } }), [[true, true], [true, true]]);
});

// ── 情報的內容
test('認到哪一級：遠的不明、近一點認得出種類、很近才知道是誰；級別只由距離決定', () => {
  const at = (d, x) => { const b = pair('post', 'blind', d, x); run(b, 30); const c = about(b, 'blue', 2); return [c.level, c.type, c.iff]; }; assert.deepEqual([at(10000), at(6000), at(3000)], [['unknown', 'fixed', 'unknown'], ['suspect', 'blind', 'enemy'], ['confirmed', 'blind', 'enemy']]);
  assert.deepEqual(at(10000, { units: { post: { ...UNITS.post, sensors: [eye(), radar()] } } }), ['suspect', 'blind', 'enemy'], '兩種感測器對得上');
});
test('雷達只有一點，不知道是什麼、是誰', () => { const b = pair('post', 'blind', 2000, { units: { post: { ...UNITS.post, sensors: [radar()] } } }); run(b, 10); const c = about(b, 'blue', 2); assert.deepEqual([c.level, c.type, c.iff, c.by], ['unknown', '', 'unknown', ['radar']]); assert.ok(c.errM > 0 && c.errM < 200); });
test('以為是哪一邊：中立的靠近才知道是中立；兩邊都用的同一種說不出來；容易認錯的會認錯，靠近才改正', () => {
  const at = (d, x, side = 'green') => { const b = open({ groups: [group('me', 'blue', 'post', [0, 0, 0], quiet), group('it', side, 'blind', [0, 0, -d], quiet), ...(x.more ?? [])], units: x.units ?? {}, relations: [['blue', 'red', 'enemy']] }); run(b, 30); const c = about(b, 'blue', 2); return [c.level, c.type, c.iff]; };
  assert.deepEqual([at(10000, {}), at(6000, {}), at(3000, {})], [['unknown', 'fixed', 'unknown'], ['suspect', 'blind', 'neutral'], ['confirmed', 'blind', 'neutral']]);
  const both = { more: [group('far', 'red', 'blind', [30000, 0, 30000], quiet)] }; assert.deepEqual([at(6000, both), at(3000, both)], [['suspect', 'blind', 'unknown'], ['confirmed', 'blind', 'neutral']]);
  const wrong = { units: { blind: { ...UNITS.blind, mistakenFor: 'strip' } }, more: [group('far', 'red', 'strip', [30000, 0, 30000], quiet)] }; assert.deepEqual([at(6000, wrong), at(3000, wrong)], [['suspect', 'strip', 'enemy'], ['confirmed', 'blind', 'neutral']]);
});
test('自己人：friendlyId 是 always 的一直知道；by-sensor 的照一樣的規則看，沒認清楚以前不明', () => {
  const go = friendlyId => { const b = open({ groups: [group('me', 'blue', 'post', [0, 0, 0], quiet), group('it', 'blue', 'blind', [0, 0, -10000], quiet)], rules: { friendlyFire: 'on', friendlyId } }); run(b, 30); const c = about(b, 'blue', 2); return [c.level, c.iff]; }; assert.deepEqual([go('always'), go('by-sensor')], [['confirmed', 'friend'], ['unknown', 'unknown']]);
});
test('電腦拿到的情報：沒有單位編號、沒有「真的是誰」、位置不是真的；一筆一筆的格子固定', () => {
  const got = [], B = { ...BEHAVIORS, static: { ...BEHAVIORS.static, think(s, q, list, ...r) { got.push(...structuredClone(list)); return BEHAVIORS.static.think(s, q, list, ...r); } } }, b = pair('post', 'track', 5000, { it: { speed: 5, hdg: 1 } }); assert.ok(b); const c = open({ groups: [group('me', 'blue', 'post', [0, 0, 0], quiet), group('it', 'red', 'track', [0, 0, -5000], { ...quiet, speed: 5 })] }, { behaviors: B }); run(c, 20); const it = got.filter(x => x.iff !== 'friend'); assert.ok(it.length > 10);
  const ok = new Set(['id', 'type', 'level', 'iff', 'pos', 'vel', 'errM', 'ageSec', 'bearingOnly', 'by', 'count', 'threat', 'step']); for (const x of it) { for (const k in x) assert.ok(ok.has(k), k); assert.ok(Math.hypot(x.pos[0], x.pos[2] + 5000) > 0.001); } const p = unit(c, 2).pos; assert.ok(it.every(x => x.pos[0] !== p[0]));
});
test('誤差慢慢變，不會跳；不超過說的那麼多', () => { const b = pair('post', 'blind', 6000); run(b, 5); let was = about(b, 'blue', 2).pos, off = []; for (let i = 0; i < 400; i++) { b.step(15); const c = about(b, 'blue', 2), jump = Math.hypot(c.pos[0] - was[0], c.pos[2] - was[2]); assert.ok(jump <= 61, String(jump)); off.push(Math.hypot(c.pos[0], c.pos[2] + 6000)); assert.ok(off.at(-1) <= c.errM + 1); was = c.pos; } assert.ok(Math.max(...off) > 50); });
test('過期：肉眼 10 秒、雷達 20 秒、聲納 60 秒；過一半降一級；雷達停電光點停住，20 秒後消失', () => {
  assert.deepEqual(KEEP, { eye: 10, radar: 20, sonar: 60 }); const b = pair('post', 'blind', 2000, { units: { post: { ...UNITS.post, sensors: [radar()], zones: [] } }, events: [{ id: 'x', when: { t: 10 }, do: { power: 'me', to: 'off' } }] }); run(b, 11); const at = about(b, 'blue', 2).pos; run(b, 18); assert.deepEqual(about(b, 'blue', 2).pos, at); run(b, 3); assert.equal(about(b, 'blue', 2), null);
  const c = open({ groups: [group('me', 'blue', 'post', [0, 0, 0], quiet), group('it', 'red', 'blind', [0, 0, -3000], quiet)], events: [{ id: 'x', when: { t: 10 }, do: { area: cloud({ radiusM: 900, id: 's' }) } }] }), lv = () => about(c, 'blue', 2)?.level; run(c, 13); assert.equal(lv(), 'confirmed'); run(c, 3); assert.equal(lv(), 'suspect'); run(c, 6); assert.equal(lv(), undefined);
});
test('看著它沉下去、炸掉的，當場就不在情報裡', () => { const b = pair('post', 'post', 2000, { events: [{ id: 'x', when: { t: 5 }, do: { blast: { at: 'it', power: 900, radiusM: 50 } } }] }); run(b, 4.5); assert.ok(about(b, 'blue', 2)); run(b, 2); assert.equal(about(b, 'blue', 2), null); });

// ── 可被發現的程度（CAP-36）
const sub = (pose, extra = {}) => ({ units: { tube: { ...TUBE, ...extra } }, it: { more: { ammo: {}, initial: { pose } } } });
test('潛艦：浮航最遠就被看到，升潛望鏡近很多，全潛看不到；浪大潛望鏡更難找，浮航的不受影響', () => {
  const up = { poses: ['surfaced'], top: 9, y: 0 }, scope = { poses: ['periscope'], top: 14, y: -12.5 }, down = { poses: [], top: 6, y: -40 }, at = (pose, env = {}) => reach(d => real({ ...sub(pose), env: { visibilityKm: 30, ...env }, groups: [group('me', 'blue', 'post', [0, 0, 0], quiet), group('it', 'red', 'tube', [0, 0, -d], sub(pose).it)] }));
  const [a, b, c] = [up, scope, down].map(p => at(p)); near(a, 9600, 600); near(b, 1200, 80); assert.ok(c < 60, String(c)); near(at(scope, { sea: 4 }), 1200 * 0.52, 60); near(at(up, { sea: 4 }), a, 25);
});
test('聲音：全速比慢速遠；聽的人自己太快就聽不到；在水面上的看不到、聽得到；只知道方位，不知道多遠', () => {
  const hunter = { ...UNITS.hull, sensors: [sonar({ selfNoiseKn: 20 })] }, go = (poses, speed = 0) => reach(d => open({ units: { tube: TUBE, hull: { ...hunter, move: [{ kind: 'static', params: { maxSpeed: 1, accel: 0, turnRate: 0 } }] } }, groups: [group('me', 'blue', 'hull', [0, 0, 0], quiet), group('it', 'red', 'tube', [0, 0, -d], { more: { ammo: {}, initial: { pose: { poses, top: 6, y: -40 } } }, speed })] }));
  near(go([]), 4000, 250); near(go(['fast']), 12000, 700); const b = open({ units: { tube: TUBE, hull: hunter }, groups: [group('me', 'blue', 'hull', [0, 0, 0], quiet), group('it', 'red', 'tube', [0, 0, -1500], sub({ poses: [], top: 6, y: -40 }).it)] }); run(b, 10); const c = about(b, 'blue', 2); assert.deepEqual([c.bearingOnly, c.by], [true, ['sonar']]); near(Math.hypot(c.pos[0], c.pos[2]), 4000, 5, '不洩漏真的距離'); assert.ok(Math.abs(c.pos[0] / c.pos[2]) < 0.03);
});
test('開火那三秒比較顯眼：`firing` 由核心記', () => { const u = { body: { poses: ['fast'] }, shotAt: 100 }, sig = { eye: 0.5, states: { firing: { eye: 3 }, fast: { eye: 2 } } }; assert.deepEqual([150, 280, 281].map(n => shows(sig, u, 'eye', n)), [3, 3, 1]); assert.equal(shows(undefined, u, 'radar', 0), 1); });
test('扇形、死角；自己會發光的不管多暗', () => {
  const D = Math.PI / 180, at = (deg, k, hdg = 0) => inArc(k, hdg * D, Math.sin(deg * D), -Math.cos(deg * D)); assert.deepEqual([59, 61, 299, 301].map(a => at(a, { arc: 120 * D })), [true, false, false, true]); assert.equal(at(100, { arc: 120 * D }, 90), true); assert.deepEqual([100, 170, 190, 260].map(a => at(a, { blind: [[160 * D, 200 * D]] })), [true, false, false, true]); assert.deepEqual([350, 5, 20].map(a => at(a, { blind: [[340 * D, 10 * D]] })), [false, false, true]);
  assert.equal(bright({ light: () => 0.08 }, 0, 0, 0, {}, { unit: 'a' }, { a: { signature: { light: 0.7 } } }), 0.7);
});

// ── 來襲、開火、換目標
const FISH = { ...setup().tables.weapons.fish, fuzeSpec: { signature: { eye: 0.3 } } };
test('水裡的魚雷也是情報：看得到、往哪一艘去、還有幾秒；看不到航跡的不算；打完就不在', () => {
  const x = setup(), go = (fish, role = {}) => open({ ...role, weapons: { fish }, units: { slow: { ...UNITS.hull, move: [{ kind: 'surface', params: { maxSpeed: 0.1, accel: 1, turnRate: 0 } }] }, jet: { ...UNITS.jet, weapons: [{ weapon: 'fish', range: 3500 }] } }, groups: [group('ship', 'blue', 'slow', [0, 0, 0], quiet), group('air', 'red', 'jet', [0, 60, 3400], { speed: 80, more: { ammo: { fish: 1 } }, order: { to: 'air', do: 'attack', target: 'ship' } })] });
  const b = go(FISH); let c = null; for (let i = 0; i < 100 && !c; i++) { run(b, 1); c = intel(b, 'blue').find(x => x.type === 'torpedo') ?? null; } assert.ok(c); assert.deepEqual([c.level, c.iff, c.threat.target], ['confirmed', 'enemy', 1]); near(c.threat.etaSec, Math.hypot(c.pos[0], c.pos[2]) / 25, 6); assert.ok(intel(b, 'blue').every(x => x.type !== 'torpedo' || x.unit === 0)); assert.equal(intel(b, 'red').some(x => x.type === 'torpedo'), false, '自己射的不用看'); run(b, 200); assert.equal(intel(b, 'blue').some(x => x.type === 'torpedo'), false);
  const d = go(setup().tables.weapons.fish); let any = false; run(d, 90, y => { any ||= intel(y, 'blue').some(k => k.type === 'torpedo'); }); assert.equal(any, false);
  const p = go(FISH, { player: x.player, roles: [{ ...x.roles[0], start: { at: [0, 900, 9000], hdg: 0, speed: 60 } }] }); p.sit({ ...SIT, unit: 3 }); let told = null; run(p, 40, y => { told ??= y.snapshot().intel.contacts.find(k => k.type === 'torpedo') ?? null; if (told) y.act('target.next'); }); assert.ok(told); assert.equal('unit' in told, false, '玩家那一份：彈沒有單位編號'); assert.equal(p.snapshot().player.target?.unit, 2, '換目標輪不到彈');
});
test('電腦不打不明的；衝著自己來、20 秒內就到的才打。認成自己人或中立的不打', () => {
  /** 看到就想打的替身：能不能打由核心把關 */ const S = BEHAVIORS.static, hot = { ...S, think: (s, q, l, ...r) => ({ ...S.think(s, q, l, ...r), contact: q.goal.contact }) }, far = { ...UNITS.post, sensors: [radar()], weapons: [{ weapon: 'gun', range: 9000 }] }, w = { gun: { ...setup().tables.weapons.gun, maxM: 9000 } }, go = (it, units = {}) => of(run(open({ units: { post: far, ...units }, weapons: w, groups: [group('me', 'blue', 'post', [0, 0, 0], { order: { to: 'me', do: 'attack', target: 'it' } }), it] }, { behaviors: { ...BEHAVIORS, static: hot } }), 14), 'fire').filter(e => e.who === 1).length;
  assert.equal(go(group('it', 'red', 'jet', [0, 300, -6000], { speed: 100, hdg: 0, ...quiet, order: { to: 'it', do: 'goto', at: [0, 300, -30000] } })), 0, '往外飛的'); assert.ok(go(group('it', 'red', 'jet', [0, 100, -3000], { speed: 180, hdg: Math.PI, ...quiet, order: { to: 'it', do: 'goto', at: [0, 100, 3000] } })) > 0, '衝過來的'); assert.ok(go(group('it', 'red', 'blind', [0, 0, -3000], quiet), { post: { ...far, sensors: [eye()] } }) > 0, '認出來的');
});
test('玩家換目標只在「以為是敵人或不明」的裡面輪：認成中立的不會輪到，不會因此洩漏', () => {
  const x = setup(), b = open({ player: x.player, roles: [{ ...x.roles[0], start: { at: [0, 900, 3000], hdg: 0, speed: 60 } }], relations: [['blue', 'red', 'enemy']], groups: [group('n', 'green', 'blind', [0, 0, 0], quiet), group('foe', 'red', 'blind', [800, 0, 0], quiet), group('far', 'green', 'track', [0, 0, -6000], quiet)] });
  b.sit({ ...SIT, unit: 4 }); run(b, 3); const seen = new Set(); for (let i = 0; i < 6; i++) { b.act('target.next'); b.step(1); seen.add(b.snapshot().player.target?.unit); } const c = Object.fromEntries(intel(b, 'blue').map(k => [k.unit, k.iff])); assert.equal(c[1], 'neutral'); assert.equal(seen.has(1), false); assert.ok(seen.has(2)); assert.equal(seen.has(3), c[3] === 'unknown');
});

// ── 警戒、對稱、存檔
test('警戒：看到不明的起疑，看到敵人、挨打就警戒；120 秒沒事退一級，警戒過的不會完全放鬆', () => {
  const b = open({ groups: [group('me', 'blue', 'post', [0, 0, 0], { ...quiet, alert: 'unaware' }), group('it', 'red', 'hull', [0, 0, -11000], { ...quiet, speed: 12, hdg: Math.PI, order: { to: 'it', do: 'goto', at: [0, 0, -5000] } })], events: [{ id: 'x', when: { t: 700 }, do: { area: cloud({ radiusM: 900, id: 's' }) } }] }); const ev = of(run(b, 1000), 'alert').filter(e => e.who === 1); assert.deepEqual(ev.map(e => e.data.level), ['suspicious', 'alert', 'suspicious']); near(ev[2].step - 700 * 60, 130 * 60, 700);
});
test('聽到 8 公里內的爆炸會起疑，遠的不會', () => { const go = d => of(run(open({ groups: [group('me', 'blue', 'blind', [0, 0, 0], { alert: 'unaware' })], events: [{ id: 'x', when: { t: 2 }, do: { blast: { at: [d, 0, 0], power: 10, radiusM: 10, chargeKg: 100 } } }] }), 5), 'alert').length; assert.deepEqual([go(7000), go(9000)], [1, 0]); });
test('兩邊對調，看到的時刻、級別、距離都一樣', () => {
  const go = (a, b) => { const g = open({ groups: [group('g1', a, 'hull', [-3000, 0, 0], { speed: 10, hdg: 1.5, ...quiet, order: { to: 'g1', do: 'goto', at: [9000, 0, 0] } }), group('g2', b, 'hull', [3000, 0, -13000], { speed: 10, hdg: Math.PI, ...quiet, order: { to: 'g2', do: 'goto', at: [0, 0, 3000] } })], env: { light: 0.9 } }), out = []; run(g, 400, (x, n) => { if (n % 60) return; out.push([about(x, a, 2), about(x, b, 1)].map(c => c && [c.level, c.iff, Math.round(c.ageSec)])); }); return out; }; const p = go('blue', 'red'); assert.ok(p.some(x => x[0]) && p.some(x => x[1])); assert.deepEqual(go('red', 'blue'), p);
});
test('看到一半、忘到一半，任何一刻存了還原都一樣', () => {
  const b = open({ groups: [group('a', 'blue', 'jet', [0, 500, 9000], { count: 3, speed: 150, order: { to: 'a', do: 'attack', target: 'b' } }), group('b', 'red', 'hull', [0, 0, 0], { count: 2, speed: 10, order: { to: 'b', do: 'goto', at: [9000, 0, -9000] } })], env: { light: 0.4 }, events: [{ id: 'x', when: { t: 12 }, do: { area: cloud({ id: 's', at: [0, 0, 3000], radiusM: 1200, lifeSec: 20 }) } }] });
  for (let i = 0; i < 12; i++) { run(b, 4.35); const c = b.core.restoreBattle(structuredClone(b.save()), b.rules); assert.equal(c.hash(), b.hash()); const d = b.core.restoreBattle(b.save(), b.rules); c.step(240); d.step(240); assert.equal(c.hash(), d.hash()); } const c = b.core.restoreBattle(b.save(), b.rules); assert.deepEqual(run(c, 30), run(b, 30)); assert.equal(c.hash(), b.hash());
});

// ── 接真的世界
test('真的世界：正午、滿月、暗夜，一次比一次近；兩邊一樣', () => {
  const at = (time, env) => { const go = (a, b, side) => reach(d => real({ time, env: { visibilityKm: 40, ...env }, groups: [group('x', a, 'post', [0, 0, 0], quiet), group('y', b, 'post', [0, 0, -d], quiet)] }), { side, uid: side === a ? 2 : 1 }); const [p, q] = [go('blue', 'red', 'blue'), go('red', 'blue', 'blue')]; near(p, q, 25, time); return p; };
  const [noon, moon, dark] = [at('12:00', {}), at('00:00', { moon: 1 }), at('00:00', { moon: 0 })]; near(noon, 12000, 700); near(moon, 1920, 160); near(dark, 960, 80);
});
test('真的世界：雲裡、山後面都看不到，繞出來就看得到', () => {
  const both = (d, land, y, env = {}) => { const b = real({ env: { visibilityKm: 40, ...env }, units: { jet: { ...UNITS.jet, move: [{ kind: 'static', params: { maxSpeed: 1, accel: 0, turnRate: 0 } }] } }, groups: [group('a', 'blue', 'jet', [150, y, d], { ...quiet, speed: 1 }), group('b', 'red', 'jet', [150, y, -d - 240], { ...quiet, speed: 1 })] }, land); run(b, 12); return [about(b, 'blue', 2), about(b, 'red', 1)].map(Boolean); };
  assert.deepEqual([both(1500, true, 20), both(1500, true, 400)], [[false, false], [true, true]], '島上的丘'); assert.deepEqual(both(1500, false, 20), [true, true]);
  const cloud = { baseM: 1000, topM: 2500, cover: 1, holes: 0 }; const [inside, under] = [both(1500, false, 1700, { cloud }), both(1500, false, 500, { cloud })]; assert.deepEqual([inside, under], [[false, false], [true, true]]);
});
