// 船上的火：每半秒算一次。火勢漲到頂再慢慢退，燒的那一區一直扣；有狀態弱點的（機庫掛著彈、甲板停著飛機）燒更旺，過一陣子往下一區炸過去；燒到油槽、彈藥庫就交給浮沉算殉爆。
import { setZone } from '../core/damage.js';
import { dice } from './guns.js';
/** @typedef {ReturnType<typeof import('./flood/index.js').makeFlood>} FloodKit */
/** 一區的火：燒了幾秒；每一種狀態弱點再幾秒往下燒，−1＝已經燒過去 @typedef {{ sec: number, due: (number | null)[] }} Blaze */

/** 幾秒算一次 */
export const BEAT = 0.5;
/** 全〔預設值〕：漲到頂要幾秒、退光要幾秒、沒有可燃物的燒幾秒、每多一份可燃物多燒幾秒；最旺的火幾秒燒光一區 */
const RISE = 30, FADE = 40, BURN = 60, MORE = 60, GUT = 90;
/** 火勢的頂：最少多少、那一區多容易燒加多少、每一份可燃物加多少〔預設值〕 */
const LOW = 0.25, EASY = 0.35, EACH = 0.2;
/** 炸到下一區：扣那一區幾成、剛燒起來多旺、給旁邊的船多大一下〔預設值〕 */
const LEAP = { frac: 0.6, fire: 0.6, kg: 900, hurt: { power: 40, radiusM: 60, igniteP: 0.2 } };
/** 全船剩不到幾成還在燒，火就不再退、每幾秒燒穿一處船殼、一處幾平方公尺〔預設值〕 */
const HULK = { left: 0.35, sec: 8, m2: 1.2 };
/** 船體檔沒寫狀態弱點的，照那一種分區給〔預設值〕：掛彈的機庫往別的機庫與油槽燒；只停飛機的燒久一點；甲板停著飛機的往機庫燒 */
const KIND = /** @type {Record<string, { if: Record<string, any>, fuel: number, next: string[] }[]>} */ ({
  hangar: [{ if: { hangar: 'armed' }, fuel: 3, next: ['hangar', 'fuel'] }, { if: { hangar: 'planes' }, fuel: 1, next: [] }],
  flightdeck: [{ if: { parked: 1 }, fuel: 2, next: ['hangar'] }],
});
const DELAY = [20, 60];
/** 每一區的狀態弱點，一種船只算一次 @param {readonly any[]} zones @returns {{ z: any, when: { if: Record<string, any>, fuel: number, chain: readonly string[], delay: readonly number[] }[] }[]} */
export const weak = zones => zones.map(z => ({ z, when: (z.whenState?.length ? z.whenState.map((/** @type {any} */ w) => ({ if: w.if, fuel: w.fuel ?? 0, chain: w.chain ?? [], delay: w.delaySec ?? DELAY }))
  : (KIND[z.kind] ?? []).map(w => ({ if: w.if, fuel: w.fuel, chain: zones.filter(x => x !== z && w.next.includes(x.kind)).map(x => x.zone), delay: DELAY }))) }));
/** 船現在合不合那個條件：機庫的樣子、甲板上至少停幾架、載什麼、有沒有電 @param {any} s @param {Record<string, any>} c */
const fits = (s, c) => Object.entries(c).every(([k, v]) => k === 'parked' ? s.parked >= v : k === 'power' ? s.power === (v === true || v === 'on') : k === 'cargo' ? (s.spec.cargo ?? 'none') === v : [v].flat().includes(s[k]));

/** @param {FloodKit} flood @param {any} s */
export function burn(flood, s) {
  let hot = 0; const W = s.K.weak;
  for (const { z, when } of W) {
    const a = s.zones[z.zone]; if (!(a.fire > 0)) { if (s.blaze[z.zone]) delete s.blaze[z.zone]; continue; } hot++;
    const b = s.blaze[z.zone] ??= { sec: 0, due: when.map(() => null) }; b.sec += BEAT; let fuel = z.fuel ?? 0; const top = z.at ? z.at[1] + (z.size?.[1] ?? 0) / 2 : z.y1 ?? 1;
    if (s.pos[1] + top < 0 && s.sunkM > 1) { a.fire = 0; continue; }   // 泡在水裡就熄
    when.forEach((/** @type {any} */ w, /** @type {number} */ i) => {
      if (!fits(s, w.if)) return; fuel += w.fuel; if (!w.chain.length) return;
      if (b.due[i] === null) b.due[i] = b.sec + w.delay[0] + (w.delay[1] - w.delay[0]) * dice(s.guns); else if (b.due[i] >= 0 && b.sec >= b.due[i]) { b.due[i] = -1; leap(flood, s, z, w.chain); }
    });
    const peak = Math.min(1, LOW + EASY * (z.fire ?? 0) + EACH * fuel); a.fire = b.sec < BURN + MORE * fuel || s.left < HULK.left ? Math.min(peak, a.fire + peak * BEAT / RISE) : a.fire - BEAT / FADE; if (a.fire < 0.01) { a.fire = 0; continue; }
    if (a.state !== 'destroyed') { a.hp = Math.max(0, a.hp - a.fire * z.hp * BEAT / GUT); a.hpFrac = a.hp / z.hp; if (a.hp <= 0) setZone(s.spec.zones, s.zones, z.zone, 'destroyed', s.t); }
  }
  let hp = 0, all = 0; for (const { z } of W) { hp += s.zones[z.zone].hp; all += z.hp; } s.left = all ? hp / all : 1;
  // 整艘燒成空殼：船殼一處一處燒穿，慢慢進水
  if (hot && s.left < HULK.left) { s.gut += BEAT; if (s.gut >= HULK.sec) { s.gut = 0; s.burnt = true; flood.hole(s.flood, { local: [(dice(s.guns) < 0.5 ? -1 : 1) * s.spec.size.hi[0], -1, (dice(s.guns) * 1.4 - 0.7) * s.half], areaM2: HULK.m2, kind: 'underwater' }); s.lastHit = s.t; s.look = 0; } }
}
/** 炸到下一區 @param {FloodKit} flood @param {any} s @param {any} from @param {readonly string[]} chain */
function leap(flood, s, from, chain) {
  for (const id of chain) {
    const z = s.spec.zones.find((/** @type {any} */ x) => x.zone === id), a = s.zones[id]; if (!z || a.fire > 0 || (a.state === 'destroyed' && z.kind !== 'fuel')) continue; const at = z.at ?? [0, 0, (z.z0 + z.z1) / 2];
    s.news.push({ kind: 'chain', zone: from.zone, data: { from: from.zone, to: id } }, { kind: 'blast', zone: id, data: { zone: id }, local: at, chargeKg: LEAP.kg, medium: 'inside', hurt: LEAP.hurt });
    a.hp = Math.max(0, a.hp - z.hp * LEAP.frac); a.hpFrac = a.hp / z.hp; if (a.hp <= 0) setZone(s.spec.zones, s.zones, id, 'destroyed', s.t); a.fire = LEAP.fire; s.chained = true;
    if (z.kind === 'fuel' || z.kind === 'magazine') flood.fire(s.flood, { local: [at[0], Math.max(2, at[1]), at[2]], heat: 1 });   // 水線下的艙從上面燒進去；浮沉把沒進水裡的火當熄了
  }
}
