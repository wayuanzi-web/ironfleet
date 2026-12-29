import test from 'node:test';
import assert from 'node:assert/strict';
import { argsOf, checkLang, checkPair, checkUsed, fakeLang, makeText, starIds, widthOf } from './lang.js';
import { WHY } from './tables/lang.js';

const zh = { 'ui.unit.km': '{n} 公里', 'ui.unit.mi': '{n} 英里', 'ui.unit.m': '{n} 公尺', 'ui.unit.ft': '{n} 呎', 'ui.dir.2': '右方', 'ui.dir.7': '左前方', 'ui.side.port': '左舷', 'key.fire': '開火', 'why.empty': '打完了', 'why.fire.empty': '砲彈打完了', 'hint.a': '{dist:d} 外，在{dir:b}，打{side}，按 {key:fire}，{t} 秒' };
const make = (more = {}) => { const missing = []; return [makeText({ files: [zh], miss: (x) => missing.push(x), ...more }), missing]; };

test('帶入：距離、方位、左右舷、鍵、秒數', () => {
  const [text] = make();
  assert.equal(text('hint.a', { d: 1500, b: Math.PI / 2, side: 'port', t: 3.2 }), '1.5 公里 外，在右方，打左舷，按 開火，4 秒');
  assert.equal(text('hint.a', { d: 90, b: -Math.PI / 4, side: 'port', t: 0 }), '90 公尺 外，在左前方，打左舷，按 開火，0 秒');
});
test('換顯示單位；鍵上的字由座位給', () => {
  const [text] = make({ units: { dist: 'mi' }, keyOf: () => '發射' });
  assert.match(text('hint.a', { d: 3218.688, b: 0, side: 'port', t: 1 }), /^2 英里.*按 發射/);
});
test('缺字：退回代號，只講一次', () => {
  const [text, missing] = make();
  assert.equal(text('hint.none'), 'hint.none');
  text('hint.none');
  assert.deepEqual(missing, ['hint.none']);
});
test('原因：動作自己的優先，沒有才用共用的', () => {
  const [text] = make();
  assert.equal(text.why('fire', 'empty'), '砲彈打完了');
  assert.equal(text.why('drop', 'empty'), '打完了');
  assert.equal(text.why('fire', ''), '');
});
test('假語言：長三成、帶入還在', () => {
  const f = fakeLang(zh);
  for (const id of Object.keys(zh)) { assert.ok(widthOf(f[id]) >= widthOf(zh[id]) * 1.3, id); assert.deepEqual(argsOf(f[id]), argsOf(zh[id])); }
});
test('單複數：中文只寫一句，別的語言兩種都寫，不算帶入不同', () => {
  const en = { 'bar.n': '{n|one:# ship|other:# ships} left' };
  assert.equal(checkPair({ 'bar.n': '還有 {n} 艘' }, en).list.length, 0);
  assert.equal(makeText({ files: [en] })('bar.n', { n: 1 }), '1 ship left');
  assert.equal(makeText({ files: [en] })('bar.n', { n: 3 }), '3 ships left');
});
test('星星說明：穿越與無雙不點名武器，史實可以；「發現」不算幾發', () => {
  const bad = (id, s) => checkLang({ [id]: s }, { known: (h) => h === 'one' }).list.length;
  assert.equal(bad('one.star.breakthrough.2', '用魚雷打沉'), 1);
  assert.equal(bad('one.star.day.pilot.rampage.2', '3 枚以內'), 1);
  assert.equal(bad('one.star.historic.2', '用魚雷打沉'), 0);
  assert.equal(bad('one.star.breakthrough.2', '沒被發現'), 0);
  assert.deepEqual(starIds('one', 'day.pilot', 'rampage', 2), ['one.star.day.pilot.rampage.2', 'one.star.rampage.2']);
});
test('每一個原因都要有共用的那一句；拿掉一句就擋', () => {
  const all = Object.fromEntries(WHY.map((x) => [`why.${x}`, '字']));
  assert.equal(checkUsed(new Map(), [all], { why: true }).list.length, 0);
  delete all[`why.${WHY[3]}`];
  assert.equal(checkUsed(new Map(), [all], { why: true }).list[0].path, `why.${WHY[3]}`);
});
test('星星說明：「出發後」「沒被發覺」「觸發」不算幾發，「三發」「一枚」算', () => {
  const bad = (s) => checkLang({ 'drill.star.rampage.2': s }, { known: () => true }).count('bad');
  for (const s of ['出發後 540 秒內', '沒被發覺', '沒有觸發警報', '發現以前打完']) assert.equal(bad(s), 0, s);
  for (const s of ['三發以內', '發數 3 以內', '只用一枚']) assert.equal(bad(s), 1, s);
});
test('位置的字：{at:…} 帶進來的那幾句本來就是位置，不擋；別的句子照擋', () => {
  const bad = (id) => checkLang({ [id]: '按左上' }).list.filter((x) => x.level === 'bad' && /寫死了位置/.test(x.say)).length;
  assert.deepEqual([bad('ui.at.top-left'), bad('ui.turn')], [0, 1]);
});
test('代號：設定檔的格名可以有大寫，別的一律小寫；不認得的第一段照擋', () => {
  const bad = (id) => checkLang({ [id]: '字' }).count('bad');
  assert.deepEqual([bad('set.view.weaponCam'), bad('hud.weaponCam'), bad('nothing.here')], [0, 1, 1]);
});
