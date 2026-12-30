// 彈和單位的分格：每一步把打得到的單位放進地面的格子，一枚彈只比自己那一格裡的。只是先篩一遍，比出來的和全部比一次一字不差。
/** 一格多寬；彈一步最多飛幾公尺（再快的就全部比）；離多近算擦過 */
const CELL = 512, STEP = 60, GRAZE = 50, WIDE = 8192, HALF = 4096;
const at = (/** @type {number} */ v) => Math.min(HALF - 1, Math.max(-HALF, Math.floor(v / CELL)));
/** 彈少的時候直接全部比還比較快 */
export const FEW = 6;

export function makeGrid() {
  const cells = /** @type {Map<number, import('./roster.js').Unit[]>} */ (new Map()), used = /** @type {import('./roster.js').Unit[][]} */ ([]), none = /** @type {import('./roster.js').Unit[]} */ ([]);
  let all = /** @type {readonly import('./roster.js').Unit[]} */ (none), on = false;
  return {
    /** 這一步單位在哪裡。名單的先後照編號，同一刻碰到兩個時挑的才一樣 @param {readonly import('./roster.js').Unit[]} units @param {number} shots 有幾枚彈 */
    fill(units, shots) {
      all = units; on = shots > FEW; for (const l of used) l.length = 0; used.length = 0; if (!on) return; if (cells.size > 4000) cells.clear();
      for (const u of units) {
        if (!u.entered || u.left !== null || u.body.rest === 'settled') continue;
        const b = u.body, r = b.reach + STEP + GRAZE + Math.hypot(b.pos[0] - b.prevPos[0], b.pos[1] - b.prevPos[1], b.pos[2] - b.prevPos[2]), x1 = at(b.pos[0] + r), z1 = at(b.pos[2] + r);
        for (let x = at(b.pos[0] - r); x <= x1; x++) for (let z = at(b.pos[2] - r); z <= z1; z++) { const k = (x + HALF) * WIDE + z + HALF; let l = cells.get(k); if (!l) cells.set(k, l = []); if (!l.length) used.push(l); l.push(u); }
      }
    },
    /** 這一枚要比哪幾個 @param {readonly number[]} pos @param {number} step 這一步飛了幾公尺 */
    by(pos, step) { return !on || !(step <= STEP) ? all : cells.get((at(pos[0]) + HALF) * WIDE + at(pos[2]) + HALF) ?? none; },
  };
}
