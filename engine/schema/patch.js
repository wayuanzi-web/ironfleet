// 補丁：{set, to}、{add, item}、{remove}。路徑用點隔開；清單裡的用 id 找（沒有 id 的用位置）。
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const isObj = (v) => v !== null && typeof v === 'object';
const nameOf = (x) => x?.id ?? x?.seg;

const indexIn = (list, k) => {
  const i = list.findIndex((x) => isObj(x) && nameOf(x) === k);
  return i >= 0 ? i : /^\d+$/.test(k) && Number(k) < list.length ? Number(k) : -1;
};
const step = (o, k) => (Array.isArray(o) ? o[indexIn(o, k)] : Object.hasOwn(o, k) ? o[k] : undefined);
export const pathOf = (x) => x.set ?? x.add ?? x.remove;
/** 這條路徑現在是什麼；走不到是 undefined */
export function look(root, path) {
  let o = root;
  for (const k of path.split('.')) { if (!isObj(o)) return undefined; o = step(o, k); }
  return o;
}
/** 兩條路徑是不是同一格，或一個在另一個裡面 */
export const touches = (a, b) => a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);

/** 套一筆，直接改 root。做不到就回傳一句原因 */
export function applyOne(root, x) {
  const path = pathOf(x);
  const keys = path.split('.');
  const last = keys.pop();
  let o = root;
  for (const k of keys) {
    const next = step(o, k);
    if (!isObj(next)) return `路徑走不到 ${path}（${k} 那裡就沒有了）`;
    o = next;
  }
  if ('add' in x) {
    let list = step(o, last);
    if (list === undefined && !Array.isArray(o)) { list = []; o[last] = list; }
    if (!Array.isArray(list)) return `${path} 不是清單，不能 add`;
    const id = nameOf(x.item);
    if (id !== undefined && list.some((y) => nameOf(y) === id)) return `${path} 裡已經有 ${id}`;
    list.push(clone(x.item));
    return null;
  }
  if (Array.isArray(o)) {
    const i = indexIn(o, last);
    if (i < 0) return `${keys.join('.')} 裡沒有 ${last}`;
    if ('remove' in x) o.splice(i, 1); else o[i] = clone(x.to);
    return null;
  }
  if ('remove' in x) { if (!Object.hasOwn(o, last)) return `沒有 ${path} 可以拿掉`; delete o[last]; } else o[last] = clone(x.to);
  return null;
}
/**
 * 照順序套好幾層。layers：[{ name, base, patch }]，base＝路徑前面要補的（段的補丁從那一段算起）。
 * 回傳 { bad: [{ path, say, gone? }], covers: [{ path, by, over }] }：同一層改到同一格是 bad；後一層蓋掉前一層只列在 covers。
 * gone＝套不上是因為前面的層已經把那個東西拿掉了（檢查一樣擋；組開場時兩層疊在一起沒查過，略過）
 */
export function applyLayers(root, layers) {
  const bad = [];
  const covers = [];
  const done = [];
  const removed = [];
  for (const { name, base = '', patch } of layers) {
    const mine = [];
    (Array.isArray(patch) ? patch : []).forEach((x, i) => {
      // needs：這一格已經被前面的層拿掉了，這一筆就不套，也不算錯
      if (x.needs && look(root, x.needs) === undefined) return;
      const own = pathOf(x);
      if (typeof own !== 'string') return;
      const add = 'add' in x;
      const id = add ? nameOf(x.item) : undefined;
      // 加一筆有名字的，碰到的是清單裡那個名字，不是整張清單
      const full = base + own + (id === undefined ? '' : `.${id}`);
      const at = `${name}.${i}`;
      const clash = mine.find((y) => touches(y.full, full) && !(add && y.add && y.full === full));
      if (clash) bad.push({ path: at, say: `和同一層的第 ${clash.i + 1} 筆改到同一格：${clash.full}、${full}` });
      mine.push({ full, add, i });
      const under = done.filter((y) => touches(y.full, full) && !(add && y.add));
      for (const y of under) covers.push({ path: full, by: name, over: y.name });
      const why = applyOne(root, { ...x, ...('set' in x ? { set: base + own } : add ? { add: base + own } : { remove: base + own }) });
      const gone = why && removed.find((y) => full === y || full.startsWith(`${y}.`));
      if (why) bad.push({ path: at, say: why, ...(gone && { gone }) });
      else if ('remove' in x) removed.push(full);
    });
    done.push(...mine.map((y) => ({ ...y, name })));
  }
  return { bad, covers };
}
