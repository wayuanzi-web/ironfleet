// 設定的預設值與升級。加一格：這裡給預設值；改一格的意思：`UP` 加一條，舊的才升得上來。
import { plain } from './text.js';
/** @typedef {import('../public.d.ts').Settings} Settings */
/** 全新的手機：自動、畫質優先、經典版面 @type {Settings} */
export const DEFAULTS = {
  v: 1,
  control: {
    airLayout: 'classic', airInput: 'stick', stickAt: 'finger', turnFeel: 'arcade', mirror: false, gunDrag: 'by-unit', gunRelease: 'by-role', holdToToggle: false, autoNextTarget: true,
    sens: { stick: 'mid', look: 'mid', scope: 'mid', turret: 'mid', tilt: 'mid' }, invert: { pitch: false, look: false, tilt: false },
  },
  assist: {}, hints: 'by-difficulty',
  view: { quality: 'auto', prefer: 'quality', font: 'l', units: 'metric', night: 'mid', weaponCam: 'pip', killSlow: true, sinkCine: 'full' },
  access: { lessFlash: 'system', lessShake: 'system', colorBlind: false, haptic: true, soundText: false },
  volume: { music: 2, sfx: 3, alert: 3, voice: 3 },
  data: { saver: false },
};
/** 舊版 → 下一版。鍵是舊的版號 @type {Record<number, (old: any) => any>} */
export const UP = {};
/** @param {any} v @param {number} to @param {Record<number, (old: any) => any>} steps @returns {any} 升不上來是 null */
export function lift(v, to, steps) {
  if (!plain(v) || !Number.isInteger(v.v) || v.v > to) return null;
  while (v.v < to) { const f = steps[v.v]; if (!f) return null; v = { ...f(v), v: v.v + 1 }; }
  return v;
}
/** 型別不合的那一格退回預設；不認得的留著（可能是新版寫的，不要弄丟） @param {any} base @param {any} got @returns {any} */
export function mend(base, got) {
  if (plain(base)) { if (!plain(got)) return base; const o = { ...got }; for (const k of Object.keys(base)) o[k] = mend(base[k], got[k]); return o; }
  return got === undefined || (typeof got !== typeof base && !(base === 'system' && typeof got === 'boolean')) ? base : got;
}
/** @param {any} saved @returns {Settings} */
export const complete = saved => mend(DEFAULTS, lift(saved, 1, UP) || {});
