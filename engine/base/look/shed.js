// 掉了的零件不再畫：照快照裡那一區壞到幾成現算，不記「掉過沒有」。所以倒回去會再出現，讀存檔以後第一格就對。
// 哪一件算掉了，和「掉下來的效果」問同一個函式，兩邊一定同一格。
import { fallen } from '../../fx/director/gather.js';
/** 小砲與天線不是一個節點：`mounts` 是擺放表的代號，天線看兩頭綁在哪一件上 @typedef {{ zone: string, nodes?: string[], mounts?: string[], lo: number[], hi: number[], when?: number }} Drop */
const NONE = /** @type {ReadonlySet<string>} */ (new Set());
/** 一件底下的全部名字 @param {Drop} d */
const namesOf = d => [...d.nodes ?? [], ...d.mounts ?? []];

export function makeShed() {
  /** @type {Map<number, { gone: string[], off: ReadonlySet<string>, seen: number }>} */ const all = new Map(); let tick = 0;
  return {
    begin() { tick++; },
    /** 這一台現在不畫哪幾個名字（節點或小砲）；沒有就是 null @param {number} id @param {{ zones: any }} u @param {any} body `hull.json` @returns {ReadonlySet<string> | null} */
    of(id, u, body) {
      if (!body?.drops) return null; const gone = fallen(body, u.zones); let s = all.get(id); if (!s) all.set(id, s = { gone: [], off: NONE, seen: 0 }); s.seen = tick;
      if (gone.length !== s.gone.length || gone.some((n, i) => n !== /** @type {any} */ (s).gone[i])) { s.gone = gone; s.off = new Set(gone.flatMap(n => namesOf(body.drops[n]))); }
      return s.off.size ? s.off : null;
    },
    end() { for (const [id, s] of all) if (s.seen !== tick) all.delete(id); },
    clear() { all.clear(); },
  };
}

/** 天線分堆：有一頭綁在會掉的零件上的，跟著那一件一起不見 @param {number[][][]} lines @param {Record<string, Drop> | undefined} drops @returns {{ names: string[], lines: number[][][] }[]} */
export function tied(lines, drops) {
  const out = /** @type {Map<string, { names: string[], lines: number[][][] }>} */ (new Map()), list = Object.values(drops ?? {}), near = (/** @type {number[]} */ p, /** @type {Drop} */ d) => p.every((v, i) => v > d.lo[i] - .5 && v < d.hi[i] + .5);
  for (const l of lines) { const names = list.filter(d => near(l[0], d) || near(l[l.length - 1], d)).flatMap(namesOf), key = names.join(), g = out.get(key); if (g) g.lines.push(l); else out.set(key, { names, lines: [l] }); }
  return [...out.values()];
}
