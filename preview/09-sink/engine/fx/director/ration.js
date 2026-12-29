// 名額：離多遠演多細（四圈）、一秒內幾次大閃、跑不動時怎麼一步一步讓。
/** 近、中、遠、輪廓：片數剩幾成、每片放大幾倍 @type {readonly (readonly [number, number])[]} */
export const GRAIN = [[1, 1], [0.45, 1.25], [0.15, 1.7], [0.04, 2.6]];
export const RING_NAMES = ['near', 'mid', 'far', 'outline'];
/** 哪一圈：越大的效果在越遠的地方還是近圈 @param {number} distM @param {number} L 這個效果多長（公尺） @param {number} detail 畫質檔的細節倍數 @param {boolean} own 玩家親手打的、招牌的：一律近圈 @param {{ m: readonly number[], refM: number }} k @param {number} [reach] */
export function ringOf(distM, L, detail, own, k, reach = 1) { if (own) return 0; const s = L / k.refM * detail * reach; for (let i = 0; i < k.m.length; i++) if (distM < k.m[i] * s) return i; return k.m.length; }

/** 閃爍的安全：一秒內大的閃最多幾次，第幾次以後只留光斑。用真實時間算，快轉也守 @param {{ perSec: number }} k */
export function makeGlare(k) {
  let times = /** @type {number[]} */ ([]), on = /** @type {{ t: number, power: number, sec: number }[]} */ ([]), refused = 0;
  return {
    /** 可不可以再閃一次大的 @param {number} t */ ask(t) { times = times.filter(x => t - x < 1); if (times.length >= k.perSec) { refused++; return false; } times.push(t); return true; },
    /** 整個畫面亮一下 @param {number} t @param {number} power @param {number} sec */ push(t, power, sec) { on.push({ t, power, sec }); },
    /** 現在多亮 @param {number} t */ level(t) { on = on.filter(x => t - x.t < x.sec); return Math.min(1, on.reduce((m, x) => Math.max(m, x.power * (1 - (t - x.t) / x.sec)), 0)); },
    clear() { times = []; on = []; }, get stat() { return { last: times.length, refused }; },
  };
}
/** 讓路：先縮近圈的範圍，再減片數。九小步的完整版歸特-04，現在是四小步 */
export function makeKnob() {
  const steps = [{ reach: 1, many: 1 }, { reach: 0.75, many: 1 }, { reach: 0.55, many: 0.85 }, { reach: 0.4, many: 0.7 }, { reach: 0.3, many: 0.55 }]; let i = 0;
  return { id: 'fx', step: /** @type {1} */ (1), left: () => steps.length - 1 - i, give() { if (i >= steps.length - 1) return false; i++; return true; }, takeBack: () => i === 0 ? /** @type {'full'} */ ('full') : (i--, /** @type {'done'} */ ('done')), now: () => steps[i] };
}
