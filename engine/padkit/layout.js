// 版面檔：算出每個位置在畫面哪裡、每個位置現在是哪一格、手指點到誰。只吃資料，不碰網頁。
import { keysFor, splitRef } from './seat.js';
/** @typedef {import('../public.d.ts').LayoutFile} LayoutFile */
/** @typedef {import('../public.d.ts').SeatSpec} SeatSpec */
/** 螢幕寬高，加上左、右、下的安全區 @typedef {{w: number, h: number, l: number, r: number, b: number}} Screen */
/** @typedef {{x: number, y: number, w: number, h: number, round?: true, reach?: number}} Box */

/** 只顯示、不是鍵的位置 */
export const HUD = ['MAP', 'TAPE', 'PIP', 'STAT', 'BAR', 'RULER', 'HINT', 'AIM'];

/** 規定要過的 17 種畫面 @type {readonly Screen[]} */
export const SCREENS = [
  { w: 667, h: 375, l: 0, r: 0, b: 0 },
  ...[[826, 378], [844, 390], [932, 430], [1024, 768]].flatMap(([w, h]) => [[0, 0], [47, 47], [47, 0], [0, 47]].map(([l, r]) => ({ w, h, l, r, b: l || r ? 21 : 0 }))),
];

// 算式：數字、加減乘除、括號、min max、aw ah sw sh il ir ib、別格的 .l .r .t .b .w .h
const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z]\w*(?:\.\d)?(?:\.[lrtbwh])?)|([-+*/(),]))/y;
/** @param {string | number} src @param {(name: string) => number} look */
export function solve(src, look) {
  if (typeof src === 'number') return src;
  /** @type {(number | string)[]} */
  const toks = [];
  for (TOKEN.lastIndex = 0; TOKEN.lastIndex < src.trimEnd().length;) {
    const m = TOKEN.exec(src);
    if (!m) throw new Error(`看不懂的算式：${src}`);
    toks.push(m[1] ? Number(m[1]) : m[2] || m[3]);
  }
  let i = 0;
  const need = (/** @type {string} */ t) => { if (toks[i++] !== t) throw new Error(`算式少了「${t}」：${src}`); };
  /** @returns {number} */
  const atom = () => {
    const t = toks[i++];
    if (typeof t === 'number') return t;
    if (t === '-') return -atom();
    if (t === '(') { const v = sum(); need(')'); return v; }
    if (t === 'min' || t === 'max') {
      need('(');
      const all = [sum()];
      while (toks[i] === ',') { i++; all.push(sum()); }
      need(')');
      return t === 'min' ? Math.min(...all) : Math.max(...all);
    }
    if (typeof t !== 'string' || !/^[A-Za-z]/.test(t)) throw new Error(`看不懂的算式：${src}`);
    return look(t);
  };
  /** @returns {number} */
  const term = () => { let v = atom(); while (toks[i] === '*' || toks[i] === '/') v = toks[i++] === '*' ? v * atom() : v / atom(); return v; };
  /** @returns {number} */
  const sum = () => { let v = term(); while (toks[i] === '+' || toks[i] === '-') v = toks[i++] === '+' ? v + term() : v - term(); return v; };
  const out = sum();
  if (i !== toks.length || !Number.isFinite(out)) throw new Error(`看不懂的算式：${src}`);
  return out;
}

/** 每個位置的矩形（畫面左上角是 0,0）。flip＝左右對調：先把左右安全區交換著算，再整張鏡射，所以安全區仍照手機實際的左右
 * @param {LayoutFile} layout @param {Screen} screen @param {{mover?: string, flip?: boolean}} [o] @returns {Record<string, Box>} */
export function place(layout, screen, { mover, flip = false } = {}) {
  const [il, ir] = flip ? [screen.r, screen.l] : [screen.l, screen.r];
  /** @type {Record<string, number>} */
  const env = { sw: screen.w, sh: screen.h, il, ir, ib: screen.b, aw: screen.w - il - ir, ah: screen.h - screen.b };
  // 一個位置的一個數字。逐個數字算，不是整個矩形一起算，所以寬可以用自己的左緣（「從這裡到某格為止」）
  /** @type {Record<string, number>} */
  const done = {};
  const busy = new Set();
  /** @param {string} name @returns {number} */
  const look = (name) => {
    if (name in env) return env[name];
    if (name in done) return done[name];
    const at = name.lastIndexOf('.');
    const [n, f] = [name.slice(0, at), name.slice(at + 1)];
    if (!layout.spots[n] || !/^[lrtbwh]$/.test(f)) throw new Error(`版面 ${layout.id}：算式提到沒有的 ${name}`);
    if (busy.has(name)) throw new Error(`版面 ${layout.id}：${name} 的算式繞圈`);
    busy.add(name);
    const v = edge(n, layout.spots[n], f);
    if (!Number.isFinite(v)) throw new Error(`版面 ${layout.id}：${n} 缺位置`);
    busy.delete(name);
    return (done[name] = v);
  };
  /** @param {string} n @param {import('../public.d.ts').SpotRect} s @param {string} f @returns {number} */
  const edge = (n, s, f) => {
    const [w, h] = [`${n}.w`, `${n}.h`];
    if (f === 'w' || f === 'h') return solve(f === 'w' ? s.w : s.h, look);
    if (f === 'r') return env.aw - look(`${n}.l`) - look(w);
    if (f === 'b') return env.ah - look(`${n}.t`) - look(h);
    if (f === 'l') return s.l !== undefined ? solve(s.l, look) : s.r !== undefined ? env.aw - solve(s.r, look) - look(w) : env.sw / 2 - il + (s.cx ?? NaN) - look(w) / 2;
    if (s.t !== undefined) return solve(s.t, look);
    if (s.b !== undefined) return env.ah - solve(s.b, look) - look(h);
    if (s.st !== undefined) return solve(s.st, look);
    return s.sb !== undefined ? env.sh - solve(s.sb, look) - look(h) : env.sh / 2 + (s.cy ?? NaN) - look(h) / 2;
  };
  const box = (/** @type {string} */ n) => ({ l: look(`${n}.l`), t: look(`${n}.t`), w: look(`${n}.w`), h: look(`${n}.h`) });
  /** @type {Record<string, Box>} */
  const out = {};
  for (const [n, s] of Object.entries(layout.spots)) {
    if (s.mover && s.mover !== mover) continue;
    const b = box(n);
    const x = b.l + il;
    out[n] = { x: flip ? screen.w - x - b.w : x, y: b.t, w: b.w, h: b.h, ...(s.round && { round: s.round }), ...(s.reach && { reach: s.reach }) };
  }
  return out;
}

/** 這個預設的對照表用哪一份（字串＝和那個預設相同） @param {LayoutFile} layout @param {string} preset */
export function mapName(layout, preset) {
  let n = preset;
  for (let i = 0; typeof layout.maps[n] === 'string'; i++) {
    if (i > 4) throw new Error(`版面 ${layout.id}：${preset} 的對照繞圈`);
    n = /** @type {string} */ (layout.maps[n]);
  }
  return n;
}

/** 每個位置現在按下去是什麼。how：press 直接按、slider 油門直條、其他是版面檔 instead 的那幾種。這個座位沒有的格不會出現
 * @param {LayoutFile} layout @param {SeatSpec} spec @param {{phase?: string, view?: string}} [o]
 * @returns {{spot: string, cell: string, how: string, bind: import('../public.d.ts').KeyBind}[]} */
export function bindsAt(layout, spec, { phase = 'main', view = 'main' } = {}) {
  const keys = keysFor(spec, phase, view);
  const name = mapName(layout, spec.preset);
  const map = /** @type {any} */ (layout.maps[name]);
  const swap = { ...map?.main, ...(phase === 'main' ? {} : map?.[phase]) };
  /** @type {{spot: string, cell: string, how: string, bind: import('../public.d.ts').KeyBind}[]} */
  const out = [];
  const add = (/** @type {string} */ spot, /** @type {string} */ ref, /** @type {string} */ how) => {
    const { id: cell, param } = splitRef(ref);
    const bind = keys[cell];
    if (bind === undefined || bind === null) return;
    if (param === undefined) out.push({ spot, cell, how, bind });
    else if (typeof bind === 'string' && !bind.includes(':')) out.push({ spot, cell, how, bind: /** @type {any} */ (`${bind}:${param}`) }); // 三顆鍵分掉一格連按的
    else out.push({ spot, cell, how, bind }); // 這一格現在放別的（例如鍵組換掉了），參數不適用
  };
  for (const [spot, s] of Object.entries(layout.spots)) {
    if (s.mover && s.mover !== spec.mover) continue;
    const v = spot in swap ? swap[spot] : spot;
    for (const ref of v === null ? [] : [].concat(v)) add(spot, ref, spot === layout.slider?.spot ? 'slider' : 'press');
  }
  for (const x of layout.instead || []) if (!x.for || x.for.includes(name)) add(x.spot, x.cell, x.how);
  return out;
}

/** 手指按得到的最小寬高 */
export const TOUCH = 44;
/** 手指按得到的範圍：畫得比 44 細的（油門直條）往兩邊補到 44 @param {Box} b @returns {Box} */
export function touchBox(b) {
  const [w, h] = [Math.max(b.w, TOUCH), Math.max(b.h, TOUCH)];
  return { ...b, x: b.x - (w - b.w) / 2, y: b.y - (h - b.h) / 2, w, h };
}
const inBox = (/** @type {Box} */ b, /** @type {number} */ x, /** @type {number} */ y) => (b.round ? Math.hypot(x - b.x - b.w / 2, y - b.y - b.h / 2) <= b.w / 2 : x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
/** 手指點到哪個位置。鍵優先於搖桿；都不是就回傳 "FREE"（空白處：看或瞄） @param {Record<string, Box>} placed @param {number} x @param {number} y */
export function spotAt(placed, x, y) {
  const names = Object.keys(placed).filter((n) => n !== 'STICK' && !HUD.includes(n));
  const key = names.find((n) => inBox(touchBox(placed[n]), x, y));
  if (key) return key;
  const s = placed.STICK;
  if (s && Math.hypot(x - s.x - s.w / 2, y - s.y - s.h / 2) <= (s.reach ?? s.w / 2)) return 'STICK';
  return ['HINT', 'MAP', 'TAPE'].find((n) => placed[n] && inBox(placed[n], x, y)) || 'FREE';
}
