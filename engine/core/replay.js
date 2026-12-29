// 重播：同一份開場加同一份輸入紀錄，跑到底結果相同。倍率、備註不影響結果，跳過不放。
/** @typedef {import('../public.d.ts').BattlePort} BattlePort */
/** @typedef {import('../public.d.ts').InputLog} InputLog */

/**
 * 把紀錄餵給剛開好的一場，跑到第 `until` 步（沒寫＝跑到結束）。回傳第一個雜湊對不上的步，都對得上是 null
 * @param {BattlePort} battle @param {InputLog} log @param {{ until?: number, hashes?: readonly (readonly [number, string])[], hashNow?: () => string, onStep?: () => void }} [o]
 */
export function replay(battle, log, o = {}) {
  const until = o.until ?? Infinity; let i = 0, h = 0;
  while (battle.clock.step < until) {
    const n = battle.clock.step;
    while (o.hashes && h < o.hashes.length && o.hashes[h][0] <= n) { if (o.hashes[h][0] === n && o.hashNow && o.hashNow() !== o.hashes[h][1]) return n; h++; }
    for (; i < log.entries.length && log.entries[i].step <= n; i++) {
      const e = log.entries[i]; if (e.step < n) continue;
      if (e.kind === 'action') battle.act(e.a, e.v, e.up); else if (e.kind === 'command') battle.command(e.c); else if (e.kind === 'seat' && e.who) battle.sit(e.who); else if (e.kind === 'leave') battle.leave(); else if (e.kind === 'choice') battle.answer(e.id, e.picked);
    }
    if (!battle.step(1)) break; o.onStep?.();
  }
  return null;
}
