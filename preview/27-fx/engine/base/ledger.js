// 記憶體記帳：瀏覽器不告訴我們用了多少，所以每樣東西要的時候就報一筆。到八成開始請人放，放到七成二停。
/** @typedef {import('../public.d.ts').MemoryKind} MemoryKind */
/** @typedef {import('../public.d.ts').MemoryLedger} MemoryLedger */
export const MB = 1048576;
/** 貼圖：每點 4 位元組，含縮小版 @param {number} w @param {number} h */
export const textureBytes = (w, h, mips = true) => Math.round(w * h * 4 * (mips ? 4 / 3 : 1));
/** 主畫面：四重取樣每點 40 位元組，不開是 16（試水 w 的算法）；`samples` 是 1 就是沒開 @param {number} w @param {number} h @param {number} samples */
export const screenBytes = (w, h, samples) => Math.round(w * h * (samples > 1 ? 8 * samples + 8 : 16));
/** 小窗這種自己開的畫布：顏色每點 `color` 位元組，加深度 4 @param {number} w @param {number} h */
export const targetBytes = (w, h, color = 8) => Math.round(w * h * (color + 4));

/** @typedef {{ startAt: number, stopAt: number, codeMB: number }} Marks */
/**
 * @param {number} memoryMB 門檻，上限檔 `guard.memoryMB`
 * @param {Marks} marks 上限檔 `guard.memory`
 * @param {(freed: { by: readonly string[], bytes: number, short: boolean }) => void} [onRelief] 真的放掉東西以後叫一次；`short`＝放完還是超過
 * @returns {MemoryLedger & { byKind(): Record<string, number>, list(): { kind: MemoryKind, label: string, bytes: number }[], room(bytes: number): boolean, idle(): boolean, relieve(): void }}
 */
export function makeLedger(memoryMB, marks, onRelief = () => {}) {
  const limit = memoryMB * MB;
  /** @type {Set<{ kind: MemoryKind, label: string, bytes: number }>} */
  const rows = new Set();
  /** @type {readonly { readonly id: string, free(needBytes: number): number }[]} */
  let order = [];
  let total = 0, busy = false, gaveUpAt = 0;
  /** 照順序請人放。量的是帳上真的少了多少，不信回傳的數字 */
  const relieve = () => {
    if (busy || total <= limit * marks.startAt) return;
    // 上次全部問過還是放不下來：再多 1% 才重問，不要每一筆都白跑一輪
    if (gaveUpAt && total < gaveUpAt + limit * 0.01) return;
    busy = true;
    const was = total, goal = limit * marks.stopAt, by = [];
    try {
      for (const o of order) { if (total <= goal) break; const t = total; o.free(total - goal); if (total < t) by.push(o.id); }
    } finally { busy = false; }
    const short = total > limit * marks.startAt; gaveUpAt = short ? total : 0;
    if (by.length || short) onRelief({ by, bytes: was - total, short });
  };
  const self = {
    limit, get total() { return total; }, relieve,
    /** @param {MemoryKind} kind @param {number} bytes @param {string} label */
    add(kind, bytes, label) {
      if (!(bytes >= 0)) throw Error(`記帳的位元組不對：${label} ${bytes}`);
      const row = { kind, label, bytes }; rows.add(row); total += bytes; relieve();
      return () => { if (rows.delete(row)) total -= bytes; };
    },
    /** @param {readonly { readonly id: string, free(needBytes: number): number }[]} list */
    onPressure(list) { order = list; gaveUpAt = 0; },
    byKind() { const o = /** @type {Record<string, number>} */ ({}); for (const r of rows) o[r.kind] = (o[r.kind] || 0) + r.bytes; return o; },
    list: () => [...rows].map(r => ({ ...r })),
    /** 再多這麼多，還到不了開始放的那條線 @param {number} bytes */
    room: bytes => total + bytes < limit * marks.startAt,
    /** 低於七成：沒人要的先留著，下一段可能用得到 */
    idle: () => total < limit * 0.7,
  };
  self.add('code', marks.codeMB * MB, '程式與瀏覽器');
  return self;
}
