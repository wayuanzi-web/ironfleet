// 一種船的形狀，從沉沒資料算：某一處多寬、甲板與龍骨多高、有哪些艙、哪一種船。船艙、斷口、鏡頭都問這裡，不認識任何一艘。
import { makeFlood } from '../../ship/flood/index.js';
/** @typedef {{ id: string, zn: string, kind: string, side: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, cap: number, vb: number }} Room */
/** @typedef {{ sink: any, P: any, z0: number, z1: number, lengthM: number, beamM: number, topM: number, keelM: number, lowM: number, size: number, hangar: boolean, rooms: Room[], cuts: number[], wide(z: number, y: number): number, deck(z: number): number, keel(z: number): number, section(z: number): number[][] }} Shape
 * `lowM`＝水密甲板多高（底下是機艙、彈藥庫、油槽，上面是住艙）；`size`＝和大船比有多大，零件照它縮；`hangar`＝有機庫 */
/** @type {WeakMap<any, Shape>} */ const all = new WeakMap(); /** @type {ReturnType<typeof makeFlood> | null} */ let flood = null;

/** @param {any} sink @returns {Shape} */
export function shapeOf(sink) {
  let s = all.get(sink); if (s) return s; flood ??= makeFlood({ hz: 60 }); const P = flood.kind(sink); P.init(null, []);
  const M = P.M, z0 = M.E[0], z1 = M.E[M.NS], q = [0, 0, 0, 0, 0, 0, 0], hold = (/** @type {number} */ z) => Math.max(z0, Math.min(z1, z)), at = (/** @type {number} */ z) => P.stp(hold(z), q), mid = at((z0 + z1) / 2), topM = mid[3], keelM = mid[4], low = M.C.filter((/** @type {any} */ c) => c.kind !== 'up').map((/** @type {any} */ c) => c.y1).sort((/** @type {number} */ a, /** @type {number} */ b) => a - b);
  s = { sink, P, z0, z1, lengthM: z1 - z0, beamM: sink.beamWlM, topM, keelM, lowM: Math.min(topM - .3, low[low.length >> 1] ?? 0), size: Math.max(.12, Math.min(1.2, (topM - keelM) / 20)), hangar: sink.magazines.some((/** @type {any} */ m) => m.kind === 'gas'), rooms: M.C, cuts: sink.cuts,
    wide(z, y) { const a = at(z); return y > a[3] + .01 || y < a[4] - .01 ? 0 : Math.max(0, P.half(hold(z), Math.min(y, a[3] - .01))); },
    deck: z => at(z)[3], keel: z => at(z)[4],
    /** 那一處的外框，右舷由下往上、再從左舷由上往下 */
    section(z) { const a = [...at(z)], n = 14, r = []; for (let i = 0; i <= n; i++) { const y = a[4] + (a[3] - a[4]) * i / n; r.push([Math.max(.05, P.half(hold(z), Math.min(y, a[3] - .01))), y]); } return [...r, ...r.slice().reverse().map(([x, y]) => [-x, y])]; } };
  all.set(sink, s); return s;
}
/** 固定的亂數：同一艘每次長一樣 @param {number} seed */
export const dice = seed => { let s = (seed | 0) % 2147483647 || 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
/** 沒有沉沒資料、連通用分艙都沒有的船：從長寬高湊一份通用的要用的五樣 @param {string} id @param {readonly number[]} size [寬, 高, 長] */
export function rough(id, [w, , l]) {
  const lengthM = Math.max(12, l), beamM = Math.max(2.5, Math.min(w, lengthM / 4)), draftM = Math.max(.8, Math.min(beamM * .32, lengthM * .045)), type = lengthM > 200 ? 'capital' : lengthM > 90 ? 'destroyer' : 'cargo';
  return /** @type {const} */ ({ id, lengthM, beamM, draftM, massT: lengthM * beamM * draftM * 1.025 * .58, type });
}
