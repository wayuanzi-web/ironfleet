// 大和修補程式：內建動作做不到的寫在這裡。default 改平常版（patch.json 的步驟全部做完才跑），close 改近景。
// 兩邊都做同一件事：經典版原檔有些小件沒有接在船上，這裡移到該貼著的地方；水上機底下補一台彈射台車。轉軸與接點都不動。
import { apply, find, triangles } from '../lib/doc.mjs';
import { mountsOf } from '../lib/mounts.mjs';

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
function drop(n, box, count, tris) { const gone = new Map(); for (const q of grab(n, box, count, tris)) (gone.get(q.prim) || gone.set(q.prim, new Set()).get(q.prim)).add(q.at); for (const [prim, set] of gone) { const c = cornersOf(prim); const keep = []; for (let i = 0; i + 2 < c.length; i += 3) if (!set.has(i)) keep.push(c[i], c[i + 1], c[i + 2]); prim.setIndices(prim.getIndices().clone().setArray(new (prim.getAttribute('POSITION').getCount() > 65535 ? Uint32Array : Uint16Array)(keep))); } }
const FACES = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]];
function boxes(n, mat, list, paint) { // 加方塊到某一種材質的那一片：[[中心, 大小]…]；顏色是線性值
  const prim = own(n).listPrimitives().find((p) => (p.getMaterial().getExtras().from || p.getMaterial().getName()) === mat); if (!prim) throw new Error(`${n.getName()} 沒有材質 ${mat}`); const names = prim.listSemantics(); const add = Object.fromEntries(names.map((s) => [s, []])); const idx = cornersOf(prim); let base = prim.getAttribute('POSITION').getCount();
  for (const [c, s] of list) for (const [ax, sg] of FACES) { const [u, v] = [(ax + 1) % 3, (ax + 2) % 3]; const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = [...c]; p[ax] += (sg * s[ax]) / 2; p[u] += (a * s[u]) / 2; p[v] += (b * s[v]) / 2; return p; }); const nr = [0, 0, 0]; nr[ax] = sg;
    for (const p of quad) for (const k of names) { const w = prim.getAttribute(k).getElementSize(); add[k].push(...(k === 'POSITION' ? inside(n, p) : k === 'NORMAL' ? nr : k.startsWith('COLOR') ? [...paint, 1].slice(0, w) : new Array(w).fill(0))); } idx.push(...(sg > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => base + i)); base += 4; }
  for (const k of names) { const a = prim.getAttribute(k).getArray(); const b = new a.constructor(a.length + add[k].length); b.set(a); b.set(add[k], a.length); fresh(prim, k, b); } prim.setIndices(prim.getIndices().clone().setArray(base > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)));
}
const STEEL = [0.12, 0.13, 0.135];

// 彈射台車：水上機停在右舷彈射器上，原檔的浮筒懸在軌道上方。台車用兩根橫梁托住兩個浮筒（外形是推估）
const TROLLEY = [[[9.86, 10.66, 113.8], [1.3, 0.2, 2.7]], ...[113.0, 114.6].flatMap((z) => [[[9.85, 10.83, z], [4.2, 0.16, 0.22]], [[8.15, 10.92, z], [0.5, 0.1, 0.46]], [[11.55, 10.92, z], [0.5, 0.1, 0.46]]])];
const CHOCKS = [113.0, 114.6].flatMap((z) => [7.78, 8.52, 11.18, 11.92].map((x) => [[x, 11.03, z], [0.07, 0.3, 0.3]])); // 近看才有：夾住浮筒的擋塊
const DOORS = [['T1_m', [0, 8.47, -41.08], [0, 0, -0.15]], ['T2_m', [0, 11.42, -18.48], [0, 0, -0.15]], ['T3_m', [0, 10.52, 54.28], [0, 0, 0.15]]]; // 主砲塔背面的門，貼回後牆
// 高角砲（座標是原型自己的）：座椅的支臂、手輪的軸與輪輻接到砲架側板；近景有罩的那一種，砲尾接到砲管
const both = (l) => l.flatMap(([c, z]) => [[c, z], [[-c[0], c[1], c[2]], z]]);
const SEAT = both([[[1.37, 1.2, 0.5], [0.5, 0.06, 0.1]]]);
const WHEEL = both([[[1.22, 1.75, 0.1], [0.2, 0.06, 0.06]], [[1.3, 1.75, 0.1], [0.03, 0.46, 0.03]], [[1.3, 1.75, 0.1], [0.03, 0.03, 0.42]]]);
const BREECH = both([[[0.55, 1.75, -0.65], [0.24, 0.24, 2.7]]]);
const around = (c, r) => [c.map((v, i) => v - r[i]), c.map((v, i) => v + r[i])];
const doors = (d) => { for (const [n, c, by] of DOORS) shift(find(d, n), around(c, [0.7, 1, 0.12]), 2, by); shift(find(d, 'S2_m'), around([0, 14.88, 43.38], [0.45, 0.65, 0.12]), 2, [0, 0, 0.13]); };
const prop = (d, count) => shift(find(d, 'planes'), [[8.4, 12.3, 117.05], [11, 14.8, 117.6]], count, [0, 0, -0.22]); // 螺旋槳貼回機鼻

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

export default function (d, { find }) {
  if (!find(d, 'zone_bow')) return; // 量 expect 的時候只套前幾步：分區都放好了才跑
  const L0 = find(d, 'LOD0');
  L0.setExtras({ ...L0.getExtras(), mounts: mountsOf(L0.getExtras()).map(({ loose, ...q }) => ({ ...q, zone: zoneOfMount(q.id) })) });
  for (const [n, [part, zone, magazine]] of Object.entries(TURRETS)) { const t = find(d, n); t.setExtras({ ...t.getExtras(), part, zone, ...(magazine && { magazine }) }); }
  const sup = find(d, 'super');
  doors(d); shift(find(d, 'S1_m'), around([0, 15.49, -7.08], [0.45, 0.65, 0.12]), 2, [0, 0, -0.08]); prop(d, 4);
  boxes(sup, 'vc', TROLLEY, STEEL);
  shift(sup, around([0, 26.33, 18.12], [1.6, 0.85, 0.9]), 3, [0, 0, 0.36]); // 煙囪前面的汽笛平台，靠回煙囪
  shift(sup, around([0, 25.3, 40], [5.5, 0.65, 0.7]), 5, [0, -0.22, 0.2]); // 後艦橋的測距儀，坐回塔頂
  shift(sup, around([0, 8.68, 87.15], [1.4, 0.1, 1.4]), 1, [0, 0.34, 0]); for (const x of [11.12, -11.12]) shift(sup, around([x, 8.68, 100], [1.4, 0.1, 1.4]), 1, [0, 0.16, 0]); // 後甲板的艙蓋，原本埋在甲板下面
  shift(sup, around([0, 8.71, 108.6], [3.8, 0.15, 3.9]), 1, [0, 0, 0.11]); // 飛機庫的升降口蓋
  boxes(find(d, 'part_ha127o'), 'vc', [...SEAT, ...WHEEL], STEEL);
}

export function close(d, { find }) {
  const hull = find(d, 'hull');
  doors(d); shift(find(d, 'S1_m'), around([0, 15.49, -7.08], [0.45, 0.65, 0.12]), 2, [0, 0, -0.08]); prop(d, 4);
  boxes(hull, 'vc', [...TROLLEY, ...CHOCKS], STEEL);
  boxes(find(d, 'part_ha127o'), 'vc', WHEEL, STEEL); boxes(find(d, 'part_ha127'), 'vc', BREECH, STEEL);
  // 砲塔側面飄在半空的鉚釘（每顆 3 個三角形），拿掉；留下的都貼在牆上
  for (const [n, y, zs] of [['T1_m', 9.95, [-55.71, -55.29, -42.52]], ['T2_m', 12.9, [-33.11, -32.69, -19.92]], ['T3_m', 12, [68.91, 68.49, 55.72]]]) for (const x of [6.24, -6.24]) for (const z of zs) drop(find(d, n), around([x, y, z], [0.05, 0.06, 0.06]), 1, 3);
  for (const [n, y, zs] of [['S1_m', 16.84, [-15.36, -14.95]], ['S2_m', 16.24, [51.66, 51.25]]]) for (const x of [3.68, -3.68]) for (const z of zs) drop(find(d, n), around([x, y, z], [0.05, 0.06, 0.06]), 1, 3);
  for (const [x, n] of [[13.39, 48], [-13.38, 51]]) shift(hull, around([x, 7.09, -62.01], [0.52, 0.14, 0.5]), n, [0, -0.17, 0]); // 艏部機砲座裡的繩圈，放到地上
  boxes(hull, 'vc', [1.85, -1.85].flatMap((x) => [[[x, 8.2, -90.63], [0.06, 0.16, 0.06]], [[x, 8.26, -90.63], [0.7, 0.03, 0.03]], [[x, 8.26, -90.63], [0.03, 0.03, 0.7]]]), STEEL); // 錨機手輪的軸與輪輻
  shift(hull, around([0, 8.71, 108.6], [3.8, 0.15, 3.9]), 5, [0, 0, 0.11]); // 飛機庫的升降口蓋
}
