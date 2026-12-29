// 電腦不偷看（憲法第 11 條、規定 17）：真實的位置、身分換掉，只要情報一樣，電腦與武器收到的、做出來的就要一個字都不差。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, intel, about, eye, radar, UNITS, quiet, group, setup } from './kit.js';
import { BEHAVIORS, WEAPONS, SIT } from '../../core/test/fakes.js';
import { of, unit } from '../../core/test/lab.js';

const T = setup().tables, HOT = { ...T.weapons, gun: { ...T.weapons.gun, maxM: 9000, rpm: 60, damage: { kind: 'pierce', power: 0 } }, dart: { ...T.weapons.dart, damage: { kind: 'blast', power: 0, radiusM: 0 } } };
const armed = (sensors, more = {}) => ({ ...UNITS.post, zones: [], sensors, weapons: [{ weapon: 'gun', range: 9000 }, { weapon: 'dart', range: 9000 }], loadouts: { default: [{ store: 'gun', count: 900 }, { store: 'dart', count: 40 }] }, ...more });
const still = u => ({ ...u, move: [{ kind: 'static', params: { maxSpeed: 1, accel: 0, turnRate: 0 } }] });

/** 把一方的電腦與武器收到的每一格、做出來的每一格都抄下來；世界不抄（只有地形、天氣） */
function tap(side, more = {}) {
  const log = [], sides = new Map(), n = { step: 0 }, put = (what, ...x) => log.push([n.step, what, ...structuredClone(x)]), mine = s => sides.get(s.tag) === side, B = { ...BEHAVIORS, ...more }, W = {};
  const behaviors = Object.fromEntries(Object.entries(B).map(([k, b]) => [k, { ...b, create: d => ({ ...b.create(d), tag: d.spec.tag ?? '' }),
    think(s, q, list, w, skill, rng, step) { const on = mine(s); n.step = step; if (on) put('think', q, list, skill, step); const p = b.think(s, q, list, w, skill, rng, step); if (on) put('plan', p); return p; },
    control(s, p, w) { const c = b.control(s, p, w); if (mine(s)) put('control', c); return c; } }]));
  for (const [k, w] of Object.entries(WEAPONS)) W[k] = { ...w,
    canFire(x, from, to, world) { const r = w.canFire?.(x, from, to, world) ?? ''; if (from.side === side) put('canFire', to, r); return r; },
    spawn(x, from, to, aim, rng, s) { w.spawn(x, from, to, aim, rng, s); if (from.side === side) put('spawn', to, aim, s.pos, s.vel); },
    step(x, s, to, world) { w.step(x, s, to, world); if (s.side === side) put('fly', to, s.pos, s.vel, s.id); } };
  return { log, parts: { behaviors, weapons: W }, name: (tag, who) => sides.set(tag, who) };
}
/** 兩份記錄從第 a 步到第 b 步要一樣 */
function alike(p, q, a, b, msg) {
  // 彈打到了沒有是真的世界決定的：飛行中的一枚一枚比，比到先沒了的那一刻
  const fly = l => { const m = new Map(); for (const x of l) if (x[1] === 'fly' && x[0] >= a && x[0] < b) { if (!m.has(x[5])) m.set(x[5], []); m.get(x[5]).push(x); } return m; }, f = fly(p), g = fly(q); assert.deepEqual([...f.keys()], [...g.keys()], msg); for (const [k, l] of f) { const m = g.get(k), n = Math.min(l.length, m.length); assert.deepEqual(l.slice(0, n), m.slice(0, n), `${msg}：第 ${k} 枚`); }
  const cut = l => l.filter(x => x[0] >= a && x[0] < b && x[1] !== 'fly'); const x = cut(p), y = cut(q); assert.ok(x.length > 100, `${msg}：記到 ${x.length} 筆`); for (let i = 0; i < Math.max(x.length, y.length); i++) assert.deepEqual(x[i], y[i], `${msg}：第 ${i} 筆`);
}

// ── 總測試一：位置
const HIDE = 15, smoke = (blocks = ['eye', 'radar'], x = {}) => ({ id: 'x', when: { t: HIDE }, do: { area: { id: 's', kind: 'smoke', at: [0, 0, -4000], radiusM: 1500, topM: 3000, blocks, ...x } } });
/** 目標在煙裡轉幾度；0＝照原來的走 */
function hidden(turn, side = 'blue') {
  const S = BEHAVIORS.surface, t = tap(side, { surface: { ...S, create: d => ({ ...S.create(d), n: 0 }), step(s, c, ...r) { if (s.n++ > (HIDE + 1) * 60 && turn && s.spec.tag === 'it') s.hdg += turn / 60; S.step(s, c, ...r); } } }); t.name('me', side); t.name('it', 'other');
  const b = open({ units: { post: armed([eye()], { tag: 'me' }), hull: { ...UNITS.hull, tag: 'it', sensors: [] } }, weapons: HOT, events: [smoke()], groups: [group('me', side, 'post', [0, 0, 0], { count: 2, order: { to: 'me', do: 'attack', target: 'it' } }), group('it', side === 'blue' ? 'red' : 'blue', 'hull', [-100, 0, -4000], { ...quiet, hdg: Math.PI / 2, speed: 14, order: { to: 'it', do: 'goto', at: [9000, 0, -4000] } })] }, t.parts);
  const at = []; const ev = run(b, HIDE + 14, () => at.push([...unit(b, 3).pos])); return { log: t.log, at, ev, b };
}
test('總測試・位置：目標躲進煙裡以後，不管它真的往哪走，電腦與武器收到的、做出來的都一樣', () => {
  for (const side of ['blue', 'red']) {
    const [a, b, c] = [0, 0.4, -0.7].map(t => hidden(t, side)), far = (x, y) => { const p = x.at.at(-1), q = y.at.at(-1); return Math.hypot(p[0] - q[0], p[2] - q[2]); }; assert.ok(far(a, b) > 80 && far(a, c) > 80, '真的走到不同的地方'); alike(a.log, b.log, 0, (HIDE + 14) * 60, side); alike(a.log, c.log, 0, (HIDE + 14) * 60, side);
    const shots = l => l.log.filter(x => x[1] === 'spawn' && x[0] > (HIDE + 2) * 60).length; assert.ok(shots(b) > 0, '記得的那幾秒還會朝最後看到的地方打'); assert.ok(a.log.some(x => x[1] === 'fly' && x[2] && x[0] > (HIDE + 2) * 60), '飛彈也在追');
  }
});

// ── 總測試二：身分
/** 兩個長得一樣的東西左右各一個，一個是敵人、一個是中立；`flip`＝兩個對調 */
function twins(flip, d, sensors, order) {
  const t = tap('blue'); t.name('me', 'blue'); const at = [[-600, 0, -d], [700, 0, -d]], x = setup(), it = still({ ...UNITS.blind }), b = open({ player: x.player, roles: [{ ...x.roles[0], main: 'it', start: { at: [0, 900, 4000], hdg: 0, speed: 40 } }], relations: [['blue', 'red', 'enemy']], weapons: HOT,
    units: { post: armed(sensors, { tag: 'me' }), blind: it, fake: { ...it, mistakenFor: 'blind' }, jet: { ...UNITS.jet, sensors: [] } }, groups: [group('me', 'blue', 'post', [0, 0, 0], { count: 2 }), group('it', 'red', 'blind', at[flip ? 1 : 0], quiet), group('no', 'green', 'fake', at[flip ? 0 : 1], quiet)] }, t.parts);
  b.sit({ ...SIT, unit: 5 }); b.step(600); if (order) b.command({ to: 'me', do: 'attack', target: order }); const rates = []; b.requestRate({ by: 'seat', want: 4 }); for (let i = 0; i < 300; i++) { b.advance(1 / 60); rates.push(b.snapshot().rate); }
  b.act('target.main'); b.step(2); const main = unit(b, b.snapshot().player.target?.unit)?.pos[0] ?? null; b.act('target.next'); b.step(2); const next = unit(b, b.snapshot().player.target?.unit)?.pos[0] ?? null; const ev = b.drain();
  return { log: t.log, main, next, rates, fired: of(ev, 'fire').length, seen: intel(b, 'blue').filter(c => c.iff !== 'friend').map(({ unit: _, ...c }) => c), alert: of(ev, 'alert').map(e => [e.step, e.who, e.data.level]) };
}
test('總測試・身分：兩個看起來一樣的，敵人和中立對調，電腦做的、換目標換到的、快轉倍率都一樣', () => {
  for (const [name, d, s, level, order] of [['雷達的光點', 5000, [radar()], 'unknown', 'it'], ['雷達的光點，打任何敵人', 5000, [radar()], 'unknown', 'any'], ['認錯種類', 5500, [eye()], 'suspect', 'it'], ['認錯種類，打任何敵人', 5500, [eye()], 'suspect', 'any']]) {
    const [a, b] = [twins(false, d, s, order), twins(true, d, s, order)]; assert.deepEqual(a.seen.map(c => c.level), [level, level], name); assert.deepEqual(a.seen, b.seen, name); alike(a.log, b.log, 660, 1e9, name); assert.deepEqual([a.main, a.next, a.rates, a.fired, a.alert], [b.main, b.next, b.rates, b.fired, b.alert], name); assert.ok(a.main !== null, name); if (level === 'suspect') assert.ok(a.fired > 0); else assert.equal(a.fired, 0);
  }
  const [a, b] = [false, true].map(f => twins(f, 2500, [eye()], 'it')); assert.ok(a.main < 0 && b.main > 0 && a.fired > 0, '靠近認清楚以後，才分得出來');
});

test('電腦與武器拿到的東西裡，沒有真的單位、沒有單位編號；目標只有情報編號', () => {
  const { log, b } = hidden(0), keys = new Set(), walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') for (const k in v) { keys.add(k); walk(v[k]); } }; for (const x of log) if (x[1] === 'think') walk(x.slice(2, 4)); for (const k of ['uid', 'unit', 'who', 'target', 'body', 'zones', 'life']) assert.equal(keys.has(k), false, k);
  const marks = log.filter(x => ['canFire', 'spawn', 'fly'].includes(x[1]) && x[2]).map(x => x[2]); assert.ok(marks.length > 100); for (const m of marks) { assert.deepEqual(Object.keys(m).sort(), ['body', 'id', 'type']); assert.deepEqual(Object.keys(m.body).sort(), ['pos', 'vel']); } assert.ok(b);
});

// ── 必改 1：看不到以後
test('記得的那幾秒：朝情報裡的位置打，不朝真的；忘掉以後不打', () => {
  const { log, at } = hidden(-0.7), deg = v => Math.atan2(v[0], -v[2]) * 180 / Math.PI, late = log.filter(x => x[1] === 'spawn' && x[2] && x[0] > (HIDE + 2) * 60); assert.ok(late.length, '有開火'); let off = 0; for (const [step, , to, , pos, vel] of late) { const real = at[step], aim = deg([to.body.pos[0] - pos[0], 0, to.body.pos[2] - pos[2]]); off = Math.max(off, Math.hypot(to.body.pos[0] - real[0], to.body.pos[2] - real[2])); assert.ok(Math.abs(deg(vel) - aim) < 1.5, `${deg(vel)} ${aim}`); } assert.ok(off > 60, `情報離真的 ${off} 公尺`);
  assert.equal(log.some(x => x[1] === 'spawn' && x[0] > (HIDE + 11) * 60), false);
});
test('會追的彈：導引頭沒被擋住就追真的；被擋住照射的那一方的情報，再來照最後看到的往前推', () => {
  const go = blocks => { const S = BEHAVIORS.surface, t = tap('blue', { surface: { ...S, create: d => ({ ...S.create(d), n: 0 }), step(s, c, ...r) { if (s.n++ > 11 * 60) s.hdg -= 0.7 / 60; S.step(s, c, ...r); } } }); t.name('me', 'blue'); const at = [], b = open({ units: { post: armed([eye()], { tag: 'me', weapons: [{ weapon: 'dart', range: 9000 }] }), hull: { ...UNITS.hull, sensors: [] } }, weapons: { ...HOT, dart: { ...HOT.dart, speed: 120 } }, events: [{ ...smoke(blocks), when: { t: 11 } }], groups: [group('me', 'blue', 'post', [0, 0, 0], { more: { ammo: { dart: 1 } }, order: { to: 'me', do: 'attack', target: 'it' } }), group('it', 'red', 'hull', [-100, 0, -4000], { ...quiet, hdg: Math.PI / 2, speed: 14, order: { to: 'it', do: 'goto', at: [9000, 0, -4000] } })] }, t.parts); run(b, 32, () => at.push([...unit(b, 2).pos])); const f = t.log.filter(x => x[1] === 'fly' && x[2] && x[0] < 31 * 60); assert.ok(f.length > 100); const [step, , m] = f.at(-1); return [Math.hypot(m.body.pos[0] - at[step][0], m.body.pos[2] - at[step][2]), f.at(-1)[0]]; };
  assert.ok(go(['eye'])[0] < 8, `只擋肉眼 ${go(['eye'])}`); assert.ok(go(['eye', 'radar'])[0] > 40, `都擋住 ${go(['eye', 'radar'])}`);
});

// ── 必改 2：自己和同隊
const NIGHT = gap => ({ env: { light: 0.08 }, rules: { friendlyFire: 'warn', friendlyId: 'by-sensor' }, units: { hull: { ...still(UNITS.hull), sensors: [eye(), radar()], weapons: [{ weapon: 'shell', range: 9000 }] } }, groups: [group('a', 'blue', 'hull', [0, 0, 0], { count: 3, at: [[0, 0, 0], [gap, 0, 0], [2 * gap, 0, 0]], order: { to: 'a', do: 'attack', target: 'any' } }), group('z', 'red', 'hull', [0, 0, -5000], quiet)] });
test('by-sensor：夜裡一隊三艘，不會把自己、同隊的當目標；打的是對面那一艘', () => {
  for (const gap of [250, 400, 800]) for (const [me, foe] of [['blue', 'red'], ['red', 'blue']]) { const x = NIGHT(gap); x.groups[0].side = me; x.groups[1].side = foe; const ev = run(open(x), 40); assert.equal(of(ev, 'fire').filter(e => e.target <= 3).length, 0, `${gap} ${me}`); assert.equal(of(ev, 'friendly-hit').length, 0); }
  const near = NIGHT(400); near.groups[1] = group('z', 'red', 'hull', [0, 0, -280], quiet); assert.ok(of(run(open(near), 40), 'fire').some(e => e.who <= 3 && e.target === 4), '認得出來的敵人照打');
});
test('by-sensor：自己這一隊一直在清單裡，位置準、一定是自己人；別隊的照感測認', () => {
  const got = [], S = BEHAVIORS.static, B = { ...BEHAVIORS, static: { ...S, think(s, q, list, ...r) { if (q.id === 'a') got.push([q.index, [...s.pos], structuredClone(list)]); return S.think(s, q, list, ...r); } } }, x = NIGHT(400); x.groups.push(group('mate', 'blue', 'hull', [0, 0, 3000], quiet)); run(open(x, { behaviors: B }), 20);
  const last = got.filter(g => g[0] === 1).at(-1), own = last[2].filter(c => c.id < 0); assert.deepEqual(own.map(c => [c.level, c.iff, c.errM, c.ageSec]), Array(3).fill(['confirmed', 'friend', 0, 0])); assert.ok(own.some(c => c.pos.every((v, i) => v === last[1][i]))); const rest = last[2].filter(c => c.id > 0); assert.equal(rest.length, 2, '別隊的一艘、敵人一艘'); assert.ok(rest.every(c => c.iff === 'unknown'));
});
test('by-sensor：玩家換目標換不到自己和同隊', () => {
  const x = setup(), b = open({ ...NIGHT(400), player: x.player, roles: [{ ...x.roles[0], unit: 'jet', start: { at: [100, 300, 500], hdg: 0, speed: 30 } }], units: { ...NIGHT(400).units, jet: { ...UNITS.jet, sensors: [radar()] } } }); const me = b.snapshot().player.unit; b.sit({ ...SIT, unit: me }); run(b, 6); const seen = new Set(); for (let i = 0; i < 12; i++) { b.act('target.next'); b.step(2); seen.add(b.snapshot().player.target?.unit); } assert.equal(seen.has(me), false); assert.ok(seen.size > 1);
  const view = b.snapshot(), c = view.intel.contacts.find(k => k.unit === me); assert.deepEqual([c.iff, c.level], ['friend', 'confirmed']); assert.ok(view.intel.contacts.some(k => k.id === view.player.target.contact), '光點對得回目標');
});
test('by-sensor：別隊的自己人擋在前面，認得出來才會停手；一直認得的時候一律停手', () => {
  const go = (friendlyId, x = 0) => of(run(open({ rules: { friendlyFire: 'warn', friendlyId }, weapons: HOT, units: { post: armed([eye()], { weapons: [{ weapon: 'gun', range: 9000 }] }), track: { ...UNITS.track, sensors: [] } }, groups: [group('me', 'blue', 'post', [0, 0, 0], { order: { to: 'me', do: 'attack', target: 'it' } }), group('mate', 'blue', 'track', [x, 0, -1500], quiet), group('it', 'red', 'blind', [0, 0, -3000], quiet)] }), 20), 'fire').length;
  assert.equal(go('always'), 0); assert.equal(go('by-sensor'), 0, '1,500 公尺認得出來'); assert.ok(go('by-sensor', 400) > 0);
});

// ── 必改 3：認清楚過的不翻面
test('認清楚過的，忘到一半只降一級，不會變成別的、不會換邊；再看到也不改口；全忘了才重來', () => {
  for (const [side, iff] of [['green', 'neutral'], ['red', 'enemy']]) {
    const units = { blind: still({ ...UNITS.blind, mistakenFor: 'strip' }) }, cloud = { id: 'x', when: { t: 10 }, do: { area: { id: 's', kind: 'smoke', at: [0, 0, -1500], radiusM: 700, topM: 3000, blocks: ['eye'], lifeSec: 7 } } };
    const b = open({ units, weapons: HOT, relations: [['blue', 'red', 'enemy']], events: [cloud], groups: [group('me', 'blue', 'post', [0, 0, 0], quiet), group('it', side, 'blind', [0, 0, -3000], quiet), group('x', side === 'red' ? 'green' : 'red', 'strip', [30000, 0, 30000], quiet)] }), saw = new Set(); run(b, 30, () => { const c = about(b, 'blue', 2); if (c) saw.add([c.level, c.type, c.iff].join()); });
    assert.deepEqual([...saw].sort(), [`confirmed,blind,${iff}`, `suspect,blind,${iff}`]);
  }
});

// ── 必改 4：開火的把關
test('看得出種類、兩邊都有那一種的：不知道是誰，不打；認清楚是敵人才打', () => {
  const go = (d, side) => { const b = open({ units: { post: armed([eye()], { weapons: [{ weapon: 'gun', range: 9000 }] }) }, weapons: HOT, relations: [['blue', 'red', 'enemy']], groups: [group('me', 'blue', 'post', [0, 0, 0], { order: { to: 'me', do: 'attack', target: 'any' } }), group('it', side, 'blind', [0, 0, -d], quiet), group('x', side === 'red' ? 'green' : 'red', 'blind', [30000, 0, 30000], quiet)] }), ev = run(b, 20), c = about(b, 'blue', 2); return [c.level, c.iff, of(ev, 'fire').length > 0]; };
  assert.deepEqual([go(6000, 'green'), go(6000, 'red'), go(3000, 'green'), go(3000, 'red')], [['suspect', 'unknown', false], ['suspect', 'unknown', false], ['confirmed', 'neutral', false], ['confirmed', 'enemy', true]]);
});
test('電腦寫 target（真的單位編號）、寫情報裡沒有的編號，都不會開火；玩家親手的照舊', () => {
  const S = BEHAVIORS.static, go = f => { const b = open({ units: { post: armed([eye()]) }, weapons: HOT, groups: [group('me', 'blue', 'post', [0, 0, 0]), group('it', 'red', 'blind', [0, 0, -2000], quiet)] }, { behaviors: { ...BEHAVIORS, static: { ...S, control: (s, p, w) => ({ ...S.control(s, p, w), fire: [{ weapon: 'gun', ...f }] }) } } }); run(b, 5); return of(run(b, 10), 'fire').length; };
  assert.deepEqual([go({ target: 2 }), go({ contact: 99 }), go({ contact: -1 })], [0, 0, 0]); assert.ok(go({ contact: 2 }) > 0); assert.ok(go({}) > 0, '沒有目標的（打一塊地方）照打');
});

// ── 必改 5：誤差不洩漏距離
test('看 `errM` 推不回真的距離，而且還是真的最大誤差：肉眼、雷達、測距儀，不同難度', () => {
  for (const [name, s, k] of [['肉眼', eye(), (e, err) => e / (Math.hypot(0.05, 0.005) * err)], ['雷達', radar({ errM: 5, errRad: 0.05 }), (e, err) => Math.sqrt(Math.max(0, (e / err) ** 2 - 25)) / 0.05], ['測距儀', eye({ errM: 40, errRad: 0.002 }), (e, err) => Math.sqrt(Math.max(0, (e / err) ** 2 - 1600)) / 0.002]]) for (const intelErr of [0.5, 1, 2]) {
    const b = open({ skill: { intelErr }, units: { post: { ...UNITS.post, sensors: [s] } }, groups: [group('me', 'blue', 'post', [0, 0, 0], quiet), group('it', 'red', 'blind', [0, 0, -5600], quiet)] }); run(b, 10); let by = 0, guess = 0, n = 0; for (let i = 0; i < 300; i++) { b.step(15); const c = about(b, 'blue', 2), r = Math.hypot(c.pos[0], c.pos[2]); assert.ok(Math.hypot(c.pos[0], c.pos[2] + 5600) <= c.errM + 1e-6, name); by += Math.abs(k(c.errM, intelErr) - 5600); guess += Math.abs(r - 5600); n++; }
    assert.ok(by / n >= guess / n * 0.9, `${name} ${intelErr}：推回來差 ${by / n}，本來就差 ${guess / n}`);
  }
});

// ── 過期的收尾
test('看不到以後才炸的彈，不會當場從情報消失；看著它炸的當場就不在', () => {
  const go = hide => { const fish = { ...T.weapons.fish, fuzeSpec: { signature: { eye: 0.5 } } }, b = open({ weapons: { fish }, units: { slow: { ...still(UNITS.hull), sensors: [] }, jet: { ...UNITS.jet, sensors: [eye()], weapons: [{ weapon: 'fish', range: 3000 }] } }, groups: [group('ship', 'blue', 'slow', [0, 0, 0], quiet), group('look', 'blue', 'post', [3000, 0, 250], quiet), group('air', 'red', 'jet', [0, 60, 2600], { speed: 80, more: { ammo: { fish: 1 } }, order: { to: 'air', do: 'attack', target: 'ship' } })], ...(hide ? { events: [{ id: 'x', when: { t: 20 }, do: { area: { id: 's', kind: 'smoke', at: [0, 0, 200], radiusM: 170, topM: 40, blocks: ['eye'] } } }] } : {}) }), has = () => intel(b, 'blue').some(c => c.type === 'torpedo'); let hit = -1, seen = false; for (let i = 0; i < 12000 && hit < 0; i++) { b.step(1); seen ||= has(); if (of(b.drain(), 'hit').length) hit = i; } assert.ok(hit > 0 && seen); b.step(20); return has(); };
  assert.deepEqual([go(false), go(true)], [false, true]);
});
test('飛機收回船上：看著它降落的，情報當場就沒有它', () => {
  const deck = { ...still(UNITS.deck), sensors: [], carries: [{ what: 'jet', count: 4, intervalSec: 2, exit: 'deck' }] }, b = open({ units: { deck, jet: { ...UNITS.jet, sensors: [] } }, groups: [group('look', 'blue', 'post', [2500, 0, 0], quiet), group('cv', 'red', 'deck', [0, 0, 0], { ...quiet, order: { to: 'cv', do: 'launch', group: 'air' } }), group('air', 'red', 'jet', [0, 0, 0], { enter: 'event', more: { aboard: 'cv', ammo: {} } })] }); run(b, 20); assert.ok(about(b, 'blue', 3)); b.command({ to: 'air', do: 'withdraw' }); let down = false, had = false; for (let i = 0; i < 20000 && !down; i++) { had = !!about(b, 'blue', 3); b.step(1); down = of(b.drain(), 'leave').some(e => e.data.why === 'aboard'); } assert.ok(down); assert.ok(had, '降落前看得到'); b.step(20); assert.equal(about(b, 'blue', 3), null);
});
