// 翔鶴型會動的零件：升降機三座、無線電桅六根、螺旋槳四具、方位盤與雷達。舵在 patch.json 用 split 切。
// 停在 0 的樣子和不會動的時候一樣：升降機平甲板、桅杆往外放平。尺寸與出處見模型旁邊的 refs.json。
import { find } from '../lib/doc.mjs';
import { flatten } from '../lib/cut.mjs';
import { loft } from '../lib/geom.mjs';
import { CLASS, COLOR, Kit, lumps, meshFrom } from './shokaku-class.mjs';

const { DARK, GREY, PALE, BRONZE } = COLOR;
export const MOVING = {
  lifts: [{ id: 'elev1', z: [-74, -58] }, { id: 'elev2', z: [-22, -10] }, { id: 'elev3', z: [34, 46] }], half: 6.5, down: 9.4, // 前 13×16、中後 13×12；下到下層機庫
  props: [[9, -6.9, 100.5], [-9, -6.9, 100.5], [3.6, -7.5, 111], [-3.6, -7.5, 111]], shaft: [[8.3, -5.6, 70], [3.2, -5.9, 78]], propR: 2.1, // 直徑 4.2。原檔的槳葉轉起來會插進船底，往外移到碰不到的地方（推估）
};
// 一片網格，座標改成從 at 算起；保留原來的貼圖座標
function prim(d, tris, mat, at) {
  const names = Object.keys(tris[0][0]); const b = d.getRoot().listBuffers()[0]; const p = d.createPrimitive().setMaterial(mat); const v = tris.flat(); const T = { 1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4' };
  for (const n of names) p.setAttribute(n, d.createAccessor().setType(T[v[0][n].length]).setArray(new Float32Array(v.flatMap((q) => (n === 'POSITION' ? q[n].map((x, k) => x - at[k]) : q[n])))).setBuffer(b));
  return p.setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(v.map((_, i) => i))).setBuffer(b));
}
export function joint(d, name, at, { axis, min, max, rate, slide }, parts) {
  const mesh = d.createMesh(name); for (const [tris, mat] of parts) if (tris.length) mesh.addPrimitive(prim(d, tris, mat, at)); const n = d.createNode(name).setMesh(mesh).setTranslation(at).setExtras({ pivot: at, axis, min, max, rate, ...(slide && { slide: true }) }); find(d, 'LOD0').addChild(n); return n;
}
// 升降機：原檔的甲板本來就把三塊台面分開、低 31 公分；台面與接縫線交給升降機，底下補台身、導軌與井壁。形狀沒有動，只是分成兩份
function lifts(d, paint, seams) {
  const deck = find(d, 'deck'); const [p] = deck.getMesh().listPrimitives(); let rest = flatten(p, deck.getMatrix()); const mat = p.getMaterial(); const H = MOVING.half; const well = new Kit(); const top = 15.08;
  for (const { id, z: [a, b] } of MOVING.lifts) {
    const on = (t) => t.every((v) => { const [x, y, z] = v.POSITION; return y < 15.12 && Math.abs(x) < H + 0.02 && z > a - 0.02 && z < b + 0.02; }); const mine = rest.filter(on); rest = rest.filter((t) => !on(t)); if (!mine.length) throw new Error(`${id} 找不到台面`);
    const K = new Kit(); const [c, l] = [(a + b) / 2, b - a]; K.box(GREY, [0, top - 0.62, c], [2 * H - 0.06, 0.6, l - 0.06]); for (const x of [-4.2, 0, 4.2]) K.box(DARK, [x, top - 1.05, c], [0.35, 0.45, l - 1]); for (const q of [a + 1.5, c, b - 1.5]) K.box(DARK, [0, top - 1.0, q], [2 * H - 1, 0.4, 0.35]);
    joint(d, id, [0, top, c], { axis: [0, 1, 0], min: -MOVING.down, max: 0, rate: 0.6, slide: true }, [[mine, mat], [[...K.tris(), ...seams.filter(on)], paint]]);
    const [w, y0] = [H + 0.12, top - MOVING.down - 1.25]; const ring = [[-w, a - 0.12], [w, a - 0.12], [w, b + 0.12], [-w, b + 0.12], [-w, a - 0.12]]; well.wall(PALE, { pts: ring, y0, y1: top + 0.2, t: 0.1 }); well.prism(DARK, { pts: ring.slice(0, 4), y0: y0 - 0.15, y1: y0 + 0.02 });
    for (const [x, z] of [[-w, a + 1.2], [w, a + 1.2], [-w, b - 1.2], [w, b - 1.2]]) well.box(DARK, [x - Math.sign(x) * 0.06, y0, z], [0.1, top - y0, 0.35]); for (const y of [top - 4.6, top - 5]) well.wall(GREY, { pts: ring, y0: y, y1: y + 0.12, t: 0.16 }); // 上層機庫地板的邊
  }
  const keep = Object.fromEntries(p.listSemantics().map((s) => [s, 1])); const next = prim(d, rest.map((t) => t.map((v) => Object.fromEntries(Object.entries(v).filter(([k]) => keep[k])))), mat, [0, 0, 0]); const m = deck.getMesh(); m.removePrimitive(p); m.addPrimitive(next); return well.tris();
}
// 無線電桅：三根主桿的格子桅，根部鉸鏈，往外放平
function radioMasts(d, paint) {
  let i = 0; const L = 9; for (const s of [1, -1]) for (const z of CLASS.masts[s > 0 ? 'right' : 'left']) {
    const at = [s * 15.45, CLASS.aa.y + 0.38, z]; const K = new Kit(); const P = (t, a, b) => { const w = 0.34 * (1 - (0.72 * t) / L); return [at[0] + s * t, at[1] + a * w + 0.02, z + b * w]; }; const C = [[0.9, 0], [-0.45, 0.8], [-0.45, -0.8]];
    for (const [a, b] of C) K.rod(PALE, P(0, a, b), P(L, a, b), 0.045, 5); for (let k = 0; k <= 12; k++) { const t = (k * L) / 12; for (let q = 0; q < 3; q++) { const [m, n] = [C[q], C[(q + 1) % 3]]; K.rod(DARK, P(t, ...m), P(t, ...n), 0.022, 3); if (k < 12) K.rod(DARK, P(t, ...m), P(t + L / 12, ...n), 0.018, 3); } }
    K.rod(DARK, [at[0], at[1], z - 0.42], [at[0], at[1], z + 0.42], 0.09, 8); K.rod(DARK, [at[0] + s * (L - 1.1), at[1], z - 1.1], [at[0] + s * (L - 1.1), at[1], z + 1.1], 0.045, 5);
    joint(d, `mast${++i}`, at, { axis: [0, 0, 1], min: s > 0 ? 0 : -1.5, max: s > 0 ? 1.5 : 0, rate: 0.15 }, [[K.tris(), paint]]);
  }
}
// 螺旋槳：三葉，葉片有扭轉與厚度
function propellers(d, paint) {
  const R = MOVING.propR; MOVING.props.forEach(([x, y, z], i) => {
    const K = new Kit(); const turn = x > 0 ? 1 : -1; K.rod(BRONZE, [x, y, z - 0.75], [x, y, z + 0.6], 0.42, 14); K.rod(BRONZE, [x, y, z + 0.55], [x, y, z + 0.95], 0.3, 14); K.rod(BRONZE, [x, y, z + 0.9], [x, y, z + 1.15], 0.16, 10);
    for (let b = 0; b < 3; b++) { const A = (b * 2 * Math.PI) / 3 + 0.4; const rings = []; for (let k = 0; k <= 8; k++) { const t = k / 8; const r = 0.36 + (R - 0.36) * t; const chord = 0.62 + 0.95 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.82)); const w = (t > 0.93 ? 0.55 : 1) * chord; const pitch = Math.atan(1.05 / (0.35 + t * 1.5)); const th = 0.13 * (1 - t) + 0.02; rings.push([[-0.5, 0], [-0.2, 1], [0.2, 1], [0.5, 0], [0.2, -1], [-0.2, -1]].map(([c, f]) => { const [u, n] = [c * w, f * th]; const across = u * Math.cos(pitch) - n * Math.sin(pitch); const along = (u * Math.sin(pitch) + n * Math.cos(pitch)) * turn; return [x + Math.cos(A) * r - Math.sin(A) * across, y + Math.sin(A) * r + Math.cos(A) * across, z - 0.05 + along]; })); } loft(K.s(BRONZE), turn > 0 ? rings : rings.map((q) => [...q].reverse())); }
    joint(d, `prop${i + 1}`, [x, y, z], { axis: [0, 0, 1], min: -1e6, max: 1e6, rate: 31 }, [[K.tris(), paint]]);
  });
}
// 槳軸與人字架：軸從船底斜著出來，架子撐在槳轂前面
function shafts(K) {
  MOVING.props.forEach(([x, y, z], i) => { const s = Math.sign(x); const [a, b, c] = MOVING.shaft[i >> 1]; K.rod(PALE, [s * a, b, c], [x, y, z - 0.6], 0.27, 10); const q = z - 1.7; K.rod(PALE, [x, y + 0.05, q - 0.55], [x, y, q + 0.55], 0.42, 12); for (const [u, v] of i < 2 ? [[6.2, -5.2], [7.4, -3.6]] : [[1.6, -4.6], [4.4, -4.2]]) K.prism(PALE, { pts: [[x - 0.09, q - 0.4], [x + 0.09, q - 0.4], [x + 0.09, q + 0.4], [x - 0.09, q + 0.4]], y0: y, y1: v, top: [[s * u - 0.09, q - 0.4], [s * u + 0.09, q - 0.4], [s * u + 0.09, q + 0.4], [s * u - 0.09, q + 0.4]] }); });
}
export function moving(d, director) {
  const sup = find(d, 'super'); const fine = find(d, 'fine'); const [sp] = sup.getMesh().listPrimitives(); const [fp] = fine.getMesh().listPrimitives(); const paint = sp.getMaterial();
  const seam = (l) => l.hi[1] < 15.12 && l.lo[1] > 15.06 && l.lo[0] > -6.52 && l.hi[0] < 6.52; const blade = (l) => l.hi[1] < -3.5 && l.lo[2] > 40 && l.hi[2] < 108.5; // 舊的槳葉、槳轂、軸與支架
  meshFrom(d, sp, lumps(flatten(sp, sup.getMatrix())).filter((l) => !blade(l)).flatMap((l) => l.list)); const old = lumps(flatten(fp, fine.getMatrix())); const seams = old.filter(seam).flatMap((l) => l.list); const well = lifts(d, paint, seams); const ring = new Kit(); ring.rod(GREY, [12.6, 24.2, -30.5], [12.6, 24.8, -30.5], 0.6, 14); /* 方位盤的座圈 */ shafts(ring); meshFrom(d, fp, [...old.filter((l) => !seam(l) && !blade(l)).flatMap((l) => l.list), ...well, ...ring.tris()]);
  radioMasts(d, paint); propellers(d, paint); joint(d, 'radar1', [12.6, 24.45, -30.5], { axis: [0, 1, 0], min: -2.6, max: 2.6, rate: 0.2 }, [[director, paint]]); // 方位盤帶著 21 號雷達一起轉
}
