// 誰得功勞、紀錄了什麼：一張總表。每一列是一種經過，逐格對四樣：事件寫誰、算誰的、原因；玩家的星（擊沉）數不數得到；「400 公尺內」的星數不數得到。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, of, finish } from './lab.js';
import { SPECS, ARMS, SIT, group, setup, parts, direct, BEHAVIORS } from './fakes.js';

const T = setup().tables, quiet = { more: { ammo: {} } };
/** 編號：1 甲（出事的）、2 乙（甲的隊友）、3 丙（玩家這邊的船）、4 友軍的砲、5 甲那邊的砲（打歪會傷到自己人）、6 玩家 */
const A = 1, B = 2, C = 3, ALLY = 4, OWN = 5, ME = 6;
const still = { ...SPECS.jet, hp: 900, move: [{ kind: 'fixed-wing', params: { ...SPECS.jet.move[0].params, maxSpeed: 1, accel: 0 } }] };
const gunner = { ...SPECS.post, loadouts: { default: [{ store: 'gun', count: 99 }, { store: 'fish', count: 99 }] } };
/** 會演戲的行為：`plan` 寫第幾秒誰做什麼；`who`＝第幾艘 */
const actor = (kind, plan) => { const K = BEHAVIORS[kind]; return { ...K, create: d => ({ ...K.create(d), who: d.spec.who, n: 0, news: [], cause: '' }),
  step(s, c, w, i, k) { K.step(s, c, w, i, k); const n = s.n++; for (const [sec, what, x] of plan) if (Math.round(sec * 60) === n) {
    if (what === 'ram' && (s.who === x[0] || s.who === x[1])) s.news.push({ kind: 'ram', at: [0, -2, 0], data: { target: s.who === x[0] ? x[1] : x[0] }, massKg: 1e6, hurt: { power: 1, holeM2: x[2] ?? 0 } });
    if (what === 'doom' && s.who === x) s.life = 'doomed'; if (what === 'die' && s.who === x[0]) { s.life = 'dying'; s.cause = x[1]; } } },
  hurt(s, d, w) { if (d.kind === 'ram') s.hole += d.holeM2; return K.hurt(s, d, w); },
  pose(s, b) { K.pose(s, b); b.cause = s.cause; b.news.push(...s.news.splice(0)); } }; };
/** 一枚一定打中。甲那邊的砲是瞄丙、打到甲（電腦不會故意打自己人） */
const hitting = { ...direct, canFire: undefined, spawn(_w, a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [a.id === OWN ? 0 : p[0], p[1] + 40, p[2]]; s.vel = [0, -900, 0]; s.dies = 30; }, onHit: () => ({ kind: 'blast', power: 1, radiusM: 0 }) };
/** 從目標船尾旁邊 30 公尺經過 */
const passing = { ...parts().weapons.torpedo, canFire: undefined, spawn(_w, _a, _to, _aim, _r, s) { s.pos = [1000, -3, 130]; s.vel = [-20, 0, 0]; s.dies = 5000; } };
/** 電腦只能照情報的編號打：找情報裡最靠近那一艘的 */
const at = (list, id) => [...list].sort((a, b) => Math.abs(a.pos[0] - X[id]) - Math.abs(b.pos[0] - X[id]))[0]?.id ?? 0, X = [0, 0, -60, -120];
/**
 * 演一場。`plan` 的動作：`hit`／`fish`＝［誰, 打誰］、`ram`＝［誰, 誰, 破口］、`doom`＝誰、`die`＝［誰, 原因］
 * @returns 出事那一艘的［by, credit, cause, 玩家的星, 400 公尺內的星, 是不是算親手］
 */
function play(plan, victim = A, air = false, more = {}, cut = 0) {
  const fires = plan.filter(p => ['hit', 'fish'].includes(p[1])), S0 = BEHAVIORS.static, tab = (who, base) => ({ ...base, who });
  const post = { ...S0, create: d => ({ ...S0.create(d), who: d.spec.who, k: 0, list: [] }), think(s, q, list, ...r) { if (list.length) s.list = list; return S0.think(s, q, list, ...r); }, control(s, p, w) { const c = S0.control(s, p, w), n = s.k++; return { ...c, fire: fires.filter(f => f[2][0] === s.who && Math.round(f[0] * 60) === n).map(f => ({ weapon: f[1] === 'fish' ? 'fish' : 'gun', contact: at(s.list, f[2][0] === OWN ? C : f[2][1]) })) }; } };
  const units = { ...SPECS, still, a: tab(A, air ? still : SPECS.hull), b: tab(B, air ? still : SPECS.hull), c: tab(C, air ? still : SPECS.hull), ally: tab(ALLY, gunner), own: tab(OWN, gunner) }, y = air ? 100 : 0, kind = air ? 'shoot-down' : 'sink', name = ['', 'a', 'b', 'c'][victim];
  const from = air ? [250, 200, 0] : [250, 100, 0], me = { by: 'player', group: name, atLeast: 1 };
  let b = open({ tables: { ...T, units, weapons: { ...ARMS, egg: ARMS.fish } }, env: { sea: 0, visibilityKm: 40, light: 1 }, groups: [group('a', 'red', 'a', [0, y, 0], quiet), group('b', 'red', 'b', [-60, y, 0], quiet), group('c', 'blue', 'c', [-120, y, 0], quiet), group('ally', 'blue', 'ally', [900, 0, 0]), group('own', 'red', 'own', [-900, 0, 0])],
    roles: [{ ...setup().roles[0], unit: 'still', start: { at: from, hdg: -Math.PI / 2, speed: 0 } }], goal: { win: { t: 119 }, stars: [{ win: true }, { [kind]: me }, { [kind]: { ...me, withinM: 400, aboveM: 50, angleDeg: [0, 180] } }], hold: false }, endWhen: { t: 120 }, ...more }, { behaviors: { ...BEHAVIORS, surface: actor('surface', plan), 'fixed-wing': actor('fixed-wing', plan), static: post }, weapons: { ...parts().weapons, gun: hitting, torpedo: passing } });
  b.sit({ ...SIT, unit: ME }); const mine = fires.filter(f => f[2][0] === ME);
  const press = (/** @type {any} */ _b, /** @type {number} */ n) => { for (const f of mine) { const s = Math.round(f[0] * 60), key = f[1] === 'fish' ? 'drop.main' : 'fire.main'; if (n === s) { b.act('target.pick', { unit: f[2][1] }); b.act(key); } if (n === s + 1 && key === 'fire.main') b.act(key, undefined, true); } }, head = cut ? run(b, cut, press) : []; if (cut) b = b.core.restoreBattle(b.save(), b.rules);
  const { ev: tail, r } = finish(b, 400, press), ev = [...head, ...tail];
  assert.deepEqual(of(ev, 'hit').filter(e => e.cause !== 'ram').map(e => [e.by, e.target]), fires.filter(f => f[1] === 'hit').map(f => f[2]), '該打中的都打中了');
  const l = of(ev, 'life').find(e => e.who === victim), u = r.units.find(x => x.group === name); assert.ok(l, '沒有出事'); assert.deepEqual([u.by, u.credit], [l.by, l.credit ?? null], '結算和事件寫的一樣');
  return { row: [l.by, l.credit ?? 0, l.cause, r.stars[1].ok, r.stars[2].ok, !!l.hand], ev, r };
}
const Y = true, N = false, hit = (t, who, to = A) => [t, 'hit', [who, to]], fish = (t, who) => [t, 'fish', [who, A]], ram = (t, x = A, y = B, hole = 0) => [t, 'ram', [x, y, hole]], die = (t, how, who = A) => [t, 'die', [who, how]];

/** ［經過, 計畫, 看哪一艘, by, credit, cause, 玩家的星, 400 公尺內的星, 算親手］ */
const SHIPS = [
  // 直接打沉
  ['玩家打沉', [hit(5, ME), die(5.2, '')], A, ME, ME, 'gun', Y, Y, Y],
  ['玩家打傷，30 秒後進水沉', [hit(5, ME), die(35, 'flood')], A, ME, ME, 'gun', Y, Y, Y],
  ['友軍打沉', [hit(5, ALLY), die(5.2, '')], A, ALLY, ALLY, 'gun', N, N, N],
  // 補刀
  ['玩家打到沒救，友軍補一下才沉', [hit(5, ME), [5.2, 'doom', A], hit(9, ALLY), die(20, 'flood')], A, ME, ME, 'gun', Y, Y, Y],
  ['玩家打傷，友軍補一下就沉', [hit(5, ME), hit(9, ALLY), die(9.2, '')], A, ALLY, ALLY, 'gun', N, N, N],
  ['友軍打傷，玩家補一下就沉', [hit(5, ALLY), hit(9, ME), die(9.2, '')], A, ME, ME, 'gun', Y, Y, Y],
  // 打傷後自己沒了
  ['玩家打傷，馬上擱淺', [hit(5, ME), die(8, 'aground')], A, A, ME, 'aground', Y, Y, Y],
  ['玩家打傷，30 秒後擱淺', [hit(5, ME), die(35, 'aground')], A, A, ME, 'aground', Y, Y, Y],
  ['沒有人碰過，自己擱淺', [die(20, 'aground')], A, A, 0, 'aground', N, N, N],
  // 躲避時出事
  ['躲玩家的魚雷擱淺', [fish(5, ME), die(30, 'aground')], A, A, ME, 'aground', Y, N, Y],
  ['友軍擦傷過，躲玩家的魚雷擱淺', [hit(5, ALLY), fish(6, ME), die(30, 'aground')], A, A, ME, 'aground', Y, N, Y],
  ['玩家打傷過，躲玩家的魚雷擱淺', [hit(5, ME), fish(6, ME), die(30, 'aground')], A, A, ME, 'aground', Y, Y, Y],
  ['玩家打傷過，友軍再擦一下，躲玩家的魚雷擱淺', [hit(5, ME), hit(6, ALLY), fish(7, ME), die(30, 'aground')], A, A, ME, 'aground', Y, Y, Y],
  ['玩家打傷過，躲友軍的魚雷擱淺', [hit(5, ME), fish(6, ALLY), die(30, 'aground')], A, A, ALLY, 'aground', N, N, N],
  ['躲玩家的魚雷，友軍一砲打中彈藥庫', [fish(5, ME), hit(20, ALLY), die(20.2, 'magazine')], A, ALLY, ALLY, 'gun', N, N, N],
  // 撞自己人：撞上那一刻就定，幾分鐘後才沉也認
  ...['flood', 'capsize', 'ram', ''].map(how => [`躲玩家的魚雷撞到隊友，40 秒後沉（${how || '沒寫原因'}）`, [fish(5, ME), ram(20), die(60 + 45, how)], A, B, ME, 'ram', Y, N, Y]),
  ['躲玩家的魚雷撞到隊友，85 秒後沉（寫 collision）', [fish(5, ME), ram(20), die(105, 'collision')], A, A, ME, 'collision', Y, N, Y],
  ['躲玩家的魚雷撞到隊友，沉的是隊友', [fish(5, ME), ram(20), die(105, 'flood', B)], B, A, ME, 'ram', Y, N, Y],
  ['玩家打傷過，躲玩家的魚雷撞到隊友', [hit(4, ME), fish(5, ME), ram(20), die(105, 'flood')], A, B, ME, 'ram', Y, Y, Y],
  ['躲玩家的魚雷撞到隊友，之後友軍擦一下，撞沉', [fish(5, ME), ram(20), hit(100, ALLY), die(105, 'ram')], A, B, ME, 'ram', Y, N, Y],
  ['躲玩家的魚雷撞到隊友，很久以後兩艘又擦撞一次', [fish(5, ME), ram(20), ram(95), die(105, 'flood')], A, B, ME, 'ram', Y, N, Y],
  ['躲友軍的魚雷撞到隊友', [fish(5, ALLY), ram(20), die(105, 'flood')], A, B, ALLY, 'ram', N, N, N],
  ['沒有人逼、沒有人打過，撞到隊友', [ram(20), die(105, 'flood')], A, B, B, 'ram', N, N, N],
  ['沒有人逼、沒有人打過，撞到隊友，沉的是隊友', [ram(20), die(105, 'flood', B)], B, A, A, 'ram', N, N, N],
  ['玩家打傷過，沒有人逼了才撞到隊友', [hit(5, ME), ram(40), die(105, 'flood')], A, B, ME, 'ram', Y, Y, Y],
  // 撞敵人：算撞的那一個
  ['躲玩家的魚雷撞到玩家這邊的船', [fish(5, ME), ram(20, A, C), die(105, 'flood')], A, C, C, 'ram', N, N, N],
  ['躲玩家的魚雷撞到玩家這邊的船，沉的是那一艘', [fish(5, ME), ram(20, A, C), die(105, 'flood', C)], C, A, A, 'ram', N, N, N],
  ...[[A, C], [C, A]].map(([x, y]) => [`和對面的船相撞，${x === A ? '敵艦' : '玩家這邊的船'}當場沉`, [ram(20, A, C), die(20, 'ram', x)], x, y, y, 'ram', N, N, N]),
  // 誤傷
  ['被自己人打歪的砲打沉', [hit(5, OWN), die(5.2, '')], A, OWN, OWN, 'gun', N, N, N],
  ['玩家打傷自己這邊的船，它再擱淺', [hit(5, ME, C), die(8, 'aground', C)], C, C, ME, 'aground', Y, Y, Y],
  ['躲玩家的魚雷，被自己人擦到，再擱淺', [fish(5, ME), hit(10, OWN), die(20, 'aground')], A, A, ME, 'aground', Y, N, Y],
];
const PLANES = [
  ['玩家打下來', [hit(5, ME), die(5.2, '')], A, ME, ME, 'gun', Y, Y, Y],
  ...['crash', 'stall'].map(how => [`玩家打傷，3 秒後自己掉下去（${how}）`, [hit(5, ME), die(8, how)], A, A, ME, how, Y, Y, Y]),
  ['玩家打傷，30 秒後才掉下去', [hit(5, ME), die(35, 'crash')], A, A, ME, 'crash', Y, Y, Y],
  ['玩家打傷，友軍補一下，馬上掉下去', [hit(5, ME), hit(6, ALLY), die(8, 'crash')], A, A, ALLY, 'crash', N, N, N],
  ['友軍打傷，玩家補一下，馬上掉下去', [hit(5, ALLY), hit(6, ME), die(8, 'crash')], A, A, ME, 'crash', Y, Y, Y],
  ['被自己人的高射砲擦到，還是算正在追它的玩家', [hit(5, ME), hit(6, OWN), die(8, 'crash')], A, A, ME, 'crash', Y, Y, Y],
  ['沒有人碰過，自己掉下去', [die(8, 'stall')], A, A, 0, 'stall', N, N, N],
  ['追著打，和隊友相撞當場沒了', [hit(5, ME), ram(8), die(8, 'collision')], A, A, ME, 'collision', Y, Y, Y],
  ['追著打，和隊友相撞當場沒了，看隊友', [hit(5, ME), ram(8), die(8, 'collision', B)], B, B, ME, 'collision', Y, N, Y],
  ['玩家打傷過，和隊友相撞', [hit(5, ME), ram(8), die(8.1, 'collision')], A, A, ME, 'collision', Y, Y, Y],
];
for (const [air, rows] of [[false, SHIPS], [true, PLANES]]) for (const [name, plan, who, ...want] of rows) test(`功勞總表（${air ? '飛機' : '船'}）：${name}`, () => assert.deepEqual(play(plan, who, air).row, want));

for (const hole of [8, 60]) test(`兩艘敵艦互撞，破口 ${hole} 平方公尺，自己進水沉：功勞照樣是射魚雷的玩家；事件寫得出撞的是誰`, () => {
  const { row, ev } = play([fish(5, ME), ram(20, A, B, hole)]), l = of(ev, 'life'), h = of(ev, 'hit').filter(e => e.cause === 'ram');
  assert.deepEqual(row, [B, ME, 'ram', Y, N, Y]); if (hole === 8) assert.ok(l[0].step > (20 + 30) * 60, String(l[0].step)); assert.deepEqual(h.map(e => [e.target, e.by, e.credit]).sort(), [[A, B, ME], [B, A, ME]]);
});
test('撞上以後存檔、還原再接著跑：功勞、距離與角度都還在', () => {
  const plan = [hit(4, ME), fish(5, ME), ram(20), die(105, 'ram')]; assert.deepEqual(play(plan, A, false, {}, 60).row, [B, ME, 'ram', Y, Y, Y]); assert.deepEqual(play([hit(4, ME), die(60, 'aground')], A, false, {}, 30).row, [A, ME, 'aground', Y, Y, Y]);
});
test('撞擊不算玩家「打中」，也不算玩家誤傷；敵艦互撞不說成玩家打到自己人', () => {
  const goal = { win: { t: 119 }, stars: [{ win: true }, { hit: { group: 'a', by: 'player', atLeast: 1 } }, { 'no-friendly-fire': {} }], hold: false }, { ev, r } = play([fish(5, ME), ram(20), die(105, 'flood')], A, false, { goal });
  assert.deepEqual([r.stars[1].ok, r.stars[2].ok], [false, true]); assert.deepEqual(of(ev, 'friendly-hit').map(e => [e.by, e.credit, e.hand]).sort(), [[A, A, undefined], [B, B, undefined]]);
});
