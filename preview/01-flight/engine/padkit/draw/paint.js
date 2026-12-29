// 畫布的共用筆：字一律描黑邊，形狀一律先粗黑再上色，亮天暗海都看得清楚。
import { widthOf } from '../text.js';
import { COLORS } from '../style.js';
/** @typedef {CanvasRenderingContext2D} G */
/** @typedef {import('../text.js').TypeSheet & {stack: readonly string[]}} Type */

/** @param {HTMLCanvasElement} canvas @param {Type} type */
export function makePen(canvas, type) {
  const g = /** @type {G} */ (canvas.getContext('2d'));
  const font = type.stack.map((f) => (/^[\w-]+$/.test(f) ? f : `"${f}"`)).join(',');
  let now = '';
  const pen = {
    g,
    /** @param {number} w @param {number} h @param {number} ratio */
    resize(w, h, ratio) {
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      Object.assign(canvas.style, { width: `${w}px`, height: `${h}px` });
      g.setTransform(ratio, 0, 0, ratio, 0, 0); now = '';
      g.lineJoin = 'round'; g.lineCap = 'round';
    },
    /** @param {number} w @param {number} h */
    clear(w, h) { g.clearRect(0, 0, w, h); },
    /** @param {string} s @param {number} x @param {number} y 上緣 @param {number} px @param {string} color @param {CanvasTextAlign} [align] @param {number} [room] 放不下就壓窄 */
    text(s, x, y, px, color, align = 'left', room) {
      const f = `700 ${px}px ${font}`;
      if (now !== f) { g.font = f; now = f; }
      g.textAlign = align; g.textBaseline = 'middle';
      g.lineWidth = 3; g.strokeStyle = COLORS.edge; g.fillStyle = color;
      g.strokeText(s, x, y + px * 0.55, room); g.fillText(s, x, y + px * 0.55, room);
    },
    /** 這串字多寬 @param {string} s @param {number} px */
    width: (s, px) => widthOf(type, s, px),
    /** 描一條路徑：黑邊再上色 @param {string} color @param {number} [w] @param {number[]} [dash] */
    line(color, w = 2, dash = []) { g.setLineDash(dash); g.lineWidth = w + 2.5; g.strokeStyle = COLORS.edge; g.stroke(); g.lineWidth = w; g.strokeStyle = color; g.stroke(); if (dash.length) g.setLineDash([]); },
    /** @param {string} color */
    fill(color) { g.lineWidth = 2.5; g.strokeStyle = COLORS.edge; g.stroke(); g.fillStyle = color; g.fill(); },
    /** 四種形狀 @param {'circle' | 'square' | 'triangle' | 'diamond'} kind @param {number} x @param {number} y @param {number} r */
    shape(kind, x, y, r) {
      g.beginPath();
      if (kind === 'circle') g.arc(x, y, r, 0, Math.PI * 2);
      else if (kind === 'square') g.rect(x - r, y - r, r * 2, r * 2);
      else if (kind === 'triangle') { g.moveTo(x, y - r * 1.1); g.lineTo(x + r, y + r * 0.8); g.lineTo(x - r, y + r * 0.8); g.closePath(); } else { g.moveTo(x, y - r * 1.2); g.lineTo(x + r, y); g.lineTo(x, y + r * 1.2); g.lineTo(x - r, y); g.closePath(); }
    },
    /** 指向 deg 的箭頭，0＝上，順時針 @param {number} x @param {number} y @param {number} r @param {number} deg */
    arrow(x, y, r, deg) {
      const a = (deg * Math.PI) / 180, [s, c] = [Math.sin(a), Math.cos(a)];
      const p = (/** @type {number} */ u, /** @type {number} */ v) => /** @type {const} */ ([x + u * c + v * s, y + u * s - v * c]);
      g.beginPath(); g.moveTo(...p(0, r)); g.lineTo(...p(r * 0.8, -r * 0.6)); g.lineTo(...p(0, -r * 0.2)); g.lineTo(...p(-r * 0.8, -r * 0.6)); g.closePath();
    },
    /** 底板 @param {import('../marks.js').Rect} b @param {string} color */
    plate(b, color) { g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 5); g.fillStyle = color; g.fill(); },
  };
  return pen;
}
/** @typedef {ReturnType<typeof makePen>} Pen */
