// 展開：把一種玩法（哪條鏈、哪種兵器、無雙幾倍、哪些變化…）的補丁照順序套上去，得到真正要打的那一份。
// 順序：兵器 → 無雙 → 史實無雙 → 變化 → 出擊前與段間選的 → 這次的題目 → 難度 → 挑戰卡。後面蓋前面。
import { applyLayers } from './patch.js';

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const byId = (l, id) => (Array.isArray(l) ? l.find((x) => x?.id === id) : undefined);
export const stepId = (s) => s.id ?? s.seg ?? s.choices ?? s.transit;
export const rampageArms = (ch) => ch.rampageArms ?? ch.arms;
/** 一種玩法：{ chain, arms, rampage, difficulty, variants, challenges, choices: [[選擇, 選項]], order, walked?, drop? }；drop＝不套的那幾筆選項，「題.選項.第幾筆」 */
export const pickOf = (chain, arms, rampage, more = {}) => ({ chain, arms, rampage, difficulty: 'normal', variants: [], challenges: [], choices: [], order: null, ...more });
/** 一條鏈有哪幾種：兵器 × 無雙關、2、3 倍 */
export const combosOf = (ch, choices = [2, 3]) => [...ch.arms.map((a) => [a, 0]), ...rampageArms(ch).flatMap((a) => choices.map((x) => [a, x]))];
/** 這條鏈用到的段，不重複 */
export const segsOf = (file, ch) => [...new Set(ch.steps.map((s) => s.seg).filter(Boolean))].map((id) => byId(file.segments, id)).filter(Boolean);

/**
 * 選項改了某一隊的命令，改在哪一段：這一步以後，第一個一定會走到、而且有那一隊的段；中間可能跳過的也算。
 * walked＝真的走過的步驟代號（組開場時才知道），有給就只算其中第一個。
 */
export function orderSpots(file, ch, i, group, walked) {
  const out = [];
  for (const s of ch.steps.slice(i + 1)) {
    const S = s.seg && byId(file.segments, s.seg);
    if (!S || !(S.groups ?? []).some((g) => g.id === group) || (walked && !walked.includes(stepId(s)))) continue;
    out.push(S);
    if (!s.when || walked) break;
  }
  return out;
}
/** 這種玩法要套哪幾層，照先後 */
export function layersOf(file, pick) {
  const ch = byId(file.chains, pick.chain);
  const segs = segsOf(file, ch);
  const out = [];
  const add = (name, patch, base = '') => { if (patch?.length) out.push({ name, base, patch }); };
  for (const S of segs) {
    const [name, base] = [`segments.${S.id}`, `segments.${S.id}.`];
    add(`${name}.byArms.${pick.arms}`, S.byArms?.[pick.arms], base);
    if (!pick.rampage) continue;
    add(`${name}.rampage.patch`, S.rampage?.patch, base);
    if (pick.arms === 'historic') add(`${name}.rampage.byArms.historic.patch`, S.rampage?.byArms?.historic?.patch, base);
  }
  for (const v of pick.variants) add(`variants.${v}.patch`, byId(file.variants, v)?.patch);
  for (const [q, o] of pick.choices) {
    const i = ch.steps.findIndex((s) => (s.choices ?? byId(file.transits, s.transit)?.options) === q);
    // 改命令的換成一般的補丁，先後才對：後面的難度、挑戰卡照樣蓋得過它
    const patch = (e, n) => (pick.drop?.includes(`${q}.${o}.${n}`) ? [] : 'set' in e || 'add' in e || 'remove' in e ? [e] : e.group ? orderSpots(file, ch, i, e.group, pick.walked).map((S) => ({ set: `segments.${S.id}.groups.${e.group}.order`, to: e.order, needs: `segments.${S.id}.groups.${e.group}` })) : []);
    add(`choices.${q}.options.${o}.effect`, byId(byId(file.choices, q)?.options, o)?.effect?.flatMap(patch));
  }
  if (pick.order && !pick.rampage) {
    if (ch.goal) for (const S of segs) add(`chains.${ch.id}.goal.${pick.arms}.orders.${pick.order}.patch`, byId(ch.goal[pick.arms]?.orders, pick.order)?.patch, `segments.${S.id}.`);
    else for (const S of segs) for (const [r, R] of Object.entries(S.roles)) add(`segments.${S.id}.roles.${r}.goal.${pick.arms}.orders.${pick.order}.patch`, byId(R.goal?.[pick.arms]?.orders, pick.order)?.patch, `segments.${S.id}.`);
  }
  add(`byDifficulty.${pick.difficulty}.patch`, file.byDifficulty?.[pick.difficulty]?.patch);
  for (const c of pick.challenges) add(`challenges.${c}.patch`, byId(file.challenges, c)?.patch);
  return out;
}
/** 展開一種玩法。回傳 { file, bad, covers }，原來那一份不動 */
export function expand(file, pick) {
  const out = clone(file);
  return { file: out, ...applyLayers(out, layersOf(file, pick)) };
}
/**
 * 檢查要展開的每一種：每條鏈 × 每種組合，什麼都不加一次，再一次加一樣（變化、挑戰卡、選項、題目、難度）。
 * 全部互相搭配會多到跑不完，兩樣疊在一起的不查：後面的蓋前面的（covers 只列出單一層以上改同一格的）。
 */
export function picksOf(file) {
  const out = [];
  for (const ch of file.chains) for (const [arms, x] of combosOf(ch, file.rampage?.choices)) {
    const one = (label, more) => out.push({ label: `${ch.id}・${arms}${x ? ` ×${x}` : ''}${label ? `・${label}` : ''}`, plain: !label, pick: pickOf(ch.id, arms, x, more) });
    one('', {});
    for (const v of file.variants ?? []) one(v.id, { variants: [v.id] });
    if (arms === 'breakthrough') for (const c of file.challenges ?? []) if ((c.rampage ?? [0, 2, 3]).includes(x)) one(c.id, { challenges: [c.id] });
    for (const s of ch.steps) {
      const q = s.choices ?? byId(file.transits, s.transit)?.options;
      for (const o of byId(file.choices, q)?.options ?? []) if (o.effect?.some((e) => !('goto' in e))) one(`${q}＝${o.id}`, { choices: [[q, o.id]] });
    }
    if (!x) for (const G of [ch.goal, ...segsOf(file, ch).flatMap((S) => Object.values(S.roles).map((R) => R.goal))]) for (const o of G?.[arms]?.orders ?? []) if (o.patch?.length) one(o.id, { order: o.id });
    for (const d of ['easy', 'hard']) if (file.byDifficulty?.[d]?.patch?.length) one(d, { difficulty: d });
  }
  return out;
}
