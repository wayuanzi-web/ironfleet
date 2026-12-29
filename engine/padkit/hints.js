// 提示條：一次一句。1 立刻會死 → 2 按了不能用的原因 → 3 教學 → 4 戰況與建議；高的蓋掉低的，低的不補播。純邏輯，時間由外面給。
/** @typedef {import('../public.d.ts').Prompt} Prompt */
/** @typedef {{ p: Prompt, from: number, to: number }} Line */
const MERGE = 2; // 同一句幾秒內再來＝換數字，不重新跳出
const HOLD = 1; // 同一級的新句子，要等前一句至少看得到幾秒
const TMP_GUARD = 0.5; // 臨時鍵出現多久以後才收

/** @param {() => 'full' | 'brief' | 'alert'} level 提示多寡 */
export function makeHints(level) {
  /** @type {Line | null} */
  let now = null;
  /** @type {Prompt | null} */
  let next = null;
  /** 帶臨時鍵的那一句：一直留到收回 @type {{p: Prompt, from: number} | null} */
  let standing = null;
  /** @type {Map<string, number>} */
  const seen = new Map();
  const secs = (/** @type {Prompt} */ p) => p.sec ?? (p.priority === 1 ? 2 : 4);
  /** @param {Prompt} p @param {number} t */
  const show = (p, t) => { now = { p, from: t, to: t + secs(p) }; seen.set(p.text, t); };
  return {
    /** @param {Prompt} p @param {number} t @returns {boolean} 有沒有收下 */
    push(p, t) {
      if (p.tmp) { if (standing?.p.tmp !== p.tmp) standing = { p, from: t }; else standing.p = p; if (p.priority === 4) return true; }
      if (p.priority === 4 && !p.tmp) {
        if (level() === 'alert') return false;
        if (level() === 'brief' && t - (seen.get(p.text) ?? -Infinity) < 60 && !(now && t < now.to && now.p.text === p.text)) return false;
      }
      if (now && t < now.to) {
        if (now.p.text === p.text) { now.p = p; if (t - now.from > MERGE || p.priority === 1) now.to = t + secs(p); return true; }
        if (p.priority > now.p.priority) return false; // 比較不急的丟掉，不補播
        if (p.priority === now.p.priority && p.priority !== 2 && t - now.from < HOLD) { next = p; return true; }
      }
      next = null;
      show(p, t);
      return true;
    },
    /** 收回臨時鍵 @param {string} [tmp] 沒給＝不管哪一個 */
    drop(tmp) { if (!tmp || standing?.p.tmp === tmp) standing = null; },
    /** 這一句不用再說了（教學做到了、危險過了） @param {string} text */
    clear(text) { if (now?.p.text === text) now = null; if (next?.text === text) next = null; },
    /** 現在印哪一句、帶哪一顆臨時鍵、那顆鍵收不收 @param {number} t */
    at(t) {
      if (now && next && t - now.from >= HOLD) { const p = next; next = null; show(p, t); }
      if (now && t >= now.to) now = null;
      const p = now?.p ?? standing?.p ?? null;
      return { p, from: now?.from ?? standing?.from ?? 0, tmp: standing?.p.tmp ?? null, ready: !!standing && t - standing.from >= TMP_GUARD };
    },
    reset() { now = next = standing = null; seen.clear(); },
  };
}
