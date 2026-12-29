// 不必每一格重畫的那一層：小圖與大圖、自己的狀態、任務條、直尺、固定標示。每秒 10 次。
import { fit, sizeOf } from '../text.js';
import { MARK } from '../style.js';
/** @typedef {import('./overlay.js').Stage} Stage */
/** @typedef {import('./overlay.js').P} P */
/** @typedef {import('../../public.d.ts').Contact} Contact */

/** 大圖的範圍：畫面中間，四邊讓到按鍵為止 @param {number} w @param {number} h @param {readonly import('../marks.js').Rect[]} keep 按鍵的框 @returns {import('../marks.js').Rect} */
export function bigMap(w, h, keep) {
  let [l, r, t, b] = [w * 0.2, w * 0.8, 8, h - 8];
  const [cx, cy] = [w / 2, h / 2], mid = keep.filter((k) => k.x < cx + 50 && k.x + k.w > cx - 50);
  for (const k of mid) if (k.y + k.h / 2 < cy) t = Math.max(t, k.y + k.h + 6); else b = Math.min(b, k.y - 6);
  for (const k of keep) if (!mid.includes(k) && k.y < b && k.y + k.h > t) { if (k.x + k.w / 2 < cx) l = Math.max(l, k.x + k.w + 6); else r = Math.min(r, k.x - 6); }
  return { x: l, y: t, w: r - l, h: b - t };
}
/** 小圖最多幾個點，超過的合併成一團 */
export const DOTS = 60;

/** 圖上的點 → 畫面。小圖船頭朝上，大圖北朝上 @param {import('../marks.js').Rect} b @param {number} range 公尺（圓的半徑） @param {readonly number[]} own @param {number} yaw */
function onMap(b, range, own, yaw) {
  const [cx, cy, r] = [b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) / 2 - 4], k = r / range, [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  return {
    cx, cy, r,
    /** @param {readonly number[]} p */
    to(p) { const dx = p[0] - own[0], dz = p[2] - own[2]; return /** @type {const} */ ([cx + (dx * c + dz * s) * k, cy + (dz * c - dx * s) * k]); },
    /** 畫面 → 方位（0＝北，度） @param {number} x @param {number} y */
    deg: (x, y) => ((((Math.atan2(x - cx, -(y - cy)) + yaw) * 180) / Math.PI) % 360 + 360) % 360,
  };
}
/** @param {Stage} s @param {P} p @param {{contacts: readonly Contact[], own: readonly number[], yaw: number, target: number | null, isAlly: (c: Contact) => boolean, big: import('../marks.js').Rect | null}} o
 *  `p.kind` around 周邊、radar 雷達、sonar 聲納、island 島圖；`range` 公尺；`dead` 死角 [從, 到] 度；`off` 停電；`points` 火點 {at, state: ok|quiet|gone|sealed}；`splash` 水柱 */
export function map(s, p, o) {
  const b = o.big ?? s.boxes.MAP;
  if (!b) return;
  const { pen, cx } = s, g = pen.g, kind = p.kind ?? 'around', px = sizeOf(cx.type, 'num', cx.scale), scope = kind === 'radar' || kind === 'sonar';
  const range = (p.range ?? 8000) * (o.big ? 2 : 1), m = onMap(b, range, o.own, o.big ? 0 : o.yaw);
  if (o.big) g.clearRect(b.x, b.y, b.w, b.h); // 底下的狀態與任務條先擦掉，字才不會透上來
  pen.plate(b, o.big ? cx.pal.panel : scope ? cx.pal.deep : cx.pal.shade);
  if (p.off) { pen.text(cx.say(`hud.${kind}.off`), m.cx, m.cy - px / 2, px, cx.pal.danger, 'center', b.w - 6); return; }
  g.save(); g.beginPath(); if (o.big) g.rect(b.x, b.y, b.w, b.h); else g.arc(m.cx, m.cy, m.r, 0, 7); g.clip();
  g.strokeStyle = scope ? cx.pal.own : cx.pal.line; g.globalAlpha = 0.5; g.lineWidth = 1;
  g.beginPath(); for (const f of [1 / 3, 2 / 3, 1]) { g.moveTo(m.cx + m.r * f, m.cy); g.arc(m.cx, m.cy, m.r * f, 0, 7); } g.moveTo(m.cx, b.y); g.lineTo(m.cx, b.y + b.h); g.moveTo(b.x, m.cy); g.lineTo(b.x + b.w, m.cy); g.stroke();
  if (p.dead) { const a = (/** @type {number} */ d) => ((d - 90) * Math.PI) / 180; g.globalAlpha = 0.6; g.fillStyle = cx.pal.mask; g.beginPath(); g.moveTo(m.cx, m.cy); g.arc(m.cx, m.cy, m.r * 2, a(p.dead[0]), a(p.dead[1])); g.fill(); }
  g.globalAlpha = 1;
  for (const q of p.points ?? []) { const [x, y] = m.to(q.at), r = o.big ? 6 : 3.5; pen.shape(q.state === 'gone' ? 'diamond' : q.state === 'sealed' ? 'circle' : 'square', x, y, r); if (q.state === 'ok') pen.fill(cx.pal.danger); else pen.line(q.state === 'quiet' ? cx.pal.gold : cx.pal.dim, 1.4); }
  for (const q of p.splash ?? []) { const [x, y] = m.to(q); g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y); g.lineWidth = 2; g.strokeStyle = cx.pal.ink; g.stroke(); }
  /** @type {{x: number, y: number, n: number}[]} */
  const drawn = [];
  // 目標與要打你的先畫進名額，其他照遠近；擠在一起的合成一團
  const rank = (/** @type {Contact} */ c) => (c.unit !== undefined && c.unit === o.target ? -1 : c.threat ? 0 : Math.hypot(c.pos[0] - o.own[0], c.pos[2] - o.own[2]));
  for (const c of [...o.contacts].sort((x, y) => rank(x) - rank(y))) {
    const [x, y] = m.to(c.pos), ally = o.isAlly(c), target = c.unit !== undefined && c.unit === o.target, r = (scope ? (c.count > 1 ? 4 : 3) : 3.4) * (o.big ? 1.6 : 1);
    if (x < b.x || y < b.y || x > b.x + b.w || y > b.y + b.h) continue;
    const near = drawn.find((d) => Math.hypot(d.x - x, d.y - y) < 5);
    if (near || (drawn.length >= DOTS && !target)) { (near ?? drawn[drawn.length - 1]).n++; continue; }
    drawn.push({ x, y, n: 1 });
    if (c.bearingOnly) { g.beginPath(); g.moveTo(m.cx, m.cy); g.lineTo(m.cx + (x - m.cx) * 9, m.cy + (y - m.cy) * 9); g.lineWidth = 1.4; g.strokeStyle = cx.pal.gold; g.stroke(); continue; }
    if (scope && !target) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = cx.pal.own; g.globalAlpha = Math.max(0.3, 1 - c.ageSec / 6); g.fill(); g.globalAlpha = 1; continue; } // 雷達上不寫是誰
    if (c.level === 'unknown') { pen.text('?', x, y - px / 2, px, cx.pal.unknown, 'center'); continue; }
    pen.shape(ally ? MARK.ally : target ? MARK.target : MARK.danger, x, y, r); pen.fill(ally ? cx.pal.ally : target ? cx.pal.target : cx.pal.danger);
  }
  for (const d of drawn) if (d.n > 2) pen.text(String(d.n), d.x + 5, d.y - px, px, cx.pal.ink);
  g.restore();
  pen.arrow(m.cx, m.cy, o.big ? 9 : 6, o.big ? (o.yaw * 180) / Math.PI : 0); pen.fill(cx.pal.own);
  if (o.big) { pen.text(cx.say('hud.map.hint'), m.cx, b.y + b.h - px - 6, px, cx.pal.dim, 'center', b.w - 8); pen.text(cx.say('hud.compass.0'), m.cx, b.y + 4, px, cx.pal.ink, 'center'); }
  pen.text(cx.say('hud.map.range', { d: range }), b.x + 5, b.y + 3, px, cx.pal.dim, 'left', b.w - 8);
  return m;
}

// —— 自己的狀態 ——
const pct = (/** @type {number} */ v) => Math.round(v * 100);
/** 低了才危險的、高了才危險的 */
const level = (/** @type {number} */ v, /** @type {number} */ warn, /** @type {number} */ bad) => (warn > bad ? (v <= bad ? 2 : v <= warn ? 1 : 0) : v >= bad ? 2 : v >= warn ? 1 : 0);
/** 每一種數字怎麼寫、幾級。`fuel`＝剩下的油是飛回去要的幾倍 @type {Record<string, (v: number, say: import('../say.js').Say) => {text: string, level: number}>} */
const STATS = {
  speed: (v, say) => ({ text: say('hud.v.speed', { v }), level: 0 }), alt: (v, say) => ({ text: say('hud.v.alt', { v }), level: 0 }), depth: (v, say) => ({ text: say('hud.v.alt', { v }), level: 0 }),
  heading: (v, say) => ({ text: say('hud.deg', { n: String(Math.round(v) % 360).padStart(3, '0') }), level: 0 }), drift: (v, say) => ({ text: say('hud.deg', { n: Math.round(v) }), level: level(Math.abs(v), 3, 8) }),
  hull: (v, say) => ({ text: say('hud.pct', { n: pct(v) }), level: level(v, 0.6, 0.3) }), battery: (v, say) => ({ text: say('hud.pct', { n: pct(v) }), level: level(v, 0.4, 0.2) }), stamina: (v, say) => ({ text: say('hud.pct', { n: pct(v) }), level: level(v, 0.4, 0.2) }),
  crew: (v, say) => ({ text: say('hud.pct', { n: pct(v) }), level: level(v, 0.7, 0.4) }), throttle: (v, say) => ({ text: say('hud.pct', { n: pct(v) }), level: 0 }), flood: (v, say) => ({ text: say('hud.pct', { n: pct(v) }), level: level(v, 0.2, 0.5) }),
  fuel: (v, say) => { const l = v >= 1.2 ? 0 : v >= 1 ? 1 : 2; return { text: say(`hud.fuel.${l}`), level: l }; }, noise: (v, say) => { const l = level(v, 0.4, 0.7); return { text: say(`hud.noise.${l}`), level: l }; },
  g: (v, say) => ({ text: say('hud.g', { n: v.toFixed(1) }), level: level(Math.abs(v), 6, 8) }), ammo: (v) => ({ text: Number.isFinite(v) ? String(Math.floor(v)) : '∞', level: v <= 0 ? 2 : 0 }), turrets: (v, say) => ({ text: say('hud.n.turrets', { n: v }), level: v <= 0 ? 2 : 0 }), fires: (v, say) => ({ text: say('hud.n.fires', { n: v }), level: level(v, 1, 3) }),
  gear: (v, say) => ({ text: say(v > 0.5 ? 'hud.gear.down' : 'hud.gear.up'), level: 0 }), stance: (v, say) => ({ text: say(`hud.stance.${Math.round(v)}`), level: 0 }),
};
export const STAT_KINDS = Object.keys(STATS);
/** 最多四格，兩行兩欄。`over`＝座位蓋掉的：{ 名字: { text, args, level } }（例：舵卡住） @param {Stage} s @param {readonly string[]} cells @param {Readonly<Record<string, number>>} values @param {P} over */
export function stat(s, cells, values, over) {
  const b = s.boxes.STAT;
  if (!b) return;
  const { pen, cx } = s, px = sizeOf(cx.type, 'num', cx.scale), cw = b.w / 2, ch = b.h / 2;
  pen.plate(b, cx.pal.shade);
  cells.slice(0, 4).forEach((k, i) => {
    const x = b.x + 6 + (i % 2) * cw, y = b.y + Math.floor(i / 2) * ch + (ch - px) / 2 - 1, o = over[k], name = cx.say(`hud.stat.${k}`);
    const v = o ? { text: cx.say(o.text, o.args), level: o.level ?? 2 } : values[k] === undefined || !STATS[k] ? { text: '—', level: 0 } : STATS[k](values[k], cx.say);
    const c = v.level === 2 ? cx.pal.danger : v.level === 1 ? cx.pal.gold : cx.pal.ink, room = cw - 10, w = pen.width(name, px) + 4;
    // 放不下先拿掉名稱；壞掉的前面加三角，不只靠顏色
    const named = w + pen.width(v.text, px) + (v.level === 2 ? 14 : 0) <= room;
    if (named) pen.text(name, x, y, px, cx.pal.dim);
    let at = x + (named ? w : 0);
    if (v.level === 2) { pen.shape('triangle', at + 5, y + px * 0.6, 4.5); pen.fill(cx.pal.danger); at += 14; }
    pen.text(v.text, at, y, px, c, 'left', x + room - at);
  });
}
/** 任務條：長句放不下換短句；刻度、進度 @param {Stage} s @param {P} p */
export function bar(s, p) {
  const b = s.boxes.BAR;
  if (!b) return;
  const { pen, cx } = s, g = pen.g, px = sizeOf(cx.type, 'bar', cx.scale), k = p.need > 0 ? Math.min(1, Math.max(0, p.have / p.need)) : 0, c = tone(s, p.tone);
  pen.plate(b, cx.pal.deep);
  g.fillStyle = c; g.globalAlpha = 0.35; g.fillRect(b.x, b.y, b.w * k, b.h); g.globalAlpha = 1; g.fillRect(b.x, b.y + b.h - 3, b.w * k, 3);
  for (const t of p.ticks ?? []) { const x = b.x + (b.w * t) / p.need; g.fillStyle = cx.pal.ink; g.fillRect(x - 0.75, b.y + b.h - 6, 1.5, 6); }
  const list = cx.say.both(p.text, p.args), f = fit(cx.type, list, px, b.w - 8);
  pen.text(f.text, b.x + b.w / 2, b.y + (b.h - 3 - px) / 2, px, cx.pal.ink, 'center', b.w - 8);
}
const tone = (/** @type {Stage} */ s, /** @type {string} */ t) => (t === 'bad' ? s.cx.pal.danger : t === 'ok' ? s.cx.pal.gold : s.cx.pal.olive);
/** 直尺：`ok` 綠區 [從, 到]、`last` 最晚線、`unit` alt 高度（上大）或 dist 距離 @param {Stage} s @param {P} p */
export function ruler(s, p) {
  const b = s.boxes.RULER;
  if (!b) return;
  const { pen, cx } = s, g = pen.g, px = sizeOf(cx.type, 'num', cx.scale);
  const y = (/** @type {number} */ v) => b.y + b.h - ((Math.min(p.to, Math.max(p.from, v)) - p.from) / (p.to - p.from)) * b.h;
  pen.plate(b, cx.pal.shade);
  if (p.ok) { const [lo, hi] = p.ok; g.fillStyle = cx.pal.own; g.globalAlpha = 0.45; g.fillRect(b.x, y(hi), 10, y(lo) - y(hi)); g.globalAlpha = 1; }
  g.beginPath(); for (let i = 0; i <= 8; i++) { const v = b.y + (b.h * i) / 8; g.moveTo(b.x, v); g.lineTo(b.x + (i % 4 ? 5 : 10), v); } g.lineWidth = 1.4; g.strokeStyle = cx.pal.ink; g.stroke();
  if (p.last !== undefined) { g.beginPath(); g.moveTo(b.x, y(p.last)); g.lineTo(b.x + b.w, y(p.last)); pen.line(cx.pal.danger, 2.4); }
  const v = y(p.value), good = p.ok ? p.value >= p.ok[0] && p.value <= p.ok[1] : true, late = p.last !== undefined && p.value < p.last, c = late ? cx.pal.danger : good ? cx.pal.own : cx.pal.gold;
  pen.arrow(b.x + 15, v, 6, 270); pen.fill(c);
  const text = String(p.unit === 'dist' ? Math.round(p.value / 100) / 10 : cx.say('hud.v.alt', { v: p.value })), tw = pen.width(text, px), outside = tw > b.w - 22;
  pen.text(text, outside ? b.x + b.w + 3 : b.x + b.w - 2, Math.min(b.y + b.h - px, Math.max(b.y, v - px / 2)), px, c, outside ? 'left' : 'right');
}
/** 固定標示：fictional 假想、added 不是史實、memory 記憶體吃緊（6 秒，比前兩個優先）。放小圖框內下緣，或 `at` 某個單位旁 @param {Stage} s @param {readonly P[]} list */
export function tags(s, list) {
  const { pen, cx } = s, b = s.boxes.MAP, px = sizeOf(cx.type, 'num', cx.scale);
  const held = list.filter((p) => !p.at), top = held.find((p) => p.which === 'memory') ?? held[held.length - 1];
  if (top && b) { const text = cx.say(`ui.tag.${top.which}`); pen.plate({ x: b.x, y: b.y + b.h - px - 5, w: b.w, h: px + 5 }, cx.pal.deep); pen.text(text, b.x + b.w / 2, b.y + b.h - px - 3, px, top.which === 'memory' ? cx.pal.gold : cx.pal.ink, 'center', b.w - 6); }
  for (const p of list) if (p.at) { const q = s.project(p.at); if (q) pen.text(cx.say(`ui.tag.${p.which}`), q[0], q[1] - 34, px, cx.pal.ink, 'center'); }
}

