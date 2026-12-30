// 挨一下：分給水密（破口、火、彈藥庫）和分區。水下命中記下打在哪一舷、前後哪裡，沉法表要看；不分是哪一種武器打的。
import { spread, setZone, gapTo } from '../core/damage.js';
import { RUDDER_M } from './works.js';
import { dice } from './guns.js';
/** @typedef {ReturnType<typeof import('./flood/index.js').makeFlood>} FloodKit */
/** @typedef {import('../public.d.ts').Damage} Damage */

/** 炸壞就會倒下來的分區 */
const TOPPLE = ['bridge', 'funnel'];
/** 裝藥幾公斤以上的炸彈、飛彈才會炸穿甲板、燒到彈藥庫〔預設值〕 */
const HEAVY_KG = 40;
/** 砲彈打在水線上下幾公尺才算破口〔設計書二 9.7〕；口徑 → 破口幾平方公尺 */
const BELT = [-3, 1.5], BORE = [[127, 0.05], [203, 0.15], [356, 0.35], [460, 0.6]];
/** 破口小於幾平方公尺的不算一發水下命中〔預設值〕 */
const COUNT_M2 = 1;
/** 船身外幾公尺內還算直接打中 */
const TOUCH = 0.5;
/** 口徑幾公厘的穿甲彈打出幾平方公尺 */
const areaOf = (/** @type {number} */ mm) => { let a = BORE[0][1] * mm / BORE[0][0]; for (let i = 1; i < BORE.length; i++) if (mm > BORE[i - 1][0]) a = BORE[i - 1][1] + (BORE[i][1] - BORE[i - 1][1]) * Math.min(1, (mm - BORE[i - 1][0]) / (BORE[i][0] - BORE[i - 1][0])); return a; };
/** 離船身外框幾公尺 @param {any} spec @param {readonly number[]} p */
const outside = (spec, p) => Math.hypot(...[0, 1, 2].map(i => Math.max(0, spec.size.lo[i] - p[i], p[i] - spec.size.hi[i])));
/** 記一發水下命中；太小的不算 @param {any} s @param {readonly number[]} p @param {number} m2 */
function note(s, p, m2) { if (m2 >= COUNT_M2) s.hits.push({ side: p[0] < 0 ? -1 : 1, z: p[2] }); s.lastHit = s.t; s.look = 0; s.calm = false; }

/** @param {FloodKit} flood @param {any} s @param {Damage} d @returns {import('../public.d.ts').DamageResult} */
export function take(flood, s, d) {
  const zones = s.spec.zones ?? [], half = s.spec.size.hi[0], w = s.K.arms[d.weapon] ?? {}, torp = s.K.torpM2; if (s.life === 'dying' || s.life === 'gone') return { result: 'burst', killed: false, cause: d.cause, zones: [] };
  if (d.kind === 'underwater') return below(flood, s, d, zones, half, d.holeM2 || torp);
  const gap = outside(s.spec, d.local), direct = gap <= TOUCH;
  if (d.kind === 'ram') { if (d.holeM2 > 0) { const p = [d.local[0], Math.min(-1, d.local[1]), d.local[2]]; flood.hole(s.flood, { local: p, areaM2: d.holeM2, kind: 'underwater' }); note(s, p, d.holeM2); } return spread(zones, s.zones, d, { half }); }
  const cold = zones.map((/** @type {any} */ z) => s.zones[z.zone].fire === 0), r = spread(zones, s.zones, d, { half, roll: () => dice(s.guns) });
  if (d.kind === 'blast' && d.chargeKg >= HEAVY_KG) for (const h of r.zones) if (h.to === 'destroyed' && h.from !== 'destroyed') { const z = zones.find((/** @type {any} */ z) => z.zone === h.zone); if (TOPPLE.includes(z.kind)) s.news.push({ kind: 'collapse', zone: h.zone, local: z.at, data: { zone: h.zone } }); }
  if (!direct) { if (w.nearMiss && d.at[1] <= 3 && gap <= w.nearMiss.withinM) below(flood, s, d, zones, half, w.nearMiss.torpedoFrac * torp); return r; }
  if (r.result === 'no-pen' || r.result === 'ricochet') return r;
  const y = d.local[1], big = (d.cause === 'bomb' || d.cause === 'missile') && d.chargeKg >= HEAVY_KG, shell = d.cause === 'shell' && d.kind === 'pierce';
  if (d.holeM2 > 0 && y < s.K.deckY) { flood.hole(s.flood, { local: d.local, areaM2: d.holeM2, kind: y < 0 ? 'underwater' : 'side' }); if (y < 3) note(s, d.local, d.holeM2); }
  else if (shell && y >= BELT[0] && y <= BELT[1] && Math.abs(d.localNormal?.[0] ?? 1) > 0.5) { flood.hole(s.flood, { local: d.local, areaM2: areaOf(w.calMm ?? 0), kind: 'side' }); s.look = 0; s.calm = false; }
  else if (big) flood.hole(s.flood, { local: d.local, kind: 'deck' });
  if (big || shell) flood.strike(s.flood, { by: shell ? 'shell-ap' : d.cause, local: d.local });
  if (big && zones.some((/** @type {any} */ z, /** @type {number} */ i) => cold[i] && s.zones[z.zone].fire > 0)) flood.fire(s.flood, { local: d.local, by: /** @type {'bomb' | 'missile'} */ (d.cause) });
  return r;
}
/** 水線下炸開：開洞、記一發；在舵旁邊的把舵打卡住 @param {FloodKit} flood @param {any} s @param {Damage} d @param {readonly any[]} zones @param {number} half @param {number} m2 @returns {import('../public.d.ts').DamageResult} */
function below(flood, s, d, zones, half, m2) {
  const out = /** @type {any[]} */ ([]); if (m2 > 0) { flood.hole(s.flood, { local: d.local, areaM2: m2, kind: 'underwater' }); note(s, d.local, m2); }
  for (const z of s.K.organs.steer) if (z.kind === 'rudder' && s.zones[z.zone].state !== 'destroyed' && gapTo(z, d.local, half) < RUDDER_M) { out.push({ zone: z.zone, from: s.zones[z.zone].state, to: 'destroyed' }); setZone(zones, s.zones, z.zone, 'destroyed', s.t); }
  return { result: 'burst', killed: false, cause: d.cause, zones: out };
}
