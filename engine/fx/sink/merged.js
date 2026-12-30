// 沉沒版模型：外觀不變、片數少很多的那一份（產物清單 `layers.sinking`）。船確定斷了才載；沒有這一層、載不到、還沒載好，都照一般模型畫。
// 材質不另外做，直接用一般模型身上已經穿好樣子的那幾片；會動的零件（砲塔、砲管、舵）停在交接那一刻的角度，烤成不動的，之後只挑要畫哪幾塊。
import { BufferAttribute, BufferGeometry, Matrix4, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { placesOf, poseMovers } from '../../base/draw/gltf.js';
/** @typedef {import('../../base/draw/gltf.js').Level} Level */
/** 烤好的一片裡的一塊：`z`＝砲座站在哪（null＝船身的一部分，讓切口去切），`names`＝自己到最上層的名字 @typedef {{ z: number | null, names: string[], index: Uint32Array }} Chunk */
/** @typedef {import('../../base/draw/gltf.js').Piece & { chunks?: Chunk[] }} Bit */

/** 該用哪一份：近景整艘都載了就用近景的；載了一部分就照原來的拼；都沒載用平常層的 @param {any} model @returns {{ of: string, file: string, bytes: number } | null} */
export function rowFor(model) {
  const rows = model?.row?.layers?.sinking; if (!Array.isArray(rows) || !model.packs?.has('near')) return null;
  const close = model.close ?? [], got = close.filter((/** @type {any} */ c) => c.level).length; if (got && got < close.length) return null; return rows.find(r => r.of === (got ? 'close' : 'near')) ?? null;
}
const keyOf = (/** @type {any} */ m) => `${m.name}|${JSON.stringify(m.userData?.from ?? '')}`;

/**
 * 讀一份 @param {ArrayBuffer} buf @param {any} model 底座的那個模型 @param {string} of @param {Record<string, number>} parts 交接那一刻各部位的角度 @returns {Promise<{ level: Level, bytes: number, free(): void }>}
 */
export async function readMerged(buf, model, of, parts) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); /** @type {any} */ (loader).pluginCallbacks.unshift(() => ({ name: 'NO_TEXTURES', loadTexture: () => Promise.resolve(new Texture()) }));
  const src = /** @type {Level[]} */ (of === 'close' ? model.close.map((/** @type {any} */ c) => c.level) : [model.levels[0]]), near = src[0], g = await loader.parseAsync(buf, ''), root = g.scene.children.find((/** @type {any} */ n) => !n.name.startsWith('part_')); if (!root) throw Error('沉沒版是空的');
  /** @type {Map<string, any>} */ const coats = new Map(), byName = new Map(); for (const l of src) for (const p of l.pieces) { const m = p.material, k = keyOf(m); if (!coats.has(k) || coats.get(k).userData.barrel) coats.set(k, m); if (!byName.has(m.name)) byName.set(m.name, m); }
  const coat = (/** @type {any} */ m) => { const own = coats.get(keyOf(m)) ?? byName.get(m.name); if (!own) throw Error(`一般模型沒有材質「${m.name}」`); return own; };
  g.scene.updateMatrixWorld(true); const movers = near.movers, now = poseMovers(movers, parts, []), rest = poseMovers(movers, {}, []), at = new Map(movers.map((m, i) => [m.name, i]));
  /** 節點 → 最近的、會動的上一層 @param {any} n */ const mover = n => { for (; n && n !== root; n = n.parent) { const i = at.get(n.name); if (i !== undefined) return i; } return -1; };
  /** 自己和上面每一層的名字：會掉的零件用這個挑 @param {any} n */ const chain = n => { const l = /** @type {string[]} */ ([]); for (; n && n !== root; n = n.parent) if (n.name) l.push(n.name); return l; };
  const T = new Matrix4(), V = new Vector3(), geos = new Set(), pieces = /** @type {Bit[]} */ ([]); let radius = near.radius, tris = 0;
  const still = (/** @type {number} */ i, /** @type {Matrix4} */ world) => (i < 0 ? world.clone() : new Matrix4().copy(rest[i]).invert().premultiply(now[i]).multiply(world));
  root.traverse((/** @type {any} */ o) => {
    if (!o.isMesh || o.userData.piece) return; const material = coat(o.material), I = o.geometry.index; geos.add(o.geometry); tris += (I ? I.count : o.geometry.attributes.position.count) / 3;
    if (!o.isSkinnedMesh) { const i = mover(o); pieces.push(i < 0 ? { geometry: o.geometry, material, mover: -1, local: still(-1, o.matrixWorld), spots: null, names: chain(o) } : bake(o, material, [i], [chain(o)], () => still(i, o.matrixWorld), () => 0)); return; }
    const bones = o.skeleton.bones, mats = bones.map((/** @type {any} */ b, /** @type {number} */ k) => still(mover(b), b.matrixWorld).multiply(o.skeleton.boneInverses[k]).multiply(o.bindMatrix)), J = o.geometry.attributes.skinIndex; pieces.push(bake(o, material, bones.map(mover), bones.map(chain), k => mats[k], v => J.getX(v)));
  });
  /** 烤成不動的 @param {any} o @param {any} material @param {number[]} owner 每根骨頭 → 會動的零件 @param {string[][]} called 每根骨頭 → 名字 @param {(k: number) => Matrix4} mat @param {(v: number) => number} bone @returns {Bit} */
  function bake(o, material, owner, called, mat, bone) {
    const A = o.geometry.attributes, n = A.position.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), out = new BufferGeometry(); let was = -1; const N = T;
    for (let v = 0; v < n; v++) { const k = bone(v), m = mat(k); V.fromBufferAttribute(A.position, v).applyMatrix4(m).toArray(pos, v * 3); if (A.normal) { if (k !== was) { N.extractRotation(m); was = k; } V.fromBufferAttribute(A.normal, v).applyMatrix4(N).toArray(nor, v * 3); } }
    for (const name in A) if (!/^(position|normal|skin|tangent)/.test(name)) out.setAttribute(name, A[name]); out.setAttribute('position', new BufferAttribute(pos, 3)); out.setAttribute('normal', new BufferAttribute(nor, 3)); out.computeBoundingSphere(); geos.add(out);
    const I = o.geometry.index, count = I ? I.count : n, by = new Map(); for (let t = 0; t < count; t += 3) { const a = I ? I.getX(t) : t, k = bone(a); let l = by.get(k); if (!l) by.set(k, l = []); l.push(a, I ? I.getX(t + 1) : t + 1, I ? I.getX(t + 2) : t + 2); }
    const chunks = [...by].map(([k, l]) => { let top = -1; for (let i = owner[k]; i >= 0; i = movers[i].up) top = i; return { z: top < 0 ? null : movers[top].z, names: called[k], index: Uint32Array.from(l) }; });
    out.setIndex(new BufferAttribute(join(chunks), 1)); return { geometry: out, material, mover: -1, local: new Matrix4(), spots: null, chunks };
  }
  // 小砲與細節零件照擺放表擺；天線是載進來以後才長的，沿用一般模型的那一片
  for (const l of src) for (const p of l.pieces) if (p.spots || p.material.name === 'wire') { if (p.mover < 0) pieces.push(p); }
  if (!placesOf(root.userData).length && !pieces.length) throw Error('沉沒版沒有可以畫的'); let bytes = 0; for (const q of geos) for (const a of [q.index, ...Object.values(q.attributes)]) if (a) bytes += a.array?.byteLength ?? a.data?.array.byteLength ?? 0;
  return { level: { ...near, name: 'SINKING', pieces, tris, radius }, bytes, free() { for (const q of geos) q.dispose(); } };
}
const join = (/** @type {Chunk[]} */ list) => { const out = new Uint32Array(list.reduce((a, c) => a + c.index.length, 0)); let i = 0; for (const c of list) { out.set(c.index, i); i += c.index.length; } return out; };
/** 烤好的那一片只留某幾塊；全部留就是原來那一片，一塊都不留回 null @param {Bit} p @param {(c: Chunk) => boolean} keep @param {(g: any) => void} made 新做的網格，用完要丟 @returns {Bit | null} */
export function only(p, keep, made) {
  const all = p.chunks ?? [], list = all.filter(keep); if (!list.length) return null; if (list.length === all.length) return p; const g = new BufferGeometry(); for (const n in p.geometry.attributes) g.setAttribute(n, p.geometry.attributes[n]); g.setIndex(new BufferAttribute(join(list), 1)); g.boundingSphere = p.geometry.boundingSphere; made(g); return { ...p, geometry: g };
}
