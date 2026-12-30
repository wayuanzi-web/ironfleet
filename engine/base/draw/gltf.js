// 讀一個模型檔，整理成「畫一大群用的零件表」：會動的部位一張、網格一張、擺很多份的小零件一張。
import { Matrix4, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { cutsOf } from './cuts.js';
const FILTER = /** @type {Record<number, number>} */ ({ 9728: 1003, 9729: 1006, 9984: 1004, 9985: 1007, 9986: 1005, 9987: 1008 }), WRAP = /** @type {Record<number, number>} */ ({ 33071: 1001, 33648: 1002, 10497: 1000 });
const POINT = /^(?:zone|muzzle|station|mount|fire|smoke|blast|leak|chunk|eye|mark|cut|kit)_/;
let workers = false;

/** 擺放表：小砲與細節零件一份原型、擺很多個。兩種寫法出來一樣：清單，或 { aa, ha } 兩串 [x, y, z, 朝向, 區, 型式]。和模型管線的同一份約定，測試會比對 */
const OLD = /** @type {Record<string, Record<string, string>>} */ ({ aa: { d: 'aa25', s: 'aa25s', t: 'aa25t' }, ha: { d: 'ha127', o: 'ha127o' } });
const read = (/** @type {any} */ v) => (typeof v === 'string' ? JSON.parse(v) : v);
/** @param {any} extras @returns {{ id: string, part: string, at: number[], yaw: number, scale: number }[]} */
export function placesOf(extras) {
  const m = read(extras?.mounts), out = [];
  if (Array.isArray(m)) for (const q of m) out.push({ id: q.id, part: q.part, at: q.at, yaw: q.yaw || 0, scale: 1 });
  else if (m) for (const k in OLD) (m[k] || []).forEach((/** @type {any[]} */ q, /** @type {number} */ i) => out.push({ id: `${k}${i + 1}`, part: OLD[k][q[5]] || OLD[k].d, at: q.slice(0, 3), yaw: q[3] || 0, scale: 1 }));
  for (const [part, list] of Object.entries(read(extras?.placed) || {})) list.forEach((/** @type {any[]} */ q, /** @type {number} */ i) => out.push({ id: `${part}#${i + 1}`, part, at: q.slice(0, 3), yaw: q[3] || 0, scale: q[4] || 1 }));
  return out;
}

/**
 * `movers`＝會動的部位，爸爸排在前面。`rest` 從上一個會動的到自己；`flip`＝引擎順時針為正、模型繞 y 向左為正
 * @typedef {{ name: string, up: number, rest: Matrix4, axis: Vector3, slide: boolean, flip: number, base: number, z: number }} Mover
 * `names`＝自己和上面每一層節點的名字：那一件掉了，用名字挑出來不畫。遠層的節點寫了 `of` 就用 `of`（平常版那一件的名字）：同一個檔裡同名的會被載入器改名
 * 轉快了換成轉盤的：`of`＝看哪一根軸，每秒 `from` 弧度開始換、`full` 換完；`disc`＝這一片是轉盤，不是的話是要讓開的那一件 @typedef {{ of: string, from: number, full: number, disc: boolean }} Spin
 * @typedef {{ geometry: any, material: any, mover: number, local: Matrix4, spots: { id: string, mat: Matrix4, z: number }[] | null, names?: string[], spin?: Spin }} Piece
 * @typedef {{ name: string, movers: Mover[], pieces: Piece[], points: Map<string, [number, number, number]>, hold: Map<string, { mover: number, at: Vector3 }>, radius: number, tris: number, z0: number | null, z1: number | null, wires?: any, cuts?: Map<string, import('./cuts.js').Cut> | null, spins?: ReadonlySet<string> | null }} Level
 * `cuts`＝切好的塊（`cuts.js`），平常不畫；沒有就是 null。`spins`＝有轉盤的軸，沒有就是 null
 */
const ZERO = new Vector3(), ONE = new Vector3(1, 1, 1), Y = new Vector3(0, 1, 0);

/** 一個根節點 → 一層 @param {any} root @param {Map<string, any>} parts @returns {Level} */
function level(root, parts) {
  root.updateMatrixWorld(true);
  /** @type {Mover[]} */ const movers = []; /** @type {Piece[]} */ const pieces = []; const points = new Map(), hold = new Map(); let radius = 0, tris = 0;
  const inv = (/** @type {number} */ k) => (k < 0 ? new Matrix4() : worlds[k].clone().invert()), worlds = /** @type {Matrix4[]} */ ([]);
  const count = (/** @type {any} */ g) => (g.index ? g.index.count : g.attributes.position.count) / 3, cut = /** @type {{ node: any, names: string[] }[]} */ ([]), blurs = /** @type {any[]} */ ([]), above = /** @type {Map<string, string[]>} */ (new Map());
  const reach = (/** @type {any} */ g, /** @type {Matrix4} */ m) => { g.boundingSphere || g.computeBoundingSphere(); const s = g.boundingSphere.clone().applyMatrix4(m); radius = Math.max(radius, s.center.length() + s.radius); };
  (function walk(/** @type {any} */ n, /** @type {number} */ up, /** @type {string[]} */ names, /** @type {any} */ blur) {
    const x = n.userData, id = x.of || n.name; if (x.piece) { cut.push({ node: n, names }); return; } // 切好的塊平常不畫，另外收好
    if (x.blur) blurs.push(blur = x.blur); if (!above.has(id)) above.set(id, names);
    if (Array.isArray(x.axis) && Number.isFinite(x.min)) {
      const w = n.matrixWorld.clone(), a = new Vector3().fromArray(x.axis).normalize(), slide = !!x.slide;
      movers.push({ name: id, up, rest: inv(up).multiply(w), axis: a, slide, flip: !slide && Math.abs(a.y) > 0.7 ? -1 : 1, base: x.base || 0, z: w.elements[14] }); worlds.push(w); up = movers.length - 1;
    }
    if (POINT.test(id) || (up >= 0 && movers[up].name === id)) { const e = n.matrixWorld.elements; points.set(id, [e[12], e[13], e[14]]); hold.set(id, { mover: up, at: new Vector3(e[12], e[13], e[14]).applyMatrix4(inv(up)) }); }
    if (n.isMesh) { pieces.push({ geometry: n.geometry, material: n.material, mover: up, local: inv(up).multiply(n.matrixWorld), spots: null, names, ...(blur && { spin: { of: blur.of, from: blur.from, full: blur.full, disc: true } }) }); reach(n.geometry, n.matrixWorld); tris += count(n.geometry); }
    for (const c of n.children) walk(c, up, c.name ? [...names, c.userData.of || c.name] : names, blur);
  })(root, -1, [], null);
  for (const b of blurs) for (const p of pieces) if (!p.spin && p.names?.includes(b.hide || b.of)) p.spin = { of: b.of, from: b.from, full: b.full, disc: false };
  // 轉盤掛在軸的外面，卻是代替那根軸畫的：軸、要讓開的那一件、或它們上面任何一層掉了，轉盤也跟著不畫
  for (const p of pieces) if (p.spin?.disc) { const b = blurs.find(q => q.of === p.spin?.of); p.names = [...new Set([...p.names || [], ...above.get(b.of) || [], ...above.get(b.hide) || []])]; }
  /** @type {Map<string, { id: string, mat: Matrix4, z: number }[]>} */ const by = new Map();
  for (const p of placesOf(root.userData)) {
    const l = by.get(p.part) || []; by.set(p.part, l);
    l.push({ id: p.id, z: p.at[2], mat: new Matrix4().compose(new Vector3().fromArray(p.at), new Quaternion().setFromAxisAngle(Y, p.yaw), new Vector3(p.scale, p.scale, p.scale)) });
  }
  // 原型節點自己帶著縮放與位移（網格壓縮寫進去的），要整個乘上，不可以拿掉
  for (const [part, spots] of by) parts.get(part)?.traverse((/** @type {any} */ o) => { if (o.isMesh) { pieces.push({ geometry: o.geometry, material: o.material, mover: -1, local: o.matrixWorld.clone(), spots }); tris += count(o.geometry) * spots.length; } });
  /** @type {Level} */ const out = { name: root.name, movers, pieces, points, hold, radius, tris, z0: null, z1: null, wires: root.userData.wires, cuts: null, spins: blurs.length ? new Set(blurs.map(b => b.of)) : null }; out.cuts = cutsOf(out, cut); return out;
}

/** @param {{ take: (name: string, look: any) => Promise<any> }} shared 貼圖從哪裡拿；模型檔裡只寫名字 */
export function makeReader(shared) {
  if (!workers) { workers = true; if (typeof Worker !== 'undefined') MeshoptDecoder.useWorkers?.(2); }
  /** @param {ArrayBuffer} buf @param {any} ctx 原樣交給 `shared.take` @returns {Promise<Level[]>} */
  return async function readModel(buf, ctx) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    // 排在內建的前面：貼圖一律走共用的那一份
    /** @type {any} */ (loader).pluginCallbacks.unshift((/** @type {any} */ parser) => ({
      name: 'SHARED_TEXTURES',
      loadTexture(/** @type {number} */ i) {
        const J = parser.json, d = J.textures[i], img = J.images[d.extensions?.EXT_texture_webp?.source ?? d.source], s = J.samplers?.[d.sampler] || {};
        const name = /(?:^|\/)([^/]+)\.\w+$/.exec(img?.uri || '')?.[1]; if (!name) return null;
        return /** @type {any} */ (shared).take(name, { wrapS: WRAP[s.wrapS] ?? 1000, wrapT: WRAP[s.wrapT] ?? 1000, magFilter: FILTER[s.magFilter] ?? 1006, minFilter: FILTER[s.minFilter] ?? 1008 }, ctx).then((/** @type {any} */ t) => { parser.associations.set(t, { textures: i }); return t; });
      },
    }));
    const g = await loader.parseAsync(buf, ''), parts = new Map();
    g.scene.updateMatrixWorld(true);
    for (const n of g.scene.children) if (n.name.startsWith('part_')) parts.set(n.userData.part || n.name.slice(5), n);
    return g.scene.children.filter((/** @type {any} */ n) => !n.name.startsWith('part_')).map((/** @type {any} */ n) => level(n, parts));
  };
}
/** 部位現在的矩陣（相對整個模型）。`angles`：引擎給的角度或公尺，沒給就是模型裡的位置 @param {Mover[]} movers @param {Record<string, number>} angles @param {Matrix4[]} out */
export function poseMovers(movers, angles, out) {
  for (let i = 0; i < movers.length; i++) {
    const m = movers[i], o = out[i] ||= new Matrix4(), v = angles[m.name];
    if (v) o.multiplyMatrices(m.rest, m.slide ? T.compose(P.copy(m.axis).multiplyScalar(v), Q.identity(), ONE) : T.compose(ZERO, Q.setFromAxisAngle(m.axis, v * m.flip), ONE)); else o.copy(m.rest);
    if (m.up >= 0) o.premultiply(out[m.up]);
  }
  return out;
}
const T = new Matrix4(), P = new Vector3(), Q = new Quaternion();
