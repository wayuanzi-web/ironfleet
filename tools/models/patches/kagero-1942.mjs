// 陽炎型 1942 年：母檔是 1945 年的狀態，砲與雷達都和船身畫在同一片網格裡，所以一塊一塊認出來拿掉（數目對不上就停）。
// 拿掉：艦橋前的機砲與砲台、甲板室上的兩座機砲、單裝 14 挺、22 號與 13 號雷達。補回：後面第二座主砲（甲板室上，比最後一座高一層）。
// 留下的兩座三聯裝改成連裝。依據與推估寫在 packs/pacific/models/sea/kagero-1942/refs.json。
import { extra, find } from '../lib/doc.mjs';
import { flatten } from '../lib/cut.mjs';
import { mountsOf } from '../lib/mounts.mjs';
import { lumps } from './shokaku-class.mjs';

export const T3 = { up: 2.68, fore: -8.2, turn: 2.4 }; // 從最後一座主砲複製：高 2.68（甲板室頂 7.1 減主甲板 4.42）、往前 8.2 公尺；轉到 137 度，再轉會碰到後桅
export const TWIN = { ids: ['aa3', 'aa4'], arc: 1.25 };
const SINGLES = [[0, -50.5, 7.08], [3.6, -46, 6.97], [4.4, -20, 4.51], [4.6, 10, 4.46], [4.4, 21, 4.44], [3.8, 33.5, 4.42], [3.4, 46, 4.42], [0, 56, 4.44]].flatMap(([x, z, y]) => (x ? [[x, z, y], [-x, z, y]] : [[x, z, y]])); // 左右、前後、座底高
const box = (x, y, z) => (l) => [x, y, z].every(([a, b], k) => l.lo[k] >= a - 0.02 && l.hi[k] <= b + 0.02);
// 單裝一挺四塊：座、機匣、砲管、小防盾。只圈這四塊，旁邊的欄杆不會進來
const single = ([x, z, y]) => { const out = x ? Math.sign(x) : 0; const far = [x - (out < 0 ? 2.75 : 0.35), x + (out > 0 ? 2.75 : 0.35)]; const Q = [box([x - 0.2, x + 0.2], [y - 0.02, y + 0.95], [z - 0.2, z + 0.2]), box([x - 0.72, x + 0.72], [y + 0.72, y + 1.42], [z - 0.95, z + 0.95]), box(far, [y + 1, y + 1.4], [z - 2.5, z + 2.5])]; return (l) => l.list.length < 24 && Q.some((q) => q(l)); };
const OFF = {
  艦橋前的機砲與砲台: [box([-1.8, 1.8], [6.5, 9.8], [-34.9, -30.1]), 13], 甲板室上的機砲: [box([-5.3, 5.3], [7.1, 8.6], [26.3, 29.1]), 28],
  '22 號雷達與它的平台': [box([-1.2, 1.2], [15.4, 17.1], [-26.2, -23]), 4], '13 號雷達': [box([-0.45, 0.45], [10.7, 13.3], [22.7, 22.9]), 8],
  單裝機砲: [(l) => SINGLES.some((s) => single(s)(l)), SINGLES.length * 4],
};
const index = (d, p, tris) => p.setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(tris)).setBuffer(d.getRoot().listBuffers()[0]));
export default function (d) {
  const L0 = find(d, 'LOD0'); const body = find(d, 'LOD0_m'); const got = Object.fromEntries(Object.keys(OFF).map((k) => [k, 0])); const list = mountsOf(L0.getExtras()); const guns = TWIN.ids.map((id) => list.find((q) => q.id === id)); const ring = [];
  for (const p of body.getMesh().listPrimitives()) {
    const all = flatten(p, body.getMatrix()); const at = new Map(all.map((t, i) => [t, i])); const ix = [...p.getIndices().getArray()]; const P = p.getAttribute('POSITION'); const gone = new Set(); const L = lumps(all); const off = (l) => { for (const t of l.list) gone.add(at.get(t)); };
    for (const l of L) for (const [k, [hit]] of Object.entries(OFF)) if (hit(l)) { got[k]++; off(l); break; }
    for (const q of guns) { // 三聯裝 → 連裝：砲管、消焰器、砲尾各三塊，拿掉一塊，剩下兩塊往中間移半格
      const s = Math.sign(q.at[0]); const near = L.filter((l) => box([Math.min(s * 1.7, s * 5.8), Math.max(s * 1.7, s * 5.8)], [8, 8.6], [-6.4, -4.3])(l)); const kinds = [near.filter((l) => l.list.length === 16 && l.hi[0] - l.lo[0] > 1), near.filter((l) => l.list.length === 16 && l.hi[0] - l.lo[0] < 1), near.filter((l) => l.list.length === 12 && l.hi[0] - l.lo[0] < 0.6 && l.hi[1] - l.lo[1] < 0.4)]; if (kinds.some((k) => k.length !== 3)) throw new Error(`${q.id} 的三根砲管認不齊：${kinds.map((k) => k.length)}`); const tips = [];
      for (const [n, k] of kinds.entries()) { k.sort((a, b) => a.mid[2] - b.mid[2]); const half = k[0].mid.map((v, i) => (k[1].mid[i] - v) / 2); off(k[2]); for (const l of k.slice(0, 2)) { const seen = new Set(l.list.flatMap((t) => [0, 1, 2].map((c) => ix[at.get(t) * 3 + c]))); const v = []; for (const i of seen) { P.getElement(i, v); P.setElement(i, v.map((x, c) => x + half[c])); } if (n === 1) tips.push(l.mid.map((x, c) => x + half[c] - q.at[c])); } }
      const [c, w] = [Math.cos(q.yaw), Math.sin(q.yaw)]; Object.assign(q, { zone: 'mid', arc: [-TWIN.arc, TWIN.arc], muzzles: tips.map(([x, y, z]) => [x * c - z * w, y, x * w + z * c].map((v) => Math.round(v * 100) / 100)) }); delete q.loose;
    }
    const base = L.filter(box([-1.7, 1.7], [4.1, 4.75], [36.8, 40.2])).filter((l) => l.list.length === 52); for (const l of base) ring.push([p, l.list.flatMap((t) => [0, 1, 2].map((c) => ix[at.get(t) * 3 + c]))]);
    index(d, p, ix.filter((_, i) => !gone.has(Math.floor(i / 3))));
  }
  for (const [k, [, want]] of Object.entries(OFF)) if (got[k] !== want) throw new Error(`${k}認出 ${got[k]} 塊，應該是 ${want}：母檔可能改過`); if (ring.length !== 1) throw new Error(`後主砲的座圈認出 ${ring.length} 塊`);
  // 補回的主砲：網格和最後一座共用，座圈複製一份放在甲板室頂上
  const t2 = find(d, 'T2'); const move = ([x, y, z]) => [x, y + T3.up, z + T3.fore].map((v) => Math.round(v * 1e4) / 1e4); const at = move(t2.getTranslation()); const x = extra(t2, 'pivot') ? structuredClone(t2.getExtras()) : {}; const mesh = d.createMesh('T3'); for (const p of t2.getMesh().listPrimitives()) mesh.addPrimitive(p.clone());
  const n = d.createNode('T3').setMesh(mesh).setTranslation(at).setExtras({ ...x, pivot: at, min: -T3.turn, max: T3.turn }); L0.addChild(n); for (const c of t2.listChildren()) if (c.getName().startsWith('muzzle_')) n.addChild(d.createNode(c.getName().replace('T2', 'T3')).setTranslation(c.getTranslation()).setRotation(c.getRotation()).setExtras(structuredClone(c.getExtras())));
  const [[p, ix]] = ring; const q = p.clone(); const seen = [...new Set(ix)]; for (const s of p.listSemantics()) { const A = p.getAttribute(s); const w = A.getElementSize(); const v = []; const out = new Float32Array(seen.length * w); seen.forEach((i, k) => { A.getElement(i, v); out.set(s === 'POSITION' ? move(v) : v, k * w); }); q.setAttribute(s, d.createAccessor().setType(A.getType()).setArray(out).setBuffer(d.getRoot().listBuffers()[0])); } const id = new Map(seen.map((i, k) => [i, k])); index(d, q, ix.map((i) => id.get(i))); body.getMesh().addPrimitive(q);
  L0.setExtras({ ...L0.getExtras(), mounts: list });
}
