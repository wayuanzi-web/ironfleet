// 大和修補程式：內建動作做不到的寫在這裡。default 改平常版（patch.json 的步驟全部做完才跑），close 改近景。
// 兩邊都做同一件事：經典版原檔有些小件沒有接在船上，這裡移到該貼著的地方；水上機底下補一台彈射台車。轉軸與接點都不動。
import fs from 'node:fs';
import { apply, find, triangles } from '../lib/doc.mjs';
import { subset } from '../lib/lumps.mjs';
import { mountsOf } from '../lib/mounts.mjs';
import sharp from 'sharp';
import { read } from '../lib/process.mjs';
import { pixels, webpRaw } from '../lib/textures.mjs';

// ── 改網格的小工具（座標都是全船座標；砲的原型是原型自己的座標）──
const own = (n) => { let m = n.getMesh(); if (m.listParents().filter((p) => p.propertyType === 'Node').length > 1) { m = m.clone(); for (const p of m.listPrimitives()) { m.removePrimitive(p); m.addPrimitive(p.clone()); } n.setMesh(m); } return m; };
const back = (n, v) => { const m = n.getWorldMatrix(); const s = m[0] ** 2 + m[1] ** 2 + m[2] ** 2; return [0, 1, 2].map((k) => (m[k * 4] * v[0] + m[k * 4 + 1] * v[1] + m[k * 4 + 2] * v[2]) / s); }; // 全船的位移換成節點自己的（只有旋轉與等比縮放）
const inside = (n, p) => { const m = n.getWorldMatrix(); return back(n, [p[0] - m[12], p[1] - m[13], p[2] - m[14]]); };
const cornersOf = (p) => { const ix = p.getIndices(); return ix ? Array.from(ix.getArray()) : Array.from({ length: p.getAttribute('POSITION').getCount() }, (_, i) => i); };
// 連在一起的三角形是一塊；回傳整塊都在方塊裡的那幾塊：[{ prim, corners }]
function lumps(n, [lo, hi], tris = null) {
  const m = n.getWorldMatrix(); const id = new Map(); const up = []; const top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; const all = [];
  for (const prim of own(n).listPrimitives()) { const pos = prim.getAttribute('POSITION'); const c = cornersOf(prim); for (let i = 0; i + 2 < c.length; i += 3) { const t = [0, 1, 2].map((k) => { const w = apply(m, pos.getElement(c[i + k], [0, 0, 0])); const key = w.map((v) => Math.round(v * 1000)).join(); if (!id.has(key)) { id.set(key, up.length); up.push(up.length); } return [id.get(key), w]; }); up[top(t[0][0])] = top(t[1][0]); up[top(t[1][0])] = top(t[2][0]); all.push({ prim, at: i, t }); } }
  const by = new Map(); for (const q of all) { const k = top(q.t[0][0]); const g = by.get(k) || by.set(k, { in: true, list: [] }).get(k); g.list.push(q); if (g.in) g.in = q.t.every(([, w]) => w.every((v, a) => v >= lo[a] && v <= hi[a])); }
  return [...by.values()].filter((g) => g.in && (!tris || g.list.length === tris)).map((g) => g.list);
}
const grab = (n, box, count, tris) => { const l = lumps(n, box, tris); if (l.length !== count) throw new Error(`${n.getName()} 在 ${JSON.stringify(box)} 找到 ${l.length} 塊，預期 ${count}`); return l.flat(); };
const fresh = (prim, name, arr) => { const a = prim.getAttribute(name); prim.setAttribute(name, a.clone().setArray(arr)); };
function shift(n, box, count, by) { // 把方塊裡的整塊移開
  const v = back(n, by); const hit = new Map(); for (const q of grab(n, box, count)) { const s = hit.get(q.prim) || hit.set(q.prim, new Set()).get(q.prim); const c = cornersOf(q.prim); for (let k = 0; k < 3; k++) s.add(c[q.at + k]); }
  for (const [prim, set] of hit) { const a = prim.getAttribute('POSITION').getArray().slice(); for (const i of set) for (let k = 0; k < 3; k++) a[i * 3 + k] += v[k]; fresh(prim, 'POSITION', a); }
}
function erase(list) { // 把這些三角形拿掉
  const gone = new Map(); for (const q of list) (gone.get(q.prim) || gone.set(q.prim, new Set()).get(q.prim)).add(q.at);
  for (const [prim, set] of gone) { const c = cornersOf(prim); const keep = []; for (let i = 0; i + 2 < c.length; i += 3) if (!set.has(i)) keep.push(c[i], c[i + 1], c[i + 2]); prim.setIndices(prim.getIndices().clone().setArray(new (prim.getAttribute('POSITION').getCount() > 65535 ? Uint32Array : Uint16Array)(keep))); }
}
const drop = (n, box, count, tris) => erase(grab(n, box, count, tris));
function hand(d, a, b, list) { // 從節點 a 搬到節點 b，樣子不變
  if (a.getWorldMatrix().some((v, i) => Math.abs(v - b.getWorldMatrix()[i]) > 1e-6)) throw new Error(`${a.getName()} 和 ${b.getName()} 的位置不同，不能直接搬`);
  const by = new Map(); for (const q of list) (by.get(q.prim) || by.set(q.prim, []).get(q.prim)).push(q.at / 3); const more = [...by].map(([prim, tris]) => subset(d, prim, tris)); erase(list); for (const p of more) own(b).addPrimitive(p);
}
const FACES = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]];
const boxQuads = ([c, s]) => FACES.map(([ax, sg]) => { const [u, v] = [(ax + 1) % 3, (ax + 2) % 3]; const nr = [0, 0, 0]; nr[ax] = sg; const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const q = [...c]; q[ax] += (sg * s[ax]) / 2; q[u] += (a * s[u]) / 2; q[v] += (b * s[v]) / 2; return q; }); return { p: sg > 0 ? p : p.reverse(), n: [nr, nr, nr, nr] }; });
function rodQuads(a, b, r, seg = 10) { // 圓桿，兩頭埋在別的東西裡，不封
  const len = Math.hypot(...b.map((v, k) => v - a[k])); const w = b.map((v, k) => (v - a[k]) / len); const h = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const cr = (x, y) => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; let u = cr(h, w); const l = Math.hypot(...u); u = u.map((x) => x / l); const v = cr(w, u);
  const ring = Array.from({ length: seg }, (_, i) => { const t = (i * 2 * Math.PI) / seg; return u.map((x, k) => x * Math.cos(t) + v[k] * Math.sin(t)); }); const at = (o, n) => o.map((x, k) => x + n[k] * r);
  return ring.map((n0, i) => { const n1 = ring[(i + 1) % seg]; return { p: [at(a, n0), at(a, n1), at(b, n1), at(b, n0)], n: [n0, n1, n1, n0] }; });
}
function add(n, mat, quads, paint) { // 加到某一種材質的那一片；paint 是線性的顏色
  const prim = own(n).listPrimitives().find((p) => (p.getMaterial().getExtras().from || p.getMaterial().getName()) === mat); if (!prim) throw new Error(`${n.getName()} 沒有材質 ${mat}`); const names = prim.listSemantics(); const more = Object.fromEntries(names.map((s) => [s, []])); const idx = cornersOf(prim); let base = prim.getAttribute('POSITION').getCount();
  for (const q of quads) { q.p.forEach((p, i) => { for (const k of names) { const w = prim.getAttribute(k).getElementSize(); more[k].push(...(k === 'POSITION' ? inside(n, p) : k === 'NORMAL' ? q.n[i] : k.startsWith('COLOR') ? [...paint, 1].slice(0, w) : new Array(w).fill(0))); } }); idx.push(base, base + 1, base + 2, base, base + 2, base + 3); base += 4; }
  for (const k of names) { const a = prim.getAttribute(k).getArray(); const b = new a.constructor(a.length + more[k].length); b.set(a); b.set(more[k], a.length); fresh(prim, k, b); } prim.setIndices(prim.getIndices().clone().setArray(base > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)));
}
const boxes = (n, mat, list, paint) => add(n, mat, list.flatMap(boxQuads), paint);
const STEEL = [0.12, 0.13, 0.135]; const RED = [0.16, 0.03, 0.025]; // 船底的紅漆

// 彈射台車：零式水偵（detail/3.json 的 plane）擱在右舷彈射器上，兩根橫梁托住兩個浮筒。浮筒底是翹的，後面那根高 15 公分才碰得到（外形是推估）
const REST = [[114.9, 0], [112.95, 0.15]]; const FLOATS = [8.2, 11.5]; // 橫梁的前後位置、加高多少；兩個浮筒的左右位置
const TROLLEY = [[[9.86, 10.66, 113.95], [1.3, 0.2, 2.7]], [[9.86, 10.84, 112.95], [1.3, 0.18, 0.22]], ...REST.flatMap(([z, up]) => [[[9.85, 10.83 + up, z], [4.2, 0.16, 0.22]], ...FLOATS.map((x) => [[x, 10.92 + up, z], [0.5, 0.1, 0.46]])])];
const CHOCKS = REST.flatMap(([z, up]) => FLOATS.flatMap((x) => [-0.37, 0.37].map((a) => [[x + a, 11.03 + up, z], [0.07, 0.3, 0.3]]))); // 近看才有：夾住浮筒的擋塊
const DOORS = [['T1_m', [0, 8.47, -41.08], [0, 0, -0.15]], ['T2_m', [0, 11.42, -18.48], [0, 0, -0.15]], ['T3_m', [0, 10.52, 54.28], [0, 0, 0.15]]]; // 主砲塔背面的門，貼回後牆
// 高角砲（座標是原型自己的）：座椅的支臂、手輪的軸與輪輻接到砲架側板；近景有罩的那一種，砲尾接到砲管
const both = (l) => l.flatMap(([c, z]) => [[c, z], [[-c[0], c[1], c[2]], z]]);
const SEAT = both([[[1.37, 1.2, 0.5], [0.5, 0.06, 0.1]]]);
const WHEEL = both([[[1.22, 1.75, 0.1], [0.2, 0.06, 0.06]], [[1.3, 1.75, 0.1], [0.03, 0.46, 0.03]], [[1.3, 1.75, 0.1], [0.03, 0.03, 0.42]]]);
const BREECH = both([[[0.55, 1.75, -0.65], [0.24, 0.24, 2.7]]]);
// 外側螺旋槳：原檔放在船尾前面 99.3 公尺處，槳葉有一半埋在船底裡，轉起來會穿過船殼。patch.json 往後移了 9 公尺，這裡補槳軸與支架
const SHAFT = [1, -1].flatMap((x) => [[[x * 10.8, -7.6, 96], [x * 10.8, -7.6, 107.6], 0.34], [[x * 10.8, -7.6, 105.6], [x * 10.8, -3.6, 105.6], 0.2], [[x * 10.8, -7.6, 105.6], [x * 7.6, -5.4, 105.6], 0.2]]);
const around = (c, r) => [c.map((v, i) => v - r[i]), c.map((v, i) => v + r[i])];
const doors = (d) => { for (const [n, c, by] of DOORS) shift(find(d, n), around(c, [0.7, 1, 0.12]), 2, by); shift(find(d, 'S2_m'), around([0, 14.88, 43.38], [0.45, 0.65, 0.12]), 2, [0, 0, 0.13]); };

// 每座小砲屬於哪一區：那一區壞了，那座砲就不能打。照砲座站的位置分；塔樓上的跟艦橋，貼著副砲塔的跟副砲塔。
const SIDE = (a, b) => ({ odd: a, even: b }); // 經典版的編號：單數在右舷、雙數在左舷，中線上的另外寫
const GROUPS = [
  [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34], SIDE('aa-starboard', 'aa-port')], // 甲板兩側
  [[11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 39, 40, 41, 42, 43, 44], SIDE('ha-starboard', 'ha-port')], // 高角砲平台上，夾在高角砲中間
  [[35, 36, 37, 38, 52], 'aa-stern'], [[45, 46, 50, 51, 54], 'aa-bow'], [[47, 48, 49], 'bridge'], [[53], 'secondary-2'],
];
export function zoneOfMount(id) {
  const n = Number(id.slice(2)); const pick = (z) => (typeof z === 'string' ? z : n % 2 ? z.odd : z.even);
  if (id.startsWith('ha')) return pick(SIDE('ha-starboard', 'ha-port'));
  const g = GROUPS.find(([l]) => l.includes(n)); if (!g) throw new Error(`砲座 ${id} 沒有寫屬於哪一區`); return pick(g[1]);
}
// 主砲塔與副砲塔：登記成砲座，寫明哪一區壞了不能打、彈藥庫是哪一個。副砲的彈藥庫沒有自己的分區，不寫
const TURRETS = { T1: ['jp-46cm-triple', 'turret-1', 'magazine-1'], T2: ['jp-46cm-triple', 'turret-2', 'magazine-2'], T3: ['jp-46cm-triple', 'turret-3', 'magazine-3'], S1: ['jp-155mm-triple', 'secondary-1'], S2: ['jp-155mm-triple', 'secondary-2'] };

export default async function (d, { find }) {
  if (!find(d, 'zone_bow')) return; // 量 expect 的時候只套前幾步：分區都放好了才跑
  const L0 = find(d, 'LOD0');
  L0.setExtras({ ...L0.getExtras(), mounts: mountsOf(L0.getExtras()).map(({ loose, ...q }) => ({ ...q, zone: zoneOfMount(q.id) })) });
  for (const [n, [part, zone, magazine]] of Object.entries(TURRETS)) { const t = find(d, n); t.setExtras({ ...t.getExtras(), part, zone, ...(magazine && { magazine }) }); }
  const sup = find(d, 'super');
  doors(d); shift(find(d, 'S1_m'), around([0, 15.49, -7.08], [0.45, 0.65, 0.12]), 2, [0, 0, -0.08]);
  boxes(sup, 'vc', TROLLEY, STEEL); add(sup, 'vc', SHAFT.flatMap((q) => rodQuads(...q)), RED);
  shift(sup, around([0, 26.33, 18.12], [1.6, 0.85, 0.9]), 3, [0, 0, 0.36]); // 煙囪前面的汽笛平台，靠回煙囪
  shift(sup, around([0, 25.3, 40], [5.5, 0.65, 0.7]), 5, [0, -0.22, 0]); // 後艦橋的測距儀，坐回塔頂
  shift(sup, around([0, 8.68, 87.15], [1.4, 0.1, 1.4]), 1, [0, 0.34, 0]); for (const x of [11.12, -11.12]) shift(sup, around([x, 8.68, 100], [1.4, 0.1, 1.4]), 1, [0, 0.16, 0]); // 後甲板的艙蓋，原本埋在甲板下面
  shift(sup, around([0, 8.71, 108.6], [3.8, 0.15, 3.9]), 1, [0, 0, 0.11]); // 飛機庫的升降口蓋
  boxes(find(d, 'part_ha127o'), 'vc', [...SEAT, ...WHEEL], STEEL);
  // 差 5～10 公分的小縫也一起貼緊
  shift(sup, around([0, 41.65, 5], [2.2, 0.75, 0.25]), 10, [0, -0.1, 0]); shift(find(d, 'hull'), around([0, 39.66, 2.07], [2.05, 0.25, 0.1]), 4, [0, 0, 0.056]); shift(find(d, 'hull'), around([0, 9.1, 122.15], [0.9, 0.45, 0.1]), 1, [0, 0.05, 0.02]);
  for (const n of ['part_aa25', 'part_aa25s', 'part_aa25t']) for (const x of [1, -1]) shift(find(d, n), around([x * 0.72, 1.15, 0.355], [0.06, 0.25, 0.15]), 1, [x * -0.055, 0, 0]);
  for (const [n, y, z] of [['T2_m', 14.55, -24.75], ['T3_m', 13.65, 60.55]]) for (const x of [3.9, -3.9]) for (const o of [1, -1]) shift(find(d, n), around([x + o * 0.72, y, z], [0.06, 0.25, 0.15]), 1, [o * -0.055, 0, 0]);
  for (const x of [1, -1]) drop(sup, around([x * 5.07, 9.5, 63.25], [1.9, 1, 4.1]), 4); // 三號砲塔底下的通風筒與艙蓋：平常藏在砲塔裡，留著會浮在砲塔井上
  wells(find(d, 'fine'), 24); await weather(d);
}

const MAST = [[[-8, 25.48, 31], [8, 45, 44]], [[-3.8, 19.3, 28.9], [3.8, 37, 37.4]]]; // 和 patch.json 的 mainmast 同一組方塊
// 砲塔井：砲塔掉了才看得到，平常蓋在砲塔裡面。一圈砲座圈（上緣炸得高低不齊）、往下越來越黑的內壁、黑的井底，主砲再加三根斷掉的揚彈筒。
// 甲板沒有開洞，井底比甲板高幾公分，所以甲板高度圖不變。[前後位置, 外半徑, 圈底, 井底, 上緣, 揚彈筒]
const WELLS = [[-49.8, 6.2, 6.9, 7.26, 8.1, 3], [-27.2, 7.1, 7.4, 8.44, 9.7, 3], [63, 6.2, 8.9, 9.08, 10, 3], [-12.7, 3.8, 8.5, 9, 13.9, 0], [49, 3.8, 8.9, 9.07, 13.3, 0]];
const SOOT = [[0.035, 0.032, 0.03], [0.014, 0.0125, 0.0115], [0.005, 0.0045, 0.004], [0.0006, 0.0006, 0.0006], [0.075, 0.08, 0.083]];
function wells(n, seg) {
  const face = (p, nr) => { const [a, b, c] = p; const u = b.map((v, k) => v - a[k]); const v = c.map((w, k) => w - a[k]); const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const up = x[0] * nr[0][0] + x[1] * nr[0][1] + x[2] * nr[0][2] >= 0; return up ? { p, n: nr } : { p: [...p].reverse(), n: [...nr].reverse() }; };
  const q = [[], [], [], [], []]; WELLS.forEach(([z, R, foot, floor, top, hoists], w) => {
    const r = R - 0.5; const dir = (i) => { const t = (i * 2 * Math.PI) / seg; return [Math.cos(t), 0, Math.sin(t)]; }; const at = (d, k, y) => [d[0] * k, y, z + d[2] * k]; const rim = Array.from({ length: seg }, (_, i) => top - Math.min(0.7, (top - floor) * 0.35) * (0.75 * Math.abs(Math.sin((i * 2 * Math.PI) / seg * 2.5 + w)) + 0.25 * Math.abs(Math.sin(i * 1.9 + w)))); // 固定的高低，不用亂數
    for (let i = 0; i < seg; i++) {
      const [a, b] = [dir(i), dir(i + 1)]; const [ya, yb] = [rim[i], rim[(i + 1) % seg]]; const inn = [a, b].map((d) => d.map((v) => -v)); const lay = (t, y) => floor + (y - floor) * t; const up = [0, 1, 0];
      const mid = foot + (top - foot) * 0.45; q[4].push(face([at(a, R, foot), at(b, R, foot), at(b, R, mid), at(a, R, mid)], [a, b, b, a])); q[0].push(face([at(a, R, mid), at(b, R, mid), at(b, R, yb), at(a, R, ya)], [a, b, b, a]), face([at(a, r, ya), at(b, r, yb), at(b, R, yb), at(a, R, ya)], [up, up, up, up]));
      [[1, 0.7], [0.7, 0.35], [0.35, 0]].forEach(([hi, lo], k) => q[k + 1].push(face([at(a, r, lay(lo, ya)), at(b, r, lay(lo, yb)), at(b, r, lay(hi, yb)), at(a, r, lay(hi, ya))], [inn[0], inn[1], inn[1], inn[0]])));
      if (i % 2 === 0) { const c = dir(i + 2); q[3].push(face([[0, floor, z], at(a, r, floor), at(b, r, floor), at(c, r, floor)], [up, up, up, up])); }
    }
    for (let i = 0; i < hoists; i++) { const t = (i * 2 * Math.PI) / 3 + 0.5; const [x, y] = [Math.cos(t) * 2.4, z + Math.sin(t) * 2.4]; q[2].push(...rodQuads([x, floor, y], [x, floor + (top - floor) * (0.45 + 0.2 * i), y], 0.55, 8)); }
  });
  q.forEach((l, k) => add(n, 'vc', l, SOOT[k]));
}
// 平常版的漆面：經典版的鏽水與髒污貼圖只有近景用，只載一段近景時隔壁那段會乾淨得跳色。這裡讓平常版用同一張，照近景的貼法（6 公尺一格，朝上朝下的面前後拉長 6 倍）；船側另外處理，見 side()
async function weather(d) {
  const src = await read(fs.readFileSync(new URL('../../../packs/pacific/models/sea/yamato-1945/source-close.glb', import.meta.url))); const from = src.getRoot().listMaterials().find((m) => m.getName() === 'vc').getBaseColorTexture();
  const tex = d.createTexture(from.getName()).setImage(from.getImage()).setMimeType(from.getMimeType()); const swap = new Map(); const L0 = find(d, 'LOD0'); await side(d, L0, src); lamps(d); const done = new Set(); 
  const go = (n) => { const mesh = n.getMesh(); if (mesh && !done.has(mesh)) { done.add(mesh); for (const p of mesh.listPrimitives()) dirty(d, p, tex, swap); } n.listChildren().forEach(go); }; go(L0);
  for (const n of d.getRoot().listNodes()) if (n.getName().startsWith('part_')) n.traverse((o) => { for (const p of o.getMesh()?.listPrimitives() || []) dim(p, [0.79, 0.78, 0.77]); }); // 小砲遠距層也在用，不貼圖，只調暗到那張圖的平均
}
// 船側：平常版原本是另一張乾淨的漆面，和近景接在一起會有一條直的色差。改用近景那一張（上半左舷、下半右舷，縮成一半大）；近景的舷窗是做出來的，貼圖上沒有，把平常版畫的舷窗蓋上去
const shrink = (img, w, h) => sharp(img).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer();
const nameOf = (p) => p.getMaterial().getExtras().from || p.getMaterial().getName();
const SIDEPX = [4096, 1024]; const HOLES = 0.47; const DARK = [45, 75]; // 舷窗只在這個比例以上的地方找；亮度低於 45 全蓋、高於 75 不蓋
async function side(d, L0, src) {
  const paint = (doc) => doc.getRoot().listMaterials().find((m) => m.getName() === 'hull'); const mat = paint(d); const [W, H] = SIDEPX; const half = H / 2;
  const [far, near] = await Promise.all([pixels(await shrink(paint(src).getBaseColorTexture().getImage(), W, H)), pixels(await shrink(mat.getBaseColorTexture().getImage(), W, half))]); const out = far.data;
  for (let y = 0; y < half * HOLES; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; const lum = (near.data[i] + near.data[i + 1] + near.data[i + 2]) / 3; const k = Math.min(1, Math.max(0, (DARK[1] - lum) / (DARK[1] - DARK[0]))); if (k) for (const o of [i, i + half * W * 4]) for (let c = 0; c < 3; c++) out[o + c] += (near.data[i + c] - out[o + c]) * k; }
  mat.getBaseColorTexture().setImage(await webpRaw(out, W, H, 4, 85)).setMimeType('image/webp'); let n = 0;
  L0.traverse((o) => { for (const p of o.getMesh()?.listPrimitives() || []) if (nameOf(p) === 'hull') { halves(p); n++; } }); if (n !== 3) throw new Error(`平常版的船側有 ${n} 片，預期 3（船身與兩片舵）`);
}
// 平常版把探照燈的鏡面、砲塔測距儀的窗畫成近白色，近景是暗的百葉窗與玻璃。調暗到差不多，換段時才不會一排亮點閃一下
const LAMPS = [['super', [7, 9, 20, 22, 16, 31], 100], ['super', [4.8, 5.8, 25, 27, 39, 41.5], 12], ['T1_m'], ['T2_m'], ['T3_m'], ['S1_m'], ['S2_m']]; // [節點, [離中線、高、前後的範圍], 至少幾個點]：探照燈、後測距儀兩端、砲塔。前測距儀在近景也是亮的，不動
function lamps(d) {
  for (const [name, box, least = 20] of LAMPS) {
    const node = find(d, name); const m = node.getWorldMatrix(); const v = [0, 0, 0, 0]; let n = 0;
    for (const p of own(node).listPrimitives()) {
      if (nameOf(p) !== 'vc') continue; const pos = p.getAttribute('POSITION'); const c = p.getAttribute('COLOR_0').clone();
      for (let i = 0; i < c.getCount(); i++) { c.getElement(i, v); if (v[1] < 0.3) continue; const [x, y, z] = apply(m, pos.getElement(i, [0, 0, 0])); const q = [Math.abs(x), y, z]; if (box && q.some((w, k) => w < box[k * 2] || w > box[k * 2 + 1])) continue; for (let k = 0; k < 3; k++) v[k] *= 0.22; c.setElement(i, v); n++; }
      p.setAttribute('COLOR_0', c);
    }
    if (n < least) throw new Error(`${name} 的亮面只找到 ${n} 個點`);
  }
}
function halves(prim) { // 右舷用下半張、左舷用上半張；中線上的點兩邊各一份
  const c = cornersOf(prim); const pos = prim.getAttribute('POSITION'); const set = `TEXCOORD_${prim.getMaterial().getBaseColorTextureInfo().getTexCoord()}`; const uv = prim.getAttribute(set); const x = c.map((i) => pos.getElement(i, [0, 0, 0])[0]); const seen = new Map(); const pick = []; const t = []; const idx = [];
  for (let i = 0; i + 2 < c.length; i += 3) { const s = x[i] + x[i + 1] + x[i + 2] > 0 ? 1 : 0; for (let k = 0; k < 3; k++) { const key = c[i + k] * 2 + s; if (!seen.has(key)) { seen.set(key, pick.length); pick.push(c[i + k]); const [u, v] = uv.getElement(c[i + k], [0, 0]); t.push(u, (v + s) / 2); } idx.push(seen.get(key)); } }
  repick(prim, pick, idx); prim.setAttribute(set, uv.clone().setArray(new Float32Array(t)).setNormalized(false));
}
function repick(prim, pick, idx) { // 頂點照清單重排
  for (const s of prim.listSemantics()) { const A = prim.getAttribute(s); const from = A.getArray(); const w = A.getElementSize(); const o = new from.constructor(pick.length * w); pick.forEach((v, j) => { for (let k = 0; k < w; k++) o[j * w + k] = from[v * w + k]; }); prim.setAttribute(s, A.clone().setArray(o)); }
  const B = prim.getAttribute('POSITION'); prim.setIndices(B.clone().setType('SCALAR').setArray(pick.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)));
}
function dim(p, k) { const a = p.getAttribute('COLOR_0'); if (!a || (p.getMaterial().getExtras().from || p.getMaterial().getName()) !== 'vc') return; const v = [0, 0, 0, 0]; const c = a.clone(); for (let i = 0; i < c.getCount(); i++) { c.getElement(i, v); for (let j = 0; j < 3; j++) v[j] *= k[j]; c.setElement(i, v); } p.setAttribute('COLOR_0', c); }
const grid = (l) => l.map((v) => Math.round(v * 512) / 512); // 一公分多一點，檔案壓得小
function dirty(d, prim, tex, swap) {
  const m = prim.getMaterial(); if ((m.getExtras().from || m.getName()) !== 'vc') return;
  if (!swap.has(m)) { const c = m.clone().setBaseColorTexture(tex); c.getBaseColorTextureInfo().setTexCoord(1).setWrapS(10497).setWrapT(10497); swap.set(m, c); }
  const c = cornersOf(prim); const pos = prim.getAttribute('POSITION'); const at = c.map((i) => pos.getElement(i, [0, 0, 0])); const seen = new Map(); const pick = []; const uv = []; const idx = [];
  for (let i = 0; i + 2 < c.length; i += 3) {
    const [a, b, e] = [at[i], at[i + 1], at[i + 2]]; const u = b.map((v, k) => v - a[k]); const v = e.map((w, k) => w - a[k]); const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]].map(Math.abs); const ax = n[1] >= n[0] && n[1] >= n[2] ? 1 : n[0] >= n[2] ? 0 : 2;
    for (let k = 0; k < 3; k++) { const key = c[i + k] * 3 + ax; if (!seen.has(key)) { seen.set(key, pick.length); pick.push(c[i + k]); const q = at[i + k]; uv.push(...grid(ax === 0 ? [q[2] / 6, 1 - q[1] / 6] : ax === 1 ? [q[0] / 6, 1 - q[2] / 36] : [q[0] / 6, 1 - q[1] / 6])); } idx.push(seen.get(key)); }
  }
  repick(prim, pick, idx); prim.setAttribute('TEXCOORD_1', d.createAccessor().setType('VEC2').setArray(new Float32Array(uv)).setBuffer(d.getRoot().listBuffers()[0])).setMaterial(swap.get(m));
}
// 近景的纜線：接在後桅、測距儀上的搬到 flags，和旗一起當成會掉的零件（rig_aft、rig_fore），桅杆倒了才不會有纜線掛在半空。
// 只碰到前艦橋的留在 fine
function rigging(d, find) {
  const all = lumps(find(d, 'fine'), [[-99, -99, -199], [99, 99, 199]]).map((list) => { const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]; for (const q of list) for (const [, w] of q.t) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], w[k]); hi[k] = Math.max(hi[k], w[k]); } return { list, lo, hi }; });
  const long = all.filter(({ lo, hi }) => hi[1] > 30 && (hi[1] - lo[1] > 3 || hi[2] - lo[2] > 20)); const aft = long.filter(({ hi }) => hi[2] > 33.5); const fore = long.filter(({ lo }) => lo[2] < -100);
  if (aft.length !== 27 || fore.length !== 1) throw new Error(`近景接在後桅的纜線有 ${aft.length} 條、接在艦首的有 ${fore.length} 條，預期 27、1`);
  hand(d, find(d, 'fine'), find(d, 'flags'), [...aft, ...fore].flatMap((g) => g.list));
  const fine = find(d, 'fine'); const hull = find(d, 'hull'); // 桅上的小件跟桅走（mainmast 只挑 hull），後測距儀兩端的蓋子留給測距儀
  const small = MAST.flatMap((b) => lumps(fine, b)); if (small.length !== 38) throw new Error(`後桅的小件有 ${small.length} 塊，預期 38`); hand(d, fine, hull, small.flat());
  const lids = [1, -1].flatMap((x) => lumps(hull, around([x * 5.05, 25.78, 40], [0.7, 0.3, 1.2]))); if (lids.length !== 6) throw new Error(`後測距儀的蓋子有 ${lids.length} 塊，預期 6`); hand(d, hull, fine, lids.flat());
}
export function close(d, { find }) {
  const hull = find(d, 'hull'); rigging(d, find); wells(find(d, 'fine'), 36);
  for (const x of [1, -1]) drop(hull, around([x * 5.07, 9.5, 63.25], [1.9, 1, 4.1]), 9); // 三號砲塔底下的通風筒與艙蓋：平常藏在砲塔裡，留著會浮在砲塔井上
  doors(d); shift(find(d, 'S1_m'), around([0, 15.49, -7.08], [0.45, 0.65, 0.12]), 2, [0, 0, -0.08]);
  boxes(hull, 'vc', [...TROLLEY, ...CHOCKS], STEEL); add(hull, 'vc', SHAFT.flatMap((q) => rodQuads(...q)), RED);
  boxes(find(d, 'part_ha127o'), 'vc', WHEEL, STEEL); boxes(find(d, 'part_ha127'), 'vc', BREECH, STEEL);
  // 砲塔側面飄在半空的鉚釘（每顆 3 個三角形），拿掉；留下的都貼在牆上
  for (const [n, y, zs] of [['T1_m', 9.95, [-55.71, -55.29, -42.52]], ['T2_m', 12.9, [-33.11, -32.69, -19.92]], ['T3_m', 12, [68.91, 68.49, 55.72]]]) for (const x of [6.24, -6.24]) for (const z of zs) drop(find(d, n), around([x, y, z], [0.05, 0.06, 0.06]), 1, 3);
  for (const [n, y, zs] of [['S1_m', 16.84, [-15.36, -14.95]], ['S2_m', 16.24, [51.66, 51.25]]]) for (const x of [3.68, -3.68]) for (const z of zs) drop(find(d, n), around([x, y, z], [0.05, 0.06, 0.06]), 1, 3);
  for (const [x, n] of [[13.39, 48], [-13.38, 51]]) shift(hull, around([x, 7.09, -62.01], [0.52, 0.14, 0.5]), n, [0, -0.17, 0]); // 艏部機砲座裡的繩圈，放到地上
  boxes(hull, 'vc', [1.85, -1.85].flatMap((x) => [[[x, 8.2, -90.63], [0.06, 0.16, 0.06]], [[x, 8.26, -90.63], [0.7, 0.03, 0.03]], [[x, 8.26, -90.63], [0.03, 0.03, 0.7]]]), STEEL); // 錨機手輪的軸與輪輻
  shift(hull, around([0, 9.1, 122.15], [0.85, 0.4, 0.06]), 1, [0, 0.055, 0.016]); // 艦尾的小板，貼回架子
  shift(hull, around([0, 8.71, 108.6], [3.8, 0.15, 3.9]), 5, [0, 0, 0.11]); // 飛機庫的升降口蓋
  for (const x of [1, -1]) for (const [z, dz] of [[18.2, -0.035], [21.6, 0.04], [25, 0.04], [28.39, 0.04]]) shift(hull, around([x * 7.82, 20.9, z], [0.14, 0.07, 0.08]), 1, [x * -0.05, 0.02, dz]);
  shift(hull, around([1.46, 21.14, -2.86], [0.1, 0.1, 0.1]), 1, [-0.053, 0, 0]);
}
