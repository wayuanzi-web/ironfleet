// 疊在戰場上、每一格重畫的那一層：準星、提前量、航路、會不會中、瞄準鏡遮罩、標記、紅弧、羅盤帶。
import { sizeOf } from '../text.js';
import { MARK } from '../style.js';
import { SIZE } from '../marks.js';
/** @typedef {import('../index.js').Cx} Cx */
/** @typedef {import('./paint.js').Pen} Pen */
/** @typedef {Record<string, any>} P */
/** @typedef {{ up: number, down: number, left: number, right: number }} Rim 準星外圍那一圈四邊的半徑 */
/** @typedef {{ pen: Pen, cx: Cx, w: number, h: number, boxes: Record<string, import('../layout.js').Box>, t: number, rim: Rim, project: (p: import('../../public.d.ts').Vec3) => readonly [number, number] | null }} Stage */

/** 顏色的說法 → 色盤 @param {Cx} cx @param {string} [hue] */
export const tint = (cx, hue) => (hue === 'bad' ? cx.pal.danger : hue === 'ok' ? cx.pal.gold : hue === 'good' || !hue ? cx.pal.own : /** @type {Record<string, string>} */ (cx.pal)[hue] ?? cx.pal.own);
/** 點：世界座標三個數，或螢幕座標兩個數 @param {Stage} s @param {readonly number[]} p @returns {readonly [number, number] | null} */
const at = (s, p) => (p.length === 2 ? /** @type {[number, number]} */ (/** @type {unknown} */ (p)) : s.project(/** @type {import('../../public.d.ts').Vec3} */ (/** @type {unknown} */ (p))));

// —— 準星：一種樣式一個函式，中心在 x, y ——
/** @type {Record<string, (pen: Pen, x: number, y: number, c: string, p: P, s: Stage) => void>} */
const RETICLE = {
  hud(pen, x, y, c) { const { g } = pen; g.beginPath(); g.arc(x, y, 4, 0, 7); g.moveTo(x - 16, y); g.lineTo(x - 5, y); g.moveTo(x + 5, y); g.lineTo(x + 16, y); g.moveTo(x, y - 12); g.lineTo(x, y - 5); pen.line(c, 1.8); },
  iron(pen, x, y, c) { const { g } = pen; g.beginPath(); g.arc(x, y, 22, 0, 7); g.moveTo(x, y + 22); g.lineTo(x, y + 2); g.moveTo(x - 6, y); g.lineTo(x + 6, y); pen.line(c, 2); },
  reflector(pen, x, y, c) { const { g } = pen; g.beginPath(); g.arc(x, y, 26, 0, 7); for (const a of [0, 1, 2, 3]) { const [u, v] = [Math.cos((a * Math.PI) / 2), Math.sin((a * Math.PI) / 2)]; g.moveTo(x + u * 26, y + v * 26); g.lineTo(x + u * 18, y + v * 18); } g.moveTo(x + 1.5, y); g.arc(x, y, 1.5, 0, 7); pen.line(c, 1.8); },
  telescope(pen, x, y, c) { const { g } = pen; g.beginPath(); g.moveTo(x - 60, y); g.lineTo(x + 60, y); g.moveTo(x, y - 40); g.lineTo(x, y + 60); for (let i = -4; i <= 4; i++) if (i) { g.moveTo(x + i * 12, y - 4); g.lineTo(x + i * 12, y + 4); } pen.line(c, 1.4); },
  bombsight(pen, x, y, c) { const { g } = pen; g.beginPath(); g.moveTo(x - 70, y); g.lineTo(x + 70, y); g.moveTo(x, y - 60); g.lineTo(x, y + 60); g.moveTo(x + 14, y); g.arc(x, y, 14, 0, 7); pen.line(c, 1.6); },
  bombline(pen, x, y, c) { const { g } = pen; g.beginPath(); g.moveTo(x - 70, y); g.lineTo(x + 70, y); g.moveTo(x - 40, y + 14); g.lineTo(x + 40, y + 14); g.moveTo(x, y - 30); g.lineTo(x, y + 30); pen.line(c, 1.8); },
  notch(pen, x, y, c) { const { g } = pen; g.beginPath(); g.moveTo(x - 34, y + 18); g.lineTo(x - 8, y + 18); g.lineTo(x, y + 4); g.lineTo(x + 8, y + 18); g.lineTo(x + 34, y + 18); g.moveTo(x, y - 6); g.lineTo(x, y - 26); pen.line(c, 2.4); },
  periscope(pen, x, y, c) { const { g } = pen; g.beginPath(); g.moveTo(x - 78, y); g.lineTo(x + 78, y); g.moveTo(x, y - 62); g.lineTo(x, y + 62); for (let i = -6; i <= 6; i++) { const l = i % 2 ? 4 : 8; g.moveTo(x + i * 12, y - l); g.lineTo(x + i * 12, y + l); g.moveTo(x - l, y + i * 10); g.lineTo(x + l, y + i * 10); } pen.line(c, 1.2); },
  binocular(pen, x, y, c) { const { g } = pen; g.beginPath(); for (let i = -5; i <= 5; i++) { const l = i % 5 ? 4 : 9; g.moveTo(x + i * 16, y); g.lineTo(x + i * 16, y - l); } g.moveTo(x - 80, y); g.lineTo(x + 80, y); pen.line(c, 1.4); },
  gunsight(pen, x, y, c) { const { g } = pen; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 6, y + 3); g.lineTo(x - 6, y + 3); g.closePath(); for (const i of [-3, -2, -1, 1, 2, 3]) { g.moveTo(x + i * 18, y + 3); g.lineTo(x + i * 18, y - (i % 2 ? 4 : 7)); } g.moveTo(x, y + 10); g.lineTo(x, y + 46); for (const i of [1, 2, 3]) { g.moveTo(x - 5, y + 10 + i * 11); g.lineTo(x + 5, y + 10 + i * 11); } pen.line(c, 1.6); },
  director(pen, x, y, c) { const { g } = pen; g.beginPath(); for (const i of [-1, 1]) { g.moveTo(x + i * 34, y - 12); g.lineTo(x + i * 44, y - 12); g.lineTo(x + i * 44, y + 12); g.lineTo(x + i * 34, y + 12); } g.moveTo(x + 3, y); g.arc(x, y, 3, 0, 7); pen.line(c, 2); },
  ring(pen, x, y, c) { const { g } = pen; g.beginPath(); for (const r of [14, 30]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } g.moveTo(x - 38, y); g.lineTo(x - 30, y); g.moveTo(x + 30, y); g.lineTo(x + 38, y); g.moveTo(x, y - 38); g.lineTo(x, y - 30); g.moveTo(x + 1.5, y); g.arc(x, y, 1.5, 0, 7); pen.line(c, 1.8); },
  rifle(pen, x, y, c, p) { const { g } = pen, r = 6 + Math.min(30, p.spread ?? 6); g.beginPath(); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + u * r, y + v * r); g.lineTo(x + u * (r + 9), y + v * (r + 9)); } pen.line(c, 2); },
};
export const RETICLES = Object.keys(RETICLE);

/** @param {Stage} s @param {P} p `style` 沒給用座位檔第一種；`at` 沒給在正中間；`lights` 投放三燈 */
export function reticle(s, p) {
  const { pen, cx, w, h } = s, spot = p.at ? at(s, p.at) : /** @type {const} */ ([w / 2, h / 2]);
  if (!spot || p.hide) return;
  const [x, y] = spot, c = tint(cx, p.hue);
  if (p.fog) pen.g.globalAlpha = Math.max(0.35, 1 - p.fog * 0.6);
  (RETICLE[p.style] ?? RETICLE.hud)(pen, x, y, c, p, s);
  pen.g.globalAlpha = 1;
  if (p.spread && p.style !== 'rifle') { pen.g.beginPath(); pen.g.arc(x, y, p.spread, 0, 7); pen.line(c, 1.2, [4, 5]); }
  // 三燈：速度、高度、角度。好＝實心圓，不好＝空心三角，指往該去的方向
  const lights = p.lights ? ['speed', 'alt', 'angle'].filter((k) => k in p.lights) : [];
  const px = sizeOf(cx.type, 'num', cx.scale);
  lights.forEach((k, i) => {
    const v = p.lights[k], lx = x - ((lights.length - 1) / 2 - i) * 52, ly = h / 2 + 30, ok = v === 'ok';
    if (ok) { pen.shape('circle', lx, ly, 5); pen.fill(cx.pal.own); } else { pen.arrow(lx, ly, 7, v === 'low' ? 0 : 180); pen.fill(cx.pal.danger); }
    pen.text(cx.say(`hud.light.${k}`), lx, ly + 8, px, ok ? cx.pal.own : cx.pal.danger, 'center');
  });
}
/** 提前量：`style` ring 圈、diamond 菱形、ship 影子船。`err` 不確定的範圍（像素） @param {Stage} s @param {P} p */
export function lead(s, p) {
  const spot = at(s, p.at);
  if (!spot) return;
  const { pen, cx } = s, g = pen.g, [x, y] = spot, c = tint(cx, p.hue ?? 'ok');
  if (p.from) { const f = at(s, p.from); if (f) { g.beginPath(); g.moveTo(f[0], f[1]); g.lineTo(x, y); pen.line(c, 1.2, [3, 5]); } }
  if (p.style === 'ship') { g.beginPath(); g.moveTo(x - 22, y); g.lineTo(x + 24, y); g.lineTo(x + 17, y + 7); g.lineTo(x - 18, y + 7); g.closePath(); g.moveTo(x - 6, y); g.lineTo(x - 6, y - 9); g.lineTo(x + 6, y - 9); g.lineTo(x + 6, y); pen.line(c, 1.5, [4, 3]); } else { pen.shape(p.style === 'diamond' ? 'diamond' : 'circle', x, y, 9); pen.line(c, 2); }
  if (p.err > 12) { g.beginPath(); g.arc(x, y, p.err, 0, 7); pen.line(c, 1, [2, 6]); }
  if (p.sec !== undefined) pen.text(cx.say('hud.sec', { t: p.sec }), x, y + 12 + (p.err > 12 ? p.err : 0), sizeOf(cx.type, 'num', cx.scale), c, 'center');
}
/** 會不會中：準星區下面一行；有三燈時再往下讓 @param {Stage} s @param {P} p @param {number} i 第幾行 @param {boolean} [lit] 有沒有三燈 */
export function odds(s, p, i, lit) {
  const px = sizeOf(s.cx.type, 'hint', s.cx.scale);
  s.pen.text(s.cx.say(p.text, p.args), s.w / 2, s.h / 2 + (lit ? 40 + sizeOf(s.cx.type, 'num', s.cx.scale) : 44) + i * (px + 4), px, tint(s.cx, p.hue ?? 'ok'), 'center', 260);
}
/** 一串點連起來：route 航路帶、weapon 武器線、fan 扇形（第一點是頂點）、line 投彈線、rings 彈著圈、gates 進場門、angle 撞擊角。`sure`＝可信到第幾點，後面畫虛線 @param {Stage} s @param {P} p */
export function path(s, p) {
  const { pen, cx } = s, g = pen.g, c = tint(cx, p.hue ?? (p.kind === 'route' ? 'good' : 'ok'));
  const pts = /** @type {(readonly number[])[]} */ (p.points).map((q) => at(s, q));
  const r = p.r ?? 14;
  if (p.kind === 'rings') { pts.forEach((q) => { if (q) { g.beginPath(); g.ellipse(q[0], q[1], r, r * 0.45, 0, 0, 7); pen.line(c, 2, [6, 4]); } }); return; }
  if (p.kind === 'gates') { pts.forEach((q, i) => { if (q) { const k = r * (1 - (i / pts.length) * 0.6); g.beginPath(); g.rect(q[0] - k, q[1] - k * 0.7, k * 2, k * 1.4); pen.line(c, i ? 1.4 : 2.4); } }); return; }
  if (p.kind === 'fan') { const [o, ...rest] = pts; if (!o) return; g.beginPath(); for (const q of rest) if (q) { g.moveTo(o[0], o[1]); g.lineTo(q[0], q[1]); } pen.line(c, 1.6, [7, 5]); return; }
  if (p.kind === 'angle') { // 撞擊角：越接近直角越綠
    const q = pts[0];
    if (!q) return;
    const ok = p.deg >= (p.ok ?? 60);
    g.beginPath(); g.moveTo(q[0] - 26, q[1]); g.lineTo(q[0] + 26, q[1]); const a = (p.deg * Math.PI) / 180; g.moveTo(q[0], q[1]); g.lineTo(q[0] - Math.cos(a) * 30, q[1] + Math.sin(a) * 30); pen.line(tint(cx, ok ? 'good' : 'bad'), 2);
    pen.text(cx.say('hud.deg', { n: Math.round(p.deg) }), q[0] + 6, q[1] + 6, sizeOf(cx.type, 'num', cx.scale), tint(cx, ok ? 'good' : 'bad'));
    return;
  }
  const sure = p.sure ?? pts.length;
  for (const [from, to, dash] of /** @type {const} */ ([[0, sure, []], [sure - 1, pts.length, [5, 6]]])) {
    g.beginPath();
    let on = false, n = 0;
    for (let i = Math.max(0, from); i < to; i++) { const q = pts[i]; if (!q) { on = false; continue; } if (on) { g.lineTo(q[0], q[1]); n++; } else g.moveTo(q[0], q[1]); on = true; }
    if (n) pen.line(c, p.width ?? (p.kind === 'route' ? 3 : 2), [...dash]);
  }
}
/** 瞄準鏡：圓的或方的遮罩，進出 0.2 秒 @param {Stage} s @param {P} p @param {number} k 0–1 開了多少 */
export function scope(s, p, k) {
  if (k <= 0) return;
  const { pen, w, h, cx } = s, g = pen.g, r = (h / 2 - 4) * (1.6 - 0.6 * k);
  g.beginPath(); g.rect(0, 0, w, h);
  if (p.mask === 'rect') g.roundRect(w / 2 - r * 1.35, h / 2 - r * 0.9, r * 2.7, r * 1.8, 16); else { g.moveTo(w / 2 + r, h / 2); g.arc(w / 2, h / 2, r, 0, 7); }
  g.globalAlpha = 0.82 * k; g.fillStyle = cx.pal.mask; g.fill('evenodd');
  if (p.fog) { g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.globalAlpha = Math.min(0.75, p.fog * 0.75); g.fillStyle = cx.pal.fog; g.fill(); }
  g.globalAlpha = 1;
  if (p.zoom) pen.text(cx.say('hud.zoom', { n: Math.round(p.zoom * 10) / 10 }), w / 2 + 48, h / 2 + 10, sizeOf(cx.type, 'num', cx.scale), cx.pal.ink);
}

/** @param {Stage} s @param {import('../marks.js').Mark[]} list */
export function marks(s, list) {
  const { pen, cx, w, h } = s, g = pen.g, px = sizeOf(cx.type, 'num', cx.scale);
  // 不急的先畫，急的蓋在上面
  for (const m of [...list].reverse()) {
    if (m.tier === 'edge') { const [x, y] = rim(s, m.deg, 0.25); pen.arrow(x, y, 8, m.deg); pen.fill(cx.pal.target); if (m.main) { pen.shape('square', x, y, 11); pen.line(cx.pal.target, 1.4); } continue; }
    if (m.tier === 'ally') { pen.shape(MARK.ally, m.x, m.y, SIZE.ally); pen.line(cx.pal.ally, 1.8); continue; }
    const hot = m.sec !== null, c = m.c.level === 'unknown' ? cx.pal.unknown : m.target || m.main ? cx.pal.target : hot ? cx.pal.danger : cx.pal.target;
    if (m.c.level === 'unknown') { pen.text('?', m.x, m.y - px * 0.7, px * 1.4, c, 'center'); if (m.tier === 'simple') continue; }
    if (m.tier === 'simple') { pen.shape(MARK.danger, m.x, m.y - 10, SIZE.simple); if (hot) pen.fill(cx.pal.danger); else pen.line(cx.pal.danger, 1.6); continue; }
    const r = m.main ? SIZE.main : SIZE.full, dash = m.c.level === 'suspect' ? [5, 4] : [];
    if (hot && !m.target && !m.main) { pen.shape(MARK.danger, m.x, m.y, r); pen.line(c, 2, dash); } else {
      pen.shape(MARK.target, m.x, m.y, r); pen.line(c, m.target ? 2.4 : 1.6, dash);
      if (m.main) { pen.shape(MARK.target, m.x, m.y, r - 5); pen.line(c, 1.4, dash); } // 主要目標：雙線框
      if (hot) { pen.shape(MARK.danger, m.x, m.y - r - 8, 5); pen.fill(cx.pal.danger); }
    }
    if (m.c.errM > 0 && m.c.bearingOnly) { g.beginPath(); g.moveTo(m.x, 0); g.lineTo(m.x, h); pen.line(c, 1, [3, 8]); }
    const t = m.text;
    if (t) m.lines.forEach((l, i) => pen.text(l, t.x, t.y + i * (px + 2), px, i ? cx.pal.ink : c, 'left', w));
  }
}
/** 準星外圍那一圈四邊各能伸多遠：碰到任務條、提示條、按鍵、直尺之前停 @param {number} w @param {number} h @param {readonly import('../marks.js').Rect[]} keep @returns {Rim} */
export function rimOf(w, h, keep) {
  const [cx, cy] = [w / 2, h / 2], gap = { up: 105, down: 105, left: 130, right: 130 };
  for (const b of keep) {
    if (b.x < cx + 60 && b.x + b.w > cx - 60) { if (b.y + b.h < cy) gap.up = Math.min(gap.up, cy - b.y - b.h); else if (b.y > cy) gap.down = Math.min(gap.down, b.y - cy); }
    if (b.y < cy + 36 && b.y + b.h > cy - 36) { if (b.x + b.w < cx) gap.left = Math.min(gap.left, cx - b.x - b.w); else if (b.x > cx) gap.right = Math.min(gap.right, b.x - cx); }
  }
  const r = (/** @type {number} */ g, /** @type {number} */ min, /** @type {number} */ max) => Math.max(min, Math.min(max, (g - 9) * 0.875));
  return { up: r(gap.up, 20, 84), down: r(gap.down, 36, 84), left: r(gap.left, 52, 97), right: r(gap.right, 52, 97) };
}
/** 圈上的點 @param {Stage} s @param {number} deg @param {number} [k] 0–1 越大越外面，負的在圈內 */
function rim(s, deg, k = 0) {
  const a = (deg * Math.PI) / 180, m = 1 + k * 0.476, u = Math.sin(a), v = -Math.cos(a), q = s.rim;
  return /** @type {const} */ ([s.w / 2 + u * m * (u < 0 ? q.left : q.right), s.h / 2 + v * m * (v < 0 ? q.up : q.down)]);
}
/** 紅弧 @param {Stage} s @param {ReturnType<typeof import('../danger.js').dangers>} list */
export function danger(s, list) {
  const { pen, cx } = s, g = pen.g, px = sizeOf(cx.type, 'num', cx.scale);
  list.forEach((d, i) => {
    const pulse = d.now && !cx.calm ? 0.7 + 0.3 * Math.sin(s.t * 14) : 1, half = 13;
    g.globalAlpha = pulse;
    g.beginPath();
    for (let k = -half; k <= half; k += 2) g.lineTo(...rim(s, d.deg + k));
    pen.line(cx.pal.danger, i === 0 ? 7 : 4);
    const [x, y] = rim(s, d.deg, 0.3); pen.arrow(x, y, i === 0 ? 9 : 7, d.deg); pen.fill(cx.pal.danger);
    g.globalAlpha = 1;
    // 上面很擠的時候（很矮的手機），字放圈內會疊到準星、放外面會被鍵蓋住，改放準星斜下方同一側
    const tight = s.rim.up < 36 && Math.abs(d.deg) < 120, sign = d.deg < 0 ? -1 : 1;
    const mid = Math.abs(d.deg) < 20 || Math.abs(d.deg) > 160, side = d.deg > 0 ? s.rim.right : s.rim.left, inside = !tight && (mid || side < 90), [tx, ty] = tight ? [s.w / 2 + sign * side * 0.78, s.h / 2 + 6 + px / 2 + i * (px + 2)] : rim(s, d.deg, inside ? -0.65 : 0.85), text = [i === 0 || d.now ? cx.say('hud.sec', { t: d.sec }) : '', d.count > 1 ? cx.say('hud.times', { n: d.count }) : ''].filter(Boolean).join(' ');
    if (text) pen.text(text, tx, ty - px / 2, px, cx.pal.danger, inside || tight ? 'center' : d.deg > 0 ? 'left' : 'right');
  });
}
/** 羅盤帶：中間是現在的航向，記號是目標、歸航、來襲 @param {Stage} s @param {number} heading 度 @param {readonly {deg: number, kind: string, text?: string, blink?: boolean}[]} list deg＝世界方位 */
export function tape(s, heading, list) {
  const b = s.boxes.TAPE;
  if (!b) return;
  const { pen, cx } = s, g = pen.g, px = sizeOf(cx.type, 'num', cx.scale), k = b.w / SPAN, mid = b.x + b.w / 2;
  pen.plate(b, cx.pal.shade);
  g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip();
  g.beginPath();
  for (let d = Math.ceil((heading - SPAN / 2) / 10) * 10; d <= heading + SPAN / 2; d += 10) { const x = mid + (d - heading) * k; g.moveTo(x, b.y + b.h); g.lineTo(x, b.y + b.h - (d % 30 ? 4 : 7)); }
  g.lineWidth = 1.4; g.strokeStyle = cx.pal.ink; g.stroke();
  for (let d = Math.ceil((heading - SPAN / 2) / 30) * 30; d <= heading + SPAN / 2; d += 30) {
    const v = ((d % 360) + 360) % 360, word = v % 90 ? String(v).padStart(3, '0') : cx.say(`hud.compass.${v}`), x = mid + (d - heading) * k;
    // 快碰到框邊就淡掉，不畫半個字
    const near = Math.min(1, (Math.min(x - b.x, b.x + b.w - x) - pen.width(word, px) / 2 - 2) / 10); if (near <= 0) continue;
    g.globalAlpha = near; pen.text(word, x, b.y + 3, px, v % 90 ? cx.pal.dim : cx.pal.ink, 'center');
  }
  g.globalAlpha = 1;
  for (const m of list) {
    if (m.blink && !cx.calm && Math.sin(s.t * 3) < -0.3) continue;
    const d = m.deg - heading - 360 * Math.round((m.deg - heading) / 360), x = Math.min(b.x + b.w - 7, Math.max(b.x + 7, mid + d * k));
    pen.shape(m.kind === 'danger' ? MARK.danger : m.kind === 'home' ? MARK.own : m.kind === 'ally' ? MARK.ally : MARK.target, x, b.y + b.h - 6, 4.5);
    pen.fill(m.kind === 'danger' ? cx.pal.danger : m.kind === 'home' ? cx.pal.own : m.kind === 'ally' ? cx.pal.ally : cx.pal.target);
  }
  g.restore();
  g.beginPath(); g.moveTo(mid, b.y + b.h - 1); g.lineTo(mid - 5, b.y + b.h + 5); g.lineTo(mid + 5, b.y + b.h + 5); g.closePath(); pen.fill(cx.pal.own);
}
/** 羅盤帶一眼看幾度 */
export const SPAN = 120;
/** 武器小窗的框與字；裡面的畫面由底座畫。`mode` pip、full；沒中時 `miss` 是偏差圖（公尺，前後、左右） @param {Stage} s @param {P} p */
export function weaponCam(s, p) {
  if (p.mode === 'off') return;
  const { pen, cx, w, h } = s, full = p.mode === 'full', b = full ? { x: 0, y: 0, w, h } : s.boxes.PIP;
  if (!b) return;
  const g = pen.g, px = sizeOf(cx.type, 'num', cx.scale);
  if (!full) { g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 6); pen.line(p.hit ? cx.pal.gold : cx.pal.line, 1.8); }
  const top = full ? { x: w / 2, y: h * 0.16, a: /** @type {const} */ ('center') } : { x: b.x + 6, y: b.y + 4, a: /** @type {const} */ ('left') };
  if (p.text) pen.text(cx.say(p.text, p.args), top.x, top.y, px, cx.pal.ink, top.a, b.w - 12);
  if (p.sec !== undefined && !full) pen.text(cx.say('hud.sec', { t: p.sec }), b.x + b.w - 6, b.y + b.h - px - 4, px, cx.pal.gold, 'right');
  if (p.miss) { // 偏差圖：十字是目標，菱形是落點
    const [mx, my, r] = full ? [w / 2, h * 0.36, 34] : [b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) * 0.32], far = Math.max(Math.hypot(p.miss[0], p.miss[1]), 1), k = r / Math.max(far, 20);
    pen.plate({ x: mx - r - 14, y: my - r - 6, w: r * 2 + 28, h: r * 2 + px + 16 }, cx.pal.deep);
    g.beginPath(); g.moveTo(mx - r, my); g.lineTo(mx + r, my); g.moveTo(mx, my - r); g.lineTo(mx, my + r); pen.line(cx.pal.target, 1.4);
    pen.shape('diamond', mx + p.miss[1] * k, my - p.miss[0] * k, 5); pen.fill(cx.pal.danger);
    pen.text(cx.say('hud.miss', { d: far }), mx, my + r + 3, px, cx.pal.ink, 'center', r * 2 + 24);
  }
}
