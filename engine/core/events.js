// 事件。`score`（記分、條件、結算、重播比對用）永遠不丟；`show`（只給表現）一步超過上限就丟，先丟和玩家無關的。丟了不影響模擬：條件不讀事件，讀核心自己的紀錄。
/** @typedef {import('../public.d.ts').SimEvent} SimEvent */
/** @typedef {import('../public.d.ts').EventKind} EventKind */

const SHOW = new Set(['fire-level', 'submerge']);
/** 倍率、坐進離開是外面的動作，不是模擬算出來的：另用一段編號，模擬事件的編號才不會因為快轉而不同 */
const OUTSIDE = new Set(['rate']), OUTSIDE_FROM = 2 ** 30;

/** @param {number} showMax 每步最多幾筆 show */
export function eventLog(showMax) {
  /** 這一步的 @type {any[]} */ let now = [];
  /** 等外殼取走的 @type {any[]} */ let out = [];
  /** 這一步算到一半時外面的動作（撞見敵人，快轉收回來）；不交給玩法零件，排在這一步的後面 @type {any[]} */ let aside = [];
  return {
    /** 還沒封存的，給玩法零件逐件看 */ now: () => now,
    /**
     * 發一件。`mine`＝玩家打出來的，不丟
     * @param {{ event: number, outside: number }} ids @param {number} step @param {EventKind} kind @param {any} data @param {any} [more] 其他共同欄位 @param {boolean} [mine]
     */
    emit(ids, step, kind, data, more = {}, mine = false) {
      const { tau = 0, class: cls, ...rest } = more, side = OUTSIDE.has(kind);
      const e = { id: side ? OUTSIDE_FROM + ids.outside++ : ids.event++, step, tau, class: cls ?? (SHOW.has(kind) ? 'show' : 'score'), kind, ...rest, data };
      if (e.class === 'show') Object.defineProperty(e, 'keep', { value: mine || !!rest.hand, enumerable: false });
      if (e.impact) e.impact = { ...e.impact, seed: (Math.imul(e.id, 0x9e3779b1) >>> 0) % 0x7fffffff };
      if (!side) now.push(e); else if (now.length) aside.push(e); else out.push(e);
      return e;
    },
    /** 一步做完：超過上限的 show 丟掉，其餘排給外殼。回傳丟了幾筆 */
    seal() {
      let n = 0; for (const e of now) if (e.class === 'show') n++;
      let over = n - showMax, lost = 0;
      if (over > 0) for (const keep of [false, true]) for (let i = now.length - 1; i >= 0 && over > 0; i--) if (now[i].class === 'show' && now[i].keep === keep && !keep) { now.splice(i, 1); over--; lost++; }
      for (const e of now) out.push(e); for (const e of aside) out.push(e);
      now = []; aside = [];
      return lost;
    },
    /** @returns {readonly SimEvent[]} */
    drain() { const l = out; out = []; return l; },
    /** 沒人取的時候（快跑）不留 */ forget() { out = []; },
  };
}
