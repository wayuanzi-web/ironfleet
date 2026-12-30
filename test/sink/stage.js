// 展示頁與瀏覽器測試共用的舞台：真的底座、海、天、特效，加一艘照沉沒檔即時進水的船。沉了就交給演出。
import * as T from 'three';
import { openBase } from '../../engine/base/index.js';
import { makeLook } from '../../engine/base/look/index.js';
import { makeWorld } from '../../engine/world/index.js';
import { makeWorldView } from '../../engine/world/draw/index.js';
import { battle } from '../../engine/world/test/island.js';
import { makeFx, RECIPES } from '../../engine/fx/index.js';
import { makeSink } from '../../engine/fx/sink/index.js';
import { makeFlood } from '../../engine/ship/flood/index.js';
import { data } from '../fx/stage.js';
import { verdictOf } from './verdict.js';
const NIGHT = { time: '22:00', moon: 0.6 }, AIM = { bow: [-95, -75], mid: [3, -25, 33], stern: [90, 70] };
/** 十種打法，和 test/ship/shots.mjs 同一套落點，少了亂數：每一種 [第幾秒, 種類, [右, 上, 後]] */
const WAYS = { 'cap-left': [Array(4).fill(['mid', -1]), 6], 'cap-right': [Array(4).fill(['mid', 1]), 6], stern: [Array(6).fill(['stern', -1]), 6], 'capsize-explode': [[['bow', -1], ...Array(4).fill(['mid', -1]), ['mid', 1]], 6], even: [['bow', 'stern', 'mid', 'bow', 'stern'].flatMap(p => [[p, -1], [p, 1]]), 2], bow: [[1, 2, 3].flatMap(() => [['bow', -1], ['bow', 1]]), 4] };
export function hits(way, sink) {
  const s = sink.lengthM / 263, b = sink.beamWlM / 2 - 0.5, m = /^magazine-(\d)$/.exec(way); if (m) { const g = sink.magazines[Math.min(+m[1], sink.magazines.length) - 1], z = (g.z0 + g.z1) / 2; return [0, 2, 4].map((t, i) => [t, 'bomb', [i - 1, 10 * s, z + i * 2 - 2]]); }
  const [list, gap] = WAYS[way], n = { bow: 0, mid: 0, stern: 0 }, pair = new Set(list.map(x => x[1])).size > 1 && way !== 'capsize-explode'; return list.map(([p, side], i) => { const k = pair ? Math.floor(n[p]++ / 2) : n[p]++; return [i * gap, 'torpedo', [side * b, -3 * s, AIM[p][k % AIM[p].length] * s + (i % 3 - 1) * 3 * s]]; });
}
function strike(F, s, kind, [x, y, z]) { if (kind === 'bomb') { F.hole(s, { local: [x, y, z], kind: 'deck' }); F.fire(s, { local: [x, y, z], by: 'bomb' }); F.strike(s, { by: 'bomb', local: [x, y, z] }); } else F.hole(s, { local: [x, 1.6, z], kind: 'underwater' }); }
/** 船的姿態 → 單位的位置與轉向 */
const Q = new T.Quaternion(), QX = new T.Quaternion(), QZ = new T.Quaternion(), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
export const place = (u, p, yaw) => { u.rot = Q.setFromAxisAngle(Y, yaw).multiply(QX.setFromAxisAngle(X, p.trim)).multiply(QZ.setFromAxisAngle(Z, -p.heel)).toArray(); u.pos[1] = -p.sink; };

/**
 * @param {{ canvas: HTMLCanvasElement, base: URL | string, limits: any, ships: Record<string, any>, tier?: string, night?: boolean, sea?: number, fxOff?: boolean, asset?: (f: string) => string, spawn?: () => any, depth?: number }} o
 * `ships`：代號 → { row 產物清單, hull, sink, size }；`row` 沒有就是一個方塊
 */
export async function stage(o) {
  const notes = [], note = (w, d) => notes.push(`${w}：${typeof d === 'string' ? d : d?.why ?? d?.message ?? ''}`), D = await data(o.base), b = battle({ env: { time: '10:00', sea: o.sea ?? 3, visibilityKm: 40, wind: [[0, 1.2, 7]], cloud: { cover: 0.3, baseM: 1500, topM: 2600, holes: 0 }, ...(o.night ? NIGHT : {}) } });
  const units = new Map(), snap = { step: 0, t: 0, rate: 1, units, shots: new Map(), areas: [], player: { unit: null, target: null } }, tier = o.tier && o.tier !== 'auto' ? o.tier : 'unlimited', lib = o.lib ?? {};
  const kit = makeWorld({ terrain: null }), world = kit.create({ ...b, step: () => Math.round(snap.t * 60) }), view = makeWorldView({ kit, setup: b.setup, rings: o.limits.view.sceneRings, tier });
  const look = makeLook({ body: id => o.ships[id]?.hull, lib: id => lib[id], wind: () => ({ x: 6, y: 0, z: -3 }) });
  const base = openBase({ canvas: o.canvas, limits: o.limits, tier: o.tier ?? 'auto', look, catalog: { row: id => o.ships[id]?.row ?? new Promise(() => {}), size: id => o.ships[id]?.size ?? [20, 20, 120] }, asset: o.asset ?? (f => `assets/${f}`), sounds: RECIPES, note });
  const surface = () => 0, ground = () => -(o.depth ?? 400), wind = (x, y, z, out) => world.wind(x, y, z, out); base.world({ object: view.object, light: view.light, shared: view.shared, frame() {}, bytes: view.bytes, restore: async () => {}, dispose: () => view.dispose() }, { surface, ground });
  const fx = o.fxOff ? null : makeFx({ scene: base.scene, ...D, unit: () => ({ class: 'ship' }), hull: id => o.ships[id]?.hull ?? { size: { lo: [-9, -5, -60], hi: [9, 18, 60] }, points: {}, zones: [] }, surface, ground, wind, fog: base.view.fog, shared: view.shared, gl: base.view.renderer, light: view.light, lamps: base.lamps, sound: base.sound, shake: (s, i, d) => base.camera.shake(s, i, d), tier: o.limits.view.tiers[tier].fx, world: () => null, ledger: base.ledger, sheet: async f => { const r = await fetch(new URL(`packs/common/fx/tex/${f}`, o.base)); if (!r.ok) throw Error(`拿不到 ${f}`); return r.arrayBuffer(); }, note });
  const flood = makeFlood(), sink = makeSink({ base, look, sinkOf: id => o.ships[id]?.sink ?? null, size: id => o.ships[id]?.size, body: id => o.ships[id]?.hull, play: fx ? (id, at, x) => fx.play(id, at, x) : undefined, water: o.still ? undefined : p => fx?.water?.push(p, stood), solid: { surface, ground }, note, spawn: o.spawn, file: async n => { const r = await fetch((o.asset ?? (f => `assets/${f}`))(n)); if (!r.ok) throw Error(`${n} ${r.status}`); return r.arrayBuffer(); } }); sink.warm();
  const seg = base.scope.open('chain').open('seg'), live = new Map(); let had = null, stood = [1e9, 0, 0]; base.phase('demo', 'fight');
  const S = {
    free: null, base, fx, sink, look, notes, snap, units, view, flood, live, eye: { at: [0, 8, 0], yaw: 0.9, pitch: -0.12, far: 330, fov: 60 }, seg, frameMs: 0,
    /** 等模型：'near' 平常層 */ async load(id, tier = 'near') { const got = seg.model(id, tier); if (!o.ships[id]?.row) { await Promise.race([Promise.resolve(got).catch(() => 0), new Promise(r => setTimeout(r, 300))]); return; } await got; const m = base.models.all.get(id), t = performance.now(); while (!m.packs.has('near') && performance.now() - t < 120000) { base.background.pump(); await new Promise(r => setTimeout(r, 30)); } },
    put(id, unit, pos = [0, 0, 0], yaw = 0) { const s = o.ships[unit].sink, u = { id, unit, group: 'g', side: 'b', pos: [...pos], prevPos: [...pos], rot: [0, 0, 0, 1], prevRot: [0, 0, 0, 1], vel: [0, 0, 0], zones: Object.fromEntries((o.ships[unit].hull?.zones ?? []).map(z => [z.zone, { state: 'ok', hpFrac: 1, fire: 0 }])), life: 'ok', rest: null, parts: {}, aux: {} }; units.set(id, u); live.set(id, { s: s ? flood.create(s, o.ships[unit].tuned ?? {}) : null, yaw, due: [], t0: 0 }); place(u, { heel: 0, trim: 0, sink: 0 }, yaw); u.prevRot = u.rot; return u; },
    /** 照打法打，一直算到沉沒中那一刻。`verdict` 沒寫就照沉法共用表判 */
    doom(id, way, verdict) {
      const u = units.get(id), L = live.get(id), p = { heel: 0, trim: 0, sink: 0 }, depth = o.depth ?? 400; let last = [];
      if (L.s) { const news = []; let most = 0; const list = hits(way, o.ships[u.unit].sink); let i = 0; for (let n = 0; n < 420 * flood.hz && L.s.dyingAt < 0; n++) { while (i < list.length && n / flood.hz >= list[i][0] - 1e-9) { strike(flood, L.s, list[i][1], list[i][2]); i++; } flood.step(L.s, depth); news.push(...L.s.news.splice(0)); flood.pose(L.s, p); most = Math.max(most, Math.abs(p.heel)); } last = list; if (L.s.dyingAt < 0) return ''; const a = flood.ahead(L.s, depth), D = 180 / Math.PI; while (!flood.advance(a, 400)); verdict ??= { sinkClass: verdictOf(o.ships[u.unit].sink, list, { heelDeg: p.heel * D, trimDeg: p.trim * D, maxHeelDeg: most * D, news, facts: a.facts }), also: [] }; place(u, p, L.yaw); u.sink = { flood: flood.save(L.s), depth, verdict }; } else u.sink = { verdict: verdict ?? { sinkClass: /^mag/.test(way) ? 'burn-out' : way, also: [] }, depth };
      u.prevPos = [...u.pos]; u.prevRot = u.rot; u.life = 'dying'; for (const h of last) for (const z of o.ships[u.unit].hull?.zones ?? []) if (z.at && Math.abs(z.at[2] - h[2][2]) < 22) u.zones[z.zone] = { state: 'destroyed', hpFrac: 0.1, fire: h[1] === 'bomb' ? 0.8 : 0.35 }; return u.sink.verdict.sinkClass;
    },
    drop() { sink.clear(); fx?.clear(); units.clear(); live.clear(); snap.t += 1; },
    /** 走一格。放映中模擬停住 */
    step(dt = 1 / 60, blind = false) {
      if (!sink.stop) { snap.step += Math.max(1, Math.round(dt * 60)); snap.t += dt; for (const [id, L] of live) { const u = units.get(id); u.prevPos = [...u.pos]; u.prevRot = u.rot; if (L.s && u.life === 'dying') { const p = {}; for (let n = Math.max(1, Math.round(dt * flood.hz)); n > 0; n--) flood.step(L.s, o.depth ?? 400); flood.pose(L.s, p); place(u, p, L.yaw); } } }
      const t0 = performance.now(), f = sink.before({ snap, dt, alpha: 1 }), e = S.eye, cy = Math.cos(e.yaw), sy = Math.sin(e.yaw), cp = Math.cos(e.pitch), sp = Math.sin(e.pitch), pos = [e.at[0] + sy * cp * e.far, Math.max(2.5, e.at[1] - sp * e.far), e.at[2] + cy * cp * e.far];
      const v = base.look(f, S.free ?? sink.camera() ?? { mode: 'fixed', on: { at: pos }, offset: [0, 0, 0], look: { at: e.at }, up: 'world', fovDeg: e.fov, lagSec: 0, cut: true }); had = v; const far = Math.hypot(v.pos[0] - stood[0], v.pos[1] - stood[1], v.pos[2] - stood[2]) > 40; stood = [...v.pos];
      view.frame(f.snap.t, base.view.cam, { env: b.env, areas: b.live.areas, full: far }); sink.draw(f); fx?.light(view.light); fx?.onEvents([], f.snap); fx?.frame(f, v); if (!blind) base.paint(f); S.frameMs = performance.now() - t0; return f;
    },
    get view_() { return had; },
    close() { sink.dispose(); fx?.dispose(); seg.close(); base.close(); view.dispose(); },
  };
  S.step(0.001); for (let i = 0; fx?.stat.loading && i < 2000; i++) { await new Promise(r => setTimeout(r, 5)); S.step(1e-4, true); } return S;
}
