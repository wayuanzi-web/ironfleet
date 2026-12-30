// 貼在海面、地面上的一批：浪環、泡沫、焦痕、油、光斑，合成一次繪製。
import { DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, ShaderMaterial } from 'three';
import { fogGlsl } from '../../base/draw/fog.js';
import { WAVES } from '../../world/draw/glsl.js';
import { ROW } from './decals.js';
import { BLEND, TOOLS } from './shade/base.js';
const RINGS = 6, SPOKES = 28;
/** 一片幾個三角形 */
export const TRIS = RINGS * SPOKES * 2;

function markGeometry(/** @type {Float32Array} */ rows) {
  const g = new InstancedBufferGeometry(), P = [], I = [];
  for (let r = 0; r <= RINGS; r++) for (let s = 0; s <= SPOKES; s++) P.push(r / RINGS, s / SPOKES, 0);
  for (let r = 0; r < RINGS; r++) for (let s = 0; s < SPOKES; s++) { const a = r * (SPOKES + 1) + s, b = a + SPOKES + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  g.setAttribute('position', new Float32BufferAttribute(P, 3)); g.setIndex(I);
  const b = new InstancedInterleavedBuffer(rows, ROW, 1); b.setUsage(DynamicDrawUsage); ['aAt', 'aUp', 'aRgb', 'aKind'].forEach((n, i) => g.setAttribute(n, new InterleavedBufferAttribute(b, 4, i * 4))); g.instanceCount = 0; return { g, b };
}


/** @param {{ rows: Float32Array, light: any, fog: any, tNoise: any }} o */
export function makeMarks({ rows, light, fog, tNoise }) {
  const waves = { uPh: { value: [0, 0, 0, 0] }, uSea: { value: [0, 0, 0, 0] }, tShoal: { value: null }, uShoal: { value: [0, 0, 0, 0] } }, { g, b } = markGeometry(rows);
  const material = new ShaderMaterial({ ...BLEND, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { ...light, ...waves, ...fog.uniforms, tNoise },
    vertexShader: /* glsl */`
attribute vec4 aAt, aUp, aRgb, aKind; varying vec2 vP; varying vec3 vRay, vTo; varying vec4 vRgb, vKind; varying float vU, vInner, vWide; ${WAVES}
void main() {
  bool lamp = aKind.x > 2.5, wet = aKind.z > 0.5; float g = position.y * 6.2831853, rr = mix(lamp ? 0.0 : aUp.w, 1.0, position.x), R = aAt.w;
  // 光斑在海上：往鏡頭這邊拉出一長條倒影，所以那一片要鋪大一點
  if (lamp && wet) { float d = length(aAt.xz), h = max(aUp.w, 0.5) * 4.0; R = clamp(d * h / (h + abs(aAt.y - cameraPosition.y) + 1.0), R, R * 7.0); } vWide = R / aAt.w;
  vec2 d = vec2(cos(g), sin(g)) * rr; vec3 n = normalize(aUp.xyz), x = normalize(cross(vec3(0.0, 0.0, 1.0), n) + vec3(1e-5, 0.0, 0.0)), z = cross(x, n);
  vec3 off = wet ? vec3(d.x, 0.0, d.y) : x * d.x + z * d.y, q = vec3(aAt.x, 0.0, aAt.z) + off * R; vec4 w = modelMatrix * vec4(q, 1.0); w.y += aAt.y + (wet ? 0.22 : 0.12);
  vec2 e = w.xz - cameraPosition.xz; float far = length(e); if (wet && far < 900.0 && uSea.x > 0.0) w.y += waves(e, 1.0 - smoothstep(vec4(0.55), vec4(1.0), far / (vec4(74.4, 47.3, 31.5, 19.2) * 12.0))).x * shoal(e).x;
  vP = d; vRay = w.xyz - cameraPosition; vTo = vec3(-off.x * R, max(aUp.w, 0.5), -off.z * R); vRgb = aRgb; vKind = aKind; vInner = aUp.w; vU = position.x;
  // 鋪大的那一片格子粗，會被浪頭穿過去：位置不變，深度往鏡頭拉近一點
  if (lamp) w.xyz -= vRay * min(0.14, 2.4 / max(abs(vRay.y), 0.5)); gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */`
uniform vec3 uSunC, uUp, uDn, uSunD; uniform vec4 uPh; uniform sampler2D tNoise; varying vec2 vP; varying vec3 vRay, vTo; varying vec4 vRgb, vKind; varying float vU, vInner, vWide;
${fogGlsl}${TOOLS}
void main() {
  float k = vKind.x, seed = vKind.y, u = vKind.w, r = length(vP), vCover = vRgb.a, vAdd = 0.0, n = no(vP * 0.55 + seed * 9.0) * 0.6 + no(vP * 1.7 + seed * 5.0) * 0.4; vec3 sun = uUp + uSunC * max(uSunD.y, 0.0), c;
  if (k < 0.5) { if (vInner > 0.0) vCover *= smoothstep(0.0, 0.35, vU) * smoothstep(1.0, 0.7, vU) * (0.5 + 0.7 * n); else vCover *= smoothstep(1.0, 0.45, r + (0.5 - n) * 0.8) * smoothstep(0.22 + 0.5 * u, 0.75, n + 0.45 * (1.0 - u)); c = vRgb.rgb * sun * 0.95; }
  else if (k < 1.5) { vCover *= smoothstep(1.0, 0.35, r + (0.5 - n) * 0.9); c = vRgb.rgb * sun; }
  else if (k < 2.5) { vCover *= smoothstep(1.0, 0.6, r + (0.5 - n) * 0.7); float g = no(vP * 0.8 + 0.3) * 6.0; c = vRgb.rgb * sun + (0.5 + 0.5 * cos(g + vec3(0.0, 2.1, 4.2))) * sun * 0.035; }
  else { // 光斑：一圈散開的亮，加上海面往鏡頭這邊拉長、被浪打碎的倒影（火有高度，倒影從火的腳下開始）。大白天看不太出來
    float a = r * vWide * 2.6, pool = pow(max(0.0, 1.0 / (1.0 + a * a) - 0.13) * 1.15, 1.4), L = length(vTo), day = 1.0 / (1.0 + 2.2 * dot(sun, vec3(0.333))); float glint = 0.0;
    if (vKind.z > 0.5) { vec2 at = vTo.xz * 0.045; vec2 chop = vec2(texture2D(tNoise, at + uPh.xy * 0.02).g, texture2D(tNoise, at.yx * 1.3 - uPh.zw * 0.02).g) - 0.5; vec3 ray = normalize(vRay); vec2 side = normalize(vec2(-ray.z, ray.x) + 1e-5); float lat = dot(vTo.xz, side), wide = vTo.y * 0.28; vec2 to = vTo.xz - side * clamp(lat, -wide, wide); float fit = clamp(length(vTo.xz) * -ray.y / max(length(ray.xz), 0.02), 0.0, vTo.y * 2.0); vec3 H = normalize(normalize(vec3(to.x, fit, to.y)) - ray); vec2 s = H.xz / max(H.y, 0.05) + chop * 0.42; float down = dot(vTo.xz, normalize(ray.xz + 1e-5)); glint = exp(-dot(s, s) / 0.03) * 1.15 / (0.35 + L / (vInner * 6.0 + 4.0)) * smoothstep(0.02, 0.55, abs(down) * -ray.y / max(length(ray.xz), 0.02) / vTo.y); }
    vCover *= (pool * mix(0.13, 0.5 + 0.4 * n, step(vKind.z, 0.5)) + glint * (0.25 + 0.75 * pool)) * smoothstep(1.0, 0.75, r) * day; float most = 0.018 + 0.34 * day * day; vCover = most * (1.0 - exp(-vCover / most)); c = vRgb.rgb * vec3(2.1, 1.85, 1.3); vAdd = 1.0; }
  if (vCover < 0.003) discard; float mist = fogAmount(vRay); if (vAdd > 0.5) vCover *= 1.0 - mist; else c = mix(c, uFogColor, mist);
  gl_FragColor = vAdd > 0.5 ? vec4(show(c * vCover), 0.0) : vec4(show(c) * vCover, vCover);
}` }), mesh = new Mesh(g, material);
  return {
    mesh, bytes: rows.byteLength,
    /** 接上海面的浪 @param {any} s `world.shared` */ sea(s) { for (const k of Object.keys(waves)) material.uniforms[k] = s?.[k] ?? /** @type {any} */ (waves)[k]; },
    /** @param {number} n @param {readonly number[]} eye */
    frame(n, eye) { g.instanceCount = n; mesh.visible = n > 0; mesh.position.set(eye[0], 0, eye[2]); mesh.updateMatrixWorld(); if (n) { b.clearUpdateRanges(); b.addUpdateRange(0, n * ROW); b.needsUpdate = true; } },
    dispose() { g.dispose(); material.dispose(); },
  };
}
