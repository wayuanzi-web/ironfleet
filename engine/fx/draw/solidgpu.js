// 碎片、水柱柱身、衝擊波薄殼真的畫出來：各一次繪製，幾個都一樣。圖形與著色器開場就備好，打起來不會卡在編譯。
import { AddEquation, CustomBlending, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3 } from 'three';
import { fogGlsl } from '../../base/draw/fog.js';
import { CHIP_ROW, SHELL_ROW, TOWER_ROW } from './solids.js';
const SIDES = 18, STEPS = 8, ROUND = 32, UP = 14;
/** 各幾個三角形 */
export const SOLID_TRIS = { chip: 28, tower: SIDES * STEPS * 2, shell: ROUND * UP * 2 };
export const BLEND = { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
/** 顏色先過色調曲線，再乘濃度：和粒子同一種疊法 */
export const OUT = /* glsl */`
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor = vec4(gl_FragColor.rgb * vCover, vCover);`;
/** 太陽與天光的參數；`set` 收 `world.light` */
export function makeLight() {
  const uniforms = { uSunD: { value: new Vector3(0, 1, 0) }, uSunC: { value: new Vector3(1, 1, 1) }, uUp: { value: new Vector3(0.4, 0.45, 0.5) }, uDn: { value: new Vector3(0.05, 0.05, 0.05) } };
  return { uniforms,
    /** @param {{ sunDir: readonly number[], sunColor: readonly number[], sunPower: number, skyUp: readonly number[], skyDown: readonly number[] }} l */
    set(l) { uniforms.uSunD.value.fromArray(l.sunDir); uniforms.uSunC.value.fromArray(l.sunColor).multiplyScalar(l.sunPower); uniforms.uUp.value.fromArray(l.skyUp); uniforms.uDn.value.fromArray(l.skyDown); } };
}
/** @param {number[]} P @param {number[]} I @param {Float32Array} rows @param {number} stride @param {string[]} names */
function many(P, I, rows, stride, names) {
  const g = new InstancedBufferGeometry(), b = new InstancedInterleavedBuffer(rows, stride, 1); b.setUsage(DynamicDrawUsage); g.setAttribute('position', new Float32BufferAttribute(P, 3)); g.setIndex(I);
  names.forEach((n, i) => g.setAttribute(n, new InterleavedBufferAttribute(b, 4, i * 4))); g.instanceCount = 0; return { g, b, stride };
}
/** 一張方格，`position` 是（橫向幾成, 縱向幾成） */
function sheet(/** @type {number} */ w, /** @type {number} */ h) { const P = [], I = []; for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) P.push(i / w, j / h, 0); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + w + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } return { P, I }; }
/** 一塊碎片：扁盒子，長的那一邊切三段，才彎得起來 */
const SLICES = 3, BAR = (() => { const P = [], I = []; for (let i = 0; i <= SLICES; i++) for (const [y, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push(i / SLICES * 2 - 1, y, z); for (let i = 0; i < SLICES; i++) for (let e = 0; e < 4; e++) { const a = i * 4 + e, b = i * 4 + (e + 1) % 4; I.push(a, b, b + 4, a, b + 4, a + 4); } const z = SLICES * 4; I.push(0, 2, 1, 0, 3, 2, z, z + 1, z + 2, z, z + 2, z + 3); return { P, I }; })();
const NOISE = 'uniform sampler2D tNoise; float no(vec2 p) { return clamp((texture2D(tNoise, p).r - 0.5) * 1.6 + 0.53, 0.0, 1.0); }';

/** @param {{ scene: any, fog: any, light: any, noise: any, rows: import('./solids.js').Solids['rows'], bytes: number, ledger?: import('../../public.d.ts').MemoryLedger }} o */
export function makeSolidGpu({ scene, fog, light, noise, rows, bytes, ledger }) {
  const uniforms = { ...light, ...fog.uniforms, tNoise: noise };
  const chipMat = new ShaderMaterial({ uniforms, side: DoubleSide, vertexShader: /* glsl */`
attribute vec4 iAt, iTurn, iRgb, iShape; varying vec3 vRay, vRgb, vL; varying vec4 vWhat;
vec3 turn(vec3 v, vec3 a, float t) { float c = cos(t), s = sin(t); return v * c + cross(a, v) * s + a * dot(a, v) * (1.0 - c); }
float h1(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float k = iShape.x, seed = iShape.y; vec3 q = position, id = floor(position * 1.5 + 2.25); bool plate = k < 0.5, steel = plate || k > 6.5;
  // 每個角各自歪一點，塊塊不同；鋼板與布再捲起來
  vec3 off = vec3(h1(dot(id, vec3(1.0, 3.0, 7.0)) + seed * 91.0), h1(dot(id, vec3(5.0, 2.0, 9.0)) + seed * 57.0), h1(dot(id, vec3(4.0, 8.0, 3.0)) + seed * 23.0)) - 0.5;
  vec3 dim = plate ? vec3(1.0, 0.035, 0.45 + 0.5 * h1(seed * 7.0)) : k < 1.5 ? vec3(1.2, 0.07, 0.10) : k < 2.5 ? vec3(0.75, 0.55, 0.65) : k < 3.5 ? vec3(0.7, 0.6, 0.65) : k < 4.5 ? vec3(1.0, 0.03, 0.8) : k < 5.5 ? vec3(0.5, 0.02, 0.15) : k < 6.5 ? vec3(0.6, 0.5, 0.6) : k < 7.5 ? vec3(0.95, 0.22 + 0.16 * h1(seed * 7.0), 0.7) : vec3(1.5, 0.075, 0.075);
  vec3 rough = plate ? vec3(0.45, 0.0, 0.5) : k > 7.5 ? vec3(0.0, 0.3, 0.3) : k > 6.5 ? vec3(0.32) : vec3(k > 5.5 ? 0.06 : k > 1.5 && k < 3.5 ? 0.85 : 0.35); q = (q + off * rough) * dim;
  float curl = (h1(seed * 13.0) - 0.35) * (plate ? 0.85 : k > 3.5 && k < 4.5 ? 0.7 : k > 7.5 ? 0.35 : 0.0); q.y += position.x * position.x * curl + (plate ? position.x * position.z * (h1(seed * 31.0) - 0.5) * 0.5 : 0.0);
  float size = max(iAt.w, length(iAt.xyz) * 0.0007); vec3 w = turn(q, iTurn.xyz, iTurn.w); if (iShape.z > 0.5) w.y *= 0.55; w = w * size + iAt.xyz;
  vec4 at = modelMatrix * vec4(w, 1.0); vRay = at.xyz - cameraPosition; vRgb = iRgb.rgb; vL = position * vec3(dim.x, 1.0, dim.z); vWhat = vec4(iRgb.w, seed, steel ? 1.0 : 0.0, plate ? max(abs(position.x), abs(position.z)) * (abs(position.y) > 0.5 ? 1.0 : 0.0) : 0.0); gl_Position = projectionMatrix * viewMatrix * at;
}`, fragmentShader: /* glsl */`
uniform vec3 uSunD, uSunC, uUp, uDn; varying vec3 vRay, vRgb, vL; varying vec4 vWhat; ${fogGlsl} ${NOISE}
vec3 burn(float h) { return mix(vec3(0.35, 0.03, 0.004), mix(vec3(1.7, 0.42, 0.055), vec3(3.3, 1.55, 0.42), smoothstep(0.65, 1.05, h)), smoothstep(0.12, 0.6, h)); }
void main() {
  float heat = vWhat.x, seed = vWhat.y, edge = vWhat.w; vec2 at = vL.xz * 0.21 + seed * vec2(7.3, 3.9); float big = no(at), fine = no(at * 4.7 + 0.3);
  // 鋼板的邊是撕開的，不是剪齊的
  if (edge > 0.0 && edge + (big - 0.5) * 0.55 + (fine - 0.5) * 0.35 > 0.98) discard;
  vec3 n = normalize(cross(dFdx(vRay), dFdy(vRay))); if (dot(n, vRay) > 0.0) n = -n; vec3 base = vRgb; float shine = 0.0;
  if (vWhat.z > 0.5) { // 一面是漆、一面是紅丹底漆與肋；燒過的地方發黑，撕開的邊露出亮的鋼
    float inner = step(0.0, vL.y), soot = smoothstep(0.38, 0.72, big + (fine - 0.5) * 0.5 + 0.28 * edge), rib = inner * smoothstep(0.86, 0.94, abs(fract(vL.x * 1.7 + seed) * 2.0 - 1.0)); base = mix(vRgb * 1.7, vec3(0.15, 0.062, 0.042) * (0.6 + 0.7 * fine), inner * 0.85); base = mix(base, vRgb * 0.8, rib); base = mix(base, vec3(0.022, 0.019, 0.017), soot * 0.92); base = mix(base, vec3(0.17, 0.165, 0.16), smoothstep(0.86, 0.96, edge + (big - 0.5) * 0.5) * 0.6);
    base *= 0.75 + 0.5 * fine; n = normalize(n + (vec3(fine, big, no(at * 2.9 + 0.7)) - 0.5) * 0.35); shine = 0.16 * (1.0 - 0.75 * soot); }
  vec3 h = normalize(uSunD - normalize(vRay)); vec3 c = base * (mix(uDn, uUp, 0.5 + 0.5 * n.y) + uSunC * max(dot(n, uSunD), 0.0)) + uSunC * shine * pow(max(dot(n, h), 0.0), 26.0) * step(0.0, uSunD.y);
  float hot = heat * (0.55 + 0.55 * edge + 0.5 * (fine - 0.5)); if (hot > 0.12) c += burn(hot);
  c = mix(c, uFogColor, fogAmount(vRay)); gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const towerMat = new ShaderMaterial({ ...BLEND, side: DoubleSide, uniforms, vertexShader: /* glsl */`
attribute vec4 iAt, iBody, iRgb, iGo; varying vec3 vRay, vN, vRgb; varying vec4 vS; varying vec2 vUp; varying float vSeed; ${NOISE}
void main() {
  float g = position.x * 6.2831853, s = position.y, seed = iRgb.w, top = iAt.w, H = iGo.w; vec2 d = vec2(cos(g), sin(g));
  // 每一股噴的高度不同：繞一圈看雜訊，柱頂才會一根一根
  float jet = texture2D(tNoise, vec2(position.x * 0.5 + seed * 3.7, seed * 5.1)).r, reach = top * mix(1.0, min(1.0, 0.42 + 0.9 * jet), iBody.w), y = s * reach;
  float r = iBody.x * mix(1.0, iBody.y, pow(s, 0.8)) * (1.0 + 0.25 * exp(-y * 0.5)) * (0.70 + 0.62 * jet);
  vec3 w = vec3(iAt.x + d.x * r + iGo.y * y, iAt.y + y, iAt.z + d.y * r + iGo.z * y); vec4 at = modelMatrix * vec4(w, 1.0);
  vRay = at.xyz - cameraPosition; vN = normalize(vec3(d.x, 0.25 - 0.3 * (iBody.y - 1.0) * iBody.x / max(H, 1.0), d.y)); vRgb = iRgb.rgb; vS = vec4(position.x, y, iBody.z, iBody.w); vUp = vec2(s, iGo.x); vSeed = seed;
  gl_Position = projectionMatrix * viewMatrix * at;
}`, fragmentShader: /* glsl */`
uniform vec3 uSunD, uSunC, uUp, uDn; varying vec3 vRay, vN, vRgb; varying vec4 vS; varying vec2 vUp; varying float vSeed; ${fogGlsl} ${NOISE}
void main() {
  vec3 V = normalize(-vRay), n = normalize(vN); float side = abs(dot(n, V)), s = vUp.x, age = vUp.y;
  // 直紋：往上噴的水拉成絲，跟著往上走、越來越慢。邊緣與頂端照雜訊啃掉，不會是一根光滑的管子
  float climb = vS.y * 0.022 - age * 0.20 / (1.0 + age * 0.5), a = no(vec2(vS.x * 2.0 + vSeed * 7.0, climb + vSeed)), b = no(vec2(vS.x * 6.0 + vSeed * 3.0, climb * 2.6 + vSeed * 9.0)), e = no(vec2(vS.x * 14.0 + vSeed * 5.0, climb * 7.0 + vSeed * 2.0)), k = a * 0.42 + b * 0.34 + e * 0.24;
  float thick = pow(side, 0.6) * mix(1.0, 0.30, smoothstep(0.45, 1.0, s) * vS.w) * smoothstep(1.0, 0.9, s) * (0.35 + 0.65 * vS.z), vCover = smoothstep(0.40, 0.72, thick * 0.95 + (k - 0.5) * 1.15) * min(1.0, vS.z * 1.3);
  if (vCover < 0.006) discard;
  float lit = clamp(0.5 + 0.5 * dot(n, uSunD), 0.0, 1.0); vec3 c = vRgb * (uUp + uDn * 0.6 + uSunC * lit) * (0.34 + 0.92 * k) * mix(0.9, 1.0, s); c = mix(c, uFogColor, fogAmount(vRay));
  gl_FragColor = vec4(c, 1.0);${OUT}
}` });
  const shellMat = new ShaderMaterial({ ...BLEND, uniforms, vertexShader: /* glsl */`
attribute vec4 iAt, iLook; varying vec3 vRay, vN; varying vec3 vL; varying float vY;
void main() { float g = position.x * 6.2831853, e = (position.y - 0.5) * 3.1415927; vec3 n = vec3(cos(g) * cos(e), sin(e), sin(g) * cos(e)); vec4 at = modelMatrix * vec4(iAt.xyz + n * iAt.w, 1.0); vN = n; vRay = at.xyz - cameraPosition; vL = iLook.xzw; vY = at.y - (cameraPosition.y + iLook.y); gl_Position = projectionMatrix * viewMatrix * at; }`,
    fragmentShader: /* glsl */`
uniform vec3 uSunC, uUp; varying vec3 vRay, vN, vL; varying float vY; ${fogGlsl} ${NOISE}
void main() { if (vY < 0.0) discard; float f = 1.0 - abs(dot(normalize(vN), normalize(vRay))), e = f * f, vCover = vL.x * e * smoothstep(1.0, 0.36, f) * (0.5 + 1.0 * no(vN.xz * 0.7 + vN.y * 0.5 + vL.z)) * 2.6 + vL.y * (0.25 + 0.75 * f) * smoothstep(1.0, 0.36, f) * (0.4 + 0.6 * no(vN.xz * 0.4 + vL.z)); if (vCover < 0.003) discard; vCover = min(vCover, 0.8);
  vec3 c = mix(uUp * 1.1 + uSunC * 0.55, uFogColor, fogAmount(vRay)); gl_FragColor = vec4(c, 1.0);${OUT} }` });
  const cone = sheet(SIDES, STEPS), ball = sheet(ROUND, UP), C = many(BAR.P, BAR.I, rows.chips, CHIP_ROW, ['iAt', 'iTurn', 'iRgb', 'iShape']), T = many(cone.P, cone.I, rows.towers, TOWER_ROW, ['iAt', 'iBody', 'iRgb', 'iGo']), S = many(ball.P, ball.I, rows.shells, SHELL_ROW, ['iAt', 'iLook']);
  const add = (/** @type {any} */ g, /** @type {any} */ m, /** @type {number} */ order, /** @type {string} */ name) => { const o = new Mesh(g, m); o.name = name; o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o; };
  const chip = add(C.g, chipMat, 0, 'fx-chips'), tower = add(T.g, towerMat, 3.2, 'fx-towers'), shell = add(S.g, shellMat, 3.3, 'fx-shells'), off = ledger?.add('mesh', bytes, '碎片、水柱與震波');
  let warm = 2;
  /** @param {any} m @param {{ g: any, b: any, stride: number }} x @param {number} n */
  const send = (m, x, n) => { x.g.instanceCount = n; m.visible = n > 0 || warm > 0; if (!n) return; x.b.clearUpdateRanges(); x.b.addUpdateRange(0, n * x.stride); x.b.needsUpdate = true; };
  return {
    /** @param {{ chips: number, towers: number, shells: number }} n @param {readonly number[]} eye */
    frame(n, eye) {
      if (warm > 0) warm--; // 第一格就算沒東西也掛著：圖形上傳、著色器編好，數量是 0 所以不會真的畫
      send(chip, C, n.chips); send(tower, T, n.towers); send(shell, S, n.shells); chip.position.set(eye[0], eye[1], eye[2]); tower.position.set(eye[0], 0, eye[2]); shell.position.set(eye[0], eye[1], eye[2]); for (const m of [chip, tower, shell]) m.updateMatrixWorld();
    },
    get draws() { return +(C.g.instanceCount > 0) + +(T.g.instanceCount > 0) + +(S.g.instanceCount > 0); },
    dispose() { off?.(); scene.remove(chip, tower, shell); for (const g of [C.g, T.g, S.g]) g.dispose(); for (const m of [chipMat, towerMat, shellMat]) m.dispose(); },
  };
}
