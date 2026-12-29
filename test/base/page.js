// 測試頁這一邊：開一個底座，擺幾台假的單位，一格一格往前走。
import { openBase } from '/engine/base/index.js';
import * as T from 'three';
export { T };
const yawQuat = y => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), y).toArray();
export const next = () => new Promise(r => requestAnimationFrame(() => r()));
export const until = async (ok, ms = 8000) => { const t = performance.now(); while (!ok()) { if (performance.now() - t > ms) return false; await next(); } return true; };
export async function rig({ rows, tier = 'auto', limits = v => v, life, ...o }) {
  const L = limits(await (await fetch('/docs/plans/09-samples/limits.view.json')).json()), notes = [], says = [], saves = [];
  const base = openBase({ canvas: document.getElementById('c'), limits: L, tier, catalog: { row: id => rows[id], size: () => [20, 16, 120] }, asset: f => `/assets/${f}`, note: (w, d) => notes.push(`${w}:${d?.why || d?.message || ''}`),
    life: { say: (s, n) => says.push(n ? s + n : s), save: w => { saves.push(w); }, reload: () => says.push('reload'), ...life }, ...o });
  const sea = new T.Mesh(new T.PlaneGeometry(80000, 80000).rotateX(-Math.PI / 2), base.view.fog.patch(new T.MeshStandardMaterial({ color: 0x103050 }))); sea.position.y = -1; sea.receiveShadow = true;
  let restored = 0; const world = { object: sea, light: { sunDir: [0.4, 0.8, 0.4], sunColor: [1, 1, 1], sunPower: 1, skyUp: [0.4, 0.5, 0.6], skyDown: [0.1, 0.1, 0.1], fog: { color: [0.6, 0.7, 0.8], layers: [{ density: 2e-5, topM: 2000 }] }, night: 0 }, frame() {}, bytes: () => 0, restore() { restored++; }, dispose() {} };
  const units = new Map(), snap = { step: 0, t: 0, rate: 1, units, shots: new Map(), player: { unit: 1, target: null } }, f = { snap, dt: 1 / 60, alpha: 1 };
  const add = (id, unit, pos, yaw = 0, parts = {}) => { const q = yawQuat(yaw); units.set(id, { id, unit, group: `g${id}`, side: 'a', pos, rot: q, vel: [0, 0, 0], prevPos: pos, prevRot: q, parts, zones: {}, aux: {}, life: 'ok' }); };
  const r = { base, notes, says, saves, units, snap, world, add, get restored() { return restored; }, worst: 0, times: [],
    intent: { mode: 'orbit', on: { unit: 1 }, offset: [0, 30, 160], look: { yaw: 0.6, pitch: -0.15 }, up: 'world', fovDeg: 60, lagSec: 0 },
    step(x = {}) { snap.step++; snap.t += 1 / 60; const t = performance.now(); base.look(f, { ...r.intent, ...x }); base.paint(f); const d = performance.now() - t; r.times.push(d); r.worst = Math.max(r.worst, d); },
    async run(n, x) { for (let i = 0; i < n; i++) { r.step(x); await next(); } },
    /** 畫面縮成 32×18 的顏色 */
    look(x) { r.step({ cut: true, ...x }); const g = document.createElement('canvas'); g.width = 32; g.height = 18; const c = g.getContext('2d'); c.drawImage(document.getElementById('c'), 0, 0, 32, 18); return [...c.getImageData(0, 0, 32, 18).data]; },
    info: () => ({ ...base.view.renderer.info.memory, programs: base.view.renderer.info.programs.length }),
  };
  return r;
}
/** 兩張小圖平均差多少（0–255） */
export const apart = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
