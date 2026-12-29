// 離開一場、等結果、重來這一段：現在該給哪幾顆鍵、說哪一句。純計算；能不能按只問模擬（`why`、`closing`），這裡不自己記。
/** @typedef {import('../public.d.ts').WhyCode} WhyCode */
/** 一顆鍵：`do` 按下去做什麼。leave 離開、now 現在結算、fast 快轉、skip 跳過 @typedef {{ do: 'leave' | 'now' | 'fast' | 'skip', text: string }} LeaveKey */
/** @param {{ closing: { readonly why: string } | null, why: (a: 'tmp.return' | 'tmp.result') => WhyCode, left: boolean, mid: boolean }} o
 *  left＝玩家按過離開；mid＝中間段（這一段沒有自己的輸贏）。回傳 null＝還在打，什麼都不出 @returns {{ text: string, keys: LeaveKey[] } | null} */
export function leaving({ closing, why, left, mid }) {
  const now = why('tmp.result');
  if (now === 'ended') return { text: 'leave.ended', keys: [] };
  if (!left) return null; // 贏了、在補戰果：鍵在提示條，不必換畫面
  if (now === '') return { text: mid ? 'leave.see' : 'leave.wait', keys: [{ do: 'now', text: mid ? 'leave.key.see' : 'leave.key.now' }] };
  if (mid && !closing) return { text: 'leave.mid', keys: [{ do: 'fast', text: 'leave.key.fast' }, { do: 'skip', text: 'leave.key.skip' }] };
  return { text: 'leave.wait', keys: [] };
}

/** 連續失敗幾次以後，把「重來」換成「跳過」 */
const GIVE_UP = 2;
/** 「重來這一段」：連著失敗太多次就多給「跳過」。`skippable`＝那一段准不准跳過（起飛、教學這一類） @param {{ limit?: number }} [o] */
export function makeRetry({ limit = GIVE_UP } = {}) {
  /** @type {Map<string, number>} */
  const lost = new Map();
  return {
    /** @param {string} seg */
    fail(seg) { lost.set(seg, (lost.get(seg) ?? 0) + 1); },
    /** @param {string} seg */
    pass(seg) { lost.delete(seg); },
    /** @param {string} seg @param {boolean} [skippable] @returns {'redo' | 'skip'} */
    offer: (seg, skippable = false) => (skippable && (lost.get(seg) ?? 0) >= limit ? 'skip' : 'redo'),
  };
}
