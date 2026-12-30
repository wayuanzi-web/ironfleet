// 二一型和樣板不一樣的零件：下巴的化油器進氣口與風道、機身上兩個機槍開口、每邊一根的集合排氣管、藏在前緣裡的短砲管、座艙罩後段裡的歸航天線環；另外補肩膀與輪艙頂的縫。
import { add, curve, ease, face, grid, lathe, mix, range, smooth, split, sub, tube, unit } from '../plane/kit.mjs';
import { cowl as cowl0, gear as gear0, trim as trim0 } from '../plane/parts.mjs';
import { outside as outside0 } from '../plane/seat.mjs';

// 引擎罩照樣板；下巴另外貼一個往前開口的扁斗，前面平、後面收進罩裡
export function cowl(P, M, A) {
  const c = P.chin; const hole = (tris) => { const w = c.half - 0.026; const keep = []; let rest = tris; for (const f of [(p) => p[0] - w, (p) => -w - p[0], (p) => p[1] + 0.3, (p) => p[2] - c.duct.at(-1)[0] + 0.01]) { const [out, o] = split(rest, f); keep.push(...out); rest = o; } return keep; };
  cowl0(P, { ...M, lining: M.black }, { air: (m, t, p) => A.air(m, t, p), pair: (m, t, p) => A.pair(m, p === 'nose' ? hole(t) : t, p) }); // 罩子裡面和外面一樣黑
  const R = curve(P.cowl.rows.map((r) => [r[0], r[2]])); const { uv } = P; const deep = curve(c.deep);
  // 一圈的下半：x 從左到右，貼著罩子的邊往裡沉 2 公分，中間往下鼓
  const row = (z) => range(-1, 1, 16).map((t) => { const x = Math.sin((t * Math.PI) / 2) * c.half; const base = -Math.sqrt(R(z) ** 2 - x * x) + 0.02; const u = Math.abs(x) / c.half; return [x, base - (0.02 + deep(z)) * (1 - u ** 4) ** (1 / 2.6), z]; });
  A.air(M.skin, smooth(grid([c.z0, ...range(c.z0 + 0.012, c.z0 + 0.1, 5), ...range(c.z0 + 0.14, c.z1, 9)].map((z) => row(z).map((p) => [...p, ...uv(p[0] >= 0 ? 'fusR' : 'fusL', z, P.under + Math.abs(p[0]) * 0.4)]))), 45), 'nose');
  // 唇口上的開口：一圈邊，後面是真的風道，往後往下彎 33 公分；罩子擋在風道裡的那一塊先挖掉（見 hole）
  const [r0, r1] = c.open; const w = c.half - 0.012; const z = c.z0 - 0.012; const loop = (q, a, b, k = 0) => { const arc = (r, back) => range(-1, 1, 10).map((t) => { const x = t * (w - k); return [x * back, -Math.sqrt(r * r - x * x), q]; }); return [...arc(a + k, 1), ...arc(b - k, -1)]; };
  const ring = [[0.02, 0], [0.002, 0.001], [0, 0.005], [0.003, 0.009], [0.012, 0.011]].map(([d, k]) => loop(z + d, r0, r1, k)); for (const flip of [false, true]) A.air(M.black, smooth(grid(ring, { wrap: true, flip }), 60), 'nose');
  const duct = [[z + 0.012, r0 + 0.011, r1 - 0.011], ...c.duct].map(([q, a, b]) => loop(q, a, b, 0.0).map((p) => [p[0] * (1 - 0.011 / w), p[1], p[2]])); for (const flip of [false, true]) A.air(M.lining, smooth(grid(duct, { wrap: true, flip }), 60), 'nose'); A.air(M.dark, face(duct.at(-1), [0, 0, -1]), 'nose');
  const lip = row(c.z0); A.air(M.black, smooth(grid([lip, lip.map((p) => [p[0] * 0.96, Math.max(p[1], -r1 + 0.004), z + 0.004])]), 60), 'nose');
}

// 機身上的機槍開口：一根斜斜露出甲板的半管，口朝前，裡面是黑的
export function ports(P, M, A, F) {
  const { from, to, r, x } = P.ports; const deck = (px, z) => { let [a, b] = [0, Math.PI / 2]; const q = Math.max(z, P.front + 0.005); for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (F.ring(q, m)[0] > px) a = m; else b = m; } return F.ring(q, a)[1]; };
  // k 是從口到尾；每一圈是左到右的拱，兩腳埋進甲板 1 公分
  const arch = (z, w, h, lean = 0) => range(-1, 1, 14).map((t) => { const u = Math.sin((t * Math.PI) / 2); const px = x + u * w; const e = Math.sqrt(Math.max(0, 1 - u * u)); return [px, deck(px, z) - 0.01 + h * e, z + lean * e]; });
  const L = to - from; const rows = range(0, 1, 9).map((k) => { const t = Math.max(0, (k - 0.35) / 0.65); const e = Math.sqrt(Math.max(0, 1 - t * t)); return arch(from + L * k, Math.max(0.002, r * mix(0.93, 1, Math.min(1, k * 4)) * e), 0.012 + 0.03 * e, 0.06 * Math.max(0, 1 - k * 2.2)); });
  const body = smooth(grid(rows), 60); const up = body[Math.floor(body.length / 2)][0][6] > 0; A.pair(M.skinPlain, up ? body : smooth(grid(rows, { flip: true }), 60), 'body');
  const back = 0.07; const inn = [[0, 0.93, 0.04, 0.06], [0.004, 0.9, 0.036, 0.06], [back, 0.82, 0.03, 0]].map(([d, k, h, lean]) => arch(from + d, r * k, h, lean)); for (const flip of [false, true]) A.pair(M.black, smooth(grid(inn, { flip }), 60), 'body'); A.pair(M.black, smooth(grid([rows[0], inn[0]]), 60), 'body'); A.pair(M.black, smooth(grid([rows[0], inn[0]], { flip: true }), 60), 'body');
  A.pair(M.black, face([...inn.at(-1), [x + r * 0.9, deck(x + r, from) - 0.03, from + back], [x - r * 0.9, deck(x - r, from) - 0.03, from + back]], [0, 0, -1]), 'body');
  A.pair(M.black, smooth(grid([[from + 0.002, -0.05], ...range(from + 0.002, from + 0.13, 5).map((z) => [z, 0.005])].map(([z, up]) => range(-1, 1, 4).map((t) => { const px = x + t * r * 0.88; return [px, deck(px, z) + up, z]; })), { flip: true }), 30), 'body'); // 口裡的地板
}

// 集合排氣管：從最下面那片風門底下出來，貼著機身往後，出口斜切
export function stubs(P, M, A, F) {
  ports(P, M, A, F);
  const { a, r, from, to } = P.pipe; const on = (z, off) => { const q = Math.max(z, P.front + 0.015); const e = 0.02; const s = F.ring(q, a); const [p, w] = [F.ring(q, a - e), F.ring(q, a + e)]; const n = unit([w[1] - p[1], -(w[0] - p[0]), 0]); return [s[0] + n[0] * off, s[1] + n[1] * off, z]; };
  const L = to - from; const path = [[0, -0.1], [0.28, -0.062], [0.44, -0.012], [0.62, 0.038], [0.8, 0.057], [1, 0.063]].map(([t, off]) => on(from + L * t, off)); A.pair(M.burnt, smooth(tube(path, [r * 0.95, r, r, r, r * 0.98], 16, { caps: false }), 50), 'body');
  const ax = unit(sub(path.at(-1), path.at(-2))); A.pair(M.black, smooth(lathe(path.at(-1), ax.map((x) => -x), [[0, r * 0.98], [0.002, r * 0.86], [0.16, r * 0.84], [0.16, 0.0001]], 16), 40), 'body'); A.pair(M.burnt, smooth(lathe(add(path.at(-1), ax, -0.03), ax, [[0, r * 0.98], [0.006, r * 1.09], [0.02, r * 1.09], [0.026, r * 0.98]], 16), 40), 'body'); // 出口的箍
}

// 機砲：前緣上一個小圓孔，砲管不伸出來；其餘（空速管、燈、天線）照樣板
export function trim(P, M, A, W) {
  trim0({ ...P, guns: { ...P.guns, wing: [] } }, M, A, W); const g = P.guns.wing; const z0 = W.le(g.x);
  A.pair(M.skinPlain, smooth(lathe([g.x, g.y, z0 - 0.006], [0, 0, 1], [[0.05, 0.026], [0.002, 0.027], [0, 0.032], [0.004, 0.037], [0.06, 0.046]], 16), 50)); A.pair(M.gun, smooth(lathe([g.x, g.y, g.z + 0.006], [0, 0, 1], [[0.03, 0.011], [0, 0.0115], [0, 0.019], [0.12, 0.02]], 14), 40)); A.pair(M.black, smooth(lathe([g.x, g.y, g.z + 0.03], [0, 0, -1], [[0, 0.0001], [0, 0.027]], 12), 20));
  const { at, r } = P.loop; const ring = range(0, 2 * Math.PI, 24).map((t) => [0, at[1] + Math.sin(t) * r, at[2] + Math.cos(t) * r]); A.air(M.black, smooth(tube(ring, 0.012, 8, { caps: false }), 60), 'body'); A.air(M.black, smooth(tube([[0, at[1] - r, at[2]], [0, P.cockpit.sill - 0.03, at[2]]], 0.02, 10), 40), 'body');
}

// 飛行員照樣板；手臂上緣多一個肩膀，袖子才接得到身體
export function outside(P, M, A, F) {
  outside0(P, M, A, F); const [, dy, dz] = P.cockpit.at; const at = [0.188, 0.565 + dy, 0.02 + dz]; const ball = lathe(at, [0, 1, 0], range(-1, 1, 8).map((t) => [Math.sin((t * Math.PI) / 2) * 0.062, Math.max(0.0002, Math.cos((t * Math.PI) / 2) * 0.067)]), 12); const n = A.node('fine', { view: 'outside' }); for (const s of [1, -1]) n.put(M.canvas, smooth(s > 0 ? ball : lathe([-at[0], at[1], at[2]], [0, 1, 0], range(-1, 1, 8).map((t) => [Math.sin((t * Math.PI) / 2) * 0.062, Math.max(0.0002, Math.cos((t * Math.PI) / 2) * 0.067)]), 12), 70));
}
// 起落架照樣板；輪艙頂的後緣有一條 3 公釐的縫會透光，在艙頂上面再蓋一片朝下的
export function gear(P, M, A, W, G) {
  gear0(P, M, A, W, G); const [wx, wz] = P.gear.well; const R = P.gear.tyre + 0.055; const root = P.wing.in + 0.03; const up = (x, z) => { const q = Math.max(x, root); return W.point(q, W.frac(q, z), true)[1] - 0.006; };
  const rows = range(wz - R, wz + R, 12).map((z) => range(wx - R, wx + R, 10).map((x) => [x, up(x, z), z])); const t = smooth(grid(rows), 40); A.pair(M.well, t[0][0][6] < 0 ? t : smooth(grid(rows, { flip: true }), 40));
}
