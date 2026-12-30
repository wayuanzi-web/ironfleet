// 命令逐格核對：直接叫 `drive()`，看它把哪裡、多快、打誰寫進 `goal`。打起來對不對在 units.test.js。
import test from 'node:test';
import assert from 'node:assert/strict';
import { drive, give, why, spot, current } from '../commands.js';
import { enlist, roster } from '../roster.js';
import { SPECS, group, setup } from './fakes.js';

/** 紅方一隊 `us` 聽命令；藍方 `foe` 兩艘、`foe2`、`jets`；紅方自己人 `mate`。情報裡預設誰都看不到 */
function stage(c, x = {}) {
  const S0 = setup({ player: null, roles: [], sets: { both: ['foe', 'foe2'] }, relations: [['blue', 'red', 'enemy']], groups: [group('us', 'red', x.unit ?? 'hull', [0, 0, 0], { count: x.count ?? 1, standing: x.standing ?? null }), group('foe', 'blue', 'hull', [0, 0, -9000], { count: 2 }), group('foe2', 'blue', 'hull', [7000, 0, 0]), group('jets', 'blue', 'jet', [0, 900, 20000]), group('mate', 'red', 'hull', [1000, 0, 2000], { hdg: Math.PI / 2, more: { formation: { type: 'column', spacingM: 500 } } })] });
  const S = enlist(S0, SPECS), R = roster(S0, S), said = [], intel = {}; for (const u of S.units) u.entered = true; R.by(1).body.pos = [...(x.at ?? [0, 0, 0])];
  const ctx = { R, step: x.step ?? 0, world: { anchors: { bay: { at: [100, 5, 200], r: 300 }, ring: { poly: [[-100, 0, -100], [100, 0, -100], [100, 0, 100], [-100, 0, 100]] } } }, center: [50, 0, 60], seen: (_s, i) => intel[i]?.pos ?? null, course: (_s, i) => intel[i]?.hdg ?? NaN, nearest: () => x.near ?? 0, say: (q, state, w) => said.push([q.id, state, w]), vmax: () => 10 };
  const q = R.squad('us'); if (c) give({ to: 'us', ...c }, R, ctx.step, () => {});
  const id = n => R.squad(n).members, go = () => { drive(q, ctx); return q.goal; };
  return { R, q, g: q.goal, ctx, said, id, go, me: R.by(1), see: (n, pos, hdg) => { intel[id(n)[0]] = { pos, hdg }; }, intel, xz: () => { go(); return [Math.round(q.goal.x) + 0, Math.round(q.goal.z) + 0]; } };
}
const near = (a, b, m = 1e-6) => assert.ok(Math.abs(a - b) <= m, `${a}，要 ${b}`);

test('goto：去哪、多高、航向、多快；到了才算到，差一公尺都不算', () => {
  const s = stage({ do: 'goto', at: [300, 7, -400], hdg: 1.5, speed: 6 }), g = s.go(); assert.deepEqual([g.kind, g.x, g.y, g.z, g.hdg, g.speed], ['goto', 300, 7, -400, 1.5, 6]); assert.deepEqual(s.said, []);
  s.me.body.pos = [300, 0, -199]; s.go(); assert.equal(s.said.length, 0, '201 公尺還沒到'); s.me.body.pos = [300, 0, -200]; s.go(); assert.deepEqual(s.said, [['us', 'done', 'arrived']]); assert.equal(s.q.order, null); assert.deepEqual([s.g.kind, s.g.x, s.g.z], ['none', 300, -200]);
  assert.equal(stage({ do: 'goto', at: [0, 7, -900], alt: 80 }).go().y, 80); assert.ok(Number.isNaN(stage({ do: 'goto', at: [0, 0, -900] }).go().hdg)); const bad = stage({ do: 'goto', at: 'nowhere' }); bad.go(); assert.deepEqual(bad.said, [['us', 'failed', 'no-place']]);
  for (const [unit, m] of [['jet', 500], ['hull', 200], ['track', 30], ['team', 10], ['post', 1]]) { const far = stage({ do: 'goto', at: [0, 0, -m - 0.5] }, { unit }), hit = stage({ do: 'goto', at: [0, 0, -m] }, { unit }); far.go(); hit.go(); assert.deepEqual([far.said.length, hit.said.length], [0, 1], unit); }
});
test('約好幾秒到：航速在七成到最高之間調；趕不上只說一次', () => {
  const v = (arriveAt, m, step = 0) => { const s = stage({ do: 'goto', at: [0, 0, -m], arriveAt }, { step }); s.go(); s.go(); return [+s.g.speed.toFixed(3), s.said.map(x => x[1]), s.q.state]; };
  assert.deepEqual([v(100, 900), v(100, 100000)[0], v(1000, 900)[0], v(100, 1040), v(100, 1060), v(100, 900, 600), v(5, 900, 600)[0]], [[9, [], 'active'], 10, 7, [10, [], 'active'], [10, ['late'], 'late'], [10, [], 'active'], 10]);
  const s = stage({ do: 'attack', target: 'foe', arriveAt: 100 }); s.see('foe', [0, 0, -800]); near(s.go().speed, 8); const a = stage({ do: 'attack-area', at: [0, 0, -800], arriveAt: 100 }); near(a.go().speed, 8);
});
test('follow-route：一點一點走，最後一點才算到；loop 從頭再來', () => {
  const route = [[0, 0, -1000], [2000, -1000], { at: [2000, 9, 500] }], s = stage({ do: 'follow-route', route }); assert.deepEqual(s.xz(), [0, -1000]); s.me.body.pos = [0, 3, -801]; s.go(); assert.equal(s.q.leg, 1); assert.deepEqual(s.xz(), [2000, -1000]); assert.equal(s.g.y, 3, '兩個數的點不改高度'); s.me.body.pos = [2000, 3, -1000]; s.go(); assert.deepEqual(s.xz(), [2000, 500]); assert.deepEqual(s.said, []); s.me.body.pos = [2000, 0, 500]; s.go(); assert.deepEqual(s.said, [['us', 'done', 'arrived']]);
  const l = stage({ do: 'follow-route', route: [[0, 0, -100], [0, 0, -900]], loop: true }); l.go(); l.me.body.pos = [0, 0, -900]; l.go(); assert.deepEqual([l.said.length, l.q.leg, l.q.order.do], [0, 0, 'follow-route']); assert.deepEqual(l.xz(), [0, -100]);
  assert.equal(stage({ do: 'follow-route', route: [[0, 44, -1000]] }).go().y, 44); assert.equal(stage({ do: 'follow-route', route, alt: 70 }).go().y, 70); const e = stage({ do: 'follow-route', route: [] }), n = stage({ do: 'follow-route', route: ['nowhere'] }); e.go(); n.go(); assert.deepEqual([e.said[0][1], n.said[0].slice(1)], ['done', ['failed', 'no-place']]);
});
test('convoy：之字左右各偏多少、什麼時候換邊；挨打照三種寫法散開', () => {
  const zig = (step, zigzag = { rad: 0.5, periodSec: 20 }, m = 1000) => { const g = stage({ do: 'convoy', route: [[0, 0, -m]], zigzag }, { step }).go(); return [Math.atan2(g.x, -g.z), Math.hypot(g.x, g.z)]; };
  for (const [step, want] of [[0, 0.5], [1199, 0.5], [1200, -0.5], [2399, -0.5], [2400, 0.5]]) near(zig(step)[0], want); near(zig(0)[1], 1000); near(zig(0, undefined, 250)[1], 400, 1e-6); near(zig(0, true)[0], Math.PI / 6); near(zig(5399, true)[0], Math.PI / 6); near(zig(5400, true)[0], -Math.PI / 6); near(zig(0, false)[0], 0);
  const hurt = (scatterWhen, hit, dead, what = 'convoy') => { const s = stage({ do: what, route: [[0, 0, -5000]], ...(scatterWhen ? { scatterWhen } : {}) }, { count: 4 }); for (let i = 1; i <= hit; i++) s.R.by(i).last = {}; for (let i = 2; i < 2 + dead; i++) s.R.by(i).body.life = 'gone'; return s.go().away; };
  assert.deepEqual([hurt('hit', 0, 0), hurt('hit', 1, 0), hurt(undefined, 1, 0), hurt('never', 4, 2), hurt('lost2', 4, 1), hurt('lost2', 0, 2), hurt('hit', 1, 0, 'follow-route')], [false, true, true, false, false, true, false]);
});
test('patrol：在範圍裡繞四個角，一角一角來', () => {
  const s = stage({ do: 'patrol', area: { at: [0, 0, 0], r: 2000 }, alt: 60 }), seen = []; for (let i = 0; i < 5; i++) { seen.push(s.xz()); s.me.body.pos = [s.g.x, 0, s.g.z]; s.go(); } assert.deepEqual(seen, [[0, -1400], [1400, 0], [0, 1400], [-1400, 0], [0, -1400]]); assert.equal(s.g.y, 60); assert.deepEqual(s.said, []);
  assert.deepEqual(stage({ do: 'patrol', area: [0, 0] }).xz(), [0, -400], '範圍太小就繞兩倍的到達距離'); assert.deepEqual(stage({ do: 'patrol', area: 'bay' }).xz(), [100, -200]); assert.equal(stage({ do: 'patrol', area: 'bay' }, { at: [0, 31, 0] }).go().y, 31); const n = stage({ do: 'patrol', area: 'x' }); n.go(); assert.deepEqual(n.said[0].slice(1), ['failed', 'no-place']);
});
test('follow、escort 自己人：跟在隊形裡那個位置，航向一樣；帶頭的沉了換下一艘，全沒了就算做完', () => {
  for (const k of ['follow', 'escort']) { const s = stage({ do: k, target: 'mate', maxM: 700 }); assert.deepEqual(s.xz(), [500, 2000]); near(s.g.hdg, Math.PI / 2); assert.equal(s.g.r, 700); }
  const s = stage({ do: 'follow', target: 'mate', slot: 3 }); assert.deepEqual(s.xz(), [-500, 2000]); s.R.by(s.id('mate')[0]).body.hdg = 0; assert.deepEqual(s.xz(), [1000, 3500]);
  const own = stage({ do: 'follow', target: 'us' }, { count: 3 }); own.R.by(1).body.life = 'gone'; own.R.by(2).body.pos = [60, 0, 0]; assert.deepEqual(own.xz(), [180, 0], '第二艘帶頭，後面還是接在第三艘之後'); assert.equal(stage({ do: 'follow', target: 'mate' }).go().r, 0);
  const air = stage({ do: 'follow', target: 'mate' }, { unit: 'jet', at: [0, 70, 0] }); air.R.by(air.id('mate')[0]).body.pos[1] = 333; assert.equal(air.go().y, 333); const sea = stage({ do: 'follow', target: 'mate' }, { at: [0, 4, 0] }); sea.R.by(sea.id('mate')[0]).body.pos[1] = 333; assert.equal(sea.go().y, 4);
  const gone = stage({ do: 'escort', target: 'mate' }); gone.R.by(gone.id('mate')[0]).body.life = 'dying'; gone.go(); assert.deepEqual(gone.said, [['us', 'done', 'target-gone']]);
});
test('follow、escort 別方：只用情報；看得到的那一艘先跟，沒看到去開場的位置', () => {
  const s = stage({ do: 'follow', target: ['foe', 'foe2'], maxM: 9 }); s.R.by(s.id('foe')[0]).body.pos = [5555, 0, 5555]; assert.deepEqual(s.xz(), [0, -9000]); s.see('foe2', [3000, 0, 4000], Math.PI); assert.deepEqual(s.xz(), [3000, 3800], '正後方 200 公尺'); near(s.g.hdg, Math.PI); assert.equal(s.g.r, 9);
  s.see('foe2', [3000, 0, 4000]); assert.deepEqual(s.xz(), [3000, 4000]); assert.ok(Number.isNaN(s.g.hdg)); const air = stage({ do: 'escort', target: 'jets' }, { unit: 'jet' }); air.see('jets', [0, 812, 100], 0); assert.equal(air.go().y, 812); const sea = stage({ do: 'escort', target: 'jets' }); sea.see('jets', [0, 812, 100], 0); assert.equal(sea.go().y, 0);
  for (const f of [u => { u.body.life = 'gone'; }, u => { u.body.life = 'dying'; }, u => { u.cleared = true; }, u => { u.left = 'withdrawn'; }]) { const d = stage({ do: 'follow', target: 'foe2' }); f(d.R.by(d.id('foe2')[0])); d.go(); assert.deepEqual(d.said, [['us', 'done', 'target-gone']]); }
});
test('attack、intercept：打情報裡最近的那一個；沒看到去它開場的位置；哪個部位、多遠、多高投', () => {
  for (const k of ['attack', 'intercept']) {
    const s = stage({ do: k, target: ['foe', 'foe2'], part: 'engine', releaseM: 1200 }); assert.deepEqual(s.xz(), [0, -9000]); assert.equal(s.g.target, 0); s.see('foe', [0, 5, -4000]); s.see('foe2', [3000, 0, 0]); assert.deepEqual(s.xz(), [3000, 0]); assert.deepEqual([s.g.target, s.g.part, s.g.r], [s.id('foe2')[0], 'engine', 1200]); s.see('foe', [0, 5, -2000]); s.go(); assert.equal(s.g.target, s.id('foe')[0]); assert.equal(s.g.y, 0);
    const any = stage({ do: k, target: 'any' }); assert.deepEqual(any.xz(), [50, 60], '誰都沒看到，去戰場中心'); const n = stage({ do: k, target: 'any' }, { near: 4 }); n.see('foe2', [70, 0, 80]); assert.deepEqual(n.xz(), [70, 80]); assert.equal(n.g.target, 4); assert.deepEqual([n.g.part, n.g.r], ['', 0]);
  }
  const y = (c, at) => { const a = stage({ do: 'attack', target: 'foe', ...c }, { unit: 'jet', at }); a.see('foe', [0, 90, -800]); return a.go().y; }; assert.deepEqual([y({}, [0, 500, 0]), y({}, [0, 20, 0]), y({ releaseAltM: 60 }, [0, 500, 0])], [500, 90, 60]);
});
test('目標沒了：回預設、換同類的下一隊、換最近的、離場', () => {
  const go = (ifTargetGone, x = {}, more = () => {}) => { const s = stage({ do: 'attack', target: 'foe', part: 'engine', ...(ifTargetGone ? { ifTargetGone } : {}) }, x); more(s); for (const i of s.id('foe')) s.R.by(i).body.life = 'gone'; s.go(); return s; };
  for (const k of [undefined, 'standing']) { const s = go(k, { standing: { do: 'hold', at: [9, 0, 9] } }); assert.deepEqual([s.said, s.q.order], [[['us', 'done', 'target-gone']], null]); assert.deepEqual(s.xz(), [9, 9]); }
  assert.deepEqual([go('next').q.order.target, go('next').q.order.part], ['foe2', 'engine']); assert.deepEqual(go('next', {}, s => { s.R.by(s.id('foe2')[0]).body.life = 'gone'; }).said, [['us', 'done', 'target-gone']], '飛機不是同一類');
  assert.ok(['jets', 'any'].includes(go('nearest', { near: 5 }).q.order.target)); assert.equal(go('nearest').q.order, null); const l = go('leave'); assert.deepEqual([l.q.order, l.said], [{ to: 'us', do: 'withdraw' }, [['us', 'done', 'target-gone']]]); assert.equal(l.go().away, true);
  const one = stage({ do: 'attack', target: 'foe' }); one.R.by(one.id('foe')[0]).body.life = 'gone'; one.go(); assert.deepEqual([one.said, one.xz()], [[], [60, -9000]], '那一隊還有一艘');
});
test('attack-area：彈著每秒往前移；射夠了就停', () => {
  const at = (step, c = {}) => { const s = stage({ do: 'attack-area', at: [0, 5, -4000], ...c }); s.q.since = 60; s.ctx.step = step; return s; }; assert.deepEqual([at(660).xz(), at(660, { creep: 3 }).xz(), at(60, { creep: 3 }).xz()], [[0, -4000], [0, -4030], [0, -4000]]); assert.equal(at(0).go().y, 5);
  const side = stage({ do: 'attack-area', at: [1000, 0, 0], creep: 6 }); side.ctx.step = 600; assert.deepEqual(side.xz(), [1060, 0]); const area = stage({ do: 'attack-area', area: 'bay' }); assert.deepEqual(area.xz(), [100, 200]); assert.equal(area.g.r, 300);
  const n = at(0, { rounds: 3 }); n.q.fired = 2; n.go(); assert.deepEqual(n.said, []); n.q.fired = 3; n.go(); assert.deepEqual(n.said, [['us', 'done', 'fired']]); const more = at(0); more.q.fired = 99; more.go(); assert.deepEqual(more.said, []); const bad = stage({ do: 'attack-area', area: 'x' }); bad.go(); assert.deepEqual(bad.said[0].slice(1), ['failed', 'no-place']);
});
test('set-depth：照現在的航向走，下到那個深度才算好', () => { const s = stage({ do: 'set-depth', depthM: 60 }); s.me.body.hdg = Math.PI / 2; assert.deepEqual(s.xz(), [1000, 0]); s.me.body.hdg = 0; assert.deepEqual(s.xz(), [0, -1000]); assert.equal(s.g.y, -60); s.me.body.pos[1] = -56; s.go(); assert.deepEqual(s.said, []); s.me.body.pos[1] = -58; s.go(); assert.deepEqual(s.said, [['us', 'done', 'arrived']]); });
test('retreat、withdraw：往反方向跑，先經過 via；全離場才算做完', () => {
  const r = stage({ do: 'retreat', from: ['foe', 'foe2'] }); r.see('foe2', [7000, 0, 0]); assert.deepEqual(r.xz(), [-20000, 0]); assert.equal(r.g.away, true); const near1 = stage({ do: 'retreat' }, { near: 4 }); near1.see('foe2', [0, 0, 7000]); assert.deepEqual(near1.xz(), [0, -20000], '沒寫 from 就離最近的遠一點');
  const w = stage({ do: 'withdraw' }, { near: 4, at: [50, 0, -940] }); w.see('foe2', [0, 0, -7000]); assert.deepEqual(w.xz(), [50, -20940], '離場的往戰場外走，不看敵人'); const c = stage({ do: 'withdraw' }, { at: [50, 0, 60] }); c.me.body.hdg = Math.PI / 2; assert.deepEqual(c.xz(), [20050, 60], '就在中心的照現在的航向');
  const v = stage({ do: 'withdraw', via: [0, 0, 900] }); assert.deepEqual(v.xz(), [0, 900]); assert.equal(v.g.away, true); v.me.body.pos = [50, 0, 860]; assert.deepEqual(v.xz(), [50, 20860]);
  const hold = stage({ do: 'withdraw' }, { at: [50, 0, -940] }); hold.go(); hold.me.body.pos = [90, 0, -940]; hold.go(); assert.equal(hold.g.hdg, 0, '差一點點不改航向'); hold.me.body.pos = [550, 0, -940]; assert.ok(hold.go().hdg > 0.4);
  const two = stage({ do: 'withdraw' }, { count: 2 }); two.R.by(1).left = 'withdrawn'; two.go(); assert.deepEqual(two.said, []); two.R.by(2).left = 'withdrawn'; two.go(); assert.deepEqual(two.said, [], '沒有人能聽命令了，不再說');
});
test('hold：守在那裡；沒寫地點就守在現在的地方', () => { const s = stage({ do: 'hold', at: [40, 0, 50], radiusM: 80 }, { at: [0, 12, 0] }); assert.deepEqual(s.xz(), [40, 50]); assert.deepEqual([s.g.r, s.g.y], [80, 12]); assert.equal(stage({ do: 'hold', at: [40, 6, 50] }).go().y, 6); const h = stage({ do: 'hold' }); h.go(); assert.deepEqual([h.g.kind, h.g.r, h.said], ['hold', 0, []]); });
test('還沒有人會做的：說做不到，不當掉', () => { for (const [c, w] of [[{ do: 'launch', group: 'foe' }, 'no-hold'], [{ do: 'unload', at: [0, 0] }, 'no-hold'], [{ do: 'ram' }, 'order-not-ready']]) { const s = stage(c); s.go(); assert.deepEqual(s.said, [['us', 'failed', w]]); } });
test('兩份命令：現在的做完回到預設的；預設的做完就只自衛；換命令從頭來', () => {
  const s = stage({ do: 'goto', at: [0, 0, -50] }, { standing: { do: 'goto', at: [100, 0, 0] } }); assert.equal(current(s.q).at[2], -50); s.go(); assert.equal(current(s.q).at[0], 100); s.go(); assert.equal(s.q.state, 'done'); assert.equal(current(s.q), null); s.me.body.pos = [5, 6, 7]; s.go(); assert.deepEqual([s.g.kind, s.g.x, s.g.y, s.g.z], ['self', 5, 6, 7]); s.me.body.pos = [50, 0, 0]; s.go(); assert.equal(s.g.x, 5, '自衛的留在原地，不跟著自己跑');
  const f = stage(null, { standing: { do: 'goto', at: 'x' } }); f.go(); assert.deepEqual([f.q.state, current(f.q)], ['failed', null]);
  s.q.leg = 3; s.q.fired = 9; const heard = []; const c = { to: ['us', 'mate'], do: 'hold', at: [1, 0, 2] }; give(c, s.R, 77, (q, st, w) => heard.push([q.id, st, w])); assert.deepEqual([s.q.leg, s.q.fired, s.q.since, s.q.state, s.q.order.to, s.R.squad('mate').order.to], [0, 0, 77, 'active', 'us', 'mate']); assert.deepEqual(heard, [['us', 'active', 'given'], ['mate', 'active', 'given']]); c.at[0] = 99; assert.equal(s.q.order.at[0], 1, '各抄一份');
  const all = stage({ do: 'goto', at: [0, 0, -5000] }, { count: 2 }); all.R.by(1).body.life = 'gone'; all.R.by(2).body.pos = [0, 0, -4990]; all.go(); assert.equal(all.said.length, 1, '帶頭的沒了，下一個接著聽'); all.R.by(2).body.life = 'gone'; all.q.order = { do: 'goto', at: 'x' }; all.go(); assert.equal(all.said.length, 1);
});
test('能不能收：每一種少了必要的格子都不收，原因各不相同', () => {
  const { R } = stage(), say = c => why(c, R), must = { goto: { at: [0, 0] }, 'follow-route': { route: [] }, follow: { target: 'foe' }, patrol: { area: 'bay' }, escort: { target: 'foe' }, attack: { target: 'foe' }, 'attack-area': { area: 'bay' }, intercept: { target: 'any' }, 'set-depth': { depthM: 0 }, convoy: { route: [] }, launch: { group: 'foe' }, unload: { at: [0, 0] } };
  for (const [k, c] of Object.entries(must)) { assert.equal(say({ to: 'us', do: k, ...c }), '', k); assert.equal(say({ to: 'us', do: k }), 'order-bad-param', k); assert.equal(say({ to: 'us', do: k, [Object.keys(c)[0]]: null }), 'order-bad-param', k); } for (const k of ['retreat', 'withdraw', 'hold']) assert.equal(say({ to: 'us', do: k }), ''); assert.equal(say({ to: 'us', do: 'attack-area', at: [0, 0] }), '');
  assert.deepEqual([null, {}, { do: 'fly', to: 'us' }, { do: 'hold' }, { do: 'hold', to: [] }, { do: 'hold', to: ['us', 'x'] }, { do: 'clear', to: 'us' }, { do: 'attack', to: 'us', target: 'foe', ifTargetGone: 'x' }].map(say), ['order-unknown', 'order-unknown', 'order-unknown', 'order-no-group', 'order-no-group', 'order-no-group', 'order-not-ready', 'order-bad-param']); for (const k of ['next', 'standing', 'nearest', 'leave']) assert.equal(say({ do: 'attack', to: 'us', target: 'both', ifTargetGone: k }), '');
});
test('位置的每一種寫法', () => { const W = stage().ctx.world, s = x => spot(x, W); assert.deepEqual([s([1, 2]), s([1, 2, 3]), s('bay'), s({ at: [1, 2], radiusM: 9 }), s({ at: [1, 2, 3], r: 4, radiusM: 9 }), s({ at: [1, 2, 3] })], [{ at: [1, 0, 2], r: 0 }, { at: [1, 2, 3], r: 0 }, { at: [100, 5, 200], r: 300 }, { at: [1, 0, 2], r: 9 }, { at: [1, 2, 3], r: 4 }, { at: [1, 2, 3], r: 0 }]); const p = s('ring'); near(p.at[0], 0); near(p.at[2], 0); near(p.r, Math.SQRT2 * 100); assert.deepEqual(s({ line: [[0, 0], [0, 300]] }), { at: [0, 0, 150], r: 150 }); assert.deepEqual([s('x'), s(null), s({}), s(['a'])], [null, null, null, null]); });
test('不在原點、不朝正北時一樣對：東西和南北沒有寫反', () => {
  const at = [300, 6, -700], s = (c, x = {}) => stage(c, { at, ...x }); const z = s({ do: 'convoy', route: [[300, 0, -5700]], zigzag: { rad: 0.5, periodSec: 20 } }); assert.deepEqual(z.xz(), [Math.round(300 + Math.sin(0.5) * 5000), Math.round(-700 - Math.cos(0.5) * 5000)]);
  const c = s({ do: 'convoy', route: [[0, 0, -5000]] }); c.me.last = {}; assert.deepEqual(c.xz(), [300, -700]); const d = s({ do: 'set-depth', depthM: 57 }); d.me.body.hdg = Math.PI / 2; assert.deepEqual(d.xz(), [1300, -700]); d.me.body.pos[1] = -54; d.go(); assert.equal(d.said.length, 0, '差 3 公尺還不算到');
  const a = s({ do: 'attack-area', at: [300, 0, -1700], creep: 6 }); a.ctx.step = 600; assert.deepEqual(a.xz(), [300, -1760]); const v = s({ do: 'withdraw', via: [900, 0, 80] }); assert.deepEqual(v.xz(), [900, 80]);
  const f = s({ do: 'follow', target: 'foe2' }); assert.deepEqual(f.xz(), [7000, 0]); assert.equal(f.g.y, 6); f.see('foe2', [3000, 50, 4000], Math.PI / 2); assert.deepEqual(f.xz(), [2800, 4000]); assert.equal(f.g.y, 6); f.me.body.pos[1] = 8; assert.equal(f.go().y, 8); assert.deepEqual(spot({ poly: [[100, 0, 200], [500, 0, 200]] }, null), { at: [300, 0, 200], r: 200 });
  const m = s({ do: 'follow', target: 'mate' }); m.go(); m.me.body.pos[1] = 9; assert.equal(m.go().y, 9); const p = s({ do: 'patrol', area: [0, 0] }); p.go(); p.me.body.pos[1] = 9; assert.equal(p.go().y, 9); const h = s({ do: 'hold', at: [0, 0, 0] }); h.go(); h.me.body.pos[1] = 9; assert.equal(h.go().y, 9);
});
test('做完以後乾乾淨淨：下一份命令不會接著上一份的進度', () => {
  const s = stage({ do: 'attack-area', at: [0, 0, -900], rounds: 2 }, { step: 90, standing: { do: 'follow-route', route: [[0, 0, -5000], [0, 0, -9000]] } }); s.q.fired = 2; s.q.leg = 1; s.go(); assert.deepEqual([s.q.leg, s.q.fired, s.q.since, s.g.target, s.g.r, s.g.part, s.g.away], [0, 0, 90, 0, 0, '', false]); assert.deepEqual(s.xz(), [0, -5000]);
  const t = stage({ do: 'attack', target: 'foe', ifTargetGone: 'next' }); t.see('foe', [0, 0, -500]); t.go(); assert.ok(t.g.target > 0); for (const i of t.id('foe')) t.R.by(i).body.life = 'gone'; t.go(); assert.equal(t.g.target, 0);
  const { R } = stage(); assert.deepEqual([['leader', ''], ['foe', ''], ['nobody', 'order-no-target']].map(([releaseWith]) => why({ do: 'attack', to: 'us', target: 'any', releaseWith }, R)), ['', '', 'order-no-target']); assert.equal(why({ do: 'retreat', to: 'us', from: 'nobody' }, R), 'order-no-target');
});
