// 一個小舞台：甲、乙、丙三艘（架）加兩座砲與玩家，照寫好的「第幾秒誰做什麼」演一場。功勞總表（`blame.test.js`）與亂數測試（`chaos.js`）共用。
import assert from 'node:assert/strict';
import { open, run, of, finish } from './lab.js';
import { SPECS, ARMS, SIT, group, setup, parts, direct, BEHAVIORS } from './fakes.js';

export const T = setup().tables, quiet = { more: { ammo: {} } };
/** 誰是誰：甲（出事的）、乙（甲的隊友）、丙（玩家這邊的船）、友軍的砲、甲那邊的砲（打歪會傷到自己人）、玩家。真的單位編號看 `ORDERS` 怎麼排，預期值不跟著變 */
export const A = 1, B = 2, C = 3, ALLY = 4, OWN = 5, ME = 6;
const still = { ...SPECS.jet, hp: 900, move: [{ kind: 'fixed-wing', params: { ...SPECS.jet.move[0].params, maxSpeed: 1, accel: 0 } }] };
/** 單位編號的先後：照順序、甲乙對調、全部倒過來 */
export const ORDERS = [[A, B, C, ALLY, OWN], [B, A, C, ALLY, OWN], [OWN, ALLY, C, B, A]];
/** 甲、乙離玩家一樣遠（250 公尺），隔 500 公尺，魚雷一次只逼得到一艘 */
const X = [0, 0, 500, 250, 900, -900], ZED = [0, 0, 0, 400, 0, 0];
const gunner = { ...SPECS.post, loadouts: { default: [{ store: 'gun', count: 99 }, { store: 'fish', count: 99 }] } };
/** 電腦照情報的編號打：情報裡最靠近那一艘的。南北也要比，玩家和丙在同一條線上 */
const near = (list, who) => { const far = c => Math.hypot(c.pos[0] - X[who], c.pos[2] - ZED[who]); return [...list].sort((a, b) => far(a) - far(b))[0]?.id ?? 0; };
/** 會演戲的行為：`plan` 寫第幾秒誰做什麼；`who`＝第幾艘 */
const actor = (kind, plan, id, wounds, pop) => { const K = BEHAVIORS[kind]; return { ...K, create: d => ({ ...K.create(d), who: d.spec.who, n: 0, news: [], cause: '' }),
  step(s, c, w, i, k) { K.step(s, c, w, i, k); const n = s.n++; for (const [sec, what, x] of plan) if (Math.round(sec * 60) === n) {
    if (what === 'ram' && (s.who === x[0] || s.who === x[1])) s.news.push({ kind: 'ram', at: [0, -2, 0], data: { target: id(s.who === x[0] ? x[1] : x[0]) }, massKg: 1e6, hurt: { power: 1, holeM2: x[2] ?? 0 } });
    if (what === 'into' && s.who === x[0]) s.news.push({ kind: 'ram', at: [0, -2, 0], data: { target: id(x[1]) }, massKg: 1e6, hurt: { power: x[2], holeM2: x[3] ?? 0 } });
    if (what === 'blast' && s.who === x[0]) s.news.push({ kind: 'blast', chargeKg: 100, at: [X[x[1]], 5, ZED[x[1]]], hurt: { power: x[2] ?? 1, radiusM: 60 } });
    if (what === 'doom' && s.who === x) s.life = 'doomed'; if (what === 'die' && s.who === x[0]) { s.life = 'dying'; s.cause = x[1]; } } },
  hurt(s, d, w) { if (d.kind === 'ram') { s.hole += d.holeM2; if (pop?.who === s.who) s.news.push({ kind: 'blast', chargeKg: 100, at: [X[pop.to], 5, ZED[pop.to]], hurt: { power: 1, radiusM: 60 } }); } const r = K.hurt(s, d, w); return wounds ? { ...r, cause: wounds } : r; },
  pose(s, b) { K.pose(s, b); b.cause = s.cause; b.news.push(...s.news.splice(0)); } }; };
/** 這一發要打到誰、要不要點著哪裡：射出去以前由演的人寫好，`part` 帶著是第幾筆，同一步好幾發才不會搞混 */
let aims = /** @type {Record<string, { x: number, z: number, fire: number, lead: number, from: number }>} */ ({}); const aimOf = s => aims[s.part] ?? aims[''];
/** 一枚一定打中。甲那邊的砲是瞄丙、打到自己人（電腦不會故意打自己人） */
const hitting = { ...direct, canFire: undefined, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos, aim = aimOf(s); s.pos = [aim.x, p[1] + 40, aim.z]; s.vel = [0, -900, 0]; s.dies = 30; s.seek = { fire: aim.fire }; }, onHit: (_w, s) => ({ kind: 'blast', power: 1, radiusM: 0, igniteP: s.seek?.fire ?? 0 }) };
/** 從目標旁邊 30 公尺平行開過去，50 秒後最近（`fish` 第三格改幾秒） */
const passing = { ...parts().weapons.torpedo, canFire: undefined, spawn(_w, _a, _to, _aim, _r, s) { const aim = aimOf(s); s.pos = [aim.x + 42 * aim.from, -3, aim.lead * 20]; s.vel = [0, 0, -20]; s.dies = aim.lead * 100; } };
/**
 * 演一場。`plan` 的動作：`hit`＝［誰, 打誰, 往船尾幾公尺, 點火］、`fish`＝［誰, 打誰, 幾秒後最近, 從哪一邊過（1 或 −1）］、`ram`＝［誰, 誰, 破口］、`auto`＝［玩家, 打誰］交給自動砲手、`helm`＝交給電腦開、`into`＝［誰, 撞誰, 多重, 破口］只有一邊報、`blast`＝［誰自己爆炸, 波及誰, 多重］、`doom`＝誰、`die`＝［誰, 原因］
 * `o`：`more` 開場換哪幾格、`cut` 第幾秒存檔還原、`order` 編號怎麼排、`withinM` 第三顆星幾公尺內、`star` 第三顆星再改哪幾格、`wounds` 行為模組回報的傷法、`pop` 誰挨撞那一下爆炸、波及誰、`dry` 不會自己進水沉、`me` 玩家開場在哪
 * @returns 全部的事件、結算，和編號換回誰是誰的 `back`
 */
export function act(plan, victim = A, air = false, { more = {}, cut = 0, order = ORDERS[0], withinM = 400, me: seat = {}, role = {}, star = {}, wounds = '', pop = null, dry = false } = {}) {
  const id = who => who === ME ? 6 : order.indexOf(who) + 1, back = n => n === 6 ? ME : n ? order[n - 1] : 0, point = f => { const [, x, z, fire] = f[2], fish = f[1] === 'fish', key = String(plan.indexOf(f)); aims[key] = aims[''] = { x: X[x], z: ZED[x] + (fish ? 0 : z ?? 0), fire: fish ? 0 : fire ?? 0, lead: fish ? z ?? 50 : 50, from: fish ? fire ?? 1 : 1 }; return key; };
  aims = {};
  const fires = plan.filter(p => ['hit', 'fish', 'auto', 'helm'].includes(p[1])), S0 = BEHAVIORS.static, tab = (who, base) => ({ ...base, who });
  const post = { ...S0, create: d => ({ ...S0.create(d), who: d.spec.who, k: 0, list: [] }), think(s, q, list, ...r) { if (list.length) s.list = list; return S0.think(s, q, list, ...r); }, control(s, p, w) { const c = S0.control(s, p, w), n = s.k++; return { ...c, fire: fires.filter(f => f[2][0] === s.who && Math.round(f[0] * 60) === n).map(f => { const part = point(f); return { part, weapon: f[1] === 'fish' ? 'fish' : 'gun', contact: near(s.list, f[2][0] === OWN ? C : f[2][1]) }; }) }; } };
  const units = { ...SPECS, still: tab(ME, still), a: tab(A, air ? still : SPECS.hull), b: tab(B, air ? still : SPECS.hull), c: tab(C, air ? still : SPECS.hull), ally: tab(ALLY, gunner), own: tab(OWN, gunner) }, y = air ? 100 : 0, kind = air ? 'shoot-down' : 'sink', name = ['', 'a', 'b', 'c'][victim];
  const at = air ? [250, 200, 0] : [250, 100, 0], where = (name, side, spec, i, x) => group(name, side, spec, [X[i], i > C ? 0 : y, ZED[i]], x), GROUPS = [null, where('a', 'red', 'a', A, quiet), where('b', 'red', 'b', B, quiet), where('c', 'blue', 'c', C, quiet), where('ally', 'blue', 'ally', ALLY), where('own', 'red', 'own', OWN)], me = { by: 'player', group: name, atLeast: 1 };
  let b = open({ tables: { ...T, units, weapons: { ...ARMS, egg: ARMS.fish } }, env: { sea: 0, visibilityKm: 40, light: 1 }, groups: order.map(i => GROUPS[i]),
    roles: [{ ...setup().roles[0], unit: 'still', start: { at, hdg: -Math.PI / 2, speed: 0, ...seat }, ...role }], goal: { win: { t: 119 }, stars: [{ win: true }, { [kind]: me }, { [kind]: { ...me, withinM, aboveM: 50, angleDeg: [0, 180], ...star } }], hold: false }, endWhen: { t: 120 }, ...more }, { behaviors: { ...BEHAVIORS, surface: { ...actor('surface', plan, id, wounds, pop), ...(dry ? { float: undefined } : {}) }, 'fixed-wing': actor('fixed-wing', plan, id, wounds), static: post }, weapons: { ...parts().weapons, gun: hitting, torpedo: passing } });
  b.sit({ ...SIT, unit: ME }); const mine = fires.filter(f => f[2][0] === ME);
  const press = (/** @type {any} */ _b, /** @type {number} */ n) => { for (const f of mine) { const s = Math.round(f[0] * 60), key = f[1] === 'fish' ? 'drop.main' : 'fire.main'; if (n === s) { const zone = point(f); b.act('target.pick', { unit: id(f[2][1]), zone }); if (f[1] === 'auto' || f[1] === 'helm') { b.act('auto', f[1] === 'auto' ? 'guns' : 'helm'); continue; } b.act(key); } if (n === s + 1 && key === 'fire.main') b.act(key, undefined, true); } }, head = cut ? run(b, cut, press) : []; if (cut) b = b.core.restoreBattle(b.save(), b.rules);
  const { ev: tail, r } = finish(b, 400, press), ev = [...head, ...tail];
  return { back, id, ev, r, fires };
}
/** 演一場，核對該打中的都打中了；`row`＝出事那一艘的［by, credit, cause, 玩家的星, 400 公尺內的星, 是不是算親手］ */
export function play(plan, victim = A, air = false, o = {}) {
  const { back, id, ev, r, fires } = act(plan, victim, air, o), name = ['', 'a', 'b', 'c'][victim];
  assert.deepEqual(of(ev, 'hit').filter(e => e.cause !== 'ram' && e.cause !== 'cook-off').map(e => [back(e.by), back(e.target)]), fires.filter(f => f[1] === 'hit' || f[1] === 'auto').map(f => f[2].slice(0, 2)), '該打中的都打中了');
  const l = of(ev, 'life').find(e => e.who === id(victim)), u = r.units.find(x => x.group === name); assert.ok(l, '沒有出事'); assert.deepEqual([u.by, u.credit], [l.by, l.credit ?? null], '結算和事件寫的一樣');
  return { back, row: [back(l.by), back(l.credit ?? 0), l.cause, r.stars[1].ok, r.stars[2].ok, !!l.hand], ev, r };
}
