// 內插：畫面在上一步與這一步之間的位置。只讀快照、不寫回。
import { Matrix4, Quaternion, Vector3 } from 'three';
/** @typedef {import('../../public.d.ts').Snapshot} Snapshot */
/** @typedef {{ pos: Vector3, rot: Quaternion, vel: Vector3, unit: string, group: string, parts: Record<string, number>, mat: Matrix4, seen: number, life: string }} Pose */
const A = new Vector3(), Q = new Quaternion();
const ONE = new Vector3(1, 1, 1);
/** 一步之內不可能走這麼遠：是換位置，不是移動，不要滑過去 @param {number} speed @param {number} stepSec */
const jump = (speed, stepSec) => 20 + speed * stepSec * 4;
/** `parts` 裡多放的一格：這一根軸現在看起來轉多快（每秒幾弧度，乘過時間倍率）。節點名字不會有 `/`，不會撞名。還不知道的是 `NaN` @param {string} axis */
export const spinKey = axis => `${axis}/s`;

export function makePoses() {
  /** @type {Map<number, Pose>} */
  const units = new Map();
  /** @type {Map<number, { pos: Vector3, vel: Vector3, weapon: string, seen: number }>} */
  const shots = new Map();
  /** 會動的部位沒有「上一步」，自己記；`gap`＝這兩筆隔幾步，0＝只看過一步 @type {Map<number, { step: number, gap: number, was: Record<string, number>, now: Record<string, number> }>} */
  const parts = new Map();
  let tick = 0;
  return {
    units, shots,
    /** @param {Snapshot} snap @param {number} alpha @param {number} stepSec @param {(unit: string) => ReadonlySet<string> | null} [spins] 這一型有哪幾根軸轉快了要換成轉盤：角度是累計的，不折成短的那一邊 */
    update(snap, alpha, stepSec, spins) {
      tick++;
      for (const u of snap.units.values()) {
        let p = units.get(u.id);
        if (!p) units.set(u.id, p = { pos: new Vector3(), rot: new Quaternion(), vel: new Vector3(), unit: u.unit, group: u.group, parts: {}, mat: new Matrix4(), seen: 0, life: u.life });
        p.unit = u.unit; p.seen = tick; p.life = u.life; p.vel.fromArray(u.vel);
        p.pos.fromArray(u.pos); p.rot.fromArray(u.rot);
        A.fromArray(u.prevPos);
        if (A.distanceTo(p.pos) <= jump(p.vel.length(), stepSec)) { p.pos.lerpVectors(A, p.pos, alpha); Q.fromArray(u.prevRot); p.rot.copy(Q.slerp(p.rot, alpha)); }
        let k = parts.get(u.id);
        if (!k) parts.set(u.id, k = { step: snap.step, gap: 0, was: { ...u.parts }, now: { ...u.parts } });
        if (k.step !== snap.step) { const t = k.was; k.was = k.now; k.now = t; k.gap = Math.max(0, snap.step - k.step); k.step = snap.step; for (const n in u.parts) k.now[n] = u.parts[n]; }
        for (const n in k.now) { const a = k.was[n] ?? k.now[n]; let d = k.now[n] - a; if (Math.abs(d) > Math.PI) d -= Math.sign(d) * 2 * Math.PI; p.parts[n] = a + d * alpha; }
        for (const n of spins?.(u.unit) || []) if (n in k.now) {
          const key = spinKey(n), d = k.gap && n in k.was ? (k.now[n] - k.was[n]) / k.gap : NaN; // 一步轉多少
          p.parts[n] = k.now[n] - (d || 0) * (1 - alpha);
          if (Number.isNaN(d)) p.parts[key] = snap.rate === 0 ? 0 : p.parts[key] ?? NaN; // 剛進場、剛讀檔：停著就畫槳葉，不然等下一步知道了再畫，不要先閃一格錯的
          else if (snap.rate !== 0 || !(p.parts[key] >= 0)) p.parts[key] = Math.abs(d) / stepSec * (snap.rate || 1); // 停住的時候留著停住以前那個樣子
        }
        p.mat.compose(p.pos, p.rot, ONE);
      }
      for (const s of snap.shots.values()) {
        let p = shots.get(s.id);
        if (!p) shots.set(s.id, p = { pos: new Vector3(), vel: new Vector3(), weapon: s.weapon, seen: 0 });
        p.seen = tick; p.vel.fromArray(s.vel); p.pos.fromArray(s.pos).addScaledVector(p.vel, -stepSec * (1 - alpha));
      }
      for (const [id, p] of units) if (p.seen !== tick) { units.delete(id); parts.delete(id); }
      for (const [id, p] of shots) if (p.seen !== tick) shots.delete(id);
    },
    clear() { units.clear(); shots.clear(); parts.clear(); },
  };
}
