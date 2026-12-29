// 數字：同場幾個（名額，只列出）、來襲幾秒到（算出來和寫的不合就擋）。
import { SLOTS, SLOT_OF, MOVES } from '../tables/index.js';
import { members } from './segments.js';
import { idOf } from './rampage.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const countOf = (g) => (isObj(g.count) ? Math.max(...g.count.table.map((t) => t[1])) : g.count ?? 1);
const NAME = { ship: '船', air: '機', vehicle: '車', fixed: '點', squad: '隊' };

/**
 * 一段最多同時有幾個，照最壞情況加總（分批來的也當成同時在場）。classOf(兵器代號)→ 哪一類；不知道的算進 unknown。
 * 回傳 { live, total, slots, over: [哪一類], unknown: [兵器], waves: [每一群的說明] }
 */
export function slotsOf(file, S, arms, x, classOf) {
  const live = { ship: 0, air: 0, vehicle: 0, fixed: 0, squad: 0 };
  const total = { ...live };
  const unknown = new Set();
  const waves = [];
  const add = (unit, n, all = n) => { const k = SLOT_OF[classOf(unit)]; if (!k) { unknown.add(unit); return; } live[k] += n; total[k] += all; };
  const scaled = new Set();
  const h = arms === 'historic' ? S.rampage?.byArms?.historic : null;
  if (x) for (const s0 of S.rampage?.scale ?? []) {
    const s = { ...s0, ...h?.scale?.[idOf(s0)] };
    const groups = members(S, s.group).map((g) => S.groups.find((y) => y.id === g)).filter(Boolean);
    groups.forEach((g) => scaled.add(g.id));
    const base = s.base ?? groups.reduce((n, g) => n + countOf(g), 0);
    if (groups[0]) add(groups[0].unit, Math.min(s.liveMax, base * x), base * x);
    waves.push({ id: idOf(s0), base, all: base * x, batch: s.batch, liveMax: s.liveMax, more: Math.ceil(Math.max(0, base * x - s.liveMax) / s.batch) });
  }
  for (const g of S.groups) if (!scaled.has(g.id) && (g.presence ?? 'full') === 'full') add(g.unit, countOf(g));
  for (const [r, R] of Object.entries(S.roles)) {
    if (R.shareWith || R.ifNotChosen === 'absent') continue;
    const u = (R.unit ?? '@arms') === '@arms' ? file.arms[arms]?.units?.[r] : R.unit;
    if (u) add(u, 1);
  }
  const slots = { ...SLOTS };
  for (const b of S.budget ?? []) if (b.item.startsWith('slots.')) slots[b.item.slice(6)] = b.to === 'unlimited' ? Infinity : b.to;
  return { live, total, slots, over: Object.keys(live).filter((k) => live[k] > slots[k]), unknown: [...unknown], waves };
}
export const slotText = (n) => ['ship', 'air', 'vehicle', 'fixed', 'squad'].map((k) => n[k]).join('／');
export function noteSlots(file, S, arms, x, classOf, report) {
  const n = slotsOf(file, S, arms, x, classOf);
  for (const k of n.over) report.info(`segments.${S.id}.budget`, `${NAME[k]}最多同場 ${n.live[k]}，超過名額 ${n.slots[k]}（${arms}${x ? ` ×${x}` : ''}）${S.budget?.some((b) => b.item === `slots.${k}`) ? '' : '，沒寫理由'}`);
  return n;
}

/** 走廊：長度 ÷ 機種的巡航速度，和 arriveAt 差超過一成就擋，並說正確的秒數。spots(接點名)→ 一串點 */
export function checkArrivals(S, report, look, spots) {
  for (const l of S.lanes ?? []) {
    const q = `segments.${S.id}.lanes.${l.id}.altM`;
    // 走廊接點自己帶高度；一點一點寫的沒有
    const flat = Array.isArray(l.path) && !l.path.some((x) => typeof x === 'string' || x.length > 2);
    if (flat && l.altM === undefined && l.waves.some((w) => look.unit?.(S.groups.find((g) => g.id === w.group)?.unit)?.class === 'air')) report.bad(q, '走的是飛機，路線又是一點一點寫的，要寫每一點多高（或一個數）');
    if (Array.isArray(l.path) && l.altM && ![1, l.path.length].includes(l.altM.length)) report.bad(q, `要一個數，或和路線一樣 ${l.path.length} 個，現在 ${l.altM.length} 個`);
    const line = typeof l.path === 'string' ? spots(l.path) : l.path.map((x) => (typeof x === 'string' ? spots(x)?.[0] : x));
    if (!line || line.some((x) => !x)) continue;
    const metres = line.slice(1).reduce((n, b, i) => n + Math.hypot(b[0] - line[i][0], b[1] - line[i][1], (b[2] ?? 0) - (line[i][2] ?? 0)), 0);
    for (const w of l.waves) {
      const G = S.groups.find((g) => g.id === w.group);
      const speed = G?.speed ?? cruiseOf(look.unit?.(G?.unit));
      if (!speed) continue;
      const sec = metres / speed;
      if (Math.abs(sec - w.arriveAt) > sec * 0.1) report.bad(`segments.${S.id}.lanes.${l.id}.waves`, `${w.group} 寫第 ${w.arriveAt} 秒到，可是走廊長 ${(metres / 1000).toFixed(1)} 公里、每秒 ${Math.round(speed)} 公尺，要 ${Math.round(sec)} 秒`);
    }
  }
}
/** 巡航速度：先看動法的 cruise，沒有就用最高速的八成 */
export function cruiseOf(unit) {
  const m = unit?.move?.[0];
  if (!m || !MOVES[m.kind]) return null;
  return m.params?.cruise ?? (m.params?.maxSpeed ? m.params.maxSpeed * 0.8 : null);
}
