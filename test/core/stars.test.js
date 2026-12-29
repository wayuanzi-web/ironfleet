// 星星最後成不成立：照整條條件的，不照裡面那一片葉子的。九份樣本裡寫了 `not` 的星星，每一種都真的開一場來判。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { open, finish } from '../../engine/core/test/lab.js';
import { SIT, group, setup } from '../../engine/core/test/fakes.js';
import { leaves } from '../../engine/core/end.js';

const DIR = fileURLToPath(new URL('../../docs/plans/08-samples', import.meta.url)), yes = { win: true }, LOST = { 'player-lost': true };
/** 樣本裡的隊名換成假的那一場裡的 */
const NAMES = { carriers: 'foe', 'main-force': 'foe', b25s: 'wing' };
/** 有沒有寫 `not` @param {any} c @returns {boolean} */
const not = c => !!c && typeof c === 'object' && ('not' in c || Object.values(c).some(not));
const found = /** @type {Map<string, any>} */ (new Map());
/** @param {any} o */
function look(o) { if (!o || typeof o !== 'object') return; for (const s of Array.isArray(o.stars) ? o.stars : []) if (not(s)) found.set(JSON.stringify(s), JSON.parse(JSON.stringify(s), (k, v) => k === 'group' ? NAMES[v] ?? v : v === '@passRule' ? undefined : v)); for (const v of Object.values(o)) look(v); }
for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort()) look(JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf8')));

/** 開一場：第 1 秒投下去就贏，再補 20 秒。`lost` 第 10 秒玩家被炸掉；`task` 換一個贏的條件；`win: false` 不投；`hit` 敵人就在前面，投下去會中 @param {any[]} stars @param {{ lost?: boolean, win?: boolean, hit?: boolean, keep?: any, chose?: any, task?: any }} x */
function play(stars, { lost = false, win = true, hit = false, keep, chose = {}, task = { released: { store: 'egg', atLeast: 1 } } } = {}) {
  const b = open({ groups: [group('foe', 'red', 'hull', hit ? [0, 0, 1400] : [0, 0, -30000]), group('wing', 'blue', 'jet', [9000, 900, 20000], { count: 2 })], goal: { win: task, stars, hold: false }, endWhen: { t: 40 },
    role: { start: { at: [0, 600, 3000], hdg: 0, speed: 160 }, ...(keep ? { onPlayerLost: keep } : {}) }, tables: { ...setup().tables, mode: { strike: { afterWinSec: 20 } } }, chainState: { restarts: { one: 0 }, livesLeft: null, chose, counts: {} },
    events: lost ? [{ id: 'boom', when: { t: 10 }, do: { blast: { at: 'pilot', power: 500, radiusM: 60, chargeKg: 50 } } }] : [] });
  b.sit({ ...SIT, unit: 4 }); b.step(60); if (win) b.act('drop.main', 4); return /** @type {any} */ (finish(b, 200).r);
}
/** 照每一片葉子成不成立，把整條算出來 @param {any} c @param {(x: any) => boolean} leaf @returns {boolean} */
const whole = (c, leaf) => c.all ? c.all.every((/** @type {any} */ x) => whole(x, leaf)) : c.any ? c.any.some((/** @type {any} */ x) => whole(x, leaf)) : c.not ? !whole(c.not, leaf) : leaf(c);

test('樣本裡真的有寫 not 的星星，種類有變要回來看這一頁', () => { assert.deepEqual([...new Set([...found.values()].flatMap(s => leaves(s).map(x => Object.keys(x)[0])))].sort(), ['chose', 'close', 'hit', 'hull', 'no-hit-tag', 'player-lost', 'protect']); assert.equal(found.size, 7); });
for (const [text, star] of found) test('寫 not 的星星，結果和意思一樣：' + text, () => {
  const l = leaves(star), seen = new Set(); assert.ok(l.length <= 2);
  for (const x of [{}, { lost: true }, { hit: true }, { chose: { 'again-2': 'third' } }]) {
    const r = play([star, l[0], l[1] ?? yes], x), ok = whole(star, c => r.stars[1 + l.indexOf(c)].ok); assert.equal(r.outcome, 'win', JSON.stringify(x)); assert.equal(r.stars[0].ok, ok, JSON.stringify(x)); seen.add(ok);
  }
  assert.equal(play([star, yes, yes], { win: false }).stars[0].ok, false, '沒贏就沒有星');
  if (!text.includes('close')) assert.equal(seen.size, 2, '成立、不成立都試到了');
});
test('「沒被擊落」：活著就給，被擊落就不給', () => { const s = { not: LOST }; assert.deepEqual([play([s, yes, yes]).stars[0].ok, play([s, yes, yes], { lost: true }).stars[0].ok], [true, false]); });
test('沒贏、或星星封頂的時候，做到了的條件也不給星；做到多少照樣寫', () => {
  const s = { protect: { group: 'wing', atLeast: 'all' } }, lose = play([yes, s, s], { win: false }); assert.equal(lose.outcome, 'lose'); assert.deepEqual(lose.stars.map((/** @type {any} */ x) => x.ok), [false, false, false]); assert.deepEqual([lose.stars[1].have, lose.stars[1].need], [2, 2]);
  const cap = play([yes, s, s], { lost: true, win: false, task: { t: 15 }, keep: { do: 'ai-takeover', needs: { sink: { group: 'foe', atLeast: 1 } } } }); assert.equal(cap.outcome, 'win'); assert.equal(cap.starCap, 1); assert.deepEqual(cap.stars.map((/** @type {any} */ x) => x.ok), [true, false, false]);
});
