// 鍵、任務條、成績四格的字：找哪一條、量多寬、放不下換短的。不靠瀏覽器量，所以合併前就查得到。
import { splitRef } from './seat.js';
/** 字級與字寬表（type.json）
 * @typedef {{scales: Record<string, number>, roles: Record<string, {px: number, max?: number, pad?: number, gap?: number}>, advance: Record<string, number>}} TypeSheet */
/** @typedef {Readonly<Record<string, string>>} Lang */

/** 一句話多寬（像素）。表上沒有的字算一個全形，寧可多算 @param {TypeSheet} type @param {string} text @param {number} px */
export function widthOf(type, text, px) {
  let em = 0;
  for (const c of text) em += type.advance[c] ?? 1;
  return em * px;
}
/** 這種字在這個字級是幾像素 @param {TypeSheet} type @param {string} role @param {string} [scale] 設定的字級 s、l、xl */
export function sizeOf(type, role, scale = 's') {
  const r = type.roles[role];
  return Math.min(r.max ?? Infinity, r.px * type.scales[scale]);
}
/** 照順序第一句放得下的；都放不下回傳最後一句，fits 是 false @param {TypeSheet} type @param {readonly string[]} list 長的在前 @param {number} px @param {number} room */
export function fit(type, list, px, room) {
  const text = list.find((s) => widthOf(type, s, px) <= room + 0.01);
  return { text: text ?? list[list.length - 1], fits: text !== undefined };
}
/** 鍵上兩行各能用多寬。line：key＝第一行、sub＝第二行。圓鍵再照字的上緣（或下緣）那一條弦算
 * @param {TypeSheet} type @param {{w: number, round?: boolean}} box @param {'key' | 'sub'} line @param {string} [scale] */
export function roomIn(type, box, line, scale = 's') {
  const flat = box.w - (type.roles[line].pad ?? 0);
  if (!box.round) return flat;
  const off = 1 + sizeOf(type, line, scale); // 兩行貼著正中央，中間隔 2
  const r = box.w / 2;
  return Math.min(flat, off >= r ? 0 : 2 * Math.sqrt(r * r - off * off));
}

/** 只換 {n} 這種單純的帶入，量寬度用；單位、鍵名由外殼的語言檔工具換 @param {string} text @param {Readonly<Record<string, string | number>>} [args] */
export const fill = (text, args = {}) => text.replace(/\{(\w+)\}/g, (all, k) => (k in args ? String(args[k]) : all));

/** 鍵上第一行的語言代號：key.<動作>[.<參數>][@變體] @param {string} ref @param {string} [at] */
export function keyTextId(ref, at) {
  const { id, param } = splitRef(ref);
  return `key.${id}${param === undefined ? '' : `.${param}`}${at ? `@${at}` : ''}`;
}
/** 找第一行印什麼。順序：版面給的變體（寬的鍵）→ 動作＋參數＋`at` → 動作＋參數 → 動作＋`at` → 動作 → 動作＋`pick`。都沒有回傳 undefined
 * @param {Lang} lang @param {string} ref press() 回傳的 ref @param {{at?: string, pick?: string}} [state] 那顆鍵的 KeyState @param {string} [label] 版面檔那個位置的 label @returns {string | undefined} */
export function keyText(lang, ref, { at, pick } = {}, label = undefined) {
  const { id } = splitRef(ref);
  const ids = [label && keyTextId(ref, label), keyTextId(ref, at), keyTextId(ref), keyTextId(id, at), keyTextId(id), pick && keyTextId(`${id}:${pick}`)];
  return ids.map((k) => (k ? lang[k] : undefined)).find((s) => s !== undefined);
}
/** 第二行：快照的 `KeyState.sub` → 長短幾種寫法（長的在前），拿去給 fit。沒有第二行回傳空的
 * @param {Lang} lang @param {import('../public.d.ts').KeyState['sub']} sub @returns {string[]} */
export function subTexts(lang, sub) {
  if (!sub) return [];
  const id = sub.text ?? (sub.sec !== undefined ? 'sub.sec' : sub.inf ? 'sub.inf' : sub.n === undefined ? '' : sub.of !== undefined ? 'sub.of' : sub.n <= 0 ? 'sub.out' : 'sub.left');
  if (!id) return [];
  const args = { n: sub.n ?? '', of: sub.of ?? '', t: sub.sec === undefined ? '' : Math.ceil(sub.sec) };
  return [id, `${id}@s`].map((k) => lang[k]).filter((s) => s !== undefined).map((s) => fill(s, args));
}
/** 不能用的那一句：why.<動作>.<原因>，沒有就用 why.<原因>；能用（""）或輪不到（"none"）回傳 undefined @param {Lang} lang @param {string} id 動作 @param {string} code */
export const whyText = (lang, id, code) => (code === '' || code === 'none' ? undefined : lang[`why.${id}.${code}`] ?? lang[`why.${code}`]);
