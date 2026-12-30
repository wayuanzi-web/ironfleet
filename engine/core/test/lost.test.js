// 目標跟丟以後做什麼，逐格核對：直接叫 `drive()`，看它要去哪、打誰。打起來對不對在 `engine/sense/test/lost.test.js`。
import test from 'node:test';
import assert from 'node:assert/strict';
import { drive, give, LOOK } from '../commands.js';
import { enlist, roster } from '../roster.js';
import { SPECS, group, setup } from './fakes.js';

/** 紅方 `us` 聽命令；藍方 `a`、`b`、`x` 各一艘，`foes` 沒寫到的算自己人。`eye[編號]`＝情報裡在哪；`blur`＝只有光點、看不出是誰的；`like[編號]`＝那一筆種類對得上，可是說不準是它，值是真的是誰、認不認得出是敵人；`known`＝這一方以為它沒了 */
function stage(c, { unit = 'hull', standing = null, foes = ['a', 'b', 'x'] } = {}) {
  const S0 = setup({ player: null, roles: [], relations: [['blue', 'red', 'enemy']], groups: [group('us', 'red', unit, [0, 0, 0], { standing }), group('a', 'blue', 'hull', [0, 0, -9000]), group('b', foes.includes('b') ? 'blue' : 'red', 'hull', [7000, 0, 0]), group('x', foes.includes('x') ? 'blue' : 'red', 'hull', [-3000, 0, 0])] });
  const S = enlist(S0, SPECS), R = roster(S0, S), q = R.squad('us'), said = [], eye = {}, like = {}, blur = new Set(), known = new Set(), ghost = {}; for (const u of S.units) u.entered = true; R.by(1).body.pos = [0, 0, 0];
  // 情報編號＝真的單位編號 × 10；像 a 的 x，編號是 40
  const seen = (_s, i) => eye[i] ?? (like[i] ? like[i].at : null), id = i => (eye[i] ? i * 10 : like[i].is * 10);
  const x = { R, step: 0, world: { anchors: {} }, center: [50, 0, 60], seen, about: (_s, i) => seen(_s, i) && { id: id(i), grade: eye[i] ? blur.has(i) ? 2 : 0 : 1, clear: eye[i] ? !blur.has(i) : like[i].clear },
    still: (_s, n, ids) => { const i = ids.find(k => seen(_s, k) && id(k) === n), k = n / 10, p = i ? seen(_s, i) : eye[k] ?? ghost[n]; return p ? { pos: p, grade: i ? x.about(_s, i).grade : ghost[n] ? 1 : -1, level: blur.has(k) ? 0 : 1, dead: !!ghost[n] } : null; },
    other: () => (eye[4] && !blur.has(4) ? 4 : 0), course: () => NaN, nearest: () => (eye[4] ? 4 : 0), knows: (_s, u) => known.has(u.id), open: s => foes.includes(s.id), say: (_q, state, w) => said.push([state, w]), vmax: () => 10 };
  const order = k => give({ to: 'us', ...k }, R, x.step, () => {}); order(c); const g = q.goal, go = (sec = 0) => { x.step += sec * 60; drive(q, x); return [Math.round(g.x), Math.round(g.z), g.target]; }, me = R.by(1).body; return { q, g, x, go, eye, like, ghost, blur, known, said, order, me };
}
const A = { do: 'attack', target: 'a' }, ONE = { foes: ['a'] };

test('從來沒看到過的：往它開場的位置去，路上有別的敵人也不改道；到了看滿十秒沒有，才打別的', () => {
  const s = stage(A, ONE); s.eye[4] = [-3000, 0, 0]; assert.deepEqual(s.go(), [0, -9000, 0]); s.me.pos = [0, 0, -8900]; s.go(); assert.deepEqual(s.go(9), [0, -9000, 0]); assert.deepEqual(s.go(1), [-3000, 0, 4]); delete s.eye[4]; assert.deepEqual(s.go(1), [0, -9000, 0], '留在找的地方');
});
test('看得清那裡就算到了，不用開到正上方；看不清（夜裡、煙裡）就要開過去', () => {
  const s = stage(A, ONE); let clear = false, asked; s.x.views = (_u, x, z, part) => { asked = [x, z, part]; return clear; }; s.eye[4] = [-3000, 0, 0]; s.go(); assert.deepEqual(asked, [0, -9000, LOOK.within]); assert.deepEqual(s.go(100), [0, -9000, 0]); clear = true; s.go(1); assert.deepEqual(s.go(LOOK.stay - 1), [0, -9000, 0]); assert.deepEqual(s.go(1), [-3000, 0, 4]);
});
test('跟丟：手上有別的敵人先打；沒有才去最後看到的地方；看過了留在那裡；再看到就接著打，又跟丟就去新的地方看', () => {
  const s = stage(A, ONE); s.eye[2] = [500, 0, -3000]; assert.deepEqual(s.go(), [500, -3000, 2]); delete s.eye[2]; s.eye[4] = [-3000, 0, 0]; assert.deepEqual(s.go(1), [-3000, 0, 4]); assert.equal(s.g.part, ''); delete s.eye[4]; assert.deepEqual(s.go(9000), [500, -3000, 0], '打別的那段時間不算在找的時間裡');
  s.me.pos = [500, 0, -2900]; assert.deepEqual(s.go(10), [500, -3000, 0]); s.go(10); s.me.pos = [2000, 0, -2900]; assert.deepEqual(s.go(9000), [500, -3000, 0]); s.eye[2] = [4000, 0, -4000]; assert.deepEqual(s.go(1), [4000, -4000, 2]); delete s.eye[2]; assert.deepEqual(s.go(1), [4000, -4000, 0]); assert.deepEqual(s.said, []);
});
test('打別的打到一半回去看，時間重新算', () => {
  const s = stage(A, ONE); s.eye[2] = [0, 0, -3000]; s.go(); delete s.eye[2]; assert.deepEqual(s.go(1), [0, -3000, 0]); s.go(600); s.eye[4] = [-3000, 0, 0]; s.go(1); delete s.eye[4]; s.go(1); assert.deepEqual(s.go(600), [0, -3000, 0]);
});
test('走不到的：過了時限就留在現在的地方；固定的、命令寫不准動的一開始就不去；飛機在那裡繞', () => {
  const lose = (unit, c = A) => { const s = stage(c, { unit, ...ONE }); s.eye[2] = [0, 0, -3000]; s.go(); delete s.eye[2]; return s; }, s = lose('hull'); assert.deepEqual(s.go(1), [0, -3000, 0]); s.me.pos = [0, 0, -700]; assert.deepEqual(s.go(655), [0, -3000, 0], '三百秒的路，給六百六十秒'); assert.deepEqual(s.go(10), [0, -700, 0]); s.me.pos = [40, 0, -700]; assert.deepEqual(s.go(10), [0, -700, 0]);
  assert.deepEqual(lose('post').go(1), [0, 0, 0]); assert.deepEqual(lose('hull', { ...A, speed: 0 }).go(1), [0, 0, 0]); const j = lose('jet'); j.go(1); assert.deepEqual(j.go(9000), [0, -3000, 0]);
  const slow = stage({ ...A, speed: 2 }, ONE); slow.eye[2] = [0, 0, -3000]; slow.go(); delete slow.eye[2]; slow.go(1); assert.deepEqual(slow.go(2900), [0, -3000, 0], '照命令寫的速度算'); const half = stage({ ...A, speedFrac: 0.2 }, ONE); half.eye[2] = [0, 0, -3000]; half.go(); delete half.eye[2]; half.go(1); assert.deepEqual(half.go(2900), [0, -3000, 0]);
});
test('跟著、護衛別方的跟丟了：一樣去看一眼，可是不會去打人', () => {
  for (const k of ['follow', 'escort']) { const s = stage({ do: k, target: 'a' }, ONE); s.eye[2] = [0, 0, -3000]; s.go(); delete s.eye[2]; s.eye[4] = [-3000, 0, 0]; assert.deepEqual(s.go(1), [0, -3000, 0], k); }
});
test('只有一個光點、看不出是誰：先去它開場或最後在的地方；看過了、沒別的事，才過去看光點，一個看一次', () => {
  const s = stage(A, ONE); s.eye[2] = [5000, 0, 0]; s.blur.add(2); assert.deepEqual(s.go(), [0, -9000, 0], '還沒去開場的位置看過，光點不改道'); s.me.pos = [0, 0, -8900]; s.go(); assert.deepEqual(s.go(10), [5000, 0, 2]);
  s.me.pos = [4000, 0, 0]; assert.deepEqual(s.go(2 * 1021 + 59), [5000, 0, 2], '開過去的兩倍時間再加 60 秒'); assert.deepEqual(s.go(5), [0, -9000, 0], '一直追不到就算了'); assert.deepEqual(s.go(500), [0, -9000, 0]); s.blur.clear(); assert.deepEqual(s.go(1), [5000, 0, 2], '認出來了，照樣去打');
  const t = stage(A, ONE); t.eye[2] = [0, 0, -3000]; t.go(); t.eye[2] = [5000, 0, 0]; t.blur.add(2); assert.deepEqual(t.go(1), [0, -3000, 0]); t.me.pos = [0, 0, -2900]; t.go(1); assert.deepEqual(t.go(10), [5000, 0, 2]); t.eye[4] = [-3000, 0, 0]; assert.deepEqual(t.go(1), [-3000, 0, 4]);
  // 照預設命令走的時候，沒看過的光點叫得回來一次，看過的不再叫
  const k = stage(A, { ...ONE, standing: { to: 'us', do: 'hold', at: [800, 0, 800] } }); k.eye[2] = [0, 0, -3000]; k.go(); delete k.eye[2]; k.me.pos = [0, 0, -2900]; k.go(1); assert.deepEqual(k.go(10), [800, 800, 0]); k.eye[2] = [5000, 0, 0]; k.blur.add(2); assert.deepEqual(k.go(1), [5000, 0, 2]); assert.deepEqual(k.go(9000), [800, 800, 0]); assert.deepEqual(k.go(60), [800, 800, 0]); k.blur.clear(); assert.deepEqual(k.go(1), [5000, 0, 2]);
});
test('種類對得上、說不準是不是它：過去看、照樣打；認出是別艘，就回去找真的那一艘', () => {
  for (const clear of [true, false]) {
    const s = stage(A, ONE); s.like[2] = { at: [5000, 0, 0], is: 4, clear }; assert.deepEqual(s.go(), [5000, 0, 2]); delete s.like[2]; s.eye[4] = [5000, 0, 0]; if (!clear) s.x.other = () => 0; assert.deepEqual(s.go(1), [0, -9000, 0], '從來沒看到過真的那一艘：去它開場的位置');
    const t = stage(A, ONE); t.eye[2] = [0, 0, -4000]; t.go(); delete t.eye[2]; t.like[2] = { at: [5000, 0, 0], is: 4, clear }; assert.deepEqual(t.go(1), [5000, 0, 2]); delete t.like[2]; t.eye[4] = [5000, 0, 0]; t.x.other = () => 0; assert.deepEqual(t.go(1), [0, -4000, 0], '沒有蓋掉看到過的位置');
  }
});
test('說不準的那一艘又不見了：先去它不見的地方看，再去真的那一艘最後在的地方；看著它沉的不用去', () => {
  const lose = () => { const s = stage(A, ONE); s.like[2] = { at: [5000, 0, 0], is: 4, clear: false }; s.go(); delete s.like[2]; return s; }, s = lose(); assert.deepEqual(s.go(1), [5000, 0, 0]); s.me.pos = [4900, 0, 0]; s.go(1); assert.deepEqual(s.go(10), [0, -9000, 0]);
  const t = lose(); t.ghost[40] = [5000, 0, 0]; assert.deepEqual(t.go(1), [5000, 0, 0], '正在沉，過去看清楚是誰'); delete t.ghost[40]; assert.deepEqual(t.go(1), [0, -9000, 0]);
});
test('說不準、又打不到的：看太久就不看了；一直在打它的不算', () => {
  const s = stage(A, ONE); s.like[2] = { at: [5000, 0, 0], is: 4, clear: true }; s.go(); s.me.pos = [4000, 0, 0]; s.go(1000); s.q.fired = 5; assert.deepEqual(s.go(100), [5000, 0, 2]); assert.deepEqual(s.go(259), [5000, 0, 2]); assert.deepEqual(s.go(2), [0, -9000, 0]);
  const f = stage(A, { ...ONE, unit: 'post' }); f.like[2] = { at: [5000, 0, 0], is: 4, clear: false }; assert.equal(f.go()[2], 0, '不能動的，認不出是敵人的不等它'); f.eye[2] = [5000, 0, 0]; f.go(1); assert.equal(f.g.target, 2); f.eye[4] = [900, 0, 0]; assert.equal(f.go(59)[2], 2); assert.equal(f.go(1)[2], 4, '一分鐘打不到，換打得到的');
});
test('打好幾個的：先挑說得準的，再挑種類對得上的，光點排最後', () => {
  const s = stage({ do: 'attack', target: ['a', 'b'] }, { foes: ['a', 'b'] }); s.eye[2] = [0, 0, -3000]; s.like[3] = { at: [500, 0, 0], is: 4, clear: true }; assert.deepEqual(s.go(), [0, -3000, 2]); delete s.eye[2]; assert.deepEqual(s.go(1), [500, 0, 3]); delete s.like[3]; s.eye[2] = [0, 0, -3000]; s.eye[3] = [500, 0, 0]; s.blur.add(3); assert.deepEqual(s.go(1), [0, -3000, 2]); s.blur.clear(); assert.deepEqual(s.go(1), [500, 0, 3]);
});
test('打任何敵人：認得出來的先打，不管遠近；看不出是誰的過去看，看太久就算了，回戰場中心', () => {
  const s = stage({ do: 'attack', target: 'any' }); s.eye[4] = [3000, 0, 0]; s.blur.add(4); s.x.nearest = () => (s.eye[4] && !s.q.no.length ? 4 : 0); assert.deepEqual(s.go(), [3000, 0, 4]); s.x.other = () => 3; s.eye[3] = [9000, 0, 0]; assert.deepEqual(s.go(1), [9000, 0, 3]); s.x.other = () => 0; assert.deepEqual(s.go(1), [3000, 0, 4]); assert.deepEqual(s.go(657), [3000, 0, 4]); assert.deepEqual(s.go(1), [50, 60, 0]);
});
test('有預設命令的：看過了就照預設的走；再看到、或以為它沒了，就接回原來那一份', () => {
  const lose = (more = {}, standing = { to: 'us', do: 'hold', at: [800, 0, 800] }) => { const s = stage({ ...A, ...more }, { standing, ...ONE }); s.eye[2] = [0, 0, -3000]; s.go(); delete s.eye[2]; s.go(1); s.me.pos = [0, 0, -2900]; s.go(1); return s; };
  const s = lose(); assert.deepEqual(s.go(10), [800, 800, 0]); assert.equal(s.q.order, null); s.eye[2] = [100, 0, -3000]; assert.deepEqual(s.go(1), [100, -3000, 2]); assert.equal(s.q.order.do, 'attack'); assert.equal(s.q.aside, null); s.eye[2] = [4000, 0, -3000]; s.go(1); delete s.eye[2]; assert.deepEqual(s.go(1), [4000, -3000, 0], '又跟丟，先去新的地方看');
  const t = lose({ ifTargetGone: 'leave' }); t.go(10); assert.deepEqual(t.go(1), [800, 800, 0]); assert.deepEqual(t.said, []); t.known.add(2); t.go(1); assert.deepEqual([t.said, t.q.order.do, t.q.aside], [[['done', 'target-gone']], 'withdraw', null]);
  for (const k of ['withdraw', 'retreat']) { const w = lose({}, { to: 'us', do: k }); assert.deepEqual(w.go(10), [0, -3000, 0], k); assert.equal(w.g.away, false); }
});
test('放一邊、接回來：兩份命令的計數各記各的，狀態也是', () => {
  const s = stage(A, { ...ONE, standing: { to: 'us', do: 'attack-area', at: [800, 0, 800], rounds: 30, creep: 1 } }); s.eye[2] = [0, 0, -3000]; s.go(); s.q.fired = 25; s.q.state = 'late'; delete s.eye[2]; s.me.pos = [0, 0, -2900]; s.go(500); s.go(10); assert.deepEqual([s.g.kind, s.q.fired, s.q.state, s.g.x, s.g.z], ['attack-area', 0, 'active', 800, 800], '從零開始數，彈著也從頭往前移');
  s.q.fired = 29; s.go(1); assert.deepEqual(s.said, []); s.eye[2] = [0, 0, -3000]; s.go(9); assert.deepEqual([s.g.kind, s.q.fired, s.q.state], ['attack', 25, 'late']); s.go(700); delete s.eye[2]; s.go(1); s.go(10); assert.deepEqual([s.g.kind, s.q.fired, s.x.step - s.q.since], ['attack-area', 29, 600], '接著上次的數，中間打別的不算'); s.q.fired = 30; s.go(1); assert.deepEqual(s.said, [['done', 'fired']]);
  s.eye[2] = [0, 0, -3000]; s.go(1); delete s.eye[2]; s.go(1); s.go(10); assert.equal(s.g.kind, 'attack', '預設的做完了就不再重做');
});
test('找過沒找到、又沒別的事：先打下一隊，原來的放一邊；說得準看到原來那一個才接回來；都找過了從頭再找', () => {
  for (const more of [{ ifTargetGone: 'next' }, {}, { ifTargetGone: 'leave' }, { ifTargetGone: 'standing' }]) {
    const s = stage({ ...A, ...more, part: 'engine' }), miss = (x, z) => { s.me.pos = [x, 0, z]; s.go(1); s.go(10); }; s.go(); miss(0, -8900); assert.deepEqual([s.go(1), s.q.order.target, s.q.order.part], [[7000, 0, 0], 'b', 'engine']); miss(6900, 0); assert.equal(s.q.order.target, 'x'); assert.deepEqual(s.go(1), [-3000, 0, 0]); miss(-2900, 0); assert.deepEqual([s.q.order.target, s.q.aside], ['a', null]); assert.deepEqual(s.go(1), [0, -9000, 0], '再找一輪'); miss(0, -8900); assert.equal(s.q.order.target, 'b'); assert.deepEqual(s.said, []);
    s.like[2] = { at: [5000, 0, 0], is: 3, clear: true }; s.go(1); assert.equal(s.q.order.target, 'b', '說不準的不接'); delete s.like[2]; s.eye[4] = [-3000, 0, 0]; assert.deepEqual(s.go(1), [-3000, 0, 4], '看得到的敵人先打'); delete s.eye[4]; s.eye[2] = [100, 0, 100]; assert.deepEqual(s.go(1), [100, 100, 2]); assert.deepEqual([s.q.order.target, s.q.aside], ['a', null]);
  }
});
test('先打的下一隊沒了：離場的就離場，其他的接著找；原來的沒了，next 就把放一邊的那一份丟掉', () => {
  const on = (more, x) => { const s = stage({ ...A, ...more }, x); s.go(); s.me.pos = [0, 0, -8900]; s.go(1); s.go(10); assert.equal(s.q.order.target, 'b'); return s; };
  const s = on({ ifTargetGone: 'next' }); s.known.add(3); s.go(1); assert.equal(s.q.order.target, 'x'); s.known.add(2); s.go(1); assert.deepEqual([s.q.order.target, s.q.aside], ['x', null]); s.known.add(4); s.go(1); assert.deepEqual(s.said, [['done', 'target-gone']]);
  const l = on({ ifTargetGone: 'leave' }); l.known.add(3); l.go(1); assert.deepEqual([l.q.order.do, l.q.aside], ['withdraw', null]); const d = on({}); d.known.add(2); d.go(1); assert.deepEqual([d.said, d.q.order, d.q.aside], [[['done', 'target-gone']], null, null]);
  const last = on({}, { foes: ['a', 'b'] }); last.known.add(3); last.go(1); assert.deepEqual([last.q.order.target, last.q.aside], ['a', null]); assert.deepEqual(last.go(1), [0, -9000, 0]);
});
test('有預設命令：寫了 next 的先把下一隊找完，再照預設的走；沒寫的直接照預設的走；預設的也做完、找不到了，才去打下一隊', () => {
  const standing = { to: 'us', do: 'goto', at: [800, 0, 800] }, miss = (s, x, z) => { s.me.pos = [x, 0, z]; s.go(1); s.go(10); }; const s = stage({ ...A, ifTargetGone: 'next' }, { standing, foes: ['a', 'b'] }); s.go(); miss(s, 0, -8900); assert.equal(s.q.order.target, 'b'); miss(s, 6900, 0); assert.equal(s.g.kind, 'goto');
  const t = stage(A, { standing, foes: ['a', 'b'] }); t.go(); miss(t, 0, -8900); assert.equal(t.g.kind, 'goto'); t.me.pos = [800, 0, 800]; t.go(1); assert.deepEqual(t.said, [['done', 'arrived']]); assert.deepEqual(t.go(1), [7000, 0, 0]); assert.equal(t.q.order.target, 'b');
  const k = stage(A, { standing: { to: 'us', do: 'attack', target: 'b' } }); k.go(); miss(k, 0, -8900); assert.deepEqual(k.go(1), [7000, 0, 0]); assert.equal(k.q.order, null); miss(k, 6900, 0); k.go(1); assert.notEqual(k.q.order, null); miss(k, 6900, 0); assert.deepEqual(k.go(1), [-3000, 0, 0], '兩份的都找過了，還有第三隊');
  const only = stage(A, { standing, ...ONE }); only.go(); miss(only, 0, -8900); only.me.pos = [800, 0, 800]; only.go(1); assert.equal(only.go(1)[2], 0); assert.equal(only.g.kind, 'self', '沒有別隊，就守在預設的地方');
  const own = stage(null, { standing: { to: 'us', ...A }, foes: ['a', 'b'] }); own.go(); miss(own, 0, -8900); assert.equal(own.q.order.target, 'b'); miss(own, 6900, 0); assert.equal(own.q.order, null); assert.deepEqual(own.go(1), [0, -9000, 0]);
});
test('下一隊：沒看到就不知道別隊進場了；認得出來的才算', () => {
  const s = stage({ ...A, ifTargetGone: 'next' }, { foes: ['a', 'b', 'x'] }); s.x.open = q => q.id === 'a'; s.known.add(2); s.go(); assert.deepEqual(s.said, [['done', 'target-gone']]); const t = stage({ ...A, ifTargetGone: 'next' }); t.x.open = q => q.id === 'a'; t.known.add(2); t.eye[4] = [-3000, 0, 0]; t.go(); assert.equal(t.q.order.target, 'x'); const u = stage({ ...A, ifTargetGone: 'next' }); u.x.open = q => q.id === 'a'; u.known.add(2); u.eye[4] = [-3000, 0, 0]; u.blur.add(4); u.go(); assert.equal(u.q.order, null);
});
test('打最近的：換成打任何敵人，不鎖住那一隊；手上沒有敵人、有預設命令的先照預設走', () => {
  const s = stage({ ...A, ifTargetGone: 'nearest' }, { standing: { to: 'us', do: 'hold', at: [800, 0, 800] } }); s.eye[4] = [-3000, 0, 0]; s.known.add(2); s.go(); assert.equal(s.q.order.target, 'any'); assert.deepEqual(s.go(1), [-3000, 0, 4]); delete s.eye[4]; assert.deepEqual(s.go(1), [800, 800, 0]); s.eye[4] = [-2000, 0, 0]; assert.deepEqual(s.go(1), [-2000, 0, 4]);
});
test('換打下一隊、下新命令：舊的位置一起清掉', () => {
  const s = stage({ ...A, ifTargetGone: 'next' }); s.eye[2] = [0, 0, -3000]; s.go(); s.known.add(2); delete s.eye[2]; s.go(1); assert.equal(s.q.order.target, 'b'); assert.deepEqual(s.go(1), [7000, 0, 0]);
  const t = stage(A); t.eye[2] = [0, 0, -3000]; t.go(); delete t.eye[2]; t.go(1); t.q.no.push({ id: 1, level: 1 }); t.q.rest = { leg: 0, fired: 9, ran: 0, state: 'done' }; t.order(A); assert.deepEqual([t.q.no, t.q.rest, t.q.aside, t.q.fired], [[], null, null, 0]); assert.deepEqual(t.go(1), [0, -9000, 0]);
});
test('跟丟以後手邊有別的敵人：先打，最多打一段時間就去看一眼；看過了以後不限', () => {
  const s = stage(A, ONE); s.eye[2] = [0, 0, -3000]; s.go(); delete s.eye[2]; s.eye[4] = [-3000, 0, 0]; assert.deepEqual(s.go(1), [-3000, 0, 4]); assert.deepEqual(s.go(LOOK.fight - 1), [-3000, 0, 4]); assert.deepEqual(s.go(1), [0, -3000, 0]); s.me.pos = [0, 0, -2900]; s.go(1); assert.deepEqual(s.go(LOOK.stay), [-3000, 0, 4]); assert.deepEqual(s.go(LOOK.fight * 3), [-3000, 0, 4]);
});
test('長得像的看夠幾個，就先去它該在的地方；看過了以後再一個一個看，記得的地方有上限', () => {
  const s = stage(A, ONE), like = n => { s.like[2] = { at: [5000, 0, n * 10], is: 10 + n, clear: true }; return s.go(1); }; for (let n = 1; n <= LOOK.alike; n++) assert.equal(like(n)[2], 2, `第 ${n} 個`); assert.equal(like(LOOK.alike + 1)[2], 0); assert.equal(like(1)[2], 2, '看過的那幾個照舊');
  s.q.hunt.been = true; for (let n = 1; n <= LOOK.keep + 3; n++) assert.equal(like(n)[2], 2); assert.equal(s.q.hunt.spots.length, LOOK.keep); assert.equal(s.q.hunt.spots[0].id, (10 + LOOK.keep + 3) * 10, '留最新的');
});
test('打任何敵人、誰都沒看到：先看戰場中心，再把開打前就知道的敵人開場的位置一個一個看過去，看完從頭再來；看到了就打', () => {
  const s = stage({ do: 'attack', target: 'any' }), stop = (x, z) => { s.me.pos = [x, 0, z]; s.go(1); return s.go(LOOK.stay); }; assert.deepEqual(s.go(), [50, 60, 0]); assert.deepEqual(stop(50, 60), [0, -9000, 0]); s.known.add(3); assert.deepEqual(stop(0, -8900), [-3000, 0, 0], '以為沒了的跳過'); assert.deepEqual(stop(-3000, 0), [50, 60, 0]);
  s.eye[4] = [-2000, 0, 0]; assert.deepEqual(s.go(1), [-2000, 0, 4]); delete s.eye[4]; assert.deepEqual(s.go(1), [50, 60, 0]); const post = stage({ do: 'attack', target: 'any' }, { unit: 'post' }); post.go(); assert.deepEqual(post.go(100), [50, 60, 0], '不能動的不算');
  const o = stage({ do: 'attack', target: 'any' }); o.x.open = q => q.id === 'b'; o.go(); o.me.pos = [50, 0, 60]; o.go(1); assert.deepEqual(o.go(LOOK.stay), [7000, 0, 0], '別隊什麼時候進場，沒看到就不知道');
  const n = stage({ ...A, ifTargetGone: 'nearest' }); n.eye[2] = [0, 0, -3000]; n.go(); delete n.eye[2]; n.eye[4] = [-3000, 0, 0]; n.known.add(2); n.go(1); delete n.eye[4]; assert.equal(n.q.order.target, 'any'); n.go(1); assert.equal(n.q.hunt.of, 'any', '換了目標，舊的時限一起清掉'); assert.equal(n.q.hunt.saw, false);
});
test('遠遠看過一輪都沒有：第二輪要開到旁邊看，不會停在中間一直換；再看到目標就重新算', () => {
  for (const c of [A, { do: 'attack', target: 'any' }]) {
    const s = stage(c, { foes: ['a', 'b'] }); s.x.views = () => true; s.me.pos = [0, 0, -8900]; const seen = []; for (let i = 0; i < 12; i++) { const k = s.go(LOOK.stay).slice(0, 2).join(); if (seen.at(-1) !== k) seen.push(k); } const last = seen.at(-1); assert.ok(seen.length >= 3, seen.join(' ')); assert.deepEqual(s.go(60).slice(0, 2).join(), last, '還在往那裡開'); assert.equal(s.q.hunt.close, true);
    s.eye[2] = [100, 0, -3000]; s.x.other = () => 2; s.go(1); assert.equal(s.q.hunt.close, false);
  }
});
