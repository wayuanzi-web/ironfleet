// 每一種條件各一個「成立」、一個「不成立」；共用的篩選各一個；四種組合各一個；有順序的、從哪件事起算的。
import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, LEAVES, READY, NOT_YET } from '../conditions.js';
import { enlist, roster } from '../roster.js';
import { SPECS, ARMS, setup, group } from './fakes.js';

const ROW = [group('bb', 'red', 'hull', [0, 0, 0], { count: 4 }), group('cv', 'red', 'deck', [5000, 0, 0]), group('band', 'red', 'jet', [0, 500, 0], { count: 4 }), group('gun', 'red', 'post', [2000, 0, 0]), group('own', 'blue', 'hull', [0, 0, 9000], { count: 4 }), group('strip', 'blue', 'strip', [9000, 0, 9000])];
/** 不用真的打：單位的樣子直接改，發生的事直接餵 */
function bench(c, x = {}) {
  const conf = setup({ groups: ROW, ...x.setup }), N = enlist(conf, SPECS), R = roster(conf, N), spec = { ...SPECS, ...Object.fromEntries(Object.entries(ARMS).map(([k, v]) => ['#' + k, v])) };
  for (const u of N.units) { u.entered = true; u.body.zones = Object.fromEntries((SPECS[u.unit].zones ?? []).map(z => [z.zone, { state: 'ok', hp: 1, hpFrac: 1, fire: 0 }])); u.carried = u.unit === 'jet' ? { egg: 4, gun: 400 } : {}; u.body.ammo = { ...u.carried }; }
  const me = R.by(R.ids('player')[0]), w = { step: 0, lost: false, chose: {}, seen: [], flying: 0, light: 0, areas: { zone: [100, 0, 100, 500], civil: [4000, 0, 4000, 500] } };
  const E = { R, step: () => w.step, spec, me: () => me.id, lost: () => w.lost, lit: () => w.light > 0.5, inflight: () => w.flying, chose: () => w.chose, spotted: (_s, uid, level) => w.seen.some(s => s[0] === uid && s[1] >= level), world: { inArea: (n, px, pz) => { const a = w.areas[n]; return !!a && Math.hypot(px - a[0], pz - a[2]) <= a[3]; } },
    role: { unit: me, home: [0, 0, 9000], roles: ['cv'], passRule: undefined, main: 'bb', combo: 10 }, chain: { chose: {}, restarts: { one: 1 }, seg: 'one' }, worldSetup: {}, ...x.env };
  const S = { marks: {}, leaves: x.leaves ?? [] }, J = judge(E, S); for (const l of [c].flat()) J.add(l); J.done();
  const base = { step: 0, by: me.id, credit: me.id, mine: true, hand: true, rel: { step: 0, rangeM: 800, aboveM: 100, aspectDeg: 90, pass: 1, salvo: 1, clean: true, aim: 'eye', altM: 500, diveDeg: 10 }, ext: { of: [3000], pincer: false, speed: 100, afloat: true }, weapon: 'egg', cls: 'bomb', part: '', kind: '', state: '', result: 'burst', missM: 0, how: 'bomb', at: [0, 0, 0] };
  const t = { R, w, S, J, me, u: (g, i = 0) => R.by(R.ids(g)[i]),
    /** 發生一件事 */ say(k, g, o = {}, i = 0) { const r = { ...base, k, who: g ? t.u(g, i) : null, ...o, step: w.step, rel: { ...base.rel, ...o.rel }, ext: { ...base.ext, ...o.ext } }; if (k === 'kill' && r.who) r.who.body.life = 'dying'; J.feed(r); return t; },
    /** 過幾秒 */ go(sec) { for (let i = 0; i < sec * 10; i++) { w.step += 6; J.poll(6); } return t; }, ok: (l = c) => J.seen(l), read: (l = c) => J.read(l) };
  return t;
}
const kills = (g, n) => t => { for (let i = 0; i < n; i++) t.say('kill', g, {}, i); }, zones = (t, u, kinds, state = 'destroyed') => { for (const z of SPECS[u.unit].zones) if (kinds.includes(z.kind)) u.body.zones[z.zone].state = state; };
const pass2 = t => { t.say('hit', 'bb', { rel: { pass: 1 } }); t.say('hit', 'bb', { rel: { pass: 2 } }); };

/** 條件 → [寫法, 怎麼做到, 怎麼沒做到] */
const CASES = {
  sink: [{ sink: { group: 'bb', atLeast: 2 } }, kills('bb', 2), kills('bb', 1)],
  destroy: [{ destroy: { group: 'bb', part: 'turret', atLeast: 2 } }, t => { t.say('zone', 'bb', { kind: 'turret', state: 'destroyed' }).say('zone', 'bb', { kind: 'turret', state: 'destroyed' }); }, t => { t.say('zone', 'bb', { kind: 'turret', state: 'destroyed' }).say('zone', 'bb', { kind: 'turret', state: 'suppressed' }); }],
  cleared: [{ cleared: { group: 'band', atLeastFrac: 0.7 } }, t => { for (let i = 0; i < 3; i++) t.say('clear', 'band', {}, i); }, t => { t.say('clear', 'band').say('clear', 'band', {}, 1); }],
  doomed: [{ doomed: { group: 'bb', atLeast: 1 } }, t => t.say('doomed', 'bb'), t => t.say('hit', 'bb')],
  disabled: [{ disabled: { group: 'bb', what: 'guns', atLeast: 1 } }, t => { zones(t, t.u('bb'), ['turret']); t.go(1); }, t => { t.u('bb').body.zones['turret-a'].state = 'destroyed'; t.go(1); }],
  heel: [{ heel: { group: 'bb', atLeast: 20 } }, t => { t.u('bb').body.heel = -0.4; t.go(2); }, t => { t.u('bb').body.heel = -0.4; t.go(0.5); t.u('bb').body.heel = 0; t.go(1); }],
  'flightdeck-out': [{ 'flightdeck-out': { group: 'cv', atLeast: 1 } }, t => t.say('deck', 'cv'), t => t.say('hit', 'cv')],
  'sink-class': [{ 'sink-class': { group: 'bb', class: 'cap-left' } }, t => { t.u('bb').body.sinkClass = 'even'; t.u('bb').body.also = ['cap-left']; t.say('verdict', 'bb'); }, t => { t.u('bb').body.sinkClass = 'cap-right'; t.say('verdict', 'bb'); }],
  hit: [{ hit: { group: 'bb', by: 'player', atLeast: 2 } }, t => t.say('hit', 'bb').say('hit', 'bb'), t => t.say('hit', 'bb').say('hit', 'bb', { result: 'dud' }).say('hit', 'bb', { result: 'near-miss' }).say('hit', 'bb', { mine: false })],
  close: [{ close: { atLeast: 2 } }, pass2, t => t.say('hit', 'bb').say('hit', 'bb')],
  dive: [{ dive: { group: 'bb', atLeast: 1 } }, t => t.say('hit', 'bb', { rel: { diveDeg: 60, altM: 700 } }), t => t.say('hit', 'bb', { rel: { diveDeg: 60, altM: 2000 } }).say('hit', 'bb', { rel: { diveDeg: 20, altM: 700 } })],
  'strafe-chain': [{ 'strafe-chain': { count: 2 } }, t => { t.me.body.pos = [0, 500, 300]; t.go(0.1); t.say('kill', 'band', { rel: { rangeM: 300 } }).say('kill', 'band', { rel: { rangeM: 300 } }, 1); }, t => { t.me.body.pos = [0, 500, 300]; t.go(0.1); t.say('kill', 'band', { rel: { rangeM: 300 } }); t.me.body.pos = [0, 500, 9000]; t.go(0.1); t.say('kill', 'band', { rel: { rangeM: 300 } }, 1); }],
  streak: [{ streak: { count: 2, windowSec: 5 } }, t => { t.say('clear', 'band'); t.go(3); t.say('clear', 'band', {}, 1); }, t => { t.say('clear', 'band'); t.go(6); t.say('clear', 'band', {}, 1); }],
  sequence: [{ sequence: { steps: [{ hit: { group: 'cv', atLeast: 1 } }, { hit: { group: 'bb', atLeast: 1 } }] } }, t => { t.say('hit', 'cv'); t.go(0.1); t.say('hit', 'bb'); t.go(0.1); }, t => { t.say('hit', 'bb'); t.go(0.1); t.say('hit', 'cv'); t.go(0.1); }],
  'shoot-down': [{ 'shoot-down': { by: 'player', atLeast: 2 } }, kills('band', 2), t => { t.say('kill', 'band').say('kill', 'bb'); }],
  protect: [{ protect: { group: 'own', atLeast: 3 } }, t => t.say('kill', 'own'), t => t.say('kill', 'own').say('kill', 'own', {}, 1)],
  'protect-failed': [{ 'protect-failed': { group: 'own', atLeast: 3 } }, t => t.say('kill', 'own').say('kill', 'own', {}, 1), t => t.say('kill', 'own')],
  'damage-taken': [{ 'damage-taken': { kind: 'torpedo', atMost: 1 } }, t => t.say('hit', 'player', { cls: 'torpedo' }), t => t.say('hit', 'player', { cls: 'torpedo' }).say('hit', 'player', { cls: 'torpedo' })],
  'state-time': [{ 'state-time': { state: 'stopped', atMost: 5 } }, t => { t.me.body.speed = 0; t.go(4); }, t => { t.me.body.speed = 0; t.go(6); }],
  usable: [{ usable: { target: 'strip', atLeastFrac: 0.7 } }, t => { t.u('strip').body.zones['seg-1'].state = 'destroyed'; }, t => { t.u('strip').body.zones['seg-1'].state = 'destroyed'; t.u('strip').body.zones['seg-2'].state = 'destroyed'; }],
  hull: [{ hull: { group: 'own', atLeastFrac: 0.5 } }, t => { t.u('own').body.hull = 0.5; }, t => { t.u('own').body.hull = 0.4; }],
  restarts: [{ restarts: { atMost: 1 } }, () => {}, null, { restarts: { atMost: 0 } }],
  'player-lost': [{ 'player-lost': true }, t => { t.w.lost = true; t.go(0.1); }, t => t.go(1)],
  survive: [{ survive: true }, () => {}, t => { t.w.lost = true; }],
  returned: [{ returned: true }, t => { t.me.body.pos = [500, 100, 9500]; }, t => { t.me.body.pos = [500, 100, 0]; }],
  escape: [{ escape: { sec: 5 } }, t => t.go(6), t => { t.w.seen = [[t.me.id, 0]]; t.go(6); }],
  undetected: [{ undetected: true }, t => { t.w.seen = [[t.me.id, 0]]; t.go(1); }, t => { t.w.seen = [[t.me.id, 1]]; t.go(1); }],
  released: [{ released: { store: 'egg', atLeast: 'all' } }, t => { t.me.body.ammo.egg = 0; t.go(0.1); }, t => { t.me.body.ammo.egg = 1; t.go(0.1); }],
  chose: [{ chose: { choice: 'c', option: 'a' } }, t => { t.w.chose = { c: 'a' }; }, t => { t.w.chose = { c: 'b' }; }],
  'enemy-withdraw': [{ 'enemy-withdraw': { group: 'bb', atLeast: 2, countKills: true } }, t => t.say('flee', 'bb').say('kill', 'bb', {}, 1), t => t.say('flee', 'bb').say('kill', 'bb')],
  'forced-turn': [{ 'forced-turn': { group: 'bb', by: 'player', atLeast: 1 } }, t => t.say('turn', 'bb'), t => t.say('turn', 'bb', { mine: false })],
  'time-bought': [{ 'time-bought': { group: 'bb', atLeast: 20 } }, t => { for (const i of [0, 1]) { const u = t.u('bb', i); u.body.speed = 5; u.press = { hdg: 0, credit: 0, mine: true, drawn: false }; } t.go(11); }, t => { const u = t.u('bb'); u.body.speed = 5; u.press = { hdg: 0, credit: 0, mine: true, drawn: false }; t.go(11); }],
  'deny-arrival': [{ 'deny-arrival': { group: 'bb', area: 'zone', holdSec: 10 } }, t => { t.go(8); t.u('bb').body.pos = [3000, 0, 0]; for (const i of [1, 2, 3]) t.u('bb', i).body.pos = [3000, 0, 0]; t.go(10); }, t => t.go(12)],
  escort: [{ escort: { group: 'own', maxM: 3000, awaySec: 5 } }, t => { t.me.body.pos = [0, 100, 9000]; t.go(10); }, t => { t.me.body.pos = [0, 100, 0]; t.go(10); }],
  reach: [{ reach: { group: 'bb', area: 'zone', atLeast: 1 } }, t => { t.u('bb').body.pos = [9000, 0, 0]; for (const i of [1, 2, 3]) t.u('bb', i).body.pos = [9000, 0, 0]; t.go(1); t.u('bb').body.pos = [100, 0, 100]; t.go(1); t.u('bb').body.pos = [9000, 0, 0]; }, t => { for (const i of [0, 1, 2, 3]) t.u('bb', i).body.pos = [9000, 0, 0]; t.go(1); }],
  capture: [{ capture: { area: 'zone', sec: 5 } }, t => { empty(t); t.u('own').body.pos = [100, 0, 100]; t.go(6); t.u('own').body.pos = [9000, 0, 0]; t.go(1); }, t => { t.u('own').body.pos = [100, 0, 100]; t.go(6); }],
  hold: [{ hold: { area: 'zone', sec: 5 } }, t => { empty(t); t.u('own').body.pos = [100, 0, 100]; t.go(6); }, t => { empty(t); t.u('own').body.pos = [100, 0, 100]; t.go(6); t.u('own').body.pos = [9000, 0, 0]; t.go(1); }],
  'survive-until': [{ 'survive-until': 5 }, t => t.go(6), t => t.go(4)],
  tonnage: [{ tonnage: { atLeast: 4000 } }, kills('bb', 2), kills('bb', 1)],
  fuel: [{ fuel: { atLeast: 0.3 } }, t => { t.me.body.fuel = 0.4; }, t => { t.me.body.fuel = 0.2; }],
  'no-friendly-fire': [{ 'no-friendly-fire': { atMost: 0 } }, t => t.say('friendly', 'own', { mine: false }), t => t.say('friendly', 'own')],
  'no-hit-tag': [{ 'no-hit-tag': { tag: 'civil' } }, t => t.say('miss', null, { at: [0, 0, 0] }), t => t.say('miss', null, { at: [4000, 0, 4000] })],
  t: [{ t: 10 }, t => t.go(10), t => t.go(9)],
  inflight: [{ inflight: { atMost: 0 } }, () => {}, t => { t.w.flying = 1; }],
};
const empty = t => { for (const g of ['bb', 'cv', 'gun', 'band']) for (const i of t.R.ids(g)) t.R.by(i).body.pos = [9000, 0, 0]; };

test('每一種做好的條件都有「成立」「不成立」', () => {
  assert.deepEqual(READY.filter(k => !(k in CASES)), ['win'], '每一種做好的都要有測試（win 在收場的測試裡）');
});
for (const [name, [c, yes, no, other]] of Object.entries(CASES)) {
  test(name + '：成立', () => { const t = bench(c); yes(t); assert.equal(t.ok(), true, JSON.stringify(t.read())); });
  test(name + '：不成立', () => { const l = other ?? c, t = bench(l); (no ?? yes)(t); assert.equal(t.ok(l), false, JSON.stringify(t.read(l))); });
}
test('還沒做的條件，開場就講清楚是哪一件會做', () => { for (const k of Object.keys(NOT_YET)) assert.throws(() => bench({ [k]: {} }), /還沒做/); });

// ── 共用的篩選：左邊收，右邊不收
const F = {
  withinM: [{ withinM: 900 }, {}, { rel: { rangeM: 1000 } }], beyondM: [{ beyondM: 700 }, {}, { rel: { rangeM: 600 } }], of: [{ withinM: 3500, of: 'cv' }, {}, { ext: { of: [4000] } }],
  aspect: [{ aspect: 'port' }, { rel: { aspectDeg: -90 } }, { rel: { aspectDeg: 90 } }], angleDeg: [{ angleDeg: [60, 120] }, { rel: { aspectDeg: -100 } }, { rel: { aspectDeg: 30 } }], aboveM: [{ aboveM: 100 }, {}, { rel: { aboveM: 99 } }],
  part: [{ part: 'turret' }, { kind: 'turret' }, { kind: 'aa' }], missMaxM: [{ missMaxM: 10 }, { missM: 5 }, { missM: 15 }], clean: [{ clean: true }, {}, { rel: { clean: false } }], pincer: [{ pincer: true }, { ext: { pincer: true } }, {}],
  playerState: [{ playerState: 'stopped' }, { ext: { speed: 0 } }, {}], aim: [{ aim: 'radar' }, { rel: { aim: 'radar' } }, {}], how: [{ how: 'fire' }, { how: 'fire' }, {}], weapon: [{ weapon: 'torpedo' }, { cls: 'torpedo' }, {}], store: [{ store: 'fish' }, { weapon: 'fish' }, {}],
  byPlayer: [{ by: 'player' }, {}, { mine: false }], byAlly: [{ by: 'ally' }, { mine: false }, {}],
};
for (const [n, [a, yes, no]] of Object.entries(F)) test('篩選 ' + n, () => { const c = { hit: { group: 'bb', atLeast: 1, ...a } }, x = bench(c), y = bench(c); x.say('hit', 'bb', yes); y.say('hit', 'bb', no); assert.deepEqual([x.ok(), y.ok()], [true, false]); });
test('篩選 aspect 的六個面', () => { for (const [f, d, up] of [['front', 20, 0], ['rear', 170, 0], ['side', -80, 0], ['port', -10, 0], ['starboard', 10, 0], ['above', 0, 900]]) { const c = { hit: { group: 'bb', atLeast: 1, aspect: f } }, t = bench(c); t.say('hit', 'bb', { rel: { aspectDeg: d, aboveM: up } }); assert.equal(t.ok(), true, f); } });
test('篩選 sameSalvo、samePass：分散在兩次的不算', () => { for (const [k, f] of [['sameSalvo', 'salvo'], ['samePass', 'pass']]) { const c = { hit: { group: 'bb', atLeast: 2, [k]: true } }, t = bench(c); t.say('hit', 'bb', { rel: { [f]: 1 } }).say('hit', 'bb', { rel: { [f]: 2 } }); assert.equal(t.ok(), false); t.say('hit', 'bb', { rel: { [f]: 2 } }); assert.equal(t.ok(), true); } });
test('篩選 distinct：同一艘打兩次算一艘', () => { const c = { hit: { group: 'bb', atLeast: 2, distinct: true } }, t = bench(c); t.say('hit', 'bb').say('hit', 'bb'); assert.equal(t.ok(), false); t.say('hit', 'bb', {}, 1); assert.equal(t.ok(), true); });
test('篩選 friendsBeyondM：友軍太近的不算', () => { const c = { hit: { group: 'bb', atLeast: 1, friendsBeyondM: 5000 } }, a = bench(c), b = bench(c); a.say('hit', 'bb'); for (const i of b.R.ids('own')) b.R.by(i).body.pos = [500, 0, 0]; b.say('hit', 'bb'); assert.deepEqual([a.ok(), b.ok()], [true, false]); });
test('篩選 state：只要打啞也算', () => { const c = { destroy: { group: 'bb', part: 'aa', state: 'suppressed', atLeast: 1 } }, t = bench(c); t.say('zone', 'bb', { kind: 'aa', state: 'suppressed' }); assert.equal(t.ok(), true); });
test('篩選 maxShots、maxHits：用太多發的不算', () => { const c = { sink: { group: 'bb', atLeast: 1, maxShots: 2 } }, a = bench(c), b = bench(c); a.say('shot').say('shot').say('kill', 'bb'); b.say('shot').say('shot').say('shot').say('kill', 'bb'); assert.deepEqual([a.ok(), b.ok()], [true, false]); const h = { sink: { group: 'bb', atLeast: 1, maxHits: 1 } }, d = bench(h); d.say('hit', 'bb').say('hit', 'bb').say('kill', 'bb'); assert.equal(d.ok(h), false); });
test('within、after：從那件事起算，晚了不算', () => {
  const c = { sink: { group: 'bb', atLeast: 1, within: 10, after: 'first-hit' } }, a = bench(c), b = bench(c), d = bench(c);
  a.go(100); a.say('hit', 'bb'); a.go(9); a.say('kill', 'bb'); b.go(100); b.say('hit', 'bb'); b.go(11); b.say('kill', 'bb'); d.go(5); d.say('kill', 'cv'); assert.deepEqual([a.ok(), b.ok(), d.ok()], [true, false, false]);
  const e = { t: { sec: 5, after: 'sink' } }, t = bench([e, { sink: { group: 'cv', atLeast: 1 } }]); t.go(20); assert.equal(t.ok(e), false); t.say('kill', 'cv'); t.go(5); assert.equal(t.ok(e), true);
});
test('after 指到不認得的，開場就丟例外', () => { assert.throws(() => bench({ t: { sec: 5, after: 'nothing-like-this' } }), /after/); });

// ── 四種組合
test('四種組合：all、any、幾選幾、not', async () => {
  const { holds } = await import('../end.js'), A = { sink: { group: 'bb', atLeast: 1 } }, B = { hit: { group: 'cv', atLeast: 1 } }, C = { fuel: { atLeast: 0.5 } };
  const t = bench([A, B, C]), ok = c => holds(c, l => t.ok(l));
  assert.deepEqual([ok({ all: [A, C] }), ok({ any: [A, C] }), ok({ of: [A, B, C], atLeast: 2 }), ok({ not: A })], [false, true, false, true]);
  t.say('kill', 'bb'); assert.deepEqual([ok({ all: [A, C] }), ok({ any: [A, B] }), ok({ of: [A, B, C], atLeast: 2 }), ok({ not: A })], [true, true, true, false]);
});
test('有順序的：第二步在輪到以前做的不算，要重做一次', () => { const c = CASES.sequence[0], t = bench(c); t.say('hit', 'bb'); t.go(1); t.say('hit', 'cv'); t.go(1); assert.equal(t.ok(), false); t.say('hit', 'bb'); t.go(1); assert.equal(t.ok(), true); });
test('近身：主要目標沉了以後 90 秒內補的也算，但至少一發要在它沉沒中以前', () => {
  const c = { close: { atLeast: 2 } }, a = bench(c), b = bench(c); a.say('hit', 'bb', { rel: { pass: 1 } }).say('kill', 'bb'); a.go(60); a.say('hit', 'cv', { rel: { pass: 2 } }); assert.equal(a.ok(), true);
  b.say('kill', 'bb'); b.go(5); pass2(b); assert.equal(b.ok(), false);
});
test('爭到的時間：同一艘同一個原因一次最多 60 秒；飛機逼的不算', () => {
  const c = { 'time-bought': { group: 'bb', atLeast: 1 } }, t = bench(c), u = t.u('bb'); u.body.speed = 5; u.press = { hdg: 0, credit: t.R.ids('own')[0], mine: false, drawn: false }; t.go(90); assert.equal(Math.round(t.read().have), 60);
  const p = bench(c), v = p.u('bb'); v.body.speed = 5; v.press = { hdg: 0, credit: p.me.id, mine: true, drawn: false }; p.go(20); assert.equal(p.read().have, 0);
});
test('存著的狀態倒得回去：做到一半接著做', () => { const c = CASES.sequence[0], t = bench(c); t.say('hit', 'cv'); t.go(0.1); const leaves = structuredClone(t.S.leaves), u = bench(c, { leaves }); u.w.step = t.w.step; u.say('hit', 'bb'); u.go(0.1); assert.equal(u.ok(), true); });
test('每一種做好的條件都編譯得出來，讀得到「做到多少、要多少」', () => { for (const k of Object.keys(LEAVES)) { const r = bench(CASES[k][0]).read(); assert.ok(Number.isFinite(r.have) && Number.isFinite(r.need), k); } });
test('一隊投完了沒：還沒投就被打掉的，寫了 countKills 才算處理完；帶過來就投完的不再算', () => {
  const go = (x, f) => { const c = { released: { group: 'band', atLeast: 2, ...x } }, t = bench(c); f(t); t.go(0.1); return t.read().have; }, one = t => { t.u('band', 0).body.ammo = { egg: 0, gun: 9 }; t.u('band', 1).body.life = 'gone'; };
  assert.deepEqual([go({}, one), go({ countKills: true }, one)], [1, 2]);
});
test('噸位：寫了 countDoomed，受致命傷就先算，後來真的沉不再加一次', () => {
  const go = x => { const t = bench({ tonnage: { group: 'bb', atLeast: 1, ...x } }); t.say('doomed', 'bb'); const a = t.read().have; t.say('kill', 'bb'); return [a, t.read().have]; }, T = SPECS.hull.tons;
  assert.deepEqual([go({}), go({ countDoomed: true })], [[0, T], [T, T]]);
});
