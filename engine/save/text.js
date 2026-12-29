// 存檔用的小工具：檢查碼、備份碼的編碼、兩筆戰績哪一筆好。都是純函式。
/** 檢查碼：抓得到寫一半、抄漏字 @param {string} s */
export function crc(s) { let c = ~0; for (const b of new TextEncoder().encode(s)) { c ^= b; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return (~c >>> 0).toString(16).padStart(8, '0'); }
/** @param {Uint8Array} b */
export const to64 = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
/** @param {string} s */
export const from64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
/** @param {Uint8Array<ArrayBuffer>} bytes @param {CompressionStream | DecompressionStream} via */
const pipe = async (bytes, via) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(via)).arrayBuffer());
/** @param {string} s */
export const pack = async s => pipe(new TextEncoder().encode(s), new CompressionStream('deflate-raw'));
/** @param {Uint8Array<ArrayBuffer>} b */
export const unpack = async b => new TextDecoder('utf-8', { fatal: true }).decode(await pipe(b, new DecompressionStream('deflate-raw')));

/** @typedef {{ stars: number, score: number }} Mark */
/** 第一筆比第二筆好：先看星，再看分 @param {Mark} a @param {Mark} b */
export const better = (a, b) => a.stars > b.stars || (a.stars === b.stars && a.score > b.score);
/** 一層一層疊：物件往下併，其他的整個換掉。不改原來那一份 @param {any} a @param {any} b @returns {any} */
export function merge(a, b) {
  if (!plain(a) || !plain(b)) return b === undefined ? a : b;
  const o = { ...a }; for (const k of Object.keys(b)) if (k !== '__proto__') o[k] = merge(a[k], b[k]); return o;
}
export const plain = (/** @type {any} */ v) => !!v && typeof v === 'object' && !Array.isArray(v);
