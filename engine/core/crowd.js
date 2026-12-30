// 同時咬玩家的有幾個（難度的 `attackers`、`arriveGapSec`，CAP-14）：每一類最多幾個可以對玩家開火，兩群飛機之間隔幾秒。輪到的一直打，停火一陣子就讓出來。
// 只管「對玩家這一個單位開火」；打別人、只是靠近，不受這裡管。
import { slotOf } from './roster.js';
/** @typedef {import('./roster.js').Unit} Unit */
/** @typedef {import('./roster.js').Roster} Roster */
/** 停火幾步就讓出來：一趟掃射拉起來、繞回來前先換別人 */
const LET = 8 * 60;

/** 要存的：輪到的那幾個與上次開火的步數；最近來的那一群飛機、第幾步來的（還沒來過是 -1） */
export const beginCrowd = () => ({ on: /** @type {{ unit: number, at: number }[]} */ ([]), squad: -1, at: -1 });

/** @param {ReturnType<typeof beginCrowd>} C @param {{ R: Roster, skill: import('../public.d.ts').AiSkill, step: () => number }} x */
export function openCrowd(C, { R, skill, step }) {
  const max = /** @type {Record<string, number | undefined>} */ (/** @type {unknown} */ (skill.attackers)), gap = skill.arriveGapSec * 60;
  /** @param {Unit} u */
  function room(u) {
    const kind = slotOf(u.cls), top = max[kind], n = step(); if (top === undefined || C.on.some(h => h.unit === u.id)) return true;
    let used = 0; for (const h of C.on) { const o = R.by(h.unit); if (n - h.at <= LET && R.able(o) && slotOf(o.cls) === kind) used++; } if (used >= top) return false;
    return kind !== 'air' || u.group === C.squad || C.at < 0 || n - C.at >= gap;
  }
  return {
    /** 還沒輪到：給電腦駕駛看，可以先在外面繞 @param {Unit} u */ waits: u => !room(u),
    /** 要對玩家開火：輪得到就記下來，回可不可以 @param {Unit} u */
    ask(u) {
      const n = step(), h = C.on.find(o => o.unit === u.id); if (h && n - h.at <= LET) { h.at = n; return true; }
      C.on = C.on.filter(o => n - o.at <= LET && R.able(R.by(o.unit))); if (!room(u)) return false;
      if (max[slotOf(u.cls)] !== undefined) C.on.push({ unit: u.id, at: n }); if (slotOf(u.cls) === 'air' && u.group !== C.squad) { C.squad = u.group; C.at = n; } return true;
    },
    /** 玩家換了一架：全部重來 */ clear() { C.on = []; C.squad = -1; C.at = -1; },
  };
}
