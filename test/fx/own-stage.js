// 飛機散開用的舞台：真的底座、外觀、海、天、特效，加上真的飛機模型。模型檔由外面給（`rows`），沒有就是方塊替身。
import * as T from 'three';
import { openBase } from '../../engine/base/index.js';
import { makeLook } from '../../engine/base/look/index.js';
import { makeWorld } from '../../engine/world/index.js';
import { makeWorldView } from '../../engine/world/draw/index.js';
import { battle } from '../../engine/world/test/island.js';
import { makeFx, RECIPES } from '../../engine/fx/index.js';
import { data } from './stage.js';

/** @param {{ canvas: HTMLCanvasElement, base: string, limits: any, planes: Record<string, { row: any, hull: any, unit: any }>, asset: (f: string) => string, env?: any, own?: boolean, tier?: string }} o `own: false`＝不接 `base.cuts`，全部用通用外形，比較用 */
export async function stage(o) {
  const D = await data(o.base), notes = [], note = (w, d) => notes.push(`${w}：${typeof d === 'string' ? d : d?.why ?? d?.message ?? ''}`), b = battle({ env: { time: '10:00', sea: 3, visibilityKm: 40, wind: [[0, 1.2, 7]], cloud: { cover: 0.3, baseM: 1500, topM: 2600, holes: 0 }, ...o.env } });
  const units = new Map(), snap = { step: 0, t: 0, rate: 1, units, shots: new Map(), areas: [], player: { unit: null, target: null } }, tier = o.tier ?? 'unlimited';
  const kit = makeWorld({ terrain: null }), world = kit.create({ ...b, step: () => Math.round(snap.t * 60) }), view = makeWorldView({ kit, setup: b.setup, rings: o.limits.view.sceneRings, tier }), look = makeLook({ body: id => o.planes[id]?.hull, wind: () => ({ x: 6, y: 0, z: -3 }) });
  const size = id => { const s = o.planes[id]?.hull?.size; return s ? s.hi.map((v, i) => v - s.lo[i]) : [12, 3, 10]; };
  const base = openBase({ canvas: o.canvas, limits: o.limits, tier: 'auto', look, catalog: { row: id => o.planes[id]?.row, size }, asset: o.asset, sounds: RECIPES, note }), surface = () => 0, ground = () => -400, had = new Set(base.scene.children);
  base.world({ object: view.object, light: view.light, shared: view.shared, frame() {}, bytes: view.bytes, restore: async () => {}, dispose: () => view.dispose() }, { surface, ground });
  const fx = makeFx({ scene: base.scene, ...D, unit: id => o.planes[id]?.unit, hull: id => o.planes[id]?.hull, surface, ground, wind: (x, y, z, out) => world.wind(x, y, z, out), fog: base.view.fog, shared: view.shared, gl: base.view.renderer, light: view.light, lamps: base.lamps, sound: base.sound, shake: (s, i, d) => base.camera.shake(s, i, d), tier: o.limits.view.tiers[tier].fx, world: () => null, ledger: base.ledger, own: o.own === false ? undefined : base.cuts, sheet: async f => { const r = await fetch(new URL(`packs/common/fx/tex/${f}`, o.base)); if (!r.ok) throw Error(`拿不到 ${f}`); return r.arrayBuffer(); }, note });
  const mist = base.scene.children.filter(x => !had.has(x) && x.name !== 'fx-wrecks' && x !== view.object);
  /** 飛著的時候輪子收起來 */ const parts = p => Object.fromEntries(Object.entries(p.up ?? {}));
  const seg = base.scope.open('own'), moves = new Map(); let stood = [1e9, 0, 0], n = 100; base.phase('own', 'fight');
  const S = {
    T, base, fx, look, notes, snap, units, /** 只看塊：火、煙、水、火光都不畫 */ bare: false, eye: { at: [0, 400, 0], yaw: 1, pitch: -0.1, far: 30, fov: 50 },
    /** 等平常層；`far: true` 只等遠層 */ async load(id, far = false) { const h = await seg.model(id, far ? 'far' : 'near'), t = performance.now(); while (!far && h.tier === 'far' && performance.now() - t < 120000) { base.background.pump(); await new Promise(r => setTimeout(r, 30)); } return h.tier; },
    /** 擺一架。`move(u, t, dt)` 每一步怎麼飛，沒寫就直直飛 */
    put(id, type, pos, vel, rot = [0, 0, 0, 1], move) { const u = { id, unit: type, group: `g${id}`, side: 'a', pos: [...pos], prevPos: [...pos], rot: [...rot], prevRot: [...rot], vel: [...vel], zones: Object.fromEntries((o.planes[type].hull?.zones ?? []).map(z => [z.zone, { state: 'ok', hpFrac: 1, fire: 0 }])), life: 'ok', rest: null, parts: parts(o.planes[type]), aux: {} }; units.set(id, u); moves.set(id, move); return u; },
    /** 那一架被大的打中，當場散掉 */
    burst(id) { const u = units.get(id); u.life = 'dying'; S.news = [{ id: n++, kind: 'hit', target: id, impact: { at: [...u.pos], vel: [0, 0, 0], normal: [0, 1, 0], chargeKg: 6, weapon: 'x', result: 'burst', medium: 'skin', mat: 'steel', depthM: 0, radiusM: 5, seed: 7 }, data: {} }, { id: n++, kind: 'life', target: id, data: { life: 'dying' } }]; },
    /** 走一格 */
    step(dt = 1 / 60, blind = false) {
      const k = Math.max(dt > 0 ? 1 : 0, Math.round(dt * 60)); snap.step += k; snap.t += dt; for (const [id, u] of units) { u.prevPos = [...u.pos]; u.prevRot = [...u.rot]; if (dt > 0) { if (moves.get(id)) moves.get(id)(u, snap.t, dt); for (let i = 0; i < 3; i++) u.pos[i] += u.vel[i] * dt; } base.view.wear(id, fx.broken(id) ? { hide: true } : null); }
      const e = S.eye, cp = Math.cos(e.pitch), pos = [e.at[0] + Math.sin(e.yaw) * cp * e.far, Math.max(2.5, e.at[1] - Math.sin(e.pitch) * e.far), e.at[2] + Math.cos(e.yaw) * cp * e.far], f = { snap, dt, alpha: 1 }, v = base.look(f, { mode: 'fixed', on: { at: pos }, offset: [0, 0, 0], look: { at: e.at }, up: 'world', fovDeg: e.fov, lagSec: 0, cut: true }), far = Math.hypot(pos[0] - stood[0], pos[1] - stood[1], pos[2] - stood[2]) > 40; stood = pos;
      view.frame(snap.t, base.view.cam, { env: b.env, areas: b.live.areas, full: far }); fx.light(view.light); fx.onEvents((S.news ?? []).map(x => ({ step: snap.step, tau: 1, class: 'score', ...x })), snap); S.news = null; fx.frame(f, v); for (const id of units.keys()) base.view.wear(id, fx.broken(id) ? { hide: true } : null); if (S.bare) { const was = mist.map(m => m.visible); for (const m of mist) m.visible = false; for (const l of base.lamps) l.intensity = 0; if (!blind) base.paint(f); mist.forEach((m, i) => { m.visible = was[i]; }); } else if (!blind) base.paint(f);
    },
    close() { fx.dispose(); seg.close(); base.close(); view.dispose(); },
  };
  S.step(0.001); for (let i = 0; fx.stat.loading && i < 2000; i++) { await new Promise(r => setTimeout(r, 5)); S.step(0, true); } return S;
}
