// 字的寬度：任務條長短句、成績四格長短寫法逐條量；鍵名、第二行、原因句找得到
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCREENS, place } from '../../engine/padkit/layout.js';
import { fit, keyText, sizeOf, subTexts, whyText, widthOf } from '../../engine/padkit/text.js';
import { bestCell, scoreCells } from '../../engine/padkit/score.js';
import { loadPad, read } from './load.mjs';

const pad = loadPad();
const { type, lang } = pad;
const T = read('test/padkit/bars.json');
const at12 = (s) => widthOf(type, s, 12);
const near = (a, b) => assert.ok(Math.abs(a - b) <= 1, `${a} 應該約 ${b}`);
const SCALES = ['s', 'l', 'xl'];
// 每種版面、17 種畫面裡最窄的 BAR、PIP
const least = (n) => Math.min(...Object.values(pad.layouts).flatMap((l) => SCREENS.map((s) => place(l, s, { mover: 'stick' })[n].w)));

test('量字的表和手冊量過的數字相同', () => {
  near(at12('近身 第 1 趟 ✓／第 2 趟'), 123);
  near(at12('近身 1 ✓／2'), 64);
  near(at12('敵剩 128・第 12／12 批'), 130);
  near(at12('敵剩 128・下一批待命'), 120);
  near(at12('無雙 ★★☆ ×3'), 85);
  near(widthOf(type, '無雙 ★★☆ ×3', 12 * 1.3), 110);
});

for (const [long, short] of T.bars) test(`任務條：${long}`, () => {
  assert.ok(at12(long) <= 120, `長句 ${at12(long).toFixed(1)}，上限 120`);
  assert.ok(at12(short) <= 96, `短句 ${at12(short).toFixed(1)}，上限 96`);
});

test('任務條、近身、批次、連殺：每種字級都有一句放得進最窄的手機', () => {
  assert.equal(least('BAR'), 137.5);
  const room = (n) => least(n) - (type.roles.bar.pad ?? 0);
  for (const scale of SCALES) {
    const px = sizeOf(type, 'bar', scale);
    for (const list of [...T.bars, T.pass, T.passAll]) assert.ok(fit(type, list, px, room('BAR')).fits, `${scale}：${list}`);
    for (const list of T.wave) assert.ok(fit(type, list, px, room('PIP')).fits, `${scale}：${list}`);
    for (const s of T.combo) assert.ok(widthOf(type, s, px) <= 84 - 8, `${scale}：${s}`);
  }
  const std = sizeOf(type, 'bar', 's');
  for (const list of [...T.bars, T.pass]) assert.equal(fit(type, list, std, room('BAR')).text, list[0], '標準字級印長句');
  for (const list of T.wave) assert.equal(fit(type, list, std, room('PIP')).text, list[0], '標準字級印長句');
});

const pair = (stars, times, more) => ({ off: { stars }, on: { stars, ...(times && { times }) }, ...more });
const cells = (o) => scoreCells({ shape: 'grid', historic: pair(1, 2), breakthrough: pair(3, 3), room: 184, ...o }, type, lang);
const says = (r) => r.cells.map((c) => c.text);

test('成績四格：標準印長的，字級調大整塊換短的，剛好放得進時間線卡 184', () => {
  const s = cells({ scale: 's' });
  assert.deepEqual(says(s), ['史 ★☆☆', '史無 ★☆☆ ×2', '穿 ★★★', '穿無 ★★★ ×3']);
  near(s.width, 177);
  assert.ok(s.fits && !s.short);
  const xl = cells({ scale: 'xl' });
  assert.deepEqual(says(xl), ['史 1★', '史無 1★ ×2', '穿 3★', '穿無 3★ ×3']);
  near(xl.width, 184);
  assert.ok(xl.fits && xl.short);
  assert.ok(cells({ scale: 'l' }).short);
});
test('成績四格：沒打過、只有右邊一欄、製作中、這次打的那一格亮', () => {
  assert.deepEqual(says(cells({ historic: null, breakthrough: pair(0) })), ['穿 ☆☆☆', '穿無 ☆☆☆']);
  assert.deepEqual(says(cells({ historic: pair(0, undefined, { wip: true }) })).slice(0, 2), ['史 —', '史無 —']);
  assert.deepEqual(cells({ now: { arms: 'historic', rampage: true } }).cells.map((c) => c.on), [false, true, false, false]);
  assert.ok(cells({}).cells.every((c) => c.on));
  const f = says(cells({ historic: pair(2, 2), fictional: true }));
  assert.ok(f.every((s) => !s.includes('史')), '假想的場不寫「史」');
});
test('成績四格：兵器卡下緣（可用 136）與戰績頁一列', () => {
  for (const [side, other] of [['historic', 'breakthrough'], ['breakthrough', 'historic']]) for (const scale of SCALES) {
    const r = scoreCells({ shape: 'arms', [side]: pair(2, 3), [other]: null, room: 136, scale }, type, lang);
    assert.deepEqual(says(r), ['★★☆', '無雙 ★★☆ ×3']);
    assert.ok(r.fits);
  }
  assert.deepEqual(says(scoreCells({ shape: 'arms', historic: pair(0, undefined, { wip: true }), breakthrough: null, room: 136 }, type, lang)), ['製作中', '']);
  for (const scale of SCALES) {
    const r = cells({ shape: 'row', room: 336, scale });
    assert.ok(r.fits, `${scale}：${r.width}`);
    assert.deepEqual(r.cells.map((c) => [c.side, c.rampage]), [['historic', false], ['historic', true], ['breakthrough', false], ['breakthrough', true]]);
  }
});
test('成績四格：每一種星數、倍數、假想、製作中的組合，三種字級都放得下', () => {
  const one = [0, 1, 2, 3].flatMap((s) => [undefined, 2, 3].flatMap((t) => [{}, { wip: true }].map((m) => pair(s, t, m))));
  for (const historic of [null, ...one]) for (const breakthrough of one) for (const scale of SCALES) for (const fictional of [undefined, true]) assert.ok(cells({ historic, breakthrough, scale, fictional }).fits, JSON.stringify([historic, breakthrough, scale]));
});
test('成績取哪一筆：星最多，再倍數高，再分數高；兵器與無雙各算各的', () => {
  const r = (arms, rampage, stars, score) => ({ key: 'k', arms, rampage, stars, score, ammo: null, assists: [], challenges: [], fictional: false, engine: '0', at: '' });
  const all = [r('historic', 0, 2, 5), r('historic', 2, 3, 100), r('historic', 3, 3, 50), r('historic', 3, 2, 999), r('breakthrough', 3, 1, 1)];
  assert.deepEqual(bestCell(all, 'historic', true), { stars: 3, times: 3 });
  assert.deepEqual(bestCell(all, 'historic', false), { stars: 2 });
  assert.deepEqual(bestCell(all, 'breakthrough', false), { stars: 0 });
});

test('鍵名：先找參數加變體，再退回去', () => {
  assert.equal(keyText(lang, 'save:flare'), '干擾彈');
  assert.equal(keyText(lang, 'zone.next:bow'), '船頭');
  assert.equal(keyText(lang, 'drop.main', { at: 'torpedo' }), '投雷');
  assert.equal(keyText(lang, 'drop.main', { at: 'nothing' }), '投彈');
  assert.equal(keyText(lang, 'view.target', {}, 'wide'), '看目標');
  assert.equal(keyText(lang, 'save', { pick: 'flare' }), '干擾彈');
  assert.equal(keyText(lang, 'zone.next', { pick: 'bow' }), '打哪裡', '有自己的字就用自己的');
  assert.equal(keyText(lang, 'fire.main', { at: 'gun' }), '主砲');
  assert.equal(keyText(lang, 'nobody'), undefined);
});
test('第二行：彈數、無限、秒數、用完、幾分之幾、指定的句子', () => {
  const say = (sub) => subTexts(lang, sub)[0];
  assert.equal(say({ n: 6 }), '剩 6');
  assert.equal(say({ n: 0 }), '用完');
  assert.equal(say({ inf: true }), '∞');
  assert.equal(say({ inf: true, sec: 7.2 }), '8 秒', '無雙打空，等補彈');
  assert.equal(say({ n: 2, of: 3 }), '2／3');
  assert.deepEqual(subTexts(lang, { text: 'sub.guiding', n: 2, of: 4 }), ['導引 2／4', '2／4']);
  assert.equal(say({ text: 'sub.zone.near' }), '近側');
  assert.deepEqual(subTexts(lang, undefined), []);
});
test('不能用的原因：設計書列的每一種都有共用的一句，不超過 26 字', () => {
  const codes = 'no-target too-close too-far off-axis locking masked wrong-kind inflight-full channels-full empty reloading release-low release-high release-fast release-angle too-shallow zone-destroyed no-power friendly-in-line no-threat-type'.split(' ');
  for (const c of codes) { const s = whyText(lang, 'fire.main', c); assert.ok(s && [...s].length <= 26, c); }
  assert.deepEqual(['', 'none'].map((c) => whyText(lang, 'fire.main', c)), [undefined, undefined]);
  assert.equal(whyText({ 'why.empty': '甲', 'why.save.empty': '乙' }, 'save', 'empty'), '乙');
});
