// 一段打完交出去的那一份：輸贏與星、每個單位剩下什麼、會變的世界、數量。填進整場紀錄，也是下一段的輸入。
import { onward } from './end.js';
/** @typedef {import('../public.d.ts').BattleResult} BattleResult */
/** @typedef {import('./battle.js').Sim} Sim */
/** @typedef {import('./roster.js').Unit} Unit */

/** 沒進場的原樣帶回 @param {Unit} u @returns {import('../public.d.ts').UnitResult} */
export function unitResult(u) {
  const b = u.body, l = u.doom ?? u.last;
  return { id: u.id, group: u.name, unit: u.unit, life: b.life, rest: b.rest, left: u.left ?? (!u.came && b.life !== 'gone' ? 'not-entered' : null), cause: b.cause || (b.life === 'dying' || b.life === 'gone' ? l?.how ?? null : null), by: l?.by ?? null, credit: l?.credit || null,
    pos: [b.pos[0], b.pos[1], b.pos[2]], hdg: b.hdg, speed: b.speed, zones: Object.fromEntries(Object.entries(b.zones).map(([k, z]) => [k, { state: z.state, hp: z.hp }])),
    flood: structuredClone(b.flood ?? null), heel: b.heel, fires: Object.entries(b.zones).filter(([, z]) => z.fire > 0).map(([zone, z]) => ({ zone, size: z.fire })),
    // 用不完的不寫：無限大過不了 JSON
    ammo: Object.fromEntries(Object.entries(b.ammo).filter(([, n]) => Number.isFinite(n))), fuel: b.fuel, hangar: b.hangar, sinkClass: b.sinkClass, also: [...b.also], cleared: u.cleared, same: u.same };
}
/** 誰輸誰贏的那一句 @param {string} outcome @param {string} ended */
const line = (outcome, ended) => `result.${outcome}.${ended}`;

/** @param {Sim} sim @returns {BattleResult} */
export function battleResult(sim) {
  const { S, R, base } = sim, got = S.done.got, counts = /** @type {Record<string, any>} */ ({});
  for (const q of S.squads) {
    const c = counts[q.id] = { entered: 0, sunk: 0, down: 0, left: 0, remain: 0, byPlayer: 0, byAlly: 0 };
    for (const i of q.members) { const u = R.by(i), dead = u.body.life === 'dying' || u.body.life === 'gone'; if (u.came) c.entered++; if (u.left === 'withdrawn') c.left++; else if (!dead) c.remain++; else { if (u.cls === 'ship' || u.cls === 'sub') c.sunk++; else c.down++; const l = u.doom ?? u.last; if (l?.mine) c.byPlayer++; else if (l?.credit && !R.hostile(R.by(l.credit).side)) c.byAlly++; } }
  }
  const o = base?.onPlayerLost, lives = o?.do === 'next-unit' ? (/** @type {any} */ (sim.ctx.setup.chainState)?.livesLeft ?? o.lives) : null, main = S.end.wonAt !== null ? 'win' : got.outcome;
  return { outcome: got.outcome, step: S.done.set, waited: S.end.dueAt ? S.done.set - Math.round(S.end.dueAt * 60) : 0, ended: got.ended, chain: onward(sim.goal, got.ended, got.outcome), because: { text: got.text || line(main, got.ended), args: { sec: Math.round(S.done.set / 60) } }, stars: got.stars, partialStars: got.partialStars, starCap: S.end.cap,
    units: S.units.map(unitResult), worldState: sim.closeWorld(), counts, tally: got.tally, chose: { ...S.time.chose }, livesLeft: lives === null || lives === undefined ? null : Math.max(0, lives - S.me.fell - (S.me.lost >= 0 ? 1 : 0)), mode: got.mode ?? null, key: S.key.slice(-20),
    ...(sim.ctx.setup.rampage && { rampage: { combo: sim.ctx.setup.rampage.showCombo ? S.combo.best : null, batches: sim.waves.done() } }) };
}
