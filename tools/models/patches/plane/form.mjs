// 螺旋槳機樣板的外形算式：一份參數（plan）→ 機身、翼、尾翼的表面，和整張塗裝貼圖怎麼分格。
// 座標：公尺，Y 朝上，機頭朝 −Z，右翼 +X；推力線是 y＝0。每一格參數的意思寫在 docs/howto/models/plane-kit.md。
import { clamp, curve, ease, mix } from './kit.mjs';
import { edgeOf, fill } from './fill.mjs';

// 參數補齊、排好貼圖。每個零件只收補齊過的；已經補過的原樣退回
export function ready(plan) {
  if (plan.uv) return plan; const P = fill(plan); const { px, scale: S, cells } = P.atlas || (P.atlas = arrange(P));
  // 攤平座標 → 貼圖座標；other 把一格的座標換到大小相同的另一格
  P.uv = (name, a, b) => { const r = cells[name]; const x = r.at[0] + a - r.a0; const y = r.at[1] + (r.up ? r.size[1] - (b - r.b0) : b - r.b0); return [(x * S) / px[0], (y * S) / px[1]]; };
  P.other = (from, to) => { const [p, q] = [cells[from].at, cells[to].at]; const d = [((q[0] - p[0]) * S) / px[0], ((q[1] - p[1]) * S) / px[1]]; return (u, v) => [u + d[0], v + d[1]]; }; return P;
}

// 整張塗裝貼圖怎麼分：每格是一塊攤平的表皮，單位公尺。a 沿機身（z），b 沿展向或周長。儀表與無線電那兩格的大小是像素（512、512×256）
function arrange(P) {
  const px = [4096, 2048]; const F = fuselage(P); const pad = 0.03; const zs = Array.from({ length: 40 }, (_, i) => mix(P.front, P.tail, i / 39)); const arc = Math.max(...zs.map((z) => Math.max(F.arcs(z).at(-1)[0], -F.arcs(z)[0][0])), ...(P.cowl ? [Math.max(...P.cowl.rows.map((r) => Math.max(r[1], r[2]))) * (Math.PI / 2) + 0.02] : [])) + 0.03;
  const box = (L, s0, s1) => { const s = Array.from({ length: 60 }, (_, i) => mix(s0, s1, i / 59)); const lo = Math.min(...s.map((x) => L.le(x))) - 0.05; return [lo, Math.max(...s.map((x) => L.te(x))) + 0.05 - lo]; };
  const [W, T, V] = [wing(P), stab(P), fin(P)]; const [wa, ww] = box(W, P.wing.in, P.wing.span); const [ta, tw] = box(T, 0, P.stab.span); const [va, vw] = box(V, P.fin.y0, P.fin.top); const wh = P.wing.span + 0.02; const th = P.stab.span + 0.05; const vb = P.fin.y0 - 0.06; const vh = P.fin.top + 0.05 - vb; const nose = P.cowl ? P.cowl.z0 - 0.045 : P.front - 0.05; const fl = P.tail + 0.04 - nose;
  const list = (S) => { const l = [['fusL', nose, -arc, fl, 2 * arc, true], ['fusR', nose, -arc, fl, 2 * arc, true]]; for (const n of ['UL', 'UR', 'LL', 'LR']) l.push([`wing${n}`, wa, 0, ww, wh]); for (const n of ['UL', 'UR', 'LL', 'LR']) l.push([`stab${n}`, ta, 0, tw, th]); for (const n of ['L', 'R']) l.push([`fin${n}`, va, vb, vw, vh, true]); const c = P.prop.chord * 0.9; l.push(['blade', 0, -c, P.prop.r + 0.05, 2 * c], ['bladeB', 0, -c, P.prop.r + 0.05, 2 * c], ['tank', 0, 0, (P.tank?.long || 0) + 0.35, 1], ['dials', 0, 0, 512 / S, 512 / S], ['radio', 0, 0, 512 / S, 256 / S]); return l; };
  // 一層一層排：每層高度照第一格，放不下就換下一層；層裡剩下的高度再往下疊
  const lay = (S) => { const [w, h] = px.map((v) => v / S); const free = [[0, 0, w, h]]; const cells = {}; for (const [n, a0, b0, x, y, up] of list(S).sort((p, q) => q[4] - p[4] || q[3] - p[3])) { free.sort((p, q) => p[1] - q[1] || p[0] - q[0]); const i = free.findIndex((f) => x <= f[2] && y <= f[3]); if (i < 0) return null; const [fx, fy, fw, fh] = free.splice(i, 1)[0]; cells[n] = { at: [fx, fy], a0, b0, size: [x, y], ...(up && { up: true }) }; if (fw - x - pad > 0) free.push([fx + x + pad, fy, fw - x - pad, y]); if (fh - y - pad > 0) free.push([fx, fy + y + pad, fw, fh - y - pad]); } return cells; };
  for (let S = 260; S > 40; S -= 1) { const cells = lay(S); if (cells) return { px, scale: S, cells }; } throw new Error('塗裝貼圖排不下');
}

// 機身：某個 z 的上緣、下緣、半寬、最寬處、上下的方圓程度
// round 是 [前段的方圓, 後段的方圓, 從哪個 z 開始變, 變多長]：2 是橢圓，越大越方
const round = ([a, b, z0, len], z) => mix(a, b, ease((z - z0) / len));
export function fuselage(P) {
  const [T, B, H, W] = [P.top, P.bottom, P.half, P.wide].map(curve); const S = (z) => ({ top: T(z), bot: B(z), w: H(z), yc: W(z), nu: round(P.round.top, z), nl: round(P.round.bottom, z) });
  // 角度 a：−90° 底、0 最寬、90° 頂；回傳右半邊的 [x, y]
  const ring = (z, a) => { const s = S(z); const [c, q] = [Math.max(0, Math.cos(a)), Math.sin(a)]; const n = q >= 0 ? s.nu : s.nl; return [s.w * c ** (2 / n), q >= 0 ? s.yc + (s.top - s.yc) * q ** (2 / n) : s.yc - (s.yc - s.bot) * (-q) ** (2 / n)]; };
  const halfAt = (z, y) => { const s = S(z); const up = y >= s.yc; const h = up ? s.top - s.yc : s.yc - s.bot; const n = up ? s.nu : s.nl; const t = Math.abs(y - s.yc) / (h || 1); return t >= 1 ? 0 : s.w * (1 - t ** n) ** (1 / n); };
  const bottomAt = (z, x) => { const s = S(z); const t = Math.abs(x) / s.w; return t >= 1 ? Infinity : s.yc - (s.yc - s.bot) * (1 - t ** s.nl) ** (1 / s.nl); };
  const angleAt = (z, y) => { const s = S(z); const up = y >= s.yc; const h = up ? s.top - s.yc : s.yc - s.bot; const n = up ? s.nu : s.nl; return (up ? 1 : -1) * Math.asin(clamp((Math.abs(y - s.yc) / (h || 1)) ** (n / 2))); };
  // 從最寬處量的周長（往上為正），畫塗裝用
  const memo = new Map(); const arcs = (z) => { const k = Math.round(z * 500); if (memo.has(k)) return memo.get(k); const out = []; for (const sg of [-1, 1]) { let p = ring(z, 0); let L = 0; const l = [[0, p[1]]]; for (let i = 1; i <= 48; i++) { const q = ring(z, (sg * i * Math.PI) / 96); L += Math.hypot(q[0] - p[0], q[1] - p[1]); l.push([L * sg, q[1]]); p = q; } out.push(l); } const r = [...out[0].reverse(), ...out[1].slice(1)]; memo.set(k, r); return r; };
  const arcOf = (z, y) => { const r = arcs(z); for (let i = 1; i < r.length; i++) if (y <= r[i][1]) { const [a, b] = [r[i - 1], r[i]]; return mix(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1] || 1))); } return r.at(-1)[0]; };
  return { S, ring, halfAt, bottomAt, angleAt, arcOf, arcs };
}
// 翼剖面：弦長 1、厚 t、彎 m（最大在三成處）。回傳上、下兩條的高度；後緣收成一線
const yt = (c, t) => 5 * t * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
const yc = (c, m, p = 0.25) => (m ? (c < p ? (m / (p * p)) * (2 * p * c - c * c) : (m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * c - c * c)) : 0);
// 一片翼：station(s) 給前後緣、厚度、扭轉；point(s, c, up) 給展向 s、弦向 c（0 前緣、1 後緣）的點；dev 是沿表面攤平以後的 z
export function lifting({ le, te, t, m = 0, tw = () => 0, lift = () => 0, to }) {
  const at = (s, c, up) => { const [a, b] = [le(s), te(s)]; const L = b - a; const h = (yc(c, m) + (up ? 1 : -1) * yt(c, t(s))) * L; const w = tw(s); const z = c * L; return [a + z * Math.cos(w) + h * Math.sin(w), lift(s) + h * Math.cos(w) - z * Math.sin(w)]; };
  const memo = new Map(); const N = 60; const len = (s, up) => { const k = `${Math.round(s * 1000)}|${up}`; if (memo.has(k)) return memo.get(k); let p = at(s, 0, up); const l = [0]; for (let i = 1; i <= N; i++) { const q = at(s, (i / N) ** 2, up); l.push(l.at(-1) + Math.hypot(q[0] - p[0], q[1] - p[1])); p = q; } memo.set(k, l); return l; };
  const dev = (s, c, up) => { const l = len(s, up); const x = Math.sqrt(clamp(c)) * N; const i = Math.min(N - 1, Math.floor(x)); const [a, b] = [le(s), te(s)]; return a + (mix(l[i], l[i + 1], x - i) / (l[N] || 1)) * (b - a); };
  return { le, te, at, dev, point: (s, c, up) => to(s, ...at(s, c, up)), frac: (s, z) => clamp((z - le(s)) / (te(s) - le(s))) };
}
// 翼尖：tipFrom 以外照曲線收向 tipMid；前後緣已經寫成表的，形狀在表裡，不用再收
const planform = (q) => { const edge = (k) => { const f = edgeOf(k); return (s) => { const z = f(Math.min(s, q.span)); if (!q.tipFrom || s <= q.tipFrom) return z; const x = clamp((s - q.tipFrom) / (q.span - q.tipFrom)); return q.tipMid + (z - q.tipMid) * Math.sqrt(Math.max(0, 1 - x ** q.tipPow)); }; }; return [edge(q.le), edge(q.te)]; };
// 主翼。ext 是翼根前後緣往外長的圓角；rise 是 [[展向, 高]…]（倒海鷗翼），沒寫就用上反角
export function wing(P) {
  const q = P.wing; const [L, T] = planform(q); const k = (s) => clamp((q.from - s) / 0.3, 0, 1.2) ** 2; const deg = Math.PI / 180; const up = q.rise ? curve(q.rise) : (s) => q.y0 + q.dihedral * s + 0.02;
  return lifting({ le: (s) => L(s) - q.ext[0] * k(s), te: (s) => T(s) + q.ext[1] * k(s), t: (s) => mix(...q.thick, clamp(s / q.span)), m: q.camber, tw: (s) => mix(...q.twist, clamp(s / q.span)) * deg, lift: up, to: (s, z, y) => [s, y, z] });
}
export function stab(P) { const q = P.stab; const [le, te] = planform(q); return lifting({ le, te, t: (s) => mix(...q.thick, clamp(s / q.span)), lift: (s) => q.y + (q.dihedral || 0) * s, to: (s, z, y) => [s, y, z] }); }
// 垂尾沿 y 走，up＝右面
export function fin(P) { const q = P.fin; const [le, te] = [curve(q.le), curve(q.te)]; const [y0, h] = q.thickY; return lifting({ le, te: (y) => (y < q.te[0][0] ? q.te[0][1] : te(y)), t: (y) => mix(...q.thick, clamp((y - y0) / h)), to: (y, z, x) => [x, y, z] }); }
