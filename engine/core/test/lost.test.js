// 目標跟丟以後做什麼，逐格核對：直接叫 `drive()`，看它要去哪、打誰。打起來對不對在 `engine/sense/test/lost.test.js`。
import test from 'node:test';
import assert from 'node:assert/strict';
import { drive, give } from '../commands.js';
import { enlist, roster } from '../roster.js';
import { SPECS, group, setup } from './fakes.js';

/** 紅方 `us` 聽命令；藍方 `a`、`b`、`x` 各一艘。`eye[編號]`＝情報裡在哪；`blur`＝只有光點、看不出是誰的；`known`＝這一方知道它沒了 */
function stage(c, { unit = 'hull', standing = null } = {}) {
  const S0 = setup({ player: null, roles: [], relations: [['blue', 'red', 'enemy']], groups: [group('us', 'red', unit, [0, 0, 0], { standing }), group('a', 'blue', 'hull', [0, 0, -9000]), group('b', 'blue', 'hull', [7000, 0, 0]), group('x', 'blue', 'hull', [-3000, 0, 0])] });
  const S = enlist(S0, SPECS), R = roster(S0, S), q = R.squad('us'), said = [], eye = {}, blur = new Set(), known = new Set(); for (const u of S.units) u.entered = true; R.by(1).body.pos = [0, 0, 0];
  const x = { R, step: 0, world: { anchors: {} }, center: [50, 0, 60], seen: (_s, i) => eye[i] ?? null, sure: (_s, i) => !blur.has(i), other: () => eye[4] ? 4 : 0, course: () => NaN, nearest: () => eye[4] ? 4 : 0, knows: (_s, u) => known.has(u.id), say: (_q, state, w) => said.push([state, w]), vmax: () => 10 };
  const order = k => give({ to: 'us', ...k }, R, x.step, () => {}); order(c); const g = q.goal, go = (sec = 0) => { x.step += sec * 60; drive(q, x); return [Math.round(g.x), Math.round(g.z), g.target]; }, me = R.by(1).body; return { q, g, go, eye, blur, known, said, order, me, sink: i => { R.by(i).body.life = 'gone'; } };
}
const A = { do: 'attack', target: 'a' };

test('從來沒看到過的：往它開場的位置去，路上有別的敵人也不改道；到了沒有才打別的', () => {
  const s = stage(A); s.eye[4] = [-3000, 0, 0]; assert.deepEqual(s.go(), [0, -9000, 0]); s.me.pos = [0, 0, -8900]; s.go(); assert.deepEqual(s.go(10), [-3000, 0, 4]); delete s.eye[4]; assert.deepEqual(s.go(1), [0, -9000, 0], '留在找的地方');
});
test('跟丟：手上有別的敵人先打；沒有才去最後看到的地方；看過了留在那裡；再看到就接著打，又跟丟就去新的地方看', () => {
  const s = stage(A); s.eye[2] = [500, 0, -3000]; assert.deepEqual(s.go(), [500, -3000, 2]); delete s.eye[2]; s.eye[4] = [-3000, 0, 0]; assert.deepEqual(s.go(1), [-3000, 0, 4]); assert.equal(s.g.part, ''); delete s.eye[4]; assert.deepEqual(s.go(9000), [500, -3000, 0], '打別的那段時間不算在找的時間裡');
  s.me.pos = [500, 0, -2900]; assert.deepEqual(s.go(10), [500, -3000, 0]); s.me.pos = [2000, 0, -2900]; assert.deepEqual(s.go(9000), [500, -3000, 0]); s.eye[2] = [4000, 0, -4000]; assert.deepEqual(s.go(1), [4000, -4000, 2]); delete s.eye[2]; assert.deepEqual(s.go(1), [4000, -4000, 0]); assert.deepEqual(s.said, []);
});
test('打別的打到一半回去看，時間重新算', () => {
  const s = stage(A); s.eye[2] = [0, 0, -3000]; s.go(); delete s.eye[2]; assert.deepEqual(s.go(1), [0, -3000, 0]); s.go(600); s.eye[4] = [-3000, 0, 0]; s.go(1); delete s.eye[4]; s.go(1); assert.deepEqual(s.go(600), [0, -3000, 0]);
});
test('走不到的：過了時限就留在現在的地方；固定的一開始就不去；飛機在那裡繞', () => {
  const lose = unit => { const s = stage(A, { unit }); s.eye[2] = [0, 0, -3000]; s.go(); delete s.eye[2]; return s; }, s = lose('hull'); assert.deepEqual(s.go(1), [0, -3000, 0]); s.me.pos = [0, 0, -700]; assert.deepEqual(s.go(655), [0, -3000, 0], '三百秒的路，給六百六十秒'); assert.deepEqual(s.go(10), [0, -700, 0]); s.me.pos = [40, 0, -700]; assert.deepEqual(s.go(10), [0, -700, 0]);
  assert.deepEqual(lose('post').go(1), [0, 0, 0]); const j = lose('jet'); j.go(1); assert.deepEqual(j.go(9000), [0, -3000, 0]);
  const slow = stage({ ...A, speed: 2 }); slow.eye[2] = [0, 0, -3000]; slow.go(); delete slow.eye[2]; slow.go(1); assert.deepEqual(slow.go(2900), [0, -3000, 0], '照命令寫的速度算'); const half = stage({ ...A, speedFrac: 0.2 }); half.eye[2] = [0, 0, -3000]; half.go(); delete half.eye[2]; half.go(1); assert.deepEqual(half.go(2900), [0, -3000, 0]);
});
test('跟著、護衛別方的跟丟了：一樣去看一眼，可是不會去打人', () => {
  for (const k of ['follow', 'escort']) { const s = stage({ do: k, target: 'a' }); s.eye[2] = [0, 0, -3000]; s.go(); delete s.eye[2]; s.eye[4] = [-3000, 0, 0]; assert.deepEqual(s.go(1), [0, -3000, 0], k); }
});
test('只有一個光點、看不出是誰：過去看，可是不算看到過，沒了就照原來的去', () => {
  const s = stage(A); s.eye[2] = [5000, 0, 0]; s.blur.add(2); assert.deepEqual(s.go(), [5000, 0, 2]); delete s.eye[2]; assert.deepEqual(s.go(1), [0, -9000, 0]);
  // 認出過它的：光點不算它，先去最後看到的地方；看過了、沒別的事，才去看光點是什麼
  const t = stage(A); t.eye[2] = [0, 0, -3000]; t.go(); t.eye[2] = [5000, 0, 0]; t.blur.add(2); assert.deepEqual(t.go(1), [0, -3000, 0]); t.me.pos = [0, 0, -2900]; assert.deepEqual(t.go(1), [5000, 0, 2]); t.eye[4] = [-3000, 0, 0]; assert.deepEqual(t.go(1), [-3000, 0, 4]);
  const k = stage(A, { standing: { to: 'us', do: 'hold', at: [800, 0, 800] } }); k.eye[2] = [0, 0, -3000]; k.go(); delete k.eye[2]; k.me.pos = [0, 0, -2900]; k.go(1); k.eye[2] = [5000, 0, 0]; k.blur.add(2); assert.deepEqual(k.go(1), [800, 800, 0], '照預設命令走的時候，光點叫不回來'); k.blur.clear(); assert.deepEqual(k.go(1), [5000, 0, 2]);
});
test('打好幾個的：先挑認得出來的，近的光點排後面', () => {
  const s = stage({ do: 'attack', target: ['a', 'b'] }); s.eye[2] = [0, 0, -3000]; s.eye[3] = [500, 0, 0]; s.blur.add(3); assert.deepEqual(s.go(), [0, -3000, 2]); s.blur.clear(); assert.deepEqual(s.go(1), [500, 0, 3]);
});
test('有預設命令的：看過了就照預設的走；再看到、或知道它沒了，就接回原來那一份', () => {
  const lose = (more = {}, standing = { to: 'us', do: 'hold', at: [800, 0, 800] }) => { const s = stage({ ...A, ...more }, { standing }); s.eye[2] = [0, 0, -3000]; s.go(); delete s.eye[2]; s.go(1); s.me.pos = [0, 0, -2900]; return s; };
  const s = lose(); assert.deepEqual(s.go(1), [800, 800, 0]); assert.equal(s.q.order, null); s.eye[2] = [100, 0, -3000]; assert.deepEqual(s.go(1), [100, -3000, 2]); assert.equal(s.q.order.do, 'attack'); assert.equal(s.q.aside, null); s.eye[2] = [4000, 0, -3000]; s.go(1); delete s.eye[2]; assert.deepEqual(s.go(1), [4000, -3000, 0], '又跟丟，先去新的地方看');
  const t = lose({ ifTargetGone: 'leave' }); t.go(1); t.sink(2); assert.deepEqual(t.go(1), [800, 800, 0], '沒有人看到'); assert.deepEqual(t.said, []); t.known.add(2); t.go(1); assert.deepEqual([t.said, t.q.order.do], [[['done', 'target-gone']], 'withdraw']);
  for (const k of ['withdraw', 'retreat']) { const w = lose({}, { to: 'us', do: k }); assert.deepEqual(w.go(1), [0, -3000, 0], k); assert.equal(w.g.away, false); }
});
test('換打下一隊、下新命令：舊的位置一起清掉', () => {
  const s = stage({ ...A, ifTargetGone: 'next' }); s.eye[2] = [0, 0, -3000]; s.go(); s.sink(2); s.known.add(2); delete s.eye[2]; s.go(1); assert.equal(s.q.order.target, 'b'); assert.deepEqual(s.go(1), [7000, 0, 0]);
  const t = stage(A); t.eye[2] = [0, 0, -3000]; t.go(); delete t.eye[2]; t.go(1); t.order(A); assert.deepEqual(t.go(1), [0, -9000, 0]);
});
