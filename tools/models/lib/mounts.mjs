// 擺放表：小砲與細節零件一份原型、擺很多個。自己做的寫成清單；經典版是 { aa, ha } 兩串，每筆 [x, y, z, 朝向, 區, 型式]。
// 要讀擺放表的（登記、hull.json、規則、面數、展示頁）全部從這裡拿，兩種寫法出來一樣。展示頁在瀏覽器也用這一份，所以不引用別的檔。
const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v);
export const CLASSIC = { aa: { d: 'aa25', s: 'aa25s', t: 'aa25t' }, ha: { d: 'ha127', o: 'ha127o' } };
export const CLASSIC_PARTS = Object.values(CLASSIC).flatMap((o) => Object.values(o));
// 砲座：{ id, part, at, yaw, arc?, elev?, zone?, muzzles? }。經典版的區名只是參考（loose），模型沒有那一區就不算
export function mountsOf(extras) {
  const m = parse(extras?.mounts); if (!m) return []; if (Array.isArray(m)) return m.map((q) => ({ ...q, yaw: q.yaw || 0 }));
  return Object.entries(CLASSIC).flatMap(([k, types]) => (m[k] || []).map((q, i) => ({ id: `${k}${i + 1}`, part: types[q[5]] || types.d, at: q.slice(0, 3), yaw: q[3] || 0, ...(q[4] && { zone: q[4], loose: true }) })));
}
// 全部要擺的：[零件, 位置, 朝向, 縮放]
export const placesOf = (extras) => [...mountsOf(extras).map((q) => [q.part, q.at, q.yaw, 1]), ...Object.entries(parse(extras?.placed) || {}).flatMap(([id, l]) => l.map((q) => [id, q.slice(0, 3), q[3] || 0, q[4] || 1]))];
