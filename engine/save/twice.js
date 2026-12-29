// 一份資料留兩格輪流寫（結尾 `.a`、`.b`）：寫到一半被關掉，還有上一份。每一格帶第幾次寫與檢查碼。
import { crc } from './text.js';
/** 只用到這三支，測試給假的 @typedef {{ getItem(k: string): string | null, setItem(k: string, v: string): void, removeItem(k: string): void }} Shelf */
/** @param {string | null} raw @returns {{ n: number, data: any } | null} */
export function open(raw) {
  if (!raw) return null; const i = raw.indexOf('|'), j = raw.indexOf('|', i + 1); if (i < 0 || j < 0) return null;
  const body = raw.slice(j + 1); if (crc(raw.slice(0, i) + body) !== raw.slice(i + 1, j)) return null;
  try { return { n: +raw.slice(0, i), data: JSON.parse(body) }; } catch { return null; }
}
/** @param {number} n @param {any} data */
export const seal = (n, data) => { const body = JSON.stringify(data); return `${n}|${crc(n + body)}|${body}`; };

/** @param {Shelf | null} shelf @param {string} name */
export function makeTwice(shelf, name) {
  const get = (/** @type {string} */ k) => { try { return open(shelf?.getItem(name + k) ?? null); } catch { return null; } };
  let a = get('.a'), b = get('.b'), n = Math.max(a?.n || 0, b?.n || 0), last = (a?.n || 0) >= (b?.n || 0) ? '.a' : '.b';
  const best = a && b ? (a.n > b.n ? a : b) : a || b; a = b = null;
  return {
    /** 開起來那一刻最新、而且沒壞的一份；都沒有是 null */
    first: best ? best.data : null,
    /** @param {any} data @returns {boolean} 有沒有真的存進去 */
    put(data) {
      const to = last === '.a' ? '.b' : '.a';
      try { if (!shelf) return false; const s = seal(n + 1, data); shelf.setItem(name + to, s); if (shelf.getItem(name + to) !== s) return false; n++; last = to; return true; } catch { return false; }
    },
  };
}
