// 單位名冊、陣營、座位、命令（規定 11、18、19、20）；玩家沒了的幾種寫法。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, finish, of, unit, named, hands, BUSY } from './lab.js';
import { SIT, SPECS, group, setup, parts, eyes, flatSea } from './fakes.js';
import { KINDS, LATER } from '../commands.js';
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]), alone = { player: null, roles: [], endWhen: { t: 1500 } };
const goal = (win, x = {}) => ({ win, stars: [{ win: true }, { win: true }, { win: true }], hold: false, ...x });

// ── 只靠命令
const land = { create: a => ({ ...flatSea(-2).create(a), ground: () => 'sand' }) };
const TASKS = {
  jet: [{ groups: [group('us', 'blue', 'jet', [0, 500, 6000], { count: 4, speed: 150, more: { loadout: 'fish' }, order: { to: 'us', do: 'attack', target: 'foe' } }), group('foe', 'red', 'hull', [0, 0, 0])] }],
  hull: [{ groups: [group('us', 'blue', 'hull', [0, 0, 8000], { count: 2, order: { to: 'us', do: 'attack', target: 'foe' } }), group('foe', 'red', 'post', [0, 0, 0])] }],
  post: [{ groups: [group('us', 'blue', 'post', [0, 0, 1500], { count: 2, order: { to: 'us', do: 'attack', target: 'foe' } }), group('foe', 'red', 'jet', [0, 200, 1200], { speed: 100, more: { ammo: { gun: 0 } } })] }],
  track: [{ groups: [group('us', 'blue', 'track', [0, 2, 2500], { count: 3, order: { to: 'us', do: 'attack', target: 'foe' } }), group('foe', 'red', 'post', [0, 2, 0])] }, land],
  team: [{ groups: [group('us', 'blue', 'team', [0, 2, 300], { order: { to: 'us', do: 'goto', at: 'goal' } }), group('foe', 'red', 'post', [9000, 2, 9000])], world: { radiusKm: 40, bounds: {}, anchors: { goal: { at: [0, 0, 0], r: 30 } } } }, land, { reach: { group: 'us', area: 'goal' } }],
};
const flip = x => { const s = { blue: 'red', red: 'blue' }; return { ...x, groups: x.groups.map(g => ({ ...g, side: s[g.side] })) }; };
for (const [u, [x, world, win = { cleared: { group: 'foe', atLeast: 1 } }]] of Object.entries(TASKS)) for (const swap of [false, true]) test(`只給命令、沒有玩家：${u} 完成任務${swap ? '（敵我對調）' : ''}`, () => {
  const b = open({ ...alone, ...(swap ? flip(x) : x), goal: goal(win) }, world ? { world } : {}), { r } = finish(b); assert.equal(r.outcome, 'win', JSON.stringify(named(b, 'us').map(v => [v.pos, v.life]))); assert.equal(r.ended, 'won');
});
test('行為模組收到的只有情報：沒有名冊、沒有哪一方是玩家', () => {
  const seen = new Set(), P = parts(), plane = P.behaviors['fixed-wing']; const spy = { ...plane, think(s, q, intel, w, k, rng, step) { for (const o of [q, ...intel]) for (const key in o) seen.add(key); assert.ok(Array.isArray(intel)); return plane.think(s, q, intel, w, k, rng, step); } };
  const b = open(BUSY(), { behaviors: { ...P.behaviors, 'fixed-wing': spy } }); run(b, 10); for (const k of ['uid', 'unit', 'units', 'player', 'side', 'isPlayer', 'members']) assert.ok(!seen.has(k), k); assert.ok(seen.has('errM'));
});

// ── 每一種命令
const arrived = ev => of(ev, 'order-state').some(e => e.who === 1 && e.data.state === 'done' && e.data.why === 'arrived');
const ORDERS = {
  goto: [{ at: [0, 500, 0] }, (_b, _u, ev) => arrived(ev)], 'follow-route': [{ route: [[0, 3000], [3000, 3000]] }, (_b, u, ev) => arrived(ev) && u.pos[0] > 1000], follow: [{ target: 'lead' }, (b, u) => flat(u.pos, named(b, 'lead')[0].pos) < 1500], patrol: [{ area: { at: [0, 0, 4000], r: 1500 } }, (_b, u) => flat(u.pos, [0, 0, 4000]) < 4000],
  escort: [{ target: 'lead', maxM: 2000 }, (b, u) => flat(u.pos, named(b, 'lead')[0].pos) < 2000], attack: [{ target: 'foe' }, (_b, _u, ev) => of(ev, 'fire').some(e => e.who === 1)], 'attack-area': [{ at: [0, 0, 4500], rounds: 3 }, (_b, _u, ev) => of(ev, 'fire').some(e => e.who === 1)], intercept: [{ target: 'foe' }, (_b, _u, ev) => of(ev, 'fire').some(e => e.who === 1)],
  'set-depth': [{ depthM: 60 }, (_b, u) => u.pos[1] < 100], convoy: [{ route: [[0, 3000]], zigzag: { rad: 0.35, periodSec: 10 } }, (_b, u) => flat(u.pos, [0, 0, 6000]) > 1500], retreat: [{ from: 'foe' }, (_b, u) => u.pos[2] > 7000], withdraw: [{}, (_b, u) => u.left === 'withdrawn' || flat(u.pos, [0, 0, 0]) > 7000], hold: [{ at: [0, 500, 6000], radiusM: 500 }, (_b, u) => flat(u.pos, [0, 0, 6000]) < 1500],
};
const stage = (x = {}) => ({ ...alone, groups: [group('us', 'blue', 'jet', [0, 500, 6000], { speed: 150 }), group('lead', 'blue', 'jet', [500, 500, 6000], { speed: 150, order: { to: 'lead', do: 'goto', at: [30000, 500, 6000] } }), group('foe', 'red', 'post', [0, 0, 4000], { more: { ammo: {} } }), group('foe2', 'red', 'post', [4000, 0, 4000], { more: { ammo: {} } })], ...x });
for (const [k, [c, ok]] of Object.entries(ORDERS)) test('命令 ' + k, () => { const b = open(stage()); assert.equal(b.command({ to: 'us', do: k, ...c }), ''); const ev = run(b, 40); assert.ok(ok(b, named(b, 'us')[0], ev), JSON.stringify(named(b, 'us')[0].pos)); assert.ok(of(ev, 'order-state').length > 0); });
test('命令清單沒有漏：每一種都有測試，還不會做的也有答案', () => {
  assert.deepEqual([...Object.keys(ORDERS), 'launch', 'unload'].sort(), Object.keys(KINDS).sort()); const b = open(stage());
  assert.deepEqual([{ do: 'ram' }, { do: 'dance' }, { do: 'goto' }, { do: 'attack', target: 'nobody' }, { do: 'hold', to: 'nobody' }, { do: 'attack-area' }].map(c => b.command({ to: 'us', ...c })), ['order-not-ready', 'order-unknown', 'order-bad-param', 'order-no-target', 'order-no-group', 'order-bad-param']); assert.equal(LATER.length, 3);
  assert.equal(b.command({ to: 'us', do: 'launch', group: 'foe' }), ''); const s = of(run(b, 1), 'order-state'); assert.deepEqual(s.at(-1).data, { state: 'failed', why: 'no-hold' });
});
test('做完回到預設命令；都沒有就只自衛，不會自己跑去打', () => {
  const b = open(stage({ groups: [group('us', 'blue', 'hull', [0, 0, 6000], { standing: { to: 'us', do: 'hold', at: [0, 0, 6000] } }), group('idle', 'blue', 'jet', [9000, 500, 9000], { speed: 100 }), group('foe', 'red', 'post', [0, 0, 4000], { more: { ammo: {} } })] }));
  b.command({ to: 'us', do: 'goto', at: [0, 0, 5950] }); const ev = run(b, 60); assert.ok(of(ev, 'order-state').some(e => e.data.state === 'done')); assert.ok(flat(named(b, 'us')[0].pos, [0, 0, 6000]) < 400); assert.ok(!of(ev, 'fire').some(e => e.who === 2));
});
for (const [k, ok] of [['next', '換同一類的下一隊'], ['nearest', '換最近的敵人'], ['standing', '回預設'], ['leave', '離場']]) test(`目標沒了 ${k}：${ok}`, () => {
  const b = open(stage()); b.command({ to: 'us', do: 'attack', target: 'foe', ifTargetGone: k }); const ev = run(b, 150), hit = id => ev.some(e => e.kind === 'hit' && e.target === id && e.by === 1); assert.ok(hit(3)); const u = named(b, 'us')[0];
  if (k === 'next' || k === 'nearest') assert.ok(hit(4)); else { assert.ok(!hit(4)); if (k === 'leave') assert.ok(u.left === 'withdrawn' || flat(u.pos, [0, 0, 0]) > 9000); }
});
test('命令的每一個選填欄位，存了還原後都還在', () => { const c = { to: 'us', do: 'attack', target: 'foe', part: 'gun', side: 'port', arriveAt: 99, speedFrac: 0.8, alt: 700, releaseM: 1200, releaseAltM: 60, ifTargetGone: 'next', with: ['lead'], creep: 3 }; const b = open(stage()); b.command(c); b.step(30); const s = b.save(), r = b.core.restoreBattle(s, b.rules); assert.deepEqual(r.log().entries.find(e => e.kind === 'command').c, c); run(b, 20); run(r, 20); assert.equal(r.hash(), b.hash()); });
test('趕不上約好的時間，說一聲', () => { const b = open(stage()); b.command({ to: 'us', do: 'goto', at: [0, 500, -20000], arriveAt: 20 }); assert.ok(of(run(b, 3), 'order-state').some(e => e.data.state === 'late')); });

// ── 陣營
const three = { ...alone, groups: ['blue', 'red', 'green'].map((s, i) => group(s, s, 'jet', [i * 1500 - 1500, 500, i % 2 * 1500], { count: 2, speed: 150, order: { to: s, do: 'intercept', target: 'any' } })), endWhen: { t: 120 } };
test('三方：紅打藍也打綠，藍綠是中立，彼此不打', () => { const b = open(three), ev = run(b, 60), side = Object.fromEntries([...b.snapshot().units.values()].map(u => [u.id, u.side])), pairs = new Set(of(ev, 'fire').filter(e => e.target).map(e => side[e.who] + '>' + side[e.target])); assert.ok([...pairs].some(p => p.startsWith('red>'))); assert.ok(!pairs.has('blue>green') && !pairs.has('green>blue')); });
test('三方跑得完；誰是玩家換一邊，也跑得完', () => { assert.ok(finish(open(three)).r); const x = setup(); for (const side of ['blue', 'red', 'green']) { const b = open({ ...three, player: x.player, roles: [{ ...x.roles[0], side, start: { at: [0, 900, 9000], hdg: 0, speed: 160 } }] }); assert.equal(b.sit({ ...SIT, unit: 7 }), ''); assert.ok(finish(b, 200).r); } });
for (const [f, hurt, told] of [['off', false, 0], ['warn', true, 1], ['on', true, 1]]) test(`誤擊 ${f}`, () => { const b = open({ groups: [group('own', 'blue', 'post', [0, 0, 5000]), group('bb', 'red', 'hull', [0, 0, -7000])], role: { start: { at: [0, 60, 5800], hdg: 0, speed: 30 } }, rules: { friendlyFire: f, friendlyId: 'always' } }); b.sit({ ...SIT, unit: 3 }); b.step(1); b.act('target.pick', { unit: 1 }); b.act('fire.main'); const ev = run(b, 3); assert.ok(of(ev, 'hit').some(e => e.target === 1)); assert.equal(unit(b, 1).zones.gun.hp < 1, hurt); assert.equal(of(ev, 'friendly-hit').length > 0, !!told); });

// ── 座位
test('同一場坐進、離開 20 次：位置與速度連續，存檔不變大，電腦接著飛', () => {
  const b = open({ groups: [group('bb', 'red', 'hull', [0, 0, -30000])], env: { sea: 0, visibilityKm: 5 } }); b.step(60); const size = b.save().bytes.length; let p = unit(b, 2), far = 0, jump = 0;
  for (let i = 0; i < 20; i++) for (const go of [() => b.sit(SIT), () => b.leave()]) { go(); for (let k = 0; k < 45; k++) { b.step(1); const u = unit(b, 2), v = Math.hypot(...u.vel); far = Math.max(far, Math.hypot(...u.pos.map((x, j) => x - p.pos[j])) - v / 60); jump = Math.max(jump, Math.abs(v - Math.hypot(...p.vel))); p = u; } }
  assert.ok(far < 1, `位置跳了 ${far}`); assert.ok(jump < 0.51, `速度跳了 ${jump}`); assert.ok(b.save().bytes.length < size * 1.5 + 6000, `${size} → ${b.save().bytes.length}`); assert.equal(of(b.drain(), 'seat-in').length, 20);
});
test('坐不了的，講得出為什麼', () => { const b = open(BUSY()); const at = (unit, seat = 'air') => b.sit({ ...SIT, unit, seat }); assert.deepEqual([at(99), at(1), at(4), at(6, 'ship'), at(6), at(10)], ['gone', 'not-ours', 'not-ours', 'no-seat', '', '']); assert.equal(b.act('fire.main'), 'none', '還沒坐進去'); });
test('同一場換一架坐：原來那一架交給電腦', () => { const b = open(BUSY()); b.sit({ ...SIT, unit: 10 }); b.step(10); b.sit({ ...SIT, unit: 6 }); b.step(10); assert.equal(b.snapshot().player.unit, 6); assert.deepEqual(b.drain().filter(e => e.kind.startsWith('seat')).map(e => [e.kind, e.who]), [['seat-in', 10], ['seat-out', 10], ['seat-in', 6]]); });
test('離開以後沿用這一隊的命令', () => { const b = open({ groups: [group('bb', 'red', 'hull', [0, 0, -30000])], env: { sea: 0, visibilityKm: 5 }, role: { order: { to: 'pilot', do: 'goto', at: [9000, 600, 6000] } } }); b.sit(SIT); b.step(60); b.leave(); run(b, 50); assert.ok(flat(unit(b, 2).pos, [9000, 0, 6000]) < 2500, String(unit(b, 2).pos)); });
test('沒有座位的單位只能下命令', () => { const b = open(stage()); assert.equal(b.sit({ ...SIT, unit: 3 }), 'not-ours'); const c = open({ groups: [group('gun', 'blue', 'post', [0, 0, 5000]), group('bb', 'red', 'hull', [0, 0, 0])] }); assert.equal(c.sit({ ...SIT, unit: 1 }), 'no-seat'); });

// ── 玩家沒了
const doomed = (onPlayerLost, x = {}) => open({ groups: [group('foe', 'red', 'post', [0, 0, 0]), group('mate', 'blue', 'jet', [0, 600, 9000], { count: 3, speed: 160, order: { to: 'mate', do: 'attack', target: 'foe' } })], role: { onPlayerLost, start: { at: [0, 600, 3000], hdg: 0, speed: 160 } }, goal: goal({ cleared: { group: 'foe', atLeast: 1 } }), endWhen: { t: 300 }, events: [{ id: 'boom', when: { t: 5 }, do: { blast: { at: 'pilot', power: 500, radiusM: 60, chargeKg: 50 } } }], ...x });
const crash = (b, sec) => { b.sit({ ...SIT, unit: 5 }); return finish(b, sec ?? 400); };
test('玩家沒了 end：輸，演 3 秒才發 end', () => { const { ev, r } = crash(doomed({ do: 'end' })), l = of(ev, 'player-lost')[0], e = of(ev, 'end')[0]; assert.deepEqual([r.ended, r.outcome, l.data.next, e.step - l.step], ['lost', 'lose', 'end', 180]); });
test('玩家沒了 ai-takeover：電腦打完，後來達標算贏；最低貢獻沒做到，最多一顆星', () => {
  const a = crash(doomed({ do: 'ai-takeover' })); assert.deepEqual([a.r.outcome, a.r.stars.length], ['win', 3]); assert.equal(a.r.stars.filter(s => s.ok).length, 3);
  const b = crash(doomed({ do: 'ai-takeover', needs: { hit: { by: 'player', atLeast: 1 } } })); assert.equal(b.r.outcome, 'win'); assert.equal(b.r.stars.filter(s => s.ok).length, 1);
});
test('玩家沒了 watch：看著打完，不算最低貢獻', () => { const { r, ev } = crash(doomed({ do: 'watch' })); assert.equal(of(ev, 'player-lost')[0].data.next, 'watch'); assert.equal(r.outcome, 'win'); assert.equal(r.stars.filter(s => s.ok).length, 3); });
test('玩家沒了 next-unit（下一段換）：這一段照 end 收，說得出還剩幾次', () => { const { ev, r } = crash(doomed({ do: 'next-unit', when: 'next-seg', lives: 3 })); assert.equal(of(ev, 'player-lost')[0].data.livesLeft, 2); assert.equal(r.ended, 'lost'); });
test('玩家沒了 next-unit（當場換）還沒做：開場就擋下，不會打到一半才壞', () => { assert.throws(() => doomed({ do: 'next-unit', when: 'now' }), /還沒做/); });
test('打光：重武器全空、沒有彈在飛才說，照順序選第一條成立的', () => {
  const go = onDry => { const b = open({ groups: [group('bb', 'red', 'hull', [0, 0, -9000])], role: { onDry } }); b.sit(SIT); b.step(1); b.act('drop.main', 4); return of(run(b, 20), 'dry').map(e => [e.data.do, e.step > 300]); };
  assert.deepEqual(go({ do: 'return' }), [['return', true]]); assert.deepEqual(go([{ when: { hit: { atLeast: 1 } }, do: 'return' }, { do: 'finish' }]), [['finish', true]]); assert.deepEqual(go(undefined), [['other-weapon', true]]);
});
test('開無雙：射光了自己補滿，不說打光；機槍不會少', () => {
  const rampage = { failAfterSec: 1200, usedSec: 0, refillSec: { egg: 2, gun: 0 }, respawnSec: 3, comboSec: 10, showCombo: true }; const b = open({ groups: [group('bb', 'red', 'hull', [0, 0, -9000])], rampage }); b.sit(SIT); b.step(1); b.act('drop.main', 4); b.act('fire.main'); const key = a => b.snapshot().player.keys[a], ev = run(b, 1); assert.deepEqual([key('drop.main').sub.n, key('drop.main').sub.inf, ['empty', 'reloading'].includes(key('drop.main').why), key('drop.main').sub.sec > 0], [0, true, true, true]); ev.push(...run(b, 3)); assert.equal(of(ev, 'dry').length, 0); assert.deepEqual([key('drop.main').sub.n, key('fire.main').sub.n, key('drop.main').why], [4, 400, '']);
});

// ── 進場與名額
test('名額滿了：多的那一個在外面待命，空出來才進；玩家永遠進得來', () => {
  const x = setup().slots, b = open({ slots: { ...x, air: 4 }, groups: [group('a', 'red', 'jet', [0, 800, 0], { count: 5, speed: 150, more: { ammo: {} }, order: { to: 'a', do: 'hold', at: [0, 500, 2500] } }), group('mate', 'blue', 'post', [0, 0, 2500], { count: 3, order: { to: 'mate', do: 'attack', target: 'a' } })], goal: goal({ cleared: { group: 'a', atLeast: 5 } }) });
  const inn = () => named(b, 'a').length; assert.equal(inn(), 3); assert.ok(unit(b, 9), '玩家在場'); const ev = run(b, 1); assert.deepEqual(of(ev, 'wave').map(e => [e.data.group, e.data.state]), [['a', 'standby']]);
  b.command({ to: 'pilot', do: 'hold', at: [0, 700, 12000] }); const more = finish(b, 1200).ev; assert.ok(of(more, 'spawn').filter(e => e.who <= 5).length >= 1, '有人沒了才放下一個進來');
});
test('背景單位、佈景物不佔名額', () => { const x = setup().slots, b = open({ slots: { ...x, air: 1 }, groups: [group('sky', 'red', 'jet', [0, 900, -9000], { count: 9, presence: 'background', speed: 100 }), group('bb', 'red', 'hull', [0, 0, 0])] }); assert.equal(named(b, 'sky').length, 9); });
test('每種單位都答得出五件事裡核心管得到的：有命令、有電腦、有座位或明講沒有', () => { for (const [k, s] of Object.entries(SPECS)) { const b = parts().behaviors[s.move[0].kind]; for (const f of ['create', 'think', 'control', 'step', 'hurt', 'pose']) assert.equal(typeof b[f], 'function', k + '.' + f); } assert.equal(typeof eyes, 'function'); });

// ── 命令不偷看：敵人在哪只有情報知道
const SHADOW = { groups: [group('us', 'red', 'jet', [0, 900, -19000], { speed: 160 }), group('prey', 'blue', 'jet', [0, 900, 6000], { speed: 160, order: { to: 'prey', do: 'goto', at: [30000, 900, 6000] } })], player: null, roles: [], endWhen: { t: 1500 }, goal: null };
const gapOf = b => flat(unit(b, 1).pos, unit(b, 2).pos);
for (const k of ['follow', 'escort']) test(`${k} 指到敵方：沒有情報就跟不到，只會去它開場的位置；看得到才跟得上`, () => {
  const go = (sense, more = {}) => { const b = open({ ...SHADOW, ...more }, { sense }); assert.equal(b.command({ to: 'us', do: k, target: 'prey' }), ''); return b; };
  const blind = go(undefined); run(blind, 180); assert.ok(gapOf(blind) > 15000, `沒有情報卻在 ${Math.round(gapOf(blind))} 公尺外`); assert.ok(flat(unit(blind, 1).pos, [0, 0, 6000]) < 4000, '去它開場的位置找');
  const still = go(undefined, { groups: [SHADOW.groups[0], { ...SHADOW.groups[1], order: null }] }); run(still, 60); const other = go(undefined, { groups: [SHADOW.groups[0], { ...SHADOW.groups[1], hdg: 2, order: { to: 'prey', do: 'goto', at: [-30000, 900, 0] } }] }); run(other, 60); assert.deepEqual(unit(still, 1).pos, unit(other, 1).pos, '它往哪走，跟的人走的路都一樣');
  const sees = go(eyes(60000)); run(sees, 240); assert.ok(gapOf(sees) < 1500, `看得到卻差 ${Math.round(gapOf(sees))} 公尺`);
});
test('跟自己人用真的位置：沒有感測也跟得上', () => { const b = open({ ...SHADOW, groups: [{ ...SHADOW.groups[0], side: 'blue', at: [0, 900, 9000] }, { ...SHADOW.groups[1], order: { ...SHADOW.groups[1].order, speed: 120 } }] }, { sense: undefined }); b.command({ to: 'us', do: 'follow', target: 'prey' }); run(b, 120); assert.ok(gapOf(b) < 1500); });

// ── 命令指到不存在的隊
test('命令裡每一個寫隊名的格子，寫了不存在的隊都不收、說得出原因，之後照樣跑', () => {
  const b = open(stage()); for (const c of [{ do: 'retreat', from: 'nobody' }, { do: 'withdraw', from: 'nobody' }, { do: 'retreat', from: ['foe', 'nobody'] }, { do: 'attack', target: 'foe', with: ['nobody'] }, { do: 'attack', target: 'foe', releaseWith: 'nobody' }, { do: 'attack', target: ['foe', 'nobody'] }]) assert.equal(b.command({ to: 'us', ...c }), 'order-no-target', JSON.stringify(c));
  assert.equal(b.command({ to: 'us', do: 'retreat', from: ['foe', 'foe2'] }), ''); assert.equal(b.command({ to: 'us', do: 'attack', target: 'foe', releaseWith: 'leader', with: [] }), '', '長機不是隊名'); assert.equal(b.step(120), 120);
  const e = open(stage({ events: [{ id: 'x', when: { t: 1 }, do: { order: 'us', to: { do: 'retreat', from: 'nobody' } } }] })), ev = run(e, 5); assert.deepEqual(of(ev, 'order-state').filter(x => x.who === 1).map(x => [x.data.state, x.data.why]), [['failed', 'order-no-target']]);
});
test('開場就寫壞的命令：開場時說是哪一隊，不會打到一半才壞', () => { for (const k of ['order', 'standing']) assert.throws(() => open(stage({ groups: [...stage().groups, group('w', 'red', 'jet', [0, 900, -9000], { [k]: { do: 'follow', target: 'nobody' } })] })), /w：命令 follow/); });

// ── 組開場那一邊（1-2）換好的寫法，核心照著讀
const turnOf = (b, sec) => { const got = []; run(b, sec, x => { const v = unit(x, 1).vel, s = Math.hypot(v[0], v[2]); if (s > 1) got.push(Math.asin(v[0] / s)); }); return [Math.min(...got), Math.max(...got)]; };
test('之字的角度是弧度：偏多少度就是多少度；一段一段換邊', () => {
  const go = (zigzag, sec = 150) => turnOf(open({ ...alone, goal: null, groups: [group('us', 'blue', 'jet', [0, 900, 30000], { speed: 150, order: { to: 'us', do: 'convoy', route: [[0, 0, -30000]], zigzag } })] }, { sense: undefined }), sec);
  const [lo, hi] = go({ rad: 0.4, periodSec: 30 }); assert.ok(Math.abs(hi - 0.4) < 0.06 && Math.abs(lo + 0.4) < 0.06, `${lo} ${hi}`); const [a, z] = go(undefined); assert.ok(z - a < 0.05); const [p] = go({ rad: 0.4, periodSec: 1000 }, 60); assert.ok(p > -0.05, '還沒到換邊的時候'); assert.deepEqual(go(false), [a, z]); const [c, d] = go(true, 400); assert.ok(d > 0.2 && c < -0.2, '只寫 true 用預設的');
});
test('follow 的 slot 是隊形裡第幾個位置：照帶頭那一隊的隊形與間隔排；沒寫就接在最後一個後面，不會疊在一起', () => {
  const go = (slot, formation, count = 1) => { const b = open({ ...alone, goal: null, groups: [group('us', 'blue', 'hull', [0, 0, 3000], { order: { to: 'us', do: 'follow', target: 'lead', ...(slot === undefined ? {} : { slot }) } }), group('lead', 'blue', 'post', [0, 0, 0], { count, more: { formation } })] }, { behaviors: { ...parts().behaviors, surface: { ...parts().behaviors.surface, think(m, q, ...rest) { to = [q.goal.x, q.goal.z]; return parts().behaviors.surface.think(m, q, ...rest); } } } }); let to; b.step(60); return to; };
  assert.deepEqual([go(2, { type: 'column', spacingM: 600 }), go(1, { type: 'column', spacingM: 600 }), go(3, { type: 'line', spacingM: 200 }), go(undefined, { type: 'column', spacingM: 600 }), go(undefined, { type: 'line', spacingM: 200 }, 3), go(1, { type: 'line', spacingM: 200 }, 3), go(0, { type: 'column', spacingM: 600 })].map(p => p.map(v => Math.round(v) + 0)), [[0, 1200], [0, 600], [600, 0], [0, 600], [600, 0], [600, 0], [0, 600]]);
});
test('一串火點各自朝各自的方向', () => { const b = open({ ...alone, endWhen: { t: 1 }, groups: [group('g', 'red', 'post', [[0, 0, 0], [500, 0, 0], [900, 0, 0]], { count: 3, hdg: 1, more: { hdgs: [0.5, -2] } })] }); assert.deepEqual(finish(b).r.units.map(u => +u.hdg.toFixed(6)), [0.5, -2, 1]); });
test('砲座的彈寫 null 是用不完：打得出去、存了再讀一樣、結果裡不寫、帶到下一段還是用不完', () => {
  const T = setup().tables, x = { ...alone, endWhen: { t: 20 }, tables: { ...T, units: { ...T.units, post: { ...T.units.post, loadouts: {}, mounts: [{ part: 'm1', weapon: 'gun', rounds: null }, { part: 'm2', weapon: 'shell', rounds: 7 }] } } }, groups: [group('g', 'red', 'post', [0, 0, 0], { order: { to: 'g', do: 'attack', target: 'foe' } }), group('foe', 'blue', 'hull', [900, 0, 0], { more: { ammo: {} } })] };
  const a = open(x); run(a, 5); const s = JSON.parse(JSON.stringify(a.save().setup)); assert.deepEqual(s.tables.units.post.mounts[0].rounds, null); const c = a.core.restoreBattle(structuredClone(a.save()), a.rules); assert.equal(c.hash(), a.hash());
  const ev = run(c, 5), more = run(a, 5); assert.ok(of(ev, 'fire').length > 5); assert.deepEqual(ev, more); assert.equal(c.hash(), a.hash()); const { r } = finish(a); assert.deepEqual(r.units[0].ammo, { shell: 7 }); assert.deepEqual(finish(c).r, r);
  const again = open({ ...x, groups: [{ ...x.groups[0], more: { carried: [{ ammo: JSON.parse(JSON.stringify(r.units[0].ammo)) }] } }, x.groups[1]] }); assert.ok(of(run(again, 5), 'fire').length > 5);
});
