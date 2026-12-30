// 無雙一局一局跑，不開瀏覽器：node test/shell/horde.mjs 局數 [slow] [historic|breakthrough] [2|3]。替身駕駛會飛會打；印每一種兵器、倍數的輸贏、總數、換了幾架。`slow`＝慢打
import { limits, openSlots } from '../../engine/core/index.js';
import { SWARM } from './content.js';
import { rig, settle } from './rig.mjs';
/** 替身駕駛：每四分之一秒叫一次，會追、會打 */
export function pilot() {
  let out = 0;
  return (/** @type {any} */ b, /** @type {number} */ i, slow = false) => {
    const s = b.snapshot(), p = s.player, me = p.unit === null ? null : s.units.get(p.unit);
    if (me) {
      const c = p.target?.unit ? s.units.get(p.target.unit) : null; if (!c || i % 16 === 0) b.act('target.next'); if (c && (!slow || i % 100 === 0)) b.act('drop.main'); if (!slow && i % 40 === 1) b.act('fire.main');
      // 保持 600 公尺高，朝目標飛；太近就先直直飛出去再回頭，不去撞船
      const v = c ? [c.pos[0] - me.pos[0], c.pos[2] - me.pos[2]] : [0, -1], l = Math.hypot(...v) || 1; if (l < 1800) out = i + 24; const to = i < out ? [me.vel[0], me.vel[2]] : v, n = Math.hypot(...to) || 1, y = Math.max(-0.2, Math.min(0.35, (600 - me.pos[1]) / 1500));
      b.act('steer', { as: 'circle', x: 0, y: 0, dir: [to[0] / n * Math.sqrt(1 - y * y), y, to[1] / n * Math.sqrt(1 - y * y)] });
    }
  };
}
/** @param {{ rampage: 0 | 2 | 3, arms?: 'historic' | 'breakthrough', seed?: number, difficulty?: string, slow?: boolean, cap?: number }} o `slow`＝每 25 秒才丟一次彈，看上一批還在場時下一批照不照樣來。`seen.late`＝還有沒進場的、上一批進來超過 41 秒了卻還沒叫下一批的次數，要是 0 */
export async function round({ rampage, arms = 'historic', seed = 1, difficulty = 'normal', slow = false, cap = 730 }) {
  const { flow, log } = rig({ crew: () => ({ seed, slots: openSlots(limits.guard.stepMs, limits) }) });
  await flow.begin({ schema: 1, ...SWARM, arms, rampage, difficulty, challenges: [], variants: [], pickedOrder: null, path: [] });
  const b = flow.battle, setup = flow.place.setup, seen = { live: 0, standby: 0, combo: 0, late: 0, enter: /** @type {number[]} */ ([]) }; let batches = 0; const drive = pilot();
  for (let i = 0; flow.state === 'fight' && i < cap * 4; i++) {
    drive(b, i, slow);
    for (let k = 0; k < 15 && flow.state === 'fight'; k++) flow.frame(1 / 60);
    if (flow.state !== 'fight') break; const now = b.snapshot(), r = now.rampage; if (!r) continue;
    seen.live = Math.max(seen.live, [...now.units.values()].filter((u) => u.group === 'cap' && (u.life === 'ok' || u.life === 'doomed')).length); if (r.groups.some((g) => g.state === 'standby')) seen.standby++; if (r.combo) seen.combo = Math.max(seen.combo, r.combo.count);
    const n = r.groups.find((g) => g.group === 'cap')?.entered ?? 0; if (n > batches) { batches = n; seen.enter.push(Math.round(now.t)); }
    const w = r.groups.find((g) => g.group === 'cap'); if (w && w.entered < w.total && w.state === 'idle' && now.t - seen.enter[seen.enter.length - 1] > 41) seen.late++;
    if (i % 40 === 0) await settle();
  }
  await settle(); const seg = flow.run?.path.at(-1), res = seg?.kind === 'seg' ? seg.result : null, state = flow.state; await flow.quit({ forget: true });
  return { res, state, lost: log.filter((e) => e === 'player-lost').length, seen, setup, chain: flow.chain };
}
if (import.meta.filename === process.argv[1]) {
  const say = process.argv.slice(2), n = Number(say[0] ?? 10), slow = say.includes('slow'), pick = (/** @type {any[]} */ all) => all.filter((x) => say.slice(1).includes(String(x))).concat(all.some((x) => say.slice(1).includes(String(x))) ? [] : all);
  for (const arms of pick(['historic', 'breakthrough'])) for (const rampage of pick([2, 3])) {
    const t0 = performance.now(), sum = /** @type {Record<string, number>} */ ({}); let sec = 0, lost = 0, swaps = 0, bad = 0, crowd = 0, late = 0;
    for (let i = 0; i < n; i++) {
      const g = await round({ rampage, arms, seed: 1000 + i, slow }); if (!g.res) { bad++; continue; }
      const total = g.res.units.filter((u) => u.group === 'cap').length; if (total !== 6 * rampage || g.res.units.filter((u) => u.group === 'dd').length !== 2 * rampage) lost++;
      sum[`${g.res.outcome}/${g.res.ended}`] = (sum[`${g.res.outcome}/${g.res.ended}`] ?? 0) + 1; sec += g.res.step / 60; swaps += g.lost; crowd = Math.max(crowd, g.seen.live); late += g.seen.late;
    }
    console.log(`${arms} ${rampage} 倍 ${n} 局：${JSON.stringify(sum)}，沒收場 ${bad}，總數不對 ${lost}，敵機最多同場 ${crowd}（上限 8），該叫沒叫 ${late}，平均 ${(sec / n).toFixed(0)} 秒、換 ${(swaps / n).toFixed(1)} 架，跑了 ${((performance.now() - t0) / 1000).toFixed(0)} 秒`);
  }
}
