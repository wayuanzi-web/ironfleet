// 天線與支索：模型檔只帶折線（附加資料 `wires`），這裡轉成一片會自己轉向鏡頭的細帶子。真的粗細不到一個像素時補到一個像素，改用變淡來表示。
import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, MeshBasicMaterial, Sphere } from 'three';
/** 線多粗（公尺）；多遠開始淡、多遠看不到 */
const THICK = .035, NEAR = 500, FAR = 2400;
/** @param {any} v 附加資料：陣列或 JSON 字串 @returns {number[][][]} */
export const linesOf = v => { const w = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(w) ? w.filter(l => Array.isArray(l) && l.length > 1) : []; };

/** @param {number[][][]} lines */
export function wireGeometry(lines) {
  const pos = [], nor = [], uv = [], uv1 = [], col = [], idx = []; let n = 0, radius = 0;
  for (const l of lines) for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i], b = l[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d); if (len < 1e-4) continue;
    // 四個角：兩端各兩個，`uv.x`＝往哪一邊推；法線放線的方向
    for (const [p, side] of [[a, -1], [a, 1], [b, 1], [b, -1]]) { const q = /** @type {number[]} */ (p); pos.push(...q); nor.push(d[0] / len, d[1] / len, d[2] / len); uv.push(/** @type {number} */ (side), 0); uv1.push(0, 0); col.push(1, 1, 1, 1); radius = Math.max(radius, Math.hypot(...q)); }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('uv1', new Float32BufferAttribute(uv1, 2)); g.setAttribute('color', new Float32BufferAttribute(col, 4)); g.setIndex(idx); g.boundingSphere = new Sphere(undefined, radius); return g;
}
/** @param {number[][][]} lines @param {any} U 共用參數：`uPx`＝一公尺外一個像素多寬、`uLit`＝現在多亮 @returns {import('../draw/gltf.js').Piece | null} */
export function wirePiece(lines, U) {
  if (!lines.length) return null; const m = new MeshBasicMaterial({ color: new Color(0x2b2d2f), transparent: true, opacity: .55, depthWrite: false, side: 2 }); m.name = 'wire'; m.userData = { flat: true };
  m.onBeforeCompile = (/** @type {any} */ s) => {
    Object.assign(s.uniforms, { uPx: U.uPx, uLit: U.uLit });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uPx;varying float vThin;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{vec3 along=mat3(modelViewMatrix)*mat3(instanceMatrix)*normal,side=cross(along,mvPosition.xyz);float l=length(side),d=length(mvPosition.xyz),px=uPx*d,w=max(${THICK},px);if(l>1e-4)mvPosition.xyz+=side/l*uv.x*w*.5;
vThin=clamp(${THICK * 2.6}/w,.8,1.)*clamp((${FAR}.-d)/${FAR - NEAR}.,0.,1.);gl_Position=projectionMatrix*mvPosition;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLit;varying float vThin;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=uLit;diffuseColor.a*=vThin;if(diffuseColor.a<.01)discard;');
  };
  m.customProgramCacheKey = () => 'look-wire';
  return { geometry: wireGeometry(lines), material: m, mover: -1, local: new Matrix4(), spots: null };
}
