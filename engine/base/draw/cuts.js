// 切好的塊：同一架飛機另外切開的那幾份，平常不畫，散開的時候才一塊一塊畫。材質和整架共用，會動的零件跟著離它最近的那一塊走。
import { Box3, Matrix4, Vector3 } from 'three';
/** @typedef {import('./gltf.js').Level} Level */
/** @typedef {import('./gltf.js').Piece} Piece */
/** 一塊。頂點還在整架的座標裡，所以照整架的矩陣擺就和沒斷一樣；`at`＝這一塊的中心在整架的哪裡、`reach`＝從那裡算最遠多遠 @typedef {Level & { at: [number, number, number], reach: number }} Cut */
/**
 * 外面交來要畫的一塊，同一份一直用。`type`＝哪一型、`name`＝哪一塊、`p`／`q`＝那一塊的中心現在在世界哪裡、朝哪、`about`＝中心在整架的哪裡、`scale`＝收掉時縮小、`view`＝斷開那一刻的單位資料（模擬已經拿掉那一架時用）
 * @typedef {{ id: number, type: string, name: string, p: readonly number[], q: readonly number[], about: readonly number[], scale: number, view: any, on?: Level | null }} Loose
 */
/** 整架併好的那一片：畫塊的時候由塊代替 */
const WHOLE = /^intact(_m)?$/;
const V = new Vector3(), M = new Matrix4();
/** 斷口燻黑多寬（公尺） */
const SOOT = 1.1;

/**
 * 斷口燻黑：離斷面多遠寫進頂點色的第四格（模型檔裡不透明的一律是 1；透明的有自己的深淺，不燻也不動它），`look/` 照它染黑；沒接 `look/` 就看不到。斷面照模型的 `cut_〈塊〉` 接點（在哪一軸、多遠）；沒有那個接點的層不燻。塊的網格是自己一份，整架不受影響
 * @param {Level} level @param {Map<string, Cut>} cuts @param {Map<string, Box3>} boxes
 */
function char(level, cuts, boxes) {
  const planes = [...boxes].flatMap(([k, box]) => { const p = level.points.get(`cut_${k}`), axis = p ? p.findIndex(v => v !== 0) : -1; return p && axis >= 0 ? [{ k, box, axis, at: p[axis] }] : []; });
  if (planes.length) for (const [k, c] of cuts) for (const p of c.pieces) {
    const pos = p.geometry.attributes.position, col = p.geometry.attributes.color; if (!col || col.itemSize < 4 || p.material.transparent) continue;
    for (let i = 0; i < pos.count; i++) {
      const v = V.fromBufferAttribute(pos, i).applyMatrix4(p.local), at = [v.x, v.y, v.z]; let far = SOOT;
      for (const s of planes) if (s.k === k || s.box.distanceToPoint(v) < SOOT) far = Math.min(far, Math.abs(at[s.axis] - s.at));
      if (far < SOOT) col.setW(i, far / SOOT);
    }
  }
}

/** 一層連同它的塊 @param {readonly Level[]} levels @returns {Level[]} */
export const withCuts = levels => levels.flatMap(l => (l.cuts ? [l, ...l.cuts.values()] : [l]));

/**
 * 從一層的零件表整理出每一塊。沒有切好的塊、或找不到整架那一片（不知道該換掉誰），回 null
 * @param {Level} level @param {readonly { node: any, names: readonly string[] }[]} nodes 帶 `piece` 記號的節點
 * @returns {Map<string, Cut> | null}
 */
export function cutsOf(level, nodes) {
  if (!nodes.length || !level.pieces.some(p => p.names?.some(n => WHOLE.test(n)))) return null;
  /** @type {Map<string, Cut>} */ const out = new Map(); /** @type {Map<string, Box3>} */ const boxes = new Map();
  const grow = (/** @type {Box3} */ b, /** @type {any} */ g, /** @type {Matrix4} */ m) => { g.boundingBox || g.computeBoundingBox(); return b.union(g.boundingBox.clone().applyMatrix4(m)); };
  const count = (/** @type {any} */ g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  for (const { node, names } of nodes) {
    const name = node.userData.of || node.name.replace(/_m$/, ''), box = new Box3(), pieces = /** @type {Piece[]} */ ([]);
    node.traverse((/** @type {any} */ o) => { if (!o.isMesh) return; pieces.push({ geometry: o.geometry, material: o.material, mover: -1, local: o.matrixWorld.clone(), spots: null, names: [...names, node.name] }); grow(box, o.geometry, o.matrixWorld); });
    if (!pieces.length) continue; const c = box.getCenter(V).toArray(); boxes.set(name, box);
    out.set(name, { name: node.name, movers: [], pieces, points: new Map(), hold: new Map(), radius: 0, tris: 0, z0: null, z1: null, cuts: null, at: [c[0], c[1], c[2]], reach: 0 });
  }
  if (!out.size) return null; char(level, out, boxes);
  /** 離那一點最近的塊；好幾塊都包得住時給最小的 @param {Vector3} p */
  const home = p => { let best = '', far = Infinity, small = Infinity; for (const [k, b] of boxes) { const d = b.distanceToPoint(p), s = b.getSize(new Vector3()), v = s.x * s.y * s.z; if (d < far - 1e-3 || (d < far + 1e-3 && v < small)) { best = k; far = d; small = v; } } return /** @type {Cut} */ (out.get(best)); };
  // 會動的零件：一整串（起落架連輪子）看最上面那一節在哪
  const rest = (/** @type {number} */ k) => { const m = new Matrix4(); for (; k >= 0; k = level.movers[k].up) m.premultiply(level.movers[k].rest); return m; }, top = (/** @type {number} */ k) => { while (level.movers[k].up >= 0) k = level.movers[k].up; return k; };
  /** @type {Map<number, Box3>} */ const chains = new Map(), others = level.pieces.filter(p => !p.names?.some(n => WHOLE.test(n)));
  for (const p of others) if (p.mover >= 0) { const k = top(p.mover); let b = chains.get(k); if (!b) chains.set(k, b = new Box3()); grow(b, p.geometry, rest(p.mover).multiply(p.local)); }
  for (const p of others) {
    if (p.spots) { const by = new Map(); for (const s of p.spots) { const c = home(new Vector3().setFromMatrixPosition(s.mat)); by.set(c, [...by.get(c) || [], s]); } for (const [c, spots] of by) c.pieces.push({ ...p, spots }); continue; }
    const b = p.mover >= 0 ? /** @type {Box3} */ (chains.get(top(p.mover))) : grow(new Box3(), p.geometry, p.local), c = home(b.getCenter(new Vector3())); c.pieces.push({ ...p }); if (p.mover >= 0) c.movers = level.movers;
  }
  for (const c of out.values()) {
    const at = new Vector3().fromArray(c.at); let r = 0;
    for (const p of c.pieces) for (const s of p.spots || [null]) { M.copy(p.local); if (s) M.premultiply(s.mat); if (p.mover >= 0) M.premultiply(rest(p.mover)); p.geometry.boundingSphere || p.geometry.computeBoundingSphere(); const q = p.geometry.boundingSphere.clone().applyMatrix4(M); r = Math.max(r, q.center.distanceTo(at) + q.radius); c.tris += count(p.geometry); }
    c.reach = r; c.radius = at.length() + r;
  }
  return out;
}
