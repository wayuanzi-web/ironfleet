// 面板的入口：設定、暫停、結算、載入、問一題、回報、按鍵圖、成績四格。首頁也用得到，所以不需要座位、不需要仗。
import { makeKit } from './kit.js';
import { openSettings } from './settings.js';
import { keymap } from './keymap.js';
import * as P from './play.js';

/** @param {{ root: HTMLElement, data: import('../index.js').PadData, settings: () => import('../../public.d.ts').Settings, onMiss?: (what: string) => void }} o settings 每次都問一次，改了不用再通知 */
export function openPanels(o) {
  const kit = makeKit(o);
  /** @template {any[]} A @template T @param {(kit: import('./kit.js').Kit, ...a: A) => T} f @returns {(...a: A) => T} */
  const on = (f) => (...a) => { kit.restyle(); return f(kit, ...a); };
  return {
    settings: on(openSettings), loading: on(P.openLoading), pause: on(P.openPause), ask: on(P.ask), lost: on(P.askLost), leaving: on(P.leaveBar), result: on(P.openResult), report: on(P.openReport), countdown: on(P.countdown),
    keymap: on(keymap), cells: on((k, /** @type {import('../../public.d.ts').ScoreCellsParams} */ p) => k.cells(p)), choiceRow: on((k, /** @type {Parameters<typeof k.choiceRow>[0]} */ p) => k.choiceRow(p)),
    /** 給別的畫面用同一套按鈕與面板 */
    kit,
    /** 有沒有開著的：開著時按鍵不收（`pad.active(false)`） */
    get open() { return kit.top !== null; },
    close: () => kit.close(),
  };
}
/** @typedef {ReturnType<typeof openPanels>} Panels */
