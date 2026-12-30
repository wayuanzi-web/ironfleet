// 變化：每一局用哪幾個。同一個 set 是一組，一組只會有一個；玩家選了那一組，就不抽。
// 外殼開打以前叫 drawVariants，結果寫進整場紀錄的 variants；重播、讀檔都照紀錄，不重抽。

/** 開戰前給玩家選的兩組。每一組：玩家最多幾格可以選（「照這一場」不算）、畫面怎麼叫它 */
export const PICKED = { weather: { most: 2, name: '天氣' }, time: { most: 3, name: '時間' } };
/** 是哪一組；沒寫 set 的自己一組 */
export const groupOf = (v) => v.set ?? v.id;
export const isPicked = (v) => Object.hasOwn(PICKED, v.set ?? '');

/**
 * 這一局用哪幾個變化，照檔案裡各組出現的先後。
 *   chosen　玩家選的代號。不是給玩家選的、不在檔裡的不理；同一組給了兩個，用第一個
 *   times　這一場第幾次玩，第一次是 1。`first` 剛好是這個數的，固定用它
 *   roll　每叫一次給一個 0 以上、不到 1 的數，用這一局的種子。每一組都剛好叫一次，所以選了天氣，別組抽到的不會跟著變
 */
export function drawVariants(campaign, { chosen = [], times = 1, roll }) {
  const groups = new Map();
  for (const v of campaign.variants ?? []) groups.set(groupOf(v), [...(groups.get(groupOf(v)) ?? []), v]);
  const out = [];
  for (const all of groups.values()) {
    const r = roll();
    const mine = chosen.map((id) => all.find((v) => v.id === id && v.by === 'player')).find(Boolean);
    const seeds = all.filter((v) => v.by !== 'player');
    const got = mine ?? seeds.find((v) => v.first === times) ?? weighted(seeds, r);
    if (got) out.push(got.id);
  }
  return out;
}
function weighted(list, r) {
  const sum = list.reduce((n, v) => n + (v.weight ?? 1), 0);
  let left = r * sum;
  return sum > 0 ? list.find((v) => { left -= v.weight ?? 1; return left < 0; }) : undefined;
}
/** 一組只留前面那一個。回傳 { variants, dropped: [[丟掉的, 留下的]] } */
export function oneEach(ids, all) {
  const kept = new Map();
  const dropped = [];
  for (const id of ids) {
    const g = groupOf(all.find((v) => v.id === id));
    if (kept.has(g)) dropped.push([id, kept.get(g)]); else kept.set(g, id);
  }
  return { variants: [...kept.values()], dropped };
}
/** 最難的天氣和最難的時間：給玩家選的裡面，倍率最高的各一格；少一組就是 null */
export function hardest(variants) {
  const top = Object.keys(PICKED).map((set) => (Array.isArray(variants) ? variants : []).filter((v) => v?.set === set && v.by === 'player').reduce((a, v) => (a && (a.scoreMul ?? 1) >= (v.scoreMul ?? 1) ? a : v), null));
  return top.every(Boolean) ? top.map((v) => v.id) : null;
}
