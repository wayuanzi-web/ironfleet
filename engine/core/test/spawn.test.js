// 進場點：寫死的，或跟著一隊、進場那一刻才算。假的船與飛機，自己寫的開場資料。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, of, named, BUSY, hands } from './lab.js';
import { eyes, flatSea, group, SIT, SLOTS } from './fakes.js';
import { UNITS, zonedParts, tables } from './zoned.js';
import { turn } from '../geom.js';
import { replay } from '../replay.js';

const D = Math.PI / 180, near = (a, b, m = 0.01) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < m, `${a} ≠ ${b}`));
const rel = (fwdM, rightM, x = {}) => ({ offset: { of: 'fleet', fwdM, rightM }, turnRad: 0, alt: 0, speed: 10, ...x });
/** 艦隊往東走，10 秒後 `late` 進場 */
const SCENE = (from, x = {}) => ({ player: null, roles: [], endWhen: { t: 600 },
  groups: [group('fleet', 'red', 'hull', [0, 0, 0], { hdg: 90 * D, speed: 15, order: { to: 'fleet', do: 'goto', at: [90000, 0, 0] } }), group('late', 'red', x.unit ?? 'hull', [-9000, 0, 9000], { hdg: 0, speed: 0, enter: 'event', from, ...x.group }), group('foe', 'blue', 'post', [30000, 0, 30000])],
  events: [{ id: 'in', when: { t: x.t ?? 10 }, do: { spawn: 'late' } }, ...x.events ?? []], ...x.setup });
/** 跑到進場那一步剛做完 */
const enter = (b, max = 60) => { for (let i = 0; i < max * 60 && !named(b, 'late').length; i++) run(b, 1 / 60); return named(b, 'late'); };
const dir = q => { const f = turn(q, 0, 0, -1, [0, 0, 0]); return Math.atan2(f[0], -f[2]); }, hdgOf = u => dir(u.prevRot);
/** 進場那一步開始時，`u` 在 `f` 的前方、右邊幾公尺（位置與航向都看上一步的，就是核心算的那一刻） */
const seat = (u, f) => { const h = hdgOf(f), x = u.prevPos[0] - f.prevPos[0], z = u.prevPos[2] - f.prevPos[2]; return [Math.sin(h) * x - Math.cos(h) * z, Math.cos(h) * x + Math.sin(h) * z]; };

test('進場那一刻才算：艦隊走到哪，就在它的前方幾公尺、右邊幾公尺，照它的航向轉', () => {
  const b = open(SCENE(rel(1500, -600, { turnRad: 30 * D, speed: 12 }))), [u] = enter(b), f = named(b, 'fleet')[0]; assert.ok(f.pos[0] > 100, '艦隊真的走了一段');
  near(seat(u, f), [1500, -600]); assert.ok(u.pos[2] < f.pos[2] - 500, '往東走，左邊＝北');
  near([hdgOf(u) - hdgOf(f)], [30 * D], 1e-6); near([Math.hypot(...u.vel)], [12], 0.5); near(u.prevPos, u.pos, 1);
});
test('寫死的那一種照寫的擺；沒寫 from 的照舊在 at', () => {
  const fixed = enter(open(SCENE({ at: [700, 0, 800], hdg: 45 * D, speed: 5 })))[0]; near([fixed.pos[0], fixed.pos[2]], [700, 800], 1); near([hdgOf(fixed)], [45 * D]); const old = enter(open(SCENE(undefined)))[0]; near([old.pos[0], old.pos[2]], [-9000, 9000], 1);
});
test('跟著的那一隊沉了：用它最後的位置與航向', () => {
  const x = SCENE(rel(2000, 0), { t: 200 }); x.groups[0].more = { initial: { flood: [{ zone: 'a', frac: 3.9 }] } }; const b = open(x); let last = null; for (let i = 0; i < 199; i++) { run(b, 1); const f = named(b, 'fleet')[0]; if (f.life === 'gone') { last = structuredClone({ pos: f.pos, rot: f.rot }); break; } } assert.ok(last, '真的沉了');
  const [u] = enter(b, 200); near(seat(u, { prevPos: last.pos, prevRot: last.rot }), [2000, 0]); assert.equal(u.prevPos[1], 0, '艦隊在海底，新的在海面');
});
test('好幾艘的隊跟著第一個還能打的；第一艘前一段就沉了，跟第二艘；都沉了，跟第一艘', () => {
  for (const [carried, z] of [[[null, null], 3000], [[{ life: 'gone' }, null], 8000], [[{ life: 'gone' }, { life: 'gone' }], 3000]]) {
    const x = SCENE(rel(0, 3000)); Object.assign(x.groups[0], { count: 2, at: [[0, 0, 0], [0, 0, 5000]], more: { carried } }); const [u] = enter(open(x)); assert.ok(Math.abs(u.pos[2] - z) < 30, `${u.pos[2]} ≠ ${z}`);
  }
});
test('好幾架一起進場：從那一點照隊形排開；飛機至少離地 150 公尺', () => {
  const b = open(SCENE(rel(8000, 0, { turnRad: Math.PI, alt: 2000, speed: 150 }), { unit: 'jet', group: { count: 3, more: { formation: { type: 'line', spacingM: 80 } } } })), l = enter(b), f = named(b, 'fleet')[0]; assert.equal(l.length, 3);
  l.forEach((u, i) => near([...seat(u, f), u.prevPos[1]], [8000, -80 * i, 2000]));   // 迎面飛來，它的右邊是艦隊的左邊
  const low = enter(open(SCENE(rel(8000, 0, { alt: 10, speed: 150 }), { unit: 'jet' })))[0]; assert.ok(low.pos[1] >= 149, String(low.pos[1]));
});
test('名額滿了晚進場的，照自己進場那一刻的艦隊算', () => {
  const x = SCENE(rel(0, 1500), { t: 1, group: { count: 2, more: { formation: { type: 'column', spacingM: 300 } } } }); x.slots = { ...SLOTS, ship: 3 }; x.groups.push(group('gap', 'red', 'hull', [-9000, 0, 9000], { more: { initial: { flood: [{ zone: 'a', frac: 3 }] } } }));
  const b = open(x); run(b, 2); assert.equal(named(b, 'late').length, 1); const was = named(b, 'fleet')[0].pos[0]; let u = null; for (let i = 0; i < 200 * 60 && !u; i++) { run(b, 1 / 60); u = named(b, 'late')[1] ?? null; }
  const f = named(b, 'fleet')[0]; assert.ok(f.pos[0] - was > 100, '等了一陣子'); near(seat(u, f), [-300, 1500]);
});
test('旁邊是淺灘：往艦隊那邊退到夠深，不貼到船身', () => {
  const sea = flatSea(), shoal = { create: d => { const w = sea.create(d); return { ...w, depth: (x, z) => z > 1000 ? 2 : 500 }; } };
  const [u] = enter(open(SCENE(rel(0, 3000)), { world: shoal })); assert.ok(u.pos[2] <= 1000 && u.pos[2] > 500, String(u.pos[2]));
  const [v] = enter(open(SCENE(rel(0, 3000)), { world: { create: d => ({ ...sea.create(d), depth: (x, z) => z > 50 ? 2 : 500 }) } })); assert.ok(v.pos[2] >= 200, '不夠深也不疊到艦隊身上 ' + v.pos[2]);
});
test('進場以前時間表改過的，定了位置還在', () => {
  const go = from => { const b = open(SCENE(from, { events: [{ id: 'lamp', when: { t: 3 }, do: { light: 'late', to: 'on' } }, { id: 'gun', when: { t: 4 }, do: { zone: 'late', set: { 'turret-a': 'destroyed' } } }] })), [u] = enter(b); return [u.aux.lamp, u.zones['turret-a'].state]; };
  assert.deepEqual(go(undefined), [1, 'destroyed']); assert.deepEqual(go(rel(1500, 0)), [1, 'destroyed']);
});
test('壓制從進場那一刻開始數，和沒寫 from 的一樣', () => {
  const T = tables({ post: { ...UNITS.post, zones: UNITS.post.zones.map(z => ({ ...z, recoverSec: 20 })) } }), go = (from, late) => { const b = open({ player: null, roles: [], goal: null, endWhen: { t: 900 }, tables: T, events: [{ id: 'in', when: { t: 60 }, do: { spawn: 'g' } }, ...late ? [{ id: 'x', when: { t: 30 }, do: { zone: 'g', set: { gun: 'suppressed' } } }] : []], groups: [group('g', 'red', 'post', [0, 0, 0], { enter: 'event', from, more: { ammo: {}, ...(late ? {} : { initial: { zones: { gun: 'suppressed' } } }) } })] }, zonedParts()); return of(run(b, 120), 'zone').filter(e => e.data.state === 'ok').map(e => Math.round(e.step / 60)); };
  for (const late of [false, true]) { assert.deepEqual(go(undefined, late), [80]); assert.deepEqual(go({ at: [50, 0, 0], hdg: 0, speed: 0 }, late), [80]); }
});
test('進場前存檔、讀回來再打，和沒存過的一模一樣；整場重播也對得上', () => {
  const x = () => ({ ...BUSY(), events: [{ id: 'in', when: { t: 12 }, do: { spawn: 'late' } }, { id: 'lamp', when: { t: 3 }, do: { light: 'late', to: 'on' } }] }), scene = () => { const s = x(); s.groups.push(group('late', 'red', 'jet', [0, 900, 0], { count: 2, enter: 'event', from: { offset: { of: 'bb', fwdM: 4000, rightM: -500 }, turnRad: 0.3, alt: 900, speed: 150 } })); return s; };
  const a = open(scene()); run(a, 8); const b = a.core.restoreBattle(a.save(), a.rules); run(a, 20); run(b, 20); assert.equal(named(b, 'late').length, 2); assert.equal(b.hash(), a.hash());
  const c = open(scene()), press = hands(4, { ...SIT, unit: 12 }); run(c, 30, press); const d = open(JSON.parse(JSON.stringify(scene()))); assert.equal(replay(d, c.log(), { until: c.clock.step, hashes: c.hashes(), hashNow: d.hash }), null); assert.equal(d.hash(), c.hash()); assert.ok(JSON.stringify(c.log()).includes('steer'), '真的有人在開');
});
test('寫錯的開場就擋下，說是哪一隊、錯在哪', () => {
  const bad = (from, re, g = {}) => assert.throws(() => open(SCENE(from, { group: g })), re);
  bad(rel(1, 0, { offset: { of: 'nobody', fwdM: 1, rightM: 0 } }), /late：from 跟著的 nobody/); bad(rel(1, 0, { offset: { of: 'late', fwdM: 1, rightM: 0 } }), /late：from 跟著自己/); bad({ ...rel(1, 0), at: [0, 0, 0] }, /只能寫一個/); bad({}, /只能寫一個/); bad({ ...rel(1, 0), turnRad: undefined }, /turnRad/); bad(rel(1, 0), /aboard/, { more: { aboard: 'fleet' } });
});
test('情報不多給：進場的事件和寫死的一樣多，沒說跟著誰、在哪裡；看不到的距離就沒有它的接觸', () => {
  const go = (from, range) => { const s = BUSY(), b = open({ ...s, groups: [...s.groups, group('late', 'red', 'jet', [0, 900, 0], { enter: 'event', from })], events: [{ id: 'in', when: { t: 5 }, do: { spawn: 'late' } }] }, { sense: eyes(range) }), ev = run(b, 8), l = named(b, 'late')[0]; return { said: of(ev, 'spawn').map(({ id: _, ...e }) => e), seen: b.snapshot().intel.contacts.some(c => c.unit === l.id || Math.hypot(c.pos[0] - l.pos[0], c.pos[2] - l.pos[2]) < 800) }; };
  const from = { offset: { of: 'bb', fwdM: 1000, rightM: 0 }, turnRad: 0, alt: 900, speed: 150 }, a = go(from, 500), b = go(undefined, 500); assert.equal(a.said.length, 1); assert.deepEqual(a.said, b.said); assert.equal(a.seen, false); assert.equal(go(from, 40000).seen, true, '看得到的距離就照樣看得到');
});
