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

/** 套一筆，直接改 root。做不到就回傳一句原因。wrote(裝它的, 哪一格, 值)：真的寫下去時叫一次 */
export function applyOne(root, x, wrote = () => {}) {
  const path = pathOf(x);
  const keys = path.split('.');
  const last = keys.pop();
  let o = root;
  for (const k of keys) {
    const next = step(o, k);
    if (!isObj(next)) return `路徑走不到 ${path}（${k} 那裡就沒有了）`;
    o = next;
  }
  const put = (box, k, v) => { box[k] = v; wrote(box, k, v); return null; };
  if ('add' in x) {
    let list = step(o, last);
    if (list === undefined && !Array.isArray(o)) { list = []; o[last] = list; }
    if (!Array.isArray(list)) return `${path} 不是清單，不能 add`;
    const id = nameOf(x.item);
    if (id !== undefined && list.some((y) => nameOf(y) === id)) return `${path} 裡已經有 ${id}`;
    return put(list, list.length, clone(x.item));
  }
  if (Array.isArray(o)) {
    const i = indexIn(o, last);
    if (i < 0) return `${keys.join('.')} 裡沒有 ${last}`;
    if (!('remove' in x)) return put(o, i, clone(x.to));
    o.splice(i, 1);
    return null;
  }
  if (!('remove' in x)) return put(o, last, clone(x.to));
  if (!Object.hasOwn(o, last)) return `沒有 ${path} 可以拿掉`;
  delete o[last];
  return null;
}
/** 記住每一個值是誰寫的。物件記在自己身上；字和數字記在裝它的那一個上面（清單會挪位置，記值不記第幾個） */
function writers() {
  const whole = new Map();
  const bits = new Map();
  return {
    put(who, box, k, v) {
      if (isObj(v)) { whole.set(v, who); return; }
      if (!bits.has(box)) bits.set(box, new Map());
      bits.get(box).set(Array.isArray(box) ? v : k, who);
    },
    /** 這條路徑現在的值是誰寫的；檔案原文是 null */
    of(root, path) {
      let [o, who] = [root, null];
      for (const k of path.split('.')) {
        if (!isObj(o)) break;
        const v = step(o, k);
        who = (isObj(v) ? whole.get(v) : bits.get(o)?.get(Array.isArray(o) ? v : k)) ?? who;
        o = v;
      }
      return who;
    },
  };
}
/**
 * 照順序套好幾層。layers：[{ name, base, patch }]，base＝路徑前面要補的（段的補丁從那一段算起）。
 * 每一筆的名字是「層.第幾筆」；drop＝不套的那幾筆。
 * 回傳 { bad: [{ path, say }], covers: [{ path, by, over }], lost: [{ path, name }], writer }：
 *   bad　套不上，或同一層改到同一格　　covers　後一層蓋掉前一層　　lost　要改的那一隊前面的層已經拿掉，沒套（一筆寫了 needs 才會）
 *   writer(路徑)　現在的值是哪一筆寫的；原文就是這樣的是 null
 */
export function applyLayers(root, layers, drop = new Set()) {
  const bad = [];
  const covers = [];
  const done = [];
  const lost = [];
  const by = writers();
  for (const { name, base = '', patch } of layers) {
    const mine = [];
    (Array.isArray(patch) ? patch : []).forEach((x, i) => {
      const at = `${name}.${x.n ?? i}`;
      if (drop.has(at)) return;
      if (x.needs && look(root, x.needs) === undefined) { lost.push({ path: at, name: x.needs.split('.').at(-1) }); return; }
      const own = pathOf(x);
      if (typeof own !== 'string') return;
      const add = 'add' in x;
      const id = add ? nameOf(x.item) : undefined;
      // 加一筆有名字的，碰到的是清單裡那個名字，不是整張清單
      const full = base + own + (id === undefined ? '' : `.${id}`);
      const clash = mine.find((y) => touches(y.full, full) && !(add && y.add && y.full === full));
      if (clash) bad.push({ path: at, say: `和同一層的第 ${clash.i + 1} 筆改到同一格：${clash.full}、${full}` });
      mine.push({ full, add, i });
      const under = done.filter((y) => touches(y.full, full) && !(add && y.add));
      for (const y of under) covers.push({ path: full, by: name, over: y.name });
      const why = applyOne(root, { ...x, ...('set' in x ? { set: base + own } : add ? { add: base + own } : { remove: base + own }) }, (...a) => by.put(at, ...a));
      if (why) bad.push({ path: at, say: why });
    });
    done.push(...mine.map((y) => ({ ...y, name })));
  }
  return { bad, covers, lost, writer: (path) => by.of(root, path) };
}
