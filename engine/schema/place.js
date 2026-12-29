// 位置：檔案的 [東, 北] 與 "@接點" → 引擎的座標 [東, 上, 南]，公尺。
import { TIDE } from './tables/index.js';

const flip = (n) => (n === 0 ? 0 : -n);
export const vec = ([e, n, h], y = 0) => [e, h ?? y, flip(n)];
/** 接點換成座標；`up` 是離地高，地面多高由世界加 */
export const anchorAt = (a) => ({ ...a, ...(a.at && { at: vec(a.at, a.up) }), ...(a.line && { line: a.line.map((p) => vec(p, a.up)) }), ...(a.poly && { poly: a.poly.map((p) => vec(p, a.up)) }) });
/** 範圍、線的中央 */
function middle(a) {
  if (a.at) return [...a.at];
  const l = a.line ?? a.poly;
  return [0, 1, 2].map((i) => l.reduce((n, p) => n + p[i], 0) / l.length);
}
/**
 * 交給 readyPart 的那一支。known＝這一段認得的接點：{ anchors: 名稱 → 換好的接點, sets, tides, cloudM: 雲底 }
 * 位置換成座標；範圍、線留著名字（拿掉 @），內容在 world.anchors
 */
export function placer(known) {
  const one = (name) => {
    const a = known.anchors[name];
    if (!a) throw new Error(`沒有接點 @${name}`);
    return a;
  };
  /** 一個名字是哪幾個接點：集合照清單，接點就是自己 */
  const names = (v) => known.sets?.[v.slice(1)] ?? [v.slice(1)];
  const point = (v) => (typeof v === 'string' ? middle(one(v.slice(1))) : vec(v));
  return {
    names, one, point,
    /** 這個位置自己帶的航向；寫座標的沒有，一串的用第一個 */
    hdgOf: (v) => { const at = Array.isArray(v) ? v[0] : v; return typeof at === 'string' ? { hdg: one(names(at)[0]).hdg ?? 0 } : {}; },
    /** 一串接點每一個的航向；只有一個位置、或裡面有寫座標的，沒有 */
    hdgsOf: (v) => {
      const l = Array.isArray(v) ? v : known.sets?.[String(v).slice(1)] && names(v).map((n) => `@${n}`);
      return l && l.every((x) => typeof x === 'string') ? { hdgs: l.map((x) => one(x.slice(1)).hdg ?? 0) } : {};
    },
    anchor: anchorAt,
    /** 遮蔽區沒寫的格子補好，漂的方向從［東, 北］換成［東, 南］ */
    area: (a, raw) => ({
      ...a, radiusM: a.radiusM ?? one(raw.at.slice(1)).r, topM: a.topM ?? (a.kind === 'smoke' ? 400 : known.cloudM ?? 1000),
      blocks: a.blocks ?? (a.kind === 'cloud-hole' ? [] : ['eye', 'lock']), drift: [a.drift[0], flip(a.drift[1])],
    }),
    place(kind, v) {
      if (kind === 'pos') return point(v);
      if (kind === 'poss') {
        if (typeof v === 'string') { const l = names(v).map((n) => middle(one(n))); return known.sets?.[v.slice(1)] ? l : l[0]; }
        return typeof v[0] === 'number' ? vec(v) : v.map(point);
      }
      if (kind === 'path') return typeof v === 'string' ? one(v.slice(1)).line.map((p) => [...p]) : v.map(point);
      if (kind === 'spots') return names(v).map((n) => ({ at: middle(one(n)), hdg: one(n).hdg ?? 0 }));
      if (typeof v !== 'string') return v;
      const n = v.slice(1);
      if (!n.startsWith(TIDE)) { one(n); return n; }
      const m = known.tides?.[n.slice(TIDE.length)];
      if (m === undefined) throw new Error(`沒有潮位 ${v}`);
      return m;
    },
  };
}
