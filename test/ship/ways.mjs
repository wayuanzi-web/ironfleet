// 十種指定打法：每一種打幾組，核對沉法、換武器沉法一樣、往後看的結果和真的一樣。拆成幾個檔並排跑；平常每種 3 組，每日全套 20 組。
import assert from 'node:assert/strict';
import { ship, sinkBy, blow } from './sink.mjs';
import { way, dice, FULL } from './shots.mjs';

const Y = ship('yamato-1945'), mags = Y.sink.turrets.map(t => t.at), N = FULL ? 20 : 3, D = 180 / Math.PI;
const tuned = name => (name === 'capsize-explode' ? { magazine: { capsize: true } } : undefined), WANT = { stern2: 'stern' };
/** 真的演到底看到的樣子：不靠船的行為算的那一份，自己照表判左右與兩端 */
function seen(b) {
  const at = b.life.find(l => l[1] === 'dying')[0], news = b.news, side = news.find(n => n.kind === 'capsize')?.data.side ?? ''; return { at, side, boomed: news.filter(n => n.kind === 'blast').map(n => n.t), late: news.some(n => n.kind === 'blast' && n.t > (news.find(c => c.kind === 'capsize')?.t ?? Infinity)) };
}
/** @param {string} name */
export function check(name) {
  let right = 0, sunk = 0; const got = {};
  for (let k = 0; k < N; k++) {
    const hits = way(name, dice(1000 + k * 77), { mags }), b = sinkBy(Y, hits, { tuned: tuned(name) }), c = b.body.sinkClass; if (!c) continue; sunk++; got[c] = (got[c] ?? 0) + 1;
    // 「平沉」照現在的沉沒數字會歪過去（1-7b 再調打得出來）：判成歪的那一邊才算對
    const [, , list, pitch] = b.life.find(l => l[1] === 'dying'), flat = Math.abs(list) < 5 && Math.abs(pitch) < 2 && b.s.maxHeel * D < 10, want = name === 'even' && !flat ? (Math.abs(list) >= 5 ? list < 0 : b.body.also.length === 0 && c === 'cap-left') ? 'cap-left' : 'cap-right' : WANT[name] ?? name; if (c === want) right++;
    assert.equal(b.body.sink.verdict.sinkClass, c); assert.deepEqual(b.body.sink.verdict.also, b.body.also);
    // 換成掠海飛彈、夠近的近失：同一組落點，沉法一樣
    if (k === 0 || FULL) for (const by of ['skimmer', 'near']) assert.equal(sinkBy(Y, hits, { tuned: tuned(name), swap: by }).body.sinkClass, c, `${name} 換成 ${by}`);
    // 定案以後照樣沉：往那一邊翻、爆不爆，和定案時說的一樣
    if (k === 0) { b.run(200, () => b.s.life === 'gone'); const s = seen(b); if (/^cap-(left|right)$/.test(c)) assert.equal(s.side, c === 'cap-left' ? 'port' : 'starboard'); if (c === 'capsize-explode') assert.ok(s.late && s.side === 'port'); if (c.startsWith('magazine')) assert.ok(s.boomed[0] <= s.at + 0.1); }
  }
  assert.equal(sunk, N, `${name} 有沒沉的`); assert.ok(right / sunk >= 0.95, `${name} ${JSON.stringify(got)}`);
}
export { blow };
