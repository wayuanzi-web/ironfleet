// 主線的順序、進度、換版後對不對得上。資料的寫法由 packs/_fake/bad/mainline.json 查。
import test from 'node:test';
import assert from 'node:assert/strict';
import { lineOf, startLine, markLine, fitLine, linePlay, linePassed, lineStatus, END } from './mainline.js';

const main = (scene, more) => ({ scene, card: `line.card.${scene}`, ...more });
const LINE = { mainline: [main('a/1'), main('b/1', { arms: 'historic' }), main('b/2', { side: 'b/1' }), main('c/1'), { card: 'line.card.end', end: true }, main('z/1', { epilogue: true })] };
const won = (arms = 'breakthrough', rampage = 0) => ({ passed: true, arms, rampage });
const go = (line, p, ids, how = won()) => ids.reduce((q, id) => markLine(q, line, id, how), p);
/** 存進去再讀出來 */
const stored = (p) => JSON.parse(JSON.stringify(p));

test('第幾場只數主線的；支線、終戰卡、終戰以後的不數', () => {
  const { stations, total } = lineOf(LINE);
  assert.equal(total, 3);
  assert.deepEqual(stations.map((s) => [s.id, s.kind, s.no, s.of]), [['a/1', 'main', 1, null], ['b/1', 'main', 2, null], ['b/2', 'side', null, 'b/1'], ['c/1', 'main', 3, null], [END, 'end', null, null], ['z/1', 'epilogue', null, null]]);
  assert.deepEqual(lineOf({}), { stations: [], total: 0 });
});
test('走完一遍：過了、照史實、跳過支線、終戰卡、結束主線，各到得了', () => {
  const start = startLine(LINE, { arms: 'historic', rampage: 2 });
  assert.deepEqual(start, { schema: 1, arms: 'historic', rampage: 2, at: 'a/1', ended: false, done: {} });
  let p = markLine(start, LINE, 'a/1', won('historic', 2));
  assert.equal(p.at, 'b/1');
  p = markLine(p, LINE, 'b/1', { passed: false });
  assert.equal(p.at, 'c/1', '支線不在路上');
  const skip = markLine(p, LINE, 'b/2', { passed: false });
  assert.deepEqual([skip.at, skip.done['b/2']], ['c/1', undefined], '跳過支線不留紀錄');
  assert.deepEqual([markLine(p, LINE, 'b/2', won()).at, markLine(p, LINE, 'b/2', won()).done['b/2']], ['c/1', { won: ['breakthrough/0'] }]);
  p = markLine(p, LINE, 'c/1', won());
  assert.deepEqual([p.at, p.ended], [END, false]);
  p = markLine(p, LINE, END, { passed: false });
  assert.deepEqual([p.at, p.ended], ['z/1', true]);
  p = markLine(p, LINE, 'z/1', { passed: false });
  assert.deepEqual([p.at, p.done['z/1']], ['', undefined], '終戰以後的沒有史實結果');
  assert.deepEqual(lineStatus(p, LINE), { marks: { 'a/1': 'won', 'b/1': 'history', 'b/2': 'none', 'c/1': 'won', end: 'seen', 'z/1': 'none' }, won: 2, total: 3, ended: true, byHand: false });
  assert.deepEqual(start.done, {}, '原本那一份不動');
});
test('回頭補打：空心變實心，現在的位置不動；過了再照史實，還是過了；同一種組合只記一次', () => {
  let p = go(LINE, startLine(LINE), ['a/1', 'b/1'], { passed: false });
  p = go(LINE, p, ['a/1', 'a/1', 'b/1']);
  assert.deepEqual([p.at, p.done['a/1']], ['c/1', { history: true, won: ['breakthrough/0'] }]);
  p = markLine(markLine(p, LINE, 'a/1', won('historic', 3)), LINE, 'a/1', { passed: false });
  assert.deepEqual(p.done['a/1'].won, ['breakthrough/0', 'historic/3']);
  assert.equal(lineStatus(p, LINE).marks['a/1'], 'won');
  assert.deepEqual(lineStatus(markLine(p, LINE, 'c/1', won()), LINE).byHand, true, '支線沒打也算親手打完');
  assert.equal(markLine(p, LINE, 'nope/1', won()), p);
});
test('怎樣算過：贏，或至少 1 顆星', () => {
  assert.deepEqual([['win', 0], ['partial', 1], ['partial', 0], ['lose', 0]].map(([outcome, total]) => linePassed({ outcome, total })), [true, true, false, false]);
});
test('改版以後進度還在：換順序、插一場、拿掉一場又放回來', () => {
  const p = stored(go(LINE, startLine(LINE), ['a/1', 'b/1']));
  assert.deepEqual(fitLine(p, LINE), p);
  const [a, b, side, c, end, z] = LINE.mainline;
  const moved = { mainline: [b, side, main('n/1'), a, c, end, z] };
  assert.deepEqual(fitLine(p, moved), p, '位置照代號，不是第幾站');
  assert.deepEqual([lineStatus(p, moved).won, lineStatus(p, moved).total, lineStatus(p, moved).marks['n/1']], [2, 4, 'none']);
  const less = { mainline: [a, main('n/1'), end, z] };
  const q = fitLine(p, less);
  assert.deepEqual([q.at, q.done], ['n/1', p.done], '現在這一站不見了，從最後有紀錄的往下接；不見的場紀錄照留');
  assert.equal(lineStatus(fitLine(stored(q), LINE), LINE).marks['b/1'], 'won');
  // 走完的，後來整條換了也還是走完
  const over = stored(go(LINE, p, ['c/1', END, 'z/1']));
  assert.deepEqual([fitLine(over, moved).ended, fitLine(over, moved).at], [true, '']);
  assert.equal(fitLine({ ...over, at: 'gone/1' }, LINE).at, '', '終戰以後那一場打過了');
  assert.equal(fitLine({ ...p, at: '' }, LINE).at, 'c/1', '沒走完就沒有「沒有下一站」');
});
test('看不懂的、比這一版新的，不丟例外：整份不行回 null，壞的一格用預設', () => {
  for (const x of [null, undefined, 3, 'x', [], {}, { schema: 2, done: {} }, { schema: 1 }, { schema: 1, done: [] }]) assert.equal(fitLine(x, LINE), null);
  assert.deepEqual(fitLine({ schema: 1, arms: 'x', rampage: 9, at: 5, ended: 'yes', done: { 'a/1': { won: [1, 'historic/0'], history: 'x' }, 'b/1': null, 'c/1': {}, odd: { history: true } } }, LINE),
    { schema: 1, arms: 'breakthrough', rampage: 0, at: 'b/1', ended: false, done: { 'a/1': { won: ['historic/0'] } } });
});
test('這一站怎麼打：沒寫兵器用玩家選的，寫了蓋過；沒有、還沒做好就換另一種並說原因', () => {
  const [a, b] = lineOf(LINE).stations;
  const p = startLine(LINE, { arms: 'breakthrough', rampage: 3 });
  const both = ['historic', 'breakthrough'];
  const play = (s, arms, ready, q = p) => { const r = linePlay(s, q, { arms, ready }); return [r.arms, r.why]; };
  assert.deepEqual(linePlay(a, p, { arms: both, ready: both }), { role: null, arms: 'breakthrough', rampage: 3, why: '' });
  assert.deepEqual(play(b, both, both), ['historic', '']);
  assert.deepEqual(play(a, both, ['historic']), ['historic', 'not-ready']);
  assert.deepEqual(play(a, ['breakthrough'], ['breakthrough'], startLine(LINE, { arms: 'historic' })), ['breakthrough', 'no-such-arms']);
  assert.deepEqual(play(a, both, []), [null, 'card-only']);
});
