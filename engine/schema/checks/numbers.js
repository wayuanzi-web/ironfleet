// 數字：同場幾個（名額，只列出）、來襲幾秒到（飛不到就擋）。
import { SLOTS, SLOT_OF, MOVES } from '../tables/index.js';
import { members } from './segments.js';
import { idOf } from './rampage.js';
import { marksOf, pointAt, reachOf } from '../lanes.js';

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

/**
 * 走廊：入口到「算到了」那一點的長度（arriveM，沒寫就是整條）÷ 速度。比它早一成以上就擋，因為飛不到，並說最早幾秒；晚到的不擋，晚一點從入口進場。
 * 寫了 arriveM 的，列出那一點離第一個目標多遠。spots(接點名)→ 一串點；where(名字)→ 開場在哪裡，算不出來是 null
 */
export function checkArrivals(S, report, look, spots, where = () => null) {
  for (const l of S.lanes ?? []) {
    const p = `segments.${S.id}.lanes.${l.id}`;
    // 走廊接點自己帶高度；一點一點寫的沒有
    const flat = Array.isArray(l.path) && !l.path.some((x) => typeof x === 'string' || x.length > 2);
    if (flat && l.altM === undefined && l.waves.some((w) => look.unit?.(S.groups.find((g) => g.id === w.group)?.unit)?.class === 'air')) report.bad(`${p}.altM`, '走的是飛機，路線又是一點一點寫的，要寫每一點多高（或一個數）');
    const flown = typeof l.path === 'string' ? spots(l.path) : l.path.map((x) => (typeof x === 'string' ? spots(x)?.[0] : x));
    const n = (typeof l.path === 'string' ? flown : l.path)?.length;
    if (n && l.altM && ![1, n].includes(l.altM.length)) report.bad(`${p}.altM`, `要一個數，或和路線一樣 ${n} 個，現在 ${l.altM.length} 個`);
    if (!flown || flown.some((x) => !x)) continue;
    // 另外寫了高度的，開場照寫的飛，長度也照它算
    const line = l.altM ? flown.map(([x, y], i) => [x, y, l.altM[i] ?? l.altM[0]]) : flown;
    const all = marksOf(line).at(-1);
    if (l.arriveM > all + 1) { report.bad(`${p}.arriveM`, `寫離入口 ${l.arriveM} 公尺，走廊全長只有 ${Math.floor(all)} 公尺`); continue; }
    const metres = reachOf(line, l.arriveM);
    const what = l.arriveM === undefined ? '走廊長' : '從入口到那裡';
    const here = l.arriveM === undefined ? null : pointAt(line, metres);
    for (const w of l.waves) {
      const G = S.groups.find((g) => g.id === w.group);
      const speed = G?.speed ?? cruiseOf(look.unit?.(G?.unit));
      if (speed) {
        const sec = metres / speed;
        if (w.arriveAt < sec * 0.9) report.bad(`${p}.waves`, `${w.group} 寫第 ${w.arriveAt} 秒到，可是${what} ${(metres / 1000).toFixed(1)} 公里、每秒 ${Math.round(speed)} 公尺，最早要 ${Math.round(sec)} 秒`);
      }
      const at = here && where(w.targets[0]);
      if (at) report.info(`${p}.arriveM`, `${w.group} 算到的那一點（離入口 ${l.arriveM} 公尺），離第一個目標 ${w.targets[0]} 開場的位置 ${Math.round(Math.hypot(here[0] - at[0], here[1] - at[1]))} 公尺`);
    }
  }
}
/** 一個名字開場在哪裡（[東, 北]）：分隊、角色、場上的一群（看第一隊）。走廊裡的、還沒擺的、角色站在船上的算不出來 */
export function whereIn(S, spots) {
  const spot = (v) => { const p = typeof v === 'string' ? spots(v)?.[0] : Array.isArray(v?.[0]) || typeof v?.[0] === 'string' ? spot(v[0]) : v; return Array.isArray(p) ? p : null; };
  return (name) => {
    const n = members(S, name)[0];
    return spot(S.groups.find((g) => g.id === n)?.at ?? S.roles?.[n]?.start?.at);
  };
}
/** 巡航速度：先看動法的 cruise，沒有就用最高速的八成 */
export function cruiseOf(unit) {
  const m = unit?.move?.[0];
  if (!m || !MOVES[m.kind]) return null;
  return m.params?.cruise ?? (m.params?.maxSpeed ? m.params.maxSpeed * 0.8 : null);
}
