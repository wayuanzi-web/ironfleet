// 傷害：一個入口、三態、分區讀形狀（規定 16、21；CAP-50 的格式）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, of, unit } from './lab.js';
import { group, direct, parts } from './fakes.js';
import { HULL, UNITS, zonedParts, tables } from './zoned.js';
import { openZones, spread, mend, dueNow, works, penAt, armorAt, gapTo, rayTo, firstZone, shaped, BLAST_ZONES, setZone } from '../damage.js';

const alone = { player: null, roles: [], goal: null, endWhen: { t: 900 } };
const hitOn = (x = {}) => ({ step: 100, kind: 'blast', power: 50, radiusM: 0, penMm: null, holeM2: 0, igniteP: 0, local: [0, 0, 0], localDir: [0, -1, 0], cause: 'x', ...x });
const Z = (zone, x = {}) => ({ zone, kind: 'hull', shape: 'box', at: [0, 0, 0], size: [2, 2, 2], hp: 100, ...x });

// ── 三態
test('三態：打到零是摧毀，單次吃到 suppress 以上是壓制，不到的只扣耐久', () => {
  const l = [Z('a', { suppress: 30, recoverSec: 10 })], s = openZones(l); const go = p => { spread(l, s, hitOn({ power: p })); return [s.a.state, s.a.hp, s.a.until]; };
  assert.deepEqual(go(29), ['ok', 71, 0]); assert.deepEqual(go(30), ['suppressed', 41, 700]); assert.deepEqual(go(5), ['suppressed', 36, 700], '小的一下不延長'); assert.deepEqual(go(50), ['destroyed', 0, 0]); assert.deepEqual(go(50), ['destroyed', 0, 0]); assert.equal(s.a.hpFrac, 0);
});
test('恢復：時間到了壓制變回好的，耐久不回來；recoverSec 是 0 不會自己恢復；suppress 是 null 打不啞', () => {
  const l = [Z('a', { suppress: 1, recoverSec: 10 }), Z('b', { suppress: 1, recoverSec: 0 }), Z('c', { suppress: null })], s = openZones(l); for (const z of l) spread([z], s, hitOn({ power: 20 })); assert.deepEqual(['a', 'b', 'c'].map(k => s[k].state), ['suppressed', 'suppressed', 'ok']);
  assert.equal(dueNow(l, s, 699), false); mend(l, s, 699); assert.equal(s.a.state, 'suppressed'); assert.equal(dueNow(l, s, 700), true); mend(l, s, 700); assert.deepEqual([s.a.state, s.a.hp, s.a.until, s.b.state], ['ok', 80, 0, 'suppressed']); mend(l, s, 1e6); assert.equal(s.b.state, 'suppressed');
});
test('搶修：repairSec 寫了幾秒，壞掉以後那麼久補好；null 永遠壞著', () => { const l = [Z('a', { repairSec: 5 }), Z('b', { repairSec: null })], s = openZones(l); for (const z of l) spread([z], s, hitOn({ power: 999 })); mend(l, s, 399); assert.equal(s.a.state, 'destroyed'); mend(l, s, 400); assert.deepEqual([s.a.state, s.a.hp, s.b.state], ['ok', 100, 'destroyed']); });
test('要電的分區：沒有電就不能用，狀態還是好的', () => { const s = openZones([Z('a')]).a; assert.deepEqual([works(Z('a', { needsPower: true }), s, true), works(Z('a', { needsPower: true }), s, false), works(Z('a'), s, false)], [true, false, true]); });
test('開場配分區：前段帶來的優先，沒帶的照這一段；整隊壞的與單區壞的取比較糟的', () => {
  const l = [Z('a', { repairSec: 2 }), Z('b'), Z('c')], s = openZones(l, { all: 'suppressed', zones: { a: 'destroyed', b: 'ok' }, fires: [{ zone: 'c', size: 0.4 }] }); assert.deepEqual(['a', 'b', 'c'].map(k => [s[k].state, s[k].hp, s[k].fire]), [['destroyed', 0, 0], ['suppressed', 100, 0], ['suppressed', 100, 0.4]]); assert.equal(s.a.until, 120);
  const c = openZones(l, { all: 'destroyed' }, { zones: { a: { state: 'ok', hp: 40 } }, fires: [] }); assert.deepEqual([c.a.state, c.a.hp, c.a.hpFrac, c.b.state], ['ok', 40, 0.4, 'destroyed']);
});
test('同一步兩下，先算哪一下都一樣', () => {
  const l = [Z('a', { suppress: 40, recoverSec: 9 }), Z('b', { at: [0, 0, 5], suppress: 10, recoverSec: 3 })]; for (const [p, q] of [[45, 30], [60, 50], [12, 39], [45, 70]]) { const go = o => { const s = openZones(l); for (const x of o) spread(l, s, hitOn({ power: x, radiusM: 9 })); return Object.values(s).map(z => [z.state, +z.hp.toFixed(9), z.until]); }; assert.deepEqual(go([p, q]), go([q, p])); }
});

// ── 分到哪幾區
test('爆炸：每一區照最近的一點往外遞減，半徑外不扣，最多六區', () => {
  const l = [Z('a'), Z('b', { at: [0, 0, 6] }), Z('c', { at: [0, 0, 40] })], s = openZones(l), r = spread(l, s, hitOn({ power: 80, radiusM: 10 })); assert.equal(s.a.hp, 20); assert.equal(s.b.hp, 100 - 80 * 0.75); assert.equal(s.c.hp, 100); assert.deepEqual(r.zones.map(z => z.zone), ['a', 'b']);
  const many = Array.from({ length: 9 }, (_, i) => Z('z' + i, { at: [0, 0, i * 3] })), m = openZones(many); assert.deepEqual(spread(many, m, hitOn({ radiusM: 100 })).zones.map(z => z.zone), many.slice(0, BLAST_ZONES).map(z => z.zone));
});
test('直接打中：扣路上第一個碰到的那一區；都沒碰到算最近的', () => {
  const s = openZones(HULL), at = (local, localDir) => spread(HULL, s, hitOn({ power: 1, local, localDir })).zones[0].zone;
  assert.deepEqual([at([0, 30, -60], [0, -1, 0]), at([0, 30, 0], [0, -1, 0]), at([30, 0, 0], [-1, 0, 0]), at([0, 0, 130], [0, 0, -1]), at([0, 40, 90], [0, -1, 0]), at([0, 60, 0], [0, 1, 0])], ['t1', 'bridge', 'mid', 'stern', 'stern', 'bridge']);
});
test('四種形狀：最近距離與射線', () => {
  const half = 12, S = { sphere: { shape: 'sphere', at: [0, 0, 0], r: 2 }, capsule: { shape: 'capsule', at: [0, 0, -5], to: [0, 0, 5], r: 1 }, box: { shape: 'box', at: [0, 0, 0], size: [2, 4, 6] }, section: { shape: 'section', at: [0, 0, 0], z0: -3, z1: 3, y0: -8, y1: 8 } }, ray = { t: 0, normal: [0, 0, 0] };
  const want = { sphere: [8, 8, [1, 0, 0]], capsule: [9, 9, [1, 0, 0]], box: [9, 9, [1, 0, 0]], section: [0, 0, [1, 0, 0]] };
  for (const [k, [gap, t, n]] of Object.entries(want)) { assert.ok(Math.abs(gapTo(S[k], [10, 0, 0], half) - gap) < 1e-9, k); assert.equal(rayTo(S[k], [10, 0, 0], [-1, 0, 0], half, ray), true, k); assert.ok(Math.abs(ray.t - t) < 1e-9, k + ray.t); assert.deepEqual(ray.normal.map(v => Math.round(v) + 0), n, k); assert.equal(rayTo(S[k], [10, 0, 0], [0, 1, 0], k === 'section' ? 5 : half, ray), false, k + ' 往旁邊'); }
  assert.equal(rayTo(S.capsule, [0, 0, 20], [0, 0, -1], half, ray), true); assert.equal(ray.t, 14); assert.ok(Math.abs(gapTo(S.section, [15, 0, 7], half) - 5) < 1e-9); assert.equal(rayTo(S.sphere, [10, 0, 0], [1, 0, 0], half, ray), false, '背對的不算');
  assert.equal(firstZone(HULL, [0, 50, -60], [0, -1, 0], 30, half, ray), -1, '30 公尺內還沒碰到'); assert.equal(HULL[firstZone(HULL, [0, 50, -60], [0, -1, 0], 40, half, ray)].zone, 't1'); assert.deepEqual([shaped(HULL), shaped([{ zone: 'x' }]), shaped(undefined)], [true, false, false]);
});
test('水下的傷害不扣分區，破口由船自己收', () => { const s = openZones(HULL), r = spread(HULL, s, hitOn({ kind: 'underwater', power: 99, holeM2: 5 })); assert.equal(r.result, 'burst'); assert.deepEqual(r.zones, []); assert.ok(Object.values(s).every(z => z.state === 'ok' && z.hpFrac === 1)); });
test('著火：機率乘那一區好不好燒；沒給亂數就不會著火', () => { const l = [Z('a', { fire: 0.5 }), Z('b', { fire: 0 })], go = (z, roll) => { const s = openZones([z]); spread([z], s, hitOn({ power: 1, igniteP: 1 }), roll ? { roll } : {}); return s[z.zone].fire > 0; }; assert.deepEqual([go(l[0], () => 0.4), go(l[0], () => 0.6), go(l[1], () => 0), go(l[0])], [true, false, false, false]); });

// ── 穿甲
test('穿深照飛行距離內插；沒有表就是不看裝甲', () => { const t = [[0, 100], [1000, 80], [5000, 40]]; assert.deepEqual([penAt(t, -5), penAt(t, 500), penAt(t, 3000), penAt(t, 9999), penAt(null, 1), penAt([], 1)], [100, 90, 60, 40, null, null]); });
test('分面的裝甲：前後左右上各一個數，沒寫的用 side', () => { const a = { front: 80, side: 40, rear: 20, top: 15 }; assert.deepEqual([[0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 1, 0]].map(n => armorAt(a, n)), [80, 40, 40, 20, 15]); assert.deepEqual([armorAt({ side: 9 }, [0, 1, 0]), armorAt(7, [1, 0, 0]), armorAt(undefined, [1, 0, 0])], [9, 7, 0]); });
test('打不穿、彈開、打穿；斜著打要更厚的穿深', () => {
  const l = [Z('a', { armorMm: 50 })], go = (penMm, deg) => { const s = openZones(l), a = deg * Math.PI / 180, dir = [-Math.cos(a), 0, -Math.sin(a)]; const r = spread(l, s, hitOn({ kind: 'pierce', power: 10, penMm, local: [1, 0, 0.9], localDir: dir })); return [r.result, s.a.hp]; };
  assert.deepEqual(go(49, 0), ['no-pen', 100]); assert.deepEqual(go(51, 0), ['pen', 90]); assert.deepEqual(go(60, 45), ['no-pen', 100]); assert.deepEqual(go(80, 45), ['pen', 90]); assert.deepEqual(go(999, 80), ['ricochet', 100]); assert.deepEqual(go(null, 80), ['pen', 90]);
});
test('穿得夠深的一路往裡走：先穿船身，再穿彈藥庫；穿不到裡面的停在外面', () => { const go = penMm => { const s = openZones(HULL); return spread(HULL, s, hitOn({ kind: 'pierce', power: 60, penMm, local: [12, -2, -60], localDir: [-1, 0, 0] }), { half: 12 }).zones.map(z => z.zone)[0] ?? 'none'; }; assert.deepEqual([go(90), go(120), go(160)], ['none', 'bow', 'mag']); });

// ── 任何武器打任何目標，走同一個接口（規定 21）
const AT = { hull: [900, 0, 0], jet: [900, 60, 0], track: [900, 0, 0], strip: [900, 0, 0], post: [900, 0, 0], team: [900, 0, 0] };
const KIND = { gun: ['pierce', {}], shell: ['pierce', {}], ap: ['pierce', { class: 'shell' }], egg: ['blast', {}], dart: ['blast', {}], fish: ['underwater', {}] };
for (const target of Object.keys(AT)) for (const [weapon, [kind]] of Object.entries(KIND)) test(`${weapon} 打 ${target}`, () => {
  const T = tables(), w = { ...T.weapons[weapon], class: 'gun', speed: 600, spread: 0, reloadSec: 0.5 }, under = kind === 'underwater', penTable = weapon === 'ap' ? T.weapons.ap.ammo[0].pen : null; let seen = 0;
  const shot = { ...direct, onHit: (a, s, t, u, rng) => { seen++; return { ...direct.onHit(a, s, t, u, rng), penMm: penAt(penTable, s.run) }; } };
  const b = open({ ...alone, tables: { ...T, units: { ...T.units, jet: { ...T.units.jet, move: [{ kind: 'fixed-wing', params: { maxSpeed: 0.1, accel: 1, turnRate: 0 } }] }, mast: { ...T.units.post, size: { lo: [-1, 0, -1], hi: [1, 4, 1] }, weapons: [{ weapon: 'w', range: 3000 }] } }, weapons: { ...T.weapons, w } }, groups: [group('us', 'blue', 'mast', [0, 0, 0], { more: { ammo: { w: 1 } }, order: { to: 'us', do: 'attack', target: 'foe' } }), group('foe', 'red', target, AT[target], { more: { ammo: {} } })] }, { ...zonedParts(), weapons: { ...parts().weapons, gun: shot } });
  const ev = run(b, 6), hit = of(ev, 'hit')[0], u = unit(b, 2) ?? b.save(); assert.equal(seen, 1); assert.ok(hit, '打得到'); for (const k of ['by', 'cause', 'release', 'credit', 'weapon', 'shot']) assert.ok(hit[k], k); assert.equal(hit.target, 2);
  const blunt = weapon === 'ap' && target === 'hull'; assert.equal(hit.impact.result, blunt ? 'no-pen' : kind === 'pierce' ? 'pen' : 'burst'); if (!under) assert.equal(Object.values(u.zones).some(z => z.hpFrac < 1), !blunt); if (blunt) assert.equal(of(ev, 'zone').length, 0);
});

// ── 接到交戰裡
test('船照分區的形狀判：桅杆旁邊的空氣打不到，艦橋打得到；沒寫形狀的照外框', () => {
  const go = (z, zoned = true) => { const T = tables({ mast: { ...UNITS.post, size: { lo: [-1, 0, -1], hi: [1, 4, 1] }, weapons: [{ weapon: 'gun', range: 9000 }] } }), b = open({ ...alone, tables: zoned ? T : { ...T, units: { ...T.units, hull: { ...UNITS.hull, zones: [{ zone: 'all', kind: 'hull', hp: 99 }] } } }, groups: [group('us', 'blue', 'mast', [300, 14, z], { more: { ammo: { gun: 1 } }, order: { to: 'us', do: 'attack-area', at: [-300, 0, z] } }), group('foe', 'red', 'hull', [0, 0, 0], { more: { ammo: {} } })] }, { ...zonedParts(), weapons: { ...parts().weapons, gun: { ...direct, spawn(_w, a, _b, _aim, _r, s) { s.pos = [...a.body.pos]; s.vel = [-600, 0, 0]; s.dies = 120; } } }, sense: undefined }); return of(run(b, 3), 'hit').map(e => e.data.zone); };
  assert.deepEqual(go(0), ['bridge']); assert.deepEqual(go(30), []); assert.deepEqual(go(30, false), ['all']);
});
test('被波及的照它自己的座標算：同一顆炸彈，兩艘挨到的是靠近爆點的那一段', () => {
  const T = tables(), b = open({ ...alone, tables: T, events: [{ id: 'x', when: { t: 1 }, do: { blast: { at: [0, 0, 0], power: 100, radiusM: 40, chargeKg: 50 } } }], groups: [group('a', 'red', 'hull', [0, 0, 110], { more: { ammo: {} } }), group('b', 'red', 'hull', [0, 0, -110], { more: { ammo: {} } })] }, zonedParts()); const ev = run(b, 2);
  const low = i => Object.entries(unit(b, i).zones).filter(([, z]) => z.hpFrac < 1).map(([k]) => k); assert.deepEqual(low(1), ['bow']); assert.deepEqual(low(2), ['stern']); assert.deepEqual(of(ev, 'hit').map(e => [e.by, e.cause, e.credit, e.impact.result]), [[1, 'timeline', undefined, 'near-miss'], [2, 'timeline', undefined, 'near-miss']]);
});
test('打啞的砲位時間到了自己恢復，發得出事件；存了還原接得上', () => {
  const T = tables(), b = open({ ...alone, tables: T, events: [{ id: 'x', when: { t: 1 }, do: { blast: { at: [0, 3, 0], power: 20, radiusM: 30 } } }], groups: [group('g', 'red', 'post', [0, 0, 0], { more: { ammo: {} } })] }, zonedParts()); run(b, 5); assert.equal(unit(b, 1).zones.gun.state, 'suppressed');
  const c = b.core.restoreBattle(b.save(), b.rules); for (const v of [b, c]) { const z = of(run(v, 8), 'zone'); assert.deepEqual(z.map(e => [e.data.state, e.cause, e.by]), [['ok', 'recovered', 1]]); assert.equal(unit(v, 1).zones.gun.state, 'ok'); } assert.equal(b.hash(), c.hash());
});
test('打到的那一面是世界座標：船轉了向，效果的朝向跟著轉', () => {
  const T = tables({}, { gun: { ...tables().weapons.gun, spread: 0 } }), go = hdg => { const b = open({ ...alone, tables: T, groups: [group('us', 'blue', 'post', [600, 1, 0], { more: { ammo: { gun: 1 } }, order: { to: 'us', do: 'attack', target: 'foe' } }), group('foe', 'red', 'hull', [0, 0, 0], { hdg, more: { ammo: {} } })] }, zonedParts()); return of(run(b, 5), 'hit')[0].impact.normal.map(v => Math.round(v) + 0); }; assert.deepEqual(go(0), [1, 0, 0]); assert.deepEqual(go(Math.PI / 2), [1, 0, 0]); assert.deepEqual(go(Math.PI), [1, 0, 0]);
});

// ── 近失
test('穿甲彈沒打中船：照爆炸的距離遞減算，不算打穿', () => {
  const go = (kind, x) => { const shot = { ...direct, canFire: undefined, spawn(_w, _a, _b, _aim, _r, s) { s.pos = [12 + x, 20, 0]; s.vel = [0, -300, 0]; s.dies = 60; }, onHit: () => ({ kind, power: 300, radiusM: 30, penMm: 400, igniteP: 0 }) }, b = open({ ...alone, tables: tables(), groups: [group('us', 'blue', 'post', [900, 0, 0], { more: { ammo: { gun: 1 } }, order: { to: 'us', do: 'attack', target: 'foe' } }), group('foe', 'red', 'hull', [0, 0, 0], { more: { ammo: {} } })] }, { ...zonedParts(), weapons: { ...parts().weapons, gun: shot } }), ev = run(b, 3); return { h: of(ev, 'hit'), lost: 400 - b.core.restoreBattle(b.save(), b.rules).snapshot().units.get(2).zones.mid.hpFrac * 400 }; };
  const ap = go('pierce', 25), he = go('blast', 25); assert.deepEqual(ap.h.map(e => e.impact.result), ['near-miss']); assert.equal(ap.lost, he.lost); assert.ok(ap.lost > 80 && ap.lost < 95, String(ap.lost)); assert.ok(go('pierce', 5).lost > ap.lost * 2); assert.equal(go('pierce', 31).lost, 0);
});
test('著火的機會也跟著距離變少', () => { const l = [Z('a', { fire: 1 })], go = (m, roll) => { const s = openZones(l); spread(l, s, hitOn({ kind: 'blast', power: 1, radiusM: 10, igniteP: 1, local: [0, 0, 1 + m] }), { roll: () => roll }); return s.a.fire > 0; }; assert.equal(go(0, 0.9), true); assert.equal(go(8, 0.9), false); assert.equal(go(8, 0.3), true); });

// ── 恢復從現在數
test('晚進場的、時間表叫的、放出來的：壓制與搶修都從那一刻開始數', () => {
  const T = tables({ post: { ...UNITS.post, zones: UNITS.post.zones.map(z => ({ ...z, recoverSec: 20 })) } }), go = (enter, events = []) => { const b = open({ ...alone, tables: T, events: [{ id: 'in', when: { t: 60 }, do: { spawn: 'g' } }, ...events], groups: [group('g', 'red', 'post', [0, 0, 0], { enter, more: { ammo: {}, ...(events.length ? {} : { initial: { zones: { gun: 'suppressed' } } }) } })] }, zonedParts()); return of(run(b, 120), 'zone').filter(e => e.data.state === 'ok').map(e => Math.round(e.step / 60)); };
  assert.deepEqual(go('start'), [20]); assert.deepEqual(go('event'), [80]); const hit = t => [{ id: 'x', when: { t }, do: { zone: 'g', set: { gun: 'suppressed' } } }]; assert.deepEqual(go('start', hit(30)), [50]); assert.deepEqual(go('event', hit(30)), [80], '還沒進場就改的，進場才開始數');
  const l = [Z('a', { repairSec: 60 }), Z('b', { recoverSec: 5 })], s = openZones(l, null, { zones: { a: { state: 'destroyed', hp: 0 } } }, 9000); assert.deepEqual([s.a.until, s.b.until], [12600, 0]); setZone(l, s, 'b', 'suppressed', 9000); assert.equal(s.b.until, 9300); setZone(l, s, 'a', 'ok', 9000); assert.deepEqual([s.a.state, s.a.hpFrac, s.a.until], ['ok', 1, 0]); setZone(l, s, 'nobody', 'ok', 1);
});
test('還沒進場就被壓制的：進場以前存檔、讀回來，恢復的時間一樣', () => {
  const T = tables({ post: { ...UNITS.post, zones: UNITS.post.zones.map(z => ({ ...z, recoverSec: 5 })) } }), b = open({ ...alone, tables: T, events: [{ id: 'x', when: { t: 2 }, do: { zone: 'g', set: { gun: 'suppressed' } } }, { id: 'in', when: { t: 15 }, do: { spawn: 'g' } }], groups: [group('g', 'red', 'post', [0, 0, 0], { enter: 'event', more: { ammo: {} } })] }, zonedParts());
  const back = x => of(run(x, 30), 'zone').filter(e => e.data.state === 'ok').map(e => e.step); run(b, 10); const c = b.core.restoreBattle(b.save(), b.rules), want = back(b); assert.equal(want.length, 1); assert.ok(Math.abs(want[0] - 1200) <= 1, String(want)); assert.deepEqual(back(c), want); assert.equal(c.hash(), b.hash());
});
