// 一艘船上有好幾十座砲：開火的那一筆多寫 `gun`，就知道是哪一座、從哪裡射、瞄得多準、一枚代表幾發。沒寫的和以前一樣，整個單位每種武器共用一個冷卻。
import { turn } from './geom.js';
/** 開火那一筆的 `gun`。`at`＝砲口在單位自己的座標（右、上、後）；`errRad`＝這座砲的瞄準誤差，難度已經算進去；`rounds`＝一枚代表幾發，沒寫是 1 @typedef {{ id: string, at: readonly number[], errRad?: number, rounds?: number }} Gun */
/** 武器拿到的那一座，`at` 換成世界座標 @typedef {{ id: string, at: number[], errRad: number, rounds: number }} Barrel */

/** 填進 `out`；沒寫是 null @param {Gun | undefined} g @param {{ pos: ArrayLike<number>, rot: any }} b @param {Barrel} out @returns {Barrel | null} */
export function barrel(g, b, out) {
  if (!g) return null; out.id = g.id; out.errRad = g.errRad ?? 0; out.rounds = Math.max(1, Math.round(g.rounds ?? 1));
  turn(b.rot, g.at[0], g.at[1], g.at[2], out.at); for (let i = 0; i < 3; i++) out.at[i] += b.pos[i]; return out;
}
/** @returns {Barrel} */
export const blankBarrel = () => ({ id: '', at: [0, 0, 0], errRad: 0, rounds: 1 });
/**
 * 一枚代表好幾發的：扣多少、破口多大照發數乘；著火是每一發各有一次機會。飛著一枚就是一枚：命中數、射幾枚、連殺都算 1。
 * @param {{ power: number, holeM2: number, igniteP: number }} d @param {number} n
 */
export function times(d, n) { if (n <= 1) return; d.power *= n; d.holeM2 *= n; d.igniteP = 1 - (1 - Math.min(1, d.igniteP)) ** n; }

/** 交給電腦的「自己這一隊」：還在場的，照先後；別隊、別方的都不在裡面 @typedef {{ index: number, pos: number[], hdg: number, speed: number, half: number }} Mate */
/** @param {Mate[]} out 每次重填 @param {readonly number[]} members @param {import('./roster.js').Roster} R @returns {Mate[]} */
export function mates(out, members, R) {
  let k = 0; for (let i = 0; i < members.length; i++) { const u = R.by(members[i]); if (!R.able(u)) continue; const b = u.body, m = out[k] ??= { index: 0, pos: [0, 0, 0], hdg: 0, speed: 0, half: 0 }; k++; m.index = i; for (let j = 0; j < 3; j++) m.pos[j] = b.pos[j]; m.hdg = b.hdg; m.speed = b.speed; m.half = (b.box.hi[2] - b.box.lo[2]) / 2; }
  out.length = k; return out;
}
