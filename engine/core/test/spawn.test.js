// 進場點：寫死的，或跟著一隊、進場那一刻才算。假的船與飛機，自己寫的開場資料。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, of, named, BUSY, hands } from './lab.js';
import { eyes, flatSea, group, SIT, SLOTS } from './fakes.js';
import { UNITS, zonedParts, tables } from './zoned.js';
import { hullGap, turn } from '../geom.js';
import { replay } from '../replay.js';
import { decode } from '../codec.js';
import { spawnAt } from '../spawn.js';
import { next, stream } from '../rng.js';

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
const SEA = depth => ({ create: d => ({ ...flatSea().create(d), depth }) }), LINE = { type: 'line', spacingM: 300 }, COLUMN = { type: 'column', spacingM: 300 };
const body = u => ({ pos: u.prevPos, rot: u.prevRot, box: { lo: [-12, -8, -100], hi: [12, 20, 100] } });
/** 全部的船兩兩之間最近的船殼距離 */
const tight = (b, l = [...b.snapshot().units.values()].filter(u => u.unit === 'hull')) => { let d = Infinity; l.forEach((x, i) => l.slice(i + 1).forEach(y => { d = Math.min(d, hullGap(body(x), body(y))); })); return d; };
test('旁邊是淺灘：一艘就往艦隊那邊退到夠深；連艦隊旁邊都淺，就排到艦隊後方', () => {
  const [u] = enter(open(SCENE(rel(0, 3000)), { world: SEA((x, z) => z > 1000 ? 2 : 500) })); assert.ok(u.prevPos[2] <= 1000 && u.prevPos[2] > 500, String(u.prevPos[2]));
  const b = open(SCENE(rel(0, 3000)), { world: SEA((x, z) => z > 50 ? 2 : 500) }), [v] = enter(b), [fwd, right] = seat(v, named(b, 'fleet')[0]); assert.ok(fwd < -300 && Math.abs(right) < 1, `${fwd}, ${right}`); assert.ok(tight(b) >= 99);
});
test('四艘一起往外海退：隊形與船距不變，不疊在一起；整隊都放不下就一艘一艘排開，也不疊', () => {
  for (const [formation, gap] of [[LINE, [0, 300]], [COLUMN, [-300, 0]]]) {
    const x = () => SCENE(rel(0, 3000), { group: { count: 4, more: { formation } } }), b = open(x(), { world: SEA((x, z) => z > 1800 ? 2 : 500) }), l = enter(b), f = named(b, 'fleet')[0]; assert.equal(l.length, 4); const s = l.map(u => seat(u, f));
    for (let i = 1; i < 4; i++) near([s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]], gap); assert.ok(l.every(u => u.prevPos[2] <= 1800)); assert.ok(s[3][1] > 500, '退到剛好夠深就停');
    const c = open(x(), { world: SEA((x, z) => z > 400 ? 2 : 500) }), m = enter(c); assert.equal(m.length, 4); assert.ok(m.every(u => u.prevPos[2] <= 400)); assert.ok(tight(c) >= 99, `${formation.type} ${tight(c)}`);
  }
});
test('艦隊有好幾艘：退回來的不貼到其中任何一艘；同一點連著放兩批也不疊', () => {
  const x = SCENE(rel(0, 3000), { group: { count: 3, more: { formation: LINE } } }); Object.assign(x.groups[0], { count: 3, more: { formation: { type: 'line', spacingM: 500 } } }); const b = open(x, { world: SEA((x, z) => z > 1400 ? 2 : 500) }); assert.equal(enter(b).length, 3); assert.ok(tight(b) >= 99, String(tight(b)));
  const y = SCENE(rel(0, 3000, { speed: 15 })); y.groups.push({ ...y.groups[1], id: 'more' }); y.events.push({ id: 'in2', when: { t: 12 }, do: { spawn: 'more' } }); const c = open(y); enter(c); run(c, 2.1); const m = named(c, 'more')[0]; assert.ok(m); assert.ok(tight(c) >= 90, String(tight(c))); assert.ok(seat(m, named(c, 'fleet')[0])[1] > 2000, '只讓開一點');
});
test('艦隊往外海開、後方就是岸：後方放不下的改放旁邊，不放到淺灘', () => {
  const x = SCENE(rel(0, 3000), { group: { count: 4, more: { formation: LINE } } }); x.groups[0].hdg = 0; x.groups[0].order = null; x.groups[0].speed = 0; const b = open(x, { world: SEA((x, z) => z > 520 || x > 700 ? 2 : 500) }), l = enter(b); assert.equal(l.length, 4); for (const u of l) assert.ok(u.prevPos[2] <= 520 && u.prevPos[0] <= 700, String(u.prevPos)); assert.ok(tight(b) >= 99);
});
test('怎麼找都不夠深：挑不疊船的裡面最深的', () => {
  const [u] = enter(open(SCENE(rel(0, 3000)), { world: SEA(x => x < -3000 ? 6 : 3) })); assert.ok(u.prevPos[0] < -3000, String(u.prevPos));
});
test('電腦不偷看：還沒看到它，進場前後都往開場就知道的地方找，不會轉向真的位置', () => {
  for (const cmd of ['attack', 'intercept', 'follow']) {
    const x = SCENE(rel(1500, 0), { t: 10 }); for (const g of x.groups) if (g.side === 'red') g.side = 'blue'; x.groups[2] = group('hunt', 'red', 'jet', [20000, 900, -9000], { speed: 160, order: { to: 'hunt', do: cmd, target: 'late' } }); const b = open(x, { sense: eyes(500) }), goal = () => { const g = decode(b.save().bytes.subarray(16)).S.squads.find(q => q.id === 'hunt').goal; return [g.x, g.z]; }; run(b, 9); const was = goal(); near(was, [-9000, 9000]); run(b, 5); assert.equal(named(b, 'late').length, 1); assert.deepEqual(goal(), was, cmd);
  }
});
test('兩隊同一刻進場：跟的那一隊第一艘前一段就沉了，名單誰先誰後都跟第二艘', () => {
  const go = flip => { const x = SCENE(rel(1000, 0)); Object.assign(x.groups[0], { count: 2, hdg: 90 * D, speed: 0, order: null, at: [[0, 0, 0], [4000, 0, 4000]], more: { carried: [{ life: 'gone' }, null] } }); x.groups[1].enter = 'start'; x.events = []; if (flip) x.groups = [x.groups[1], x.groups[0], x.groups[2]]; const b = open(x); return [...named(b, 'late')[0].pos]; };
  near(go(false), [5000, 0, 4000]); near(go(true), [5000, 0, 4000]);
});
test('存檔多了格子，舊版號的不讀，回原因', () => { const b = open(SCENE(rel(1500, 0))); run(b, 1); const s = b.save(); assert.equal(typeof b.core.restoreBattle(s, b.rules), 'object'); for (const schema of [4, 5]) assert.equal(b.core.restoreBattle({ ...s, schema }, b.rules), 'save-schema'); });
test('地面單位照地面的高度；寫死的也照隊形排；船的 alt 照寫的', () => {
  const hill = { create: d => { const w = flatSea().create(d); return { ...w, height: () => 40, depth: () => 0 }; } }; const [t] = enter(open(SCENE(rel(1500, 0), { unit: 'post' }), { world: hill })); near([t.pos[1]], [40]);
  const l = enter(open(SCENE({ at: [700, 0, 800], hdg: 0, speed: 0 }, { group: { count: 2, more: { formation: LINE } } }))); near([l[1].prevPos[0] - l[0].prevPos[0], l[1].prevPos[2] - l[0].prevPos[2]], [300, 0]);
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
  bad('same', /late：from 要是一個進場點/); bad([rel(1, 0)], /late：from 要是一個進場點/); bad({ at: 'x', hdg: 0, speed: 1 }, /late：from 的 at/); bad(rel(1, 0, { speed: -3 }), /late：from 的 speed/);
  const x = SCENE(rel(1, 0)); x.sets = { all: ['fleet', 'late'] }; x.groups[1].from.offset.of = 'all'; assert.throws(() => open(x), /late：from 跟著自己/); const y = SCENE(rel(1, 0)); y.groups.push({ ...y.groups[1], id: 'third', from: rel(1, 0, { offset: { of: 'late', fwdM: 1, rightM: 0 } }) }); assert.throws(() => open(y), /third：from 跟著的 late 自己也寫了 from/);
});
test('情報不多給：進場的事件和寫死的一樣多，沒說跟著誰、在哪裡；看不到的距離就沒有它的接觸', () => {
  const go = (from, range) => { const s = BUSY(), b = open({ ...s, groups: [...s.groups, group('late', 'red', 'jet', [0, 900, 0], { enter: 'event', from })], events: [{ id: 'in', when: { t: 5 }, do: { spawn: 'late' } }] }, { sense: eyes(range) }), ev = run(b, 8), l = named(b, 'late')[0]; return { said: of(ev, 'spawn').map(({ id: _, ...e }) => e), seen: b.snapshot().intel.contacts.some(c => c.unit === l.id || Math.hypot(c.pos[0] - l.pos[0], c.pos[2] - l.pos[2]) < 800) }; };
  const from = { offset: { of: 'bb', fwdM: 1000, rightM: 0 }, turnRad: 0, alt: 900, speed: 150 }, a = go(from, 500), b = go(undefined, 500); assert.equal(a.said.length, 1); assert.deepEqual(a.said, b.said); assert.equal(a.seen, false); assert.equal(go(from, 40000).seen, true, '看得到的距離就照樣看得到');
});
test('潛艦算船：水夠深照寫的深度，太淺就停在不碰底的地方', () => {
  const box = { lo: [-4, -9, -40], hi: [4, 5, 40] }, mk = (id, x) => ({ id, cls: 'sub', entered: true, left: null, wait: false, since: 0, body: { pos: [x, 0, 0], rot: [0, 0, 0, 1], hdg: 0, box, reach: 41, life: 'ok' } }), a = mk(1, 0), u = { ...mk(2, 0), entered: false }, all = [a, u], R = { units: all, by: i => all[i - 1], ids: () => [1], able: v => v.entered };
  const y = deep => spawnAt({ offset: { of: 'x', fwdM: 0, rightM: 2000 }, turnRad: 0, alt: -50, speed: 3 }, u, { members: [2], more: {} }, R, { height: () => -deep, depth: () => deep }, 9).pos; near(y(200), [2000, -50, 0]); near(y(30), [2000, -21, 0]);
});
test('同一隊裡晚進場的：先到的已經算在場的船，要讓開', () => {
  const x = SCENE(rel(0, 1500, { speed: 0 }), { t: 1, group: { count: 2, more: { formation: { type: 'line', spacingM: 30 } } } }); x.slots = { ...SLOTS, ship: 3 }; Object.assign(x.groups[0], { speed: 0, order: null }); x.groups.push(group('gap', 'red', 'hull', [-9000, 0, 9000], { more: { initial: { flood: [{ zone: 'a', frac: 3.9 }] } } }));
  const b = open(x); run(b, 2); assert.equal(named(b, 'late').length, 1); for (let i = 0; i < 6000 && named(b, 'late').length < 2; i++) run(b, 1 / 60); assert.equal(named(b, 'late').length, 2); assert.ok(tight(b, named(b, 'late')) >= 99, String(tight(b, named(b, 'late'))));
});
test('亂數：隨便的航向、位移、隊形與海岸，不放到淺灘、不貼到別隊的船、讀檔後一樣', () => {
  let n = 0; for (let s = 0; s < 40; s++) {
    const r = stream(s, 'coast'), v = (a, b) => a + next(r) * (b - a), edge = v(-800, 3000), formation = { type: next(r) < 0.5 ? 'line' : 'column', spacingM: v(230, 600) };
    const wave = i => group('w' + i, 'red', 'hull', [-9000, 0, 9000], { count: 1 + Math.floor(v(0, 3)), enter: 'event', from: rel(v(-3000, 3000), v(-3000, 3000), { turnRad: v(-3, 3), speed: v(0, 12) }), more: { formation } });
    const x = { player: null, roles: [], endWhen: { t: 600 }, groups: [group('fleet', 'red', 'hull', [0, 0, 0], { hdg: v(-3, 3), speed: 12, count: 1 + s % 3, more: { formation: { type: 'line', spacingM: 500 } } }), wave(1), wave(2), group('foe', 'blue', 'post', [30000, 0, 30000])], events: [1, 2].map(i => ({ id: 'e' + i, when: { t: i * 2 }, do: { spawn: 'w' + i } })) };
    const b = open(x, { world: SEA((_x, z) => z > edge ? 3 : 300) }), old = new Set(named(b, 'fleet').map(u => u.id)); let c = null;
    for (let i = 0; i < 300; i++) {
      b.step(1); c?.step(1); if (i === 90) c = b.core.restoreBattle(b.save(), b.rules); const l = [...b.snapshot().units.values()].filter(u => u.unit === 'hull');
      for (const u of l) if (!old.has(u.id)) { old.add(u.id); n++; assert.ok(u.prevPos[2] <= edge, `種子 ${s} 放到淺灘`); for (const w of l) if (w.group !== u.group) assert.ok(hullGap(body(u), body(w)) > 98, `種子 ${s} 貼到 ${w.group}`); }
    }
    assert.equal(c.hash(), b.hash(), `種子 ${s}`);
  }
  assert.ok(n > 100, String(n));
});
/** 名單照 `names` 的先後排，跑到大家都進場；回每一艘進場那一刻在哪 */
const lined = (x, names, world) => { const y = structuredClone(x); y.groups.sort((a, b) => names.indexOf(a.id) - names.indexOf(b.id)); const b = open(y, world ? { world } : {}), at = {}; for (let i = 0; i < 300; i++) { b.step(1); for (const g of names) { const l = named(b, g); if (l.length && !at[g]) at[g] = l.map(u => ({ prevPos: [...u.prevPos], prevRot: [...u.prevRot] })); } } return at; };
const orders = l => l.length < 2 ? [l] : l.flatMap((x, i) => orders(l.toSpliced(i, 1)).map(r => [x, ...r])), apart = at => { const l = Object.values(at).flat(); let d = Infinity; l.forEach((x, i) => l.slice(i + 1).forEach(y => { d = Math.min(d, hullGap(body(x), body(y))); })); return d; };
test('岸邊、和跟的那一隊同一刻進場：名單對調，位置相同，也不疊在旗艦身上', () => {
  const x = SCENE(rel(0, 3000)); x.groups[1].enter = 'start'; x.events = []; const y = SCENE(rel(0, 3000), { t: 2 }); y.groups[0].enter = 'event'; y.events = [{ id: 'in', when: { t: 2 }, do: { spawn: 'fleet' } }, { id: 'in2', when: { t: 2 }, do: { spawn: 'late' } }];
  for (const s of [x, y]) { const l = orders(['fleet', 'late']).map(o => lined(s, [...o, 'foe'], SEA((_x, z) => z > 50 ? 2 : 500))); for (const at of l) { delete at.foe; assert.ok(at.fleet && at.late); assert.ok(apart(at) >= 99, String(apart(at))); } assert.deepEqual(l[0], l[1]); }
});
test('跟的那一隊還沒進場：先把它開場的位置讓出來，它後來進場不會疊上去', () => {
  const x = SCENE(rel(0, 3000), { t: 1, events: [{ id: 'f', when: { t: 3 }, do: { spawn: 'fleet' } }] }); Object.assign(x.groups[0], { enter: 'event', count: 2, order: null, speed: 0, more: { formation: LINE } }); const at = lined(x, ['fleet', 'late', 'foe'], SEA((_x, z) => z > 50 ? 2 : 500)); delete at.foe; assert.equal(at.fleet.length, 2); assert.ok(apart(at) >= 99, String(apart(at)));
});
test('寫死位置的一隊同一步進場到同一點：不管 at 還是 from.at、名單誰先，都讓開', () => {
  for (const fixed of [{ at: [1500, 0, 0] }, { at: [-9000, 0, -9000], from: { at: [1500, 0, 0], hdg: 90 * D, speed: 0 } }]) {
    const x = SCENE(rel(1500, 0), { t: 1, events: [{ id: 'g', when: { t: 1 }, do: { spawn: 'post' } }] }); Object.assign(x.groups[0], { order: null, speed: 0 }); const { at, ...more } = fixed; x.groups.push(group('post', 'red', 'hull', at, { hdg: 90 * D, enter: 'event', count: 2, more: { formation: LINE }, ...more }));
    const l = orders(['fleet', 'late', 'post']).map(o => lined(x, [...o, 'foe'])); for (const p of l) { delete p.foe; assert.ok(p.late && p.post.length === 2); near([p.post[0].prevPos[0], p.post[0].prevPos[2]], [1500, 0]); assert.ok(apart(p) >= 99, String(apart(p))); assert.deepEqual(p, l[0]); }
  }
});
test('兩隊都跟著同一隊、同一刻進場：還不知道會在哪的不算擋路，先排的照寫的點，後排的讓開', () => {
  const x = SCENE(rel(1500, 0), { t: 1, events: [{ id: 'g', when: { t: 1 }, do: { spawn: 'more' } }] }); Object.assign(x.groups[0], { order: null, speed: 0 }); x.groups.push(group('more', 'red', 'hull', [1500, 0, 0], { enter: 'event', from: rel(1500, 0) }));
  const at = lined(x, ['fleet', 'late', 'more', 'foe']); delete at.foe; near([at.late[0].prevPos[0], at.late[0].prevPos[2]], [1500, 0]); assert.ok(apart(at) >= 99, String(apart(at)));
});
