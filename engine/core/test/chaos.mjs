// 亂數測試：把打中、點火、魚雷、撞擊、擦撞、爆炸波及、沒有人打的爆炸、自己出事混在一起排，每一種經過用三種單位編號順序各演一次。
// 要的：不丟例外；誰打的、算誰的、為什麼、星星、輸贏三次都一樣。種子固定，紅了照印出來的號碼重演一定一樣。
// 用法：node engine/core/test/chaos.mjs [幾種，沒寫 4000] [從第幾號起，沒寫 0]　平常檢查跑短的（chaos.test.js），每日全套跑長的
import { fileURLToPath } from 'node:url';
import { next, stream } from '../rng.js';
import { act, A, B, C, ALLY, OWN, ME, ORDERS } from './stage.js';

const HOW = ['', 'flood', 'capsize', 'break', 'magazine', 'ram', 'collision', 'aground', 'fire', 'burn', 'cook-off'], AIR = ['', 'ram', 'collision', 'crash', 'stall', 'fire'], END = 17;
/** 第幾號的經過。時間只挑四個，好讓事情常常擠在同一步、差一步、差幾秒 @param {number} seed */
export function story(seed) {
  const g = stream(seed, 'chaos'), roll = (/** @type {number} */ n) => Math.floor(next(g) * n), pick = (/** @type {readonly any[]} */ l) => l[roll(l.length)], air = roll(4) === 0;
  const when = [2 + roll(3), 5 + roll(3), 8 + roll(4), 12 + roll(3)], used = new Set(), at = () => pick(when) + pick([0, 0, 0, 1, 2]) / 60, ship = () => pick([A, A, B, B, C]), other = (/** @type {number} */ x) => pick([A, B, C].filter(i => i !== x)), plan = /** @type {any[]} */ ([]), events = /** @type {any[]} */ ([]);
  for (let i = 0, n = 3 + roll(8); i < n; i++) {
    const t = at(), x = ship(), k = pick(['hit', 'hit', 'hit', 'fish', 'ram', 'ram', 'into', 'into', 'blast', 'blast', 'boom', 'doom']);
    if (k === 'hit' || k === 'fish') {
      const who = pick([ME, ME, ALLY, OWN]), s = Math.round(t * 60); if (who === ME) { if ([...used].some(u => Math.abs(u - s) < 8)) continue; used.add(s); }
      if (k === 'hit') plan.push([t, 'hit', [who, x, pick([0, 0, 60, -60, -20]), roll(3) ? 0 : 1]]); else if (!air) plan.push([t, 'fish', [who, x, 2 + roll(12)]]);
    } else if (k === 'ram') plan.push([t, 'ram', [x, other(x), pick([0, 0, 1, 8])]]); else if (k === 'into') plan.push([t, 'into', [x, other(x), pick([1, 1, 2, 9])]]);
    else if (k === 'blast') plan.push([t, 'blast', [x, pick([x, other(x), other(x)]), pick([1, 1, 5])]]); else if (k === 'doom') plan.push([t, 'doom', x]);
    else events.push({ id: 'x' + i, when: { t }, do: pick([{ blast: { at: 'abc'[x - 1], power: pick([1, 5]), radiusM: 80 } }, { zone: 'abc'[x - 1], set: air ? { wing: 'destroyed' } : { [pick(['bridge', 'aa-1', 'engine', 'turret-a'])]: 'destroyed' } }]) });
  }
  for (const x of [A, B, C]) if (roll(3)) plan.push([at(), 'die', [x, pick(air ? AIR : HOW)]]);
  for (const x of new Set(plan.filter(p => p[1] === 'doom').map(p => p[2]))) plan.push([16, 'die', [x, '']]);   // 沒救了的最後要沉，不然一直等
  return { air, events, plan: plan.sort((a, b) => a[0] - b[0]), cut: roll(5) ? 0 : pick(when) };
}
/** 演一次，把編號換回誰是誰 @param {ReturnType<typeof story>} s @param {readonly number[]} order */
function told(s, order) {
  const name = { [A]: 'a', [B]: 'b', [C]: 'c' }, stars = [A, B, C].flatMap(x => [{ [s.air ? 'shoot-down' : 'sink']: { group: name[x], by: 'player', atLeast: 1 } }, { [s.air ? 'shoot-down' : 'sink']: { group: name[x], by: 'player', atLeast: 1, withinM: 400 } }]);
  const { ev, r, back } = act(s.plan, A, s.air, { order, cut: s.cut, dry: true, more: { events: s.events, goal: { win: { any: stars.slice(0, 1) }, stars, hold: false }, endWhen: { t: END } } });
  const row = (/** @type {any} */ e) => [e.step, e.kind, back(e.who ?? 0), back(e.target ?? 0), back(e.by ?? 0), back(e.credit ?? 0), e.cause ?? '', e.weapon ?? '', !!e.hand, e.data?.life ?? e.data?.zone ?? '', e.data?.state ?? ''].join(' ');
  return { ev: ev.filter((/** @type {any} */ e) => ['hit', 'miss', 'life', 'zone', 'ignite', 'forced-turn', 'friendly-hit', 'sink-verdict', 'blast', 'leave'].includes(e.kind)).map(row).sort(), end: [r.outcome, ...r.stars.map((/** @type {any} */ x) => x.ok), ...r.units.map((/** @type {any} */ u) => [u.group, u.life, back(u.by ?? 0), back(u.credit ?? 0)].join(' ')).sort()] };
}
/** 演 `count` 種，回傳哪幾種不對 @param {number} from @param {number} count @returns {{ bad: { seed: number, why: string }[], same: number, dead: number }} `same`＝有兩件以上擠在同一步的幾種；`dead`＝有算出功勞的幾種 */
export function chaos(from, count) {
  const out = { bad: /** @type {{ seed: number, why: string }[]} */ ([]), same: 0, dead: 0 };
  for (let seed = from; seed < from + count; seed++) {
    const s = story(seed), steps = s.plan.map(p => Math.round(p[0] * 60)); if (new Set(steps).size < steps.length) out.same++;
    try {
      const all = ORDERS.map(o => told(s, o)); if (all[0].ev.some(l => l.includes(' life '))) out.dead++;
      for (let i = 1; i < all.length; i++) { const a = all[0], b = all[i], k = a.ev.findIndex((l, n) => l !== b.ev[n]); if (k >= 0 || a.ev.length !== b.ev.length || a.end.join() !== b.end.join()) { out.bad.push({ seed, why: `編號順序 ${ORDERS[i].join()} 不一樣：${a.ev[k] ?? a.end.join()}　｜　${b.ev[k] ?? b.end.join()}` }); break; } }
    } catch (e) { out.bad.push({ seed, why: String(/** @type {Error} */ (e).stack).split('\n').slice(0, 3).join(' ') }); }
  }
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [n = 4000, from = 0] = process.argv.slice(2).map(Number), { bad, same, dead } = chaos(from, n);
  console.log(`亂數功勞測試：${n} 種（第 ${from} 號起）× ${ORDERS.length} 種編號順序，${same} 種有事情擠在同一步，${dead} 種有誰沒了；不對的 ${bad.length} 種`);
  for (const b of bad.slice(0, 10)) console.log(`第 ${b.seed} 號：${b.why}\n　重演：node engine/core/test/chaos.mjs 1 ${b.seed}`); process.exitCode = bad.length ? 1 : 0;
}
