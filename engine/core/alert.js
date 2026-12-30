// 警戒：每隊一格 `unaware` → `suspicious` → `alert`。看到、聽到、挨打往上升；安靜夠久退一級，警戒過的最低退到 `suspicious`。只影響多久反應過來，命令照走。
/** @typedef {import('./roster.js').Squad} Squad */
const STEPS = /** @type {const} */ (['unaware', 'suspicious', 'alert']), CALM = 120 * 60;
/** 聽得到多遠的爆炸（公尺） */
export const HEAR_M = 8000;
/** 升到至少這一級；同一級也算一次刺激。回傳有沒有變 @param {Squad} q @param {'suspicious' | 'alert'} to @param {number} step */
export function stir(q, to, step) { q.stirred = step; if (to === 'alert') q.wary = true; if (STEPS.indexOf(/** @type {any} */ (q.alert)) >= STEPS.indexOf(to)) return false; q.alert = to; return true; }
/** 安靜 120 秒退一級 @param {Squad} q @param {number} step @returns {boolean} 有沒有變 */
export function calm(q, step) {
  if (q.alert === 'unaware' || step - q.stirred < CALM) return false; q.stirred = step; if (q.alert === 'alert') { q.wary = true; q.alert = 'suspicious'; return true; } if (q.wary) return false; q.alert = 'unaware'; return true;
}
