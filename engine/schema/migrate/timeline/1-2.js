// 時間線第 2 版：主線每一格都要有過場卡，最後有一張終戰卡；沒寫兵器改成照玩家開始主線時選的。
// 寫壞的一格（不是物件）原樣留著，由檢查說。
// 舊的意思不變：沒寫兵器的補上原本的預設。卡片的字還沒有，代號照順序給，檢查會說語言檔少了哪一句。
/** @param {any} old */
export default function (old) {
  const line = old.mainline ?? [];
  if (!line.length) return old;
  return { ...old, mainline: [...line.map((m, i) => (m && typeof m === 'object' && !Array.isArray(m) ? { arms: 'historic', ...m, card: `line.card.s${i + 1}` } : m)), { card: 'line.card.end', end: true }] };
}
