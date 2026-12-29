// 語言檔取字：帶入數字、單位、鍵名、位置、方位。規則是手冊6「語言檔的寫法」；程式裡不寫給玩家看的字。
import { keyText, widthOf } from './text.js';
/** @typedef {import('./text.js').Lang} Lang */
/** @typedef {Readonly<Record<string, string | number>>} Args */

/** 一公尺、每秒一公尺換成當年的單位 */
const FOOT = 3.28084, YARD = 1.09361, MILE = 1 / 1852, KNOT = 1.943844;
/** 位數：一百以上取整十，十公里（浬）以內留一位小數、尾巴的 0 不寫 @param {number} v */
const round = (v) => (Math.abs(v) >= 100 ? Math.round(v / 10) * 10 : Math.round(v));
/** @param {number} v */
const one = (v) => String(Math.round(v * 10) / 10);
/** 八個方位的第幾個，正前方是 0，順時針 @param {number} deg 相對自己，0＝正前方、順時針為正 */
export const dirOf8 = (deg) => ((Math.round(deg / 45) % 8) + 8) % 8;

/** 帶入的東西：{名}、{型別:名}、{名|one:…|other:…} */
const SLOT = /\{(\w+)(?::([\w.-]+)|((?:\|\w+:[^|}]*)+))?\}/g;

/** @param {{ lang: Lang, units?: 'metric' | 'period', keyName?: (id: string) => string | undefined, keyPlace?: (id: string) => string | undefined, miss?: (what: string) => void }} o
 *  keyName＝這個動作的鍵現在印什麼字；keyPlace＝它在畫面哪裡（語言代號 `ui.at.*`）；miss＝缺字、缺數字時記一筆 */
export function makeSay({ lang, units = 'metric', keyName, keyPlace, miss = () => {} }) {
  /** @param {string} id @param {Args} args */
  const put = (id, args) => (lang[id] ?? '').replace(/\{(\w+)\}/g, (all, k) => String(args[k] ?? all));
  /** @type {Record<string, (v: string | number) => string | undefined>} */
  const kinds = {
    n: String, // 自己沒有型別的
    t: (v) => String(Math.max(0, Math.ceil(Number(v)))),
    alt: (v) => (units === 'period' ? put('ui.unit.ft', { n: round(Number(v) * FOOT) }) : put('ui.unit.m', { n: round(Number(v)) })),
    dist: (v) => {
      const m = Number(v);
      if (units === 'period') return m * MILE >= 1 ? put('ui.unit.nmi', { n: one(m * MILE) }) : put('ui.unit.yd', { n: round(m * YARD) });
      return m >= 2000 ? put('ui.unit.km', { n: one(m / 1000) }) : put('ui.unit.m', { n: round(m) });
    },
    spd: (v) => (units === 'period' ? put('ui.unit.kt', { n: Math.round(Number(v) * KNOT) }) : put('ui.unit.kmh', { n: Math.round(Number(v) * 3.6) })),
    dir: (v) => lang[`ui.dir.${dirOf8(Number(v))}`],
    side: (v) => lang[`ui.side.${v}`],
  };
  /** 一條字。缺字：回傳代號、記一筆；缺數字：有 `@plain` 那一句就用它，沒有就印「—」、記一筆 @param {string} id @param {Args} [args] @returns {string} */
  function say(id, args = {}) {
    const text = lang[id];
    if (text === undefined) { miss(`缺字：${id}`); return id; }
    let short = false;
    const out = text.replace(SLOT, (_, name, sub, forms) => {
      if (name === 'key' || name === 'at') {
        const got = name === 'key' ? keyName?.(sub) ?? keyText(lang, sub) : lang[keyPlace?.(sub) ?? ''];
        if (got === undefined) { short = true; return '—'; }
        return got;
      }
      const v = args[sub ?? name];
      if (v === undefined) { short = true; return '—'; }
      if (forms) { const f = Object.fromEntries(forms.slice(1).split('|').map((/** @type {string} */ s) => [s.slice(0, s.indexOf(':')), s.slice(s.indexOf(':') + 1)])); return (Number(v) === 1 ? f.one : undefined) ?? f.other ?? String(v); }
      return (kinds[name] ?? String)(v) ?? (miss(`缺字：${name}.${v}`), String(v));
    });
    if (!short) return out;
    if (lang[`${id}@plain`] !== undefined) return say(`${id}@plain`, args);
    miss(`少了要帶入的：${id}`);
    return out;
  }
  return Object.assign(say, {
    has: (/** @type {string} */ id) => lang[id] !== undefined,
    /** 長句與短句（`@s`），長的在前，給 `fit` 挑 @param {string} id @param {Args} [args] */
    both: (id, args) => [say(id, args), ...(lang[`${id}@s`] === undefined ? [] : [say(`${id}@s`, args)])],
    /** 不能用的那一句 @param {string} act @param {string} code @param {Args} [args] */
    why: (act, code, args) => say(lang[`why.${act}.${code}`] === undefined ? `why.${code}` : `why.${act}.${code}`, args),
  });
}
/** @typedef {ReturnType<typeof makeSay>} Say */

/** 假語言：每一條都長三成，用來測版面撐不撐得住 @param {Lang} lang @param {import('./text.js').TypeSheet} type @returns {Lang} */
export function pseudo(lang, type) {
  return Object.fromEntries(Object.entries(lang).map(([id, s]) => {
    const solid = widthOf(type, s.replace(SLOT, ''), 1);
    return [id, s + '.'.repeat(Math.round((solid * 0.3) / type.advance['.']))];
  }));
}
