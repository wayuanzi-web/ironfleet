// 一個爆炸在這個距離聽起來是哪幾層、各多大聲、多悶。純函式：不碰聲音環境，也不記任何東西。
import { RECIPES, SETS, bigger, recipeOf } from './recipes.js';
/** @typedef {import('../director/types.js').Hear} Hear */
/**
 * `late`＝比第一聲晚幾秒；`cut`＝高於幾赫茲的濾掉；`part`＝哪一層（one＝只有一聲的）
 * @typedef {{ id: string, part: 'crack' | 'body' | 'bits' | 'tail' | 'one', gain: number, pitch: number, late: number, cut: number }} Layer
 * @typedef {{ name: string, S: number, wet: boolean, sunk: boolean, air: boolean, mat?: string, plumeM: number, waitSec: number, periodSec: number }} Noise
 */
const { exp, max, min, sqrt } = Math;
const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => min(b, max(a, v));
/** 從 a 到 b，1 慢慢變 0 */
const down = (/** @type {number} */ d, /** @type {number} */ a, /** @type {number} */ b) => clamp((b - d) / (b - a), 0, 1);

/** 高音先被空氣吃掉：這個距離高於幾赫茲就聽不到 @param {number} d @param {Hear} k */
export const cutoff = (d, k) => k.cutHz[0] + k.cutHz[1] * exp(-d / k.cutM);
/** 水下爆炸聽得出「喀、咚」兩聲的，最少隔幾秒 */
const GAP = 0.08;

/**
 * @param {Noise} n @param {number} d 幾公尺外 @param {boolean} wetEar 聽的人在水下 @param {Hear} k
 * @returns {Layer[]} 重要的排前面，名額不夠從後面拿掉
 */
export function layersOf(n, d, wetEar, k) {
  const id = recipeOf(n.name, n.S), set = SETS[id]; if (!id) return [];
  const big = bigger(n.name, n.S), loud = clamp(big ** 0.3, 0.75, 1.25), pitch = clamp(big ** -0.12, 0.85, 1.18), cut = cutoff(d, k);
  const one = (/** @type {string} */ id, /** @type {Layer['part']} */ part, gain = 1, late = 0, max = Infinity) => ({ id, part, gain: gain * loud, pitch, late, cut: min(cut, max) });
  if (wetEar && set) {
    // 水下聽水面上的：很悶的一聲。水下聽水下的：先是衝擊波，氣泡縮回來再一聲
    if (!n.sunk) return [one(id, 'body', 0.5, 0, k.dullHz)];
    return [one('fx-click', 'crack'), one('fx-thump', 'body', 1, max(GAP, n.periodSec))];
  }
  if (!set) return [one(id, 'one')];
  const [near, far] = k.zoneM, mid = down(d, near, far), out = [one(id, 'body', d < far ? 0.75 + 0.25 * mid : 0.75 - 0.4 * (1 - down(d, far, far * 2.5)), 0, n.sunk ? 1200 : Infinity)];
  if (set.crack && mid > 0) out.push(one(set.crack, 'crack', mid ** 1.5 * (n.sunk ? 0.3 : 1)));
  out.splice(mid > 0.5 ? out.length : 1, 0, one(set.tail, 'tail', 0.5 + 0.5 * (1 - mid), 0.05, k.tailHz));   // 近的裂比尾要緊，遠的反過來
  const close = down(d, near * 0.7, near);
  if (set.bits && close > 0 && !n.air) {
    // 水要等水柱塌下來才落；鋼片、土塊飛一下就掉
    if (n.wet) { if (n.plumeM > 3) out.push(one('fx-bits-water', 'bits', close, n.waitSec + 1.65 * sqrt(2 * n.plumeM / 9.8))); }
    else out.push(one(n.mat === 'steel' || n.mat === 'none' || !n.mat ? 'fx-bits-steel' : 'fx-bits-dirt', 'bits', close, 0.15));
  }
  return out.filter(l => l.gain > 0.03);
}
/** 一層佔著名額幾秒：寧可多算一點，才不會超過底座的名額 @param {Layer} l */
export const secOf = l => (RECIPES[l.id].sec ?? 1.5) / min(1, l.pitch) + l.late + 0.1;

/** 快要爆了：嘶聲越來越急、音越來越高，最後 0.3 秒安靜。`left`＝還剩幾秒 @param {number} left @returns {{ gain: number, pitch: number }} */
export function fuse(left) { if (left <= 0.3) return { gain: 0, pitch: 1.6 }; const a = down(left, 5, 15), b = down(left, 1, 5); return { gain: 0.25 + 0.35 * a + 0.4 * b, pitch: 1 + 0.15 * a + 0.45 * b }; }
/** 打中的結果 → 提示音；近失不響 @type {Readonly<Record<string, string>>} */
export const MARKS = { burst: 'hit', pen: 'pen', through: 'pen', 'no-pen': 'no-pen', ricochet: 'no-pen', dud: 'dud' };
