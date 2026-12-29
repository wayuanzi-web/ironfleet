// 座位檔：展開 extends、換鍵組與畫面、決定按下去送出哪個動作。只吃資料，不碰網頁。
/** @typedef {import('../public.d.ts').SeatFile} SeatFile */
/** @typedef {import('../public.d.ts').SeatSpec} SeatSpec */
/** @typedef {import('../public.d.ts').KeyBind} KeyBind */

const MERGE = ['keys', 'phases']; // 逐格蓋的兩塊；其他（含清單）整個換

/** 展開一個座位檔。files＝同一批座位檔，名字是「座位/預設」。最多兩層；找不到、繞圈、太多層就丟例外
 * @param {Readonly<Record<string, SeatFile>>} files @param {string} name @returns {SeatSpec} */
export function expandSeat(files, name, depth = 0) {
  const s = files[name];
  if (!s) throw new Error(`沒有這個座位檔：${name}`);
  if (!s.extends) return /** @type {any} */ (drop(s));
  if (depth >= 2) throw new Error(`${name}：extends 超過兩層`);
  const { extends: from, ...own } = s;
  const base = /** @type {any} */ (expandSeat(files, `${s.seat}/${from}`, depth + 1));
  const { reserve: _, ...rest } = base; // 只留位置這件事不跟著繼承
  const out = { ...rest, ...own, keys: { ...base.keys, ...own.keys }, phases: { ...base.phases } };
  for (const [p, keys] of Object.entries(own.phases || {})) out.phases[p] = { ...base.phases?.[p], ...keys };
  return drop(out);
}
// null＝拿掉那一格
function drop(s) {
  const clean = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== null));
  return { ...s, keys: clean(s.keys), phases: Object.fromEntries(Object.entries(s.phases || {}).map(([p, k]) => [p, clean(k)])) };
}

/** 現在每一格放什麼：平常的 → 這個畫面換掉的 → 這個鍵組換掉的
 * @param {SeatSpec} spec @returns {Readonly<Record<string, KeyBind>>} */
export function keysFor(spec, phase = 'main', view = 'main') {
  return /** @type {any} */ ({ ...spec.keys, ...spec.views.find((v) => v.id === view)?.keys, ...spec.phases[phase] });
}

/** 一格的寫法攤平成一串 { do, goto? } @param {KeyBind} bind @returns {{do: string, goto?: string}[]} */
export function binds(bind) {
  if (typeof bind === 'string') return [{ do: bind }];
  if ('do' in bind) return [bind];
  const list = 'first' in bind ? bind.first : 'cycle' in bind ? bind.cycle : []; // 寫壞的回傳空的，由檢查報
  return list.flatMap((b) => binds(b));
}
/** "動作:參數" 拆開 @param {string} ref @returns {{id: string, param?: string}} */
export function splitRef(ref) {
  const i = ref.indexOf(':');
  return i < 0 ? { id: ref } : { id: ref.slice(0, i), param: ref.slice(i + 1) };
}

/** 這一下送出哪一個。first＝第一個 why() 不是 "none" 的；cycle＝now 的下一個。都輪不到回傳 null，那一格就空著
 * @param {KeyBind} bind @param {(id: string) => string} why @param {string} [now] cycle 現在是哪一個（「動作:參數」）
 * @returns {{do: string, goto?: string} | null} */
export function choose(bind, why = () => '', now = undefined) {
  const all = binds(bind).filter((k) => why(splitRef(k.do).id) !== 'none');
  if (!all.length) return null;
  if (typeof bind === 'object' && 'cycle' in bind) return all[(all.findIndex((k) => k.do === now) + 1) % all.length];
  return all[0];
}
