// 模擬的事件 → 提示條那一句。只挑「流程」的：回報、打光了、可以看結算、快出界、玩家沒了；打鬥的那些由座位與特效演。
/** @typedef {import('../public.d.ts').SimEvent} SimEvent */
/** @typedef {import('../public.d.ts').BattleSetup} BattleSetup */
/** @typedef {import('../public.d.ts').Prompt} Prompt */
/** 打光以後那一種做法給哪一顆鍵；沒列的不給鍵 */
const KEYS = /** @type {Record<string, 'tmp.return' | 'tmp.retry' | 'tmp.result'>} */ ({ return: 'tmp.return', retry: 'tmp.retry', finish: 'tmp.result' });
/** 收場的鍵由外殼收：返航、結算是同一件「離開」 */
export const CLOSING = /** @type {const} */ (['tmp.return', 'tmp.result', 'tmp.retry']);

/** @param {SimEvent} e @param {BattleSetup} setup @param {number | null} me 玩家現在的單位 @returns {Prompt | null} */
export function cueOf(e, setup, me) {
  switch (e.kind) {
    case 'report': return { text: e.data.text, args: e.data.args, priority: e.data.priority };
    case 'end-ask': return { text: 'hint.ask', priority: 2, tmp: 'tmp.result' };
    case 'dry': {
      if (e.who !== undefined && e.who !== me) return null;
      const role = /** @type {{ onDry?: { do: string, text?: string } | readonly { do: string, text?: string }[] } | undefined} */ (/** @type {unknown} */ (setup.roles.find((/** @type {any} */ r) => r.id === setup.player?.role)));
      const how = [role?.onDry ?? []].flat().find((x) => x.do === e.data.do), tmp = KEYS[e.data.do];
      return { text: how?.text ?? `dry.${e.data.do}`, priority: 2, ...(tmp && { tmp }) };
    }
    case 'bounds-warn': return e.who === undefined || e.who === me ? { text: `hint.bounds.${e.data.level}`, priority: e.data.level === 'warn' ? 4 : 1 } : null;
    case 'player-lost': return { text: `hint.lost.${e.data.next}`, args: { t: Math.round(e.data.afterSteps / 60) }, priority: 1 };
    default: return null;
  }
}
