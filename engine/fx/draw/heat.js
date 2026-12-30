// 熱浪：火場上方、噴口後面的空氣把背景推歪。畫到這裡時先把背景抄一份，再歪著貼回去；煙和火在它之後畫，不會被推歪。
// 只有真的有熱浪的那一格才抄、才多畫一次。
import { DoubleSide, DynamicDrawUsage, Float32BufferAttribute, FramebufferTexture, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, LinearFilter, Mesh, RGBAFormat, ShaderMaterial, Vector2 } from 'three';
/** 同時最多幾處 */
export const MOST = 24;
const ROW = 8;
/** @typedef {{ x: number, y: number, z: number, wide: number, tall: number, power: number, seed: number }} Haze 底部中央、寬與高（公尺）、多強 0–1 */

/** @param {{ tNoise: any, ledger?: import('../../public.d.ts').MemoryLedger }} o */
export function makeHeat({ tNoise, ledger }) {
  const rows = new Float32Array(MOST * ROW), g = new InstancedBufferGeometry(), b = new InstancedInterleavedBuffer(rows, ROW, 1); b.setUsage(DynamicDrawUsage); g.setAttribute('position', new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aAt', new InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('aSize', new InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0;
  let back = /** @type {any} */ (null), off = () => {}, n = 0; const size = new Vector2(), zero = new Vector2(), u = { tBack: { value: /** @type {any} */ (null) }, tNoise, uPx: { value: new Vector2(1, 1) }, uT: { value: 0 }, uOn: { value: 0 } };
  const material = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: u, vertexShader: /* glsl */`
attribute vec4 aAt, aSize; varying vec2 vQ; varying vec4 vAt; varying vec2 vKeep;
void main() { vec4 a = modelViewMatrix * vec4(aAt.xyz, 1.0); vec3 up = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0), side = normalize(cross(up, normalize(a.xyz)) + vec3(1e-5, 0.0, 0.0)); a.xyz += side * position.x * aAt.w + up * position.y * aSize.x;
  vQ = position.xy; vKeep = aSize.yz; gl_Position = projectionMatrix * a; vAt = vec4(aAt.w, aSize.x, -a.z, projectionMatrix[1][1]); }`,
    fragmentShader: /* glsl */`
uniform sampler2D tBack, tNoise; uniform vec2 uPx; uniform float uT, uOn; varying vec2 vQ; varying vec4 vAt; varying vec2 vKeep;
void main() {
  float fade = smoothstep(1.0, 0.35, abs(vQ.x)) * smoothstep(0.0, 0.10, vQ.y) * smoothstep(1.0, 0.35, vQ.y) * vKeep.x * uOn; if (fade < 0.01) discard;
  vec2 p = vec2(vQ.x * vAt.x, vQ.y * vAt.y) * 0.045 + vKeep.y; vec2 w = vec2(texture2D(tNoise, p - vec2(0.0, uT * 0.35), 3.0).g, texture2D(tNoise, p * 1.4 + vec2(0.4, -uT * 0.5), 3.0).g) - 0.5;
  // 歪多少照真實尺寸：約 0.35 公尺；遠的自然就小
  vec2 push = w * fade * 0.7 * vAt.w / max(vAt.z, 4.0); push = clamp(push, -0.02, 0.02); gl_FragColor = vec4(texture2D(tBack, gl_FragCoord.xy * uPx + push).rgb, smoothstep(0.0, 0.2, fade));
}` }), mesh = new Mesh(g, material);
  const drop = () => { back?.dispose(); back = null; off(); off = () => {}; };
  mesh.onBeforeRender = (/** @type {any} */ renderer) => {
    u.uOn.value = 0; if (renderer.getRenderTarget()) return; renderer.getDrawingBufferSize(size); if (!size.x || !size.y) return;   // 小窗不畫熱浪
    if (!back || back.image.width !== size.x || back.image.height !== size.y) { drop(); back = new FramebufferTexture(size.x, size.y); back.format = RGBAFormat; back.minFilter = back.magFilter = LinearFilter; back.generateMipmaps = false; off = ledger?.add('target', size.x * size.y * 4, '熱浪的背景') ?? off; }
    renderer.state.activeTexture(renderer.getContext().TEXTURE0); // 同 bits.js：不先切，可能抄進別張貼圖
    renderer.copyFramebufferToTexture(zero, back); u.tBack.value = back; u.uPx.value.set(1 / size.x, 1 / size.y); u.uOn.value = 1;
  };
  return {
    mesh,
    /** 只演這一格的 @param {Haze} h */ quick(h) { if (n < MOST) { rows.set([h.x, h.y, h.z, h.wide, h.tall, h.power, h.seed, 0], n * ROW); n++; } },
    /** @param {number} t @param {readonly number[]} eye @param {boolean} on */
    frame(t, eye, on) { const m = on ? n : 0; for (let i = 0; i < m; i++) { rows[i * ROW] -= eye[0]; rows[i * ROW + 1] -= eye[1]; rows[i * ROW + 2] -= eye[2]; } n = 0; g.instanceCount = m; mesh.visible = m > 0; mesh.position.set(eye[0], eye[1], eye[2]); mesh.updateMatrixWorld(); u.uT.value = t % 600; if (m) { b.clearUpdateRanges(); b.addUpdateRange(0, m * ROW); b.needsUpdate = true; } },
    /** 正在演幾處 */ get live() { return g.instanceCount; },
    dispose() { drop(); g.dispose(); material.dispose(); },
  };
}
