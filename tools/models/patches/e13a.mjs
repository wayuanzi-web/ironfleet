// 零式水上偵察機：經典版只有大和模型裡的 planes 節點（斜放在右舷彈射器上，機首朝艦尾）。
// 這裡只留那一個節點，轉正（機首朝 −Z）、原點移到機身中心線，螺旋槳拆成會轉的節點，再切五塊。
import { find, nodes, roots } from '../lib/doc.mjs';
import { flatten } from '../lib/cut.mjs';
import { anchorKind } from '../lib/names.mjs';
import { five, splitPieces } from './fa18e.mjs';
// 彈射器上的位置（經典版 tools/yamato.json 的 stern：catX 9.85、catP 114.3、planesOn -1.6、catAng 0）；高度量外框底（浮筒底）
const CX = 9.85; const CZ = 112.7; const UP = 2.9; // 浮筒底到機身中心線 2.9 公尺（build_ship.py 的 e13a()）
export default function (d) {
  const L0 = find(d, 'LOD0'); const planes = find(d, 'planes'); if (!planes) throw new Error('找不到 planes 節點');
  const list = planes.getMesh().listPrimitives().map((p) => ({ mat: p.getMaterial(), names: p.listSemantics(), tris: flatten(p, planes.getWorldMatrix()) }));
  const floor = Math.min(...list.flatMap((x) => x.tris.flatMap((t) => t.map((p) => p.POSITION[1]))));
  const move = (p) => ({ ...p, POSITION: [-(p.POSITION[0] - CX), p.POSITION[1] - floor - UP, -(p.POSITION[2] - CZ)], ...(p.NORMAL && { NORMAL: [-p.NORMAL[0], p.NORMAL[1], -p.NORMAL[2]] }) });
  for (const x of list) x.tris = x.tris.map((t) => t.map(move));
  // 螺旋槳：整個三角形都在機首前緣、半徑 1.6 公尺內
  const isProp = (t) => t.every((p) => p.POSITION[2] < -4.35 && Math.hypot(p.POSITION[0], p.POSITION[1]) < 1.6);
  const buf = d.getRoot().listBuffers()[0];
  const mesh = (name, pick, off = [0, 0, 0]) => {
    const m = d.createMesh(name);
    for (const x of list) {
      const t = x.tris.filter(pick); if (!t.length) continue; const q = d.createPrimitive().setMaterial(x.mat); const v = t.flat();
      for (const s of x.names) { const z = v[0][s].length; q.setAttribute(s, d.createAccessor().setType(z === 1 ? 'SCALAR' : `VEC${z}`).setArray(new Float32Array(v.flatMap((p) => (s === 'POSITION' ? p[s].map((c, k) => c - off[k]) : p[s])))).setBuffer(buf)); }
      m.addPrimitive(q.setIndices(d.createAccessor().setType('SCALAR').setArray(v.length > 65535 ? Uint32Array.from(v.keys()) : Uint16Array.from(v.keys())).setBuffer(buf)));
    }
    return m;
  };
  const HUB = [0, 0, -4.5];
  const air = d.createNode('airframe').setMesh(mesh('airframe', (t) => !isProp(t)));
  const prop = d.createNode('prop').setMesh(mesh('prop', isProp, HUB)).setTranslation(HUB).setExtras({ pivot: HUB, axis: [0, 0, 1], min: -1000000, max: 1000000, rate: 120 });
  // 大和的其他東西全部拿掉，只留接點
  const gone = (n) => { n.listChildren().forEach(gone); n.dispose(); };
  for (const n of L0.listChildren()) if (!anchorKind(n.getName())) gone(n);
  for (const n of [...roots(d)]) if (n !== L0) gone(n);
  L0.setExtras({}); L0.addChild(air); L0.addChild(prop);
  const used = new Set([...nodes(d)].flatMap(({ node }) => node.getMesh()?.listPrimitives().map((p) => p.getMaterial()) || []));
  for (const m of d.getRoot().listMaterials()) if (!used.has(m)) m.dispose();
  for (const t of d.getRoot().listTextures()) if (t.listParents().length <= 1) t.dispose();
  // 浮筒和支柱整個歸機身；機首是整流罩前緣那一圈（獨立零件，機身不用在機首切）
  splitPieces(d, { node: 'airframe', boxes: five(1.0, -4.6, 1.7), seam: true, assign: ({ lo, hi, mid }) => {
    if (hi[2] < -3.9) return 'nose';
    if (mid[1] < -0.3 && Math.abs(mid[0]) > 0.5) return 'body'; // 支柱接在翼根內側（±2 公尺斷口以內），浮筒跟著機身
    if (lo[2] > 3.5) return 'tail';
    return null;
  } });
}
