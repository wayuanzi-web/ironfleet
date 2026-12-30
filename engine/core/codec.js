// 純資料 ⇄ 位元組，與雜湊。數字逐位元相同（含 −0、無限大、NaN），JSON 做不到，所以自己寫。
// 收：null、布林、數字、字串、陣列、普通物件、定型陣列。別的（函式、Map、類別）一律丟例外：狀態裡不該有。
const NULL = 0, FALSE = 1, TRUE = 2, INT = 3, F64 = 4, STR = 5, REF = 6, ARR = 7, OBJ = 8, TYPED = 9, UNDEF = 10;
const TYPES = [Float64Array, Float32Array, Int32Array, Uint32Array, Int16Array, Uint16Array, Int8Array, Uint8Array];

/** `sort` 開著時鍵照順序寫，和放進去的先後無關 @param {unknown} value @param {boolean} sort @returns {Uint8Array} */
function write(value, sort) {
  let buf = new Uint8Array(262144), dv = new DataView(buf.buffer), at = 0;
  const refs = /** @type {Map<string, number>} */ (new Map()), text = new TextEncoder();
  const room = (/** @type {number} */ n) => {
    if (at + n <= buf.length) return;
    const b = new Uint8Array(Math.max(buf.length * 2, at + n)); b.set(buf); buf = b; dv = new DataView(b.buffer);
  };
  const uint = (/** @type {number} */ v) => { while (v > 127) { buf[at++] = (v & 127) | 128; v >>>= 7; } buf[at++] = v; };
  const str = (/** @type {string} */ s) => {
    room(6); const i = refs.get(s);
    if (i !== undefined) { buf[at++] = REF; uint(i); return; }
    refs.set(s, refs.size); const b = text.encode(s); buf[at++] = STR; uint(b.length); room(b.length); buf.set(b, at); at += b.length;
  };
  /** 陣列、物件的開頭 @param {number} tag @param {number} n */
  const head = (tag, n) => { room(6); buf[at++] = tag; uint(n); };
  /** @param {any} v @returns {string[]} */
  const keys = v => { const ks = Object.keys(v); if (!sort) return ks; let i = 0; while (i < ks.length && INDEX.test(ks[i])) i++; return i ? [...ks.slice(0, i), ...ks.slice(i).sort()] : ks.sort(); };
  /** @param {any} v @returns {void} */
  const put = v => {
    if (typeof v === 'number') {
      room(9);
      if (Number.isInteger(v) && Math.abs(v) < 0x3fffffff && !Object.is(v, -0)) { buf[at++] = INT; uint(((v << 1) ^ (v >> 31)) >>> 0); } else { buf[at++] = F64; dv.setFloat64(at, v, true); at += 8; }
      return;
    }
    if (typeof v === 'string') return str(v);
    if (v === null || v === undefined || typeof v === 'boolean') { room(1); buf[at++] = v === null ? NULL : v === undefined ? UNDEF : v ? TRUE : FALSE; return; }
    if (Array.isArray(v)) { head(ARR, v.length); for (let i = 0; i < v.length; i++) put(v[i]); return; }
    if (plain(v)) { const ks = keys(v); head(OBJ, ks.length); for (let i = 0; i < ks.length; i++) { str(ks[i]); put(v[ks[i]]); } return; }
    const t = TYPES.findIndex(T => v instanceof T); if (t < 0) throw Error('存檔只收純資料，不收 ' + (v?.constructor?.name ?? typeof v));
    room(7 + v.byteLength); buf[at++] = TYPED; buf[at++] = t; uint(v.length); buf.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), at); at += v.byteLength;
  };
  put(value);
  return buf.slice(0, at);
}
/** 像陣列索引的鍵：物件自己就把它們排在最前面、由小到大 */
const INDEX = /^(0|[1-9]\d{0,8})$/;
/** @param {any} v */
const plain = v => { if (typeof v !== 'object') return false; const p = Object.getPrototypeOf(v); return p === Object.prototype || p === null; };

/** @param {unknown} value @returns {Uint8Array} */
export const encode = value => write(value, false);

/** 壞掉的位元組會丟例外 @param {Uint8Array} buf @returns {any} */
export function decode(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), refs = /** @type {string[]} */ ([]), text = new TextDecoder(); let at = 0;
  const uint = () => { let v = 0, s = 0, b; do { if (at >= buf.length) throw Error('存檔不完整'); b = buf[at++]; v += (b & 127) * 2 ** s; s += 7; } while (b & 128); return v; };
  /** @returns {any} */
  const get = () => {
    const tag = dv.getUint8(at++);
    if (tag === NULL) return null;
    if (tag === UNDEF) return undefined;
    if (tag === TRUE || tag === FALSE) return tag === TRUE;
    if (tag === INT) { const u = uint(); return u % 2 ? -(u + 1) / 2 : u / 2; }
    if (tag === F64) { at += 8; return dv.getFloat64(at - 8, true); }
    if (tag === REF) { const s = refs[uint()]; if (s === undefined) throw Error('存檔不完整'); return s; }
    if (tag === STR) { const n = uint(); if (at + n > buf.length) throw Error('存檔不完整'); const s = text.decode(buf.subarray(at, at += n)); refs.push(s); return s; }
    if (tag === ARR) { const n = uint(); if (n > buf.length) throw Error('存檔不完整'); const a = []; for (let i = 0; i < n; i++) a.push(get()); return a; }
    if (tag === TYPED) { const T = TYPES[buf[at++]], n = uint() * T.BYTES_PER_ELEMENT, b = buf.slice(at, at += n); if (b.length !== n) throw Error('存檔不完整'); return new T(b.buffer); }
    if (tag === OBJ) { const n = uint(), o = /** @type {any} */ ({}); for (let i = 0; i < n; i++) { const k = get(); o[k] = get(); } return o; }
    throw Error('存檔不認得的記號');
  };
  const v = get(); if (at !== buf.length) throw Error('存檔後面多了東西');
  return v;
}

/** 位元組的雜湊，16 個十六進位字 @param {Uint8Array} b */
export function hashBytes(b) {
  let h = 0xdeadbeef, g = 0x41c6ce57;
  for (let i = 0; i < b.length; i++) { h = Math.imul(h ^ b[i], 2654435761); g = Math.imul(g ^ b[i], 1597334677); }
  h = Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(g ^ (g >>> 13), 3266489909); g = Math.imul(g ^ (g >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
  return (g >>> 0).toString(16).padStart(8, '0') + (h >>> 0).toString(16).padStart(8, '0');
}
/**
 * 把負零換成零，就地改。整場紀錄、輸入紀錄用 JSON 存，負零存完會變成零，而雜湊當它們是兩個值：
 * 凡是會進紀錄、之後又拿來開場的，交出去以前都先過這裡，讀回來才會一模一樣 @template T @param {T} v @returns {T}
 */
export function plusZero(v) {
  if (typeof v === 'number') return /** @type {any} */ (v + 0);
  if (v && typeof v === 'object') { const o = /** @type {any} */ (v); for (const k of Object.keys(o)) { const x = o[k]; if (typeof x === 'number') { if (x === 0) o[k] = 0; } else if (x && typeof x === 'object') plusZero(x); } }
  return v;
}
/** 內容的雜湊；和鍵的先後無關 @param {unknown} v */
export const hash = v => hashBytes(write(v, true));
