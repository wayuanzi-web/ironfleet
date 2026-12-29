// 戰役檔點名兵器上的東西：分區、艙、掛載。兵器表、船體檔、沉沒檔還沒做的就不查。
import { RESERVED } from '../tables/index.js';
import { near } from '../shape.js';
import { members } from './segments.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const zonesOf = (look, unit) => look.hull?.(unit)?.zones;

/** 這個名字在這一段是哪幾種兵器。角色照兵器分：兩種都算 */
export function unitsOf(file, S, name) {
  return [...new Set(members(S, name).flatMap((n) => {
    const G = S.groups.find((g) => g.id === n);
    if (G) return [G.unit];
    const u = S.roles[n] && (S.roles[n].unit ?? '@arms');
    return u === '@arms' ? Object.values(file.arms).map((a) => a?.units?.[n]).filter(Boolean) : u ? [u] : [];
  }))];
}
/** 開場狀態點名的分區與艙。units 有兩種以上時（史實、穿越各一種），有一種有就算 */
function state(v, units, p, report, look) {
  if (!isObj(v)) return;
  const zones = units.map((u) => zonesOf(look, u)).filter(Boolean).flat().map((z) => z.zone);
  const cells = units.map((u) => look.sink?.(u)?.compartments).filter(Boolean).flat().map((x) => x.id);
  const know = (all, z, q, what) => { if (all.length && !all.includes(z)) report.full(q, `${units.join('、')} 沒有${what} ${z}${near(z, new Set(all))}`); };
  for (const z of Object.keys(v.zones ?? {})) know(zones, z, `${p}.zones.${z}`, '分區');
  list(v.fires).forEach((x, i) => know(zones, x.zone, `${p}.fires.${i}.zone`, '分區'));
  list(v.flood).forEach((x, i) => know(cells, x.zone, `${p}.flood.${i}.zone`, '艙'));
}
function loadout(name, unit, p, report, look) {
  const u = look.unit?.(unit);
  if (!u?.move || name === undefined) return;
  const have = Object.keys(u.loadouts ?? {});
  if (!have.includes(name)) report.full(p, `${unit} 沒有掛載 ${name}${near(name, new Set(have))}`);
}
/** 命令要打的部位：分區名，或一整類（aa＝全部防空砲）。目標有好幾種時，有一種有就算 */
export function checkOrderPart(file, S, order, p, report, look) {
  if (!isObj(order)) return;
  if (order.part !== undefined && order.target !== undefined) {
    const names = [order.target].flat().filter((t) => typeof t === 'string' && t[0] !== '@' && !RESERVED.includes(t));
    const zones = names.flatMap((t) => unitsOf(file, S, t)).map((u) => zonesOf(look, u));
    const have = new Set(zones.filter(Boolean).flat().flatMap((z) => [z.zone, z.kind]));
    if (zones.length && zones.every(Boolean)) for (const x of [order.part].flat()) if (!have.has(x)) report.full(`${p}.part`, `${names.join('、')} 沒有部位 ${x}${near(x, have)}；寫分區名，或一整類`);
  }
  if (order.then) checkOrderPart(file, S, order.then, `${p}.then`, report, look);
}
export function checkParts(file, S, report, look = {}) {
  const p = `segments.${S.id}`;
  for (const g of S.groups) {
    state(g.initial, [g.unit], `${p}.groups.${g.id}.initial`, report, look);
    loadout(g.loadout, g.unit, `${p}.groups.${g.id}.loadout`, report, look);
    checkOrderPart(file, S, g.order, `${p}.groups.${g.id}.order`, report, look);
  }
  for (const [r, R] of Object.entries(S.roles)) {
    state(R.initial, unitsOf(file, S, r), `${p}.roles.${r}.initial`, report, look);
    checkOrderPart(file, S, R.order, `${p}.roles.${r}.order`, report, look);
  }
  for (const c of S.carry ?? []) if (c.group) state(c.worst, unitsOf(file, S, c.group), `${p}.carry.${c.group}.worst`, report, look);
  for (const [n, v] of Object.entries(S.ifSkipped ?? {})) state(v, unitsOf(file, S, n), `${p}.ifSkipped.${n}`, report, look);
  for (const e of S.events ?? []) for (const a of [e.do].flat()) if (a.to) checkOrderPart(file, S, a.to, `${p}.events.${e.id}.to`, report, look);
}
/** 每一種兵器推薦的、准用的掛載 */
export function checkLoadouts(file, report, look = {}) {
  for (const [a, k] of [['historic', 'loadouts'], ['breakthrough', 'recommend']]) for (const [r, l] of Object.entries(file.arms[a]?.[k] ?? {})) {
    const unit = file.arms[a].units[r];
    if (unit) for (const name of l) loadout(name, unit, `arms.${a}.${k}.${r}`, report, look);
  }
}
