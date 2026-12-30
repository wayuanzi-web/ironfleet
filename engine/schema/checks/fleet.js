// 「相對某一隊」的寫法（formation.js）：格子寫得對不對，換算以後艦隊站不站得開、走不走得到。
import { partsOf } from '../conds.js';
import { spotIn, stand, standing } from '../formation.js';
import { cruiseOf, countOf } from './numbers.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const byId = (l, id) => l?.find((x) => x.id === id);
/** 這一段的接點：純海面寫在戰役檔，有地形的在場景檔；沒有是 null */
export const anchorsOf = (S, look) => (S.world?.terrain === 'open-sea' ? S.world.anchors : look.anchors?.(S.world?.terrain)?.anchors) ?? null;
/** 一個位置寫了好幾個點 */
const many = (at) => Array.isArray(at) && typeof at[0] !== 'number';

/** 相對的那一隊要是：在這一段、只有一艘、自己寫一個位置 */
export function checkOffsets(S, p, report) {
  const inLane = (id) => S.lanes?.some((l) => l.waves.some((w) => w.group === id));
  const lead = (o, q, self) => {
    if (!isObj(o) || typeof o.of !== 'string') return null;
    const g = byId(S.groups, o.of);
    const no = (say) => { report.bad(`${q}.of`, say); return null; };
    // 名字不在這一段的，欄位檢查已經說了
    if (!g) return S.sets?.[o.of] || S.roles?.[o.of] || o.of === 'player' ? no(`${o.of} 不是分隊，要寫一隊的代號`) : null;
    if (g.id === self) return no('不能相對自己');
    if (g.offset) return no(`${g.id} 自己也是相對別人的，直接寫 ${g.offset.of}`);
    if (g.at === undefined || inLane(g.id) || many(g.at)) return no(`${g.id} 要自己寫一個位置（at），不能是一串，也不能從走廊進場`);
    if (countOf(g) !== 1) return no(`${g.id} 有 ${countOf(g)} 個，不知道相對哪一個；拆出一艘來當中心`);
    return g;
  };
  for (const g of S.groups) {
    const q = `${p}.groups.${g.id}`;
    if (g.offset) {
      const b = lead(g.offset, `${q}.offset`, g.id);
      if (b && !g.order && !['goto', 'hold', undefined].includes(b.order?.do)) report.bad(`${q}.order`, `${b.id} 的命令是 ${b.order.do}，不知道怎麼跟，要自己寫命令`);
    } else if (g.order?.aheadM !== undefined && (g.at === undefined || inLane(g.id) || many(g.at))) report.bad(`${q}.order.aheadM`, '要自己寫一個位置（at）才知道從哪裡往前走');
  }
  const waves = [...(S.rampage?.scale ?? []).map((x, i) => [x, `${p}.rampage.scale.${x.id ?? [x.group].flat()[0] ?? i}`]), ...Object.entries(S.rampage?.byArms?.historic?.scale ?? {}).map(([k, x]) => [x, `${p}.rampage.byArms.historic.scale.${k}`])];
  for (const [x, q] of waves) for (const k of ['from', 'spots']) if (Array.isArray(x[k])) x[k].forEach((y, i) => { if (isObj(y) && y.offset) lead(y.offset, `${q}.${k}.${i}.offset`); });
}
/** 指定打法改目的地：那一隊原本就要是 goto，或照別人走的 */
export function checkBound(S, orders, q, report) {
  for (const o of orders ?? []) for (const x of Array.isArray(o.patch) ? o.patch : []) {
    const [, id] = /^groups\.([^.]+)\.order\./.exec(x.set ?? x.add ?? x.remove ?? '') ?? [];
    const g = id && byId(S.groups, id);
    if (g && g.order?.do !== 'goto') report.bad(`${q}.${o.id}.patch`, `${id} 的命令${g.order ? `是 ${g.order.do}` : '沒寫'}，指定打法只能改 goto 的目的地`);
  }
}
/** 最外層的時間保底：最早到的那一個，秒 */
const capOf = (c) => {
  if (!isObj(c)) return null;
  if (typeof c.t === 'number') return c.t;
  const l = c.any ? partsOf(c).map(capOf).filter((n) => n !== null) : [];
  return l.length ? Math.min(...l) : null;
};
/** 展開後的一段，照開場會用的換算擺一次 */
export function checkFleet(S, look, report) {
  const uses = (g) => Boolean(g.offset || g.order?.aheadM !== undefined);
  if (!S.groups.some(uses)) return;
  const spot = spotIn(anchorsOf(S, look));
  const now = stand(S, spot, (u) => cruiseOf(look.unit?.(u)) ?? undefined);
  const long = (u) => { const s = look.hull?.(u)?.size; return s ? s.hi[2] - s.lo[2] : null; };
  const fleet = now.groups.flatMap((g, i) => {
    const at = spot(g.at)?.at;
    const cls = look.unit?.(g.unit)?.class;
    if (!at || (cls && cls !== 'ship' && cls !== 'sub') || g.enter === 'event') return [];
    return [{ id: g.id, at, to: g.order?.do === 'goto' ? spot(g.order.at)?.at ?? null : null, lengthM: long(g.unit), speed: g.order?.speed ?? g.speed ?? cruiseOf(look.unit?.(g.unit)), moved: uses(S.groups[i]) }];
  });
  const center = S.world.origin ? spot(S.world.origin)?.at : undefined;
  for (const x of standing(fleet, { edgeM: (S.world.radiusKm ?? 40) * 1000, center, lastSec: capOf(S.endWhen) })) report[x.soft ? 'warn' : 'bad'](`segments.${S.id}.groups.${x.id}`, x.say);
}
