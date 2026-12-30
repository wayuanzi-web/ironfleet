// 整格畫面：外面的世界 → 清掉深度 → 自己的座艙 → 小窗。誰用哪一層、換層的溶接、影子、燈、上傳的預算都在這裡。
import { ACESFilmicToneMapping, Color, DirectionalLight, Frustum, HalfFloatType, HemisphereLight, Matrix4, Mesh, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Quaternion, Scene, ShaderMaterial, Sphere, Vector3, WebGLRenderTarget, WebGLRenderer, OrthographicCamera } from 'three';
import { screenBytes, targetBytes } from '../ledger.js';
import { makeFog } from './fog.js';
import { NOCUT, makeHerd } from './herd.js';
import { FAR, tallFov } from './camera.js';
import { choose, cutsOf, pixels, rankClose, rankSegs } from './pick.js';
import { withCuts } from './cuts.js';
/** @typedef {import('./gltf.js').Level} Level */
/** @typedef {import('./models.js').Model} Model */
/** @typedef {import('./pose.js').Pose} Pose */
/** 畫質表的一列，加上近景名額。1-6i 照順序改這幾格；`null`＝不限
 * @typedef {{ closeModels: number | null, closeSegs: number | null, tex: 'half' | 'full', res: number, shadow: 'none' | 'own+nearest' | 'full', lights: number, pipHz: number, coarser: number, finest?: number }} Quality */
/** 海、天、地面交過來的東西（`world/`）。`now`＝這一刻的環境、遮蔽區、會變的世界；`near`＝現在是不是貼著地面看；`shed`＝記憶體不夠，放掉離開的近處 @typedef {{ object: any, light: { sunDir: any, sunColor: any, sunPower: number, skyUp: any, skyDown: any, fog: import('./fog.js').Fog, night: number }, frame(t: number, camera: any, now?: any): void, bytes(): number, shed?(need: number): number, near?(): boolean, restore(): void | Promise<void>, dispose(): void }} WorldView */
/** 別人要求一台怎麼畫：藏起來、改畫殘骸 @typedef {{ hide?: boolean, wreck?: boolean }} Wear */
/** 圖層：0 世界與效果、1 自己的座艙、2 小窗的模型、3 主畫面的模型、30 預熱 */
const OWN = 1, PIP = 2, HERD = 3, WARM = 30;
/** 換層溶接幾秒；多大以內的機身才需要另外畫一次座艙 */
const FADE = 0.2, SMALL = 30;
/** 散開的塊晚幾倍才換粗的：遠距層的塊沒有螺旋槳與輪子，太早換會看到它們不見 */
const CUT_FINE = 8;
const A = new Vector3(), B = new Vector3(), M = new Matrix4(), BALL = new Sphere();
const vec = (/** @type {any} */ v, /** @type {Vector3} */ out) => (Array.isArray(v) ? out.fromArray(v) : v.isColor ? out.set(v.r, v.g, v.b) : out.copy(v));

/**
 * @param {{ canvas: HTMLCanvasElement, ledger: import('../../public.d.ts').MemoryLedger, quality: Quality, uploadMs: number, shadowSize?: number, marked?: boolean }} o `marked`＝每一台多帶位置與受損（`look/` 要）
 */
export function makeView({ canvas, ledger, quality, uploadMs, shadowSize = 2048, marked = false }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  const samples = renderer.getContext().getContextAttributes()?.antialias ? 4 : 1;
  renderer.autoClear = false; renderer.info.autoReset = false; renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new Scene(), fog = makeFog(), q = quality;
  const cam = new PerspectiveCamera(50, 1, 1, FAR); cam.layers.enable(HERD);
  const inCam = new PerspectiveCamera(50, 1, 0.05, 60); inCam.layers.set(OWN);
  const pipCam = new PerspectiveCamera(50, 1, 1, FAR); pipCam.layers.enable(PIP);
  const warmCam = new PerspectiveCamera(50, 1, 1, 2); warmCam.layers.set(WARM);

  // 燈：太陽、天光，加固定幾盞給爆炸與夜間用。數量從頭到尾不變，不然每變一次全部的著色器都要重編
  const sun = new DirectionalLight(0xffffff, 3), sky = new HemisphereLight(0xffffff, 0x445566, 1), sunDir = new Vector3(0.4, 0.8, 0.3).normalize();
  const lamps = Array.from({ length: q.lights }, () => { const l = new PointLight(0xffffff, 0, 1, 2); l.layers.enableAll(); scene.add(l); return l; });
  for (const l of [sun, sky]) { l.layers.enableAll(); scene.add(l); }
  scene.add(sun.target); sun.castShadow = q.shadow !== 'none'; sun.shadow.mapSize.set(shadowSize, shadowSize); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  sun.shadow.camera.layers.enableAll();
  const unbookShadow = sun.castShadow ? ledger.add('target', targetBytes(shadowSize, shadowSize, 4), '影子') : () => {};

  // 材質：霧接上去；會溶接的那一份用到才做
  /** @type {WeakMap<any, any>} */ const soft = new WeakMap(), dressed = new WeakMap();
  const twin = (/** @type {any} */ m) => { let t = soft.get(m); if (!t) { t = m.clone(); const d = dressed.get(m); if (d) Object.assign(t, d); fog.patch(t, true); soft.set(m, t); m.addEventListener('dispose', () => t.dispose()); } return t; };
  const main = makeHerd({ layer: HERD, twin, marked }), own = makeHerd({ layer: OWN, twin, marked }), small = makeHerd({ layer: PIP, twin, marked }), dark = makeHerd({ layer: HERD, twin, shadowOnly: true });
  for (const h of [main, own, small, dark]) scene.add(h.root);
  const unbookInst = { n: 0, off: () => {} };

  // 交給顯示卡的工作排隊做，每格最多幾毫秒；沒有在畫的時候（載入頁）自己走，一次可以久一點
  /** @type {{ run: () => void, ok: (v?: any) => void, no: (e: unknown) => void }[]} */
  let jobs = [];
  let lastPaint = -1e9, ticking = false, lost = false, worst = 0;
  function pump(/** @type {number} */ ms) {
    const t0 = performance.now();
    while (jobs.length && !lost) {
      const j = /** @type {any} */ (jobs.shift()), t = performance.now();
      try { j.run(); j.ok(); } catch (e) { j.no(e); }
      worst = Math.max(worst, performance.now() - t);
      if (performance.now() - t0 >= ms) break;
    }
  }
  function alone() { if (ticking) return; ticking = true; setTimeout(function step() { if (performance.now() - lastPaint > 100) pump(16); if (jobs.length) setTimeout(step, lost ? 100 : 4); else ticking = false; }, 0); }
  /** @param {() => void} run @returns {Promise<void>} */
  const work = run => new Promise((ok, no) => { jobs.push({ run, ok, no }); alone(); });

  /** 編著色器，不擋畫面：交出去以後等它自己好 @param {any[]} meshes @param {AbortSignal} [signal] */
  async function compile(meshes, signal) {
    if (!meshes.length) return;
    await work(() => { renderer.compile(/** @type {any} */ ({ traverse: (/** @type {any} */ f) => meshes.forEach(f), traverseVisible: () => {} }), cam, scene); });
    const props = /** @type {any} */ (renderer).properties, left = new Set(meshes.map(m => m.material));
    for (let i = 0; left.size && i < 500 && !signal?.aborted && !lost; i++) { for (const m of left) { const pr = props.get(m).currentProgram; if (!pr || pr.isReady()) left.delete(m); } if (left.size) await new Promise(r => setTimeout(r, 10)); }
  }
  /** 傳上顯示卡：真的走一次畫的流程，數量是 0，所以什麼都不會畫出來 @param {any} mesh */
  const warm = mesh => work(() => {
    const mask = mesh.layers.mask, seen = mesh.visible, n = mesh.count; mesh.layers.set(WARM); mesh.visible = true; mesh.count = 0;
    renderer.setRenderTarget(null); try { renderer.render(scene, warmCam); } finally { mesh.layers.mask = mask; mesh.visible = seen; mesh.count = n; }
  });
  /** 一層準備好才換上去：著色器編好、網格傳完 @param {Level[]} levels @param {AbortSignal} signal */
  async function finish(levels, signal) {
    for (const l of withCuts(levels)) {
      main.ready(l); const hard = main.meshes(l), melt = levels.includes(l) ? main.soften(l) : []; // 切好的塊不溶接
      await compile([...hard, ...melt], signal);
      for (const m of hard) { if (signal.aborted) return; await warm(m); }
      if (melt[0]) await warm(melt[0]);
    }
  }
  /** @param {Level} level */
  function gone(level) { for (const h of [main, own, small, dark]) for (const l of withCuts([level])) h.forget(l); for (const s of state.values()) { if (s.level === level) s.level = null; if (s.from === level) s.from = null; s.segs.delete(level); } }

  // —— 每一台現在的樣子 ——
  /** `segs`＝近景那幾段各出現多久了 @type {Map<number, { level: Level | null, from: Level | null, t: number, segs: Map<Level, number>, hit: number, seen: number }>} */
  const state = new Map();
  /** @type {Map<number, Wear>} */ const wears = new Map();
  let tick = 0, now = 0, boxes = 0, drawnUnits = 0;
  /** 散開的塊，外面每一格交來 @type {readonly import('./cuts.js').Loose[]} */ let loose = [];
  const frustum = new Frustum(), camPos = new Vector3(), camRot = new Quaternion(), origin = new Vector3();
  const box = { w: 0, h: 0, px: 0 };
  let unbookScreen = () => {}, booked = '';

  function size() {
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height, px = (globalThis.devicePixelRatio || 1) * q.res;
    if (w === box.w && h === box.h && px === box.px) return;
    box.w = w; box.h = h; box.px = px; renderer.setPixelRatio(px); renderer.setSize(w, h, false);
    const key = `${canvas.width}x${canvas.height}`; if (key !== booked) { booked = key; unbookScreen(); unbookScreen = ledger.add('target', screenBytes(canvas.width, canvas.height, samples), '主畫面'); }
  }
  /** 相對鏡頭的矩陣：先在這裡減掉鏡頭位置，40 公里外才不會抖 @param {Matrix4} world @param {Matrix4} out */
  const relative = (world, out) => { out.copy(world); const e = out.elements; e[12] -= origin.x; e[13] -= origin.y; e[14] -= origin.z; return out; };

  /**
   * 把每一台放進畫面。只讀，不改模擬
   * @param {{ poses: ReadonlyMap<number, Pose>, shots: ReadonlyMap<number, { pos: Vector3, vel: Vector3, weapon: string }>, models: ReadonlyMap<string, Model>, ownId: number | null, inside: boolean, hideOwn: boolean, target: number | null, dt: number, near: (m: Model) => void, close?: number | null, mark?: (id: number, unit: string, seen?: any) => readonly number[] | undefined, off?: (id: number, seen?: any) => ReadonlySet<string> | null }} f `seen`＝模擬裡已經沒有那一架時，拿最後看到的樣子
   */
  function fill(f) {
    tick++; now += f.dt; origin.copy(camPos); boxes = 0; drawnUnits = 0;
    for (const h of [main, own, dark]) { h.root.position.copy(origin); h.root.updateMatrix(); h.begin(); }
    M.compose(A.set(0, 0, 0), camRot, B.set(1, 1, 1)).invert(); frustum.setFromProjectionMatrix(M.premultiply(cam.projectionMatrix));
    const pxPerRad = canvas.height / (cam.fov * Math.PI / 180) / Math.max(1, q.coarser);
    const list = [];
    for (const [id, p] of f.poses) {
      const m = f.models.get(p.unit), wear = wears.get(id); if (!m || wear?.hide) continue;
      let s = state.get(id); if (!s) state.set(id, s = { level: null, from: null, t: 1, segs: new Map(), hit: -1e9, seen: 0 }); s.seen = tick;
      const rel = A.subVectors(p.pos, origin), dist = rel.length(), radius = (m.levels[0] || m.box).radius, inside = f.inside && id === f.ownId && radius <= SMALL;
      const seen = inside || frustum.intersectsSphere(BALL.set(rel, radius));
      list.push({ id, unit: p.unit, p, m, s, wear, dist, radius, inside, seen, px: pixels(radius, dist, pxPerRad), target: id === f.target, hitAgo: now - s.hit, big: false });
    }
    for (const u of list) u.big = u.seen && !u.inside && u.m.close.length > 0 && u.px / 6 > (u.m.levels[0]?.tris || Infinity);
    // 近景的名額：排得到的才去抓、才畫
    const close = new Set(rankClose(list, f.close === undefined ? q.closeModels : f.close).map(u => u.id));
    for (const m of f.models.values()) m.closeUp.clear();
    if (close.size && q.closeSegs !== 0) for (const u of list) if (close.has(u.id)) {
      const z = A.subVectors(origin, u.p.pos).applyQuaternion(inverse(u.p.rot)).z;
      for (const k of rankSegs(u.m.close, z, q.closeSegs)) u.m.closeUp.add(k);
      f.near(u.m);
    }
    // 散開的也算一台：影子不能在斷開那一刻突然不見
    const broken = loose.flatMap(x => { const m = f.models.get(x.type), r = m?.levels[0]?.radius; return x.name === 'body' && r ? [{ id: `cut${x.id}`, p: { pos: new Vector3().fromArray(x.p) }, dist: A.fromArray(x.p).distanceTo(origin), radius: r }] : []; });
    shadowBox(broken.length ? [...list, ...broken] : list, f.ownId);
    for (const u of list) {
      const { m, s, p } = u, mat = relative(p.mat, M2), off = f.off?.(u.id) ?? null;
      if (f.hideOwn && u.id === f.ownId && !(u.inside && m.seat.length)) { cast(u, mat, off); continue; }
      const levels = u.wear?.wreck && m.wreck.length ? m.wreck : u.inside && m.seat.length ? m.seat : m.levels;
      const want = choose(levels, u.px, s.level) || m.box;
      if (want === m.box) boxes++;
      if (want !== s.level) { const jump = !s.level || s.level === m.box || u.inside || !u.seen; s.from = jump ? null : s.level; s.level = want; s.t = jump ? 1 : 0; }
      if (s.t < 1) { s.t = Math.min(1, s.t + f.dt / FADE); if (s.t >= 1) s.from = null; }
      // 近景：先一段一段溶進來，完全出現了平常層才讓開
      const done = [];
      if (levels === m.levels && s.level === m.levels[0]) for (const c of m.close) {
        if (!c.level) continue; const on = close.has(u.id), was = s.segs.get(c.level) ?? 0, t = Math.max(0, Math.min(1, was + (on ? 1 : -1) * f.dt / FADE));
        if (t > 0) s.segs.set(c.level, t); else s.segs.delete(c.level); if (t >= 1) done.push(c);
      } else s.segs.clear();
      cast(u, mat, off);
      if (!u.seen) continue;
      drawnUnits++;
      const herd = u.inside ? own : main, cut = done.length ? cutsOf(done) : NOCUT;
      const mark = f.mark?.(u.id, u.unit);
      herd.put(s.level, mat, p.parts, s.from ? s.t : 1, cut, mark, off);
      if (s.from) main.put(s.from, mat, p.parts, 2 + s.t, NOCUT, mark, off);
      for (const [l, t] of s.segs) main.put(l, mat, p.parts, t, NOCUT, mark, off);
    }
    for (const x of loose) {
      const m = f.models.get(x.type), lv = m?.levels.filter(l => l.cuts?.has(x.name)); if (!m || !lv?.length) continue;
      const rel = A.fromArray(x.p).sub(origin), dist = rel.length(); x.on = choose(lv, pixels(lv[0].radius, dist, pxPerRad) * CUT_FINE, x.on ?? null); const c = x.on?.cuts?.get(x.name); if (!c) continue;
      const mat = put(x, M2), off = f.off?.(x.id, x.view) ?? null; if (half > 0 && B.fromArray(x.p).distanceTo(mid) < half + c.reach) dark.put(lv[lv.length - 1].cuts?.get(x.name) ?? c, mat, x.view.parts, 1, NOCUT, undefined, off);
      if (frustum.intersectsSphere(BALL.set(A.fromArray(x.p).sub(origin), c.reach))) main.put(c, mat, x.view.parts, 1, NOCUT, f.mark?.(x.id, x.type, x.view), off);
    }
    for (const s of f.shots.values()) {
      const m = f.models.get(s.weapon); if (!m) continue;
      aimAlong(s.vel, Q); M2.compose(s.pos, Q, B.set(1, 1, 1)); const rel = A.subVectors(s.pos, origin), lv = m.levels.length ? m.levels : [m.box], r = lv[0].radius;
      if (!frustum.intersectsSphere(BALL.set(rel, r))) continue;
      main.put(choose(lv, pixels(r, rel.length(), pxPerRad), null) || m.box, relative(M2, M2), NOPARTS);
    }
    for (const h of [main, own, dark]) h.end();
    for (const [id, s] of state) if (s.seen !== tick) state.delete(id);
    const n = main.bytes() + own.bytes() + small.bytes() + dark.bytes(); if (Math.abs(n - unbookInst.n) > 65536) { unbookInst.off(); unbookInst.n = n; unbookInst.off = ledger.add('mesh', n, '實例'); }
  }
  const M2 = new Matrix4(), Q = new Quaternion(), Qi = new Quaternion(), NOPARTS = {};
  /** 散開的一塊 → 相對鏡頭的矩陣：頂點在整架的座標裡，先把那一塊的中心搬到原點再轉 @param {import('./cuts.js').Loose} x @param {Matrix4} out */
  const put = (x, out) => relative(out.compose(B.fromArray(x.p), Q.fromArray(x.q), A.setScalar(x.scale)).multiply(M.makeTranslation(-x.about[0], -x.about[1], -x.about[2])), out);
  const inverse = (/** @type {Quaternion} */ r) => Qi.copy(r).invert();
  const FWD = new Vector3(0, 0, -1), DIR = new Vector3();
  const aimAlong = (/** @type {Vector3} */ v, /** @type {Quaternion} */ out) => out.setFromUnitVectors(FWD, DIR.copy(v).normalize().lengthSq() ? DIR : FWD);

  // —— 影子：只框自己（與最近的一台）附近，跟著太陽走，格子對齊才不會爬動 ——
  const mid = new Vector3(), shadowOn = new Set(); let half = 0;
  function shadowBox(/** @type {any[]} */ list, /** @type {number | null} */ ownId) {
    shadowOn.clear(); half = 0; if (q.shadow === 'none' || !sun.castShadow) return;
    const me = list.find(u => u.id === ownId) || [...list].sort((a, b) => a.dist - b.dist)[0]; if (!me) return;
    const near = [...list].filter(u => u !== me && u.dist < 1500).sort((a, b) => a.dist - b.dist);
    half = Math.max(12, me.radius * 1.3); mid.copy(me.p.pos); shadowOn.add(me.id);
    const next = near[0]; // 最近的一台近到放得進同一格就一起框，不夠近就不要把格子拉粗
    if (next && next.p.pos.distanceTo(mid) + next.radius < half * 3) { half = Math.max(half, (next.p.pos.distanceTo(mid) + next.radius + me.radius) / 2 * 1.1); mid.lerp(next.p.pos, 0.5); shadowOn.add(next.id); }
    if (q.shadow === 'full') for (const u of near) if (u.p.pos.distanceTo(mid) < half + u.radius) shadowOn.add(u.id);
    const c = sun.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = half * 6; c.updateProjectionMatrix();
    const texel = 2 * half / shadowSize; sun.shadow.normalBias = Math.max(0.03, texel); // 框越大格子越粗，不跟著推開，船身會有一條一條的假影子
    M.lookAt(sunDir, ZERO, UP); Q.setFromRotationMatrix(M); A.copy(mid).applyQuaternion(Qi.copy(Q).invert()); A.x = Math.round(A.x / texel) * texel; A.y = Math.round(A.y / texel) * texel; mid.copy(A.applyQuaternion(Q));
    sun.target.position.copy(mid); sun.position.copy(mid).addScaledVector(sunDir, half * 3);
  }
  const ZERO = new Vector3(), UP = new Vector3(0, 1, 0);
  const cast = (/** @type {any} */ u, /** @type {Matrix4} */ mat, /** @type {ReadonlySet<string> | null} */ off) => { if (!shadowOn.has(u.id)) return; const l = u.m.levels; dark.put(l[Math.min(1, l.length - 1)] || u.m.box, mat, u.p.parts, 1, NOCUT, undefined, off); };

  // —— 小窗 ——
  /** @type {{ target: WebGLRenderTarget, off: () => void, at: number, rect: { x: number, y: number, w: number, h: number } } | null} */
  let pip = null;
  const plate = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(t, v).rgb, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  plate.frustumCulled = false; const flat = new Scene(), flatCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1); flat.add(plate);
  const closePip = () => { if (!pip) return; pip.target.dispose(); pip.off(); pip = null; small.begin(); small.end(); };
  /** @param {PerspectiveCamera} c @param {import('../../public.d.ts').CameraView} v @param {number} aspect */
  function aim(c, v, aspect) { c.position.fromArray(v.pos); c.quaternion.fromArray(v.rot); c.aspect = aspect; c.fov = tallFov(v.fovDeg, aspect); c.updateProjectionMatrix(); c.updateMatrixWorld(); }

  /** 小窗用遠層、不畫影子；照自己的頻率更新，中間那幾格貼上一張 @param {any} f @param {WorldView | null} world */
  function drawPip(f, world) {
    if (!f.pip) return closePip();
    const { rect, view } = f.pip, w = Math.max(16, Math.round(rect.w * box.px)), h = Math.max(16, Math.round(rect.h * box.px));
    if (!pip || pip.target.width !== w || pip.target.height !== h) { closePip(); pip = { target: new WebGLRenderTarget(w, h, { type: HalfFloatType }), off: ledger.add('target', targetBytes(w, h), '小窗'), at: -1e9, rect }; }
    pip.rect = rect;
    if (now - pip.at >= 1 / q.pipHz - 0.004) {
      pip.at = now; aim(pipCam, view, w / h); pipCam.near = view.nearM; pipCam.updateProjectionMatrix();
      const eye = pipCam.position; small.root.position.copy(eye); small.root.updateMatrix(); small.begin();
      M.compose(ZERO, pipCam.quaternion, B.set(1, 1, 1)).invert(); frustum.setFromProjectionMatrix(M.premultiply(pipCam.projectionMatrix)); origin.copy(eye);
      const pxPerRad = h / (pipCam.fov * Math.PI / 180);
      for (const [id, p] of f.poses) {
        const m = f.models.get(p.unit); if (!m || wears.get(id)?.hide) continue;
        const far = m.levels.length > 1 ? m.levels.slice(1) : m.levels, r = (far[0] || m.box).radius; A.subVectors(p.pos, eye);
        if (frustum.intersectsSphere(BALL.set(A, r))) small.put(choose(far, pixels(r, A.length(), pxPerRad), null) || m.box, relative(p.mat, M2), p.parts, 1, NOCUT, f.mark?.(id, p.unit), f.off?.(id));
      }
      for (const s of f.shots.values()) { const m = f.models.get(s.weapon); if (m) { aimAlong(s.vel, Q); M2.compose(s.pos, Q, B.set(1, 1, 1)); small.put(m.levels[m.levels.length - 1] || m.box, relative(M2, M2), NOPARTS); } }
      for (const x of loose) { const lv = f.models.get(x.type)?.levels.filter((/** @type {Level} */ l) => l.cuts?.has(x.name)), c = lv?.at(-1)?.cuts.get(x.name); if (c && frustum.intersectsSphere(BALL.set(A.fromArray(x.p).sub(eye), c.reach))) small.put(c, put(x, M2), x.view.parts, 1, NOCUT, f.mark?.(x.id, x.type, x.view), f.off?.(x.id, x.view)); }
      small.end(); fog.eye(eye.y); world?.frame(f.t, pipCam, { ...f.now, finest: false });
      renderer.setRenderTarget(pip.target); renderer.clear(); renderer.render(scene, pipCam); renderer.setRenderTarget(null);
    }
    plate.material.uniforms.t.value = pip.target.texture;
    renderer.setViewport(rect.x, box.h - rect.y - rect.h, rect.w, rect.h); renderer.render(flat, flatCam); renderer.setViewport(0, 0, box.w, box.h);
  }

  return {
    renderer, scene, cam, fog, lamps, quality: q, /** 影子那一格前後多深（公尺） */ get shadowSpan() { return Math.max(1, half * 6 - 1); }, work, compile, finish, gone, twin, size,
    get lost() { return lost; }, set lost(v) { lost = v; if (v) { closePip(); sun.shadow.map?.dispose(); /** @type {any} */ (sun.shadow).map = null; plate.geometry.dispose(); plate.material.dispose(); for (const h of [main, own, small, dark]) h.clear(); } else { alone(); box.w = 0; } },
    /** 內容的材質：先讓 `look/` 套樣子，再接上霧 @param {any} m */
    dress(m) { /** @type {any} */ const d = {}; for (const k of ['onBeforeCompile', 'customProgramCacheKey']) if (Object.hasOwn(m, k)) d[k] = m[k]; dressed.set(m, d); fog.patch(m); },
    /** @param {WorldView['light']} l */
    light(l) {
      vec(l.sunDir, sunDir).normalize(); sun.color.copy(col(l.sunColor)); sun.intensity = l.sunPower * Math.PI;
      sky.color.copy(col(l.skyUp)); sky.groundColor.copy(col(l.skyDown)); sky.intensity = Math.PI; fog.set(l.fog);
      if (!half) { sun.position.copy(camPos).addScaledVector(sunDir, 100); sun.target.position.copy(camPos); }
    },
    /** 鏡頭定了以後先告訴這裡，後面的挑層、裁切才算得對 @param {import('../../public.d.ts').CameraView} v */
    look(v) { size(); aim(cam, v, box.w / box.h); cam.near = v.nearM; cam.updateProjectionMatrix(); camPos.copy(cam.position); camRot.copy(cam.quaternion); },
    fill,
    /** @param {{ poses: ReadonlyMap<number, Pose>, shots: ReadonlyMap<number, any>, models: ReadonlyMap<string, Model>, inside: boolean, t: number, now?: any, pip?: { view: import('../../public.d.ts').CameraView, rect: { x: number, y: number, w: number, h: number } } | null }} f @param {WorldView | null} world */
    paint(f, world) {
      if (lost) return;
      lastPaint = performance.now(); renderer.info.reset();
      fog.eye(camPos.y); world?.frame(f.t, cam, f.now);
      renderer.setRenderTarget(null); renderer.clear();
      renderer.shadowMap.needsUpdate = half > 0; renderer.render(scene, cam);
      if (f.inside && own.stat.draws) { renderer.clearDepth(); inCam.position.copy(cam.position); inCam.quaternion.copy(cam.quaternion); inCam.fov = cam.fov; inCam.aspect = cam.aspect; inCam.updateProjectionMatrix(); renderer.render(scene, inCam); }
      drawPip(f, world);
      pump(uploadMs);
    },
    /** 剛被打中：近景先給它 @param {number} id */
    hit(id) { const s = state.get(id); if (s) s.hit = now; },
    /** @param {number} id @param {Wear | null} w */
    wear(id, w) { if (w) wears.set(id, w); else wears.delete(id); },
    /** 這一格散開的塊，要整批交來；沒有就交空的 @param {readonly import('./cuts.js').Loose[]} list */
    scatter(list) { loose = list; },
    /** 換一段：每一台的狀態都不留 */
    clear() { loose = []; state.clear(); wears.clear(); closePip(); for (const h of [main, own, small, dark]) { h.begin(); h.end(); } },
    /** 這一格的數字：給畫質調整、測試、回報 */
    get stat() { const i = renderer.info; return { draws: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length || 0, boxes, units: drawnUnits, jobs: jobs.length, worstJobMs: worst }; },
    dispose() {
      for (const h of [main, own, small, dark]) h.dispose(); closePip(); plate.geometry.dispose(); plate.material.dispose(); for (const l of lamps) l.dispose();
      sun.dispose(); unbookScreen(); unbookShadow(); unbookInst.off(); for (const j of jobs) j.no(Error('closed')); jobs = []; renderer.dispose();
    },
  };
}
const TINT = [new Color(), new Color(), new Color()]; let ti = 0;
const col = (/** @type {any} */ v) => { const c = TINT[ti++ % 3]; return v.isColor ? c.copy(v) : Array.isArray(v) ? c.setRGB(v[0], v[1], v[2]) : c.setRGB(v.x, v.y, v.z); };
