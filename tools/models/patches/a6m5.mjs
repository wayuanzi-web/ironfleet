// 零戰五二型：先把舵面的修正片併到舵面上（原檔烘在機身上，舵面一轉就脫開），再切五塊（做法見 fa18e.mjs）。
// 主翼與機身是放樣的，照現成的那一圈拆；機首整流罩、尾翼是獨立零件，整個歸一塊。
import { find } from '../lib/doc.mjs';
import { flatten } from '../lib/cut.mjs';
import { five, splitPieces } from './fa18e.mjs';
// 修正片與它的小拉桿：整個落在這個範圍裡的獨立零件（x、y、z 的最小與最大，公尺）
const TABS = {
  ailL: [[-4.0, -3.4], [-0.02, 0.08], [0.23, 0.48]],
  elevL: [[-0.88, -0.26], [0.23, 0.3], [4.58, 4.76]],
  elevR: [[0.26, 0.88], [0.23, 0.3], [4.58, 4.76]],
  rudR: [[-0.02, 0.05], [0.29, 0.76], [4.54, 4.8]],
};
export default function (d) {
  moveTabs(d);
  splitPieces(d, { node: 'airframe', boxes: five(1.2, -2.6, 2.2), seam: true, assign: ({ lo, hi, mid, n }) => {
    if (hi[2] < -2.5) return 'nose'; // 整流罩、引擎、槳轂
    if (lo[2] > 2.9) return 'tail';
    if (n < 200) return Math.abs(mid[0]) > 1.2 ? (mid[0] < 0 ? 'wingL' : 'wingR') : mid[2] > 2.2 ? 'tail' : 'body';
    return null;
  } });
}
function moveTabs(d) {
  const air = find(d, 'airframe'); const buf = d.getRoot().listBuffers()[0]; const moved = Object.fromEntries(Object.keys(TABS).map((k) => [k, []]));
  for (const p of air.getMesh().listPrimitives()) {
    const tris = flatten(p, air.getMatrix()); const ids = new Map(); const up = []; const top = (i) => (up[i] === i ? i : (up[i] = top(up[i])));
    const id = (v) => { const k = v.POSITION.map((x) => Math.round(x * 1000)).join(); if (!ids.has(k)) { ids.set(k, up.length); up.push(up.length); } return ids.get(k); };
    const tv = tris.map((t) => t.map(id)); for (const [a, b, c] of tv) { up[top(a)] = top(b); up[top(b)] = top(c); }
    const groups = new Map(); tv.forEach((v, i) => { const k = top(v[0]); (groups.get(k) || groups.set(k, []).get(k)).push(i); });
    const gone = new Set();
    for (const g of groups.values()) {
      const to = Object.keys(TABS).find((n) => g.every((i) => tris[i].every((v) => v.POSITION.every((x, k) => x >= TABS[n][k][0] && x <= TABS[n][k][1])))); if (!to) continue;
      for (const i of g) gone.add(i); moved[to].push({ tris: g.map((i) => tris[i]), mat: p.getMaterial(), names: p.listSemantics() });
    }
    const ix = p.getIndices(); const keep = []; tris.forEach((_, i) => { if (!gone.has(i)) for (let k = 0; k < 3; k++) keep.push(ix ? ix.getScalar(i * 3 + k) : i * 3 + k); });
    p.setIndices(d.createAccessor().setType('SCALAR').setArray(Uint32Array.from(keep)).setBuffer(buf));
  }
  for (const [name, parts] of Object.entries(moved)) {
    if (!parts.length) throw new Error(`找不到 ${name} 的修正片`);
    const n = find(d, name); const at = n.getTranslation();
    for (const { tris, mat, names } of parts) {
      const v = tris.flat(); const q = d.createPrimitive().setMaterial(mat);
      for (const s of names) { const z = v[0][s].length; q.setAttribute(s, d.createAccessor().setType(z === 1 ? 'SCALAR' : `VEC${z}`).setArray(new Float32Array(v.flatMap((p) => (s === 'POSITION' ? p[s].map((c, k) => c - at[k]) : p[s])))).setBuffer(buf)); }
      n.getMesh().addPrimitive(q.setIndices(d.createAccessor().setType('SCALAR').setArray(Uint16Array.from(v.keys())).setBuffer(buf)));
    }
  }
}
