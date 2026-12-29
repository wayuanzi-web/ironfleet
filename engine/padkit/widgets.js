// 座位包與玩法零件用 `api.widget(種類, 參數)` 要得到的零件：哪些能要、一定要給什麼。參數的意思在說明頁「零件」那張表。
/** 種類 → 一定要有的參數。沒列在這裡的就是要不到 @type {Readonly<Record<string, readonly string[]>>} */
export const WIDGETS = {
  reticle: [], lead: ['at'], odds: ['text'], path: ['kind', 'points'], weaponCam: ['mode'], scope: ['on'], tape: ['marks'], map: [], stat: ['cells'], danger: ['from'], bar: ['text', 'have', 'need'], ruler: ['value', 'from', 'to'],
  tag: ['which'], marks: [], prompt: ['text', 'priority'], key: ['cell'], haptic: ['kind'],
};
/** 座位檔與版面檔已經決定的，不另外要 */
const BUILT_IN = ['layout', 'segment', 'stick', 'slider', 'helm', 'look', 'input', 'phase'];
/** 之後的工作才做 */
const LATER = ['aimDrag', 'choice', 'factCard', 'cards', 'cineBar', 'passBar', 'rangeArc', 'waveBar', 'combo'];

/** 參數不合就丟例外（程式錯） @param {string} kind @param {import('../public.d.ts').Json} params @returns {Record<string, any>} */
export function checkWidget(kind, params) {
  if (BUILT_IN.includes(kind)) throw new Error(`零件 ${kind} 由座位檔與版面檔決定，不必另外要`);
  if (LATER.includes(kind)) throw new Error(`零件 ${kind} 還沒做`);
  const need = WIDGETS[kind];
  if (!need) throw new Error(`沒有 ${kind} 這種零件`);
  if (typeof params !== 'object' || params === null || Array.isArray(params)) throw new Error(`零件 ${kind}：參數要是物件`);
  const miss = need.filter((k) => !(k in params));
  if (miss.length) throw new Error(`零件 ${kind}：少了 ${miss.join('、')}`);
  return /** @type {Record<string, any>} */ (params);
}
