// 互動海面不碰畫面的那一半：開在哪裡、一格多大、第幾步、這一步推哪幾下。照「第幾步」記，所以畫面快慢、卡住、跳格，走到同一刻的結果都一樣。
const { abs, ceil, exp, floor, hypot, max, min, round, sqrt } = Math;
/** 固定一步幾秒：不照畫面的快慢走，不然會越滾越大 */
export const STEP = 1 / 60;
/** 一步最多推幾下；一格畫面最多補幾步（切到背景再回來，多的跳過、直接淡掉） */
export const HITS = 12, CATCH = 240;
/**
 * 水面往回拉的力，照波長分：短的走得慢、長的走得快，才會像深水的一圈圈，不是鼓皮。鄰近 68 格各乘一個權重，是用最小平方湊「波數」那條線湊出來的；總和是 0，所以平的水面不會自己動。`test/sea.test.js` 逐個波長核對
 * @type {readonly (readonly [number, number, number])[]} [差幾格, 差幾格, 權重]，八個方向同一個權重
 */
export const PULL = [[1, 0, -0.36631], [1, 1, -0.12342], [2, 0, 0.00897], [2, 1, 0.01159], [2, 2, -0.0254], [3, 0, -0.01548], [3, 1, -0.01347], [3, 2, 0.00664], [3, 3, -0.01341], [4, 0, -0.01223], [4, 1, -0.00029], [4, 2, -0.01896]];
/** 一個權重的八個（或四個）位置 @param {number} a @param {number} b @returns {[number, number][]} */
export const around = (a, b) => { const s = new Map(); for (const [x, y] of [[a, b], [b, a]]) for (const u of [1, -1]) for (const v of [1, -1]) s.set(`${x * u || 0},${y * v || 0}`, [x * u || 0, y * v || 0]); return [...s.values()]; };

/**
 * 對海面做一件事。長度都是公尺，`t` 是模擬的秒數。`x2`、`z2`：有給就是一條線（船身、航跡），沒給就是一點
 * `lift`＝把水面頂多高（負的是壓下去、往下吸）；`foam`、`milk` 0–1＝白沫、水下氣泡的乳青色；`dur`＝分幾秒做完
 * @typedef {{ t: number, x: number, z: number, x2?: number, z2?: number, R: number, lift?: number, foam?: number, milk?: number, dur?: number, seed?: number, floor?: number, hand?: boolean, keepSec?: number, join?: boolean, mark?: any }} Push
 */
/** 排好的一下 @typedef {{ from: number, n: number, x: number, z: number, x2: number, z2: number, R: number, dv: number, foam: number, milk: number, seed: number, top: number }} Hit */
/** @typedef {{ x: number, z: number, cell: number, size: number, floor: number, since: number, until: number, worth: number }} Win 現在開著的那一塊海面：中心、一格幾公尺、整塊多寬 */
/** @typedef {{ lift: number, waveSec: number, foamSec: number, milkSec: number, minM: number, mostM?: number, cell: readonly number[] }} SeaK */

/** 要多大的一下才推得出這麼高的水：波越長，同樣的力推得越高 @param {number} lift @param {number} R */
export const kick = (lift, R) => lift * sqrt(9.8 * 1.5 / max(R, 0.1));

/** @param {{ cells: number, k: SeaK }} o `cells`＝一邊幾格；0＝這一檔沒有互動海面 */
export function makeSteps({ cells, k }) {
  let win = /** @type {Win | null} */ (null), hits = /** @type {Hit[]} */ ([]), marks = /** @type {{ mark: any, until: number }[]} */ ([]), step = -1, wipe = false, over = /** @type {any[]} */ ([]);
  const at = (/** @type {number} */ t) => round(t / STEP);
  /** 開一塊新的。原來那一塊的泡沫交回去，改用貼花接著演 @param {Push} o @param {number} worth */
  function open(o, worth) {
    over.push(...marks.map(m => m.mark)); marks = []; hits = []; wipe = true;
    const cell = min(k.cell[1], max(k.cell[0], o.R / 3.2)); win = { x: round(o.x / cell) * cell, z: round(o.z / cell) * cell, cell, size: cells * cell, floor: o.floor ?? 0, since: o.t, until: o.t, worth };
  }
  return {
    cells, get win() { return win; },
    /**
     * 推一下。回傳有沒有收下：沒收下的（太小、太遠、在別的地方而且沒有現在這一塊要緊）改用貼花
     * @param {Push} o @param {readonly number[]} eye
     */
    push(o, eye) {
      if (!cells || !(o.R > 0) || o.R < k.minM) return false; const d = max(20, hypot(o.x - eye[0], (o.floor ?? 0) - eye[1], o.z - eye[2])), worth = o.R / d * (o.hand ? 4 : 1); if (o.R / d < 0.0025 && !o.hand) return false;
      const inside = win && max(abs(o.x - win.x), abs(o.z - win.z)) + o.R * 2 < win.size * 0.42 && o.R > win.cell * 1.1 && o.R < win.size * 0.14 && abs((o.floor ?? 0) - win.floor) < 1;
      if (!inside && o.join) return false;
      if (!inside) { if (win && o.t < win.until && worth < win.worth * 1.8 * exp(-max(0, o.t - win.since) / 12)) return false; open(o, worth); }
      const w = /** @type {Win} */ (win), top = k.mostM ?? 12, lift = max(-top, min(top, o.lift ?? 0)), n = max(1, ceil((o.dur ?? STEP) / STEP)); w.worth = max(w.worth, worth); if (!inside) w.since = o.t;
      hits.push({ from: at(o.t), n, x: o.x, z: o.z, x2: o.x2 ?? o.x, z2: o.z2 ?? o.z, R: o.R, dv: kick(lift, o.R) / n, foam: (o.foam ?? 0), milk: (o.milk ?? 0), seed: o.seed ?? 0, top: max(0.3, abs(lift)) });
      w.until = max(w.until, o.t + (o.dur ?? 0) + (o.keepSec ?? max(k.waveSec, o.foam ? k.foamSec * 3 : 0))); if (o.mark) marks.push({ mark: o.mark, until: o.mark.t + o.mark.dur }); return true;
    },
    /**
     * 走到第 `t` 秒：回傳這一格要補的每一步、各推哪幾下。`fade`＝跳過的那一段直接淡掉多少；`wipe`＝先擦乾淨
     * @param {number} t @returns {{ wipe: boolean, fade: number, steps: Hit[][] }}
     */
    advance(t) {
      const to = floor(t / STEP + 1e-6), was = step, out = { wipe, fade: 1, steps: /** @type {Hit[][]} */ ([]) }; step = to; if (!win) return { ...out, wipe: false }; wipe = false;
      if (t > win.until) { win = null; hits = []; marks = []; return { ...out, wipe: false }; }
      const n = was < 0 || to < was ? 0 : to - was, from = to - min(n, CATCH); if (n > CATCH) out.fade = exp(-(n - CATCH) * STEP / k.waveSec); if (to < was) out.wipe = true;
      for (let s = from; s < to; s++) out.steps.push(hits.filter(h => s >= h.from && s < h.from + h.n).sort((a, b) => abs(b.dv) * b.R + b.foam - abs(a.dv) * a.R - a.foam).slice(0, HITS));
      hits = hits.filter(h => h.from + h.n > to); marks = marks.filter(m => m.until > t); return out;
    },
    /** 被別處搶走時，要改用貼花接著演的泡沫 */ handed() { const l = over; over = []; return l; },
    /** 快結束時慢慢淡掉 @param {number} t */ show: t => (win ? min(1, max(0, (win.until - t) / 3)) : 0),
    clear() { win = null; hits = []; marks = []; over = []; step = -1; wipe = false; },
  };
}
/** @typedef {ReturnType<typeof makeSteps>} Steps */
