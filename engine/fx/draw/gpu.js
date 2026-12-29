// 真的畫出來：粒子一次繪製、貼花一次繪製，全螢幕的亮度與霧只有用到時多一次。不管幾個爆炸都一樣。
import { AddEquation, CustomBlending, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { fogGlsl } from '../../base/draw/fog.js';
import { makeNoise } from '../../base/look/noise.js';
import { WAVES } from '../../world/draw/glsl.js';
import { ROW as MARK_ROW } from './decals.js';
const ROW = 16, RINGS = 6, SPOKES = 28;
/** 一片粒子、一片貼花各幾個三角形 */
export const TRIS = { bit: 2, mark: RINGS * SPOKES * 2 };
const BLEND = { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
// 顏色先過色調曲線，再乘濃度：加亮的（光）和遮住的（煙）才能放在同一次繪製裡
const OUT = /* glsl */`
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor = vec4(gl_FragColor.rgb * vCover, vCover * (1.0 - vAdd));`;

function bitGeometry(/** @type {Float32Array} */ rows) {
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const b = new InstancedInterleavedBuffer(rows, ROW, 1); b.setUsage(DynamicDrawUsage); ['aAt', 'aGo', 'aRgb', 'aKind'].forEach((n, i) => g.setAttribute(n, new InterleavedBufferAttribute(b, 4, i * 4))); g.instanceCount = 0; return { g, b };
}
function markGeometry(/** @type {Float32Array} */ rows) {
  const g = new InstancedBufferGeometry(), P = [], I = [];
  for (let r = 0; r <= RINGS; r++) for (let s = 0; s <= SPOKES; s++) P.push(r / RINGS, s / SPOKES, 0);
  for (let r = 0; r < RINGS; r++) for (let s = 0; s < SPOKES; s++) { const a = r * (SPOKES + 1) + s, b = a + SPOKES + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  g.setAttribute('position', new Float32BufferAttribute(P, 3)); g.setIndex(I);
  const b = new InstancedInterleavedBuffer(rows, MARK_ROW, 1); b.setUsage(DynamicDrawUsage); ['aAt', 'aUp', 'aRgb', 'aKind'].forEach((n, i) => g.setAttribute(n, new InterleavedBufferAttribute(b, 4, i * 4))); g.instanceCount = 0; return { g, b };
}

/** @param {{ scene: any, fog: any, shared?: any, bits: Float32Array, marks: Float32Array, ledger?: import('../../public.d.ts').MemoryLedger, noise?: any }} o `fog`＝`base.view.fog`；`shared`＝`world.shared`（海面的浪），沒有就當平的 */
export function makeGpu({ scene, fog, shared, bits, marks, ledger, noise }) {
  const tNoise = { value: noise ?? makeNoise() }, own = !noise, light = { uSunD: { value: new Vector3(0, 1, 0) }, uSunC: { value: new Vector3(1, 1, 1) }, uUp: { value: new Vector3(.4, .45, .5) }, uDn: { value: new Vector3(.05, .05, .05) } };
  const waves = { uPh: { value: [0, 0, 0, 0] }, uSea: { value: [0, 0, 0, 0] }, tShoal: { value: null }, uShoal: { value: [0, 0, 0, 0] } };
  const B = bitGeometry(bits), M = markGeometry(marks);
  const bitMat = new ShaderMaterial({ ...BLEND, side: DoubleSide, uniforms: { ...light, ...fog.uniforms, tNoise },
    vertexShader: /* glsl */`
attribute vec4 aAt, aGo, aRgb, aKind; uniform vec3 uSunD; varying vec2 vQ; varying vec4 vRgb, vKind; varying vec3 vRay, vSun; varying float vNear, vLong;
void main() {
  vec4 mv = modelViewMatrix * vec4(aAt.xyz, 1.0); float size = aAt.w, l = length(aGo.xyz), turn = aGo.w; vec2 q = position.xy; vLong = 1.0;
  vec3 X = vec3(1.0, 0.0, 0.0), Y = vec3(0.0, 1.0, 0.0);
  if (l > 1e-4) { // 沿著飛的方向拉長：永遠面向鏡頭
    vec3 d = mat3(viewMatrix) * (aGo.xyz / l), side = cross(d, normalize(mv.xyz)); float s = length(side); Y = s > 0.05 ? d : normalize(vec3(d.xy + vec2(0.0, 1e-3), 0.0)); X = s > 0.05 ? side / s : vec3(Y.y, -Y.x, 0.0);
    float far = aKind.x > 1.5 && aKind.x < 2.5 ? max(size, -mv.z * 0.0011) : size; vLong = (l + far) / far; size = far; mv.xyz += X * q.x * size + Y * q.y * (l + size);
  } else {
    float c = cos(turn), s = sin(turn); vec2 r = mat2(c, s, -s, c) * q;
    if (aKind.x > 2.5 && aKind.x < 3.5) { float f = cos(turn * 1.7 + aKind.y * 9.0); r = mat2(c, s, -s, c) * (q * vec2(1.0, 0.25 + 0.75 * abs(f))); size = max(size, -mv.z * 0.0009); }
    mv.xy += r * size; X = vec3(c, s, 0.0); Y = vec3(-s, c, 0.0);
  }
  vec3 sun = mat3(viewMatrix) * uSunD; vSun = vec3(dot(sun, X), dot(sun, Y), sun.z);
  vQ = q; vRgb = aRgb; vKind = aKind; vRay = (mv.xyz) * mat3(viewMatrix);
  vNear = aKind.x < 0.5 || aKind.x > 4.5 ? smoothstep(size * 0.35, size * 1.8, -mv.z) : 1.0;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */`
uniform vec3 uSunC, uUp, uDn; uniform sampler2D tNoise; varying vec2 vQ; varying vec4 vRgb, vKind; varying vec3 vRay, vSun; varying float vNear, vLong;
${fogGlsl}
float no(vec2 p) { return clamp((texture2D(tNoise, p).r - 0.5) * 1.6 + 0.53, 0.0, 1.0); }
vec3 burn(float h) { return mix(vec3(0.35, 0.03, 0.004), mix(mix(vec3(1.7, 0.42, 0.055), vec3(3.3, 1.55, 0.42), smoothstep(0.65, 1.05, h)), vec3(4.6, 3.2, 1.7), smoothstep(1.1, 1.6, h)), smoothstep(0.12, 0.6, h)); }
void main() {
  float k = vKind.x, seed = vKind.y, heat = vKind.z, u = vKind.w, r = length(vQ), vCover = vRgb.a * vNear, vAdd = 0.0; vec3 c;
  if (k < 0.5) { // 團塊：雜訊咬邊，熱的發光、冷的吃太陽
    vec2 p = vQ * 0.21 + vec2(seed * 7.3, seed * 3.1 + u * 0.10); float n = no(p) * 0.62 + no(p * 2.9 + 0.37) * 0.38, edge = r + (0.5 - n) * (0.9 + 0.6 * u); vCover *= smoothstep(1.0, 0.30, edge) * smoothstep(1.0, 0.75, r); if (vCover < 0.004) discard;
    float ndl = dot(vec3(vQ, sqrt(max(0.0, 1.0 - r * r))), vSun), lit = clamp(0.42 + 0.58 * ndl + (n - 0.5) * 0.5, 0.0, 1.0); c = vRgb.rgb * (uUp * 0.75 + uDn * 0.5 + uSunC * lit) * (0.72 + 0.56 * n);
    float h = heat * (0.45 + 0.9 * n) * (1.12 - 0.5 * r); if (h > 0.08) c = mix(c, burn(h), smoothstep(0.08, 0.35, h));
  } else if (k < 1.5) { // 光暈
    float g = max(0.0, 1.0 - r); vCover *= g * g * (0.35 + 0.65 * g) * min(1.0, heat); if (vCover < 0.003) discard; c = vRgb.rgb * max(1.0, heat) * (0.6 + g); vAdd = 1.0;
  } else if (k < 2.5) { // 火星、曳光
    float along = clamp(1.0 - abs(vQ.y), 0.0, 1.0); vCover *= smoothstep(1.0, 0.2, abs(vQ.x)) * smoothstep(0.0, 0.35, along); if (vCover < 0.01) discard; c = vRgb.rgb * mix(vec3(1.0), vRgb.rgb, 0.6) * max(heat * 0.75, 0.25); vAdd = 0.6;
  } else if (k < 3.5) { // 硬碎片
    if (abs(vQ.x + vQ.y * (seed - 0.5) * 0.7) > 0.45 + 0.3 * seed || abs(vQ.y + vQ.x * (fract(seed * 7.0) - 0.5) * 0.6) > 0.85) discard; c = vRgb.rgb * (uUp + uSunC * (0.25 + 0.6 * abs(sin(seed * 40.0 + u * 23.0)))); c += burn(heat) * step(0.15, heat);
  } else if (k < 4.5) { // 衝擊波：只有邊緣看得到
    float e = smoothstep(0.80, 0.965, r) * smoothstep(1.0, 0.975, r); vCover *= e; if (vCover < 0.004) discard; c = uUp + uSunC * 0.6; vAdd = 0.3;
  } else if (k < 5.5) { // 水：直紋、白、背光面偏暗
    vec2 p = vec2(vQ.x * 0.42, vQ.y * 0.16 / max(1.0, vLong * 0.4)) + vec2(seed * 5.7, seed * 9.1); float n = no(p) * 0.6 + no(p * 2.7 + 0.2) * 0.4; vCover *= smoothstep(1.0, 0.25, r + (0.5 - n) * 1.15); if (vCover < 0.006) discard;
    float ndl = dot(vec3(vQ * vec2(1.0, 0.3), sqrt(max(0.0, 1.0 - r * r))), vSun); c = vRgb.rgb * (uUp + uDn * 0.6 + uSunC * clamp(0.5 + 0.5 * ndl, 0.0, 1.0)) * (0.78 + 0.35 * n);
  } else { // 光柱
    float a = 1.0 - (vQ.y * 0.5 + 0.5), w = 0.12 + 0.88 * (1.0 - a); vCover *= smoothstep(1.0, 0.0, abs(vQ.x) / w) * a * a * step(abs(vQ.x), w); if (vCover < 0.003) discard; c = vRgb.rgb * 1.4; vAdd = 1.0;
  }
  float mist = fogAmount(vRay); if (vAdd > 0.5) vCover *= 1.0 - mist; else c = mix(c, uFogColor, mist);
  gl_FragColor = vec4(c, 1.0);${OUT}
}` });
  const markMat = new ShaderMaterial({ ...BLEND, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { ...light, ...waves, ...fog.uniforms, tNoise },
    vertexShader: /* glsl */`
attribute vec4 aAt, aUp, aRgb, aKind; varying vec2 vP; varying vec3 vRay; varying vec4 vRgb, vKind; varying float vU, vInner; ${WAVES}
void main() {
  float g = position.y * 6.2831853, rr = mix(aUp.w, 1.0, position.x); vec2 d = vec2(cos(g), sin(g)) * rr; vec3 n = normalize(aUp.xyz), x = normalize(cross(vec3(0.0, 0.0, 1.0), n) + vec3(1e-5, 0.0, 0.0)), z = cross(x, n);
  vec3 off = aKind.z > 0.5 ? vec3(d.x, 0.0, d.y) : x * d.x + z * d.y, q = vec3(aAt.x, 0.0, aAt.z) + off * aAt.w; vec4 w = modelMatrix * vec4(q, 1.0); w.y += aAt.y + (aKind.z > 0.5 ? 0.22 : 0.12);
  vec2 e = w.xz - cameraPosition.xz; float far = length(e); if (aKind.z > 0.5 && far < 900.0 && uSea.x > 0.0) w.y += waves(e, 1.0 - smoothstep(vec4(0.55), vec4(1.0), far / (vec4(74.4, 47.3, 31.5, 19.2) * 12.0))).x * shoal(e).x;
  vP = d; vRay = w.xyz - cameraPosition; vRgb = aRgb; vKind = aKind; vInner = aUp.w; vU = position.x; gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */`
uniform vec3 uSunC, uUp, uDn, uSunD; uniform sampler2D tNoise; varying vec2 vP; varying vec3 vRay; varying vec4 vRgb, vKind; varying float vU, vInner;
${fogGlsl}
float no(vec2 p) { return clamp((texture2D(tNoise, p).r - 0.5) * 1.6 + 0.53, 0.0, 1.0); }
void main() {
  float k = vKind.x, seed = vKind.y, u = vKind.w, r = length(vP), vCover = vRgb.a, vAdd = 0.0, n = no(vP * 0.55 + seed * 9.0) * 0.6 + no(vP * 1.7 + seed * 5.0) * 0.4; vec3 sun = uUp + uSunC * max(uSunD.y, 0.0), c;
  if (k < 0.5) { if (vInner > 0.0) vCover *= smoothstep(0.0, 0.35, vU) * smoothstep(1.0, 0.7, vU) * (0.5 + 0.7 * n); else vCover *= smoothstep(1.0, 0.45, r + (0.5 - n) * 0.8) * smoothstep(0.22 + 0.5 * u, 0.75, n + 0.45 * (1.0 - u)); c = vRgb.rgb * sun * 0.95; }
  else if (k < 1.5) { vCover *= smoothstep(1.0, 0.35, r + (0.5 - n) * 0.9); c = vRgb.rgb * sun; }
  else if (k < 2.5) { vCover *= smoothstep(1.0, 0.6, r + (0.5 - n) * 0.7); float g = no(vP * 0.8 + 0.3) * 6.0; c = vRgb.rgb * sun + (0.5 + 0.5 * cos(g + vec3(0.0, 2.1, 4.2))) * sun * 0.035; }
  else { float g = max(0.0, 1.0 - r); vCover *= g * g; c = vRgb.rgb * 1.5; vAdd = 1.0; }
  if (vCover < 0.004) discard; float mist = fogAmount(vRay); if (vAdd > 0.5) vCover *= 1.0 - mist; else c = mix(c, uFogColor, mist);
  gl_FragColor = vec4(c, 1.0);${OUT}
}` });
  // 全螢幕：x 白光、y 玻璃起霧、z 鏡頭水膜
  const see = { uAmt: { value: new Vector3() }, uWide: { value: 1 }, tNoise, uUp: light.uUp, uSunC: light.uSunC };
  const glassMat = new ShaderMaterial({ ...BLEND, depthTest: false, uniforms: see, vertexShader: 'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: /* glsl */`
uniform vec3 uAmt, uUp, uSunC; uniform float uWide; uniform sampler2D tNoise; varying vec2 v;
void main() {
  float r = length(v * vec2(uWide, 1.0)) / length(vec2(uWide, 1.0)), n = texture2D(tNoise, v * vec2(uWide, 1.0) * 0.4).r; vec3 c = uUp * 1.5 + uSunC * 0.35;
  float fog = smoothstep(0.0, 0.35, uAmt.y * 1.25 - (1.0 - r) * 0.9 - (1.0 - n) * 0.25) * 0.88, run = texture2D(tNoise, vec2(v.x * uWide * 0.7, v.y * 0.13 + uAmt.z * 0.5)).r, lens = smoothstep(1.0 - uAmt.z, 1.35 - uAmt.z, run + 0.25 * uAmt.z) * uAmt.z * 0.75, vCover = max(fog, lens), vAdd = 0.0;
  gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor = vec4(mix(gl_FragColor.rgb * vCover, vec3(1.0), uAmt.x), max(vCover, uAmt.x));
}` });
  const add = (/** @type {any} */ g, /** @type {any} */ m, /** @type {number} */ order, /** @type {string} */ name) => { const o = new Mesh(g, m); o.name = name; o.frustumCulled = false; o.renderOrder = order; o.visible = false; scene.add(o); return o; };
  const mark = add(M.g, markMat, 3, 'fx-marks'), bit = add(B.g, bitMat, 4, 'fx-bits'), glass = add(new PlaneGeometry(2, 2), glassMat, 1000, 'fx-glass');
  const bytes = bits.byteLength + marks.byteLength + (own ? 256 * 256 * 4 * 4 / 3 : 0), off = ledger?.add('mesh', Math.round(bytes), '爆炸與特效');
  const send = (/** @type {any} */ b, /** @type {number} */ n) => { b.clearUpdateRanges(); b.addUpdateRange(0, n * ROW); b.needsUpdate = true; };
  return {
    bytes: Math.round(bytes), object: [mark, bit, glass],
    /** 接上海面的浪 @param {any} s `world.shared` */ sea(s) { for (const k of Object.keys(waves)) markMat.uniforms[k] = s?.[k] ?? /** @type {any} */ (waves)[k]; },
    /** @param {{ sunDir: readonly number[], sunColor: readonly number[], sunPower: number, skyUp: readonly number[], skyDown: readonly number[] }} l `world.light` */
    light(l) { light.uSunD.value.fromArray(l.sunDir); light.uSunC.value.fromArray(l.sunColor).multiplyScalar(l.sunPower); light.uUp.value.fromArray(l.skyUp); light.uDn.value.fromArray(l.skyDown); },
    /** @param {number} n 幾片粒子 @param {number} m 幾片貼花 @param {readonly number[]} eye @param {{ white: number, fog: number, lens: number, wide: number }} s */
    frame(n, m, eye, s) {
      B.g.instanceCount = n; bit.visible = n > 0; if (n) send(B.b, n); M.g.instanceCount = m; mark.visible = m > 0; if (m) send(M.b, m);
      bit.position.set(eye[0], eye[1], eye[2]); mark.position.set(eye[0], 0, eye[2]); bit.updateMatrixWorld(); mark.updateMatrixWorld();
      see.uAmt.value.set(s.white, s.fog, s.lens); see.uWide.value = s.wide; glass.visible = s.white > 0.002 || s.fog > 0.002 || s.lens > 0.002;
    },
    get draws() { return +bit.visible + +mark.visible + +glass.visible; },
    dispose() { off?.(); scene.remove(mark, bit, glass); for (const g of [B.g, M.g, glass.geometry]) g.dispose(); for (const x of [bitMat, markMat, glassMat]) x.dispose(); if (own) tNoise.value.dispose(); },
  };
}
