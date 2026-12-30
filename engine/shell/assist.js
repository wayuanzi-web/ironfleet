// 輔助的起始值：照難度給，玩家改過的優先。座位檔的 `assists` 列出這個座位有哪幾樣，這裡只說一開始開不開。純函式。
/** @typedef {import('../public.d.ts').DifficultyLevel} DifficultyLevel */
const LEVELS = /** @type {const} */ (['easy', 'normal', 'hard']);
/** 開到哪一種難度為止：3＝都開、2＝簡單與普通、1＝只有簡單、0＝要自己開。手冊沒寫起始值的照 2，和同類的「自動拉起」一樣 @type {Readonly<Record<string, number>>} */
const UNTIL = { 'aim.follow': 0, 'strafe.speed': 0, 'torpedo.reliable': 0, 'flak.friendly': 1, 'deck.assist': 3, 'release.hold': 3 };
/** 這個座位的輔助現在各是開還是關 @param {readonly string[]} ids 座位檔列的 @param {DifficultyLevel} level @param {Readonly<Record<string, boolean>>} mine 玩家改過的 @returns {{ id: string, on: boolean }[]} */
export const assistsOf = (ids, level, mine) => ids.map((id) => ({ id, on: mine[id] ?? LEVELS.indexOf(level) < (UNTIL[id] ?? 2) }));
/** 這一段坐的是哪一個座位檔；沒有這個角色是 null @param {any} campaign @param {string} seg @param {string | null} role @param {import('../public.d.ts').Arms} arms @returns {string | null} */
export function seatOf(campaign, seg, role, arms) {
  const r = campaign.segments.find((/** @type {any} */ s) => s.id === seg)?.roles[role ?? '']; if (!r) return null;
  const preset = typeof r.preset === 'string' ? r.preset : r.preset?.[arms]; return preset ? `${r.seat}/${preset}` : null;
}
