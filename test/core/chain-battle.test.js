// 真的核心連打好幾段：中間段怎麼離開、怎麼收，「保住誰」認不認得，段與段之間帶了什麼，存還原與重播。單位與武器是假的（engine/core/test/fakes.js），判定、帶入、存檔全是真的。
import test from 'node:test';
import assert from 'node:assert/strict';
import { condKey, replay, carryIn } from '../../engine/core/index.js';
import { tick, begin } from '../../engine/core/end.js';
import { campaign, part, campaignRun, battle, enter, start, setupOf, sit, me, RT, core, group, STARS } from './chain-fight.mjs';
import { RULES, SPECS, setup } from '../../engine/core/test/fakes.js';

const of = (ev, kind) => ev.filter(e => e.kind === kind), none = () => {};
/** 第幾秒做什麼 @param {Record<number, (b: any) => void>} plan */
const at = plan => (b, n) => { if (n % 60 === 0) plan[n / 60]?.(b); };
const press = (a, want = '') => b => assert.equal(b.act(a), want, `第 ${b.clock.step / 60} 秒按 ${a}`);
const ASK = sec => ({ id: 'ask', when: { t: sec }, do: { end: true, ask: true } }), HIT = (sec, who = 'pilot') => ({ id: 'hit-' + who, when: { t: sec }, do: { blast: { at: who, power: 999, radiusM: 30 } } });
/** 一開場就灌了這麼多水的船：1 就是致命傷，3.9 幾秒後沉 */
const wet = (id, side, frac, x = {}) => group(id, side, 'hull', x.at ?? [3000, 0, 3000], { ...x, more: { initial: { flood: [{ zone: 'x', frac }] } } });
const K = (name, a) => condKey({ [name]: a }), SINK = { win: { sink: { group: 'bb', atLeast: 1 } } };
/** 兩段：第一段照給的，第二段預設 */
const two = (a, goal = SINK, b = {}, x = {}) => campaign([part('one', a), part('two', { carry: [], fresh: ['bb', 'pilot'], ...b })], goal, x);

// ════ 一、中間段怎麼走 ════
test('中間段的「看結算」：出來以後按得動，按了馬上收，往下一段', () => {
  const B = two({ endWhen: { t: 60 }, events: [ASK(3)] }), x = battle(enter(start(B), B), B, at({ 4: b => { assert.equal(b.why('tmp.result'), ''); press('tmp.result')(b); } }));
  assert.deepEqual([x.r.outcome, x.r.ended, x.r.chain, x.r.stars, x.r.partialStars], ['done', 'over', 'next', null, 0]); assert.ok(x.sec < 4.3, String(x.sec)); assert.equal(RT.nextStep(x.run, B).seg, 'two'); assert.equal(of(x.ev, 'end-ask').length, 1);
});
test('先按離開、後來才出現的「看結算」也按得動；出現以前兩顆都是 leaving，沒按就等 90 秒自己收', () => {
  const B = two({ endWhen: { t: 300 }, events: [ASK(8)] }), log = [], each = at({ 2: press('tmp.return'), 3: b => { log.push(b.why('tmp.result'), b.why('tmp.return'), b.snapshot().closing); }, 7: press('tmp.result', 'leaving'), 9: b => { log.push(b.why('tmp.result'), b.why('tmp.return')); }, 10: press('tmp.result') });
  const x = battle(enter(start(B), B), B, each); assert.deepEqual(log, ['leaving', 'leaving', null, '', 'leaving']); assert.deepEqual([x.r.ended, x.r.chain], ['trip', 'next']); assert.ok(x.sec >= 10 && x.sec < 10.3, String(x.sec));
  const y = battle(enter(start(B), B), B, at({ 2: press('tmp.return') })); assert.equal(y.r.ended, 'trip'); assert.ok(Math.abs(y.sec - 98) < 1, String(y.sec));
});
test('按了「看結算」，炸彈還沒落地就被打掉：不算輸，也不扣命；出現以前就被打掉才算', () => {
  const pilot = { onPlayerLost: { do: 'end' } }, B = two({ pilot, endWhen: { t: 300 }, events: [ASK(3), HIT(6)] }), x = battle(enter(start(B), B), B, at({ 1: b => b.act('drop.main', 1), 4: press('tmp.result'), 5: b => assert.equal(b.snapshot().closing.why, 'over') }));
  assert.deepEqual([x.r.ended, x.r.chain, of(x.ev, 'player-lost').length], ['over', 'next', 0]); assert.ok(x.sec > 6, String(x.sec)); assert.equal(x.r.units.find(u => u.group === 'pilot').life === 'ok', false);
  const y = battle(enter(start(B), B), B); assert.deepEqual([y.r.ended, y.r.chain, of(y.ev, 'player-lost').length], ['lost', 'stop', 1]); assert.equal(RT.nextStep(y.run, B).kind, 'end'); assert.equal(RT.settleChain(y.run, B).outcome, 'lose');
});
test('中間段離開：模擬跑到這一段自己的收場；電腦開、不開火、留在場上；沒有「現在結算」；被打沉照樣算', () => {
  const g = [group('bb', 'red', 'hull', [0, 0, 8000])], B = two({ endWhen: { t: 30 }, groups: g }), x = battle(enter(start(B), B), B, at({ 1: b => b.act('fire.main'), 3: press('tmp.return'), 4: b => { assert.ok(!b.snapshot().player.auto.length); b._ammo = null; } }));
  assert.equal(x.r.ended, 'trip'); assert.equal(x.r.chain, 'next'); assert.ok(x.sec >= 30, String(x.sec)); assert.equal(of(x.ev, 'fire').filter(e => e.step > 190 && e.who === me(x.b)).length, 0, '離開以後不開火'); assert.equal(x.r.units.find(u => u.group === 'pilot').left, null, '不撤離'); assert.equal(of(x.ev, 'seat-out').length, 1);
  const C = two({ endWhen: { t: 30 }, events: [HIT(10)] }), y = battle(enter(start(C), C), C, at({ 3: press('tmp.return') })); assert.deepEqual([y.r.ended, y.r.chain], ['lost', 'stop']);
});
test('離開以後：這一隊有命令就照命令；這一段還有沒做到的「到哪裡」就開過去', () => {
  const area = { world: { radiusKm: 40, bounds: {}, anchors: { gate: { at: [6000, 0, 9000], r: 500 } } } }, B = campaign([part('one', { endWhen: { t: 60 }, more: area }), part('two', { fresh: ['bb', 'pilot'], more: area })], { win: { reach: { area: 'gate', segment: 'one' } } }), x = battle(enter(start(B), B), B, at({ 1: press('tmp.return') }));
  assert.equal(x.r.tally[K('reach', { area: 'gate' })].have, 1); const C = campaign([part('one', { endWhen: { t: 20 }, pilot: { order: { to: 'pilot', do: 'goto', at: [9000, 900, 9000] } } }), part('two', { fresh: ['bb', 'pilot'] })], SINK), y = battle(enter(start(C), C), C, at({ 1: press('tmp.return') })); assert.ok(y.r.units.find(u => u.group === 'pilot').pos[0] > 1500);
});
/** 贏了以後還有 60 秒補戰果 */
const SLOW = () => ({ ...setup().tables, mode: { strike: { afterWinSec: 60 } } });
/** 很小的戰場：飛機幾秒就在場外 */
const small = { more: { world: { radiusKm: 0.5, bounds: { warnKm: 0.3, returnKm: 0.4 }, anchors: {} } }, groups: [group('bb', 'red', 'post', [0, 0, 0])] }, AWAY = { start: { at: [0, 600, -900], hdg: 0, speed: 160 } }, TAKE = [{ from: 'one', group: 'pilot', fields: ['zones', 'ammo', 'fuel', 'alive'] }];
/** 第一段飛出去，第二段坐得進去、按得動、傷與彈是原本那一架的 @param {any} pilot 玩家那架多寫的 @param {any} win @param {any} each 第一段做什麼 */
function flown(pilot, win, each) {
  const role = { ...AWAY, onPlayerLost: { do: 'next-unit', when: 'next-seg', lives: 3, from: '@same' }, ...pilot }, zone = [{ id: 'z', when: { t: 1 }, do: { zone: 'pilot', set: { wing: 'suppressed' } } }];
  const B = campaign([part('one', { ...small, pilot: role, endWhen: { t: 40 }, events: zone }), part('two', { pilot: { ...role, start: undefined }, carry: TAKE, ifSkipped: { pilot: {} }, fresh: ['bb'], endWhen: { t: 5 } })], { win });
  B.segments[1].roles.pilot.start = { at: [0, 900, 9000], hdg: 0, speed: 160 }; const x = battle(enter(start(B), B), B, each), b = core.createBattle(setupOf(enter(x.run, B), B), RULES), was = x.r.units.find(u => u.group === 'pilot');
  assert.equal(was.left, 'withdrawn'); assert.equal(was.life, 'ok'); assert.deepEqual([x.r.chain, of(x.ev, 'player-lost').length], ['next', 0]); assert.equal(sit(b), ''); b.step(2); assert.equal(b.why('fire.main'), ''); assert.equal(b.why('drop.main'), ''); const u = b.snapshot().units.get(me(b)); assert.equal(u.life, 'ok');
  const y = battle(enter(x.run, B), B), now = y.r.units.find(q => q.group === 'pilot'); assert.equal(now.ammo.egg, was.ammo.egg); assert.equal(now.zones.wing.state, was.zones.wing.state); assert.equal(now.left, null); assert.ok(['next', 'stop'].includes(y.r.chain)); return { ...x, was, y };
}
test('飛出場外是離場，人和飛機都還在：不扣命，下一段坐得進去，傷與彈照原本的', () => {
  const one = flown({}, SINK.win, at({ 1: b => b.act('drop.main', 2) })); assert.deepEqual([one.r.ended, one.r.outcome, one.r.livesLeft ?? 3], ['trip', 'done', 3]); assert.equal(one.was.ammo.egg, 2); assert.equal(one.was.zones.wing.state, 'suppressed'); assert.ok(one.sec >= 40, '這一段照樣跑到自己的收場'); assert.equal(of(one.ev, 'seat-out').length, 1);
  const two2 = flown({}, SINK.win, at({ 1: press('tmp.return') })); assert.equal(two2.r.ended, 'trip'); const three = flown({ start: { at: [0, 600, -300], hdg: 0, speed: 160 } }, { all: [SINK.win, { escape: { sec: 300 } }] }, at({ 1: press('tmp.return') })); assert.equal(three.r.ended, 'trip');
  const asked = battle(enter(start(two({})), two({})), two({ ...small, pilot: AWAY, endWhen: { t: 40 }, events: [ASK(2)] })); assert.deepEqual([asked.r.ended, asked.r.chain, asked.sec < 20], ['over', 'next', true], '「看結算」已經出來才飛出去：就是到了這一段的收場');
  const alone = flown({ onPlayerLost: { do: 'end' } }, SINK.win, none); assert.equal(alone.r.ended, 'trip', '沒有命的規則也一樣');
});
test('每段各自有任務的：坐著飛出去也和按離開一樣，做到了往下、沒做到就停，不算玩家沒了', () => {
  const go = boom => { const own = { pilot: { ...AWAY, onPlayerLost: { do: 'next-unit', when: 'next-seg', lives: 3 }, goal: { breakthrough: { ...SINK, win: { destroy: { group: 'bb' } }, stars: STARS } } } }, T = SLOW(), B = campaign([part('one', { ...small, more: { ...small.more, tables: T }, ...own, endWhen: { t: 40 }, events: boom ? [HIT(2, 'bb')] : [] }), part('two', { ...own, fresh: ['bb', 'pilot'] })], null), x = battle(enter(start(B), B), B); return [x.r.outcome, x.r.ended, x.r.chain, of(x.ev, 'player-lost').length, x.r.units.find(u => u.group === 'pilot').left]; };
  assert.deepEqual([go(true), go(false)], [['win', 'won', 'next', 0, 'withdrawn'], ['lose', 'over', 'stop', 0, 'withdrawn']]);
});
test('最後一段、只有一段：坐著飛出場外還是算玩家沒了', () => {
  const last = campaign([part('one', { endWhen: { t: 2 } }), part('two', { ...small, pilot: AWAY, fresh: ['bb', 'pilot'], endWhen: { t: 40 } })], SINK), x = campaignRun(last, [none, none]).fights[1]; assert.deepEqual([x.r.ended, x.r.chain, of(x.ev, 'player-lost').length], ['lost', 'stop', 1]);
  const single = campaign([part('one', { ...small, pilot: AWAY, endWhen: { t: 40 } })], SINK); assert.equal(campaignRun(single, [none]).fights[0].r.ended, 'lost');
});
test('最後一個戰鬥段後面只剩航程或選擇：坐著飛出場外等於按離開，不算玩家沒了，整條鏈照條件判', () => {
  // 像投完彈就飛航程回家的那種路線：`onPlayerLost` 是 end，最後一段打完還有一段航程、一個選擇
  const lose = { onPlayerLost: { do: 'end' } }, B = (win, own) => { const role = { ...AWAY, ...lose, ...(own ? { goal: { breakthrough: { ...own, stars: STARS } } } : {}) }, b = campaign([part('one', { groups: [wet('bb', 'red', 3.9)], endWhen: { t: 10 }, pilot: lose }), part('two', { ...small, pilot: role, fresh: ['bb', 'pilot'], endWhen: { t: 40 } })], win ? { win } : null, { choices: [{ id: 'where', seconds: 9, default: 'a', options: [{ id: 'a' }, { id: 'b' }] }] }); b.transits = [{ id: 'leg' }]; b.chains[0].steps.push({ transit: 'leg' }, { choices: 'where' }); return b; };
  const go = (b, runs) => { const x = campaignRun(b, runs), r = x.fights.at(-1).r; assert.equal(of(x.fights.at(-1).ev, 'player-lost').length, 0); assert.equal(r.units.find(u => u.group === 'pilot').left, 'withdrawn'); return { r, x }; };
  const home = (b, x, fuel) => { let run = x.run, n = RT.nextStep(run, b); assert.equal(n.kind, 'transit'); run = { ...run, path: [...run.path, { kind: 'transit', step: n.step, transit: 'leg', in: null, out: { units: [{ group: 'pilot', fuel }] }, picked: null }] }; n = RT.nextStep(run, b); assert.equal(n.kind, 'choice'); run = { ...run, path: [...run.path, { kind: 'choice', step: n.step, choice: 'where', picked: 'a' }] }; assert.equal(RT.nextStep(run, b).kind, 'end'); return RT.settleChain(run, b).outcome; };
  for (const win of [SINK.win, { all: [SINK.win, { returned: true }] }]) { const b = B(win), { r, x } = go(b, [none, none]); assert.deepEqual([r.outcome, r.ended, r.chain], ['done', 'trip', 'next']); assert.equal(home(b, x, 0.4), 'win'); if (win.all) assert.equal(home(b, x, 0), 'lose', '航程油用完，沒有回來'); }
  const b = B({ destroy: { group: 'bb', atLeast: 9 } }), un = go(b, [none, none]); assert.equal(home(b, un.x, 0.4), 'lose', '沒做到就是輸，只是不因為飛出去');
  const c = B(null, { win: { destroy: { group: 'bb' } } }); c.chains[0].steps.shift(); c.segments[1].fresh = []; const own = go(c, [none]); assert.deepEqual([own.r.ended, own.r.outcome, own.r.chain], ['over', 'lose', 'stop'], '這一段自己的任務也一樣');
});
test('上一段電腦開的角色飛出去了，這一段換玩家開：坐得進去；沒有人要開的友機照實還是離場', () => {
  const ace = { side: 'blue', seat: 'air', preset: 'fighter', unit: 'jet', start: { at: [0, 900, 9000], hdg: 0, speed: 160 }, onPlayerLost: { do: 'end' } }, B = campaign([part('one'), part('two', { roles: { ace }, carry: [{ from: 'one', group: 'ace', fields: ['alive', 'ammo'] }], ifSkipped: { ace: {} }, fresh: ['bb', 'pilot'] })], SINK); B.segments[0].roles.ace = ace;
  const x = battle(enter(start(B), B), B), r = x.r, was = r.units.find(u => u.group === 'pilot'), run = { ...x.run, path: [{ ...x.run.path[0], result: { ...r, units: [...r.units, { ...was, group: 'ace', left: 'withdrawn' }] } }] }, left = role => carryIn(enter(run, B, { role }), B).groups.ace.units[0].left; assert.deepEqual([left('ace'), left('pilot')], [null, 'withdrawn']);
});
test('被擊落、還有命：模擬跑到收場，換一架接著打；命用完、後面還有段：停', () => {
  const pilot = { onPlayerLost: { do: 'next-unit', when: 'next-seg', lives: 2, from: '@same' } }, ev = { events: [HIT(3)], endWhen: { t: 12 }, pilot }, B = campaign([part('one', ev), part('two', { ...ev, fresh: ['bb'], carry: [{ from: 'one', group: 'pilot', fields: ['zones', 'ammo'] }], ifSkipped: { pilot: {} } }), part('three', { fresh: ['bb', 'pilot'], pilot })], SINK);
  const x = campaignRun(B, [none]), lost = of(x.fights[0].ev, 'player-lost')[0].data; assert.deepEqual([x.fights[0].r.ended, x.fights[0].r.chain, x.fights[0].r.livesLeft, lost.next, lost.livesLeft], ['trip', 'next', 1, 'next-unit', 1]); assert.ok(x.fights[0].sec >= 12);
  const y = battle(enter(x.run, B), B, (b, n) => { if (n === 1) assert.equal(b.snapshot().units.get(me(b)).life, 'ok', '換了一架新的'); }); assert.deepEqual([y.r.ended, y.r.chain, y.r.livesLeft, of(y.ev, 'player-lost')[0].data.next], ['lost', 'stop', 0, 'end']); assert.equal(RT.nextStep(y.run, B).kind, 'end');
});
test('玩家的船收場時已經受了致命傷：就算沉了，照「玩家沒了」辦，不會白換一艘新的', () => {
  const ship = x => ({ pilot: { seat: 'ship', preset: 'captain', unit: 'hull', start: { at: [0, 0, 9000], hdg: 0, speed: 5 }, more: { initial: { flood: [{ zone: 'x', frac: 1.01 }] } }, ...x }, endWhen: { t: 6 } }), sat = B => { const run = enter(start(B), B), b = core.createBattle(setupOf(run, B), RULES), ev = []; b.sit({ unit: 2, seat: 'ship', preset: 'captain', assists: [], turnFeel: 'arcade' }); while (!b.result() && b.clock.step < 6000) { b.step(1); ev.push(...b.drain()); } return { r: b.result(), ev }; };
  const a = sat(two(ship({ onPlayerLost: { do: 'end' } }))); assert.deepEqual([a.r.ended, a.r.chain], ['lost', 'stop']);
  const b = sat(two(ship({ onPlayerLost: { do: 'next-unit', when: 'next-seg', lives: 3 } }))); assert.deepEqual([b.r.ended, b.r.chain, b.r.livesLeft], ['over', 'next', 2]); assert.equal(b.r.units.find(u => u.group === 'pilot').life, 'dying');
});

test('判收場那一支自己也守著：中間段已經在等東西落地，玩家那架才沒了，還是「演到收場」', () => {
  const goal = setupOf(enter(start(two({})), two({})), two({})).goal, w = (sec, x = {}) => ({ seen: () => false, sec, inflight: true, ...x }); let s = tick(begin(goal), goal, w(10, { own: 'end' })); assert.deepEqual([s.why, s.ended], ['over', null]);
  s = tick(s, goal, w(11, { lost: 'end' })); assert.deepEqual([s.gone, s.out, s.ended], [false, false, null]); assert.equal(tick(s, goal, w(12, { inflight: false })).ended, 'over'); assert.equal(tick(tick(begin(goal), goal, w(10)), goal, w(11, { lost: 'end', inflight: false })).ended, 'lost');
});
test('在飛的彈看是誰射的：點名哪一隊就只數那一隊', () => {
  const g = { groups: [group('bb', 'red', 'hull', [0, 0, 7000]), group('wing', 'blue', 'jet', [-800, 500, 9000], { speed: 160, more: { loadout: 'fish' }, order: { to: 'wing', do: 'attack', target: 'bb', releaseM: 2000 } })], endWhen: { t: 25 } }, go = from => campaignRun(campaign([part('one', g)], { win: { inflight: { from, atLeast: 1 } } }), [none]).end.outcome;
  assert.deepEqual([go('wing'), go('bb')], ['win', 'lose']);
});

const GATE = { world: { radiusKm: 40, bounds: {}, anchors: { gate: { at: [6000, 0, 9000], r: 500 } } } };
test('按離開以後，點名別段才要到的地方：不等它（馬上收），中間段也不替你飛過去', () => {
  const B = (segment, t = 60) => campaign([part('one', { endWhen: { t }, more: GATE }), part('two', { fresh: ['bb', 'pilot'], endWhen: { t: 60 }, more: GATE })], { win: { reach: { area: 'gate', segment } } }), leave = at({ 1: press('tmp.return') });
  const last = segment => battle(enter(battle(enter(start(B(segment, 2)), B(segment, 2)), B(segment, 2)).run, B(segment, 2)), B(segment, 2), leave).sec; assert.ok(last('one') < 2, `問第一段的：${last('one')}`); assert.ok(last('two') > 10, '問這一段的：等它飛到');
  const goes = segment => battle(enter(start(B(segment)), B(segment)), B(segment), leave).r.units.find(u => u.group === 'pilot').pos[0]; assert.ok(goes('one') > 3000, `這一段要到：${goes('one')}`); assert.ok(goes('two') < 3000, `下一段才要到：${goes('two')}`);
});
test('中間段有要保住的：到了收場，敵人已經射出、還沒落地的也等；沒有要保住的不等', () => {
  const B = win => campaign([part('one', { groups: [group('ours', 'blue', 'hull', [0, 0, 0]), group('raid', 'red', 'jet', [0, 500, 3000], { count: 4, speed: 160, more: { loadout: 'fish' }, order: { to: 'raid', do: 'attack', target: 'ours', releaseM: 2500 } })], endWhen: { t: 12 } }), part('two', { fresh: ['bb', 'pilot'] })], { win }), go = win => { const b = B(win); return battle(enter(start(b), b), b); };
  const keep = go({ protect: { group: 'ours' } }), free = go({ reach: { area: 'x', atMost: 0 } }), shot = of(keep.ev, 'fire').filter(e => e.step < 720 && e.who !== me(keep.b)); assert.ok(shot.length > 0, '收場以前敵人已經射了'); assert.ok(free.sec < 12.3, `${free.sec}`); assert.ok(keep.sec > 15, `${keep.sec}`); assert.ok(of(keep.ev, 'hit').some(e => e.step > 720), '等到的那一枚真的落了地');
});

// ════ 二、保住誰 ════
const convoy = (x = {}) => group('convoy', 'blue', 'hull', [[3000, 0, 3000], [3400, 0, 3000], [3800, 0, 3000]], { count: 3, ...x }), DROWN = { flood: [{ zone: 'x', frac: 3.9 }] };
/** 一段裡三艘沉一艘：讓其中一艘自己一隊，合稱叫 ships */
const fleet = { groups: [group('bb', 'red', 'hull', [0, 0, 0]), group('pair', 'blue', 'hull', [[3000, 0, 3000], [3400, 0, 3000]], { count: 2 }), wet('weak', 'blue', 3.9, { at: [3800, 0, 3000] })], sets: { ships: ['pair', 'weak'] }, endWhen: { t: 20 } };
test('「保住誰」的每一種寫法：段裡看到的、段與段之間判的、最後一段判的，三邊一樣', () => {
  // 三艘剩兩艘。左邊是寫法，右邊是成不成立
  const forms = [[{ protect: { group: 'ships' } }, false], [{ protect: { group: 'ships', atLeast: 'all' } }, false], [{ protect: { group: 'ships', atLeast: 2 } }, true], [{ protect: { group: 'ships', atLeast: 3 } }, false], [{ protect: { group: 'ships', atLeastFrac: 0.6 } }, true], [{ protect: { group: 'ships', atLeastFrac: 0.7 } }, false], [{ protect: { group: ['pair', 'weak'], atLeast: 2 } }, true], [{ protect: { group: 'pair' } }, true], [{ protect: { group: 'weak' } }, false], [{ protect: { group: 'weak', notIn: 'nowhere' } }, true],
    [{ 'protect-failed': { group: 'ships' } }, true], [{ 'protect-failed': { group: 'ships', atLeast: 'all' } }, true], [{ 'protect-failed': { group: 'ships', atLeast: 2 } }, false], [{ 'protect-failed': { group: 'ships', atLeast: 3 } }, true], [{ 'protect-failed': { group: 'ships', atLeastFrac: 0.7 } }, true], [{ 'protect-failed': { group: 'ships', atMost: 1 } }, true], [{ 'protect-failed': { group: 'ships', atMost: 0 } }, false], [{ 'protect-failed': { group: 'pair' } }, false], [{ survive: { group: 'pair' } }, true], [{ survive: { group: 'ships' } }, false], [{ not: { protect: { group: 'weak' } } }, true]];
  const all = { t: 20 }, same = { ...fleet, carry: ['pair', 'weak'].map(g => ({ from: 'one', group: g, fields: ['zones', 'flood', 'heel', 'alive'] })), ifSkipped: { pair: {}, weak: {} }, fresh: ['bb', 'pilot'], groups: fleet.groups.map(g => ({ ...g, more: {} })) };
  const alone = campaign([part('one', { ...fleet, endWhen: all })], null), solo = c => { const B = structuredClone(alone); B.segments[0].roles.pilot.goal = { breakthrough: { win: { any: [c] }, stars: STARS } }; return battle(enter(start(B), B), B).r.outcome === 'win'; };
  for (const [c, want] of forms) {
    const name = JSON.stringify(c), B = campaign([part('one', fleet), part('two', same)], { win: c }), x = campaignRun(B, [none, none]); assert.equal(solo(c), want, `只有一段的：${name}`);
    assert.equal(x.end.outcome === 'win', want, `第二段收場：${name}`); assert.equal(RT.judge(c, { ...x.run, path: x.run.path.slice(0, 1) }, B), want, `段與段之間：${name}`);
  }
});
test('「保住誰」：後面的段又沉一艘，加起來算；前面沉的不會重算，也不會變回來', () => {
  const next = { ...fleet, groups: [group('bb', 'red', 'hull', [0, 0, 0]), { ...wet('pair', 'blue', 3.9), at: [[3000, 0, 3000], [3400, 0, 3000]], count: 2 }, group('weak', 'blue', 'hull', [3800, 0, 3000])], carry: [{ from: 'one', group: 'weak', fields: ['alive'] }], ifSkipped: { weak: {} }, fresh: ['bb', 'pilot', 'pair'] };
  const B = campaign([part('one', fleet), part('two', next)], { win: { protect: { group: 'ships', atLeast: 1 } } }), x = campaignRun(B, [none, none]), k = g => K('protect', { group: g }); assert.equal(x.end.outcome, 'lose'); assert.deepEqual([x.fights[0].r.tally[k('pair')], x.fights[0].r.tally[k('weak')], x.fights[1].r.tally[k('pair')], x.fights[1].r.tally[k('weak')]], [{ have: 2, of: 2 }, { have: 0, of: 1 }, { have: 0, of: 2 }, { have: 0, of: 1 }]);
  assert.equal(x.fights[1].r.units.filter(u => u.group === 'weak')[0].life, 'gone'); assert.equal(RT.outlook({ ...x.run, path: x.run.path.slice(0, 1) }, B), 'open');
  const C = campaign([part('one', fleet), part('two', next)], { win: { protect: { group: 'ships' } } }); assert.equal(RT.outlook(battle(enter(start(C), C), C).run, C), 'lost', '沉了一艘，「全部保住」已經不可能');
});
test('要保住的是後面那一段才出現的角色（電腦開的那架）：第一段打完不會說不可能贏', () => {
  const ace = { side: 'blue', seat: 'air', preset: 'fighter', unit: 'jet', start: { at: [500, 900, 9000], hdg: 0, speed: 160 }, onPlayerLost: { do: 'end' } }, B = campaign([part('one'), part('two', { fresh: ['bb', 'pilot'], roles: { ace } })], { win: { protect: { group: 'ace' } } }); assert.equal(RT.outlook(battle(enter(start(B), B), B).run, B), 'open');
});

test('同一個合稱在兩段是不同的隊：沒寫是哪一段就丟例外、說出兩邊各是誰，不默默挑一個', () => {
  const B = (win, x = {}) => campaign([part('one', { groups: [group('aa', 'blue', 'hull', [0, 0, 0])], sets: { ships: ['aa'] }, endWhen: { t: 10 }, ...x.a }), part('two', { groups: [group('aa', 'blue', 'hull', [0, 0, 0]), wet('cc', 'blue', 3.9)], sets: { ships: ['aa', 'cc'] }, fresh: ['aa', 'pilot'], endWhen: { t: 10 }, ...x.b })], { win, ...x.goal }), go = (win, x) => campaignRun(B(win, x), [none, none]).end.outcome, clash = /ships.*在 one 是 aa，在 two 是 aa、cc.*segment/;
  for (const win of [{ protect: { group: 'ships' } }, { protect: { group: ['ships', 'aa'] } }, { not: { sink: { group: 'ships' } } }, { 'forced-turn': { attacking: 'ships' } }, { 'deny-arrival': { group: 'ships', area: 'g' } }, { sequence: { steps: [{ hit: { group: 'ships' } }] } }]) assert.throws(() => campaignRun(B(win), [none]), clash, JSON.stringify(win));
  assert.throws(() => campaignRun(B(SINK.win, { goal: { stars: [{ win: true }, { protect: { group: 'ships' } }, { win: true }] } }), [none]), clash, '寫在星星');
  // 寫了是哪一段的，照那一段的判
  const at = (k, segment, x = {}) => ({ [k]: { group: 'ships', segment, ...x } }); assert.deepEqual([go(at('protect', 'one')), go(at('protect', 'two')), go(at('sink', 'one')), go(at('sink', 'two')), go(at('sink', 'two', { atLeast: 'all' }))], ['win', 'lose', 'lose', 'win', 'lose']);
  assert.equal(go({ all: [at('protect', 'one'), { not: at('protect', 'two') }] }), 'win'); assert.equal(go({ protect: { group: ['aa', 'cc'] } }), 'lose', '直接寫隊名的照舊');
});
test('合稱在兩段是完全不同的兩隊：點名哪一段就看哪一段，段裡的條件照那一段自己的', () => {
  const g = (id, sunk) => sunk ? wet(id, 'red', 3.9) : group(id, 'red', 'hull', [0, 0, 0]), B = (first, win) => campaign([part('one', { groups: [g('aa', first)], sets: { escorts: ['aa'] }, endWhen: { t: 10 } }), part('two', { groups: [g('cc', !first)], sets: { escorts: ['cc'] }, fresh: ['pilot'], endWhen: { any: [{ sink: { group: 'escorts' } }, { t: 20 }] } })], { win }), S = (segment, x = {}) => ({ sink: { group: 'escorts', segment, ...x } });
  const go = (first, win) => { const x = campaignRun(B(first, win), [none, none]); return [x.end.outcome, x.fights[1].sec < 15]; };
  assert.deepEqual([go(true, S('one')), go(true, S('two')), go(false, S('one')), go(false, S('two')), go(true, { all: [S('one'), S('two')] }), go(false, { any: [S('one'), S('two')] })], [['win', false], ['lose', false], ['lose', true], ['win', true], ['lose', false], ['win', true]]);
  assert.throws(() => go(true, { sink: { group: 'escorts', atLeast: 'all' } }), /escorts.*在 one 是 aa，在 two 是 cc/);
});
test('整條一起數的條件（不照隊拆）在兩段各點名一次：鍵一樣，也各看各段自己的合稱', () => {
  const area = { more: { world: { radiusKm: 40, bounds: {}, anchors: { gate: { at: [0, 0, 0], r: 900 } } } } }, D = segment => ({ 'deny-arrival': { group: 'foes', segment, area: 'gate' } }), B = win => campaign([part('one', { ...area, groups: [group('aa', 'red', 'hull', [0, 0, 0])], sets: { foes: ['aa'] }, endWhen: { t: 5 } }), part('two', { ...area, groups: [group('cc', 'red', 'hull', [9000, 0, 0])], sets: { foes: ['cc'] }, fresh: ['pilot'], endWhen: { t: 5 } })], { win }), go = win => campaignRun(B(win), [none, none]).end.outcome;
  assert.deepEqual([go(D('one')), go(D('two')), go({ all: [D('two'), { not: D('one') }] }), go({ all: [{ not: D('one') }, D('two')] })], ['lose', 'win', 'win', 'win']);
});
test('合稱只有一段寫、或各段寫得一樣（先後不同也算）：不用寫是哪一段', () => {
  const g = [group('aa', 'red', 'hull', [0, 0, 0]), wet('bb', 'red', 3.9)], go = (s1, s2) => campaignRun(campaign([part('one', { groups: g, sets: s1, endWhen: { t: 10 } }), part('two', { groups: [g[0], group('bb', 'red', 'hull', [900, 0, 0])], sets: s2, fresh: ['aa', 'bb', 'pilot'], endWhen: { t: 5 } })], { win: { all: [{ sink: { group: 'foes' } }, { not: { sink: { group: 'foes', atLeast: 2 } } }] } }), [none, none]).end.outcome;
  assert.deepEqual([go({ foes: ['aa', 'bb'] }, { foes: ['bb', 'aa'] }), go({ foes: ['aa', 'bb'] }, {}), go({}, { foes: ['aa', 'bb'] })], ['win', 'win', 'win']);
});
test('鏈沒有任務、每段各自的：段自己的條件看自己的合稱；步驟的 when 點名兩段不同的合稱也丟例外', () => {
  const own = { pilot: { goal: { breakthrough: { win: { sink: { group: 'foes' } }, stars: STARS } } } }, B = when => { const b = campaign([part('one', { groups: [wet('aa', 'red', 3.9)], sets: { foes: ['aa'] }, endWhen: { t: 10 }, ...own }), part('two', { groups: [wet('cc', 'red', 3.9)], sets: { foes: ['cc'] }, fresh: ['pilot'], endWhen: { t: 10 }, ...own })], null); b.chains[0].steps[1].when = when; return b; };
  assert.deepEqual(campaignRun(B({ sink: { group: 'foes', segment: 'one' } }), [none, none]).fights.map(f => f.r.outcome), ['win', 'win']); assert.throws(() => campaignRun(B({ sink: { group: 'foes' } }), [none]), /foes.*在 one 是 aa，在 two 是 cc/);
});

test('每段各自有任務的鏈：步驟的 when 點名別段才寫的合稱，這一段也有那一隊，照樣數得到', () => {
  const own = sink => ({ pilot: { goal: { breakthrough: { win: { sink: { group: sink } }, stars: STARS } } } }), B = campaign([part('one', { groups: [wet('aa', 'red', 3.9)], sets: { foes: ['aa', 'cc'] }, endWhen: { t: 10 }, ...own('aa') }), part('two', { groups: [wet('cc', 'red', 3.9)], fresh: ['pilot'], endWhen: { t: 10 }, ...own('cc') }), part('three', { fresh: ['bb', 'pilot'], ...own('bb') })], null); B.chains[0].steps[2].when = { sink: { group: 'foes', atLeast: 2 } };
  assert.deepEqual([campaignRun(B, [none, none]).next.seg], ['three']);
});
test('合稱裡有一隊和它同名：不會卡死，照樣判', () => {
  const g = { groups: [wet('aa', 'red', 3.9)], sets: { aa: ['aa'] }, endWhen: { t: 10 } }; assert.equal(campaignRun(campaign([part('one', g), part('two', { ...g, groups: [group('aa', 'red', 'hull', [0, 0, 0])], fresh: ['aa', 'pilot'] })], { win: { sink: { group: 'aa' } } }), [none, none]).end.outcome, 'win');
});

// ════ 三、加起來、帶過去 ════
test('受了致命傷還沒沉：中間段不等它，收場那一刻就算沉；下一段它已經沒了，不會再算一次', () => {
  const g = n => [wet('bb', 'red', 1.01, { at: [[0, 0, 0], [600, 0, 0]], count: 2 }), group('cc', 'red', 'hull', [2000, 0, 0])], carry = [{ from: 'one', group: 'bb', fields: ['zones', 'flood', 'heel', 'alive'] }];
  const kinds = { sink: { group: 'bb' }, destroy: { group: 'bb' }, cleared: { group: 'bb' }, doomed: { group: 'bb' }, tonnage: { group: 'bb' } }, B = campaign([part('one', { groups: g(), endWhen: { t: 5 } }), part('two', { groups: g().map(x => ({ ...x, more: {} })), carry, ifSkipped: { bb: {} }, fresh: ['cc', 'pilot'], endWhen: { t: 5 } })], { win: { all: [{ sink: { group: 'bb', atLeast: 'all' } }, { tonnage: { group: 'bb', atLeast: 4000 } }, { not: { tonnage: { group: 'bb', atLeast: 4001 } } }, { cleared: { group: 'bb', atLeast: 2 } }, { destroy: { group: 'bb', atLeast: 2 } }, { doomed: { group: 'bb', atLeast: 2 } }] } });
  const x = campaignRun(B, [none, none]); assert.ok(x.fights[0].sec < 6); assert.deepEqual(x.fights[0].r.units.filter(u => u.group === 'bb').map(u => u.life), ['dying', 'dying']); assert.deepEqual(x.fights[1].r.units.filter(u => u.group === 'bb').map(u => u.life), ['gone', 'gone']);
  for (const [k, a] of Object.entries(kinds)) { const key = K(k, a); assert.equal(x.fights[0].r.tally[key].have, k === 'tonnage' ? 4000 : 2, k); assert.equal(x.fights[1].r.tally[key].have, 0, `${k} 下一段不再算`); } assert.equal(x.end.outcome, 'win'); assert.ok(x.fights[1].sec >= 5, '前面就達成了，最後一段還是演到收場');
});
test('帶過來就已經壞掉的分區、停擺的甲板，下一段不再算一次；沒帶過來的照算', () => {
  const g = [group('cv', 'red', 'deck', [0, 0, 0]), group('bb', 'red', 'hull', [2000, 0, 0])], ev = [{ id: 'z', when: { t: 1 }, do: [{ zone: 'cv', set: { deck: 'destroyed', engine: 'destroyed' } }, { zone: 'bb', set: { 'turret-a': 'destroyed', 'turret-b': 'destroyed', engine: 'destroyed' } }] }], win = { all: [{ 'flightdeck-out': { group: 'cv' } }, { disabled: { group: 'bb', what: 'guns' } }, { cleared: { group: ['cv', 'bb'], atLeast: 'all' } }] };
  const b = c => part('two', { groups: g, ...(c ? { carry: ['cv', 'bb'].map(x => ({ from: 'one', group: x, fields: ['zones', 'alive'] })), ifSkipped: { cv: {}, bb: {} }, fresh: ['pilot'] } : { fresh: ['cv', 'bb', 'pilot'], events: ev }) }), go = c => { const B = campaign([part('one', { groups: g, events: ev }), b(c)], { win }), x = campaignRun(B, [none, none]); assert.equal(x.end.outcome, 'win'); return x.fights.map(f => [f.r.tally[K('flightdeck-out', { group: 'cv' })].have, f.r.tally[K('disabled', { group: 'bb', what: 'guns' })].have, f.r.tally[K('cleared', { group: 'cv' })].have]); };
  assert.deepEqual(go(true), [[1, 1, 1], [0, 0, 0]]); assert.deepEqual(go(false), [[1, 1, 1], [1, 1, 1]]);
});
test('彈、油、傷、三態、數量都帶過去；投過的彈跨段相加，不會把前面投的再算一次', () => {
  const carry = [{ from: 'one', group: 'pilot', fields: ['zones', 'ammo', 'fuel', 'fires'] }, { from: 'one', group: 'bb', fields: ['zones', 'flood', 'heel', 'fires', 'ammo', 'alive'] }, { from: 'one', group: 'trio', fields: ['alive'] }, { from: 'one', count: { group: 'trio', state: 'alive' }, as: 'n' }];
  const g = { groups: [group('bb', 'red', 'hull', [0, 0, 0]), group('trio', 'red', 'post', [[9000, 0, 0], [9200, 0, 0], [9400, 0, 0]], { count: 3 })], events: [{ id: 'z', when: { t: 1 }, do: [{ zone: 'bb', set: { 'turret-a': 'destroyed', 'aa-1': 'suppressed' } }, { blast: { at: 'trio', power: 999, radiusM: 60 } }] }] };
  const B = campaign([part('one', { ...g, endWhen: { t: 20 } }), part('two', { ...g, events: [], carry, ifSkipped: { pilot: {}, bb: {}, trio: {}, n: 3 }, fresh: [], endWhen: { t: 20 } })], { win: { all: [{ released: { store: 'egg', atLeast: 3 } }, { destroy: { group: 'trio', atMost: 1 } }] } });
  const drop = n => at({ 2: b => b.act('drop.main', n) }), x = campaignRun(B, [drop(2)]), mine = r => r.units.find(u => u.group === 'pilot'), bb = r => r.units.find(u => u.group === 'bb'), a = x.fights[0].r, s = setupOf(enter(x.run, B), B), b = core.createBattle(s, RULES), now = b.snapshot();
  assert.equal(mine(a).ammo.egg, 2); assert.deepEqual([now.units.get(1).zones['turret-a'].state, now.units.get(1).zones['aa-1'].state], ['destroyed', 'suppressed']); assert.equal(s.groups.find(q => q.id === 'trio').more.carried.filter(c => c.life === 'gone' || c.life === 'dying').length, 1); const key = K('released', { store: 'egg' });
  const y = campaignRun(B, [drop(1)], x.run); assert.equal(mine(y.fights[0].r).ammo.egg, 1); assert.equal(bb(y.fights[0].r).zones['turret-a'].state, 'destroyed'); assert.ok(mine(y.fights[0].r).fuel < mine(a).fuel); assert.deepEqual([a.tally[key].have, y.fights[0].r.tally[key].have, RT.chainState(y.run, B).counts[key].have], [2, 1, 3]); assert.equal(y.end.outcome, 'win');
  const few = campaignRun(B, [drop(2), drop(0)]); assert.equal(few.end.outcome, 'lose', '前面投 2 枚、後面沒投：還是 2，不是 4');
});
test('點名別段的、合稱在別段才有的、別段才有的隊：這一段開得起來，數到自己的那一份', () => {
  const B = campaign([part('one', { groups: [wet('bb', 'red', 3.9), group('aa', 'red', 'post', [9000, 0, 0])], endWhen: { t: 10 } }), part('two', { groups: [group('late', 'red', 'hull', [0, 0, 0]), wet('last', 'red', 3.9)], sets: { rest: ['late', 'last'] }, fresh: ['pilot'], endWhen: { t: 10 } })],
    { win: { all: [{ sink: { group: 'bb', segment: 'one' } }, { sink: { group: 'rest', atLeast: 1 } }, { not: { sink: { group: 'rest', atLeast: 'all' } } }, { 'flightdeck-out': { group: 'rest', atMost: 0 } }] }, stars: [{ win: true }, { win: { within: 15 } }, { win: { within: 25 } }] });
  const x = campaignRun(B, [none, none]), g1 = setupOf({ ...x.run, path: [{ ...x.run.path[0], result: null }] }, B).goal; assert.deepEqual([g1.mid, g1.ahead, g1.names], [true, 'segs', { sets: { rest: ['late', 'last'] }, size: { late: 1, last: 1 } }]);
  assert.deepEqual(Object.keys(x.fights[0].r.tally), [K('sink', { group: 'bb' })]); assert.deepEqual(x.end.stars.map(s => s.ok), [true, false, true], '幾秒內贏：前面用掉的一起算'); assert.equal(x.end.outcome, 'win'); assert.equal(x.fights[1].r.chain, 'stop');
});
test('整條鏈的任務，最後一段的任務條與條件事件連前面做到的一起算', () => {
  const g = { groups: [wet('bb', 'red', 3.9, { at: [[0, 0, 0], [900, 0, 0]], count: 2 })], endWhen: { t: 10 } }, B = campaign([part('one', g), part('two', { groups: [wet('dd', 'red', 3.9)], fresh: ['pilot'], endWhen: { t: 12 } })], { win: { sink: { group: ['bb', 'dd'], atLeast: 3 } } }), x = campaignRun(B, [none, none]), got = of(x.fights[1].ev, 'condition').filter(e => e.data.id === 'win').map(e => e.data);
  assert.deepEqual(got, [{ id: 'win', have: 3, need: 3, ok: true }]); assert.equal(x.end.outcome, 'win'); assert.equal(of(x.fights[0].ev, 'condition').length, 0, '中間段沒有輸贏，不報贏的條件');
});
test('要守的部分達成：「看結算」出來以後才走照給，出來以前就走不給；問別人的那顆星也一樣', () => {
  const g = { groups: [group('bb', 'red', 'hull', [0, 0, 0]), wet('dd', 'red', 3.9), group('pair', 'blue', 'hull', [[3000, 0, 3000], [3400, 0, 3000]], { count: 2 })] }, keep = { protect: { group: 'pair' } }, B = win => campaign([part('one', { ...g, endWhen: { t: 5 } }), part('two', { ...g, carry: [], fresh: ['bb', 'dd', 'pair', 'pilot'], endWhen: { t: 60 }, events: [ASK(8)] })], { win, partial: [{ when: keep, stars: 1, text: 'p' }], stars: [{ win: true }, keep, { undetected: { until: 'end' } }] });
  const go = (win, sec) => { const x = campaignRun(B(win), [none, at({ [sec]: press('tmp.result'), [sec + 1]: b => b.result() ?? b.act('tmp.result') })]).end; return [x.outcome, ...x.stars.slice(0, 2).map(s => s.ok)]; }, hard = { sink: { group: 'bb', atLeast: 1 } }, easy = { sink: { group: 'dd' } };
  assert.deepEqual([go(hard, 9), go(hard, 4)], [['partial', false, false], ['lose', false, false]]); assert.deepEqual([go(easy, 9), go(easy, 7)], [['win', true, true], ['win', true, false]]);
});
test('每一段各自有任務：贏了往下、沒做到就停；只看現在這一段', () => {
  const own = goal => ({ pilot: { goal: { breakthrough: { stars: STARS, ...goal } } } }), B = w => campaign([part('one', { groups: [wet('bb', 'red', w ? 3.9 : 0)], endWhen: { t: 10 }, ...own(SINK) }), part('two', { groups: [group('bb', 'red', 'hull', [0, 0, 0])], fresh: ['bb', 'pilot'], ...own(SINK) })], null);
  const a = campaignRun(B(true), [none, none]); assert.deepEqual(a.fights.map(f => [f.r.outcome, f.r.chain]), [['win', 'next'], ['lose', 'stop']]); assert.equal(a.end.outcome, 'lose'); const b = campaignRun(B(false), [none]); assert.deepEqual([b.fights[0].r.outcome, b.fights[0].r.chain, b.end.outcome], ['lose', 'stop', 'lose']);
});
test('只有一段的：任務一格都不多；次要戰果照數', () => {
  const B = campaign([part('one', { groups: [wet('bb', 'red', 3.9)], endWhen: { t: 10 } })], SINK), s = setupOf(enter(start(B), B), B); assert.deepEqual(Object.keys(s.goal).filter(k => ['mid', 'whole', 'ahead', 'names', 'base', 'cap', 'keep', 'runs', 'watch'].includes(k)), []);
  const x = campaignRun(B, [none]); assert.deepEqual(x.fights[0].r.tally, { [K('sink', { group: 'bb' })]: { have: 1, of: 1 } }); assert.deepEqual([x.end.outcome, x.fights[0].r.chain], ['win', 'stop']);
});

// ════ 四、存、讀、重播 ════
/** 熱鬧的兩段：有彈、有傷、有離開、有看結算 */
const BUSY = () => campaign([part('one', { groups: [wet('bb', 'red', 1.01, { at: [[0, 0, 7000], [600, 0, 7000]], count: 2 }), group('wing', 'blue', 'jet', [-800, 500, 9000], { count: 2, speed: 160, more: { loadout: 'fish' }, order: { to: 'wing', do: 'attack', target: 'bb', releaseM: 2000 } })], endWhen: { t: 60 }, events: [ASK(16)] }),
  part('two', { groups: [group('bb', 'red', 'hull', [[0, 0, 7000], [600, 0, 7000]], { count: 2 }), group('wing', 'blue', 'jet', [-800, 500, 9000], { count: 2, speed: 160, order: { to: 'wing', do: 'attack', target: 'bb', releaseM: 2000 } })], carry: ['bb', 'wing', 'pilot'].map(g => ({ from: 'one', group: g, fields: ['zones', 'ammo', 'fuel', 'alive'].concat(g === 'bb' ? ['flood', 'heel'] : []) })), ifSkipped: { bb: {}, wing: {}, pilot: {} }, fresh: [], endWhen: { t: 25 } })],
  { win: { all: [{ sink: { group: 'bb', atLeast: 1 } }, { protect: { group: 'wing' } }] }, partial: [{ when: { hit: { group: 'bb', atLeast: 1 } }, stars: 1, text: 'p' }], stars: [{ win: true }, { released: { atLeast: 2 } }, { undetected: { until: 'end' } }] });
const hands = at({ 1: b => b.act('fire.main'), 3: b => b.act('drop.main', 1), 9: b => b.act('tmp.return'), 20: b => b.act('tmp.result') });
test('任何時刻存都能還原：第一段每半秒、第二段每半秒存一次，接著打，每一步的雜湊與結果都一樣', () => {
  const B = BUSY(); let run = enter(start(B), B);
  for (const seg of ['one', 'two']) {
    const s = setupOf(run, B), b = core.createBattle(s, RULES), saves = [], hash = []; sit(b); while (!b.result()) { hands(b, b.clock.step); if (b.clock.step % 30 === 15) saves.push(b.save()); b.step(1); hash[b.clock.step] = b.hash(); } assert.ok(saves.length >= 18, String(saves.length));
    for (const [i, save] of saves.entries()) { const c = core.restoreBattle(structuredClone(save), RULES); assert.notEqual(typeof c, 'string', String(c)); for (let n = 0; !c.result() && (n < 90 || i % 10 === 0); n++) { hands(c, c.clock.step); c.step(1); assert.equal(c.hash(), hash[c.clock.step], `${seg} 第 ${i} 份存檔`); } if (c.result()) assert.deepEqual(c.result(), b.result()); }
    run = { ...run, path: [...run.path.slice(0, -1), { ...run.path.at(-1), result: b.result() }] }; if (seg === 'one') run = enter(run, B);
  }
  assert.equal(RT.nextStep(run, B).kind, 'end'); assert.deepEqual(RT.settleChain(JSON.parse(JSON.stringify(run)), B), RT.settleChain(run, B), '整場紀錄存了再讀，結算一樣');
});
test('同一份開場、同一份輸入重播兩段：雜湊與結果相同；結果過得了 JSON', () => {
  const B = BUSY(); let run = enter(start(B), B);
  for (let i = 0; i < 2; i++) {
    const s = setupOf(run, B), b = core.createBattle(s, RULES); sit(b); while (!b.result()) { hands(b, b.clock.step); b.step(1); } const c = core.createBattle(JSON.parse(JSON.stringify(s, (_k, v) => v === Infinity ? 1e99 : v)), RULES); assert.equal(replay(c, b.log(), { hashes: b.hashes(), hashNow: () => c.hash() }), null); assert.deepEqual(c.result(), b.result()); assert.deepEqual(JSON.parse(JSON.stringify(b.result())), b.result());
    run = { ...run, path: [...run.path.slice(0, -1), { ...run.path.at(-1), result: b.result() }] }; if (!i) run = enter(run, B);
  }
});
test('重來第一段：後面的結果都清掉，重打一次和第一次一樣', () => {
  const B = BUSY(), x = campaignRun(B, [hands, hands]), again = RT.redo(x.run, 'one'); assert.deepEqual([again.path.length, again.path[0].restarts, again.path[0].result], [1, 1, null]); const y = battle(again, B, hands); assert.deepEqual(y.r, x.fights[0].r); assert.equal(RT.chainState(y.run, B).restarts.one, 1);
});

// ════ 停手以後等落地（#125 審核留的） ════
/** 一架敵機對自己的船放魚雷、同時一直開機砲；`x` 給那一隊多寫的，`seg` 給那一段多寫的 */
const FISH = { speed: 160, more: { loadout: 'fish' }, order: { to: 'raid', do: 'attack', target: 'ours', releaseM: 2500 } }, OURS = group('ours', 'blue', 'hull', [0, 0, 0]), GUARD_ALL = { protect: { group: 'ours' } };
const wait = (x = {}, seg = {}, win = GUARD_ALL) => { const B = campaign([part('one', { endWhen: { t: 12 }, ...seg, groups: [OURS, group('raid', 'red', 'jet', [0, 500, 3000], { ...FISH, ...x }), ...(seg.groups ?? [])] }), part('two', { fresh: ['bb', 'pilot'] })], { win }); return battle(enter(start(B), B), B); };
/** 無雙那一格，場長上限 `sec` 秒 */
const cap = (sec, usedSec = 0) => ({ failAfterSec: sec, usedSec, refillSec: {}, respawnSec: 3, comboSec: 10, showCombo: true });
test('等落地的時候全場停火：不射新的，也不等新的，最後一枚魚雷落地就收', () => {
  const free = wait({}, { endWhen: { t: 60 } }), x = wait(), late = e => e.step > 12 * 60; assert.ok(of(free.ev, 'fire').some(late), '沒收場的話，後面還會一直射'); assert.equal(of(x.ev, 'fire').filter(late).length, 0);
  const last = Math.max(...of(x.ev, 'hit').filter(e => e.weapon === 'fish').map(e => e.step)); assert.ok(last > 60 * 60, `魚雷第 ${last} 步才到`); assert.ok(x.r.step - last <= 6, `最後一枚 ${last}，收場 ${x.r.step}`); assert.ok(Math.abs(x.r.waited - (x.r.step - 12 * 60)) <= 6, `等了 ${x.r.waited} 步`);
});
test('等落地只等敵人射的、只等重武器：自己人的魚雷不等，機砲不等', () => {
  const ally = wait({}, { groups: [group('bb', 'red', 'hull', [0, 0, 9000])] }), own = battle(...(B => [enter(start(B), B), B])(campaign([part('one', { groups: [OURS, group('bb', 'red', 'hull', [0, 0, 7000]), group('wing', 'blue', 'jet', [-800, 500, 9000], { ...FISH, order: { to: 'wing', do: 'attack', target: 'bb', releaseM: 2500 } })], endWhen: { t: 12 } }), part('two', { fresh: ['bb', 'pilot'] })], { win: GUARD_ALL })));
  assert.ok(ally.sec > 60); assert.ok(of(own.ev, 'fire').some(e => e.weapon === 'fish'), '自己人射了'); assert.ok(own.sec < 12.3, `自己人的不等：${own.sec}`);
  const gun = wait({ more: {} }); assert.ok(of(gun.ev, 'fire').some(e => e.weapon === 'gun' && e.step > 11.5 * 60), '收場前半秒還在射'); assert.ok(gun.sec < 12.3, `機砲不等：${gun.sec}`);
});
test('等落地的時候才叫進來的不進場，打不到要保住的；帶到下一段是還沒進場', () => {
  const post = group('ours2', 'blue', 'hull', [0, 0, 400]), x = wait({}, { groups: [post, group('late', 'red', 'jet', [0, 500, 1500], { speed: 160, enter: 'late', order: { to: 'late', do: 'attack', target: 'ours' } })], events: [{ id: 'in', when: { t: 20 }, do: { spawn: 'late' } }] });
  assert.ok(x.sec > 60); const u = x.r.units.find(q => q.group === 'late'); assert.equal(u.left, 'not-entered'); assert.equal(of(x.ev, 'spawn').length, 0); assert.equal(x.r.counts.late.entered, 0);
});
test('等落地的時間不算進無雙的場長上限：這一段正常接下一段，剩幾秒停住不走，前面用掉的也扣掉', () => {
  const x = wait({}, { more: { rampage: cap(20) } }); assert.ok(x.sec > 60); assert.deepEqual([x.r.ended, x.r.chain], ['over', 'next']); assert.ok(Math.abs(x.b.snapshot().rampage.timeLeftSec - 8) < 0.2, `${x.b.snapshot().rampage.timeLeftSec}`);
  assert.ok(Math.abs(RT.playedSec(x.run) - 12.1) < 0.1, `${RT.playedSec(x.run)}`); const y = wait({}, { more: { rampage: cap(10) } }); assert.deepEqual([y.r.ended, y.r.chain, y.r.waited], ['timeout', 'stop', 0], '收場以前就到了的照樣是時間到'); assert.ok(y.sec < 10.3);
  const no = wait({ order: undefined, more: { loadout: 'none' }, at: [0, 500, 20000] }); assert.equal(no.r.waited, 0, '沒有要等的是 0');
  assert.equal(RT.playedSec({ ...x.run, path: x.run.path.map(s => ({ ...s, result: { ...s.result, waited: undefined } })) }), x.r.step / 60, '舊的結果沒有這一格：當成沒有等');
});
test('提早按離開的照算進上限：先走不會比留下來划算；到了收場才開始不算', () => {
  const B = campaign([part('one', { groups: [group('bb', 'red', 'hull', [0, 0, 8000])], endWhen: { t: 30 }, more: { rampage: cap(10) } }), part('two', { fresh: ['bb', 'pilot'] })], SINK), x = battle(enter(start(B), B), B, at({ 3: press('tmp.return') }));
  assert.deepEqual([x.r.ended, x.r.chain, x.r.waited], ['timeout', 'stop', 0]); assert.ok(Math.abs(x.sec - 10) < 0.3);
});
test('等落地的途中存檔、還原：一樣停火，收在同一步，雜湊與結果相同', () => {
  const B = campaign([part('one', { groups: [OURS, group('raid', 'red', 'jet', [0, 500, 3000], FISH)], endWhen: { t: 12 }, more: { rampage: cap(20) } }), part('two', { fresh: ['bb', 'pilot'] })], { win: GUARD_ALL }), set = setupOf(enter(start(B), B), B), b = core.createBattle(set, RULES); sit(b); b.step(40 * 60); assert.equal(b.snapshot().closing.why, 'over');
  const c = core.restoreBattle(structuredClone(b.save()), RULES); assert.notEqual(typeof c, 'string', String(c)); while (!b.result()) { b.step(1); c.step(1); } assert.equal(c.hash(), b.hash()); assert.deepEqual(c.result(), b.result()); assert.ok(b.result().waited > 40 * 60);
});
test('合稱互相包含：開場就丟例外，說出是哪幾個；自己和隊同名的照樣可以', () => {
  const go = sets => core.createBattle(setup({ groups: [group('aa', 'red', 'post', [0, 0, 0]), group('bb', 'red', 'post', [900, 0, 0])], sets }), RULES);
  assert.throws(() => go({ aa: ['aa', 'bb'], bb: ['aa', 'bb'] }), /合稱互相包含：aa → bb → aa/); assert.throws(() => go({ x: ['aa', 'y'], y: ['z'], z: ['x'] }), /x → y → z → x/); assert.doesNotThrow(() => go({ aa: ['aa', 'bb'], x: ['aa', 'bb'] }));
});
test('最後一段也一樣：等落地不算進上限，按「看結算」的和到時間的都贏；中間段等的時候，寫死的收場不會把整條鏈停掉', () => {
  const role = { start: { at: [0, 900, 3000], hdg: 0, speed: 160 } }, end = x => campaign([part('one', { endWhen: { t: 1 } }), part('two', { groups: [group('bb', 'red', 'post', [0, 0, -987])], pilot: role, fresh: ['bb', 'pilot'], more: { rampage: cap(20) }, ...x })], { win: { destroy: { group: 'bb', segment: 'two' } } });
  const go = (x, plan) => { const B = end(x), one = battle(enter(start(B), B), B), two2 = battle(enter(one.run, B), B, (b, n) => plan[n]?.(b)); return [RT.settleChain(two2.run, B).outcome, two2.r.ended, two2.r.waited > 700]; }, bomb = { 894: b => assert.equal(b.act('drop.main', 4), '') };
  assert.deepEqual(go({ endWhen: { t: 15 } }, bomb), ['win', 'over', true]); assert.deepEqual(go({ endWhen: { t: 300 }, events: [ASK(12)] }, { ...bomb, 900: press('tmp.result') }), ['win', 'over', true]);
  const x = wait({}, { events: [{ id: 'lost', when: { t: 20 }, do: { end: 'lose' } }] }); assert.deepEqual([x.r.ended, x.r.chain], ['over', 'next']); assert.ok(x.sec > 60);
});
test('下一段給選的角色：電腦開的前一段沒了就不列；玩家的沒了、飛走的、這一段是新的都還列', () => {
  const ace = { side: 'blue', seat: 'air', preset: 'fighter', unit: 'jet', start: { at: [0, 900, 9000], hdg: 0, speed: 160 }, onPlayerLost: { do: 'end' } }, gun = { ...ace, shareWith: 'ace' }, both = ['pilot', 'ace', 'gun'], take = (group, x = {}) => ({ from: 'one', group, fields: ['alive', 'ammo'], ...x });
  const B = (carry, x = {}) => { const b = campaign([part('one', { roles: { ace, gun } }), part('two', { roles: { ace, gun }, carry, ifSkipped: { ace: {}, pilot: {} }, ...x })], { win: { destroy: { group: 'bb', atLeast: 1 } } }); for (const s of b.chains[0].steps) s.roles = both; return b; };
  const none = B([]), won = battle(enter(start(none), none), none), was = won.r.units.find(u => u.group === 'pilot');
  const after = (role, pilot, wing) => ({ ...won.run, path: [{ ...won.run.path[0], role, result: { ...won.r, chain: 'next', units: [...won.r.units.filter(u => u.group !== 'pilot'), { ...was, ...pilot }, { ...was, group: 'ace', ...wing }] } }] }), next = (b, ...a) => { const n = RT.nextStep(after(...a), b); assert.equal(n.kind, 'seg'); return n.roles; };
  const gone = { life: 'gone' }, all = B([take('pilot'), take('ace')]);
  assert.deepEqual(next(all, 'pilot', {}, {}), both); assert.deepEqual(next(all, 'pilot', {}, gone), ['pilot'], '共用同一架的也不列'); assert.deepEqual(next(all, 'pilot', {}, { life: 'dying' }), ['pilot']);
  assert.deepEqual(next(all, 'pilot', gone, {}), both, '玩家的換一架新的'); assert.deepEqual(next(all, 'gun', {}, gone), both, '玩家坐的就是共用的那一架'); assert.deepEqual(next(all, 'pilot', {}, { left: 'withdrawn' }), both, '飛走的人和飛機都還在');
  assert.deepEqual(next(B([take('pilot')], { fresh: ['ace'] }), 'pilot', {}, gone), both, '這一段是新的一架'); assert.deepEqual(next(B([take('ace', { fields: ['ammo'] })]), 'pilot', {}, gone), both, '沒有帶生死');
  assert.deepEqual(next(B([take('ace', { from: 'other' })]), 'pilot', {}, gone), both, '帶的那一段沒走過');
  const alone = structuredClone(all); alone.chains[0].steps[1].roles = ['ace']; assert.deepEqual(next(alone, 'pilot', {}, gone), ['ace'], '一個都不剩就照原本的，不給空的');
});
