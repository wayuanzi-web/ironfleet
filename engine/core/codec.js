// 純資料 ⇄ 位元組，與雜湊。數字逐位元相同（含 −0、無限大、NaN），JSON 做不到，所以自己寫。
// 收：null、布林、數字、字串、陣列、普通物件、定型陣列。別的（函式、Map、類別）一律丟例外：狀態裡不該有。
const NULL = 0, FALSE = 1, TRUE = 2, INT = 3, F64 = 4, STR = 5, REF = 6, ARR = 7, OBJ = 8, TYPED = 9, UNDEF = 10;
const TYPES = [Float64Array, Float32Array, Int32Array, Uint32Array, Int16Array, Uint16Array, Int8Array, Uint8Array];

/** @param {unknown} value @returns {Uint8Array} */
export function encode(value) {
  let buf = new Uint8Array(65536), dv = new DataView(buf.buffer), at = 0;
  const refs = new Map(), text = new TextEncoder();
  const room = (/** @type {number} */ n) => {
    if (at + n <= buf.length) return;
    const b = new Uint8Array(Math.max(buf.length * 2, at + n)); b.set(buf); buf = b; dv = new DataView(b.buffer);
  };
  const byte = (/** @type {number} */ v) => { room(1); buf[at++] = v; };
  const uint = (/** @type {number} */ v) => { room(5); while (v > 127) { buf[at++] = (v & 127) | 128; v >>>= 7; } buf[at++] = v; };
  const str = (/** @type {string} */ s) => {
    const i = refs.get(s);
    if (i !== undefined) { byte(REF); uint(i); return; }
    refs.set(s, refs.size); const b = text.encode(s); byte(STR); uint(b.length); room(b.length); buf.set(b, at); at += b.length;
  };
  /** @param {any} v */
  const put = v => {
    if (v === null) return byte(NULL);
    if (v === undefined) return byte(UNDEF);
    if (typeof v === 'boolean') return byte(v ? TRUE : FALSE);
    if (typeof v === 'string') return str(v);
    if (typeof v === 'number') {
      if (Number.isInteger(v) && Math.abs(v) < 0x3fffffff && !Object.is(v, -0)) { byte(INT); return uint(((v << 1) ^ (v >> 31)) >>> 0); }
      byte(F64); room(8); dv.setFloat64(at, v, true); at += 8; return;
    }
    if (Array.isArray(v)) { byte(ARR); uint(v.length); for (const x of v) put(x); return; }
    const t = TYPES.findIndex(T => v instanceof T);
    if (t >= 0) { byte(TYPED); byte(t); uint(v.length); room(v.byteLength); buf.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), at); at += v.byteLength; return; }
    const p = Object.getPrototypeOf(v);
    if (typeof v !== 'object' || (p !== Object.prototype && p !== null)) throw Error('存檔只收純資料，不收 ' + (v?.constructor?.name ?? typeof v));
    const ks = Object.keys(v); byte(OBJ); uint(ks.length); for (const k of ks) { str(k); put(v[k]); }
  };
  put(value);
  return buf.slice(0, at);
}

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
/** 內容的雜湊；和鍵的先後無關 @param {unknown} v */
export const hash = v => hashBytes(encode(sorted(v)));
/** @param {any} v @returns {any} */
const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' && !ArrayBuffer.isView(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
