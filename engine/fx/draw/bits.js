// 粒子批：全部半透明的片合成一次繪製。每片的資料放在一張資料貼圖裡，出生時送一次；之後每格只送一串編號（先畫誰），位置大小由顯示卡照公式算。
import { DataArrayTexture, DataTexture, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, RGBAFormat, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { fogGlsl } from '../../base/draw/fog.js';
import { HIGH, WIDE, bake } from './bake.js';
import { F, LINE } from './pool.js';
import { FRAMES, KNOTS, ROLLS } from './sheets.js';
import { BLEND, TOOLS } from './shade/base.js';
import { FLAME, GLOW, PUFF, PUFF_TOOLS, SPARK } from './shade/hot.js';
import { ROLL, ROLL_TOOLS } from './shade/roll.js';
import { BEAM, CHIP, MIST, SHELL, WATER } from './shade/wet.js';
/** 一片幾個三角形；最多幾盞火光照得到煙 */
export const TRIS = 2, LAMPS = 4;
const COLS = LINE * F / 4;

/** 明暗圖全部的場次共用一份，只算一次 @type {{ a: Uint8Array, b: Uint8Array } | null} */ let baked = null;
/** @param {Uint8Array} data */
function picture(data) { const t = new DataTexture(data, WIDE, HIGH, RGBAFormat); t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

/** 一片現在在哪裡、多大、多濃。和 pool.js 的 where() 同一條公式 */
const BORN = /* glsl */`
uniform highp sampler2D tBits; uniform float uT; uniform vec3 uEye; attribute float aId;
vec4 bit(int i) { int id = int(aId + 0.5); return texelFetch(tBits, ivec2(id % ${LINE} * ${F / 4} + i, id / ${LINE}), 0); }`;
const VERTEX = /* glsl */`
uniform vec3 uSunD; uniform vec2 uKnot[${ROLLS.length * KNOTS}]; uniform vec4 uRoll[${ROLLS.length}]; uniform vec4 uLampAt[${LAMPS}]; uniform vec3 uLampC[${LAMPS}];
varying vec2 vQ; varying vec4 vRgb, vKind; varying vec3 vRay, vSun, vUp, vGlow, vGlowDir; varying vec4 vSoft; varying float vLong; ${BORN}
void main() {
  vec4 a = bit(0), b = bit(1), w = bit(2), m = bit(3), n = bit(4), o = bit(5), h = bit(6), e = bit(7);
  float age = max(0.0, uT - a.x), u = clamp(age / a.y, 0.0, 1.0), k = w.w, slow = step(1e-3, k), s = mix(age, (1.0 - exp(-k * age)) / max(k, 1e-3), slow), drop = mix(age * age * 0.5, (age - s) / max(k, 1e-3), slow), dv = mix(1.0, exp(-k * age), slow), kind = n.y;
  vec3 v0 = b.yzw, wind = w.xyz, at = vec3(a.zw, b.x) - uEye + wind * age + (v0 - wind) * s; float up = m.y * exp(-m.z * age); at.y += m.y - up - m.x * drop;
  float turn = h.z + h.w * age, size = mix(m.w, n.x, 1.0 - (1.0 - u) * (1.0 - u)); if (e.w > 0.5 && e.w < 1.5 && at.y + uEye.y < e.z) { at.y = e.z - uEye.y; turn = h.z; }
  if (kind > 8.5) { // 貼圖序列：多大、多高照離線算的那一條走
    int r = int(kind - 8.5); float f = pow(u, uRoll[r].x) * ${(KNOTS - 1).toFixed(1)}; int j = min(int(f), ${KNOTS - 2}); vec2 p = mix(uKnot[r * ${KNOTS} + j], uKnot[r * ${KNOTS} + j + 1], f - float(j)); at.y += m.w * p.y; size = m.w * p.x;
  }
  float cover = o.y * (o.z > 0.0 ? min(1.0, u / o.z) : 1.0) * pow(1.0 - u, o.w); vec3 go = e.y > 0.0 ? (wind + (v0 - wind) * dv + vec3(0.0, m.z * up - m.x * s, 0.0)) * e.y : vec3(0.0);
  vRgb = vec4(n.zw, o.x, cover); vKind = vec4(kind, e.x, h.x * exp(-age / max(h.y, 1e-3)), u);

  vec4 mv = modelViewMatrix * vec4(at, 1.0); float l = length(go); vec2 q = position.xy * (kind > 8.5 ? 1.3 : 1.0); vLong = 1.0; vec3 X = vec3(1.0, 0.0, 0.0), Y = vec3(0.0, 1.0, 0.0); mat3 eye3 = mat3(viewMatrix);
  if (l > 1e-4) { // 沿著飛的方向拉長：永遠面向鏡頭
    vec3 d = eye3 * (go / l), side = cross(d, normalize(mv.xyz)); float sl = length(side); Y = sl > 0.05 ? d : normalize(vec3(d.xy + vec2(0.0, 1e-3), 0.0)); X = sl > 0.05 ? side / sl : vec3(Y.y, -Y.x, 0.0);
    float far = kind > 1.5 && kind < 2.5 ? max(size, -mv.z * 0.0011) : size; vLong = (l + far) / far; size = far; mv.xyz += X * q.x * size + Y * q.y * (l + size);
  } else {
    float cs = cos(turn), sn = sin(turn); vec2 r = mat2(cs, sn, -sn, cs) * q;
    if (kind > 2.5 && kind < 3.5) { float f = cos(turn * 1.7 + e.x * 9.0); r = mat2(cs, sn, -sn, cs) * (q * vec2(1.0, 0.25 + 0.75 * abs(f))); size = max(size, -mv.z * 0.0009); }
    mv.xy += r * size; X = vec3(cs, sn, 0.0); Y = vec3(-sn, cs, 0.0);
  }
  vec3 Z = cross(X, Y); if (kind > 8.5 && fract(e.x * 13.7) > 0.5) { q.x = -q.x; X = -X; } // 一半的左右相反，看不出是同一段
  vec3 sun = eye3 * uSunD, top = eye3 * vec3(0.0, 1.0, 0.0); vSun = vec3(dot(sun, X), dot(sun, Y), dot(sun, Z)); vUp = vec3(dot(top, X), dot(top, Y), dot(top, Z));
  // 旁邊的火照過來：合成一個方向、一個亮度
  vGlow = vec3(0.0); vec3 from = vec3(0.0); if (kind < 0.5 || kind > 4.5) for (int i = 0; i < ${LAMPS}; i++) { vec3 d = uLampAt[i].xyz - at; float near = max(dot(d, d), uLampAt[i].w); vec3 c = uLampC[i] / near; vGlow += c; from += eye3 * d / sqrt(near) * (c.r + c.g); }
  vGlowDir = vec3(dot(from, X), dot(from, Y), dot(from, Z));
  vQ = q; vRay = mv.xyz * eye3; bool cloud = kind < 0.5 || kind > 4.5;
  // 太靠近鏡頭的淡掉；貼著海面地面的逐點淡掉（在這裡算會沿對角線切出一條線，所以只傳高度）
  vSoft = vec4(cloud ? smoothstep(size * 0.35, size * 1.15, length(mv.xyz)) : 1.0, e.w > 1.5 ? e.z - uEye.y : -1e6, max(size * 0.75, 0.05), 0.0);
  // 光暈是照進眼睛的光，不該被海面切掉一半：畫面上的位置不變，深度往鏡頭拉近三個半徑
  if (kind > 0.5 && kind < 1.5) mv.xyz *= 1.0 - min(0.95, 3.0 * size / max(length(mv.xyz), 1e-3));
  gl_Position = projectionMatrix * mv;
}`;
const FRAGMENT = /* glsl */`
uniform vec3 uSunC, uUp, uDn; uniform sampler2D tNoise, tPuffA, tPuffB; uniform highp sampler2DArray tFire, tLight, tMove; uniform vec4 uRoll[${ROLLS.length}]; varying vec2 vQ; varying vec4 vRgb, vKind; varying vec3 vRay, vSun, vUp, vGlow, vGlowDir; varying vec4 vSoft; varying float vLong;
${fogGlsl}${TOOLS}${PUFF_TOOLS}${ROLL_TOOLS}
void main() {
  float k = vKind.x, seed = vKind.y, heat = vKind.z, u = vKind.w, r = length(vQ), soft = vSoft.x * smoothstep(0.0, vSoft.z, vRay.y - vSoft.y), cover = vRgb.a * vSoft.x, add = 0.0; vec3 c;
  if (k < 0.5) {${PUFF}
  } else if (k < 1.5) {${GLOW}
  } else if (k < 2.5) {${SPARK}
  } else if (k < 3.5) {${CHIP}
  } else if (k < 4.5) {${SHELL}
  } else if (k < 5.5) {${WATER}
  } else if (k < 6.5) {${BEAM}
  } else if (k < 7.5) {${FLAME}
  } else if (k < 8.5) {${MIST}
  } else {${ROLL}
  }
  float mist = fogAmount(vRay); if (add > 0.5) cover *= 1.0 - mist; else c = mix(c, uFogColor, mist);
  vec3 lit = add > 0.95 ? show(c * cover) : show(c) * cover; gl_FragColor = vec4(lit, cover * (1.0 - add));
}`;

/**
 * @param {{ pool: import('./pool.js').Pool, light: any, fog: any, tNoise: any, sheets?: import('./sheets.js').Sheets | null }} o
 */
export function makeBits({ pool, light, fog, tNoise, sheets }) {
  baked ??= bake(); const g = new InstancedBufferGeometry(), id = new InstancedBufferAttribute(pool.order, 1), store = new DataTexture(pool.data, COLS, pool.lines, RGBAFormat, FloatType), piece = new DataTexture(pool.data, COLS, 1, RGBAFormat, FloatType), a = picture(baked.a), b = picture(baked.b), corner = new Vector2();
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); id.setUsage(DynamicDrawUsage); g.setAttribute('aId', id); g.instanceCount = 0;
  store.minFilter = store.magFilter = NearestFilter; store.generateMipmaps = false; store.needsUpdate = true;
  const lamps = { uLampAt: { value: Array.from({ length: LAMPS }, () => new Vector4(0, 0, 0, 1)) }, uLampC: { value: Array.from({ length: LAMPS }, () => new Vector3()) } }, own = { uT: { value: 0 }, uEye: { value: new Float32Array(3) }, tBits: { value: store }, tPuffA: { value: a }, tPuffB: { value: b } };
  // 沒有貼圖序列時放一格空的，著色器才編得過；火球那邊看 `ready`，不會用到
  const none = sheets ? null : new DataArrayTexture(new Uint8Array(4), 1, 1, 1); if (none) none.needsUpdate = true;
  const rolls = { tFire: { value: sheets?.fire ?? none }, tLight: { value: sheets?.light ?? none }, tMove: { value: sheets?.move ?? none }, uKnot: { value: sheets?.knots ?? new Float32Array(ROLLS.length * KNOTS * 2) }, uRoll: { value: sheets?.looks ?? new Float32Array(ROLLS.length * 4).fill(1) } };
  const material = new ShaderMaterial({ ...BLEND, side: DoubleSide, uniforms: { ...light, ...fog.uniforms, ...lamps, ...own, ...rolls, tNoise }, vertexShader: VERTEX, fragmentShader: FRAGMENT }), mesh = new Mesh(g, material);
  let sent = 0, whole = true;
  // 新出生的那幾列才送；第一次（或顯示卡重開以後）由貼圖自己整張送
  mesh.onBeforeRender = (/** @type {any} */ renderer) => {
    if (whole) { whole = false; pool.takeFresh(); store.needsUpdate = true; sent = pool.lines; return; }
    if (!renderer.properties.get(store).__webglTexture) { store.needsUpdate = true; pool.takeFresh(); return; }
    // 先切到第 0 格：three 發現那張貼圖本來就綁在第 0 格時不會自己切過去，會送進別張貼圖
    renderer.state.activeTexture(renderer.getContext().TEXTURE0);
    for (const [from, n] of pool.takeFresh()) { piece.image = /** @type {any} */ ({ data: pool.data.subarray(from * COLS * 4, (from + n) * COLS * 4), width: COLS, height: n }); renderer.copyTextureToTexture(corner.set(0, from), piece, store); sent += n; }
  };
  return {
    mesh, bytes: pool.bytes + pool.data.byteLength + WIDE * HIGH * 4 * 2 * 4 / 3,
    /** @param {number} n 幾片 @param {number} t 現在第幾秒 @param {readonly number[]} eye @param {readonly { p: readonly number[], color: readonly number[], power: number, sizeM?: number }[]} glow 最亮的幾處火 */
    frame(n, t, eye, glow) {
      g.instanceCount = n; mesh.visible = n > 0; mesh.position.set(eye[0], eye[1], eye[2]); mesh.updateMatrixWorld(); if (!n) return; id.clearUpdateRanges(); id.addUpdateRange(0, n); id.needsUpdate = true; own.uT.value = t; own.uEye.value.set(eye);
      for (let i = 0; i < LAMPS; i++) { const l = glow[i], p = l ? l.power / Math.PI : 0; if (l) lamps.uLampAt.value[i].set(l.p[0] - eye[0], l.p[1] - eye[1], l.p[2] - eye[2], Math.max(1, (l.sizeM ?? 1) ** 2)); lamps.uLampC.value[i].set(l ? l.color[0] * p : 0, l ? l.color[1] * p : 0, l ? l.color[2] * p : 0); }
    },
    /** 到現在一共送過幾列資料 */ get sent() { return sent; },
    dispose() { for (const x of [g, material, store, piece, a, b, none]) x?.dispose(); },
  };
}
