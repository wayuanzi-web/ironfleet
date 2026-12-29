// 成績四格 `scoreCells`：從戰績挑出四格、決定印長的還是短的。首頁、戰役頁、結算、戰績頁都用這一份，不各自算。
import { fill, sizeOf, widthOf } from './text.js';
/** @typedef {import('../public.d.ts').ScoreCell} ScoreCell */
/** @typedef {import('../public.d.ts').ScoreCellsParams} ScoreCellsParams */

const SIDES = /** @type {const} */ (['historic', 'breakthrough']);

/** 一格取哪一筆：星最多 → 倍數高 → 分數高。沒打過是 0 顆星
 * @param {readonly import('../public.d.ts').RecordEntry[]} records 已經挑好場次（與角色、難度）的那幾筆
 * @param {import('../public.d.ts').Arms} arms @param {boolean} rampage @returns {ScoreCell} */
export function bestCell(records, arms, rampage) {
  const best = records.filter((r) => r.arms === arms && (r.rampage > 0) === rampage).sort((a, b) => b.stars - a.stars || b.rampage - a.rampage || b.score - a.score)[0];
  if (!best) return { stars: 0 };
  return best.rampage ? { stars: best.stars, times: best.rampage } : { stars: best.stars };
}

/** 畫哪幾格、每格印什麼。整塊一起換長短：有一格放不下，四格都換短的，才不會一格一種寫法。
 * grid＝兩行（無雙關、開）× 兩欄；arms＝只有一欄兩行，放在兵器卡下緣，一欄叫一次；row＝排成一行。沒有當年那一欄（null）就只剩右邊，不留空格
 * @param {ScoreCellsParams} p @param {import('./text.js').TypeSheet} type @param {import('./text.js').Lang} lang
 * @returns {{cells: {side: import('../public.d.ts').Arms, rampage: boolean, text: string, on: boolean}[], short: boolean, fits: boolean, width: number}} */
export function scoreCells(p, type, lang) {
  const px = sizeOf(type, 'score', p.scale);
  const gap = type.roles.score.gap ?? 0;
  const sides = SIDES.filter((s) => p[s]);
  const text = (/** @type {typeof SIDES[number]} */ side, /** @type {boolean} */ ramp, /** @type {boolean} */ short) => {
    const pair = /** @type {import('../public.d.ts').ScorePair} */ (p[side]);
    const c = ramp ? pair.on : pair.off;
    const arms = p.shape === 'arms';
    const name = arms ? (ramp ? lang['label.score.rampage'] : '') : lang[`label.score.${side}${ramp ? '.rampage' : ''}${p.fictional && side === 'historic' ? '@fictional' : ''}`];
    if (pair.wip) return arms ? (ramp ? '' : lang['label.score.wip@arms']) : `${name} ${lang['label.score.wip']}`;
    const key = `label.score.cell${c.times ? '.times' : ''}`;
    return fill(lang[short ? `${key}@s` : key], { name, stars: '★'.repeat(c.stars) + '☆'.repeat(3 - c.stars), n: c.stars, times: c.times ?? '' }).trim();
  };
  const make = (/** @type {boolean} */ short) => {
    const cells = sides.flatMap((side) => [false, true].map((rampage) => ({ side, rampage, text: text(side, rampage, short), on: !p.now || (p.now.arms === side && p.now.rampage === rampage) })));
    const w = cells.map((c) => widthOf(type, c.text, px));
    const cols = p.shape === 'row' ? w : sides.map((s) => Math.max(...cells.flatMap((c, i) => (c.side === s ? [w[i]] : []))));
    return { cells, short, width: cols.reduce((a, b) => a + b, 0) + gap * (cols.length - 1) };
  };
  const long = make(false);
  const out = long.width <= p.room + 0.01 ? long : make(true);
  return { ...out, fits: out.width <= p.room + 0.01 };
}
