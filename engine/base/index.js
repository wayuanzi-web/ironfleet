// 底座：把畫面、鏡頭、聲音、模型載入、離線、背景恢復接成一個。外殼只叫這裡，不直接碰裡面的檔。
import { Quaternion, Vector3 } from 'three';
import { makeLedger } from './ledger.js';
import { makeFetcher } from './load/fetch.js';
import { makeStore } from './load/scope.js';
import { due, makeBackground } from './load/plan.js';
import { makeTextures } from './draw/textures.js';
import { makeModels } from './draw/models.js';
import { makePoses } from './draw/pose.js';
import { makeCamera } from './draw/camera.js';
import { makeView } from './draw/view.js';
import { poseMovers } from './draw/gltf.js';
import { makeSound } from './sound/index.js';
import { makeLife } from './life/guard.js';
/** @typedef {import('../public.d.ts').FrameInfo} FrameInfo */
/** @typedef {import('../public.d.ts').CameraIntent} CameraIntent */
/** @typedef {import('./draw/view.js').Quality} Quality */
/** @typedef {import('./draw/view.js').WorldView} WorldView */
/** @typedef {import('./load/plan.js').Plan} Plan */

/** 畫質表的一列 → 這裡用的幾格。`finest`＝最細的那一份給幾個：固定的三檔只給一個（場景近圈或兵器近景），自動與不限兩個都給，吃緊再收成一個。近景不管哪一檔預設都只給一種模型，有餘裕再由自動調整多開 @param {any} view 上限檔的 `view` @param {string} tier @returns {Quality} */
export function qualityOf(view, tier) {
  const t = view.tiers[tier === 'auto' ? 'unlimited' : tier];
  return { closeModels: Math.min(1, t.closeModels ?? 1), closeSegs: t.closeSegs, tex: t.tex, res: t.res, shadow: t.shadow, lights: t.lights, pipHz: t.pipHz, coarser: 1, finest: tier === 'auto' || tier === 'unlimited' ? 2 : 1 };
}

/**
 * @param {{
 *   canvas: HTMLCanvasElement, limits: { view: any, guard: any }, tier?: import('../public.d.ts').QualityTier, saver?: boolean,
 *   catalog: import('./draw/models.js').Catalog, asset: (file: string) => string, json?: (id: string) => string,
 *   sounds?: Record<string, any>, volume?: import('../public.d.ts').Settings['volume'], calm?: () => boolean,
 *   look?: ((material: any, id: string) => void) & Partial<Omit<ReturnType<typeof import('./look/index.js').makeLook>, never>>, fetch?: typeof fetch, note?: (what: string, detail: unknown) => void,
 *   life?: Partial<import('./life/guard.js').LifeParts>, quality?: Partial<Quality>, kinds?: Record<string, import('./load/scope.js').Opener> | ((p: { get: (url: string, signal: AbortSignal) => Promise<ArrayBuffer>, ledger: import('../public.d.ts').MemoryLedger }) => Record<string, import('./load/scope.js').Opener>), tag?: () => void
 * }} o `asset`＝檔名 → 網址；`json`＝代號 → 網址；`look`＝材質長什麼樣，`look/` 的 `makeLook()`；只給一個函式也可以；`kinds`＝別的東西怎麼開（地形…），要用這裡的下載與記帳就給函式；`tag`＝記憶體吃緊時提示一次
 */
export function openBase(o) {
  const V = o.limits.view, G = o.limits.guard, note = o.note || (() => {}), tier = o.tier || 'auto';
  let told = false;
  const ledger = makeLedger(G.memoryMB, G.memory, r => { note('memory', r); if (!told) { told = true; o.tag?.(); } });
  const net = makeFetcher({ fetch: o.fetch || ((u, i) => fetch(u, i)), retrySec: V.download.retrySec });
  let noClose = false;
  const quality = { ...qualityOf(V, tier), ...o.quality }, capped = tier !== 'auto' && tier !== 'unlimited' || !!o.saver;
  const view = makeView({ canvas: o.canvas, ledger, quality, uploadMs: V.download.uploadMsPerFrame, marked: !!o.look?.marked });
  const background = makeBackground({ holdMB: V.download.holdMB, totalMB: V.download.totalMB, room: b => ledger.room(b * 3) }); background.cap(capped);
  const textures = makeTextures({ get: (f, rank, signal) => net.get(o.asset(f), { rank, signal }), ledger, upload: t => view.work(() => { view.renderer.initTexture(t); }) });
  o.look?.open?.({ view, textures, ledger, tier, note });

  // —— 下載計畫：哪個檔屬於哪一批、那一批的時機到了沒 ——
  /** @type {Plan | null} */ let plan = null;
  /** @type {Map<string, import('./load/plan.js').Batch[]>} */ let batchOf = new Map();
  let before = new Set(), seg = '', phase = /** @type {'load' | 'fight' | 'between'} */ ('load');
  /** @type {FrameInfo | null} */ let last = null;
  /** @type {Map<string, number>} 模型代號 → 最近那一台多遠 */ const dist = new Map();
  /** @type {Map<string, number>} */ const groupM = new Map();
  let doomed = (/** @type {string} */ _g) => false, targetId = /** @type {number | null} */ (null);
  const nowOf = () => ({ seg, state: phase, nearM: (/** @type {string} */ g) => groupM.get(g) ?? Infinity, target: targetId === null ? null : last?.snap.units.get(targetId)?.group ?? null, doomed });
  const ORDER = /** @type {Record<string, number>} */ ({ seat: 0, near: 1, wreck: 2, close: 3, tex: 4 });
  /** 數字小的先抓；`Infinity`＝還不到時候 @param {string} id @param {string} layer @param {string} file */
  function rank(id, layer, file) {
    const list = batchOf.get(file);
    if (phase !== 'fight' && phase !== 'between') return Infinity;
    if (list) { const n = nowOf(); if (!list.some(b => due(b, n))) return Infinity; }
    if (layer === 'close' && noClose) return Infinity;
    const s = last?.snap, mine = s?.player.unit != null && s.units.get(s.player.unit)?.unit === id, aimed = targetId !== null && s?.units.get(targetId)?.unit === id;
    return (mine ? 0 : aimed ? 10 : 20) + (ORDER[layer] ?? 5) + Math.min(0.99, (dist.get(id) ?? 1e5) / 1e5);
  }
  const models = makeModels({ catalog: o.catalog, get: (f, r, signal) => net.get(o.asset(f), { rank: r, signal }), textures, ledger, background, before: f => before.has(f), rank, fullTex: () => quality.tex === 'full', note,
    dress: (m, id) => { o.look?.(m, id); view.dress(m); }, shape: o.look?.shape, finish: view.finish, gone: view.gone });
  const sound = makeSound({ ledger, note, recipes: o.sounds || {}, tier, limits: V, volume: o.volume, get: (f, signal) => net.get(o.asset(f), { rank: 50, signal }) });
  const store = makeStore({ roomy: ledger.idle, note, kinds: {
    model: models.open, audio: (id, signal) => sound.open(id, signal),
    json: (id, signal) => ({ value: net.json(o.json ? o.json(id) : id, { signal }), free() {} }), ...(typeof o.kinds === 'function' ? o.kinds({ get: (url, signal) => net.get(url, { rank: -1, signal }), ledger }) : o.kinds),
  } });

  // —— 記憶體不夠：照順序請人放 ——
  /** @type {Map<string, { id: string, free(n: number): number }>} */ const extra = new Map();
  const measure = (/** @type {() => void} */ f) => { const t = ledger.total; f(); return t - ledger.total; };
  const inUse = (/** @type {any} */ m, /** @type {string} */ n) => n.startsWith('close') && m.closeUp.has(+n.slice(5));
  const relief = /** @type {Record<string, (n: number) => number>} */ ({
    'hidden-close-wreck': () => measure(() => { store.sweep(true); models.shed((m, n) => (n.startsWith('close') && !inUse(m, n)) || (n === 'wreck' && !m.wants.get('wreck'))); }),
    'far-close-lod0': need => measure(() => { const mine = ownUnit(), t = ledger.total; for (const m of [...models.all.values()].sort((a, b) => (dist.get(b.id) ?? 1e9) - (dist.get(a.id) ?? 1e9))) { if (t - ledger.total >= need) break; if (m.id === mine || !m.row?.layers.far) continue; for (const n of [...m.packs.keys()]) if (n !== 'far') models.lose(m, n); } }),
    'far-tex-half+fx-tex': () => { let n = 0; for (const m of [...models.all.values()].sort((a, b) => (dist.get(b.id) ?? 1e9) - (dist.get(a.id) ?? 1e9))) if (m.id !== ownUnit()) for (const l of m.levels) for (const p of l.pieces) if (p.material.map) { const s = textures.use(p.material.map); if (s?.tier === 'full') { n += 1; void textures.swap(s, 'half', 1).catch(() => {}); } } return n; },
    'left-scene-near': need => measure(() => { world?.shed?.(need); book(); }),
    'stop-new-close': () => { noClose = true; return 0; },
  });
  ledger.onPressure(G.memory.order.map((/** @type {string} */ id) => ({ id, free: (/** @type {number} */ n) => (relief[id]?.(n) || 0) + (extra.get(id)?.free(n) || 0) })));

  // —— 每一格 ——
  const poses = makePoses(), camera = makeCamera(), pipCamera = makeCamera();
  /** @type {WorldView | null} */ let world = null;
  /** 場景與海佔多少，差很多才重記一筆 */ const worldRow = { n: 0, off: () => {} };
  function book() { const n = world?.bytes() ?? 0; if (Math.abs(n - worldRow.n) > 65536 || !n && worldRow.n) { worldRow.off(); worldRow.n = n; worldRow.off = n ? ledger.add('mesh', n, '場景與海') : () => {}; } }
  /** 最細的那一份只有一個時給誰：貼著地面看就給場景，兵器近景先讓；其他時候給兵器 */
  const sceneFirst = () => (quality.finest ?? 1) < 2 && !!world?.near?.();
  let solid = { surface: (/** @type {number} */ _x, /** @type {number} */ _z) => 0, ground: (/** @type {number} */ _x, /** @type {number} */ _z) => -1e4 };
  /** @type {{ intent: CameraIntent, rect: { x: number, y: number, w: number, h: number } } | null} */ let pip = null;
  let inside = false, hideOwn = false, stepSec = 1 / 60, asked = 0;
  const ownUnit = () => { const s = last?.snap; return s && s.player.unit !== null ? s.units.get(s.player.unit)?.unit : undefined; };
  /** @type {import('three').Matrix4[]} */ const joints = [];
  const at = new Vector3(), turn = new Quaternion(), still = new Quaternion();
  /** 一個節點現在在世界的哪裡：會動的部位也算進去 @param {number} id @param {string} [node] @param {Vector3} [out] @returns {Vector3 | null} */
  function nodeAt(id, node, out = new Vector3()) {
    const p = poses.units.get(id); if (!p) return null; if (!node) return out.copy(p.pos);
    const m = models.all.get(p.unit), l = m?.levels.find(v => v.hold.has(node)), h = l?.hold.get(node);
    if (l && h) { out.copy(h.at); if (h.mover >= 0) out.applyMatrix4(poseMovers(l.movers, p.parts, joints)[h.mover]); }
    else { const q = m?.points.get(node); if (q) out.fromArray(q); else out.set(0, 0, 0); }
    return out.applyQuaternion(p.rot).add(p.pos);
  }
  const around = {
    /** @param {CameraIntent['on']} on */
    mount(on) {
      if ('at' in on) return { pos: at.fromArray(on.at), rot: still };
      if ('shot' in on) { const s = poses.shots.get(on.shot); return s ? { pos: s.pos, rot: turn.setFromUnitVectors(FWD, DIR.copy(s.vel).normalize()) } : null; }
      const p = poses.units.get(on.unit), v = nodeAt(on.unit, on.node, at); return p && v ? { pos: v, rot: p.rot } : null;
    },
    surface: (/** @type {number} */ x, /** @type {number} */ z) => solid.surface(x, z), ground: (/** @type {number} */ x, /** @type {number} */ z) => solid.ground(x, z),
    /** 最近的外物有多遠：自己在座艙那一趟畫的不算 @param {Vector3} pos */
    nearest(pos) {
      let d = Math.min(1e5, Math.abs(pos.y - Math.max(solid.surface(pos.x, pos.z), solid.ground(pos.x, pos.z))));
      const me = last?.snap.player.unit;
      for (const [id, p] of poses.units) { const m = models.all.get(p.unit); if (!m || (id === me && inside)) continue; d = Math.min(d, p.pos.distanceTo(pos) - (m.levels[0] || m.box).radius); }
      return Math.max(0, d);
    },
  };
  const FWD = new Vector3(0, 0, -1), DIR = new Vector3();

  const life = makeLife({ doc: document, win: window, canvas: o.canvas, hold: () => () => {}, save: () => {}, say: () => {}, reload: () => location.reload(),
    stamp: { get: () => { try { return +(sessionStorage.getItem('ironfleet_lost_at') || 0); } catch { return 0; } }, set: v => { try { sessionStorage.setItem('ironfleet_lost_at', String(v)); } catch { /* 存不了就算了 */ } } },
    ...o.life, quiet: on => { sound.quiet(on); o.life?.quiet?.(on); }, lost: on => { view.lost = on; if (on) { models.strip(); o.look?.lost?.(on); } o.life?.lost?.(on); },
    // 順序：自己 → 目標 → 地面與海 → 其他
    rebuild: async () => {
      const s = last?.snap, first = [ownUnit(), targetId === null ? undefined : s?.units.get(targetId)?.unit].filter(x => x !== undefined);
      await models.restore(first, async () => { await world?.restore(); }); await o.life?.rebuild?.();
    } });

  /** 這一型有哪幾根軸轉快了要換成轉盤 @param {string} unit */
  const spins = unit => models.all.get(unit)?.levels.find(l => l.spins)?.spins || null;
  const root = store.root();
  return {
    ledger, background, store, scope: root, view, scene: view.scene, lamps: view.lamps, sound, life, models, poses, camera, quality,
    /** 這條鏈的下載計畫。開打前叫；`before` 的檔載入頁等它，其他的時機到了才抓 @param {Plan | null} p */
    plan(p) { plan = p; batchOf = new Map(); before = new Set(p?.before.files); for (const b of p?.batches || []) for (const f of b.files) batchOf.set(f, [...batchOf.get(f) || [], b]); background.reset(); noClose = false; told = false; },
    /** 現在在哪一段、哪個階段：載入頁不在背景抓東西 @param {string} id @param {'load' | 'fight' | 'between'} state */
    phase(id, state) { seg = id; phase = state; if (state === 'load') background.pause(); else background.begin(); life.fight(state === 'fight'); if (state !== 'fight') { poses.clear(); camera.reset(); pipCamera.reset(); view.clear(); o.look?.clear?.(); last = null; } },
    /** 地面與海，換場景時換掉；`solid` 給鏡頭避開用 @param {WorldView | null} w @param {typeof solid} [s] */
    world(w, s) { if (world) view.scene.remove(world.object); world = w; book(); if (w) { view.scene.add(w.object); view.light(w.light); o.look?.light?.(w.light); } o.look?.world?.(w); solid = s || { surface: () => 0, ground: () => -1e4 }; },
    /** 模擬一步幾秒、誰是目標、哪一隊已經沒救 @param {{ stepSec?: number, target?: number | null, doomed?: (group: string) => boolean }} v */
    tell(v) { if (v.stepSec) stepSec = v.stepSec; if (v.target !== undefined) targetId = v.target; if (v.doomed) doomed = v.doomed; },
    /** 小窗；`null` 收掉。`rect` 是畫面左上角起算的點 @param {typeof pip} v */
    pip(v) { if (!v) pipCamera.reset(); pip = v; },
    /** 一格的前半：內插、鏡頭。回傳真正的鏡頭，效果拿它算完再叫 `paint` @param {FrameInfo} f @param {CameraIntent} intent @param {{ steady?: boolean }} [s] */
    look(f, intent, s) {
      last = f; poses.update(f.snap, f.alpha, stepSec, spins);
      const own = f.snap.player.unit; if (f.snap.player.target) targetId = f.snap.player.target.unit;
      inside = (intent.mode === 'cockpit' || intent.mode === 'scope') && 'unit' in intent.on && intent.on.unit === own; hideOwn = !!intent.hideOwn;
      const v = camera.run(intent, around, f.dt, { calm: o.calm?.(), steady: s?.steady });
      view.look(v); near(); return v;
    },
    /** 一格的後半：真的畫、放聲音、背景下載往前走 @param {FrameInfo} f */
    paint(f) {
      const t = f.snap.t, own = f.snap.player.unit;
      if (!view.lost) {
        if (world) { view.light(world.light); o.look?.light?.(world.light); }
        o.look?.marks?.begin(); o.look?.shed?.begin(); const off = o.look?.off && ((/** @type {number} */ id, /** @type {any} */ seen) => { const u = f.snap.units.get(id) ?? seen; return u && o.look?.off ? o.look.off(id, u) : null; }), mark = o.look?.mark && ((/** @type {number} */ id, /** @type {string} */ _unit, /** @type {any} */ seen) => { const u = f.snap.units.get(id) ?? seen; return u && o.look?.mark ? o.look.mark(id, u, t) : undefined; });
        view.fill({ poses: poses.units, shots: poses.shots, models: models.all, ownId: own, inside, hideOwn, target: targetId, dt: f.dt, near: models.match, mark, off, close: sceneFirst() ? 0 : quality.closeModels });
        o.look?.frame?.({ snap: f.snap, poses: poses.units, dt: f.dt }, view.cam);
        view.paint({ poses: poses.units, shots: poses.shots, models: models.all, inside, t, mark, off, now: { env: f.snap.env, areas: f.snap.areas, world: /** @type {any} */ (f.snap).world, worldRev: f.snap.worldRev, finest: (quality.finest ?? 1) > 1 || sceneFirst() }, pip: pip && { view: pipCamera.run(pip.intent, around, f.dt, { calm: true }), rect: pip.rect } }, world); o.look?.marks?.end(); o.look?.shed?.end();
      }
      sound.frame({ cam: camera.view, t, rate: f.snap.rate, own, where: id => poses.units.get(id) || null, dt: f.dt });
      if ((asked += f.dt) > 0.5) { asked = 0; book(); if (!ledger.room(0)) noClose = true; else if (ledger.idle()) { noClose = false; for (const m of models.all.values()) models.match(m); } background.pump(); }
    },
    nodeAt,
    /** 切好的塊：散開的飛機由這裡畫它自己的塊。整個交給 `makeFx({ own })` */
    cuts: {
      /** 這一型現在有哪幾塊、中心在整架的哪裡（公尺）；沒有切塊、還沒載到就是 null @param {string} type @returns {Record<string, readonly number[]> | null} */
      of(type) { const c = models.all.get(type)?.levels.find(l => l.cuts)?.cuts; return c ? Object.fromEntries([...c].map(([k, v]) => [k, v.at])) : null; },
      /** 這一格散開的塊，整批交來 @param {readonly import('./draw/cuts.js').Loose[]} list */ show: list => view.scatter(list),
    },
    /** 世界座標 → 螢幕（畫面左上角起算的點）；在背後回傳 null @param {readonly number[]} p @returns {[number, number] | null} */
    project(p) { const c = view.cam; DIR.fromArray(p).applyMatrix4(c.matrixWorldInverse); if (DIR.z > -0.01) return null; DIR.applyMatrix4(c.projectionMatrix); return [(DIR.x + 1) / 2 * o.canvas.clientWidth, (1 - DIR.y) / 2 * o.canvas.clientHeight]; },
    /** 記憶體不夠時，別人也有東西可以放（場景、效果貼圖）：掛在同一份順序裡 @param {string} id @param {(need: number) => number} free */
    pressure(id, free) { extra.set(id, { id, free }); return () => { extra.delete(id); }; },
    get stat() { return { ...view.stat, memory: ledger.total, download: background.stat, plan: plan?.chain || '' }; },
    close() { life.close(); root.close(); store.sweep(true); if (world) view.scene.remove(world.object); worldRow.off(); sound.close(); models.dispose(); o.look?.close?.(); view.dispose(); },
  };
  /** 每一種模型、每一隊離鏡頭多近：排下載與近景用 */
  function near() {
    dist.clear(); groupM.clear(); const c = view.cam.position, me = last?.snap.player.unit != null ? poses.units.get(/** @type {number} */ (last.snap.player.unit)) : null;
    for (const p of poses.units.values()) { const d = p.pos.distanceTo(c); if (d < (dist.get(p.unit) ?? Infinity)) dist.set(p.unit, d); const g = me ? p.pos.distanceTo(me.pos) : d; if (g < (groupM.get(p.group) ?? Infinity)) groupM.set(p.group, g); }
  }
}
