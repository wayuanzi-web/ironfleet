// 戰場上的目標標記：誰畫完整、誰只畫小三角、誰不畫，字放哪裡才不疊。純計算，畫在 draw/overlay.js。
// 只吃共同情報（`Snapshot.intel`），不看 `units` 裡的敵人。
/** @typedef {import('../public.d.ts').Contact} Contact */
/** @typedef {{x: number, y: number, w: number, h: number}} Rect */
/** @typedef {'full' | 'simple' | 'ally' | 'edge'} Tier */
/** @typedef {{ c: Contact, x: number, y: number, dist: number, tier: Tier, target: boolean, main: boolean, ally: boolean, sec: number | null, lines: string[], text: Rect | null, deg: number }} Mark */
const STAY = 1; // 名次至少維持幾秒
/** 預設幾個；鬆的時候可以多到 loose */
export const LIMITS = { full: 3, simple: 8, ally: 4, loose: { full: 5, simple: 16 }, crowd: 10 };
/** 四種大小（半徑，像素） */
export const SIZE = { main: 19, full: 15, simple: 7, ally: 7 };

/** 威脅排序：先造成傷害的在前，沒有要打誰的照距離。全部介面用這一份 @param {{sec: number | null, dist: number}} a */
export const threat = (a) => (a.sec === null ? 1000 + a.dist / 100 : a.sec);
/** @param {Rect} a @param {Rect} b @param {number} [gap] */
export const hits = (a, b, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

export function makeMarks() {
  /** @type {Map<number, {tier: 'full' | 'simple', since: number}>} */
  const kept = new Map();
  /** @type {Map<number, number>} 上一格字放哪一邊 */
  const side = new Map();
  /** @type {Mark[]} */
  let last = [];
  return {
    /** @param {{ contacts: readonly Contact[], own: readonly number[], target: number | null, mains: readonly number[], isAlly: (c: Contact) => boolean, bearing: (p: readonly number[]) => number,
     *   project: (p: import('../public.d.ts').Vec3) => readonly [number, number] | null, screen: {w: number, h: number}, aim: Rect | undefined, avoid: readonly Rect[],
     *   label: (c: Contact, dist: number, sec: number | null) => string[], size: (lines: string[]) => {w: number, h: number}, t: number, limits?: typeof LIMITS }} o @returns {Mark[]} 最急的在前 */
    pick({ contacts, own, target, mains, isAlly, bearing, project, screen, aim, avoid, label, size, t, limits = LIMITS }) {
      const foes = /** @type {Mark[]} */ ([]), allies = /** @type {Mark[]} */ ([]), edge = /** @type {Mark[]} */ ([]);
      for (const c of contacts) {
        const p = project(c.pos), dist = Math.hypot(c.pos[0] - own[0], c.pos[1] - own[1], c.pos[2] - own[2]);
        const seen = p && p[0] > 8 && p[1] > 8 && p[0] < screen.w - 8 && p[1] < screen.h - 8;
        const isTarget = c.unit !== undefined && c.unit === target, main = c.unit !== undefined && mains.includes(c.unit), ally = isAlly(c);
        /** @type {Mark} */
        const m = { c, x: p?.[0] ?? 0, y: p?.[1] ?? 0, dist, tier: 'simple', target: isTarget, main, ally, sec: c.threat?.etaSec ?? null, lines: [], text: null, deg: 0 };
        if (seen) (ally ? allies : foes).push(m);
        else if (isTarget || main) edge.push({ ...m, tier: 'edge', deg: bearing(c.pos) });
      }
      foes.sort((a, b) => Number(b.target) - Number(a.target) || threat(a) - threat(b));
      const loose = foes.length + allies.length <= limits.crowd;
      const most = loose ? limits.loose : limits;
      // 剛升上來不到 1 秒的先留著，其他照名次補
      const young = foes.filter((m) => { const k = kept.get(m.c.id); return k?.tier === 'full' && t - k.since < STAY; });
      const free = foes.filter((m) => m.main);
      const full = new Set([...new Set([...foes.filter((m) => m.target), ...young, ...foes])].filter((m) => !m.main).slice(0, most.full)); // 先去掉重複再取，目標才不會占兩個名額
      for (const m of free) full.add(m); // 主要目標不占名額
      const list = [...foes.filter((m) => full.has(m)), ...foes.filter((m) => !full.has(m)).slice(0, most.simple)];
      /** @type {Rect[]} */
      const used = [];
      let written = 0;
      for (const m of list) {
        if (full.has(m)) {
          m.tier = 'full';
          m.lines = label(m.c, m.dist, m.sec).filter(Boolean);
          m.text = m.lines.length ? spot(m, size(m.lines), [...(aim ? [aim] : []), ...avoid, ...used], screen, side) : null;
          // 避不開：目前目標、主要目標留著框不寫字；其他退成小三角
          if (m.text) { used.push(m.text); written++; } else if (m.lines.length && !m.target && !m.main) { m.tier = 'simple'; m.lines = []; }
        }
        const k = kept.get(m.c.id);
        if (k?.tier !== m.tier) kept.set(m.c.id, { tier: /** @type {'full' | 'simple'} */ (m.tier), since: t });
      }
      for (const id of kept.keys()) if (!list.some((m) => m.c.id === id)) { kept.delete(id); side.delete(id); }
      const [cx, cy] = [screen.w / 2, screen.h / 2];
      allies.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
      last = [...list, ...allies.slice(0, limits.ally).map((m) => ({ ...m, tier: /** @type {Tier} */ ('ally') })), ...edge];
      return last;
    },
    /** 手指點到誰：附近有好幾個時選最急的 @param {number} x @param {number} y @param {number} [r] */
    at(x, y, r = 34) {
      const near = last.filter((m) => !m.ally && m.tier !== 'edge' && m.c.unit !== undefined && (Math.hypot(m.x - x, m.y - y) <= r || (m.text && x >= m.text.x && x <= m.text.x + m.text.w && y >= m.text.y && y <= m.text.y + m.text.h)));
      return near.sort((a, b) => threat(a) - threat(b))[0] ?? null;
    },
  };
}
/** 字放框的右、左、下、上，第一個不疊的；上一格放的那邊先試，才不會跳來跳去 @param {Mark} m @param {{w: number, h: number}} s @param {Rect[]} avoid @param {{w: number, h: number}} screen @param {Map<number, number>} side @returns {Rect | null} */
function spot(m, s, avoid, screen, side) {
  const r = (m.main ? SIZE.main : SIZE.full) + 4;
  const at = [[m.x + r, m.y - s.h / 2], [m.x - r - s.w, m.y - s.h / 2], [m.x - s.w / 2, m.y + r], [m.x - s.w / 2, m.y - r - s.h]];
  const was = side.get(m.c.id) ?? 0;
  for (const i of [was, 0, 1, 2, 3]) {
    const b = { x: at[i][0], y: at[i][1], w: s.w, h: s.h };
    if (b.x < 4 || b.y < 4 || b.x + b.w > screen.w - 4 || b.y + b.h > screen.h - 4 || avoid.some((a) => hits(a, b, 2))) continue;
    side.set(m.c.id, i);
    return b;
  }
  return null;
}
