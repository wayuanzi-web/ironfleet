// 測試用的小畫面：底座還沒接上，先用這一頁看。色調曲線、燈、方塊船都是替身，不是正式的。
import * as THREE from 'three';
import { makeWorld } from '../index.js';
import { makeWorldView } from '../draw/index.js';
import { battle, island } from './island.js';

const limits = await (await fetch('/engine/core/limits.json')).json();
const R = Math.PI / 180, W = /** @type {any} */ (window);
/** 真的場景檔，從網址拿 @param {string} dir */
const real = async dir => { const get = async (/** @type {string} */ f) => (await fetch(`${dir}/${f}`)), info = await (await get('terrain.json')).json(); return { info, height: await (await get('height.bin')).arrayBuffer(), png: await (await get('ground.png')).arrayBuffer(), anchors: await (await get('anchors.json')).json() }; };
/** 開一個鏡頭看一種天氣。`from`＝真的場景的資料夾；`up`＝離地多高（蓋過 at 的高）。`x`：battle() 的那幾格，加 at（東、高、南）、hdg 度、pitch 度、fov、t、land、ships */
W.show = async (/** @type {any} */ x) => {
  W.end?.(); const [w, h] = x.size ?? [844, 390], r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(x.dpr ?? 1); r.setSize(w, h); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = x.exposure ?? 1; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; document.body.replaceChildren(r.domElement);
  const bad = /** @type {string[]} */ ([]); r.debug.onShaderError = (gl, p, vs, fs) => { for (const s of [vs, fs]) { const l = gl.getShaderInfoLog(s); if (l) { const n = Number(/ERROR: 0:(\d+)/.exec(l)?.[1] ?? 1), src = (gl.getShaderSource(s) ?? '').split('\n'); bad.push(l.slice(0, 600) + '\n' + src.slice(Math.max(0, n - 2), n + 1).join('\n').slice(0, 1500)); } } bad.push(gl.getProgramInfoLog(p) ?? ''); };
  const b = battle(x), t0 = performance.now(), kit = makeWorld({ terrain: x.from ? await real(x.from) : x.land ? island() : null }), world = kit.create({ ...b, step: () => Math.round((x.t ?? 0) * 60) }), view = makeWorldView({ kit, setup: b.setup, rings: limits.view.sceneRings, tier: x.tier }), made = performance.now() - t0;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(x.fov ?? 50, w / h, 1, 60000); cam.rotation.order = 'YXZ'; cam.position.set(...(/** @type {[number, number, number]} */ (x.at ?? [0, 12, 0]))); cam.rotation.set((x.pitch ?? 0) * R, -(x.hdg ?? 0) * R, 0); if (x.up !== undefined) cam.position.y = Math.max(b.setup.world.tideM ?? 0, world.height(cam.position.x, cam.position.z)) + x.up; cam.updateMatrixWorld(); scene.add(view.object);
  const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -160, right: 160, top: 160, bottom: -160, near: 1, far: 3000 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .3; scene.add(sun, sun.target, hemi);
  const paint = new THREE.MeshStandardMaterial({ color: 0x6f7780, roughness: .7 }); const fogged = (/** @type {any} */ sh) => { Object.assign(sh.uniforms, view.shared); sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;'); sh.fragmentShader = 'varying vec3 vW;uniform vec3 uCam,uFogC;uniform vec2 uFogB,uFogH;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>', '{float d=length(vW-uCam);vec2 a=exp(-max(uCam.y,0.)/uFogH),s=(max(vW.y,0.)-max(uCam.y,0.))/uFogH;s+=step(abs(s),vec2(.01))*.02;gl_FragColor.rgb=mix(uFogC,gl_FragColor.rgb,exp(-d*dot(uFogB,a*(1.-exp(-s))/s)));}\n#include <tonemapping_fragment>'); }; paint.onBeforeCompile = fogged;
  for (const [e, y, s, hdg, k] of x.ships ?? []) { const g = new THREE.Group(); for (const [a, c, d, p, q, u] of [[24, 9, 190, 0, 2.5, 0], [14, 9, 60, 0, 11, 6], [9, 16, 18, 0, 20, -4], [8, 5, 14, 0, 9.5, -46], [8, 5, 14, 0, 9.5, 58]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(a, c, d), paint); m.position.set(p, q, u); m.castShadow = m.receiveShadow = true; g.add(m); } g.position.set(e, y, s); g.rotation.y = -hdg * R; g.scale.setScalar(k ?? 1); scene.add(g); }
  const draw = (/** @type {number} */ t) => { view.frame(t, cam, { env: b.env, areas: b.live.areas, world: b.live, worldRev: b.live.rev }); const L = view.light; sun.color.setRGB(...(/** @type {[number, number, number]} */ (L.sunColor))); sun.intensity = L.sunPower * Math.PI; const f = x.ships?.[0] ?? [cam.position.x, 0, cam.position.z]; sun.target.position.set(f[0], 0, f[2]); sun.position.set(f[0] + L.sunDir[0] * 1200, L.sunDir[1] * 1200, f[2] + L.sunDir[2] * 1200); hemi.color.setRGB(...(/** @type {[number, number, number]} */ (L.skyUp))).multiplyScalar(Math.PI); hemi.groundColor.setRGB(...(/** @type {[number, number, number]} */ (L.skyDown))).multiplyScalar(Math.PI); r.render(scene, cam); };
  draw(x.t ?? 0); const gl = r.getContext(), px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  Object.assign(W, { view, world, b, cam, scene, r, draw, end() { view.dispose(); r.dispose(); r.forceContextLoss(); } });
  return { bad, err: gl.getError(), calls: r.info.render.calls, tris: r.info.render.triangles, bytes: view.bytes(), made: Math.round(made), ground: view.ground?.stat, things: view.things?.stat };
};
/** 著色器算的浪高和查詢差多少：同一批點，畫進浮點畫布再讀回來 */
W.compare = async (/** @type {string} */ WAVES) => {
  const { view, world, r, cam, b } = W, n = 64, pts = new Float32Array(n * n * 4); let k = 9; const roll = () => (k = k * 48271 % 2147483647) / 2147483647 * 2 - 1;
  for (let i = 0; i < n * n; i++) { pts[i * 4] = roll() * 1500; pts[i * 4 + 1] = roll() * 1500; }
  const tex = new THREE.DataTexture(pts, n, n, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; const out = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType, depthBuffer: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { ...view.shared, tP: { value: tex } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D tP;${WAVES}void main(){vec2 p=texelFetch(tP,ivec2(gl_FragCoord.xy),0).xy;gl_FragColor=vec4(waves(p,vec4(1.)).x*shoal(p).x,0.,0.,1.);}` })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m);
  view.object.children[0].onBeforeRender(r, s, cam); r.setRenderTarget(out); r.render(s, cam); const got = new Float32Array(n * n * 4); r.readRenderTargetPixels(out, 0, 0, n, n, got); r.setRenderTarget(null);
  let worst = 0, used = 0, high = 0; for (let i = 0; i < n * n; i++) { const e = cam.position.x + pts[i * 4], z = cam.position.z + pts[i * 4 + 1]; if (world.depth(e, z) <= 0) continue; const want = world.wave(e, z); used++; high = Math.max(high, Math.abs(want)); worst = Math.max(worst, Math.abs(want - got[i * 4])); } return { worst, used, high, sea: b.env.sea };
};
W.ready = true;
