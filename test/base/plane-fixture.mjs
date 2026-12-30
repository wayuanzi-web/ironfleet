// 測試用的假飛機：整架一片，旁邊放切好的塊、會動的零件、斷面的接點，和模型管線交出來的寫法一樣。
import { createHash } from 'node:crypto';
import { Document, Logger, NodeIO, Verbosity } from '@gltf-transform/core';
/** 每一塊的外框 [低, 高]，拼起來剛好是整架 */
export const BOXES = { body: [[-1, -1, -2], [1, 1, 2]], nose: [[-0.8, -0.8, -4], [0.8, 0.8, -2]], tail: [[-0.8, -0.8, 2], [0.8, 0.8, 5]], wingL: [[-6, -0.1, -1], [-1, 0.1, 1]], wingR: [[1, -0.1, -1], [6, 0.1, 1]] };
const FACES = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
function box([lo, hi]) { const pos = [], nor = [], col = [], idx = []; for (const [a, b, c] of FACES) for (const s of [0, 1]) { const k = pos.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = [0, 0, 0], q = [0, 0, 0]; p[a] = u ? hi[a] : lo[a]; p[b] = v ? hi[b] : lo[b]; p[c] = s ? hi[c] : lo[c]; q[c] = s ? 1 : -1; pos.push(...p); nor.push(...q); col.push(1, 0, 0.5, 1); } idx.push(...(s ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2])); } return { pos, nor, col, idx }; }
const join = list => list.map(box).reduce((m, x) => { const k = m.pos.length / 3; m.pos.push(...x.pos); m.nor.push(...x.nor); m.col.push(...x.col); m.idx.push(...x.idx.map(i => i + k)); return m; }, { pos: [], nor: [], col: [], idx: [] });
/** @param {{ cut?: boolean, whole?: string }} [o] `cut: false`＝沒有切塊；`whole`＝整架那一片叫什麼 */
export async function plane({ cut = true, whole = 'intact' } = {}) {
  const d = new Document().setLogger(new Logger(Verbosity.SILENT)), buf = d.createBuffer(), mat = d.createMaterial('paint').setBaseColorFactor([0.3, 0.5, 0.3, 1]).setMetallicFactor(0);
  const acc = (type, v, A = Float32Array) => d.createAccessor().setType(type).setArray(new A(v)).setBuffer(buf), mesh = m => d.createMesh().addPrimitive(d.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', m.pos)).setAttribute('NORMAL', acc('VEC3', m.nor)).setAttribute('COLOR_0', acc('VEC4', m.col)).setIndices(acc('SCALAR', m.idx, Uint16Array)));
  const root = d.createNode('LOD0'), add = (name, m, at = [0, 0, 0], extras) => { const n = d.createNode(name).setTranslation(at); if (m) n.setMesh(mesh(m)); if (extras) n.setExtras(extras); root.addChild(n); return n; };
  add(whole, join(Object.values(BOXES))); if (cut) for (const [k, b] of Object.entries(BOXES)) add(k, box(b), [0, 0, 0], { piece: true });
  add('prop', box([[-1.5, -0.2, -0.1], [1.5, 0.2, 0.1]]), [0, 0, -4.2], { axis: [0, 0, -1], min: -1e6, max: 1e6 }); const gear = add('gearL', box([[-0.2, -1.2, -0.2], [0.2, 0, 0.2]]), [-3, -0.1, 0], { axis: [0, 0, 1], min: 0, max: 1.5 }); gear.addChild(d.createNode('wheelL').setTranslation([0, -1.4, 0]).setMesh(mesh(box([[-0.2, -0.4, -0.4], [0.2, 0.4, 0.4]]))).setExtras({ axis: [1, 0, 0], min: -1e6, max: 1e6 }));
  for (const [k, p] of Object.entries({ wingL: [-1, 0, 0], wingR: [1, 0, 0], nose: [0, 0, -2], tail: [0, 0, 2] })) add(`cut_${k}`, null, p, { axis: p[0] ? 'x' : 'z', at: p[0] || p[2] });
  d.createScene().addChild(root); return Buffer.from(await new NodeIO().writeBinary(d));
}
/** 底座要的清單與檔 */
export async function rows(list) { const files = new Map(), out = {}; for (const [id, o] of Object.entries(list)) { const b = await plane(o), file = `${createHash('sha256').update(b).digest('hex').slice(0, 20)}.glb`; files.set(file, b); out[id] = { id, key: id, flags: {}, layers: { far: null, near: { file, bytes: b.length }, close: [], wreck: null, seat: null }, tex: { half: {}, full: {} } }; } return { files, rows: out }; }
