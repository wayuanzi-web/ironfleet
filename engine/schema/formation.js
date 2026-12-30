// 「相對某一隊」的寫法換成一般的位置：分隊的 offset、開場 goto 的 aheadM、無雙進場點的 offset。
// 全部補丁套完才換，所以換掉旗艦的航向，整個隊形就跟著轉。進出都是檔案的寫法：[東, 北]、度、順時針。
import { isObj } from './shape.js';

const byId = (l, id) => l?.find((x) => x.id === id);
const rad = (d) => (d * Math.PI) / 180;
/** 公尺，到公分；不出現 -0 */
const round = (n) => Math.round(n * 100) / 100 + 0;
const move = ([e, n, ...up], east, north) => [round(e + east), round(n + north), ...up];
/** 朝 hdg 的前方 fwd 公尺、右邊 right 公尺，是往東、往北各多少 */
const shift = (hdg, fwd, right) => [fwd * Math.sin(rad(hdg)) + right * Math.cos(rad(hdg)), fwd * Math.cos(rad(hdg)) - right * Math.sin(rad(hdg))];
const turned = (hdg, by) => (((hdg + by) % 360) + 360) % 360;
/** 接點 → { at, hdg }；座標照抄；一串的、範圍與線、查不到的是 null */
export const spotIn = (anchors) => (v) => {
  if (typeof v === 'string') { const a = anchors?.[v.slice(1)]; return a?.at ? { at: a.at, hdg: a.hdg } : null; }
  return Array.isArray(v) && typeof v[0] === 'number' ? { at: v } : null;
};

/**
 * 一段換好的樣子，原來那一份不動；沒有用到的原樣交回。
 *   spot　spotIn() 給的　　cruise　兵器代號 → 巡航速度，不知道就不給
 * 換不出來的（那一隊不在、位置查不到）留著原來的寫法，由檢查去講
 */
export function stand(S, spot, cruise = () => undefined) {
  const base = new Map(); // 那一隊開場在哪、朝哪
  const of = (id) => {
    if (base.has(id)) return base.get(id);
    const g = byId(S.groups, id);
    const at = g && !g.offset && spot(g.at);
    const out = at ? { g, at: at.at, hdg: g.hdg ?? at.hdg ?? 0, speed: g.speed ?? cruise(g.unit) } : null;
    base.set(id, out);
    return out;
  };
  const ahead = (o, at, hdg) => {
    if (o?.do !== 'goto' || o.aheadM === undefined || o.at !== undefined) return o;
    const { aheadM, ...rest } = o;
    return { ...rest, at: move(at, ...shift(hdg, aheadM, 0)) };
  };
  const group = (g) => {
    if (!g.offset) {
      if (g.order?.aheadM === undefined) return g;
      const b = of(g.id);
      return b ? { ...g, order: ahead(g.order, b.at, b.hdg) } : g;
    }
    const b = of(g.offset.of);
    if (!b) return g;
    const { offset, ...rest } = g;
    const by = shift(b.hdg, offset.fwdM, offset.rightM);
    const at = move(b.at, ...by);
    const hdg = g.hdg ?? b.hdg;
    const speed = g.speed ?? b.speed;
    // 沒寫命令：跟著走，目的地加上同樣的位移
    const lead = ahead(b.g.order, b.at, b.hdg);
    const to = lead?.do === 'goto' ? spot(lead.at)?.at : null;
    const order = g.order ? ahead(g.order, at, hdg) : to ? { ...lead, at: move(to, ...by) } : undefined;
    return { ...rest, at, hdg, ...(speed !== undefined && { speed }), ...(order && { order }) };
  };
  // 無雙的進場點：先照開場的位置算一份；進場那一刻在哪，由核心照 offset 再算（CAP-102）
  const come = (p) => {
    const b = isObj(p) && p.offset && of(p.offset.of);
    return b ? { ...p, at: move(b.at, ...shift(b.hdg, p.offset.fwdM, p.offset.rightM)), hdg: turned(b.hdg, p.turnDeg ?? 0) } : p;
  };
  const wave = (x) => ({ ...x, ...(Array.isArray(x.from) && { from: x.from.map(come) }), ...(Array.isArray(x.spots) && { spots: x.spots.map(come) }) });
  const R = S.rampage;
  const own = R?.byArms?.historic?.scale;
  return {
    ...S, groups: S.groups.map(group),
    ...(R && { rampage: {
      ...R, ...(R.scale && { scale: R.scale.map(wave) }),
      ...(own && { byArms: { ...R.byArms, historic: { ...R.byArms.historic, scale: Object.fromEntries(Object.entries(own).map(([k, x]) => [k, wave(x)])) } } }),
    } }),
  };
}

/**
 * 換好以後站得對不對：[{ id, say, soft? }]。只看用到這兩種寫法的隊，和它們旁邊的船。
 *   fleet　[{ id, at: [東, 北], to: 目的地或 null, lengthM: 多長或 null, speed, moved: 用到這兩種寫法 }]，只放船
 *   edgeM　離中心最遠幾公尺；center　中心；lastSec　這一段最久打幾秒，不知道是 null
 */
export function standing(fleet, { edgeM, center = [0, 0], lastSec = null }) {
  const out = [];
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const km = (m) => (m / 1000).toFixed(1);
  fleet.forEach((a, i) => {
    for (const b of fleet.slice(i + 1)) if (a.moved || b.moved) {
      const need = ((a.lengthM ?? 100) + (b.lengthM ?? 100)) / 2;
      const gap = far(a.at, b.at);
      if (gap < need) out.push({ id: a.moved ? a.id : b.id, say: `開場時 ${a.id} 和 ${b.id} 只差 ${Math.round(gap)} 公尺，會疊在一起；至少 ${Math.round(need)}` });
    }
    if (!a.moved) return;
    if (far(a.at, center) > edgeM) out.push({ id: a.id, say: `換算後開場離中心 ${km(far(a.at, center))} 公里，超出 ${km(edgeM)}` });
    if (!a.to) return;
    if (far(a.to, center) > edgeM) out.push({ id: a.id, say: `換算後目的地離中心 ${km(far(a.to, center))} 公里，超出 ${km(edgeM)}` });
    if (lastSec && a.speed && far(a.at, a.to) / a.speed < lastSec) out.push({ id: a.id, say: `每秒 ${+a.speed.toFixed(1)} 公尺，第 ${Math.round(far(a.at, a.to) / a.speed)} 秒就到目的地，這一段最久 ${Math.round(lastSec)} 秒，後面會停下來`, soft: true });
  });
  return out;
}
