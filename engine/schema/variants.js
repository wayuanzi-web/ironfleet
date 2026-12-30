// 變化：每一局用哪幾個。同一個 set 是一組，一組只會有一個；玩家選了那一組，就不抽。
// 外殼開打以前叫 drawVariants，結果寫進整場紀錄的 variants；重播、讀檔都照紀錄，不重抽。

/** 開戰前給玩家選的兩組。每一組：玩家最多幾格可以選（「照這一場」不算）、畫面怎麼叫它 */
export const PICKED = { weather: { most: 2, name: '天氣' }, time: { most: 3, name: '時間' } };
/** 是哪一組；沒寫 set 的自己一組 */
export const groupOf = (v) => v.set ?? v.id;
/** 這一種玩法用不用得到這一個：變化的 arms、rampage 沒寫＝都可以 */
export const fitsPlay = (v, arms, rampage) => (!v.arms || v.arms.includes(arms)) && (!v.rampage || v.rampage.includes(rampage));
export const isPicked = (v) => Object.hasOwn(PICKED, v.set ?? '');

/**
 * 這一局用哪幾個變化，照檔案裡各組出現的先後。回傳 { variants, dropped }；dropped＝玩家選了卻用不了的，一樣一句，那一組回到「沒選」。
 *   chosen　玩家選的代號
 *   arms、rampage　這一局哪一種兵器、無雙幾倍。沒給的話，有限定玩法的那幾個一律不用
 *   times　這一場第幾次玩，第一次是 1。`first` 剛好是這個數的，固定用它
 *   roll　每叫一次給一個 0 以上、不到 1 的數，用這一局的種子算。每一組都剛好叫一次，所以選了天氣，別組抽到的不會跟著變
 */
export function drawVariants(campaign, { chosen = [], arms, rampage, times = 1, roll }) {
  const all = campaign.variants ?? [];
  const mine = new Map();
  const dropped = [];
  for (const id of chosen) {
    const v = all.find((x) => x.id === id);
    if (!v) dropped.push(`變化 ${id}，這一場沒有`);
    else if (v.by !== 'player') dropped.push(`變化 ${id}，不是給玩家選的`);
    else if (!fitsPlay(v, arms, rampage)) dropped.push(notHere(id));
    else if (mine.has(groupOf(v))) { if (mine.get(groupOf(v)) !== id) dropped.push(sameGroup(id, mine.get(groupOf(v)))); } else mine.set(groupOf(v), id);
  }
  const variants = [];
  for (const g of new Set(all.map(groupOf))) {
    const r = roll();
    const seeds = all.filter((v) => groupOf(v) === g && v.by !== 'player' && fitsPlay(v, arms, rampage));
    const got = mine.get(g) ?? (seeds.find((v) => v.first === times) ?? weighted(seeds, r))?.id;
    if (got) variants.push(got);
  }
  return { variants, dropped };
}
export const notHere = (id) => `變化 ${id}，這種兵器或無雙倍數不用它`;
const sameGroup = (id, kept) => `變化 ${id}，和 ${kept} 同一組`;
function weighted(list, r) {
  const sum = list.reduce((n, v) => n + (v.weight ?? 1), 0);
  let left = r * sum;
  return sum > 0 ? list.find((v) => { left -= v.weight ?? 1; return left < 0; }) : undefined;
}
/** 一組只留前面那一個。回傳 { variants, dropped }，丟掉的一樣一句 */
export function oneEach(ids, all) {
  const kept = new Map();
  const dropped = [];
  for (const id of ids) {
    const g = groupOf(all.find((v) => v.id === id));
    if (kept.has(g)) dropped.push(sameGroup(id, kept.get(g))); else kept.set(g, id);
  }
  return { variants: [...kept.values()], dropped };
}
/** 最難的天氣和最難的時間：給玩家選的裡面，倍率最高的各一格；少一組就是 null */
export function hardest(variants) {
  const top = Object.keys(PICKED).map((set) => (Array.isArray(variants) ? variants : []).filter((v) => v?.set === set && v.by === 'player').reduce((a, v) => (a && (a.scoreMul ?? 1) >= (v.scoreMul ?? 1) ? a : v), null));
  return top.every(Boolean) ? top.map((v) => v.id) : null;
}
