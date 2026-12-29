// 看地面用的小畫面：真的場景或假島，接上上限檔的圈界、彈坑與建物三態。先開 view.js 那一頁再載這個檔，`show` 就換成這一支。燈與色調曲線是替身。
import * as THREE from 'three';
import { makeWorld } from '../index.js';
import { makeWorldView } from '../draw/index.js';
import { battle, island } from './island.js';

const R = Math.PI / 180, W = /** @type {any} */ (window), limits = await (await fetch('/engine/core/limits.json')).json();
/** 真的場景檔，從網址拿 @param {string} dir */
const real = async dir => { const get = (/** @type {string} */ f) => fetch(`${dir}/${f}`); return { info: await (await get('terrain.json')).json(), height: await (await get('height.bin')).arrayBuffer(), png: await (await get('ground.png')).arrayBuffer(), anchors: await (await get('anchors.json')).json() }; };
/** 假島；`lift`＝整塊抬高幾公尺，四面都是地，拿來找破洞 */
const fake = (lift = 0) => { const f = island(); for (const b of [...f.info.height, f.info.outer.height]) b.baseM = lift; return f; };
const rgb = (/** @type {THREE.Color} */ c, /** @type {readonly number[]} */ v) => c.setRGB(v[0], v[1], v[2]);
/** `x`：battle() 的那幾格，加 from（真場景的資料夾）、lift、tier、at（東、高、南）、up 離地多高（蓋過 at 的高）、hdg、pitch、fov、t */
W.show = async (/** @type {any} */ x) => {
  W.end?.(); const [w, h] = x.size ?? [844, 390], r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(x.dpr ?? 1); r.setSize(w, h); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; document.body.replaceChildren(r.domElement);
  const bad = /** @type {string[]} */ ([]); r.debug.onShaderError = (gl, p, vs, fs) => { for (const s of [vs, fs]) { const l = gl.getShaderInfoLog(s); if (l) { const n = Number(/ERROR: 0:(\d+)/.exec(l)?.[1] ?? 1); bad.push(l.slice(0, 600) + '\n' + (gl.getShaderSource(s) ?? '').split('\n').slice(Math.max(0, n - 2), n + 1).join('\n').slice(0, 1500)); } } bad.push(gl.getProgramInfoLog(p) ?? ''); };
  const b = battle(x), t0 = performance.now(), kit = makeWorld({ terrain: x.from ? await real(x.from) : fake(x.lift) }), world = kit.create({ ...b, step: () => Math.round((x.t ?? 0) * 60) }), view = makeWorldView({ kit, setup: b.setup, rings: limits.view.sceneRings, tier: x.tier }), made = performance.now() - t0;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(x.fov ?? 50, w / h, 1, 60000); cam.rotation.order = 'YXZ'; cam.position.set(x.at[0], x.at[1], x.at[2]); if (x.up !== undefined) cam.position.y = Math.max(b.setup.world.tideM ?? 0, world.height(x.at[0], x.at[2])) + x.up; cam.rotation.set((x.pitch ?? 0) * R, -(x.hdg ?? 0) * R, 0); cam.updateMatrixWorld(); scene.add(view.object);
  const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -160, right: 160, top: 160, bottom: -160, near: 1, far: 3000 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .3; scene.add(sun, sun.target, hemi);
  /** 只往前走一格，不畫 */
  const idle = (/** @type {number} */ t) => view.frame(t, cam, { env: b.env, areas: b.live.areas, world: b.live, worldRev: b.live.rev });
  const draw = (/** @type {number} */ t) => { idle(t); const L = view.light, p = cam.position; rgb(sun.color, L.sunColor); sun.intensity = L.sunPower * Math.PI; sun.target.position.set(p.x, 0, p.z); sun.position.set(p.x + L.sunDir[0] * 1200, L.sunDir[1] * 1200, p.z + L.sunDir[2] * 1200); rgb(hemi.color, L.skyUp).multiplyScalar(Math.PI); rgb(hemi.groundColor, L.skyDown).multiplyScalar(Math.PI); r.render(scene, cam); };
  draw(x.t ?? 0); const gl = r.getContext(), px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  Object.assign(W, { kit, view, world, b, cam, scene, r, draw, idle, end() { view.dispose(); r.dispose(); r.forceContextLoss(); } });
  return { bad, err: gl.getError(), calls: r.info.render.calls, tris: r.info.render.triangles, bytes: view.bytes(), made: Math.round(made), ground: view.ground?.stat, things: view.things?.stat };
};
/** 只留地面，天和海換成洋紅：數破掉幾個像素。`path`＝一格一格飛過去的位置 */
W.holes = async (/** @type {any[]} */ path) => {
  const { view, scene, r, cam } = W, gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4), was = scene.background; for (const o of view.object.children) o.visible = o === view.ground.object; for (const m of view.ground.object.children) if (m.renderOrder === -38) m.layers.disableAll(); scene.background = new THREE.Color(1, 0, 1); let worst = 0, empty = 0; const looks = new Set();
  const count = () => { gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0; for (let k = 0; k < px.length; k += 4) if (px[k] > 200 && px[k + 1] < 60 && px[k + 2] > 200) n++; return n; };
  view.ground.object.visible = false; W.draw(0); empty = count() / (w * h); view.ground.object.visible = true; // 先確認這個數法數得到
  for (const [i, p] of path.entries()) { cam.position.set(p[0], p[1], p[2]); cam.rotation.set(p[4] * R, -p[3] * R, 0); cam.updateMatrixWorld(); W.draw(i / 60); worst = Math.max(worst, count()); looks.add(view.ground.stat.look); }
  scene.background = was; return { worst, empty, looks: [...looks], stat: view.ground.stat };
};
/** 畫出來的地面高和模擬問的差多少：把每個像素的位置畫進浮點畫布讀回來。`within`＝只看離鏡頭多近的；水面下的不看，那裡有露在外面的裙邊 */
W.heights = async (/** @type {number} */ within) => {
  const { view, scene, r, cam, world } = W, w = 256, h = 128, out = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }), kids = view.ground.object.children, mats = kids.map((/** @type {any} */ m) => m.material), see = view.object.children.map((/** @type {any} */ o) => o.visible);
  view.object.children.forEach((/** @type {any} */ o) => { o.visible = o === view.ground.object; }); const spot = mats[0].clone(); spot.uniforms = mats[0].uniforms; spot.fragmentShader = 'varying vec3 vP;uniform vec3 uCam;void main(){gl_FragColor=vec4(vP.x+uCam.x,vP.y,vP.z+uCam.z,1.);}'; kids.forEach((/** @type {any} */ m, /** @type {number} */ i) => { if (i < 4) m.material = spot; else m.layers.disableAll(); });
  r.setRenderTarget(out); r.setClearColor(0, 0); r.clear(); r.render(scene, cam); const got = new Float32Array(w * h * 4); r.readRenderTargetPixels(out, 0, 0, w, h, got); r.setRenderTarget(null); kids.forEach((/** @type {any} */ m, /** @type {number} */ i) => { m.material = mats[i]; m.layers.enable(0); }); view.object.children.forEach((/** @type {any} */ o, /** @type {number} */ i) => { o.visible = see[i]; }); out.dispose(); spot.dispose();
  const off = /** @type {number[]} */ ([]); let dug = 0; for (let i = 0; i < got.length; i += 4) { if (got[i + 3] < .5 || W.kit.ground.bare(got[i], got[i + 2]) < .3 || Math.hypot(got[i] - cam.position.x, got[i + 2] - cam.position.z) > within) continue; const y = world.height(got[i], got[i + 2]); off.push(Math.abs(y - got[i + 1])); if (y < W.kit.ground.bare(got[i], got[i + 2]) - .5) dug++; } off.sort((a, b) => a - b); return { n: off.length, dug, mid: off[off.length >> 1], p99: off[Math.floor(off.length * .99)], worst: off[off.length - 1] };
};
