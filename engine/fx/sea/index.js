// 互動海面：爆炸、入水、船沉下去，把一塊海面真的推起來，浪自己往外走、互相穿過、慢慢平息；白沫與水下的氣泡跟著留在水上。
// 顯示卡算：一張圖，每一格記（水面高、升降多快、白沫、乳青色），固定 1/60 秒一步。只給畫面看，模擬不讀它。
import { AddEquation, BufferGeometry, CustomBlending, Float32BufferAttribute, HalfFloatType, LinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, Vector4, WebGLRenderTarget } from 'three';
import { AIR, CLOUD, SKY, WAVES } from '../../world/draw/glsl.js';
import { HITS, PULL, STEP, around, makeSteps } from './steps.js';
/** @typedef {import('./steps.js').Push} Push */
const f = (/** @type {number} */ x) => { const s = String(x); return /[.e]/.test(s) ? s : `${s}.0`; };
/** 用位元看是不是壞值：手機會把 isnan 最佳化掉 */
const GOOD = /* glsl */`
float ok(float x) { return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u ? 0.0 : x; }
vec4 ok4(vec4 v) { return vec4(ok(v.x), ok(v.y), ok(v.z), ok(v.w)); }`;

/**
 * @param {{ scene: any, gl: any, shared: any, noise: any, sim: number, mesh: number, k: import('./steps.js').SeaK, ledger?: import('../../public.d.ts').MemoryLedger }} o `gl`＝底座的 renderer；`shared`＝`world.shared`（浪、天色、霧）；`sim`＝一邊算幾格；`mesh`＝一邊畫幾格
 */
export function makeSea({ scene, gl, shared, noise, sim, mesh, k, ledger }) {
  const steps = makeSteps({ cells: sim, k });
  const target = () => new WebGLRenderTarget(sim, sim, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
  let now = target(), next = target(); const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1), room = new Scene();
  const A = Array.from({ length: HITS }, () => new Vector4()), B = Array.from({ length: HITS }, () => new Vector4()), C = Array.from({ length: HITS }, () => new Vector4());
  const rule = new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tNow: { value: null }, tNoise: noise, uCell: { value: 1 }, uKeep: { value: 1 }, uN: { value: 0 }, uA: { value: A }, uB: { value: B }, uC: { value: C } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: /* glsl */`
precision highp float; uniform sampler2D tNow, tNoise; uniform float uCell, uKeep; uniform int uN; uniform vec4 uA[${HITS}], uB[${HITS}], uC[${HITS}]; ${GOOD}
const int N = ${sim}; ivec2 me; vec4 tap(int x, int y) { return texelFetch(tNow, clamp(me + ivec2(x, y), ivec2(0), ivec2(N - 1)), 0); }
void main() {
  me = ivec2(gl_FragCoord.xy); vec4 s = ok4(tap(0, 0)); s *= uKeep; float h = s.x, pull = 0.0;
  // 往回拉的力
${PULL.map(([a, b, w]) => `  pull += ${f(w)} * (${around(a, b).map(([x, y]) => `tap(${x}, ${y}).x`).join(' + ')} - ${f(around(a, b).length)} * h);`).join('\n')}
  vec4 e = ok4(tap(1, 0)), w = ok4(tap(-1, 0)), n = ok4(tap(0, 1)), d = ok4(tap(0, -1)); pull = ok(pull) * uKeep;
  float v = s.y - ${f(STEP)} * (9.8 / uCell * pull + 0.06 * h); v += 0.0025 * (e.y + w.y + n.y + d.y - 4.0 * s.y) * uKeep; v *= ${f(Math.exp(-STEP * 2 / k.waveSec))};
  vec2 at = (vec2(me) + 0.5 - ${f(sim / 2)}) * uCell; float foam = s.z, milk = s.w;
  for (int i = 0; i < ${HITS}; i++) { if (i >= uN) break; vec2 a = uA[i].xy, ab = uA[i].zw - a; float l = dot(ab, ab), t = l > 0.0 ? clamp(dot(at - a, ab) / l, 0.0, 1.0) : 0.0; vec2 q = at - a - ab * t; float R = uB[i].x, r = length(q) / R; if (r > 3.2) continue;
    // 同一處一直推也不會越疊越高：到了那一下自己的高度就推不動
    // 邊緣不齊：同一圈水，有的地方多一點，才會裂成一瓣一瓣
    float rag = texture2D(tNoise, q / (R * 9.0) + uC[i].x).r - 0.5, fray = texture2D(tNoise, q / (R * 3.1) + uC[i].x * 3.0).r - 0.5; r *= 1.0 + rag * 0.55; float bump = exp(-r * r); v += uB[i].y * (1.0 - r * r) * bump * (1.0 + rag * 0.9) * clamp(2.0 - h * sign(uB[i].y) / uC[i].y, 0.0, 1.0);
    float spot = smoothstep(1.5, 0.3, r + rag * 0.9 + fray * 1.3); foam = max(foam, uB[i].z * spot); milk = max(milk, uB[i].w * smoothstep(1.7, 0.2, r)); }
  h += v * ${f(STEP)};
  // 浪陡到站不住的地方自己翻白
  float steep = length(vec2(e.x - w.x, n.x - d.x)) / (2.0 * uCell); foam = min(1.0, foam + smoothstep(0.34, 0.75, steep) * ${f(STEP * 2.2)});
  foam = (foam + 0.03 * (e.z + w.z + n.z + d.z - 4.0 * s.z)) * ${f(Math.exp(-STEP / k.foamSec))}; milk = (milk + 0.02 * (e.w + w.w + n.w + d.w - 4.0 * s.w)) * ${f(Math.exp(-STEP / k.milkSec))};
  // 走到邊上就吸掉，不彈回來
  vec2 b = min(vec2(me), vec2(N - 1 - me)) / float(N); float rim = smoothstep(0.0, 0.11, min(b.x, b.y)), calm = mix(0.90, 1.0, rim); h *= calm; v *= calm; foam *= mix(0.97, 1.0, rim);
  gl_FragColor = ok4(vec4(clamp(h, -30.0, 30.0), clamp(v, -60.0, 60.0), clamp(foam, 0.0, 1.0), clamp(milk, 0.0, 1.0)));
}` });
  room.add(new Mesh(new PlaneGeometry(2, 2), rule)); room.children[0].frustumCulled = false;

  const P = [], I = []; for (let j = 0; j <= mesh; j++) for (let i = 0; i <= mesh; i++) P.push(i / mesh - 0.5, 0, j / mesh - 0.5); for (let j = 0; j < mesh; j++) for (let i = 0; i < mesh; i++) { const a = j * (mesh + 1) + i, b = a + mesh + 1; if ((i + j) % 2) I.push(a, b, b + 1, a, b + 1, a + 1); else I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(P, 3)); g.setIndex(I);
  const own = { tSea: { value: /** @type {any} */ (null) }, tNoise: noise, uWin: { value: new Vector4(0, 0, 1, 0) }, uShow: { value: 0 } };
  const skin = new ShaderMaterial({ transparent: true, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { ...shared, ...own },
    vertexShader: /* glsl */`
uniform sampler2D tSea; uniform vec4 uWin; varying vec3 vP; varying vec2 vUv; ${WAVES}
void main() { vec2 p = position.xz * uWin.z + uWin.xy - cameraPosition.xz; vUv = position.xz + 0.5; float far = length(p), h = textureLod(tSea, vUv, 0.0).x; vec2 sh = shoal(p);
  float y = uWin.w + max(h, 0.0) * sh.x + 0.10 + far * 0.0004; if (far < 900.0) y += waves(p, 1.0 - smoothstep(vec4(0.55), vec4(1.0), far / (vec4(74.4, 47.3, 31.5, 19.2) * 12.0))).x * sh.x;
  vP = vec3(p.x, y, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(p.x + cameraPosition.x, y, p.y + cameraPosition.z, 1.0); }`,
    fragmentShader: /* glsl */`
uniform sampler2D tSea, tRip, tNoise; uniform vec4 uWin; uniform float uShow; uniform vec2 uSeaO; varying vec3 vP; varying vec2 vUv; ${AIR}${SKY}${CLOUD}${WAVES}
void main() {
  vec4 s = texture2D(tSea, vUv); float px = 1.0 / ${f(sim)}, cell = uWin.z * px; vec2 sh = shoal(vP.xz);
  vec2 g = vec2(texture2D(tSea, vUv + vec2(px, 0.0)).x - texture2D(tSea, vUv - vec2(px, 0.0)).x, texture2D(tSea, vUv + vec2(0.0, px)).x - texture2D(tSea, vUv - vec2(0.0, px)).x) / (2.0 * cell) * sh.x;
  vec2 rim = min(vUv, 1.0 - vUv); float edge = smoothstep(0.02, 0.12, min(rim.x, rim.y)) * uShow * sh.x, bend = length(g);
  vec3 E = vec3(-vP.x, uCam.y - vP.y, -vP.z); float sd = length(E); vec3 V = E / sd; vec2 w = vP.xz + uSeaO; float fp = length(fwidth(vP.xz));
  // 白沫：濃的地方一整片，淡了就裂成一絲一絲再散掉
  vec4 big = texture2D(tRip, vec2(3.0 * w.x - 2.0 * w.y, 2.0 * w.x + 3.0 * w.y) / 2048.0 + uT * vec2(0.0028, 0.0011)); vec2 wp = (big.xy - 0.5) * 0.9;
  float lace = texture2D(tRip, vec2(37.0 * w.x - 11.0 * w.y, 11.0 * w.x + 37.0 * w.y) / 2048.0 + wp * 0.4 + g * 0.05).a, fine = texture2D(tRip, vec2(-90.0 * w.x + 141.0 * w.y, -141.0 * w.x - 90.0 * w.y) / 2048.0 - uT * 0.004).a;
  // 白水是一坨一坨翻的，不是一片平的：兩種大小的疙瘩，凹下去的暗、也先破
  vec2 l1 = texture2D(tNoise, w / 47.0 + uT * vec2(0.006, -0.004)).rg, l2 = texture2D(tNoise, w / 13.0 - uT * vec2(0.013, 0.009)).rg; float lump = l1.x * 0.55 + l2.x * 0.45;
  float net = mix(lace * 0.62 + fine * 0.38, 0.5, smoothstep(0.8, 3.0, fp)), rough = net + (texture2D(tNoise, w / (cell * 11.0)).r - 0.5) * 0.7 + (lump - 0.5) * 0.9, foam = smoothstep(0.86 - s.z * 0.74, 1.12 - s.z * 0.62, rough) * smoothstep(0.0, 0.10, s.z);
  float body = smoothstep(0.012, 0.075, bend) , glow = s.w * 0.6, a = edge * (1.0 - (1.0 - body) * (1.0 - foam) * (1.0 - glow)); if (a < 0.012) discard;
  // 水的樣子和旁邊的海同一條算式，只是換成被推過的斜面
  vec3 sw = waves(vP.xz, clamp(1.7 - fp * vec4(0.0844, 0.1328, 0.1998, 0.3268), 0.0, 1.0)) * sh.x; vec2 r1 = texture2D(tRip, vec2(19.0 * w.x + 9.0 * w.y, -9.0 * w.x + 19.0 * w.y) / 2048.0 + wp * 0.45 + uT * vec2(-0.010, 0.017)).xy * 2.0 - 1.0, r2 = texture2D(tRip, vec2(77.0 * w.x - 45.0 * w.y, 45.0 * w.x + 77.0 * w.y) / 2048.0 + wp + uT * vec2(0.050, -0.031)).xy * 2.0 - 1.0;
  vec3 n = normalize(vec3(-sw.y - g.x * 1.7 + (r1.x * 0.5 + r2.x * 0.4) * uSea.y * (1.0 - foam * 0.6), 1.0, -sw.z - g.y * 1.7 + (r1.y * 0.5 + r2.y * 0.4) * uSea.y * (1.0 - foam * 0.6)) + foam * 1.6 * vec3(l1.y + l2.y - 1.0, 0.0, l1.x - l2.x));
  vec3 sun = uSunC * shade(vP), deep = mix(uDeep * (0.8 + 0.4 * big.a), vec3(0.10, 0.26, 0.27) * (uUp + sun * 0.5), glow * 0.7);
  // 浪薄的地方太陽透過去：背光看是綠的
  deep += vec3(0.03, 0.12, 0.10) * (sun * 0.6 + uUp * 0.4) * clamp(s.x * 0.35, 0.0, 1.0) * body;
  float nv = clamp(dot(n, V), 0.0, 1.0), f1 = 1.0 - nv, f2 = f1 * f1; vec3 r = reflect(-V, n); r.y = abs(r.y) + 0.05; r = normalize(r);
  vec3 c = mix(deep, vec3(0.80, 0.83, 0.85) * clamp(0.30 + 0.62 * net + 1.5 * (lump - 0.42), 0.3, 1.0), foam) * (sun * max(dot(n, uSunL), 0.0) * mix(1.0, 0.8, foam) + uUp * mix(1.0, 1.1, foam));
  c += skyOf(r, 0.0) * vec3(0.80, 0.94, 1.0) * min(0.02 + 0.98 * f2 * f2 * f1, 0.5) * 0.62 * (1.0 - foam);
  vec3 hv = normalize(uSunL + V); float q = max(dot(n, hv), 0.0); c += sun * step(0.0, uSunL.y) * pow(q, 220.0) * 1.6 * (1.0 - foam);
  c = mix(uFogC, c, airOf(uCam.y, vP.y, sd)); gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}` });
  const water = new Mesh(g, skin); water.name = 'fx-sea'; water.frustumCulled = false; water.renderOrder = 2; water.visible = false; scene.add(water);
  const bytes = sim * sim * 8 * 2 + P.length * 4 + I.length * 4, off = ledger?.add('target', bytes, '互動海面'); let drawn = 0, warm = true;
  function pass() { const was = gl.getRenderTarget(); rule.uniforms.tNow.value = now.texture; gl.setRenderTarget(next); gl.render(room, cam); gl.setRenderTarget(was); [now, next] = [next, now]; drawn++; }
  return {
    /** 推一下海面；沒收下回 false，改用貼花 @param {Push} o @param {readonly number[]} eye */ push: (o, eye) => steps.push(o, eye),
    /** 走到現在這一刻；回傳要改用貼花接著演的 @param {number} t */
    frame(t) {
      drawn = 0; if (gl.getContext().isContextLost()) return []; const u = rule.uniforms;
      if (warm) { warm = false; u.uN.value = 0; u.uKeep.value = 0; pass(); pass(); drawn = 0; own.tSea.value = now.texture; g.setDrawRange(0, 0); water.visible = true; steps.advance(t); return []; }
      if (g.drawRange.count === 0) g.setDrawRange(0, Infinity);
      const go = steps.advance(t), w = steps.win; own.uShow.value = steps.show(t); water.visible = !!w && own.uShow.value > 0; const left = steps.handed(); if (!w) return left;
      u.uCell.value = w.cell; if (go.wipe) { u.uN.value = 0; u.uKeep.value = 0; pass(); }
      u.uKeep.value = go.fade;
      for (const hits of go.steps) { hits.forEach((h, i) => { A[i].set(h.x - w.x, h.z - w.z, h.x2 - w.x, h.z2 - w.z); B[i].set(h.R, h.dv, h.foam, h.milk); C[i].set(h.seed % 1, h.top, 0, 0); }); u.uN.value = hits.length; pass(); u.uKeep.value = 1; }
      own.tSea.value = now.texture; own.uWin.value.set(w.x, w.z, w.size, w.floor); return left;
    },
    /** 圖形開場就上傳，不等第一次用到 */ water,
    get draws() { return drawn + +water.visible; }, get tris() { return water.visible ? mesh * mesh * 2 : 0; }, get win() { return steps.win; }, bytes,
    /** 讀回現在整張（測試用）：每格四個數 */ read() { const a = new Uint16Array(sim * sim * 4); gl.readRenderTargetPixels(now, 0, 0, sim, sim, a); return a; },
    clear() { steps.clear(); water.visible = false; }, dispose() { off?.(); scene.remove(water); g.dispose(); skin.dispose(); rule.dispose(); room.children[0].geometry.dispose(); now.dispose(); next.dispose(); },
  };
}
/** @typedef {ReturnType<typeof makeSea>} Sea */
