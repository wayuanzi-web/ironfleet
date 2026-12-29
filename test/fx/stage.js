// 展示頁與瀏覽器測試共用的舞台：真的底座、真的海與地，效果一個一個演。船與飛機是方塊替身。
import * as T from 'three';
import { openBase } from '../../engine/base/index.js';
import { makeWorld } from '../../engine/world/index.js';
import { makeWorldView } from '../../engine/world/draw/index.js';
import { battle, island } from '../../engine/world/test/island.js';
import { makeFx, RECIPES } from '../../engine/fx/index.js';

export const json = async f => { const r = await fetch(f); if (!r.ok) throw new Error(`拿不到 ${f}`); return r.json(); };
/** 測試開 repo 裡的檔，展示頁開打包好的一張表 */
export async function data(base) { try { return await json(new URL('fx-table.json', base)); } catch { const ids = await json(new URL('fx-ids.json', base)), dir = new URL('packs/common/fx/', base); return { table: Object.fromEntries(await Promise.all(ids.map(async id => [id, await json(new URL(`${id}/fx.json`, dir))]))), defaults: await json(new URL('defaults.json', dir)), scale: await json(new URL('scale.json', dir)) }; } }
const NIGHT = { time: '22:00', moon: 0.6 };

/** 一艘方塊船：給效果當背景，也提供分區與點 */
export const SHIP = { unit: { class: 'ship' }, hull: { size: { lo: [-11, -7, -95], hi: [11, 24, 95] }, cuts: { mid: { z: 0 } }, muzzles: { a: { at: [0, 11, -62], dir: [0, 0.1, -1] } }, points: { fire_mid: { at: [0, 13, 12], dir: [0, 1, 0], sizeM: 7, zone: 'mid' }, fire_bow: { at: [0, 9, -50], dir: [0, 1, 0], sizeM: 6, zone: 'gun-1' }, smoke_mid: { at: [0, 20, 0], dir: [0, 1, 0], sizeM: 4, zone: 'mid' }, fire_aft: { at: [0, 9, 55], dir: [0, 1, 0], sizeM: 6, zone: 'aft' } }, zones: [{ zone: 'mid', kind: 'hull', at: [0, 5, 12] }, { zone: 'gun-1', kind: 'turret', at: [0, 9, -50] }, { zone: 'aft', kind: 'hull', at: [0, 5, 55] }, { zone: 'mag-1', kind: 'magazine', at: [0, 2, -40] }] } };
export const PLANE = { unit: { class: 'air', massKg: 4000 }, hull: { size: { lo: [-6, -1, -5], hi: [6, 2, 5] }, points: { fire_nose: { at: [0, 0, -3], dir: [0, 1, 0], sizeM: 1.4, zone: 'nose' } }, zones: [{ zone: 'nose', kind: 'engine', at: [0, 0, -3] }] } };
const paint = c => new T.MeshStandardMaterial({ color: c, roughness: 0.75 });
function boxes(list, fog, color) { const g = new T.Group(), m = fog.patch(paint(color)); for (const [w, h, d, x, y, z] of list) { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); } return g; }
export const shipMesh = fog => boxes([[21, 11, 170, 0, 2, 0], [12, 10, 12, 0, 4, -89], [13, 7, 55, 0, 11, 8], [8, 14, 15, 0, 19, -14], [6, 11, 9, 0, 19, 12], [11, 5, 14, 0, 9.5, -50], [11, 5, 14, 0, 9.5, 58]], fog, 0x6f7780);
export const planeMesh = fog => boxes([[1.6, 1.6, 10, 0, 0, 0], [12, 0.3, 2.4, 0, 0, -1], [4, 0.2, 1.4, 0, 0.3, 4.3], [0.2, 1.8, 1.4, 0, 1, 4.3]], fog, 0x5c6a54);

/** @param {{ canvas: HTMLCanvasElement, base: URL | string, limits: any, tier?: string, land?: boolean, night?: boolean, sea?: number, calm?: () => boolean, fxOff?: boolean, noise?: any, cloud?: any, env?: any, still?: () => boolean, shake?: () => boolean, puffs?: boolean }} o `env`＝直接蓋過天候（時刻、風、能見度）；`still`＝設定裡「晃動少一點」；`shake`＝鏡頭晃動要不要降到一成（沒寫就跟著 `calm`）；`puffs`＝火球不用貼圖序列，並排比較用 */
export async function stage(o) {
  const D = await data(o.base), notes = [], b = battle({ env: { time: '10:00', sea: 3, visibilityKm: 40, wind: [[0, 1.2, 7]], cloud: { cover: 0.3, baseM: 1500, topM: 2600, holes: 0 }, ...(o.night ? NIGHT : {}), ...(o.sea !== undefined ? { sea: o.sea } : {}), ...(o.cloud !== undefined ? { cloud: o.cloud } : {}), ...o.env } });
  const kit = makeWorld({ terrain: o.land ? island() : null }), world = kit.create({ ...b, step: () => Math.round(snap.t * 60) }), view = makeWorldView({ kit, setup: b.setup, rings: o.limits.view.sceneRings, tier: o.tier && o.tier !== 'auto' ? o.tier : 'unlimited' }); let stood = [1e9, 0, 0];
  const base = openBase({ canvas: o.canvas, limits: o.limits, tier: o.tier ?? 'auto', catalog: { row: () => undefined, size: () => [2, 2, 2] }, asset: f => f, sounds: RECIPES, calm: o.shake ?? o.calm, note: (w, d) => notes.push(`${w}：${typeof d === 'string' ? d : d?.why ?? d?.message ?? ''}`) });
  const units = new Map(), shots = new Map(), snap = { step: 0, t: 0, rate: 1, units, shots, areas: [], player: { unit: null, target: null } }, empty = { ...snap, units: new Map(), shots: new Map() }, meshes = new Map(), info = { 'demo.ship': SHIP, 'demo.plane': PLANE };
  const surface = () => 0, ground = (x, z) => (o.land ? world.height(x, z) : -200); base.world({ object: view.object, light: view.light, frame() {}, bytes: view.bytes, restore: async () => {}, dispose: () => view.dispose() }, { surface, ground });
  const q = o.limits.view.tiers[!o.tier || o.tier === 'auto' ? 'unlimited' : o.tier].fx;
  const live = { fires: [], slicks: [], wrecks: [] }, weapons = { 'demo.bomb': { class: 'bomb', chargeKg: 240, massKg: 450 }, 'demo.gun': { class: 'gun', calMm: 20, chargeKg: 0 }, 'demo.fish': { class: 'torpedo', chargeKg: 270 }, 'demo.dart': { class: 'missile', chargeKg: 100, massKg: 500 } };
  const fx = o.fxOff ? null : makeFx({ scene: base.scene, ...D, unit: id => info[id]?.unit, hull: id => info[id]?.hull, weapon: id => weapons[id], surface, ground, wind: (x, y, z, out) => world.wind(x, y, z, out), fog: base.view.fog, shared: view.shared, gl: base.view.renderer, light: view.light, lamps: base.lamps, sound: base.sound, shake: (s, i, d) => base.camera.shake(s, i, d), calm: () => ({ flash: !!o.calm?.(), shake: !!o.still?.() }), tier: q, world: () => live, ledger: base.ledger, noise: o.noise, sheet: o.puffs ? undefined : async f => { const r = await fetch(new URL(`packs/common/fx/tex/${f}`, o.base)); if (!r.ok) throw new Error(`拿不到 ${f}`); return r.arrayBuffer(); }, note: (w, d) => notes.push(`${w}：${d}`) });
  base.phase('demo', 'fight');
  const S = {
    base, fx, snap, view, world, notes, units, shots, D, live, ground, tier: q, eye: { at: [0, 8, 0], yaw: 0.5, pitch: -0.12, far: 150, fov: 55 },
    /** 擺一台；`kind` 是 ship 或 plane */
    put(id, kind, pos, yaw = 0, vel = [0, 0, 0]) { const rot = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw).toArray(), m = (kind === 'ship' ? shipMesh : planeMesh)(base.view.fog); base.scene.add(m); meshes.set(id, m); const u = { id, unit: `demo.${kind}`, pos: [...pos], prevPos: [...pos], rot, prevRot: rot, vel, zones: Object.fromEntries((kind === 'ship' ? SHIP : PLANE).hull.zones.map(z => [z.zone, { state: 'ok', hpFrac: 1, fire: 0 }])), life: 'ok', rest: null, parts: {}, aux: {} }; units.set(id, u); return u; },
    drop(id) { const m = meshes.get(id); if (m) base.scene.remove(m); meshes.delete(id); units.delete(id); },
    /** 走一格。`sec`＝這一格幾秒（模擬時間）；`blind`＝只算不畫，拍照前快轉用。鏡頭跳開超過 40 公尺就一次把地面補齊 */
    step(sec = 1 / 60, evs = [], real = Math.min(0.1, sec), blind = false) {
      const n = Math.max(1, Math.round(sec * 60)); snap.step += n; snap.t += sec; for (const u of units.values()) { u.prevPos = [...u.pos]; for (let i = 0; i < 3; i++) u.pos[i] += u.vel[i] * sec; const m = meshes.get(u.id); if (m) { m.position.fromArray(u.pos); m.quaternion.fromArray(u.rot); } } for (const s of shots.values()) for (let i = 0; i < 3; i++) s.pos[i] += s.vel[i] * sec;
      const e = S.eye, cy = Math.cos(e.yaw), sy = Math.sin(e.yaw), cp = Math.cos(e.pitch), sp = Math.sin(e.pitch), pos = [e.at[0] + sy * cp * e.far, e.at[1] - sp * e.far, e.at[2] + cy * cp * e.far]; pos[1] = Math.max(pos[1], ground(pos[0], pos[2]) + 2, 2.5);
      empty.step = snap.step; empty.t = snap.t; const f = { snap: empty, dt: real, alpha: 1 }, v = base.look(f, { mode: 'fixed', on: { at: pos }, offset: [0, 0, 0], look: { at: e.at }, up: 'world', fovDeg: e.fov, lagSec: 0, cut: true });
      const far = Math.hypot(pos[0] - stood[0], pos[1] - stood[1], pos[2] - stood[2]) > 40; stood = pos; view.frame(snap.t, base.view.cam, { env: b.env, areas: b.live.areas, full: far }); fx?.light(view.light); fx?.onEvents(evs.map(x => ({ step: snap.step, tau: 1, class: 'score', ...x })), snap); fx?.frame({ snap, dt: real, alpha: 1 }, v); if (!blind) base.paint(f);
    },
    close() { fx?.dispose(); base.close(); view.dispose(); },
  };
  S.step(0.001); while (fx?.stat.loading) { await new Promise(r => setTimeout(r, 5)); S.step(1 / 60, [], 0, true); } return S;
}
