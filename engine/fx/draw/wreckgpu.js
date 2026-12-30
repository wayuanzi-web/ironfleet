// 飛機的殘骸真的畫出來：全部的殘骸一次繪製。圖形只有一份，每一塊的位置、姿態放在一張小資料貼圖裡，每一格改一次。
import { DataTexture, DoubleSide, Float32BufferAttribute, FloatType, InstancedBufferGeometry, Mesh, NearestFilter, RGBAFormat, ShaderMaterial } from 'three';
import { fogGlsl } from '../../base/draw/fog.js';
import { KINDS, WRECKS, WRECK_ROW } from './wrecks.js';
import { shapes } from './wreckshape.js';
const COLS = KINDS.length * WRECK_ROW / 4;

/** @param {{ scene: any, fog: any, light: any, noise: any, rows: Float32Array, ledger?: import('../../public.d.ts').MemoryLedger }} o */
export function makeWreckGpu({ scene, fog, light, noise, rows, ledger }) {
  const s = shapes(), g = new InstancedBufferGeometry(), store = new DataTexture(rows, COLS, WRECKS, RGBAFormat, FloatType); store.minFilter = store.magFilter = NearestFilter; store.generateMipmaps = false; store.needsUpdate = true;
  for (const [k, v, n] of /** @type {[string, number[], number][]} */ ([['position', s.pos, 3], ['normal', s.nor, 3], ['aLook', s.look, 3], ['aPiece', s.piece, 1]])) g.setAttribute(k, new Float32BufferAttribute(v, n)); g.setIndex(s.idx); g.instanceCount = 0;
  const material = new ShaderMaterial({ side: DoubleSide, uniforms: { ...light, ...fog.uniforms, tNoise: noise, tWreck: { value: store } }, vertexShader: /* glsl */`
uniform highp sampler2D tWreck; attribute vec3 aLook; attribute float aPiece; varying vec3 vRay, vN, vP, vL; varying vec4 vHot; varying float vUp;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  int c = int(aPiece + 0.5) * 4; vec4 a = texelFetch(tWreck, ivec2(c, gl_InstanceID), 0), q = texelFetch(tWreck, ivec2(c + 1, gl_InstanceID), 0), b = texelFetch(tWreck, ivec2(c + 2, gl_InstanceID), 0);
  if (a.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } // 這一架沒有這一塊
  vec3 size = vec3(aPiece > 3.5 ? b.x : a.w, a.w, a.w), n = normalize(normal / size);
  vec4 at = modelMatrix * vec4(turn(q, position * size) + a.xyz, 1.0); vRay = at.xyz - cameraPosition; vN = turn(q, n); vP = position * size; vL = aLook; vHot = b; vUp = n.y; gl_Position = projectionMatrix * viewMatrix * at;
}`, fragmentShader: /* glsl */`
uniform vec3 uSunD, uSunC, uUp, uDn; uniform sampler2D tNoise; varying vec3 vRay, vN, vP, vL; varying vec4 vHot; varying float vUp; ${fogGlsl}
float no(vec2 p) { return clamp((texture2D(tNoise, p).r - 0.5) * 1.6 + 0.53, 0.0, 1.0); }
vec3 burn(float h) { return mix(vec3(0.30, 0.02, 0.003), mix(vec3(1.5, 0.30, 0.03), vec3(3.2, 1.3, 0.25), smoothstep(0.55, 1.0, h)), smoothstep(0.1, 0.55, h)); }
void main() {
  float seed = vHot.w, tear = vL.x, coarse = no(vP.xz * 0.11 + vP.y * 0.07 + seed), fine = no(vP.zx * 0.43 + vP.y * 0.31 + seed * 3.0), n = coarse * 0.6 + fine * 0.4;
  // 斷口再咬掉一些：鋸齒、破洞
  if (vL.y < 0.5 && tear > 0.42 && n > 1.18 - tear * 0.62) discard;
  vec3 N = normalize(vN); bool inside = !gl_FrontFacing; if (inside) N = -N;
  vec3 top = vHot.z > 0.5 ? vec3(0.19, 0.21, 0.22) : vec3(0.060, 0.082, 0.055), belly = vHot.z > 0.5 ? vec3(0.27, 0.29, 0.30) : vec3(0.33, 0.345, 0.32), c = mix(belly, top, smoothstep(-0.25, 0.05, vUp + (fine - 0.5) * 0.12));
  // 板縫、掉漆；越靠近斷口越燻黑
  vec2 seam = abs(fract(vP.xz * vec2(1.1, 0.9) + seed) - 0.5); c *= 0.80 + 0.34 * coarse; c *= 1.0 - 0.32 * smoothstep(0.485, 0.497, max(seam.x, seam.y)); c = mix(c, vec3(0.30, 0.31, 0.32), smoothstep(0.76, 0.88, fine) * 0.55);
  float soot = smoothstep(0.02, 0.75, tear + (n - 0.5) * 0.7); c = mix(c, vec3(0.014, 0.013, 0.012), soot * 0.85);
  float shine = 0.10; if (vL.y > 0.5) { c = vec3(0.10, 0.10, 0.105) * (0.6 + 0.7 * fine); shine = 0.3; } if (vL.y > 1.5) { c = vec3(0.035, 0.05, 0.06); shine = 0.9; }
  if (inside) { float rib = smoothstep(0.36, 0.42, abs(fract(vP.z * 2.6) - 0.5)); c = mix(vec3(0.045, 0.055, 0.035), vec3(0.10, 0.11, 0.08), rib) * (0.5 + 0.6 * fine); shine = 0.0; }
  vec3 V = normalize(-vRay), H = normalize(V + uSunD); float sun = max(dot(N, uSunD), 0.0); if (inside) sun *= 0.25;
  c = c * (mix(uDn, uUp, 0.5 + 0.5 * N.y) * (inside ? 0.45 : 1.0) + uSunC * sun) + shine * (uSunC * pow(max(dot(N, H), 0.0), 40.0) * step(0.0, sun) + uUp * pow(1.0 - max(dot(N, V), 0.0), 4.0) * 0.5);
  float hot = vHot.y * tear * tear * (0.1 + 1.5 * n); if (hot > 0.35) c += burn(hot - 0.3) * smoothstep(0.4, 0.95, hot) * 0.7;
  c = mix(c, uFogColor, fogAmount(vRay)); gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const mesh = new Mesh(g, material), bytes = rows.byteLength + s.pos.length * 4 * 10 / 3 + s.idx.length * 4, off = ledger?.add('mesh', Math.round(bytes), '飛機的殘骸'); mesh.name = 'fx-wrecks'; mesh.frustumCulled = false; scene.add(mesh); let warm = 2;
  return {
    tris: s.idx.length / 3, bytes: Math.round(bytes),
    /** @param {number} n 幾架 @param {readonly number[]} eye */
    frame(n, eye) { if (warm > 0) warm--; g.instanceCount = n; mesh.visible = n > 0 || warm > 0; if (!n) return; store.needsUpdate = true; mesh.position.set(eye[0], eye[1], eye[2]); mesh.updateMatrixWorld(); },
    get draws() { return +(g.instanceCount > 0); },
    dispose() { off?.(); scene.remove(mesh); g.dispose(); material.dispose(); store.dispose(); },
  };
}
