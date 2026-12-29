// 測試用：不開瀏覽器，把整套導演跑起來；聲音、震動、燈都記在清單裡。
import { fileURLToPath } from 'node:url';
import { Scene } from 'three';
import { makeFog } from '../../engine/base/draw/fog.js';
import { makeFx } from '../../engine/fx/index.js';
import { readFx } from '../../tools/fx/table.mjs';
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const DATA = readFx(ROOT);
export const TIERS = { unlimited: { detail: 4, particles: 4000, tris: 155000 }, fine: { detail: 1.5, particles: 1600, tris: 42000 }, standard: { detail: 1, particles: 900, tris: 24000 }, low: { detail: 0.6, particles: 400, tris: 3000 } };
/** 每一種樣子各給一份物理量，照 `when` 填 */
export const doses = spec => [{ name: '', dose: { medium: spec.id.startsWith('splash') || spec.id === 'debris.float' ? 'surface' : 'skin', mat: 'steel' } }, ...Object.entries(spec.looks ?? {}).map(([name, l]) => ({ name, dose: { medium: 'skin', mat: 'steel', ...Object.fromEntries(Object.entries(l.when).map(([k, v]) => [k, v[0]])) } }))];
export function rig(o = {}) {
  const sounds = [], shakes = [], notes = [], lamps = Array.from({ length: 4 }, () => ({ intensity: 0, distance: 0, position: { set(...p) { this.at = p; } }, color: { setRGB(...c) { this.rgb = c; } } }));
  const units = new Map(), shots = new Map(), snap = { step: 0, t: 0, rate: 1, units, shots, areas: [], player: { unit: null, target: null } }, cam = { pos: [0, 30, 260], rot: [0, 0, 0, 1], fovDeg: 55, medium: 'air', nearM: 1, farM: 6e4 };
  const fx = makeFx({ scene: new Scene(), ...DATA, fog: makeFog(), lamps, sound: { play(id, p, k) { const s = { id, ...p, ...k, stopped: false, stop() { s.stopped = true; } }; sounds.push(s); return s; } }, shake: (...a) => shakes.push(a), note: (w, d) => notes.push(d), ...o });
  const r = { fx, snap, cam, sounds, shakes, notes, lamps, units, shots,
    /** 往前走幾秒；`evs` 在第一步交出去 */
    run(sec, evs = [], fps = 60) { const n = Math.round(sec * fps); for (let i = 0; i < n; i++) { snap.step += 60 / fps; snap.t += 1 / fps; fx.onEvents(i ? [] : evs.map(e => ({ step: snap.step, tau: 0.5, class: 'score', ...e })), snap); fx.frame({ snap, dt: 1 / fps, alpha: 1 }, cam); } return r; } };
  fx.frame({ snap, dt: 0, alpha: 1 }, cam); return r;
}
export const impact = (o = {}) => ({ at: [0, 0, 0], vel: [0, -150, -80], normal: [0, 1, 0], chargeKg: 121, weapon: 'bomb', result: 'burst', medium: 'skin', mat: 'steel', depthM: 0, radiusM: 20, seed: 12345, ...o });
